import type {
  AchievementId,
  ArcadeTrackSelection,
  FigureDifficultyId,
  FigureRoutineId,
  GameModeId,
  MobileControlMode,
  PaletteId,
  RunResult,
  SkateStyleId,
  TrailStyleId,
} from '../core/types';

export const SAVE_STORAGE_KEY = 'neon_stride_save_v1';

export interface SaveDataV1 {
  schemaVersion: 1;
  credits: number;
  equipped: {
    skate: SkateStyleId;
    palette: PaletteId;
    trail: TrailStyleId;
  };
  unlocked: {
    skates: SkateStyleId[];
    palettes: PaletteId[];
    trails: TrailStyleId[];
  };
  personalBests: {
    cardio: { bestScore: number; bestCombo: number; bestZonePct: number; zeroCrash: boolean };
    figure: {
      bestTotal: number;
      bestGrade: string;
      bestSpinRev: number;
      routineBests?: Partial<Record<FigureRoutineId, { bestTotal: number; bestAccuracyPct: number; bestGrade: string }>>;
    };
    downhill: { bestTimeMs: number | null; bestScore: number; bestSnapBoosts: number; zeroCrash: boolean };
  };
  pbGhosts: Partial<Record<GameModeId, string>>;
  dailyHistory: Record<
    string,
    {
      cardioScore?: number;
      figureTotal?: number;
      downhillTimeMs?: number;
      completedAll?: boolean;
    }
  >;
  streaks: {
    currentDailyStreak: number;
    longestDailyStreak: number;
    lastPlayedUtcDate: string | null;
  };
  careerStats: {
    totalRuns: number;
    totalDistanceM: number;
    totalPowerslides: number;
    totalSnapBoosts: number;
    totalCleanJumps: number;
    totalNearMisses: number;
    highestCombo: number;
  };
  achievements: AchievementId[];
  tutorialsCompleted?: Partial<Record<GameModeId, boolean>>;
  settings: {
    mobileControl: MobileControlMode;
    tiltSensitivity: number;
    tiltNeutralDeg: number;
    volume: number;
    muted: boolean;
    haptics: boolean;
    bloomQuality: 'auto' | 'high' | 'low' | 'off';
    reducedMotion: boolean;
    figureRoutine?: FigureRoutineId;
    figureDifficulty?: FigureDifficultyId;
    cardioTrack?: ArcadeTrackSelection;
    downhillTrack?: ArcadeTrackSelection;
  };
}

export interface CatalogItem<T extends string> {
  id: T;
  label: string;
  price: number;
  note: string;
}

export const SKATE_CATALOG: readonly CatalogItem<SkateStyleId>[] = [
  { id: 'urban_inline', label: 'Urban Inline', price: 0, note: '4×80mm balanced street frame' },
  { id: 'speed_3x110', label: '3-Wheel Speed', price: 180, note: '3×110mm marathon triskate' },
  { id: 'retro_quads', label: 'Retro Quads', price: 240, note: 'Classic rink jam quads + toe stop' },
  { id: 'figure_blades', label: 'Cyber Blades', price: 300, note: 'Mirror-edge freestyle blades' },
];

export const PALETTE_CATALOG: readonly CatalogItem<PaletteId>[] = [
  { id: 'cyber_cyan', label: 'Cyber Cyan', price: 0, note: 'Cyan & magenta' },
  { id: 'vapor_magenta', label: 'Vapor Magenta', price: 120, note: 'Magenta & violet' },
  { id: 'solar_gold', label: 'Solar Gold', price: 180, note: 'Gold & coral' },
  { id: 'hyper_lime', label: 'Hyper Lime', price: 200, note: 'Neon lime & cyan' },
];

export const TRAIL_CATALOG: readonly CatalogItem<TrailStyleId>[] = [
  { id: 'neon_ribbon', label: 'Neon Ribbon', price: 0, note: 'Dual wheel lines' },
  { id: 'spark_plasma', label: 'Spark Plasma', price: 140, note: 'Charged arc wake' },
  { id: 'holo_grid', label: 'Holo Grid', price: 180, note: 'Vector slice lines' },
  { id: 'prism_wave', label: 'Prism Wave', price: 260, note: 'Gold-split chromatic trail' },
];

