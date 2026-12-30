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
import type {
  CrashHotspot,
  GameModeId,
  GeometryAuditIssue,
  HazardLookahead,
  InputFrame,
  PlaytestObservation,
  RunResult,
  SkaterState,
  SkidMarkSample,
  TrickEvent,
} from '../core/types';
import { sampleBeatPhaseAt } from './FigureTrackMaps';
import type {
  MiniGameMode,
  ModeHudSnapshot,
  ModeObstacleRender,
  ModeRenderSnapshot,
  ModeStepEvents,
} from './MiniGameMode';

interface DownhillObstacle {
  id: number;
  kind: 'pylon' | 'low_bar' | 'ramp' | 'slalom';
  s: number;
  lateral: number;
  halfWidth: number;
  heightBottom: number;
  heightTop: number;
  passed: boolean;
  hit: boolean;
  nearMissed: boolean;
}

const DOWNHILL_BPM = 138;
const POST_RAMP_EXCLUSION_M = 38;
const SKATER_RADIUS_M = 0.38;
const SKID_MAX_AGE_SEC = 2.8;

export class DownhillBombMode implements MiniGameMode {
  readonly id: GameModeId = 'downhill';
  tuning!: TuningConfig;
  skater!: SkaterState;
  spline: TrackSpline | null = null;

  private seed = 1;
  private obstacles: DownhillObstacle[] = [];
  private skidMarks: SkidMarkSample[] = [];
  private crashHotspots: CrashHotspot[] = [];
  private callouts: TrickEvent[] = [];
  private finished = false;
  private beatAccumSec = 0;
  private soundtrack: { bpm: number; beatTimesSec: readonly number[] } | null = null;
  private audioTimeSec: number | null = null;
  private skidAccum = 0;
  private slalomGatesHit = 0;
  private timeBonusSec = 0;
  private sectorSplitsMs: number[] = [];
  private lastSectorDeltaMs: number | null = null;
  private nextSectorIdx = 0;

  private moveCounts = {
    carveFrames: 0,
    jumpCount: 0,
    duckFrames: 0,
    powerslideCount: 0,
    pushOrSpinCount: 0,
  };

  setSoundtrack(track: { bpm: number; beatTimesSec: readonly number[] } | null): void {
    this.soundtrack = track;
  }

  syncAudioTime(timeSec: number | null): void {
    this.audioTimeSec = timeSec !== null && Number.isFinite(timeSec) ? Math.max(0, timeSec) : null;
  }

  init(seed: number, tuning: TuningConfig): void {
    this.seed = seed >>> 0;
    this.tuning = tuning;
    this.skater = createInitialSkaterState('spline', Math.max(22, tuning.physics.baseSpeed * 1.1));
    this.spline = new TrackSpline({
      seed: this.seed ^ 0x243f6a88,
      lengthM: tuning.downhill.courseLengthM + 100,
      stepM: 4.0,
      width: tuning.downhill.trackWidth,
      baseSlopeDeg: -12.5,
      slopeVarianceDeg: 3.5,
      curveSharpness: tuning.downhill.curveSharpness,
      hairpinFrequency: 1.15,
      maxCurvature: 0.017,
      maxBankRad: 0.28,
    });

    this.skidMarks = [];
    this.crashHotspots = [];
    this.callouts = [];
    this.finished = false;
    this.beatAccumSec = 0;
    this.audioTimeSec = null;
    this.skidAccum = 0;
    this.slalomGatesHit = 0;
    this.timeBonusSec = 0;
    this.sectorSplitsMs = [];
    this.lastSectorDeltaMs = null;
    this.nextSectorIdx = 0;
    this.moveCounts = {
      carveFrames: 0,
      jumpCount: 0,
      duckFrames: 0,
      powerslideCount: 0,
      pushOrSpinCount: 0,
    };

    this.spawnCourseObjects();
  }

