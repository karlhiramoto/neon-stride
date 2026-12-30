import type { SkaterState } from '../core/types';

/** Standing hip-to-wheel geometry (0.31 + 0.27 + 0.32 = 0.90 m, matching original skater height). */
export const RIG_HIP_Y = 0.9;
export const RIG_HIP_X = 0.145;
export const RIG_THIGH_LEN = 0.31;
export const RIG_SHIN_LEN = 0.27;
export const RIG_ANKLE_HEIGHT = 0.32;
export const RIG_UPPER_ARM_LEN = 0.26;
export const RIG_FOREARM_LEN = 0.24;

export interface LegPose {
  /** Hip flexion (+) / extension (-) around X. */
  hipX: number;
  /** Hip yaw around Y (positive turns left skate toe out left; negative turns right toe out right). */
  hipY: number;
  /** Hip abduction/adduction around Z (negative moves left leg outward left; positive moves right leg outward right). */
  hipZ: number;
  /** Knee flexion around X (always <= 0; bends shin backward). */
  kneeX: number;
  /** Ankle pitch around X (dorsiflexion/plantarflexion to keep wheels level along track). */
  ankleX: number;
  /** Ankle edge roll around Z (inside/outside edge angle relative to shin). */
  ankleZ: number;
}

export interface ArmPose {
  shoulderX: number;
  shoulderZ: number;
  /** Elbow flexion around X (>= 0 bends forearm forward). */
  elbowX: number;
}

export interface SkaterRigPose {
  pelvisX: number;
  pelvisY: number;
  bodyYaw: number;
  bodyRoll: number;
  /** Torso pitch around X (NEGATIVE pitches chest forward into an athletic crouch). */
  torsoPitch: number;
  torsoYaw: number;
  torsoRoll: number;
  leftLeg: LegPose;
  rightLeg: LegPose;
  leftArm: ArmPose;
  rightArm: ArmPose;
}

interface Vec3Mutable {
  x: number;
  y: number;
  z: number;
}

interface StrideKnot {
  u: number;
  hipX: number;
  /** Unsigned lateral abduction (multiplied by side: -1 left, +1 right). */
  hipAbduct: number;
  /** Unsigned toe-out yaw (multiplied by -side so toes point outward). */
  toeOut: number;
  kneeX: number;
  /** 1.0 = keep skate completely level longitudinally; < 1 = allow slight trail angle in recovery. */
  ankleLevel: number;
  ankleLiftOffset: number;
  /** Relative inside-edge compensation factor (0 = full shin angle, 1 = vertical boot). */
  edgeComp: number;
  /** Extra small edge bias (signed in right-leg convention, multiplied by side). */
  edgeBias: number;
}

// 4-phase authentic inline skating cycle knots over u in [0, 1):
//   0.00..0.40  Weight-bearing glide (deep bent knee, flat skate under pelvis)
//   0.40..0.66  Lateral power push (~75% sideways, ~25% back, extending knee, inside edge)
//   0.66..0.92  Lift & curved "C" recovery (sharp knee flex, sweeps inward behind glide heel)
//   0.92..1.00  Set-down & weight transfer entry
const STRIDE_KNOTS: readonly StrideKnot[] = [
  { u: 0.0, hipX: 0.62, hipAbduct: -0.06, toeOut: 0.0, kneeX: -1.04, ankleLevel: 1.0, ankleLiftOffset: 0.0, edgeComp: 0.12, edgeBias: 0.05 },
  { u: 0.2, hipX: 0.66, hipAbduct: 0.0, toeOut: 0.0, kneeX: -1.1, ankleLevel: 1.0, ankleLiftOffset: 0.0, edgeComp: 0.1, edgeBias: 0.0 },
  { u: 0.4, hipX: 0.56, hipAbduct: 0.08, toeOut: 0.06, kneeX: -1.02, ankleLevel: 1.0, ankleLiftOffset: 0.0, edgeComp: 0.22, edgeBias: -0.05 },
  { u: 0.54, hipX: 0.14, hipAbduct: 0.44, toeOut: 0.2, kneeX: -0.54, ankleLevel: 1.0, ankleLiftOffset: 0.0, edgeComp: 0.26, edgeBias: 0.0 },
  { u: 0.66, hipX: -0.15, hipAbduct: 0.62, toeOut: 0.26, kneeX: -0.18, ankleLevel: 1.0, ankleLiftOffset: 0.0, edgeComp: 0.28, edgeBias: 0.0 },
  { u: 0.78, hipX: -0.16, hipAbduct: 0.22, toeOut: 0.08, kneeX: -1.28, ankleLevel: 0.76, ankleLiftOffset: -0.16, edgeComp: 0.18, edgeBias: 0.0 },
  { u: 0.88, hipX: 0.3, hipAbduct: -0.09, toeOut: 0.0, kneeX: -1.22, ankleLevel: 0.88, ankleLiftOffset: -0.07, edgeComp: 0.12, edgeBias: 0.0 },
  { u: 0.94, hipX: 0.56, hipAbduct: -0.08, toeOut: 0.0, kneeX: -1.12, ankleLevel: 0.98, ankleLiftOffset: 0.0, edgeComp: 0.12, edgeBias: 0.02 },
];

/** Gliding-leg cycle phase where a Figure left/right inline stride begins (set-down, ankleLiftOffset = 0). */
export const FIGURE_STRIDE_GLIDE_ENTRY_U = 0.94;
/** Pushing-leg cycle phase where a Figure left/right inline stride begins (0.5 cycles ahead of glide entry). */
export const FIGURE_STRIDE_PUSH_START_U = 0.44;

