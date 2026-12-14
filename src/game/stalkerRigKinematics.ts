import { StalkerPhase, StalkerState } from './types';
import { computeCalmHeadAngles } from './stalkerAI';

/**
 * Single source of truth for the Stalker's skeletal limb dimensions (meters).
 * Shared between 3D geometry construction (`bunkerBuilder.ts`) and procedural
 * locomotion kinematics (`stalkerRigKinematics.ts`) so joints ALWAYS meet
 * cleanly at exact pivot coordinates and feet/palms plant accurately on surfaces.
 */
export const STALKER_RIG_DIMS = {
  // Pelvis & Hip sockets (in pelvisGroup local coordinates)
  hipSocketX: 0.142,
  hipSocketY: -0.045,
  hipSocketZ: 0.012,

  // Leg chain lengths
  femurLength: 0.56,
  tibiaLength: 0.57,
  ankleToSoleY: 0.085,

  standingPelvisY: 1.19,

  // Spine & Shoulder sockets (in torso local coordinates)
  torsoMountY: 0.08,
  torsoMountZ: -0.03,
  shoulderX: 0.258,
  shoulderY: 0.725,
  shoulderZ: 0.085,

  // Disproportionately long arm chain lengths (hanging right arm reaches almost to the floor)
  humerusLength: 0.70,
  forearmLength: 0.72,
  handLength: 0.40,

  // Head mount
  neckMountY: 0.825,
  neckMountZ: 0.145,
} as const;

export interface Vec3Angles {
  x: number;
  y: number;
  z: number;
}

export type DropStage = 'none' | 'prepare' | 'release' | 'fall' | 'land' | 'hold' | 'recover';

export type StalkerAnimStateId =
  | 'idle'
  | 'alert_react'
  | 'turn_in_place'
  | 'limp_walk'
  | 'limp_hunt'
  | 'to_crawl'
  | 'crawl_floor'
  | 'to_stand'
  | 'wall_climb'
  | 'ceiling_crawl'
  | 'ceiling_watch'
  | 'ambush'
  | 'drop_prepare'
  | 'drop_fall'
  | 'drop_land';

export interface StalkerPoseInput {
  stance: StalkerState['stance'];
  phase: StalkerPhase;
  crawlBlend: number; // 0 = bipedal, 1 = quadrupedal crawl / climb
  cycle: number;
  nowSec: number;
  emInterference: number;
  hunting: boolean;
  isAmbush: boolean;
  isCeilingWatch: boolean;
  /** Signed angular turning velocity (rad/s) for natural turn banking */
  turnVelocity: number;
  /** Normalized movement speed (0 = stopped/idle, 0.45 = patrol, 1.0 = full chase) */
  moveSpeedRatio: number;
  /** Optional 0..1 stumble-collapse intensity when the bad leg gives out into crawl_floor */
  stumbleWeight?: number;
  /** Optional continuous 0..1 bipedal <-> crawl transition progress for 7-stage sequence */
  crawlTransitionT?: number;
  /** Optional 0..1 wall/ceiling climb progress for floor -> wall -> ceiling limb sequencing */
  climbProgress?: number;
  /** Optional drop stage & normalized sub-progress [0..1] for ceiling/wall drops */
  dropStage?: DropStage;
  dropStageT?: number;
  /** Optional 0..1 alert / sound-reaction recoil weight & yaw offset toward sound */
  soundReactWeight?: number;
  soundReactYaw?: number;
  /** Signed corner-peek lean [-1..1] along local X during corner ambush */
  peekLean?: number;
}

export interface StalkerRigPose {
  /** Height of pelvisGroup inside bodyPivot (grounded so planted foot touches y=0) */
  pelvisY: number;
  pelvisRot: Vec3Angles;
  torsoRot: Vec3Angles;
  headRot: Vec3Angles;
  jawRotX: number;

  leftLegRot: Vec3Angles;
  rightLegRot: Vec3Angles;
  leftShinRotX: number;
  rightShinRotX: number;
  leftFootRot: Vec3Angles;
  rightFootRot: Vec3Angles;

  leftArmRot: Vec3Angles;
  rightArmRot: Vec3Angles;
  leftForeArmRotX: number;
  rightForeArmRotX: number;
  leftHandRot: Vec3Angles;
  rightHandRot: Vec3Angles;
  /** Finger curl in radians (0 = open splayed skeletal hand, 1.1 = clenched claw) */
  leftFingerCurl: number;
  rightFingerCurl: number;
  /** Subtle per-finger asynchronous twitch offsets [index, middle, ring, pinky] */
  leftFingerOffsets: [number, number, number, number];
  rightFingerOffsets: [number, number, number, number];
}

