import type { RunResult } from '../core/types';
import { getDailyChallengeInfo } from './DailyChallenge';

/**
 * Formats zero-backend emoji scorecards & shares via native Web Share API
 * with automatic Clipboard fallback.
 */
export function formatScorecardText(
  result: RunResult,
  opts: { isDaily?: boolean; utcDate?: string; streak?: number; ghostUrl?: string } = {},
): string {
  const modeLabel =
    result.mode === 'figure'
      ? '⛸️ Figure & Freestyle Jam'
      : result.mode === 'downhill'
        ? '🏔️ Downhill Powerslide Bomb'
        : '⚡ Speed Cardio Rush';

  const header = opts.isDaily
    ? `NEON STRIDE · Daily #${getDailyChallengeInfo(opts.utcDate).challengeNumber}`
    : 'NEON STRIDE';

  const lines: string[] = [header, modeLabel];

  if (result.mode === 'figure' && result.judgeScores) {
    const routineTag = result.figureRoutineId ? ` · ${result.figureRoutineId.replace(/_/g, ' ').toUpperCase()}` : '';
    const diffTag = result.figureDifficulty ? ` (${result.figureDifficulty.toUpperCase()})` : '';
    const accTag = result.rhythmStats ? ` · ${Math.round(result.rhythmStats.accuracyPct)}% Acc` : '';
    lines.push(
      `🏆 ${result.judgeScores.total.toFixed(1)} / 30 (${result.judgeScores.grade})${routineTag}${diffTag}`,
      `📊 Tech ${result.judgeScores.technical.toFixed(1)} · Flow ${result.judgeScores.flow.toFixed(1)} · Style ${result.judgeScores.style.toFixed(1)}${accTag}`,
    );
  } else if (result.mode === 'downhill') {
    const tag = result.completed ? `${((result.downhillTimeMs ?? 0) / 1000).toFixed(2)}s` : `DNF (${((result.downhillTimeMs ?? 0) / 1000).toFixed(2)}s)`;
    lines.push(
      `⏱️ ${tag} · ${result.score.toLocaleString()} pts`,
      `⚡ ${result.snapBoostCount} Snap Boosts · ${result.wipeoutCount === 0 ? 'Clean Run!' : `${result.wipeoutCount} wipeouts`}`,
    );
  } else {
    lines.push(
      `🏆 ${result.score.toLocaleString()} pts · x${result.maxCombo} Max Combo`,
      `🔥 ${Math.round(result.flowTimePct)}% Flow · ${result.snapBoostCount} Snap Boosts${result.wipeoutCount === 0 && result.survived ? ' · Clean!' : ''}`,
    );
  }

  if (opts.streak && opts.streak > 0) {
    lines.push(`📅 Daily Streak: ${opts.streak}d`);
  }
  if (opts.ghostUrl) {
    lines.push(`👻 Race my ghost: ${opts.ghostUrl}`);
  }
  return lines.join('\n');
}

export async function shareScorecardText(
  text: string,
  title = 'NEON STRIDE Scorecard',
): Promise<'shared' | 'copied' | 'cancelled' | 'failed'> {
  if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    try {
      await navigator.share({ title, text });
      return 'shared';
    } catch (err) {
      if (err && typeof err === 'object' && 'name' in err && err.name === 'AbortError') {
        return 'cancelled';
      }
      // Share unavailable or failed — fall back to clipboard
    }
  }
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return 'copied';
    } catch {
      return 'failed';
    }
  }
  return 'failed';
}
