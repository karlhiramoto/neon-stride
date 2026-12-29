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

function wrapAngleRad(a: number): number {
  return ((a + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI;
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
  }

  decide(obs: PlaytestObservation): InputFrame {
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
    let steer = 0;
    let jumpPressed = false;
    let powerslideHeld = false;
    let spinDir: -1 | 0 | 1 = 0;
    let pushTap = false;

    const hw = obs.rinkHalfWidth ?? 24;
    const hl = obs.rinkHalfLength ?? 17;

    if (
      !obs.grounded ||
      obs.finaleActive ||
      obs.inSpotlight ||
      obs.wipeoutTimer > 0 ||
      !obs.rinkTarget ||
      Math.abs(obs.x) > hw - 4.5 ||
      Math.abs(obs.z) > hl - 4.5
    ) {
      this.slideHoldFrames = 0;
    }

    if (obs.finaleActive && obs.inFinaleZone && this.params.powerslideSkill > 0.35) {
      powerslideHeld = true;
      steer = 0.85;
    } else if (obs.inSpotlight && this.params.powerslideSkill >= 0.5) {
      spinDir = 1;
      pushTap = this.rng.chance(0.25);
      steer = 0.3;
    } else if (obs.rinkTarget) {
      const dx = obs.rinkTarget.x - obs.x;
      const dz = obs.rinkTarget.z - obs.z;
      const desiredHeading = Math.atan2(dx, -dz);
      const err = wrapAngleRad(desiredHeading - obs.heading);
      steer = clamp(err * 1.6, -1, 1);

      if (obs.rinkTarget.kind === 'launch_arc' && obs.rinkTarget.distance < 3.0 && obs.grounded) {
        this.slideHoldFrames = 0;
        jumpPressed = true;
      } else if (this.slideHoldFrames > 0) {
        this.slideHoldFrames -= 1;
        powerslideHeld = true;
        if (Math.abs(steer) < 0.3) steer = 0.55;
      } else if (
        this.id === 'pro_speedrunner' &&
        obs.grounded &&
        !obs.powersliding &&
        !obs.finaleActive &&
        !obs.inSpotlight &&
        obs.rinkTarget.distance > 11 &&
        Math.abs(obs.x) < hw - 5.5 &&
        Math.abs(obs.z) < hl - 5.5 &&
        this.rng.chance(0.025)
      ) {
        this.slideHoldFrames = 44;
        powerslideHeld = true;
        if (Math.abs(steer) < 0.3) steer = 0.55;
      }
    }

    // Avoid hugging rink walls
    if (Math.abs(obs.x) > hw - 4 || Math.abs(obs.z) > hl - 4) {
      const centerHeading = Math.atan2(-obs.x, obs.z);
      steer = clamp(wrapAngleRad(centerHeading - obs.heading) * 2.0, -1, 1);
    }

    // Periodic jump tricks for figure flair (don't interrupt an active powerslide)
    if (
      obs.grounded &&
      !obs.finaleActive &&
      !powerslideHeld &&
      this.params.maxSpinDeg >= 360 &&
      this.rng.chance(this.id === 'pro_speedrunner' ? 0.015 : 0.012)
    ) {
      jumpPressed = true;
    }

    if (obs.grounded) {
      this.airTargetSpinDeg = 0;
    } else if (this.params.maxSpinDeg >= 180) {
      if (this.airTargetSpinDeg === 0) {
        // Compute physically reachable spin from launch vy (avoids suicidal over-rotation!)
        this.airTargetSpinDeg =
          this.id === 'pro_speedrunner' && obs.vy > 12.6
            ? 540
            : 360;
      }
      // Account for angular damping coast cleanly; explicitly clear spotlight latch airborne
      const stopMargin = this.id === 'pro_speedrunner' ? 38 : 34;
      const minY = this.airTargetSpinDeg >= 540 ? 0.35 : 0.65;
      if (obs.airSpinDeg < this.airTargetSpinDeg - stopMargin && (obs.vy > -1.2 || obs.y > minY)) {
        spinDir = 1;
      } else {
        spinDir = 0;
      }
    }

    if (this.params.steerNoise > 0) {
      steer = clamp(
        steer + this.rng.range(-this.params.steerNoise, this.params.steerNoise),
        -1,
        1,
      );
    }

    const onBeat = obs.beatDeltaSec < 0.09;
    if (onBeat && !this.lastBeatSign && obs.grounded) {
      if (this.rng.chance(this.params.beatAccuracy)) pushTap = true;
    }
    this.lastBeatSign = onBeat;

    return {
      steer,
      pushTap,
      jumpPressed,
      jumpHeld: !obs.grounded,
      powerslideHeld,
      duckHeld: false,
      spinDir,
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
