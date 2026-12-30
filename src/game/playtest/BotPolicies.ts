import { SeededRandom } from '../core/prng';
import {
  EMPTY_INPUT,
  type InputFrame,
  type PlaytestObservation,
} from '../core/types';

export type BotPersonaId =
  | 'casual_novice'
  | 'skilled_arcade'
  | 'pro_speedrunner'
  | 'chaos_fuzzer';

export interface BotPolicy {
  readonly id: BotPersonaId;
  reset(seed: number): void;
  decide(obs: PlaytestObservation): InputFrame;
}

interface PersonaParams {
  reactionFrames: number;
  steerNoise: number;
  beatAccuracy: number;
  powerslideSkill: number;
  targetNearMiss: boolean;
  maxSpinDeg: number;
  tuckOnStraights: boolean;
}

const PERSONA_CONFIGS: Record<
  Exclude<BotPersonaId, 'chaos_fuzzer'>,
  PersonaParams
> = {
  casual_novice: {
    reactionFrames: 14, // ~233ms reaction delay
    steerNoise: 0.24,
    beatAccuracy: 0.58,
    powerslideSkill: 0.2,
    targetNearMiss: false,
    maxSpinDeg: 0,
    tuckOnStraights: false,
  },
  skilled_arcade: {
    reactionFrames: 6, // ~100ms reaction delay
    steerNoise: 0.08,
    beatAccuracy: 0.85,
    powerslideSkill: 0.78,
    targetNearMiss: false,
    maxSpinDeg: 360,
    tuckOnStraights: true,
  },
  pro_speedrunner: {
    reactionFrames: 2, // ~33ms reaction delay
    steerNoise: 0.015,
    beatAccuracy: 0.96,
    powerslideSkill: 1.0,
    targetNearMiss: true,
    maxSpinDeg: 720,
    tuckOnStraights: true,
  },
};

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

/**
 * Finds the safest lateral position inside [-usable, +usable] given upcoming hazards.
 */
function pickSafeLateral(
  obs: PlaytestObservation,
  wantNearMiss: boolean,
): number {
  const usable = Math.max(1.0, obs.trackHalfWidth - 1.15);
  const near = obs.hazards.filter(
    (h) =>
      h.distAhead >= -1 &&
      h.distAhead <= 46 &&
      (h.kind === 'pylon' || h.kind === 'drone' || h.kind === 'low_bar'),
  );
  if (near.length === 0) {
    // Look for reward target (beat gate, ramp, slalom)
    const reward = obs.hazards.find(
      (h) =>
        h.distAhead >= 2 &&
        h.distAhead <= 48 &&
        (h.kind === 'slalom' || h.kind === 'beat_gate' || h.kind === 'ramp'),
    );
    if (reward) return clamp(reward.lateralCenter, -usable, usable);
    return 0;
  }

  let bestLat = obs.lateral;
  let bestScore = -Infinity;
  const samples = 21;
  for (let i = 0; i < samples; i += 1) {
    const candidate = -usable + (i / (samples - 1)) * usable * 2;
    let score = -Math.abs(candidate - obs.lateral) * 0.22;
    for (const h of near) {
      const dist = Math.abs(candidate - h.lateralCenter);
      const extraMargin = h.kind === 'pylon' && wantNearMiss ? 0.8 : 1.05;
      const safeClear = h.halfWidth + extraMargin;
      const weight = 1 + (46 - Math.max(0, h.distAhead)) / 14;
      if (dist < safeClear) {
        score -= (safeClear - dist + 3.0) * 35 * weight;
      } else if (wantNearMiss && h.kind === 'pylon') {
        const grazeIdeal = h.halfWidth + 1.05;
        if (Math.abs(dist - grazeIdeal) < 0.35) score += 2.6;
      }
    }
    // Slight preference for rewards if safe (prioritize slalom lines in Downhill for pro time trial)
    const reward = obs.hazards.find(
      (h) =>
        h.distAhead >= 2 &&
        h.distAhead <= 46 &&
        (h.kind === 'slalom' || h.kind === 'beat_gate' || h.kind === 'ramp'),
    );
    if (reward) {
      const pull =
        wantNearMiss && reward.kind === 'slalom'
          ? 0.85
          : wantNearMiss && obs.mode === 'downhill' && reward.kind === 'ramp'
            ? 0.5
            : 0.3;
      score -= Math.abs(candidate - reward.lateralCenter) * pull;
    }
    if (score > bestScore) {
      bestScore = score;
      bestLat = candidate;
    }
  }
  return bestLat;
}

