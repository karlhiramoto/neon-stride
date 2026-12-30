import * as THREE from 'three';
import type { TrackFrame } from '../core/TrackSpline';
import type { SkaterState } from '../core/types';

export interface CameraRigContext {
  width: number;
  height: number;
  dt: number;
  skater: SkaterState;
  trackFrame: TrackFrame | null;
  reducedMotion: boolean;
  attractMode: boolean;
  attractPaused: boolean;
  garageMode: boolean;
  resultsMode?: boolean;
  elapsedSec: number;
}

/**
 * Aspect-aware FOV compensating camera rig.
 * Keeps target horizontal framing consistent across Portrait (390x844),
 * Landscape (844x390), and Desktop (1280x800) with zero lane cropping
 * or stretch during mid-run phone rotations.
 */
export class CameraRig {
  readonly camera: THREE.PerspectiveCamera;
  private currentPos = new THREE.Vector3(0, 4.5, 9);
  private currentLook = new THREE.Vector3(0, 1.4, -12);
  private currentBank = 0;
  private shakeTime = 0;
  private shakeAmp = 0;
  private attractAngle = 0;
  private garageAngle = 0;
  private wasGarageMode = false;
  private baseTargetHFovDeg = 78;

  private readonly scratchPos = new THREE.Vector3();
  private readonly scratchLook = new THREE.Vector3();
  private readonly scratchUp = new THREE.Vector3();
  private readonly scratchRight = new THREE.Vector3();
  private readonly scratchFwd = new THREE.Vector3();
  private readonly scratchBase = new THREE.Vector3();
  private readonly scratchShake = new THREE.Vector3();

  constructor(width: number, height: number) {
    const safeAspect = Math.max(0.35, Math.min(3.5, Math.max(1, width) / Math.max(1, height)));
    this.camera = new THREE.PerspectiveCamera(60, safeAspect, 0.2, 650);
    this.updateAspect(width, height);
  }

  triggerShake(amplitude: number, durationSec: number): void {
    this.shakeAmp = Math.max(this.shakeAmp, amplitude);
    this.shakeTime = Math.max(this.shakeTime, durationSec);
  }

  snapImmediate(pos: THREE.Vector3, look: THREE.Vector3): void {
    this.currentPos.copy(pos);
    this.currentLook.copy(look);
    this.camera.position.copy(pos);
    this.camera.lookAt(look);
  }

  computeVerticalFovDeg(aspect: number, speedKickDeg: number): number {
    const safeAspect = Math.max(0.35, Math.min(3.5, aspect));
    const hFovRad = ((this.baseTargetHFovDeg + speedKickDeg) * Math.PI) / 180;
    const vFovRad = 2 * Math.atan(Math.tan(hFovRad / 2) / safeAspect);
    const vFovDeg = (vFovRad * 180) / Math.PI;
    // Clamp cleanly for portrait phones (wider vertical view) and ultra-wide landscape
    return Math.max(48, Math.min(78, vFovDeg));
  }

  updateAspect(width: number, height: number, speedKickDeg = 0): void {
    const safeAspect = Math.max(0.35, Math.min(3.5, Math.max(1, width) / Math.max(1, height)));
    this.camera.aspect = safeAspect;
    this.camera.fov = this.computeVerticalFovDeg(safeAspect, speedKickDeg);
    this.camera.updateProjectionMatrix();
  }

