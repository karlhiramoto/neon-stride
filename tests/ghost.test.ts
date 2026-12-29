import { describe, expect, it, vi } from 'vitest';
import { getDailyChallengeInfo, getDailySeed } from '../src/game/social/DailyChallenge';
import {
  decodeGhostHash,
  encodeGhostHash,
  GhostPlayer,
  GhostRecorder,
  MAX_DECODED_BYTES,
  MAX_GHOST_SAMPLES,
  shortestAngleDelta,
  wrapAngle,
} from '../src/game/social/GhostCodec';
import { formatScorecardText, shareScorecardText } from '../src/game/social/ShareCard';

describe('DailyChallenge, GhostCodec & ShareCard', () => {
  it('produces deterministic UTC daily challenge numbers and handles invalid/pre-epoch inputs', () => {
    const a = getDailyChallengeInfo('2026-12-29');
    const b = getDailyChallengeInfo(new Date('2026-12-29T23:59:59Z'));
    const next = getDailyChallengeInfo('2026-12-30');
    expect(a.challengeNumber).toBe(b.challengeNumber);
    expect(a.seeds).toEqual(b.seeds);
    expect(next.challengeNumber).toBe(a.challengeNumber + 1);
    expect(getDailySeed('cardio', '2026-12-29')).not.toBe(getDailySeed('downhill', '2026-12-29'));
    // Pre-epoch clamps safely to 1
    expect(getDailyChallengeInfo('2025-12-01').challengeNumber).toBe(1);
    // Invalid date/string never throws
    expect(getDailyChallengeInfo('bad-date').utcDate).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(getDailyChallengeInfo(new Date('invalid')).utcDate).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it('round-trips 10Hz ghost recordings with quantization fidelity under deflate-raw and raw fallback', async () => {
    const rec = new GhostRecorder();
    rec.reset('cardio', 4242);
    for (let i = 0; i < 3600; i += 1) {
      const t = i / 60;
      const x = Math.sin(t * 0.6) * 4;
      const y = Math.max(0, Math.sin(t * 3) * 0.8);
      const z = -t * 25;
      const yaw = Math.sin(t * 0.8) * Math.PI * 0.9;
      rec.record(1 / 60, x, y, z, yaw, i % 120 < 30 ? 'powerslide' : 'stride');
    }
    expect(rec.getSampleCount()).toBe(601);
    const ghost = rec.finish(345600);

    const compressedHash = await encodeGhostHash(ghost);
    expect(compressedHash.startsWith('#ghost=v1.cardio.4242.345600.')).toBe(true);
    expect(compressedHash.length).toBeLessThan(6500);

    const decoded = await decodeGhostHash(compressedHash);
    expect(decoded).not.toBeNull();
    expect(decoded?.mode).toBe('cardio');
    expect(decoded?.seed).toBe(4242);
    expect(decoded?.scoreInt).toBe(345600);
    expect(decoded?.samples.length).toBe(601);
    // Fidelity check against original samples
    for (const idx of [0, 150, 300, 599]) {
      const orig = ghost.samples[idx];
      const got = decoded?.samples[idx];
      expect(orig).toBeDefined();
      expect(got).toBeDefined();
      if (!orig || !got) continue;
      expect(got.x).toBeCloseTo(orig.x, 1);
      expect(got.y).toBeCloseTo(orig.y, 1);
      expect(got.z).toBeCloseTo(orig.z, 1);
      expect(Math.abs(shortestAngleDelta(orig.yaw, got.yaw))).toBeLessThan(0.02);
      expect(got.pose).toBe(orig.pose);
    }

    const rawHash = await encodeGhostHash(ghost, { forceRaw: true });
    expect(rawHash).toContain('.r');
    const decodedRaw = await decodeGhostHash(rawHash);
    expect(decodedRaw?.samples.length).toBe(601);
  });

  it('guards wrapAngle(+-Infinity), non-finite samples, MAX_GHOST_SAMPLES cap, and player bounds', async () => {
    expect(wrapAngle(Infinity)).toBe(0);
    expect(wrapAngle(-Infinity)).toBe(0);
    expect(wrapAngle(NaN)).toBe(0);

    const rec = new GhostRecorder();
    rec.reset('downhill', 9);
    rec.record(-1, 1, 1, 1, 0, 'stride'); // negative dt ignored
    rec.record(NaN, 1, 1, 1, 0, 'stride');
    rec.record(0.016, NaN, 0, 0, 0, 'stride');
    for (let i = 0; i < MAX_GHOST_SAMPLES + 50; i += 1) {
      rec.record(0.1, i * 0.1, 0, -i, 0, 'stride');
    }
    expect(rec.getSampleCount()).toBe(MAX_GHOST_SAMPLES);

    const player = new GhostPlayer();
    expect(player.sample(0).visible).toBe(false);
    player.load({
      mode: 'figure',
      seed: 1,
      scoreInt: 26,
      samples: [
        { x: 0, y: 0, z: 0, yaw: Math.PI - 0.1, pose: 1 },
        { x: 2, y: 1, z: -2, yaw: -Math.PI + 0.1, pose: 4 },
      ],
    });
    expect(player.sample(-1).visible).toBe(false);
    expect(Math.abs(shortestAngleDelta(Math.PI - 0.1, -Math.PI + 0.1))).toBeCloseTo(0.2, 5);
    const mid = player.sample(0.05);
    expect(mid.visible).toBe(true);
    expect(mid.x).toBeCloseTo(1, 3);
    expect(Math.abs(mid.yaw)).toBeGreaterThan(3.1);
    expect(player.sample(999).x).toBeCloseTo(2, 3);

    // Non-finite inputs passed straight to encodeGhostHash are sanitized
    const safeHash = await encodeGhostHash({
      mode: 'cardio',
      seed: NaN,
      scoreInt: Infinity,
      samples: [{ x: NaN, y: Infinity, z: -Infinity, yaw: Infinity, pose: 99 }],
    });
    const safeDec = await decodeGhostHash(safeHash);
    expect(safeDec?.scoreInt).toBe(0);
    expect(safeDec?.samples[0]?.pose).toBe(7);
  });

  it('rejects malformed, embedded, uint32-overflow, %4===1, oversized, and decompression-bomb hashes', async () => {
    expect(await decodeGhostHash('')).toBeNull();
    expect(await decodeGhostHash('prefix#ghost=v1.cardio.1.1.rAA')).toBeNull();
    expect(await decodeGhostHash('#ghost=v1.bogus.1.1.rAA')).toBeNull();
    expect(await decodeGhostHash('#ghost=v1.cardio.abc.1.rAA')).toBeNull();
    expect(await decodeGhostHash('#ghost=v1.cardio.4294967296.1.rAA')).toBeNull(); // > uint32
    expect(await decodeGhostHash('#ghost=v1.cardio.1.1.xAA')).toBeNull();
    expect(await decodeGhostHash('#ghost=v1.cardio.1.1.rA')).toBeNull(); // length % 4 === 1
    expect(await decodeGhostHash('#ghost=v1.cardio.1.1.r!!!')).toBeNull();
    expect(await decodeGhostHash(`#ghost=v1.cardio.1.1.r${'A'.repeat(MAX_DECODED_BYTES * 2)}`)).toBeNull();
    expect(await decodeGhostHash('#ghost=v1.cardio.1.1.rAA')).toBeNull();
    expect(await decodeGhostHash('#ghost=v1.cardio.1.1.cAAAA')).toBeNull();

    // Real deflate-raw decompression bomb expanding 32 KB of zeros (> MAX_DECODED_BYTES)
    const zeros = new Uint8Array(32_768);
    const cs = new CompressionStream('deflate-raw');
    const w = cs.writable.getWriter();
    void w.write(zeros).then(() => w.close());
    const reader = cs.readable.getReader();
    const parts: Uint8Array[] = [];
    let len = 0;
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      if (value) {
        parts.push(value);
        len += value.byteLength;
      }
    }
    const bombBytes = new Uint8Array(len);
    let pos = 0;
    for (const p of parts) {
      bombBytes.set(p, pos);
      pos += p.byteLength;
    }
    const bombB64 = Buffer.from(bombBytes).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    expect(await decodeGhostHash(`#ghost=v1.cardio.1.1.c${bombB64}`)).toBeNull();
  });

  it('formats scorecards for all modes and avoids overwriting clipboard on share AbortError', async () => {
    const base = {
      seed: 7,
      completed: true,
      survived: true,
      score: 26800,
      elapsedSec: 75,
      distanceM: 900,
      maxSpeed: 22,
      maxCombo: 10,
      flowTimePct: 40,
      powerslideCount: 3,
      snapBoostCount: 2,
      cleanJumpCount: 4,
      perfectPushCount: 8,
      nearMissCount: 0,
      wipeoutCount: 0,
      maxSingleSpinDeg: 720,
      shieldsRemaining: 3,
      crashHotspots: [],
      creditsEarned: 150,
      moveCounts: { carveFrames: 90, jumpCount: 4, duckFrames: 0, powerslideCount: 3, pushOrSpinCount: 8 },
    };
    const fig = formatScorecardText(
      { ...base, mode: 'figure', judgeScores: { technical: 9, flow: 8.8, style: 9, total: 26.8, grade: 'S', deductions: 0 } },
      { isDaily: true, utcDate: '2026-12-29', streak: 4, ghostUrl: 'https://example.com/#ghost=v1.figure.7.268.cAA' },
    );
    expect(fig).toContain(`Daily #${getDailyChallengeInfo('2026-12-29').challengeNumber}`);
    expect(fig).toContain('26.8 / 30 (S)');
    expect(formatScorecardText({ ...base, mode: 'cardio' })).toContain('Speed Cardio Rush');
    expect(formatScorecardText({ ...base, mode: 'downhill', downhillTimeMs: 74200 })).toContain('74.20s');

    const writeText = vi.fn().mockResolvedValue(undefined);
    const abortErr = Object.assign(new Error('cancelled'), { name: 'AbortError' });
    const origNav = globalThis.navigator;
    Object.defineProperty(globalThis, 'navigator', {
      configurable: true,
      value: { share: vi.fn().mockRejectedValue(abortErr), clipboard: { writeText } },
    });
    try {
      expect(await shareScorecardText('hello')).toBe('cancelled');
      expect(writeText).not.toHaveBeenCalled();
    } finally {
      Object.defineProperty(globalThis, 'navigator', { configurable: true, value: origNav });
    }
  });
});
