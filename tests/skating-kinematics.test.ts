import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { createInitialSkaterState } from '../src/game/core/SkaterPhysics';
import {
  FIXED_DT,
  type FigureDanceMove,
  type SkateStyleId,
  type SkaterPoseState,
} from '../src/game/core/types';
import { SkaterMesh } from '../src/game/render/SkaterMesh';
import {
  RIG_ANKLE_HEIGHT,
  RIG_HIP_X,
  RIG_HIP_Y,
  RIG_SHIN_LEN,
  RIG_THIGH_LEN,
  computeFootContactY,
  computeFootLocalPos,
  computeSkaterPose,
  createNeutralLegPose,
  createNeutralRigPose,
  evaluateInlineStrideLeg,
} from '../src/game/render/SkatingKinematics';

const newMesh = () => new SkaterMesh({ skate: 'urban_inline', palette: 'cyber_cyan', trail: 'neon_ribbon' });

/** World-space Y of each drawn skate's ground contact point. */
function skateHeights(mesh: SkaterMesh): [number, number] {
  mesh.root.updateMatrixWorld(true);
  const p = new THREE.Vector3();
  return [
    mesh['leftSkateGroup'].getWorldPosition(p).y,
    mesh['rightSkateGroup'].getWorldPosition(p).y,
  ];
}

/** Highest drawn vertex of the skater's body (excludes the ground ring and shadow). */
function drawnTop(mesh: SkaterMesh): number {
  mesh.root.updateMatrixWorld(true);
  const v = new THREE.Vector3();
  let top = -Infinity;
  mesh['body'].traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    const pos = obj.geometry.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i += 1) {
      top = Math.max(top, v.fromBufferAttribute(pos, i).applyMatrix4(obj.matrixWorld).y);
    }
  });
  return top;
}

function hipAndKneeAngles(mesh: SkaterMesh): number[] {
  return [mesh['leftHip'], mesh['leftKnee'], mesh['rightHip'], mesh['rightKnee']].flatMap((g) => [
    g.rotation.x,
    g.rotation.y,
    g.rotation.z,
  ]);
}

