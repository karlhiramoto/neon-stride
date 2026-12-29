import type { CrashHotspot, GameModeId } from '../core/types';
import type { BotPersonaId } from './BotPolicies';
import type { SingleRunTelemetry } from './HeadlessSimulator';

export interface PersonaSummary {
  mode: GameModeId;
  persona: BotPersonaId;
  runs: number;
  meanScore: number;
  stdScore: number;
  survivalRate: number;
  completionRate: number;
  meanFlowPct: number;
  meanSnapBoosts: number;
  meanNearMisses: number;
  meanWipeouts: number;
  meanTimeSec: number;
  meanMoveDiversity: number; // normalized Shannon entropy 0..1
  nanViolations: number;
  oobViolations: number;
  softLockViolations: number;
  impossibleGeometryViolations: number;
  topHotspots: Array<{ reason: string; sBucket: number; count: number }>;
}

export interface ModeBalanceReport {
  mode: GameModeId;
  hardGatePassed: boolean;
  compositeScore: number; // 0..100
  pillars: {
    noviceAccessibility: number; // 0..25
    coreArcadeFlow: number; // 0..25
    skillSeparation: number; // 0..25
    moveDiversity: number; // 0..25
  };
  personas: Record<BotPersonaId, PersonaSummary>;
}

export interface PlaytestBatchReport {
  tuningVersion: string;
  seeds: number[];
  modes: Record<string, ModeBalanceReport>;
  overallComposite: number;
  hardGatePassed: boolean;
}

function mean(vals: number[]): number {
  if (vals.length === 0) return 0;
  let sum = 0;
  for (const v of vals) sum += v;
  return sum / vals.length;
}

function std(vals: number[], mu: number): number {
  if (vals.length <= 1) return 0;
  let sum = 0;
  for (const v of vals) {
    const d = v - mu;
    sum += d * d;
  }
  return Math.sqrt(sum / (vals.length - 1));
}

function shannonDiversity(counts: number[]): number {
  const total = counts.reduce((a, b) => a + b, 0);
  if (total <= 0) return 0;
  let h = 0;
  let nonZero = 0;
  for (const c of counts) {
    if (c <= 0) continue;
    nonZero += 1;
    const p = c / total;
    h -= p * Math.log(p);
  }
  if (nonZero <= 1) return 0;
  return h / Math.log(counts.length);
}

function bucketHotspots(hotspots: CrashHotspot[]): Array<{ reason: string; sBucket: number; count: number }> {
  const counts = new Map<string, { reason: string; sBucket: number; count: number }>();
  for (const hs of hotspots) {
    const sBucket = Math.floor(hs.s / 100) * 100;
    const key = `${hs.reason}:${sBucket}`;
    const existing = counts.get(key);
    if (existing) {
      existing.count += 1;
    } else {
      counts.set(key, { reason: hs.reason, sBucket, count: 1 });
    }
  }
  return [...counts.values()].sort((a, b) => b.count - a.count).slice(0, 5);
}

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

export function summarizePersonaRuns(
  mode: GameModeId,
  persona: BotPersonaId,
  runs: SingleRunTelemetry[],
): PersonaSummary {
  const scores = runs.map((r) =>
    mode === 'figure' && r.result.judgeScores ? r.result.judgeScores.total : r.result.score,
  );
  const mu = mean(scores);
  const hotspots = runs.flatMap((r) => r.crashHotspots);

  const diversities = runs.map((r) => {
    const mc = r.result.moveCounts;
    return shannonDiversity([
      mc.carveFrames / 60,
      mc.jumpCount,
      mc.duckFrames / 60,
      mc.powerslideCount,
      mc.pushOrSpinCount * 0.25,
    ]);
  });

  const completedTimes =
    mode === 'downhill'
      ? runs
          .filter((r) => r.result.completed)
          .map((r) =>
            r.result.downhillTimeMs !== undefined
              ? r.result.downhillTimeMs / 1000
              : r.result.elapsedSec,
          )
      : [];

  return {
    mode,
    persona,
    runs: runs.length,
    meanScore: mu,
    stdScore: std(scores, mu),
    survivalRate: mean(runs.map((r) => (r.result.survived ? 1 : 0))),
    completionRate: mean(runs.map((r) => (r.result.completed ? 1 : 0))),
    meanFlowPct: mean(runs.map((r) => r.result.flowTimePct)),
    meanSnapBoosts: mean(runs.map((r) => r.result.snapBoostCount)),
    meanNearMisses: mean(runs.map((r) => r.result.nearMissCount)),
    meanWipeouts: mean(runs.map((r) => r.result.wipeoutCount)),
    meanTimeSec:
      mode === 'downhill' && completedTimes.length > 0
        ? mean(completedTimes)
        : mean(runs.map((r) => r.result.elapsedSec)),
    meanMoveDiversity: mean(diversities),
    nanViolations: runs.reduce((a, r) => a + r.nanCount, 0),
    oobViolations: runs.reduce((a, r) => a + r.oobCount, 0),
    softLockViolations: runs.reduce((a, r) => a + r.softLockCount, 0),
    impossibleGeometryViolations: runs.reduce((a, r) => a + r.impossibleGeometryCount, 0),
    topHotspots: bucketHotspots(hotspots),
  };
}

