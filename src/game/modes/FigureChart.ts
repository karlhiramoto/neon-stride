import { SeededRandom } from '../core/prng';
import type { TuningConfig } from '../core/TuningConfig';
import type {
  FigureDifficultyId,
  FigureRoutineId,
  GeometryAuditIssue,
  RhythmLane,
  RhythmNoteKind,
} from '../core/types';
import { FIGURE_TRACK_MAPS, type FigureBarSection } from './FigureTrackMaps';

export interface FigureRoutineDef {
  id: FigureRoutineId;
  label: string;
  shortLabel: string;
  artist: string;
  audioFile: string;
  bpm: number;
  durationSec: number;
  accentPrimary: string;
  accentSecondary: string;
  accentPrimaryHex: number;
  accentSecondaryHex: number;
  subtitle: string;
}

export interface FigureDifficultyDef {
  id: FigureDifficultyId;
  label: string;
  windowScale: number;
  lookaheadScale: number;
  density: number; // 1 = showcase, 2 = freestyle, 3 = championship
  spinTapBase: number;
  axelTierBoost: number; // 0 = 360/540, 1 = 360/720, 2 = 540/1080
  holdFreq: number;
  allowFalls: boolean;
}

export const FIGURE_ROUTINES: ReadonlyArray<FigureRoutineDef> = [
  {
    id: 'midnight_waltz',
    label: FIGURE_TRACK_MAPS.midnight_waltz.title,
    shortLabel: FIGURE_TRACK_MAPS.midnight_waltz.shortLabel,
    artist: FIGURE_TRACK_MAPS.midnight_waltz.artist,
    audioFile: FIGURE_TRACK_MAPS.midnight_waltz.audioFile,
    bpm: FIGURE_TRACK_MAPS.midnight_waltz.bpm,
    durationSec: FIGURE_TRACK_MAPS.midnight_waltz.routineDurationSec,
    accentPrimary: '#36f5ff',
    accentSecondary: '#b28cff',
    accentPrimaryHex: 0x36f5ff,
    accentSecondaryHex: 0xb28cff,
    subtitle: 'Niva · flowing 102 BPM groove · wide edges & spirals',
  },
  {
    id: 'neon_disco',
    label: FIGURE_TRACK_MAPS.neon_disco.title,
    shortLabel: FIGURE_TRACK_MAPS.neon_disco.shortLabel,
    artist: FIGURE_TRACK_MAPS.neon_disco.artist,
    audioFile: FIGURE_TRACK_MAPS.neon_disco.audioFile,
    bpm: FIGURE_TRACK_MAPS.neon_disco.bpm,
    durationSec: FIGURE_TRACK_MAPS.neon_disco.routineDurationSec,
    accentPrimary: '#ff2bd6',
    accentSecondary: '#00e5ff',
    accentPrimaryHex: 0xff2bd6,
    accentSecondaryHex: 0x00e5ff,
    subtitle: 'Niva · driving 128 BPM midnight synth · hydroblades & spins',
  },
  {
    id: 'hyper_gala',
    label: FIGURE_TRACK_MAPS.hyper_gala.title,
    shortLabel: FIGURE_TRACK_MAPS.hyper_gala.shortLabel,
    artist: FIGURE_TRACK_MAPS.hyper_gala.artist,
    audioFile: FIGURE_TRACK_MAPS.hyper_gala.audioFile,
    bpm: FIGURE_TRACK_MAPS.hyper_gala.bpm,
    durationSec: FIGURE_TRACK_MAPS.hyper_gala.routineDurationSec,
    accentPrimary: '#ffb800',
    accentSecondary: '#39ff88',
    accentPrimaryHex: 0xffb800,
    accentSecondaryHex: 0x39ff88,
    subtitle: 'Partee Citee · upbeat 128 BPM party · playful footwork',
  },
  {
    id: 'dance_party',
    label: FIGURE_TRACK_MAPS.dance_party.title,
    shortLabel: FIGURE_TRACK_MAPS.dance_party.shortLabel,
    artist: FIGURE_TRACK_MAPS.dance_party.artist,
    audioFile: FIGURE_TRACK_MAPS.dance_party.audioFile,
    bpm: FIGURE_TRACK_MAPS.dance_party.bpm,
    durationSec: FIGURE_TRACK_MAPS.dance_party.routineDurationSec,
    accentPrimary: '#39ff88',
    accentSecondary: '#ff2bd6',
    accentPrimaryHex: 0x39ff88,
    accentSecondaryHex: 0xff2bd6,
    subtitle: 'BoDleasons · bright 128 BPM sprint · high-energy drops',
  },
  {
    id: 'ciclos_infinitos',
    label: FIGURE_TRACK_MAPS.ciclos_infinitos.title,
    shortLabel: FIGURE_TRACK_MAPS.ciclos_infinitos.shortLabel,
    artist: FIGURE_TRACK_MAPS.ciclos_infinitos.artist,
    audioFile: FIGURE_TRACK_MAPS.ciclos_infinitos.audioFile,
    bpm: FIGURE_TRACK_MAPS.ciclos_infinitos.bpm,
    durationSec: FIGURE_TRACK_MAPS.ciclos_infinitos.routineDurationSec,
    accentPrimary: '#b28cff',
    accentSecondary: '#ff6b00',
    accentPrimaryHex: 0xb28cff,
    accentSecondaryHex: 0xff6b00,
    subtitle: 'Niva · hypnotic 130 BPM cycles · crisp jumps & spin bursts',
  },
];

