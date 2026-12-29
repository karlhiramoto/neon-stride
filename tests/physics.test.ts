import { describe, expect, it } from 'vitest';
import {
  DEFAULT_TUNING,
  decodeVariantParam,
  mergeTuning,
  validateTuning,
} from '../src/game/core/TuningConfig';
import {
  createInitialSkaterState,
  landingAlignmentErrorDeg,
  launchFromRamp,
  stepSkaterPhysics,
  triggerWipeout,
} from '../src/game/core/SkaterPhysics';
import {
  DUCK_COLLIDER_HEIGHT,
  EMPTY_INPUT,
  FIXED_DT,
  NORMAL_COLLIDER_HEIGHT,
  type TrickEvent,
} from '../src/game/core/types';

function encodeB64Url(obj: unknown): string {
  return btoa(JSON.stringify(obj))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}

describe('TuningConfig & variant sanitization', () => {
  it('validates DEFAULT_TUNING and rejects invalid bounds and undefined overwrites', () => {
    expect(validateTuning(DEFAULT_TUNING)).toEqual([]);
    const badSpeed = mergeTuning(DEFAULT_TUNING, { physics: { baseSpeed: 40, maxSpeed: 20 } });
    expect(validateTuning(badSpeed).length).toBeGreaterThan(0);

    const badWidth = mergeTuning(DEFAULT_TUNING, { cardio: { trackWidth: 1.0 } });
    expect(validateTuning(badWidth).length).toBeGreaterThan(0);

    const badRink = mergeTuning(DEFAULT_TUNING, { figure: { rinkHalfWidth: 2.0 } });
    expect(validateTuning(badRink).length).toBeGreaterThan(0);

    const safeUndef = mergeTuning(DEFAULT_TUNING, {
      physics: { baseSpeed: undefined },
    });
    expect(safeUndef.physics.baseSpeed).toBe(DEFAULT_TUNING.physics.baseSpeed);
  });

  it('rejects malformed, prototype-polluting, unknown-key, and non-object variant payloads', () => {
    expect(decodeVariantParam('not-valid-base64!!!')).toBeNull();
    expect(decodeVariantParam(encodeB64Url({ version: 123 }))).toBeNull();
    expect(decodeVariantParam(encodeB64Url({ physics: null }))).toBeNull();
    expect(decodeVariantParam(encodeB64Url({ physics: [1, 2] }))).toBeNull();
    expect(decodeVariantParam(encodeB64Url({ physics: { bogus: 1 } }))).toBeNull();
    expect(decodeVariantParam(encodeB64Url({ extra: { a: 1 } }))).toBeNull();
    expect(decodeVariantParam(encodeB64Url({ physics: { baseSpeed: 'fast' } }))).toBeNull();
    expect(decodeVariantParam('{"physics":{"__proto__":{"x":1}}}'.replace(/./g, (c) => c) ? btoa('{"physics":{"__proto__":{"x":1}}}').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '') : '')).toBeNull();

    const ok = decodeVariantParam(encodeB64Url({ physics: { snapBoostImpulse: 12 } }));
    expect(ok?.physics?.snapBoostImpulse).toBe(12);
  });
});

