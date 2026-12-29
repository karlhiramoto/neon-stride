import { SeededRandom } from '../core/prng';
import {
  awardComboAndFlow,
  createInitialSkaterState,
  launchFromRamp,
  stepSkaterPhysics,
} from '../core/SkaterPhysics';
import type { TuningConfig } from '../core/TuningConfig';
import type {
  CrashHotspot,
  GameModeId,
  GeometryAuditIssue,
  InputFrame,
  JudgeScores,
  PlaytestObservation,
  RinkTargetLookahead,
  RunResult,
  SkaterState,
  SkidMarkSample,
  TrickEvent,
} from '../core/types';
import type {
  MiniGameMode,
  ModeHudSnapshot,
  ModeRenderSnapshot,
  ModeRinkElementRender,
  ModeStepEvents,
} from './MiniGameMode';

interface RibbonElement {
  id: number;
  points: Array<{ x: number; z: number }>;
  hitFlags: boolean[];
  active: boolean;
  progress: number;
}

interface ZoneElement {
  id: number;
  kind: 'launch_arc' | 'spotlight';
  x: number;
  z: number;
  radius: number;
  active: boolean;
  progress: number; // 0..1 completion
  cooldownSec: number;
}

const FIGURE_BPM = 124;
const SKID_MAX_AGE_SEC = 3.2;

export const FIGURE_GRADE_THRESHOLDS: ReadonlyArray<{ readonly grade: JudgeScores['grade']; readonly min: number }> = [
  { grade: 'S+', min: 27.5 },
  { grade: 'S', min: 24.5 },
  { grade: 'A', min: 20.5 },
  { grade: 'B', min: 15.5 },
  { grade: 'C', min: 0 },
];

export function getFigureGrade(total: number): JudgeScores['grade'] {
  if (!Number.isFinite(total)) return 'C';
  return FIGURE_GRADE_THRESHOLDS.find((tier) => total >= tier.min)?.grade ?? 'C';
}

export function formatNextRank(total: number): string {
  const bTier = FIGURE_GRADE_THRESHOLDS[FIGURE_GRADE_THRESHOLDS.length - 2];
  const fallback = bTier ? `${bTier.grade} +${bTier.min.toFixed(1)}` : 'B +0.0';
  if (!Number.isFinite(total)) return fallback;
  for (let i = 0; i < FIGURE_GRADE_THRESHOLDS.length; i += 1) {
    const tier = FIGURE_GRADE_THRESHOLDS[i];
    if (tier && total >= tier.min) {
      if (i === 0) return `MAX ${tier.grade}`;
      const next = FIGURE_GRADE_THRESHOLDS[i - 1];
      if (!next) return `MAX ${tier.grade}`;
      return `${next.grade} +${(next.min - total).toFixed(1)}`;
    }
  }
  return fallback;
}

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

function round1(v: number): number {
  return Math.round(v * 10) / 10;
}

export class FigureFreestyleMode implements MiniGameMode {
  readonly id: GameModeId = 'figure';
  tuning!: TuningConfig;
  skater!: SkaterState;
  readonly spline = null;

  private seed = 1;
  private rng = new SeededRandom(1);
  private ribbons: RibbonElement[] = [];
  private activeRibbonIdx = 0;
  private zones: ZoneElement[] = [];
  private skidMarks: SkidMarkSample[] = [];
  private crashHotspots: CrashHotspot[] = [];
  private callouts: TrickEvent[] = [];
  private finished = false;
  private beatAccumSec = 0;
  private skidAccum = 0;

  private ribbonsCompleted = 0;
  private ribbonNodesHit = 0;
  private totalRibbonNodes = 1;
  private spotlightSpinSec = 0;
  private finaleActive = false;
  private finaleTriggered = false;
  private wallHits = 0;
  private launchBoostsHit = 0;
  private highSpinJumpCount = 0;

  private moveCounts = {
    carveFrames: 0,
    jumpCount: 0,
    duckFrames: 0,
    powerslideCount: 0,
    pushOrSpinCount: 0,
  };

