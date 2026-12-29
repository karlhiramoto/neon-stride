import { SeededRandom } from './prng';
import type { Vec3 } from './types';

export interface TrackFrame {
  s: number;
  pos: Vec3;
  tangent: Vec3;
  right: Vec3;
  up: Vec3;
  /** Signed horizontal curvature (rad/m). Positive curves right, negative left. */
  curvature: number;
  /** Road pitch angle in radians (negative = downhill). */
  slope: number;
  /** Banking angle in radians derived from curvature. */
  bankAngle: number;
  width: number;
}

export interface TrackSplineOptions {
  seed: number;
  lengthM: number;
  stepM?: number;
  width: number;
  baseSlopeDeg: number; // e.g. 0 for flat cardio, -13 for downhill
  slopeVarianceDeg?: number;
  curveSharpness: number; // 0 = straight, ~1 = balanced, >1.4 = aggressive
  hairpinFrequency: number;
  maxCurvature?: number; // rad/m safety cap
  maxBankRad?: number;
}

function normalize(v: Vec3): Vec3 {
  const len = Math.hypot(v.x, v.y, v.z);
  if (len < 1e-8) return { x: 0, y: 0, z: -1 };
  return { x: v.x / len, y: v.y / len, z: v.z / len };
}

function cross(a: Vec3, b: Vec3): Vec3 {
  return {
    x: a.y * b.z - a.z * b.y,
    y: a.z * b.x - a.x * b.z,
    z: a.x * b.y - a.y * b.x,
  };
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function lerpVec(a: Vec3, b: Vec3, t: number): Vec3 {
  return {
    x: lerp(a.x, b.x, t),
    y: lerp(a.y, b.y, t),
    z: lerp(a.z, b.z, t),
  };
}

/**
 * Deterministic arc-length-parameterized 3D curved & sloped centerline spline.
 * Precomputes orthonormal Frenet-like road frames so both the 60 Hz physics
 * simulation and the 3D track mesh builder share exact world geometry.
 */
export class TrackSpline {
  readonly lengthM: number;
  readonly stepM: number;
  readonly width: number;
  readonly frames: TrackFrame[];

  constructor(opts: TrackSplineOptions) {
    this.lengthM = Math.max(50, Number.isFinite(opts.lengthM) ? opts.lengthM : 50);
    const rawStep = opts.stepM ?? 4.0;
    this.stepM = Number.isFinite(rawStep) && rawStep >= 0.5 ? rawStep : 4.0;
    this.width = Math.max(2.5, Number.isFinite(opts.width) ? opts.width : 10.0);
    const rng = new SeededRandom(opts.seed);
    const maxCurv = opts.maxCurvature ?? 0.0175; // ~57m min turning radius
    const maxBank = opts.maxBankRad ?? 0.24;
    const baseSlopeRad = (opts.baseSlopeDeg * Math.PI) / 180;
    const slopeVarRad = ((opts.slopeVarianceDeg ?? 0) * Math.PI) / 180;

    // Harmonic curvature waves + occasional switchback pulses
    const phase1 = rng.range(0, Math.PI * 2);
    const phase2 = rng.range(0, Math.PI * 2);
    const phaseSlope = rng.range(0, Math.PI * 2);
    const freqScale = Math.max(0.25, opts.hairpinFrequency);

    // Pre-place hairpin centers along the course (leave first 90m calm for onboarding)
    const hairpins: Array<{ center: number; width: number; strength: number }> = [];
    if (opts.curveSharpness > 0.05 && opts.hairpinFrequency > 0.05) {
      let cursor = 135;
      let sign = rng.chance(0.5) ? 1 : -1;
      while (cursor < this.lengthM - 110) {
        const spacing = rng.range(165, 265) / freqScale;
        hairpins.push({
          center: cursor,
          width: rng.range(26, 42),
          strength: sign * rng.range(0.009, 0.016) * opts.curveSharpness,
        });
        sign = -sign;
        cursor += spacing;
      }
    }

    const numSteps = Math.ceil(this.lengthM / this.stepM) + 1;
    const rawCurv: number[] = new Array<number>(numSteps).fill(0);
    const rawSlope: number[] = new Array<number>(numSteps).fill(baseSlopeRad);

    for (let i = 0; i < numSteps; i += 1) {
      const s = Math.min(this.lengthM, i * this.stepM);
      // Smooth launch ramp for first 70m
      const startRamp = Math.min(1, s / 70);
      // Smooth finish straight for last 60m
      const endRamp = Math.min(1, (this.lengthM - s) / 60);
      const envelope = startRamp * startRamp * endRamp;

      let k =
        (Math.sin(s * 0.0085 * freqScale + phase1) * 0.0042 +
          Math.sin(s * 0.019 * freqScale + phase2) * 0.0024) *
        opts.curveSharpness;

      for (const hp of hairpins) {
        const d = (s - hp.center) / hp.width;
        if (Math.abs(d) < 3.0) {
          k += hp.strength * Math.exp(-d * d);
        }
      }

      k = Math.max(-maxCurv, Math.min(maxCurv, k * envelope));
      rawCurv[i] = k;

      const slopeWave =
        Math.sin(s * 0.011 + phaseSlope) * slopeVarRad * Math.min(1, s / 40);
      rawSlope[i] = baseSlopeRad + slopeWave;
    }

    // Integrate positions & orthonormal frames along arc length
    this.frames = [];
    let x = 0;
    let y = 0;
    let z = 0;
    let yaw = 0; // 0 faces -Z; positive yaw turns right (+X)

    for (let i = 0; i < numSteps; i += 1) {
      const s = Math.min(this.lengthM, i * this.stepM);
      const curvature = rawCurv[i] ?? 0;
      const slope = rawSlope[i] ?? baseSlopeRad;

      const cosS = Math.cos(slope);
      const tangent = normalize({
        x: Math.sin(yaw) * cosS,
        y: Math.sin(slope),
        z: -Math.cos(yaw) * cosS,
      });

      const worldUp: Vec3 = { x: 0, y: 1, z: 0 };
      const rightFlat = normalize(cross(tangent, worldUp));
      const upFlat = normalize(cross(rightFlat, tangent));

      // Bank inward into the curve: positive curvature turns right (+rightFlat),
      // so inner (right) edge drops and `up` tilts toward +rightFlat (turn center).
      const bankAngle = Math.max(-maxBank, Math.min(maxBank, curvature * 13.0));
      const cosB = Math.cos(bankAngle);
      const sinB = Math.sin(bankAngle);
      const right = normalize({
        x: rightFlat.x * cosB - upFlat.x * sinB,
        y: rightFlat.y * cosB - upFlat.y * sinB,
        z: rightFlat.z * cosB - upFlat.z * sinB,
      });
      const up = normalize(cross(right, tangent));

      this.frames.push({
        s,
        pos: { x, y, z },
        tangent,
        right,
        up,
        curvature,
        slope,
        bankAngle,
        width: this.width,
      });

      const ds = i === numSteps - 1 ? 0 : Math.min(this.stepM, this.lengthM - s);
      x += tangent.x * ds;
      y += tangent.y * ds;
      z += tangent.z * ds;
      yaw += curvature * ds;
    }
  }

  sample(s: number): TrackFrame {
    const safeS = Number.isFinite(s) ? s : 0;
    const clampedS = Math.max(0, Math.min(this.lengthM, safeS));
    const fIdx = clampedS / this.stepM;
    const i0 = Math.min(this.frames.length - 1, Math.floor(fIdx));
    const i1 = Math.min(this.frames.length - 1, i0 + 1);
    const a = this.frames[i0];
    const b = this.frames[i1];
    if (!a || !b || i0 === i1) {
      const f = a ?? (this.frames[0] as TrackFrame);
      return {
        ...f,
        pos: { ...f.pos },
        tangent: { ...f.tangent },
        right: { ...f.right },
        up: { ...f.up },
      };
    }
    const span = Math.max(1e-6, b.s - a.s);
    const t = Math.max(0, Math.min(1, (clampedS - a.s) / span));

    const tangent = normalize(lerpVec(a.tangent, b.tangent, t));
    const rightRaw = lerpVec(a.right, b.right, t);
    // Re-orthogonalize right against tangent for strict orthonormality
    const proj =
      rightRaw.x * tangent.x + rightRaw.y * tangent.y + rightRaw.z * tangent.z;
    const right = normalize({
      x: rightRaw.x - tangent.x * proj,
      y: rightRaw.y - tangent.y * proj,
      z: rightRaw.z - tangent.z * proj,
    });
    const up = normalize(cross(right, tangent));

    return {
      s: clampedS,
      pos: lerpVec(a.pos, b.pos, t),
      tangent,
      right,
      up,
      curvature: lerp(a.curvature, b.curvature, t),
      slope: lerp(a.slope, b.slope, t),
      bankAngle: lerp(a.bankAngle, b.bankAngle, t),
      width: lerp(a.width, b.width, t),
    };
  }

  trackToWorld(s: number, lateral: number, height = 0): Vec3 {
    const f = this.sample(s);
    return {
      x: f.pos.x + f.right.x * lateral + f.up.x * height,
      y: f.pos.y + f.right.y * lateral + f.up.y * height,
      z: f.pos.z + f.right.z * lateral + f.up.z * height,
    };
  }

  /**
   * Projects a world position back onto the nearest spline frame within a search hint.
   */
  worldToTrack(world: Vec3, hintS?: number): { s: number; lateral: number; height: number } {
    let startIdx = 0;
    let endIdx = this.frames.length - 1;
    if (hintS !== undefined && Number.isFinite(hintS)) {
      const center = Math.floor(Math.max(0, Math.min(this.lengthM, hintS)) / this.stepM);
      startIdx = Math.max(0, center - 12);
      endIdx = Math.min(this.frames.length - 1, center + 12);
    }

    let bestIdx = startIdx;
    let bestDistSq = Infinity;
    for (let i = startIdx; i <= endIdx; i += 1) {
      const p = this.frames[i]?.pos;
      if (!p) continue;
      const dx = world.x - p.x;
      const dy = world.y - p.y;
      const dz = world.z - p.z;
      const dSq = dx * dx + dy * dy + dz * dz;
      if (dSq < bestDistSq) {
        bestDistSq = dSq;
        bestIdx = i;
      }
    }

    const base = this.frames[bestIdx] ?? (this.frames[0] as TrackFrame);
    const rx = world.x - base.pos.x;
    const ry = world.y - base.pos.y;
    const rz = world.z - base.pos.z;
    const ds = rx * base.tangent.x + ry * base.tangent.y + rz * base.tangent.z;
    const refinedS = Math.max(0, Math.min(this.lengthM, base.s + ds));
    const rf = this.sample(refinedS);
    const dx = world.x - rf.pos.x;
    const dy = world.y - rf.pos.y;
    const dz = world.z - rf.pos.z;
    const lateral = dx * rf.right.x + dy * rf.right.y + dz * rf.right.z;
    const height = dx * rf.up.x + dy * rf.up.y + dz * rf.up.z;
    return { s: refinedS, lateral, height };
  }

  /**
   * Returns the signed curvature with largest magnitude within [s, s + lookaheadM].
   */
  lookaheadMaxCurvature(s: number, lookaheadM: number): number {
    const safeS = Number.isFinite(s) ? s : 0;
    const safeLook = Number.isFinite(lookaheadM) ? Math.max(0, lookaheadM) : 0;
    const start = Math.max(0, Math.min(this.lengthM, safeS));
    const end = Math.max(start, Math.min(this.lengthM, start + safeLook));
    let peak = this.sample(start).curvature;
    const step = 6;
    for (let cur = start + step; cur < end; cur += step) {
      const k = this.sample(cur).curvature;
      if (Math.abs(k) > Math.abs(peak)) {
        peak = k;
      }
    }
    const endK = this.sample(end).curvature;
    if (Math.abs(endK) > Math.abs(peak)) {
      peak = endK;
    }
    return peak;
  }
}