class StandardBot implements BotPolicy {
  readonly id: Exclude<BotPersonaId, 'chaos_fuzzer'>;
  private rng = new SeededRandom(1);
  private delayQueue: InputFrame[] = [];
  private params: PersonaParams;
  private lastBeatSign = false;
  private slideHoldFrames = 0;
  private lastJumpedBarS = -1000;
  private airTargetSpinDeg = 0;
  private readonly noteTimingPlans = new Map<number, { offsetSec: number; willMiss: boolean; dropHold: boolean }>();
  private readonly spinTapAccum = new Map<number, number>();
  private spinTapSide: 0 | 3 = 0;

  constructor(id: Exclude<BotPersonaId, 'chaos_fuzzer'>) {
    this.id = id;
    this.params = PERSONA_CONFIGS[id];
  }

  reset(seed: number): void {
    this.rng = new SeededRandom(seed ^ (this.id.length * 0x9e37));
    this.delayQueue = [];
    this.lastBeatSign = false;
    this.slideHoldFrames = 0;
    this.lastJumpedBarS = -1000;
    this.airTargetSpinDeg = 0;
    this.noteTimingPlans.clear();
    this.spinTapAccum.clear();
    this.spinTapSide = 0;
  }

  decide(obs: PlaytestObservation): InputFrame {
    // Figure rhythm mode operates directly on precise musical timing windows
    if (obs.mode === 'figure' && obs.rhythm) {
      return this.decideRink(obs);
    }
    const raw =
      obs.mode === 'figure' ? this.decideRink(obs) : this.decideSpline(obs);
    const pushTap = raw.pushTap;
    const airSpinStop = !obs.grounded ? raw.spinDir : undefined;
    raw.pushTap = false;
    this.delayQueue.push(raw);
    const delayed =
      this.delayQueue.length <= this.params.reactionFrames
        ? { ...EMPTY_INPUT }
        : (this.delayQueue.shift() ?? { ...EMPTY_INPUT });
    // Decouple musical beat-tap and rhythmic mid-air spin release from visual hazard reaction delay
    delayed.pushTap = pushTap;
    if (airSpinStop !== undefined) {
      delayed.spinDir = airSpinStop;
    }
    return delayed;
  }

