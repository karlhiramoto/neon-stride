export interface TuningConfig {
  version: string;
  physics: {
    baseSpeed: number; // m/s baseline cruising speed
    maxSpeed: number; // m/s top speed cap
    carveAccel: number; // m/s² lateral carve responsiveness
    lateralMaxSpeed: number; // m/s lateral speed cap
    lateralDamping: number; // decay when not steering
    jumpVelocity: number; // m/s vertical impulse
    gravity: number; // m/s²
    coyoteTimeSec: number; // grace window after leaving ledge/ramp
    jumpBufferSec: number; // pre-land jump queue window
    spinRateRad: number; // rad/s air/rink spin speed
    landingToleranceDeg: number; // max heading error for clean stomp
    powerslideDecel: number; // m/s² rapid speed scrub
    powerslideChargeSec: number; // seconds to reach 100% Snap Boost charge
    snapBoostMinCharge: number; // min charge (0..1) to fire Snap Boost
    snapBoostImpulse: number; // m/s forward burst on release
    nearMissRadius: number; // meters for Close Call trigger
    comboDecaySec: number; // seconds before combo expires
    flowFillMultiplier: number; // scales Flow Meter gain
    flowDurationSec: number; // seconds Flow Overdrive remains active
    centrifugalFactor: number; // lateral outward pull on sharp curves
    wipeoutDurationSec: number; // tumble stun duration
    pushSpeedBonus: number; // speed gained on perfect push
    duckDragMultiplier: number; // aerodynamic drag multiplier while tucked
  };
  cardio: {
    durationSec: number; // 90s interval sprint
    shields: number; // energy shields
    beatWindowSec: number; // ±s rhythm double-push tolerance
    obstacleDensity: number; // spawns per 100m
    hairpinFrequency: number; // bend oscillation multiplier
    trackWidth: number; // meters
    invulnAfterHitSec: number; // grace period after losing a shield
  };
  figure: {
    durationSec: number; // 72s routine
    rinkHalfWidth: number; // half width along X (48m total -> 24)
    rinkHalfLength: number; // half length along Z (34m total -> 17)
    ribbonWidth: number; // forgiveness radius on flow ribbons
    spinZoneRadius: number; // spotlight spin ring radius
    finaleZoneRadius: number; // golden finale target radius
    fallPenaltyTech: number; // judge deduction per wipeout
    perfectWindowSec: number; // ±s exact beat window
    greatWindowSec: number; // ±s great beat window
    goodWindowSec: number; // ±s good beat window
    noteLookaheadSec: number; // seconds ahead notes appear on highway
    misstepStylePenalty: number; // off-beat spam penalty to style score
  };
  downhill: {
    courseLengthM: number; // 2600m mountain descent
    gravityBoost: number; // extra downhill acceleration factor
    curveSharpness: number; // scales hairpin curvature
    slalomTimeBonusSec: number; // time shaved per slalom gate
    guardrailDrag: number; // slowdown when scraping outer barrier
    trackWidth: number; // meters
  };
}

export type PartialTuningConfig = {
  version?: string;
  physics?: Partial<TuningConfig['physics']>;
  cardio?: Partial<TuningConfig['cardio']>;
  figure?: Partial<TuningConfig['figure']>;
  downhill?: Partial<TuningConfig['downhill']>;
};

export const DEFAULT_TUNING: TuningConfig = {
  version: '1.2.0',
  physics: {
    baseSpeed: 21.0,
    maxSpeed: 38.0,
    carveAccel: 36.0,
    lateralMaxSpeed: 10.5,
    lateralDamping: 8.5,
    jumpVelocity: 10.4,
    gravity: 26.5,
    coyoteTimeSec: 0.11,
    jumpBufferSec: 0.12,
    spinRateRad: 8.6,
    landingToleranceDeg: 38,
    powerslideDecel: 5.4,
    powerslideChargeSec: 0.78,
    snapBoostMinCharge: 0.55,
    snapBoostImpulse: 14.0,
    nearMissRadius: 1.55,
    comboDecaySec: 4.5,
    flowFillMultiplier: 0.45,
    flowDurationSec: 7.5,
    centrifugalFactor: 0.55,
    wipeoutDurationSec: 0.85,
    pushSpeedBonus: 2.2,
    duckDragMultiplier: 0.55,
  },
  cardio: {
    durationSec: 90,
    shields: 3,
    beatWindowSec: 0.15,
    obstacleDensity: 2.35,
    hairpinFrequency: 1.0,
    trackWidth: 11.0,
    invulnAfterHitSec: 1.15,
  },
  figure: {
    durationSec: 72,
    rinkHalfWidth: 24,
    rinkHalfLength: 17,
    ribbonWidth: 2.1,
    spinZoneRadius: 4.2,
    finaleZoneRadius: 5.5,
    fallPenaltyTech: 0.75,
    perfectWindowSec: 0.068,
    greatWindowSec: 0.138,
    goodWindowSec: 0.215,
    noteLookaheadSec: 2.35,
    misstepStylePenalty: 0.12,
  },
  downhill: {
    courseLengthM: 2600,
    gravityBoost: 5.0,
    curveSharpness: 1.0,
    slalomTimeBonusSec: 0.4,
    guardrailDrag: 9.0,
    trackWidth: 10.4,
  },
};

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return Boolean(v) && typeof v === 'object' && !Array.isArray(v);
}

