import {
  PATROL_WAYPOINTS,
  PLAYER_SPAWN_GRID,
  STAIRWELLS,
  STALKER_SPAWN_CANDIDATES,
  TILE_SIZE,
  computeDoorOpenDir,
  findGridPath,
  getAdjacentWalls,
  getFloorBaseY,
  getStairwellElevation,
  getTileKind,
  gridKey3D,
  gridToWorld,
  hasBodyClearancePath,
  hasLineOfSight,
  isTileWalkable,
  isVentBlockedByGrate,
  resolveCircleWallCollision,
  worldToGrid,
  type WorldObstacleContext,
} from './bunkerMap.ts';
import {
  FLOOR_COUNT,
  FLOOR_HEIGHT,
  type Difficulty,
  type DistractionDeviceEntity,
  type DoorEntity,
  type GridCoord,
  type PlayerState,
  type StalkerPhase,
  type StalkerStance,
  type StalkerState,
  type WorldPoint,
} from './types.ts';
import type { ChapterConfig } from './chapters.ts';

export interface DifficultyAIConfig {
  patrolSpeed: number;
  investigateSpeed: number;
  huntSpeed: number;
  searchSpeed: number;
  accelRate: number;
  decelRate: number;
  turnRate: number;
  reactionLatencySec: number;
  visionRangeDark: number;
  visionRangeLit: number;
  visionConeMult: number;
  hearingMultiplier: number;
  catchRadius: number;
  searchDurationSec: number;
  investigateDurationSec: number;
  lockerCheckIntervalSec: number;
  multiFloorFollowChance: number;
}

export const DIFFICULTY_AI_CONFIG: Record<Difficulty, DifficultyAIConfig> = {
  easy: {
    patrolSpeed: 2.05,
    investigateSpeed: 2.85,
    huntSpeed: 3.85,
    searchSpeed: 2.3,
    accelRate: 6.2,
    decelRate: 8.0,
    turnRate: 4.6,
    reactionLatencySec: 0.62,
    visionRangeDark: 5.0,
    visionRangeLit: 11.5,
    visionConeMult: 0.78,
    hearingMultiplier: 0.68,
    catchRadius: 1.08,
    searchDurationSec: 4.8,
    investigateDurationSec: 5.8,
    lockerCheckIntervalSec: 10.5,
    multiFloorFollowChance: 0.32,
  },
  normal: {
    patrolSpeed: 2.75,
    investigateSpeed: 3.9,
    huntSpeed: 5.05,
    searchSpeed: 3.15,
    accelRate: 10.5,
    decelRate: 12.0,
    turnRate: 7.2,
    reactionLatencySec: 0.26,
    visionRangeDark: 7.4,
    visionRangeLit: 16.5,
    visionConeMult: 1.0,
    hearingMultiplier: 1.1,
    catchRadius: 1.24,
    searchDurationSec: 8.0,
    investigateDurationSec: 10.0,
    lockerCheckIntervalSec: 4.8,
    multiFloorFollowChance: 0.68,
  },
  hard: {
    patrolSpeed: 3.02,
    investigateSpeed: 4.25,
    huntSpeed: 5.45,
    searchSpeed: 3.45,
    accelRate: 13.0,
    decelRate: 14.5,
    turnRate: 8.8,
    reactionLatencySec: 0.15,
    visionRangeDark: 8.4,
    visionRangeLit: 18.5,
    visionConeMult: 1.08,
    hearingMultiplier: 1.24,
    catchRadius: 1.29,
    searchDurationSec: 10.0,
    investigateDurationSec: 12.0,
    lockerCheckIntervalSec: 3.6,
    multiFloorFollowChance: 0.82,
  },
  nightmare: {
    patrolSpeed: 3.22,
    investigateSpeed: 4.55,
    huntSpeed: 5.82,
    searchSpeed: 3.72,
    accelRate: 16.0,
    decelRate: 17.5,
    turnRate: 10.4,
    reactionLatencySec: 0.08,
    visionRangeDark: 9.2,
    visionRangeLit: 20.5,
    visionConeMult: 1.16,
    hearingMultiplier: 1.36,
    catchRadius: 1.34,
    searchDurationSec: 12.5,
    investigateDurationSec: 14.5,
    lockerCheckIntervalSec: 2.8,
    multiFloorFollowChance: 0.94,
  },
};

export interface StalkerConfig {
  patrolSpeed: number;
  investigateSpeed: number;
  huntSpeed: number;
  searchSpeed: number;
  visionRangeDark: number;
  visionRangeLit: number;
  hearingMultiplier: number;
  catchRadius: number;
}

export function getStalkerConfig(
  difficulty: Difficulty,
  fusesInstalled: number,
  breakerPowered: boolean
): StalkerConfig {
  const ai = DIFFICULTY_AI_CONFIG[difficulty] ?? DIFFICULTY_AI_CONFIG.normal;
  const escalation = 1 + fusesInstalled * 0.055 + (breakerPowered ? 0.16 : 0);
  return {
    patrolSpeed: ai.patrolSpeed * escalation,
    investigateSpeed: ai.investigateSpeed * escalation,
    huntSpeed: ai.huntSpeed * escalation,
    searchSpeed: ai.searchSpeed * escalation,
    visionRangeDark: ai.visionRangeDark,
    visionRangeLit: ai.visionRangeLit,
    hearingMultiplier: ai.hearingMultiplier,
    catchRadius: ai.catchRadius,
  };
}

export function createInitialStalker(
  _maxFloor = FLOOR_COUNT - 1,
  rng: () => number = Math.random
): StalkerState {
  // Always spawn the monster on Floor 3 (floor === 2) in a valid obstacle-free tile
  const floor3Candidates = STALKER_SPAWN_CANDIDATES.filter((c) => (c.floor ?? 2) === 2);
  const pool = floor3Candidates.length > 0 ? floor3Candidates : [{ floor: 2, gx: 4, gz: 1 }];
  const chosen = pool[Math.min(pool.length - 1, Math.floor(rng() * pool.length))];
  const floor = 2;
  const spawn = gridToWorld(chosen.gx, chosen.gz);
  return {
    x: spawn.x,
    y: getFloorBaseY(floor),
    z: spawn.z,
    floor,
    yaw: 0,
    phase: 'patrol',
    stance: 'bipedal',
    stanceTimer: 6.0,
    wallNormal: null,
    climbProgress: 0,
    climbWallNormal: null,
    climbSide: 1,
    climbDropFast: false,
    path: [],
    pathIndex: 0,
    pathCooldown: 0,
    targetPos: null,
    targetFloor: floor,
    stateTimer: 0,
    telegraphTimer: 0,
    ambushTimer: 0,
    ambushCooldown: 9.0,
    ceilingWatchTimer: 0,
    ceilingWatchCooldown: 12.0,
    stumbleTimer: 0,
    stumbleCooldown: 20.0,
    justStumbled: false,
    walkCycle: 0,
    distanceToPlayer: 30,
    emInterference: 0,
    proximityCueCooldown: 0,
    justTriggeredProximityCue: false,
    justTriggeredAmbush: false,
    sawPlayerEnterLocker: false,
    justChangedPhase: null,
    justFootstep: false,
    ventFlushProgress: 0,
    justPoundedVent: false,
    ventPoundCooldown: 0,
    justTestedLocker: false,
    lockerCheckCooldown: 0,
    currentSpeed: 0,
    scanPauseTimer: 0,
    soundReactTimer: 0,
    soundReactYaw: 0,
    dropStage: 'none',
    dropTimer: 0,
    ventEntryBlend: 0,
    stuckTimer: 0,
    lastStuckPos: { x: spawn.x, z: spawn.z },
    stuckEscalationCount: 0,
    verticalVelocity: 0,
    turnVelocity: 0,
    lastSeenPos: null,
    lastSeenVel: null,
    lastSeenFloor: floor,
    lastSeenAge: 99,
    patrolHistory: [],
    searchWaypoints: [],
    searchIndex: 0,
    prevObservedPlayerPos: null,
    lastHeardKind: null,
  };
}