export const FIGURE_DIFFICULTIES: ReadonlyArray<FigureDifficultyDef> = [
  {
    id: 'showcase',
    label: 'Showcase (Easy)',
    windowScale: 1.38,
    lookaheadScale: 1.1,
    density: 1,
    spinTapBase: 3,
    axelTierBoost: 0,
    holdFreq: 0.45,
    allowFalls: false,
  },
  {
    id: 'freestyle',
    label: 'Freestyle',
    windowScale: 1.0,
    lookaheadScale: 0.96,
    density: 2,
    spinTapBase: 5,
    axelTierBoost: 1,
    holdFreq: 0.55,
    allowFalls: true,
  },
  {
    id: 'championship',
    label: 'Championship',
    windowScale: 0.8,
    lookaheadScale: 0.82,
    density: 3,
    spinTapBase: 7,
    axelTierBoost: 2,
    holdFreq: 0.65,
    allowFalls: true,
  },
];

const DEFAULT_ROUTINE: FigureRoutineDef = FIGURE_ROUTINES[0] ?? {
  id: 'midnight_waltz',
  label: FIGURE_TRACK_MAPS.midnight_waltz.title,
  shortLabel: FIGURE_TRACK_MAPS.midnight_waltz.shortLabel,
  artist: FIGURE_TRACK_MAPS.midnight_waltz.artist,
  audioFile: FIGURE_TRACK_MAPS.midnight_waltz.audioFile,
  bpm: FIGURE_TRACK_MAPS.midnight_waltz.bpm,
  durationSec: FIGURE_TRACK_MAPS.midnight_waltz.routineDurationSec,
  accentPrimary: '#36f5ff',
  accentSecondary: '#b28cff',
  accentPrimaryHex: 0x36f5ff,
  accentSecondaryHex: 0xb28cff,
  subtitle: 'Niva · flowing 102 BPM groove · wide edges & spirals',
};

const DEFAULT_DIFFICULTY: FigureDifficultyDef = {
  id: 'showcase',
  label: 'Showcase (Easy)',
  windowScale: 1.38,
  lookaheadScale: 1.1,
  density: 1,
  spinTapBase: 3,
  axelTierBoost: 0,
  holdFreq: 0.45,
  allowFalls: false,
};

export function getFigureRoutineDef(id: FigureRoutineId): FigureRoutineDef {
  return FIGURE_ROUTINES.find((r) => r.id === id) ?? DEFAULT_ROUTINE;
}

export function getFigureDifficultyDef(id: FigureDifficultyId): FigureDifficultyDef {
  return FIGURE_DIFFICULTIES.find((d) => d.id === id) ?? DEFAULT_DIFFICULTY;
}

export function getDailyFigureRoutine(seed: number): FigureRoutineId {
  const idx = Math.abs(Math.floor(seed)) % FIGURE_ROUTINES.length;
  return FIGURE_ROUTINES[idx]?.id ?? 'neon_disco';
}

export interface RhythmNote {
  id: number;
  lane: RhythmLane;
  kind: RhythmNoteKind;
  timeSec: number;
  durationSec: number; // > 0 for hold & spin_burst
  actIndex: 0 | 1 | 2;
  spinDeg?: number;
  targetTaps?: number;
  styleTag?: 'spiral' | 'hydroblade';
}

export interface ChoreoPathSample {
  x: number;
  z: number;
  heading: number; // radians, 0 = -Z
  speedScale: number;
  actIndex: 0 | 1 | 2;
  zoneKind: 'flow' | 'spotlight' | 'finale';
}

export interface GeneratedFigureChart {
  routineId: FigureRoutineId;
  difficulty: FigureDifficultyId;
  bpm: number;
  durationSec: number;
  beatDurationSec: number;
  beatTimesSec: readonly number[];
  notes: RhythmNote[];
}

const VALID_ROUTINE_IDS = new Set<string>(FIGURE_ROUTINES.map((r) => r.id));
const VALID_DIFFICULTY_IDS = new Set<string>(FIGURE_DIFFICULTIES.map((d) => d.id));

export function isValidFigureRoutineId(v: unknown): v is FigureRoutineId {
  return typeof v === 'string' && VALID_ROUTINE_IDS.has(v);
}

