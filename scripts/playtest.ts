import fs from 'node:fs';
import path from 'node:path';
import {
  DEFAULT_TUNING,
  mergeTuning,
  validateTuning,
  type PartialTuningConfig,
  type TuningConfig,
} from '../src/game/core/TuningConfig';
import type { GameModeId } from '../src/game/core/types';
import {
  formatABReportMarkdown,
  runABTest,
  runPlaytestBatch,
} from '../src/game/playtest/ABTestRunner';
import { FIGURE_DIFFICULTIES, FIGURE_ROUTINES } from '../src/game/modes/FigureChart';
import { ALL_BOT_PERSONAS } from '../src/game/playtest/BotPolicies';
import { getRegisteredModes, runHeadlessEpisode } from '../src/game/playtest/HeadlessSimulator';

const TOP_KEYS = new Set(['version', 'physics', 'cardio', 'figure', 'downhill']);

function assertValidPatchKeys(raw: unknown, spec: string): asserts raw is PartialTuningConfig {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new Error(`Invalid tuning config (${spec}): root must be a JSON object`);
  }
  const obj = raw as Record<string, unknown>;
  for (const key of Object.keys(obj)) {
    if (!TOP_KEYS.has(key)) {
      throw new Error(`Invalid tuning config (${spec}): unknown top-level key "${key}"`);
    }
  }
  for (const section of ['physics', 'cardio', 'figure', 'downhill'] as const) {
    if (!Object.hasOwn(obj, section)) continue;
    const val = obj[section];
    if (!val || typeof val !== 'object' || Array.isArray(val)) {
      throw new Error(`Invalid tuning config (${spec}): section "${section}" must be an object`);
    }
    const allowed = DEFAULT_TUNING[section];
    for (const k of Object.keys(val as Record<string, unknown>)) {
      if (!Object.hasOwn(allowed, k)) {
        throw new Error(`Invalid tuning config (${spec}): unknown key "${section}.${k}"`);
      }
    }
  }
}

function parseArgs(argv: string[]): { cmd: string; flags: Record<string, string> } {
  const cmd = argv[0] ?? 'run';
  const flags: Record<string, string> = {};
  for (let i = 1; i < argv.length; i += 1) {
    const arg = argv[i];
    if (!arg?.startsWith('--')) continue;
    const eqIdx = arg.indexOf('=');
    if (eqIdx > 2) {
      flags[arg.slice(2, eqIdx)] = arg.slice(eqIdx + 1);
      continue;
    }
    const key = arg.slice(2);
    const val = argv[i + 1];
    if (val && !val.startsWith('--')) {
      flags[key] = val;
      i += 1;
    } else {
      throw new Error(`Missing value for flag "--${key}"`);
    }
  }
  return { cmd, flags };
}

function loadTuning(spec: string | undefined): TuningConfig {
  if (!spec || spec === 'default') return DEFAULT_TUNING;
  const raw: unknown = JSON.parse(fs.readFileSync(path.resolve(spec), 'utf8'));
  assertValidPatchKeys(raw, spec);
  const merged = mergeTuning(DEFAULT_TUNING, raw);
  const errs = validateTuning(merged);
  if (errs.length > 0) {
    throw new Error(`Invalid tuning config (${spec}): ${errs.join('; ')}`);
  }
  return merged;
}

function makeSeeds(rawSpec: string | undefined): number[] {
  const n = rawSpec === undefined ? 15 : Number(rawSpec);
  if (!Number.isInteger(n) || n < 1 || n > 200) {
    throw new Error(`Invalid --seeds value "${rawSpec}"; expected integer in [1, 200].`);
  }
  return Array.from({ length: n }, (_, i) => 1001 + i * 37);
}

function resolveModes(rawSpec: string | undefined, registered: GameModeId[]): GameModeId[] {
  if (rawSpec === undefined) return registered;
  const parts = rawSpec
    .split(',')
    .map((m) => m.trim())
    .filter(Boolean);
  if (parts.length === 0) {
    throw new Error('Flag "--modes" must specify at least one registered mode.');
  }
  const out: GameModeId[] = [];
  for (const p of parts) {
    if (!registered.includes(p as GameModeId)) {
      throw new Error(
        `Unknown or unregistered mode "${p}". Registered modes: ${registered.join(', ')}`,
      );
    }
    out.push(p as GameModeId);
  }
  return out;
}