  update(ctx: CameraRigContext): void {
    const { dt, width, height, skater, trackFrame, reducedMotion, attractMode, attractPaused, garageMode, resultsMode } = ctx;
    const aspect = Math.max(0.35, Math.min(3.5, Math.max(1, width) / Math.max(1, height)));
    const isPortrait = aspect < 0.9;

    const speedRatio = Math.max(0, Math.min(1.4, (skater.speed - 18) / 24));
    const speedKickDeg = reducedMotion ? 0 : speedRatio * 9 + (skater.snapBoostTimer > 0 ? 8.5 : 0);
    const targetVFov = this.computeVerticalFovDeg(aspect, speedKickDeg);
    if (Math.abs(this.camera.fov - targetVFov) > 0.05 || Math.abs(this.camera.aspect - aspect) > 1e-4) {
      this.camera.fov += (targetVFov - this.camera.fov) * Math.min(1, dt * 8);
      this.camera.aspect = aspect;
      this.camera.updateProjectionMatrix();
    }

    const desiredPos = this.scratchPos;
    const desiredLook = this.scratchLook;
    let desiredBank = 0;

    if (!garageMode) {
      this.wasGarageMode = false;
    }

    if (garageMode) {
      if (!this.wasGarageMode) {
        this.garageAngle = 0;
      }
      this.wasGarageMode = true;
      if (!attractPaused && !reducedMotion) {
        this.garageAngle += dt * 0.35;
      }
      // Side-3/4 hero angle keeps inline wheels, dynamic stride, mountains & sunset framed together
      const showcaseAngle = this.garageAngle + 1.02;
      const dist = isPortrait ? 5.8 : 5.4;
      const camX = Math.sin(showcaseAngle) * dist;
      const camZ = Math.cos(showcaseAngle) * dist;
      desiredPos.set(camX, isPortrait ? 1.65 : 1.52, camZ);
      desiredLook.set(0, aspect < 1.15 ? 0.35 : 0.78, 0);
      if (aspect >= 1.15) {
        // Frame full head-to-wheel skater silhouette in left-center showcase opposite docked Garage panel
        const fwd = this.scratchFwd.set(-camX, 0, -camZ).normalize();
        const right = this.scratchRight.crossVectors(fwd, THREE.Object3D.DEFAULT_UP).normalize();
        desiredLook.addScaledVector(right, 1.45);
      }
    } else if (attractMode) {
      if (!attractPaused && !reducedMotion) {
        this.attractAngle += dt * 0.22;
      }
      const sway = Math.sin(this.attractAngle) * (isPortrait ? 2.2 : 3.6);
      if (trackFrame) {
        const up = this.scratchUp.set(trackFrame.up.x, trackFrame.up.y, trackFrame.up.z);
        const right = this.scratchRight.set(trackFrame.right.x, trackFrame.right.y, trackFrame.right.z);
        const fwd = this.scratchFwd.set(trackFrame.tangent.x, trackFrame.tangent.y, trackFrame.tangent.z);
        const base = this.scratchBase.set(trackFrame.pos.x, trackFrame.pos.y, trackFrame.pos.z);
        desiredPos
          .copy(base)
          .addScaledVector(fwd, isPortrait ? -12.5 : -10.4)
          .addScaledVector(right, sway)
          .addScaledVector(up, isPortrait ? 3.9 : 3.2);
        desiredLook.copy(base).addScaledVector(fwd, 28).addScaledVector(up, isPortrait ? -0.9 : -0.15);
      } else {
        desiredPos.set(sway, 4.5, 11);
        desiredLook.set(0, 1.8, -20);
      }
    } else if (resultsMode && skater.mode === 'rink') {
      // Elevated stadium panorama behind the post-run scorecard (eliminates near-plane ring bloom flare)
      desiredPos.set(0, isPortrait ? 13.5 : 10.5, isPortrait ? 28.0 : 24.5);
      desiredLook.set(0, 1.8, -4.0);
    } else if (skater.mode === 'rink') {
      // Choreographed broadcast stage camera keeping skater framed clear of rhythm highway
      const move = skater.danceMove ?? 'glide';
      const isFinale = move === 'finale_pose';
      const isSpin = move === 'spotlight_spin';
      const isJump = move === 'axel_jump';

      const baseDist = isPortrait ? 11.4 : 9.4;
      const distBack = isFinale ? 6.6 : isSpin ? 8.2 : isJump ? baseDist + 1.4 : baseDist;
      const heightUp = isFinale ? 2.6 : isSpin ? 3.8 : (isPortrait ? 4.4 : 3.6) + skater.y * 0.48;

      let camAngle = skater.heading;
      if (isSpin && !reducedMotion) {
        camAngle = skater.heading + Math.sin(ctx.elapsedSec * 1.15) * 0.85;
      } else if (isFinale) {
        // Heroic low sunset-backed angle facing the skater's front salute
        camAngle = skater.heading + Math.PI;
      }
      const fx = Math.sin(camAngle);
      const fz = -Math.cos(camAngle);
      const rightX = Math.cos(camAngle);
      const rightZ = Math.sin(camAngle);

      desiredPos.set(skater.x - fx * distBack, skater.y + heightUp, skater.z - fz * distBack);
      // Offset framing so skater sits in upper 55% on Portrait (clear of bottom highway)
      // and slightly left-of-center on Desktop (clear of right-docked rhythm rail)
      const desktopRightShift = aspect >= 1.15 && !isFinale ? 1.55 : 0;
      const portraitLookY = isPortrait ? -0.95 : 1.15;
      desiredLook.set(
        skater.x + fx * (isFinale ? 0.5 : 5.2) + rightX * desktopRightShift,
        skater.y + (isFinale ? 1.2 : portraitLookY),
        skater.z + fz * (isFinale ? 0.5 : 5.2) + rightZ * desktopRightShift,
      );
    } else if (trackFrame) {
      // Curved & sloped spline chase camera with portrait pullback compensation
      const pos = this.scratchBase.set(trackFrame.pos.x, trackFrame.pos.y, trackFrame.pos.z);
      const fwd = this.scratchFwd.set(trackFrame.tangent.x, trackFrame.tangent.y, trackFrame.tangent.z);
      const right = this.scratchRight.set(trackFrame.right.x, trackFrame.right.y, trackFrame.right.z);
      const up = this.scratchUp.set(trackFrame.up.x, trackFrame.up.y, trackFrame.up.z);

      const isWideShort = aspect > 1.75;
      const distBack = (isPortrait ? 9.6 : isWideShort ? 8.8 : 7.6) + speedRatio * 1.4;
      const heightUp = (isPortrait ? 4.1 : isWideShort ? 3.25 : 3.35) + skater.y * 0.45;
      const latOffset = skater.lateral * (isPortrait ? 0.62 : 0.76);

      desiredPos
        .copy(pos)
        .addScaledVector(right, latOffset)
        .addScaledVector(up, heightUp)
        .addScaledVector(fwd, -distBack);

      desiredLook
        .copy(pos)
        .addScaledVector(right, skater.lateral * 0.35)
        .addScaledVector(up, (isWideShort ? 1.05 : 1.35) + skater.y * 0.25)
        .addScaledVector(fwd, 22);

      desiredBank = reducedMotion
        ? 0
        : -skater.leanAngle * 0.14 - trackFrame.bankAngle * 0.35;
    }

    const followRate = Math.min(1, dt * (garageMode ? 12 : attractMode ? 3.5 : 9.5));
    this.currentPos.lerp(desiredPos, followRate);
    this.currentLook.lerp(desiredLook, followRate);
    this.currentBank += (desiredBank - this.currentBank) * Math.min(1, dt * 8);

    const shakeOffset = this.scratchShake.set(0, 0, 0);
    if (this.shakeTime > 0 && !reducedMotion) {
      this.shakeTime = Math.max(0, this.shakeTime - dt);
      const falloff = Math.min(1, this.shakeTime * 8);
      shakeOffset.set(
        Math.sin(ctx.elapsedSec * 57) * this.shakeAmp * falloff,
        Math.cos(ctx.elapsedSec * 63) * this.shakeAmp * falloff * 0.7,
        0,
      );
      if (this.shakeTime <= 0) this.shakeAmp = 0;
    }

    this.camera.position.copy(this.currentPos).add(shakeOffset);
    if (trackFrame && !garageMode && !attractMode && skater.mode === 'spline') {
      const up = this.scratchUp.set(trackFrame.up.x, trackFrame.up.y, trackFrame.up.z);
      const right = this.scratchRight.set(trackFrame.right.x, trackFrame.right.y, trackFrame.right.z);
      up.addScaledVector(right, this.currentBank).normalize();
      this.camera.up.copy(up);
    } else {
      this.camera.up.set(0, 1, 0);
    }
    this.camera.lookAt(this.currentLook);
  }
}