  private spawnCourseObjects(): void {
    const rng = new SeededRandom(this.seed ^ 0x85a308d3);
    this.obstacles = [];
    const halfW = this.tuning.downhill.trackWidth * 0.5;
    const courseLen = this.tuning.downhill.courseLengthM;
    let nextId = 1;
    let s = Math.min(95, Math.max(28, courseLen * 0.22));
    let lastRampS = -999;

    while (s < courseLen - Math.min(90, courseLen * 0.12)) {
      const roll = rng.range(0, 1);
      if (roll < 0.34) {
        const hw = Math.min(1.75, Math.max(0.55, halfW - 0.35));
        const limit = Math.max(0, halfW - hw - 0.25);
        const lat = limit > 0 ? rng.range(-limit, limit) : 0;
        this.obstacles.push({
          id: nextId++,
          kind: 'slalom',
          s,
          lateral: lat,
          halfWidth: hw,
          heightBottom: 0,
          heightTop: 3.4,
          passed: false,
          hit: false,
          nearMissed: false,
        });
        s += rng.range(52, 74);
      } else if (roll < 0.5 && s - lastRampS >= POST_RAMP_EXCLUSION_M) {
        const hw = Math.min(1.9, Math.max(0.6, halfW - 0.35));
        const limit = Math.max(0, halfW - hw - 0.25);
        const lat = limit > 0 ? rng.range(-limit, limit) : 0;
        this.obstacles.push({
          id: nextId++,
          kind: 'ramp',
          s,
          lateral: lat,
          halfWidth: hw,
          heightBottom: 0,
          heightTop: 0.65,
          passed: false,
          hit: false,
          nearMissed: false,
        });
        lastRampS = s;
        s += rng.range(Math.max(POST_RAMP_EXCLUSION_M + 8, 60), 84);
      } else if (roll < 0.66) {
        const maxJumpApex =
          (this.tuning.physics.jumpVelocity * this.tuning.physics.jumpVelocity) /
          (2 * this.tuning.physics.gravity);
        const top = Math.min(0.78, maxJumpApex * 0.65);
        const bw = Math.min(2.2, Math.max(0.5, halfW * 0.45));
        const limit = Math.max(0, halfW - bw - 0.3);
        const lat = limit > 0 ? rng.range(-limit, limit) : 0;
        this.obstacles.push({
          id: nextId++,
          kind: 'low_bar',
          s,
          lateral: lat,
          halfWidth: bw,
          heightBottom: 0,
          heightTop: top,
          passed: false,
          hit: false,
          nearMissed: false,
        });
        s += rng.range(48, 68);
      } else {
        // Guarantee a navigable corridor across all valid track widths (>= 2.5m)
        const side = rng.chance(0.5) ? 1 : -1;
        if (halfW < 3.4) {
          const pw = Math.min(0.45, Math.max(0.25, halfW * 0.24));
          const outer = side * Math.max(0, halfW - pw - 0.12);
          this.obstacles.push({
            id: nextId++,
            kind: 'pylon',
            s,
            lateral: outer,
            halfWidth: pw,
            heightBottom: 0,
            heightTop: 1.45,
            passed: false,
            hit: false,
            nearMissed: false,
          });
        } else {
          const pw = 0.58;
          const firstLat = side * Math.min(halfW - pw - 0.4, rng.range(1.6, 3.0));
          this.obstacles.push({
            id: nextId++,
            kind: 'pylon',
            s,
            lateral: firstLat,
            halfWidth: pw,
            heightBottom: 0,
            heightTop: 1.45,
            passed: false,
            hit: false,
            nearMissed: false,
          });
          if (rng.chance(0.45)) {
            const secondLat = -side * Math.min(halfW - pw - 0.4, rng.range(2.6, 3.6));
            const clearGap = Math.abs(secondLat - firstLat) - pw * 2;
            if (clearGap >= 3.2) {
              this.obstacles.push({
                id: nextId++,
                kind: 'pylon',
                s: s + 0.05,
                lateral: secondLat,
                halfWidth: pw,
                heightBottom: 0,
                heightTop: 1.45,
                passed: false,
                hit: false,
                nearMissed: false,
              });
            }
          }
        }
        s += rng.range(44, 66);
      }
    }
  }

  private getActiveBpm(): number {
    return this.soundtrack && this.audioTimeSec !== null
      ? Math.round(this.soundtrack.bpm)
      : DOWNHILL_BPM;
  }

