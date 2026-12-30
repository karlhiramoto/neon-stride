import { SeededRandom } from '../core/prng';
import {
  awardComboAndFlow,
  createInitialSkaterState,
  CURB_MARGIN_M,
  launchFromRamp,
  stepSkaterPhysics,
  triggerWipeout,
} from '../core/SkaterPhysics';
import { TrackSpline } from '../core/TrackSpline';
import type { TuningConfig } from '../core/TuningConfig';
import {
  DUCK_COLLIDER_HEIGHT,
  NORMAL_COLLIDER_HEIGHT,
  type CrashHotspot,
  type GameModeId,
  type GeometryAuditIssue,
  type HazardLookahead,
  type InputFrame,
  type PlaytestObservation,
  type RunResult,
  type SkaterState,
  type SkidMarkSample,
  type TrickEvent,
} from '../core/types';
import { sampleBeatPhaseAt } from './FigureTrackMaps';
import type {
  MiniGameMode,
  ModeHudSnapshot,
  ModeObstacleRender,
  ModeRenderSnapshot,
  ModeStepEvents,
} from './MiniGameMode';

interface CardioObstacle {
  id: number;
  kind: 'pylon' | 'low_bar' | 'duck_bar' | 'drone' | 'ramp' | 'beat_gate';
  s: number;
  baseLateral: number;
  lateral: number;
  halfWidth: number;
  heightBottom: number;
  heightTop: number;
  moveAmp: number;
  moveFreq: number;
  movePhase: number;
  passed: boolean;
  hit: boolean;
  nearMissed: boolean;
}

const WAVE_SPECS = [
  { label: 'WARMUP', bpm: 118, speedMul: 0.96 },
  { label: 'TEMPO SURGE', bpm: 132, speedMul: 1.12 },
  { label: 'PEAK OVERDRIVE', bpm: 146, speedMul: 1.28 },
] as const;

const POST_RAMP_EXCLUSION_M = 38;
const VERT_BAR_MIN_GAP_M = 28;
const SKATER_RADIUS_M = 0.38;
const SKID_MAX_AGE_SEC = 2.5;

export class SpeedCardioMode implements MiniGameMode {
  readonly id: GameModeId = 'cardio';
  tuning!: TuningConfig;
  skater!: SkaterState;
  spline: TrackSpline | null = null;

  private seed = 1;
  private obstacles: CardioObstacle[] = [];
  private skidMarks: SkidMarkSample[] = [];
  private crashHotspots: CrashHotspot[] = [];
  private callouts: TrickEvent[] = [];
  private shieldsRemaining = 3;
  private tutorialPractice = false;
  private finished = false;
  private survived = true;
  private bpm = 118;
  private beatAccumSec = 0;
  private soundtrack: { bpm: number; beatTimesSec: readonly number[] } | null = null;
  private audioTimeSec: number | null = null;
  private waveIndex = 0;
  private cardioBpm = 116;
  private cardioBpmSum = 0;
  private cardioTicks = 0;
  private cardioZoneTicks = 0;
  private cardioScoreAccum = 0;
  private skidAccum = 0;
  private moveCounts = {
    carveFrames: 0,
    jumpCount: 0,
    duckFrames: 0,
    powerslideCount: 0,
    pushOrSpinCount: 0,
  };

  setTutorialPractice(enabled: boolean): void {
    this.tutorialPractice = enabled;
  }

  setSoundtrack(track: { bpm: number; beatTimesSec: readonly number[] } | null): void {
    this.soundtrack = track;
  }

  syncAudioTime(timeSec: number | null): void {
    this.audioTimeSec = timeSec !== null && Number.isFinite(timeSec) ? Math.max(0, timeSec) : null;
  }

