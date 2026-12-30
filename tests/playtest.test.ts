import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';
import { DEFAULT_TUNING, mergeTuning, validateTuning, type PartialTuningConfig } from '../src/game/core/TuningConfig';
import { runABTest, runPlaytestBatch } from '../src/game/playtest/ABTestRunner';
import { runHeadlessEpisode } from '../src/game/playtest/HeadlessSimulator';

describe('AI Playtest & Paired-Seed A/B Engine', () => {
  it('runs all 4 personas including chaos_fuzzer with zero hard invariant violations', () => {
    const report = runPlaytestBatch(DEFAULT_TUNING, ['cardio', 'figure', 'downhill'], [101, 202, 303, 404, 505]);
    expect(report.hardGatePassed).toBe(true);
    for (const modeId of ['cardio', 'figure', 'downhill'] as const) {
      const m = report.modes[modeId];
      expect(m).toBeDefined();
      expect(m?.personas.chaos_fuzzer.nanViolations).toBe(0);
      expect(m?.personas.chaos_fuzzer.oobViolations).toBe(0);
      expect(m?.personas.chaos_fuzzer.softLockViolations).toBe(0);
      expect(m?.personas.chaos_fuzzer.impossibleGeometryViolations).toBe(0);
    }
  }, 15_000);

  it('produces deterministic results and valid paired-seed A/B reports (including n<2 guard)', () => {
    const r1 = runHeadlessEpisode({ mode: 'cardio', seed: 42, persona: 'skilled_arcade' });
    const r2 = runHeadlessEpisode({ mode: 'cardio', seed: 42, persona: 'skilled_arcade' });
    expect(r1.result.score).toBe(r2.result.score);
    expect(r1.result.distanceM).toBe(r2.result.distanceM);

    const cand = mergeTuning(DEFAULT_TUNING, {
      version: 'test-cand',
      physics: { snapBoostImpulse: 11.5, powerslideChargeSec: 0.78 },
    });
    const ab = runABTest(DEFAULT_TUNING, cand, ['cardio'], [11, 22, 33, 44]);
    expect(['KEEP', 'REJECT', 'ITERATE']).toContain(ab.decision);
    expect(ab.modeDeltas.cardio?.n).toBe(4);
    expect(ab.compositeDelta.cohensD).toBeNull(); // n=1 mode safely returns null instead of degenerate 0
  });

  it('validates experiments/tune-v2.json and CLI rejects bad flags', () => {
    const patch = JSON.parse(fs.readFileSync('experiments/tune-v2.json', 'utf8')) as PartialTuningConfig;
    expect(validateTuning(mergeTuning(DEFAULT_TUNING, patch))).toEqual([]);

    expect(() =>
      execFileSync('npx', ['tsx', 'scripts/playtest.ts', 'run', '--seeds', 'abc'], {
        stdio: 'pipe',
      }),
    ).toThrow();
    expect(() =>
      execFileSync('npx', ['tsx', 'scripts/playtest.ts', 'run', '--modes', 'unknown_mode'], {
        stdio: 'pipe',
      }),
    ).toThrow();
  });
});
