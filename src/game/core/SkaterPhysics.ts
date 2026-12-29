import type { TuningConfig } from './TuningConfig';
import {
  DUCK_COLLIDER_HEIGHT,
  NORMAL_COLLIDER_HEIGHT,
  type InputFrame,
  type SkaterState,
  type TrickEvent,
} from './types';

export const CURB_MARGIN_M = 0.95;

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

/**
 * Wraps angle difference into [-180, 180] degrees.
 */
export function normalizeAngleDeg(deg: number): number {
  let a = ((deg + 180) % 360 + 360) % 360 - 180;
  if (a === -180) a = 180;
  return a;
}

/**
 * Shortest angular distance (in degrees) from either forward (0°) or fakie (180°).
 */
export function landingAlignmentErrorDeg(spinDeg: number): number {
  const fwd = Math.abs(normalizeAngleDeg(spinDeg));
  const fakie = Math.abs(normalizeAngleDeg(spinDeg - 180));
  return Math.min(fwd, fakie);
}

export function createInitialSkaterState(mode: 'spline' | 'rink', baseSpeed: number): SkaterState {
  return {
    mode,
    s: 0,
    lateral: 0,
    lateralVel: 0,
    x: 0,
    z: mode === 'rink' ? 6 : 0,
    heading: 0,
    y: 0,
    vy: 0,
    speed: mode === 'spline' ? baseSpeed : baseSpeed * 0.45,
    forwardVelX: 0,
    forwardVelZ: mode === 'rink' ? -baseSpeed * 0.45 : 0,
    leanAngle: 0,
    pose: 'stride',
    grounded: true,
    colliderHeight: NORMAL_COLLIDER_HEIGHT,
    coyoteTimer: 0,
    jumpBufferTimer: 0,
    airSpinRad: 0,
    totalAirSpinDeg: 0,
    spinVelRad: 0,
    spinRpm: 0,
    powersliding: false,
    powerslideDir: 0,
    slideCharge: 0,
    snapBoostTimer: 0,
    ducking: false,
    stridePhase: 0,
    strideSide: 1,
    lastPushCooldown: 0,
    wipeoutTimer: 0,
    invulnTimer: 0,
    hitstopTimer: 0,
    score: 0,
    combo: 1,
    comboTimer: 0,
    maxCombo: 1,
    flowMeter: 0,
    flowActive: false,
    flowTimer: 0,
    flowTimeTotal: 0,
    distanceM: 0,
    maxSpeed: baseSpeed,
    powerslideCount: 0,
    snapBoostCount: 0,
    cleanJumpCount: 0,
    perfectPushCount: 0,
    nearMissCount: 0,
    wipeoutCount: 0,
    maxSingleSpinDeg: 0,
    elapsedSec: 0,
  };
}

export interface PhysicsStepContext {
  dt: number;
  tuning: TuningConfig['physics'];
  /** Track curvature at skater's current `s` (spline modes only). */
  curvature?: number;
  /** Road slope in radians (negative = downhill). */
  slopeRad?: number;
  /** Half-width of road (spline modes) for edge clamping. */
  trackHalfWidth?: number;
  /** Downhill extra gravity acceleration factor. */
  gravityBoost?: number;
  /** Drag applied when scraping outer guardrail. */
  guardrailDrag?: number;
  /** Rink half bounds (rink mode only). */
  rinkHalfWidth?: number;
  rinkHalfLength?: number;
  /** Beat delta in seconds (0 = perfect on-beat) if rhythm mode is active. */
  beatDeltaSec?: number;
  beatWindowSec?: number;
  /** Whether skater is inside a figure spotlight ring. */
  inSpotlight?: boolean;
  /** Base cruising speed target override (e.g., Cardio wave escalation). */
  targetCruiseSpeed?: number;
}

export interface PhysicsStepOutput {
  events: TrickEvent[];
  scrapedGuardrail: boolean;
  hitRinkWall: boolean;
  startedPowerslide: boolean;
  releasedSnapBoost: boolean;
}

function addScore(state: SkaterState, basePoints: number): number {
  const flowMul = state.flowActive ? 2 : 1;
  const gained = Math.round(basePoints * state.combo * flowMul);
  state.score += gained;
  return gained;
}

function applyDragWithFloor(speed: number, decel: number, dt: number, floor: number): number {
  if (speed <= floor) return speed;
  return Math.max(floor, speed - decel * dt);
}