  init(seed: number, tuning: TuningConfig): void {
    this.seed = seed >>> 0;
    this.tuning = tuning;
    this.skater = createInitialSkaterState('spline', tuning.physics.baseSpeed);
    const approxLengthM = Math.max(
      2600,
      Math.ceil((tuning.physics.maxSpeed + 8) * tuning.cardio.durationSec + 120),
    );
    this.spline = new TrackSpline({
      seed: this.seed ^ 0x9e3779b9,
      lengthM: approxLengthM,
      stepM: 4.0,
      width: tuning.cardio.trackWidth,
      baseSlopeDeg: 0,
      slopeVarianceDeg: 1.2,
      curveSharpness: 0.62,
      hairpinFrequency: tuning.cardio.hairpinFrequency,
      maxCurvature: 0.012,
    });

    this.shieldsRemaining = tuning.cardio.shields;
    this.finished = false;
    this.survived = true;
    this.bpm = WAVE_SPECS[0].bpm;
    this.beatAccumSec = 0;
    this.audioTimeSec = null;
    this.waveIndex = 0;
    this.cardioBpm = 116;
    this.cardioBpmSum = 0;
    this.cardioTicks = 0;
    this.cardioZoneTicks = 0;
    this.cardioScoreAccum = 0;
    this.skidMarks = [];
    this.crashHotspots = [];
    this.callouts = [];
    this.skidAccum = 0;
    this.moveCounts = {
      carveFrames: 0,
      jumpCount: 0,
      duckFrames: 0,
      powerslideCount: 0,
      pushOrSpinCount: 0,
    };
    this.generateObstacles();
  }

  private generateObstacles(): void {
    const rng = new SeededRandom(this.seed ^ 0x517cc1b7);
    const halfW = this.tuning.cardio.trackWidth * 0.5;
    const usableHalfW = Math.max(0.8, halfW - 1.1);
    const densityPerM = this.tuning.cardio.obstacleDensity / 100;
    const avgSpacing = Math.max(19, Math.min(48, 1 / Math.max(0.01, densityPerM)));
    const maxS = (this.spline?.lengthM ?? 2600) - 100;

    this.obstacles = [];
    let nextId = 1;
    let s = 48; // First 48m clear for instant orientation
    let lastVertBarS = -100;
    let lastRampS = -100;

    while (s < maxS) {
      const progress = s / maxS;
      const roll = rng.nextFloat();
      const postRampClear = s - lastRampS >= POST_RAMP_EXCLUSION_M;
      const vertBarClear = s - lastVertBarS >= VERT_BAR_MIN_GAP_M && postRampClear;

      if (roll < 0.22) {
        const lat = rng.range(-usableHalfW * 0.5, usableHalfW * 0.5);
        this.obstacles.push({
          id: nextId++,
          kind: 'beat_gate',
          s,
          baseLateral: lat,
          lateral: lat,
          halfWidth: Math.min(2.1, halfW - 0.6),
          heightBottom: 0,
          heightTop: 3.6,
          moveAmp: 0,
          moveFreq: 0,
          movePhase: 0,
          passed: false,
          hit: false,
          nearMissed: false,
        });
      } else if (roll < 0.36 && s - lastVertBarS >= 22) {
        const lat = rng.range(-usableHalfW * 0.55, usableHalfW * 0.55);
        this.obstacles.push({
          id: nextId++,
          kind: 'ramp',
          s,
          baseLateral: lat,
          lateral: lat,
          halfWidth: Math.min(1.55, halfW - 0.6),
          heightBottom: 0,
          heightTop: 0.75,
          moveAmp: 0,
          moveFreq: 0,
          movePhase: 0,
          passed: false,
          hit: false,
          nearMissed: false,
        });
        lastRampS = s;
      } else if (roll < 0.54 && vertBarClear) {
        this.obstacles.push({
          id: nextId++,
          kind: 'duck_bar',
          s,
          baseLateral: 0,
          lateral: 0,
          halfWidth: Math.max(0.5, halfW - 0.3),
          heightBottom: 1.25,
          heightTop: 2.55,
          moveAmp: 0,
          moveFreq: 0,
          movePhase: 0,
          passed: false,
          hit: false,
          nearMissed: false,
        });
        lastVertBarS = s;
      } else if (roll < 0.68 && vertBarClear && halfW > 2.2) {
        const lat = rng.range(-usableHalfW * 0.25, usableHalfW * 0.25);
        const barHalfW = Math.max(0.6, Math.min(halfW - 1.5, 2.75));
        this.obstacles.push({
          id: nextId++,
          kind: 'low_bar',
          s,
          baseLateral: lat,
          lateral: lat,
          halfWidth: barHalfW,
          heightBottom: 0,
          heightTop: 0.85,
          moveAmp: 0,
          moveFreq: 0,
          movePhase: 0,
          passed: false,
          hit: false,
          nearMissed: false,
        });
        lastVertBarS = s;
      } else if (roll < 0.82 && progress > 0.12 && postRampClear) {
        const amp = Math.min(usableHalfW * 0.72, 2.6);
        const movePhase = rng.range(0, Math.PI * 2);
        this.obstacles.push({
          id: nextId++,
          kind: 'drone',
          s,
          baseLateral: 0,
          lateral: Math.sin(movePhase) * amp,
          halfWidth: 0.62,
          heightBottom: 0.58,
          heightTop: 1.62,
          moveAmp: amp,
          moveFreq: rng.range(0.72, 1.25),
          movePhase,
          passed: false,
          hit: false,
          nearMissed: false,
        });
      } else if (halfW < 4.0) {
        // On narrow tracks, place one outer pylon hugging the rail so a wide corridor remains
        const side = rng.chance(0.5) ? -1 : 1;
        const pw = Math.min(0.32, halfW * 0.16);
        const lat = side * Math.max(0.5, halfW - pw - 0.08);
        this.obstacles.push({
          id: nextId++,
          kind: 'pylon',
          s,
          baseLateral: lat,
          lateral: lat,
          halfWidth: pw,
          heightBottom: 0,
          heightTop: 2.0,
          moveAmp: 0,
          moveFreq: 0,
          movePhase: 0,
          passed: false,
          hit: false,
          nearMissed: false,
        });
      } else {
        // Place 1 or 2 pylons guaranteeing at least one navigable corridor
        const laneCenters = [-usableHalfW * 0.72, 0, usableHalfW * 0.72];
        const openIdx = rng.int(0, laneCenters.length - 1);
        for (let i = 0; i < laneCenters.length; i += 1) {
          if (i === openIdx) continue;
          if (progress < 0.18 && i === 1 && openIdx !== 1 && rng.chance(0.5)) continue;
          const lat = laneCenters[i] ?? 0;
          this.obstacles.push({
            id: nextId++,
            kind: 'pylon',
            s,
            baseLateral: lat,
            lateral: lat,
            halfWidth: Math.min(0.72, halfW * 0.18),
            heightBottom: 0,
            heightTop: 2.0,
            moveAmp: 0,
            moveFreq: 0,
            movePhase: 0,
            passed: false,
            hit: false,
            nearMissed: false,
          });
        }
      }

      const spacingScale = progress < 0.33 ? 1.12 : progress < 0.66 ? 0.96 : 0.84;
      s += rng.range(avgSpacing * 0.82, avgSpacing * 1.18) * spacingScale;
    }
  }