const TWO_PI = Math.PI * 2;
const NUM_KNOTS = STRIDE_KNOTS.length;

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

function wrap01(u: number): number {
  const r = u % 1;
  return r < 0 ? r + 1 : r;
}

function lerpAngle(a: number, b: number, t: number): number {
  const diff = ((((b - a) + Math.PI) % TWO_PI) + TWO_PI) % TWO_PI - Math.PI;
  return a + diff * t;
}

export function createNeutralLegPose(): LegPose {
  return { hipX: 0, hipY: 0, hipZ: 0, kneeX: 0, ankleX: 0, ankleZ: 0 };
}

export function createNeutralArmPose(): ArmPose {
  return { shoulderX: 0, shoulderZ: 0, elbowX: 0 };
}

export function createNeutralRigPose(): SkaterRigPose {
  return {
    pelvisX: 0,
    pelvisY: 0,
    bodyYaw: 0,
    bodyRoll: 0,
    torsoPitch: -0.24,
    torsoYaw: 0,
    torsoRoll: 0,
    leftLeg: createNeutralLegPose(),
    rightLeg: createNeutralLegPose(),
    leftArm: createNeutralArmPose(),
    rightArm: createNeutralArmPose(),
  };
}

function setLeg(
  out: LegPose,
  hipX: number,
  hipY: number,
  hipZ: number,
  kneeX: number,
  ankleX: number,
  ankleZ: number,
): void {
  out.hipX = hipX;
  out.hipY = hipY;
  out.hipZ = hipZ;
  out.kneeX = kneeX;
  out.ankleX = ankleX;
  out.ankleZ = ankleZ;
}

function setArm(out: ArmPose, shoulderX: number, shoulderZ: number, elbowX: number): void {
  out.shoulderX = shoulderX;
  out.shoulderZ = shoulderZ;
  out.elbowX = elbowX;
}

function lerpLeg(out: LegPose, a: Readonly<LegPose>, b: Readonly<LegPose>, t: number): void {
  out.hipX = lerp(a.hipX, b.hipX, t);
  out.hipY = lerp(a.hipY, b.hipY, t);
  out.hipZ = lerp(a.hipZ, b.hipZ, t);
  out.kneeX = lerp(a.kneeX, b.kneeX, t);
  out.ankleX = lerp(a.ankleX, b.ankleX, t);
  out.ankleZ = lerp(a.ankleZ, b.ankleZ, t);
}

function lerpArm(out: ArmPose, a: Readonly<ArmPose>, b: Readonly<ArmPose>, t: number): void {
  out.shoulderX = lerp(a.shoulderX, b.shoulderX, t);
  out.shoulderZ = lerp(a.shoulderZ, b.shoulderZ, t);
  out.elbowX = lerp(a.elbowX, b.elbowX, t);
}

/**
 * Applies a Three.js Euler rotation with order 'ZXY' (R = Rz * Rx * Ry) in place.
 */
function rotateZXY(v: Vec3Mutable, rx: number, ry: number, rz: number): void {
  const cy = Math.cos(ry);
  const sy = Math.sin(ry);
  const x1 = v.x * cy + v.z * sy;
  const y1 = v.y;
  const z1 = -v.x * sy + v.z * cy;

  const cx = Math.cos(rx);
  const sx = Math.sin(rx);
  const x2 = x1;
  const y2 = y1 * cx - z1 * sx;
  const z2 = y1 * sx + z1 * cx;

  const cz = Math.cos(rz);
  const sz = Math.sin(rz);
  v.x = x2 * cz - y2 * sz;
  v.y = x2 * sz + y2 * cz;
  v.z = z2;
}

const SCRATCH_FK: Vec3Mutable = { x: 0, y: 0, z: 0 };

/**
 * Exact analytical forward kinematics matching SkaterMesh's Three.js hierarchy:
 *   bodyRoll (Z) -> hip (ZXY) -> knee (X) -> ankle (ZXY) -> wheel contact (0, -RIG_ANKLE_HEIGHT, 0)
 * Note: bodyYaw (Y) preserves vertical Y height and is excluded so result is in pre-yaw body frame.
 */
export function computeFootLocalPos(
  side: -1 | 1,
  leg: Readonly<LegPose>,
  bodyRoll: number,
  out: Vec3Mutable = { x: 0, y: 0, z: 0 },
): Vec3Mutable {
  // Ankle local wheel bottom
  out.x = 0;
  out.y = -RIG_ANKLE_HEIGHT;
  out.z = 0;

  // Ankle ZXY -> Knee space
  rotateZXY(out, leg.ankleX, 0, leg.ankleZ);
  out.y -= RIG_SHIN_LEN;

  // Knee X -> Hip space
  const cx = Math.cos(leg.kneeX);
  const sx = Math.sin(leg.kneeX);
  const ky = out.y * cx - out.z * sx;
  const kz = out.y * sx + out.z * cx;
  out.y = ky - RIG_THIGH_LEN;
  out.z = kz;

  // Hip ZXY -> Body space
  rotateZXY(out, leg.hipX, leg.hipY, leg.hipZ);
  out.x += side * RIG_HIP_X;
  out.y += RIG_HIP_Y;

  // Body roll Z (matches Three.js XYZ Euler with rx=0, rz=bodyRoll before ry=bodyYaw)
  const cb = Math.cos(bodyRoll);
  const sb = Math.sin(bodyRoll);
  const bx = out.x * cb - out.y * sb;
  const by = out.x * sb + out.y * cb;
  out.x = bx;
  out.y = by;

  return out;
}