export function isValidFigureDifficultyId(v: unknown): v is FigureDifficultyId {
  return typeof v === 'string' && VALID_DIFFICULTY_IDS.has(v);
}

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

function smoothstep(t: number): number {
  const u = clamp(t, 0, 1);
  return u * u * (3 - 2 * u);
}

/**
 * Evaluates raw un-differentiated rink coordinates for a routine at progress [0, 1].
 * Guaranteed strictly inside [-hw + 2.8, hw - 2.8] x [-hl + 2.4, hl - 2.4].
 */
function rawChoreoPoint(
  routineId: FigureRoutineId,
  uRaw: number,
  hw: number,
  hl: number,
  durationSec = 80,
): { x: number; z: number; actIndex: 0 | 1 | 2; zoneKind: 'flow' | 'spotlight' | 'finale' } {
  const u = clamp(uRaw, 0, 1);
  const rx = Math.max(4, hw - 3.6);
  const rz = Math.max(3.5, hl - 3.1);

  const finaleStartU = Math.max(0.87, 1 - 10.0 / Math.max(20, durationSec));
  const actIndex: 0 | 1 | 2 = u < 0.35 ? 0 : u < 0.70 ? 1 : 2;
  let zoneKind: 'flow' | 'spotlight' | 'finale' = 'flow';
  if (u >= finaleStartU) zoneKind = 'finale';
  else if ((u >= 0.48 && u <= 0.57) || (u >= 0.77 && u <= 0.85)) zoneKind = 'spotlight';

  // Scale rink loop phase proportionally for full 3-4 min songs so auto-glide stays lively
  // (~1 lap per ~80s) while always spiraling cleanly into center ice during the final 13%.
  const laps = Math.max(1, durationSec / 80);
  const uLoop = u * laps;

  let bx = 0;
  let bz = 0;
  if (routineId === 'midnight_waltz') {
    // Graceful sweeping Figure-8s -> wide waltz oval -> gentle spiral to center
    const t = uLoop * Math.PI * 2;
    const figure8 = Math.sin(t * 1.5);
    const sweep = Math.sin(t * 3.0);
    const phase = uLoop * Math.PI * 4.0;
    bx = (0.55 * figure8 + 0.45 * Math.cos(phase)) * rx * 0.88;
    bz = (0.52 * sweep + 0.48 * Math.sin(phase * 0.5)) * rz * 0.86;
  } else if (routineId === 'hyper_gala') {
    // Dramatic diagonal Olympic star arcs & perimeter speed sweeps
    const t = uLoop * Math.PI * 2;
    bx = (Math.sin(t * 2.0) * 0.72 + Math.sin(t * 5.0) * 0.28) * rx * 0.92;
    bz = (Math.cos(t * 1.5) * 0.68 - Math.sin(t * 3.5) * 0.32) * rz * 0.88;
  } else if (routineId === 'dance_party') {
    // High-energy double-loop clover crossing center ice on every chorus drop
    const t = uLoop * Math.PI * 2;
    bx = (Math.sin(t * 3.0) * 0.68 + Math.cos(t * 1.0) * 0.32) * rx * 0.88;
    bz = (Math.sin(t * 2.0) * 0.74 - Math.cos(t * 4.0) * 0.26) * rz * 0.86;
  } else if (routineId === 'ciclos_infinitos') {
    // Hypnotic spiraling infinite-loop ribbon expanding & contracting around center
    const t = uLoop * Math.PI * 2;
    const radiusMod = 0.66 + 0.3 * Math.sin(t * 2.5);
    bx = Math.sin(t * 2.5) * radiusMod * rx * 0.92;
    bz = Math.cos(t * 1.5) * radiusMod * rz * 0.88;
  } else {
    // neon_disco (Midnight Run): snappy butterfly crossovers curving past wing spotlights
    const t = uLoop * Math.PI * 2;
    bx = (Math.sin(t * 2.0) * 0.78 + Math.cos(t * 3.0) * 0.22) * rx * 0.9;
    bz = (Math.sin(t * 4.0) * 0.55 + Math.cos(t * 1.0) * 0.45) * rz * 0.85;
  }

  // Smooth pull into Act 2 wing spotlight & Act 3 center spotlight, then center finale
  if (u > 0.43 && u < 0.61) {
    const k = Math.sin(clamp((u - 0.43) / 0.18, 0, 1) * Math.PI);
    const blend = smoothstep(k) * 0.72;
    const spotX = routineId === 'midnight_waltz' ? -rx * 0.42 : rx * 0.46;
    const spotZ = -rz * 0.18;
    bx = bx + (spotX - bx) * blend;
    bz = bz + (spotZ - bz) * blend;
  } else if (u > 0.73 && u < 0.87) {
    const k = Math.sin(clamp((u - 0.73) / 0.14, 0, 1) * Math.PI);
    const blend = smoothstep(k) * 0.8;
    const spotX = routineId === 'hyper_gala' ? 0 : -rx * 0.24;
    const spotZ = rz * 0.1;
    bx = bx + (spotX - bx) * blend;
    bz = bz + (spotZ - bz) * blend;
  }

  // Graceful spiraling finish directly onto center ice (0, 0) for the Golden Finale Pose
  // Scaled to wall-clock seconds so 4-minute songs don't park at center ice for 5+ seconds.
  const finaleHoldU = Math.max(finaleStartU + 0.01, Math.min(0.996, 1 - 1.5 / Math.max(20, durationSec)));
  if (u > finaleStartU) {
    const finT = smoothstep((u - finaleStartU) / (finaleHoldU - finaleStartU));
    bx = bx * (1 - finT);
    bz = bz * (1 - finT);
  }

  const maxX = Math.max(1, hw - 2.8);
  const maxZ = Math.max(1, hl - 2.4);
  return {
    x: clamp(bx, -maxX, maxX),
    z: clamp(bz, -maxZ, maxZ),
    actIndex,
    zoneKind,
  };
}

