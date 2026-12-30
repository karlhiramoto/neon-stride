import { describe, expect, it } from 'vitest';
import type { RunResult } from '../src/game/core/types';
import {
  ProgressionStore,
  SAVE_STORAGE_KEY,
  type StorageLike,
} from '../src/game/social/ProgressionStore';

function createMemStorage(): StorageLike & { map: Map<string, string> } {
  const map = new Map<string, string>();
  return {
    map,
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => {
      map.set(k, v);
    },
    removeItem: (k) => {
      map.delete(k);
    },
  };
}

function makeResult(overrides: Partial<RunResult> = {}): RunResult {
  return {
    mode: 'cardio',
    seed: 1,
    completed: true,
    survived: true,
    score: 120000,
    elapsedSec: 90,
    distanceM: 1800,
    maxSpeed: 32,
    maxCombo: 12,
    flowTimePct: 32,
    powerslideCount: 5,
    snapBoostCount: 4,
    cleanJumpCount: 6,
    perfectPushCount: 15,
    nearMissCount: 3,
    wipeoutCount: 0,
    maxSingleSpinDeg: 360,
    shieldsRemaining: 3,
    crashHotspots: [],
    creditsEarned: 160,
    moveCounts: {
      carveFrames: 120,
      jumpCount: 6,
      duckFrames: 30,
      powerslideCount: 5,
      pushOrSpinCount: 15,
    },
    ...overrides,
  };
}