export function computeFootContactY(side: -1 | 1, leg: Readonly<LegPose>, bodyRoll: number): number {
  return computeFootLocalPos(side, leg, bodyRoll, SCRATCH_FK).y;
}

/**
 * Periodic cubic Hermite interpolation for a single named scalar field across STRIDE_KNOTS.
 * Uses bounded slope averages across non-uniform knot spans to prevent overshoot spikes.
 */
function sampleStrideKnot(
  segIdx: number,
  t: number,
  dt: number,
  getter: (k: StrideKnot) => number,
): number {
  const i0 = (segIdx - 1 + NUM_KNOTS) % NUM_KNOTS;
  const i1 = segIdx;
  const i2 = (segIdx + 1) % NUM_KNOTS;
  const i3 = (segIdx + 2) % NUM_KNOTS;

  const k0 = STRIDE_KNOTS[i0] as StrideKnot;
  const k1 = STRIDE_KNOTS[i1] as StrideKnot;
  const k2 = STRIDE_KNOTS[i2] as StrideKnot;
  const k3 = STRIDE_KNOTS[i3] as StrideKnot;

  const y0 = getter(k0);
  const y1 = getter(k1);
  const y2 = getter(k2);
  const y3 = getter(k3);

  let dtPrev = k1.u - k0.u;
  if (dtPrev <= 0) dtPrev += 1;
  let dtNext = k3.u - k2.u;
  if (dtNext <= 0) dtNext += 1;

  const sPrev = (y1 - y0) / dtPrev;
  const sCurr = (y2 - y1) / dt;
  const sNext = (y3 - y2) / dtNext;

  // Monotone-guarded harmonic/weighted slopes prevent ringing at push->recovery transition
  const m1 = sPrev * sCurr <= 0 ? 0 : 0.5 * (sPrev + sCurr);
  const m2 = sCurr * sNext <= 0 ? 0 : 0.5 * (sCurr + sNext);

  const t2 = t * t;
  const t3 = t2 * t;
  const h00 = 2 * t3 - 3 * t2 + 1;
  const h10 = t3 - 2 * t2 + t;
  const h01 = -2 * t3 + 3 * t2;
  const h11 = t3 - t2;

  return h00 * y1 + h10 * (m1 * dt) + h01 * y2 + h11 * (m2 * dt);
}

/**
 * Evaluates one leg through the 4-phase inline skating stride cycle (C^1 periodic over [0, 1)).
 */
export function evaluateInlineStrideLeg(
  uRaw: number,
  side: -1 | 1,
  intensity: number,
  out: LegPose,
): void {
  const u = wrap01(uRaw);
  const safeIntensity = clamp(intensity, 0.45, 1.3);

  // Locate enclosing periodic knot span
  let segIdx = NUM_KNOTS - 1;
  for (let i = 0; i < NUM_KNOTS - 1; i += 1) {
    const a = STRIDE_KNOTS[i] as StrideKnot;
    const b = STRIDE_KNOTS[i + 1] as StrideKnot;
    if (u >= a.u && u < b.u) {
      segIdx = i;
      break;
    }
  }
  const k1 = STRIDE_KNOTS[segIdx] as StrideKnot;
  const k2 = STRIDE_KNOTS[(segIdx + 1) % NUM_KNOTS] as StrideKnot;
  let span = k2.u - k1.u;
  if (span <= 0) span += 1;
  let localU = u - k1.u;
  if (localU < 0) localU += 1;
  const t = clamp(localU / span, 0, 1);

  const baseHipX = sampleStrideKnot(segIdx, t, span, (k) => k.hipX);
  const rawAbduct = sampleStrideKnot(segIdx, t, span, (k) => k.hipAbduct);
  const rawToeOut = sampleStrideKnot(segIdx, t, span, (k) => k.toeOut);
  const baseKneeX = sampleStrideKnot(segIdx, t, span, (k) => k.kneeX);
  const ankleLevel = sampleStrideKnot(segIdx, t, span, (k) => k.ankleLevel);
  const ankleLiftOffset = sampleStrideKnot(segIdx, t, span, (k) => k.ankleLiftOffset);
  const edgeComp = sampleStrideKnot(segIdx, t, span, (k) => k.edgeComp);
  const edgeBias = sampleStrideKnot(segIdx, t, span, (k) => k.edgeBias);

  // Scale positive lateral push abduction & knee bend depth with speed/boost intensity
  const abductScaled = rawAbduct > 0 ? rawAbduct * safeIntensity : rawAbduct * clamp(safeIntensity, 0.7, 1.15);
  const hipX = baseHipX;
  const hipZ = side * abductScaled;
  const hipY = -side * rawToeOut * clamp(safeIntensity, 0.7, 1.2);
  const kneeX = clamp(baseKneeX, -1.55, -0.06);
  const ankleX = -(hipX + kneeX) * ankleLevel + ankleLiftOffset;
  const ankleZ = -hipZ * edgeComp + side * edgeBias;

  setLeg(out, hipX, hipY, hipZ, kneeX, ankleX, ankleZ);
}

/** Lean range (rad) over which striding blends into a two-footed carve. */
const CARVE_LEAN_MIN = 0.08;
const CARVE_LEAN_FULL = 0.36;

const SCRATCH_CARVE_L = createNeutralLegPose();
const SCRATCH_CARVE_R = createNeutralLegPose();
const SCRATCH_GLIDE_L = createNeutralLegPose();
const SCRATCH_GLIDE_R = createNeutralLegPose();