/**
 * Samples the C1-continuous choreographed auto-glide path across the Cyber Rink.
 */
export function sampleChoreoPath(
  routineId: FigureRoutineId,
  progress01: number,
  hw: number,
  hl: number,
  durationSec = 80,
): ChoreoPathSample {
  const u = clamp(progress01, 0, 1);
  const eps = 0.0012 / Math.max(1, durationSec / 80);
  const cur = rawChoreoPoint(routineId, u, hw, hl, durationSec);
  const prev = rawChoreoPoint(routineId, Math.max(0, u - eps), hw, hl, durationSec);
  const next = rawChoreoPoint(routineId, Math.min(1, u + eps), hw, hl, durationSec);
  const dx = next.x - prev.x;
  const dz = next.z - prev.z;
  const mag = Math.hypot(dx, dz);
  const heading = mag > 1e-5 ? Math.atan2(dx, -dz) : 0;
  const speedScale =
    cur.zoneKind === 'finale'
      ? 0.28
      : cur.zoneKind === 'spotlight'
        ? 0.62
        : 0.92 + 0.18 * (cur.actIndex === 2 ? 1 : cur.actIndex === 1 ? 0.5 : 0);
  return {
    x: cur.x,
    z: cur.z,
    heading,
    speedScale,
    actIndex: cur.actIndex,
    zoneKind: cur.zoneKind,
  };
}

function noteKindMinGap(kind: RhythmNoteKind): number {
  if (kind === 'hold' || kind === 'spin_burst') return 0.26;
  return 0.12;
}

/**
 * Deterministically builds a real-beat-locked 3-act rhythm & dance chart using each
 * track's DSP-extracted beatTimestamps and energy sections ('intro' | 'groove' | 'drop' | 'breakdown').
 */
