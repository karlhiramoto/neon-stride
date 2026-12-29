import { describe, expect, it } from 'vitest';
import {
  computeTiltSteer,
  extractAxisDeg,
  normalizeScreenAngle,
  TiltController,
} from '../src/game/input/TiltController';

describe('TiltController & Orientation Mapping', () => {
  it('normalizes screen angles cleanly including wrap and non-finite inputs', () => {
    expect(normalizeScreenAngle(0)).toBe(0);
    expect(normalizeScreenAngle(90)).toBe(90);
    expect(normalizeScreenAngle(-90)).toBe(270);
    expect(normalizeScreenAngle(270)).toBe(270);
    expect(normalizeScreenAngle(180)).toBe(180);
    expect(normalizeScreenAngle(450)).toBe(90);
    expect(normalizeScreenAngle(-180)).toBe(180);
    expect(normalizeScreenAngle(Number.NaN)).toBe(0);
    expect(normalizeScreenAngle(Number.POSITIVE_INFINITY)).toBe(0);
  });

  it('compensates tilt axis consistently across all 4 screen orientations and guards NaN', () => {
    expect(extractAxisDeg(15, 25, 0)).toBe(15);
    expect(extractAxisDeg(15, 25, 90)).toBe(25);
    expect(extractAxisDeg(15, 25, -90)).toBe(-25);
    expect(extractAxisDeg(15, 25, 180)).toBe(-15);
    expect(extractAxisDeg(Number.NaN, Number.POSITIVE_INFINITY, 0)).toBe(0);
    expect(extractAxisDeg(Number.NaN, Number.NEGATIVE_INFINITY, 90)).toBe(0);
  });

  it('applies deadzone, +/-1 clamp, sensitivity clamps, and low-pass smoothing', () => {
    expect(
      computeTiltSteer({
        gamma: 2.5,
        beta: 0,
        screenAngle: 0,
        neutralDeg: 0,
        sensitivity: 1.0,
        prevSmoothed: 0,
      }).steer,
    ).toBe(0);

    const posStep = computeTiltSteer({
      gamma: 28,
      beta: 0,
      screenAngle: 0,
      neutralDeg: 0,
      sensitivity: 1.0,
      prevSmoothed: 0,
    });
    expect(posStep.steer).toBeCloseTo(0.22, 4);

    // Negative full clamp & sensitivity bounds (>1.8 clamped to 1.8, <0.6 clamped to 0.6)
    let neg = 0;
    for (let i = 0; i < 40; i += 1) {
      neg = computeTiltSteer({
        gamma: -60,
        beta: 0,
        screenAngle: 0,
        neutralDeg: 0,
        sensitivity: 5.0,
        prevSmoothed: neg,
      }).steer;
    }
    expect(neg).toBeGreaterThanOrEqual(-1.0);
    expect(neg).toBeLessThan(-0.99);

    const lowSens = computeTiltSteer({
      gamma: 16,
      beta: 0,
      screenAngle: 0,
      neutralDeg: 0,
      sensitivity: 0.1,
      prevSmoothed: 0,
    });
    const clampedLow = computeTiltSteer({
      gamma: 16,
      beta: 0,
      screenAngle: 0,
      neutralDeg: 0,
      sensitivity: 0.6,
      prevSmoothed: 0,
    });
    expect(lowSens.steer).toBeCloseTo(clampedLow.steer, 6);
  });

  it('supports clamped 1-tap neutral calibration and non-finite sample safety', () => {
    const ctrl = new TiltController();
    ctrl.applySample(0, 18, 90);
    ctrl.calibrateNeutral(90);
    expect(ctrl.getNeutralDeg()).toBe(18);
    expect(ctrl.applySample(0, 18, 90)).toBe(0);
    expect(ctrl.applySample(0, 38, 90)).toBeGreaterThan(0.1);

    ctrl.applySample(Number.NaN, 80, 90);
    ctrl.calibrateNeutral(90);
    expect(ctrl.getNeutralDeg()).toBe(45);
  });

  it('cancels late iOS requestPermission resolution after disable()', async () => {
    const origWindow = (globalThis as { window?: unknown }).window;
    const deferred: { resolve: (v: 'granted' | 'denied') => void } = {
      resolve: () => {},
    };
    const listeners = new Map<string, Set<unknown>>();
    (globalThis as { window: unknown }).window = {
      DeviceOrientationEvent: {
        requestPermission: () =>
          new Promise<'granted' | 'denied'>((resolve) => {
            deferred.resolve = resolve;
          }),
      },
      addEventListener: (name: string, fn: unknown) => {
        if (!listeners.has(name)) listeners.set(name, new Set());
        listeners.get(name)?.add(fn);
      },
      removeEventListener: (name: string, fn: unknown) => {
        listeners.get(name)?.delete(fn);
      },
    };
    try {
      const ctrl = new TiltController();
      const pending = ctrl.enable();
      ctrl.disable();
      deferred.resolve('granted');
      const res = await pending;
      expect(res).toEqual({ ok: false, reason: 'cancelled' });
      expect(listeners.get('deviceorientation')?.size ?? 0).toBe(0);
    } finally {
      (globalThis as { window?: unknown }).window = origWindow;
    }
  });
});
