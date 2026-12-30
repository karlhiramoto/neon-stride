import { describe, expect, it } from 'vitest';
import { DEFAULT_TUNING, mergeTuning, validateTuning } from '../src/game/core/TuningConfig';
import { EMPTY_INPUT, FIXED_DT, type InputFrame } from '../src/game/core/types';
import {
  auditFigureChart,
  FIGURE_DIFFICULTIES,
  FIGURE_ROUTINES,
  generateFigureChart,
  generateFigureTutorialChart,
  getDailyFigureRoutine,
  sampleChoreoPath,
} from '../src/game/modes/FigureChart';
import { FigureFreestyleMode } from '../src/game/modes/FigureFreestyleMode';
import { runHeadlessEpisode } from '../src/game/playtest/HeadlessSimulator';

function pulseLane(lane: 0 | 1 | 2 | 3, hold = false): InputFrame {
  const pressed: [boolean, boolean, boolean, boolean] = [false, false, false, false];
  const held: [boolean, boolean, boolean, boolean] = [false, false, false, false];
  pressed[lane] = true;
  if (hold) held[lane] = true;
  return {
    ...EMPTY_INPUT,
    rhythm: { pressed, held },
  };
}

describe('FigureChart & Choreo Path', () => {
  it('passes chart & path bounds audits across all 3 routines x 3 difficulties x multiple seeds', () => {
    const hw = DEFAULT_TUNING.figure.rinkHalfWidth;
    const hl = DEFAULT_TUNING.figure.rinkHalfLength;
    for (const r of FIGURE_ROUTINES) {
      // Sample 1000 points along the continuous choreographed path
      for (let i = 0; i <= 1000; i += 1) {
        const p = sampleChoreoPath(r.id, i / 1000, hw, hl);
        expect(Number.isFinite(p.x)).toBe(true);
        expect(Number.isFinite(p.z)).toBe(true);
        expect(Number.isFinite(p.heading)).toBe(true);
        expect(Math.abs(p.x)).toBeLessThanOrEqual(hw - 2.0);
        expect(Math.abs(p.z)).toBeLessThanOrEqual(hl - 2.0);
      }
      for (const d of FIGURE_DIFFICULTIES) {
        for (const seed of [1, 42, 20261229]) {
          const chart = generateFigureChart(r.id, d.id, seed, DEFAULT_TUNING);
          const issues = auditFigureChart(chart, r.id, hw, hl, chart.durationSec);
          expect(issues).toEqual([]);
          expect(chart.notes.some((n) => n.kind === 'jump')).toBe(true);
          expect(chart.notes.some((n) => n.kind === 'hold')).toBe(true);
          expect(chart.notes.some((n) => n.kind === 'spin_burst')).toBe(true);
          expect(chart.notes.some((n) => n.kind === 'finale')).toBe(true);
        }
      }
    }
    expect(['midnight_waltz', 'neon_disco', 'hyper_gala']).toContain(getDailyFigureRoutine(42));
  });

  it('validates monotonic Figure timing windows in TuningConfig', () => {
    expect(validateTuning(DEFAULT_TUNING)).toEqual([]);
    const bad = mergeTuning(DEFAULT_TUNING, {
      figure: { perfectWindowSec: 0.2, greatWindowSec: 0.1 },
    });
    expect(validateTuning(bad).length).toBeGreaterThan(0);
  });
});