export function scoreModeBalance(
  mode: GameModeId,
  summaries: Record<BotPersonaId, PersonaSummary>,
): ModeBalanceReport {
  const novice = summaries.casual_novice;
  const skilled = summaries.skilled_arcade;
  const pro = summaries.pro_speedrunner;
  const chaos = summaries.chaos_fuzzer;

  const totalViolations = [novice, skilled, pro, chaos].reduce(
    (sum, s) =>
      sum +
      s.nanViolations +
      s.oobViolations +
      s.softLockViolations +
      s.impossibleGeometryViolations,
    0,
  );
  const hardGatePassed = totalViolations === 0;

  // Pillar 1: Novice Accessibility (0..25)
  // Rewards accessible survival without encouraging trivially zero-challenge tuning
  let noviceAccessibility = 0;
  if (mode === 'figure') {
    const avg = novice.meanScore; // /30
    const distFromCenter = Math.abs(avg - 17.5);
    noviceAccessibility = clamp(25 - Math.max(0, distFromCenter - 3.5) * 3.0, 0, 25);
  } else {
    const surv = novice.survivalRate;
    if (surv < 0.55) {
      noviceAccessibility = clamp((surv / 0.55) * 18, 0, 18);
    } else if (surv <= 0.92) {
      noviceAccessibility = 25;
    } else {
      // Gentle taper if novice survives nearly 100% with zero pressure
      noviceAccessibility = clamp(25 - (surv - 0.92) * 35, 20, 25);
    }
  }

  // Pillar 2: Core Arcade Flow (0..25)
  const flowPts =
    skilled.meanFlowPct >= 15 && skilled.meanFlowPct <= 48
      ? 10
      : clamp(10 - Math.min(Math.abs(skilled.meanFlowPct - 15), Math.abs(skilled.meanFlowPct - 48)) * 0.45, 0, 10);
  const snapPts = mode === 'figure' ? 8 : clamp((skilled.meanSnapBoosts / 2.0) * 8, 0, 8);
  const compPts = clamp(skilled.completionRate * 7, 0, 7);
  const coreArcadeFlow = clamp(flowPts + snapPts + compPts, 0, 25);

  // Pillar 3: Skill Ceiling & Separation (0..25)
  let skillSeparation = 0;
  if (mode === 'downhill') {
    const proTime = pro.completionRate > 0 ? pro.meanTimeSec : Infinity;
    const skilledTime = skilled.completionRate > 0 ? skilled.meanTimeSec : Infinity;
    const proFasterPct =
      Number.isFinite(proTime) && Number.isFinite(skilledTime) && skilledTime > 0
        ? (skilledTime - proTime) / skilledTime
        : 0;
    const scoreLift =
      skilled.meanScore > 0 ? (pro.meanScore - skilled.meanScore) / skilled.meanScore : 0;
    const skilledOverNovice =
      novice.meanScore > 0 ? (skilled.meanScore - novice.meanScore) / novice.meanScore : 0;
    const monotonic = pro.meanScore >= skilled.meanScore && skilled.meanScore >= novice.meanScore;
    skillSeparation =
      (monotonic ? 9 : 2) +
      clamp((Math.max(proFasterPct * 3, scoreLift) / 0.25) * 8, 0, 8) +
      clamp((skilledOverNovice / 0.35) * 8, 0, 8);
  } else {
    // Normalize score rate for spline modes so early novice deaths don't artificially inflate lift
    const rate = (p: PersonaSummary) =>
      mode === 'figure' ? p.meanScore : p.meanScore / Math.max(1, p.meanTimeSec);
    const nRate = rate(novice);
    const sRate = rate(skilled);
    const pRate = rate(pro);
    const proLift = sRate > 0 ? (pRate - sRate) / sRate : 0;
    const skilledLift = nRate > 0 ? (sRate - nRate) / nRate : 0;
    const monotonic = pRate > sRate && sRate > nRate;
    skillSeparation =
      (monotonic ? 9 : 2) +
      clamp((proLift / 0.25) * 8, 0, 8) +
      clamp((skilledLift / 0.35) * 8, 0, 8);
  }
  skillSeparation = clamp(skillSeparation, 0, 25);

  // Pillar 4: Move Diversity (0..25)
  const moveDiversity = clamp(
    ((skilled.meanMoveDiversity + pro.meanMoveDiversity) * 0.5 / 0.65) * 25,
    0,
    25,
  );

  const compositeScore =
    Math.round((noviceAccessibility + coreArcadeFlow + skillSeparation + moveDiversity) * 10) / 10;

  return {
    mode,
    hardGatePassed,
    compositeScore,
    pillars: {
      noviceAccessibility: Math.round(noviceAccessibility * 10) / 10,
      coreArcadeFlow: Math.round(coreArcadeFlow * 10) / 10,
      skillSeparation: Math.round(skillSeparation * 10) / 10,
      moveDiversity: Math.round(moveDiversity * 10) / 10,
    },
    personas: summaries,
  };
}
