import { describe, expect, it } from 'vitest';
import { createInitialSkaterState } from '../src/game/core/SkaterPhysics';
import { FIXED_DT } from '../src/game/core/types';
import { ProgressionStore, SAVE_STORAGE_KEY, type StorageLike } from '../src/game/social/ProgressionStore';
import { TutorialDirector } from '../src/game/tutorial/TutorialDirector';

function makeMemStorage(): StorageLike {
  const map = new Map<string, string>();
  return {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => {
      map.set(k, v);
    },
    removeItem: (k) => {
      map.delete(k);
    },
  };
}

describe('TutorialDirector', () => {
  it('completes all 4 Speed Cardio drill steps cleanly and celebrates before finishing', () => {
    const tut = new TutorialDirector();
    const sk = createInitialSkaterState('spline', 21);
    tut.start('cardio');
    expect(tut.getCurrentStepId()).toBe('carve');

    // Step 1: Carve left & right
    tut.update({ dt: FIXED_DT, skater: sk, events: [], releasedSnapBoost: false, lateralDelta: -1.4 });
    tut.update({ dt: FIXED_DT, skater: sk, events: [], releasedSnapBoost: false, lateralDelta: 1.4 });
    expect(tut.getCurrentStepId()).toBe('jump');

    // Step 2: Jump
    tut.update({ dt: FIXED_DT, skater: sk, events: [{ type: 'jump', label: 'JUMP', points: 10, timestampSec: 1 }], releasedSnapBoost: false });
    expect(tut.getCurrentStepId()).toBe('duck_or_push');

    // Step 3: Beat push or duck
    tut.update({ dt: FIXED_DT, skater: sk, events: [{ type: 'good_push', label: 'PUSH', points: 20, timestampSec: 2 }], releasedSnapBoost: false });
    expect(tut.getCurrentStepId()).toBe('snap_boost');

    // Step 4: Snap boost -> celebrates -> finishes
    tut.update({ dt: FIXED_DT, skater: sk, events: [{ type: 'snap_boost', label: 'SNAP!', points: 100, timestampSec: 3 }], releasedSnapBoost: true });
    expect(tut.getSnapshot().celebrating).toBe(true);
    expect(tut.getSnapshot().desktopHint).toBe('Warmup complete — choose your next step!');
    expect(tut.getSnapshot().touchHint).toBe('Warmup complete — choose your next step!');
    expect(tut.getSnapshot().finished).toBe(false);

    for (let i = 0; i < 60; i += 1) {
      tut.update({ dt: FIXED_DT, skater: sk, events: [], releasedSnapBoost: false });
    }
    expect(tut.getSnapshot().finished).toBe(true);
    expect(tut.getSnapshot().active).toBe(false);
    expect(tut.getSnapshot().skipped).toBe(false);
  });

  it('completes all 4 Figure Jam drill steps including partial hold/spin completions and skip', () => {
    const tut = new TutorialDirector();
    const sk = createInitialSkaterState('rink', 11.5);
    tut.start('figure');
    expect(tut.getCurrentStepId()).toBe('edges');

    tut.update({ dt: FIXED_DT, skater: sk, events: [{ type: 'rhythm_perfect', label: 'PERFECT EDGE', points: 100, timestampSec: 1 }], releasedSnapBoost: false });
    expect(tut.getCurrentStepId()).toBe('edges');
    tut.update({ dt: FIXED_DT, skater: sk, events: [{ type: 'rhythm_great', label: 'RIGHT EDGE', points: 80, timestampSec: 2 }], releasedSnapBoost: false });
    expect(tut.getCurrentStepId()).toBe('hold');

    // Partial >=72% hold release advances cleanly without waiting for next loop
    tut.update({ dt: FIXED_DT, skater: sk, events: [{ type: 'rhythm_good', label: 'HOLD RELEASE', points: 90, timestampSec: 3 }], releasedSnapBoost: false });
    expect(tut.getCurrentStepId()).toBe('axel');

    tut.update({ dt: FIXED_DT, skater: sk, events: [{ type: 'rhythm_good', label: '360° AXEL!', points: 180, timestampSec: 4 }], releasedSnapBoost: false });
    expect(tut.getCurrentStepId()).toBe('spin_burst');

    // Partial spin_burst completion advances cleanly -> celebrates -> finishes
    tut.update({ dt: FIXED_DT, skater: sk, events: [{ type: 'rhythm_good', label: 'SPIN COMPLETE', points: 120, timestampSec: 5 }], releasedSnapBoost: false });
    expect(tut.getSnapshot().celebrating).toBe(true);
    for (let i = 0; i < 60; i += 1) {
      tut.update({ dt: FIXED_DT, skater: sk, events: [], releasedSnapBoost: false });
    }
    expect(tut.getSnapshot().finished).toBe(true);
    expect(tut.getSnapshot().skipped).toBe(false);

    // Also verify instant skip
    tut.start('figure');
    tut.skip();
    expect(tut.getSnapshot().active).toBe(false);
    expect(tut.getSnapshot().finished).toBe(true);
    expect(tut.getSnapshot().skipped).toBe(true);
  });

  it('completes all 3 Downhill Bomb drill steps cleanly with accurate carve progress', () => {
    const tut = new TutorialDirector();
    const sk = createInitialSkaterState('spline', 24);
    tut.start('downhill');
    expect(tut.getCurrentStepId()).toBe('carve_canyon');

    tut.update({ dt: FIXED_DT, skater: sk, events: [], releasedSnapBoost: false, lateralDelta: 1.4 });
    expect(tut.getSnapshot().progress01).toBeCloseTo(0.5, 2);
    tut.update({ dt: FIXED_DT, skater: sk, events: [], releasedSnapBoost: false, lateralDelta: 1.6 });
    expect(tut.getCurrentStepId()).toBe('snap_turn');

    tut.update({ dt: FIXED_DT, skater: sk, events: [], releasedSnapBoost: true });
    expect(tut.getCurrentStepId()).toBe('jump_or_gate');

    tut.update({ dt: FIXED_DT, skater: sk, events: [], releasedSnapBoost: false, slalomHit: true });
    expect(tut.getSnapshot().celebrating).toBe(true);
  });
});