  private decideSpline(obs: PlaytestObservation): InputFrame {
    const safeLat = pickSafeLateral(obs, this.params.targetNearMiss);
    const hasImmediateObstacle = obs.hazards.some(
      (h) =>
        h.distAhead >= -1 &&
        h.distAhead <= 34 &&
        (h.kind === 'pylon' || h.kind === 'drone' || h.kind === 'low_bar'),
    );
    const latGain = this.id === 'pro_speedrunner' ? 0.95 : this.id === 'skilled_arcade' ? 0.8 : 0.55;
    let steer = clamp((safeLat - obs.lateral) * latGain, -1, 1);

    // Gentle curve compensation only when corridor is clear
    if (!hasImmediateObstacle && Math.abs(obs.upcomingCurvature) > 0.004) {
      steer = clamp(steer + Math.sign(obs.upcomingCurvature) * 0.16, -1, 1);
    }

    // Add persona steering noise
    if (this.params.steerNoise > 0) {
      steer = clamp(
        steer + this.rng.range(-this.params.steerNoise, this.params.steerNoise),
        -1,
        1,
      );
    }

    let jumpPressed = false;
    let duckHeld = false;
    let powerslideHeld = false;
    let spinDir: -1 | 0 | 1 = 0;
    let pushTap = false;

    // Immediate obstacle reaction (speed-aware, edge-triggered once per bar)
    const jumpLeadM = Math.max(5.5, obs.speed * 0.36);
    for (const h of obs.hazards) {
      if (h.kind === 'duck_bar' && h.distAhead > -2 && h.distAhead < Math.max(19, obs.speed * 0.72)) {
        duckHeld = true;
      } else if (
        h.kind === 'low_bar' &&
        h.distAhead > 2 &&
        h.distAhead <= jumpLeadM &&
        Math.abs(obs.lateral - h.lateralCenter) < h.halfWidth + 0.7 &&
        obs.grounded &&
        Math.abs(h.s - this.lastJumpedBarS) > 3
      ) {
        jumpPressed = true;
        this.lastJumpedBarS = h.s;
      }
    }

    // Strategic powerslide on curves or clear straights to build Snap Boost rhythm
    const inSharpCurve = obs.maxAbsCurvatureAhead > 0.0072;
    const clearForSlide = obs.hazards.every(
      (h) =>
        h.distAhead > 26 ||
        h.distAhead < 0 ||
        h.kind === 'beat_gate' ||
        h.kind === 'ramp',
    );
    const shouldSlide = inSharpCurve || this.params.powerslideSkill >= 0.75;
    if (this.slideHoldFrames > 0) {
      if (duckHeld || hasImmediateObstacle) {
        // Cancel slide safely to react to imminent obstacle
        this.slideHoldFrames = 0;
      } else {
        this.slideHoldFrames -= 1;
        powerslideHeld = true;
        if (Math.abs(steer) < 0.25) steer = obs.upcomingCurvature >= 0 ? 0.55 : -0.55;
      }
    } else if (
      obs.grounded &&
      !duckHeld &&
      clearForSlide &&
      shouldSlide &&
      this.rng.chance(this.params.powerslideSkill * (inSharpCurve ? 0.14 : 0.035))
    ) {
      this.slideHoldFrames = this.id === 'pro_speedrunner' ? 36 : 42;
      powerslideHeld = true;
    }

    // Aero tuck on downhill straightaways
    if (
      this.params.tuckOnStraights &&
      !powerslideHeld &&
      !inSharpCurve &&
      obs.mode === 'downhill' &&
      obs.grounded &&
      clearForSlide
    ) {
      duckHeld = true;
    }

    // Mid-air spin targeting clean stomp (stop early to account for ~28° damping coast)
    if (obs.grounded) {
      this.airTargetSpinDeg = 0;
    } else if (this.params.maxSpinDeg >= 180) {
      if (this.airTargetSpinDeg === 0) {
        this.airTargetSpinDeg = 360;
      }
      if (obs.airSpinDeg < this.airTargetSpinDeg - 30 && (obs.vy > -1.5 || obs.y > 1.0)) {
        spinDir = 1;
      }
    }

    // Rhythm Double-Push on beat window
    const onBeat = obs.beatDeltaSec < 0.08;
    if (onBeat && !this.lastBeatSign && obs.grounded && !duckHeld) {
      if (this.rng.chance(this.params.beatAccuracy)) {
        pushTap = true;
      }
    }
    this.lastBeatSign = onBeat;

    return {
      steer,
      pushTap,
      jumpPressed,
      jumpHeld: !obs.grounded,
      powerslideHeld,
      duckHeld,
      spinDir,
    };
  }

