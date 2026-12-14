import {
  MAP_HEIGHT,
  MAP_WIDTH,
  getTileKind,
  gridToWorld,
  hasLineOfSight,
} from './bunkerMap.ts';
import type { DoorEntity, PlayerState, StalkerState } from './types.ts';

export const HALLUCINATION_VANISH_DISTANCE = 1.65;
export const HALLUCINATION_MIN_SPAWN_SEC = 52.0;
export const HALLUCINATION_MAX_SPAWN_SEC = 92.0;

export interface HallucinationState {
  active: boolean;
  floor: number;
  x: number;
  z: number;
  yaw: number;
  spawnTimer: number;
  lifeTimer: number;
  lastSpawnGx?: number;
  lastSpawnGz?: number;
}

export function createInitialHallucinationState(
  rng: () => number = Math.random
): HallucinationState {
  return {
    active: false,
    floor: 0,
    x: 0,
    z: 0,
    yaw: 0,
    spawnTimer: 38.0 + rng() * 34.0,
    lifeTimer: 0,
    lastSpawnGx: undefined,
    lastSpawnGz: undefined,
  };
}

/**
 * Checks whether the player's camera/flashlight forward vector is aimed close enough
 * to an entity in horizontal corridor space with unobstructed line of sight.
 */
export function isFlashlightAimedAtPoint(
  playerX: number,
  playerZ: number,
  playerYaw: number,
  targetX: number,
  targetZ: number,
  doors: readonly DoorEntity[],
  floor: number,
  maxRange = 17.5,
  cosThreshold = 0.89
): boolean {
  const dx = targetX - playerX;
  const dz = targetZ - playerZ;
  const dist = Math.hypot(dx, dz);
  if (dist < 0.05 || dist > maxRange) return false;
  const fx = -Math.sin(playerYaw);
  const fz = -Math.cos(playerYaw);
  const dot = (dx * fx + dz * fz) / dist;
  if (dot < cosThreshold) return false;
  return hasLineOfSight(playerX, playerZ, targetX, targetZ, doors, floor);
}

/**
 * Steps rare corridor hallucination silhouettes:
 * - Spawns silently (zero sound) on an open corridor tile ahead of the player
 * - Persists even when illuminated by flashlight or corridor lamps
 * - Vanishes ONLY at point-blank proximity (<= 1.65m) so caller can run glitch dissolve + SFX
 */
export function stepHallucination(
  state: HallucinationState,
  player: Pick<PlayerState, 'x' | 'z' | 'yaw' | 'floor' | 'flashlightOn' | 'battery' | 'hidingLockerId' | 'inVent'>,
  stalker: Pick<StalkerState, 'x' | 'z' | 'floor'>,
  doors: readonly DoorEntity[],
  dt: number,
  rng: () => number = Math.random
): { justSpawned: boolean; justVanished: boolean } {
  const safeDt = Math.max(0, Math.min(0.1, dt));

  if (state.active) {
    state.lifeTimer -= safeDt;
    if (player.floor !== state.floor || state.lifeTimer <= 0 || player.hidingLockerId) {
      state.active = false;
      state.spawnTimer =
        HALLUCINATION_MIN_SPAWN_SEC +
        rng() * (HALLUCINATION_MAX_SPAWN_SEC - HALLUCINATION_MIN_SPAWN_SEC);
      return { justSpawned: false, justVanished: false };
    }

    // Face silently toward player
    state.yaw = Math.atan2(player.x - state.x, player.z - state.z);

    const dist = Math.hypot(player.x - state.x, player.z - state.z);
    if (dist <= HALLUCINATION_VANISH_DISTANCE) {
      state.active = false;
      state.spawnTimer =
        HALLUCINATION_MIN_SPAWN_SEC +
        rng() * (HALLUCINATION_MAX_SPAWN_SEC - HALLUCINATION_MIN_SPAWN_SEC);
      return { justSpawned: false, justVanished: true };
    }

    return { justSpawned: false, justVanished: false };
  }

  // Waiting to spawn silently
  if (player.hidingLockerId || player.inVent) {
    return { justSpawned: false, justVanished: false };
  }

  state.spawnTimer -= safeDt;
  if (state.spawnTimer > 0) {
    return { justSpawned: false, justVanished: false };
  }

  // Pick a clear open floor tile in front of player (6.4m .. 14.5m away) with clear corridor sightline
  const fx = -Math.sin(player.yaw);
  const fz = -Math.cos(player.yaw);
  const candidates: Array<{ gx: number; gz: number; x: number; z: number; score: number }> = [];

  for (let gz = 1; gz < MAP_HEIGHT - 1; gz++) {
    for (let gx = 1; gx < MAP_WIDTH - 1; gx++) {
      if (getTileKind(gx, gz) !== 'floor') continue;
      if (state.lastSpawnGx === gx && state.lastSpawnGz === gz) continue;
      const wp = gridToWorld(gx, gz);
      const dx = wp.x - player.x;
      const dz = wp.z - player.z;
      const dist = Math.hypot(dx, dz);
      if (dist < 6.4 || dist > 14.5) continue;

      const forwardDot = (dx * fx + dz * fz) / dist;
      if (forwardDot < 0.56) continue;

      if (stalker.floor === player.floor && Math.hypot(wp.x - stalker.x, wp.z - stalker.z) < 4.5) {
        continue;
      }

      if (!hasLineOfSight(player.x, player.z, wp.x, wp.z, doors, player.floor)) continue;

      candidates.push({ gx, gz, x: wp.x, z: wp.z, score: forwardDot });
    }
  }

  if (candidates.length === 0) {
    state.spawnTimer = 6.0;
    return { justSpawned: false, justVanished: false };
  }

  candidates.sort((a, b) => a.score - b.score);
  const pickIdx = Math.floor(rng() * Math.min(candidates.length, 4));
  const chosen = candidates[pickIdx];

  state.active = true;
  state.floor = player.floor;
  state.x = chosen.x;
  state.z = chosen.z;
  state.lastSpawnGx = chosen.gx;
  state.lastSpawnGz = chosen.gz;
  state.yaw = Math.atan2(player.x - chosen.x, player.z - chosen.z);
  state.lifeTimer = 10.5;
  return { justSpawned: true, justVanished: false };
}
