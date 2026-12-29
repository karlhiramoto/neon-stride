import { hashSeed } from '../core/prng';
import type { GameModeId } from '../core/types';
import { getUtcDateKey } from './ProgressionStore';

/**
 * Deterministic UTC Daily Challenge metadata & per-mode seeds.
 * All players worldwide receive identical tracks, rhythms, and obstacles per UTC day.
 */
const EPOCH_UTC_MS = Date.UTC(2026, 0, 1);

export interface DailyChallengeInfo {
  utcDate: string;
  challengeNumber: number;
  seeds: Record<GameModeId, number>;
}

function resolveValidUtcDate(dateOrKey: Date | string): string {
  if (typeof dateOrKey === 'string') {
    if (/^\d{4}-\d{2}-\d{2}$/.test(dateOrKey)) {
      const [y, m, d] = dateOrKey.split('-').map(Number);
      if (y !== undefined && m !== undefined && d !== undefined && m >= 1 && m <= 12 && d >= 1 && d <= 31) {
        const dt = new Date(Date.UTC(y, m - 1, d));
        if (!Number.isNaN(dt.getTime()) && dt.toISOString().slice(0, 10) === dateOrKey) {
          return dateOrKey;
        }
      }
    }
    return getUtcDateKey(new Date());
  }
  if (Number.isNaN(dateOrKey.getTime())) return getUtcDateKey(new Date());
  return getUtcDateKey(dateOrKey);
}

export function getDailyChallengeInfo(dateOrKey: Date | string = new Date()): DailyChallengeInfo {
  const utcDate = resolveValidUtcDate(dateOrKey);
  const parsed = Date.parse(`${utcDate}T00:00:00Z`);
  const safeMs = Number.isFinite(parsed) ? parsed : EPOCH_UTC_MS;
  const challengeNumber = Math.max(1, Math.floor((safeMs - EPOCH_UTC_MS) / 86_400_000) + 1);
  return {
    utcDate,
    challengeNumber,
    seeds: {
      cardio: hashSeed(`neon-stride-daily:${utcDate}:cardio`),
      figure: hashSeed(`neon-stride-daily:${utcDate}:figure`),
      downhill: hashSeed(`neon-stride-daily:${utcDate}:downhill`),
    },
  };
}

export function getDailySeed(mode: GameModeId, dateOrKey: Date | string = new Date()): number {
  return getDailyChallengeInfo(dateOrKey).seeds[mode];
}