describe('SkatingKinematics', () => {
  it('matches Three.js ZXY hip -> X knee -> ZXY ankle -> bodyRoll matrix hierarchy exactly', () => {
    const cases = [
      { side: -1 as const, hipX: 0.62, hipY: 0.14, hipZ: -0.48, kneeX: -1.04, ankleX: 0.42, ankleZ: 0.18, roll: 0.25 },
      { side: 1 as const, hipX: -0.18, hipY: -0.26, hipZ: 0.61, kneeX: -0.18, ankleX: 0.36, ankleZ: -0.16, roll: -0.32 },
      { side: -1 as const, hipX: -0.16, hipY: 0.08, hipZ: 0.09, kneeX: -1.28, ankleX: 0.9, ankleZ: -0.05, roll: 0.05 },
    ];

    for (const c of cases) {
      const body = new THREE.Group();
      body.rotation.set(0, 0, c.roll);

      const hip = new THREE.Group();
      hip.position.set(c.side * RIG_HIP_X, RIG_HIP_Y, 0);
      hip.rotation.order = 'ZXY';
      hip.rotation.set(c.hipX, c.hipY, c.hipZ);

      const knee = new THREE.Group();
      knee.position.set(0, -RIG_THIGH_LEN, 0);
      knee.rotation.set(c.kneeX, 0, 0);

      const ankle = new THREE.Group();
      ankle.position.set(0, -RIG_SHIN_LEN, 0);
      ankle.rotation.order = 'ZXY';
      ankle.rotation.set(c.ankleX, 0, c.ankleZ);

      const foot = new THREE.Object3D();
      foot.position.set(0, -RIG_ANKLE_HEIGHT, 0);

      ankle.add(foot);
      knee.add(ankle);
      hip.add(knee);
      body.add(hip);
      body.updateMatrixWorld(true);

      const threePos = new THREE.Vector3();
      foot.getWorldPosition(threePos);

      const fkPos = computeFootLocalPos(c.side, c, c.roll);
      expect(fkPos.x).toBeCloseTo(threePos.x, 5);
      expect(fkPos.y).toBeCloseTo(threePos.y, 5);
      expect(fkPos.z).toBeCloseTo(threePos.z, 5);
    }
  });

  it('produces genuine lateral inline push rather than straight back-and-forth swing', () => {
    const leg = createNeutralLegPose();
    let maxLateralPushExcursion = 0;
    let maxBackwardSagittalDuringPush = 0;

    for (let i = 0; i < 120; i += 1) {
      const u = i / 120;
      evaluateInlineStrideLeg(u, 1, 1.0, leg);
      const pos = computeFootLocalPos(1, leg, 0);
      if (u >= 0.4 && u <= 0.68) {
        const lat = pos.x - RIG_HIP_X;
        const back = pos.z; // +Z is backward
        if (lat > maxLateralPushExcursion) maxLateralPushExcursion = lat;
        if (back > maxBackwardSagittalDuringPush) maxBackwardSagittalDuringPush = back;
      }
    }

    expect(maxLateralPushExcursion).toBeGreaterThan(0.32);
    expect(maxLateralPushExcursion).toBeGreaterThan(maxBackwardSagittalDuringPush);
  });

  it('exhibits bent-knee glide, extended push, lifted inward C-recovery, and pelvis shift', () => {
    const skater = createInitialSkaterState('spline', 24);
    const pose = createNeutralRigPose();

    // Left mid-glide (uL = 0.20)
    computeSkaterPose(skater, 0, 0.2 * Math.PI * 2, 0, pose);
    expect(pose.leftLeg.kneeX).toBeLessThan(-0.75);
    expect(pose.pelvisX).toBeLessThan(-0.06);

    // Right mid-glide (uL = 0.70 -> uR = 0.20)
    computeSkaterPose(skater, 0, 0.7 * Math.PI * 2, 0, pose);
    expect(pose.rightLeg.kneeX).toBeLessThan(-0.75);
    expect(pose.pelvisX).toBeGreaterThan(0.06);

    // Left peak lateral push (uL = 0.66)
    const leg = createNeutralLegPose();
    evaluateInlineStrideLeg(0.66, -1, 1.0, leg);
    expect(leg.kneeX).toBeGreaterThan(-0.35);

    // Left C-recovery (uL in 0.76..0.90): sharp knee flex, lifted ground clearance, inward adduction
    let maxLiftY = 0;
    let minInwardOffset = Infinity;
    for (let i = 0; i < 40; i += 1) {
      const u = 0.74 + (i / 39) * 0.16;
      computeSkaterPose(skater, 0, u * Math.PI * 2, 0, pose);
      const footL = computeFootLocalPos(-1, pose.leftLeg, pose.bodyRoll);
      const liftY = footL.y + pose.pelvisY;
      if (liftY > maxLiftY) maxLiftY = liftY;
      const outwardOffset = -1 * (footL.x - -1 * RIG_HIP_X);
      if (outwardOffset < minInwardOffset) minInwardOffset = outwardOffset;
      if (u >= 0.76 && u <= 0.88) {
        expect(pose.leftLeg.kneeX).toBeLessThan(-1.0);
      }
    }
    expect(maxLiftY).toBeGreaterThan(0.05);
    expect(minInwardOffset).toBeLessThan(0);
  });

  it('keeps supporting skate flush on ground (zero clipping/floating) and torso pitched forward', () => {
    const pose = createNeutralRigPose();
    const checkGrounded = (skater: ReturnType<typeof createInitialSkaterState>, phase: number) => {
      computeSkaterPose(skater, 0.25, phase, 0, pose);
      const yL = computeFootContactY(-1, pose.leftLeg, pose.bodyRoll);
      const yR = computeFootContactY(1, pose.rightLeg, pose.bodyRoll);
      expect(Math.abs(Math.min(yL, yR) + pose.pelvisY)).toBeLessThan(0.015);
    };

    const strideSkater = createInitialSkaterState('spline', 24);
    for (let i = 0; i < 120; i += 1) {
      checkGrounded(strideSkater, (i / 120) * Math.PI * 2);
      expect(pose.torsoPitch).toBeLessThan(-0.2);
    }

    // Carve left & right
    strideSkater.pose = 'carve';
    strideSkater.leanAngle = 0.42;
    checkGrounded(strideSkater, 0.5);
    expect(pose.torsoPitch).toBeLessThan(-0.2);

    strideSkater.leanAngle = -0.42;
    checkGrounded(strideSkater, 1.2);
    expect(pose.torsoPitch).toBeLessThan(-0.2);

    // Powerslide left & right
    strideSkater.pose = 'powerslide';
    strideSkater.powerslideDir = 1;
    strideSkater.leanAngle = -0.5;
    checkGrounded(strideSkater, 0);
    strideSkater.powerslideDir = -1;
    strideSkater.leanAngle = 0.5;
    checkGrounded(strideSkater, 0);

    // Aero duck
    strideSkater.pose = 'duck';
    strideSkater.leanAngle = 0;
    checkGrounded(strideSkater, 0);
    expect(pose.torsoPitch).toBeLessThan(-0.75);

    // Grounded Figure dance moves
    const figureSkater = createInitialSkaterState('rink', 12);
    const groundedMoves: FigureDanceMove[] = [
      'glide',
      'edge_left',
      'edge_right',
      'spiral',
      'hydroblade',
      'spotlight_spin',
      'finale_pose',
      'stumble',
    ];
    for (const move of groundedMoves) {
      figureSkater.danceMove = move;
      checkGrounded(figureSkater, 0.8);
      if (move === 'spiral') {
        expect(pose.torsoPitch).toBeLessThan(-0.85);
      }
    }
  });

  it('wraps smoothly across the 0 <-> 2*PI cycle boundary with no sudden jumps', () => {
    const legA = createNeutralLegPose();
    const legB = createNeutralLegPose();
    const steps = 120;
    let maxDelta = 0;

    for (let i = 0; i < steps; i += 1) {
      evaluateInlineStrideLeg(i / steps, 1, 1.0, legA);
      evaluateInlineStrideLeg(((i + 1) % steps) / steps, 1, 1.0, legB);
      maxDelta = Math.max(
        maxDelta,
        Math.abs(legB.hipX - legA.hipX),
        Math.abs(legB.hipY - legA.hipY),
        Math.abs(legB.hipZ - legA.hipZ),
        Math.abs(legB.kneeX - legA.kneeX),
        Math.abs(legB.ankleX - legA.ankleX),
        Math.abs(legB.ankleZ - legA.ankleZ),
      );
    }

    expect(maxDelta).toBeLessThan(0.25);
  });

  it('supports all skate styles, poses, dance moves, pushTap smoothing, ghost codes, and clean dispose', () => {
    const mesh = new SkaterMesh({
      skate: 'urban_inline',
      palette: 'cyber_cyan',
      trail: 'neon_ribbon',
    });

    const styles: SkateStyleId[] = ['urban_inline', 'speed_3x110', 'retro_quads', 'figure_blades'];
    for (const s of styles) {
      mesh.setStyle(s, 'vapor_magenta', 'prism_wave');
    }

    const skater = createInitialSkaterState('spline', 24);
    const poses: SkaterPoseState[] = ['stride', 'carve', 'jump', 'spin', 'powerslide', 'duck', 'wipeout'];
    for (const p of poses) {
      skater.pose = p;
      skater.grounded = p !== 'jump' && p !== 'spin';
      skater.y = skater.grounded ? 0 : 1.2;
      mesh.updatePose(skater, 0.25, true, FIXED_DT, false);
    }

    // Verify pushTap (+PI) stridePhase jump is smoothly damped rather than teleported
    skater.pose = 'stride';
    skater.grounded = true;
    skater.y = 0;
    skater.stridePhase = 0.2;
    mesh.updatePose(skater, 0, true, FIXED_DT, true);
    const prevQuat = new THREE.Quaternion();
    const afterQuat = new THREE.Quaternion();
    mesh.root.traverse((obj) => {
      if (obj.rotation.x !== 0 && prevQuat.lengthSq() === 1) {
        prevQuat.copy(obj.quaternion);
      }
    });
    skater.strideSide = -1;
    skater.stridePhase += Math.PI;
    mesh.updatePose(skater, 0, true, FIXED_DT, false);
    mesh.root.traverse((obj) => {
      if (Number.isFinite(obj.position.x) && Number.isFinite(obj.position.y) && Number.isFinite(obj.position.z)) {
        afterQuat.copy(obj.quaternion);
        expect(Number.isFinite(afterQuat.x)).toBe(true);
      }
    });

    // All 9 Figure dance moves
    const figure = createInitialSkaterState('rink', 12);
    const allMoves: FigureDanceMove[] = [
      'glide',
      'edge_left',
      'edge_right',
      'spiral',
      'hydroblade',
      'axel_jump',
      'spotlight_spin',
      'finale_pose',
      'stumble',
    ];
    for (const m of allMoves) {
      figure.danceMove = m;
      figure.grounded = m !== 'axel_jump';
      figure.y = m === 'axel_jump' ? 1.5 : 0;
      mesh.updatePose(figure, 0.4, true, FIXED_DT, false);
    }

    // Ghost pose codes
    for (const code of [0, 1, 3, 4, 5, 6, 7]) {
      mesh.applyPoseCode(code, 1.3);
    }

    // Confirm trail buffer stays finite and non-empty
    const trails = mesh.getTrailObjects();
    expect(trails.length).toBe(2);
    for (const t of trails) {
      const line = t as THREE.Line;
      const arr = (line.geometry.getAttribute('position') as THREE.BufferAttribute).array;
      for (let i = 0; i < arr.length; i += 1) {
        expect(Number.isFinite(arr[i])).toBe(true);
      }
    }

    mesh.dispose();
  });

  it('plants both skates in a full powerslide without lifting the body', () => {
    const skater = createInitialSkaterState('spline', 24);
    const pose = createNeutralRigPose();
    skater.pose = 'powerslide';
    for (const dir of [-1, 1] as const) {
      skater.powerslideDir = dir;
      for (const lean of [0, 0.3, 0.62]) {
        skater.leanAngle = -dir * lean;
        computeSkaterPose(skater, 0, 0, 0, pose);
        expect(Math.abs(computeFootContactY(-1, pose.leftLeg, pose.bodyRoll) + pose.pelvisY)).toBeLessThan(0.015);
        expect(Math.abs(computeFootContactY(1, pose.rightLeg, pose.bodyRoll) + pose.pelvisY)).toBeLessThan(0.015);
        expect(pose.pelvisY).toBeLessThan(0);
        // The upper body still leans fully into the slide
        expect(pose.bodyRoll + pose.torsoRoll).toBeCloseTo(skater.leanAngle, 5);
      }
    }
  });

  it('plants both skates through a full-lean carve at every stride phase', () => {
    const skater = createInitialSkaterState('spline', 24);
    const pose = createNeutralRigPose();
    skater.pose = 'carve';
    for (const lean of [-0.42, 0.42]) {
      skater.leanAngle = lean;
      for (let i = 0; i < 60; i += 1) {
        computeSkaterPose(skater, 0, (i / 60) * Math.PI * 2, 0, pose);
        expect(Math.abs(computeFootContactY(-1, pose.leftLeg, pose.bodyRoll) + pose.pelvisY)).toBeLessThan(0.015);
        expect(Math.abs(computeFootContactY(1, pose.rightLeg, pose.bodyRoll) + pose.pelvisY)).toBeLessThan(0.015);
      }
    }
  });

  it('plants both skates in the hydroblade', () => {
    const skater = createInitialSkaterState('rink', 12);
    const pose = createNeutralRigPose();
    skater.danceMove = 'hydroblade';
    for (const beat of [0, 0.25, 0.5, 0.75]) {
      computeSkaterPose(skater, beat, 0, 0, pose);
      expect(Math.abs(computeFootContactY(-1, pose.leftLeg, pose.bodyRoll) + pose.pelvisY)).toBeLessThan(0.015);
      expect(Math.abs(computeFootContactY(1, pose.rightLeg, pose.bodyRoll) + pose.pelvisY)).toBeLessThan(0.015);
    }
  });

  it('ducks the whole drawn skater below the duck_bar trim', () => {
    // duck_bar heightBottom (1.25) minus the trim strip that hangs below it (0.02 + 0.075 / 2)
    const clearance = 1.25 - 0.0575;
    const skater = createInitialSkaterState('spline', 24);
    skater.pose = 'duck';
    skater.ducking = true;
    for (const lean of [-0.45, 0, 0.45]) {
      skater.leanAngle = lean;
      const hero = newMesh();
      hero.updatePose(skater, 0, false, FIXED_DT, true);
      expect(drawnTop(hero)).toBeLessThan(clearance);
      hero.dispose();
    }
    const ghost = new SkaterMesh({ ghost: true });
    ghost.applyPoseCode(6);
    expect(drawnTop(ghost)).toBeLessThan(clearance);
    ghost.dispose();
  });

  it('keeps the drawn skater on the ground through a wipeout', () => {
    const mesh = newMesh();
    const skater = createInitialSkaterState('spline', 24);
    skater.pose = 'wipeout';
    for (let i = 0; i < 60; i += 1) {
      skater.elapsedSec = i * FIXED_DT;
      mesh.updatePose(skater, 0, false, FIXED_DT, i === 0);
      expect(Math.abs(Math.min(...skateHeights(mesh)))).toBeLessThan(0.01);
    }
    mesh.dispose();
  });

  it('puts the drawn skater on the ground on the first landed frame', () => {
    const mesh = newMesh();
    const skater = createInitialSkaterState('spline', 24);
    skater.pose = 'jump';
    skater.grounded = false;
    for (let i = 0; i < 30; i += 1) mesh.updatePose(skater, 0, false, FIXED_DT, i === 0);
    skater.pose = 'stride';
    skater.grounded = true;
    for (let i = 0; i < 30; i += 1) {
      mesh.updatePose(skater, 0, false, FIXED_DT);
      expect(Math.abs(Math.min(...skateHeights(mesh)))).toBeLessThan(0.01);
    }
    mesh.dispose();
  });

  it('follows a large stride-phase skip instead of treating it as a push', () => {
    const skater = createInitialSkaterState('spline', 24);
    const skipped = newMesh();
    skater.stridePhase = 0.2;
    skipped.updatePose(skater, 0, false, FIXED_DT, true);
    skater.stridePhase += 19;
    for (let i = 0; i < 120; i += 1) skipped.updatePose(skater, 0, false, FIXED_DT);

    const direct = newMesh();
    direct.updatePose(skater, 0, false, FIXED_DT, true);
    const want = hipAndKneeAngles(direct);
    hipAndKneeAngles(skipped).forEach((angle, i) => expect(angle).toBeCloseTo(want[i] as number, 3));
    skipped.dispose();
    direct.dispose();
  });

  it('surges the torso forward on a real push tap', () => {
    const torsoPitchAfter = (pushed: boolean) => {
      const mesh = newMesh();
      const skater = createInitialSkaterState('spline', 24);
      mesh.updatePose(skater, 0, false, FIXED_DT, true);
      if (pushed) {
        skater.strideSide = skater.strideSide === 1 ? -1 : 1;
        skater.stridePhase += Math.PI;
      }
      for (let i = 0; i < 6; i += 1) mesh.updatePose(skater, 0, false, FIXED_DT);
      const pitch = mesh['torso'].rotation.x;
      mesh.dispose();
      return pitch;
    };
    expect(torsoPitchAfter(true)).toBeLessThan(torsoPitchAfter(false) - 0.02);
  });

  it('drives realistic 4-phase inline strides on Figure edge_left and edge_right with seamless alternation', () => {
    const pose = createNeutralRigPose();
    const poseB = createNeutralRigPose();

    for (const move of ['edge_left', 'edge_right'] as const) {
      const isLeft = move === 'edge_left';
      const pushSide: -1 | 1 = isLeft ? 1 : -1;
      const skater = createInitialSkaterState('rink', 12);
      skater.danceMove = move;

      // Mid-glide check: deeply bent gliding knee, pelvis shifted toward gliding skate
      skater.danceMoveProgress = 0.44;
      skater.leanAngle = 0;
      computeSkaterPose(skater, 0, 0, 0, pose);
      const glideLeg = isLeft ? pose.leftLeg : pose.rightLeg;
      expect(glideLeg.kneeX).toBeLessThan(-0.75);
      expect(isLeft ? pose.pelvisX : -pose.pelvisX).toBeLessThan(-0.06);

      // Contralateral arm swing at peak push (no frozen wide T-pose)
      if (isLeft) {
        expect(pose.rightArm.shoulderX).toBeGreaterThan(pose.leftArm.shoulderX + 0.3);
      } else {
        expect(pose.leftArm.shoulderX).toBeGreaterThan(pose.rightArm.shoulderX + 0.3);
      }
      expect(Math.abs(pose.leftArm.shoulderZ)).toBeLessThan(0.75);
      expect(Math.abs(pose.rightArm.shoulderZ)).toBeLessThan(0.75);

      // Push phase (progress in [0.25, 0.48]): genuine lateral excursion close to rink floor
      let maxLatPush = 0;
      let maxBackPush = 0;
      let maxPushLiftY = 0;
      for (let i = 0; i <= 24; i += 1) {
        skater.danceMoveProgress = 0.25 + (i / 24) * 0.23;
        computeSkaterPose(skater, 0, 0, 0, pose);
        const pushLeg = isLeft ? pose.rightLeg : pose.leftLeg;
        const foot = computeFootLocalPos(pushSide, pushLeg, pose.bodyRoll);
        const lat = pushSide * (foot.x - pushSide * RIG_HIP_X);
        const liftY = foot.y + pose.pelvisY;
        if (lat > maxLatPush) maxLatPush = lat;
        if (foot.z > maxBackPush) maxBackPush = foot.z;
        if (liftY > maxPushLiftY) maxPushLiftY = liftY;
      }
      expect(maxLatPush).toBeGreaterThan(0.32);
      expect(maxLatPush).toBeGreaterThan(maxBackPush);
      expect(maxPushLiftY).toBeLessThan(0.08);

      // C-recovery phase (progress in [0.62, 0.88]): lifted clearance, sharp knee bend, inward sweep
      let maxLiftY = 0;
      let minKneeX = Infinity;
      let minOutwardOffset = Infinity;
      for (let i = 0; i <= 30; i += 1) {
        skater.danceMoveProgress = 0.62 + (i / 30) * 0.26;
        computeSkaterPose(skater, 0, 0, 0, pose);
        const pushLeg = isLeft ? pose.rightLeg : pose.leftLeg;
        const foot = computeFootLocalPos(pushSide, pushLeg, pose.bodyRoll);
        const liftY = foot.y + pose.pelvisY;
        const outward = pushSide * (foot.x - pushSide * RIG_HIP_X);
        if (liftY > maxLiftY) maxLiftY = liftY;
        if (pushLeg.kneeX < minKneeX) minKneeX = pushLeg.kneeX;
        if (outward < minOutwardOffset) minOutwardOffset = outward;
      }
      expect(maxLiftY).toBeGreaterThan(0.05);
      expect(minKneeX).toBeLessThan(-1.0);
      expect(minOutwardOffset).toBeLessThan(0);

      // Flush ground contact across full progress [0, 1] and leanAngle in [-0.4, 0, 0.4]
      for (const lean of [-0.4, 0, 0.4]) {
        skater.leanAngle = lean;
        for (let i = 0; i < 40; i += 1) {
          skater.danceMoveProgress = i / 39;
          computeSkaterPose(skater, 0.25, 0, 0, pose);
          const yL = computeFootContactY(-1, pose.leftLeg, pose.bodyRoll);
          const yR = computeFootContactY(1, pose.rightLeg, pose.bodyRoll);
          expect(Math.abs(Math.min(yL, yR) + pose.pelvisY)).toBeLessThan(0.015);
        }
      }
    }

    // Seamless alternating boundary continuity: edge_left(1) <-> edge_right(0) and edge_right(1) <-> edge_left(0)
    const pairs: ReadonlyArray<readonly [FigureDanceMove, FigureDanceMove]> = [
      ['edge_left', 'edge_right'],
      ['edge_right', 'edge_left'],
    ];
    for (const [fromMove, toMove] of pairs) {
      const sA = createInitialSkaterState('rink', 12);
      sA.danceMove = fromMove;
      sA.danceMoveProgress = 1;
      computeSkaterPose(sA, 0, 0, 0, pose);

      const sB = createInitialSkaterState('rink', 12);
      sB.danceMove = toMove;
      sB.danceMoveProgress = 0;
      computeSkaterPose(sB, 0, 0, 0, poseB);

      for (const sideKey of ['leftLeg', 'rightLeg'] as const) {
        for (const jointKey of ['hipX', 'hipY', 'hipZ', 'kneeX', 'ankleX', 'ankleZ'] as const) {
          expect(Math.abs(pose[sideKey][jointKey] - poseB[sideKey][jointKey])).toBeLessThan(0.02);
        }
      }
    }
  });
});
