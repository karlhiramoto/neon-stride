import * as THREE from 'three';
import type {
  PaletteId,
  SkateStyleId,
  SkaterState,
  TrailStyleId,
} from '../core/types';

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
  private readonly leftLeg = new THREE.Group();
  private readonly rightLeg = new THREE.Group();
  private readonly leftArm = new THREE.Group();
  private readonly rightArm = new THREE.Group();
  private leftSkateGroup: THREE.Group;
  private rightSkateGroup: THREE.Group;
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

    // Arms
    const armGeom = new THREE.BoxGeometry(0.14, 0.5, 0.14);
    const lArmMesh = new THREE.Mesh(armGeom, this.darkMat);
    lArmMesh.position.set(0, -0.22, 0);
    this.leftArm.add(lArmMesh);
    const lCuff = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.08, 0.16), this.secondaryMat);
    lCuff.position.set(0, -0.4, 0);
    this.leftArm.add(lCuff);
    this.leftArm.position.set(-0.31, 0.5, 0);
    this.torso.add(this.leftArm);

    const rArmMesh = new THREE.Mesh(armGeom, this.darkMat);
    rArmMesh.position.set(0, -0.22, 0);
    this.rightArm.add(rArmMesh);
    const rCuff = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.08, 0.16), this.secondaryMat);
    rCuff.position.set(0, -0.4, 0);
    this.rightArm.add(rCuff);
    this.rightArm.position.set(0.31, 0.5, 0);
    this.torso.add(this.rightArm);

    // Legs + swappable skates
    const legGeom = new THREE.BoxGeometry(0.16, 0.56, 0.18);
    const lLegMesh = new THREE.Mesh(legGeom, this.darkMat);
    lLegMesh.position.set(0, -0.28, 0);
    this.leftLeg.add(lLegMesh);
    this.leftLeg.position.set(-0.14, 0.9, 0);
    this.leftSkateGroup = buildSkateGeometry(this.skateStyle, this.primaryMat, this.darkMat);
    this.leftSkateGroup.position.set(0, -0.9, 0);
    this.leftLeg.add(this.leftSkateGroup);
    this.body.add(this.leftLeg);

    const rLegMesh = new THREE.Mesh(legGeom, this.darkMat);
    rLegMesh.position.set(0, -0.28, 0);
    this.rightLeg.add(rLegMesh);
    this.rightLeg.position.set(0.14, 0.9, 0);
    this.rightSkateGroup = buildSkateGeometry(this.skateStyle, this.primaryMat, this.darkMat);
    this.rightSkateGroup.position.set(0, -0.9, 0);
    this.rightLeg.add(this.rightSkateGroup);
    this.body.add(this.rightLeg);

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
      this.leftLeg.remove(this.leftSkateGroup);
      this.rightLeg.remove(this.rightSkateGroup);
      this.leftSkateGroup = buildSkateGeometry(skate, this.primaryMat, this.darkMat);
      this.leftSkateGroup.position.set(0, -0.9, 0);
      this.rightSkateGroup = buildSkateGeometry(skate, this.primaryMat, this.darkMat);
      this.rightSkateGroup.position.set(0, -0.9, 0);
      this.leftLeg.add(this.leftSkateGroup);
      this.rightLeg.add(this.rightSkateGroup);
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

  applyPoseCode(poseCode: number): void {
    let bodyY = 0;
    let torsoPitch = 0.2;
    let bodyYaw = 0;
    switch (poseCode) {
      case 5: // powerslide
        bodyYaw = -0.95;
        torsoPitch = 0.34;
        bodyY = -0.18;
        break;
      case 6: // duck
        torsoPitch = 0.92;
        bodyY = -0.44;
        break;
      case 3: // jump
        torsoPitch = 0.1;
        break;
      case 4: // spin
        torsoPitch = 0.04;
        break;
      case 7: // wipeout
        torsoPitch = -0.5;
        bodyY = -0.28;
        break;
      default:
        break;
    }
    this.body.position.y = bodyY;
    this.body.rotation.set(0, bodyYaw, 0);
    this.torso.rotation.x = torsoPitch;
  }

  updatePose(skater: SkaterState, beatPhase: number, updateTrails = true): void {
    const stride = Math.sin(skater.stridePhase);
    let bodyY = 0;
    let torsoPitch = 0.2;
    let bodyYaw = 0;
    let bodyRoll = skater.leanAngle;

    // Reset default limb rotations
    let lLegX = stride * 0.45;
    let rLegX = -stride * 0.45;
    let lArmX = -stride * 0.55;
    let rArmX = stride * 0.55;
    let lArmZ = -0.18;
    let rArmZ = 0.18;

    if (skater.mode === 'rink' && skater.danceMove) {
      const beatBounce = Math.sin(beatPhase * Math.PI);
      const beatSway = Math.sin(beatPhase * Math.PI * 2);
      switch (skater.danceMove) {
        case 'edge_left':
        case 'edge_right': {
          const dir = skater.danceMove === 'edge_left' ? -1 : 1;
          bodyRoll = dir * (0.42 + beatBounce * 0.08);
          bodyYaw = -dir * 0.28 + beatSway * 0.06;
          torsoPitch = 0.24 + beatBounce * 0.05;
          bodyY = -0.06 - beatBounce * 0.06;
          lLegX = dir < 0 ? 0.25 : -0.58;
          rLegX = dir < 0 ? -0.58 : 0.25;
          lArmX = -0.25 - beatBounce * 0.14;
          rArmX = -0.15 + beatBounce * 0.14;
          lArmZ = -1.18 - beatBounce * 0.12;
          rArmZ = 1.18 + beatBounce * 0.12;
          break;
        }
        case 'spiral':
          // Iconic arabesque spiral: near-horizontal torso, lifted trailing leg, outstretched wings
          torsoPitch = 1.08 + beatBounce * 0.04;
          bodyY = 0.02 - beatBounce * 0.04;
          lLegX = 0.08;
          rLegX = 1.25 + beatBounce * 0.08;
          lArmX = 0.35;
          rArmX = 0.35;
          lArmZ = -1.32 - beatBounce * 0.1;
          rArmZ = 1.32 + beatBounce * 0.1;
          break;
        case 'hydroblade':
          // Dramatic low ice-skimming hydroblade carve
          bodyYaw = -0.82 + beatSway * 0.05;
          torsoPitch = 0.72 + beatBounce * 0.04;
          bodyRoll = 0.48 + beatBounce * 0.05;
          bodyY = -0.44 - beatBounce * 0.04;
          lLegX = 0.75;
          rLegX = -0.82;
          lArmX = 0.85;
          rArmX = -0.4;
          lArmZ = -0.95;
          rArmZ = 1.05;
          break;
        case 'axel_jump':
          bodyYaw = skater.airSpinRad;
          torsoPitch = 0.06;
          lLegX = -0.18;
          rLegX = -0.92;
          lArmX = -0.2;
          rArmX = -0.2;
          lArmZ = -0.1;
          rArmZ = 0.1;
          break;
        case 'spotlight_spin': {
          bodyYaw = skater.elapsedSec * (5.5 + skater.spinRpm * 0.06);
          const overhead = skater.spinRpm >= 220;
          torsoPitch = overhead ? 0.04 : 0.18;
          lLegX = -0.05;
          rLegX = overhead ? -0.95 : -0.58;
          lArmX = overhead ? -2.75 : -0.35;
          rArmX = overhead ? -2.75 : -0.35;
          lArmZ = overhead ? -0.18 : -0.78;
          rArmZ = overhead ? 0.18 : 0.78;
          break;
        }
        case 'finale_pose':
          // Heroic Golden Finale salute lunge at center ice
          bodyYaw = 0.35;
          torsoPitch = -0.16;
          bodyRoll = 0.08;
          bodyY = -0.2;
          lLegX = -0.48;
          rLegX = 0.65;
          lArmX = -2.8;
          rArmX = 0.35;
          lArmZ = -0.28;
          rArmZ = 1.25;
          break;
        case 'stumble':
          bodyRoll = Math.sin(skater.elapsedSec * 24) * 0.55;
          torsoPitch = 0.32;
          bodyY = -0.14;
          lArmZ = -1.15;
          rArmZ = 1.15;
          break;
        case 'glide':
        default:
          // Rhythmic knee bounce, shoulder sway & arm groove synced to the real beat!
          torsoPitch = 0.16 + beatBounce * 0.06;
          bodyY = -beatBounce * 0.08;
          bodyRoll = skater.leanAngle + beatSway * 0.09;
          bodyYaw = beatSway * 0.08;
          lArmX = -0.18 + beatSway * 0.24;
          rArmX = -0.18 - beatSway * 0.24;
          lArmZ = -0.56 - beatBounce * 0.18;
          rArmZ = 0.56 + beatBounce * 0.18;
          break;
      }
    } else {
      switch (skater.pose) {
        case 'powerslide':
          bodyYaw = -skater.powerslideDir * 1.18;
          torsoPitch = 0.34;
          bodyY = -0.18;
          lLegX = 0.45;
          rLegX = -0.35;
          lArmX = -0.25;
          rArmX = 0.25;
          lArmZ = -0.75;
          rArmZ = 0.75;
          break;
        case 'duck':
          torsoPitch = 0.92;
          bodyY = -0.44;
          lLegX = 0.35;
          rLegX = -0.35;
          lArmX = 0.9;
          rArmX = 0.9;
          break;
        case 'jump':
          torsoPitch = 0.1;
          lLegX = -0.65;
          rLegX = -0.45;
          lArmZ = -0.85;
          rArmZ = 0.85;
          break;
        case 'spin':
          bodyYaw = skater.airSpinRad;
          torsoPitch = 0.04;
          lLegX = -0.25;
          rLegX = -0.85;
          lArmZ = -0.12;
          rArmZ = 0.12;
          break;
        case 'wipeout':
          bodyRoll = Math.sin(skater.elapsedSec * 16) * 1.1;
          torsoPitch = -0.5;
          bodyY = -0.28;
          lArmZ = -1.2;
          rArmZ = 1.2;
          break;
        case 'carve':
          torsoPitch = 0.3;
          bodyY = -0.05;
          lArmZ = -0.4;
          rArmZ = 0.4;
          break;
        case 'stride':
        default:
          break;
      }
    }

    this.body.position.y = bodyY;
    this.body.rotation.set(0, bodyYaw, bodyRoll);
    this.torso.rotation.x = torsoPitch;
    this.leftLeg.rotation.x = lLegX;
    this.rightLeg.rotation.x = rLegX;
    this.leftArm.rotation.set(lArmX, 0, lArmZ);
    this.rightArm.rotation.set(rArmX, 0, rArmZ);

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

      // Update world-space wheel ribbon trails in place (zero per-frame alloc)
      if (updateTrails) {
        this.scratchFootL.set(-0.18, 0.06, 0.12);
        this.scratchFootR.set(0.18, 0.06, 0.12);
        this.root.localToWorld(this.scratchFootL);
        this.root.localToWorld(this.scratchFootR);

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