export function awardComboAndFlow(
  state: SkaterState,
  tuning: TuningConfig['physics'],
  basePoints: number,
  flowGain: number,
  bumpCombo: boolean,
  events: TrickEvent[],
): number {
  if (bumpCombo) {
    state.combo = Math.min(20, state.combo + 1);
    if (state.combo > state.maxCombo) state.maxCombo = state.combo;
  }
  state.comboTimer = tuning.comboDecaySec;
  const gained = addScore(state, basePoints);

  if (!state.flowActive && flowGain > 0) {
    state.flowMeter = clamp(state.flowMeter + flowGain * tuning.flowFillMultiplier, 0, 1);
    if (state.flowMeter >= 1) {
      state.flowActive = true;
      state.flowTimer = tuning.flowDurationSec;
      events.push({
        type: 'flow_enter',
        label: 'FLOW OVERDRIVE x2',
        points: 250,
        timestampSec: state.elapsedSec,
      });
      state.score += 250;
    }
  }
  return gained;
}

export function triggerWipeout(
  state: SkaterState,
  tuning: TuningConfig['physics'],
  label: string,
  events: TrickEvent[],
): void {
  state.wipeoutTimer = tuning.wipeoutDurationSec;
  state.wipeoutCount += 1;
  state.combo = 1;
  state.comboTimer = 0;
  state.coyoteTimer = 0;
  state.jumpBufferTimer = 0;
  state.powersliding = false;
  state.powerslideDir = 0;
  state.slideCharge = 0;
  state.ducking = false;
  state.airSpinRad = 0;
  state.totalAirSpinDeg = 0;
  state.spinVelRad = 0;
  state.speed = applyDragWithFloor(state.speed, state.speed * 0.45, 1, tuning.baseSpeed * 0.45);
  state.pose = 'wipeout';
  events.push({
    type: 'wipeout',
    label,
    points: 0,
    timestampSec: state.elapsedSec,
  });
}

export function launchFromRamp(
  state: SkaterState,
  tuning: TuningConfig['physics'],
  boostFactor: number,
  events: TrickEvent[],
): boolean {
  if (state.wipeoutTimer > 0) return false;
  state.grounded = false;
  state.vy = tuning.jumpVelocity * boostFactor;
  state.coyoteTimer = 0;
  state.jumpBufferTimer = 0;
  state.powersliding = false;
  state.powerslideDir = 0;
  state.slideCharge = 0;
  state.airSpinRad = 0;
  state.totalAirSpinDeg = 0;
  state.spinVelRad = 0;
  state.ducking = false;
  state.pose = 'jump';
  const pts = awardComboAndFlow(state, tuning, 130, 0.15, true, events);
  events.push({
    type: 'ramp_launch',
    label: 'KICKER AIR!',
    points: pts,
    timestampSec: state.elapsedSec,
  });
  return true;
}

/**
 * Pure 60 Hz deterministic physics step.
 * Shared verbatim by the browser game loop and Node.js headless AI playtester.
 */