describe('SkaterPhysics', () => {
  it('awards perfect double-push bonuses only inside the beat window', () => {
    const onBeat = createInitialSkaterState('spline', DEFAULT_TUNING.physics.baseSpeed);
    const r1 = stepSkaterPhysics(
      onBeat,
      { ...EMPTY_INPUT, pushTap: true },
      {
        dt: FIXED_DT,
        tuning: DEFAULT_TUNING.physics,
        beatDeltaSec: 0.04,
        beatWindowSec: 0.15,
      },
    );
    expect(r1.events.some((e) => e.type === 'perfect_push')).toBe(true);
    expect(onBeat.perfectPushCount).toBe(1);
    expect(onBeat.combo).toBe(2);

    const offBeat = createInitialSkaterState('spline', DEFAULT_TUNING.physics.baseSpeed);
    const r2 = stepSkaterPhysics(
      offBeat,
      { ...EMPTY_INPUT, pushTap: true },
      {
        dt: FIXED_DT,
        tuning: DEFAULT_TUNING.physics,
        beatDeltaSec: 0.35,
        beatWindowSec: 0.15,
      },
    );
    expect(r2.events.some((e) => e.type === 'good_push')).toBe(true);
    expect(offBeat.perfectPushCount).toBe(0);
  });

  it('honors coyote time and jump buffer windows', () => {
    const s = createInitialSkaterState('spline', 22);
    // Simulate stepping off a lip while coyoteTimer is still active
    s.grounded = false;
    s.coyoteTimer = 0.05;
    s.vy = -1;
    stepSkaterPhysics(
      s,
      { ...EMPTY_INPUT, jumpPressed: true },
      { dt: FIXED_DT, tuning: DEFAULT_TUNING.physics },
    );
    expect(s.vy).toBeCloseTo(
      DEFAULT_TUNING.physics.jumpVelocity - DEFAULT_TUNING.physics.gravity * FIXED_DT,
      3,
    );

    // Simulate buffering a jump just before landing
    const s2 = createInitialSkaterState('spline', 22);
    s2.grounded = false;
    s2.y = 0.1;
    s2.vy = -12;
    s2.coyoteTimer = 0;
    stepSkaterPhysics(
      s2,
      { ...EMPTY_INPUT, jumpPressed: true },
      { dt: FIXED_DT, tuning: DEFAULT_TUNING.physics },
    );
    expect(s2.grounded).toBe(true);
    expect(s2.jumpBufferTimer).toBeGreaterThan(0);
    // Next frame fires the buffered jump automatically
    stepSkaterPhysics(s2, EMPTY_INPUT, { dt: FIXED_DT, tuning: DEFAULT_TUNING.physics });
    expect(s2.grounded).toBe(false);
  });

  it('credits clean 360 stomp, triggers wipeout on misaligned landing, and blocks +360/-360 spin exploit', () => {
    // Clean 360° Axel
    const s = createInitialSkaterState('spline', DEFAULT_TUNING.physics.baseSpeed);
    stepSkaterPhysics(
      s,
      { ...EMPTY_INPUT, jumpPressed: true },
      { dt: FIXED_DT, tuning: DEFAULT_TUNING.physics },
    );
    let landedClean = false;
    for (let i = 0; i < 80; i += 1) {
      const wantSpin = Math.abs(s.airSpinRad) < Math.PI * 1.96;
      const out = stepSkaterPhysics(
        s,
        { ...EMPTY_INPUT, spinDir: wantSpin ? 1 : 0 },
        { dt: FIXED_DT, tuning: DEFAULT_TUNING.physics },
      );
      if (out.events.some((e) => e.type === 'clean_land' && (e.magnitude ?? 0) >= 360)) {
        landedClean = true;
        break;
      }
    }
    expect(landedClean).toBe(true);
    expect(s.wipeoutCount).toBe(0);

    // Misaligned 90° landing triggers wipeout
    const bad = createInitialSkaterState('spline', 22);
    bad.grounded = false;
    bad.y = 0.05;
    bad.vy = -10;
    bad.airSpinRad = Math.PI * 0.5;
    bad.totalAirSpinDeg = 90;
    stepSkaterPhysics(bad, { ...EMPTY_INPUT, spinDir: 1 }, { dt: FIXED_DT, tuning: DEFAULT_TUNING.physics });
    expect(landingAlignmentErrorDeg(92)).toBeGreaterThan(80);
    expect(bad.wipeoutCount).toBe(1);

    // +200° then -200° reversal lands near 0° net -> must NOT award 360° Axel
    const exploit = createInitialSkaterState('spline', 22);
    stepSkaterPhysics(
      exploit,
      { ...EMPTY_INPUT, jumpPressed: true },
      { dt: FIXED_DT, tuning: DEFAULT_TUNING.physics },
    );
    let awardedHighSpin = false;
    for (let i = 0; i < 80; i += 1) {
      const dir = i < 20 ? 1 : i < 40 ? -1 : 0;
      const out = stepSkaterPhysics(
        exploit,
        { ...EMPTY_INPUT, spinDir: dir },
        { dt: FIXED_DT, tuning: DEFAULT_TUNING.physics },
      );
      if (out.events.some((e) => e.type === 'clean_land' && (e.magnitude ?? 0) >= 180)) {
        awardedHighSpin = true;
      }
      if (exploit.grounded) break;
    }
    expect(awardedHighSpin).toBe(false);
    expect(exploit.maxSingleSpinDeg).toBe(0);
  });

  it('applies gravity during mid-air wipeout and keeps rink velocity synced', () => {
    const events: TrickEvent[] = [];
    const s = createInitialSkaterState('rink', 16);
    launchFromRamp(s, DEFAULT_TUNING.physics, 1.0, events);
    s.y = 2.0;
    s.vy = -2.0;
    triggerWipeout(s, DEFAULT_TUNING.physics, 'TEST HIT', events);
    expect(s.coyoteTimer).toBe(0);
    expect(s.jumpBufferTimer).toBe(0);
    const prevY = s.y;
    stepSkaterPhysics(s, { ...EMPTY_INPUT, jumpPressed: true }, { dt: FIXED_DT, tuning: DEFAULT_TUNING.physics });
    expect(s.y).toBeLessThan(prevY);
    expect(s.jumpBufferTimer).toBe(0);
    expect(Number.isFinite(s.forwardVelX)).toBe(true);
    expect(Number.isFinite(s.forwardVelZ)).toBe(true);
  });

  it('charges powerslide across neutral steer hysteresis and honors explicit duck priority', () => {
    const s = createInitialSkaterState('spline', 26);
    const startSpeed = s.speed;
    let sawSlide = false;
    for (let i = 0; i < 55; i += 1) {
      // Brief neutral steer crossing at frame 20 must not drop powerslide
      const steer = i === 20 ? 0 : 0.9;
      const out = stepSkaterPhysics(
        s,
        { ...EMPTY_INPUT, steer, powerslideHeld: true },
        { dt: FIXED_DT, tuning: DEFAULT_TUNING.physics },
      );
      if (out.startedPowerslide) sawSlide = true;
    }
    expect(sawSlide).toBe(true);
    expect(s.powersliding).toBe(true);
    expect(s.powerslideCount).toBe(1);
    expect(s.slideCharge).toBeGreaterThanOrEqual(DEFAULT_TUNING.physics.snapBoostMinCharge);
    const preReleaseSpeed = s.speed;
    expect(preReleaseSpeed).toBeLessThan(startSpeed);

    const rel = stepSkaterPhysics(
      s,
      { ...EMPTY_INPUT, steer: 0.2, powerslideHeld: false },
      { dt: FIXED_DT, tuning: DEFAULT_TUNING.physics },
    );
    expect(rel.releasedSnapBoost).toBe(true);
    expect(s.snapBoostCount).toBe(1);
    expect(s.speed).toBeGreaterThan(preReleaseSpeed + 5);

    // Explicit duckHeld takes priority over powerslideHeld while steering
    stepSkaterPhysics(
      s,
      { ...EMPTY_INPUT, steer: 0.9, powerslideHeld: true, duckHeld: true },
      { dt: FIXED_DT, tuning: DEFAULT_TUNING.physics },
    );
    expect(s.ducking).toBe(true);
    expect(s.powersliding).toBe(false);
    expect(s.colliderHeight).toBe(DUCK_COLLIDER_HEIGHT);

    stepSkaterPhysics(s, EMPTY_INPUT, { dt: FIXED_DT, tuning: DEFAULT_TUNING.physics });
    expect(s.ducking).toBe(false);
    expect(s.colliderHeight).toBe(NORMAL_COLLIDER_HEIGHT);
  });

  it('handles NaN steering, non-accelerating speed floors, and rink wall damping', () => {
    const slow = createInitialSkaterState('spline', 5);
    stepSkaterPhysics(
      slow,
      { ...EMPTY_INPUT, steer: Number.NaN, powerslideHeld: true },
      { dt: FIXED_DT, tuning: DEFAULT_TUNING.physics },
    );
    expect(Number.isFinite(slow.lateral)).toBe(true);
    expect(slow.speed).toBeLessThanOrEqual(5.5);

    const rink = createInitialSkaterState('rink', 20);
    rink.x = 23.5;
    rink.forwardVelX = 20;
    rink.forwardVelZ = 0;
    const wall = stepSkaterPhysics(
      rink,
      EMPTY_INPUT,
      { dt: FIXED_DT, tuning: DEFAULT_TUNING.physics, rinkHalfWidth: 24, rinkHalfLength: 17 },
    );
    expect(wall.hitRinkWall).toBe(true);
    expect(rink.speed).toBeLessThan(20);
  });
});