  private sampleBeat(): { beatPhase: number; beatDeltaSec: number } {
    if (this.soundtrack && this.audioTimeSec !== null) {
      const bs = sampleBeatPhaseAt(
        this.soundtrack.beatTimesSec,
        this.audioTimeSec,
        60 / this.soundtrack.bpm,
      );
      return {
        beatPhase: bs.beatPhase,
        beatDeltaSec: Math.min(bs.beatPhase, 1 - bs.beatPhase) * bs.beatDurSec,
      };
    }
    const period = 60 / this.bpm;
    const mod = ((this.beatAccumSec % period) + period) % period;
    return {
      beatPhase: mod / period,
      beatDeltaSec: Math.min(mod, period - mod),
    };
  }

  private beatDeltaSec(): number {
    return this.sampleBeat().beatDeltaSec;
  }

  step(dt: number, input: InputFrame): ModeStepEvents {
    if (this.finished || !this.spline) {
      return {
        events: [],
        shieldHit: false,
        nearMiss: false,
        finished: this.finished,
        scrapedGuardrail: false,
        startedPowerslide: false,
        releasedSnapBoost: false,
      };
    }

    const duration = this.tuning.cardio.durationSec;
    const progress = Math.min(1, this.skater.elapsedSec / duration);
    this.waveIndex = progress < 0.34 ? 0 : progress < 0.67 ? 1 : 2;
    const wave = WAVE_SPECS[this.waveIndex] ?? WAVE_SPECS[0];
    this.bpm = wave.bpm;
    this.beatAccumSec += dt;

    const frame = this.spline.sample(this.skater.s);
    const prevJumpCount = this.skater.cleanJumpCount;
    const prevGrounded = this.skater.grounded;
    const prevPushCount = this.skater.perfectPushCount;
    const out = stepSkaterPhysics(this.skater, input, {
      dt,
      tuning: this.tuning.physics,
      curvature: frame.curvature,
      slopeRad: frame.slope,
      trackHalfWidth: this.tuning.cardio.trackWidth * 0.5,
      beatDeltaSec: this.beatDeltaSec(),
      beatWindowSec: this.tuning.cardio.beatWindowSec,
      targetCruiseSpeed: this.tuning.physics.baseSpeed * wave.speedMul,
    });

    // Track accepted physics actions only (not ignored inputs during wipeouts/cooldowns)
    if (this.skater.wipeoutTimer <= 0 && Math.abs(input.steer) > 0.2) {
      this.moveCounts.carveFrames += 1;
    }
    if (prevGrounded && !this.skater.grounded) {
      this.moveCounts.jumpCount += 1;
    } else if (this.skater.cleanJumpCount > prevJumpCount && prevGrounded) {
      this.moveCounts.jumpCount += 1;
    }
    if (this.skater.ducking) this.moveCounts.duckFrames += 1;
    if (out.startedPowerslide) this.moveCounts.powerslideCount += 1;
    if (
      this.skater.perfectPushCount > prevPushCount ||
      out.events.some((e) => e.type === 'good_push')
    ) {
      this.moveCounts.pushOrSpinCount += 1;
    }

    // Update simulated Cardio BPM & Target Zone (145..172 BPM) with float accumulator
    const targetBpm =
      118 +
      this.waveIndex * 18 +
      (this.skater.speed / this.tuning.physics.maxSpeed) * 26 +
      (this.skater.flowActive ? 10 : 0);
    this.cardioBpm += (targetBpm - this.cardioBpm) * Math.min(1, dt * 0.85);
    this.cardioBpmSum += this.cardioBpm;
    this.cardioTicks += 1;
    if (this.cardioBpm >= 145 && this.cardioBpm <= 172) {
      this.cardioZoneTicks += 1;
      this.cardioScoreAccum += 12 * dt * this.skater.combo;
      if (this.cardioScoreAccum >= 1) {
        const whole = Math.floor(this.cardioScoreAccum);
        this.cardioScoreAccum -= whole;
        this.skater.score += whole;
      }
    }

    // Bake & expire glowing urethane skid marks
    if (this.skater.powersliding && this.skater.grounded) {
      this.skidAccum += dt;
      if (this.skidAccum >= 0.04) {
        this.skidAccum = 0;
        const wp = this.spline.trackToWorld(this.skater.s, this.skater.lateral, 0.04);
        this.skidMarks.push({
          x: wp.x,
          y: wp.y,
          z: wp.z,
          heading:
            Math.atan2(frame.tangent.x, -frame.tangent.z) +
            this.skater.powerslideDir * 1.15,
          charge: this.skater.slideCharge,
          age: 0,
        });
        if (this.skidMarks.length > 180) this.skidMarks.shift();
      }
    }
    for (const m of this.skidMarks) m.age += dt;
    if (this.skidMarks.length > 0 && (this.skidMarks[0]?.age ?? 0) > SKID_MAX_AGE_SEC) {
      this.skidMarks = this.skidMarks.filter((m) => m.age <= SKID_MAX_AGE_SEC);
    }

    // Update oscillating drones & resolve collisions / near-misses
    let shieldHit = false;
    let nearMiss = false;
    const skaterLat = this.skater.lateral;
    const skaterY = this.skater.y;
    const skaterTop = skaterY + this.skater.colliderHeight;

    for (const obs of this.obstacles) {
      if (obs.kind === 'drone' && obs.moveAmp > 0) {
        obs.lateral =
          obs.baseLateral +
          Math.sin(this.skater.elapsedSec * obs.moveFreq + obs.movePhase) * obs.moveAmp;
      }

      const ds = obs.s - this.skater.s;
      if (ds < -6) {
        obs.passed = true;
        continue;
      }
      if (ds > 4.5) continue;

      const hitDepth = obs.kind === 'ramp' ? 1.7 : 0.95;
      if (Math.abs(ds) <= hitDepth && !obs.hit) {
        const latDist = Math.abs(skaterLat - obs.lateral);
        if (obs.kind === 'beat_gate') {
          if (latDist <= obs.halfWidth && !obs.passed) {
            obs.passed = true;
            const onBeat = this.beatDeltaSec() <= this.tuning.cardio.beatWindowSec;
            if (onBeat) this.skater.perfectPushCount += 1;
            const pts = awardComboAndFlow(
              this.skater,
              this.tuning.physics,
              onBeat ? 130 : 85,
              onBeat ? 0.14 : 0.09,
              true,
              out.events,
            );
            out.events.push({
              type: onBeat ? 'perfect_push' : 'good_push',
              label: onBeat ? 'PERFECT GATE!' : 'BEAT GATE!',
              points: pts,
              timestampSec: this.skater.elapsedSec,
            });
          }
          continue;
        }

        if (obs.kind === 'ramp') {
          if (
            latDist <= obs.halfWidth &&
            skaterY < 0.7 &&
            this.skater.grounded &&
            this.skater.wipeoutTimer <= 0
          ) {
            const launched = launchFromRamp(
              this.skater,
              this.tuning.physics,
              1.28,
              out.events,
            );
            if (launched) {
              obs.hit = true;
              obs.passed = true;
              this.moveCounts.jumpCount += 1;
            }
          }
          continue;
        }

        const effectiveRadius = obs.kind === 'drone' ? SKATER_RADIUS_M * 0.85 : SKATER_RADIUS_M;
        const latOverlap = latDist < obs.halfWidth + effectiveRadius;
        const vertOverlap = skaterY < obs.heightTop && skaterTop > obs.heightBottom;

        if (latOverlap && vertOverlap && this.skater.invulnTimer <= 0) {
          obs.hit = true;
          obs.passed = true;
          if (this.tutorialPractice) {
            this.skater.invulnTimer = this.tuning.cardio.invulnAfterHitSec;
            continue;
          }
          shieldHit = true;
          this.shieldsRemaining = Math.max(0, this.shieldsRemaining - 1);
          this.skater.invulnTimer = this.tuning.cardio.invulnAfterHitSec;
          this.skater.hitstopTimer = 0.08;
          const wp = this.spline.trackToWorld(this.skater.s, skaterLat, skaterY);
          this.crashHotspots.push({
            s: this.skater.s,
            x: wp.x,
            z: wp.z,
            reason: obs.kind,
            speed: this.skater.speed,
            curvature: frame.curvature,
          });
          out.events.push({
            type: 'shield_hit',
            label: this.shieldsRemaining > 0 ? 'SHIELD HIT!' : 'SHIELDS DEPLETED',
            points: 0,
            timestampSec: this.skater.elapsedSec,
          });
          triggerWipeout(this.skater, this.tuning.physics, obs.kind.toUpperCase(), out.events);
          if (this.shieldsRemaining <= 0) {
            this.finished = true;
            this.survived = false;
          }
        } else if (
          !obs.nearMissed &&
          !obs.hit &&
          this.skater.invulnTimer <= 0 &&
          (obs.kind === 'pylon' || obs.kind === 'drone') &&
          latDist >= obs.halfWidth + effectiveRadius &&
          latDist <= obs.halfWidth + this.tuning.physics.nearMissRadius
        ) {
          obs.nearMissed = true;
          nearMiss = true;
          this.skater.nearMissCount += 1;
          this.skater.hitstopTimer = 0.055;
          const pts = awardComboAndFlow(
            this.skater,
            this.tuning.physics,
            95,
            0.12,
            true,
            out.events,
          );
          out.events.push({
            type: 'near_miss',
            label: 'CLOSE CALL!',
            points: pts,
            timestampSec: this.skater.elapsedSec,
          });
        } else if (
          !obs.nearMissed &&
          !obs.hit &&
          obs.kind === 'duck_bar' &&
          this.skater.ducking &&
          skaterTop < obs.heightBottom
        ) {
          obs.nearMissed = true;
          const pts = awardComboAndFlow(
            this.skater,
            this.tuning.physics,
            75,
            0.09,
            true,
            out.events,
          );
          out.events.push({
            type: 'near_miss',
            label: 'CLEAN DUCK!',
            points: pts,
            timestampSec: this.skater.elapsedSec,
          });
        } else if (
          !obs.nearMissed &&
          !obs.hit &&
          obs.kind === 'low_bar' &&
          skaterY >= obs.heightTop
        ) {
          obs.nearMissed = true;
          const pts = awardComboAndFlow(
            this.skater,
            this.tuning.physics,
            85,
            0.1,
            true,
            out.events,
          );
          out.events.push({
            type: 'near_miss',
            label: 'HURDLE CLEAR!',
            points: pts,
            timestampSec: this.skater.elapsedSec,
          });
        }
      }
    }

    for (const ev of out.events) {
      if (ev.label) this.callouts.push(ev);
    }
    this.callouts = this.callouts.filter(
      (ev) => this.skater.elapsedSec - ev.timestampSec < 1.35,
    );

    if (this.skater.elapsedSec >= duration) {
      this.finished = true;
      this.survived = this.shieldsRemaining > 0;
    }

    return {
      events: out.events,
      shieldHit,
      nearMiss,
      finished: this.finished,
      scrapedGuardrail: out.scrapedGuardrail,
      startedPowerslide: out.startedPowerslide,
      releasedSnapBoost: out.releasedSnapBoost,
    };
  }