  private sampleBeat(): { beatPhase: number; beatDeltaSec: number; bpm: number } {
    if (this.soundtrack && this.audioTimeSec !== null) {
      const bs = sampleBeatPhaseAt(
        this.soundtrack.beatTimesSec,
        this.audioTimeSec,
        60 / this.soundtrack.bpm,
      );
      return {
        beatPhase: bs.beatPhase,
        beatDeltaSec: Math.min(bs.beatPhase, 1 - bs.beatPhase) * bs.beatDurSec,
        bpm: Math.round(this.soundtrack.bpm),
      };
    }
    const beatPeriod = 60 / DOWNHILL_BPM;
    const pos = ((this.beatAccumSec % beatPeriod) + beatPeriod) % beatPeriod;
    return {
      beatPhase: pos / beatPeriod,
      beatDeltaSec: Math.min(pos, beatPeriod - pos),
      bpm: DOWNHILL_BPM,
    };
  }

  private getBeatDeltaSec(): number {
    return this.sampleBeat().beatDeltaSec;
  }

  private getTurnWarning(): { dir: -1 | 1; severity: number } | null {
    if (!this.spline) return null;
    const peak = this.spline.lookaheadMaxCurvature(this.skater.s, 90);
    if (Math.abs(peak) <= 0.0085) return null;
    return {
      dir: peak >= 0 ? 1 : -1,
      severity: Math.min(1, (Math.abs(peak) - 0.0085) / 0.008),
    };
  }