export interface AchievementDef {
  id: AchievementId;
  label: string;
  desc: string;
  rewardNc: number;
}

export const ACHIEVEMENT_CATALOG: readonly AchievementDef[] = [
  { id: 'first_stride', label: 'First Stride', desc: 'Complete any run', rewardNc: 50 },
  { id: 'snap_master', label: 'Snap Master', desc: 'Fire 10 cumulative Snap Boosts', rewardNc: 80 },
  { id: 'flow_state', label: 'In The Flow', desc: 'Reach 25%+ Flow Overdrive in a run', rewardNc: 75 },
  { id: 'zero_crash_cardio', label: 'Clean Cardio', desc: 'Finish Speed Cardio with 0 wipeouts', rewardNc: 120 },
  { id: 'triple_axel', label: 'Triple Axel', desc: 'Stomp a 720°+ spin landing', rewardNc: 110 },
  { id: 'judge_favorite', label: 'Judge Favorite', desc: 'Score 25.0+ / 30 in Figure Jam', rewardNc: 120 },
  { id: 'sub_two_downhill', label: 'Gravity Legend', desc: 'Finish Downhill under 60s', rewardNc: 120 },
  { id: 'daily_streak_3', label: '3-Day Streak', desc: 'Skate 3 UTC days in a row', rewardNc: 150 },
];

const VALID_SKATES = new Set<string>(SKATE_CATALOG.map((i) => i.id));
const VALID_PALETTES = new Set<string>(PALETTE_CATALOG.map((i) => i.id));
const VALID_TRAILS = new Set<string>(TRAIL_CATALOG.map((i) => i.id));
const VALID_ACHIEVEMENTS = new Set<string>(ACHIEVEMENT_CATALOG.map((i) => i.id));
const VALID_CONTROLS = new Set<string>(['gesture', 'tilt', 'pads']);
const VALID_BLOOM = new Set<string>(['auto', 'high', 'low', 'off']);
const VALID_GRADES = new Set<string>(['S+', 'S', 'A', 'B', 'C']);
const VALID_ROUTINES = new Set<string>([
  'midnight_waltz',
  'neon_disco',
  'hyper_gala',
  'dance_party',
  'ciclos_infinitos',
]);
const VALID_DIFFS = new Set<string>(['showcase', 'freestyle', 'championship']);
const VALID_ARCADE_TRACKS = new Set<string>([
  'playlist',
  'jungle_dnb',
  'midnight_waltz',
  'neon_disco',
  'hyper_gala',
  'dance_party',
  'ciclos_infinitos',
]);

export function getUtcDateKey(date = new Date()): string {
  return date.toISOString().slice(0, 10);
}

function isValidUtcDateKey(key: unknown): key is string {
  if (typeof key !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(key)) return false;
  const [y, m, d] = key.split('-').map(Number);
  if (y === undefined || m === undefined || d === undefined) return false;
  if (m < 1 || m > 12 || d < 1 || d > 31) return false;
  const dt = new Date(Date.UTC(y, m - 1, d));
  return !Number.isNaN(dt.getTime()) && dt.toISOString().slice(0, 10) === key;
}