  getObservation(): PlaytestObservation {
    const lookaheadM = 75;
    const hazards: HazardLookahead[] = [];
    for (const obs of this.obstacles) {
      const dist = obs.s - this.skater.s;
      if (dist < -1.5 || dist > lookaheadM) continue;
      hazards.push({
        kind: obs.kind,
        s: obs.s,
        distAhead: dist,
        lateralCenter: obs.lateral,
        halfWidth: obs.halfWidth,
        heightBottom: obs.heightBottom,
        heightTop: obs.heightTop,
      });
    }
    const peakCurv = this.spline?.lookaheadMaxCurvature(this.skater.s, 75) ?? 0;
    const wp = this.spline?.trackToWorld(this.skater.s, this.skater.lateral, this.skater.y) ?? {
      x: 0,
      y: 0,
      z: 0,
    };

    return {
      mode: 'cardio',
      elapsedSec: this.skater.elapsedSec,
      durationSec: this.tuning.cardio.durationSec,
      s: this.skater.s,
      lateral: this.skater.lateral,
      trackHalfWidth: this.tuning.cardio.trackWidth * 0.5,
      x: wp.x,
      z: wp.z,
      heading: 0,
      y: this.skater.y,
      grounded: this.skater.grounded,
      speed: this.skater.speed,
      slideCharge: this.skater.slideCharge,
      powersliding: this.skater.powersliding,
      ducking: this.skater.ducking,
      flowActive: this.skater.flowActive,
      wipeoutTimer: this.skater.wipeoutTimer,
      airSpinDeg: Math.abs((this.skater.airSpinRad * 180) / Math.PI),
      vy: this.skater.vy,
      upcomingCurvature: peakCurv,
      maxAbsCurvatureAhead: Math.abs(peakCurv),
      beatDeltaSec: this.beatDeltaSec(),
      bpm: this.bpm,
      hazards,
      shieldsRemaining: this.shieldsRemaining,
    };
  }

