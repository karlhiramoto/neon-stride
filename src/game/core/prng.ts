/**
 * Deterministic PRNG (Mulberry32) and FNV-1a string hashing.
 * Zero DOM/platform dependencies so simulation matches bit-for-bit
 * between Node.js headless playtests and browser runs.
 */

export function hashSeed(input: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

export class SeededRandom {
  private state: number;

  constructor(seed: number) {
    this.state = seed >>> 0;
  }

  /** Returns a float in [0, 1). */
  nextFloat(): number {
    this.state = (this.state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(this.state ^ (this.state >>> 15), 1 | this.state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  range(min: number, max: number): number {
    if (!Number.isFinite(min) || !Number.isFinite(max)) return 0;
    if (max <= min) return min;
    return min + (max - min) * this.nextFloat();
  }

  int(minInclusive: number, maxInclusive: number): number {
    const lo = Math.ceil(minInclusive);
    const hi = Math.floor(maxInclusive);
    if (!Number.isFinite(lo) || !Number.isFinite(hi)) return 0;
    if (hi <= lo) return lo;
    return lo + Math.floor(this.nextFloat() * (hi - lo + 1));
  }

  chance(probability: number): boolean {
    if (!Number.isFinite(probability) || probability <= 0) return false;
    if (probability >= 1) return true;
    return this.nextFloat() < probability;
  }

  pick<T>(items: readonly T[]): T {
    if (items.length === 0) {
      throw new Error('Cannot pick from an empty array');
    }
    const idx = Math.floor(this.nextFloat() * items.length);
    const val = items[idx];
    if (val === undefined) {
      throw new Error('PRNG index out of bounds');
    }
    return val;
  }
}

export function mulberry32(seed: number): () => number {
  const rng = new SeededRandom(seed);
  return () => rng.nextFloat();
}
