export interface TiltSampleInput {
  gamma: number; // left-right tilt (-90..90 deg)
  beta: number; // front-back tilt (-180..180 deg)
  screenAngle: number; // 0, 90, -90/270, 180
  neutralDeg: number; // calibrated resting angle
  sensitivity: number; // clamped to [0.6, 1.8]
  prevSmoothed: number; // previous filtered steer in [-1, 1]
}

export const TILT_DEADZONE_DEG = 3.5;
export const TILT_MAX_DEG = 28;
export const TILT_SMOOTH_ALPHA = 0.22;

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

export function normalizeScreenAngle(rawAngle: number): 0 | 90 | 180 | 270 {
  if (!Number.isFinite(rawAngle)) return 0;
  const norm = ((Math.round(rawAngle / 90) * 90) % 360 + 360) % 360;
  if (norm === 90) return 90;
  if (norm === 180) return 180;
  if (norm === 270) return 270;
  return 0;
}

export function extractAxisDeg(gamma: number, beta: number, screenAngle: number): number {
  const g = Number.isFinite(gamma) ? gamma : 0;
  const b = Number.isFinite(beta) ? beta : 0;
  const angle = normalizeScreenAngle(screenAngle);
  if (angle === 90) return b;
  if (angle === 270) return -b;
  if (angle === 180) return -g;
  return g;
}

/**
 * Pure screen-orientation-compensated tilt-to-carve mapping.
 * Compensates across 0° / 90° / -90° / 180° phone rotation angles so steering
 * stays intuitive when rotating between Portrait and Landscape mid-run.
 */
export function computeTiltSteer(input: TiltSampleInput): {
  rawAxisDeg: number;
  steer: number;
} {
  const safeGamma = Number.isFinite(input.gamma) ? input.gamma : 0;
  const safeBeta = Number.isFinite(input.beta) ? input.beta : 0;
  const safeNeutral = Number.isFinite(input.neutralDeg) ? input.neutralDeg : 0;
  const sens = clamp(Number.isFinite(input.sensitivity) ? input.sensitivity : 1.0, 0.6, 1.8);
  const rawAxisDeg = extractAxisDeg(safeGamma, safeBeta, input.screenAngle);
  const delta = rawAxisDeg - safeNeutral;

  let normalized = 0;
  if (Math.abs(delta) > TILT_DEADZONE_DEG) {
    const active = Math.sign(delta) * (Math.abs(delta) - TILT_DEADZONE_DEG);
    const span = Math.max(1, TILT_MAX_DEG - TILT_DEADZONE_DEG);
    normalized = clamp((active / span) * sens, -1, 1);
  }

  const prev = clamp(Number.isFinite(input.prevSmoothed) ? input.prevSmoothed : 0, -1, 1);
  const smoothed = prev + (normalized - prev) * TILT_SMOOTH_ALPHA;
  return {
    rawAxisDeg,
    steer: Math.abs(smoothed) < 0.004 ? 0 : clamp(smoothed, -1, 1),
  };
}

export interface TiltEnableResult {
  ok: boolean;
  reason?: 'unsupported' | 'denied' | 'cancelled';
}

interface IOSDeviceOrientationEventConstructor {
  requestPermission?: () => Promise<'granted' | 'denied'>;
}

/**
 * Browser DeviceOrientation controller with iOS 13+ permission handling,
 * 1-tap neutral calibration, and automatic screen-orientation compensation.
 */
export class TiltController {
  private active = false;
  private enableToken = 0;
  private neutralDeg = 0;
  private sensitivity = 1.0;
  private lastRawAxisDeg = 0;
  private lastGamma = 0;
  private lastBeta = 0;
  private smoothedSteer = 0;
  private readonly handleOrientation = (e: DeviceOrientationEvent): void => {
    if (e.gamma === null && e.beta === null) return;
    this.lastGamma = e.gamma !== null && Number.isFinite(e.gamma) ? e.gamma : 0;
    this.lastBeta = e.beta !== null && Number.isFinite(e.beta) ? e.beta : 0;
    this.updateSmoothed(this.getScreenAngle());
  };

  isSupported(): boolean {
    return typeof window !== 'undefined' && 'DeviceOrientationEvent' in window;
  }

  getScreenAngle(): number {
    const apiAngle = window.screen?.orientation?.angle;
    if (typeof apiAngle === 'number' && Number.isFinite(apiAngle)) return apiAngle;
    const legacy = (window as unknown as { orientation?: number }).orientation;
    return typeof legacy === 'number' && Number.isFinite(legacy) ? legacy : 0;
  }

  async enable(): Promise<TiltEnableResult> {
    if (!this.isSupported()) {
      return { ok: false, reason: 'unsupported' };
    }
    const token = ++this.enableToken;
    const ctor = window.DeviceOrientationEvent as unknown as IOSDeviceOrientationEventConstructor;
    if (typeof ctor.requestPermission === 'function') {
      try {
        const res = await ctor.requestPermission();
        if (token !== this.enableToken) {
          return { ok: false, reason: 'cancelled' };
        }
        if (res !== 'granted') {
          return { ok: false, reason: 'denied' };
        }
      } catch {
        if (token !== this.enableToken) {
          return { ok: false, reason: 'cancelled' };
        }
        return { ok: false, reason: 'denied' };
      }
    }
    if (token !== this.enableToken) {
      return { ok: false, reason: 'cancelled' };
    }
    if (!this.active) {
      window.addEventListener('deviceorientation', this.handleOrientation);
      this.active = true;
    }
    return { ok: true };
  }

  disable(): void {
    this.enableToken += 1;
    if (this.active) {
      window.removeEventListener('deviceorientation', this.handleOrientation);
      this.active = false;
    }
    this.smoothedSteer = 0;
  }

  setSensitivity(sens: number): void {
    this.sensitivity = clamp(Number.isFinite(sens) ? sens : 1.0, 0.6, 1.8);
  }

  getSensitivity(): number {
    return this.sensitivity;
  }

  calibrateNeutral(overrideAngle?: number): number {
    const raw = extractAxisDeg(this.lastGamma, this.lastBeta, overrideAngle ?? this.getScreenAngle());
    this.neutralDeg = clamp(raw, -45, 45);
    this.smoothedSteer = 0;
    return this.neutralDeg;
  }

  setNeutralDeg(deg: number): void {
    this.neutralDeg = Number.isFinite(deg) ? clamp(deg, -45, 45) : 0;
  }

  getNeutralDeg(): number {
    return this.neutralDeg;
  }

  getSteer(): number {
    return this.smoothedSteer;
  }

  getLastRawAxisDeg(): number {
    return this.lastRawAxisDeg;
  }

  applySample(gamma: number, beta: number, screenAngle: number): number {
    this.lastGamma = Number.isFinite(gamma) ? gamma : 0;
    this.lastBeta = Number.isFinite(beta) ? beta : 0;
    return this.updateSmoothed(Number.isFinite(screenAngle) ? screenAngle : 0);
  }

  private updateSmoothed(screenAngle: number): number {
    const out = computeTiltSteer({
      gamma: this.lastGamma,
      beta: this.lastBeta,
      screenAngle,
      neutralDeg: this.neutralDeg,
      sensitivity: this.sensitivity,
      prevSmoothed: this.smoothedSteer,
    });
    this.lastRawAxisDeg = out.rawAxisDeg;
    this.smoothedSteer = out.steer;
    return out.steer;
  }
}