  init(seed: number, tuning: TuningConfig): void {
    this.seed = seed >>> 0;
    this.rng = new SeededRandom(this.seed ^ 0x5f3759df);
    this.tuning = tuning;
    this.skater = createInitialSkaterState('rink', tuning.physics.baseSpeed);
    this.skater.x = 0;
    this.skater.z = Math.min(8, tuning.figure.rinkHalfLength * 0.48);
    this.skater.heading = 0;
    this.skater.speed = Math.max(9.5, tuning.physics.baseSpeed * 0.56);
    this.skater.forwardVelX = 0;
    this.skater.forwardVelZ = -this.skater.speed;

    this.skidMarks = [];
    this.crashHotspots = [];
    this.callouts = [];
    this.finished = false;
    this.beatAccumSec = 0;
    this.skidAccum = 0;

    this.ribbonsCompleted = 0;
    this.ribbonNodesHit = 0;
    this.spotlightSpinSec = 0;
    this.finaleActive = false;
    this.finaleTriggered = false;
    this.wallHits = 0;
    this.launchBoostsHit = 0;
    this.highSpinJumpCount = 0;
    this.moveCounts = {
      carveFrames: 0,
      jumpCount: 0,
      duckFrames: 0,
      powerslideCount: 0,
      pushOrSpinCount: 0,
    };

    this.buildChoreography();
  }

  private buildChoreography(): void {
    const rx = Math.max(6, this.tuning.figure.rinkHalfWidth - 5.5);
    const rz = Math.max(5, this.tuning.figure.rinkHalfLength - 4.5);
    const phase = this.rng.range(0, Math.PI * 2);

    // 1. Figure-8 Ribbon
    const fig8Pts: Array<{ x: number; z: number }> = [];
    const n8 = 18;
    for (let i = 0; i < n8; i += 1) {
      const t = (i / n8) * Math.PI * 2 + phase * 0.15;
      fig8Pts.push({
        x: Math.sin(t) * rx * 0.82,
        z: Math.sin(t * 2) * rz * 0.72,
      });
    }

    // 2. Wide Sweeping Oval Ribbon
    const ovalPts: Array<{ x: number; z: number }> = [];
    const nOval = 16;
    for (let i = 0; i < nOval; i += 1) {
      const t = (i / nOval) * Math.PI * 2;
      ovalPts.push({
        x: Math.cos(t) * rx * 0.9,
        z: Math.sin(t) * rz * 0.85,
      });
    }

    // 3. Diagonal Star / S-Arc Ribbon
    const arcPts: Array<{ x: number; z: number }> = [];
    const nArc = 14;
    for (let i = 0; i < nArc; i += 1) {
      const u = i / (nArc - 1);
      arcPts.push({
        x: (-0.82 + u * 1.64) * rx,
        z: Math.sin(u * Math.PI * 2) * rz * 0.7,
      });
    }

    this.ribbons = [fig8Pts, ovalPts, arcPts].map((points, idx) => ({
      id: idx + 1,
      points,
      hitFlags: points.map(() => false),
      active: idx === 0,
      progress: 0,
    }));
    this.activeRibbonIdx = 0;
    this.totalRibbonNodes = this.ribbons.reduce((acc, r) => acc + r.points.length, 0);

    // Choreography Zones: 2 Jump-Spin Launch Arcs + 2 Pulsing Spotlight Spin Rings
    const lx = rx * 0.52;
    const lz = rz * 0.35;
    this.zones = [
      {
        id: 101,
        kind: 'launch_arc',
        x: -lx,
        z: -lz,
        radius: 3.1,
        active: true,
        progress: 0,
        cooldownSec: 0,
      },
      {
        id: 102,
        kind: 'launch_arc',
        x: lx,
        z: lz,
        radius: 3.1,
        active: true,
        progress: 0,
        cooldownSec: 0,
      },
      {
        id: 201,
        kind: 'spotlight',
        x: this.rng.range(-4, 4),
        z: -rz * 0.45,
        radius: this.tuning.figure.spinZoneRadius,
        active: true,
        progress: 0,
        cooldownSec: 0,
      },
      {
        id: 202,
        kind: 'spotlight',
        x: this.rng.range(-4, 4),
        z: rz * 0.42,
        radius: this.tuning.figure.spinZoneRadius,
        active: true,
        progress: 0,
        cooldownSec: 0,
      },
    ];
  }

