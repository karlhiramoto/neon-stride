import * as THREE from 'three';
import {
  FIXED_DT,
  type PaletteId,
  type SkateStyleId,
  type SkaterState,
  type TrailStyleId,
} from '../core/types';
import {
  RIG_ANKLE_HEIGHT,
  RIG_FOREARM_LEN,
  RIG_HIP_X,
  RIG_HIP_Y,
  RIG_SHIN_LEN,
  RIG_THIGH_LEN,
  RIG_UPPER_ARM_LEN,
  computeGhostPose,
  computeSkaterPose,
  createNeutralRigPose,
  dampSkaterRigPose,
  groundPose,
  type SkaterRigPose,
} from './SkatingKinematics';

export interface PaletteColors {
  primary: number;
  secondary: number;
  accent: number;
  cssPrimary: string;
}

export const PALETTE_MAP: Record<PaletteId, PaletteColors> = {
  cyber_cyan: {
    primary: 0x00f5ff,
    secondary: 0xff2bd6,
    accent: 0xbef8ff,
    cssPrimary: '#00f5ff',
  },
  vapor_magenta: {
    primary: 0xff2bd6,
    secondary: 0x7b2cff,
    accent: 0xffb8f2,
    cssPrimary: '#ff2bd6',
  },
  solar_gold: {
    primary: 0xffb800,
    secondary: 0xff3d81,
    accent: 0xfff1a8,
    cssPrimary: '#ffb800',
  },
  hyper_lime: {
    primary: 0x39ff88,
    secondary: 0x00e5ff,
    accent: 0xd1ffe2,
    cssPrimary: '#39ff88',
  },
};

function buildSkateGeometry(style: SkateStyleId, primaryMat: THREE.Material, darkMat: THREE.Material): THREE.Group {
  const g = new THREE.Group();
  // Boot shell
  const boot = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.22, 0.36), darkMat);
  boot.position.set(0, 0.22, -0.02);
  g.add(boot);

  const cuff = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.09, 0.2), primaryMat);
  cuff.position.set(0, 0.33, 0.05);
  g.add(cuff);

  if (style === 'figure_blades') {
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.08, 0.42), primaryMat);
    blade.position.set(0, 0.05, -0.02);
    g.add(blade);
    return g;
  }

  const wheelGeom =
    style === 'retro_quads'
      ? new THREE.CylinderGeometry(0.06, 0.06, 0.07, 12)
      : style === 'speed_3x110'
        ? new THREE.CylinderGeometry(0.08, 0.08, 0.04, 14)
        : new THREE.CylinderGeometry(0.055, 0.055, 0.04, 12);
  wheelGeom.rotateZ(Math.PI / 2);

  if (style === 'retro_quads') {
    for (const sx of [-0.07, 0.07]) {
      for (const sz of [-0.12, 0.1]) {
        const w = new THREE.Mesh(wheelGeom, primaryMat);
        w.position.set(sx, 0.06, sz);
        g.add(w);
      }
    }
    const toeStop = new THREE.Mesh(new THREE.SphereGeometry(0.04, 8, 8), primaryMat);
    toeStop.position.set(0, 0.07, -0.2);
    g.add(toeStop);
  } else if (style === 'speed_3x110') {
    for (const sz of [-0.16, 0, 0.16]) {
      const w = new THREE.Mesh(wheelGeom, primaryMat);
      w.position.set(0, 0.08, sz);
      g.add(w);
    }
  } else {
    for (const sz of [-0.15, -0.05, 0.05, 0.15]) {
      const w = new THREE.Mesh(wheelGeom, primaryMat);
      w.position.set(0, 0.055, sz);
      g.add(w);
    }
  }

  return g;
}

/**
 * Articulated low-poly Cyber Skater rig with 4 swappable 3D skate models,
 * LED visor, dual ribbon wheel trails, and charge-reactive aura ring.
 */
