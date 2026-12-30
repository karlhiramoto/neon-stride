import { SeededRandom } from '../core/prng';
import type { TuningConfig } from '../core/TuningConfig';
import type {
  FigureDifficultyId,
  FigureRoutineId,
  GeometryAuditIssue,
  RhythmLane,
  RhythmNoteKind,
} from '../core/types';

export interface FigureRoutineDef {
  id: FigureRoutineId;
  label: string;
  shortLabel: string;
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
    label: 'Warehouse Pulse',
    shortLabel: 'Warehouse',
    bpm: 96,
    durationSec: 72,
    accentPrimary: '#36f5ff',
    accentSecondary: '#b28cff',
    accentPrimaryHex: 0x36f5ff,
    accentSecondaryHex: 0xb28cff,
    subtitle: 'Slow industrial techno · wide edges & spirals',
  },
  {
    id: 'neon_disco',
    label: 'Berlin Strobe',
    shortLabel: 'Berlin Strobe',
    bpm: 112,
    durationSec: 72,
    accentPrimary: '#ff2bd6',
    accentSecondary: '#00e5ff',
    accentPrimaryHex: 0xff2bd6,
    accentSecondaryHex: 0x00e5ff,
    subtitle: 'Hypnotic club techno · hydroblades & spins',
  },
  {
    id: 'hyper_gala',
    label: 'Reactor Core',
    shortLabel: 'Reactor Core',
    bpm: 126,
    durationSec: 74,
    accentPrimary: '#ffb800',
    accentSecondary: '#39ff88',
    accentPrimaryHex: 0xffb800,
    accentSecondaryHex: 0x39ff88,
    subtitle: 'Peak industrial rave · fast footwork & Axels',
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

const DEFAULT_ROUTINE: FigureRoutineDef = {
  id: 'midnight_waltz',
  label: 'Warehouse Pulse',
  shortLabel: 'Warehouse',
  bpm: 96,
  durationSec: 72,
  accentPrimary: '#36f5ff',
  accentSecondary: '#b28cff',
  accentPrimaryHex: 0x36f5ff,
  accentSecondaryHex: 0xb28cff,
  subtitle: 'Slow industrial techno · wide edges & spirals',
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
): { x: number; z: number; actIndex: 0 | 1 | 2; zoneKind: 'flow' | 'spotlight' | 'finale' } {
  const u = clamp(uRaw, 0, 1);
  const rx = Math.max(4, hw - 3.6);
  const rz = Math.max(3.5, hl - 3.1);

  const actIndex: 0 | 1 | 2 = u < 0.35 ? 0 : u < 0.70 ? 1 : 2;
  let zoneKind: 'flow' | 'spotlight' | 'finale' = 'flow';
  if (u >= 0.88) zoneKind = 'finale';
  else if ((u >= 0.48 && u <= 0.57) || (u >= 0.77 && u <= 0.85)) zoneKind = 'spotlight';

  let bx = 0;
  let bz = 0;
  if (routineId === 'midnight_waltz') {
    // Graceful sweeping Figure-8s -> wide waltz oval -> gentle spiral to center
    const t = u * Math.PI * 2;
    const figure8 = Math.sin(t * 1.5);
    const sweep = Math.sin(t * 3.0);
    const phase = u * Math.PI * 4.0;
    bx = (0.55 * figure8 + 0.45 * Math.cos(phase)) * rx * 0.88;
    bz = (0.52 * sweep + 0.48 * Math.sin(phase * 0.5)) * rz * 0.86;
  } else if (routineId === 'hyper_gala') {
    // Dramatic diagonal Olympic star arcs & perimeter speed sweeps
    const t = u * Math.PI * 2;
    bx = (Math.sin(t * 2.0) * 0.72 + Math.sin(t * 5.0) * 0.28) * rx * 0.92;
    bz = (Math.cos(t * 1.5) * 0.68 - Math.sin(t * 3.5) * 0.32) * rz * 0.88;
  } else {
    // neon_disco: snappy butterfly crossovers curving past wing spotlights
    const t = u * Math.PI * 2;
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

  // Graceful spiraling finish directly onto center ice (0, 0) for Golden Finale Pose
  if (u > 0.87) {
    const finT = smoothstep((u - 0.87) / 0.11);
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
): ChoreoPathSample {
  const u = clamp(progress01, 0, 1);
  const eps = 0.0012;
  const cur = rawChoreoPoint(routineId, u, hw, hl);
  const prev = rawChoreoPoint(routineId, Math.max(0, u - eps), hw, hl);
  const next = rawChoreoPoint(routineId, Math.min(1, u + eps), hw, hl);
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
 * Deterministically builds a bar-aligned 3-act rhythm & dance chart scaled cleanly
 * to `tuning.figure.durationSec` (works identically for 72s routines and 12s test stubs).
 */
export function generateFigureChart(
  routineId: FigureRoutineId,
  difficulty: FigureDifficultyId,
  seed: number,
  tuning: TuningConfig,
): GeneratedFigureChart {
  const routine = getFigureRoutineDef(routineId);
  const diff = getFigureDifficultyDef(difficulty);
  const rng = new SeededRandom((seed ^ 0x4f1bbcdc ^ (routineId.length * 919) ^ (difficulty.length * 313)) >>> 0);

  const bpm = routine.bpm;
  const beatDur = 60 / bpm;
  // Honor explicit custom tuning duration (e.g. shortened unit-test runs) while letting
  // full routines use their musical length when using the default 72s tuning.
  const isDefaultDur = Math.abs(tuning.figure.durationSec - 72) < 0.01;
  const durationSec = isDefaultDur ? routine.durationSec : Math.max(8, tuning.figure.durationSec);

  const leadInSec = Math.min(Math.max(2.6, beatDur * 4), durationSec * 0.22);
  const finaleLeadSec = Math.min(2.8, Math.max(1.6, beatDur * 4));
  const finaleTimeSec = Math.max(leadInSec + beatDur * 3, durationSec - finaleLeadSec);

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
    if (timeSec < leadInSec - 0.001 || timeSec + dur > finaleTimeSec - beatDur * 0.55) {
      return false;
    }
    const minGap = noteKindMinGap(kind);
    if (timeSec < lastLaneEnd[lane] + minGap) {
      return false;
    }
    // Avoid overlapping a spin_burst with any normal note in the same window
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

  // Reserve Spotlight Spin Burst beats inside Act 2 (~52%) and Act 3 (~80%) when duration >= 28s
  const hasFullBursts = durationSec >= 28;
  const burstWindows: Array<{ start: number; end: number; act: 1 | 2; taps: number }> = hasFullBursts
    ? [
        {
          start: Math.floor((durationSec * 0.49) / beatDur) * beatDur,
          end: Math.floor((durationSec * 0.49) / beatDur) * beatDur + beatDur * 3.5,
          act: 1,
          taps: diff.spinTapBase,
        },
        {
          start: Math.floor((durationSec * 0.77) / beatDur) * beatDur,
          end: Math.floor((durationSec * 0.77) / beatDur) * beatDur + beatDur * 3.5,
          act: 2,
          taps: diff.spinTapBase + 2,
        },
      ]
    : [];

  const inBurstBuffer = (t: number): boolean =>
    burstWindows.some((b) => t >= b.start - beatDur * 0.7 && t <= b.end + beatDur * 0.9);

  // Place spin burst anchor cues (lane 0/3 alternating icon represented on lane 0 with kind 'spin_burst')
  for (const b of burstWindows) {
    if (b.start >= leadInSec && b.end < finaleTimeSec - beatDur * 0.75) {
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
  }

  // Generate bar-by-bar choreographic dance phrases
  const barDur = beatDur * 4;
  let barIdx = 0;
  for (let barStart = leadInSec; barStart < finaleTimeSec - beatDur * 0.8; barStart += barDur) {
    const progress = barStart / durationSec;
    const actIndex: 0 | 1 | 2 = progress < 0.35 ? 0 : progress < 0.7 ? 1 : 2;
    const stepBase = (barIdx % 2 === 0 ? 0 : 3) as RhythmLane;
    const stepAlt = (stepBase === 0 ? 3 : 0) as RhythmLane;

    // Beat 1..4 inside bar
    if (barIdx % 4 === 1 && !inBurstBuffer(barStart) && !inBurstBuffer(barStart + beatDur * 2)) {
      // Spiral / Hydroblade hold showcase phrase
      const holdDur = beatDur * (routineId === 'midnight_waltz' ? 2.0 : 1.5);
      const styleTag = actIndex === 1 && routineId !== 'midnight_waltz' ? 'hydroblade' : 'spiral';
      if (rng.chance(diff.holdFreq + 0.35)) {
        pushNote(1, 'hold', barStart, actIndex, { durationSec: holdDur, styleTag });
        if (diff.density >= 2) {
          pushNote(stepAlt, 'step', barStart + beatDur * 3, actIndex);
        }
        barIdx += 1;
        continue;
      }
    }

    if (barIdx % 4 === 2 && !inBurstBuffer(barStart + beatDur * 2)) {
      // Axel Jump phrase (edge lead-in -> jump -> clean check-out edge)
      const spinBase = actIndex === 0 ? 360 : actIndex === 1 ? 540 : 720;
      const spinDeg = Math.min(1080, spinBase + (diff.axelTierBoost >= 2 ? 180 : 0));
      const finalSpinDeg = actIndex === 2 && diff.axelTierBoost >= 1 ? Math.max(720, spinDeg) : spinDeg;
      if (!inBurstBuffer(barStart)) pushNote(stepBase, 'step', barStart, actIndex);
      if (diff.density >= 2 && !inBurstBuffer(barStart + beatDur)) pushNote(stepAlt, 'step', barStart + beatDur, actIndex);
      pushNote(2, 'jump', barStart + beatDur * 2, actIndex, { spinDeg: finalSpinDeg });
      if (diff.density >= 2 && !inBurstBuffer(barStart + beatDur * 3)) {
        pushNote(stepBase, 'step', barStart + beatDur * 3, actIndex);
      }
      barIdx += 1;
      continue;
    }

    // Standard musical footwork phrase scaled by difficulty & act energy
    const beatsPerBar = 4;
    for (let b = 0; b < beatsPerBar; b += 1) {
      const t = barStart + b * beatDur;
      if (inBurstBuffer(t)) continue;
      if (t >= finaleTimeSec - beatDur * 0.8) break;

      if (diff.density === 1) {
        // Showcase (Easy): calm 2-beat half-note sway with generous breathing room
        if (b === 0 || b === 2) {
          pushNote(b === 0 ? stepBase : stepAlt, 'step', t, actIndex);
        }
      } else if (diff.density === 2) {
        // Freestyle: crisp quarter-note groove with rhythmic eighth-note flourish in Act 3
        const lane: RhythmLane = b % 2 === 0 ? stepBase : stepAlt;
        if (b === 3 && barIdx % 3 === 0) {
          pushNote(2, 'jump', t, actIndex, { spinDeg: actIndex === 2 ? 720 : 360 });
        } else {
          pushNote(lane, 'step', t, actIndex);
        }
        if (actIndex === 2 && b === 1 && !inBurstBuffer(t + beatDur * 0.5)) {
          pushNote(lane === 0 ? 3 : 0, 'step', t + beatDur * 0.5, actIndex);
        }
      } else {
        // Championship: energetic quarter + eighth-note footwork runs & jump chains
        const lane: RhythmLane = b % 2 === 0 ? stepBase : stepAlt;
        if (b === 2 && barIdx % 2 === 1) {
          pushNote(2, 'jump', t, actIndex, { spinDeg: actIndex >= 1 ? 720 : 540 });
        } else if (b === 0 && barIdx % 3 === 2) {
          pushNote(1, 'hold', t, actIndex, { durationSec: beatDur * 0.72, styleTag: 'hydroblade' });
        } else {
          pushNote(lane, 'step', t, actIndex);
        }
        if ((b === 1 || (actIndex === 2 && b === 3)) && !inBurstBuffer(t + beatDur * 0.5)) {
          pushNote(lane === 0 ? 3 : 0, 'step', t + beatDur * 0.5, actIndex);
        }
      }
    }
    barIdx += 1;
  }

  // Always guarantee at least 1 Axel Jump & 1 Hold cue even on very short custom durations
  if (!rawNotes.some((n) => n.kind === 'jump') && finaleTimeSec - leadInSec > beatDur * 2) {
    rawNotes.push({
      id: nextId++,
      lane: 2,
      kind: 'jump',
      timeSec: Math.round((leadInSec + beatDur * 1.5) * 1000) / 1000,
      durationSec: 0,
      actIndex: 0,
      spinDeg: 540,
    });
  }
  if (!rawNotes.some((n) => n.kind === 'hold') && finaleTimeSec - leadInSec > beatDur * 3.5) {
    rawNotes.push({
      id: nextId++,
      lane: 1,
      kind: 'hold',
      timeSec: Math.round((leadInSec + beatDur * 2.5) * 1000) / 1000,
      durationSec: Math.round(beatDur * 1.0 * 1000) / 1000,
      actIndex: 1,
      styleTag: 'spiral',
    });
  }

  // Closing Golden Finale Pose at Center Ice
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
    notes,
  };
}

/**
 * Generates a calm, looping 96 BPM interactive practice chart for Figure's live tutorial drill:
 * spaced Left/Right edges -> Spiral hold -> 360° Axel jump -> mini 3-tap Spotlight Spin Burst.
 */
export function generateFigureTutorialChart(tuning: TuningConfig): GeneratedFigureChart {
  const bpm = 96;
  const beatDur = 60 / bpm; // 0.625s per beat
  const durationSec = 24;
  const notes: RhythmNote[] = [
    { id: 1, lane: 0, kind: 'step', timeSec: beatDur * 4, durationSec: 0, actIndex: 0 },
    { id: 2, lane: 3, kind: 'step', timeSec: beatDur * 6, durationSec: 0, actIndex: 0 },
    { id: 3, lane: 0, kind: 'step', timeSec: beatDur * 8, durationSec: 0, actIndex: 0 },
    { id: 4, lane: 3, kind: 'step', timeSec: beatDur * 10, durationSec: 0, actIndex: 0 },
    { id: 5, lane: 1, kind: 'hold', timeSec: beatDur * 12, durationSec: beatDur * 2.0, actIndex: 0, styleTag: 'spiral' },
    { id: 6, lane: 2, kind: 'jump', timeSec: beatDur * 17, durationSec: 0, actIndex: 0, spinDeg: 360 },
    { id: 7, lane: 0, kind: 'step', timeSec: beatDur * 20, durationSec: 0, actIndex: 1 },
    { id: 8, lane: 3, kind: 'step', timeSec: beatDur * 22, durationSec: 0, actIndex: 1 },
    { id: 9, lane: 1, kind: 'hold', timeSec: beatDur * 24, durationSec: beatDur * 2.0, actIndex: 1, styleTag: 'spiral' },
    { id: 10, lane: 2, kind: 'jump', timeSec: beatDur * 29, durationSec: 0, actIndex: 1, spinDeg: 360 },
    { id: 11, lane: 0, kind: 'spin_burst', timeSec: beatDur * 32, durationSec: beatDur * 4.5, actIndex: 2, targetTaps: 3 },
  ];
  // Scale politely if caller passes a custom short duration via tuning
  void tuning;
  return {
    routineId: 'midnight_waltz',
    difficulty: 'showcase',
    bpm,
    durationSec,
    beatDurationSec: beatDur,
    notes: notes.map((n) => ({
      ...n,
      timeSec: Math.round(n.timeSec * 1000) / 1000,
      durationSec: Math.round(n.durationSec * 1000) / 1000,
    })),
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