function mergeDefined<T extends Record<string, number>>(
  base: T,
  patch: Partial<T> | undefined,
): T {
  const out = { ...base };
  if (!patch || !isPlainObject(patch)) return out;
  for (const key of Object.keys(base) as Array<keyof T>) {
    if (Object.hasOwn(patch, key)) {
      const val = patch[key];
      if (val !== undefined) {
        out[key] = val as T[keyof T];
      }
    }
  }
  return out;
}

export function mergeTuning(
  base: TuningConfig,
  override: PartialTuningConfig | null | undefined,
): TuningConfig {
  if (!override || !isPlainObject(override)) {
    return structuredClone(base);
  }
  return {
    version: typeof override.version === 'string' ? override.version : base.version,
    physics: mergeDefined(base.physics, override.physics),
    cardio: mergeDefined(base.cardio, override.cardio),
    figure: mergeDefined(base.figure, override.figure),
    downhill: mergeDefined(base.downhill, override.downhill),
  };
}

export function validateTuning(cfg: TuningConfig): string[] {
  const errors: string[] = [];
  const positive = (name: string, val: number) => {
    if (!Number.isFinite(val) || val <= 0) {
      errors.push(`${name} must be finite and > 0 (got ${val})`);
    }
  };
  const minBound = (name: string, val: number, min: number) => {
    if (!Number.isFinite(val) || val < min) {
      errors.push(`${name} must be finite and >= ${min} (got ${val})`);
    }
  };
  const nonNeg = (name: string, val: number) => {
    if (!Number.isFinite(val) || val < 0) {
      errors.push(`${name} must be finite and >= 0 (got ${val})`);
    }
  };

  positive('physics.baseSpeed', cfg.physics.baseSpeed);
  positive('physics.maxSpeed', cfg.physics.maxSpeed);
  if (cfg.physics.maxSpeed < cfg.physics.baseSpeed) {
    errors.push('physics.maxSpeed must be >= physics.baseSpeed');
  }
  positive('physics.carveAccel', cfg.physics.carveAccel);
  positive('physics.lateralMaxSpeed', cfg.physics.lateralMaxSpeed);
  nonNeg('physics.lateralDamping', cfg.physics.lateralDamping);
  positive('physics.jumpVelocity', cfg.physics.jumpVelocity);
  positive('physics.gravity', cfg.physics.gravity);
  nonNeg('physics.coyoteTimeSec', cfg.physics.coyoteTimeSec);
  nonNeg('physics.jumpBufferSec', cfg.physics.jumpBufferSec);
  positive('physics.spinRateRad', cfg.physics.spinRateRad);
  minBound('physics.landingToleranceDeg', cfg.physics.landingToleranceDeg, 5);
  positive('physics.powerslideDecel', cfg.physics.powerslideDecel);
  positive('physics.powerslideChargeSec', cfg.physics.powerslideChargeSec);
  if (
    !Number.isFinite(cfg.physics.snapBoostMinCharge) ||
    cfg.physics.snapBoostMinCharge <= 0 ||
    cfg.physics.snapBoostMinCharge > 1
  ) {
    errors.push('physics.snapBoostMinCharge must be in (0, 1]');
  }
  nonNeg('physics.snapBoostImpulse', cfg.physics.snapBoostImpulse);
  positive('physics.nearMissRadius', cfg.physics.nearMissRadius);
  positive('physics.comboDecaySec', cfg.physics.comboDecaySec);
  positive('physics.flowFillMultiplier', cfg.physics.flowFillMultiplier);
  positive('physics.flowDurationSec', cfg.physics.flowDurationSec);
  nonNeg('physics.centrifugalFactor', cfg.physics.centrifugalFactor);
  nonNeg('physics.wipeoutDurationSec', cfg.physics.wipeoutDurationSec);
  nonNeg('physics.pushSpeedBonus', cfg.physics.pushSpeedBonus);
  positive('physics.duckDragMultiplier', cfg.physics.duckDragMultiplier);

  positive('cardio.durationSec', cfg.cardio.durationSec);
  if (!Number.isInteger(cfg.cardio.shields) || cfg.cardio.shields < 1) {
    errors.push('cardio.shields must be an integer >= 1');
  }
  positive('cardio.beatWindowSec', cfg.cardio.beatWindowSec);
  positive('cardio.obstacleDensity', cfg.cardio.obstacleDensity);
  nonNeg('cardio.hairpinFrequency', cfg.cardio.hairpinFrequency);
  minBound('cardio.trackWidth', cfg.cardio.trackWidth, 2.5);
  nonNeg('cardio.invulnAfterHitSec', cfg.cardio.invulnAfterHitSec);

  positive('figure.durationSec', cfg.figure.durationSec);
  minBound('figure.rinkHalfWidth', cfg.figure.rinkHalfWidth, 4.0);
  minBound('figure.rinkHalfLength', cfg.figure.rinkHalfLength, 4.0);
  positive('figure.ribbonWidth', cfg.figure.ribbonWidth);
  positive('figure.spinZoneRadius', cfg.figure.spinZoneRadius);
  positive('figure.finaleZoneRadius', cfg.figure.finaleZoneRadius);
  nonNeg('figure.fallPenaltyTech', cfg.figure.fallPenaltyTech);
  positive('figure.perfectWindowSec', cfg.figure.perfectWindowSec);
  positive('figure.greatWindowSec', cfg.figure.greatWindowSec);
  positive('figure.goodWindowSec', cfg.figure.goodWindowSec);
  if (cfg.figure.greatWindowSec < cfg.figure.perfectWindowSec) {
    errors.push('figure.greatWindowSec must be >= figure.perfectWindowSec');
  }
  if (cfg.figure.goodWindowSec < cfg.figure.greatWindowSec) {
    errors.push('figure.goodWindowSec must be >= figure.greatWindowSec');
  }
  minBound('figure.noteLookaheadSec', cfg.figure.noteLookaheadSec, 0.4);
  nonNeg('figure.misstepStylePenalty', cfg.figure.misstepStylePenalty);

  minBound('downhill.courseLengthM', cfg.downhill.courseLengthM, 100);
  nonNeg('downhill.gravityBoost', cfg.downhill.gravityBoost);
  nonNeg('downhill.curveSharpness', cfg.downhill.curveSharpness);
  nonNeg('downhill.slalomTimeBonusSec', cfg.downhill.slalomTimeBonusSec);
  nonNeg('downhill.guardrailDrag', cfg.downhill.guardrailDrag);
  minBound('downhill.trackWidth', cfg.downhill.trackWidth, 2.5);

  return errors;
}