export function generateFigureChart(
  routineId: FigureRoutineId,
  difficulty: FigureDifficultyId,
  seed: number,
  tuning: TuningConfig,
): GeneratedFigureChart {
  const trackMap = FIGURE_TRACK_MAPS[routineId] ?? FIGURE_TRACK_MAPS.midnight_waltz;
  const diff = getFigureDifficultyDef(difficulty);
  const rng = new SeededRandom((seed ^ 0x4f1bbcdc ^ (routineId.length * 919) ^ (difficulty.length * 313)) >>> 0);

  const bpm = trackMap.bpm;
  const beatDur = 60 / bpm;
  // Honor explicit custom tuning duration (e.g. shortened unit-test runs) while letting
  // full routines use their musical bar-aligned cut when using the default 72s tuning.
  const isDefaultDur = Math.abs(tuning.figure.durationSec - 72) < 0.01;
  const durationSec = isDefaultDur ? trackMap.routineDurationSec : Math.max(8, tuning.figure.durationSec);
  const beatTimesSec = trackMap.beatTimesSec.filter((bt) => bt >= 0 && bt <= durationSec + 0.01);

  const leadInSec = Math.min(Math.max(2.4, beatDur * 4), durationSec * 0.22);
  const finaleLeadSec = Math.min(2.6, Math.max(1.5, beatDur * 3.2));
  const targetFinaleCutoff = Math.max(leadInSec + beatDur * 3, durationSec - finaleLeadSec);

  // Snap the Golden Finale Pose to an actual bar downbeat inside the track's closing window
  let finaleTimeSec = targetFinaleCutoff;
  for (let i = 0; i < beatTimesSec.length; i += 1) {
    const bt = beatTimesSec[i] ?? 0;
    if (bt >= leadInSec + beatDur * 3 && bt <= durationSec - 1.35 && i % 4 === 0) {
      finaleTimeSec = bt;
    }
  }
  if (finaleTimeSec > durationSec - 1.2 || finaleTimeSec < leadInSec + beatDur * 2) {
    // Fallback to latest beat strictly inside [leadInSec + 2*beatDur, durationSec - 1.1]
    for (let i = beatTimesSec.length - 1; i >= 0; i -= 1) {
      const bt = beatTimesSec[i] ?? 0;
      if (bt <= durationSec - 1.15 && bt >= leadInSec + beatDur * 2) {
        finaleTimeSec = bt;
        break;
      }
    }
  }

  const rawNotes: RhythmNote[] = [];
  let nextId = 1;
  const lastLaneEnd: [number, number, number, number] = [-10, -10, -10, -10];

  const pushNote = (
    lane: RhythmLane,
    kind: RhythmNoteKind,
    timeSec: number,
    actIndex: 0 | 1 | 2,
    opts?: { durationSec?: number; spinDeg?: number; targetTaps?: number; styleTag?: 'spiral' | 'hydroblade' },
  ): boolean => {
    const dur = Math.max(0, opts?.durationSec ?? 0);
    if (timeSec < leadInSec - 0.001 || timeSec + dur > finaleTimeSec - beatDur * 0.5) {
      return false;
    }
    const minGap = noteKindMinGap(kind);
    if (timeSec < lastLaneEnd[lane] + minGap) {
      return false;
    }
    if (kind === 'spin_burst') {
      for (let l = 0; l < 4; l += 1) {
        lastLaneEnd[l as RhythmLane] = Math.max(lastLaneEnd[l as RhythmLane], timeSec + dur + beatDur * 0.5);
      }
    } else {
      lastLaneEnd[lane] = timeSec + dur;
    }
    rawNotes.push({
      id: nextId++,
      lane,
      kind,
      timeSec: Math.round(timeSec * 1000) / 1000,
      durationSec: Math.round(dur * 1000) / 1000,
      actIndex,
      ...(opts?.spinDeg !== undefined ? { spinDeg: opts.spinDeg } : {}),
      ...(opts?.targetTaps !== undefined ? { targetTaps: opts.targetTaps } : {}),
      ...(opts?.styleTag !== undefined ? { styleTag: opts.styleTag } : {}),
    });
    return true;
  };

  // Group extracted beats into musical 4-beat bars
  const numBars = Math.floor(beatTimesSec.length / 4);
  const barSectionAt = (barIdx: number): FigureBarSection =>
    trackMap.barSections[barIdx] ?? (barIdx < 4 ? 'intro' : 'groove');

  // Align Spotlight Spin Bursts directly to real energetic bars (2 for < 140s, 3 for full 3-4 min songs)
  const hasFullBursts = durationSec >= 28 && numBars >= 14;
  const pickBurstBar = (targetFrac: number, loFrac: number, hiFrac: number, avoidBars: number[]): number => {
    const loBar = Math.max(2, Math.floor(numBars * loFrac));
    const hiBar = Math.min(numBars - 3, Math.floor(numBars * hiFrac));
    const ideal = numBars * targetFrac;
    let best = Math.max(loBar, Math.min(hiBar, Math.round(ideal)));
    let bestScore = -1e9;
    for (let b = loBar; b <= hiBar; b += 1) {
      if (avoidBars.some((ab) => Math.abs(b - ab) < 4)) continue;
      const bt = beatTimesSec[b * 4] ?? 0;
      const endBt = beatTimesSec[b * 4 + 3] ?? bt + beatDur * 3;
      if (bt < leadInSec || endBt >= finaleTimeSec - beatDur * 0.85) continue;
      const sec = barSectionAt(b);
      const secBonus = sec === 'drop' ? 4.0 : sec === 'groove' ? 2.0 : 0.0;
      const score = secBonus - Math.abs(b - ideal) * 0.45;
      if (score > bestScore) {
        bestScore = score;
        best = b;
      }
    }
    return best;
  };

  const burstWindows: Array<{ bar: number; start: number; end: number; act: 1 | 2; taps: number }> = [];
  if (hasFullBursts) {
    const specs: ReadonlyArray<readonly [number, number, number, 1 | 2, number]> =
      durationSec >= 140
        ? [
            [0.33, 0.24, 0.44, 1, diff.spinTapBase],
            [0.58, 0.48, 0.68, 1, diff.spinTapBase + 1],
            [0.81, 0.72, 0.90, 2, diff.spinTapBase + 2],
          ]
        : [
            [0.50, 0.38, 0.62, 1, diff.spinTapBase],
            [0.77, 0.66, 0.88, 2, diff.spinTapBase + 2],
          ];
    const pickedBars: number[] = [];
    for (const [tf, lf, hf, act, taps] of specs) {
      const b = pickBurstBar(tf, lf, hf, pickedBars);
      pickedBars.push(b);
      const s = beatTimesSec[b * 4] ?? 0;
      const e = (beatTimesSec[b * 4 + 3] ?? s + beatDur * 3) + beatDur * 0.4;
      if (s >= leadInSec && e < finaleTimeSec - beatDur * 0.7) {
        burstWindows.push({ bar: b, start: s, end: e, act, taps });
      }
    }
  }

  const inBurstBuffer = (t: number): boolean =>
    burstWindows.some((b) => t >= b.start - beatDur * 0.65 && t <= b.end + beatDur * 0.75);

  for (const b of burstWindows) {
    rawNotes.push({
      id: nextId++,
      lane: 0,
      kind: 'spin_burst',
      timeSec: Math.round(b.start * 1000) / 1000,
      durationSec: Math.round((b.end - b.start) * 1000) / 1000,
      actIndex: b.act,
      targetTaps: b.taps,
    });
  }

  // Generate bar-by-bar choreography locked directly to extracted real beat timestamps
  for (let barIdx = 0; barIdx < numBars; barIdx += 1) {
    const i0 = barIdx * 4;
    const b0 = beatTimesSec[i0] ?? 0;
    const b1 = beatTimesSec[i0 + 1] ?? b0 + beatDur;
    const b2 = beatTimesSec[i0 + 2] ?? b0 + beatDur * 2;
    const b3 = beatTimesSec[i0 + 3] ?? b0 + beatDur * 3;
    const nextBar = beatTimesSec[i0 + 4] ?? b3 + beatDur;

    if (b3 < leadInSec - 0.001) continue;
    if (b0 >= finaleTimeSec - beatDur * 0.7) break;

    const progress = b0 / Math.max(1, durationSec);
    const actIndex: 0 | 1 | 2 = progress < 0.35 ? 0 : progress < 0.7 ? 1 : 2;
    const section = barSectionAt(barIdx);
    const stepBase = (barIdx % 2 === 0 ? 0 : 3) as RhythmLane;
    const stepAlt = (stepBase === 0 ? 3 : 0) as RhythmLane;

    // Skip bars reserved for Spotlight Spin Bursts
    if (burstWindows.some((bw) => bw.bar === barIdx)) continue;

    // Expressive Spiral / Hydroblade hold phrases matched to real bar energy
    const wantsHold =
      (section === 'intro' || section === 'breakdown')
        ? barIdx % 3 === 1
        : section === 'drop'
          ? barIdx % 4 === 1
          : barIdx % 4 === 3;
    if (wantsHold && !inBurstBuffer(b0) && !inBurstBuffer(b2)) {
      const holdSpan = Math.max(beatDur, (routineId === 'midnight_waltz' || section === 'breakdown' ? b2 : b1 + (b2 - b1) * 0.5) - b0);
      const styleTag = section === 'drop' && routineId !== 'midnight_waltz' ? 'hydroblade' : 'spiral';
      if (rng.chance(diff.holdFreq + (section === 'drop' ? 0.38 : 0.3))) {
        pushNote(1, 'hold', b0, actIndex, { durationSec: holdSpan, styleTag });
        if (diff.density >= 2 && !inBurstBuffer(b3)) {
          pushNote(stepAlt, 'step', b3, actIndex);
        }
        continue;
      }
    }

    // Axel Jump phrases anchored on phrase downbeats / beat 3 of energetic groove & drop bars
    const wantsAxel =
      (section === 'drop' && barIdx % 2 === 0) ||
      (section === 'groove' && barIdx % 4 === 2);
    if (wantsAxel && !inBurstBuffer(b2)) {
      const baseSpin = section === 'drop' && actIndex >= 1 ? 720 : actIndex === 0 ? 360 : 540;
      const spinDeg = Math.min(1080, baseSpin + (diff.axelTierBoost >= 2 ? 180 : 0));
      const finalSpinDeg = actIndex === 2 && diff.axelTierBoost >= 1 ? Math.max(720, spinDeg) : spinDeg;
      if (!inBurstBuffer(b0)) pushNote(stepBase, 'step', b0, actIndex);
      if (diff.density >= 2 && !inBurstBuffer(b1)) pushNote(stepAlt, 'step', b1, actIndex);
      pushNote(2, 'jump', b2, actIndex, { spinDeg: finalSpinDeg });
      if (diff.density >= 2 && !inBurstBuffer(b3)) pushNote(stepBase, 'step', b3, actIndex);
      continue;
    }

    // Standard beat-locked footwork phrase scaled by difficulty & track section energy
    const barBeats = [b0, b1, b2, b3];
    for (let b = 0; b < 4; b += 1) {
      const t = barBeats[b] ?? b0 + b * beatDur;
      const tNext = b < 3 ? (barBeats[b + 1] ?? t + beatDur) : nextBar;
      if (inBurstBuffer(t)) continue;
      if (t >= finaleTimeSec - beatDur * 0.7) break;

      if (diff.density === 1) {
        // Showcase (Easy): calm half-time sway on beats 1 & 3 (~51–65 moves/min even on 128 BPM!)
        if (b === 0 || b === 2) {
          pushNote(b === 0 ? stepBase : stepAlt, 'step', t, actIndex);
        }
      } else if (diff.density === 2) {
        // Freestyle: crisp on-beat quarter-note groove; calm half-time on breakdowns
        if (section === 'breakdown' && (b === 1 || b === 3)) continue;
        const lane: RhythmLane = b % 2 === 0 ? stepBase : stepAlt;
        if (b === 3 && section === 'drop' && barIdx % 3 === 0) {
          pushNote(2, 'jump', t, actIndex, { spinDeg: actIndex === 2 ? 720 : 360 });
        } else {
          pushNote(lane, 'step', t, actIndex);
        }
        // Subtle upbeat eighth-note flourish on drop bars in Act 3
        const mid = (t + tNext) * 0.5;
        if (actIndex === 2 && section === 'drop' && b === 1 && !inBurstBuffer(mid)) {
          pushNote(lane === 0 ? 3 : 0, 'step', mid, actIndex);
        }
      } else {
        // Championship: high-energy quarter + musical eighth-note midpoints & jump chains
        const lane: RhythmLane = b % 2 === 0 ? stepBase : stepAlt;
        if (b === 2 && section !== 'intro' && barIdx % 2 === 1) {
          pushNote(2, 'jump', t, actIndex, { spinDeg: section === 'drop' || actIndex >= 1 ? 720 : 540 });
        } else if (b === 0 && section === 'drop' && barIdx % 3 === 2) {
          pushNote(1, 'hold', t, actIndex, { durationSec: Math.max(0.28, (b1 - b0) * 0.72), styleTag: 'hydroblade' });
        } else {
          pushNote(lane, 'step', t, actIndex);
        }
        const mid = (t + tNext) * 0.5;
        if (section !== 'intro' && (b === 1 || (actIndex === 2 && b === 3 && section === 'drop')) && !inBurstBuffer(mid)) {
          pushNote(lane === 0 ? 3 : 0, 'step', mid, actIndex);
        }
      }
    }
  }

  // Always guarantee at least 1 Axel Jump & 1 Hold cue even on very short custom durations
  if (!rawNotes.some((n) => n.kind === 'jump') && beatTimesSec.length > 6) {
    const jb = beatTimesSec.find((bt) => bt >= leadInSec + beatDur && bt <= finaleTimeSec - beatDur * 0.8);
    if (jb !== undefined) {
      rawNotes.push({
        id: nextId++,
        lane: 2,
        kind: 'jump',
        timeSec: Math.round(jb * 1000) / 1000,
        durationSec: 0,
        actIndex: 0,
        spinDeg: 540,
      });
    }
  }
  if (!rawNotes.some((n) => n.kind === 'hold') && beatTimesSec.length > 8) {
    const hb = beatTimesSec.find((bt) => bt >= leadInSec + beatDur * 2 && bt <= finaleTimeSec - beatDur * 1.6);
    if (hb !== undefined) {
      rawNotes.push({
        id: nextId++,
        lane: 1,
        kind: 'hold',
        timeSec: Math.round(hb * 1000) / 1000,
        durationSec: Math.round(beatDur * 1.0 * 1000) / 1000,
        actIndex: 1,
        styleTag: 'spiral',
      });
    }
  }

  // Closing Golden Finale Pose anchored to an actual bar downbeat at Center Ice
  rawNotes.push({
    id: nextId++,
    lane: 2,
    kind: 'finale',
    timeSec: Math.round(finaleTimeSec * 1000) / 1000,
    durationSec: 0,
    actIndex: 2,
  });

  // Sort strictly chronologically and re-index IDs cleanly
  rawNotes.sort((a, b) => a.timeSec - b.timeSec || a.lane - b.lane);
  const notes = rawNotes.map((n, idx) => ({ ...n, id: idx + 1 }));

  return {
    routineId,
    difficulty,
    bpm,
    durationSec,
    beatDurationSec: beatDur,
    beatTimesSec,
    notes,
  };
}