  step(dt: number, input: InputFrame): ModeStepEvents {
    if (this.finished || !this.spline) {
      return {
        events: [],
        shieldHit: false,
        nearMiss: false,
        finished: true,
        scrapedGuardrail: false,
        startedPowerslide: false,
        releasedSnapBoost: false,
      };
    }

    this.beatAccumSec += dt;
    const frame = this.spline.sample(this.skater.s);
    const prevS = this.skater.s;

    if (this.skater.wipeoutTimer <= 0 && Math.abs(input.steer) > 0.25) {
      this.moveCounts.carveFrames += 1;
    }

    const physOut = stepSkaterPhysics(this.skater, input, {
      dt,
      tuning: this.tuning.physics,
      curvature: frame.curvature,
      slopeRad: frame.slope,
      trackHalfWidth: this.tuning.downhill.trackWidth * 0.5,
      gravityBoost: this.tuning.downhill.gravityBoost,
      guardrailDrag: this.tuning.downhill.guardrailDrag,
      beatDeltaSec: this.getBeatDeltaSec(),
      beatWindowSec: 0.16,
      targetCruiseSpeed: Math.min(this.tuning.physics.maxSpeed, this.tuning.physics.baseSpeed * 1.25),
    });

    if (physOut.startedPowerslide) this.moveCounts.powerslideCount += 1;
    if (this.skater.ducking) this.moveCounts.duckFrames += 1;

    const events = [...physOut.events];
    let nearMiss = false;

    // Check obstacles, slalom gates, ramps, and near-misses
    for (const obs of this.obstacles) {
      if (obs.s < prevS - 2.5) {
        obs.passed = true;
        continue;
      }
      if (obs.s > this.skater.s + 3.0) break;

      const crossed = prevS <= obs.s + 0.9 && this.skater.s >= obs.s - 0.9;
      if (!crossed || obs.hit) continue;

      const latDist = Math.abs(this.skater.lateral - obs.lateral);
      if (obs.kind === 'slalom') {
        if (!obs.passed && latDist <= obs.halfWidth + 0.3) {
          obs.passed = true;
          this.slalomGatesHit += 1;
          this.timeBonusSec += this.tuning.downhill.slalomTimeBonusSec;
          const pts = awardComboAndFlow(this.skater, this.tuning.physics, 150, 0.14, true, events);
          events.push({
            type: 'slalom_gate',
            label: `SLALOM -${this.tuning.downhill.slalomTimeBonusSec.toFixed(1)}s`,
            points: pts,
            timestampSec: this.skater.elapsedSec,
          });
        }
      } else if (obs.kind === 'ramp') {
        if (!obs.passed && latDist <= obs.halfWidth + 0.35 && this.skater.grounded) {
          obs.passed = true;
          if (launchFromRamp(this.skater, this.tuning.physics, 1.32, events)) {
            this.moveCounts.jumpCount += 1;
          }
        }
      } else {
        const hitLat = latDist < obs.halfWidth + SKATER_RADIUS_M;
        const vertOverlap =
          this.skater.y < obs.heightTop &&
          this.skater.y + this.skater.colliderHeight > obs.heightBottom;
        if (hitLat && vertOverlap && this.skater.invulnTimer <= 0) {
          obs.hit = true;
          this.skater.invulnTimer = 0.85;
          triggerWipeout(
            this.skater,
            this.tuning.physics,
            obs.kind === 'low_bar' ? 'CLIPPED BAR' : 'APEX WIPEOUT!',
            events,
          );
          const wp = this.spline.trackToWorld(obs.s, this.skater.lateral, this.skater.y);
          this.crashHotspots.push({
            s: obs.s,
            x: wp.x,
            z: wp.z,
            reason: obs.kind,
            speed: this.skater.speed,
            curvature: frame.curvature,
          });
        } else if (
          !obs.nearMissed &&
          latDist < obs.halfWidth + this.tuning.physics.nearMissRadius &&
          !hitLat &&
          this.skater.wipeoutTimer <= 0
        ) {
          obs.nearMissed = true;
          nearMiss = true;
          this.skater.nearMissCount += 1;
          const pts = awardComboAndFlow(this.skater, this.tuning.physics, 110, 0.12, true, events);
          events.push({
            type: 'near_miss',
            label: 'CLOSE CALL!',
            points: pts,
            timestampSec: this.skater.elapsedSec,
          });
        }
      }
    }

    // Single pass to track accepted moves & forward all callouts (incl. flow_enter)
    for (const ev of events) {
      if (ev.type === 'jump') this.moveCounts.jumpCount += 1;
      if (ev.type === 'perfect_push' || ev.type === 'good_push') {
        this.moveCounts.pushOrSpinCount += 1;
      }
      if (
        ev.points > 0 ||
        ev.type === 'wipeout' ||
        ev.type === 'powerslide_start' ||
        ev.type === 'flow_enter'
      ) {
        this.pushCallout(ev);
      }
    }

    // Track 3 monotonic sector checkpoints (33%, 66%, 100%) with unified 1000ms floor
    const courseLen = this.tuning.downhill.courseLengthM;
    const sectorTargets = [courseLen / 3, (courseLen * 2) / 3, courseLen];
    const parSecPerM = 1 / 28.5;
    while (this.nextSectorIdx < sectorTargets.length && this.skater.s >= (sectorTargets[this.nextSectorIdx] ?? Infinity)) {
      const targetS = sectorTargets[this.nextSectorIdx] ?? courseLen;
      const prevSplit = this.sectorSplitsMs[this.sectorSplitsMs.length - 1] ?? 1000;
      const adjustedMs = Math.max(prevSplit, Math.round((this.skater.elapsedSec - this.timeBonusSec) * 1000));
      const parMs = Math.round(targetS * parSecPerM * 1000);
      this.sectorSplitsMs.push(adjustedMs);
      this.lastSectorDeltaMs = adjustedMs - parMs;
      this.nextSectorIdx += 1;
    }

    // Record persistent glowing powerslide skid marks
    for (let i = this.skidMarks.length - 1; i >= 0; i -= 1) {
      const m = this.skidMarks[i];
      if (!m) continue;
      m.age += dt;
      if (m.age > SKID_MAX_AGE_SEC) this.skidMarks.splice(i, 1);
    }
    this.skidAccum += dt;
    if (this.skater.powersliding && this.skater.grounded && this.skidAccum >= 0.032) {
      this.skidAccum = 0;
      const wp = this.spline.trackToWorld(this.skater.s, this.skater.lateral, 0.04);
      const heading = Math.atan2(frame.tangent.x, -frame.tangent.z) + this.skater.powerslideDir * 1.15;
      this.skidMarks.push({
        x: wp.x,
        y: wp.y,
        z: wp.z,
        heading,
        charge: Math.max(0.35, this.skater.slideCharge),
        age: 0,
      });
      if (this.skidMarks.length > 160) this.skidMarks.shift();
    }

    // Prune stale callouts
    this.callouts = this.callouts.filter((c) => this.skater.elapsedSec - c.timestampSec < 1.8);

    // Finish upon reaching bottom of descent or hitting 165s DNF cap
    if (this.skater.s >= courseLen || this.skater.elapsedSec >= 165) {
      this.finished = true;
    }

    return {
      events,
      shieldHit: false,
      nearMiss,
      finished: this.finished,
      scrapedGuardrail: physOut.scrapedGuardrail,
      startedPowerslide: physOut.startedPowerslide,
      releasedSnapBoost: physOut.releasedSnapBoost,
    };
  }