  getHudState(): ModeHudSnapshot {
    const duration = this.tuning.cardio.durationSec;
    const wave = WAVE_SPECS[this.waveIndex] ?? WAVE_SPECS[0];
    const peakCurv = this.spline?.lookaheadMaxCurvature(this.skater.s, 80) ?? 0;
    const turnWarning =
      Math.abs(peakCurv) > 0.0075
        ? {
            dir: (peakCurv >= 0 ? 1 : -1) as -1 | 1,
            severity: Math.min(1, (Math.abs(peakCurv) - 0.006) / 0.008),
          }
        : null;

    return {
      mode: 'cardio',
      timeRemainingSec: Math.max(0, duration - this.skater.elapsedSec),
      elapsedSec: this.skater.elapsedSec,
      progressPct: Math.min(100, (this.skater.elapsedSec / duration) * 100),
      speedKmh: Math.round(this.skater.speed * 3.6),
      score: Math.round(this.skater.score),
      combo: this.skater.combo,
      flowMeter: this.skater.flowMeter,
      flowActive: this.skater.flowActive,
      slideCharge: this.skater.slideCharge,
      powersliding: this.skater.powersliding,
      ducking: this.skater.ducking,
      grounded: this.skater.grounded,
      airSpinDeg: Math.abs((this.skater.airSpinRad * 180) / Math.PI),
      bpm: this.bpm,
      waveLabel: wave.label,
      shieldsRemaining: this.shieldsRemaining,
      maxShields: this.tuning.cardio.shields,
      cardioBpm: Math.round(this.cardioBpm),
      inTargetZone: this.cardioBpm >= 145 && this.cardioBpm <= 172,
      turnWarning,
      distanceM: Math.round(this.skater.distanceM),
      callouts: [...this.callouts],
    };
  }

