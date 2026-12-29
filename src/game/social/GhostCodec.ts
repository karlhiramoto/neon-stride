import type { GameModeId, SkaterPoseState } from '../core/types';

export const GHOST_HASH_PREFIX = '#ghost=v1.';
export const GHOST_SAMPLE_HZ = 10;
export const GHOST_SAMPLE_DT = 1 / GHOST_SAMPLE_HZ;
export const MAX_DECODED_BYTES = 16_384;
export const MAX_GHOST_SAMPLES = 1_800; // 180s at 10 Hz

const VALID_MODES = new Set<GameModeId>(['cardio', 'figure', 'downhill']);

export interface GhostSample {
  x: number;
  y: number;
  z: number;
  yaw: number;
  pose: number;
}

export interface GhostRecording {
  mode: GameModeId;
  seed: number;
  scoreInt: number;
  samples: GhostSample[];
}

export interface GhostFrame {
  visible: boolean;
  x: number;
  y: number;
  z: number;
  yaw: number;
  pose: number;
}

function poseToCode(pose: SkaterPoseState): number {
  switch (pose) {
    case 'stride': return 1;
    case 'carve': return 2;
    case 'jump': return 3;
    case 'spin': return 4;
    case 'powerslide': return 5;
    case 'duck': return 6;
    case 'wipeout': return 7;
    default: return 0;
  }
}

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i] ?? 0);
  }
  const b64 =
    typeof btoa === 'function'
      ? btoa(binary)
      : Buffer.from(bytes).toString('base64');
  return b64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlToBytes(b64u: string): Uint8Array | null {
  if (!/^[A-Za-z0-9_-]*$/.test(b64u) || b64u.length % 4 === 1) return null;
  const padded = b64u.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (b64u.length % 4)) % 4);
  try {
    if (typeof atob === 'function') {
      const bin = atob(padded);
      if (bin.length > MAX_DECODED_BYTES) return null;
      const out = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i += 1) out[i] = bin.charCodeAt(i);
      return out;
    }
    const buf = Buffer.from(padded, 'base64');
    if (buf.length > MAX_DECODED_BYTES) return null;
    return new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength);
  } catch {
    return null;
  }
}

function packSamples(samples: readonly GhostSample[]): Uint8Array {
  const count = Math.min(samples.length, MAX_GHOST_SAMPLES);
  // Header: uint16 sample count (2B) + int32 x0,y0,z0 (12B) + int16 yaw0 (2B) + uint8 pose0 (1B)
  // Delta:  int16 dx, dy, dz (cm) + int16 dyaw (mrad) + uint8 pose (9B per sample after first)
  if (count === 0) return new Uint8Array([0, 0]);
  const buf = new ArrayBuffer(17 + Math.max(0, count - 1) * 9);
  const view = new DataView(buf);
  view.setUint16(0, count, true);

  const clampI16 = (v: number) => Math.max(-32767, Math.min(32767, Math.round(v)));
  const fin = (v: number) => (Number.isFinite(v) ? v : 0);
  const s0 = samples[0];
  if (!s0) return new Uint8Array([0, 0]);
  let prevX = Math.round(fin(s0.x) * 100);
  let prevY = Math.round(fin(s0.y) * 100);
  let prevZ = Math.round(fin(s0.z) * 100);
  let prevYaw = Math.round(wrapAngle(fin(s0.yaw)) * 1000);

  view.setInt32(2, prevX, true);
  view.setInt32(6, prevY, true);
  view.setInt32(10, prevZ, true);
  view.setInt16(14, clampI16(prevYaw), true);
  view.setUint8(16, Math.max(0, Math.min(7, Math.floor(fin(s0.pose)))));

  let off = 17;
  for (let i = 1; i < count; i += 1) {
    const s = samples[i];
    if (!s) continue;
    const qx = Math.round(fin(s.x) * 100);
    const qy = Math.round(fin(s.y) * 100);
    const qz = Math.round(fin(s.z) * 100);
    const qYaw = Math.round(wrapAngle(fin(s.yaw)) * 1000);
    const dx = clampI16(qx - prevX);
    const dy = clampI16(qy - prevY);
    const dz = clampI16(qz - prevZ);
    const dYaw = clampI16(Math.round(shortestAngleDelta(prevYaw / 1000, qYaw / 1000) * 1000));
    view.setInt16(off, dx, true);
    view.setInt16(off + 2, dy, true);
    view.setInt16(off + 4, dz, true);
    view.setInt16(off + 6, dYaw, true);
    view.setUint8(off + 8, Math.max(0, Math.min(7, Math.floor(fin(s.pose)))));
    prevX += dx;
    prevY += dy;
    prevZ += dz;
    prevYaw = Math.round(wrapAngle(prevYaw / 1000 + dYaw / 1000) * 1000);
    off += 9;
  }
  return new Uint8Array(buf);
}