export class SkaterMesh {
  readonly root = new THREE.Group();
  private readonly body = new THREE.Group();
  private readonly torso = new THREE.Group();
  private readonly leftHip = new THREE.Group();
  private readonly leftKnee = new THREE.Group();
  private readonly leftAnkle = new THREE.Group();
  private readonly rightHip = new THREE.Group();
  private readonly rightKnee = new THREE.Group();
  private readonly rightAnkle = new THREE.Group();
  private readonly leftArm = new THREE.Group();
  private readonly leftElbow = new THREE.Group();
  private readonly rightArm = new THREE.Group();
  private readonly rightElbow = new THREE.Group();
  private leftSkateGroup: THREE.Group;
  private rightSkateGroup: THREE.Group;
  private readonly currentPose = createNeutralRigPose();
  private readonly targetPose = createNeutralRigPose();
  private visualStridePhase = 0;
  private lastRawStridePhase = 0;
  private lastStrideSide: SkaterState['strideSide'] = 1;
  private hasStrideSample = false;
  private pushBurst = 0;
  private readonly chargeRing: THREE.Mesh;
  private readonly shadow: THREE.Mesh | null = null;
  private readonly shadowMat: THREE.MeshBasicMaterial | null = null;
  private readonly primaryMat: THREE.MeshStandardMaterial;
  private readonly secondaryMat: THREE.MeshStandardMaterial;
  private readonly darkMat: THREE.MeshStandardMaterial;
  private readonly trailLeft: THREE.Line;
  private readonly trailRight: THREE.Line;
  private readonly trailPointsL: THREE.Vector3[] = [];
  private readonly trailPointsR: THREE.Vector3[] = [];
  private readonly trailPosArrayL: Float32Array;
  private readonly trailPosArrayR: Float32Array;
  private readonly scratchFootL = new THREE.Vector3();
  private readonly scratchFootR = new THREE.Vector3();
  private skateStyle: SkateStyleId = 'urban_inline';
  private trailStyle: TrailStyleId = 'neon_ribbon';
  private primaryHex = 0x00f5ff;
  private readonly isGhost: boolean;

