import { resolveCircleWallCollision } from './bunkerMap.ts';
import type { DoorEntity, PlayerState } from './types.ts';

export const BOTTLE_GRAVITY = 14.8;
export const BOTTLE_REST_RADIUS = 0.048;

export interface LaunchedBottleState {
  id: string;
  mode: 'throw' | 'drop';
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  rotX: number;
  rotY: number;
  rotZ: number;
  vRotX: number;
  vRotY: number;
  vRotZ: number;
  floor: number;
  floorY: number;
  ageSec: number;
  shattered: boolean;
}

export interface BottleStepResult {
  justShattered: boolean;
  impactX: number;
  impactY: number;
  impactZ: number;
  floor: number;
}

/**
 * Spawns an animated 3D glass bottle projectile from the player's hand position
 * either as a forward distraction throw (`mode === 'throw'`) or a hand-release drop (`mode === 'drop'`).
 */
export function createLaunchedBottle(
  player: Pick<PlayerState, 'x' | 'y' | 'z' | 'yaw' | 'pitch' | 'eyeHeight' | 'floor'>,
  mode: 'throw' | 'drop',
  floorY: number,
  id = `bottle_${Math.random().toString(36).slice(2, 8)}`
): LaunchedBottleState {
  const fwdX = -Math.sin(player.yaw);
  const fwdZ = -Math.cos(player.yaw);
  const rightX = Math.cos(player.yaw);
  const rightZ = -Math.sin(player.yaw);

  if (mode === 'throw') {
    const startY = player.y + Math.max(0.8, player.eyeHeight - 0.16);
    const pitchLift = Math.max(-1.2, Math.min(3.2, player.pitch * 3.8));
    return {
      id,
      mode,
      x: player.x + fwdX * 0.42 + rightX * 0.2,
      y: startY,
      z: player.z + fwdZ * 0.42 + rightZ * 0.2,
      vx: fwdX * 7.4,
      vy: 2.3 + pitchLift,
      vz: fwdZ * 7.4,
      rotX: 0.3,
      rotY: player.yaw,
      rotZ: -0.25,
      vRotX: 9.2,
      vRotY: 3.1,
      vRotZ: 5.4,
      floor: player.floor,
      floorY,
      ageSec: 0,
      shattered: false,
    };
  }

  // 'drop': slips visibly out of hand at waist/chest height, tumbles downward and breaks on floor hit
  const dropStartY = player.y + Math.max(0.72, player.eyeHeight - 0.42);
  return {
    id,
    mode,
    x: player.x + fwdX * 0.36 + rightX * 0.18,
    y: dropStartY,
    z: player.z + fwdZ * 0.36 + rightZ * 0.18,
    vx: fwdX * 1.35,
    vy: 0.15,
    vz: fwdZ * 1.35,
    rotX: 0.22,
    rotY: player.yaw,
    rotZ: 0.35,
    vRotX: 5.6,
    vRotY: 2.2,
    vRotZ: -4.1,
    floor: player.floor,
    floorY,
    ageSec: 0,
    shattered: false,
  };
}

/**
 * Advances a falling/thrown bottle one physics step under gravity, resolving bunker wall deflections
 * and signaling exact floor/wall impact coordinates when the glass shatters.
 */
export function stepLaunchedBottle(
  b: LaunchedBottleState,
  doors: readonly DoorEntity[],
  dtRaw: number
): BottleStepResult {
  if (b.shattered) {
    return {
      justShattered: false,
      impactX: b.x,
      impactY: b.y,
      impactZ: b.z,
      floor: b.floor,
    };
  }

  const dt = Math.max(0.001, Math.min(0.05, dtRaw));
  b.ageSec += dt;
  b.vy -= BOTTLE_GRAVITY * dt;

  const candX = b.x + b.vx * dt;
  const candZ = b.z + b.vz * dt;
  const resolved = resolveCircleWallCollision(candX, candZ, 0.08, doors, false, b.floor, false);

  const hitWall = Math.hypot(resolved.x - candX, resolved.z - candZ) > 0.008;
  b.x = resolved.x;
  b.z = resolved.z;

  if (hitWall) {
    // High-speed throw shatters on wall impact; gentler drop deflects off walls before hitting floor
    if (b.mode === 'throw' && Math.hypot(b.vx, b.vz) > 3.5) {
      b.shattered = true;
      return {
        justShattered: true,
        impactX: b.x,
        impactY: Math.max(b.floorY + BOTTLE_REST_RADIUS, b.y),
        impactZ: b.z,
        floor: b.floor,
      };
    }
    b.vx *= -0.35;
    b.vz *= -0.35;
  }

  b.y += b.vy * dt;
  b.rotX += b.vRotX * dt;
  b.rotY += b.vRotY * dt;
  b.rotZ += b.vRotZ * dt;

  const restY = b.floorY + BOTTLE_REST_RADIUS;
  if (b.y <= restY || b.ageSec >= 2.5) {
    b.y = restY;
    b.shattered = true;
    return {
      justShattered: true,
      impactX: b.x,
      impactY: restY,
      impactZ: b.z,
      floor: b.floor,
    };
  }

  return {
    justShattered: false,
    impactX: b.x,
    impactY: b.y,
    impactZ: b.z,
    floor: b.floor,
  };
}