function prevUtcDateKey(utcDate: string): string | null {
  if (!isValidUtcDateKey(utcDate)) return null;
  const d = new Date(`${utcDate}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - 1);
  return d.toISOString().slice(0, 10);
}

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return Boolean(v) && typeof v === 'object' && !Array.isArray(v);
}

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

function finNum(v: unknown, fallback: number, min = 0, max = Number.MAX_SAFE_INTEGER): number {
  if (typeof v !== 'number' || !Number.isFinite(v) || v < min) return fallback;
  return v > max ? max : v;
}

function pruneHistoryEntries(
  history: SaveDataV1['dailyHistory'],
  todayUtc: string,
): SaveDataV1['dailyHistory'] {
  if (!isValidUtcDateKey(todayUtc)) return {};
  const cutoffDate = new Date(`${todayUtc}T00:00:00Z`);
  cutoffDate.setUTCDate(cutoffDate.getUTCDate() - 29);
  const cutoff = getUtcDateKey(cutoffDate);
  const kept: SaveDataV1['dailyHistory'] = {};
  const keys = Object.keys(history)
    .filter((k) => isValidUtcDateKey(k) && k >= cutoff && k <= todayUtc)
    .sort()
    .slice(-30);
  for (const k of keys) {
    const val = history[k];
    if (val) kept[k] = val;
  }
  return kept;
}

export function createDefaultSave(): SaveDataV1 {
  return {
    schemaVersion: 1,
    credits: 0,
    equipped: {
      skate: 'urban_inline',
      palette: 'cyber_cyan',
      trail: 'neon_ribbon',
    },
    unlocked: {
      skates: ['urban_inline'],
      palettes: ['cyber_cyan'],
      trails: ['neon_ribbon'],
    },
    personalBests: {
      cardio: { bestScore: 0, bestCombo: 1, bestZonePct: 0, zeroCrash: false },
      figure: { bestTotal: 0, bestGrade: 'C', bestSpinRev: 0 },
      downhill: { bestTimeMs: null, bestScore: 0, bestSnapBoosts: 0, zeroCrash: false },
    },
    pbGhosts: {},
    dailyHistory: {},
    streaks: {
      currentDailyStreak: 0,
      longestDailyStreak: 0,
      lastPlayedUtcDate: null,
    },
    careerStats: {
      totalRuns: 0,
      totalDistanceM: 0,
      totalPowerslides: 0,
      totalSnapBoosts: 0,
      totalCleanJumps: 0,
      totalNearMisses: 0,
      highestCombo: 1,
    },
    achievements: [],
    tutorialsCompleted: {},
    settings: {
      mobileControl: 'gesture',
      tiltSensitivity: 1.0,
      tiltNeutralDeg: 0,
      volume: 0.72,
      muted: false,
      haptics: true,
      bloomQuality: 'auto',
      reducedMotion: false,
      figureRoutine: 'midnight_waltz',
      figureDifficulty: 'showcase',
      cardioTrack: 'playlist',
      downhillTrack: 'playlist',
    },
  };
}

function sanitizeUnlocked<T extends string>(raw: unknown, allowed: Set<string>, base: T): T[] {
  const out = new Set<T>([base]);
  if (Array.isArray(raw)) {
    for (const item of raw) {
      if (typeof item === 'string' && allowed.has(item)) {
        out.add(item as T);
      }
    }
  }
  return [...out];
}

function sanitizeSave(raw: unknown, nowUtc = getUtcDateKey()): SaveDataV1 | null {
  if (!isPlainObject(raw)) return null;
  const obj = raw;
  if (obj['schemaVersion'] !== 1) return null;

  const def = createDefaultSave();
  const unl = isPlainObject(obj['unlocked']) ? obj['unlocked'] : {};
  const unlockedSkates = sanitizeUnlocked<SkateStyleId>(unl['skates'], VALID_SKATES, 'urban_inline');
  const unlockedPalettes = sanitizeUnlocked<PaletteId>(unl['palettes'], VALID_PALETTES, 'cyber_cyan');
  const unlockedTrails = sanitizeUnlocked<TrailStyleId>(unl['trails'], VALID_TRAILS, 'neon_ribbon');

  const eq = isPlainObject(obj['equipped']) ? obj['equipped'] : {};
  const eqSkate = typeof eq['skate'] === 'string' && unlockedSkates.includes(eq['skate'] as SkateStyleId)
    ? (eq['skate'] as SkateStyleId)
    : 'urban_inline';
  const eqPal = typeof eq['palette'] === 'string' && unlockedPalettes.includes(eq['palette'] as PaletteId)
    ? (eq['palette'] as PaletteId)
    : 'cyber_cyan';
  const eqTrail = typeof eq['trail'] === 'string' && unlockedTrails.includes(eq['trail'] as TrailStyleId)
    ? (eq['trail'] as TrailStyleId)
    : 'neon_ribbon';

  const pb = isPlainObject(obj['personalBests']) ? obj['personalBests'] : {};
  const pbC = isPlainObject(pb['cardio']) ? pb['cardio'] : {};
  const pbF = isPlainObject(pb['figure']) ? pb['figure'] : {};
  const pbD = isPlainObject(pb['downhill']) ? pb['downhill'] : {};

  const rawHist = isPlainObject(obj['dailyHistory']) ? obj['dailyHistory'] : {};
  const cleanHist: SaveDataV1['dailyHistory'] = {};
  for (const key of Object.keys(rawHist)) {
    if (!isValidUtcDateKey(key)) continue;
    const e = rawHist[key];
    if (!isPlainObject(e)) continue;
    cleanHist[key] = {
      ...(typeof e['cardioScore'] === 'number' && Number.isFinite(e['cardioScore']) && e['cardioScore'] >= 0
        ? { cardioScore: Math.min(Number.MAX_SAFE_INTEGER, Math.floor(e['cardioScore'])) }
        : {}),
      ...(typeof e['figureTotal'] === 'number' && Number.isFinite(e['figureTotal']) && e['figureTotal'] >= 0
        ? { figureTotal: clamp(e['figureTotal'], 0, 30) }
        : {}),
      ...(typeof e['downhillTimeMs'] === 'number' && Number.isFinite(e['downhillTimeMs']) && e['downhillTimeMs'] > 0
        ? { downhillTimeMs: Math.min(Number.MAX_SAFE_INTEGER, Math.floor(e['downhillTimeMs'])) }
        : {}),
      ...(typeof e['completedAll'] === 'boolean' ? { completedAll: e['completedAll'] } : {}),
    };
  }
  const prunedHist = pruneHistoryEntries(cleanHist, nowUtc);

  const st = isPlainObject(obj['streaks']) ? obj['streaks'] : {};
  const cs = isPlainObject(obj['careerStats']) ? obj['careerStats'] : {};
  const set = isPlainObject(obj['settings']) ? obj['settings'] : {};
  const rawGhosts = isPlainObject(obj['pbGhosts']) ? obj['pbGhosts'] : {};
  const pbGhosts: SaveDataV1['pbGhosts'] = {};
  for (const m of ['cardio', 'figure', 'downhill'] as const) {
    const val = rawGhosts[m];
    if (typeof val === 'string' && val.length <= 24000) pbGhosts[m] = val;
  }

  const achievements = new Set<AchievementId>();
  if (Array.isArray(obj['achievements'])) {
    for (const a of obj['achievements']) {
      if (typeof a === 'string' && VALID_ACHIEVEMENTS.has(a)) achievements.add(a as AchievementId);
    }
  }

  const curStreak = Math.floor(finNum(st['currentDailyStreak'], 0));
  const longestStreak = Math.max(curStreak, Math.floor(finNum(st['longestDailyStreak'], 0)));

  const rawTut = isPlainObject(obj['tutorialsCompleted']) ? obj['tutorialsCompleted'] : {};
  const tutorialsCompleted: Partial<Record<GameModeId, boolean>> = {};
  for (const m of ['cardio', 'figure', 'downhill'] as const) {
    if (typeof rawTut[m] === 'boolean') tutorialsCompleted[m] = rawTut[m];
  }

  return {
    schemaVersion: 1,
    credits: Math.floor(finNum(obj['credits'], def.credits, 0)),
    equipped: { skate: eqSkate, palette: eqPal, trail: eqTrail },
    unlocked: { skates: unlockedSkates, palettes: unlockedPalettes, trails: unlockedTrails },
    personalBests: {
      cardio: {
        bestScore: Math.floor(finNum(pbC['bestScore'], 0)),
        bestCombo: Math.max(1, Math.floor(finNum(pbC['bestCombo'], 1))),
        bestZonePct: clamp(finNum(pbC['bestZonePct'], 0), 0, 100),
        zeroCrash: Boolean(pbC['zeroCrash']),
      },
      figure: {
        bestTotal: clamp(finNum(pbF['bestTotal'], 0), 0, 30),
        bestGrade: typeof pbF['bestGrade'] === 'string' && VALID_GRADES.has(pbF['bestGrade']) ? pbF['bestGrade'] : 'C',
        bestSpinRev: Math.floor(finNum(pbF['bestSpinRev'], 0)),
        ...(() => {
          const rawRb = isPlainObject(pbF['routineBests']) ? pbF['routineBests'] : null;
          if (!rawRb) return {};
          const routineBests: NonNullable<SaveDataV1['personalBests']['figure']['routineBests']> = {};
          for (const rid of [
            'midnight_waltz',
            'neon_disco',
            'hyper_gala',
            'dance_party',
            'ciclos_infinitos',
          ] as const) {
            const entry = rawRb[rid];
            if (!isPlainObject(entry)) continue;
            routineBests[rid] = {
              bestTotal: clamp(finNum(entry['bestTotal'], 0), 0, 30),
              bestAccuracyPct: clamp(finNum(entry['bestAccuracyPct'], 0), 0, 100),
              bestGrade:
                typeof entry['bestGrade'] === 'string' && VALID_GRADES.has(entry['bestGrade'])
                  ? entry['bestGrade']
                  : 'C',
            };
          }
          return { routineBests };
        })(),
      },
      downhill: {
        bestTimeMs:
          typeof pbD['bestTimeMs'] === 'number' && Number.isFinite(pbD['bestTimeMs']) && pbD['bestTimeMs'] > 0
            ? Math.min(Number.MAX_SAFE_INTEGER, Math.floor(pbD['bestTimeMs']))
            : null,
        bestScore: Math.floor(finNum(pbD['bestScore'], 0)),
        bestSnapBoosts: Math.floor(finNum(pbD['bestSnapBoosts'], 0)),
        zeroCrash: Boolean(pbD['zeroCrash']),
      },
    },
    pbGhosts,
    dailyHistory: prunedHist,
    streaks: {
      currentDailyStreak: curStreak,
      longestDailyStreak: longestStreak,
      lastPlayedUtcDate: isValidUtcDateKey(st['lastPlayedUtcDate']) ? st['lastPlayedUtcDate'] : null,
    },
    careerStats: {
      totalRuns: Math.floor(finNum(cs['totalRuns'], 0)),
      totalDistanceM: Math.round(finNum(cs['totalDistanceM'], 0)),
      totalPowerslides: Math.floor(finNum(cs['totalPowerslides'], 0)),
      totalSnapBoosts: Math.floor(finNum(cs['totalSnapBoosts'], 0)),
      totalCleanJumps: Math.floor(finNum(cs['totalCleanJumps'], 0)),
      totalNearMisses: Math.floor(finNum(cs['totalNearMisses'], 0)),
      highestCombo: Math.max(1, Math.floor(finNum(cs['highestCombo'], 1))),
    },
    achievements: [...achievements],
    tutorialsCompleted,
    settings: {
      mobileControl:
        typeof set['mobileControl'] === 'string' && VALID_CONTROLS.has(set['mobileControl'])
          ? (set['mobileControl'] as MobileControlMode)
          : def.settings.mobileControl,
      tiltSensitivity: clamp(finNum(set['tiltSensitivity'], def.settings.tiltSensitivity, 0.6), 0.6, 1.8),
      tiltNeutralDeg: clamp(
        typeof set['tiltNeutralDeg'] === 'number' && Number.isFinite(set['tiltNeutralDeg'])
          ? set['tiltNeutralDeg']
          : 0,
        -45,
        45,
      ),
      volume: clamp(finNum(set['volume'], def.settings.volume, 0), 0, 1),
      muted: Boolean(set['muted']),
      haptics: set['haptics'] === undefined ? true : Boolean(set['haptics']),
      bloomQuality:
        typeof set['bloomQuality'] === 'string' && VALID_BLOOM.has(set['bloomQuality'])
          ? (set['bloomQuality'] as SaveDataV1['settings']['bloomQuality'])
          : 'auto',
      reducedMotion: Boolean(set['reducedMotion']),
      figureRoutine:
        typeof set['figureRoutine'] === 'string' && VALID_ROUTINES.has(set['figureRoutine'])
          ? (set['figureRoutine'] as FigureRoutineId)
          : 'midnight_waltz',
      figureDifficulty:
        typeof set['figureDifficulty'] === 'string' && VALID_DIFFS.has(set['figureDifficulty'])
          ? (set['figureDifficulty'] as FigureDifficultyId)
          : 'showcase',
      cardioTrack:
        typeof set['cardioTrack'] === 'string' && VALID_ARCADE_TRACKS.has(set['cardioTrack'])
          ? (set['cardioTrack'] as ArcadeTrackSelection)
          : 'playlist',
      downhillTrack:
        typeof set['downhillTrack'] === 'string' && VALID_ARCADE_TRACKS.has(set['downhillTrack'])
          ? (set['downhillTrack'] as ArcadeTrackSelection)
          : 'playlist',
    },
  };
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface UnlockResult {
  ok: boolean;
  reason?: 'insufficient_credits' | 'unknown_item';
  creditsRemaining: number;
}

export interface RecordRunOutput {
  newPb: boolean;
  unlockedAchievements: AchievementDef[];
  creditsAdded: number;
  streak: number;
}

export class ProgressionStore {
  private data: SaveDataV1;
  private readonly storage: StorageLike | null;

  constructor(storage?: StorageLike | null) {
    if (storage !== undefined) {
      this.storage = storage;
    } else {
      try {
        this.storage = typeof window !== 'undefined' && window.localStorage ? window.localStorage : null;
      } catch {
        this.storage = null;
      }
    }
    this.data = this.load();
  }

  private load(): SaveDataV1 {
    try {
      const raw = this.storage?.getItem(SAVE_STORAGE_KEY);
      if (!raw) return createDefaultSave();
      const parsed: unknown = JSON.parse(raw);
      return sanitizeSave(parsed) ?? createDefaultSave();
    } catch {
      return createDefaultSave();
    }
  }

  private persist(): void {
    try {
      this.storage?.setItem(SAVE_STORAGE_KEY, JSON.stringify(this.data));
    } catch {
      // Safe in-memory fallback when storage quota exceeded or blocked
    }
  }

  getData(): SaveDataV1 {
    return structuredClone(this.data);
  }

  updateSettings(patch: Partial<SaveDataV1['settings']>): void {
    const merged = sanitizeSave({
      ...this.data,
      settings: { ...this.data.settings, ...patch },
    });
    if (merged) {
      this.data = merged;
      this.persist();
    }
  }

  isTutorialCompleted(mode: GameModeId): boolean {
    return Boolean(this.data.tutorialsCompleted?.[mode]);
  }

  markTutorialCompleted(mode: GameModeId): void {
    if (!this.data.tutorialsCompleted) this.data.tutorialsCompleted = {};
    this.data.tutorialsCompleted[mode] = true;
    this.persist();
  }

  equipOrBuy(
    category: 'skate' | 'palette' | 'trail',
    id: string,
  ): UnlockResult {
    if (category !== 'skate' && category !== 'palette' && category !== 'trail') {
      return { ok: false, reason: 'unknown_item', creditsRemaining: this.data.credits };
    }
    const catalog =
      category === 'skate'
        ? SKATE_CATALOG
        : category === 'palette'
          ? PALETTE_CATALOG
          : TRAIL_CATALOG;
    const item = catalog.find((c) => c.id === id);
    if (!item) return { ok: false, reason: 'unknown_item', creditsRemaining: this.data.credits };

    const listKey = category === 'skate' ? 'skates' : category === 'palette' ? 'palettes' : 'trails';
    const unlockedList = this.data.unlocked[listKey] as string[];
    if (!unlockedList.includes(id)) {
      if (this.data.credits < item.price) {
        return { ok: false, reason: 'insufficient_credits', creditsRemaining: this.data.credits };
      }
      this.data.credits -= item.price;
      unlockedList.push(id);
    }

    if (category === 'skate') this.data.equipped.skate = id as SkateStyleId;
    else if (category === 'palette') this.data.equipped.palette = id as PaletteId;
    else this.data.equipped.trail = id as TrailStyleId;

    this.persist();
    return { ok: true, creditsRemaining: this.data.credits };
  }

  recordRun(
    result: RunResult,
    opts: { experimental?: boolean; utcDate?: string; ghostHash?: string } = {},
  ): RecordRunOutput {
    if (opts.experimental) {
      return {
        newPb: false,
        unlockedAchievements: [],
        creditsAdded: 0,
        streak: this.data.streaks.currentDailyStreak,
      };
    }

    const utcDate = isValidUtcDateKey(opts.utcDate) ? opts.utcDate : getUtcDateKey();
    let creditsAdded = Math.max(0, Math.floor(result.creditsEarned));
    this.data.credits += creditsAdded;

    const cs = this.data.careerStats;
    cs.totalRuns += 1;
    cs.totalDistanceM += Math.round(result.distanceM);
    cs.totalPowerslides += result.powerslideCount;
    cs.totalSnapBoosts += result.snapBoostCount;
    cs.totalCleanJumps += result.cleanJumpCount;
    cs.totalNearMisses += result.nearMissCount;
    if (result.maxCombo > cs.highestCombo) cs.highestCombo = result.maxCombo;

    let newPb = false;
    // Update per-mode PBs
    if (result.mode === 'cardio') {
      const pb = this.data.personalBests.cardio;
      if (result.score > pb.bestScore) {
        pb.bestScore = result.score;
        newPb = true;
        if (opts.ghostHash) this.data.pbGhosts.cardio = opts.ghostHash;
      }
      if (result.maxCombo > pb.bestCombo) pb.bestCombo = result.maxCombo;
      if ((result.cardioZonePct ?? 0) > pb.bestZonePct) pb.bestZonePct = result.cardioZonePct ?? 0;
      if (result.completed && result.survived && result.wipeoutCount === 0) pb.zeroCrash = true;
    } else if (result.mode === 'figure' && result.judgeScores) {
      const pb = this.data.personalBests.figure;
      if (result.judgeScores.total > pb.bestTotal) {
        pb.bestTotal = result.judgeScores.total;
        pb.bestGrade = result.judgeScores.grade;
        newPb = true;
        if (opts.ghostHash) this.data.pbGhosts.figure = opts.ghostHash;
      }
      if (result.maxSingleSpinDeg > pb.bestSpinRev) pb.bestSpinRev = result.maxSingleSpinDeg;
      if (result.figureRoutineId) {
        pb.routineBests = pb.routineBests ?? {};
        const prev = pb.routineBests[result.figureRoutineId];
        const acc = result.rhythmStats?.accuracyPct ?? 0;
        if (!prev || result.judgeScores.total > prev.bestTotal) {
          pb.routineBests[result.figureRoutineId] = {
            bestTotal: result.judgeScores.total,
            bestAccuracyPct: Math.max(prev?.bestAccuracyPct ?? 0, acc),
            bestGrade: result.judgeScores.grade,
          };
        } else if (acc > prev.bestAccuracyPct) {
          prev.bestAccuracyPct = acc;
        }
      }
    } else if (result.mode === 'downhill') {
      const pb = this.data.personalBests.downhill;
      const tm = result.downhillTimeMs ?? null;
      if (result.completed && tm !== null && (pb.bestTimeMs === null || tm < pb.bestTimeMs)) {
        pb.bestTimeMs = tm;
        newPb = true;
        if (opts.ghostHash) this.data.pbGhosts.downhill = opts.ghostHash;
      }
      if (result.score > pb.bestScore) pb.bestScore = result.score;
      if (result.snapBoostCount > pb.bestSnapBoosts) pb.bestSnapBoosts = result.snapBoostCount;
      if (result.completed && result.wipeoutCount === 0) pb.zeroCrash = true;
    }

    // Daily history & streak update (only completed runs advance daily completion/streaks)
    if (result.completed) {
      const entry = this.data.dailyHistory[utcDate] ?? {};
      if (result.mode === 'cardio') {
        entry.cardioScore = Math.max(entry.cardioScore ?? 0, result.score);
      } else if (result.mode === 'figure' && result.judgeScores) {
        entry.figureTotal = Math.max(entry.figureTotal ?? 0, result.judgeScores.total);
      } else if (result.mode === 'downhill' && result.downhillTimeMs !== undefined) {
        entry.downhillTimeMs =
          entry.downhillTimeMs === undefined
            ? result.downhillTimeMs
            : Math.min(entry.downhillTimeMs, result.downhillTimeMs);
      }
      entry.completedAll =
        entry.cardioScore !== undefined &&
        entry.figureTotal !== undefined &&
        entry.downhillTimeMs !== undefined;
      this.data.dailyHistory[utcDate] = entry;
      this.pruneDailyHistory(utcDate);

      const lastDate = this.data.streaks.lastPlayedUtcDate;
      if (lastDate === null || utcDate > lastDate) {
        const expectedPrev = prevUtcDateKey(utcDate);
        this.data.streaks.currentDailyStreak =
          lastDate !== null && lastDate === expectedPrev
            ? this.data.streaks.currentDailyStreak + 1
            : 1;
        this.data.streaks.longestDailyStreak = Math.max(
          this.data.streaks.longestDailyStreak,
          this.data.streaks.currentDailyStreak,
        );
        this.data.streaks.lastPlayedUtcDate = utcDate;
      }
    }

    // Evaluate 8 achievements
    const unlockedNow: AchievementDef[] = [];
    const unlock = (id: AchievementId) => {
      if (this.data.achievements.includes(id)) return;
      const def = ACHIEVEMENT_CATALOG.find((a) => a.id === id);
      if (!def) return;
      this.data.achievements.push(id);
      this.data.credits += def.rewardNc;
      creditsAdded += def.rewardNc;
      unlockedNow.push(def);
    };

    if (result.completed) unlock('first_stride');
    if (cs.totalSnapBoosts >= 10) unlock('snap_master');
    if (result.flowTimePct >= 25) unlock('flow_state');
    if (result.mode === 'cardio' && result.completed && result.survived && result.wipeoutCount === 0) {
      unlock('zero_crash_cardio');
    }
    if (result.maxSingleSpinDeg >= 720) unlock('triple_axel');
    if (result.mode === 'figure' && (result.judgeScores?.total ?? 0) >= 25) {
      unlock('judge_favorite');
    }
    if (result.mode === 'downhill' && result.completed && (result.downhillTimeMs ?? 999999) < 60000) {
      unlock('sub_two_downhill');
    }
    if (this.data.streaks.currentDailyStreak >= 3) unlock('daily_streak_3');

    this.persist();
    return {
      newPb,
      unlockedAchievements: unlockedNow,
      creditsAdded,
      streak: this.data.streaks.currentDailyStreak,
    };
  }

  private pruneDailyHistory(todayUtc: string): void {
    this.data.dailyHistory = pruneHistoryEntries(this.data.dailyHistory, todayUtc);
  }

  setPbGhost(mode: GameModeId, hash: string): void {
    if (hash.length <= 24000) {
      this.data.pbGhosts[mode] = hash;
      this.persist();
    }
  }

  exportJson(): string {
    return JSON.stringify(this.data, null, 2);
  }

  importJson(rawJson: string): boolean {
    if (typeof rawJson !== 'string' || rawJson.length > 256 * 1024) return false;
    try {
      const parsed: unknown = JSON.parse(rawJson);
      const clean = sanitizeSave(parsed);
      if (!clean) return false;
      this.data = clean;
      this.persist();
      return true;
    } catch {
      return false;
    }
  }

  resetAll(): void {
    this.data = createDefaultSave();
    try {
      this.storage?.removeItem(SAVE_STORAGE_KEY);
    } catch {
      // Ignore storage failure
    }
  }
}