describe('ProgressionStore tutorial persistence & approachable defaults', () => {
  it('defaults fresh saves to Warehouse Pulse (midnight_waltz) on Showcase and persists tutorialsCompleted', () => {
    const mem = makeMemStorage();
    const store = new ProgressionStore(mem);
    expect(store.getData().settings.figureRoutine).toBe('midnight_waltz');
    expect(store.getData().settings.figureDifficulty).toBe('showcase');
    expect(store.isTutorialCompleted('cardio')).toBe(false);
    expect(store.isTutorialCompleted('figure')).toBe(false);
    expect(store.isTutorialCompleted('downhill')).toBe(false);

    store.markTutorialCompleted('figure');
    const reloaded = new ProgressionStore(mem);
    expect(reloaded.isTutorialCompleted('figure')).toBe(true);
    expect(reloaded.isTutorialCompleted('cardio')).toBe(false);
  });

  it('sanitizes legacy or malformed tutorialsCompleted payloads safely', () => {
    const mem = makeMemStorage();
    mem.setItem(
      SAVE_STORAGE_KEY,
      JSON.stringify({
        schemaVersion: 1,
        credits: 50,
        tutorialsCompleted: { cardio: true, figure: 'yes', downhill: 1, bogus: true },
      }),
    );
    const store = new ProgressionStore(mem);
    expect(store.isTutorialCompleted('cardio')).toBe(true);
    expect(store.isTutorialCompleted('figure')).toBe(false);
    expect(store.isTutorialCompleted('downhill')).toBe(false);
    expect(Object.keys(store.getData().tutorialsCompleted ?? {})).toEqual(['cardio']);

    // Non-object tutorialsCompleted falls back cleanly
    mem.setItem(SAVE_STORAGE_KEY, JSON.stringify({ schemaVersion: 1, tutorialsCompleted: 'bad' }));
    const store2 = new ProgressionStore(mem);
    expect(store2.isTutorialCompleted('cardio')).toBe(false);
  });
});