describe('ProgressionStore (localStorage)', () => {
  it('persists credits, unlocks, PBs, streaks, and achievements across reloads', () => {
    const storage = createMemStorage();
    const s1 = new ProgressionStore(storage);
    const r1 = s1.recordRun(makeResult({ score: 250000 }), { utcDate: '2026-12-27' });
    expect(r1.newPb).toBe(true);
    expect(r1.unlockedAchievements.map((a) => a.id)).toContain('first_stride');
    expect(r1.unlockedAchievements.map((a) => a.id)).toContain('zero_crash_cardio');
    expect(r1.unlockedAchievements.map((a) => a.id)).toContain('flow_state');

    // Buy skate & palette atomically
    expect(s1.equipOrBuy('skate', 'speed_3x110').ok).toBe(true);
    expect(s1.equipOrBuy('skate', 'figure_blades').ok).toBe(false); // insufficient credits guard

    // Reload from same storage
    const s2 = new ProgressionStore(storage);
    expect(s2.getData().equipped.skate).toBe('speed_3x110');
    expect(s2.getData().personalBests.cardio.bestScore).toBe(250000);

    // Consecutive UTC days trigger 3-day streak achievement; negative boundary verifies 60s does not unlock Gravity Legend
    s2.recordRun(makeResult({ mode: 'downhill', downhillTimeMs: 60000 }), { utcDate: '2026-12-27' });
    expect(s2.getData().achievements).not.toContain('sub_two_downhill');
    s2.recordRun(makeResult({ mode: 'figure', judgeScores: { technical: 9, flow: 8.5, style: 8.5, total: 26, grade: 'S', deductions: 0 }, maxSingleSpinDeg: 720, snapBoostCount: 6 }), { utcDate: '2026-12-28' });
    const r3 = s2.recordRun(makeResult({ mode: 'downhill', downhillTimeMs: 58500 }), { utcDate: '2026-12-29' });
    expect(r3.streak).toBe(3);
    expect(s2.getData().achievements).toContain('daily_streak_3');
    expect(s2.getData().achievements).toContain('judge_favorite');
    expect(s2.getData().achievements).toContain('triple_axel');
    expect(s2.getData().achievements).toContain('sub_two_downhill');
    expect(s2.getData().achievements).toContain('snap_master');
  });

  it('keeps experimental ?variant= runs out of PBs, credits, stats, achievements, and daily streaks', () => {
    const storage = createMemStorage();
    const s = new ProgressionStore(storage);
    const out = s.recordRun(makeResult({ score: 999999, creditsEarned: 500, maxSingleSpinDeg: 1080 }), {
      experimental: true,
      utcDate: '2026-12-29',
    });
    expect(out.newPb).toBe(false);
    expect(out.creditsAdded).toBe(0);
    expect(out.unlockedAchievements).toHaveLength(0);
    expect(s.getData().credits).toBe(0);
    expect(s.getData().careerStats.totalRuns).toBe(0);
    expect(s.getData().personalBests.cardio.bestScore).toBe(0);
    expect(s.getData().streaks.currentDailyStreak).toBe(0);
    expect(Object.keys(s.getData().dailyHistory)).toHaveLength(0);
  });

  it('guards equipOrBuy idempotence, unknown items, negative/invalid imports, and throwing storage', () => {
    const storage = createMemStorage();
    const s = new ProgressionStore(storage);
    s.recordRun(makeResult({ creditsEarned: 250 }), { utcDate: '2026-12-29' });
    const beforeBuy = s.getData().credits;
    expect(s.equipOrBuy('skate', 'speed_3x110').ok).toBe(true);
    const afterBuy = s.getData().credits;
    expect(afterBuy).toBe(beforeBuy - 180);
    // Re-equipping owned item does not double-charge
    expect(s.equipOrBuy('skate', 'speed_3x110').ok).toBe(true);
    expect(s.getData().credits).toBe(afterBuy);
    expect(s.equipOrBuy('skate', 'does_not_exist').reason).toBe('unknown_item');

    // Reject oversized, non-string, prototype pollution & invalid dates
    expect(s.importJson('a'.repeat(256 * 1024 + 1))).toBe(false);
    expect(s.importJson('{"schemaVersion":2}')).toBe(false);
    const hostile = JSON.stringify({
      schemaVersion: 1,
      credits: -500,
      __proto__: { polluted: true },
      equipped: { skate: 'figure_blades' }, // locked -> must fall back
      personalBests: {
        cardio: { bestZonePct: 999 },
        downhill: { bestTimeMs: -100 },
        figure: { bestTotal: 99, bestGrade: 'ZZZ' },
      },
      dailyHistory: {
        '2026-02-31': { cardioScore: 100 }, // invalid calendar date
        '2026-13-45': { cardioScore: 100 },
        '9999-12-31': { cardioScore: 100 }, // future date
        '2020-01-01': { cardioScore: 100 }, // >30d old
      },
      streaks: { currentDailyStreak: 5, longestDailyStreak: 2, lastPlayedUtcDate: '2026-02-30' },
    });
    expect(s.importJson(hostile)).toBe(true);
    const cleaned = s.getData();
    expect(({} as Record<string, unknown>)['polluted']).toBeUndefined();
    expect(cleaned.credits).toBe(0);
    expect(cleaned.equipped.skate).toBe('urban_inline');
    expect(cleaned.personalBests.cardio.bestZonePct).toBe(100);
    expect(cleaned.personalBests.downhill.bestTimeMs).toBeNull();
    expect(cleaned.personalBests.figure.bestTotal).toBe(30);
    expect(cleaned.personalBests.figure.bestGrade).toBe('C');
    expect(cleaned.streaks.longestDailyStreak).toBe(5);
    expect(cleaned.streaks.lastPlayedUtcDate).toBeNull();
    expect(Object.keys(cleaned.dailyHistory)).toHaveLength(0);

    // Throwing localStorage never crashes
    const throwing: StorageLike = {
      getItem: () => {
        throw new Error('SecurityError');
      },
      setItem: () => {
        throw new Error('QuotaExceededError');
      },
      removeItem: () => {
        throw new Error('SecurityError');
      },
    };
    const safeStore = new ProgressionStore(throwing);
    expect(safeStore.recordRun(makeResult({ completed: false, survived: false, wipeoutCount: 2 }), { utcDate: '2026-12-29' }).streak).toBe(0);
    expect(safeStore.getData().achievements).not.toContain('zero_crash_cardio');
    safeStore.setPbGhost('cardio', 'x'.repeat(24001));
    expect(safeStore.getData().pbGhosts.cardio).toBeUndefined();
    safeStore.updateSettings({ tiltSensitivity: 99, volume: -5 });
    expect(safeStore.getData().settings.tiltSensitivity).toBe(1.8);
    expect(safeStore.getData().settings.volume).toBe(0.72);
  });

  it('handles UTC streak repeat, backdate, gap reset, and Downhill bestTimeMs ordering', () => {
    const s = new ProgressionStore(createMemStorage());
    s.recordRun(makeResult({ mode: 'downhill', downhillTimeMs: 95000 }), { utcDate: '2026-12-20' });
    s.recordRun(makeResult({ mode: 'downhill', downhillTimeMs: 88000 }), { utcDate: '2026-12-20' }); // same day
    s.recordRun(makeResult({ mode: 'downhill', downhillTimeMs: 70000, completed: false }), { utcDate: '2026-12-21' }); // incomplete
    expect(s.getData().personalBests.downhill.bestTimeMs).toBe(88000);
    expect(s.getData().streaks.currentDailyStreak).toBe(1);

    // Backdated run does not reset streak
    s.recordRun(makeResult({ mode: 'cardio' }), { utcDate: '2026-12-19' });
    expect(s.getData().streaks.currentDailyStreak).toBe(1);
    expect(s.getData().streaks.lastPlayedUtcDate).toBe('2026-12-20');

    // Consecutive day increments, gap resets while preserving longest
    s.recordRun(makeResult({ mode: 'cardio' }), { utcDate: '2026-12-21' });
    expect(s.getData().streaks.currentDailyStreak).toBe(2);
    s.recordRun(makeResult({ mode: 'cardio' }), { utcDate: '2026-12-25' });
    expect(s.getData().streaks.currentDailyStreak).toBe(1);
    expect(s.getData().streaks.longestDailyStreak).toBe(2);
  });

  it('recovers cleanly from corrupt/missing localStorage and validates JSON imports', () => {
    const storage = createMemStorage();
    storage.setItem(SAVE_STORAGE_KEY, '{corrupt json!!!');
    const s = new ProgressionStore(storage);
    expect(s.getData().credits).toBe(0);

    const exported = s.exportJson();
    expect(s.importJson(exported)).toBe(true);

    const nullStore = new ProgressionStore(null);
    expect(nullStore.equipOrBuy('palette', 'cyber_cyan').ok).toBe(true);
    nullStore.resetAll();
    expect(nullStore.getData().credits).toBe(0);
  });

  it('persists and sanitizes cardioTrack and downhillTrack soundtrack settings', () => {
    const storage = createMemStorage();
    const s1 = new ProgressionStore(storage);
    expect(s1.getData().settings.cardioTrack).toBe('playlist');
    expect(s1.getData().settings.downhillTrack).toBe('playlist');

    s1.updateSettings({ cardioTrack: 'jungle_dnb', downhillTrack: 'neon_disco' });
    const s2 = new ProgressionStore(storage);
    expect(s2.getData().settings.cardioTrack).toBe('jungle_dnb');
    expect(s2.getData().settings.downhillTrack).toBe('neon_disco');

    const badImport = JSON.parse(s2.exportJson()) as Record<string, unknown>;
    (badImport['settings'] as Record<string, unknown>)['cardioTrack'] = 'invalid_id';
    (badImport['settings'] as Record<string, unknown>)['downhillTrack'] = 12345;
    expect(s2.importJson(JSON.stringify(badImport))).toBe(true);
    expect(s2.getData().settings.cardioTrack).toBe('playlist');
    expect(s2.getData().settings.downhillTrack).toBe('playlist');
  });
});