function applyCarveScissorBlend(
  leanAngle: number,
  pose: SkaterState['pose'],
  out: SkaterRigPose,
): void {
  const leanAbs = Math.abs(leanAngle);
  const rawBlend = smoothstep(CARVE_LEAN_MIN, CARVE_LEAN_FULL, leanAbs);
  const carveWeight = pose === 'carve' ? Math.max(0.45, rawBlend) * 0.78 : rawBlend * 0.72;
  if (carveWeight <= 0.001) return;

  // leanAngle > 0 = turning LEFT (left leg is inside); leanAngle < 0 = turning RIGHT (right leg is inside)
  const turnSign = leanAngle >= 0 ? -1 : 1; // -1 = left turn, +1 = right turn
  const leftIsInside = turnSign < 0;
  const edgeMag = clamp(leanAbs * 0.55, 0.08, 0.24);

  // Authentic parallel inline scissor carve: inside skate leads forward, outside trails & presses
  const insideHipX = 0.72;
  const insideKneeX = -1.1;
  const insideHipZ = turnSign * 0.14;
  const insideAnkleZ = -turnSign * edgeMag;

  const outsideHipX = 0.28;
  const outsideKneeX = -0.78;
  const outsideHipZ = turnSign * -0.22;
  const outsideAnkleZ = -turnSign * (edgeMag * 0.9);

  if (leftIsInside) {
    setLeg(SCRATCH_CARVE_L, insideHipX, 0.04, insideHipZ, insideKneeX, -(insideHipX + insideKneeX), insideAnkleZ);
    setLeg(SCRATCH_CARVE_R, outsideHipX, -0.05, outsideHipZ, outsideKneeX, -(outsideHipX + outsideKneeX), outsideAnkleZ);
  } else {
    setLeg(SCRATCH_CARVE_L, outsideHipX, 0.05, outsideHipZ, outsideKneeX, -(outsideHipX + outsideKneeX), outsideAnkleZ);
    setLeg(SCRATCH_CARVE_R, insideHipX, -0.04, insideHipZ, insideKneeX, -(insideHipX + insideKneeX), insideAnkleZ);
  }

  lerpLeg(out.leftLeg, out.leftLeg, SCRATCH_CARVE_L, carveWeight);
  lerpLeg(out.rightLeg, out.rightLeg, SCRATCH_CARVE_R, carveWeight);

  out.pelvisX = lerp(out.pelvisX, turnSign * 0.08, carveWeight);
  out.torsoPitch = lerp(out.torsoPitch, -0.38, carveWeight * 0.6);
  out.torsoRoll = lerp(out.torsoRoll, -leanAngle * 0.22, carveWeight);
  out.leftArm.shoulderZ = lerp(out.leftArm.shoulderZ, -0.58, carveWeight);
  out.rightArm.shoulderZ = lerp(out.rightArm.shoulderZ, 0.58, carveWeight);
}

/** Sets pelvisY so the lower skate touches y = 0. */
export function groundPose(out: SkaterRigPose): void {
  const yL = computeFootContactY(-1, out.leftLeg, out.bodyRoll);
  const yR = computeFootContactY(1, out.rightLeg, out.bodyRoll);
  out.pelvisY = -Math.min(yL, yR);
}

const PLANT_KNEE_MAX_BEND = -2.1;
const PLANT_KNEE_MIN_BEND = -0.3;

/**
 * Bends or extends one leg until its skate reaches `targetY` (body frame, before pelvisY), as far as the knee allows.
 * Hip and ankle share the knee change equally, so the skate keeps its pitch and stays under the hip.
 */
function reachFootHeight(side: -1 | 1, leg: LegPose, bodyRoll: number, targetY: number): void {
  const { hipX, kneeX, ankleX } = leg;
  let lo = Math.min(kneeX, PLANT_KNEE_MAX_BEND);
  let hi = Math.max(kneeX, PLANT_KNEE_MIN_BEND);
  // A straighter knee always lowers the skate, so bisect on knee angle
  for (let i = 0; i < 14; i += 1) {
    const mid = (lo + hi) * 0.5;
    const half = (mid - kneeX) * 0.5;
    leg.kneeX = mid;
    leg.hipX = hipX - half;
    leg.ankleX = ankleX - half;
    if (computeFootContactY(side, leg, bodyRoll) > targetY) lo = mid;
    else hi = mid;
  }
}

/**
 * Grounds the pose with both skates down: the raised leg extends halfway, then the lower leg bends to meet it.
 * `amount` blends from the authored foot lift (0) to fully planted (1).
 */
function plantBothSkates(out: SkaterRigPose, amount = 1): void {
  const yL = computeFootContactY(-1, out.leftLeg, out.bodyRoll);
  const yR = computeFootContactY(1, out.rightLeg, out.bodyRoll);
  const lift = Math.abs(yL - yR) * (1 - amount);
  const highSide = yL > yR ? -1 : 1;
  const lowSide = yL > yR ? 1 : -1;
  const highLeg = yL > yR ? out.leftLeg : out.rightLeg;
  const lowLeg = yL > yR ? out.rightLeg : out.leftLeg;
  reachFootHeight(highSide, highLeg, out.bodyRoll, (yL + yR + lift) * 0.5);
  reachFootHeight(lowSide, lowLeg, out.bodyRoll, computeFootContactY(highSide, highLeg, out.bodyRoll) - lift);
  groundPose(out);
}

