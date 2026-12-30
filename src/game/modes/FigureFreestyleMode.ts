import { awardComboAndFlow, createInitialSkaterState } from '../core/SkaterPhysics';
import type { TuningConfig } from '../core/TuningConfig';
import type {
  CrashHotspot,
  FigureDanceMove,
  FigureDifficultyId,
  FigureRhythmCueObs,
  FigureRhythmStats,
  FigureRoutineId,
  GameModeId,
  GeometryAuditIssue,
  InputFrame,
  JudgeScores,
  PlaytestObservation,
  RhythmJudgment,
  RhythmLane,
  RunResult,
  SkaterState,
  SkidMarkSample,
  TrickEvent,
} from '../core/types';
import {
  auditFigureChart,
  generateFigureChart,
  generateFigureTutorialChart,
  getFigureDifficultyDef,
  getFigureRoutineDef,
  sampleChoreoPath,
  type GeneratedFigureChart,
  type RhythmNote,
} from './FigureChart';
import { sampleBeatPhaseAt } from './FigureTrackMaps';
import {
  FIGURE_STRIDE_GLIDE_ENTRY_U,
  FIGURE_STRIDE_PUSH_START_U,
} from '../render/SkatingKinematics';
import type {
  FigureRhythmJudgmentHud,
  FigureRhythmNoteRender,
  FigureStageCueMarker,
  MiniGameMode,
  ModeHudSnapshot,
  ModeRenderSnapshot,
  ModeRinkElementRender,
  ModeStepEvents,
} from './MiniGameMode';

const SKID_MAX_AGE_SEC = 3.2;
const ACT_LABELS: readonly [string, string, string] = [
  'ACT 1 · OPENING STEPS',
  'ACT 2 · SHOWCASE',
  'ACT 3 · FINALE',
];

export const FIGURE_GRADE_THRESHOLDS: ReadonlyArray<{ readonly grade: JudgeScores['grade']; readonly min: number }> = [
  { grade: 'S+', min: 27.5 },
  { grade: 'S', min: 24.5 },
  { grade: 'A', min: 20.5 },
  { grade: 'B', min: 15.5 },
  { grade: 'C', min: 0 },
];

export function getFigureGrade(total: number): JudgeScores['grade'] {
  if (!Number.isFinite(total)) return 'C';
  return FIGURE_GRADE_THRESHOLDS.find((tier) => total >= tier.min)?.grade ?? 'C';
}

export function formatNextRank(total: number): string {
  const bTier = FIGURE_GRADE_THRESHOLDS[FIGURE_GRADE_THRESHOLDS.length - 2];
  const fallback = bTier ? `${bTier.grade} +${bTier.min.toFixed(1)}` : 'B +0.0';
  if (!Number.isFinite(total)) return fallback;
  for (let i = 0; i < FIGURE_GRADE_THRESHOLDS.length; i += 1) {
    const tier = FIGURE_GRADE_THRESHOLDS[i];
    if (tier && total >= tier.min) {
      if (i === 0) return `MAX ${tier.grade}`;
      const next = FIGURE_GRADE_THRESHOLDS[i - 1];
      if (!next) return `MAX ${tier.grade}`;
      return `${next.grade} +${(next.min - total).toFixed(1)}`;
    }
  }
  return fallback;
}

interface RuntimeNote {
  note: RhythmNote;
  state: 'pending' | 'holding' | 'hit' | 'missed';
  holdProgress: number;
  holdElapsedSec: number;
  holdMissGraceSec: number;
  tapsDone: number;
  worldX: number;
  worldZ: number;
}

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

function round1(v: number): number {
  return Math.round(v * 10) / 10;
}