/**
 * Generates a calm, looping interactive practice chart locked to Electric Bloom's (102 BPM)
 * real extracted beats: spaced Left/Right edges -> Spiral hold -> 360° Axel jump -> 3-tap Spin Burst.
 */
export function generateFigureTutorialChart(tuning: TuningConfig): GeneratedFigureChart {
  const trackMap = FIGURE_TRACK_MAPS.midnight_waltz;
  const bpm = trackMap.bpm;
  const beatDur = 60 / bpm;
  const durationSec = 24;
  const bt = trackMap.beatTimesSec.filter((t) => t >= 0 && t <= durationSec);
  const at = (i: number): number => Math.round((bt[i] ?? i * beatDur) * 1000) / 1000;
  const span = (i0: number, i1: number): number =>
    Math.round(Math.max(beatDur, (bt[i1] ?? i1 * beatDur) - (bt[i0] ?? i0 * beatDur)) * 1000) / 1000;

  const allNotes: RhythmNote[] = [
    { id: 1, lane: 0, kind: 'step', timeSec: at(4), durationSec: 0, actIndex: 0 },
    { id: 2, lane: 3, kind: 'step', timeSec: at(6), durationSec: 0, actIndex: 0 },
    { id: 3, lane: 0, kind: 'step', timeSec: at(8), durationSec: 0, actIndex: 0 },
    { id: 4, lane: 3, kind: 'step', timeSec: at(10), durationSec: 0, actIndex: 0 },
    { id: 5, lane: 1, kind: 'hold', timeSec: at(12), durationSec: span(12, 14), actIndex: 0, styleTag: 'spiral' },
    { id: 6, lane: 2, kind: 'jump', timeSec: at(17), durationSec: 0, actIndex: 0, spinDeg: 360 },
    { id: 7, lane: 0, kind: 'step', timeSec: at(20), durationSec: 0, actIndex: 1 },
    { id: 8, lane: 3, kind: 'step', timeSec: at(22), durationSec: 0, actIndex: 1 },
    { id: 9, lane: 1, kind: 'hold', timeSec: at(24), durationSec: span(24, 26), actIndex: 1, styleTag: 'spiral' },
    { id: 10, lane: 2, kind: 'jump', timeSec: at(29), durationSec: 0, actIndex: 1, spinDeg: 360 },
    { id: 11, lane: 0, kind: 'spin_burst', timeSec: at(32), durationSec: span(32, 36), actIndex: 2, targetTaps: 3 },
  ];
  const notes = allNotes.filter((n) => n.timeSec + n.durationSec <= durationSec - 0.5);
  void tuning;
  return {
    routineId: 'midnight_waltz',
    difficulty: 'showcase',
    bpm,
    durationSec,
    beatDurationSec: beatDur,
    beatTimesSec: bt,
    notes,
  };
}

