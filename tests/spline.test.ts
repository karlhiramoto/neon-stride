import { describe, expect, it } from 'vitest';
import { TrackSpline } from '../src/game/core/TrackSpline';

describe('TrackSpline', () => {
  const spline = new TrackSpline({
    seed: 1337,
    lengthM: 2600,
    width: 10.4,
    baseSlopeDeg: -13,
    slopeVarianceDeg: 3,
    curveSharpness: 1.0,
    hairpinFrequency: 1.0,
  });

  it('maintains finite right-handed orthonormal frames across the entire 2600m descent', () => {
    for (let s = 0; s <= spline.lengthM; s += 25) {
      const f = spline.sample(s);
      const lenT = Math.hypot(f.tangent.x, f.tangent.y, f.tangent.z);
      const lenR = Math.hypot(f.right.x, f.right.y, f.right.z);
      const lenU = Math.hypot(f.up.x, f.up.y, f.up.z);
      expect(lenT).toBeCloseTo(1, 5);
      expect(lenR).toBeCloseTo(1, 5);
      expect(lenU).toBeCloseTo(1, 5);
      const dotTR =
        f.tangent.x * f.right.x + f.tangent.y * f.right.y + f.tangent.z * f.right.z;
      const dotTU =
        f.tangent.x * f.up.x + f.tangent.y * f.up.y + f.tangent.z * f.up.z;
      const dotRU =
        f.right.x * f.up.x + f.right.y * f.up.y + f.right.z * f.up.z;
      expect(Math.abs(dotTR)).toBeLessThan(1e-5);
      expect(Math.abs(dotTU)).toBeLessThan(1e-5);
      expect(Math.abs(dotRU)).toBeLessThan(1e-5);
      expect(Number.isFinite(f.pos.x)).toBe(true);
      expect(Number.isFinite(f.pos.y)).toBe(true);
      expect(Number.isFinite(f.pos.z)).toBe(true);
      expect(Number.isFinite(f.curvature)).toBe(true);
      // Right-handed check: (right x tangent) . up == +1
      const cx = f.right.y * f.tangent.z - f.right.z * f.tangent.y;
      const cy = f.right.z * f.tangent.x - f.right.x * f.tangent.z;
      const cz = f.right.x * f.tangent.y - f.right.y * f.tangent.x;
      const det = cx * f.up.x + cy * f.up.y + cz * f.up.z;
      expect(det).toBeCloseTo(1, 5);
    }
    expect(spline.sample(2600).pos.y).toBeLessThan(-400);
  });

  it('banks inward toward the turn center on curved sections', () => {
    let checkedCurves = 0;
    for (let s = 120; s < 1600; s += 20) {
      const f = spline.sample(s);
      if (Math.abs(f.curvature) > 0.005) {
        // Compute unbanked horizontal right vector = normalize(cross(tangent, worldUp))
        const rx = -f.tangent.z;
        const rz = f.tangent.x;
        const rLen = Math.hypot(rx, rz);
        const dotUpRightFlat = (f.up.x * rx + f.up.z * rz) / rLen;
        // Positive curvature turns right (+rightFlat) -> `up` must tilt toward +rightFlat
        expect(dotUpRightFlat * Math.sign(f.curvature)).toBeGreaterThan(0);
        checkedCurves += 1;
      }
    }
    expect(checkedCurves).toBeGreaterThan(5);
  });

  it('round-trips trackToWorld and worldToTrack accurately including off-hint lookups', () => {
    for (const s of [40, 420, 1280, 2150]) {
      for (const lat of [-3.2, 0, 2.75]) {
        const w = spline.trackToWorld(s, lat, 1.1);
        const proj = spline.worldToTrack(w, s + 18);
        expect(proj.s).toBeCloseTo(s, 1);
        expect(proj.lateral).toBeCloseTo(lat, 1);
        expect(proj.height).toBeCloseTo(1.1, 1);
      }
    }
  });

  it('handles sample bounds, NaN inputs, mutation isolation, and lookahead end sampling', () => {
    const start = spline.sample(0);
    start.pos.x = 999999;
    expect(spline.sample(0).pos.x).toBe(0);
    expect(spline.sample(-50).s).toBe(0);
    expect(spline.sample(99999).s).toBe(spline.lengthM);
    expect(spline.sample(Number.NaN).s).toBe(0);

    const safeSpline = new TrackSpline({
      seed: 7,
      lengthM: 203,
      stepM: 0,
      width: 1,
      baseSlopeDeg: 0,
      curveSharpness: 0,
      hairpinFrequency: 0,
    });
    expect(safeSpline.stepM).toBeGreaterThanOrEqual(0.5);
    expect(safeSpline.width).toBeGreaterThanOrEqual(2.5);
    expect(safeSpline.lookaheadMaxCurvature(100, 3)).toBe(0);
  });

  it('detects upcoming curvature peaks via lookaheadMaxCurvature', () => {
    let foundStrongCurve = false;
    for (let s = 100; s < 1500; s += 40) {
      if (Math.abs(spline.lookaheadMaxCurvature(s, 90)) > 0.008) {
        foundStrongCurve = true;
        break;
      }
    }
    expect(foundStrongCurve).toBe(true);
  });
});