/** Cancels `amount` of the body's roll at the hips; at 1 the authored leg angles stay relative to the ground. */
function counterRollLegs(out: SkaterRigPose, amount = 1): void {
  out.leftLeg.hipZ -= out.bodyRoll * amount;
  out.rightLeg.hipZ -= out.bodyRoll * amount;
}

/**
 * Speed-skater aero egg tuck: horizontal forward torso, deep knees, arms behind back.
 * Must keep the whole drawn skater under the duck_bar trim (~1.19 m), not just the 0.95 m collider.
 */
function setDuckTuck(out: SkaterRigPose): void {
  out.torsoPitch = -1.22;
  setLeg(out.leftLeg, 1.17, 0.02, -0.08, -1.9, 0.73, 0.02);
  setLeg(out.rightLeg, 1.07, -0.02, 0.08, -1.82, 0.75, -0.02);
  setArm(out.leftArm, -0.62, -0.12, 0.95);
  setArm(out.rightArm, -0.62, 0.12, 0.95);
  groundPose(out);
}

/**
 * Computes full articulated skater pose for all gameplay modes and Figure dance moves.
 * Zero heap allocations: writes directly into caller-provided `out`.
 */
export function computeSkaterPose(
  skater: SkaterState,
  beatPhase: number,
  visualStridePhase: number,
  pushBurst: number,
  out: SkaterRigPose,
): void {
  const uL = wrap01(visualStridePhase / TWO_PI);
  const uR = wrap01(uL + 0.5);
  const burst = clamp(pushBurst, 0, 1);

  out.pelvisX = 0;
  out.pelvisY = 0;
  out.bodyYaw = 0;
  out.bodyRoll = skater.leanAngle;
  out.torsoPitch = -0.32;
  out.torsoYaw = 0;
  out.torsoRoll = 0;

  if (skater.mode === 'rink' && skater.danceMove) {
    const beatBounce = Math.sin(beatPhase * Math.PI);
    const beatSway = Math.sin(beatPhase * TWO_PI);
    switch (skater.danceMove) {
      case 'edge_left':
      case 'edge_right': {
        const dir = skater.danceMove === 'edge_left' ? -1 : 1;
        // Default to 0.44 (peak lateral push uPush = 0.66) when danceMoveProgress is omitted in standalone pose calls
        const progress = clamp(skater.danceMoveProgress ?? 0.44, 0, 1);
        const uGlide = wrap01(FIGURE_STRIDE_GLIDE_ENTRY_U + progress * 0.5);
        const uPush = wrap01(FIGURE_STRIDE_PUSH_START_U + progress * 0.5);
        const uLeft = dir < 0 ? uGlide : uPush;
        const uRight = dir < 0 ? uPush : uGlide;

        const strideEnv = Math.sin(progress * Math.PI);
        const speedNorm = clamp(skater.speed / 22, 0, 1.1);
        const intensity = clamp(0.88 + speedNorm * 0.1 + strideEnv * 0.06, 0.86, 1.04);

        evaluateInlineStrideLeg(uLeft, -1, intensity, out.leftLeg);
        evaluateInlineStrideLeg(uRight, 1, intensity, out.rightLeg);

        // Pelvis shifts smoothly over the gliding skate (uLeft=0.22 -> shift=-1 -> pelvisX < 0 LEFT)
        const shift = -Math.cos((uLeft - 0.22) * TWO_PI);
        out.pelvisX = shift * 0.12 * intensity;
        // Match spline stride roll sign so the pushing hip drops slightly and pushing wheels stay pressed on the rink
        out.bodyRoll = clamp(skater.leanAngle * 0.2 + shift * 0.055, -0.15, 0.15);
        out.bodyYaw = -dir * 0.12 * strideEnv + beatSway * 0.03;
        out.torsoPitch = -(0.28 + speedNorm * 0.06 + strideEnv * 0.06 + beatBounce * 0.02);
        out.torsoYaw = -shift * 0.17;
        out.torsoRoll = clamp(
          skater.leanAngle * 0.45 - dir * 0.1 * strideEnv - shift * 0.06,
          -0.32,
          0.32,
        );

        // Athletic contralateral inline arm counter-swing (gliding left / shift < 0 -> right arm forward, left arm back)
        const armSwing = 0.54 + speedNorm * 0.14 + strideEnv * 0.12;
        setArm(
          out.leftArm,
          0.12 + shift * armSwing,
          -0.28 - Math.max(0, -shift) * 0.16 - strideEnv * 0.06,
          0.82 + Math.max(0, shift) * 0.22,
        );
        setArm(
          out.rightArm,
          0.12 - shift * armSwing,
          0.28 + Math.max(0, shift) * 0.16 + strideEnv * 0.06,
          0.82 + Math.max(0, -shift) * 0.22,
        );
        groundPose(out);
        return;
      }
      case 'spiral':
        // True arabesque spiral: near-horizontal forward torso, extended skating leg, lifted trailing leg
        out.torsoPitch = -1.04 - beatBounce * 0.04;
        out.bodyRoll = 0.06;
        setLeg(out.leftLeg, 0.08, 0.0, -0.04, -0.16, 0.08, 0.0);
        setLeg(out.rightLeg, -1.32 - beatBounce * 0.08, -0.12, 0.08, -0.08, -0.35, 0.0);
        setArm(out.leftArm, -0.28, -1.28 - beatBounce * 0.08, 0.18);
        setArm(out.rightArm, -0.28, 1.28 + beatBounce * 0.08, 0.18);
        groundPose(out);
        return;
      case 'hydroblade':
        // Dramatic low single-knee carve skimming the rink
        out.bodyYaw = -0.82 + beatSway * 0.05;
        out.torsoPitch = -0.68 - beatBounce * 0.04;
        out.bodyRoll = -0.34 - beatBounce * 0.04;
        out.pelvisX = 0.08;
        setLeg(out.leftLeg, 0.88, 0.08, -0.08, -1.46, 0.58, 0.12);
        setLeg(out.rightLeg, -0.42, -0.22, 0.62, -0.28, 0.66, -0.16);
        setArm(out.leftArm, 0.72, -0.92, 0.45);
        setArm(out.rightArm, -0.38, 1.12, 0.3);
        counterRollLegs(out);
        plantBothSkates(out);
        return;
      case 'axel_jump':
        out.bodyYaw = skater.airSpinRad;
        out.torsoPitch = -0.08;
        setLeg(out.leftLeg, 0.24, 0.0, 0.06, -0.42, -0.25, 0.0);
        setLeg(out.rightLeg, 0.62, -0.12, -0.14, -1.22, -0.2, 0.0);
        setArm(out.leftArm, 0.32, -0.14, 1.25);
        setArm(out.rightArm, 0.32, 0.14, 1.25);
        return;
      case 'spotlight_spin': {
        out.bodyYaw = skater.elapsedSec * (5.5 + skater.spinRpm * 0.06);
        const overhead = skater.spinRpm >= 220;
        out.torsoPitch = overhead ? -0.04 : -0.16;
        setLeg(out.leftLeg, 0.08, 0.0, 0.0, -0.14, 0.06, 0.0);
        setLeg(
          out.rightLeg,
          overhead ? 0.58 : 0.38,
          -0.18,
          overhead ? -0.12 : 0.28,
          overhead ? -1.32 : -1.05,
          -0.18,
          0.0,
        );
        if (overhead) {
          setArm(out.leftArm, 2.75, -0.22, 0.35);
          setArm(out.rightArm, 2.75, 0.22, 0.35);
        } else {
          setArm(out.leftArm, 0.42, -0.78, 0.72);
          setArm(out.rightArm, 0.42, 0.78, 0.72);
        }
        groundPose(out);
        return;
      }
      case 'finale_pose':
        // Heroic Golden Finale salute lunge at center ice
        out.bodyYaw = 0.35;
        out.torsoPitch = 0.1;
        out.bodyRoll = -0.06;
        setLeg(out.leftLeg, 0.86, 0.08, -0.08, -1.42, 0.56, 0.0);
        setLeg(out.rightLeg, -0.58, -0.16, 0.14, -0.18, 0.52, 0.0);
        setArm(out.leftArm, 2.75, -0.32, 0.22);
        setArm(out.rightArm, -0.28, 1.18, 0.32);
        groundPose(out);
        return;
      case 'stumble':
        out.bodyRoll = Math.sin(skater.elapsedSec * 24) * 0.45;
        out.torsoPitch = -0.24;
        setLeg(out.leftLeg, 0.46, 0.08, -0.22, -0.88, 0.42, 0.1);
        setLeg(out.rightLeg, 0.32, -0.1, 0.26, -0.72, 0.4, -0.1);
        setArm(out.leftArm, 0.35, -1.18, 0.55);
        setArm(out.rightArm, -0.15, 1.18, 0.55);
        groundPose(out);
        return;
      case 'glide':
      default: {
        const speedNorm = clamp(skater.speed / 22, 0, 1.1);
        const intensity = clamp(0.74 + speedNorm * 0.28, 0.7, 1.08);
        evaluateInlineStrideLeg(uL, -1, intensity, out.leftLeg);
        evaluateInlineStrideLeg(uR, 1, intensity, out.rightLeg);
        const shift = -Math.cos((uL - 0.22) * TWO_PI);
        out.pelvisX = shift * 0.105 * intensity;
        out.bodyRoll = clamp(skater.leanAngle * 0.55 + beatSway * 0.04 + shift * 0.04, -0.24, 0.24);
        out.bodyYaw = beatSway * 0.06;
        out.torsoPitch = -(0.26 + speedNorm * 0.05 + beatBounce * 0.03);
        out.torsoYaw = -shift * 0.14;
        out.torsoRoll = -shift * 0.04;
        const armSwing = 0.44 + speedNorm * 0.12;
        setArm(
          out.leftArm,
          0.12 + shift * armSwing - beatSway * 0.1,
          -0.32 - Math.max(0, -shift) * 0.12 - beatBounce * 0.06,
          0.78 + Math.max(0, shift) * 0.18,
        );
        setArm(
          out.rightArm,
          0.12 - shift * armSwing + beatSway * 0.1,
          0.32 + Math.max(0, shift) * 0.12 + beatBounce * 0.06,
          0.78 + Math.max(0, -shift) * 0.18,
        );
        groundPose(out);
        return;
      }
    }
  }

  // Standard / action poses (Cardio, Downhill, Hub, Garage)
  switch (skater.pose) {
    case 'powerslide': {
      const dir = skater.powerslideDir === 0 ? 1 : skater.powerslideDir;
      out.bodyYaw = -dir * 1.18;
      out.torsoPitch = -0.28;
      // Split the lean between hips and torso so the legs can keep both skates down
      out.bodyRoll = skater.leanAngle * 0.55;
      out.torsoRoll = skater.leanAngle - out.bodyRoll;
      // Support leg deeply bent under center of mass; braking leg extended sideways on hard edge
      if (dir > 0) {
        setLeg(out.leftLeg, 0.72, 0.08, -0.1, -1.24, 0.52, 0.1);
        setLeg(out.rightLeg, 0.06, -0.22, 0.64, -0.22, 0.16, -0.22);
      } else {
        setLeg(out.rightLeg, 0.72, -0.08, 0.1, -1.24, 0.52, -0.1);
        setLeg(out.leftLeg, 0.06, 0.22, -0.64, -0.22, 0.16, 0.22);
      }
      setArm(out.leftArm, 0.28, -0.82, 0.55);
      setArm(out.rightArm, -0.12, 0.82, 0.45);
      counterRollLegs(out);
      plantBothSkates(out);
      return;
    }
    case 'duck':
      out.bodyRoll = skater.leanAngle * 0.55;
      setDuckTuck(out);
      return;
    case 'jump':
      out.torsoPitch = -0.26;
      out.bodyRoll = skater.leanAngle * 0.6;
      setLeg(out.leftLeg, 0.72, 0.04, -0.1, -1.16, 0.24, 0.0);
      setLeg(out.rightLeg, 0.52, -0.04, 0.1, -0.98, 0.22, 0.0);
      setArm(out.leftArm, 0.34, -0.88, 0.68);
      setArm(out.rightArm, 0.26, 0.88, 0.68);
      return;
    case 'spin':
      out.bodyYaw = skater.airSpinRad;
      out.torsoPitch = -0.1;
      out.bodyRoll = 0;
      setLeg(out.leftLeg, 0.26, 0.0, 0.06, -0.46, -0.2, 0.0);
      setLeg(out.rightLeg, 0.66, -0.14, -0.14, -1.26, -0.16, 0.0);
      setArm(out.leftArm, 0.42, -0.16, 1.32);
      setArm(out.rightArm, 0.42, 0.16, 1.32);
      return;
    case 'wipeout':
      out.bodyRoll = Math.sin(skater.elapsedSec * 16) * 0.9;
      out.torsoPitch = 0.28;
      setLeg(out.leftLeg, 0.48, 0.12, -0.32, -0.92, 0.2, 0.0);
      setLeg(out.rightLeg, 0.22, -0.14, 0.34, -0.68, 0.2, 0.0);
      setArm(out.leftArm, 0.52, -1.25, 0.45);
      setArm(out.rightArm, -0.25, 1.25, 0.45);
      groundPose(out);
      return;
    case 'carve':
    case 'stride':
    default: {
      const speedNorm = clamp(skater.speed / 28, 0, 1.15);
      const intensity = clamp(
        0.72 + speedNorm * 0.32 + burst * 0.22 + (skater.snapBoostTimer > 0 ? 0.12 : 0),
        0.62,
        1.22,
      );
      evaluateInlineStrideLeg(uL, -1, intensity, SCRATCH_GLIDE_L);
      evaluateInlineStrideLeg(uR, 1, intensity, SCRATCH_GLIDE_R);
      out.leftLeg.hipX = SCRATCH_GLIDE_L.hipX;
      out.leftLeg.hipY = SCRATCH_GLIDE_L.hipY;
      out.leftLeg.hipZ = SCRATCH_GLIDE_L.hipZ;
      out.leftLeg.kneeX = SCRATCH_GLIDE_L.kneeX;
      out.leftLeg.ankleX = SCRATCH_GLIDE_L.ankleX;
      out.leftLeg.ankleZ = SCRATCH_GLIDE_L.ankleZ;
      out.rightLeg.hipX = SCRATCH_GLIDE_R.hipX;
      out.rightLeg.hipY = SCRATCH_GLIDE_R.hipY;
      out.rightLeg.hipZ = SCRATCH_GLIDE_R.hipZ;
      out.rightLeg.kneeX = SCRATCH_GLIDE_R.kneeX;
      out.rightLeg.ankleX = SCRATCH_GLIDE_R.ankleX;
      out.rightLeg.ankleZ = SCRATCH_GLIDE_R.ankleZ;

      // Pelvis shifts smoothly onto the gliding skate (uL=0.22 -> shift=+1 -> pelvisX < 0 LEFT)
      const shift = -Math.cos((uL - 0.22) * TWO_PI);
      out.pelvisX = shift * 0.115 * intensity;
      // Subtle counter-roll keeps head level over gliding skate while hips rock rhythmically
      out.bodyRoll = skater.leanAngle + shift * 0.045;
      out.torsoPitch = -(0.3 + speedNorm * 0.12 + (skater.snapBoostTimer > 0 ? 0.12 : 0) + burst * 0.08);
      out.torsoYaw = -shift * 0.16;
      out.torsoRoll = -shift * 0.06;

      // Diagonal speed-skater arm counter-swing with bent elbows
      const armSwing = 0.56 + speedNorm * 0.22 + burst * 0.14;
      setArm(out.leftArm, 0.12 - shift * armSwing, -0.22 - Math.max(0, -shift) * 0.18, 0.88 + Math.max(0, -shift) * 0.22);
      setArm(out.rightArm, 0.12 + shift * armSwing, 0.22 + Math.max(0, shift) * 0.18, 0.88 + Math.max(0, shift) * 0.22);

      applyCarveScissorBlend(skater.leanAngle, skater.pose, out);
      if (skater.grounded) {
        // Leaning into a turn plants both skates; upright striding keeps its lifted recovery leg
        const plant = smoothstep(CARVE_LEAN_MIN, CARVE_LEAN_FULL, Math.abs(skater.leanAngle));
        counterRollLegs(out, plant * 0.45);
        plantBothSkates(out, plant);
      }
    }
  }
}