function unpackSamples(bytes: Uint8Array): GhostSample[] | null {
  if (bytes.length < 2 || bytes.length > MAX_DECODED_BYTES) return null;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const count = view.getUint16(0, true);
  if (count === 0) return [];
  if (count > MAX_GHOST_SAMPLES) return null;
  const expectedLen = 17 + (count - 1) * 9;
  if (bytes.length !== expectedLen) return null;

  const samples: GhostSample[] = [];
  let qx = view.getInt32(2, true);
  let qy = view.getInt32(6, true);
  let qz = view.getInt32(10, true);
  let qYaw = view.getInt16(14, true);
  samples.push({
    x: qx / 100,
    y: qy / 100,
    z: qz / 100,
    yaw: qYaw / 1000,
    pose: Math.min(7, view.getUint8(16)),
  });

  let off = 17;
  for (let i = 1; i < count; i += 1) {
    qx += view.getInt16(off, true);
    qy += view.getInt16(off + 2, true);
    qz += view.getInt16(off + 4, true);
    qYaw = Math.round(wrapAngle(qYaw / 1000 + view.getInt16(off + 6, true) / 1000) * 1000);
    samples.push({
      x: qx / 100,
      y: qy / 100,
      z: qz / 100,
      yaw: qYaw / 1000,
      pose: Math.min(7, view.getUint8(off + 8)),
    });
    off += 9;
  }
  return samples;
}

async function tryDeflateRaw(raw: Uint8Array): Promise<Uint8Array | null> {
  if (typeof CompressionStream === 'undefined') return null;
  try {
    const cs = new CompressionStream('deflate-raw');
    const writer = cs.writable.getWriter();
    const copy = new Uint8Array(raw.byteLength);
    copy.set(raw);
    const writePromise = writer.write(copy).then(() => writer.close()).catch(() => undefined);
    const reader = cs.readable.getReader();
    const chunks: Uint8Array[] = [];
    let total = 0;
    try {
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        if (value) {
          chunks.push(value);
          total += value.byteLength;
        }
      }
    } finally {
      await writePromise;
    }
    const out = new Uint8Array(total);
    let pos = 0;
    for (const c of chunks) {
      out.set(c, pos);
      pos += c.byteLength;
    }
    return out;
  } catch {
    return null;
  }
}

async function tryInflateRaw(compressed: Uint8Array): Promise<Uint8Array | null> {
  if (typeof DecompressionStream === 'undefined' || compressed.byteLength > MAX_DECODED_BYTES) {
    return null;
  }
  try {
    const ds = new DecompressionStream('deflate-raw');
    const writer = ds.writable.getWriter();
    const copy = new Uint8Array(compressed.byteLength);
    copy.set(compressed);
    const writePromise = writer.write(copy).then(() => writer.close()).catch(() => undefined);
    const reader = ds.readable.getReader();
    const chunks: Uint8Array[] = [];
    let total = 0;
    try {
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        if (value) {
          total += value.byteLength;
          if (total > MAX_DECODED_BYTES) {
            void writer.abort().catch(() => undefined);
            await reader.cancel().catch(() => undefined);
            return null;
          }
          chunks.push(value);
        }
      }
    } finally {
      await writePromise;
    }
    const out = new Uint8Array(total);
    let pos = 0;
    for (const c of chunks) {
      out.set(c, pos);
      pos += c.byteLength;
    }
    return out;
  } catch {
    return null;
  }
}

export function wrapAngle(rad: number): number {
  if (!Number.isFinite(rad)) return 0;
  const twoPi = Math.PI * 2;
  return ((((rad + Math.PI) % twoPi) + twoPi) % twoPi) - Math.PI;
}

export function shortestAngleDelta(fromRad: number, toRad: number): number {
  return wrapAngle(toRad - fromRad);
}

/**
 * Encodes a ghost recording into a URL-safe hash string:
 * `#ghost=v1.<mode>.<seed>.<scoreInt>.<c|r><b64url>`
 */
export async function encodeGhostHash(
  rec: GhostRecording,
  opts: { forceRaw?: boolean } = {},
): Promise<string> {
  const packed = packSamples(rec.samples);
  const deflated = opts.forceRaw ? null : await tryDeflateRaw(packed);
  const useDeflate = deflated !== null && deflated.byteLength < packed.byteLength;
  const payload = useDeflate ? deflated : packed;
  const flag = useDeflate ? 'c' : 'r';
  const safeSeed = Number.isFinite(rec.seed) ? Math.max(0, Math.floor(rec.seed) >>> 0) : 0;
  const safeScore = Number.isFinite(rec.scoreInt) ? Math.max(0, Math.floor(rec.scoreInt)) : 0;
  return `${GHOST_HASH_PREFIX}${rec.mode}.${safeSeed}.${safeScore}.${flag}${bytesToBase64Url(payload)}`;
}

