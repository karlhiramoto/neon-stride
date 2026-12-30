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
import { FIGURE_TRACK_MAPS, sampleBeatPhaseAt } from '../src/game/modes/FigureTrackMaps';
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
      const tm = FIGURE_TRACK_MAPS[r.id];
      // Verify 1:1 music-vs-level length parity (music is never shorter than the level!)
      expect(tm.routineDurationSec).toBeLessThanOrEqual(tm.audioDurationSec + 0.05);
      expect(Math.abs(tm.routineDurationSec - tm.audibleDurationSec)).toBeLessThanOrEqual(3.0);
      const defaultChart = generateFigureChart(r.id, 'freestyle', 42, DEFAULT_TUNING);
      expect(defaultChart.durationSec).toBe(tm.routineDurationSec);

      // Sample 1000 points along the continuous choreographed path at full song length
      for (let i = 0; i <= 1000; i += 1) {
        const p = sampleChoreoPath(r.id, i / 1000, hw, hl, tm.routineDurationSec);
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
    expect([
      'midnight_waltz',
      'neon_disco',
      'hyper_gala',
      'dance_party',
      'ciclos_infinitos',
    ]).toContain(getDailyFigureRoutine(42));
  });

  it('locks every generated note across all 5 FMA tracks to real extracted beats or eighth-note midpoints', () => {
    expect(FIGURE_ROUTINES.length).toBe(5);
    for (const r of FIGURE_ROUTINES) {
      const tm = FIGURE_TRACK_MAPS[r.id];
      expect(tm).toBeDefined();
      expect(tm.beatTimesSec.length).toBeGreaterThanOrEqual(100);
      // Verify strictly monotonic beat timestamps
      for (let i = 1; i < tm.beatTimesSec.length; i += 1) {
        const dt = (tm.beatTimesSec[i] ?? 0) - (tm.beatTimesSec[i - 1] ?? 0);
        expect(dt).toBeGreaterThan(0.28);
        expect(dt).toBeLessThan(0.9);
      }
      // Binary-search phase lookup sanity
      const sample = sampleBeatPhaseAt(tm.beatTimesSec, tm.beatTimesSec[10] ?? 5, 60 / tm.bpm);
      expect(sample.beatIndex).toBe(10);
      expect(sample.beatPhase).toBeCloseTo(0, 3);

      // Build valid anchor list: every beat + eighth-note midpoint between adjacent beats
      const beatAnchors: number[] = [];
      for (let i = 0; i < tm.beatTimesSec.length; i += 1) {
        const cur = tm.beatTimesSec[i] ?? 0;
        beatAnchors.push(cur);
        if (i + 1 < tm.beatTimesSec.length) {
          beatAnchors.push((cur + (tm.beatTimesSec[i + 1] ?? cur)) * 0.5);
        }
      }
      for (const d of FIGURE_DIFFICULTIES) {
        const chart = generateFigureChart(r.id, d.id, 42, DEFAULT_TUNING);
        for (const n of chart.notes) {
          const pool = d.id === 'showcase' ? tm.beatTimesSec : beatAnchors;
          let minErr = Infinity;
          for (const a of pool) {
            const err = Math.abs(n.timeSec - a);
            if (err < minErr) minErr = err;
          }
          expect(minErr, `${r.id}/${d.id} note ${n.id} (${n.kind}) at ${n.timeSec}s`).toBeLessThanOrEqual(0.01);
        }
      }
    }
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

  it('locks Electric Bloom default (102 BPM), all 5 FMA routines, zero Showcase wipeouts, and syncAudioTime()', () => {
    expect(FIGURE_ROUTINES.map((r) => r.id)).toEqual([
      'midnight_waltz',
      'neon_disco',
      'hyper_gala',
      'dance_party',
      'ciclos_infinitos',
    ]);
    expect(FIGURE_ROUTINES[0]?.bpm).toBe(102);
    const tutChart = generateFigureTutorialChart(DEFAULT_TUNING);
    expect(tutChart.bpm).toBe(102);
    expect(tutChart.beatTimesSec.length).toBeGreaterThan(20);
    expect(tutChart.notes.some((n) => n.kind === 'step')).toBe(true);
    expect(tutChart.notes.some((n) => n.kind === 'hold')).toBe(true);
    expect(tutChart.notes.some((n) => n.kind === 'jump')).toBe(true);
    expect(tutChart.notes.some((n) => n.kind === 'spin_burst')).toBe(true);

    const showcaseMode = new FigureFreestyleMode();
    expect(showcaseMode.getRoutineId()).toBe('midnight_waltz');
    expect(showcaseMode.getDifficulty()).toBe('showcase');
    showcaseMode.init(42, DEFAULT_TUNING);

    // Phase-lock sanity: smooth nudge for small error, snap for large drift, ignore null/NaN
    showcaseMode.skater.elapsedSec = 5.0;
    showcaseMode.syncAudioTime(null);
    expect(showcaseMode.skater.elapsedSec).toBe(5.0);
    showcaseMode.syncAudioTime(Number.NaN);
    expect(showcaseMode.skater.elapsedSec).toBe(5.0);
    showcaseMode.syncAudioTime(5.04);
    expect(showcaseMode.skater.elapsedSec).toBeCloseTo(5.01, 4);
    showcaseMode.syncAudioTime(6.0);
    expect(showcaseMode.skater.elapsedSec).toBeCloseTo(6.0, 4);

    // Full Showcase routine (4:17 Electric Bloom) produces zero wipeouts even with zero input
    showcaseMode.init(42, DEFAULT_TUNING);
    const maxSteps = Math.ceil((FIGURE_TRACK_MAPS.midnight_waltz.routineDurationSec + 2) * 60);
    for (let i = 0; i < maxSteps; i += 1) {
      showcaseMode.step(FIXED_DT, EMPTY_INPUT);
      if (showcaseMode.isFinished()) break;
    }
    expect(showcaseMode.skater.wipeoutCount).toBe(0);
    expect(showcaseMode.isFinished()).toBe(true);
  });

  it('animates alternating edge strides monotonically, weaves inside the ribbon, and re-centers for spotlight/finale', () => {
    const mode = new FigureFreestyleMode();
    mode.configureRoutine('midnight_waltz', 'showcase');
    mode.init(42, DEFAULT_TUNING);

    const hw = DEFAULT_TUNING.figure.rinkHalfWidth;
    const hl = DEFAULT_TUNING.figure.rinkHalfLength;
    const chart = generateFigureChart('midnight_waltz', 'showcase', 42, DEFAULT_TUNING);
    const hitIds = new Set<number>();

    let prevStridePhase = mode.skater.stridePhase;
    let sawEdgeLeft = false;
    let sawEdgeRight = false;
    let sawLeftProgressSweep = false;
    let sawRightProgressSweep = false;
    let minLeftDot = Infinity;
    let maxRightDot = -Infinity;
    let maxSpotlightAbsDot = 0;
    let lastFinaleAbsDot = 0;
    let sawSpotlight = false;
    let sawFinale = false;

    const totalFrames = Math.ceil((chart.durationSec + 1) / FIXED_DT);
    for (let i = 0; i < totalFrames; i += 1) {
      const obs = mode.getObservation();
      const r = obs.rhythm;
      if (!r) break;
      const pressed: [boolean, boolean, boolean, boolean] = [false, false, false, false];
      const held: [boolean, boolean, boolean, boolean] = [false, false, false, false];
      for (const c of r.nextCues) {
        if (c.kind === 'spin_burst') continue;
        if (c.holding) {
          held[c.lane] = true;
          continue;
        }
        if (!hitIds.has(c.id) && Math.abs(c.deltaSec) <= 0.015) {
          pressed[c.lane] = true;
          if (c.kind === 'hold') held[c.lane] = true;
          hitIds.add(c.id);
        }
      }

      mode.step(FIXED_DT, { ...EMPTY_INPUT, rhythm: { pressed, held } });
      if (mode.isFinished()) break;

      const s = mode.skater;
      expect(s.stridePhase).toBeGreaterThanOrEqual(prevStridePhase - 1e-9);
      prevStridePhase = s.stridePhase;

      expect(Math.abs(s.x)).toBeLessThanOrEqual(hw - 1.5 + 1e-6);
      expect(Math.abs(s.z)).toBeLessThanOrEqual(hl - 1.5 + 1e-6);

      const path = sampleChoreoPath(
        'midnight_waltz',
        Math.min(1, Math.max(0, s.elapsedSec / chart.durationSec)),
        hw,
        hl,
        chart.durationSec,
      );
      const rightX = Math.cos(path.heading);
      const rightZ = Math.sin(path.heading);
      const latDot = (s.x - path.x) * rightX + (s.z - path.z) * rightZ;

      if (s.danceMove === 'edge_left') {
        sawEdgeLeft = true;
        const p = s.danceMoveProgress ?? 0;
        if (p > 0.1 && p < 0.9) sawLeftProgressSweep = true;
        if (path.zoneKind === 'flow' && latDot < minLeftDot) minLeftDot = latDot;
      } else if (s.danceMove === 'edge_right') {
        sawEdgeRight = true;
        const p = s.danceMoveProgress ?? 0;
        if (p > 0.1 && p < 0.9) sawRightProgressSweep = true;
        if (path.zoneKind === 'flow' && latDot > maxRightDot) maxRightDot = latDot;
      }

      if (path.zoneKind === 'spotlight') {
        sawSpotlight = true;
        // Track re-centered offset after initial 1.2s damping window inside spotlight
        if (s.elapsedSec > chart.durationSec * 0.50) {
          maxSpotlightAbsDot = Math.max(maxSpotlightAbsDot, Math.abs(latDot));
        }
      } else if (path.zoneKind === 'finale') {
        sawFinale = true;
        lastFinaleAbsDot = Math.abs(latDot);
      }
    }

    expect(sawEdgeLeft).toBe(true);
    expect(sawEdgeRight).toBe(true);
    expect(sawLeftProgressSweep).toBe(true);
    expect(sawRightProgressSweep).toBe(true);
    expect(minLeftDot).toBeLessThan(-0.15);
    expect(maxRightDot).toBeGreaterThan(0.15);
    expect(sawSpotlight).toBe(true);
    expect(maxSpotlightAbsDot).toBeLessThan(0.2);
    expect(sawFinale).toBe(true);
    expect(lastFinaleAbsDot).toBeLessThan(0.05);
  });

  it('labels tutorial HUD as TUTORIAL · WARMUP and finishes cleanly at 24s without looping', () => {
    const tutMode = new FigureFreestyleMode();
    tutMode.configureRoutine('midnight_waltz', 'showcase');
    tutMode.setTutorialPractice(true);
    tutMode.init(42, DEFAULT_TUNING);

    const tutHud = tutMode.getHudState();
    expect(tutHud.waveLabel).toBe('TUTORIAL · WARMUP');
    expect(tutHud.rhythm?.actLabel).toBe('TUTORIAL · WARMUP');

    const maxFrames = Math.ceil(26 / FIXED_DT);
    for (let i = 0; i < maxFrames; i += 1) {
      tutMode.step(FIXED_DT, EMPTY_INPUT);
      if (tutMode.isFinished()) break;
    }
    expect(tutMode.isFinished()).toBe(true);
    expect(tutMode.skater.elapsedSec).toBeGreaterThanOrEqual(24);

    // Non-tutorial routine starts clearly labeled Act 1
    const act1Mode = new FigureFreestyleMode();
    act1Mode.configureRoutine('midnight_waltz', 'showcase');
    act1Mode.setTutorialPractice(false);
    act1Mode.init(42, DEFAULT_TUNING);
    const act1Hud = act1Mode.getHudState();
    expect(act1Hud.waveLabel).toBe('ACT 1 · OPENING STEPS');
    expect(act1Hud.rhythm?.actLabel).toBe('ACT 1 · OPENING STEPS');
  });
});
