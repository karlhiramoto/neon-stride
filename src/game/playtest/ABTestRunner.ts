import { SeededRandom } from '../core/prng';
import type { TuningConfig } from '../core/TuningConfig';
import type { GameModeId } from '../core/types';
import { ALL_BOT_PERSONAS, type BotPersonaId } from './BotPolicies';
import { runHeadlessEpisode, type SingleRunTelemetry } from './HeadlessSimulator';
import {
  scoreModeBalance,
  summarizePersonaRuns,
  type ModeBalanceReport,
  type PersonaSummary,
  type PlaytestBatchReport,
} from './TelemetryMetrics';

export type ABDecision = 'KEEP' | 'REJECT' | 'ITERATE';

export interface PairedMetricDelta {
  label: string;
  n: number;
  baselineMean: number;
  candidateMean: number;
  meanDelta: number;
  pctDelta: number;
  cohensD: number | null;
  ci95Low: number | null;
  ci95High: number | null;
}

export interface ABTestReport {
  baselineVersion: string;
  candidateVersion: string;
  seeds: number[];
  modes: GameModeId[];
  baseline: PlaytestBatchReport;
  candidate: PlaytestBatchReport;
  compositeDelta: PairedMetricDelta;
  modeDeltas: Record<string, PairedMetricDelta>;
  decision: ABDecision;
  reasons: string[];
}

interface BatchResultWithRuns {
  report: PlaytestBatchReport;
  skilledScores: Record<string, number[]>;
}

function pairedStats(label: string, a: number[], b: number[], seed = 4242): PairedMetricDelta {
  const n = Math.min(a.length, b.length);
  const diffs: number[] = [];
  let sumA = 0;
  let sumB = 0;
  for (let i = 0; i < n; i += 1) {
    const va = a[i] ?? 0;
    const vb = b[i] ?? 0;
    sumA += va;
    sumB += vb;
    diffs.push(vb - va);
  }
  const baseMean = n > 0 ? sumA / n : 0;
  const candMean = n > 0 ? sumB / n : 0;
  const meanDelta = n > 0 ? diffs.reduce((s, d) => s + d, 0) / n : 0;
  const pctDelta = Math.abs(baseMean) > 1e-6 ? (meanDelta / Math.abs(baseMean)) * 100 : 0;

  if (n < 2) {
    return {
      label,
      n,
      baselineMean: Math.round(baseMean * 100) / 100,
      candidateMean: Math.round(candMean * 100) / 100,
      meanDelta: Math.round(meanDelta * 100) / 100,
      pctDelta: Math.round(pctDelta * 100) / 100,
      cohensD: null,
      ci95Low: null,
      ci95High: null,
    };
  }

  let varSum = 0;
  for (const d of diffs) {
    const e = d - meanDelta;
    varSum += e * e;
  }
  const sd = Math.sqrt(varSum / (n - 1));
  const cohensD = sd > 1e-9 ? meanDelta / sd : 0;

  // Deterministic 2000-resample bootstrap 95% CI
  const rng = new SeededRandom(seed);
  const bootMeans: number[] = [];
  const resamples = 2000;
  for (let r = 0; r < resamples; r += 1) {
    let s = 0;
    for (let i = 0; i < n; i += 1) {
      s += diffs[rng.int(0, n - 1)] ?? 0;
    }
    bootMeans.push(s / n);
  }
  bootMeans.sort((x, y) => x - y);
  const loIdx = Math.floor(bootMeans.length * 0.025);
  const hiIdx = Math.min(bootMeans.length - 1, Math.floor(bootMeans.length * 0.975));

  return {
    label,
    n,
    baselineMean: Math.round(baseMean * 100) / 100,
    candidateMean: Math.round(candMean * 100) / 100,
    meanDelta: Math.round(meanDelta * 100) / 100,
    pctDelta: Math.round(pctDelta * 100) / 100,
    cohensD: Math.round(cohensD * 1000) / 1000,
    ci95Low: Math.round((bootMeans[loIdx] ?? meanDelta) * 100) / 100,
    ci95High: Math.round((bootMeans[hiIdx] ?? meanDelta) * 100) / 100,
  };
}