export async function decodeGhostHash(hash: string): Promise<GhostRecording | null> {
  if (typeof hash !== 'string') return null;
  const trimmed = hash.trim();
  if (!trimmed.startsWith(GHOST_HASH_PREFIX)) return null;
  const body = trimmed.slice(GHOST_HASH_PREFIX.length);
  if (body.length > 24_000) return null;
  const parts = body.split('.');
  if (parts.length !== 4) return null;
  const [modeRaw, seedRaw, scoreRaw, payloadRaw] = parts;
  if (!modeRaw || !seedRaw || !scoreRaw || !payloadRaw || payloadRaw.length < 2) return null;
  if (!VALID_MODES.has(modeRaw as GameModeId)) return null;
  if (!/^\d+$/.test(seedRaw) || !/^\d+$/.test(scoreRaw)) return null;
  const seed = Number(seedRaw);
  const scoreInt = Number(scoreRaw);
  if (!Number.isSafeInteger(seed) || seed > 0xffffffff || !Number.isSafeInteger(scoreInt)) return null;

  const flag = payloadRaw[0];
  if (flag !== 'c' && flag !== 'r') return null;
  const rawBytes = base64UrlToBytes(payloadRaw.slice(1));
  if (!rawBytes) return null;

  const unpackedBytes = flag === 'c' ? await tryInflateRaw(rawBytes) : rawBytes;
  if (!unpackedBytes) return null;
  const samples = unpackSamples(unpackedBytes);
  if (!samples) return null;

  return {
    mode: modeRaw as GameModeId,
    seed,
    scoreInt,
    samples,
  };
}

export class GhostRecorder {
  private accumSec = 0;
  private samples: GhostSample[] = [];
  private mode: GameModeId = 'cardio';
  private seed = 0;

  reset(mode: GameModeId, seed: number): void {
    this.mode = mode;
    this.seed = seed;
    this.accumSec = GHOST_SAMPLE_DT; // capture frame 0 immediately
    this.samples = [];
  }

  record(dt: number, x: number, y: number, z: number, yaw: number, pose: SkaterPoseState): void {
    if (this.samples.length >= MAX_GHOST_SAMPLES) return;
    if (!Number.isFinite(dt) || dt < 0) return;
    if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z) || !Number.isFinite(yaw)) return;
    this.accumSec = Math.min(this.accumSec + dt, GHOST_SAMPLE_DT * 2);
    while (this.accumSec + 1e-6 >= GHOST_SAMPLE_DT && this.samples.length < MAX_GHOST_SAMPLES) {
      this.accumSec -= GHOST_SAMPLE_DT;
      this.samples.push({ x, y, z, yaw: wrapAngle(yaw), pose: poseToCode(pose) });
    }
  }

  finish(scoreInt: number): GhostRecording {
    return {
      mode: this.mode,
      seed: this.seed,
      scoreInt: Math.max(0, Math.floor(scoreInt)),
      samples: [...this.samples],
    };
  }

  getSampleCount(): number {
    return this.samples.length;
  }
}

export class GhostPlayer {
  private recording: GhostRecording | null = null;

  load(rec: GhostRecording | null): void {
    this.recording = rec;
  }

  hasGhost(): boolean {
    return Boolean(this.recording && this.recording.samples.length > 0);
  }

  getMetadata(): { mode: GameModeId; seed: number; scoreInt: number } | null {
    if (!this.recording) return null;
    return {
      mode: this.recording.mode,
      seed: this.recording.seed,
      scoreInt: this.recording.scoreInt,
    };
  }

  sample(elapsedSec: number): GhostFrame {
    const rec = this.recording;
    if (!rec || rec.samples.length === 0 || elapsedSec < 0) {
      return { visible: false, x: 0, y: 0, z: 0, yaw: 0, pose: 0 };
    }
    const fIdx = elapsedSec * GHOST_SAMPLE_HZ;
    const i0 = Math.min(rec.samples.length - 1, Math.floor(fIdx));
    const i1 = Math.min(rec.samples.length - 1, i0 + 1);
    const t = Math.max(0, Math.min(1, fIdx - i0));
    const a = rec.samples[i0];
    const b = rec.samples[i1];
    if (!a || !b) {
      return { visible: false, x: 0, y: 0, z: 0, yaw: 0, pose: 0 };
    }
    const yaw = wrapAngle(a.yaw + shortestAngleDelta(a.yaw, b.yaw) * t);
    return {
      visible: true,
      x: a.x + (b.x - a.x) * t,
      y: a.y + (b.y - a.y) * t,
      z: a.z + (b.z - a.z) * t,
      yaw,
      pose: a.pose,
    };
  }
}
