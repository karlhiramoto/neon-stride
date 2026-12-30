export type GameModeId = 'cardio' | 'figure' | 'downhill';

export type MobileControlMode = 'gesture' | 'tilt' | 'pads';

export type SkateStyleId =
  | 'urban_inline'
  | 'speed_3x110'
  | 'retro_quads'
  | 'figure_blades';

export type PaletteId =
  | 'cyber_cyan'
  | 'vapor_magenta'
  | 'solar_gold'
  | 'hyper_lime';

export type TrailStyleId =
  | 'neon_ribbon'
  | 'spark_plasma'
  | 'holo_grid'
  | 'prism_wave';

export type AchievementId =
  | 'first_stride'
  | 'snap_master'
  | 'flow_state'
  | 'zero_crash_cardio'
  | 'triple_axel'
  | 'judge_favorite'
  | 'sub_two_downhill'
  | 'daily_streak_3';

export type FigureRoutineId =
  | 'midnight_waltz'
  | 'neon_disco'
  | 'hyper_gala'
  | 'dance_party'
  | 'ciclos_infinitos';

export type SoundtrackTrackId = FigureRoutineId | 'jungle_dnb';

export type ArcadeTrackSelection = 'playlist' | SoundtrackTrackId;

export type FigureDifficultyId = 'showcase' | 'freestyle' | 'championship';

export type RhythmLane = 0 | 1 | 2 | 3;

export type RhythmNoteKind = 'step' | 'jump' | 'hold' | 'spin_burst' | 'finale';

export type RhythmJudgment = 'perfect' | 'great' | 'good' | 'miss';

export type FigureDanceMove =
  | 'glide'
  | 'edge_left'
  | 'edge_right'
  | 'spiral'
  | 'hydroblade'
  | 'axel_jump'
  | 'spotlight_spin'
  | 'finale_pose'
  | 'stumble';

export interface RhythmInputChannel {
  pressed: readonly [boolean, boolean, boolean, boolean];
  held: readonly [boolean, boolean, boolean, boolean];
}

export interface FigureRhythmStats {
  perfect: number;
  great: number;
  good: number;
  miss: number;
  missteps: number;
  accuracyPct: number;
  fullCombo: boolean;
}

export interface FigureRhythmCueObs {
  id: number;
  lane: RhythmLane;
  kind: RhythmNoteKind;
  timeSec: number;
  durationSec: number;
  deltaSec: number; // cue.timeSec - songTimeSec (0 = exact hit moment)
  spinDeg?: number;
  targetTaps?: number;
  holding: boolean;
}

export interface FigureRhythmObservation {
  routineId: FigureRoutineId;
  difficulty: FigureDifficultyId;
  songTimeSec: number;
  perfectWindowSec: number;
  greatWindowSec: number;
  goodWindowSec: number;
  nextCues: FigureRhythmCueObs[];
  activeSpinBurst: boolean;
  spinBurstTapsRemaining: number;
}

export type SkaterPoseState =
  | 'stride'
  | 'carve'
  | 'jump'
  | 'spin'
  | 'powerslide'
  | 'duck'
  | 'wipeout';

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface InputFrame {
  /** Analog carving/steering in [-1, 1]. -1 = left, +1 = right. */
  steer: number;
  /** Rising edge tap for Rhythm Double-Push or Spotlight Spin boost. */
  pushTap: boolean;
  /** Rising edge press to jump/ollie. */
  jumpPressed: boolean;
  /** Held jump button (optional grab visual / extended arc cue). */
  jumpHeld: boolean;
  /** Held powerslide button (brakes/drifts while carving & charges Snap Boost). */
  powerslideHeld: boolean;
  /** Held aero duck/tuck button (lowers hitbox height & drag). */
  duckHeld: boolean;
  /** Air or rink spin direction: -1 left, 0 none, +1 right. */
  spinDir: -1 | 0 | 1;
  /** Optional 4-lane rhythm-dance input channel (Figure & Freestyle Jam). */
  rhythm?: RhythmInputChannel;
}

export const EMPTY_RHYTHM_INPUT: Readonly<RhythmInputChannel> = Object.freeze({
  pressed: Object.freeze([false, false, false, false]) as readonly [boolean, boolean, boolean, boolean],
  held: Object.freeze([false, false, false, false]) as readonly [boolean, boolean, boolean, boolean],
});

export const EMPTY_INPUT: Readonly<InputFrame> = Object.freeze({
  steer: 0,
  pushTap: false,
  jumpPressed: false,
  jumpHeld: false,
  powerslideHeld: false,
  duckHeld: false,
  spinDir: 0 as const,
});

