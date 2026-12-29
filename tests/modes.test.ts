import { describe, expect, it } from 'vitest';
import { DEFAULT_TUNING, mergeTuning } from '../src/game/core/TuningConfig';
import { launchFromRamp, triggerWipeout } from '../src/game/core/SkaterPhysics';
import { EMPTY_INPUT, FIXED_DT, type TrickEvent } from '../src/game/core/types';
import { SpeedCardioMode } from '../src/game/modes/SpeedCardioMode';

describe('SpeedCardioMode', () => {
  it('passes geometry fairness audit across multiple seeds and densities', () => {
    for (const seed of [1, 42, 1337, 9001, 20261229]) {
      const mode = new SpeedCardioMode();
      mode.init(seed, DEFAULT_TUNING);
      expect(mode.auditGeometry()).toEqual([]);
    }

    const dense = mergeTuning(DEFAULT_TUNING, { cardio: { obstacleDensity: 5.0 } });
    const dm = new SpeedCardioMode();
    dm.init(42, dense);
    expect(dm.auditGeometry()).toEqual([]);

    const narrow = mergeTuning(DEFAULT_TUNING, { cardio: { trackWidth: 3.0 } });
    const nm = new SpeedCardioMode();
    nm.init(42, narrow);
    expect(nm.auditGeometry()).toEqual([]);
  });

  it('produces identical state for identical seeds and transitions through all 3 BPM waves', () => {
    const a = new SpeedCardioMode();
    const b = new SpeedCardioMode();
    a.init(777, DEFAULT_TUNING);
    b.init(777, DEFAULT_TUNING);

    const seenBpm = new Set<number>();
    for (let i = 0; i < 60 * 80; i += 1) {
      // Keep invuln refreshed only in this deterministic wave progression check
      a.skater.invulnTimer = 1.0;
      b.skater.invulnTimer = 1.0;
      const input = { ...EMPTY_INPUT, pushTap: i % 30 === 0 };
      a.step(FIXED_DT, input);
      b.step(FIXED_DT, input);
      seenBpm.add(a.getHudState().bpm);
    }
    expect(a.skater.score).toBe(b.skater.score);
    expect(a.skater.s).toBeCloseTo(b.skater.s, 6);
    expect(seenBpm.has(118)).toBe(true);
    expect(seenBpm.has(132)).toBe(true);
    expect(seenBpm.has(146)).toBe(true);
  });

  it('resets powerslide/spin state on ramp launch and ignores ramps during wipeout', () => {
    const mode = new SpeedCardioMode();
    mode.init(42, DEFAULT_TUNING);
    const events: TrickEvent[] = [];
    mode.skater.powersliding = true;
    mode.skater.slideCharge = 0.8;
    mode.skater.powerslideDir = 1;
    mode.skater.jumpBufferTimer = 0.1;
    mode.skater.airSpinRad = 1.2;

    expect(launchFromRamp(mode.skater, DEFAULT_TUNING.physics, 1.28, events)).toBe(true);
    expect(mode.skater.powersliding).toBe(false);
    expect(mode.skater.slideCharge).toBe(0);
    expect(mode.skater.jumpBufferTimer).toBe(0);
    expect(mode.skater.airSpinRad).toBe(0);

    mode.skater.grounded = true;
    triggerWipeout(mode.skater, DEFAULT_TUNING.physics, 'HIT', events);
    expect(launchFromRamp(mode.skater, DEFAULT_TUNING.physics, 1.28, events)).toBe(false);
  });

  it('exposes cloned expiring skidMarks and ends cleanly on timeout', () => {
    const mode = new SpeedCardioMode();
    mode.init(42, mergeTuning(DEFAULT_TUNING, { cardio: { durationSec: 12 } }));
    let sawHazard = false;
    for (let i = 0; i < 60 * 14; i += 1) {
      const obs = mode.getObservation();
      if (obs.hazards.length > 0) sawHazard = true;
      mode.step(FIXED_DT, { ...EMPTY_INPUT, steer: i < 80 ? 0.8 : 0, powerslideHeld: i < 80 });
      if (mode.isFinished()) break;
    }
    const snap = mode.getRenderSnapshot();
    if (snap.skidMarks[0]) {
      const origX = snap.skidMarks[0].x;
      snap.skidMarks[0].x = 999999;
      expect(mode.getRenderSnapshot().skidMarks[0]?.x).toBe(origX);
    }
    expect(sawHazard).toBe(true);
    expect(mode.isFinished()).toBe(true);
    const res = mode.buildResult();
    expect(res.creditsEarned).toBeGreaterThanOrEqual(15);
    expect(Number.isFinite(res.score)).toBe(true);
  });
});