  private pushCallout(ev: TrickEvent): void {
    this.callouts.push(ev);
    if (this.callouts.length > 6) this.callouts.shift();
  }

  getObservation(): PlaytestObservation {
    const beat = this.sampleBeat();
    const peakCurv = this.spline ? this.spline.lookaheadMaxCurvature(this.skater.s, 90) : 0;
    const hazards: HazardLookahead[] = [];
    for (const obs of this.obstacles) {
      const dist = obs.s - this.skater.s;
      if (dist < -2 || dist > 62 || obs.hit) continue;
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
    return {
      mode: 'downhill',
      elapsedSec: this.skater.elapsedSec,
      durationSec: 165,
      s: this.skater.s,
      lateral: this.skater.lateral,
      trackHalfWidth: this.tuning.downhill.trackWidth * 0.5,
      x: 0,
      z: 0,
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
      beatDeltaSec: beat.beatDeltaSec,
      bpm: beat.bpm,
      hazards,
    };
  }

  getHudState(): ModeHudSnapshot {
    const courseLen = this.tuning.downhill.courseLengthM;
    return {
      mode: 'downhill',
      timeRemainingSec: Math.max(0, this.skater.elapsedSec - this.timeBonusSec),
      elapsedSec: this.skater.elapsedSec,
      progressPct: Math.min(100, (this.skater.s / courseLen) * 100),
      speedKmh: Math.round(this.skater.speed * 3.6),
      score: this.skater.score,
      combo: this.skater.combo,
      flowMeter: this.skater.flowMeter,
      flowActive: this.skater.flowActive,
      slideCharge: this.skater.slideCharge,
      powersliding: this.skater.powersliding,
      ducking: this.skater.ducking,
      grounded: this.skater.grounded,
      airSpinDeg: Math.round(Math.abs((this.skater.airSpinRad * 180) / Math.PI)),
      bpm: this.getActiveBpm(),
      waveLabel: `SECTOR ${Math.min(3, this.nextSectorIdx + 1)}/3`,
      turnWarning: this.getTurnWarning(),
      sectorSplitsMs: [...this.sectorSplitsMs],
      lastSectorDeltaMs: this.lastSectorDeltaMs,
      distanceM: Math.round(this.skater.s),
      courseLengthM: courseLen,
      callouts: this.callouts.map((c) => ({ ...c })),
    };
  }

  getRenderSnapshot(): ModeRenderSnapshot {
    const { beatPhase } = this.sampleBeat();
    const visible: ModeObstacleRender[] = [];
    for (const obs of this.obstacles) {
      const dist = obs.s - this.skater.s;
      if (dist < -18 || dist > 200) continue;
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
      mode: 'downhill',
      spline: this.spline,
      rinkHalfWidth: 0,
      rinkHalfLength: 0,
      obstacles: visible,
      rinkElements: [],
      skidMarks: this.skidMarks.map((m) => ({ ...m })),
      beatPhase,
      waveIndex: Math.min(2, this.nextSectorIdx),
    };
  }

  isFinished(): boolean {
    return this.finished;
  }

  buildResult(): RunResult {
    const s = this.skater;
    const courseLen = this.tuning.downhill.courseLengthM;
    const reachedGoal = this.skater.s >= courseLen;
    const lastSplit = this.sectorSplitsMs[this.sectorSplitsMs.length - 1] ?? 1000;
    const downhillTimeMs = Math.max(
      lastSplit,
      Math.round((s.elapsedSec - this.timeBonusSec) * 1000),
    );
    const creditsEarned = Math.max(
      25,
      Math.round(this.slalomGatesHit * 10 + s.snapBoostCount * 14 + (reachedGoal ? 75 : 20)),
    );
    return {
      mode: 'downhill',
      seed: this.seed,
      completed: reachedGoal,
      survived: reachedGoal,
      score: s.score,
      elapsedSec: s.elapsedSec,
      distanceM: s.s,
      maxSpeed: s.maxSpeed,
      maxCombo: s.maxCombo,
      flowTimePct: s.elapsedSec > 0 ? (s.flowTimeTotal / s.elapsedSec) * 100 : 0,
      powerslideCount: s.powerslideCount,
      snapBoostCount: s.snapBoostCount,
      cleanJumpCount: s.cleanJumpCount,
      perfectPushCount: s.perfectPushCount,
      nearMissCount: s.nearMissCount,
      wipeoutCount: s.wipeoutCount,
      maxSingleSpinDeg: s.maxSingleSpinDeg,
      shieldsRemaining: 0,
      crashHotspots: this.crashHotspots.map((c) => ({ ...c })),
      downhillTimeMs,
      slalomGatesHit: this.slalomGatesHit,
      sectorSplitsMs: [...this.sectorSplitsMs],
      creditsEarned,
      moveCounts: { ...this.moveCounts },
    };
  }

  auditGeometry(): GeometryAuditIssue[] {
    const issues: GeometryAuditIssue[] = [];
    const halfW = this.tuning.downhill.trackWidth * 0.5;
    const playableBound = Math.max(0, halfW - CURB_MARGIN_M);
    const maxJumpApex =
      (this.tuning.physics.jumpVelocity * this.tuning.physics.jumpVelocity) /
      (2 * this.tuning.physics.gravity);

    for (const o of this.obstacles) {
      if (!Number.isFinite(o.halfWidth) || o.halfWidth <= 0) {
        issues.push({
          code: 'INVALID_HALF_WIDTH',
          s: o.s,
          message: `${o.kind} at s=${o.s.toFixed(1)} has invalid halfWidth=${o.halfWidth}`,
        });
      }
      if (Math.abs(o.lateral) + o.halfWidth > halfW + 0.25) {
        issues.push({
          code: 'OBSTACLE_OOB',
          s: o.s,
          message: `${o.kind} #${o.id} exceeds track width (${Math.abs(o.lateral) + o.halfWidth} > ${halfW})`,
        });
      }
      if (o.kind === 'low_bar' && o.heightTop >= maxJumpApex * 0.85) {
        issues.push({
          code: 'UNJUMPABLE_LOW_BAR',
          s: o.s,
          message: `low_bar height ${o.heightTop}m approaches max jump apex ${maxJumpApex.toFixed(2)}m`,
        });
      }
      if (o.kind === 'pylon') {
        const leftClear = (o.lateral - o.halfWidth) - (-playableBound);
        const rightClear = playableBound - (o.lateral + o.halfWidth);
        if (Math.max(leftClear, rightClear) < SKATER_RADIUS_M * 1.1) {
          issues.push({
            code: 'IMPASSABLE_PYLON',
            s: o.s,
            message: `pylon #${o.id} leaves insufficient bypass clearance on trackWidth=${halfW * 2}`,
          });
        }
      }
    }

    const ramps = this.obstacles.filter((o) => o.kind === 'ramp');
    for (const r of ramps) {
      for (const o of this.obstacles) {
        if (o.id === r.id || o.kind === 'slalom') continue;
        if (o.s > r.s + 0.5 && o.s < r.s + POST_RAMP_EXCLUSION_M - 1) {
          issues.push({
            code: 'POST_RAMP_OBSTACLE',
            s: o.s,
            message: `${o.kind} at s=${o.s.toFixed(1)} violates ${POST_RAMP_EXCLUSION_M}m post-ramp exclusion`,
          });
        }
      }
    }
    return issues;
  }
}