const TOP_LEVEL_KEYS = new Set(['version', 'physics', 'cardio', 'figure', 'downhill']);

function sanitizeNumericSection<T extends Record<string, number>>(
  raw: unknown,
  template: T,
): Partial<T> | null {
  if (!isPlainObject(raw)) return null;
  const clean: Partial<T> = {};
  for (const key of Object.keys(raw)) {
    if (key === '__proto__' || key === 'constructor' || key === 'prototype') {
      return null;
    }
    if (!Object.hasOwn(template, key)) {
      return null;
    }
    const val = raw[key];
    if (typeof val !== 'number' || !Number.isFinite(val)) {
      return null;
    }
    clean[key as keyof T] = val as T[keyof T];
  }
  return clean;
}

/**
 * Decodes and strictly sanitizes an optional base64url-encoded JSON
 * PartialTuningConfig from `?variant=`. Rejects unknown keys, prototype keys,
 * non-object sections, non-string versions, and out-of-bounds numbers.
 */
export function decodeVariantParam(b64url: string | null): PartialTuningConfig | null {
  if (!b64url || b64url.length > 4096) return null;
  try {
    const b64 = b64url.replace(/-/g, '+').replace(/_/g, '/');
    const pad = b64.length % 4 === 0 ? '' : '='.repeat(4 - (b64.length % 4));
    const json = atob(b64 + pad);
    const parsed: unknown = JSON.parse(json);
    if (!isPlainObject(parsed)) return null;

    for (const key of Object.keys(parsed)) {
      if (!TOP_LEVEL_KEYS.has(key)) return null;
    }

    const sanitized: PartialTuningConfig = {};
    if (Object.hasOwn(parsed, 'version')) {
      if (typeof parsed['version'] !== 'string' || parsed['version'].length > 32) {
        return null;
      }
      sanitized.version = parsed['version'];
    }
    if (Object.hasOwn(parsed, 'physics')) {
      const sec = sanitizeNumericSection(parsed['physics'], DEFAULT_TUNING.physics);
      if (!sec) return null;
      sanitized.physics = sec;
    }
    if (Object.hasOwn(parsed, 'cardio')) {
      const sec = sanitizeNumericSection(parsed['cardio'], DEFAULT_TUNING.cardio);
      if (!sec) return null;
      sanitized.cardio = sec;
    }
    if (Object.hasOwn(parsed, 'figure')) {
      const sec = sanitizeNumericSection(parsed['figure'], DEFAULT_TUNING.figure);
      if (!sec) return null;
      sanitized.figure = sec;
    }
    if (Object.hasOwn(parsed, 'downhill')) {
      const sec = sanitizeNumericSection(parsed['downhill'], DEFAULT_TUNING.downhill);
      if (!sec) return null;
      sanitized.downhill = sec;
    }

    const merged = mergeTuning(DEFAULT_TUNING, sanitized);
    if (validateTuning(merged).length > 0) return null;
    return sanitized;
  } catch {
    return null;
  }
}
