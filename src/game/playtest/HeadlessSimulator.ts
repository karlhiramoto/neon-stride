import { DEFAULT_TUNING, type TuningConfig } from '../core/TuningConfig';
import {
  FIXED_DT,
  type CrashHotspot,
  type FigureDifficultyId,
  type FigureRoutineId,
  type GameModeId,
  type GeometryAuditIssue,
  type RunResult,
} from '../core/types';
import { DownhillBombMode } from '../modes/DownhillBombMode';
import { FigureFreestyleMode } from '../modes/FigureFreestyleMode';
import type { MiniGameMode } from '../modes/MiniGameMode';
import { SpeedCardioMode } from '../modes/SpeedCardioMode';
import { createBotPolicy, type BotPersonaId } from './BotPolicies';

export interface SingleRunTelemetry {
  mode: GameModeId;
  seed: number;
  persona: BotPersonaId;
  result: RunResult;
  nanCount: number;
  oobCount: number;
  softLockCount: number;
  impossibleGeometryCount: number;
  geometryIssues: GeometryAuditIssue[];
  crashHotspots: CrashHotspot[];
}

const modeFactories: Partial<Record<GameModeId, () => MiniGameMode>> = {
  cardio: () => new SpeedCardioMode(),
  figure: () => new FigureFreestyleMode(),
  downhill: () => new DownhillBombMode(),
};

export function registerModeFactory(mode: GameModeId, factory: () => MiniGameMode): void {
  modeFactories[mode] = factory;
}

export function createModeInstance(mode: GameModeId): MiniGameMode {
  const fn = modeFactories[mode];
  if (!fn) {
    throw new Error(`Mode factory not yet registered for "${mode}"`);
  }
  return fn();
}

export function getRegisteredModes(): GameModeId[] {
  return Object.keys(modeFactories) as GameModeId[];
}

export function runHeadlessEpisode(opts: {
  mode: GameModeId;
  seed: number;
  persona: BotPersonaId;
  tuning?: TuningConfig;
  maxTicks?: number;
  figureRoutine?: FigureRoutineId;
  figureDifficulty?: FigureDifficultyId;
}): SingleRunTelemetry {
  const tuning = opts.tuning ?? DEFAULT_TUNING;
  const game = createModeInstance(opts.mode);
  if (game instanceof FigureFreestyleMode && opts.figureRoutine && opts.figureDifficulty) {
    game.configureRoutine(opts.figureRoutine, opts.figureDifficulty);
  }
  game.init(opts.seed, tuning);

  const bot = createBotPolicy(opts.persona);
  bot.reset(opts.seed);

  const geometryIssues = game.auditGeometry();
  let nanCount = 0;
  let oobCount = 0;
  let softLockCount = 0;
  let stallTicks = 0;
  let lastProgress = 0;

  const durationHint =
    opts.mode === 'cardio'
      ? tuning.cardio.durationSec
      : opts.mode === 'figure'
        ? Math.max(tuning.figure.durationSec, game.getObservation().durationSec)
        : Math.max(240, tuning.downhill.courseLengthM / Math.max(8, tuning.physics.baseSpeed * 0.5));
  const maxTicks = opts.maxTicks ?? Math.ceil((durationHint + 30) / FIXED_DT);
  for (let tick = 0; tick < maxTicks; tick += 1) {
    const obs = game.getObservation();
    const input = bot.decide(obs);
    game.step(FIXED_DT, input);

    const s = game.skater;
    if (
      !Number.isFinite(s.s) ||
      !Number.isFinite(s.lateral) ||
      !Number.isFinite(s.lateralVel) ||
      !Number.isFinite(s.x) ||
      !Number.isFinite(s.z) ||
      !Number.isFinite(s.heading) ||
      !Number.isFinite(s.y) ||
      !Number.isFinite(s.vy) ||
      !Number.isFinite(s.speed) ||
      !Number.isFinite(s.leanAngle) ||
      !Number.isFinite(s.airSpinRad) ||
      !Number.isFinite(s.flowMeter) ||
      !Number.isFinite(s.slideCharge) ||
      !Number.isFinite(s.combo) ||
      !Number.isFinite(s.score)
    ) {
      nanCount += 1;
      break;
    }

    if (s.mode === 'spline') {
      const bound = (opts.mode === 'cardio' ? tuning.cardio.trackWidth : tuning.downhill.trackWidth) * 0.5 + 0.5;
      if (Math.abs(s.lateral) > bound || s.y < -1 || s.y > 40) {
        oobCount += 1;
      }
    } else {
      if (
        Math.abs(s.x) > tuning.figure.rinkHalfWidth + 0.5 ||
        Math.abs(s.z) > tuning.figure.rinkHalfLength + 0.5 ||
        s.y < -1 ||
        s.y > 40
      ) {
        oobCount += 1;
      }
    }

    if (s.distanceM - lastProgress < 0.005) {
      stallTicks += 1;
      if (stallTicks >= 300) {
        softLockCount += 1;
        break;
      }
    } else {
      stallTicks = 0;
      lastProgress = s.distanceM;
    }

    if (game.isFinished()) break;
  }

  const result = game.buildResult();
  return {
    mode: opts.mode,
    seed: opts.seed,
    persona: opts.persona,
    result,
    nanCount,
    oobCount,
    softLockCount,
    impossibleGeometryCount: geometryIssues.length,
    geometryIssues,
    crashHotspots: result.crashHotspots,
  };
}