/**
 * Computes articulated pose for holographic ghost playback from GhostCodec pose code.
 */
export function computeGhostPose(poseCode: number, stridePhase: number, out: SkaterRigPose): void {
  out.pelvisX = 0;
  out.pelvisY = 0;
  out.bodyYaw = 0;
  out.bodyRoll = 0;
  out.torsoPitch = -0.32;
  out.torsoYaw = 0;
  out.torsoRoll = 0;

  switch (poseCode) {
    case 5: // powerslide
      out.bodyYaw = -0.95;
      out.torsoPitch = -0.28;
      setLeg(out.leftLeg, 0.7, 0.08, -0.1, -1.2, 0.5, 0.08);
      setLeg(out.rightLeg, 0.06, -0.2, 0.6, -0.22, 0.16, -0.2);
      setArm(out.leftArm, 0.25, -0.8, 0.5);
      setArm(out.rightArm, -0.12, 0.8, 0.45);
      groundPose(out);
      return;
    case 6: // duck
      setDuckTuck(out);
      return;
    case 3: // jump
      out.torsoPitch = -0.26;
      setLeg(out.leftLeg, 0.72, 0.04, -0.1, -1.16, 0.24, 0.0);
      setLeg(out.rightLeg, 0.52, -0.04, 0.1, -0.98, 0.22, 0.0);
      setArm(out.leftArm, 0.34, -0.88, 0.68);
      setArm(out.rightArm, 0.26, 0.88, 0.68);
      return;
    case 4: // spin
      out.torsoPitch = -0.1;
      setLeg(out.leftLeg, 0.26, 0.0, 0.06, -0.46, -0.2, 0.0);
      setLeg(out.rightLeg, 0.66, -0.14, -0.14, -1.26, -0.16, 0.0);
      setArm(out.leftArm, 0.42, -0.16, 1.32);
      setArm(out.rightArm, 0.42, 0.16, 1.32);
      return;
    case 7: // wipeout
      out.torsoPitch = 0.28;
      setLeg(out.leftLeg, 0.48, 0.12, -0.32, -0.92, 0.2, 0.0);
      setLeg(out.rightLeg, 0.22, -0.14, 0.34, -0.68, 0.2, 0.0);
      setArm(out.leftArm, 0.52, -1.25, 0.45);
      setArm(out.rightArm, -0.25, 1.25, 0.45);
      groundPose(out);
      return;
    default: {
      const uL = wrap01(stridePhase / TWO_PI);
      const uR = wrap01(uL + 0.5);
      evaluateInlineStrideLeg(uL, -1, 0.9, out.leftLeg);
      evaluateInlineStrideLeg(uR, 1, 0.9, out.rightLeg);
      const shift = -Math.cos((uL - 0.22) * TWO_PI);
      out.pelvisX = shift * 0.095;
      out.bodyRoll = shift * 0.04;
      out.torsoPitch = -0.32;
      out.torsoYaw = -shift * 0.14;
      setArm(out.leftArm, 0.12 - shift * 0.52, -0.24, 0.85);
      setArm(out.rightArm, 0.12 + shift * 0.52, 0.24, 0.85);
      groundPose(out);
    }
  }
}