  getRenderSnapshot(): ModeRenderSnapshot {
    const { beatPhase } = this.sampleBeat();
    const visible: ModeObstacleRender[] = [];
    for (const obs of this.obstacles) {
      const ds = obs.s - this.skater.s;
      if (ds < -14 || ds > 175) continue;
      visible.push({
        id: obs.id,
        kind: obs.kind,
        s: obs.s,
        lateral: obs.lateral,
        halfWidth: obs.halfWidth,
        heightBottom: obs.heightBottom,
        heightTop: obs.heightTop,
        passed: obs.passed,
        hit: obs.hit,
      });
    }
    return {
      mode: 'cardio',
      spline: this.spline,
      rinkHalfWidth: 0,
      rinkHalfLength: 0,
      obstacles: visible,
      rinkElements: [],
      skidMarks: this.skidMarks.map((m) => ({ ...m })),
      beatPhase,
      waveIndex: this.waveIndex,
    };
  }

  isFinished(): boolean {
    return this.finished;
  }

  buildResult(): RunResult {
    const elapsed = Math.max(0.001, this.skater.elapsedSec);
    const zonePct =
      this.cardioTicks > 0 ? (this.cardioZoneTicks / this.cardioTicks) * 100 : 0;
    const avgBpm =
      this.cardioTicks > 0 ? this.cardioBpmSum / this.cardioTicks : 120;
    const creditsEarned = Math.max(
      15,
      Math.round(this.skater.score / 120 + (this.survived ? 40 : 10)),
    );

    return {
      mode: 'cardio',
      seed: this.seed,
      completed: this.finished && this.survived,
      survived: this.survived,
      score: Math.round(this.skater.score),
      elapsedSec: elapsed,
      distanceM: Math.round(this.skater.distanceM),
      maxSpeed: this.skater.maxSpeed,
      maxCombo: this.skater.maxCombo,
      flowTimePct: (this.skater.flowTimeTotal / elapsed) * 100,
      powerslideCount: this.skater.powerslideCount,
      snapBoostCount: this.skater.snapBoostCount,
      cleanJumpCount: this.skater.cleanJumpCount,
      perfectPushCount: this.skater.perfectPushCount,
      nearMissCount: this.skater.nearMissCount,
      wipeoutCount: this.skater.wipeoutCount,
      maxSingleSpinDeg: this.skater.maxSingleSpinDeg,
      shieldsRemaining: this.shieldsRemaining,
      crashHotspots: [...this.crashHotspots],
      cardioZonePct: Math.round(zonePct * 10) / 10,
      cardioAvgBpm: Math.round(avgBpm),
      creditsEarned,
      moveCounts: { ...this.moveCounts },
    };
  }