  constructor(options?: {
    skate?: SkateStyleId;
    palette?: PaletteId;
    trail?: TrailStyleId;
    ghost?: boolean;
  }) {
    this.isGhost = options?.ghost ?? false;
    const pal = PALETTE_MAP[options?.palette ?? 'cyber_cyan'];
    this.skateStyle = options?.skate ?? 'urban_inline';
    this.trailStyle = options?.trail ?? 'neon_ribbon';

    const opacity = this.isGhost ? 0.36 : 1.0;
    const transparent = this.isGhost;

    this.primaryMat = new THREE.MeshStandardMaterial({
      color: pal.primary,
      emissive: pal.primary,
      emissiveIntensity: this.isGhost ? 0.9 : 0.72,
      roughness: 0.25,
      metalness: 0.55,
      transparent,
      opacity,
      depthWrite: !this.isGhost,
    });
    this.secondaryMat = new THREE.MeshStandardMaterial({
      color: pal.secondary,
      emissive: pal.secondary,
      emissiveIntensity: this.isGhost ? 0.85 : 0.68,
      roughness: 0.28,
      metalness: 0.5,
      transparent,
      opacity,
      depthWrite: !this.isGhost,
    });
    this.darkMat = new THREE.MeshStandardMaterial({
      color: 0x4a4482,
      emissive: 0x241f56,
      emissiveIntensity: 0.58,
      roughness: 0.3,
      metalness: 0.52,
      transparent,
      opacity: this.isGhost ? 0.25 : 1.0,
      depthWrite: !this.isGhost,
      wireframe: this.isGhost,
    });

    // Torso & high-contrast cyber jacket with shoulder trims
    const chest = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.56, 0.26), this.darkMat);
    chest.position.set(0, 0.28, 0);
    this.torso.add(chest);

    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.08, 0.28), this.primaryMat);
    stripe.position.set(0, 0.42, 0);
    this.torso.add(stripe);

    // Crisp shoulder rim-light plates so hero silhouette pops against dark track & skyline
    const shoulderGeom = new THREE.BoxGeometry(0.16, 0.07, 0.3);
    for (const sx of [-0.24, 0.24]) {
      const sh = new THREE.Mesh(shoulderGeom, this.primaryMat);
      sh.position.set(sx, 0.54, 0);
      this.torso.add(sh);
    }

    const collar = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.06, 0.28), this.secondaryMat);
    collar.position.set(0, 0.58, 0);
    this.torso.add(collar);

    const belt = new THREE.Mesh(new THREE.BoxGeometry(0.49, 0.05, 0.27), this.primaryMat);
    belt.position.set(0, 0.08, 0);
    this.torso.add(belt);

    const pack = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.28, 0.12), this.secondaryMat);
    pack.position.set(0, 0.31, 0.17);
    this.torso.add(pack);

    // Helmet + wraparound glowing visor + crest stripe
    const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.2, 16, 14), this.darkMat);
    helmet.position.set(0, 0.76, -0.02);
    this.torso.add(helmet);

    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.09, 0.18), this.primaryMat);
    visor.position.set(0, 0.76, -0.12);
    this.torso.add(visor);

    const crestGeom = new THREE.CylinderGeometry(0.025, 0.032, 0.24, 8);
    crestGeom.rotateX(Math.PI / 2 - 0.16);
    const crest = new THREE.Mesh(crestGeom, this.primaryMat);
    crest.position.set(0, 0.94, 0.02);
    this.torso.add(crest);

    const helmetRim = new THREE.Mesh(
      new THREE.TorusGeometry(0.205, 0.022, 8, 24),
      this.secondaryMat,
    );
    helmetRim.rotation.x = Math.PI / 2;
    helmetRim.position.set(0, 0.71, -0.01);
    this.torso.add(helmetRim);

    this.torso.position.set(0, 0.92, 0);
    this.body.add(this.torso);

    // Articulated arms (shoulder -> elbow) with glowing cuffs
    const upperArmGeom = new THREE.BoxGeometry(0.13, 0.27, 0.13);
    const forearmGeom = new THREE.BoxGeometry(0.12, 0.26, 0.12);
    const cuffGeom = new THREE.BoxGeometry(0.145, 0.075, 0.145);

    const lUpperArm = new THREE.Mesh(upperArmGeom, this.darkMat);
    lUpperArm.position.set(0, -RIG_UPPER_ARM_LEN * 0.5, 0);
    this.leftArm.add(lUpperArm);
    const lForearm = new THREE.Mesh(forearmGeom, this.darkMat);
    lForearm.position.set(0, -RIG_FOREARM_LEN * 0.5, 0);
    this.leftElbow.add(lForearm);
    const lCuff = new THREE.Mesh(cuffGeom, this.secondaryMat);
    lCuff.position.set(0, -0.2, 0);
    this.leftElbow.add(lCuff);
    this.leftElbow.position.set(0, -RIG_UPPER_ARM_LEN, 0);
    this.leftArm.add(this.leftElbow);
    this.leftArm.position.set(-0.31, 0.5, 0);
    this.torso.add(this.leftArm);

    const rUpperArm = new THREE.Mesh(upperArmGeom, this.darkMat);
    rUpperArm.position.set(0, -RIG_UPPER_ARM_LEN * 0.5, 0);
    this.rightArm.add(rUpperArm);
    const rForearm = new THREE.Mesh(forearmGeom, this.darkMat);
    rForearm.position.set(0, -RIG_FOREARM_LEN * 0.5, 0);
    this.rightElbow.add(rForearm);
    const rCuff = new THREE.Mesh(cuffGeom, this.secondaryMat);
    rCuff.position.set(0, -0.2, 0);
    this.rightElbow.add(rCuff);
    this.rightElbow.position.set(0, -RIG_UPPER_ARM_LEN, 0);
    this.rightArm.add(this.rightElbow);
    this.rightArm.position.set(0.31, 0.5, 0);
    this.torso.add(this.rightArm);

    // Articulated 3-joint legs (hip -> knee -> ankle -> skate) with cyber knee guards
    const thighGeom = new THREE.BoxGeometry(0.165, 0.33, 0.185);
    const shinGeom = new THREE.BoxGeometry(0.145, 0.29, 0.16);
    const kneeCapGeom = new THREE.BoxGeometry(0.155, 0.11, 0.16);
    const kneeBandGeom = new THREE.BoxGeometry(0.175, 0.045, 0.185);

    this.leftHip.position.set(-RIG_HIP_X, RIG_HIP_Y, 0);
    this.leftHip.rotation.order = 'ZXY';
    const lThigh = new THREE.Mesh(thighGeom, this.darkMat);
    lThigh.position.set(0, -RIG_THIGH_LEN * 0.5, 0);
    this.leftHip.add(lThigh);
    this.leftKnee.position.set(0, -RIG_THIGH_LEN, 0);
    const lKneeCap = new THREE.Mesh(kneeCapGeom, this.darkMat);
    lKneeCap.position.set(0, 0, -0.01);
    const lKneeBand = new THREE.Mesh(kneeBandGeom, this.secondaryMat);
    lKneeBand.position.set(0, 0.01, -0.005);
    const lShin = new THREE.Mesh(shinGeom, this.darkMat);
    lShin.position.set(0, -RIG_SHIN_LEN * 0.5, 0);
    this.leftKnee.add(lKneeCap, lKneeBand, lShin);
    this.leftAnkle.position.set(0, -RIG_SHIN_LEN, 0);
    this.leftAnkle.rotation.order = 'ZXY';
    this.leftSkateGroup = buildSkateGeometry(this.skateStyle, this.primaryMat, this.darkMat);
    this.leftSkateGroup.position.set(0, -RIG_ANKLE_HEIGHT, 0);
    this.leftAnkle.add(this.leftSkateGroup);
    this.leftKnee.add(this.leftAnkle);
    this.leftHip.add(this.leftKnee);
    this.body.add(this.leftHip);

    this.rightHip.position.set(RIG_HIP_X, RIG_HIP_Y, 0);
    this.rightHip.rotation.order = 'ZXY';
    const rThigh = new THREE.Mesh(thighGeom, this.darkMat);
    rThigh.position.set(0, -RIG_THIGH_LEN * 0.5, 0);
    this.rightHip.add(rThigh);
    this.rightKnee.position.set(0, -RIG_THIGH_LEN, 0);
    const rKneeCap = new THREE.Mesh(kneeCapGeom, this.darkMat);
    rKneeCap.position.set(0, 0, -0.01);
    const rKneeBand = new THREE.Mesh(kneeBandGeom, this.secondaryMat);
    rKneeBand.position.set(0, 0.01, -0.005);
    const rShin = new THREE.Mesh(shinGeom, this.darkMat);
    rShin.position.set(0, -RIG_SHIN_LEN * 0.5, 0);
    this.rightKnee.add(rKneeCap, rKneeBand, rShin);
    this.rightAnkle.position.set(0, -RIG_SHIN_LEN, 0);
    this.rightAnkle.rotation.order = 'ZXY';
    this.rightSkateGroup = buildSkateGeometry(this.skateStyle, this.primaryMat, this.darkMat);
    this.rightSkateGroup.position.set(0, -RIG_ANKLE_HEIGHT, 0);
    this.rightAnkle.add(this.rightSkateGroup);
    this.rightKnee.add(this.rightAnkle);
    this.rightHip.add(this.rightKnee);
    this.body.add(this.rightHip);

    this.root.add(this.body);

    // Grounded soft contact shadow disc + hollow crisp diegetic charge/beat ring
    if (!this.isGhost) {
      const shadowGeom = new THREE.CircleGeometry(0.56, 24);
      shadowGeom.rotateX(-Math.PI / 2);
      this.shadowMat = new THREE.MeshBasicMaterial({
        color: 0x020108,
        transparent: true,
        opacity: 0.42,
        depthWrite: false,
      });
      this.shadow = new THREE.Mesh(shadowGeom, this.shadowMat);
      this.shadow.position.set(0, 0.03, 0);
      this.root.add(this.shadow);
    }
    const ringGeom = new THREE.RingGeometry(0.62, 0.71, 40);
    ringGeom.rotateX(-Math.PI / 2);
    const ringMat = new THREE.MeshBasicMaterial({
      color: pal.primary,
      transparent: true,
      opacity: this.isGhost ? 0 : 0.42,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.chargeRing = new THREE.Mesh(ringGeom, ringMat);
    this.chargeRing.position.set(0, 0.05, 0);
    this.root.add(this.chargeRing);

    // Dual wheel ribbon trails (pre-allocated Float32 buffers, zero per-frame alloc)
    const maxPts = 20;
    this.trailPosArrayL = new Float32Array(maxPts * 3);
    this.trailPosArrayR = new Float32Array(maxPts * 3);
    for (let i = 0; i < maxPts; i += 1) {
      this.trailPointsL.push(new THREE.Vector3());
      this.trailPointsR.push(new THREE.Vector3());
    }
    const trailMatL = new THREE.LineBasicMaterial({
      color: pal.primary,
      transparent: true,
      opacity: this.isGhost ? 0.3 : 0.72,
      blending: THREE.AdditiveBlending,
    });
    const trailMatR = new THREE.LineBasicMaterial({
      color: pal.secondary,
      transparent: true,
      opacity: this.isGhost ? 0.3 : 0.72,
      blending: THREE.AdditiveBlending,
    });
    const gL = new THREE.BufferGeometry();
    gL.setAttribute('position', new THREE.BufferAttribute(this.trailPosArrayL, 3));
    const gR = new THREE.BufferGeometry();
    gR.setAttribute('position', new THREE.BufferAttribute(this.trailPosArrayR, 3));
    this.trailLeft = new THREE.Line(gL, trailMatL);
    this.trailRight = new THREE.Line(gR, trailMatR);
    this.trailLeft.frustumCulled = false;
    this.trailRight.frustumCulled = false;
  }

  private disposeGroupGeometries(group: THREE.Group): void {
    const geoms = new Set<THREE.BufferGeometry>();
    group.traverse((obj) => {
      if (obj instanceof THREE.Mesh) geoms.add(obj.geometry);
    });
    for (const g of geoms) g.dispose();
  }

  getTrailObjects(): THREE.Object3D[] {
    return [this.trailLeft, this.trailRight];
  }

  setStyle(skate: SkateStyleId, palette: PaletteId, trail: TrailStyleId): void {
    const pal = PALETTE_MAP[palette];
    this.primaryHex = pal.primary;
    this.primaryMat.color.setHex(pal.primary);
    this.primaryMat.emissive.setHex(pal.primary);
    this.secondaryMat.color.setHex(pal.secondary);
    this.secondaryMat.emissive.setHex(pal.secondary);
    (this.trailLeft.material as THREE.LineBasicMaterial).color.setHex(pal.primary);
    (this.trailRight.material as THREE.LineBasicMaterial).color.setHex(
      trail === 'prism_wave' ? 0xffb800 : pal.secondary,
    );
    this.trailStyle = trail;

    if (skate !== this.skateStyle) {
      this.skateStyle = skate;
      this.disposeGroupGeometries(this.leftSkateGroup);
      this.disposeGroupGeometries(this.rightSkateGroup);
      this.leftAnkle.remove(this.leftSkateGroup);
      this.rightAnkle.remove(this.rightSkateGroup);
      this.leftSkateGroup = buildSkateGeometry(skate, this.primaryMat, this.darkMat);
      this.leftSkateGroup.position.set(0, -RIG_ANKLE_HEIGHT, 0);
      this.rightSkateGroup = buildSkateGeometry(skate, this.primaryMat, this.darkMat);
      this.rightSkateGroup.position.set(0, -RIG_ANKLE_HEIGHT, 0);
      this.leftAnkle.add(this.leftSkateGroup);
      this.rightAnkle.add(this.rightSkateGroup);
    }
  }

  private syncTrailBuffers(): void {
    const n = this.trailPointsL.length;
    for (let i = 0; i < n; i += 1) {
      const pl = this.trailPointsL[i];
      const pr = this.trailPointsR[i];
      const o = i * 3;
      if (pl) {
        this.trailPosArrayL[o] = pl.x;
        this.trailPosArrayL[o + 1] = pl.y;
        this.trailPosArrayL[o + 2] = pl.z;
      }
      if (pr) {
        this.trailPosArrayR[o] = pr.x;
        this.trailPosArrayR[o + 1] = pr.y;
        this.trailPosArrayR[o + 2] = pr.z;
      }
    }
    const aL = this.trailLeft.geometry.getAttribute('position') as THREE.BufferAttribute;
    const aR = this.trailRight.geometry.getAttribute('position') as THREE.BufferAttribute;
    aL.needsUpdate = true;
    aR.needsUpdate = true;
  }

  resetTrails(worldPos: THREE.Vector3): void {
    for (const p of this.trailPointsL) p.copy(worldPos);
    for (const p of this.trailPointsR) p.copy(worldPos);
    this.syncTrailBuffers();
  }

  setGroundSlope(slopeRad: number, bankAngle = 0): void {
    this.chargeRing.rotation.order = 'YXZ';
    this.chargeRing.rotation.set(slopeRad, 0, -bankAngle);
    if (this.shadow) {
      this.shadow.rotation.order = 'YXZ';
      this.shadow.rotation.set(slopeRad, 0, -bankAngle);
    }
  }

  private applyRigPose(pose: Readonly<SkaterRigPose>): void {
    this.body.position.set(pose.pelvisX, pose.pelvisY, 0);
    this.body.rotation.set(0, pose.bodyYaw, pose.bodyRoll);
    this.torso.rotation.set(pose.torsoPitch, pose.torsoYaw, pose.torsoRoll);

    this.leftHip.rotation.set(pose.leftLeg.hipX, pose.leftLeg.hipY, pose.leftLeg.hipZ);
    this.leftKnee.rotation.set(pose.leftLeg.kneeX, 0, 0);
    this.leftAnkle.rotation.set(pose.leftLeg.ankleX, 0, pose.leftLeg.ankleZ);

    this.rightHip.rotation.set(pose.rightLeg.hipX, pose.rightLeg.hipY, pose.rightLeg.hipZ);
    this.rightKnee.rotation.set(pose.rightLeg.kneeX, 0, 0);
    this.rightAnkle.rotation.set(pose.rightLeg.ankleX, 0, pose.rightLeg.ankleZ);

    this.leftArm.rotation.set(pose.leftArm.shoulderX, 0, pose.leftArm.shoulderZ);
    this.leftElbow.rotation.set(pose.leftArm.elbowX, 0, 0);
    this.rightArm.rotation.set(pose.rightArm.shoulderX, 0, pose.rightArm.shoulderZ);
    this.rightElbow.rotation.set(pose.rightArm.elbowX, 0, 0);
  }

  applyPoseCode(poseCode: number, stridePhase = 0): void {
    computeGhostPose(poseCode, stridePhase, this.targetPose);
    this.applyRigPose(this.targetPose);
  }

  updatePose(
    skater: SkaterState,
    beatPhase: number,
    updateTrails = true,
    dt = FIXED_DT,
    snap = false,
  ): void {
    const safeDt = Number.isFinite(dt) ? Math.max(0, Math.min(0.1, dt)) : FIXED_DT;

    // Smoothly absorb pushTap (+PI) stride jumps into an explosive visual power-push surge
    if (snap || !this.hasStrideSample) {
      this.visualStridePhase = skater.stridePhase;
      this.lastRawStridePhase = skater.stridePhase;
      this.lastStrideSide = skater.strideSide;
      this.hasStrideSample = true;
      this.pushBurst = 0;
    } else {
      const rawDelta = skater.stridePhase - this.lastRawStridePhase;
      // strideSide flips only on pushTap, so long frame skips are never mistaken for a push
      const pushed = skater.strideSide !== this.lastStrideSide;
      this.lastRawStridePhase = skater.stridePhase;
      this.lastStrideSide = skater.strideSide;
      if (rawDelta < 0) {
        // Phase only runs backwards when a new run resets the skater
        this.visualStridePhase = skater.stridePhase;
        this.pushBurst = 0;
      } else if (pushed) {
        this.pushBurst = 1.0;
        this.visualStridePhase += Math.max(0, rawDelta - Math.PI) + 0.55;
      } else {
        this.visualStridePhase += rawDelta;
      }
      this.pushBurst = Math.max(0, this.pushBurst - safeDt * 2.8);
    }

    computeSkaterPose(skater, beatPhase, this.visualStridePhase, this.pushBurst, this.targetPose);
    const directYaw =
      skater.pose === 'spin' ||
      skater.danceMove === 'axel_jump' ||
      skater.danceMove === 'spotlight_spin';
    dampSkaterRigPose(this.currentPose, this.targetPose, safeDt, snap, directYaw);
    // Blending joint angles and pelvis height separately drifts off the ground, so solve contact again
    if (skater.grounded) groundPose(this.currentPose);
    this.applyRigPose(this.currentPose);

    // Update diegetic ring beneath skater (landing alignment / slide charge / flow / beat pulse)
    if (!this.isGhost) {
      const ringMat = this.chargeRing.material as THREE.MeshBasicMaterial;
      const beatPulse = Math.max(0, 1 - beatPhase * 4.5);
      // Tighter powerslide ring keeps the outer edge cleanly inside the track curb
      const scale = skater.powersliding
        ? 0.95 + skater.slideCharge * 0.35
        : !skater.grounded
          ? 0.92 + Math.min(0.35, skater.y * 0.12)
          : 0.9 + beatPulse * 0.24 + (skater.flowActive ? 0.16 : 0);
      this.chargeRing.scale.set(scale, 1, scale);
      const netSpinDegAbs = Math.abs((skater.airSpinRad * 180) / Math.PI);
      if (skater.mode === 'rink' && skater.danceMove) {
        if (skater.danceMove === 'stumble') {
          ringMat.color.setHex(0xff3b5c);
          ringMat.opacity = 0.82;
        } else if (skater.danceMove === 'finale_pose') {
          ringMat.color.setHex(0xffd84d);
          ringMat.opacity = 0.92;
        } else if (skater.danceMove === 'spotlight_spin') {
          ringMat.color.setHex(0xff2bd6);
          ringMat.opacity = 0.84;
        } else if (skater.danceMove === 'spiral' || skater.danceMove === 'hydroblade') {
          ringMat.color.setHex(0xffb800);
          ringMat.opacity = 0.78;
        } else if (skater.danceMove === 'axel_jump') {
          ringMat.color.setHex(0x39ff88);
          ringMat.opacity = 0.86;
        } else if (skater.flowActive) {
          ringMat.color.setHex(0x39ff88);
          ringMat.opacity = 0.62;
        } else {
          ringMat.color.setHex(this.primaryMat.color.getHex());
          ringMat.opacity = 0.28 + beatPulse * 0.42;
        }
      } else if (!skater.grounded && (netSpinDegAbs >= 55 || skater.totalAirSpinDeg >= 55)) {
        const mod180 = ((netSpinDegAbs % 180) + 180) % 180;
        const alignErr = Math.min(mod180, 180 - mod180);
        ringMat.color.setHex(alignErr <= 38 ? 0x39ff88 : 0xff3b5c);
        ringMat.opacity = 0.85;
      } else if (skater.powersliding) {
        ringMat.color.setHex(
          skater.slideCharge >= 0.85 ? 0xffb800 : skater.slideCharge >= 0.5 ? 0xff2bd6 : 0x00f5ff,
        );
        ringMat.opacity = 0.55 + skater.slideCharge * 0.4;
      } else if (skater.flowActive) {
        // Distinct neon lime ring for Flow Overdrive (gold reserved for charged powerslide!)
        ringMat.color.setHex(0x39ff88);
        ringMat.opacity = 0.58;
      } else {
        ringMat.color.setHex(this.primaryMat.color.getHex());
        ringMat.opacity = 0.2 + beatPulse * 0.45;
      }
      // Keep ring and contact shadow projected onto ground during jumps
      const groundOffset = Math.max(-skater.y, -2.5);
      this.chargeRing.position.y = groundOffset + 0.09;
      if (this.shadow && this.shadowMat) {
        this.shadow.position.y = groundOffset + 0.06;
        const heightFade = Math.max(0.25, 1 - skater.y * 0.16);
        this.shadow.scale.setScalar(heightFade);
        this.shadowMat.opacity = 0.42 * heightFade;
      }

      // Update 3D world-space wheel ribbon trails from actual articulated skates (zero per-frame alloc)
      if (updateTrails) {
        this.root.updateMatrixWorld(true);
        this.scratchFootL.set(0, 0.055, 0.06);
        this.scratchFootR.set(0, 0.055, 0.06);
        this.leftSkateGroup.localToWorld(this.scratchFootL);
        this.rightSkateGroup.localToWorld(this.scratchFootR);
        const minY = this.root.position.y - skater.y + 0.05;
        if (this.scratchFootL.y < minY) this.scratchFootL.y = minY;
        if (this.scratchFootR.y < minY) this.scratchFootR.y = minY;

        const recycledL = this.trailPointsL.pop();
        if (recycledL) {
          recycledL.copy(this.scratchFootL);
          this.trailPointsL.unshift(recycledL);
        }
        const recycledR = this.trailPointsR.pop();
        if (recycledR) {
          recycledR.copy(this.scratchFootR);
          this.trailPointsR.unshift(recycledR);
        }
        this.syncTrailBuffers();
      }

      if (this.trailStyle === 'spark_plasma') {
        (this.trailLeft.material as THREE.LineBasicMaterial).color.setHex(
          skater.flowActive ? 0xffb800 : this.primaryHex,
        );
      }
    }
  }

  setGhostOpacityScale(scale: number): void {
    if (!this.isGhost) return;
    const s = Number.isFinite(scale) ? Math.max(0, Math.min(1, scale)) : 1;
    this.primaryMat.opacity = 0.36 * s;
    this.secondaryMat.opacity = 0.36 * s;
    this.darkMat.opacity = 0.25 * s;
  }

  dispose(): void {
    this.disposeGroupGeometries(this.root);
    this.primaryMat.dispose();
    this.secondaryMat.dispose();
    this.darkMat.dispose();
    this.shadowMat?.dispose();
    (this.chargeRing.material as THREE.Material).dispose();
    this.trailLeft.geometry.dispose();
    (this.trailLeft.material as THREE.Material).dispose();
    this.trailRight.geometry.dispose();
    (this.trailRight.material as THREE.Material).dispose();
  }
}