export function stepSkaterPhysics(
  state: SkaterState,
  rawInput: InputFrame,
  ctx: PhysicsStepContext,
): PhysicsStepOutput {
  const { dt, tuning } = ctx;
  const events: TrickEvent[] = [];
  let scrapedGuardrail = false;
  let hitRinkWall = false;
  let startedPowerslide = false;
  let releasedSnapBoost = false;

  const steer = clamp(Number.isFinite(rawInput.steer) ? rawInput.steer : 0, -1, 1);

  state.elapsedSec += dt;
  if (state.invulnTimer > 0) state.invulnTimer = Math.max(0, state.invulnTimer - dt);
  if (state.hitstopTimer > 0) state.hitstopTimer = Math.max(0, state.hitstopTimer - dt);
  if (state.snapBoostTimer > 0) state.snapBoostTimer = Math.max(0, state.snapBoostTimer - dt);
  if (state.lastPushCooldown > 0) state.lastPushCooldown = Math.max(0, state.lastPushCooldown - dt);

  // Flow overdrive timer
  if (state.flowActive) {
    state.flowTimeTotal += dt;
    state.flowTimer -= dt;
    state.flowMeter = clamp(state.flowTimer / Math.max(0.1, tuning.flowDurationSec), 0, 1);
    if (state.flowTimer <= 0) {
      state.flowActive = false;
      state.flowTimer = 0;
      state.flowMeter = 0;
      events.push({
        type: 'flow_exit',
        label: 'FLOW ENDED',
        points: 0,
        timestampSec: state.elapsedSec,
      });
    }
  }

  // Combo decay
  if (state.combo > 1) {
    state.comboTimer -= dt;
    if (state.comboTimer <= 0) {
      state.combo = 1;
      state.comboTimer = 0;
    }
  }

  // Wipeout recovery state: continue gravity, damp planar slide, ignore controls
  if (state.wipeoutTimer > 0) {
    state.wipeoutTimer = Math.max(0, state.wipeoutTimer - dt);
    state.coyoteTimer = 0;
    state.jumpBufferTimer = 0;
    state.pose = 'wipeout';
    state.colliderHeight = NORMAL_COLLIDER_HEIGHT;
    state.leanAngle *= 0.85;

    if (!state.grounded) {
      state.y += state.vy * dt;
      state.vy -= tuning.gravity * dt;
      if (state.y <= 0) {
        state.y = 0;
        state.vy = 0;
        state.grounded = true;
      }
    }

    if (state.mode === 'spline') {
      const bound = Math.max(0, (ctx.trackHalfWidth ?? 5.5) - CURB_MARGIN_M);
      const dist = state.speed * dt;
      state.s += dist;
      state.distanceM += dist;
      state.lateralVel *= Math.max(0, 1 - 6 * dt);
      state.lateral = clamp(state.lateral + state.lateralVel * dt, -bound, bound);
    } else {
      state.speed = applyDragWithFloor(state.speed, state.speed * 2.5, dt, 4.0);
      state.forwardVelX = Math.sin(state.heading) * state.speed;
      state.forwardVelZ = -Math.cos(state.heading) * state.speed;
      const dist = state.speed * dt;
      state.x += state.forwardVelX * dt;
      state.z += state.forwardVelZ * dt;
      state.distanceM += dist;
      const hw = Math.max(0, (ctx.rinkHalfWidth ?? 24) - 1.05);
      const hl = Math.max(0, (ctx.rinkHalfLength ?? 17) - 1.05);
      state.x = clamp(state.x, -hw, hw);
      state.z = clamp(state.z, -hl, hl);
    }
    return { events, scrapedGuardrail, hitRinkWall, startedPowerslide, releasedSnapBoost };
  }

  // Coyote time & jump buffer timers (active play only)
  if (state.grounded) {
    state.coyoteTimer = tuning.coyoteTimeSec;
  } else {
    state.coyoteTimer = Math.max(0, state.coyoteTimer - dt);
  }
  if (rawInput.jumpPressed) {
    state.jumpBufferTimer = tuning.jumpBufferSec;
  } else {
    state.jumpBufferTimer = Math.max(0, state.jumpBufferTimer - dt);
  }

  // Jump execution (honors both coyote time and jump buffer)
  if (state.jumpBufferTimer > 0 && state.coyoteTimer > 0) {
    // Releasing a charged powerslide via jump keeps a mini boost feel
    if (state.powersliding && state.slideCharge >= tuning.snapBoostMinCharge) {
      state.speed = Math.min(tuning.maxSpeed + 6, state.speed + tuning.snapBoostImpulse * 0.65);
      state.snapBoostCount += 1;
      state.snapBoostTimer = 0.45;
      releasedSnapBoost = true;
      const pts = awardComboAndFlow(state, tuning, 180, 0.16, true, events);
      events.push({
        type: 'snap_boost',
        label: 'SNAP JUMP!',
        points: pts,
        timestampSec: state.elapsedSec,
        magnitude: state.slideCharge,
      });
    }
    state.grounded = false;
    state.vy = tuning.jumpVelocity;
    state.coyoteTimer = 0;
    state.jumpBufferTimer = 0;
    state.powersliding = false;
    state.powerslideDir = 0;
    state.slideCharge = 0;
    state.ducking = false;
    state.pose = 'jump';
    events.push({
      type: 'jump',
      label: 'OLLIE',
      points: 0,
      timestampSec: state.elapsedSec,
    });
  }

  // Powerslide vs. Duck logic (grounded only)
  // Explicit duckHeld always takes priority so holding duck under laser bars stays safe.
  // Once powersliding, keep sliding across brief neutral steer transitions until released.
  const canStartSlide = Math.abs(steer) > 0.16;
  const wantPowerslide =
    state.grounded &&
    !rawInput.duckHeld &&
    rawInput.powerslideHeld &&
    (state.powersliding || canStartSlide);
  const wantDuck =
    state.grounded &&
    !wantPowerslide &&
    (rawInput.duckHeld || (rawInput.powerslideHeld && !canStartSlide));

  if (wantPowerslide) {
    if (!state.powersliding) {
      state.powersliding = true;
      state.powerslideDir = steer >= 0 ? 1 : -1;
      state.powerslideCount += 1;
      startedPowerslide = true;
      events.push({
        type: 'powerslide_start',
        label: 'POWERSLIDE',
        points: 0,
        timestampSec: state.elapsedSec,
      });
    } else if (Math.abs(steer) > 0.25) {
      state.powerslideDir = steer >= 0 ? 1 : -1;
    }
    state.ducking = false;
    state.slideCharge = clamp(state.slideCharge + dt / tuning.powerslideChargeSec, 0, 1);
    state.speed = applyDragWithFloor(
      state.speed,
      tuning.powerslideDecel,
      dt,
      tuning.baseSpeed * 0.64,
    );
  } else {
    if (state.powersliding) {
      // Release Snap Boost clearly ABOVE cruise speed for an unmistakable payoff
      if (state.slideCharge >= tuning.snapBoostMinCharge) {
        const chargeBonus = 0.8 + 0.45 * state.slideCharge;
        const boostTarget = Math.min(
          tuning.maxSpeed + 8,
          Math.max(tuning.baseSpeed * 1.38, state.speed + tuning.snapBoostImpulse * chargeBonus),
        );
        state.speed = boostTarget;
        state.snapBoostCount += 1;
        state.snapBoostTimer = 1.15;
        releasedSnapBoost = true;
        const pts = awardComboAndFlow(
          state,
          tuning,
          Math.round(160 * chargeBonus),
          0.18,
          true,
          events,
        );
        events.push({
          type: 'snap_boost',
          label: state.slideCharge >= 0.96 ? 'MAX SNAP BOOST!' : 'SNAP BOOST!',
          points: pts,
          timestampSec: state.elapsedSec,
          magnitude: state.slideCharge,
        });
      }
      state.powersliding = false;
      state.powerslideDir = 0;
      state.slideCharge = 0;
    }
    state.ducking = wantDuck;
  }

  state.colliderHeight = state.ducking ? DUCK_COLLIDER_HEIGHT : NORMAL_COLLIDER_HEIGHT;

  // Rhythm Double-Push stride & Spotlight spin boost
  if (rawInput.pushTap && state.grounded && state.lastPushCooldown <= 0) {
    state.lastPushCooldown = 0.22;
    state.strideSide = state.strideSide === 1 ? -1 : 1;
    state.stridePhase += Math.PI;
    if (ctx.inSpotlight && rawInput.spinDir !== 0) {
      state.spinRpm = Math.min(360, state.spinRpm + 55);
      const pts = awardComboAndFlow(state, tuning, 85, 0.1, false, events);
      events.push({
        type: 'spotlight_spin',
        label: 'SPIN RPM +',
        points: pts,
        timestampSec: state.elapsedSec,
        magnitude: state.spinRpm,
      });
    } else if (ctx.beatDeltaSec !== undefined && ctx.beatWindowSec !== undefined) {
      if (Math.abs(ctx.beatDeltaSec) <= ctx.beatWindowSec) {
        state.perfectPushCount += 1;
        state.speed = Math.min(tuning.maxSpeed + 4, state.speed + tuning.pushSpeedBonus);
        const pts = awardComboAndFlow(state, tuning, 90, 0.1, true, events);
        events.push({
          type: 'perfect_push',
          label: 'PERFECT PUSH',
          points: pts,
          timestampSec: state.elapsedSec,
        });
      } else {
        state.speed = Math.min(tuning.maxSpeed, state.speed + tuning.pushSpeedBonus * 0.4);
        const pts = addScore(state, 20);
        events.push({
          type: 'good_push',
          label: 'PUSH',
          points: pts,
          timestampSec: state.elapsedSec,
        });
      }
    } else {
      state.speed = Math.min(tuning.maxSpeed, state.speed + tuning.pushSpeedBonus * 0.65);
      addScore(state, 25);
    }
  }

  // Forward acceleration / cruise / downhill gravity
  const targetSpeed = ctx.targetCruiseSpeed ?? tuning.baseSpeed;
  const slopeRad = ctx.slopeRad ?? 0;
  const isDownhill = slopeRad < -0.02;
  const dragScale = state.ducking ? tuning.duckDragMultiplier : 1.0;

  if (!state.powersliding) {
    if (isDownhill && ctx.gravityBoost !== undefined) {
      const slopeAccel = Math.sin(-slopeRad) * ctx.gravityBoost * 4.2;
      const aeroDrag = (state.speed / tuning.maxSpeed) * 5.2 * dragScale;
      state.speed += (slopeAccel - aeroDrag) * dt;
      if (state.speed < targetSpeed * 0.85) {
        state.speed += (targetSpeed * 0.85 - state.speed) * Math.min(1, dt * 1.8);
      }
    } else if (state.speed < targetSpeed) {
      state.speed += Math.min(targetSpeed - state.speed, 8.5 * dt);
    } else if (state.snapBoostTimer <= 0) {
      // Gently bleed excess speed above cruise target back down
      const bleed = (state.speed - targetSpeed) * (state.ducking ? 0.5 : 1.15) * dt;
      state.speed = Math.max(targetSpeed, state.speed - bleed);
    }
  }
  const hardSpeedCap = tuning.maxSpeed + 8;
  state.speed = clamp(state.speed, 3.0, hardSpeedCap);
  if (state.speed > state.maxSpeed) state.maxSpeed = state.speed;

  // Vertical motion & air spin
  if (!state.grounded) {
    state.y += state.vy * dt;
    state.vy -= tuning.gravity * dt;

    if (rawInput.spinDir !== 0) {
      state.spinVelRad = rawInput.spinDir * tuning.spinRateRad;
    } else {
      state.spinVelRad *= Math.max(0, 1 - 9 * dt);
    }
    const deltaRad = state.spinVelRad * dt;
    state.airSpinRad += deltaRad;
    state.totalAirSpinDeg += Math.abs((deltaRad * 180) / Math.PI);

    if (state.y <= 0) {
      state.y = 0;
      state.vy = 0;
      state.grounded = true;
      const netSpinDegAbs = Math.abs((state.airSpinRad * 180) / Math.PI);
      const errDeg = landingAlignmentErrorDeg((state.airSpinRad * 180) / Math.PI);

      if (netSpinDegAbs >= 55 || state.totalAirSpinDeg >= 55) {
        if (errDeg <= tuning.landingToleranceDeg) {
          // Credit net completed rotation so oscillating +360/-360 cannot farm Double Axels
          if (netSpinDegAbs >= 120) {
            const halfTurns = Math.round(netSpinDegAbs / 180);
            const snappedDeg = Math.max(180, halfTurns * 180);
            state.cleanJumpCount += 1;
            if (snappedDeg > state.maxSingleSpinDeg) state.maxSingleSpinDeg = snappedDeg;
            const label =
              snappedDeg >= 1080
                ? 'TRIPLE AXEL!'
                : snappedDeg >= 720
                  ? 'DOUBLE AXEL!'
                  : snappedDeg >= 540
                    ? '540° SALCHOW!'
                    : snappedDeg >= 360
                      ? '360° AXEL!'
                      : '180° POP!';
            const basePts = 120 + snappedDeg * 1.1;
            const pts = awardComboAndFlow(
              state,
              tuning,
              basePts,
              Math.min(0.35, 0.08 + snappedDeg / 2600),
              true,
              events,
            );
            events.push({
              type: 'clean_land',
              label,
              points: pts,
              timestampSec: state.elapsedSec,
              magnitude: snappedDeg,
            });
          } else {
            state.cleanJumpCount += 1;
            events.push({
              type: 'clean_land',
              label: 'CLEAN STOMP',
              points: addScore(state, 35),
              timestampSec: state.elapsedSec,
              magnitude: 0,
            });
          }
        } else {
          triggerWipeout(state, tuning, 'OVER-ROTATED!', events);
        }
      } else {
        state.cleanJumpCount += 1;
        events.push({
          type: 'clean_land',
          label: 'CLEAN STOMP',
          points: addScore(state, 35),
          timestampSec: state.elapsedSec,
          magnitude: 0,
        });
      }

      state.airSpinRad = 0;
      state.totalAirSpinDeg = 0;
      state.spinVelRad = 0;
    }
  }

  // Planar movement
  if (state.mode === 'spline') {
    const curvature = ctx.curvature ?? 0;
    const halfW = ctx.trackHalfWidth ?? 5.5;
    const gripMul = state.powersliding ? 1.55 : state.grounded ? 1.0 : 0.62;
    const targetLatVel = steer * tuning.lateralMaxSpeed * (state.powersliding ? 1.18 : 1.0);
    const latDelta = targetLatVel - state.lateralVel;
    state.lateralVel += clamp(
      latDelta,
      -tuning.carveAccel * gripMul * dt,
      tuning.carveAccel * gripMul * dt,
    );

    if (Math.abs(steer) < 0.05) {
      state.lateralVel *= Math.max(0, 1 - tuning.lateralDamping * dt);
    }

    // Centrifugal outward push on curved spline sections (positive curvature curves right -> pushes left -X)
    const speedRatio = state.speed / tuning.baseSpeed;
    const centFactor = state.powersliding ? 0.34 : 1.0;
    const centAccel = -curvature * state.speed * speedRatio * tuning.centrifugalFactor * 22.0 * centFactor;
    state.lateralVel += centAccel * dt;

    // Slight forward slowdown during very high lateral angle
    const dist = state.speed * dt;
    state.s += dist;
    state.distanceM += dist;
    state.lateral += state.lateralVel * dt;

    const bound = Math.max(0, halfW - CURB_MARGIN_M);
    if (Math.abs(state.lateral) > bound) {
      state.lateral = Math.sign(state.lateral) * bound;
      state.lateralVel *= -0.25;
      scrapedGuardrail = true;
      const gDrag = ctx.guardrailDrag ?? 6.5;
      state.speed = applyDragWithFloor(
        state.speed,
        gDrag,
        dt,
        tuning.baseSpeed * 0.45,
      );
    }
  } else {
    // Open Cyber Rink movement (Figure & Freestyle Jam)
    const turnRate = state.powersliding ? 3.5 : 2.55;
    const spinExtra = state.grounded && rawInput.spinDir !== 0 && ctx.inSpotlight ? rawInput.spinDir * 5.2 : 0;
    state.heading += steer * turnRate * dt + spinExtra * dt;
    if (state.grounded && ctx.inSpotlight && rawInput.spinDir !== 0) {
      state.spinRpm = clamp(state.spinRpm + 95 * dt, 0, 360);
    } else {
      state.spinRpm = Math.max(0, state.spinRpm - 140 * dt);
    }

    const forwardX = Math.sin(state.heading);
    const forwardZ = -Math.cos(state.heading);
    // Target glide velocity blends momentum with new heading for silky carving edges
    const targetVx = forwardX * state.speed;
    const targetVz = forwardZ * state.speed;
    const edgeBlend = Math.min(1, dt * (state.powersliding ? 4.2 : 6.8));
    state.forwardVelX += (targetVx - state.forwardVelX) * edgeBlend;
    state.forwardVelZ += (targetVz - state.forwardVelZ) * edgeBlend;

    state.x += state.forwardVelX * dt;
    state.z += state.forwardVelZ * dt;
    state.distanceM += Math.hypot(state.forwardVelX, state.forwardVelZ) * dt;

    const hw = Math.max(0, (ctx.rinkHalfWidth ?? 24) - 1.05);
    const hl = Math.max(0, (ctx.rinkHalfLength ?? 17) - 1.05);
    if (Math.abs(state.x) > hw) {
      state.x = Math.sign(state.x) * hw;
      state.forwardVelX *= -0.55;
      hitRinkWall = true;
    }
    if (Math.abs(state.z) > hl) {
      state.z = Math.sign(state.z) * hl;
      state.forwardVelZ *= -0.55;
      hitRinkWall = true;
    }
    if (hitRinkWall) {
      state.speed = applyDragWithFloor(state.speed, state.speed * 0.35, 1, 5.0);
      if (Math.hypot(state.forwardVelX, state.forwardVelZ) > 1e-4) {
        state.heading = Math.atan2(state.forwardVelX, -state.forwardVelZ);
      }
    }
  }

  // Smooth lean & stride phase for rendering
  const targetLean = state.powersliding
    ? -state.powerslideDir * 0.62
    : clamp(-steer * 0.42, -0.45, 0.45);
  state.leanAngle += (targetLean - state.leanAngle) * Math.min(1, dt * 12);
  if (state.grounded && !state.powersliding && !state.ducking) {
    state.stridePhase += dt * (2.6 + state.speed * 0.16);
  }

  // Determine visual pose state
  if (!state.grounded) {
    state.pose = Math.abs(state.airSpinRad) > 0.35 || rawInput.spinDir !== 0 ? 'spin' : 'jump';
  } else if (state.powersliding) {
    state.pose = 'powerslide';
  } else if (state.ducking) {
    state.pose = 'duck';
  } else if (Math.abs(steer) > 0.25) {
    state.pose = 'carve';
  } else {
    state.pose = 'stride';
  }

  return { events, scrapedGuardrail, hitRinkWall, startedPowerslide, releasedSnapBoost };
}
