import type { TrackSpline } from '../core/TrackSpline';
import type { TuningConfig } from '../core/TuningConfig';
import type {
  FigureDifficultyId,
  FigureDanceMove,
  FigureRoutineId,
  GameModeId,
  GeometryAuditIssue,
  InputFrame,
  PlaytestObservation,
  RhythmJudgment,
  RhythmLane,
  RhythmNoteKind,
  RunResult,
  SkaterState,
  SkidMarkSample,
  TrickEvent,
} from '../core/types';

export interface FigureRhythmNoteRender {
  id: number;
  lane: RhythmLane;
  kind: RhythmNoteKind;
  timeSec: number;
  durationSec: number;
  state: 'pending' | 'holding' | 'hit' | 'missed';
  holdProgress: number; // 0..1
  spinDeg?: number;
  targetTaps?: number;
  tapsDone?: number;
}

export interface FigureRhythmJudgmentHud {
  label: RhythmJudgment;
  timingOffsetMs: number; // negative = early, positive = late
  lane: RhythmLane;
  seq: number;
}

export interface FigureRhythmHudState {
  routineId: FigureRoutineId;
  routineLabel: string;
  difficulty: FigureDifficultyId;
  actIndex: 0 | 1 | 2;
  actLabel: string;
  songTimeSec: number;
  durationSec: number;
  beatDurationSec: number;
  beatTimesSec?: readonly number[];
  beatPhase?: number;
  lookaheadSec: number;
  visibleNotes: FigureRhythmNoteRender[];
  laneHeld: [boolean, boolean, boolean, boolean];
  lastJudgment: FigureRhythmJudgmentHud | null;
  accuracyPct: number;
  perfectCount: number;
  greatCount: number;
  goodCount: number;
  missCount: number;
  missteps: number;
  activeSpinBurst: {
    tapsDone: number;
    targetTaps: number;
    remainingSec: number;
  } | null;
  activeMoveLabel: string;
  finaleCueActive: boolean;
}

export interface FigureStageCueMarker {
  id: number;
  kind: RhythmNoteKind;
  x: number;
  z: number;
  radius: number;
  active: boolean;
  progress: number;
  accent: string;
}

export interface FigureStageRenderState {
  routineId: FigureRoutineId;
  actIndex: 0 | 1 | 2;
  accentPrimary: string;
  accentSecondary: string;
  pathPoints: Array<{ x: number; z: number }>;
  pathProgress: number; // 0..1
  cueMarkers: FigureStageCueMarker[];
  activeDanceMove: FigureDanceMove;
  hitPulseColor: number;
  hitPulseStrength: number; // 0..1
}

export interface ModeObstacleRender {
  id: number;
  kind: 'pylon' | 'low_bar' | 'duck_bar' | 'drone' | 'ramp' | 'slalom' | 'beat_gate';
  s: number;
  lateral: number;
  halfWidth: number;
  heightBottom: number;
  heightTop: number;
  passed: boolean;
  hit: boolean;
  accent?: string;
}

export interface ModeRinkElementRender {
  kind: 'ribbon' | 'launch_arc' | 'spotlight' | 'finale';
  points: Array<{ x: number; z: number }>;
  closed?: boolean;
  x: number;
  z: number;
  radius: number;
  active: boolean;
  progress: number;
}

export interface ModeHudSnapshot {
  mode: GameModeId;
  timeRemainingSec: number;
  elapsedSec: number;
  progressPct: number;
  speedKmh: number;
  score: number;
  combo: number;
  flowMeter: number;
  flowActive: boolean;
  slideCharge: number;
  powersliding: boolean;
  ducking: boolean;
  grounded: boolean;
  airSpinDeg: number;
  bpm: number;
  waveLabel?: string;
  shieldsRemaining?: number;
  maxShields?: number;
  cardioBpm?: number;
  inTargetZone?: boolean;
  turnWarning?: { dir: -1 | 1; severity: number } | null;
  sectorSplitsMs?: number[];
  lastSectorDeltaMs?: number | null;
  finaleActive?: boolean;
  spinRpm?: number;
  distanceM: number;
  courseLengthM?: number;
  callouts: TrickEvent[];
  rhythm?: FigureRhythmHudState;
}

export interface ModeRenderSnapshot {
  mode: GameModeId;
  spline: TrackSpline | null;
  rinkHalfWidth: number;
  rinkHalfLength: number;
  obstacles: ModeObstacleRender[];
  rinkElements: ModeRinkElementRender[];
  skidMarks: SkidMarkSample[];
  beatPhase: number; // 0..1
  waveIndex: number; // 0..2
  figureStage?: FigureStageRenderState;
}

export interface ModeStepEvents {
  events: TrickEvent[];
  shieldHit: boolean;
  nearMiss: boolean;
  finished: boolean;
  scrapedGuardrail: boolean;
  startedPowerslide: boolean;
  releasedSnapBoost: boolean;
}

export interface MiniGameMode {
  readonly id: GameModeId;
  readonly tuning: TuningConfig;
  readonly skater: SkaterState;
  readonly spline: TrackSpline | null;
  init(seed: number, tuning: TuningConfig): void;
  step(dt: number, input: InputFrame): ModeStepEvents;
  getObservation(): PlaytestObservation;
  getHudState(): ModeHudSnapshot;
  getRenderSnapshot(): ModeRenderSnapshot;
  isFinished(): boolean;
  buildResult(): RunResult;
  auditGeometry(): GeometryAuditIssue[];
}