/**
 * Audits both the choreographed rink path bounds and note chart fairness.
 */
export function auditFigureChart(
  chart: GeneratedFigureChart,
  routineId: FigureRoutineId,
  hw: number,
  hl: number,
  durationSec: number,
): GeometryAuditIssue[] {
  const issues: GeometryAuditIssue[] = [];
  if (chart.notes.length === 0) {
    issues.push({ code: 'EMPTY_CHART', s: 0, message: 'Figure chart contains zero notes' });
    return issues;
  }

  // 1. Sample 200 path points to guarantee bounds safety
  for (let i = 0; i <= 200; i += 1) {
    const p = sampleChoreoPath(routineId, i / 200, hw, hl);
    if (!Number.isFinite(p.x) || !Number.isFinite(p.z) || Math.abs(p.x) > hw - 1.0 || Math.abs(p.z) > hl - 1.0) {
      issues.push({ code: 'PATH_OOB', s: i, message: `Choreo path point ${i} out of safe rink bounds` });
      break;
    }
  }

  // 2. Chronological order & zero same-lane overlaps (outside spin_burst multi-tap cue)
  const laneBusyUntil = [-1, -1, -1, -1];
  let prevTime = -1;
  let hasFinale = false;
  for (const n of chart.notes) {
    if (!Number.isFinite(n.timeSec) || !Number.isFinite(n.durationSec) || n.durationSec < 0) {
      issues.push({ code: 'INVALID_NOTE_TIME', s: n.id, message: `Note ${n.id} has invalid timing` });
    }
    if (n.timeSec < prevTime - 1e-4) {
      issues.push({ code: 'UNSORTED_CHART', s: n.id, message: `Note ${n.id} appears out of order` });
    }
    if (n.timeSec + n.durationSec > durationSec + 0.05) {
      issues.push({ code: 'NOTE_AFTER_END', s: n.id, message: `Note ${n.id} exceeds routine duration` });
    }
    if (n.kind === 'finale') hasFinale = true;
    if (n.kind !== 'spin_burst') {
      if (n.timeSec < (laneBusyUntil[n.lane] ?? -1) - 0.02) {
        issues.push({
          code: 'LANE_OVERLAP',
          s: n.id,
          message: `Note ${n.id} overlaps previous note on lane ${n.lane}`,
        });
      }
      laneBusyUntil[n.lane] = n.timeSec + n.durationSec;
    }
    prevTime = n.timeSec;
  }

  if (!hasFinale) {
    issues.push({ code: 'MISSING_FINALE', s: durationSec, message: 'Figure chart is missing a finale note' });
  }
  return issues;
}