function runPlaytestBatchWithRuns(
  tuning: TuningConfig,
  modes: GameModeId[],
  seeds: number[],
): BatchResultWithRuns {
  const modeReports: Record<string, ModeBalanceReport> = {};
  const skilledScores: Record<string, number[]> = {};
  let hardGatePassed = true;
  let scoreSum = 0;

  for (const mode of modes) {
    const summaries = {} as Record<BotPersonaId, PersonaSummary>;
    for (const persona of ALL_BOT_PERSONAS) {
      const runs: SingleRunTelemetry[] = seeds.map((seed) =>
        runHeadlessEpisode({ mode, seed, persona, tuning }),
      );
      summaries[persona] = summarizePersonaRuns(mode, persona, runs);
      if (persona === 'skilled_arcade') {
        skilledScores[mode] = runs.map((r) =>
          mode === 'figure' && r.result.judgeScores ? r.result.judgeScores.total : r.result.score,
        );
      }
    }
    const report = scoreModeBalance(mode, summaries);
    modeReports[mode] = report;
    scoreSum += report.compositeScore;
    if (!report.hardGatePassed) hardGatePassed = false;
  }

  return {
    report: {
      tuningVersion: tuning.version,
      seeds: [...seeds],
      modes: modeReports,
      overallComposite: modes.length > 0 ? Math.round((scoreSum / modes.length) * 10) / 10 : 0,
      hardGatePassed,
    },
    skilledScores,
  };
}

export function runPlaytestBatch(
  tuning: TuningConfig,
  modes: GameModeId[],
  seeds: number[],
): PlaytestBatchReport {
  return runPlaytestBatchWithRuns(tuning, modes, seeds).report;
}

export function runABTest(
  baselineTuning: TuningConfig,
  candidateTuning: TuningConfig,
  modes: GameModeId[],
  seeds: number[],
): ABTestReport {
  const baseBatch = runPlaytestBatchWithRuns(baselineTuning, modes, seeds);
  const candBatch = runPlaytestBatchWithRuns(candidateTuning, modes, seeds);
  const baseline = baseBatch.report;
  const candidate = candBatch.report;

  // Reuse skilled_arcade per-seed runs already collected (zero duplicate work)
  const modeDeltas: Record<string, PairedMetricDelta> = {};
  for (const mode of modes) {
    modeDeltas[mode] = pairedStats(
      `${mode}:skilled_arcade_score`,
      baseBatch.skilledScores[mode] ?? [],
      candBatch.skilledScores[mode] ?? [],
      1000 + mode.length * 97,
    );
  }

  const compositeDelta = pairedStats(
    'composite_balance_score',
    modes.map((m) => baseline.modes[m]?.compositeScore ?? 0),
    modes.map((m) => candidate.modes[m]?.compositeScore ?? 0),
    7777,
  );

  // Comparative guardrail + composite decision logic
  const reasons: string[] = [];
  let decision: ABDecision = 'ITERATE';

  if (!candidate.hardGatePassed) {
    decision = 'REJECT';
    reasons.push(
      'Candidate failed hard safety invariant gate (NaN/OOB/soft-lock/impossible geometry).',
    );
  } else {
    const noviceRegressions = modes.filter((m) => {
      const b = baseline.modes[m];
      const c = candidate.modes[m];
      if (!b || !c) return false;
      if (m === 'figure') {
        const drop = b.personas.casual_novice.meanScore - c.personas.casual_novice.meanScore;
        return drop > 2.5 || (c.personas.casual_novice.meanScore < 12 && drop >= 0);
      }
      const drop = b.personas.casual_novice.survivalRate - c.personas.casual_novice.survivalRate;
      return drop > 0.15 || (c.personas.casual_novice.survivalRate < 0.5 && drop > 0.02);
    });
    const compDiff = candidate.overallComposite - baseline.overallComposite;
    const ciSupports =
      compositeDelta.ci95Low === null || compositeDelta.ci95Low > -0.5;

    if (noviceRegressions.length > 0) {
      decision = 'REJECT';
      reasons.push(
        `Novice accessibility regressed in: ${noviceRegressions.join(', ')}.`,
      );
    } else if (compDiff >= 1.5 && ciSupports) {
      decision = 'KEEP';
      reasons.push(
        `Composite Fun & Balance improved by +${compDiff.toFixed(1)} pts with zero invariant violations and no novice regression.`,
      );
    } else if (compDiff <= -2.0) {
      decision = 'REJECT';
      reasons.push(
        `Composite Fun & Balance regressed by ${compDiff.toFixed(1)} pts.`,
      );
    } else {
      decision = 'ITERATE';
      reasons.push(
        `Composite delta ${compDiff >= 0 ? '+' : ''}${compDiff.toFixed(1)} pts is inconclusive; inspect pillar trade-offs & hotspots.`,
      );
    }
  }

  return {
    baselineVersion: baselineTuning.version,
    candidateVersion: candidateTuning.version,
    seeds: [...seeds],
    modes: [...modes],
    baseline,
    candidate,
    compositeDelta,
    modeDeltas,
    decision,
    reasons,
  };
}