  private getBeatDeltaSec(): number {
    const beatPeriod = 60 / FIGURE_BPM;
    const pos = this.beatAccumSec % beatPeriod;
    return Math.min(pos, beatPeriod - pos);
  }

  private isInSpotlight(): boolean {
    if (this.finaleActive) return false;
    return this.zones.some(
      (z) =>
        z.kind === 'spotlight' &&
        z.active &&
        Math.hypot(this.skater.x - z.x, this.skater.z - z.z) <= z.radius,
    );
  }

  private isInFinaleZone(): boolean {
    return (
      Math.hypot(this.skater.x, this.skater.z) <= this.tuning.figure.finaleZoneRadius
    );
  }

  step(dt: number, input: InputFrame): ModeStepEvents {
    if (this.finished) {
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
    const inSpotlight = this.isInSpotlight();

    // Update finale activation in final 10 seconds
    const remainingSec = Math.max(0, this.tuning.figure.durationSec - this.skater.elapsedSec);
    if (!this.finaleActive && remainingSec <= 10) {
      this.finaleActive = true;
      this.pushCallout({
        type: 'finale_stop',
        label: 'FINALE: SLIDE CENTER!',
        points: 0,
        timestampSec: this.skater.elapsedSec,
      });
    }

    // Track move diversity inputs (gated on accepted skater states below)
    if (this.skater.wipeoutTimer <= 0 && Math.abs(input.steer) > 0.25) {
      this.moveCounts.carveFrames += 1;
    }

    // Gentle skating target cruise inside open rink
    const physOut = stepSkaterPhysics(this.skater, input, {
      dt,
      tuning: this.tuning.physics,
      rinkHalfWidth: this.tuning.figure.rinkHalfWidth,
      rinkHalfLength: this.tuning.figure.rinkHalfLength,
      beatDeltaSec: this.getBeatDeltaSec(),
      beatWindowSec: 0.16,
      inSpotlight,
      targetCruiseSpeed: Math.max(10.5, this.tuning.physics.baseSpeed * 0.68),
    });

    if (physOut.hitRinkWall) {
      this.wallHits += 1;
    }
    if (physOut.startedPowerslide) this.moveCounts.powerslideCount += 1;
    if (this.skater.ducking) this.moveCounts.duckFrames += 1;

    const events = [...physOut.events];
    for (const ev of events) {
      if (ev.type === 'jump') this.moveCounts.jumpCount += 1;
      if (ev.type === 'clean_land' && (ev.magnitude ?? 0) >= 540) {
        this.highSpinJumpCount += 1;
      }
      if (ev.type === 'perfect_push' || ev.type === 'good_push' || ev.type === 'spotlight_spin') {
        this.moveCounts.pushOrSpinCount += 1;
      }
      if (ev.type === 'wipeout') {
        this.crashHotspots.push({
          s: this.skater.distanceM,
          x: this.skater.x,
          z: this.skater.z,
          reason: ev.label,
          speed: this.skater.speed,
          curvature: 0,
        });
      }
      if (ev.points > 0 || ev.type === 'wipeout' || ev.type === 'powerslide_start') {
        this.pushCallout(ev);
      }
    }

    // Cool down launch zones
    for (const z of this.zones) {
      if (z.cooldownSec > 0) z.cooldownSec = Math.max(0, z.cooldownSec - dt);
    }

    // Check Floor Flow Ribbon tracing
    const ribbon = this.ribbons[this.activeRibbonIdx];
    if (ribbon) {
      const tol = this.tuning.figure.ribbonWidth;
      let hitAny = 0;
      for (let i = 0; i < ribbon.points.length; i += 1) {
        if (ribbon.hitFlags[i]) {
          hitAny += 1;
          continue;
        }
        const pt = ribbon.points[i];
        if (pt && Math.hypot(this.skater.x - pt.x, this.skater.z - pt.z) <= tol) {
          ribbon.hitFlags[i] = true;
          hitAny += 1;
          this.ribbonNodesHit += 1;
          const pts = awardComboAndFlow(
            this.skater,
            this.tuning.physics,
            65,
            0.065,
            true,
            events,
          );
          if (hitAny === ribbon.points.length) {
            ribbon.active = false;
            this.ribbonsCompleted += 1;
            const bonus = awardComboAndFlow(
              this.skater,
              this.tuning.physics,
              420,
              0.24,
              true,
              events,
            );
            const ev: TrickEvent = {
              type: 'ribbon_hit',
              label: `RIBBON #${ribbon.id} COMPLETE!`,
              points: bonus,
              timestampSec: this.skater.elapsedSec,
            };
            events.push(ev);
            this.pushCallout(ev);
            this.activeRibbonIdx = (this.activeRibbonIdx + 1) % this.ribbons.length;
            const nextRibbon = this.ribbons[this.activeRibbonIdx];
            if (nextRibbon) {
              nextRibbon.hitFlags.fill(false);
              nextRibbon.active = true;
              nextRibbon.progress = 0;
            }
          } else if (hitAny % 3 === 0) {
            const ev: TrickEvent = {
              type: 'ribbon_hit',
              label: 'FLOW RIBBON',
              points: pts,
              timestampSec: this.skater.elapsedSec,
            };
            events.push(ev);
            this.pushCallout(ev);
          }
        }
      }
      ribbon.progress = hitAny / Math.max(1, ribbon.points.length);
    }

    // Check Jump-Spin Launch Arcs & Spotlight Spin Rings
    for (const z of this.zones) {
      if (!z.active) continue;
      const dist = Math.hypot(this.skater.x - z.x, this.skater.z - z.z);
      if (z.kind === 'launch_arc') {
        if (dist <= z.radius && z.cooldownSec <= 0 && (input.jumpPressed || (!this.skater.grounded && this.skater.vy > 6.5))) {
          const launched = launchFromRamp(this.skater, this.tuning.physics, 1.28, events);
          if (launched) {
            z.cooldownSec = 4.5;
            this.launchBoostsHit += 1;
            const ev: TrickEvent = {
              type: 'ramp_launch',
              label: 'AXEL LAUNCH ARC!',
              points: 200,
              timestampSec: this.skater.elapsedSec,
            };
            this.skater.score += 200;
            events.push(ev);
            this.pushCallout(ev);
          }
        }
      } else if (z.kind === 'spotlight' && !this.finaleActive) {
        if (dist <= z.radius && this.skater.grounded && (input.spinDir !== 0 || this.skater.spinRpm > 40)) {
          this.spotlightSpinSec += dt;
          z.progress = clamp(z.progress + dt * 0.42, 0, 1);
          if (z.progress >= 1) {
            z.progress = 0;
            const pts = awardComboAndFlow(
              this.skater,
              this.tuning.physics,
              320,
              0.22,
              true,
              events,
            );
            const ev: TrickEvent = {
              type: 'spotlight_spin',
              label: 'SPOTLIGHT SPIN!',
              points: pts,
              timestampSec: this.skater.elapsedSec,
              magnitude: Math.round(this.skater.spinRpm),
            };
            events.push(ev);
            this.pushCallout(ev);
          }
        }
      }
    }

    // Check Final-10s Golden Powerslide Finale Stop
    if (
      this.finaleActive &&
      !this.finaleTriggered &&
      this.isInFinaleZone() &&
      this.skater.powersliding
    ) {
      this.finaleTriggered = true;
      const pts = awardComboAndFlow(
        this.skater,
        this.tuning.physics,
        950,
        0.5,
        true,
        events,
      );
      const ev: TrickEvent = {
        type: 'finale_stop',
        label: 'FINALE STOP!!',
        points: pts,
        timestampSec: this.skater.elapsedSec,
      };
      events.push(ev);
      this.pushCallout(ev);
    }

    // Record glowing blade carve & powerslide skid marks
    for (let i = this.skidMarks.length - 1; i >= 0; i -= 1) {
      const m = this.skidMarks[i];
      if (!m) continue;
      m.age += dt;
      if (m.age > SKID_MAX_AGE_SEC) {
        this.skidMarks.splice(i, 1);
      }
    }
    this.skidAccum += dt;
    const emitEvery = this.skater.powersliding ? 0.032 : 0.095;
    if (this.skater.grounded && this.skidAccum >= emitEvery) {
      this.skidAccum = 0;
      this.skidMarks.push({
        x: this.skater.x,
        y: 0.04,
        z: this.skater.z,
        heading: this.skater.heading,
        charge: this.skater.powersliding ? Math.max(0.4, this.skater.slideCharge) : 0.22,
        age: 0,
      });
      if (this.skidMarks.length > 160) {
        this.skidMarks.shift();
      }
    }

    // Prune callouts older than 1.8s
    this.callouts = this.callouts.filter((c) => this.skater.elapsedSec - c.timestampSec < 1.8);

    // Finish routine at 75s
    if (this.skater.elapsedSec >= this.tuning.figure.durationSec) {
      this.finished = true;
    }

    return {
      events,
      shieldHit: false,
      nearMiss: false,
      finished: this.finished,
      scrapedGuardrail: physOut.hitRinkWall,
      startedPowerslide: physOut.startedPowerslide,
      releasedSnapBoost: physOut.releasedSnapBoost,
    };
  }

  private pushCallout(ev: TrickEvent): void {
    this.callouts.push(ev);
    if (this.callouts.length > 6) this.callouts.shift();
  }

  private computeJudgeScores(): JudgeScores {
    const s = this.skater;
    const deductions = round1(s.wipeoutCount * this.tuning.figure.fallPenaltyTech);
    const techRaw =
      1.9 +
      Math.min(1.2, s.cleanJumpCount * 0.12) +
      Math.min(3.4, s.maxSingleSpinDeg / 210) +
      Math.min(2.2, this.highSpinJumpCount * 0.65) +
      Math.min(1.4, this.spotlightSpinSec * 0.40) +
      Math.min(1.2, this.launchBoostsHit * 0.35) +
      (this.finaleTriggered ? 0.85 : 0) -
      deductions;
    const technical = round1(clamp(techRaw, 1.0, 10.0));

    const flowPct = s.elapsedSec > 0 ? (s.flowTimeTotal / s.elapsedSec) * 100 : 0;
    const nodeRatio = clamp(this.ribbonNodesHit / Math.max(1, this.totalRibbonNodes * 0.72), 0, 1);
    const flowRaw =
      2.6 +
      nodeRatio * 3.0 +
      Math.min(2.2, this.ribbonsCompleted * 0.75) +
      Math.min(1.8, flowPct * 0.04) +
      Math.min(1.4, s.perfectPushCount * 0.08) +
      Math.min(1.4, s.snapBoostCount * 0.35) -
      Math.min(1.6, this.wallHits * 0.14);
    const flow = round1(clamp(flowRaw, 1.0, 10.0));

    const diversityCount =
      (this.moveCounts.jumpCount > 0 ? 1 : 0) +
      (this.moveCounts.powerslideCount > 0 ? 1 : 0) +
      (this.spotlightSpinSec > 0.25 ? 1 : 0) +
      (this.ribbonNodesHit >= 3 ? 1 : 0) +
      (this.launchBoostsHit > 0 ? 1 : 0);
    const styleRaw =
      1.8 +
      diversityCount * 0.68 +
      Math.min(2.0, s.maxCombo * 0.07) +
      Math.min(1.2, s.powerslideCount * 0.22) +
      Math.min(1.0, s.snapBoostCount * 0.25) +
      (s.wipeoutCount === 0 ? 0.5 : 0) +
      (this.finaleTriggered ? 0.9 : 0) -
      Math.min(1.6, s.wipeoutCount * 0.4);
    const style = round1(clamp(styleRaw, 1.0, 10.0));

    const total = round1(clamp(technical + flow + style, 3.0, 30.0));
    const grade = getFigureGrade(total);
    return { technical, flow, style, total, grade, deductions };
  }

  getObservation(): PlaytestObservation {
    const beatPeriod = 60 / FIGURE_BPM;
    const hw = this.tuning.figure.rinkHalfWidth;
    const hl = this.tuning.figure.rinkHalfLength;
    const inSpotlight = this.isInSpotlight();
    const inFinaleZone = this.isInFinaleZone();

    let rinkTarget: RinkTargetLookahead | undefined;
    if (this.finaleActive && !this.finaleTriggered) {
      rinkTarget = {
        kind: 'finale',
        x: 0,
        z: 0,
        radius: this.tuning.figure.finaleZoneRadius,
        distance: Math.hypot(this.skater.x, this.skater.z),
      };
    } else if (inSpotlight) {
      const spot = this.zones.find(
        (z) =>
          z.kind === 'spotlight' &&
          Math.hypot(this.skater.x - z.x, this.skater.z - z.z) <= z.radius,
      );
      if (spot) {
        rinkTarget = {
          kind: 'spotlight',
          x: spot.x,
          z: spot.z,
          radius: spot.radius,
          distance: Math.hypot(this.skater.x - spot.x, this.skater.z - spot.z),
        };
      }
    } else {
      const ribbon = this.ribbons[this.activeRibbonIdx];
      const nextPtIdx = ribbon ? ribbon.hitFlags.findIndex((h) => !h) : -1;
      const nextPt = ribbon && nextPtIdx >= 0 ? ribbon.points[nextPtIdx] : undefined;
      const arc = this.zones.find(
        (z) =>
          z.kind === 'launch_arc' &&
          z.active &&
          z.cooldownSec <= 0 &&
          Math.hypot(this.skater.x - z.x, this.skater.z - z.z) < 8.5,
      );
      if (arc && (!nextPt || Math.hypot(this.skater.x - arc.x, this.skater.z - arc.z) < 6.0)) {
        rinkTarget = {
          kind: 'launch_arc',
          x: arc.x,
          z: arc.z,
          radius: arc.radius,
          distance: Math.hypot(this.skater.x - arc.x, this.skater.z - arc.z),
        };
      } else if (nextPt) {
        rinkTarget = {
          kind: 'ribbon',
          x: nextPt.x,
          z: nextPt.z,
          radius: this.tuning.figure.ribbonWidth,
          distance: Math.hypot(this.skater.x - nextPt.x, this.skater.z - nextPt.z),
        };
      }
    }

    return {
      mode: 'figure',
      elapsedSec: this.skater.elapsedSec,
      durationSec: this.tuning.figure.durationSec,
      s: this.skater.distanceM,
      lateral: 0,
      trackHalfWidth: hw,
      x: this.skater.x,
      z: this.skater.z,
      heading: this.skater.heading,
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
      upcomingCurvature: 0,
      maxAbsCurvatureAhead: 0,
      beatDeltaSec: this.getBeatDeltaSec() % beatPeriod,
      bpm: FIGURE_BPM,
      hazards: [],
      rinkTarget,
      inSpotlight,
      inFinaleZone,
      finaleActive: this.finaleActive,
      rinkHalfWidth: hw,
      rinkHalfLength: hl,
    };
  }

  getHudState(): ModeHudSnapshot {
    const remaining = Math.max(0, this.tuning.figure.durationSec - this.skater.elapsedSec);
    return {
      mode: 'figure',
      timeRemainingSec: remaining,
      elapsedSec: this.skater.elapsedSec,
      progressPct: Math.min(100, (this.skater.elapsedSec / this.tuning.figure.durationSec) * 100),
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
      bpm: FIGURE_BPM,
      waveLabel: this.finaleActive ? 'FINALE STOP' : `RIBBON ${this.ribbonsCompleted + 1}`,
      finaleActive: this.finaleActive,
      spinRpm: Math.round(this.skater.spinRpm),
      distanceM: Math.round(this.skater.distanceM),
      callouts: [...this.callouts],
    };
  }

  getRenderSnapshot(): ModeRenderSnapshot {
    const beatPeriod = 60 / FIGURE_BPM;
    const rinkElements: ModeRinkElementRender[] = [];

    for (const r of this.ribbons) {
      if (!r.active) continue;
      rinkElements.push({
        kind: 'ribbon',
        points: r.points.map((p) => ({ x: p.x, z: p.z })),
        closed: r.id !== 3,
        x: 0,
        z: 0,
        radius: this.tuning.figure.ribbonWidth,
        active: true,
        progress: r.progress,
      });
    }
    for (const z of this.zones) {
      rinkElements.push({
        kind: z.kind,
        points: [],
        x: z.x,
        z: z.z,
        radius: z.radius,
        active: z.kind === 'spotlight' ? z.active && !this.finaleActive : z.active && z.cooldownSec <= 0,
        progress: z.progress,
      });
    }
    if (this.finaleActive) {
      rinkElements.push({
        kind: 'finale',
        points: [],
        x: 0,
        z: 0,
        radius: this.tuning.figure.finaleZoneRadius,
        active: !this.finaleTriggered,
        progress: this.finaleTriggered ? 1 : 0,
      });
    }

    return {
      mode: 'figure',
      spline: null,
      rinkHalfWidth: this.tuning.figure.rinkHalfWidth,
      rinkHalfLength: this.tuning.figure.rinkHalfLength,
      obstacles: [],
      rinkElements,
      skidMarks: this.skidMarks.map((m) => ({ ...m })),
      beatPhase: (this.beatAccumSec % beatPeriod) / beatPeriod,
      waveIndex: this.finaleActive ? 2 : 0,
    };
  }

  isFinished(): boolean {
    return this.finished;
  }

  buildResult(): RunResult {
    const s = this.skater;
    const judgeScores = this.computeJudgeScores();
    const creditsEarned = Math.max(
      25,
      Math.round(judgeScores.total * 6 + s.cleanJumpCount * 6 + (this.finaleTriggered ? 45 : 0)),
    );
    return {
      mode: 'figure',
      seed: this.seed,
      completed: this.finished,
      survived: true,
      score: s.score,
      elapsedSec: s.elapsedSec,
      distanceM: s.distanceM,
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
      judgeScores,
      finaleStopTriggered: this.finaleTriggered,
      creditsEarned,
      moveCounts: { ...this.moveCounts },
    };
  }

  auditGeometry(): GeometryAuditIssue[] {
    const issues: GeometryAuditIssue[] = [];
    const hw = this.tuning.figure.rinkHalfWidth;
    const hl = this.tuning.figure.rinkHalfLength;
    for (const r of this.ribbons) {
      if (r.points.length < 3) {
        issues.push({ code: 'RIBBON_TOO_SHORT', s: r.id, message: `Ribbon ${r.id} has < 3 points` });
      }
      for (const p of r.points) {
        if (!Number.isFinite(p.x) || !Number.isFinite(p.z) || Math.abs(p.x) > hw || Math.abs(p.z) > hl) {
          issues.push({ code: 'RIBBON_OOB', s: r.id, message: `Ribbon ${r.id} point out of rink bounds` });
        }
      }
    }
    for (const z of this.zones) {
      if (Math.abs(z.x) + z.radius > hw + 1 || Math.abs(z.z) + z.radius > hl + 1) {
        issues.push({ code: 'ZONE_OOB', s: z.id, message: `Zone ${z.id} exceeds rink bounds` });
      }
    }
    return issues;
  }
}