  private decideRink(obs: PlaytestObservation): InputFrame {
    const r = obs.rhythm;
    if (!r) return { ...EMPTY_INPUT };

    const pressed: [boolean, boolean, boolean, boolean] = [false, false, false, false];
    const held: [boolean, boolean, boolean, boolean] = [false, false, false, false];

    const jitterAmp =
      this.id === 'pro_speedrunner'
        ? 0.022
        : this.id === 'skilled_arcade'
          ? 0.068
          : 0.135;
    const missProb =
      this.id === 'pro_speedrunner'
        ? 0.015
        : this.id === 'skilled_arcade'
          ? 0.09
          : 0.25;
    const holdDropProb =
      this.id === 'pro_speedrunner'
        ? 0.0
        : this.id === 'skilled_arcade'
          ? 0.12
          : 0.35;
    const spinTapInterval =
      this.id === 'pro_speedrunner'
        ? 0.12
        : this.id === 'skilled_arcade'
          ? 0.18
          : 0.28;

    for (const cue of r.nextCues) {
      if (cue.kind === 'spin_burst') {
        if (cue.deltaSec <= 0.05 && cue.deltaSec >= -cue.durationSec) {
          const lastTap = this.spinTapAccum.get(cue.id) ?? -10;
          if (r.songTimeSec - lastTap >= spinTapInterval && r.spinBurstTapsRemaining > 0) {
            this.spinTapAccum.set(cue.id, r.songTimeSec);
            pressed[this.spinTapSide] = true;
            this.spinTapSide = this.spinTapSide === 0 ? 3 : 0;
          }
        }
        continue;
      }

      let plan = this.noteTimingPlans.get(cue.id);
      if (!plan) {
        plan = {
          offsetSec: this.rng.range(-jitterAmp, jitterAmp),
          willMiss: this.rng.chance(missProb),
          dropHold: cue.kind === 'hold' && this.rng.chance(holdDropProb),
        };
        this.noteTimingPlans.set(cue.id, plan);
      }
      if (plan.willMiss) continue;

      if (cue.holding) {
        const holdElapsed = r.songTimeSec - cue.timeSec;
        const holdKeep = plan.dropHold ? cue.durationSec * 0.45 : cue.durationSec + 0.08;
        if (holdElapsed <= holdKeep) {
          held[cue.lane] = true;
        }
        continue;
      }

      // Fire rising edge when song reaches cue.timeSec + planned offset
      const triggerAt = cue.timeSec + plan.offsetSec;
      const err = r.songTimeSec - triggerAt;
      if (err >= 0 && err <= 0.032) {
        pressed[cue.lane] = true;
        if (cue.kind === 'hold') {
          held[cue.lane] = true;
        }
      }
    }

    return {
      steer: 0,
      pushTap: false,
      jumpPressed: pressed[2],
      jumpHeld: held[2],
      powerslideHeld: false,
      duckHeld: held[1],
      spinDir: 0,
      rhythm: { pressed, held },
    };
  }
}

class ChaosFuzzerBot implements BotPolicy {
  readonly id: BotPersonaId = 'chaos_fuzzer';
  private rng = new SeededRandom(99);

  reset(seed: number): void {
    this.rng = new SeededRandom(seed ^ 0xdeadbeef);
  }

  decide(): InputFrame {
    const steer = this.rng.range(-1.4, 1.4); // intentionally includes out-of-range inputs
    return {
      steer,
      pushTap: this.rng.chance(0.45),
      jumpPressed: this.rng.chance(0.28),
      jumpHeld: this.rng.chance(0.5),
      powerslideHeld: this.rng.chance(0.55),
      duckHeld: this.rng.chance(0.45),
      spinDir: this.rng.pick([-1, 0, 1] as const),
      rhythm: {
        pressed: [
          this.rng.chance(0.32),
          this.rng.chance(0.28),
          this.rng.chance(0.28),
          this.rng.chance(0.32),
        ],
        held: [
          this.rng.chance(0.4),
          this.rng.chance(0.4),
          this.rng.chance(0.4),
          this.rng.chance(0.4),
        ],
      },
    };
  }
}

export function createBotPolicy(persona: BotPersonaId): BotPolicy {
  if (persona === 'chaos_fuzzer') return new ChaosFuzzerBot();
  return new StandardBot(persona);
}

export const ALL_BOT_PERSONAS: readonly BotPersonaId[] = [
  'casual_novice',
  'skilled_arcade',
  'pro_speedrunner',
  'chaos_fuzzer',
];