export function formatABReportMarkdown(report: ABTestReport): string {
  const lines: string[] = [
    `# NEON STRIDE Paired-Seed A/B Report`,
    '',
    `- **Baseline:** \`${report.baselineVersion}\` (Composite: **${report.baseline.overallComposite}/100**)`,
    `- **Candidate:** \`${report.candidateVersion}\` (Composite: **${report.candidate.overallComposite}/100**)`,
    `- **Seeds:** ${report.seeds.length} paired seeds across modes: \`${report.modes.join(', ')}\``,
    `- **Decision:** **${report.decision}**`,
    '',
    '## Decision Rationale',
    ...report.reasons.map((r) => `- ${r}`),
    '',
    '## Paired Delta Summary (Skilled Arcade)',
    "| Metric | n | Baseline Mean | Candidate Mean | Delta | % Delta | Cohen's d | 95% Bootstrap CI |",
    '| :--- | ---: | ---: | ---: | ---: | ---: | ---: | :--- |',
  ];

  for (const m of report.modes) {
    const d = report.modeDeltas[m];
    if (!d) continue;
    const dStr = d.cohensD === null ? 'N/A' : String(d.cohensD);
    const ciStr =
      d.ci95Low === null || d.ci95High === null ? 'N/A (n<2)' : `[${d.ci95Low}, ${d.ci95High}]`;
    lines.push(
      `| \`${d.label}\` | ${d.n} | ${d.baselineMean} | ${d.candidateMean} | ${d.meanDelta >= 0 ? '+' : ''}${d.meanDelta} | ${d.pctDelta >= 0 ? '+' : ''}${d.pctDelta}% | ${dStr} | ${ciStr} |`,
    );
  }

  lines.push('', '## Mode Pillar Breakdown (Candidate)');
  lines.push('| Mode | Hard Gate | Composite | Novice Acc | Core Flow | Skill Sep | Move Div |');
  lines.push('| :--- | :--- | ---: | ---: | ---: | ---: | ---: |');
  for (const m of report.modes) {
    const r = report.candidate.modes[m];
    if (!r) continue;
    lines.push(
      `| \`${m}\` | ${r.hardGatePassed ? 'PASS' : 'FAIL'} | **${r.compositeScore}** | ${r.pillars.noviceAccessibility}/25 | ${r.pillars.coreArcadeFlow}/25 | ${r.pillars.skillSeparation}/25 | ${r.pillars.moveDiversity}/25 |`,
    );
  }

  return lines.join('\n') + '\n';
}
