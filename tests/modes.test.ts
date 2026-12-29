import { describe, expect, it } from 'vitest';
import { DEFAULT_TUNING, mergeTuning } from '../src/game/core/TuningConfig';
import { launchFromRamp, triggerWipeout } from '../src/game/core/SkaterPhysics';
import { EMPTY_INPUT, FIXED_DT, type TrickEvent } from '../src/game/core/types';
import { DownhillBombMode } from '../src/game/modes/DownhillBombMode';
import { FigureFreestyleMode } from '../src/game/modes/FigureFreestyleMode';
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

describe('FigureFreestyleMode', () => {
  it('passes geometry audit across multiple seeds, preserves determinism/cloning, and clamps 3-judge scores to 1.0..10.0', () => {
    for (const seed of [7, 42, 20261229]) {
      const m = new FigureFreestyleMode();
      m.init(seed, DEFAULT_TUNING);
      expect(m.auditGeometry()).toEqual([]);
    }

    const mode = new FigureFreestyleMode();
    const twin = new FigureFreestyleMode();
    const cfg = mergeTuning(DEFAULT_TUNING, { figure: { durationSec: 14 } });
    mode.init(42, cfg);
    twin.init(42, cfg);
    for (let i = 0; i < 60 * 15; i += 1) {
      const obs = mode.getObservation();
      const inp = {
        ...EMPTY_INPUT,
        steer: 0.35,
        jumpPressed: i % 120 === 20,
        spinDir: !obs.grounded || obs.inSpotlight ? (1 as const) : (0 as const),
        powerslideHeld: Boolean(obs.finaleActive && obs.inFinaleZone),
      };
      mode.step(FIXED_DT, inp);
      twin.step(FIXED_DT, inp);
      if (mode.isFinished()) break;
    }
    expect(mode.isFinished()).toBe(true);
    expect(mode.skater.score).toBe(twin.skater.score);
    const snap = mode.getRenderSnapshot();
    const r0 = snap.rinkElements.find((e) => e.kind === 'ribbon');
    if (r0?.points[0]) {
      const origX = r0.points[0].x;
      r0.points[0].x = 999999;
      expect(mode.getRenderSnapshot().rinkElements.find((e) => e.kind === 'ribbon')?.points[0]?.x).toBe(origX);
    }
    const res = mode.buildResult();
    const js = res.judgeScores;
    expect(js).toBeDefined();
    if (!js) return;
    expect(js.technical).toBeGreaterThanOrEqual(1.0);
    expect(js.technical).toBeLessThanOrEqual(10.0);
    expect(js.flow).toBeGreaterThanOrEqual(1.0);
    expect(js.flow).toBeLessThanOrEqual(10.0);
    expect(js.style).toBeGreaterThanOrEqual(1.0);
    expect(js.style).toBeLessThanOrEqual(10.0);
    expect(js.total).toBeGreaterThanOrEqual(3.0);
    expect(js.total).toBeLessThanOrEqual(30.0);
    expect(['S+', 'S', 'A', 'B', 'C']).toContain(js.grade);
  });

  it('activates finale zone during final 10 seconds and credits finale stop powerslide', () => {
    const mode = new FigureFreestyleMode();
    mode.init(99, mergeTuning(DEFAULT_TUNING, { figure: { durationSec: 12 } }));
    let sawFinale = false;
    for (let i = 0; i < 60 * 13; i += 1) {
      if (mode.skater.elapsedSec >= 2.2 && !mode.isFinished()) {
        // Place skater inside center finale zone to verify trigger deterministically
        mode.skater.x = 0;
        mode.skater.z = 0;
      }
      mode.step(FIXED_DT, {
        ...EMPTY_INPUT,
        steer: 0.8,
        powerslideHeld: mode.skater.elapsedSec >= 2.3,
      });
      if (mode.getHudState().finaleActive) sawFinale = true;
      if (mode.isFinished()) break;
    }
    expect(sawFinale).toBe(true);
    expect(mode.buildResult().finaleStopTriggered).toBe(true);
  });
});

describe('DownhillBombMode', () => {
  it('passes geometry audit across multiple seeds, narrow widths, and finishes with 3 monotonic splits', () => {
    for (const seed of [13, 42, 20261229]) {
      const m = new DownhillBombMode();
      m.init(seed, DEFAULT_TUNING);
      expect(m.auditGeometry()).toEqual([]);
    }
    for (const w of [2.5, 3.0, 4.0]) {
      const m = new DownhillBombMode();
      m.init(42, mergeTuning(DEFAULT_TUNING, { downhill: { trackWidth: w } }));
      expect(m.auditGeometry()).toEqual([]);
    }

    const mode = new DownhillBombMode();
    const twin = new DownhillBombMode();
    const cfg = mergeTuning(DEFAULT_TUNING, { downhill: { courseLengthM: 600 } });
    mode.init(42, cfg);
    twin.init(42, cfg);
    let skidChecked = false;
    for (let i = 0; i < 60 * 55; i += 1) {
      const inp = {
        ...EMPTY_INPUT,
        steer: i < 110 ? 0.8 : 0,
        powerslideHeld: i < 110,
        duckHeld: i >= 120 && i % 120 < 80,
      };
      mode.step(FIXED_DT, inp);
      twin.step(FIXED_DT, inp);
      if (i === 100) {
        const midSnap = mode.getRenderSnapshot();
        expect(midSnap.skidMarks.length).toBeGreaterThan(0);
        const firstSkid = midSnap.skidMarks[0];
        if (firstSkid) {
          const origX = firstSkid.x;
          firstSkid.x = 999999;
          expect(mode.getRenderSnapshot().skidMarks[0]?.x).toBe(origX);
        }
        skidChecked = true;
      }
      if (mode.isFinished()) break;
    }
    expect(skidChecked).toBe(true);
    expect(mode.isFinished()).toBe(true);
    expect(mode.skater.score).toBe(twin.skater.score);
    const res = mode.buildResult();
    expect(res.completed).toBe(true);
    expect(res.sectorSplitsMs?.length).toBe(3);
    expect((res.sectorSplitsMs?.[1] ?? 0) >= (res.sectorSplitsMs?.[0] ?? 0)).toBe(true);
    expect((res.sectorSplitsMs?.[2] ?? 0) >= (res.sectorSplitsMs?.[1] ?? 0)).toBe(true);
    expect(res.downhillTimeMs).toBeGreaterThanOrEqual(1000);
    const hud = mode.getHudState();
    if (hud.callouts[0]) {
      const origLabel = hud.callouts[0].label;
      hud.callouts[0].label = 'MUTATED';
      expect(mode.getHudState().callouts[0]?.label).toBe(origLabel);
    }
    if (res.sectorSplitsMs) {
      res.sectorSplitsMs[0] = 999999;
      expect(mode.buildResult().sectorSplitsMs?.[0]).not.toBe(999999);
    }
  });

  it('enforces Downhill 165s DNF cap with non-completed result and monotonic time', () => {
    const mode = new DownhillBombMode();
    mode.init(42, mergeTuning(DEFAULT_TUNING, { downhill: { courseLengthM: 2600 } }));
    mode.skater.elapsedSec = 165.0;
    mode.skater.s = 400;
    mode.step(FIXED_DT, EMPTY_INPUT);
    expect(mode.isFinished()).toBe(true);
    const res = mode.buildResult();
    expect(res.completed).toBe(false);
    expect(res.survived).toBe(false);
    expect(res.downhillTimeMs).toBeGreaterThanOrEqual(160_000);
  });
});