function main(): void {
  const { cmd, flags } = parseArgs(process.argv.slice(2));
  const registered = getRegisteredModes();
  const modes = resolveModes(flags['modes'], registered);
  const seeds = makeSeeds(flags['seeds']);

  if (cmd === 'run') {
    const tuning = loadTuning(flags['tuning']);
    const startMs = Date.now();
    const report = runPlaytestBatch(tuning, modes, seeds);
    const elapsedMs = Date.now() - startMs;

    console.log(
      `NEON STRIDE Playtest (${modes.join(', ')}, ${seeds.length} seeds x 4 personas = ${modes.length * seeds.length * 4} runs in ${elapsedMs}ms)`,
    );
    console.log(
      `Overall Composite Fun & Balance: ${report.overallComposite}/100 | Hard Gate: ${report.hardGatePassed ? 'PASS' : 'FAIL'}`,
    );
    for (const mode of modes) {
      const m = report.modes[mode];
      if (!m) continue;
      console.log(
        `  [${mode}] Composite=${m.compositeScore}/100 | Novice=${m.pillars.noviceAccessibility} Flow=${m.pillars.coreArcadeFlow} SkillSep=${m.pillars.skillSeparation} MoveDiv=${m.pillars.moveDiversity}`,
      );
      for (const persona of [
        'casual_novice',
        'skilled_arcade',
        'pro_speedrunner',
        'chaos_fuzzer',
      ] as const) {
        const p = m.personas[persona];
        console.log(
          `    - ${persona.padEnd(16)} score=${p.meanScore.toFixed(0).padStart(6)} surv=${(p.survivalRate * 100).toFixed(0).padStart(3)}% flow=${p.meanFlowPct.toFixed(1).padStart(4)}% snaps=${p.meanSnapBoosts.toFixed(1)} nm=${p.meanNearMisses.toFixed(1)} wipe=${p.meanWipeouts.toFixed(1)} viol=${p.nanViolations + p.oobViolations + p.softLockViolations + p.impossibleGeometryViolations}`,
        );
      }
    }

    if (flags['out']) {
      const outPath = path.resolve(flags['out']);
      fs.mkdirSync(path.dirname(outPath), { recursive: true });
      fs.writeFileSync(outPath, JSON.stringify(report, null, 2));
      console.log(`Wrote JSON report: ${outPath}`);
    }

    if (!report.hardGatePassed) {
      process.exitCode = 1;
    }
    return;
  }

  if (cmd === 'ab') {
    const baseline = loadTuning(flags['baseline'] ?? 'default');
    const candidate = loadTuning(flags['candidate'] ?? 'experiments/tune-v2.json');
    const report = runABTest(baseline, candidate, modes, seeds);
    const md = formatABReportMarkdown(report);
    console.log(md);

    if (flags['out']) {
      const outPath = path.resolve(flags['out']);
      fs.mkdirSync(path.dirname(outPath), { recursive: true });
      fs.writeFileSync(outPath, md);
      const jsonPath = outPath.replace(/\.md$/i, '.json');
      if (jsonPath !== outPath) {
        fs.writeFileSync(jsonPath, JSON.stringify(report, null, 2));
      }
      console.log(`Wrote A/B report: ${outPath}`);
    }

    if (!report.candidate.hardGatePassed) {
      process.exitCode = 1;
    }
    return;
  }

  if (cmd === 'figure-matrix') {
    const tuning = loadTuning(flags['tuning']);
    const startMs = Date.now();
    const cells: Array<{
      routine: string;
      difficulty: string;
      personas: Record<
        string,
        {
          meanJudgeTotal: number;
          meanAccuracyPct: number;
          meanMissteps: number;
          meanWipeouts: number;
          violations: number;
        }
      >;
    }> = [];
    let totalViolations = 0;

    for (const r of FIGURE_ROUTINES) {
      for (const d of FIGURE_DIFFICULTIES) {
        const personas: Record<
          string,
          {
            meanJudgeTotal: number;
            meanAccuracyPct: number;
            meanMissteps: number;
            meanWipeouts: number;
            violations: number;
          }
        > = {};
        for (const p of ALL_BOT_PERSONAS) {
          const runs = seeds.map((seed) =>
            runHeadlessEpisode({
              mode: 'figure',
              seed,
              persona: p,
              tuning,
              figureRoutine: r.id,
              figureDifficulty: d.id,
            }),
          );
          const n = Math.max(1, runs.length);
          const viol = runs.reduce(
            (a, x) => a + x.nanCount + x.oobCount + x.softLockCount + x.impossibleGeometryCount,
            0,
          );
          totalViolations += viol;
          personas[p] = {
            meanJudgeTotal: Math.round((runs.reduce((a, x) => a + (x.result.judgeScores?.total ?? 0), 0) / n) * 100) / 100,
            meanAccuracyPct: Math.round((runs.reduce((a, x) => a + (x.result.rhythmStats?.accuracyPct ?? 0), 0) / n) * 10) / 10,
            meanMissteps: Math.round((runs.reduce((a, x) => a + (x.result.rhythmStats?.missteps ?? 0), 0) / n) * 10) / 10,
            meanWipeouts: Math.round((runs.reduce((a, x) => a + x.result.wipeoutCount, 0) / n) * 10) / 10,
            violations: viol,
          };
        }
        cells.push({ routine: r.id, difficulty: d.id, personas });
        console.log(
          `  [${r.id} / ${d.id}] chaos=${personas['chaos_fuzzer']?.meanJudgeTotal} | nov=${personas['casual_novice']?.meanJudgeTotal} (${personas['casual_novice']?.meanAccuracyPct}%) | ski=${personas['skilled_arcade']?.meanJudgeTotal} (${personas['skilled_arcade']?.meanAccuracyPct}%) | pro=${personas['pro_speedrunner']?.meanJudgeTotal} (${personas['pro_speedrunner']?.meanAccuracyPct}%)`,
        );
      }
    }
    const elapsedMs = Date.now() - startMs;
    const report = {
      seeds: seeds.length,
      elapsedMs,
      totalViolations,
      hardGatePassed: totalViolations === 0,
      cells,
    };
    console.log(
      `Figure 3x3 Matrix complete (${cells.length * ALL_BOT_PERSONAS.length * seeds.length} runs in ${elapsedMs}ms) | Hard Gate: ${report.hardGatePassed ? 'PASS' : 'FAIL'}`,
    );
    if (flags['out']) {
      const outPath = path.resolve(flags['out']);
      fs.mkdirSync(path.dirname(outPath), { recursive: true });
      fs.writeFileSync(outPath, JSON.stringify(report, null, 2));
      console.log(`Wrote JSON report: ${outPath}`);
    }
    if (!report.hardGatePassed) process.exitCode = 1;
    return;
  }

  throw new Error(`Unknown command "${cmd}". Use "run", "ab", or "figure-matrix".`);
}

main();