describe('FigureFreestyleMode (Rhythm & Dance)', () => {
  it('classifies perfect/great/good timing windows with signed early/late offsets and hold completion', () => {
    const mode = new FigureFreestyleMode();
    mode.configureRoutine('midnight_waltz', 'freestyle');
    mode.init(42, DEFAULT_TUNING);

    let sawPerfect = false;
    let sawHoldComplete = false;
    const hitIds = new Set<number>();

    for (let i = 0; i < 60 * 30; i += 1) {
      const obs = mode.getObservation();
      const r = obs.rhythm;
      if (!r) throw new Error('Expected rhythm observation');
      const pressed: [boolean, boolean, boolean, boolean] = [false, false, false, false];
      const held: [boolean, boolean, boolean, boolean] = [false, false, false, false];
      for (const c of r.nextCues) {
        if (c.kind === 'spin_burst') continue;
        if (c.holding) {
          held[c.lane] = true;
          continue;
        }
        if (!hitIds.has(c.id) && Math.abs(c.deltaSec) <= 0.012) {
          pressed[c.lane] = true;
          if (c.kind === 'hold') held[c.lane] = true;
          hitIds.add(c.id);
        }
      }
      const out = mode.step(FIXED_DT, { ...EMPTY_INPUT, rhythm: { pressed, held } });
      if (out.events.some((e) => e.type === 'rhythm_perfect')) sawPerfect = true;
      if (out.events.some((e) => e.type === 'rhythm_hold_complete')) sawHoldComplete = true;
    }

    expect(sawPerfect).toBe(true);
    expect(sawHoldComplete).toBe(true);
    const hud = mode.getHudState().rhythm;
    expect(hud).toBeDefined();
    expect(hud?.perfectCount ?? 0).toBeGreaterThan(8);
    expect(hud?.accuracyPct ?? 0).toBeGreaterThan(95);
    expect(hud?.lastJudgment).not.toBeNull();
  });

  it('penalizes random off-beat mashing via misstep count and Style deduction', () => {
    const mode = new FigureFreestyleMode();
    mode.configureRoutine('neon_disco', 'freestyle');
    mode.init(101, DEFAULT_TUNING);

    for (let i = 0; i < 60 * 25; i += 1) {
      const lane = (i % 4) as 0 | 1 | 2 | 3;
      mode.step(FIXED_DT, i % 4 === 0 ? pulseLane(lane) : EMPTY_INPUT);
    }
    const res = mode.buildResult();
    expect(res.rhythmStats?.missteps ?? 0).toBeGreaterThan(15);
    expect(res.judgeScores?.style ?? 10).toBeLessThan(4.5);
  });

  it('awards Spotlight Spin Burst climax and maintains monotonic skill separation across all 4 personas', () => {
    const seed = 1001;
    const chaos = runHeadlessEpisode({ mode: 'figure', seed, persona: 'chaos_fuzzer', figureRoutine: 'neon_disco', figureDifficulty: 'freestyle' });
    const novice = runHeadlessEpisode({ mode: 'figure', seed, persona: 'casual_novice', figureRoutine: 'neon_disco', figureDifficulty: 'freestyle' });
    const skilled = runHeadlessEpisode({ mode: 'figure', seed, persona: 'skilled_arcade', figureRoutine: 'neon_disco', figureDifficulty: 'freestyle' });
    const pro = runHeadlessEpisode({ mode: 'figure', seed, persona: 'pro_speedrunner', figureRoutine: 'neon_disco', figureDifficulty: 'freestyle' });

    for (const r of [chaos, novice, skilled, pro]) {
      expect(r.nanCount).toBe(0);
      expect(r.oobCount).toBe(0);
      expect(r.softLockCount).toBe(0);
      expect(r.impossibleGeometryCount).toBe(0);
    }

    const tc = chaos.result.judgeScores?.total ?? 0;
    const tn = novice.result.judgeScores?.total ?? 0;
    const ts = skilled.result.judgeScores?.total ?? 0;
    const tp = pro.result.judgeScores?.total ?? 0;

    expect(tp).toBeGreaterThan(ts);
    expect(ts).toBeGreaterThan(tn);
    expect(tn).toBeGreaterThan(tc);
    expect(pro.result.rhythmStats?.accuracyPct ?? 0).toBeGreaterThan(90);
    expect(pro.result.finaleStopTriggered).toBe(true);
  });

  it('does not penalize trailing rapid taps inside an already-completed spin_burst window', () => {
    const mode = new FigureFreestyleMode();
    mode.configureRoutine('neon_disco', 'showcase'); // spinTapBase = 3
    mode.init(42, DEFAULT_TUNING);

    const chart = generateFigureChart('neon_disco', 'showcase', 42, DEFAULT_TUNING);
    const burst = chart.notes.find((n) => n.kind === 'spin_burst');
    expect(burst).toBeDefined();
    if (!burst) return;

    // Fast-forward to start of burst window and flush expired prior notes before asserting combo retention
    mode.skater.elapsedSec = burst.timeSec + 0.05;
    mode.step(FIXED_DT, EMPTY_INPUT);
    mode.skater.combo = 10;
    mode.skater.comboTimer = 4.0;
    const hitCountBefore = mode.getHudState().rhythm?.missteps ?? 0;

    // Spam 8 alternating taps inside the burst window (exceeding targetTaps = 3)
    for (let i = 0; i < 8; i += 1) {
      mode.step(FIXED_DT, pulseLane((i % 2 === 0 ? 0 : 3) as 0 | 3));
      mode.step(FIXED_DT, EMPTY_INPUT);
    }

    const after = mode.getHudState().rhythm;
    expect(after?.missteps ?? 0).toBe(hitCountBefore);
    expect(mode.skater.combo).toBeGreaterThanOrEqual(10);
  });

  it('stumbles on Act 1/2 missed Axels without wiping out, and falls on Act 3 climax missed Axels', () => {
    const mode = new FigureFreestyleMode();
    mode.configureRoutine('neon_disco', 'freestyle');
    mode.init(42, DEFAULT_TUNING);

    const chart = generateFigureChart('neon_disco', 'freestyle', 42, DEFAULT_TUNING);
    const earlyJump = chart.notes.find((n) => n.kind === 'jump' && n.actIndex < 2);
    const act3Jump = chart.notes.find((n) => n.kind === 'jump' && n.actIndex === 2);
    expect(earlyJump).toBeDefined();
    expect(act3Jump).toBeDefined();
    if (!earlyJump || !act3Jump) return;

    // Advance past early Axel with no input and reset consecutive misses so only the jump triggers
    mode.skater.elapsedSec = earlyJump.timeSec + 0.05;
    mode.step(FIXED_DT, EMPTY_INPUT);
    const wipesBeforeEarly = mode.skater.wipeoutCount;
    const modeAny = mode as unknown as { consecutiveMisses: number };
    modeAny.consecutiveMisses = 0;
    mode.skater.elapsedSec = earlyJump.timeSec + 0.5;
    mode.step(FIXED_DT, EMPTY_INPUT);
    expect(mode.skater.wipeoutCount).toBe(wipesBeforeEarly);

    // Advance into Act 3 climax Axel and let it expire cleanly with consecutiveMisses = 0
    mode.skater.elapsedSec = act3Jump.timeSec + 0.05;
    mode.step(FIXED_DT, EMPTY_INPUT);
    const wipesBeforeAct3 = mode.skater.wipeoutCount;
    modeAny.consecutiveMisses = 0;
    mode.skater.elapsedSec = act3Jump.timeSec + 0.5;
    mode.step(FIXED_DT, EMPTY_INPUT);
    expect(mode.skater.wipeoutCount).toBe(wipesBeforeAct3 + 1);
  });

  it('uses 96/112/126 BPM industrial routines, zero wipeouts on Showcase, and valid tutorial chart', () => {
    expect(FIGURE_ROUTINES.map((r) => r.bpm)).toEqual([96, 112, 126]);
    const tutChart = generateFigureTutorialChart(DEFAULT_TUNING);
    expect(tutChart.bpm).toBe(96);
    expect(tutChart.notes.some((n) => n.kind === 'step')).toBe(true);
    expect(tutChart.notes.some((n) => n.kind === 'hold')).toBe(true);
    expect(tutChart.notes.some((n) => n.kind === 'jump')).toBe(true);
    expect(tutChart.notes.some((n) => n.kind === 'spin_burst')).toBe(true);

    const showcaseMode = new FigureFreestyleMode();
    expect(showcaseMode.getRoutineId()).toBe('midnight_waltz');
    expect(showcaseMode.getDifficulty()).toBe('showcase');
    showcaseMode.init(42, DEFAULT_TUNING);
    for (let i = 0; i < 60 * 73; i += 1) {
      showcaseMode.step(FIXED_DT, EMPTY_INPUT);
      if (showcaseMode.isFinished()) break;
    }
    expect(showcaseMode.skater.wipeoutCount).toBe(0);
  });
});