function smoothstep01(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / Math.max(0.0001, edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/**
 * Finds a real adjacent solid wall to scale between floor and ceiling.
 * Returns null in open halls so the Stalker never levitates mid-air.
 */
export function pickClimbWall(
  gx: number,
  gz: number,
  yaw: number
): { normal: WorldPoint; side: -1 | 1 } | null {
  const adjWalls = getAdjacentWalls(gx, gz);
  if (adjWalls.length === 0) return null;

  const rightX = -Math.cos(yaw);
  const rightZ = Math.sin(yaw);

  // Prefer a side wall aligned perpendicular to travel direction for natural climbing
  let bestWall = adjWalls[0];
  let bestSideScore = -1;
  let bestSide: -1 | 1 = 1;

  for (const n of adjWalls) {
    const dotRight = n.x * rightX + n.z * rightZ;
    const score = Math.abs(dotRight);
    if (score > bestSideScore) {
      bestSideScore = score;
      bestWall = n;
      // If wall normal points right (+dotRight), wall is on left side (-1); otherwise right side (+1)
      bestSide = dotRight >= 0 ? -1 : 1;
    }
  }

  return { normal: bestWall, side: bestSide };
}

export interface StalkerClimbKinematics {
  offsetX: number;
  offsetZ: number;
  localY: number;
  roll: number;
  pitch: number;
  wallBlend: number; // 0..1 peak while scaling vertical wall
  crawlBlend: number; // 0..1 quadruped limb blend during climb/ceiling
}

/**
 * Pure 3-stage kinematic curve for smooth Floor -> Wall -> Ceiling transition:
 *   0.00..0.28 : ease from floor onto adjacent wall base (no snapping)
 *   0.28..0.72 : steady vertical crawl up the wall surface
 *   0.72..1.00 : smooth corner arc from wall onto ceiling
 */
export function computeStalkerClimbKinematics(
  climbProgress: number,
  climbWallNormal: WorldPoint | null,
  climbSide: -1 | 1,
  wallHeight: number,
  tileSize: number,
  dropFast = false
): StalkerClimbKinematics {
  const p = Math.max(0, Math.min(1, climbProgress));
  const ceilingY = wallHeight - 0.52;

  if (p <= 0.0001) {
    return {
      offsetX: 0,
      offsetZ: 0,
      localY: 0,
      roll: 0,
      pitch: 0,
      wallBlend: 0,
      crawlBlend: 0,
    };
  }

  // Deliberate ceiling ambush drop: smooth gravity fall + cushioned posture curve
  if (dropFast) {
    // p = 1 at ceiling -> 0 on floor; gravity-accelerated height drop
    const fallFrac = 1 - p;
    const yFall = Math.max(0, ceilingY * (1 - fallFrac * fallFrac));
    const unroll = smoothstep01(0.08, 0.88, p);
    return {
      offsetX: 0,
      offsetZ: 0,
      localY: yFall,
      roll: climbSide * Math.PI * unroll,
      pitch: 0.34 * (1 - unroll),
      wallBlend: 0,
      crawlBlend: 1,
    };
  }

  const maxWallReach = tileSize * 0.33;
  const nx = climbWallNormal ? climbWallNormal.x : 0;
  const nz = climbWallNormal ? climbWallNormal.z : 0;

  // Phase 1 (0..0.28): reach onto adjacent wall base and rotate hips onto vertical plane
  const p1 = smoothstep01(0.0, 0.28, p);
  // Phase 2 (0.28..0.72): climb steadily up vertical wall
  const p2 = smoothstep01(0.28, 0.72, p);
  // Phase 3 (0.72..1.00): smoothly arch over corner onto ceiling
  const p3 = smoothstep01(0.72, 1.0, p);

  const wallReach = maxWallReach * p1 * (1 - p3);
  const localY = 0.58 * p1 + (ceilingY - 0.66) * p2 + 0.08 * p3;
  const roll = climbSide * (Math.PI * 0.5 * p1 + Math.PI * 0.5 * p3);
  const pitch = -0.34 * p1 * (1 - p3);
  const wallBlend = p1 * (1 - p3);
  const crawlBlend = smoothstep01(0.0, 0.16, p);

  return {
    offsetX: -nx * wallReach,
    offsetZ: -nz * wallReach,
    localY,
    roll,
    pitch,
    wallBlend,
    crawlBlend,
  };
}

export interface CalmHeadAngles {
  pitch: number;
  yaw: number;
  roll: number;
}

/**
 * Keeps the skeletal monster's head predominantly calm and steady,
 * triggering only rare, slow, unsettling head tilts/glances (zero rapid twitching).
 */
export function computeCalmHeadAngles(
  timeSec: number,
  hunting: boolean,
  isAmbush: boolean,
  isCeilingWatch: boolean
): CalmHeadAngles {
  const period = isAmbush ? 8.2 : isCeilingWatch ? 7.4 : hunting ? 6.4 : 7.6;
  const activeDur = 1.25;
  const cycleIndex = Math.floor(Math.max(0, timeSec) / period);
  const localT = ((timeSec % period) + period) % period;

  // Gentle breathing micro-sway barely perceptible when calm
  const restPitch = isCeilingWatch ? 0.52 : isAmbush ? 0.08 : hunting ? -0.06 : -0.03;
  const restYaw = Math.sin(timeSec * 0.32) * 0.018;
  const restRoll = Math.sin(timeSec * 0.24) * 0.015;

  if (localT >= activeDur) {
    return { pitch: restPitch, yaw: restYaw, roll: restRoll };
  }

  // Smooth bell envelope (0 -> 1 -> 0) for rare deliberate head cock
  const u = localT / activeDur;
  const pulse = Math.sin(Math.PI * u);
  const smoothPulse = pulse * pulse;
  const dir = cycleIndex % 2 === 0 ? 1 : -1;

  if (isCeilingWatch) {
    return {
      pitch: restPitch + smoothPulse * 0.06,
      yaw: restYaw + dir * smoothPulse * 0.11,
      roll: restRoll + dir * smoothPulse * 0.14,
    };
  }

  if (isAmbush) {
    return {
      pitch: restPitch + smoothPulse * 0.04,
      yaw: restYaw + dir * smoothPulse * 0.08,
      roll: restRoll + dir * smoothPulse * 0.12,
    };
  }

  return {
    pitch: restPitch + smoothPulse * (hunting ? -0.04 : 0.03),
    yaw: restYaw + dir * smoothPulse * (hunting ? 0.06 : 0.085),
    roll: restRoll + dir * smoothPulse * (hunting ? 0.12 : 0.16),
  };
}

export interface SoundStimulus {
  x: number;
  z: number;
  floor?: number;
  radius: number;
  priority?: 'normal' | 'alarm' | 'distraction';
}

/**
 * Pure update for active environmental distractions (TVs & Radios):
 * - Counts down broadcast timers and emits periodic loud 'distraction' pulses to lure the Stalker
 * - When the Stalker arrives within 2.7m on the same floor, it smashes/silences the device!
 */
export function stepDistractions(
  distractions: DistractionDeviceEntity[],
  stalker: StalkerState,
  dt: number
): { emittedStimuli: SoundStimulus[]; silencedDevices: DistractionDeviceEntity[] } {
  const emittedStimuli: SoundStimulus[] = [];
  const silencedDevices: DistractionDeviceEntity[] = [];

  for (const dev of distractions) {
    if (!dev.active || dev.broken) continue;

    dev.activeTimer = Math.max(0, dev.activeTimer - dt);
    dev.pulseCooldown = Math.max(0, dev.pulseCooldown - dt);

    // Stalker reached the noisy TV or Radio and smashes/silences it!
    const sameFloor = stalker.floor === dev.floor;
    const dist = Math.hypot(stalker.x - dev.x, stalker.z - dev.z);
    if (sameFloor && dist <= 2.75) {
      dev.active = false;
      dev.activeTimer = 0;
      dev.broken = true;
      silencedDevices.push(dev);
      continue;
    }

    if (dev.activeTimer <= 0) {
      dev.active = false;
      continue;
    }

    if (dev.pulseCooldown <= 0) {
      dev.pulseCooldown = 2.1;
      emittedStimuli.push({
        x: dev.x,
        z: dev.z,
        floor: dev.floor,
        radius: dev.noiseRadius,
        priority: 'distraction',
      });
    }
  }

  return { emittedStimuli, silencedDevices };
}

export interface StalkerStepResult {
  caught: boolean;
  caughtInVent?: boolean;
  openedDoorId: string | null;
}

export interface StalkerStepOptions {
  chapterConfig?: ChapterConfig;
  elapsedSec?: number;
  obstacles?: WorldObstacleContext;
}

function normalizeAngle(a: number): number {
  let r = a;
  while (r > Math.PI) r -= Math.PI * 2;
  while (r < -Math.PI) r += Math.PI * 2;
  return r;
}

/**
 * Finds the nearest corridor/room floor tile adjacent to a vent duct so the Stalker can
 * stalk, pound the grate, or ambush the exit instead of freezing helplessly.
 */
function findNearestFloorNearVent(gx: number, gz: number): GridCoord | null {
  let best: GridCoord | null = null;
  let bestDist = Infinity;
  for (let dz = -3; dz <= 3; dz++) {
    for (let dx = -3; dx <= 3; dx++) {
      const nx = gx + dx;
      const nz = gz + dz;
      const k = getTileKind(nx, nz);
      if (k === 'floor' || k === 'door') {
        const d = Math.abs(dx) + Math.abs(dz);
        if (d < bestDist) {
          bestDist = d;
          best = { gx: nx, gz: nz };
        }
      }
    }
  }
  return best;
}

function pickNextPatrolGoal(
  stalker: StalkerState,
  player: PlayerState,
  rng: () => number,
  maxFloor = FLOOR_COUNT - 1,
  minDistFromPlayer = 0,
  followPlayerFloorChance = 0.65
): GridCoord {
  const sGrid = worldToGrid(stalker.x, stalker.z);
  const clampedMaxFloor = Math.max(0, Math.min(FLOOR_COUNT - 1, maxFloor));
  const activeFloorCount = clampedMaxFloor + 1;

  // Smart hunter prefers patrolling the player's current floor based on difficulty pressure
  let targetFloor = Math.min(clampedMaxFloor, player.floor);
  if (activeFloorCount > 1 && rng() > followPlayerFloorChance) {
    targetFloor = Math.floor(rng() * activeFloorCount);
  }

  const candidates = PATROL_WAYPOINTS.filter((wp) => {
    if (targetFloor === stalker.floor && Math.abs(wp.gx - sGrid.gx) + Math.abs(wp.gz - sGrid.gz) <= 3) {
      return false;
    }
    if (minDistFromPlayer > 0 && targetFloor === player.floor) {
      const w = gridToWorld(wp.gx, wp.gz);
      if (Math.hypot(w.x - player.x, w.z - player.z) < minDistFromPlayer) return false;
    }
    return true;
  });
  if (candidates.length === 0) return { floor: targetFloor, ...PATROL_WAYPOINTS[0] };

  const history = stalker.patrolHistory ?? (stalker.patrolHistory = []);
  const scored = candidates.map((wp) => {
    const w = gridToWorld(wp.gx, wp.gz);
    const distToPlayer = Math.hypot(w.x - player.x, w.z - player.z);
    // Smartly favors intercepting corridors ~12m ahead of the player
    const idealDelta = Math.abs(distToPlayer - 12);
    const key = `${targetFloor}:${wp.gx},${wp.gz}`;
    const recentPenalty = history.includes(key) ? 0.16 : 1.0;
    const weight = (Math.max(0.22, 1.7 - idealDelta * 0.06) + rng() * 1.1) * recentPenalty;
    return { wp, weight };
  });
  scored.sort((a, b) => b.weight - a.weight);
  const topCount = Math.min(3, scored.length);
  const chosen = scored[Math.floor(rng() * topCount)].wp;
  const chosenKey = `${targetFloor}:${chosen.gx},${chosen.gz}`;
  history.push(chosenKey);
  if (history.length > 6) history.shift();
  return { floor: targetFloor, gx: chosen.gx, gz: chosen.gz };
}

function buildSearchWaypoints(
  centerX: number,
  centerZ: number,
  floor: number,
  vel: WorldPoint | null,
  doors: DoorEntity[]
): GridCoord[] {
  const base = worldToGrid(centerX, centerZ);
  const out: GridCoord[] = [];
  const seen = new Set<string>();

  const tryPush = (gx: number, gz: number) => {
    const k = `${floor}:${gx},${gz}`;
    if (seen.has(k)) return;
    if (!isTileWalkable(gx, gz, doors, true, floor, false)) return;
    seen.add(k);
    out.push({ floor, gx, gz });
  };

  // First sweep along predicted movement direction if velocity exists
  if (vel && Math.hypot(vel.x, vel.z) > 0.35) {
    const speed = Math.hypot(vel.x, vel.z);
    const stepX = Math.round((vel.x / speed) * 2);
    const stepZ = Math.round((vel.z / speed) * 2);
    tryPush(base.gx + stepX, base.gz + stepZ);
    tryPush(base.gx + Math.sign(vel.x), base.gz + Math.sign(vel.z));
  }

  // Sweep nearby corridor junctions / room alcoves
  const offsets: readonly [number, number][] = [
    [2, 0],
    [-2, 0],
    [0, 2],
    [0, -2],
    [1, 1],
    [-1, -1],
    [1, -1],
    [-1, 1],
  ];
  for (const [dx, dz] of offsets) {
    if (out.length >= 4) break;
    tryPush(base.gx + dx, base.gz + dz);
  }
  if (out.length === 0) {
    tryPush(base.gx, base.gz);
  }
  return out.slice(0, 4);
}

const SCRATCH_COLLISION_OBSTACLES: WorldObstacleContext = {
  crates: undefined,
  fuses: undefined,
  codeSafe: undefined,
  lockers: undefined,
  notes: undefined,
  distractions: undefined,
  ignoreLockerId: undefined,
  entityY: 0,
};

function syncCollisionObstacles(obstacles: WorldObstacleContext | undefined, entityY: number): WorldObstacleContext {
  SCRATCH_COLLISION_OBSTACLES.crates = obstacles?.crates;
  SCRATCH_COLLISION_OBSTACLES.fuses = obstacles?.fuses;
  SCRATCH_COLLISION_OBSTACLES.codeSafe = obstacles?.codeSafe;
  SCRATCH_COLLISION_OBSTACLES.lockers = obstacles?.lockers;
  SCRATCH_COLLISION_OBSTACLES.notes = obstacles?.notes;
  SCRATCH_COLLISION_OBSTACLES.distractions = obstacles?.distractions;
  SCRATCH_COLLISION_OBSTACLES.ignoreLockerId = obstacles?.ignoreLockerId;
  SCRATCH_COLLISION_OBSTACLES.entityY = entityY;
  return SCRATCH_COLLISION_OBSTACLES;
}

function setPhase(stalker: StalkerState, next: StalkerPhase, telegraphSec = 0): void {
  if (stalker.phase !== next) {
    stalker.phase = next;
    stalker.justChangedPhase = next;
    if (telegraphSec > 0) {
      stalker.telegraphTimer = Math.max(stalker.telegraphTimer, telegraphSec);
    }
  }
}

function getVentCenterlineAxis(gx: number, gz: number): 'ns' | 'ew' | null {
  if (getTileKind(gx, gz) !== 'vent') return null;
  if (getTileKind(gx - 1, gz) === 'wall' && getTileKind(gx + 1, gz) === 'wall') {
    return 'ns';
  }
  return 'ew';
}

function stepBlockedTiles(stalker: StalkerState, dt: number): void {
  const map = stalker.blockedTiles;
  if (!map) return;
  for (const k of Object.keys(map)) {
    const next = map[k] - dt;
    if (next <= 0) {
      delete map[k];
    } else {
      map[k] = next;
    }
  }
}

function getBlockedTileSet(stalker: StalkerState): Set<string> | undefined {
  const map = stalker.blockedTiles;
  if (!map) return undefined;
  const keys = Object.keys(map);
  if (keys.length === 0) return undefined;
  return new Set(keys);
}

/**
 * Selects a legal crawling/limping locomotion stance based on local corridor walls & AI phase.
 */
export function chooseStalkerStance(
  stalker: StalkerState,
  rng: () => number,
  suppressWallClimb = false
): { stance: StalkerStance; wallNormal: WorldPoint | null } {
  const g = worldToGrid(stalker.x, stalker.z);
  const kind = getTileKind(g.gx, g.gz);
  if (kind === 'vent') {
    return { stance: 'crawl_floor', wallNormal: null };
  }
  if (kind === 'door') {
    return { stance: 'bipedal', wallNormal: null };
  }

  // On stairs, keep bipedal or low floor crawl
  const stairCheck = getStairwellElevation(stalker.x, stalker.z, stalker.floor);
  if (stairCheck.onStairs) {
    return { stance: 'bipedal', wallNormal: null };
  }

  if (suppressWallClimb) {
    return { stance: 'crawl_floor', wallNormal: null };
  }

  const adjWalls = getAdjacentWalls(g.gx, g.gz);
  const rightX = -Math.cos(stalker.yaw);
  const rightZ = Math.sin(stalker.yaw);

  let leftWallNormal: WorldPoint | null = null;
  let rightWallNormal: WorldPoint | null = null;

  for (const n of adjWalls) {
    const dotRight = n.x * rightX + n.z * rightZ;
    if (dotRight > 0.65) leftWallNormal = n;
    else if (dotRight < -0.65) rightWallNormal = n;
  }

  const climbWall = pickClimbWall(g.gx, g.gz, stalker.yaw);
  const canUseCeiling = climbWall !== null || stalker.climbProgress > 0.72;
  const roll = rng();

  if (stalker.phase === 'hunt') {
    // Primary signature uneven limping bipedal pursuit; unsettling ceiling rush or wall-crawl when corridor geometry allows
    if (roll < 0.68) return { stance: 'bipedal', wallNormal: null };
    if (roll < 0.87 && canUseCeiling) {
      if (climbWall && stalker.climbProgress < 0.25) {
        stalker.climbWallNormal = climbWall.normal;
        stalker.climbSide = climbWall.side;
      }
      return { stance: 'crawl_ceiling', wallNormal: null };
    }
    if (roll < 0.94 && leftWallNormal) return { stance: 'crawl_wall_left', wallNormal: leftWallNormal };
    if (roll < 0.98 && rightWallNormal) return { stance: 'crawl_wall_right', wallNormal: rightWallNormal };
    return { stance: 'bipedal', wallNormal: null };
  }

  // Patrol / Investigate / Search: eerie limping bipedal walk + occasional ceiling creeping along walls
  if (roll < 0.70) return { stance: 'bipedal', wallNormal: null };
  if (roll < 0.89 && canUseCeiling) {
    if (climbWall && stalker.climbProgress < 0.25) {
      stalker.climbWallNormal = climbWall.normal;
      stalker.climbSide = climbWall.side;
    }
    return { stance: 'crawl_ceiling', wallNormal: null };
  }
  if (roll < 0.95 && leftWallNormal) return { stance: 'crawl_wall_left', wallNormal: leftWallNormal };
  if (rightWallNormal) return { stance: 'crawl_wall_right', wallNormal: rightWallNormal };
  return { stance: 'bipedal', wallNormal: null };
}

/**
 * Validates that current wall/ceiling stance remains physically grounded against geometry.
 */
function validateActiveStance(stalker: StalkerState, forceFloorVent = false): void {
  const g = worldToGrid(stalker.x, stalker.z);
  const kind = getTileKind(g.gx, g.gz);
  const onStairs = getStairwellElevation(stalker.x, stalker.z, stalker.floor).onStairs;

  if (kind === 'vent' || forceFloorVent) {
    stalker.stance = 'crawl_floor';
    stalker.wallNormal = null;
    stalker.climbProgress = 0;
    stalker.climbWallNormal = null;
    stalker.dropStage = 'none';
    stalker.dropTimer = 0;
    stalker.climbDropFast = false;
    return;
  }

  if (kind === 'door' || onStairs) {
    if (
      stalker.stance === 'crawl_ceiling' ||
      stalker.stance === 'crawl_wall_left' ||
      stalker.stance === 'crawl_wall_right' ||
      stalker.stance === 'crawl_floor' ||
      stalker.climbProgress > 0.001 ||
      (stalker.dropStage ?? 'none') !== 'none'
    ) {
      stalker.stance = 'bipedal';
      stalker.wallNormal = null;
      stalker.climbProgress = 0;
      stalker.climbWallNormal = null;
      stalker.dropStage = 'none';
      stalker.dropTimer = 0;
      stalker.climbDropFast = false;
    }
    return;
  }

  if (stalker.stance === 'crawl_wall_left' || stalker.stance === 'crawl_wall_right') {
    const adjWalls = getAdjacentWalls(g.gx, g.gz);
    const stillHasWall =
      stalker.wallNormal !== null &&
      adjWalls.some((w) => w.x === stalker.wallNormal!.x && w.z === stalker.wallNormal!.z);
    if (!stillHasWall) {
      stalker.stance = 'crawl_floor';
      stalker.wallNormal = null;
    }
  }
}

/**
 * Smoothly advances floor <-> wall <-> ceiling climbProgress AND physically grounded
 * gravity drop-landing sequence (`prepare` -> `release` -> `fall` -> `land` -> `hold` -> `recover`)
 * without sudden teleporting or snaps.
 */
export function stepCeilingClimbProgress(stalker: StalkerState, dt: number): void {
  const wantsCeiling = stalker.stance === 'crawl_ceiling' || stalker.phase === 'ceiling_watch';
  const g = worldToGrid(stalker.x, stalker.z);

  if (wantsCeiling) {
    stalker.climbDropFast = false;
    stalker.dropStage = 'none';
    stalker.dropTimer = 0;
    stalker.verticalVelocity = 0;
    if (stalker.climbProgress < 1) {
      if (!stalker.climbWallNormal || stalker.climbProgress < 0.08) {
        const picked = pickClimbWall(g.gx, g.gz, stalker.yaw);
        if (picked) {
          stalker.climbWallNormal = picked.normal;
          stalker.climbSide = picked.side;
        } else if (stalker.climbProgress < 0.08) {
          stalker.stance = 'bipedal';
          stalker.climbProgress = 0;
          return;
        }
      }
      // Crisp weighty 1.28s floor -> wall -> ceiling climb synced to limb cycle
      stalker.climbProgress = Math.min(1, stalker.climbProgress + dt / 1.28);
      stalker.walkCycle += dt * 5.8;
    }
    return;
  }

  // Active multi-stage Gravity Drop & Landing sequence (from ceiling_watch ambush OR sudden drop)
  const activeStage = stalker.dropStage ?? 'none';
  if (stalker.climbDropFast || activeStage !== 'none') {
    if (activeStage === 'none') {
      stalker.dropStage = 'prepare';
      stalker.dropTimer = 0;
      stalker.verticalVelocity = 0;
    } else {
      stalker.dropTimer = (stalker.dropTimer ?? 0) + dt;
    }

    const t = stalker.dropTimer ?? 0;
    const st = stalker.dropStage ?? 'prepare';

    if (st === 'prepare') {
      if (t >= 0.16) {
        stalker.dropStage = 'release';
        stalker.dropTimer = 0;
      }
    } else if (st === 'release') {
      stalker.climbProgress = Math.max(0.88, 1 - (t / 0.1) * 0.12);
      if (t >= 0.1) {
        stalker.dropStage = 'fall';
        stalker.dropTimer = 0;
        stalker.verticalVelocity = 2.1; // initial downward push-off velocity (m/s)
      }
    } else if (st === 'fall') {
      // Real gravitational integration (g = 17.5 m/s^2 across ~2.88m vertical drop distance)
      const dropSpanMeters = 2.88;
      const gAccel = 17.5;
      const nextVel = (stalker.verticalVelocity ?? 2.1) + gAccel * dt;
      stalker.verticalVelocity = nextVel;
      stalker.climbProgress = Math.max(0, stalker.climbProgress - (nextVel * dt) / dropSpanMeters);
      if (stalker.climbProgress <= 0.001) {
        stalker.climbProgress = 0;
        stalker.verticalVelocity = 0;
        stalker.dropStage = 'land';
        stalker.dropTimer = 0;
        stalker.justFootstep = true; // trigger heavy floor-slap landing sound!
      }
    } else if (st === 'land') {
      stalker.climbProgress = 0;
      if (t >= 0.22) {
        stalker.dropStage = 'hold';
        stalker.dropTimer = 0;
      }
    } else if (st === 'hold') {
      stalker.climbProgress = 0;
      if (t >= 0.22) {
        stalker.dropStage = 'recover';
        stalker.dropTimer = 0;
      }
    } else if (st === 'recover') {
      stalker.climbProgress = 0;
      if (t >= 0.22) {
        stalker.dropStage = 'none';
        stalker.dropTimer = 0;
        stalker.climbDropFast = false;
      }
    }
    return;
  }

  stalker.verticalVelocity = 0;
  if (stalker.climbProgress > 0) {
    // Crisp wall-guided descent from ceiling -> wall -> floor (1.05s)
    if (!stalker.climbWallNormal || stalker.climbProgress > 0.92) {
      const picked = pickClimbWall(g.gx, g.gz, stalker.yaw);
      if (picked) {
        stalker.climbWallNormal = picked.normal;
        stalker.climbSide = picked.side;
      }
    }
    stalker.climbProgress = Math.max(0, stalker.climbProgress - dt / 1.05);
    stalker.walkCycle += dt * 5.2;
  }
}

/**
 * Checks whether the player is looking roughly toward the stalker (used to trigger Ceiling Watch drop!).
 */
function isPlayerLookingAtStalker(player: PlayerState, stalker: StalkerState): boolean {
  const dx = stalker.x - player.x;
  const dz = stalker.z - player.z;
  const dist = Math.hypot(dx, dz);
  if (dist < 0.2 || dist > 14) return false;
  const fwdX = -Math.sin(player.yaw);
  const fwdZ = -Math.cos(player.yaw);
  const dot = (dx * fwdX + dz * fwdZ) / dist;
  return dot > 0.72 && player.pitch > 0.14;
}

/**
 * Smart multi-floor Stalker AI with:
 * - 3-floor stairwell navigation
 * - Corner Ambush ('ambush'): silently waits just around corners & lunges out unexpectedly
 * - Ceiling Watch ('ceiling_watch'): clings silently upside-down to ceiling staring at player before dropping
 * - Pronounced crippled-leg limping gait
 */
export function stepStalkerAI(
  stalker: StalkerState,
  player: PlayerState,
  doors: DoorEntity[],
  difficulty: Difficulty,
  dt: number,
  soundStimuli: readonly SoundStimulus[],
  rng: () => number = Math.random,
  options: StalkerStepOptions = {}
): StalkerStepResult {
  stalker.justChangedPhase = null;
  stalker.justFootstep = false;
  stalker.justTriggeredProximityCue = false;
  stalker.justTriggeredAmbush = false;
  stalker.justStumbled = false;
  stalker.justPoundedVent = false;
  stalker.justTestedLocker = false;

  if (stalker.ambushCooldown > 0) stalker.ambushCooldown = Math.max(0, stalker.ambushCooldown - dt);
  if (stalker.ceilingWatchCooldown > 0) {
    stalker.ceilingWatchCooldown = Math.max(0, stalker.ceilingWatchCooldown - dt);
  }
  if (stalker.stumbleCooldown > 0) {
    stalker.stumbleCooldown = Math.max(0, stalker.stumbleCooldown - dt);
  }
  if ((stalker.pathCooldown ?? 0) > 0) {
    stalker.pathCooldown = Math.max(0, (stalker.pathCooldown ?? 0) - dt);
  }
  if (stalker.ventPoundCooldown > 0) {
    stalker.ventPoundCooldown = Math.max(0, stalker.ventPoundCooldown - dt);
  }
  if (stalker.lockerCheckCooldown > 0) {
    stalker.lockerCheckCooldown = Math.max(0, stalker.lockerCheckCooldown - dt);
  }
  if ((stalker.scanPauseTimer ?? 0) > 0) {
    stalker.scanPauseTimer = Math.max(0, (stalker.scanPauseTimer ?? 0) - dt);
  }
  if ((stalker.soundReactTimer ?? 0) > 0) {
    stalker.soundReactTimer = Math.max(0, (stalker.soundReactTimer ?? 0) - dt);
  }
  stepBlockedTiles(stalker, dt);

  const chapterCfg = options.chapterConfig;
  const elapsedSec = options.elapsedSec ?? 999;

  // Night 1 ~15-second grace dormancy: monster stays still on initial patrol floor until 15s has passed
  if (chapterCfg?.id === 1 && elapsedSec < 15.0) {
    stalker.currentSpeed = 0;
    stalker.phase = 'patrol';
    stalker.stance = 'bipedal';
    stalker.emInterference = 0;
    stalker.ventEntryBlend = Math.max(0, (stalker.ventEntryBlend ?? 0) - dt);
    return { caught: false, caughtInVent: false, openedDoorId: null };
  }

  const inGracePeriod = Boolean(chapterCfg && elapsedSec < chapterCfg.gracePeriodSec);
  const maxFloor = chapterCfg ? chapterCfg.maxFloor : FLOOR_COUNT - 1;
  const speedMult = chapterCfg ? chapterCfg.stalkerSpeedMult : 1.0;
  const allowCeilingAmbush = chapterCfg ? chapterCfg.allowCeilingAmbush : true;
  const ventFlushRate = chapterCfg ? chapterCfg.ventFlushRate : 0.21;

  const aiDifficulty = DIFFICULTY_AI_CONFIG[difficulty] ?? DIFFICULTY_AI_CONFIG.normal;
  const baseCfg = getStalkerConfig(difficulty, player.fusesInstalled, player.breakerPowered);
  const cfg: StalkerConfig = {
    patrolSpeed: baseCfg.patrolSpeed * speedMult,
    investigateSpeed: baseCfg.investigateSpeed * speedMult,
    huntSpeed: baseCfg.huntSpeed * speedMult,
    searchSpeed: baseCfg.searchSpeed * speedMult,
    visionRangeDark: chapterCfg?.stalkerMode === 'intro' ? baseCfg.visionRangeDark * 0.78 : baseCfg.visionRangeDark,
    visionRangeLit: chapterCfg?.stalkerMode === 'intro' ? baseCfg.visionRangeLit * 0.8 : baseCfg.visionRangeLit,
    hearingMultiplier: chapterCfg?.stalkerMode === 'intro' ? baseCfg.hearingMultiplier * 0.8 : baseCfg.hearingMultiplier,
    catchRadius: baseCfg.catchRadius,
  };

  const dx = player.x - stalker.x;
  const dy = player.y - stalker.y;
  const dz = player.z - stalker.z;
  const horizDist = Math.hypot(dx, dz);
  const dist3D = Math.hypot(dx, dy * 1.45, dz);
  const sameFloor = stalker.floor === player.floor;
  stalker.distanceToPlayer = dist3D;

  // Proximity tension dread cue trigger
  if (stalker.proximityCueCooldown > 0) {
    stalker.proximityCueCooldown = Math.max(0, stalker.proximityCueCooldown - dt);
  }
  if (sameFloor && horizDist <= 11.5 && stalker.proximityCueCooldown <= 0) {
    stalker.justTriggeredProximityCue = true;
    stalker.proximityCueCooldown = 11.5;
  }

  // Electromagnetic / tension interference scales smoothly on same floor (muffled across floors)
  const effectiveDist = sameFloor ? horizDist : dist3D + 5.5;
  const rawEm = Math.max(0, Math.min(1, (17.5 - effectiveDist) / 16.0));
  const phaseBoost =
    stalker.phase === 'hunt'
      ? 0.28
      : stalker.phase === 'ambush' || stalker.phase === 'ceiling_watch'
        ? 0.14
        : stalker.phase === 'investigate'
          ? 0.08
          : 0;
  stalker.emInterference = Math.min(1, rawEm * rawEm * 0.85 + rawEm * 0.25 + phaseBoost * rawEm);

  // Adaptive Locker Check: if player gasps from low breath while stalker is close, stalker hears them inside!
  if (
    player.hidingLockerId !== null &&
    !stalker.sawPlayerEnterLocker &&
    sameFloor &&
    horizDist < 6.4
  ) {
    if (player.breathRemaining < 4.2) {
      stalker.sawPlayerEnterLocker = true;
      setPhase(stalker, 'hunt', aiDifficulty.reactionLatencySec * 0.6);
      stalker.targetPos = { x: player.x, z: player.z };
      stalker.targetFloor = player.floor;
      stalker.stateTimer = 6.5;
    } else if (
      horizDist < 4.6 &&
      (stalker.phase === 'investigate' || stalker.phase === 'search' || stalker.phase === 'hunt') &&
      stalker.lockerCheckCooldown <= 0
    ) {
      // Stalker scrapes/sniffs nearby steel locker doors — raises psychological tension without unfairly instakilling!
      stalker.justTestedLocker = true;
      stalker.lockerCheckCooldown = aiDifficulty.lockerCheckIntervalSec;
    }
  }

  // Visual detection (strictly blocked by ALL walls, wall corners, closed doors, and lockers!)
  const playerHiddenSafely =
    inGracePeriod || (player.hidingLockerId !== null && !stalker.sawPlayerEnterLocker);
  const maxVision = player.flashlightOn
    ? cfg.visionRangeLit
    : player.isCrouching
      ? cfg.visionRangeDark * 0.61
      : cfg.visionRangeDark;

  const hasLOS =
    sameFloor &&
    !playerHiddenSafely &&
    horizDist <= maxVision &&
    hasLineOfSight(stalker.x, stalker.z, player.x, player.z, doors, stalker.floor);

  const angleToPlayer = Math.atan2(dx, dz);
  const angleDiff = Math.abs(normalizeAngle(angleToPlayer - stalker.yaw));
  const baseVisionCone = player.flashlightOn
    ? Math.PI * 0.68
    : player.isCrouching
      ? Math.PI * 0.34
      : Math.PI * 0.45;
  const visionCone = Math.min(Math.PI * 0.92, baseVisionCone * aiDifficulty.visionConeMult);
  const closeDarkSense = !player.isCrouching && horizDist < 2.6;
  const canSeePlayer =
    hasLOS &&
    (angleDiff <= visionCone ||
      closeDarkSense ||
      stalker.phase === 'hunt' ||
      stalker.phase === 'ceiling_watch' ||
      stalker.phase === 'ambush');

  if (player.hidingLockerId === null) {
    stalker.sawPlayerEnterLocker = false;
  }

  // Expiring visual memory (strictly observed while canSeePlayer is true; zero X-ray tracking)
  stalker.lastSeenAge = (stalker.lastSeenAge ?? 99) + dt;
  if (canSeePlayer) {
    if (stalker.prevObservedPlayerPos && dt > 0.002 && stalker.lastSeenFloor === player.floor) {
      const rawVx = Math.max(-6.5, Math.min(6.5, (player.x - stalker.prevObservedPlayerPos.x) / dt));
      const rawVz = Math.max(-6.5, Math.min(6.5, (player.z - stalker.prevObservedPlayerPos.z) / dt));
      const prevV = stalker.lastSeenVel;
      stalker.lastSeenVel = prevV
        ? { x: prevV.x * 0.55 + rawVx * 0.45, z: prevV.z * 0.55 + rawVz * 0.45 }
        : { x: rawVx, z: rawVz };
    } else if (!stalker.lastSeenVel) {
      stalker.lastSeenVel = { x: 0, z: 0 };
    }
    stalker.prevObservedPlayerPos = { x: player.x, z: player.z };
    stalker.lastSeenPos = { x: player.x, z: player.z };
    stalker.lastSeenFloor = player.floor;
    stalker.lastSeenAge = 0;
  } else {
    stalker.prevObservedPlayerPos = null;
  }

  // ---- FAIR VENT STALKING & FLUSHING (NO X-ray sensing through walls!) ----
  // Monster only knows the player is inside a vent if it genuinely saw them, was actively hunting nearby, or heard vent noise!
  let ventStalkGoal: GridCoord | null = null;
  const ventGrates = options.obstacles?.ventGrates;
  if (player.inVent && !inGracePeriod) {
    const pGrid = worldToGrid(player.x, player.z);
    const playerVentSealed = isVentBlockedByGrate(player.floor, pGrid.gx, pGrid.gz, ventGrates);
    const heardVentNoise =
      player.noiseRadius > 1.8 && horizDist <= player.noiseRadius * cfg.hearingMultiplier;
    const stalkerAwareOfVent =
      sameFloor &&
      !playerVentSealed &&
      (hasLOS ||
        heardVentNoise ||
        (stalker.phase === 'hunt' && horizDist <= 9.0) ||
        (stalker.phase === 'investigate' && horizDist <= 5.5 && hasLineOfSight(stalker.x, stalker.z, player.x, player.z, doors, stalker.floor)));

    if (stalkerAwareOfVent) {
      ventStalkGoal = { floor: player.floor, gx: pGrid.gx, gz: pGrid.gz };
      if (stalker.phase === 'patrol') {
        setPhase(stalker, 'investigate', 0.2);
        stalker.stateTimer = 10.0;
      }
      stalker.targetPos = { x: player.x, z: player.z };
      stalker.targetFloor = player.floor;
    }

    // When the stalker reaches the vent duct vicinity, it pounds the grate & reaches inside to flush the player out!
    if (sameFloor && horizDist <= 5.4 && stalkerAwareOfVent) {
      const closeBoost = horizDist <= 3.1 ? 1.45 : 1.0;
      const stationaryBoost = player.noiseLevel < 0.08 ? 1.25 : 0.85;
      stalker.ventFlushProgress = Math.min(
        1,
        stalker.ventFlushProgress + ventFlushRate * closeBoost * stationaryBoost * dt
      );
      if (stalker.ventPoundCooldown <= 0) {
        stalker.justPoundedVent = true;
        stalker.ventPoundCooldown = horizDist <= 3.4 ? 1.35 : 2.1;
      }
    } else if (sameFloor && horizDist <= 8.5 && stalkerAwareOfVent) {
      stalker.ventFlushProgress = Math.min(1, stalker.ventFlushProgress + ventFlushRate * 0.35 * dt);
    } else {
      stalker.ventFlushProgress = Math.max(0, stalker.ventFlushProgress - 0.28 * dt);
    }

    if (stalker.ventFlushProgress >= 1.0 && sameFloor && horizDist <= 5.6 && !playerVentSealed) {
      return { caught: true, caughtInVent: true, openedDoorId: null };
    }
  } else {
    stalker.ventFlushProgress = Math.max(0, stalker.ventFlushProgress - 0.42 * dt);
  }

  // Differentiated sound stimulus evaluation (alarm > distraction > breaker > door > sprint > step)
  let heardPoint: { x: number; z: number; floor: number } | null = null;
  let heardAlarm = false;
  let heardDistraction = false;
  let bestNoiseScore = -1;
  let bestNoiseDist = Infinity;
  let heardKind: StalkerState['lastHeardKind'] = null;

  if (!inGracePeriod) {
    const effectivePlayerNoiseRadius = player.noiseRadius * cfg.hearingMultiplier;
    if (effectivePlayerNoiseRadius > 0.5 && dist3D <= effectivePlayerNoiseRadius) {
      bestNoiseScore = player.isSprinting ? 35 : 20;
      bestNoiseDist = dist3D;
      heardPoint = { x: player.x, z: player.z, floor: player.floor };
      heardKind = player.isSprinting ? 'player_sprint' : 'player_step';
    }

    for (const s of soundStimuli) {
      const sFloor = s.floor ?? player.floor;
      const sDist = Math.hypot(
        s.x - stalker.x,
        (sFloor - stalker.floor) * FLOOR_HEIGHT * 1.2,
        s.z - stalker.z
      );
      const isDistraction = s.priority === 'distraction';
      const isAlarm = s.priority === 'alarm';
      const effectiveRadius = s.radius * (isDistraction ? 1.15 : cfg.hearingMultiplier);
      if (sDist <= effectiveRadius || isAlarm) {
        const score = isAlarm
          ? 100
          : isDistraction
            ? 80
            : s.radius >= 16
              ? 60
              : s.radius >= 9
                ? 45
                : 30;
        if (score > bestNoiseScore || (score === bestNoiseScore && sDist < bestNoiseDist)) {
          bestNoiseScore = score;
          bestNoiseDist = sDist;
          heardPoint = { x: s.x, z: s.z, floor: sFloor };
          heardKind = isAlarm
            ? 'alarm'
            : isDistraction
              ? 'distraction'
              : s.radius >= 16
                ? 'breaker'
                : 'door';
        }
        if (isAlarm) heardAlarm = true;
        if (isDistraction) heardDistraction = true;
      }
    }
    if (heardKind) {
      stalker.lastHeardKind = heardKind;
    }
  }

  if (stalker.phase !== 'ambush') {
    stalker.peekLean = 0;
  }

  // ---- SMART PREDATOR TACTICS: CORNER AMBUSH & CEILING WATCH ----
  if (stalker.phase === 'ambush') {
    stalker.ambushTimer -= dt;
    // Slowly rotate toward corridor opening without X-ray pouncing through solid walls!
    const desiredYaw = Math.atan2(dx, dz);
    stalker.yaw += normalizeAngle(desiredYaw - stalker.yaw) * Math.min(1, dt * 4.5);

    // Choose which side of the corner opening to peek around toward the player's corridor
    const perpX = Math.cos(stalker.yaw);
    const perpZ = -Math.sin(stalker.yaw);
    const probeDist = 0.72;
    const leftPtX = stalker.x + perpX * probeDist;
    const leftPtZ = stalker.z + perpZ * probeDist;
    const rightPtX = stalker.x - perpX * probeDist;
    const rightPtZ = stalker.z - perpZ * probeDist;
    const leftGrid = worldToGrid(leftPtX, leftPtZ);
    const rightGrid = worldToGrid(rightPtX, rightPtZ);
    const leftClear =
      isTileWalkable(leftGrid.gx, leftGrid.gz, doors, true, stalker.floor, false) &&
      hasLineOfSight(leftPtX, leftPtZ, player.x, player.z, doors, stalker.floor);
    const rightClear =
      isTileWalkable(rightGrid.gx, rightGrid.gz, doors, true, stalker.floor, false) &&
      hasLineOfSight(rightPtX, rightPtZ, player.x, player.z, doors, stalker.floor);
    const fallbackSide = (stalker.peekLean ?? 0) !== 0 ? Math.sign(stalker.peekLean!) : 1;
    const peekSide = leftClear && !rightClear ? 1 : rightClear && !leftClear ? -1 : fallbackSide;
    const slowPeekBreath = 0.78 + Math.sin(stalker.ambushTimer * 1.1) * 0.16;
    stalker.peekLean = peekSide * slowPeekBreath;

    // Distraction lures pull the Stalker cleanly out of its ambush hiding spot!
    if (heardPoint && (heardDistraction || heardAlarm)) {
      setPhase(stalker, 'investigate', 0.15);
      stalker.peekLean = 0;
      stalker.targetPos = { x: heardPoint.x, z: heardPoint.z };
      stalker.targetFloor = heardPoint.floor;
      stalker.stateTimer = 13.0;
      stalker.ambushCooldown = 14.0;
      stalker.path = [];
    } else if (sameFloor && !playerHiddenSafely && hasLOS && (canSeePlayer || horizDist < 4.5)) {
      // EXPLOSIVE CORNER POUNCE — strictly requires clear line of sight (NEVER through solid walls!)
      setPhase(stalker, 'hunt', 0.08);
      stalker.peekLean = 0;
      stalker.justTriggeredAmbush = true;
      stalker.stance = rng() < 0.55 ? 'crawl_floor' : 'bipedal';
      stalker.wallNormal = null;
      stalker.targetPos = { x: player.x, z: player.z };
      stalker.targetFloor = player.floor;
      stalker.stateTimer = 7.5;
      stalker.ambushCooldown = 18.0;
    } else if (stalker.ambushTimer <= 0 || !sameFloor || horizDist > 18) {
      setPhase(stalker, 'patrol');
      stalker.peekLean = 0;
      stalker.ambushCooldown = 9.0 + rng() * 3.5;
      stalker.path = [];
    } else {
      // Wait motionless and silent behind the corner, leaning head/torso slightly past the edge
      stalker.currentSpeed = 0;
      return { caught: false, openedDoorId: null };
    }
  } else if (stalker.phase === 'ceiling_watch') {
    stalker.ceilingWatchTimer -= dt;
    stalker.stance = 'crawl_ceiling';
    stalker.wallNormal = null;
    stepCeilingClimbProgress(stalker, dt);
    // Silently stare straight down at the player from the ceiling
    const desiredYaw = Math.atan2(dx, dz);
    stalker.yaw += normalizeAngle(desiredYaw - stalker.yaw) * Math.min(1, dt * 5);

    const spottedByPlayer =
      stalker.climbProgress > 0.65 && sameFloor && hasLOS && isPlayerLookingAtStalker(player, stalker);
    const playerWalkedUnder = sameFloor && !playerHiddenSafely && horizDist < 5.6 && hasLOS;
    if (spottedByPlayer || playerWalkedUnder) {
      // VIOLENT MULTI-STAGE DROP FROM CEILING!
      setPhase(stalker, 'hunt', 0.06);
      stalker.justTriggeredAmbush = true;
      stalker.stance = 'crawl_floor';
      stalker.climbDropFast = true;
      stalker.dropStage = 'prepare';
      stalker.dropTimer = 0;
      stalker.targetPos = { x: player.x, z: player.z };
      stalker.targetFloor = player.floor;
      stalker.stateTimer = 8.0;
      stalker.ceilingWatchCooldown = 16.0;
    } else if (stalker.ceilingWatchTimer <= 0 || !sameFloor || horizDist > 19) {
      setPhase(stalker, 'patrol');
      stalker.stance = 'bipedal';
      stalker.ceilingWatchCooldown = 10.5 + rng() * 4.5;
      stalker.path = [];
    } else {
      stalker.currentSpeed = 0;
      return { caught: false, openedDoorId: null };
    }
  }

  // Trigger smart Corner Ambush or Ceiling Watch opportunistically when stalking on the same floor
  if (
    sameFloor &&
    !playerHiddenSafely &&
    (stalker.phase === 'patrol' || stalker.phase === 'investigate' || stalker.phase === 'search')
  ) {
    const sGrid = worldToGrid(stalker.x, stalker.z);
    const kind = getTileKind(sGrid.gx, sGrid.gz);
    const onStairs = getStairwellElevation(stalker.x, stalker.z, stalker.floor).onStairs;

    // 1) Corner Ambush: near player (5.5m..15.5m), currently hidden behind a corner (!hasLOS)
    if (
      !hasLOS &&
      horizDist >= 5.5 &&
      horizDist <= 15.5 &&
      stalker.ambushCooldown <= 0 &&
      kind === 'floor' &&
      !onStairs &&
      stalker.climbProgress < 0.05 &&
      rng() < dt * 0.85
    ) {
      setPhase(stalker, 'ambush');
      stalker.stance = 'bipedal';
      stalker.wallNormal = null;
      stalker.ambushTimer = 5.5 + rng() * 4.0;
      const perpX = Math.cos(stalker.yaw);
      const perpZ = -Math.sin(stalker.yaw);
      const probeDist = 0.72;
      const leftG = worldToGrid(stalker.x + perpX * probeDist, stalker.z + perpZ * probeDist);
      const rightG = worldToGrid(stalker.x - perpX * probeDist, stalker.z - perpZ * probeDist);
      const leftOpen = isTileWalkable(leftG.gx, leftG.gz, doors, true, stalker.floor, false);
      const rightOpen = isTileWalkable(rightG.gx, rightG.gz, doors, true, stalker.floor, false);
      stalker.peekLean = leftOpen && !rightOpen ? 0.85 : rightOpen && !leftOpen ? -0.85 : sGrid.gx < 8 ? 0.82 : -0.82;
      stalker.path = [];
      return { caught: false, openedDoorId: null };
    }

    // 2) Ceiling Watch: ONLY when chapter allows ceiling ambushes & adjacent wall exists
    const climbWall = pickClimbWall(sGrid.gx, sGrid.gz, stalker.yaw);
    if (
      allowCeilingAmbush &&
      horizDist >= 5.5 &&
      horizDist <= 15.0 &&
      stalker.ceilingWatchCooldown <= 0 &&
      kind === 'floor' &&
      !onStairs &&
      (climbWall !== null || stalker.climbProgress > 0.72) &&
      rng() < dt * 0.72
    ) {
      setPhase(stalker, 'ceiling_watch');
      stalker.stance = 'crawl_ceiling';
      stalker.wallNormal = null;
      if (climbWall && stalker.climbProgress < 0.25) {
        stalker.climbWallNormal = climbWall.normal;
        stalker.climbSide = climbWall.side;
      }
      stalker.ceilingWatchTimer = 6.0 + rng() * 4.5;
      stalker.path = [];
      return { caught: false, openedDoorId: null };
    }
  }

  // Standard state machine transitions
  if (canSeePlayer) {
    const wasNotHunting = stalker.phase !== 'hunt';
    setPhase(stalker, 'hunt', wasNotHunting ? aiDifficulty.reactionLatencySec : 0);
    stalker.targetPos = { x: player.x, z: player.z };
    stalker.targetFloor = player.floor;
    stalker.stateTimer = 6.5;
    stalker.searchWaypoints = [];
    stalker.searchIndex = 0;
    if (wasNotHunting) {
      const nextStance = chooseStalkerStance(stalker, rng);
      stalker.stance = nextStance.stance;
      stalker.wallNormal = nextStance.wallNormal;
      stalker.stanceTimer = 4.5 + rng() * 4;
    }
  } else if (heardPoint && (stalker.phase !== 'hunt' || heardAlarm || heardDistraction)) {
    const wasPatrol = stalker.phase === 'patrol' || stalker.phase === 'search';
    setPhase(stalker, 'investigate', wasPatrol ? aiDifficulty.reactionLatencySec : 0);
    if (wasPatrol && (stalker.soundReactTimer ?? 0) <= 0) {
      const sDesired = Math.atan2(heardPoint.x - stalker.x, heardPoint.z - stalker.z);
      stalker.soundReactTimer = Math.max(0.22, aiDifficulty.reactionLatencySec * 1.4);
      stalker.soundReactYaw = normalizeAngle(sDesired - stalker.yaw);
      stalker.scanPauseTimer = 0;
    }
    stalker.targetPos = { x: heardPoint.x, z: heardPoint.z };
    stalker.targetFloor = heardPoint.floor;
    stalker.stateTimer = heardAlarm ? 16 : heardDistraction ? 13 : aiDifficulty.investigateDurationSec;
    stalker.searchWaypoints = [];
    stalker.searchIndex = 0;
    const goalG = { floor: heardPoint.floor, ...worldToGrid(heardPoint.x, heardPoint.z) };
    const currentGoal = stalker.path[stalker.path.length - 1];
    const goalChanged =
      !currentGoal ||
      (currentGoal.floor ?? 0) !== (goalG.floor ?? 0) ||
      currentGoal.gx !== goalG.gx ||
      currentGoal.gz !== goalG.gz;
    if (
      heardAlarm ||
      heardDistraction ||
      ((stalker.path.length === 0 || goalChanged) && (stalker.pathCooldown ?? 0) <= 0)
    ) {
      const startG = { floor: stalker.floor, ...worldToGrid(stalker.x, stalker.z) };
      stalker.path = findGridPath(startG, goalG, doors, true, stalker.climbProgress < 0.05);
      stalker.pathIndex = stalker.path.length > 1 ? 1 : 0;
      stalker.pathCooldown = 0.25;
    }
  } else if (stalker.phase === 'hunt') {
    // Brief velocity-predicted interception strictly from last observed position & velocity (zero wall X-ray)
    if (stalker.lastSeenPos && (stalker.lastSeenAge ?? 99) < 2.2 && stalker.lastSeenFloor !== undefined) {
      const vel = stalker.lastSeenVel;
      const leadSec = Math.min(1.25, 0.45 + (stalker.lastSeenAge ?? 0) * 0.55);
      const predX = stalker.lastSeenPos.x + (vel ? vel.x * leadSec : 0);
      const predZ = stalker.lastSeenPos.z + (vel ? vel.z * leadSec : 0);
      const predG = worldToGrid(predX, predZ);
      if (isTileWalkable(predG.gx, predG.gz, doors, true, stalker.lastSeenFloor, stalker.climbProgress < 0.05)) {
        stalker.targetPos = { x: predX, z: predZ };
      } else {
        stalker.targetPos = { x: stalker.lastSeenPos.x, z: stalker.lastSeenPos.z };
      }
      stalker.targetFloor = stalker.lastSeenFloor;
    }
    stalker.stateTimer -= dt;
    if (stalker.stateTimer <= 0) {
      setPhase(stalker, 'search');
      stalker.stateTimer = aiDifficulty.searchDurationSec;
      const searchCenter = stalker.lastSeenPos ?? stalker.targetPos ?? { x: stalker.x, z: stalker.z };
      const searchFloor = stalker.lastSeenFloor ?? stalker.targetFloor ?? stalker.floor;
      stalker.searchWaypoints = buildSearchWaypoints(
        searchCenter.x,
        searchCenter.z,
        searchFloor,
        stalker.lastSeenVel ?? null,
        doors
      );
      stalker.searchIndex = 0;
      stalker.path = [];
    }
  } else if (stalker.phase === 'search') {
    stalker.stateTimer -= dt;
    if (stalker.stateTimer <= 0) {
      setPhase(stalker, 'patrol');
      stalker.path = [];
      stalker.targetPos = null;
      stalker.searchWaypoints = [];
      stalker.searchIndex = 0;
    }
  } else if (stalker.phase === 'investigate') {
    stalker.stateTimer -= dt;
    if (stalker.stateTimer <= 0) {
      setPhase(stalker, 'search');
      stalker.stateTimer = aiDifficulty.searchDurationSec * 0.9;
      const searchCenter = stalker.targetPos ?? { x: stalker.x, z: stalker.z };
      stalker.searchWaypoints = buildSearchWaypoints(searchCenter.x, searchCenter.z, stalker.targetFloor, null, doors);
      stalker.searchIndex = 0;
      stalker.path = [];
    }
  }

  // Rare limp-stumble onto all fours when the injured right leg gives out mid-stride!
  const stumbleGrid = worldToGrid(stalker.x, stalker.z);
  const stumbleTile = getTileKind(stumbleGrid.gx, stumbleGrid.gz);
  const onStairsNow = getStairwellElevation(stalker.x, stalker.z, stalker.floor).onStairs;
  const preUpcomingNode =
    stalker.path.length > 0 && stalker.pathIndex < stalker.path.length
      ? stalker.path[stalker.pathIndex]
      : null;
  const preNextNode =
    stalker.path.length > 0 && stalker.pathIndex + 1 < stalker.path.length
      ? stalker.path[stalker.pathIndex + 1]
      : null;
  const preUpcomingVent =
    preUpcomingNode !== null && getTileKind(preUpcomingNode.gx, preUpcomingNode.gz) === 'vent';
  const preNearNextVent =
    preNextNode !== null &&
    getTileKind(preNextNode.gx, preNextNode.gz) === 'vent' &&
    (preNextNode.floor ?? stalker.floor) === stalker.floor &&
    Math.hypot(preNextNode.gx * TILE_SIZE - stalker.x, preNextNode.gz * TILE_SIZE - stalker.z) < 2.6;
  const suppressClimbForVentOrStair =
    stumbleTile === 'vent' ||
    preUpcomingVent ||
    preNearNextVent ||
    Boolean(ventStalkGoal) ||
    onStairsNow;

  if (stalker.stumbleTimer > 0) {
    stalker.stumbleTimer = Math.max(0, stalker.stumbleTimer - dt);
    stalker.stance = 'crawl_floor';
    stalker.wallNormal = null;
    if (stalker.stumbleTimer <= 0) {
      // Push back upright from all fours into its signature limping gait
      stalker.stance = 'bipedal';
      stalker.stanceTimer = 7.5 + rng() * 5.5;
    }
  } else {
    const canStumbleNow =
      stalker.stance === 'bipedal' &&
      stalker.climbProgress < 0.04 &&
      stumbleTile === 'floor' &&
      !onStairsNow &&
      !suppressClimbForVentOrStair &&
      stalker.stumbleCooldown <= 0 &&
      Math.sin(stalker.walkCycle) < -0.52;

    if (canStumbleNow && rng() < dt * (stalker.phase === 'hunt' ? 0.26 : 0.14)) {
      // Injured leg buckles -> rare fall onto all fours for 2.6..4.0s, then long 26..44s cooldown!
      stalker.stance = 'crawl_floor';
      stalker.wallNormal = null;
      stalker.stumbleTimer = 2.6 + rng() * 1.4;
      stalker.stumbleCooldown = 26.0 + rng() * 18.0;
      stalker.stanceTimer = stalker.stumbleTimer + 5.0;
      stalker.justStumbled = true;
    } else {
      // Periodic locomotion stance switching (wait until any active wall climb finishes!)
      stalker.stanceTimer -= dt;
      const isMidClimb = stalker.climbProgress > 0.04 && stalker.climbProgress < 0.96;
      if (stalker.stanceTimer <= 0 && !isMidClimb) {
        const chosen = chooseStalkerStance(stalker, rng, suppressClimbForVentOrStair);
        stalker.stance = chosen.stance;
        stalker.wallNormal = chosen.wallNormal;
        stalker.stanceTimer = 6.5 + rng() * 6.0;
      }
    }
  }
  validateActiveStance(stalker, stumbleTile === 'vent' || preUpcomingVent || Boolean(ventStalkGoal));
  stepCeilingClimbProgress(stalker, dt);

  // Brief terrifying alert telegraph or sound-reaction look
  if (stalker.telegraphTimer > 0 || ((stalker.soundReactTimer ?? 0) > 0 && stalker.phase !== 'hunt')) {
    if (stalker.telegraphTimer > 0) {
      stalker.telegraphTimer = Math.max(0, stalker.telegraphTimer - dt);
    }
    stalker.currentSpeed = 0;
    if (stalker.targetPos) {
      const tx = stalker.targetPos.x - stalker.x;
      const tz = stalker.targetPos.z - stalker.z;
      const desiredYaw = Math.atan2(tx, tz);
      const diff = normalizeAngle(desiredYaw - stalker.yaw);
      stalker.yaw += diff * Math.min(1, dt * 6.5);
    }
    return { caught: false, openedDoorId: null };
  }

  // Natural brief pause/room-scan at patrol waypoints (prevents robotic endless walking!)
  if ((stalker.scanPauseTimer ?? 0) > 0 && stalker.phase !== 'hunt' && stalker.phase !== 'investigate') {
    stalker.currentSpeed = 0;
    return { caught: false, openedDoorId: null };
  }

  // Movement speed target (pronounced limping bipedal cadence surges smoothly on healthy left leg)
  let moveSpeed = cfg.patrolSpeed;
  if (stalker.phase === 'hunt') moveSpeed = cfg.huntSpeed;
  else if (stalker.phase === 'investigate') moveSpeed = cfg.investigateSpeed;
  else if (stalker.phase === 'search') moveSpeed = cfg.searchSpeed;

  // Pause/absorb horizontal advance during ceiling drop preparation, fall, and floor-slap landing!
  const activeDrop = stalker.dropStage ?? 'none';
  if (activeDrop === 'prepare' || activeDrop === 'release' || activeDrop === 'fall' || activeDrop === 'land') {
    moveSpeed *= 0.08;
  } else if (activeDrop === 'hold' || activeDrop === 'recover') {
    moveSpeed *= 0.42;
  } else if (stalker.climbProgress > 0.05 && stalker.climbProgress < 0.92 && !stalker.climbDropFast) {
    moveSpeed *= 0.22;
  } else if (stalker.stumbleTimer > 0) {
    if (stalker.stumbleTimer > 2.2) {
      moveSpeed *= 0.38;
    } else if (stalker.stumbleTimer < 0.45) {
      moveSpeed *= 0.52;
    } else {
      moveSpeed *= 0.88;
    }
  } else if (stalker.stance === 'bipedal') {
    // Grounded antalgic limp cadence modulation (no bouncy exaggerated surges)
    const limpPhase = Math.sin(stalker.walkCycle);
    moveSpeed *= limpPhase >= 0 ? 1.09 : 0.83;
  }

  const sGrid: GridCoord = { floor: stalker.floor, ...worldToGrid(stalker.x, stalker.z) };
  const stairElevNow = getStairwellElevation(stalker.x, stalker.z, stalker.floor);
  const stalkerOnStairs = stairElevNow.onStairs;
  const canCrawlVentsNow =
    !stalkerOnStairs && (stalker.climbProgress < 0.05 || stumbleTile === 'vent' || Boolean(ventStalkGoal));
  const blockedSet = getBlockedTileSet(stalker);
  const computePath = (goal: GridCoord, allowVents: boolean): GridCoord[] => {
    const p = findGridPath(sGrid, goal, doors, true, allowVents, blockedSet, ventGrates);
    if (p.length > 0 || !blockedSet) return p;
    return findGridPath(sGrid, goal, doors, true, allowVents, undefined, ventGrates);
  };

  if (ventStalkGoal) {
    const currentGoal = stalker.path[stalker.path.length - 1];
    const goalChanged =
      !currentGoal ||
      (currentGoal.floor ?? 0) !== (ventStalkGoal.floor ?? 0) ||
      currentGoal.gx !== ventStalkGoal.gx ||
      currentGoal.gz !== ventStalkGoal.gz;
    if ((stalker.path.length === 0 || goalChanged) && (stalker.pathCooldown ?? 0) <= 0 && !stalkerOnStairs) {
      stalker.path = computePath(ventStalkGoal, true);
      stalker.pathIndex = stalker.path.length > 1 ? 1 : 0;
      stalker.pathCooldown = 0.28;
    }
  } else if (stalker.phase === 'hunt' && stalker.targetPos) {
    const goalG: GridCoord = {
      floor: stalker.targetFloor,
      ...worldToGrid(stalker.targetPos.x, stalker.targetPos.z),
    };
    const currentGoal = stalker.path[stalker.path.length - 1];
    const goalChanged =
      !currentGoal ||
      (currentGoal.floor ?? 0) !== (goalG.floor ?? 0) ||
      currentGoal.gx !== goalG.gx ||
      currentGoal.gz !== goalG.gz;
    const stairHasRemainingNodes = stalkerOnStairs && stalker.path.length > 0 && stalker.pathIndex < stalker.path.length;
    if (!stairHasRemainingNodes && (stalker.path.length === 0 || goalChanged) && (stalker.pathCooldown ?? 0) <= 0) {
      stalker.path = computePath(goalG, canCrawlVentsNow);
      stalker.pathIndex = stalker.path.length > 1 ? 1 : 0;
      stalker.pathCooldown = stalker.path.length === 0 ? 0.35 : 0.2;
    }
  } else if (stalker.phase === 'search') {
    if (stalker.path.length === 0 || stalker.pathIndex >= stalker.path.length) {
      const sw = stalker.searchWaypoints ?? [];
      const sIdx = stalker.searchIndex ?? 0;
      let nextWp: GridCoord;
      if (sIdx < sw.length) {
        nextWp = sw[sIdx];
        stalker.searchIndex = sIdx + 1;
      } else {
        nextWp = pickNextPatrolGoal(
          stalker,
          player,
          rng,
          maxFloor,
          inGracePeriod ? 15 : 0,
          aiDifficulty.multiFloorFollowChance
        );
      }
      stalker.path = computePath(nextWp, false);
      stalker.pathIndex = stalker.path.length > 1 ? 1 : 0;
      stalker.targetPos = gridToWorld(nextWp.gx, nextWp.gz);
      stalker.targetFloor = nextWp.floor ?? stalker.floor;
    }
  } else if (stalker.phase === 'patrol') {
    if (stalker.path.length === 0 || stalker.pathIndex >= stalker.path.length) {
      const nextWp = pickNextPatrolGoal(
        stalker,
        player,
        rng,
        maxFloor,
        inGracePeriod ? 15 : 0,
        aiDifficulty.multiFloorFollowChance
      );
      stalker.path = computePath(nextWp, false);
      stalker.pathIndex = stalker.path.length > 1 ? 1 : 0;
      stalker.targetPos = gridToWorld(nextWp.gx, nextWp.gz);
      stalker.targetFloor = nextWp.floor ?? stalker.floor;
    }
  }

  const collisionObstacles = syncCollisionObstacles(options.obstacles, stalker.y);
  const playerOnStairs = getStairwellElevation(player.x, player.z, player.floor).onStairs;
  const nearStairColumn = STAIRWELLS.some(
    (st) =>
      Math.abs(sGrid.gx - st.gx) <= 1 &&
      sGrid.gz >= st.topGz &&
      sGrid.gz <= st.bottomGz
  );

  const currentTileKind = getTileKind(sGrid.gx, sGrid.gz);
  const upcomingNodeCheck =
    stalker.path.length > 0 && stalker.pathIndex < stalker.path.length
      ? stalker.path[stalker.pathIndex]
      : null;
  const upcomingKindCheck = upcomingNodeCheck
    ? getTileKind(upcomingNodeCheck.gx, upcomingNodeCheck.gz)
    : 'floor';
  const nextAfterNodeCheck =
    stalker.path.length > 0 && stalker.pathIndex + 1 < stalker.path.length
      ? stalker.path[stalker.pathIndex + 1]
      : null;
  const nextAfterVentNear =
    nextAfterNodeCheck !== null &&
    getTileKind(nextAfterNodeCheck.gx, nextAfterNodeCheck.gz) === 'vent' &&
    (nextAfterNodeCheck.floor ?? stalker.floor) === stalker.floor &&
    Math.hypot(
      nextAfterNodeCheck.gx * TILE_SIZE - stalker.x,
      nextAfterNodeCheck.gz * TILE_SIZE - stalker.z
    ) < 2.6;
  const wantsVentCrawl =
    currentTileKind === 'vent' || upcomingKindCheck === 'vent' || nextAfterVentNear;

  let moveTarget: WorldPoint | null = null;
  let targetNodeFloor = stalker.floor;
  if (
    stalker.phase === 'hunt' &&
    sameFloor &&
    canSeePlayer &&
    horizDist < 7.0 &&
    !stalkerOnStairs &&
    !playerOnStairs &&
    !nearStairColumn &&
    !wantsVentCrawl &&
    hasBodyClearancePath(
      stalker.x,
      stalker.z,
      player.x,
      player.z,
      doors,
      stalker.floor,
      0.48,
      collisionObstacles,
      false
    )
  ) {
    moveTarget = { x: player.x, z: player.z };
    targetNodeFloor = player.floor;
  } else if (stalker.path.length > 0 && stalker.pathIndex < stalker.path.length) {
    let node = stalker.path[stalker.pathIndex];
    const nextNode =
      stalker.pathIndex + 1 < stalker.path.length ? stalker.path[stalker.pathIndex + 1] : null;
    const nodeKind = getTileKind(node.gx, node.gz);
    const nextKind = nextNode ? getTileKind(nextNode.gx, nextNode.gz) : 'wall';
    const nodeIsStair = STAIRWELLS.some(
      (st) => node.gx === st.gx && (node.gz === st.rampStartGz || node.gz === st.rampEndGz)
    );
    const nextIsStair =
      nextNode !== null &&
      STAIRWELLS.some(
        (st) =>
          nextNode.gx === st.gx &&
          (nextNode.gz === st.rampStartGz || nextNode.gz === st.rampEndGz)
      );

    // Smooth corner anticipation ONLY when full 0.48m body width clears the shortcut cleanly
    if (
      nextNode &&
      !stalkerOnStairs &&
      !nodeIsStair &&
      !nextIsStair &&
      nodeKind !== 'vent' &&
      nextKind !== 'vent' &&
      (node.floor ?? stalker.floor) === stalker.floor &&
      (nextNode.floor ?? stalker.floor) === stalker.floor
    ) {
      const nextWorld = gridToWorld(nextNode.gx, nextNode.gz);
      if (
        hasBodyClearancePath(
          stalker.x,
          stalker.z,
          nextWorld.x,
          nextWorld.z,
          doors,
          stalker.floor,
          0.48,
          collisionObstacles,
          false
        )
      ) {
        stalker.pathIndex++;
        node = nextNode;
      }
    }

    targetNodeFloor = node.floor ?? stalker.floor;
    moveTarget = gridToWorld(node.gx, node.gz);

    const activeStair = STAIRWELLS.find(
      (st) =>
        (stalker.floor === st.bottomFloor || stalker.floor === st.topFloor) &&
        node.gx === st.gx &&
        (node.gz === st.rampStartGz || node.gz === st.rampEndGz)
    );
    const laneStair =
      activeStair ??
      (stalkerOnStairs ? STAIRWELLS.find((st) => st.id === stairElevNow.stairId) : undefined);

    if (laneStair) {
      // Force dead-center lane alignment along staircase X before & during ascent/descent
      moveTarget = { x: laneStair.gx * TILE_SIZE, z: moveTarget.z };
    } else if (wantsVentCrawl) {
      // Align dead-center along the vent duct axis so the 0.45m body never snags concrete duct jambs
      const ventNode =
        currentTileKind === 'vent'
          ? sGrid
          : getTileKind(node.gx, node.gz) === 'vent'
            ? node
            : nextAfterVentNear && nextAfterNodeCheck
              ? nextAfterNodeCheck
              : null;
      if (ventNode) {
        const vAxis = getVentCenterlineAxis(ventNode.gx, ventNode.gz);
        const vCenter = gridToWorld(ventNode.gx, ventNode.gz);
        if (vAxis === 'ns') {
          moveTarget = { x: vCenter.x, z: moveTarget.z };
        } else if (vAxis === 'ew') {
          moveTarget = { x: moveTarget.x, z: vCenter.z };
        }
      }
    }

    const distNode = Math.hypot(moveTarget.x - stalker.x, moveTarget.z - stalker.z);
    const arriveThreshold =
      activeStair && !stalkerOnStairs
        ? 0.36
        : stalkerOnStairs
          ? 0.60
          : getTileKind(node.gx, node.gz) === 'vent'
            ? 0.42
            : 0.46;
    if (distNode < arriveThreshold) {
      if (targetNodeFloor !== stalker.floor) {
        stalker.floor = targetNodeFloor;
      }
      stalker.pathIndex++;
      if (stalker.pathIndex >= stalker.path.length) {
        if (stalker.phase === 'investigate') {
          setPhase(stalker, 'search');
          stalker.stateTimer = aiDifficulty.searchDurationSec;
          const searchCenter = stalker.targetPos ?? { x: stalker.x, z: stalker.z };
          stalker.searchWaypoints = buildSearchWaypoints(searchCenter.x, searchCenter.z, stalker.targetFloor, null, doors);
          stalker.searchIndex = 0;
          stalker.scanPauseTimer = 0.85 + rng() * 0.7;
          stalker.path = [];
        } else if (stalker.phase === 'search') {
          stalker.scanPauseTimer = 0.55 + rng() * 0.65;
          stalker.path = [];
        } else if (stalker.phase === 'hunt' && !canSeePlayer) {
          setPhase(stalker, 'search');
          stalker.stateTimer = aiDifficulty.searchDurationSec;
          const searchCenter = stalker.lastSeenPos ?? stalker.targetPos ?? { x: stalker.x, z: stalker.z };
          const searchFloor = stalker.lastSeenFloor ?? stalker.targetFloor ?? stalker.floor;
          stalker.searchWaypoints = buildSearchWaypoints(
            searchCenter.x,
            searchCenter.z,
            searchFloor,
            stalker.lastSeenVel ?? null,
            doors
          );
          stalker.searchIndex = 0;
          stalker.path = [];
        } else if (stalker.phase === 'patrol' && rng() < 0.42) {
          stalker.scanPauseTimer = 1.3 + rng() * 1.2;
          stalker.path = [];
        }
      }
    }
  }

  let openedDoorId: string | null = null;
  let movedThisStep = 0;

  // Responsive, conflict-free crawl-into-vent transition (no prolonged wall-pushing at vent mouth)
  if (wantsVentCrawl) {
    stalker.ventEntryBlend = Math.min(1, (stalker.ventEntryBlend ?? 0) + dt / 0.45);
    stalker.stance = 'crawl_floor';
    stalker.wallNormal = null;
    stalker.climbProgress = 0;
    stalker.climbWallNormal = null;
    stalker.dropStage = 'none';
    stalker.dropTimer = 0;
    stalker.climbDropFast = false;
    moveSpeed *= (stalker.ventEntryBlend ?? 0) < 0.4 ? 0.82 : 0.92;
  } else {
    stalker.ventEntryBlend = Math.max(0, (stalker.ventEntryBlend ?? 0) - dt / 0.85);
  }

  const canPhysicallyEnterVent =
    currentTileKind === 'vent' || (wantsVentCrawl && (stalker.ventEntryBlend ?? 0) >= 0.22);

  // Smooth physical acceleration & deceleration toward desired speed (eliminates instant snapping!)
  const prevSpeed = stalker.currentSpeed ?? 0;
  const desiredSpeed = moveTarget ? moveSpeed : 0;
  const rampRate = desiredSpeed > prevSpeed ? aiDifficulty.accelRate : aiDifficulty.decelRate;
  const rampedSpeed =
    prevSpeed +
    Math.sign(desiredSpeed - prevSpeed) *
      Math.min(Math.abs(desiredSpeed - prevSpeed), rampRate * dt);

  if (moveTarget && rampedSpeed > 0.01) {
    const mx = moveTarget.x - stalker.x;
    const mz = moveTarget.z - stalker.z;
    const mDist = Math.hypot(mx, mz);
    if (mDist > 0.02) {
      let dirX = mx / mDist;
      let dirZ = mz / mDist;

      // Multi-ray obstacle lookahead & tangential wall/furniture slide steering
      const baseAngle = Math.atan2(dirX, dirZ);
      const probeDist = Math.min(1.25, Math.max(0.65, rampedSpeed * 0.25));
      const probeClear = (ang: number, dist: number): number => {
        const px = stalker.x + Math.sin(ang) * dist;
        const pz = stalker.z + Math.cos(ang) * dist;
        const res = resolveCircleWallCollision(
          px,
          pz,
          0.46,
          doors,
          true,
          stalker.floor,
          canPhysicallyEnterVent,
          collisionObstacles
        );
        const pushBack = Math.hypot(res.x - px, res.z - pz);
        return Math.max(0, 1 - pushBack / 0.55);
      };

      const centerClear = probeClear(baseAngle, probeDist);
      if (centerClear < 0.72) {
        let bestAngle = baseAngle;
        let bestScore = centerClear;
        const offsets = [0.46, -0.46, 0.92, -0.92, 1.38, -1.38];
        for (const off of offsets) {
          const cand = baseAngle + off;
          const clr = probeClear(cand, probeDist) * 0.7 + probeClear(cand, probeDist * 0.55) * 0.3;
          const alignBonus = Math.cos(off) * 0.14;
          const score = clr + alignBonus;
          if (score > bestScore) {
            bestScore = score;
            bestAngle = cand;
          }
        }
        if (bestScore > centerClear + 0.08) {
          dirX = Math.sin(bestAngle);
          dirZ = Math.cos(bestAngle);
        }
      }

      const step = Math.min(mDist, rampedSpeed * dt);
      const nextX = stalker.x + dirX * step;
      const nextZ = stalker.z + dirZ * step;

      const nextGrid = worldToGrid(nextX, nextZ);
      for (const door of doors) {
        if (
          door.floor === stalker.floor &&
          !door.isOpen &&
          !door.locked &&
          Math.abs(door.gx - nextGrid.gx) + Math.abs(door.gz - nextGrid.gz) <= 1
        ) {
          const dPos = gridToWorld(door.gx, door.gz);
          if (Math.hypot(dPos.x - stalker.x, dPos.z - stalker.z) < 2.2) {
            door.openDir = computeDoorOpenDir(door, stalker.x, stalker.z);
            door.isOpen = true;
            door.cooldownTimer = 1.0;
            openedDoorId = door.id;
          }
        }
      }

      const resolved = resolveCircleWallCollision(
        nextX,
        nextZ,
        0.45,
        doors,
        true,
        stalker.floor,
        canPhysicallyEnterVent,
        collisionObstacles
      );
      let moved = Math.hypot(resolved.x - stalker.x, resolved.z - stalker.z);

      // Instant tangential corner-slide retry if direct move was blocked cleanly
      if (moved < step * 0.25 && step > 0.005) {
        const tangents: readonly [number, number][] = [
          [-dirZ, dirX],
          [dirZ, -dirX],
        ];
        for (const [tx, tz] of tangents) {
          const tryX = stalker.x + tx * step * 0.9;
          const tryZ = stalker.z + tz * step * 0.9;
          const resT = resolveCircleWallCollision(
            tryX,
            tryZ,
            0.45,
            doors,
            true,
            stalker.floor,
            canPhysicallyEnterVent,
            collisionObstacles
          );
          const mT = Math.hypot(resT.x - stalker.x, resT.z - stalker.z);
          if (mT > moved) {
            resolved.x = resT.x;
            resolved.z = resT.z;
            moved = mT;
          }
        }
      }

      movedThisStep = moved;
      stalker.x = resolved.x;
      stalker.z = resolved.z;

      // Continuous stairwell elevation tracking across all 3 floors!
      const elev = getStairwellElevation(stalker.x, stalker.z, stalker.floor);
      if (elev.onStairs) {
        stalker.y = elev.y;
        stalker.floor = elev.floor;
      } else {
        stalker.y = getFloorBaseY(stalker.floor);
      }

      // Velocity-matched stride cycle (zero foot backsliding/ice-skating!)
      const prevCycle = Math.floor(stalker.walkCycle / Math.PI);
      const strideFreq = stalker.stance === 'bipedal' ? 3.5 : 4.2;
      stalker.walkCycle += moved * strideFreq;
      if (Math.floor(stalker.walkCycle / Math.PI) > prevCycle) {
        stalker.justFootstep = true;
      }

      // Smooth damped yaw turn rate
      const desiredYaw = moved > 0.004 ? Math.atan2(dirX, dirZ) : Math.atan2(mx, mz);
      const diff = normalizeAngle(desiredYaw - stalker.yaw);
      const maxTurn = aiDifficulty.turnRate * dt;
      const yawStep = Math.sign(diff) * Math.min(Math.abs(diff), maxTurn);
      stalker.yaw = normalizeAngle(stalker.yaw + yawStep);
      stalker.turnVelocity = dt > 0.0005 ? yawStep / dt : 0;

      // Proactive corner & furniture snag watchdog (0.55s threshold + blocked-tile reroute, zero wall-teleport)
      if (
        desiredSpeed > 0.35 &&
        stalker.telegraphTimer <= 0 &&
        (stalker.soundReactTimer ?? 0) <= 0 &&
        (stalker.scanPauseTimer ?? 0) <= 0
      ) {
        if (!stalker.lastStuckPos) {
          stalker.lastStuckPos = { x: stalker.x, z: stalker.z };
          stalker.stuckTimer = 0;
          stalker.stuckEscalationCount = 0;
          stalker.stuckRetryCount = 0;
        } else {
          const netMoved = Math.hypot(
            stalker.x - stalker.lastStuckPos.x,
            stalker.z - stalker.lastStuckPos.z
          );
          if (netMoved >= 0.18) {
            stalker.lastStuckPos = { x: stalker.x, z: stalker.z };
            stalker.stuckTimer = 0;
            stalker.stuckEscalationCount = 0;
            stalker.stuckRetryCount = 0;
          } else {
            stalker.stuckTimer = (stalker.stuckTimer ?? 0) + dt;
            if (stalker.stuckTimer >= 0.55) {
              stalker.stuckTimer = 0;
              stalker.stuckEscalationCount = (stalker.stuckEscalationCount ?? 0) + 1;
              stalker.stuckRetryCount = (stalker.stuckRetryCount ?? 0) + 1;
              stalker.lastStuckPos = { x: stalker.x, z: stalker.z };
              stalker.pathCooldown = 0;

              const postGrid = worldToGrid(stalker.x, stalker.z);
              const tileCenter = gridToWorld(postGrid.gx, postGrid.gz);

              // Blacklist stalled intermediate path tile temporarily so BFS routes around obstacles
              const stalledNode =
                stalker.path.length > 0 && stalker.pathIndex < stalker.path.length
                  ? stalker.path[stalker.pathIndex]
                  : null;
              if (stalledNode) {
                const stalledFloor = stalledNode.floor ?? stalker.floor;
                const pGridNow = worldToGrid(player.x, player.z);
                const isPlayerTile =
                  stalledFloor === player.floor &&
                  stalledNode.gx === pGridNow.gx &&
                  stalledNode.gz === pGridNow.gz;
                const isSameTile =
                  stalledFloor === stalker.floor &&
                  stalledNode.gx === postGrid.gx &&
                  stalledNode.gz === postGrid.gz;
                if (!isPlayerTile && !isSameTile) {
                  if (!stalker.blockedTiles) stalker.blockedTiles = {};
                  stalker.blockedTiles[gridKey3D(stalledFloor, stalledNode.gx, stalledNode.gz)] = 6.5;
                }
              }

              // Small bounded collision-resolved local recenter nudge (<= 0.16m, never teleports!)
              const toCenterX = tileCenter.x - stalker.x;
              const toCenterZ = tileCenter.z - stalker.z;
              const toCenterLen = Math.hypot(toCenterX, toCenterZ);
              if (toCenterLen > 0.02) {
                const nudgeLen = Math.min(0.16, toCenterLen * 0.45);
                const nudged = resolveCircleWallCollision(
                  stalker.x + (toCenterX / toCenterLen) * nudgeLen,
                  stalker.z + (toCenterZ / toCenterLen) * nudgeLen,
                  0.45,
                  doors,
                  true,
                  stalker.floor,
                  canPhysicallyEnterVent,
                  collisionObstacles
                );
                stalker.x = nudged.x;
                stalker.z = nudged.z;
              }

              // Rebuild path immediately or switch to a verified reachable fallback target after >= 3 failed retries
              if ((stalker.stuckRetryCount ?? 0) >= 3 && stalker.phase !== 'hunt') {
                const fallbackWp = pickNextPatrolGoal(
                  stalker,
                  player,
                  rng,
                  maxFloor,
                  inGracePeriod ? 15 : 0,
                  aiDifficulty.multiFloorFollowChance
                );
                const updatedBlocked = getBlockedTileSet(stalker);
                const fbPath = findGridPath(
                  { floor: stalker.floor, ...postGrid },
                  fallbackWp,
                  doors,
                  true,
                  false,
                  updatedBlocked,
                  ventGrates
                );
                stalker.path =
                  fbPath.length > 0
                    ? fbPath
                    : findGridPath(
                        { floor: stalker.floor, ...postGrid },
                        fallbackWp,
                        doors,
                        true,
                        false,
                        undefined,
                        ventGrates
                      );
                stalker.pathIndex = stalker.path.length > 1 ? 1 : 0;
                stalker.targetPos = gridToWorld(fallbackWp.gx, fallbackWp.gz);
                stalker.targetFloor = fallbackWp.floor ?? stalker.floor;
                stalker.stuckRetryCount = 0;
              } else {
                stalker.path = [];
              }
            }
          }
        }
      }
    }
  } else {
    stalker.stuckTimer = 0;
    stalker.stuckEscalationCount = 0;
    stalker.lastStuckPos = { x: stalker.x, z: stalker.z };
    stalker.turnVelocity = 0;
  }
  stalker.currentSpeed = moveTarget ? (dt > 0.0005 ? movedThisStep / dt : rampedSpeed) : rampedSpeed;

  validateActiveStance(stalker, currentTileKind === 'vent');

  const finalHorizDist = Math.hypot(player.x - stalker.x, player.z - stalker.z);
  const finalVertDist = Math.abs(player.y - stalker.y);
  stalker.distanceToPlayer = Math.hypot(finalHorizDist, finalVertDist * 1.4);
  const caughtStanding =
    finalVertDist < 1.5 &&
    finalHorizDist <= cfg.catchRadius &&
    !playerHiddenSafely &&
    !player.inVent &&
    hasLineOfSight(stalker.x, stalker.z, player.x, player.z, doors, player.floor);

  const caughtAtVentOpening =
    !inGracePeriod &&
    player.inVent &&
    finalVertDist < 1.5 &&
    finalHorizDist <= 1.28 &&
    hasLineOfSight(stalker.x, stalker.z, player.x, player.z, doors, player.floor);

  const caught = caughtStanding || caughtAtVentOpening;

  return { caught, caughtInVent: caughtAtVentOpening, openedDoorId };
}
