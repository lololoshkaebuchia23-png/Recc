import { gridToWorld } from './bunkerMap.ts';
import type { DropStage } from './stalkerRigKinematics.ts';
import type { StalkerPhase, StalkerState } from './types.ts';

export type TitleChoreoAct =
  | 'floor_walk_in'
  | 'wall_approach'
  | 'wall_climb_up'
  | 'ceiling_crawl'
  | 'ceiling_watch'
  | 'ceiling_drop'
  | 'floor_recover_walk';

export interface TitleStalkerFrame {
  act: TitleChoreoAct;
  x: number;
  z: number;
  yaw: number;
  stance: StalkerState['stance'];
  phase: StalkerPhase;
  climbProgress: number;
  climbWallNormal: { x: number; z: number } | null;
  climbSide: -1 | 1;
  climbDropFast: boolean;
  dropStage: DropStage;
  dropTimer: number;
  walkCycle: number;
  speed: number;
  /** Suggested vertical camera look target so the ceiling & wall climb stay framed cleanly */
  cameraLookY: number;
}

export const TITLE_LOOP_DURATION_SEC = 24.0;

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function smootherstep(t: number): number {
  const x = clamp01(t);
  return x * x * x * (x * (x * 6 - 15) + 10);
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function lerpAngle(a: number, b: number, t: number): number {
  let diff = b - a;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  return a + diff * t;
}

/**
 * Pure deterministic 24-second cinematic loop for the Stalker in the Main Menu:
 * 1) Floor prowl across right-center Dispatch Hall (bipedal limp_walk)
 * 2) Approach East concrete bunker wall (gx = 10.5) & drop smoothly onto all fours
 * 3) Climb UP the East concrete wall (wall_climb, claws gripping concrete)
 * 4) Roll onto the bunker ceiling and stalk upside-down across the hall above the lamps
 * 5) Pause inverted in ceiling_watch peering down at the camera
 * 6) Coil and drop onto the wet floor (prepare -> release -> fall -> land -> hold -> recover)
 * 7) Stand up and prowl smoothly back to start to repeat seamlessly.
 */
export function evaluateTitleStalkerChoreography(timeSec: number): TitleStalkerFrame {
  const loopT = ((timeSec % TITLE_LOOP_DURATION_SEC) + TITLE_LOOP_DURATION_SEC) % TITLE_LOOP_DURATION_SEC;

  // Dispatch Hall open-floor waypoints on the RIGHT-CENTER side (leaving left 38% open for Title UI)
  const pStart = gridToWorld(8.62, 7.45);
  const pMidFloor = gridToWorld(9.18, 6.82);
  const pWallBase = gridToWorld(10.06, 6.36); // flush next to East solid wall tile (11,6), face at gx=10.5
  const pCeilFront = gridToWorld(8.78, 7.12); // inverted overhead in right-center Dispatch Hall
  const eastWallNormal = { x: -1, z: 0 };

  // Act 1: 0.0 .. 5.2s — Bipedal stalking walk across wet Dispatch Hall floor toward the East wall
  if (loopT < 5.2) {
    const f = loopT / 5.2;
    let x: number;
    let z: number;
    let yaw: number;
    if (f < 0.52) {
      const s = smootherstep(f / 0.52);
      x = lerp(pStart.x, pMidFloor.x, s);
      z = lerp(pStart.z, pMidFloor.z, s);
      const dirYaw = Math.atan2(pMidFloor.x - pStart.x, pMidFloor.z - pStart.z);
      yaw = lerpAngle(Math.PI + 0.55, dirYaw, clamp01(s * 1.4));
    } else {
      const s = smootherstep((f - 0.52) / 0.48);
      x = lerp(pMidFloor.x, pWallBase.x, s);
      z = lerp(pMidFloor.z, pWallBase.z, s);
      const dir1 = Math.atan2(pMidFloor.x - pStart.x, pMidFloor.z - pStart.z);
      const dir2 = Math.atan2(pWallBase.x - pMidFloor.x, pWallBase.z - pMidFloor.z);
      const turnToSouth = s > 0.72 ? smootherstep((s - 0.72) / 0.28) : 0;
      yaw = lerpAngle(lerpAngle(dir1, dir2, clamp01(s * 1.8)), -0.14, turnToSouth);
    }
    return {
      act: 'floor_walk_in',
      x,
      z,
      yaw,
      stance: 'bipedal',
      phase: 'patrol',
      climbProgress: 0,
      climbWallNormal: null,
      climbSide: 1,
      climbDropFast: false,
      dropStage: 'none',
      dropTimer: 0,
      walkCycle: loopT * 4.2,
      speed: 1.55,
      cameraLookY: 1.12,
    };
  }

  // Act 2: 5.2 .. 6.8s — Drop onto all fours at base of East concrete wall & grip stone
  if (loopT < 6.8) {
    const s = smootherstep((loopT - 5.2) / 1.6);
    return {
      act: 'wall_approach',
      x: pWallBase.x,
      z: pWallBase.z,
      yaw: lerpAngle(-0.14, -0.04, s),
      stance: 'crawl_floor',
      phase: 'investigate',
      climbProgress: lerp(0.0, 0.22, s),
      climbWallNormal: eastWallNormal,
      climbSide: 1,
      climbDropFast: false,
      dropStage: 'none',
      dropTimer: 0,
      walkCycle: 5.2 * 4.2 + (loopT - 5.2) * 3.8,
      speed: 1.1,
      cameraLookY: lerp(1.12, 1.38, s),
    };
  }

  // Act 3: 6.8 .. 10.6s — Climb smoothly UP the vertical East concrete wall onto the ceiling corner
  if (loopT < 10.6) {
    const s = smootherstep((loopT - 6.8) / 3.8);
    const climbP = lerp(0.22, 0.94, s);
    return {
      act: 'wall_climb_up',
      x: pWallBase.x,
      z: lerp(pWallBase.z, pWallBase.z + 0.32, s),
      yaw: -0.04,
      stance: climbP > 0.78 ? 'crawl_ceiling' : 'crawl_wall_right',
      phase: 'investigate',
      climbProgress: climbP,
      climbWallNormal: eastWallNormal,
      climbSide: 1,
      climbDropFast: false,
      dropStage: 'none',
      dropTimer: 0,
      walkCycle: 5.2 * 4.2 + 1.6 * 3.8 + (loopT - 6.8) * 5.6,
      speed: 1.65,
      cameraLookY: lerp(1.38, 2.22, s),
    };
  }

  // Act 4: 10.6 .. 15.0s — Stalk upside-down across the bunker ceiling toward right-center foreground
  if (loopT < 15.0) {
    const s = smootherstep((loopT - 10.6) / 4.4);
    const startZ = pWallBase.z + 0.32;
    const x = lerp(pWallBase.x, pCeilFront.x, s);
    const z = lerp(startZ, pCeilFront.z, s);
    const travelYaw = Math.atan2(pCeilFront.x - pWallBase.x, pCeilFront.z - startZ);
    return {
      act: 'ceiling_crawl',
      x,
      z,
      yaw: lerpAngle(-0.04, travelYaw, clamp01(s * 2.2)),
      stance: 'crawl_ceiling',
      phase: 'investigate',
      climbProgress: 1.0,
      climbWallNormal: eastWallNormal,
      climbSide: 1,
      climbDropFast: false,
      dropStage: 'none',
      dropTimer: 0,
      walkCycle: 5.2 * 4.2 + 1.6 * 3.8 + 3.8 * 5.6 + (loopT - 10.6) * 5.8,
      speed: 1.75,
      cameraLookY: lerp(2.22, 2.15, s),
    };
  }

  // Act 5: 15.0 .. 17.2s — Hang inverted in Ceiling Watch peering eerily down toward the player
  if (loopT < 17.2) {
    const s = (loopT - 15.0) / 2.2;
    const startZ = pWallBase.z + 0.32;
    const travelYaw = Math.atan2(pCeilFront.x - pWallBase.x, pCeilFront.z - startZ);
    return {
      act: 'ceiling_watch',
      x: pCeilFront.x,
      z: pCeilFront.z,
      yaw: lerpAngle(travelYaw, -0.45, smootherstep(clamp01(s * 1.4))),
      stance: 'crawl_ceiling',
      phase: 'ceiling_watch',
      climbProgress: 1.0,
      climbWallNormal: eastWallNormal,
      climbSide: 1,
      climbDropFast: false,
      dropStage: 'none',
      dropTimer: 0,
      walkCycle: 5.2 * 4.2 + 1.6 * 3.8 + 3.8 * 5.6 + 4.4 * 5.8,
      speed: 0.0,
      cameraLookY: 2.12,
    };
  }

  // Act 6: 17.2 .. 19.6s — Full multi-stage ceiling ambush drop (prepare -> release -> fall -> land -> hold -> recover)
  if (loopT < 19.6) {
    const dtDrop = loopT - 17.2;
    let dropStage: DropStage = 'prepare';
    let dropTimer = 0;
    let climbP = 1.0;
    let stance: StalkerState['stance'] = 'crawl_ceiling';
    let lookY = 2.12;

    if (dtDrop < 0.34) {
      dropStage = 'prepare';
      dropTimer = dtDrop;
      climbP = 1.0;
      lookY = 2.08;
    } else if (dtDrop < 0.50) {
      dropStage = 'release';
      dropTimer = dtDrop - 0.34;
      climbP = lerp(1.0, 0.86, dropTimer / 0.16);
      lookY = lerp(2.08, 1.85, dropTimer / 0.16);
    } else if (dtDrop < 0.96) {
      dropStage = 'fall';
      dropTimer = dtDrop - 0.50;
      climbP = lerp(0.86, 0.0, dropTimer / 0.46);
      lookY = lerp(1.85, 1.02, smootherstep(dropTimer / 0.46));
    } else if (dtDrop < 1.32) {
      dropStage = 'land';
      dropTimer = dtDrop - 0.96;
      climbP = 0;
      stance = 'crawl_floor';
      lookY = 0.98;
    } else if (dtDrop < 1.82) {
      dropStage = 'hold';
      dropTimer = dtDrop - 1.32;
      climbP = 0;
      stance = 'crawl_floor';
      lookY = 1.04;
    } else {
      dropStage = 'recover';
      dropTimer = dtDrop - 1.82;
      climbP = 0;
      stance = 'bipedal';
      lookY = lerp(1.04, 1.14, smootherstep(dropTimer / 0.58));
    }

    return {
      act: 'ceiling_drop',
      x: pCeilFront.x,
      z: pCeilFront.z,
      yaw: -0.45,
      stance,
      phase: 'investigate',
      climbProgress: climbP,
      climbWallNormal: eastWallNormal,
      climbSide: 1,
      climbDropFast: dropStage === 'release' || dropStage === 'fall',
      dropStage,
      dropTimer,
      walkCycle: 5.2 * 4.2 + 1.6 * 3.8 + 3.8 * 5.6 + 4.4 * 5.8,
      speed: 0.15,
      cameraLookY: lookY,
    };
  }

  // Act 7: 19.6 .. 24.0s — Rise upright and prowl smoothly back to pStart for seamless looping
  const s = smootherstep((loopT - 19.6) / 4.4);
  const x = lerp(pCeilFront.x, pStart.x, s);
  const z = lerp(pCeilFront.z, pStart.z, s);
  const backYaw = Math.atan2(pStart.x - pCeilFront.x, pStart.z - pCeilFront.z);
  const endYaw = Math.PI + 0.55;
  const yaw =
    s < 0.25
      ? lerpAngle(-0.45, backYaw, smootherstep(s / 0.25))
      : s > 0.78
        ? lerpAngle(backYaw, endYaw, smootherstep((s - 0.78) / 0.22))
        : backYaw;

  return {
    act: 'floor_recover_walk',
    x,
    z,
    yaw,
    stance: 'bipedal',
    phase: 'patrol',
    climbProgress: 0,
    climbWallNormal: null,
    climbSide: 1,
    climbDropFast: false,
    dropStage: 'none',
    dropTimer: 0,
    walkCycle: 5.2 * 4.2 + 1.6 * 3.8 + 3.8 * 5.6 + 4.4 * 5.8 + (loopT - 19.6) * 4.0,
    speed: 1.4,
    cameraLookY: lerp(1.14, 1.12, s),
  };
}