export interface TwoBoneIKResult {
  upperRotX: number;
  upperRotZ: number;
  lowerBendX: number;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp((x - edge0) / Math.max(1e-5, edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

/** Quintic C2-continuous easing with zero start/end acceleration jolt for organic motion */
function smootherstep(edge0: number, edge1: number, x: number): number {
  const t = clamp((x - edge0) / Math.max(1e-5, edge1 - edge0), 0, 1);
  return t * t * t * (t * (t * 6 - 15) + 10);
}

function lerpVec3(a: Vec3Angles, b: Vec3Angles, t: number): Vec3Angles {
  return {
    x: lerp(a.x, b.x, t),
    y: lerp(a.y, b.y, t),
    z: lerp(a.z, b.z, t),
  };
}

/**
 * Computes vertical distance from pelvis origin down to the sole of a leg given
 * hip pitch (negative = thigh forward, positive = thigh back) and knee flexion
 * (positive = shin bends backward anatomically).
 */
export function computeLegVerticalReach(hipPitchX: number, kneeFlexX: number): number {
  const { hipSocketY, femurLength, tibiaLength, ankleToSoleY } = STALKER_RIG_DIMS;
  const thighDown = femurLength * Math.cos(hipPitchX);
  const shinAngle = hipPitchX + kneeFlexX;
  const shinDown = tibiaLength * Math.cos(shinAngle);
  return -hipSocketY + thighDown + shinDown + ankleToSoleY;
}

export interface Vec3Tuple {
  x: number;
  y: number;
  z: number;
}

/** Exact match to Three.js `Vector3.applyEuler(new Euler(rx, ry, rz, 'XYZ'))` (M = Rx * Ry * Rz). */
export function applyEulerXYZ(v: Vec3Tuple, rot: Vec3Angles): Vec3Tuple {
  const cz = Math.cos(rot.z);
  const sz = Math.sin(rot.z);
  const x1 = v.x * cz - v.y * sz;
  const y1 = v.x * sz + v.y * cz;
  const z1 = v.z;

  const cy = Math.cos(rot.y);
  const sy = Math.sin(rot.y);
  const x2 = x1 * cy + z1 * sy;
  const y2 = y1;
  const z2 = -x1 * sy + z1 * cy;

  const cx = Math.cos(rot.x);
  const sx = Math.sin(rot.x);
  return {
    x: x2,
    y: y2 * cx - z2 * sx,
    z: y2 * sx + z2 * cx,
  };
}

const FOOT_LOCAL_CONTACT_SAMPLES: ReadonlyArray<Vec3Tuple> = [
  { x: 0, y: -STALKER_RIG_DIMS.ankleToSoleY, z: -0.088 }, // heel back edge
  { x: -0.044, y: -STALKER_RIG_DIMS.ankleToSoleY, z: 0.044 }, // midfoot outer/inner sole
  { x: 0.044, y: -STALKER_RIG_DIMS.ankleToSoleY, z: 0.044 },
  { x: 0, y: -STALKER_RIG_DIMS.ankleToSoleY, z: 0.148 }, // ball of foot
  { x: -0.032, y: -STALKER_RIG_DIMS.ankleToSoleY, z: 0.236 }, // clawed toes
  { x: 0.032, y: -STALKER_RIG_DIMS.ankleToSoleY, z: 0.236 },
  { x: 0, y: -0.036, z: 0 }, // ankle cap base
];

const KNEE_LOCAL_CONTACT_SAMPLES: ReadonlyArray<Vec3Tuple> = [
  { x: 0, y: -STALKER_RIG_DIMS.femurLength - 0.052, z: 0.008 },
  { x: 0, y: -STALKER_RIG_DIMS.femurLength, z: 0.062 },
];

export interface LegChainAngles {
  pelvisRot: Vec3Angles;
  leftLegRot: Vec3Angles;
  rightLegRot: Vec3Angles;
  leftShinRotX: number;
  rightShinRotX: number;
  leftFootRot: Vec3Angles;
  rightFootRot: Vec3Angles;
}

/**
 * Computes the exact lowest Y coordinate of both feet, toes, ankles & knees
 * relative to `pelvisGroup` origin using Three.js's exact hierarchical XYZ transforms.
 * Adding `pelvisY` gives exact world-space lowest point above `bodyPivot` floor (`y = 0`).
 */
export function computeLowestLegRelY(angles: LegChainAngles): number {
  const D = STALKER_RIG_DIMS;
  let minRelY = Infinity;

  const evalSide = (
    side: -1 | 1,
    legRot: Vec3Angles,
    shinRotX: number,
    footRot: Vec3Angles
  ) => {
    const hipOff = { x: side * D.hipSocketX, y: D.hipSocketY, z: D.hipSocketZ };
    const shinRot: Vec3Angles = { x: shinRotX, y: 0, z: 0 };

    // 1) Foot & toe/claw vertices: foot -> shin -> leg -> pelvis
    for (const sample of FOOT_LOCAL_CONTACT_SAMPLES) {
      const inShin = applyEulerXYZ(sample, footRot);
      inShin.y -= D.tibiaLength;
      const inLeg = applyEulerXYZ(inShin, shinRot);
      inLeg.y -= D.femurLength;
      const inPelvis = applyEulerXYZ(inLeg, legRot);
      inPelvis.x += hipOff.x;
      inPelvis.y += hipOff.y;
      inPelvis.z += hipOff.z;
      const inBody = applyEulerXYZ(inPelvis, angles.pelvisRot);
      if (inBody.y < minRelY) minRelY = inBody.y;
    }

    // 2) Knee cap vertices: leg -> pelvis (catches kneeling / crawl / stumble floor contact)
    for (const sample of KNEE_LOCAL_CONTACT_SAMPLES) {
      const inPelvis = applyEulerXYZ(sample, legRot);
      inPelvis.x += hipOff.x;
      inPelvis.y += hipOff.y;
      inPelvis.z += hipOff.z;
      const inBody = applyEulerXYZ(inPelvis, angles.pelvisRot);
      if (inBody.y < minRelY) minRelY = inBody.y;
    }
  };

  evalSide(-1, angles.leftLegRot, angles.leftShinRotX, angles.leftFootRot);
  evalSide(1, angles.rightLegRot, angles.rightShinRotX, angles.rightFootRot);
  return minRelY;
}

export interface ArmChainAngles {
  pelvisRot: Vec3Angles;
  torsoRot: Vec3Angles;
  leftArmRot: Vec3Angles;
  rightArmRot: Vec3Angles;
  leftForeArmRotX: number;
  rightForeArmRotX: number;
  leftHandRot: Vec3Angles;
  rightHandRot: Vec3Angles;
  leftFingerCurl: number;
  rightFingerCurl: number;
  leftFingerOffsets?: ReadonlyArray<number>;
  rightFingerOffsets?: ReadonlyArray<number>;
}

const FINGER_FK_SPECS: ReadonlyArray<{
  xDir: number;
  spreadZ: number;
  lenScale: number;
  curlBias: number;
}> = [
  { xDir: -0.03, spreadZ: -0.11, lenScale: 1.06, curlBias: 0.22 },
  { xDir: -0.009, spreadZ: -0.02, lenScale: 1.22, curlBias: 0.26 },
  { xDir: 0.012, spreadZ: 0.05, lenScale: 1.12, curlBias: 0.3 },
  { xDir: 0.03, spreadZ: 0.14, lenScale: 0.92, curlBias: 0.34 },
];

const HAND_PALM_SAMPLES: ReadonlyArray<Vec3Tuple> = [
  { x: 0, y: 0, z: 0 }, // wrist center
  { x: 0, y: -0.024, z: 0 }, // wrist cap lower edge
  { x: 0, y: -0.082, z: -0.004 }, // palm center (-Z palmar face)
  { x: -0.032, y: -0.152, z: -0.006 }, // outer knuckle edge
  { x: 0.032, y: -0.152, z: -0.006 }, // inner knuckle edge
];

export interface HandOrientationVectors {
  palmDir: Vec3Tuple;
  dorsalDir: Vec3Tuple;
  fingerDir: Vec3Tuple;
  thumbDir: Vec3Tuple;
}

/**
 * Computes exact body/world-space direction vectors (normalized) for both hands
 * across the full `bodyPivot -> pelvis -> torso -> arm -> foreArm -> hand` chain.
 */
export function computeStalkerHandVectors(
  pose: Pick<
    StalkerRigPose,
    'pelvisRot' | 'torsoRot' | 'leftArmRot' | 'rightArmRot' | 'leftForeArmRotX' | 'rightForeArmRotX' | 'leftHandRot' | 'rightHandRot'
  >,
  bodyPivotRot: Vec3Angles = { x: 0, y: 0, z: 0 }
): { left: HandOrientationVectors; right: HandOrientationVectors } {
  const evalVec = (side: -1 | 1, localVec: Vec3Tuple): Vec3Tuple => {
    const armRot = side === -1 ? pose.leftArmRot : pose.rightArmRot;
    const foreRot: Vec3Angles = {
      x: side === -1 ? pose.leftForeArmRotX : pose.rightForeArmRotX,
      y: 0,
      z: 0,
    };
    const handRot = side === -1 ? pose.leftHandRot : pose.rightHandRot;
    const v1 = applyEulerXYZ(localVec, handRot);
    const v2 = applyEulerXYZ(v1, foreRot);
    const v3 = applyEulerXYZ(v2, armRot);
    const v4 = applyEulerXYZ(v3, pose.torsoRot);
    const v5 = applyEulerXYZ(v4, pose.pelvisRot);
    return applyEulerXYZ(v5, bodyPivotRot);
  };

  const evalHand = (side: -1 | 1): HandOrientationVectors => ({
    palmDir: evalVec(side, { x: 0, y: 0, z: -1 }),
    dorsalDir: evalVec(side, { x: 0, y: 0, z: 1 }),
    fingerDir: evalVec(side, { x: 0, y: -1, z: 0 }),
    thumbDir: evalVec(side, { x: -side, y: 0, z: 0 }),
  });

  return {
    left: evalHand(-1),
    right: evalHand(1),
  };
}

/**
 * Computes the exact lowest Y coordinate of both elbows, wrists, palms, thumbs,
 * and curved black claws relative to `pelvisGroup` origin using Three.js's exact
 * hierarchical XYZ transforms (`bunkerBuilder.ts` rig geometry).
 */
export function computeLowestArmRelY(angles: ArmChainAngles): number {
  const D = STALKER_RIG_DIMS;
  let minRelY = Infinity;

  const evalArmSide = (
    side: -1 | 1,
    armRot: Vec3Angles,
    foreArmRotX: number,
    handRot: Vec3Angles,
    fingerCurl: number,
    fingerOffsets?: ReadonlyArray<number>
  ) => {
    const isLongRightArm = side === 1;
    const shoulderOff = {
      x: side * D.shoulderX,
      y: D.shoulderY - (isLongRightArm ? 0.048 : 0.006),
      z: D.shoulderZ,
    };
    const elbowY = isLongRightArm ? -D.humerusLength * 1.04 : -D.humerusLength;
    const distalY = isLongRightArm ? -D.forearmLength * 1.12 : -D.forearmLength;
    const foreArmRot: Vec3Angles = { x: foreArmRotX, y: 0, z: 0 };

    const pushFromArm = (inArm: Vec3Tuple) => {
      const inTorso = applyEulerXYZ(inArm, armRot);
      inTorso.x += shoulderOff.x;
      inTorso.y += shoulderOff.y;
      inTorso.z += shoulderOff.z;
      const inPelvis = applyEulerXYZ(inTorso, angles.torsoRot);
      inPelvis.y += D.torsoMountY;
      inPelvis.z += D.torsoMountZ;
      const inBody = applyEulerXYZ(inPelvis, angles.pelvisRot);
      if (inBody.y < minRelY) minRelY = inBody.y;
    };

    const pushFromHand = (inHand: Vec3Tuple) => {
      const inForeArm = applyEulerXYZ(inHand, handRot);
      inForeArm.y += distalY;
      inForeArm.z -= 0.002;
      const inArm = applyEulerXYZ(inForeArm, foreArmRot);
      inArm.y += elbowY;
      pushFromArm(inArm);
    };

    // 1) Elbow cap & bony spur
    pushFromArm({ x: 0, y: elbowY - 0.035, z: -0.004 });
    pushFromArm({ x: side * 0.012, y: elbowY - 0.036, z: -0.036 });

    // 2) Wrist, palm & knuckle samples
    for (const sample of HAND_PALM_SAMPLES) {
      pushFromHand(sample);
    }

    // 3) Opposable thumb + curved thumb claw (palmar -Z side, curls +X)
    const thumbRootRot: Vec3Angles = { x: 0.28, y: side * -0.45, z: side * -0.58 };
    const thumbDistRot: Vec3Angles = { x: 0.34, y: 0, z: side * 0.24 };
    const thumbClawSamples: ReadonlyArray<Vec3Tuple> = [
      { x: 0, y: -0.066 - 0.036, z: -0.012 },
      { x: 0, y: -0.066 - 0.064, z: -0.032 },
    ];
    for (const tSample of thumbClawSamples) {
      const inThumbRoot = applyEulerXYZ(tSample, thumbDistRot);
      inThumbRoot.y -= 0.076;
      const inHand = applyEulerXYZ(inThumbRoot, thumbRootRot);
      inHand.x += side * -0.036;
      inHand.y -= 0.058;
      inHand.z -= 0.015;
      pushFromHand(inHand);
    }

    // 4) All 4 articulated multi-phalanx fingers + curved black hook claws (+X curls into -Z palm)
    const fingersPivotRot: Vec3Angles = { x: fingerCurl, y: 0, z: 0 };
    for (let fi = 0; fi < FINGER_FK_SPECS.length; fi++) {
      const fs = FINGER_FK_SPECS[fi];
      const xBase = side * fs.xDir;
      const spreadZ = side * fs.spreadZ;
      const proxLen = 0.098 * fs.lenScale;
      const midLen = 0.082 * fs.lenScale;
      const clawBaseY = -0.07 * fs.lenScale;

      const fingerRootRot: Vec3Angles = {
        x: fs.curlBias + (fingerOffsets?.[fi] ?? 0),
        y: 0,
        z: spreadZ * 0.92,
      };
      const midRot: Vec3Angles = { x: 0.38 + fs.curlBias * 0.36, y: 0, z: 0 };
      const distRot: Vec3Angles = { x: 0.42, y: 0, z: 0 };

      const clawPoints: ReadonlyArray<Vec3Tuple> = [
        { x: 0, y: clawBaseY, z: 0 },
        { x: 0, y: clawBaseY - 0.036, z: -0.012 },
        { x: 0, y: clawBaseY - 0.064, z: -0.032 },
      ];
      for (const cPt of clawPoints) {
        const inMid = applyEulerXYZ(cPt, distRot);
        inMid.y -= midLen;
        const inFingerRoot = applyEulerXYZ(inMid, midRot);
        inFingerRoot.y -= proxLen;
        const inFingersPivot = applyEulerXYZ(inFingerRoot, fingerRootRot);
        inFingersPivot.x += xBase;
        inFingersPivot.y += 0.004;
        inFingersPivot.z -= Math.abs(xBase) * 0.12;
        const inHand = applyEulerXYZ(inFingersPivot, fingersPivotRot);
        inHand.y -= 0.152;
        inHand.z -= 0.006;
        pushFromHand(inHand);
      }
    }
  };

  evalArmSide(
    -1,
    angles.leftArmRot,
    angles.leftForeArmRotX,
    angles.leftHandRot,
    angles.leftFingerCurl,
    angles.leftFingerOffsets
  );
  evalArmSide(
    1,
    angles.rightArmRot,
    angles.rightForeArmRotX,
    angles.rightHandRot,
    angles.rightFingerCurl,
    angles.rightFingerOffsets
  );
  return minRelY;
}

/** Exact minimum world Y of Stalker feet/knees for a pose when `bodyPivot` sits at floor `y = 0`. */
export function computeStalkerFeetMinY(pose: StalkerRigPose): number {
  return pose.pelvisY + computeLowestLegRelY(pose);
}

/** Exact minimum world Y of Stalker hands/wrists/claws for a pose when `bodyPivot` sits at floor `y = 0`. */
export function computeStalkerHandsMinY(pose: StalkerRigPose): number {
  return pose.pelvisY + computeLowestArmRelY(pose);
}

/**
 * Raises `pose.pelvisY` just enough so neither foot, heel, clawed toe, knee
 * (nor palms/claws during crawl & drop landings) can EVER penetrate below `y = 0`.
 */
function enforceFloorGrounding(
  pose: StalkerRigPose,
  minClearance = 0.006,
  maxFloat = Infinity,
  includeArms = false
): StalkerRigPose {
  const legRelY = computeLowestLegRelY(pose);
  const armRelY = includeArms ? computeLowestArmRelY(pose) : Infinity;
  const lowestRelY = Math.min(legRelY, armRelY);
  const minAllowedPelvisY = -lowestRelY + minClearance;
  if (pose.pelvisY <= minAllowedPelvisY) {
    pose.pelvisY = minAllowedPelvisY;
  } else if (Number.isFinite(maxFloat) && !includeArms) {
    const maxAllowedPelvisY = Math.max(minAllowedPelvisY, -legRelY + maxFloat);
    if (pose.pelvisY > maxAllowedPelvisY) {
      pose.pelvisY = maxAllowedPelvisY;
    }
  }
  return pose;
}

/**
 * Exact Analytical 2-Bone Inverse Kinematics solver matching the Stalker's
 * right-handed bone axes:
 * - `ty < 0` downward along limb rest axis, `tz > 0` forward, `tx` lateral
 * - `bendSign = +1` for legs (knees ONLY bend posteriorly +X)
 * - `bendSign = -1` for arms (elbows ONLY bend anteriorly -X)
 */
export function solveTwoBoneIK(
  tx: number,
  ty: number,
  tz: number,
  L1: number,
  L2: number,
  bendSign: 1 | -1
): TwoBoneIKResult {
  const minReach = Math.abs(L1 - L2) + 0.03;
  const maxReach = L1 + L2 - 0.015;
  const planarSagittal = Math.hypot(ty, tz);
  const rotZ = Math.atan2(tx, Math.max(0.08, planarSagittal));
  const r = clamp(Math.hypot(tx, ty, tz), minReach, maxReach);

  // Direction pitch in sagittal plane from downward (0, -1, 0): negative tilts toward +Z
  const alphaTarget = Math.atan2(-tz, -ty);

  const cosA = clamp((L1 * L1 + r * r - L2 * L2) / (2 * L1 * r), -1, 1);
  const cosB = clamp((L1 * L1 + L2 * L2 - r * r) / (2 * L1 * L2), -1, 1);
  const angA = Math.acos(cosA);
  const angB = Math.acos(cosB);
  const flex = Math.max(0.06, Math.PI - angB);

  if (bendSign === 1) {
    // Leg: thigh swings forward (-angA), knee bends backward (+flex)
    return {
      upperRotX: alphaTarget - angA,
      upperRotZ: rotZ,
      lowerBendX: flex,
    };
  }
  // Arm: humerus swings backward (+angA), elbow bends forward (-flex)
  return {
    upperRotX: alphaTarget + angA,
    upperRotZ: rotZ,
    lowerBendX: -flex,
  };
}

/**
 * Blends two full hierarchical `StalkerRigPose` structures cleanly with clamped
 * quintic/linear factor `alpha` in [0..1] for seamless cross-fading between states.
 */
export function blendStalkerRigPoses(
  a: StalkerRigPose,
  b: StalkerRigPose,
  alphaRaw: number
): StalkerRigPose {
  const t = clamp(alphaRaw, 0, 1);
  const leftFingerOffsets: [number, number, number, number] = [
    lerp(a.leftFingerOffsets[0], b.leftFingerOffsets[0], t),
    lerp(a.leftFingerOffsets[1], b.leftFingerOffsets[1], t),
    lerp(a.leftFingerOffsets[2], b.leftFingerOffsets[2], t),
    lerp(a.leftFingerOffsets[3], b.leftFingerOffsets[3], t),
  ];
  const rightFingerOffsets: [number, number, number, number] = [
    lerp(a.rightFingerOffsets[0], b.rightFingerOffsets[0], t),
    lerp(a.rightFingerOffsets[1], b.rightFingerOffsets[1], t),
    lerp(a.rightFingerOffsets[2], b.rightFingerOffsets[2], t),
    lerp(a.rightFingerOffsets[3], b.rightFingerOffsets[3], t),
  ];
  return {
    pelvisY: lerp(a.pelvisY, b.pelvisY, t),
    pelvisRot: lerpVec3(a.pelvisRot, b.pelvisRot, t),
    torsoRot: lerpVec3(a.torsoRot, b.torsoRot, t),
    headRot: lerpVec3(a.headRot, b.headRot, t),
    jawRotX: lerp(a.jawRotX, b.jawRotX, t),
    leftLegRot: lerpVec3(a.leftLegRot, b.leftLegRot, t),
    rightLegRot: lerpVec3(a.rightLegRot, b.rightLegRot, t),
    leftShinRotX: lerp(a.leftShinRotX, b.leftShinRotX, t),
    rightShinRotX: lerp(a.rightShinRotX, b.rightShinRotX, t),
    leftFootRot: lerpVec3(a.leftFootRot, b.leftFootRot, t),
    rightFootRot: lerpVec3(a.rightFootRot, b.rightFootRot, t),
    leftArmRot: lerpVec3(a.leftArmRot, b.leftArmRot, t),
    rightArmRot: lerpVec3(a.rightArmRot, b.rightArmRot, t),
    leftForeArmRotX: lerp(a.leftForeArmRotX, b.leftForeArmRotX, t),
    rightForeArmRotX: lerp(a.rightForeArmRotX, b.rightForeArmRotX, t),
    leftHandRot: lerpVec3(a.leftHandRot, b.leftHandRot, t),
    rightHandRot: lerpVec3(a.rightHandRot, b.rightHandRot, t),
    leftFingerCurl: lerp(a.leftFingerCurl, b.leftFingerCurl, t),
    rightFingerCurl: lerp(a.rightFingerCurl, b.rightFingerCurl, t),
    leftFingerOffsets,
    rightFingerOffsets,
  };
}

/**
 * Enforces strict physiological joint limits on every skeletal joint so limbs
 * NEVER hyperextend backwards, invert elbows/knees, clip into the ribcage,
 * or scissor thighs into each other during any locomotion transition.
 */
function enforceAnatomicalLimits(pose: StalkerRigPose, crawlBlend: number): StalkerRigPose {
  pose.leftShinRotX = clamp(pose.leftShinRotX, 0.06, 2.15);
  pose.rightShinRotX = clamp(pose.rightShinRotX, 0.06, 2.15);

  pose.leftForeArmRotX = clamp(pose.leftForeArmRotX, -2.18, -0.08);
  pose.rightForeArmRotX = clamp(pose.rightForeArmRotX, -2.18, -0.08);

  const minAbduct = lerp(0.08, 0.22, crawlBlend);
  pose.leftArmRot.z = clamp(pose.leftArmRot.z, -1.25, -minAbduct);
  pose.rightArmRot.z = clamp(pose.rightArmRot.z, minAbduct, 1.25);

  pose.leftLegRot.z = clamp(pose.leftLegRot.z, -0.92, -0.02);
  pose.rightLegRot.z = clamp(pose.rightLegRot.z, 0.02, 0.92);

  pose.leftHandRot.x = clamp(pose.leftHandRot.x, -0.82, 0.95);
  pose.rightHandRot.x = clamp(pose.rightHandRot.x, -0.82, 0.95);
  pose.leftHandRot.z = clamp(pose.leftHandRot.z, -0.48, 0.48);
  pose.rightHandRot.z = clamp(pose.rightHandRot.z, -0.48, 0.48);

  pose.leftFingerCurl = clamp(pose.leftFingerCurl, 0.08, 1.18);
  pose.rightFingerCurl = clamp(pose.rightFingerCurl, 0.08, 1.18);

  return pose;
}

/**
 * Asynchronous eerie finger twitches + involuntary shoulder micro-shivers so the monster
 * feels disturbingly alive even when standing still or staring from a dark hallway.
 */
function computeFingerMicroLife(
  nowSec: number,
  hunting: boolean,
  emInterference: number
): {
  left: [number, number, number, number];
  right: [number, number, number, number];
  shoulderTwitchL: number;
  shoulderTwitchR: number;
} {
  const amp = hunting ? 0.14 : 0.09 + emInterference * 0.06;
  // Rare uneven finger-by-finger wave + occasional twitch pulse
  const l0 = Math.sin(nowSec * 1.9 + 0.2) * amp * 0.7;
  const l1 = Math.sin(nowSec * 2.5 + 1.4) * amp * 0.9;
  const l2 = Math.sin(nowSec * 1.6 + 2.8) * amp * 0.8 + Math.pow(Math.max(0, Math.sin(nowSec * 0.45)), 8) * 0.22;
  const l3 = Math.sin(nowSec * 3.1 + 4.1) * amp;

  const r0 = Math.sin(nowSec * 2.2 + 1.7) * amp * 0.8;
  const r1 = Math.sin(nowSec * 1.7 + 3.1) * amp + Math.pow(Math.max(0, Math.sin(nowSec * 0.37 + 1.8)), 10) * 0.24;
  const r2 = Math.sin(nowSec * 2.9 + 0.5) * amp * 0.75;
  const r3 = Math.sin(nowSec * 2.1 + 2.4) * amp * 0.9;

  // Involuntary periodic shoulder blade/clavicle hitch
  const twitchPulseL = Math.pow(Math.max(0, Math.sin(nowSec * 0.52 + 0.7)), 14) * 0.085;
  const twitchPulseR = Math.pow(Math.max(0, Math.sin(nowSec * 0.41 + 2.9)), 16) * 0.105;

  return {
    left: [l0, l1, l2, l3],
    right: [r0, r1, r2, r3],
    shoulderTwitchL: twitchPulseL,
    shoulderTwitchR: twitchPulseR,
  };
}

/**
 * Generates an organic, unsettlingly alive Standing / Scanning / Sound-Reaction Idle pose.
 * Weight rests predominantly on the healthy left leg while the damaged mechanical right leg
 * stays slightly unloaded forward-outward with subtle breathing, shoulder shivers, and scanning glances.
 */
function computeIdlePose(
  nowSec: number,
  emInterference: number,
  hunting: boolean,
  turnVelocity: number,
  soundReactWeight: number,
  soundReactYaw: number
): StalkerRigPose {
  const calmHead = computeCalmHeadAngles(nowSec, hunting, false, false);
  const micro = computeFingerMicroLife(nowSec, hunting, emInterference);
  const bank = clamp(turnVelocity * 0.16, -0.22, 0.22);

  // Slow uneasy weight shift, deep ragged respiration & subtle predator listening pauses
  const breath = Math.sin(nowSec * 1.35) + Math.sin(nowSec * 0.42) * 0.35;
  const weightSway = Math.sin(nowSec * 0.48) * 0.032;

  // Room-scanning head turn with eerie held stares before snapping to a new angle
  const rawScan = Math.sin(nowSec * 0.52);
  const scanHold = Math.tanh(rawScan * 2.4) * 0.25;
  const scanYaw = scanHold * smoothstep(0.12, 0.88, Math.sin(nowSec * 0.19) * 0.5 + 0.5);
  const reactSnap = clamp(soundReactWeight, 0, 1);

  // Healthy left leg bears primary stance load; crooked injured right leg rests bent outward
  const leftLegIK = solveTwoBoneIK(-0.03 + weightSway, -1.07, -0.02, STALKER_RIG_DIMS.femurLength, STALKER_RIG_DIMS.tibiaLength, 1);
  const rightLegIK = solveTwoBoneIK(0.085 + weightSway * 0.4, -1.02, 0.1, STALKER_RIG_DIMS.femurLength, STALKER_RIG_DIMS.tibiaLength, 1);

  const reachL = computeLegVerticalReach(leftLegIK.upperRotX, leftLegIK.lowerBendX);
  const pelvisY = reachL - 0.024 + breath * 0.008;

  // Asymmetric twisted shoulders: left hunched higher/back, right dropped low so clawed fingers nearly graze the floor
  const leftShoulderRaise = 0.05 + breath * 0.022 + micro.shoulderTwitchL + reactSnap * 0.11;
  const rightShoulderDrop = -0.08 + breath * 0.014 - micro.shoulderTwitchR + reactSnap * 0.12;

  return enforceAnatomicalLimits(
    {
      pelvisY,
      pelvisRot: {
        x: 0.16 + reactSnap * 0.08,
        y: -0.08 + bank * 0.35 + reactSnap * soundReactYaw * 0.24,
        z: 0.06 + weightSway * 0.48 + bank * 0.4,
      },
      torsoRot: {
        x: 0.42 + breath * 0.024 + reactSnap * 0.09,
        y: -0.14 + bank * 0.45 + reactSnap * soundReactYaw * 0.38 + scanYaw * 0.24,
        z: -0.105 - weightSway * 0.38 + (micro.shoulderTwitchR - micro.shoulderTwitchL) * 0.35 + bank * 0.35,
      },
      headRot: {
        x: -0.28 + calmHead.pitch - reactSnap * 0.16 + breath * 0.018,
        y: calmHead.yaw + 0.1 + scanYaw * 0.58 * (1 - reactSnap) + reactSnap * clamp(soundReactYaw, -0.78, 0.78) + bank * 0.35,
        z: calmHead.roll + 0.22 + reactSnap * (soundReactYaw >= 0 ? -0.16 : 0.16),
      },
      jawRotX: 0.11 + emInterference * 0.12 + reactSnap * 0.18 + Math.sin(nowSec * 1.1) * 0.02,
      leftLegRot: { x: leftLegIK.upperRotX, y: -0.07 + bank * 0.2, z: clamp(leftLegIK.upperRotZ - 0.045, -0.8, -0.03) },
      rightLegRot: { x: rightLegIK.upperRotX, y: 0.21, z: clamp(rightLegIK.upperRotZ + 0.08, 0.05, 0.8) },
      leftShinRotX: leftLegIK.lowerBendX,
      rightShinRotX: Math.max(0.36, rightLegIK.lowerBendX),
      leftFootRot: { x: -(0.16 + reactSnap * 0.08 + leftLegIK.upperRotX + leftLegIK.lowerBendX), y: -0.04, z: 0.03 },
      rightFootRot: { x: -(0.16 + reactSnap * 0.08 + rightLegIK.upperRotX + Math.max(0.36, rightLegIK.lowerBendX)) + 0.04, y: -0.1, z: -0.05 },
      leftArmRot: {
        x: -0.32 - leftShoulderRaise - breath * 0.03,
        y: 0.16 + micro.shoulderTwitchL * 0.8,
        z: -0.19 - micro.shoulderTwitchL * 0.45 - reactSnap * 0.1,
      },
      rightArmRot: {
        x: 0.08 - rightShoulderDrop - breath * 0.018,
        y: -0.08 + micro.shoulderTwitchR * 0.6,
        z: 0.11 + micro.shoulderTwitchR * 0.35 + reactSnap * 0.1,
      },
      leftForeArmRotX: -0.62 - breath * 0.04 - reactSnap * 0.22,
      rightForeArmRotX: -0.09 - micro.shoulderTwitchR * 0.2 - reactSnap * 0.18,
      leftHandRot: { x: 0.14 + breath * 0.04, y: -1.34, z: -0.06 },
      rightHandRot: { x: 0.10 + breath * 0.02, y: 1.34, z: 0.06 },
      leftFingerCurl: 0.52 + emInterference * 0.14 + reactSnap * 0.2,
      rightFingerCurl: 0.42 + emInterference * 0.14 + reactSnap * 0.22,
      leftFingerOffsets: micro.left,
      rightFingerOffsets: micro.right,
    },
    0
  );
}

/**
 * Generates an expressive, biomechanical Antalgic Limping Gait with:
 * - Organic cycle-to-cycle rhythm variance (never robotic)
 * - Analytical 2-Bone IK foot-pinning during stance phase (zero ground skating!)
 * - Pronounced weight shift onto healthy left leg + Trendelenburg pelvic drop & torso lateral counterbalance
 * - Mechanical right leg stiffness during late swing + heavy abrupt peg-strike & knee yield
 * - Asymmetric lagging arm swing
 */
function wrapUnitPhase(x: number): number {
  const f = x % 1;
  return f < 0 ? f + 1 : f;
}

/**
 * Computes C2-smooth cyclic progress in [0..1] inside an interval [start..end] that may wrap past 1.
 * Returns `{ active: boolean, s: number }` where `s` smoothly traverses 0 -> 1 across the interval.
 */
function cyclicInterval(u: number, start: number, end: number): { active: boolean; s: number } {
  const span = wrapUnitPhase(end - start);
  const offset = wrapUnitPhase(u - start);
  if (offset <= span) {
    return { active: true, s: clamp(offset / Math.max(1e-5, span), 0, 1) };
  }
  return { active: false, s: 0 };
}

/** Smooth circular distance in [-0.5, 0.5] around `center` on the unit gait circle. */
function circUnitDelta(u: number, center: number): number {
  let d = u - center;
  while (d > 0.5) d -= 1;
  while (d < -0.5) d += 1;
  return d;
}

/**
 * Biomechanical, weighty, cinematic Antalgic Horror Walk (`limp_walk` & `limp_hunt`):
 * - True asymmetric stance/swing cadence (70% healthy left stance vs. 46% quick stiff right brace)
 *   with genuine double-support overlap so at least one foot is ALWAYS solidly planted
 * - Non-linear inverted-pendulum foot progression + loading-response knee cushioning (zero skating)
 * - Articulated 3-phase ankle roll (heel strike -> flat sole lock -> toe-off push)
 * - Counter-rotating pelvis-thorax spinal torsion, heavy limp collapse drop, & eerily stabilized skull
 * - Weighted delayed-inertia arm swing with natural elbow flexion & safe floor clearance on long right claws
 */
function computeBipedalLimpPose(
  input: StalkerPoseInput
): StalkerRigPose {
  const { cycle, nowSec, emInterference, hunting, turnVelocity, moveSpeedRatio } = input;
  const calmHead = computeCalmHeadAngles(nowSec, hunting, false, false);
  const micro = computeFingerMicroLife(nowSec, hunting, emInterference);
  const bank = clamp(turnVelocity * 0.16, -0.26, 0.26);
  const stumble = clamp(input.stumbleWeight ?? 0, 0, 1);
  const speed = clamp(moveSpeedRatio, 0, 1.25);
  const walkBlend = smootherstep(0.05, 0.30, speed);

  // Subtle organic stride-to-stride asymmetry (never mechanical metronome) while staying C2 continuous
  const microCadence = Math.sin(cycle * 0.5 + 0.35) * 0.012 + Math.sin(cycle * 0.25 + 1.8) * 0.007;
  const u = wrapUnitPhase(cycle / (Math.PI * 2) + microCadence);

  // --- GAIT PHASE WINDOWS ---
  // Healthy left leg: heel-strike at u=0.96, solid stance [0.96 -> 0.62] (66%), swing [0.62 -> 0.96] (34%)
  // Damaged right leg: stiff strike at u=0.52, rapid painful stance [0.52 -> 0.98] (46%), drag swing [0.98 -> 0.52] (54%)
  // Double support overlaps cleanly at [0.52..0.62] and [0.96..0.98..0.06]
  const leftStance = cyclicInterval(u, 0.96, 0.62);
  const leftSwing = cyclicInterval(u, 0.62, 0.96);
  const rightStance = cyclicInterval(u, 0.52, 0.98);
  const rightSwing = cyclicInterval(u, 0.98, 0.52);

  // Smooth stance-weight transfer strictly during true double-support (after heel-strike, before toe-off):
  // Transfers left -> right across u in [0.52, 0.64], and right -> left across u in [0.96, 0.08]
  const loadTransferToRight = smootherstep(0.52, 0.64, u);
  const loadTransferToLeft =
    u >= 0.96
      ? smootherstep(0.96, 1.08, u)
      : u <= 0.08
        ? smootherstep(-0.04, 0.08, u)
        : 1;
  const weightOnLeft = u >= 0.96 || u <= 0.08 ? loadTransferToLeft : 1 - loadTransferToRight;

  // Key biomechanical impulse envelopes (C-infinity smooth circular Gaussians)
  const leftLoadCushion = Math.exp(-Math.pow(circUnitDelta(u, 0.07) * 14, 2)); // knee shock absorb after left heel strike
  const leftPushVault = Math.exp(-Math.pow(circUnitDelta(u, 0.54) * 12, 2)) * (hunting ? 1.0 : 0.72); // plantarflexion drive
  const rightPegShock = Math.exp(-Math.pow(circUnitDelta(u, 0.58) * 15, 2)); // crisp mechanical brace shockwave
  const rightLimpDip = Math.exp(-Math.pow(circUnitDelta(u, 0.74) * 6.8, 2)) * (hunting ? 0.88 : 1.0); // painful hip collapse

  const strideL = lerp(0.32, hunting ? 0.58 : 0.48, hunting ? 1 : clamp(speed, 0, 1)) * walkBlend;
  const strideR = strideL * 0.56;

  // --- LEFT HEALTHY LEG ---
  let leftFootZ = 0;
  let leftFootLift = 0;
  let leftAnkleBias = 0;
  let leftSwingWeight = 0;
  const leftToeOffLift = hunting ? 0.036 : 0.022;
  if (leftStance.active) {
    const s = leftStance.s;
    const prog = s + Math.sin(s * Math.PI * 2) * 0.03;
    leftFootZ = lerp(strideL, -strideL * 0.92, clamp(prog, 0, 1));
    const heelAngle = (1 - smootherstep(0, 0.14, s)) * -0.18;
    const toeOffAngle = smootherstep(0.68, 1.0, s) * (hunting ? 0.30 : 0.22);
    leftFootLift = smootherstep(0.76, 1.0, s) * leftToeOffLift;
    leftAnkleBias = heelAngle + toeOffAngle;
    leftSwingWeight = 0;
  } else {
    const s = leftSwing.s;
    // Fast forward knee-drive sweep so trailing foot clears cleanly forward instead of lingering behind
    leftFootZ = lerp(-strideL * 0.90, strideL, smootherstep(0.0, 0.90, s));
    leftFootLift =
      leftToeOffLift * (1 - smootherstep(0, 0.42, s)) +
      Math.pow(Math.sin(Math.PI * s), 0.65) * (hunting ? 0.31 : 0.225);
    leftAnkleBias = lerp(hunting ? 0.28 : 0.20, -0.18, smootherstep(0.24, 0.92, s));
    leftSwingWeight = Math.sin(Math.PI * s);
  }

  const leftFootY = (hunting ? -1.06 : -1.098) + leftFootLift - leftLoadCushion * 0.012;
  const leftIK = solveTwoBoneIK(
    -0.022 + bank * 0.022,
    leftFootY,
    leftFootZ,
    STALKER_RIG_DIMS.femurLength,
    STALKER_RIG_DIMS.tibiaLength,
    1
  );
  // Pure IK knee during swing so hip & shin stay anatomically aligned; gentle loading cushion on heel strike
  const leftKneeX = leftIK.lowerBendX + leftLoadCushion * (hunting ? 0.11 : 0.08);

  // --- RIGHT DAMAGED LEG (short stiff brace, lateral circumduction drag, painful knee yield) ---
  let rightFootZ = 0;
  let rightFootLift = 0;
  let rightAnkleBias = 0;
  let rightCircumduct = 0.055;
  let rightSwingWeight = 0;
  const rightToeOffLift = 0.018;
  if (rightStance.active) {
    const s = rightStance.s;
    rightFootZ = lerp(strideR + 0.03, -strideR * 0.88 + 0.02, smootherstep(0, 1, s));
    rightFootLift = smootherstep(0.80, 1.0, s) * rightToeOffLift;
    rightAnkleBias = (1 - smootherstep(0, 0.16, s)) * -0.10 + smootherstep(0.76, 1.0, s) * 0.14;
    rightCircumduct = 0.055;
    rightSwingWeight = 0;
  } else {
    const s = rightSwing.s;
    const dragEase = smootherstep(0.08, 0.94, s);
    rightFootZ = lerp(-strideR * 0.88 + 0.02, strideR + 0.03, dragEase);
    rightFootLift =
      rightToeOffLift * (1 - smootherstep(0, 0.38, s)) +
      Math.pow(Math.sin(Math.PI * s), 0.78) * (hunting ? 0.155 : 0.105) +
      stumble * 0.22;
    rightAnkleBias = lerp(0.14, -0.10, smootherstep(0.52, 1.0, s)) + 0.14 * Math.sin(Math.PI * s);
    rightCircumduct = 0.055 + Math.sin(Math.PI * s) * (hunting ? 0.095 : 0.085);
    rightSwingWeight = Math.sin(Math.PI * s);
  }

  const rightFootY = (hunting ? -1.04 : -1.075) + rightFootLift + rightLimpDip * 0.035;
  const rightIK = solveTwoBoneIK(
    rightCircumduct,
    rightFootY,
    rightFootZ,
    STALKER_RIG_DIMS.femurLength,
    STALKER_RIG_DIMS.tibiaLength,
    1
  );
  // Smooth continuous knee blend at stance->swing boundaries (0.52 and 0.98)
  const rightKneeBase = rightIK.lowerBendX;
  const rightStanceKneeFlex = rightLimpDip * 0.28 + rightPegShock * 0.09 + stumble * 0.48;
  const rightSwingStiffFactor = rightSwing.active ? lerp(1.0, 0.78, Math.sin(Math.PI * rightSwing.s)) : 1.0;
  const rightKneeTarget = rightKneeBase * rightSwingStiffFactor + rightStanceKneeFlex;

  // --- PELVIS HEIGHT & WEIGHT-BEARING SUSPENSION ---
  const reachL = computeLegVerticalReach(leftIK.upperRotX, leftKneeX);
  const reachR = computeLegVerticalReach(rightIK.upperRotX, rightKneeTarget);
  const stanceReach = lerp(reachR, reachL, weightOnLeft);
  const pelvisY =
    stanceReach -
    (hunting ? 0.030 : 0.015) -
    leftLoadCushion * 0.020 -
    rightLimpDip * 0.064 -
    rightPegShock * 0.020 +
    leftPushVault * 0.014 -
    stumble * 0.18;

  // --- SPINAL TORSION, TRENDELENBURG HIP DROP & STABILIZED SKULL ---
  const breath =
    Math.sin(nowSec * (hunting ? 3.8 : 1.5)) * (hunting ? 0.022 : 0.016) +
    Math.sin(nowSec * (hunting ? 7.6 : 3.0)) * 0.004;

  const strideYawWave = Math.sin((u - 0.18) * Math.PI * 2);
  const spineLagYawWave = Math.sin((u - 0.25) * Math.PI * 2);

  const pelvisRot: Vec3Angles = {
    x: (hunting ? 0.34 : 0.17) + rightLimpDip * 0.12 + rightPegShock * 0.045 + stumble * 0.32,
    y: strideYawWave * (hunting ? 0.18 : 0.12) + bank * 0.36,
    z: lerp(-0.12, 0.042, weightOnLeft) - rightLimpDip * 0.085 + bank * 0.48,
  };

  const torsoRot: Vec3Angles = {
    x:
      (hunting ? 0.49 : 0.26) +
      breath +
      rightLimpDip * 0.105 +
      rightPegShock * 0.055 -
      leftPushVault * 0.028 +
      stumble * 0.30,
    y: -spineLagYawWave * (hunting ? 0.24 : 0.155) - rightLimpDip * 0.08 + bank * 0.44,
    z: 0.032 + rightLimpDip * 0.165 + (micro.shoulderTwitchR - micro.shoulderTwitchL) * 0.24 + bank * 0.40,
  };

  // --- GROUND-FLUSH ANKLES ---
  const leftFootX =
    -(pelvisRot.x + leftIK.upperRotX + leftKneeX) * (1 - leftSwingWeight * 0.48) +
    leftAnkleBias;
  const rightFootX =
    -(pelvisRot.x + rightIK.upperRotX + rightKneeTarget) * (1 - rightSwingWeight * 0.38) +
    rightAnkleBias;

  // --- WEIGHTED ARMS WITH DELAYED ELBOW & WRIST INERTIA ---
  const armPhaseL = (u - 0.26) * Math.PI * 2;
  const armSwingL = Math.sin(armPhaseL);
  const armVelL = Math.cos(armPhaseL);
  const rightSwayPhase = (u - 0.34) * Math.PI * 2;
  const rightSway = Math.sin(rightSwayPhase);

  const leftArmX =
    (hunting ? -0.78 : -0.14) +
    armSwingL * lerp(0.18, hunting ? 0.62 : 0.38, walkBlend) -
    leftPushVault * 0.08 -
    stumble * 0.50;
  // Withered long right arm hangs crooked with slight forward poise & tucked elbow during dips so claws hover cleanly above floor
  const rightArmX =
    (hunting ? -0.66 : -0.26) -
    rightSway * lerp(0.10, hunting ? 0.28 : 0.16, walkBlend) -
    rightLimpDip * 0.16 +
    rightPegShock * 0.07 -
    stumble * 0.48;

  const leftArmZ = -0.15 - rightLimpDip * 0.09 - micro.shoulderTwitchL * 0.32 - Math.abs(bank) * 0.08;
  const rightArmZ = 0.22 + rightLimpDip * 0.09 + micro.shoulderTwitchR * 0.32 + Math.abs(bank) * 0.08;

  const leftForeArmX =
    (hunting ? -1.14 : -0.72) -
    Math.max(0, -armSwingL) * (hunting ? 0.34 : 0.28) +
    Math.max(0, armSwingL) * 0.14 -
    stumble * 0.18;
  const rightForeArmX =
    (hunting ? -1.08 : -0.66) -
    rightLimpDip * 0.22 -
    Math.max(0, rightSway) * (hunting ? 0.22 : 0.14) -
    stumble * 0.24;

  // Vestibulo-ocular stabilized head: eerie predator stare locked down the corridor while body lurches
  const hunchComp = -(pelvisRot.x * 0.78 + torsoRot.x * 0.76);
  const headRot: Vec3Angles = {
    x: hunchComp + calmHead.pitch + rightPegShock * 0.055 - breath * 0.35,
    y: calmHead.yaw + bank * 0.34 - spineLagYawWave * 0.055,
    z: calmHead.roll + 0.10 + rightLimpDip * 0.05 - bank * 0.14,
  };

  const idlePose = computeIdlePose(
    nowSec,
    emInterference,
    hunting,
    turnVelocity,
    input.soundReactWeight ?? 0,
    input.soundReactYaw ?? 0
  );

  const walkPose = enforceAnatomicalLimits(
    {
      pelvisY,
      pelvisRot,
      torsoRot,
      headRot,
      jawRotX: hunting
        ? 0.44 + Math.sin(nowSec * 3.6) * 0.085 + rightPegShock * 0.05
        : 0.10 + emInterference * 0.13 + Math.sin(nowSec * 1.25) * 0.024,
      leftLegRot: {
        x: leftIK.upperRotX,
        y: -0.04 + bank * 0.16,
        z: clamp(leftIK.upperRotZ - 0.025, -0.80, -0.03),
      },
      rightLegRot: {
        x: rightIK.upperRotX,
        y: 0.17 + rightLimpDip * 0.07,
        z: clamp(rightIK.upperRotZ + 0.045 + rightLimpDip * 0.05, 0.04, 0.80),
      },
      leftShinRotX: leftKneeX,
      rightShinRotX: rightKneeTarget,
      leftFootRot: { x: leftFootX, y: 0, z: 0.035 },
      rightFootRot: { x: rightFootX, y: -0.09, z: -0.065 },
      leftArmRot: {
        x: leftArmX,
        y: 0.12 + Math.max(0, -armSwingL) * 0.14,
        z: leftArmZ,
      },
      rightArmRot: {
        x: rightArmX,
        y: -0.14 - Math.max(0, rightSway) * 0.10,
        z: rightArmZ,
      },
      leftForeArmRotX: leftForeArmX,
      rightForeArmRotX: rightForeArmX,
      leftHandRot: {
        x: (hunting ? 0.16 : 0.12) + armVelL * (hunting ? 0.14 : 0.10) - stumble * 0.34,
        y: lerp(hunting ? -2.08 : -1.24, -0.08, stumble),
        z: -0.06 + armVelL * 0.04,
      },
      rightHandRot: {
        x: (hunting ? 0.16 : 0.10) - Math.cos(rightSwayPhase) * 0.08 - stumble * 0.34,
        y: lerp(hunting ? 2.08 : 1.24, 0.08, stumble),
        z: 0.06,
      },
      leftFingerCurl:
        (hunting ? 0.84 : 0.52) + Math.max(0, -armSwingL) * (hunting ? 0.14 : 0.07) + Math.sin(nowSec * 1.6) * 0.045,
      rightFingerCurl:
        (hunting ? 0.90 : 0.68) + Math.max(0, rightSway) * (hunting ? 0.12 : 0.06) + Math.cos(nowSec * 1.4) * 0.045,
      leftFingerOffsets: micro.left,
      rightFingerOffsets: micro.right,
    },
    0
  );

  // Smooth velocity-driven blend between stationary Idle and active Antalgic Limp
  return blendStalkerRigPoses(idlePose, walkPose, walkBlend);
}

/**
 * Generates an unsettling, non-animal Humanoid Predatory Quadrupedal Crawl
 * (and sequential 4-beat Wall/Ceiling Crawl), using 2-bone IK to plant palms & knees/feet
 * cleanly on the active surface with serpentine spinal undulation.
 */
function computeQuadrupedalOrClimbPose(
  input: StalkerPoseInput
): StalkerRigPose {
  const { cycle, nowSec, emInterference, hunting, turnVelocity, moveSpeedRatio, stance } = input;
  const calmHead = computeCalmHeadAngles(nowSec, hunting, false, false);
  const micro = computeFingerMicroLife(nowSec, hunting, emInterference);
  const bank = clamp(turnVelocity * 0.16, -0.26, 0.26);
  const isWall = stance === 'crawl_wall_left' || stance === 'crawl_wall_right';
  const isCeiling = stance === 'crawl_ceiling';
  const isWallOrCeiling = isWall || isCeiling;
  const speed = clamp(moveSpeedRatio, 0, 1.25);
  const strideAmp = isWallOrCeiling ? 1.0 : smootherstep(0.04, 0.24, speed);

  // Organic slight irregular hitch because the right mechanical leg resists bending cleanly
  const p = cycle + Math.sin(cycle * 0.5) * 0.085;
  const s = Math.sin(p);
  const cs = Math.cos(p);

  if (isWallOrCeiling) {
    // Expressive 4-Beat Sequential Limb Anchoring for Wall & Ceiling Climbing:
    // Distinct Reach (splay fingers, peel off slab) -> Plant -> Pull (clench hard, heave core) -> Release!
    const reachWave = (offset: number) => {
      const w = Math.sin(p + offset);
      const lift = smootherstep(0.22, 0.90, w);
      const sweep = Math.sin(p + offset - 0.58);
      const pullForce = (1 - lift) * Math.max(0, -sweep);
      return { lift, sweep, pullForce };
    };
    const lArmW = reachWave(0);
    const rLegW = reachWave(Math.PI * 0.52);
    const rArmW = reachWave(Math.PI * 1.04);
    const lLegW = reachWave(Math.PI * 1.56);

    // Subtle downhill gravity sag when scaling vertical bunker walls vs. tight inverted hug on ceiling
    const climbEntry = input.climbProgress !== undefined ? smootherstep(0.02, 0.38, input.climbProgress) : 1;
    const wallGravitySag = (stance === 'crawl_wall_left' ? -0.055 : stance === 'crawl_wall_right' ? 0.055 : 0) * climbEntry;
    const armReachBoost = isWall ? 0.34 : 0.29;

    const lArmIK = solveTwoBoneIK(
      -0.14 - lArmW.lift * 0.095 + wallGravitySag * 0.35,
      -0.50 - lArmW.lift * 0.165,
      0.56 + lArmW.sweep * armReachBoost,
      STALKER_RIG_DIMS.humerusLength,
      STALKER_RIG_DIMS.forearmLength,
      -1
    );
    const rArmIK = solveTwoBoneIK(
      0.14 + rArmW.lift * 0.095 + wallGravitySag * 0.35,
      -0.50 - rArmW.lift * 0.165,
      0.56 + rArmW.sweep * armReachBoost,
      STALKER_RIG_DIMS.humerusLength,
      STALKER_RIG_DIMS.forearmLength,
      -1
    );
    const lLegIK = solveTwoBoneIK(
      -0.16 - lLegW.lift * 0.075 + wallGravitySag * 0.3,
      -0.50 - lLegW.lift * 0.16,
      0.35 + lLegW.sweep * 0.26,
      STALKER_RIG_DIMS.femurLength,
      STALKER_RIG_DIMS.tibiaLength,
      1
    );
    // Mechanical right leg takes shorter, stiff-jointed pulls even while scaling concrete walls & ceilings
    const rLegIK = solveTwoBoneIK(
      0.20 + rLegW.lift * 0.085 + wallGravitySag * 0.3,
      -0.48 - rLegW.lift * 0.115,
      0.24 + rLegW.sweep * 0.18,
      STALKER_RIG_DIMS.femurLength,
      STALKER_RIG_DIMS.tibiaLength,
      1
    );

    const spineS = (lArmW.sweep - rArmW.sweep) * 0.175;
    const pullHeave = (lArmW.pullForce + rArmW.pullForce) * 0.036;
    const coreCurl = (lLegW.pullForce + rLegW.pullForce) * 0.05;
    const ceilingCraning = lerp(-0.78, isCeiling ? -1.04 : -0.92, climbEntry);

    return enforceAnatomicalLimits(
      {
        pelvisY: 0.275 + pullHeave + Math.sin(p * 2) * 0.018,
        pelvisRot: {
          x: 1.24 + coreCurl,
          y: spineS * 0.85 + bank * 0.25,
          z: (lLegW.lift - rLegW.lift) * 0.145 + wallGravitySag,
        },
        torsoRot: {
          x: 0.16 + pullHeave * 1.15 - coreCurl * 0.4,
          y: -spineS * 1.02 + bank * 0.26,
          z: (rArmW.lift - lArmW.lift) * 0.13 - wallGravitySag * 0.5,
        },
        headRot: {
          x: ceilingCraning + calmHead.pitch * 0.42 + Math.sin(nowSec * 1.8) * 0.035,
          y: calmHead.yaw * 0.85 + bank * 0.32 - spineS * 0.3,
          z: calmHead.roll * 0.6 - spineS * 0.5,
        },
        jawRotX: 0.36 + emInterference * 0.14 + Math.sin(nowSec * 1.6) * 0.045,
        leftLegRot: { x: lLegIK.upperRotX, y: -0.15, z: clamp(lLegIK.upperRotZ - 0.19, -0.84, -0.14) },
        rightLegRot: { x: rLegIK.upperRotX, y: 0.23, z: clamp(rLegIK.upperRotZ + 0.23, 0.16, 0.84) },
        leftShinRotX: lLegIK.lowerBendX,
        rightShinRotX: Math.max(0.45, rLegIK.lowerBendX * 0.88),
        leftFootRot: { x: -0.44 + lLegW.sweep * 0.26 - lLegW.lift * 0.12, y: 0, z: 0.08 },
        rightFootRot: { x: -0.48 + rLegW.sweep * 0.17 - rLegW.lift * 0.08, y: -0.08, z: -0.1 },
        leftArmRot: { x: lArmIK.upperRotX, y: 0.13 + lArmW.lift * 0.08, z: clamp(lArmIK.upperRotZ - 0.21, -1.12, -0.24) },
        rightArmRot: { x: rArmIK.upperRotX, y: -0.13 - rArmW.lift * 0.08, z: clamp(rArmIK.upperRotZ + 0.21, 0.24, 1.12) },
        leftForeArmRotX: lArmIK.lowerBendX,
        rightForeArmRotX: rArmIK.lowerBendX,
        leftHandRot: { x: lerp(-0.78, 0.18, lArmW.lift), y: -0.08, z: -0.10 },
        rightHandRot: { x: lerp(-0.78, 0.18, rArmW.lift), y: 0.08, z: 0.10 },
        // Claws clench fiercely into concrete seams during pull, splay wide during reach!
        leftFingerCurl: lerp(0.96, 0.16, lArmW.lift),
        rightFingerCurl: lerp(0.96, 0.16, rArmW.lift),
        leftFingerOffsets: micro.left,
        rightFingerOffsets: micro.right,
      },
      1
    );
  }

  // FLOOR QUADRUPEDAL PREDATOR CRAWL (sinuous humanoid spider-crawl with weight absorption & S-curve spine)
  const lArmLift = smootherstep(0.06, 0.86, s) * strideAmp;
  const rArmLift = smootherstep(0.06, 0.86, -s) * strideAmp;
  const lLegLift = smootherstep(0.06, 0.86, -s) * strideAmp;
  const rLegLift = smootherstep(0.14, 0.88, s) * strideAmp;

  // Pronounced lateral weight shift onto the planted diagonal palm + hip pair
  const latShift = (rArmLift - lArmLift) * 0.062;
  const spineTwist = s * strideAmp * (hunting ? 0.22 : 0.16);
  const shoulderRoll = Math.sin(p - 0.24) * strideAmp * (hunting ? 0.17 : 0.13);
  const palmShock = Math.pow(Math.abs(cs), 3) * strideAmp * 0.025;

  const lArmIK = solveTwoBoneIK(
    -0.065 + latShift,
    -0.155 + lArmLift * 0.26 - palmShock,
    0.53 + s * (hunting ? 0.24 : 0.18) * strideAmp,
    STALKER_RIG_DIMS.humerusLength,
    STALKER_RIG_DIMS.forearmLength,
    -1
  );
  const rArmIK = solveTwoBoneIK(
    0.065 + latShift,
    -0.155 + rArmLift * 0.26 - palmShock,
    0.53 - s * (hunting ? 0.24 : 0.18) * strideAmp,
    STALKER_RIG_DIMS.humerusLength,
    STALKER_RIG_DIMS.forearmLength,
    -1
  );

  const crawlLeftHipX = -0.69 - s * 0.34 * strideAmp;
  const crawlRightHipX = -0.60 + s * 0.22 * strideAmp;
  const crawlLeftKneeX = 1.05 + s * 0.23 * strideAmp;
  const crawlRightKneeX = 1.13 - s * 0.16 * strideAmp;

  const eerieTorsoTilt = Math.sin(nowSec * 1.85 + 0.6) * 0.05;
  const headScan = Math.sin(nowSec * 0.88) * 0.14;
  const breathCrawl = Math.sin(nowSec * (hunting ? 3.4 : 1.7)) * 0.024;

  return enforceAnatomicalLimits(
    {
      pelvisY: 0.495 - Math.abs(s) * 0.03 * strideAmp - palmShock * 0.6 + breathCrawl * 0.35,
      pelvisRot: { x: 1.15 + breathCrawl * 0.4, y: spineTwist + bank * 0.28, z: latShift * 1.55 - 0.04 },
      torsoRot: {
        x: 0.13 + eerieTorsoTilt * 0.45 + breathCrawl + (hunting ? 0.05 : 0),
        y: -spineTwist * 0.96 + bank * 0.28,
        z: shoulderRoll + eerieTorsoTilt,
      },
      headRot: {
        x: -0.95 + calmHead.pitch * 0.46 + Math.sin(nowSec * 2.1) * 0.032 - breathCrawl * 0.5,
        y: calmHead.yaw + headScan * 0.45 + bank * 0.34 - spineTwist * 0.35,
        z: calmHead.roll * 0.65 - shoulderRoll * 0.48,
      },
      jawRotX: hunting ? 0.48 + Math.sin(nowSec * 3.2) * 0.08 : 0.22 + emInterference * 0.12,
      leftLegRot: { x: crawlLeftHipX, y: -0.15, z: -0.22 - lLegLift * 0.075 },
      rightLegRot: { x: crawlRightHipX, y: 0.23, z: 0.28 + rLegLift * 0.09 },
      leftShinRotX: crawlLeftKneeX,
      rightShinRotX: crawlRightKneeX,
      leftFootRot: { x: -0.18 + s * 0.16 * strideAmp, y: 0, z: 0.08 },
      rightFootRot: { x: -0.22 - s * 0.12 * strideAmp, y: -0.1, z: -0.1 },
      leftArmRot: { x: lArmIK.upperRotX, y: 0.10, z: clamp(lArmIK.upperRotZ - 0.13, -0.84, -0.18) },
      rightArmRot: { x: rArmIK.upperRotX, y: -0.10, z: clamp(rArmIK.upperRotZ + 0.13, 0.18, 0.84) },
      leftForeArmRotX: lArmIK.lowerBendX,
      rightForeArmRotX: rArmIK.lowerBendX,
      leftHandRot: { x: lerp(-0.58, 0.16, lArmLift), y: -0.08, z: -0.08 },
      rightHandRot: { x: lerp(-0.58, 0.16, rArmLift), y: 0.08, z: 0.08 },
      leftFingerCurl: lerp(0.18, 0.70, lArmLift),
      rightFingerCurl: lerp(0.18, 0.70, rArmLift),
      leftFingerOffsets: micro.left,
      rightFingerOffsets: micro.right,
    },
    1
  );
}

/**
 * 7-Stage Continuous Standing -> Quadrupedal Transition Sequence (`t` in [0..1]):
 * 0.00..0.22: Head tilts & dips downward toward floor
 * 0.12..0.46: Torso & shoulders pitch forward into descent
 * 0.30..0.64: Left arm reaches forward & slaps concrete FIRST with weight transfer
 * 0.48..0.82: Right arm descends to share upper-body weight
 * 0.54..0.92: Knees fold backward smoothly as pelvis settles
 * 0.82..1.00: Settles onto all fours without any snap
 */
function computeStandToCrawlPose(
  input: StalkerPoseInput,
  tRaw: number
): StalkerRigPose {
  const t = clamp(tRaw, 0, 1);
  const idle = computeIdlePose(
    input.nowSec,
    input.emInterference,
    input.hunting,
    input.turnVelocity,
    0,
    0
  );
  const crawl = computeQuadrupedalOrClimbPose({
    ...input,
    stance: 'crawl_floor',
    crawlBlend: 1,
    moveSpeedRatio: 0.05,
  });

  // Quintic C2-continuous staggered sub-curves for silky organic weight transfer
  const headDropT = smootherstep(0.0, 0.24, t);
  const torsoDropT = smootherstep(0.10, 0.46, t);
  const shoulderDropT = smootherstep(0.18, 0.52, t);
  const leftHandReachT = smootherstep(0.30, 0.65, t);
  const rightHandLoadT = smootherstep(0.48, 0.84, t);
  const legFoldT = smootherstep(0.54, 0.94, t);
  const settleT = smootherstep(0.82, 1.0, t);

  // Left-hand-first floor contact twist & forward reach arc + palm-slap cushion
  const reachTwist = Math.sin(smootherstep(0.26, 0.78, t) * Math.PI) * 0.18;
  const leftReachArc = Math.sin(smootherstep(0.26, 0.72, t) * Math.PI) * 0.38;
  const palmCushion = Math.sin(smootherstep(0.58, 0.92, t) * Math.PI) * 0.04;

  return enforceAnatomicalLimits(
    {
      pelvisY: lerp(idle.pelvisY, crawl.pelvisY, legFoldT * 0.82 + torsoDropT * 0.18) - palmCushion,
      pelvisRot: {
        x: lerp(idle.pelvisRot.x, crawl.pelvisRot.x, torsoDropT * 0.65 + legFoldT * 0.35),
        y: lerp(idle.pelvisRot.y, crawl.pelvisRot.y, settleT) + reachTwist * 0.42,
        z: lerp(idle.pelvisRot.z, crawl.pelvisRot.z, settleT) - reachTwist * 0.32,
      },
      torsoRot: {
        x: lerp(idle.torsoRot.x, crawl.torsoRot.x + 0.24 * (1 - settleT), shoulderDropT),
        y: lerp(idle.torsoRot.y, crawl.torsoRot.y, settleT) + reachTwist,
        z: lerp(idle.torsoRot.z, crawl.torsoRot.z, settleT) - reachTwist * 0.48,
      },
      headRot: {
        x: lerp(idle.headRot.x, crawl.headRot.x, headDropT * 0.65 + torsoDropT * 0.35),
        y: lerp(idle.headRot.y, crawl.headRot.y, settleT) + reachTwist * 0.35,
        z: lerp(idle.headRot.z, crawl.headRot.z, headDropT),
      },
      jawRotX: lerp(idle.jawRotX, crawl.jawRotX, torsoDropT),

      leftLegRot: lerpVec3(idle.leftLegRot, crawl.leftLegRot, legFoldT),
      rightLegRot: lerpVec3(idle.rightLegRot, crawl.rightLegRot, clamp(legFoldT * 0.92 + settleT * 0.08, 0, 1)),
      leftShinRotX: lerp(idle.leftShinRotX, crawl.leftShinRotX, legFoldT),
      rightShinRotX: lerp(idle.rightShinRotX, crawl.rightShinRotX, legFoldT),
      leftFootRot: lerpVec3(idle.leftFootRot, crawl.leftFootRot, legFoldT),
      rightFootRot: lerpVec3(idle.rightFootRot, crawl.rightFootRot, legFoldT),

      // Left arm reaches forward & braces floor FIRST (`leftHandReachT`), right arm follows (`rightHandLoadT`)
      leftArmRot: {
        x: lerp(idle.leftArmRot.x, crawl.leftArmRot.x, leftHandReachT) - leftReachArc,
        y: lerp(idle.leftArmRot.y, crawl.leftArmRot.y, leftHandReachT),
        z: lerp(idle.leftArmRot.z, crawl.leftArmRot.z, leftHandReachT),
      },
      rightArmRot: lerpVec3(idle.rightArmRot, crawl.rightArmRot, rightHandLoadT),
      leftForeArmRotX: lerp(idle.leftForeArmRotX, crawl.leftForeArmRotX, leftHandReachT) + leftReachArc * 0.28,
      rightForeArmRotX: lerp(idle.rightForeArmRotX, crawl.rightForeArmRotX, rightHandLoadT),
      leftHandRot: lerpVec3(idle.leftHandRot, crawl.leftHandRot, leftHandReachT),
      rightHandRot: lerpVec3(idle.rightHandRot, crawl.rightHandRot, rightHandLoadT),
      leftFingerCurl: lerp(idle.leftFingerCurl, crawl.leftFingerCurl, leftHandReachT),
      rightFingerCurl: lerp(idle.rightFingerCurl, crawl.rightFingerCurl, rightHandLoadT),
      leftFingerOffsets: idle.leftFingerOffsets,
      rightFingerOffsets: idle.rightFingerOffsets,
    },
    t
  );
}

/**
 * Distinct 4-Stage Physically Grounded Standing-Up Sequence (`riseT = 1 - crawlBlend`, 0 = crawl -> 1 = standing):
 * 1) 0.00..0.30: Brace both palms & plant healthy left foot flat beneath center of gravity
 * 2) 0.22..0.64: Push off concrete with arms + heave pelvis upward on healthy left leg
 * 3) 0.50..0.88: Peel left hand then long right claw off floor, uncurl spine vertebra-by-vertebra & drag injured right leg
 * 4) 0.78..1.00: Settle upright with slight momentum overshoot, lift skull last to lock onto prey
 */
function computeCrawlToStandPose(
  input: StalkerPoseInput,
  crawlBlendRaw: number
): StalkerRigPose {
  const c = clamp(crawlBlendRaw, 0, 1);
  const riseT = 1 - c;

  const crawl = computeQuadrupedalOrClimbPose({
    ...input,
    stance: 'crawl_floor',
    crawlBlend: 1,
    moveSpeedRatio: 0.04,
  });
  const targetStand =
    (input.moveSpeedRatio ?? 0) > 0.2
      ? computeBipedalLimpPose({ ...input, stance: 'bipedal', crawlBlend: 0 })
      : computeIdlePose(
          input.nowSec,
          input.emInterference,
          input.hunting,
          input.turnVelocity,
          input.soundReactWeight ?? 0,
          input.soundReactYaw ?? 0
        );

  // Staggered biomechanics: healthy left leg loads first -> palms push off -> spine uncurls -> head rises last
  const leftLegPlantT = smootherstep(0.0, 0.42, riseT);
  const pelvisHeaveT = smootherstep(0.18, 0.72, riseT);
  const leftArmPeelT = smootherstep(0.38, 0.76, riseT);
  const rightArmPeelT = smootherstep(0.52, 0.88, riseT);
  const rightLegDragT = smootherstep(0.46, 0.92, riseT);
  const spineUncurlT = smootherstep(0.48, 0.94, riseT);
  const headLiftT = smootherstep(0.64, 1.0, riseT);

  // Dynamic push-off cues: arms press straight down against floor during mid-heave, torso twists slightly toward healthy left leg
  const heaveEffortArc = Math.sin(smootherstep(0.14, 0.68, riseT) * Math.PI);
  const uncurlOvershoot = Math.sin(smootherstep(0.55, 1.0, riseT) * Math.PI) * 0.075;
  const footPlantBend = Math.sin(smootherstep(0.05, 0.52, riseT) * Math.PI) * 0.22;

  return enforceAnatomicalLimits(
    {
      pelvisY: lerp(crawl.pelvisY, targetStand.pelvisY, pelvisHeaveT) + uncurlOvershoot * 0.25,
      pelvisRot: {
        x: lerp(crawl.pelvisRot.x, targetStand.pelvisRot.x, pelvisHeaveT * 0.65 + spineUncurlT * 0.35),
        y: lerp(crawl.pelvisRot.y, targetStand.pelvisRot.y, spineUncurlT) - heaveEffortArc * 0.14,
        z: lerp(crawl.pelvisRot.z, targetStand.pelvisRot.z, spineUncurlT) + heaveEffortArc * 0.12,
      },
      torsoRot: {
        x: lerp(crawl.torsoRot.x, targetStand.torsoRot.x, spineUncurlT) + heaveEffortArc * 0.26 - uncurlOvershoot,
        y: lerp(crawl.torsoRot.y, targetStand.torsoRot.y, spineUncurlT) + heaveEffortArc * 0.18,
        z: lerp(crawl.torsoRot.z, targetStand.torsoRot.z, spineUncurlT) - heaveEffortArc * 0.16,
      },
      headRot: {
        x: lerp(crawl.headRot.x, targetStand.headRot.x, headLiftT) - heaveEffortArc * 0.12,
        y: lerp(crawl.headRot.y, targetStand.headRot.y, headLiftT),
        z: lerp(crawl.headRot.z, targetStand.headRot.z, headLiftT) + heaveEffortArc * 0.08,
      },
      jawRotX: lerp(crawl.jawRotX, targetStand.jawRotX, headLiftT) + heaveEffortArc * 0.09,

      // Left healthy leg plants & drives the body upward; injured right leg trails and unfolds late
      leftLegRot: {
        x: lerp(crawl.leftLegRot.x, targetStand.leftLegRot.x, leftLegPlantT) - footPlantBend * 0.45,
        y: lerp(crawl.leftLegRot.y, targetStand.leftLegRot.y, leftLegPlantT),
        z: lerp(crawl.leftLegRot.z, targetStand.leftLegRot.z, leftLegPlantT),
      },
      rightLegRot: lerpVec3(crawl.rightLegRot, targetStand.rightLegRot, rightLegDragT),
      leftShinRotX: lerp(crawl.leftShinRotX, targetStand.leftShinRotX, pelvisHeaveT) + footPlantBend,
      rightShinRotX: lerp(crawl.rightShinRotX, targetStand.rightShinRotX, rightLegDragT),
      leftFootRot: lerpVec3(crawl.leftFootRot, targetStand.leftFootRot, leftLegPlantT),
      rightFootRot: lerpVec3(crawl.rightFootRot, targetStand.rightFootRot, rightLegDragT),

      // Palms push hard against floor during heave before peeling off asymmetrically (left first, long right claw last)
      leftArmRot: {
        x: lerp(crawl.leftArmRot.x, targetStand.leftArmRot.x, leftArmPeelT) + heaveEffortArc * 0.22,
        y: lerp(crawl.leftArmRot.y, targetStand.leftArmRot.y, leftArmPeelT),
        z: lerp(crawl.leftArmRot.z, targetStand.leftArmRot.z, leftArmPeelT) - heaveEffortArc * 0.08,
      },
      rightArmRot: {
        x: lerp(crawl.rightArmRot.x, targetStand.rightArmRot.x, rightArmPeelT) + heaveEffortArc * 0.16,
        y: lerp(crawl.rightArmRot.y, targetStand.rightArmRot.y, rightArmPeelT),
        z: lerp(crawl.rightArmRot.z, targetStand.rightArmRot.z, rightArmPeelT) + heaveEffortArc * 0.1,
      },
      leftForeArmRotX: lerp(crawl.leftForeArmRotX, targetStand.leftForeArmRotX, leftArmPeelT) + heaveEffortArc * 0.34,
      rightForeArmRotX: lerp(crawl.rightForeArmRotX, targetStand.rightForeArmRotX, rightArmPeelT) + heaveEffortArc * 0.28,
      leftHandRot: lerpVec3(crawl.leftHandRot, targetStand.leftHandRot, leftArmPeelT),
      rightHandRot: lerpVec3(crawl.rightHandRot, targetStand.rightHandRot, rightArmPeelT),
      leftFingerCurl: lerp(crawl.leftFingerCurl, targetStand.leftFingerCurl, leftArmPeelT) - heaveEffortArc * 0.14,
      rightFingerCurl: lerp(crawl.rightFingerCurl, targetStand.rightFingerCurl, rightArmPeelT) - heaveEffortArc * 0.14,
      leftFingerOffsets: targetStand.leftFingerOffsets,
      rightFingerOffsets: targetStand.rightFingerOffsets,
    },
    c
  );
}

/**
 * Multi-Stage Ceiling / Wall Drop & Grounded Landing Sequence:
 * - `prepare`: tense coiled anticipation on ceiling/wall, eyes lock on target below
 * - `release`: claws peel cleanly off concrete as body launches free
 * - `fall`: gravity-driven airborne plunge with reaching claws & trailing legs
 * - `land`: heavy kinetic floor-slap compression with subtle physical rebound
 * - `hold`: menacing low crouch freeze as skull cranes up toward prey
 * - `recover`: explosive surge back into locomotion
 */
function computeDropSequencePose(
  input: StalkerPoseInput,
  stage: DropStage,
  tRaw: number
): StalkerRigPose {
  const t = clamp(tRaw, 0, 1);
  const micro = computeFingerMicroLife(input.nowSec, true, input.emInterference);

  if (stage === 'prepare' || stage === 'release') {
    const k = stage === 'release' ? smootherstep(0, 1, t) : 0;
    const prep = stage === 'prepare' ? smootherstep(0, 1, t) : 1;
    return enforceAnatomicalLimits(
      {
        pelvisY: lerp(0.25, 0.36, prep * 0.45 + k * 0.55),
        pelvisRot: { x: lerp(1.36, 0.96, prep * 0.35 + k * 0.65), y: 0, z: Math.sin(t * Math.PI) * 0.04 },
        torsoRot: { x: lerp(0.12, 0.36, prep * 0.4 + k * 0.6), y: 0, z: 0 },
        headRot: { x: lerp(-1.38, -0.84, prep * 0.35 + k * 0.65), y: 0, z: 0.08 },
        jawRotX: lerp(0.32, 0.52, prep * 0.5 + k * 0.5),
        leftLegRot: { x: lerp(-0.68, -0.98, prep) + k * 0.18, y: -0.18, z: lerp(-0.54, -0.42, k) },
        rightLegRot: { x: lerp(-0.62, -0.90, prep) + k * 0.16, y: 0.18, z: lerp(0.54, 0.42, k) },
        leftShinRotX: lerp(1.30, 1.82, prep) - k * 0.34,
        rightShinRotX: lerp(1.24, 1.74, prep) - k * 0.30,
        leftFootRot: { x: lerp(-0.44, -0.18, k), y: 0, z: 0.1 },
        rightFootRot: { x: lerp(-0.44, -0.18, k), y: 0, z: -0.1 },
        leftArmRot: { x: lerp(-1.46, -0.88, prep * 0.4 + k * 0.6), y: 0.14, z: lerp(-0.50, -0.38, k) },
        rightArmRot: { x: lerp(-1.46, -0.88, prep * 0.4 + k * 0.6), y: -0.14, z: lerp(0.50, 0.38, k) },
        leftForeArmRotX: lerp(-0.90, -1.42, prep) + k * 0.46,
        rightForeArmRotX: lerp(-0.90, -1.42, prep) + k * 0.46,
        leftHandRot: { x: lerp(-0.62, 0.16, k), y: -0.08, z: -0.08 },
        rightHandRot: { x: lerp(-0.62, 0.16, k), y: 0.08, z: 0.08 },
        // Claws grip hard during prepare, snap open on release!
        leftFingerCurl: lerp(0.92, 0.24, k),
        rightFingerCurl: lerp(0.92, 0.24, k),
        leftFingerOffsets: micro.left,
        rightFingerOffsets: micro.right,
      },
      1
    );
  }

  if (stage === 'fall') {
    const brace = smootherstep(0.22, 1.0, t);
    const windFlail = Math.sin(t * Math.PI) * 0.12;
    return enforceAnatomicalLimits(
      {
        pelvisY: lerp(0.52, 0.70, brace),
        pelvisRot: { x: lerp(0.38, 0.84, brace), y: 0.05, z: -0.06 + windFlail * 0.3 },
        torsoRot: { x: lerp(0.22, 0.42, brace), y: -0.05, z: 0.05 - windFlail * 0.25 },
        headRot: { x: lerp(-0.56, -0.86, brace), y: 0, z: 0.07 },
        jawRotX: 0.52,
        leftLegRot: { x: lerp(-0.34, -0.86, brace), y: -0.1, z: -0.24 - windFlail * 0.4 },
        rightLegRot: { x: lerp(-0.26, -0.72, brace), y: 0.14, z: 0.28 + windFlail * 0.4 },
        leftShinRotX: lerp(0.52, 1.24, brace),
        rightShinRotX: lerp(0.48, 1.14, brace),
        leftFootRot: { x: lerp(0.34, -0.06, brace), y: 0, z: 0.04 },
        rightFootRot: { x: lerp(0.38, -0.04, brace), y: 0, z: -0.06 },
        // Long skeletal arms reach eagerly down with wide-splayed claws to absorb concrete impact
        leftArmRot: { x: lerp(-0.78, -1.26, brace), y: 0.14, z: -0.36 - windFlail * 0.5 },
        rightArmRot: { x: lerp(-0.72, -1.20, brace), y: -0.14, z: 0.38 + windFlail * 0.5 },
        leftForeArmRotX: lerp(-0.62, -0.28, brace),
        rightForeArmRotX: lerp(-0.66, -0.32, brace),
        leftHandRot: { x: lerp(-0.18, -0.58, brace), y: -0.12, z: -0.08 },
        rightHandRot: { x: lerp(-0.18, -0.58, brace), y: 0.12, z: 0.08 },
        leftFingerCurl: lerp(0.42, 0.18, brace),
        rightFingerCurl: lerp(0.42, 0.18, brace),
        leftFingerOffsets: micro.left,
        rightFingerOffsets: micro.right,
      },
      0.85
    );
  }

  // 'land' | 'hold' | 'recover' — heavy kinetic squash + subtle elastic rebound -> sinister crouch freeze -> surge
  let absorb = 1;
  if (stage === 'land') {
    // Rapid kinetic impact peak at t=0.38 followed by realistic physical muscle rebound
    const peak = smootherstep(0, 0.38, t);
    const rebound = smootherstep(0.38, 1.0, t) * 0.22;
    absorb = clamp(peak - rebound, 0, 1);
  } else if (stage === 'hold') {
    absorb = 0.80 - t * 0.14 + Math.sin(input.nowSec * 3.2) * 0.025;
  } else {
    absorb = 0.66 * (1 - smootherstep(0, 1, t));
  }

  const lowCrouchPelvis = lerp(0.64, 0.42, absorb);
  const crawlBase = computeQuadrupedalOrClimbPose({
    ...input,
    stance: 'crawl_floor',
    crawlBlend: 1,
    moveSpeedRatio: 0.12,
  });

  const crouchPose = enforceAnatomicalLimits(
    {
      pelvisY: lowCrouchPelvis,
      pelvisRot: { x: lerp(0.84, 1.06, absorb), y: 0.06, z: -0.05 },
      torsoRot: { x: lerp(0.14, 0.30, absorb), y: -0.05, z: 0.05 },
      headRot: {
        x: stage === 'hold' ? lerp(-1.06, -0.68, smootherstep(0, 1, t)) : lerp(-0.76, -1.12, absorb),
        y: Math.sin(input.nowSec * 1.1) * 0.10,
        z: stage === 'hold' ? lerp(0.08, 0.20, smootherstep(0, 1, t)) : 0.10,
      },
      jawRotX: stage === 'hold' ? 0.50 + Math.sin(input.nowSec * 4.2) * 0.04 : 0.48,
      leftLegRot: { x: lerp(-0.72, -1.12, absorb), y: -0.14, z: -0.30 },
      rightLegRot: { x: lerp(-0.62, -1.00, absorb), y: 0.18, z: 0.34 },
      leftShinRotX: lerp(1.38, 2.04, absorb),
      rightShinRotX: lerp(1.32, 1.98, absorb),
      leftFootRot: { x: -0.44, y: 0, z: 0.08 },
      rightFootRot: { x: -0.46, y: -0.08, z: -0.1 },
      leftArmRot: { x: lerp(-0.72, -0.88, absorb), y: 0.14, z: -0.36 },
      rightArmRot: { x: lerp(-0.66, -0.82, absorb), y: -0.14, z: 0.38 },
      leftForeArmRotX: lerp(-0.76, -1.24, absorb),
      rightForeArmRotX: lerp(-0.88, -1.36, absorb),
      leftHandRot: { x: lerp(-0.62, -0.76, absorb), y: -0.08, z: -0.10 },
      rightHandRot: { x: lerp(-0.62, -0.76, absorb), y: 0.08, z: 0.10 },
      leftFingerCurl: lerp(0.54, 0.74, absorb),
      rightFingerCurl: lerp(0.56, 0.76, absorb),
      leftFingerOffsets: micro.left,
      rightFingerOffsets: micro.right,
    },
    1
  );

  if (stage === 'recover') {
    return blendStalkerRigPoses(crouchPose, crawlBase, smootherstep(0, 1, t));
  }
  return crouchPose;
}

/**
 * Pure hierarchical procedural skeletal animator for the Stalker ("Наблюдатель").
 * Powers every biomechanical locomotion & horror state with C2-smooth organic phrasing:
 * - Alive breathing idle, scanning, shoulder shivers, individual finger twitches & sound reactions
 * - Velocity-matched IK antalgic one-leg limp & predatory asymmetric sprint lunge
 * - Distinct 7-stage Stand-to-Crawl AND physically grounded 4-stage Crawl-to-Stand rising sequence
 * - Sinuous humanoid crawl, 4-beat gripping Wall/Ceiling climb & coiled corner ambush crouch
 * - Multi-stage Ceiling/Wall Drop + Floor-Slap Shock Absorption + Low Hold
 */
export function computeStalkerRigPose(input: StalkerPoseInput): StalkerRigPose {
  const {
    crawlBlend,
    nowSec,
    emInterference,
    hunting,
    isAmbush,
    isCeilingWatch,
    dropStage,
    dropStageT,
  } = input;

  const calmHead = computeCalmHeadAngles(nowSec, hunting, isAmbush, isCeilingWatch);
  const micro = computeFingerMicroLife(nowSec, hunting, emInterference);

  // 1) Multi-Stage Drop / Landing Sequence from Ceiling or Walls
  if (dropStage && dropStage !== 'none') {
    const dropPose = computeDropSequencePose(input, dropStage, dropStageT ?? 0);
    return isFloorGroundedInput(input) ? enforceFloorGrounding(dropPose, 0.008, Infinity, true) : dropPose;
  }

  // 2) Upside-Down Ceiling Watch staring straight down with subtle tense gripping micro-life
  if (isCeilingWatch) {
    const breathe = Math.sin(nowSec * 1.05) * 0.028 + Math.sin(nowSec * 0.42) * 0.012;
    const gripShift = Math.sin(nowSec * 0.65) * 0.04;
    return enforceAnatomicalLimits(
      {
        pelvisY: 0.255 + breathe * 0.35,
        pelvisRot: { x: 1.34 + breathe * 0.3, y: gripShift * 0.4, z: breathe },
        torsoRot: { x: 0.12 + breathe * 0.5, y: -gripShift * 0.4, z: -breathe * 0.55 },
        headRot: {
          x: -1.36 + calmHead.pitch * 0.28 + breathe * 0.4,
          y: calmHead.yaw,
          z: calmHead.roll,
        },
        jawRotX: 0.36 + Math.sin(nowSec * 1.15) * 0.045,
        leftLegRot: { x: -0.68 + gripShift * 0.2, y: -0.18, z: -0.58 },
        rightLegRot: { x: -0.62 - gripShift * 0.2, y: 0.18, z: 0.58 },
        leftShinRotX: 1.32,
        rightShinRotX: 1.26,
        leftFootRot: { x: -0.45, y: 0, z: 0.12 },
        rightFootRot: { x: -0.45, y: 0, z: -0.12 },
        leftArmRot: { x: -1.48 - gripShift * 0.25, y: 0.15, z: -0.56 },
        rightArmRot: { x: -1.48 + gripShift * 0.25, y: -0.15, z: 0.56 },
        leftForeArmRotX: -0.92 + breathe * 0.35,
        rightForeArmRotX: -0.92 - breathe * 0.25,
        leftHandRot: { x: -0.58, y: -0.08, z: -0.10 },
        rightHandRot: { x: -0.58, y: 0.08, z: 0.10 },
        leftFingerCurl: 0.72 + Math.sin(nowSec * 1.4) * 0.06,
        rightFingerCurl: 0.72 + Math.cos(nowSec * 1.3) * 0.06,
        leftFingerOffsets: micro.left,
        rightFingerOffsets: micro.right,
      },
      1
    );
  }

  // 3) Coiled Silent Corner Ambush Crouch & Corner-Peeking — anchors stance leg, braces wall-side forearm against corner,
  //    and sequences pelvis -> ribcage -> neck -> skull past the jamb without clipping
  if (isAmbush) {
    const peek = clamp(input.peekLean ?? 0, -1, 1);
    const peekAbs = Math.abs(peek);
    const breath = Math.sin(nowSec * 1.35) * 0.026 + Math.sin(nowSec * 0.52) * 0.01;
    const coilShift = Math.sin(nowSec * 0.68) * 0.036;

    // Weight shifts onto the grounded back/outside leg while the peeking-side knee coils to spring
    const leftHipX = -0.68 - coilShift * 0.3 + Math.max(0, -peek) * 0.11;
    const rightHipX = -0.50 + coilShift * 0.25 + Math.max(0, peek) * 0.11;
    const leftKneeX = 1.22 + coilShift * 0.36;
    const rightKneeX = 0.98 - coilShift * 0.28;
    const reachL = computeLegVerticalReach(leftHipX, leftKneeX);
    const reachR = computeLegVerticalReach(rightHipX, rightKneeX);
    const crouchPelvisY = Math.min(reachL, reachR) - 0.025 + breath * 0.22;

    const braceLeft = peek < -0.15;
    const braceRight = peek > 0.15;
    const braceLift = smootherstep(0.1, 0.85, peekAbs);

    const ambushPose = enforceAnatomicalLimits(
      {
        pelvisY: crouchPelvisY,
        pelvisRot: {
          x: 0.24 + breath * 0.28,
          y: 0.06 + coilShift * 0.42 - peek * 0.14,
          z: -0.04 - peek * 0.17 + coilShift * 0.36,
        },
        torsoRot: {
          x: 0.39 + breath * 1.1,
          y: 0.08 - coilShift * 0.38 - peek * 0.24,
          z: -peek * 0.34 + (micro.shoulderTwitchR - micro.shoulderTwitchL) * 0.28,
        },
        headRot: {
          x: -0.46 + calmHead.pitch - breath * 0.45,
          y: calmHead.yaw - peek * 0.32,
          z: calmHead.roll - peek * 0.22,
        },
        jawRotX: 0.26 + Math.sin(nowSec * 1.4) * 0.04 + peekAbs * 0.05,
        leftLegRot: { x: leftHipX, y: -0.08, z: -0.15 - Math.max(0, peek) * 0.10 },
        rightLegRot: { x: rightHipX, y: 0.10, z: 0.18 + Math.max(0, -peek) * 0.10 },
        leftShinRotX: leftKneeX,
        rightShinRotX: rightKneeX,
        leftFootRot: { x: -(0.24 + leftHipX + leftKneeX) * 0.9, y: -0.04, z: 0.04 },
        rightFootRot: { x: -(0.24 + rightHipX + rightKneeX) * 0.9, y: 0.04, z: -0.06 },
        leftArmRot: {
          x: braceRight ? lerp(-0.84, -1.32, braceLift) - breath * 0.35 : -0.80 - breath * 0.45,
          y: braceRight ? 0.24 : 0.14,
          z: braceRight ? lerp(-0.24, -0.46, braceLift) : -0.22 - micro.shoulderTwitchL * 0.28,
        },
        rightArmRot: {
          x: braceLeft ? lerp(-0.80, -1.30, braceLift) + breath * 0.35 : -0.76 + breath * 0.35,
          y: braceLeft ? -0.24 : -0.15,
          z: braceLeft ? lerp(0.26, 0.46, braceLift) : 0.26 + micro.shoulderTwitchR * 0.28,
        },
        leftForeArmRotX: braceRight ? lerp(-0.90, -0.74, braceLift) : -0.92 - breath * 0.45,
        rightForeArmRotX: braceLeft ? lerp(-0.96, -0.74, braceLift) : -0.98 + breath * 0.28,
        leftHandRot: {
          x: braceRight ? lerp(0.16, -0.22, braceLift) : 0.16 + breath * 0.35,
          y: braceRight ? lerp(-1.42, -0.18, braceLift) : -1.42,
          z: -0.08,
        },
        rightHandRot: {
          x: braceLeft ? lerp(0.16, -0.22, braceLift) : 0.16 - breath * 0.3,
          y: braceLeft ? lerp(1.42, 0.18, braceLift) : 1.42,
          z: 0.08,
        },
        leftFingerCurl: braceRight ? 0.34 : 0.74 + Math.sin(nowSec * 1.7) * 0.05,
        rightFingerCurl: braceLeft ? 0.34 : 0.78 + Math.cos(nowSec * 1.5) * 0.05,
        leftFingerOffsets: micro.left,
        rightFingerOffsets: micro.right,
      },
      0.24
    );
    return enforceFloorGrounding(ambushPose);
  }

  // 4) Blended Bipedal Limp <-> Dedicated Stand-to-Crawl / Crawl-to-Stand <-> Quadrupedal / Wall-Ceiling Crawl
  const c = clamp(crawlBlend, 0, 1);
  let pose: StalkerRigPose;
  if (c <= 0.001) {
    pose = computeBipedalLimpPose(input);
  } else if (c >= 0.999) {
    pose = computeQuadrupedalOrClimbPose(input);
  } else if (input.stance === 'crawl_floor') {
    const seqPose = computeStandToCrawlPose(input, c);
    pose =
      (input.moveSpeedRatio ?? 0) > 0.25 && c < 0.35
        ? blendStalkerRigPoses(computeBipedalLimpPose(input), seqPose, smootherstep(0.05, 0.35, c))
        : seqPose;
  } else if (input.stance === 'bipedal') {
    pose = computeCrawlToStandPose(input, c);
  } else {
    const biPose = computeBipedalLimpPose(input);
    const crawlPose = computeQuadrupedalOrClimbPose(input);
    pose = blendStalkerRigPoses(biPose, crawlPose, smootherstep(0, 1, c));
  }

  const maxFloat =
    c < 0.05 && !isAmbush && (!dropStage || dropStage === 'none') ? 0.045 : Infinity;
  const includeArms = c >= 0.15 || (input.stumbleWeight ?? 0) > 0.15;
  return isFloorGroundedInput(input) ? enforceFloorGrounding(pose, 0.006, maxFloat, includeArms) : pose;
}

function isFloorGroundedInput(input: StalkerPoseInput): boolean {
  if (input.isCeilingWatch) return false;
  if (input.dropStage === 'prepare' || input.dropStage === 'release' || input.dropStage === 'fall') {
    return false;
  }
  if (
    input.stance === 'crawl_wall_left' ||
    input.stance === 'crawl_wall_right' ||
    input.stance === 'crawl_ceiling'
  ) {
    return false;
  }
  if ((input.climbProgress ?? 0) > 0.02) return false;
  return true;
}

export interface StalkerAnimControllerState {
  activeState: StalkerAnimStateId;
  prevPose: StalkerRigPose | null;
  currentPose: StalkerRigPose | null;
  blendAlpha: number;
  blendDuration: number;
}

export function createStalkerAnimState(): StalkerAnimControllerState {
  return {
    activeState: 'idle',
    prevPose: null,
    currentPose: null,
    blendAlpha: 1,
    blendDuration: 0.26,
  };
}

export function resolveStalkerAnimStateId(input: StalkerPoseInput): StalkerAnimStateId {
  if (input.dropStage === 'prepare' || input.dropStage === 'release') return 'drop_prepare';
  if (input.dropStage === 'fall') return 'drop_fall';
  if (input.dropStage === 'land' || input.dropStage === 'hold' || input.dropStage === 'recover') return 'drop_land';
  if (input.isCeilingWatch) return 'ceiling_watch';
  if (input.isAmbush) return 'ambush';
  if (input.stance === 'crawl_ceiling') return 'ceiling_crawl';
  if (input.stance === 'crawl_wall_left' || input.stance === 'crawl_wall_right') return 'wall_climb';
  if (input.crawlBlend > 0.02 && input.crawlBlend < 0.98) {
    return input.stance === 'crawl_floor' ? 'to_crawl' : 'to_stand';
  }
  if (input.crawlBlend >= 0.98 || input.stance === 'crawl_floor') return 'crawl_floor';
  if ((input.soundReactWeight ?? 0) > 0.32 && input.moveSpeedRatio < 0.16) return 'alert_react';
  if (input.moveSpeedRatio < 0.08 && Math.abs(input.turnVelocity) > 0.45) return 'turn_in_place';
  if (input.moveSpeedRatio < 0.08) return 'idle';
  return input.hunting ? 'limp_hunt' : 'limp_walk';
}

/**
 * Stateful Animation Blender: detects state switches (e.g. Idle -> Alert -> Limp Walk -> Hunt -> To Crawl -> To Stand -> Drop Land)
 * and cross-fades cleanly with C2 quintic easing so joints NEVER snap or pop in a single frame.
 */
export function stepStalkerAnimFrame(
  ctrl: StalkerAnimControllerState,
  input: StalkerPoseInput,
  dt: number
): StalkerRigPose {
  const nextId = resolveStalkerAnimStateId(input);
  const rawPose = computeStalkerRigPose(input);

  if (ctrl.currentPose === null) {
    ctrl.activeState = nextId;
    ctrl.currentPose = rawPose;
    ctrl.prevPose = rawPose;
    ctrl.blendAlpha = 1;
    return rawPose;
  }

  if (nextId !== ctrl.activeState) {
    ctrl.prevPose = ctrl.currentPose;
    ctrl.activeState = nextId;
    ctrl.blendAlpha = 0;
    ctrl.blendDuration =
      nextId === 'drop_fall' || nextId === 'drop_land'
        ? 0.14
        : nextId === 'alert_react' || nextId === 'limp_hunt'
          ? 0.18
          : nextId === 'to_crawl' || nextId === 'to_stand'
            ? 0.22
            : nextId === 'wall_climb' || nextId === 'ceiling_crawl' || nextId === 'ceiling_watch'
              ? 0.32
              : 0.26;
  }

  const safeDt = clamp(dt, 0.001, 0.05);
  if (ctrl.blendAlpha < 1) {
    ctrl.blendAlpha = Math.min(1, ctrl.blendAlpha + safeDt / Math.max(0.05, ctrl.blendDuration));
  }

  const eased = smootherstep(0, 1, ctrl.blendAlpha);
  const blended = ctrl.prevPose ? blendStalkerRigPoses(ctrl.prevPose, rawPose, eased) : rawPose;
  const maxFloat =
    input.crawlBlend < 0.05 && !input.isAmbush && (!input.dropStage || input.dropStage === 'none')
      ? 0.045
      : Infinity;
  const includeArms =
    input.crawlBlend >= 0.15 ||
    (input.stumbleWeight ?? 0) > 0.15 ||
    input.dropStage === 'land' ||
    input.dropStage === 'hold' ||
    input.dropStage === 'recover';
  const grounded = isFloorGroundedInput(input)
    ? enforceFloorGrounding(blended, 0.006, maxFloat, includeArms)
    : blended;
  ctrl.currentPose = grounded;
  return grounded;
}

export interface JumpscareStaging {
  faceDistance: number;
  fov: number;
  cameraDropY: number;
  cameraRoll: number;
  jawOpenRad: number;
  headRollRad: number;
  grabEase: number;
  struggleT: number;
  dragEase: number;
  strobePulse: number;
  edgeFlash: number;
  bloodSplatter: number;
}

/**
 * Pure 3-act cinematic jumpscare director choreography (duration = 2.35s).
 */
export function computeJumpscareStaging(elapsedSec: number, durationSec = 2.35): JumpscareStaging {
  const t = clamp(elapsedSec, 0, durationSec);

  // Act 1 (0..0.075s): ultra-snappy lunge whip from doorway into macro close-up
  const grabT = clamp(t / 0.075, 0, 1);
  const grabEase = 1 - Math.pow(1 - grabT, 5);

  // Act 2 (0.075..1.58s): erratic suffocating face-to-face thrash & lunging chomp snaps
  const struggleT = clamp((t - 0.075) / 1.505, 0, 1);

  // Act 3 (1.58..duration): final lethal lunge into darkness
  const dragT = clamp((t - 1.58) / Math.max(0.1, durationSec - 1.58), 0, 1);
  const dragEase = dragT * dragT * (3 - 2 * dragT);

  const lungePulse =
    (Math.sin(struggleT * Math.PI * 4.0) * 0.035 +
      Math.pow(Math.max(0, Math.sin(t * 19.0)), 6) * 0.03) *
    (1 - dragEase);
  const faceDistance = clamp(
    lerp(1.56, 0.60, grabEase) - lungePulse - dragEase * 0.17,
    0.43,
    1.6
  );

  // Tighter clinical telephoto punch (~41-44 deg during peak horror)
  const fov = 74 - grabEase * 28 - Math.sin(struggleT * Math.PI) * 5.0 + dragEase * 9;
  const cameraDropY = dragEase * 0.52;

  const impactSnap = Math.exp(-t * 9.5) * 0.34 * Math.sin(t * 86.0 + 0.5);
  const lateBiteSnap = dragT > 0.1 ? Math.sin(dragT * 34.0) * 0.12 : 0;
  const cameraRoll =
    Math.sin(t * 11.5) * 0.16 * (1 - dragEase * 0.25) +
    Math.sin(t * 37.0) * 0.058 +
    impactSnap +
    lateBiteSnap +
    dragEase * 0.48;

  // Violent snapping unhinged mandible + high-frequency chatter
  const biteSnap = Math.pow(Math.max(0, Math.sin(struggleT * Math.PI * 4.0)), 1.25);
  const jawTremor = Math.sin(t * 48.0) * 0.025;
  const jawOpenRad = clamp(
    lerp(0.22, 0.47, grabEase) + biteSnap * 0.08 + jawTremor + dragEase * 0.06,
    0.16,
    0.56
  );

  // Unnatural broken-neck spasms: sudden snap tilts + eerie rapid twitch
  const neckTwitch =
    Math.pow(Math.max(0, Math.sin(t * 13.5 + 0.4)), 4) *
    0.26 *
    (Math.sin(t * 5.2) >= 0 ? 1 : -1);
  const headRollRad =
    Math.sin(struggleT * Math.PI * 2.5) * 0.28 +
    neckTwitch +
    Math.sin(t * 33.0) * 0.055 -
    dragEase * 0.22;

  // Harsh erratic strobe blackouts + crimson bursts (high frequency scare cadence)
  const strobeWave =
    Math.sin(t * 46.0) * 0.38 + Math.sin(t * 17.0 + 0.7) * 0.22 + 0.45;
  const strobePulse =
    t < 0.14 ? 1.0 : dragT > 0.4 ? 0.96 : clamp(strobeWave, 0.06, 1.0);

  const edgeFlash = clamp(
    t < 0.18 ? 1.0 : 0.44 + strobePulse * 0.46 + dragEase * 0.38,
    0,
    1
  );
  const bloodSplatter = clamp(
    grabT < 0.5 ? grabT * 0.65 : 0.62 + struggleT * 0.24 + dragEase * 0.34,
    0,
    1
  );

  return {
    faceDistance,
    fov,
    cameraDropY,
    cameraRoll,
    jawOpenRad,
    headRollRad,
    grabEase,
    struggleT,
    dragEase,
    strobePulse,
    edgeFlash,
    bloodSplatter,
  };
}