function wrapAngleRad(a: number): number {
  return (((a + Math.PI) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2) - Math.PI;
}

export class FigureFreestyleMode implements MiniGameMode {
  readonly id: GameModeId = 'figure';
  tuning!: TuningConfig;
  skater!: SkaterState;
  readonly spline = null;

  private seed = 1;
  private routineId: FigureRoutineId = 'midnight_waltz';
  private difficulty: FigureDifficultyId = 'showcase';
  private tutorialPractice = false;
  private chart!: GeneratedFigureChart;
  private runtimeNotes: RuntimeNote[] = [];
  private pathPoints: Array<{ x: number; z: number }> = [];
  private skidMarks: SkidMarkSample[] = [];
  private crashHotspots: CrashHotspot[] = [];
  private callouts: TrickEvent[] = [];

  private finished = false;
  private skidAccum = 0;
  private lastJudgment: FigureRhythmJudgmentHud | null = null;
  private judgmentSeq = 0;
  private hitPulseColor = 0x00e5ff;
  private hitPulseStrength = 0;

  // Dance move & air animation state
  private activeMove: FigureDanceMove = 'glide';
  private activeMoveTimer = 0;
  private activeMoveDuration = 0.5;
  private activeMoveSide: -1 | 1 = 1;
  private activeMoveLabel = 'GLIDE';
  private airJumpTimer = 0;
  private airJumpDuration = 0;
  private airJumpPeakY = 0;
  private airJumpTargetSpinDeg = 0;
  private stumbleTimer = 0;
  private strideLateralOffset = 0;
  private strideLateralTarget = 0;

  // Rhythm scoring & anti-mash telemetry
  private perfectCount = 0;
  private greatCount = 0;
  private goodCount = 0;
  private missCount = 0;
  private missedJumpStumbles = 0;
  private missteps = 0;
  private consecutiveMisses = 0;
  private holdsTotal = 0;
  private holdsCompleted = 0;
  private spinBurstsTotal = 0;
  private spinBurstsCompleted = 0;
  private highSpinJumpCount = 0;
  private finaleTriggered = false;
  private finaleAnnounced = false;
  private lastLaneHeld: [boolean, boolean, boolean, boolean] = [false, false, false, false];
  private prevLegacySteerSign: -1 | 0 | 1 = 0;
  private prevLegacySlide = false;
  private prevLegacyDuck = false;
  private prevSpinTapSide: -1 | 1 = 1;

  private moveCounts = {
    carveFrames: 0,
    jumpCount: 0,
    duckFrames: 0,
    powerslideCount: 0,
    pushOrSpinCount: 0,
  };

  configureRoutine(routineId: FigureRoutineId, difficulty: FigureDifficultyId): void {
    this.routineId = routineId;
    this.difficulty = difficulty;
  }

  setTutorialPractice(enabled: boolean): void {
    this.tutorialPractice = enabled;
  }

  isTutorialPractice(): boolean {
    return this.tutorialPractice;
  }

  getRoutineId(): FigureRoutineId {
    return this.routineId;
  }

  getDifficulty(): FigureDifficultyId {
    return this.difficulty;
  }

  /**
   * Ends the routine cleanly (used if the real MP3 track finishes just ahead of durationSec
   * so players never skate in silence).
   */
  finishNow(): void {
    this.finished = true;
  }

  /**
   * Phase-locks song elapsed time smoothly to Web Audio's real MP3 playback clock
   * so notes, measure lines, and dance moves never drift from the music.
   */
  syncAudioTime(audioTimeSec: number | null): void {
    if (audioTimeSec === null || !Number.isFinite(audioTimeSec) || audioTimeSec < 0 || this.finished) {
      return;
    }
    const clamped = clamp(audioTimeSec, 0, Math.max(0, this.chart.durationSec - 0.02));
    // Ignore tiny backward wrap jumps in tutorial loop so wrap reset runs cleanly in step()
    if (this.tutorialPractice && this.skater.elapsedSec > this.chart.durationSec - 1.5 && clamped < 2.0) {
      return;
    }
    const err = clamped - this.skater.elapsedSec;
    if (Math.abs(err) > 0.08) {
      this.skater.elapsedSec = clamped;
    } else {
      this.skater.elapsedSec += err * 0.25;
    }
  }

  private getLookaheadSec(): number {
    const scale = this.tutorialPractice ? 1.18 : getFigureDifficultyDef(this.difficulty).lookaheadScale;
    return this.tuning.figure.noteLookaheadSec * scale;
  }

  private getTimingWindows(): { perfect: number; great: number; good: number } {
    const scale = this.tutorialPractice ? 1.65 : getFigureDifficultyDef(this.difficulty).windowScale;
    return {
      perfect: this.tuning.figure.perfectWindowSec * scale,
      great: this.tuning.figure.greatWindowSec * scale,
      good: this.tuning.figure.goodWindowSec * scale,
    };
  }

  init(seed: number, tuning: TuningConfig): void {
    this.seed = seed >>> 0;
    this.tuning = tuning;
    this.chart = this.tutorialPractice
      ? generateFigureTutorialChart(tuning)
      : generateFigureChart(this.routineId, this.difficulty, this.seed, tuning);

    const hw = tuning.figure.rinkHalfWidth;
    const hl = tuning.figure.rinkHalfLength;
    this.pathPoints = [];
    const pathSamples = Math.min(320, Math.max(128, Math.round(this.chart.durationSec * 1.5)));
    for (let i = 0; i <= pathSamples; i += 1) {
      const p = sampleChoreoPath(this.routineId, i / pathSamples, hw, hl, this.chart.durationSec);
      this.pathPoints.push({ x: p.x, z: p.z });
    }

    this.runtimeNotes = this.chart.notes.map((note) => {
      const p = sampleChoreoPath(
        this.routineId,
        clamp(note.timeSec / this.chart.durationSec, 0, 1),
        hw,
        hl,
        this.chart.durationSec,
      );
      return {
        note,
        state: 'pending',
        holdProgress: 0,
        holdElapsedSec: 0,
        holdMissGraceSec: 0,
        tapsDone: 0,
        worldX: p.x,
        worldZ: p.z,
      };
    });

    this.holdsTotal = this.runtimeNotes.filter((r) => r.note.kind === 'hold').length;
    this.spinBurstsTotal = this.runtimeNotes.filter((r) => r.note.kind === 'spin_burst').length;

    const start = sampleChoreoPath(this.routineId, 0, hw, hl, this.chart.durationSec);
    this.skater = createInitialSkaterState('rink', tuning.physics.baseSpeed);
    this.skater.x = start.x;
    this.skater.z = start.z;
    this.skater.heading = start.heading;
    this.skater.speed = 11.5;
    this.skater.forwardVelX = Math.sin(start.heading) * this.skater.speed;
    this.skater.forwardVelZ = -Math.cos(start.heading) * this.skater.speed;
    this.skater.danceMove = 'glide';
    this.skater.danceMoveProgress = 0;
    this.skater.danceMoveSide = 1;
    this.skater.stumbleTimer = 0;

    this.skidMarks = [];
    this.crashHotspots = [];
    this.callouts = [];
    this.finished = false;
    this.skidAccum = 0;
    this.lastJudgment = null;
    this.judgmentSeq = 0;
    this.hitPulseColor = getFigureRoutineDef(this.routineId).accentPrimaryHex;
    this.hitPulseStrength = 0;

    this.activeMove = 'glide';
    this.activeMoveTimer = 0;
    this.activeMoveDuration = 0.5;
    this.activeMoveSide = 1;
    this.activeMoveLabel = 'GLIDE';
    this.airJumpTimer = 0;
    this.airJumpDuration = 0;
    this.airJumpPeakY = 0;
    this.airJumpTargetSpinDeg = 0;
    this.stumbleTimer = 0;
    this.strideLateralOffset = 0;
    this.strideLateralTarget = 0;

    this.perfectCount = 0;
    this.greatCount = 0;
    this.goodCount = 0;
    this.missCount = 0;
    this.missedJumpStumbles = 0;
    this.missteps = 0;
    this.consecutiveMisses = 0;
    this.holdsCompleted = 0;
    this.spinBurstsCompleted = 0;
    this.highSpinJumpCount = 0;
    this.finaleTriggered = false;
    this.finaleAnnounced = false;
    this.lastLaneHeld = [false, false, false, false];
    this.prevLegacySteerSign = 0;
    this.prevLegacySlide = false;
    this.prevLegacyDuck = false;
    this.prevSpinTapSide = 1;

    this.moveCounts = {
      carveFrames: 0,
      jumpCount: 0,
      duckFrames: 0,
      powerslideCount: 0,
      pushOrSpinCount: 0,
    };
  }

  private resolveInputChannel(input: InputFrame): {
    pressed: [boolean, boolean, boolean, boolean];
    held: [boolean, boolean, boolean, boolean];
  } {
    if (input.rhythm) {
      return {
        pressed: [
          Boolean(input.rhythm.pressed[0]),
          Boolean(input.rhythm.pressed[1]),
          Boolean(input.rhythm.pressed[2]),
          Boolean(input.rhythm.pressed[3]),
        ],
        held: [
          Boolean(input.rhythm.held[0]),
          Boolean(input.rhythm.held[1]),
          Boolean(input.rhythm.held[2]),
          Boolean(input.rhythm.held[3]),
        ],
      };
    }

    // Legacy InputFrame fallback (supports simplified tests & older callers)
    const steerSign: -1 | 0 | 1 = input.steer < -0.35 ? -1 : input.steer > 0.35 ? 1 : 0;
    const pLeft = steerSign === -1 && this.prevLegacySteerSign !== -1;
    const pRight = steerSign === 1 && this.prevLegacySteerSign !== 1;
    const pDown = (input.duckHeld && !this.prevLegacyDuck) || (input.powerslideHeld && !this.prevLegacySlide);
    const pUp = input.jumpPressed || (this.isFinaleWindowOpen() && input.powerslideHeld && !this.prevLegacySlide);
    const pushLeft = input.pushTap && this.prevSpinTapSide === 1;
    const pushRight = input.pushTap && this.prevSpinTapSide === -1;
    if (input.pushTap) this.prevSpinTapSide = this.prevSpinTapSide === 1 ? -1 : 1;

    this.prevLegacySteerSign = steerSign;
    this.prevLegacyDuck = input.duckHeld;
    this.prevLegacySlide = input.powerslideHeld;

    return {
      pressed: [pLeft || pushLeft, pDown, pUp, pRight || pushRight],
      held: [steerSign === -1, input.duckHeld || input.powerslideHeld, input.jumpHeld, steerSign === 1],
    };
  }

  private getActiveSpinBurst(): RuntimeNote | null {
    const t = this.skater.elapsedSec;
    for (const rn of this.runtimeNotes) {
      if (rn.note.kind !== 'spin_burst') continue;
      if (rn.state === 'hit' || rn.state === 'missed') continue;
      if (t >= rn.note.timeSec - 0.12 && t <= rn.note.timeSec + rn.note.durationSec + 0.15) {
        return rn;
      }
    }
    return null;
  }

  private isInSpinBurstCooldown(t: number): boolean {
    for (const rn of this.runtimeNotes) {
      if (rn.note.kind !== 'spin_burst' || rn.state !== 'hit') continue;
      if (t >= rn.note.timeSec - 0.12 && t <= rn.note.timeSec + rn.note.durationSec + 0.18) {
        return true;
      }
    }
    return false;
  }

  private isFinaleWindowOpen(): boolean {
    const fin = this.runtimeNotes.find((r) => r.note.kind === 'finale');
    if (!fin || fin.state === 'hit' || fin.state === 'missed') return false;
    return this.skater.elapsedSec >= fin.note.timeSec - 0.9;
  }

  private advanceStridePhaseToU(targetU: number): void {
    const twoPi = Math.PI * 2;
    const curU = (((this.skater.stridePhase / twoPi) % 1) + 1) % 1;
    let deltaU = targetU - curU;
    if (deltaU < 0) deltaU += 1;
    this.skater.stridePhase += deltaU * twoPi;
  }

  private setDanceMove(move: FigureDanceMove, durationSec: number, label: string, side: -1 | 1 = 1): void {
    this.activeMove = move;
    this.activeMoveDuration = Math.max(0.15, durationSec);
    this.activeMoveTimer = this.activeMoveDuration;
    this.activeMoveLabel = label;
    this.activeMoveSide = side;
    if (move === 'edge_left') {
      this.strideLateralTarget = -0.65;
      this.advanceStridePhaseToU(FIGURE_STRIDE_GLIDE_ENTRY_U);
    } else if (move === 'edge_right') {
      this.strideLateralTarget = 0.65;
      this.advanceStridePhaseToU(FIGURE_STRIDE_PUSH_START_U);
    } else {
      this.strideLateralTarget = 0;
    }
  }

  private pushCallout(ev: TrickEvent): void {
    this.callouts.push(ev);
    if (this.callouts.length > 6) this.callouts.shift();
  }

  private recordJudgment(label: RhythmJudgment, offsetSec: number, lane: RhythmLane, colorHex: number): void {
    this.judgmentSeq += 1;
    this.lastJudgment = {
      label,
      timingOffsetMs: Math.round(offsetSec * 1000),
      lane,
      seq: this.judgmentSeq,
    };
    this.hitPulseColor = colorHex;
    this.hitPulseStrength = label === 'miss' ? 0.55 : label === 'perfect' ? 1.0 : 0.72;
  }

  private applyTimingPoints(
    judgment: Exclude<RhythmJudgment, 'miss'>,
    basePts: number,
    flowGain: number,
    label: string,
    events: TrickEvent[],
  ): number {
    const mult = judgment === 'perfect' ? 1.0 : judgment === 'great' ? 0.75 : 0.45;
    if (judgment === 'perfect') this.perfectCount += 1;
    else if (judgment === 'great') this.greatCount += 1;
    else this.goodCount += 1;

    this.consecutiveMisses = 0;
    const pts = awardComboAndFlow(
      this.skater,
      this.tuning.physics,
      Math.round(basePts * mult),
      flowGain * mult,
      true,
      events,
    );
    const evType =
      judgment === 'perfect'
        ? 'rhythm_perfect'
        : judgment === 'great'
          ? 'rhythm_great'
          : 'rhythm_good';
    const ev: TrickEvent = {
      type: evType,
      label,
      points: pts,
      timestampSec: this.skater.elapsedSec,
    };
    events.push(ev);
    this.pushCallout(ev);
    return pts;
  }

  private triggerMiss(rn: RuntimeNote, label: string, events: TrickEvent[], isFallTrigger: boolean): void {
    rn.state = 'missed';
    this.missCount += 1;
    this.consecutiveMisses += 1;
    this.skater.combo = 1;
    this.skater.comboTimer = 0;
    this.stumbleTimer = 0.42;
    this.setDanceMove('stumble', 0.42, 'STUMBLE', rn.note.lane === 0 ? -1 : 1);
    this.recordJudgment('miss', 0, rn.note.lane, 0xff3b5c);

    const diff = getFigureDifficultyDef(this.difficulty);
    const allowFalls = !this.tutorialPractice && diff.allowFalls;
    const isFall = allowFalls && (isFallTrigger || this.consecutiveMisses >= 4);
    if (isFall) {
      this.consecutiveMisses = 0;
      this.skater.wipeoutCount += 1;
      this.skater.wipeoutTimer = 0.45;
      this.crashHotspots.push({
        s: this.skater.distanceM,
        x: this.skater.x,
        z: this.skater.z,
        reason: label,
        speed: this.skater.speed,
        curvature: 0,
      });
    } else if (!this.tutorialPractice && rn.note.kind === 'jump') {
      // Gentle stumble (no wipeout slam on the ice; still deducts partial technical score outside tutorial)
      this.missedJumpStumbles += 1;
    }
    const ev: TrickEvent = {
      type: 'rhythm_miss',
      label: isFall ? `${label} (FALL)` : label,
      points: 0,
      timestampSec: this.skater.elapsedSec,
    };
    events.push(ev);
    this.pushCallout(ev);
  }

  step(dt: number, input: InputFrame): ModeStepEvents {
    if (this.finished) {
      return {
        events: [],
        shieldHit: false,
        nearMiss: false,
        finished: true,
        scrapedGuardrail: false,
        startedPowerslide: false,
        releasedSnapBoost: false,
      };
    }

    const s = this.skater;
    const events: TrickEvent[] = [];
    const windows = this.getTimingWindows();
    const { pressed, held } = this.resolveInputChannel(input);
    this.lastLaneHeld = [...held];

    s.elapsedSec += dt;
    if (s.wipeoutTimer > 0) s.wipeoutTimer = Math.max(0, s.wipeoutTimer - dt);
    if (s.invulnTimer > 0) s.invulnTimer = Math.max(0, s.invulnTimer - dt);
    if (this.stumbleTimer > 0) this.stumbleTimer = Math.max(0, this.stumbleTimer - dt);
    if (this.hitPulseStrength > 0) this.hitPulseStrength = Math.max(0, this.hitPulseStrength - dt * 2.6);

    // Flow Overdrive decay
    if (s.flowActive) {
      s.flowTimeTotal += dt;
      s.flowTimer -= dt;
      s.flowMeter = clamp(s.flowTimer / Math.max(0.1, this.tuning.physics.flowDurationSec), 0, 1);
      if (s.flowTimer <= 0) {
        s.flowActive = false;
        s.flowTimer = 0;
        s.flowMeter = 0;
        events.push({ type: 'flow_exit', label: 'FLOW ENDED', points: 0, timestampSec: s.elapsedSec });
      }
    }

    // Combo decay only after generous rhythm phrase gap
    if (s.combo > 1) {
      s.comboTimer -= dt;
      if (s.comboTimer <= 0) {
        s.combo = 1;
        s.comboTimer = 0;
      }
    }

    // Announce Golden Finale approach inside final 4 seconds
    const finNote = this.runtimeNotes.find((r) => r.note.kind === 'finale');
    if (finNote && !this.finaleAnnounced && s.elapsedSec >= finNote.note.timeSec - 3.6) {
      this.finaleAnnounced = true;
      this.pushCallout({
        type: 'finale_stop',
        label: 'FINALE POSE READY!',
        points: 0,
        timestampSec: s.elapsedSec,
      });
    }

    // 1. Evaluate Spotlight Spin Burst taps (multi-tap freestyle stage!)
    const activeBurst = this.getActiveSpinBurst();
    const anyPressed = pressed[0] || pressed[1] || pressed[2] || pressed[3];
    const consumedLanes: [boolean, boolean, boolean, boolean] = [false, false, false, false];
    if (activeBurst && anyPressed) {
      const tapCount = (pressed[0] ? 1 : 0) + (pressed[1] ? 1 : 0) + (pressed[2] ? 1 : 0) + (pressed[3] ? 1 : 0);
      activeBurst.tapsDone += tapCount;
      consumedLanes[0] = true;
      consumedLanes[1] = true;
      consumedLanes[2] = true;
      consumedLanes[3] = true;
      this.moveCounts.pushOrSpinCount += tapCount;
      s.spinRpm = clamp(s.spinRpm + 48 * tapCount, 0, 360);
      this.setDanceMove('spotlight_spin', 0.45, `SPIN ${Math.round(s.spinRpm)} RPM`, 1);
      const target = activeBurst.note.targetTaps ?? 5;
      if (activeBurst.tapsDone >= target && activeBurst.state === 'pending') {
        activeBurst.state = 'hit';
        this.spinBurstsCompleted += 1;
        const pts = this.applyTimingPoints('perfect', 420, 0.28, 'SPOTLIGHT CLIMAX!', events);
        events.push({
          type: 'rhythm_spin_complete',
          label: 'SPOTLIGHT CLIMAX!',
          points: pts,
          timestampSec: s.elapsedSec,
          magnitude: Math.round(s.spinRpm),
        });
        this.recordJudgment('perfect', 0, 0, 0xffb800);
      } else {
        const pts = awardComboAndFlow(s, this.tuning.physics, 55 * tapCount, 0.05, false, events);
        events.push({
          type: 'spotlight_spin',
          label: `SPIN ${activeBurst.tapsDone}/${target}`,
          points: pts,
          timestampSec: s.elapsedSec,
          magnitude: Math.round(s.spinRpm),
        });
        this.recordJudgment('great', 0, 0, 0xff2bd6);
      }
    }

    // 2. Evaluate lane rising edges against earliest pending note on that lane
    const t = s.elapsedSec;
    for (let laneIdx = 0; laneIdx < 4; laneIdx += 1) {
      const lane = laneIdx as RhythmLane;
      if (!pressed[lane] || consumedLanes[lane]) continue;

      let candidate: RuntimeNote | null = null;
      let bestAbs = Infinity;
      for (const rn of this.runtimeNotes) {
        if (rn.state !== 'pending' || rn.note.kind === 'spin_burst') continue;
        // Allow finale to respond to its lane (▲) or simultaneous edge strike in easy/normal
        const laneMatch =
          rn.note.lane === lane ||
          (rn.note.kind === 'finale' && this.difficulty !== 'championship');
        if (!laneMatch) continue;
        const diff = t - rn.note.timeSec;
        const absDiff = Math.abs(diff);
        if (absDiff <= windows.good && absDiff < bestAbs) {
          bestAbs = absDiff;
          candidate = rn;
        }
      }

      if (!candidate) {
        // Ignore trailing rapid taps inside an already-completed spin_burst window
        if (this.isInSpinBurstCooldown(t)) {
          s.spinRpm = clamp(s.spinRpm + 18, 0, 360);
          continue;
        }
        // Off-beat mash penalty (only once notes have begun & not during finale celebration)
        if (t > 1.2 && !this.finaleTriggered) {
          this.missteps += 1;
          s.combo = 1;
          s.comboTimer = 0;
          if (!s.flowActive) {
            s.flowMeter = Math.max(0, s.flowMeter - 0.08);
          }
          this.stumbleTimer = 0.24;
          this.setDanceMove('stumble', 0.24, 'OFF-BEAT', lane === 0 ? -1 : 1);
          this.recordJudgment('miss', 0, lane, 0xff3b5c);
        }
        continue;
      }

      const offsetSec = t - candidate.note.timeSec;
      const absOff = Math.abs(offsetSec);
      const judgment: Exclude<RhythmJudgment, 'miss'> =
        absOff <= windows.perfect ? 'perfect' : absOff <= windows.great ? 'great' : 'good';
      const colorHex =
        judgment === 'perfect' ? 0xffb800 : judgment === 'great' ? 0x00e5ff : 0x39ff88;
      this.recordJudgment(judgment, offsetSec, lane, colorHex);

      if (candidate.note.kind === 'step') {
        candidate.state = 'hit';
        const isLeft = lane === 0;
        this.moveCounts.carveFrames += 24;
        s.perfectPushCount += judgment === 'perfect' ? 1 : 0;
        const holdingNow = this.runtimeNotes.some((x) => x.state === 'holding');
        if (!holdingNow) {
          this.setDanceMove(
            isLeft ? 'edge_left' : 'edge_right',
            clamp(this.chart.beatDurationSec * 1.12, 0.44, 0.72),
            judgment === 'perfect' ? 'PERFECT EDGE!' : isLeft ? 'LEFT EDGE' : 'RIGHT EDGE',
            isLeft ? -1 : 1,
          );
        }
        this.applyTimingPoints(judgment, 120, 0.08, `${judgment.toUpperCase()} EDGE`, events);
      } else if (candidate.note.kind === 'hold') {
        candidate.state = 'holding';
        candidate.holdElapsedSec = 0;
        candidate.holdMissGraceSec = 0;
        const isHydro = candidate.note.styleTag === 'hydroblade';
        this.moveCounts.duckFrames += 18;
        this.setDanceMove(
          isHydro ? 'hydroblade' : 'spiral',
          Math.max(0.5, candidate.note.durationSec),
          isHydro ? 'HYDROBLADE!' : 'SPIRAL HOLD!',
          1,
        );
        this.applyTimingPoints(
          judgment,
          140,
          0.1,
          isHydro ? 'HYDROBLADE!' : 'SPIRAL!',
          events,
        );
      } else if (candidate.note.kind === 'jump') {
        candidate.state = 'hit';
        const spinDeg = candidate.note.spinDeg ?? 360;
        this.moveCounts.jumpCount += 1;
        s.cleanJumpCount += 1;
        const achievedDeg = judgment === 'good' ? Math.max(360, spinDeg - 180) : spinDeg;
        if (achievedDeg > s.maxSingleSpinDeg) s.maxSingleSpinDeg = achievedDeg;
        if (achievedDeg >= 540) this.highSpinJumpCount += 1;

        this.airJumpDuration = 0.72 + (achievedDeg >= 720 ? 0.16 : 0.0);
        this.airJumpTimer = this.airJumpDuration;
        this.airJumpPeakY = 2.0 + (achievedDeg >= 720 ? 0.65 : 0.0);
        this.airJumpTargetSpinDeg = achievedDeg;
        const moveLabel =
          achievedDeg >= 1080
            ? 'TRIPLE AXEL!'
            : achievedDeg >= 720
              ? 'DOUBLE AXEL!'
              : achievedDeg >= 540
                ? '540° SALCHOW!'
                : '360° AXEL!';
        this.setDanceMove('axel_jump', this.airJumpDuration, moveLabel, 1);
        this.applyTimingPoints(judgment, 220 + achievedDeg * 0.25, 0.2, moveLabel, events);
      } else if (candidate.note.kind === 'finale') {
        candidate.state = 'hit';
        this.finaleTriggered = true;
        this.moveCounts.powerslideCount += 1;
        s.powerslideCount += 1;
        this.setDanceMove('finale_pose', 3.0, 'FINALE POSE!!', 1);
        const pts = this.applyTimingPoints(judgment, 760, 0.45, 'FINALE POSE!!', events);
        events.push({
          type: 'finale_stop',
          label: 'FINALE POSE!!',
          points: pts,
          timestampSec: s.elapsedSec,
        });
      }
    }

    // 3. Update active Hold notes & detect expired misses
    for (const rn of this.runtimeNotes) {
      if (rn.state === 'holding') {
        const dur = Math.max(0.15, rn.note.durationSec);
        const holdInputActive = input.rhythm
          ? held[rn.note.lane]
          : held[rn.note.lane] || input.powerslideHeld || input.duckHeld;
        if (holdInputActive) {
          rn.holdMissGraceSec = 0;
          rn.holdElapsedSec = Math.min(dur, rn.holdElapsedSec + dt);
          rn.holdProgress = clamp(rn.holdElapsedSec / dur, 0, 1);
          this.moveCounts.duckFrames += 1;
          s.powersliding = rn.note.styleTag === 'hydroblade';
          s.slideCharge = rn.holdProgress;
          s.ducking = rn.note.styleTag === 'hydroblade';
          s.score += Math.round(65 * dt * s.combo * (s.flowActive ? 2 : 1));
          if (rn.holdElapsedSec >= dur - 0.04 || t >= rn.note.timeSec + dur + 0.06) {
            rn.state = 'hit';
            rn.holdProgress = 1;
            this.holdsCompleted += 1;
            s.powersliding = false;
            s.slideCharge = 0;
            s.ducking = false;
            const pts = awardComboAndFlow(s, this.tuning.physics, 220, 0.16, true, events);
            const ev: TrickEvent = {
              type: 'rhythm_hold_complete',
              label: rn.note.styleTag === 'hydroblade' ? 'HYDROBLADE CLEAN!' : 'SPIRAL CLEAN!',
              points: pts,
              timestampSec: s.elapsedSec,
            };
            events.push(ev);
            this.pushCallout(ev);
          }
        } else {
          rn.holdMissGraceSec += dt;
          if (rn.holdMissGraceSec > 0.14) {
            s.powersliding = false;
            s.slideCharge = 0;
            s.ducking = false;
            if (rn.holdProgress >= 0.72) {
              rn.state = 'hit';
              this.holdsCompleted += 1;
              this.applyTimingPoints('good', 120, 0.08, 'HOLD RELEASE', events);
            } else {
              this.triggerMiss(rn, 'HOLD DROPPED', events, false);
            }
          }
        }
      } else if (rn.state === 'pending') {
        if (rn.note.kind === 'spin_burst') {
          if (t > rn.note.timeSec + rn.note.durationSec + 0.16) {
            const target = rn.note.targetTaps ?? 5;
            if (rn.tapsDone >= Math.max(2, Math.floor(target * 0.5))) {
              rn.state = 'hit';
              this.spinBurstsCompleted += 0.5;
              this.applyTimingPoints('good', 180, 0.1, 'SPIN COMPLETE', events);
            } else {
              this.triggerMiss(rn, 'SPIN MISSED', events, false);
            }
          }
        } else if (t > rn.note.timeSec + windows.good) {
          // Only climax Act 3 missed Axels (or 4 consecutive misses) trigger a full fall
          const isJumpFall = rn.note.kind === 'jump' && rn.note.actIndex === 2;
          const lbl =
            rn.note.kind === 'jump'
              ? 'AXEL MISSED'
              : rn.note.kind === 'finale'
                ? 'FINALE MISSED'
                : rn.note.kind === 'hold'
                  ? 'SPIRAL MISSED'
                  : 'MISSED STEP';
          this.triggerMiss(rn, lbl, events, isJumpFall);
        }
      }
    }

    // 4. Advance choreographed auto-glide path kinematics
    const progress = clamp(s.elapsedSec / Math.max(1, this.chart.durationSec), 0, 1);
    const hw = this.tuning.figure.rinkHalfWidth;
    const hl = this.tuning.figure.rinkHalfLength;
    const path = sampleChoreoPath(this.routineId, progress, hw, hl, this.chart.durationSec);
    const prevX = s.x;
    const prevZ = s.z;
    const prevHeading = s.heading;

    const weaveTarget =
      path.zoneKind === 'finale' || path.zoneKind === 'spotlight' || this.finaleTriggered
        ? 0
        : this.strideLateralTarget;
    const weaveRate = weaveTarget === 0 ? 4.2 : 7.5;
    this.strideLateralOffset += (weaveTarget - this.strideLateralOffset) * Math.min(1, dt * weaveRate);

    const rightX = Math.cos(path.heading);
    const rightZ = Math.sin(path.heading);
    const maxSafeX = Math.max(1, hw - 1.5);
    const maxSafeZ = Math.max(1, hl - 1.5);
    s.x = clamp(path.x + rightX * this.strideLateralOffset, -maxSafeX, maxSafeX);
    s.z = clamp(path.z + rightZ * this.strideLateralOffset, -maxSafeZ, maxSafeZ);
    s.heading = path.heading;
    const stepDx = s.x - prevX;
    const stepDz = s.z - prevZ;
    const stepDist = Math.hypot(stepDx, stepDz);
    const instSpeed = dt > 0 ? stepDist / dt : 0;
    s.forwardVelX = dt > 0 ? stepDx / dt : 0;
    s.forwardVelZ = dt > 0 ? stepDz / dt : 0;
    s.speed = clamp(instSpeed > 0.2 ? instSpeed : 11.5 * path.speedScale, 2.0, 26.0);
    if (s.speed > s.maxSpeed) s.maxSpeed = s.speed;
    s.distanceM += stepDist;

    const dHeading = wrapAngleRad(s.heading - prevHeading);
    const targetLean = clamp(-dHeading * 4.5, -0.45, 0.45);
    s.leanAngle += (targetLean - s.leanAngle) * Math.min(1, dt * 10);

    // Smooth spin RPM decay outside spotlight burst
    if (!activeBurst) {
      s.spinRpm = Math.max(0, s.spinRpm - 180 * dt);
    }

    // Parabolic Axel Jump arc + multi-rotation spin animation
    if (this.airJumpTimer > 0) {
      this.airJumpTimer = Math.max(0, this.airJumpTimer - dt);
      const uAir = 1 - this.airJumpTimer / Math.max(0.01, this.airJumpDuration);
      s.y = Math.sin(uAir * Math.PI) * this.airJumpPeakY;
      s.vy = Math.cos(uAir * Math.PI) * (this.airJumpPeakY * Math.PI / Math.max(0.01, this.airJumpDuration));
      s.grounded = false;
      const spinEase = uAir < 0.85 ? uAir / 0.85 : 1;
      s.airSpinRad = (this.airJumpTargetSpinDeg * Math.PI / 180) * spinEase;
      s.totalAirSpinDeg = Math.abs((s.airSpinRad * 180) / Math.PI);
      s.pose = 'spin';
      if (this.airJumpTimer <= 0) {
        s.y = 0;
        s.vy = 0;
        s.grounded = true;
        s.airSpinRad = 0;
        s.totalAirSpinDeg = 0;
      }
    } else {
      s.y = 0;
      s.vy = 0;
      s.grounded = true;
      s.airSpinRad = 0;
      s.totalAirSpinDeg = 0;
    }

    // Update active dance move timer & SkaterState presentation fields
    if (this.activeMoveTimer > 0) {
      this.activeMoveTimer = Math.max(0, this.activeMoveTimer - dt);
      s.danceMoveProgress = 1 - this.activeMoveTimer / Math.max(0.01, this.activeMoveDuration);
      if (this.activeMoveTimer <= 0 && !this.finaleTriggered) {
        this.activeMove = 'glide';
        this.activeMoveLabel = 'GLIDE';
        this.strideLateralTarget = 0;
        s.danceMoveProgress = 0;
      }
    }
    s.danceMove = this.finaleTriggered ? 'finale_pose' : this.activeMove;
    s.danceMoveSide = this.activeMoveSide;
    s.stumbleTimer = this.stumbleTimer;

    // Mirror onto existing 7-state SkaterPoseState for GhostCodec compatibility
    if (this.stumbleTimer > 0.1) s.pose = 'wipeout';
    else if (!s.grounded) s.pose = 'spin';
    else if (s.danceMove === 'hydroblade') s.pose = 'duck';
    else if (s.danceMove === 'finale_pose') s.pose = 'powerslide';
    else if (s.danceMove === 'edge_left' || s.danceMove === 'edge_right') s.pose = 'carve';
    else s.pose = 'stride';

    if (s.grounded && (s.danceMove === 'edge_left' || s.danceMove === 'edge_right')) {
      s.stridePhase += (Math.PI / Math.max(0.15, this.activeMoveDuration)) * dt;
    } else if (s.grounded && s.danceMove !== 'hydroblade' && s.danceMove !== 'finale_pose') {
      s.stridePhase += dt * (2.8 + s.speed * 0.14);
    }

    // Glowing blade carve skid marks on ice
    for (let i = this.skidMarks.length - 1; i >= 0; i -= 1) {
      const m = this.skidMarks[i];
      if (!m) continue;
      m.age += dt;
      if (m.age > SKID_MAX_AGE_SEC) this.skidMarks.splice(i, 1);
    }
    this.skidAccum += dt;
    const emitEvery = s.danceMove === 'hydroblade' || s.danceMove === 'spiral' || s.danceMove === 'finale_pose' ? 0.04 : 0.095;
    if (s.grounded && this.skidAccum >= emitEvery) {
      this.skidAccum = 0;
      this.skidMarks.push({
        x: s.x,
        y: 0.04,
        z: s.z,
        heading: s.heading,
        charge: s.danceMove === 'finale_pose' ? 1.0 : s.danceMove === 'hydroblade' ? 0.78 : s.danceMove === 'spiral' ? 0.6 : 0.25,
        age: 0,
      });
      if (this.skidMarks.length > 160) this.skidMarks.shift();
    }

    // Prune callouts older than 1.6s
    this.callouts = this.callouts.filter((c) => s.elapsedSec - c.timestampSec < 1.6);

    if (s.elapsedSec >= this.chart.durationSec) {
      if (this.tutorialPractice) {
        // Seamlessly loop the practice drill until player finishes all steps or skips
        s.elapsedSec = 0;
        for (const rn of this.runtimeNotes) {
          rn.state = 'pending';
          rn.holdProgress = 0;
          rn.holdElapsedSec = 0;
          rn.holdMissGraceSec = 0;
          rn.tapsDone = 0;
        }
        this.consecutiveMisses = 0;
        this.finaleAnnounced = false;
        this.finaleTriggered = false;
        this.callouts = [];
        s.powersliding = false;
        s.slideCharge = 0;
        s.ducking = false;
        s.spinRpm = 0;
        s.y = 0;
        s.grounded = true;
        this.airJumpTimer = 0;
        this.stumbleTimer = 0;
        this.activeMove = 'glide';
        this.activeMoveTimer = 0;
        this.activeMoveLabel = 'GLIDE';
        this.strideLateralOffset = 0;
        this.strideLateralTarget = 0;
      } else {
        this.finished = true;
      }
    }

    return {
      events,
      shieldHit: false,
      nearMiss: false,
      finished: this.finished,
      scrapedGuardrail: false,
      startedPowerslide: false,
      releasedSnapBoost: false,
    };
  }

  private computeAccuracyPct(): number {
    const judged = this.perfectCount + this.greatCount + this.goodCount + this.missCount;
    const denom = judged + this.missteps * 0.5;
    if (denom <= 0) return 100;
    const weighted = this.perfectCount * 1.0 + this.greatCount * 0.8 + this.goodCount * 0.52;
    return round1(clamp((weighted / denom) * 100, 0, 100));
  }

  private computeRhythmStats(): FigureRhythmStats {
    const accuracyPct = this.computeAccuracyPct();
    return {
      perfect: this.perfectCount,
      great: this.greatCount,
      good: this.goodCount,
      miss: this.missCount,
      missteps: this.missteps,
      accuracyPct,
      fullCombo: this.missCount === 0 && this.missteps === 0 && this.perfectCount + this.greatCount + this.goodCount > 0,
    };
  }

  private computeJudgeScores(): JudgeScores {
    const s = this.skater;
    const judged = Math.max(1, this.perfectCount + this.greatCount + this.goodCount + this.missCount);
    const totalNotes = Math.max(1, this.runtimeNotes.length);
    const accuracyRatio = clamp(
      (this.perfectCount * 1.0 + this.greatCount * 0.82 + this.goodCount * 0.52) /
        (judged + this.missteps * 0.5),
      0,
      1,
    );
    const perfectRatio = clamp(this.perfectCount / (judged + this.missteps * 0.35), 0, 1);
    const deductions = round1(
      s.wipeoutCount * this.tuning.figure.fallPenaltyTech +
        this.missedJumpStumbles * this.tuning.figure.fallPenaltyTech * 0.65,
    );
    const spinRatio = this.spinBurstsTotal > 0 ? clamp(this.spinBurstsCompleted / this.spinBurstsTotal, 0, 1) : 1;
    const holdRatio = this.holdsTotal > 0 ? clamp(this.holdsCompleted / this.holdsTotal, 0, 1) : 1;
    const comboRatio = clamp(s.maxCombo / Math.max(1, totalNotes * 0.65), 0, 1);
    const flowPct = s.elapsedSec > 0 ? (s.flowTimeTotal / s.elapsedSec) * 100 : 0;

    // Technical: timing precision + Axel rotation mastery + Spin Bursts - fall & spam deductions
    const techSpamPenalty = Math.min(4.2, Math.max(0, this.missteps - 4) * 0.14);
    const techRaw =
      1.4 +
      accuracyRatio * 5.8 +
      Math.min(1.6, this.highSpinJumpCount * 0.6) +
      spinRatio * 1.2 +
      (this.finaleTriggered ? 0.6 : 0) -
      deductions -
      techSpamPenalty;
    const technical = round1(clamp(techRaw, 1.0, 10.0));

    // Flow: hold execution + combo continuity + overdrive uptime - misstep disruption
    const flowRaw =
      1.6 +
      holdRatio * 3.2 +
      comboRatio * 3.8 +
      Math.min(2.2, flowPct * 0.06) -
      Math.min(5.0, this.missteps * 0.16);
    const flow = round1(clamp(flowRaw, 1.0, 10.0));

    // Style: move diversity + Perfect brilliance + clean Finale - anti-mash penalty
    const diversityCount =
      (this.moveCounts.carveFrames > 0 ? 1 : 0) +
      (this.moveCounts.jumpCount > 0 ? 1 : 0) +
      (this.holdsCompleted > 0 ? 1 : 0) +
      (this.spinBurstsCompleted > 0 ? 1 : 0) +
      (this.finaleTriggered ? 1 : 0);
    const styleRaw =
      1.2 +
      diversityCount * 0.85 +
      perfectRatio * 3.8 +
      (this.finaleTriggered ? 0.95 : 0) +
      (this.missCount === 0 && this.missteps === 0 ? 0.6 : 0) -
      Math.min(5.5, this.missteps * this.tuning.figure.misstepStylePenalty);
    const style = round1(clamp(styleRaw, 1.0, 10.0));

    const total = round1(clamp(technical + flow + style, 3.0, 30.0));
    const grade = getFigureGrade(total);
    return { technical, flow, style, total, grade, deductions };
  }

  getObservation(): PlaytestObservation {
    const t = this.skater.elapsedSec;
    const windows = this.getTimingWindows();
    const beatSample = sampleBeatPhaseAt(this.chart.beatTimesSec, t, this.chart.beatDurationSec);
    const beatDur = beatSample.beatDurSec;
    const beatDeltaSec = Math.min(beatSample.beatPhase * beatDur, (1 - beatSample.beatPhase) * beatDur);
    const activeBurst = this.getActiveSpinBurst();

    const nextCues: FigureRhythmCueObs[] = [];
    for (const rn of this.runtimeNotes) {
      if (rn.state === 'hit' || rn.state === 'missed') continue;
      const delta = rn.note.timeSec - t;
      if (delta > this.getLookaheadSec() + 0.35) break;
      if (delta < -windows.good - rn.note.durationSec - 0.1) continue;
      nextCues.push({
        id: rn.note.id,
        lane: rn.note.lane,
        kind: rn.note.kind,
        timeSec: rn.note.timeSec,
        durationSec: rn.note.durationSec,
        deltaSec: delta,
        ...(rn.note.spinDeg !== undefined ? { spinDeg: rn.note.spinDeg } : {}),
        ...(rn.note.targetTaps !== undefined ? { targetTaps: rn.note.targetTaps } : {}),
        holding: rn.state === 'holding',
      });
      if (nextCues.length >= 12) break;
    }

    return {
      mode: 'figure',
      elapsedSec: t,
      durationSec: this.chart.durationSec,
      s: this.skater.distanceM,
      lateral: 0,
      trackHalfWidth: this.tuning.figure.rinkHalfWidth,
      x: this.skater.x,
      z: this.skater.z,
      heading: this.skater.heading,
      y: this.skater.y,
      grounded: this.skater.grounded,
      speed: this.skater.speed,
      slideCharge: this.skater.slideCharge,
      powersliding: this.skater.powersliding,
      ducking: this.skater.ducking,
      flowActive: this.skater.flowActive,
      wipeoutTimer: this.skater.wipeoutTimer,
      airSpinDeg: Math.abs((this.skater.airSpinRad * 180) / Math.PI),
      vy: this.skater.vy,
      upcomingCurvature: 0,
      maxAbsCurvatureAhead: 0,
      beatDeltaSec,
      bpm: this.chart.bpm,
      hazards: [],
      inSpotlight: Boolean(activeBurst),
      inFinaleZone: this.isFinaleWindowOpen(),
      finaleActive: this.finaleAnnounced,
      rinkHalfWidth: this.tuning.figure.rinkHalfWidth,
      rinkHalfLength: this.tuning.figure.rinkHalfLength,
      rhythm: {
        routineId: this.routineId,
        difficulty: this.difficulty,
        songTimeSec: t,
        perfectWindowSec: windows.perfect,
        greatWindowSec: windows.great,
        goodWindowSec: windows.good,
        nextCues,
        activeSpinBurst: Boolean(activeBurst),
        spinBurstTapsRemaining: activeBurst
          ? Math.max(0, (activeBurst.note.targetTaps ?? 5) - activeBurst.tapsDone)
          : 0,
      },
    };
  }

  getHudState(): ModeHudSnapshot {
    const t = this.skater.elapsedSec;
    const remaining = Math.max(0, this.chart.durationSec - t);
    const progress01 = clamp(t / Math.max(1, this.chart.durationSec), 0, 1);
    const actIndex: 0 | 1 | 2 = progress01 < 0.35 ? 0 : progress01 < 0.7 ? 1 : 2;
    const lookahead = this.getLookaheadSec();
    const routine = getFigureRoutineDef(this.routineId);
    const beatSample = sampleBeatPhaseAt(this.chart.beatTimesSec, t, this.chart.beatDurationSec);
    const activeBurst = this.getActiveSpinBurst();

    const visibleNotes: FigureRhythmNoteRender[] = [];
    for (const rn of this.runtimeNotes) {
      const end = rn.note.timeSec + rn.note.durationSec;
      if (end < t - 0.35) continue;
      if (rn.note.timeSec > t + lookahead + 0.25) break;
      visibleNotes.push({
        id: rn.note.id,
        lane: rn.note.lane,
        kind: rn.note.kind,
        timeSec: rn.note.timeSec,
        durationSec: rn.note.durationSec,
        state: rn.state,
        holdProgress: rn.holdProgress,
        ...(rn.note.spinDeg !== undefined ? { spinDeg: rn.note.spinDeg } : {}),
        ...(rn.note.targetTaps !== undefined ? { targetTaps: rn.note.targetTaps } : {}),
        tapsDone: rn.tapsDone,
      });
    }

    return {
      mode: 'figure',
      timeRemainingSec: remaining,
      elapsedSec: t,
      progressPct: progress01 * 100,
      speedKmh: Math.round(clamp(this.skater.speed * 3.6 + 14, 18, 44)),
      score: this.skater.score,
      combo: this.skater.combo,
      flowMeter: this.skater.flowMeter,
      flowActive: this.skater.flowActive,
      slideCharge: this.skater.slideCharge,
      powersliding: this.skater.powersliding,
      ducking: this.skater.ducking,
      grounded: this.skater.grounded,
      airSpinDeg: Math.round(Math.abs((this.skater.airSpinRad * 180) / Math.PI)),
      bpm: this.chart.bpm,
      waveLabel: ACT_LABELS[actIndex],
      finaleActive: this.finaleAnnounced,
      spinRpm: Math.round(this.skater.spinRpm),
      distanceM: Math.round(this.skater.distanceM),
      callouts: this.callouts.map((c) => ({ ...c })),
      rhythm: {
        routineId: this.routineId,
        routineLabel: routine.label,
        difficulty: this.difficulty,
        actIndex,
        actLabel: ACT_LABELS[actIndex],
        songTimeSec: t,
        durationSec: this.chart.durationSec,
        beatDurationSec: this.chart.beatDurationSec,
        beatTimesSec: this.chart.beatTimesSec,
        beatPhase: beatSample.beatPhase,
        lookaheadSec: lookahead,
        visibleNotes,
        laneHeld: [...this.lastLaneHeld] as [boolean, boolean, boolean, boolean],
        lastJudgment: this.lastJudgment ? { ...this.lastJudgment } : null,
        accuracyPct: this.computeAccuracyPct(),
        perfectCount: this.perfectCount,
        greatCount: this.greatCount,
        goodCount: this.goodCount,
        missCount: this.missCount,
        missteps: this.missteps,
        activeSpinBurst: activeBurst
          ? {
              tapsDone: activeBurst.tapsDone,
              targetTaps: activeBurst.note.targetTaps ?? 5,
              remainingSec: Math.max(0, activeBurst.note.timeSec + activeBurst.note.durationSec - t),
            }
          : null,
        activeMoveLabel: this.activeMoveLabel,
        finaleCueActive: this.isFinaleWindowOpen(),
      },
    };
  }

  getRenderSnapshot(): ModeRenderSnapshot {
    const t = this.skater.elapsedSec;
    const progress01 = clamp(t / Math.max(1, this.chart.durationSec), 0, 1);
    const actIndex: 0 | 1 | 2 = progress01 < 0.35 ? 0 : progress01 < 0.7 ? 1 : 2;
    const routine = getFigureRoutineDef(this.routineId);
    const beatSample = sampleBeatPhaseAt(this.chart.beatTimesSec, t, this.chart.beatDurationSec);

    const cueMarkers: FigureStageCueMarker[] = [];
    for (const rn of this.runtimeNotes) {
      if (rn.note.kind === 'step') continue;
      if (rn.note.timeSec + rn.note.durationSec < t - 0.8) continue;
      if (rn.note.timeSec > t + 10) continue;
      cueMarkers.push({
        id: rn.note.id,
        kind: rn.note.kind,
        x: rn.worldX,
        z: rn.worldZ,
        radius: rn.note.kind === 'finale' ? 4.8 : rn.note.kind === 'spin_burst' ? 3.8 : 2.3,
        active: rn.state !== 'hit' && rn.state !== 'missed',
        progress: rn.note.kind === 'hold' ? rn.holdProgress : rn.state === 'hit' ? 1 : 0,
        accent:
          rn.note.kind === 'jump'
            ? '#ff2bd6'
            : rn.note.kind === 'hold'
              ? '#ffb800'
              : rn.note.kind === 'finale'
                ? '#ffd84d'
                : routine.accentPrimary,
      });
    }

    const rinkElements: ModeRinkElementRender[] = [
      {
        kind: 'ribbon',
        points: this.pathPoints.map((p) => ({ x: p.x, z: p.z })),
        closed: false,
        x: 0,
        z: 0,
        radius: this.tuning.figure.ribbonWidth,
        active: true,
        progress: progress01,
      },
    ];
    for (const m of cueMarkers) {
      if (m.kind === 'jump') {
        rinkElements.push({
          kind: 'launch_arc',
          points: [],
          x: m.x,
          z: m.z,
          radius: m.radius,
          active: m.active,
          progress: m.progress,
        });
      } else if (m.kind === 'spin_burst') {
        rinkElements.push({
          kind: 'spotlight',
          points: [],
          x: m.x,
          z: m.z,
          radius: m.radius,
          active: m.active,
          progress: m.progress,
        });
      } else if (m.kind === 'finale') {
        rinkElements.push({
          kind: 'finale',
          points: [],
          x: 0,
          z: 0,
          radius: this.tuning.figure.finaleZoneRadius,
          active: m.active,
          progress: m.progress,
        });
      }
    }

    return {
      mode: 'figure',
      spline: null,
      rinkHalfWidth: this.tuning.figure.rinkHalfWidth,
      rinkHalfLength: this.tuning.figure.rinkHalfLength,
      obstacles: [],
      rinkElements,
      skidMarks: this.skidMarks.map((m) => ({ ...m })),
      beatPhase: beatSample.beatPhase,
      waveIndex: actIndex,
      figureStage: {
        routineId: this.routineId,
        actIndex,
        accentPrimary: routine.accentPrimary,
        accentSecondary: routine.accentSecondary,
        pathPoints: this.pathPoints.map((p) => ({ x: p.x, z: p.z })),
        pathProgress: progress01,
        cueMarkers,
        activeDanceMove: this.skater.danceMove ?? 'glide',
        hitPulseColor: this.hitPulseColor,
        hitPulseStrength: this.hitPulseStrength,
      },
    };
  }

  isFinished(): boolean {
    return this.finished;
  }

  buildResult(): RunResult {
    const s = this.skater;
    const judgeScores = this.computeJudgeScores();
    const rhythmStats = this.computeRhythmStats();
    const diffBonus = this.difficulty === 'championship' ? 1.25 : this.difficulty === 'freestyle' ? 1.0 : 0.85;
    const creditsEarned = Math.max(
      25,
      Math.round((judgeScores.total * 6 + s.cleanJumpCount * 5 + (this.finaleTriggered ? 45 : 0)) * diffBonus),
    );
    return {
      mode: 'figure',
      seed: this.seed,
      completed: this.finished,
      survived: true,
      score: s.score,
      elapsedSec: s.elapsedSec,
      distanceM: s.distanceM,
      maxSpeed: s.maxSpeed,
      maxCombo: s.maxCombo,
      flowTimePct: s.elapsedSec > 0 ? (s.flowTimeTotal / s.elapsedSec) * 100 : 0,
      powerslideCount: s.powerslideCount,
      snapBoostCount: s.snapBoostCount,
      cleanJumpCount: s.cleanJumpCount,
      perfectPushCount: s.perfectPushCount,
      nearMissCount: s.nearMissCount,
      wipeoutCount: s.wipeoutCount,
      maxSingleSpinDeg: s.maxSingleSpinDeg,
      shieldsRemaining: 0,
      crashHotspots: this.crashHotspots.map((c) => ({ ...c })),
      judgeScores,
      finaleStopTriggered: this.finaleTriggered,
      figureRoutineId: this.routineId,
      figureDifficulty: this.difficulty,
      rhythmStats,
      creditsEarned,
      moveCounts: { ...this.moveCounts },
    };
  }

  auditGeometry(): GeometryAuditIssue[] {
    return auditFigureChart(
      this.chart,
      this.routineId,
      this.tuning.figure.rinkHalfWidth,
      this.tuning.figure.rinkHalfLength,
      this.chart.durationSec,
    );
  }
}
