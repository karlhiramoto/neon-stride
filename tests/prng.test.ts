import { describe, expect, it } from 'vitest';
import { SeededRandom, hashSeed, mulberry32 } from '../src/game/core/prng';

describe('prng', () => {
  it('produces identical sequences for identical seeds', () => {
    const a = new SeededRandom(42);
    const b = new SeededRandom(42);
    const seqA = Array.from({ length: 20 }, () => a.nextFloat());
    const seqB = Array.from({ length: 20 }, () => b.nextFloat());
    expect(seqA).toEqual(seqB);
  });

  it('produces distinct sequences for distinct seeds and hashes', () => {
    const a = mulberry32(hashSeed('2026-12-29:cardio'));
    const b = mulberry32(hashSeed('2026-12-30:cardio'));
    expect(a()).not.toBe(b());
  });

  it('respects range, int, chance, and pick bounds', () => {
    const rng = new SeededRandom(999);
    for (let i = 0; i < 200; i += 1) {
      const f = rng.range(-3, 7);
      expect(f).toBeGreaterThanOrEqual(-3);
      expect(f).toBeLessThan(7);
      const n = rng.int(1, 4);
      expect(n).toBeGreaterThanOrEqual(1);
      expect(n).toBeLessThanOrEqual(4);
      expect(Number.isInteger(n)).toBe(true);
    }
    expect(rng.chance(0)).toBe(false);
    expect(rng.chance(1)).toBe(true);
    expect(['a', 'b', 'c']).toContain(rng.pick(['a', 'b', 'c']));
  });

  it('handles inverted bounds, non-finite inputs, non-integer int bounds, and empty pick', () => {
    const rng = new SeededRandom(123);
    expect(rng.range(5, 2)).toBe(5);
    expect(rng.range(Number.NaN, 10)).toBe(0);
    expect(rng.int(1.2, 1.5)).toBe(2);
    expect(rng.int(2.1, 4.9)).toBeGreaterThanOrEqual(3);
    expect(rng.int(2.1, 4.9)).toBeLessThanOrEqual(4);
    expect(rng.chance(Number.NaN)).toBe(false);
    expect(rng.chance(-1)).toBe(false);
    expect(rng.chance(2)).toBe(true);
    expect(() => rng.pick([])).toThrow();
  });
});