export interface SkaterState {
  mode: 'spline' | 'rink';
  // Spline coordinates (used in cardio & downhill)
  s: number;
  lateral: number;
  lateralVel: number;
  // Open-rink coordinates (used in figure)
  x: number;
  z: number;
  heading: number; // radians, 0 = -Z (forward)
  // Shared kinematics
  y: number;
  vy: number;
  speed: number;
  forwardVelX: number;
  forwardVelZ: number;
  leanAngle: number;
  pose: SkaterPoseState;
  grounded: boolean;
  colliderHeight: number;
  // Jump / spin / trick timers
  coyoteTimer: number;
  jumpBufferTimer: number;
  airSpinRad: number;
  totalAirSpinDeg: number;
  spinVelRad: number;
  spinRpm: number;
  // Powerslide & Snap Boost
  powersliding: boolean;
  powerslideDir: -1 | 0 | 1;
  slideCharge: number; // 0..1
  snapBoostTimer: number;
  // Duck / tuck
  ducking: boolean;
  // Double-push stride rhythm
  stridePhase: number;
  strideSide: -1 | 1;
  lastPushCooldown: number;
  // Recovery & status
  wipeoutTimer: number;
  invulnTimer: number;
  hitstopTimer: number;
  // Scoring / flow state
  score: number;
  combo: number;
  comboTimer: number;
  maxCombo: number;
  flowMeter: number; // 0..1
  flowActive: boolean;
  flowTimer: number;
  flowTimeTotal: number;
  // Counters
  distanceM: number;
  maxSpeed: number;
  powerslideCount: number;
  snapBoostCount: number;
  cleanJumpCount: number;
  perfectPushCount: number;
  nearMissCount: number;
  wipeoutCount: number;
  maxSingleSpinDeg: number;
  elapsedSec: number;
  // Optional choreographic dance presentation fields (Figure & Freestyle Jam)
  danceMove?: FigureDanceMove;
  danceMoveProgress?: number; // 0..1 progress inside active move
  danceMoveSide?: -1 | 1;
  stumbleTimer?: number;
}

export type TrickEventType =
  | 'perfect_push'
  | 'good_push'
  | 'jump'
  | 'clean_land'
  | 'wipeout'
  | 'powerslide_start'
  | 'snap_boost'
  | 'near_miss'
  | 'flow_enter'
  | 'flow_exit'
  | 'ramp_launch'
  | 'shield_hit'
  | 'slalom_gate'
  | 'ribbon_hit'
  | 'spotlight_spin'
  | 'finale_stop'
  | 'rhythm_perfect'
  | 'rhythm_great'
  | 'rhythm_good'
  | 'rhythm_miss'
  | 'rhythm_hold_complete'
  | 'rhythm_spin_complete';

export interface TrickEvent {
  type: TrickEventType;
  label: string;
  points: number;
  timestampSec: number;
  magnitude?: number;
}

export interface SkidMarkSample {
  x: number;
  y: number;
  z: number;
  heading: number;
  charge: number;
  age: number;
}

export interface JudgeScores {
  technical: number; // 0.0..10.0
  flow: number; // 0.0..10.0
  style: number; // 0.0..10.0
  total: number; // 0.0..30.0
  grade: 'S+' | 'S' | 'A' | 'B' | 'C';
  deductions: number;
}

export interface CrashHotspot {
  s: number;
  x: number;
  z: number;
  reason: string;
  speed: number;
  curvature: number;
}

export interface RunResult {
  mode: GameModeId;
  seed: number;
  completed: boolean;
  survived: boolean;
  score: number;
  elapsedSec: number;
  distanceM: number;
  maxSpeed: number;
  maxCombo: number;
  flowTimePct: number;
  powerslideCount: number;
  snapBoostCount: number;
  cleanJumpCount: number;
  perfectPushCount: number;
  nearMissCount: number;
  wipeoutCount: number;
  maxSingleSpinDeg: number;
  shieldsRemaining: number;
  crashHotspots: CrashHotspot[];
  // Mode-specific extras
  cardioZonePct?: number;
  cardioAvgBpm?: number;
  judgeScores?: JudgeScores;
  downhillTimeMs?: number;
  slalomGatesHit?: number;
  sectorSplitsMs?: number[];
  finaleStopTriggered?: boolean;
  figureRoutineId?: FigureRoutineId;
  figureDifficulty?: FigureDifficultyId;
  rhythmStats?: FigureRhythmStats;
  // Credits earned
  creditsEarned: number;
  // Internal move counts for diversity metrics
  moveCounts: {
    carveFrames: number;
    jumpCount: number;
    duckFrames: number;
    powerslideCount: number;
    pushOrSpinCount: number;
  };
}

export interface HazardLookahead {
  kind: 'pylon' | 'low_bar' | 'duck_bar' | 'drone' | 'ramp' | 'slalom' | 'beat_gate';
  s: number;
  distAhead: number;
  lateralCenter: number;
  halfWidth: number;
  heightBottom: number;
  heightTop: number;
  recommendedLateral?: number;
}

export interface RinkTargetLookahead {
  kind: 'ribbon' | 'launch_arc' | 'spotlight' | 'finale';
  x: number;
  z: number;
  radius: number;
  distance: number;
}

export interface PlaytestObservation {
  mode: GameModeId;
  elapsedSec: number;
  durationSec: number;
  s: number;
  lateral: number;
  trackHalfWidth: number;
  x: number;
  z: number;
  heading: number;
  y: number;
  grounded: boolean;
  speed: number;
  slideCharge: number;
  powersliding: boolean;
  ducking: boolean;
  flowActive: boolean;
  wipeoutTimer: number;
  airSpinDeg: number;
  vy: number;
  upcomingCurvature: number; // max signed curvature within lookahead
  maxAbsCurvatureAhead: number;
  beatDeltaSec: number; // distance to nearest beat in seconds (0 = exact beat)
  bpm: number;
  hazards: HazardLookahead[];
  rinkTarget?: RinkTargetLookahead;
  inSpotlight?: boolean;
  inFinaleZone?: boolean;
  finaleActive?: boolean;
  rinkHalfWidth?: number;
  rinkHalfLength?: number;
  shieldsRemaining?: number;
  rhythm?: FigureRhythmObservation;
}

export interface GeometryAuditIssue {
  code: string;
  s: number;
  message: string;
}

export const FIXED_DT = 1 / 60;
export const NORMAL_COLLIDER_HEIGHT = 1.75;
export const DUCK_COLLIDER_HEIGHT = 0.95;