  auditGeometry(): GeometryAuditIssue[] {
    const issues: GeometryAuditIssue[] = [];
    const halfW = this.tuning.cardio.trackWidth * 0.5;
    const playableBound = Math.max(0, halfW - CURB_MARGIN_M);
    const sorted = [...this.obstacles].sort((a, b) => a.s - b.s);
    const maxJumpApex =
      (this.tuning.physics.jumpVelocity * this.tuning.physics.jumpVelocity) /
      (2 * this.tuning.physics.gravity);

    // Track checked pylon clusters to avoid O(N²) duplicate issues
    const checkedPylonBuckets = new Set<number>();

    for (let i = 0; i < sorted.length; i += 1) {
      const a = sorted[i];
      if (!a) continue;

      if (a.halfWidth <= 0) {
        issues.push({
          code: 'INVALID_HALF_WIDTH',
          s: a.s,
          message: `${a.kind} at s=${a.s.toFixed(1)} has non-positive halfWidth=${a.halfWidth}`,
        });
      }

      if (a.kind === 'low_bar' && a.heightTop >= maxJumpApex * 0.85) {
        issues.push({
          code: 'UNJUMPABLE_LOW_BAR',
          s: a.s,
          message: `low_bar height ${a.heightTop}m approaches max jump apex ${maxJumpApex.toFixed(2)}m`,
        });
      }

      if (a.kind === 'duck_bar' && a.heightBottom <= DUCK_COLLIDER_HEIGHT + 0.1) {
        issues.push({
          code: 'IMPOSSIBLE_DUCK_HEIGHT',
          s: a.s,
          message: `duck_bar clearance ${a.heightBottom}m insufficient for duck height ${DUCK_COLLIDER_HEIGHT}m`,
        });
      }

      if (a.kind === 'drone' && Math.abs(a.baseLateral) + a.moveAmp > halfW) {
        issues.push({
          code: 'DRONE_OUT_OF_BOUNDS',
          s: a.s,
          message: `drone sweep exceeds track half-width at s=${a.s.toFixed(1)}`,
        });
      }

      // Vertical bar spacing
      if (a.kind === 'low_bar' || a.kind === 'duck_bar') {
        for (let j = i + 1; j < sorted.length; j += 1) {
          const b = sorted[j];
          if (!b || b.s - a.s >= VERT_BAR_MIN_GAP_M) break;
          if (
            (a.kind === 'low_bar' && b.kind === 'duck_bar') ||
            (a.kind === 'duck_bar' && b.kind === 'low_bar')
          ) {
            issues.push({
              code: 'OVERLAPPING_JUMP_DUCK',
              s: a.s,
              message: `${a.kind} at s=${a.s.toFixed(1)} too close to ${b.kind} at s=${b.s.toFixed(1)}`,
            });
          }
        }
      }

      // Post-ramp exclusion check
      if (a.kind === 'ramp') {
        for (let j = i + 1; j < sorted.length; j += 1) {
          const b = sorted[j];
          if (!b || b.s - a.s >= POST_RAMP_EXCLUSION_M) break;
          if (b.kind === 'duck_bar' || b.kind === 'low_bar' || b.kind === 'drone') {
            issues.push({
              code: 'POST_RAMP_HAZARD',
              s: a.s,
              message: `${b.kind} at s=${b.s.toFixed(1)} is inside ${POST_RAMP_EXCLUSION_M}m post-ramp zone from s=${a.s.toFixed(1)}`,
            });
          }
        }
      }

      // Analytic merged-interval gap check per pylon cluster
      if (a.kind === 'pylon') {
        const bucket = Math.floor(a.s / 2.0);
        if (checkedPylonBuckets.has(bucket)) continue;
        checkedPylonBuckets.add(bucket);
        const cluster = sorted.filter(
          (o) => o.kind === 'pylon' && Math.abs(o.s - a.s) < 2.0,
        );
        const intervals = cluster
          .map((p) => [
            Math.max(-playableBound, p.lateral - p.halfWidth - SKATER_RADIUS_M),
            Math.min(playableBound, p.lateral + p.halfWidth + SKATER_RADIUS_M),
          ] as [number, number])
          .filter(([lo, hi]) => hi > lo)
          .sort((u, v) => u[0] - v[0]);

        let cursor = -playableBound;
        let maxGap = 0;
        for (const [lo, hi] of intervals) {
          if (lo > cursor) {
            maxGap = Math.max(maxGap, lo - cursor);
          }
          cursor = Math.max(cursor, hi);
        }
        maxGap = Math.max(maxGap, playableBound - cursor);
        if (maxGap < 0.9) {
          issues.push({
            code: 'NO_CLEAR_CORRIDOR',
            s: a.s,
            message: `Pylon cluster at s=${a.s.toFixed(1)} leaves max skater center gap ${maxGap.toFixed(2)}m < 0.9m`,
          });
        }
      }
    }

    if (NORMAL_COLLIDER_HEIGHT <= 1.25) {
      issues.push({
        code: 'INVALID_COLLIDER_HEIGHT',
        s: 0,
        message: 'Normal collider height must exceed duck_bar bottom clearance',
      });
    }

    return issues;
  }
}
