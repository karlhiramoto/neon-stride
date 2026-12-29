import type { TrackSpline } from '../core/TrackSpline';
import type { TuningConfig } from '../core/TuningConfig';
import type {
  GameModeId,
  GeometryAuditIssue,
  InputFrame,
  PlaytestObservation,
  RunResult,
  SkaterState,
  SkidMarkSample,
  TrickEvent,
} from '../core/types';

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