function copyRigPose(dst: SkaterRigPose, src: Readonly<SkaterRigPose>): void {
  dst.pelvisX = src.pelvisX;
  dst.pelvisY = src.pelvisY;
  dst.bodyYaw = src.bodyYaw;
  dst.bodyRoll = src.bodyRoll;
  dst.torsoPitch = src.torsoPitch;
  dst.torsoYaw = src.torsoYaw;
  dst.torsoRoll = src.torsoRoll;
  lerpLeg(dst.leftLeg, src.leftLeg, src.leftLeg, 0);
  lerpLeg(dst.rightLeg, src.rightLeg, src.rightLeg, 0);
  lerpArm(dst.leftArm, src.leftArm, src.leftArm, 0);
  lerpArm(dst.rightArm, src.rightArm, src.rightArm, 0);
}

/**
 * Frame-rate-independent exponential damping between poses.
 * Copies `bodyYaw` directly during active high-rate spins to avoid angular lag.
 */
export function dampSkaterRigPose(
  current: SkaterRigPose,
  target: Readonly<SkaterRigPose>,
  dt: number,
  snap: boolean,
  directYaw = false,
): void {
  if (snap) {
    copyRigPose(current, target);
    return;
  }
  const safeDt = clamp(Number.isFinite(dt) ? dt : 1 / 60, 0, 0.1);
  const alpha = 1 - Math.exp(-18 * safeDt);
  current.pelvisX = lerp(current.pelvisX, target.pelvisX, alpha);
  current.pelvisY = lerp(current.pelvisY, target.pelvisY, alpha);
  current.bodyYaw = directYaw ? target.bodyYaw : lerpAngle(current.bodyYaw, target.bodyYaw, alpha);
  current.bodyRoll = lerp(current.bodyRoll, target.bodyRoll, alpha);
  current.torsoPitch = lerp(current.torsoPitch, target.torsoPitch, alpha);
  current.torsoYaw = lerp(current.torsoYaw, target.torsoYaw, alpha);
  current.torsoRoll = lerp(current.torsoRoll, target.torsoRoll, alpha);
  lerpLeg(current.leftLeg, current.leftLeg, target.leftLeg, alpha);
  lerpLeg(current.rightLeg, current.rightLeg, target.rightLeg, alpha);
  lerpArm(current.leftArm, current.leftArm, target.leftArm, alpha);
  lerpArm(current.rightArm, current.rightArm, target.rightArm, alpha);
}
