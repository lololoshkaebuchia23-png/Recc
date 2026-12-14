import {
  FLOOR_COUNT,
  FLOOR_HEIGHT,
  type ArchwayDef,
  type ChapterId,
  type CodeSafeEntity,
  type CrateEntity,
  type Difficulty,
  type DistractionDeviceEntity,
  type DoorEntity,
  type FieldNoteContent,
  type FuseEntity,
  type GridCoord,
  type KeyEntity,
  type KeycardEntity,
  type LampDef,
  type LockerEntity,
  type SectorZone,
  type StairwellDef,
  type TileKind,
  type VentGrateEntity,
  type WorldPickupEntity,
  type WorldPoint,
} from './types.ts';
import { getVideoTapesForChapter } from './videoTapes.ts';

export const TILE_SIZE = 3.6;
export const WALL_HEIGHT = 3.4;
export const SLAB_THICKNESS = FLOOR_HEIGHT - WALL_HEIGHT; // 0.4m structural slab between floors
export const VENT_CLEARANCE_HEIGHT = 1.38;
export const PLAYER_RADIUS = 0.42;

// Exact 3D Door Geometry Constants (shared 1:1 between physics hitbox and Three.js builder!)
export const DOOR_JAMB_WIDTH = 0.28;
export const DOOR_JAMB_DEPTH = 0.42;
export const DOOR_LEAF_WIDTH = TILE_SIZE - DOOR_JAMB_WIDTH * 2; // 3.04m
export const DOOR_LEAF_THICKNESS = 0.16;
export const DOOR_MAX_SWING_RAD = Math.PI * 0.56;
export const DOOR_SWING_SPEED = 0.78; // ~1.28s full heavy steel door swing

/**
 * Advances a door's normalized progress [0..1] smoothly at a constant heavy-steel rate.
 */
export function stepDoorOpenAmount(openAmount: number, isOpen: boolean, dt: number): number {
  const target = isOpen ? 1 : 0;
  if (openAmount === target) return target;
  const maxStep = DOOR_SWING_SPEED * Math.max(0, dt);
  const delta = target - openAmount;
  if (Math.abs(delta) <= maxStep) return target;
  return openAmount + Math.sign(delta) * maxStep;
}

/**
 * Advances each door's interaction cooldown timer toward 0.
 */
export function stepDoorCooldowns(doors: readonly DoorEntity[], dt: number): void {
  const safeDt = Math.max(0, dt);
  if (safeDt <= 0) return;
  for (const d of doors) {
    if (d.cooldownTimer && d.cooldownTimer > 0) {
      d.cooldownTimer = Math.max(0, d.cooldownTimer - safeDt);
    }
  }
}

/**
 * Smooth cubic ease-in-out swing angle (heavy inertia accelerating gently from rest and settling softly).
 * `openDir` (+1 or -1) swings the door away from whichever side the player or Stalker opened it.
 */
export function getDoorSwingAngle(openAmount: number, openDir: 1 | -1 = 1): number {
  const t = Math.max(0, Math.min(1, openAmount));
  const eased = t * t * (3 - 2 * t);
  return eased * DOOR_MAX_SWING_RAD * openDir;
}

/**
 * Computes which swing direction (+1 or -1) pushes the hinged door leaf AWAY from (openerX, openerZ).
 */
export function computeDoorOpenDir(
  door: Pick<DoorEntity, 'gx' | 'gz' | 'axis'>,
  openerX: number,
  openerZ: number
): 1 | -1 {
  const center = gridToWorld(door.gx, door.gz);
  const dx = openerX - center.x;
  const dz = openerZ - center.z;
  const groupYaw = door.axis === 'ew' ? Math.PI / 2 : 0;
  const openerLocalZ = dx * Math.sin(groupYaw) + dz * Math.cos(groupYaw);
  return openerLocalZ >= 0 ? 1 : -1;
}

// Probabilistic battery spawn inside searchable supply crates
export const BATTERY_CRATE_CHANCE = 0.46;

/**
 * Identical compact 17 x 15 subterranean bunker layout stacked across 3 identical floors
 * (59% smaller than the old 27 x 23 maze — clear landmarks, fast readable navigation!).
 * '#' = Solid reinforced concrete wall
 * '.' = Walkable corridor / room floor
 * 'D' = Manual steel bulkhead door (exact leaf + jamb OBB collision matching 3D model)
 * 'A' = Open reinforced concrete/steel archway without a door (architectural variety)
 * 'V' = Crawlable metallic ventilation duct tunnel (1.38m ceiling clearance; crouch required)
 * 'X' = Sealed Exit Blast Bulkhead (south perimeter of Quarantine Airlock on Floor 1)
 */
export const MAP_ROWS: readonly string[] = [
  '#################', // 00
  '#.......#.......#', // 01  NW Archive(1-7) | NE Reactor(9-15)
  '#.......V.......#', // 02  V(8,2) Archive <-> Reactor
  '#V##D#######D##V#', // 03  V(1,3), D(4,3) Archive, D(12,3) Reactor, V(15,3)
  '#...............#', // 04  North Corridor (top landing of 0<->1 stairs at gx=2,14)
  '#....#A###D#....#', // 05  A(6,5) Open Arch, Breaker Wall #(8,5), D(10,5) Bulkhead Door
  '#....#.....#....#', // 06  Dispatch Hall(6-10, 6-8) | Breaker Panel & VHS Deck on North Wall
  '#....D.....A....#', // 07  D(5,7) West Door & A(11,7) East Open Archway
  '#....#.....#....#', // 08  Player Spawn at (8,8) on Floor 0 facing North toward Breaker
  '#....###A###....#', // 09  A(8,9) South Open Archway (vents reduced for tighter routes)
  '#...............#', // 10  South Corridor (bottom landing of 1<->2 stairs at gx=2,14)
  '#V#D####D####D#V#', // 11  V(1,11), D(3,11) Medbay, D(8,11) Quarantine, D(13,11) Collector, V(15,11)
  '#....V.....#....#', // 12  SW Medbay(1-4) | V(5,12) | Quarantine(6-10) | SE Collector(12-15)
  '#....#.....#....#', // 13  Exit approach at (8,13)
  '########X########', // 14  Exit Blast Bulkhead at (8,14)
];

export const MAP_HEIGHT = MAP_ROWS.length; // 15
export const MAP_WIDTH = MAP_ROWS[0].length; // 17

/**
 * 4 open industrial steel stairwells connecting the 3 identical stacked floors:
 * - Two stairs connect Floor 0 <-> Floor 1 (West gx=2 and East gx=14, gz=6..5)
 * - Two stairs connect Floor 1 <-> Floor 2 (West gx=2 and East gx=14, gz=9..8)
 * Adjacent bypass lanes (gx=1 and gx=15) stay completely flat and open on all floors.
 */
export const STAIRWELLS: readonly StairwellDef[] = [
  {
    id: 'stair_w_01',
    gx: 2,
    bottomFloor: 0,
    topFloor: 1,
    bottomGz: 7,
    rampStartGz: 6,
    rampEndGz: 5,
    topGz: 4,
    label: 'Западная лестница (Этаж 1 ↔ 2)',
  },
  {
    id: 'stair_e_01',
    gx: 14,
    bottomFloor: 0,
    topFloor: 1,
    bottomGz: 7,
    rampStartGz: 6,
    rampEndGz: 5,
    topGz: 4,
    label: 'Восточная лестница (Этаж 1 ↔ 2)',
  },
  {
    id: 'stair_w_12',
    gx: 2,
    bottomFloor: 1,
    topFloor: 2,
    bottomGz: 10,
    rampStartGz: 9,
    rampEndGz: 8,
    topGz: 7,
    label: 'Западная лестница (Этаж 2 ↔ 3)',
  },
  {
    id: 'stair_e_12',
    gx: 14,
    bottomFloor: 1,
    topFloor: 2,
    bottomGz: 10,
    rampStartGz: 9,
    rampEndGz: 8,
    topGz: 7,
    label: 'Восточная лестница (Этаж 2 ↔ 3)',
  },
];

export const PLAYER_SPAWN_GRID: GridCoord = { floor: 0, gx: 8, gz: 8 };
export const PLAYER_SPAWN_YAW = 0; // Facing North (-Z) across Dispatch toward Breaker

export const STALKER_SPAWN_GRID: GridCoord = { floor: 2, gx: 4, gz: 1 };

export const STALKER_SPAWN_CANDIDATES: readonly GridCoord[] = [
  // Strictly Floor 3 (index 2): guaranteed obstacle-free tiles across upper wings
  { floor: 2, gx: 1, gz: 1 },
  { floor: 2, gx: 2, gz: 1 },
  { floor: 2, gx: 4, gz: 1 },
  { floor: 2, gx: 13, gz: 1 },
  { floor: 2, gx: 12, gz: 2 },
  { floor: 2, gx: 13, gz: 2 },
  { floor: 2, gx: 3, gz: 12 },
  { floor: 2, gx: 13, gz: 12 },
  { floor: 2, gx: 14, gz: 12 },
];

export const BREAKER_PANEL_POS = {
  floor: 0,
  gx: 8,
  gz: 5,
  x: 8 * TILE_SIZE,
  z: 5 * TILE_SIZE + TILE_SIZE * 0.46,
  interactX: 8 * TILE_SIZE,
  interactZ: 6 * TILE_SIZE,
};

export const EXIT_BULKHEAD_POS = {
  floor: 0,
  gx: 8,
  gz: 14,
  x: 8 * TILE_SIZE,
  z: 14 * TILE_SIZE - TILE_SIZE * 0.44,
  interactX: 8 * TILE_SIZE,
  interactZ: 13 * TILE_SIZE,
};

export const AIRLOCK_READER_POS = {
  floor: 0,
  gx: 9,
  gz: 13,
  x: EXIT_BULKHEAD_POS.x + 2.12,
  y: 1.28,
  z: 13.5 * TILE_SIZE - 0.1,
};

export const VIDEO_PLAYER_STATION_POS = {
  floor: 0,
  gx: 9,
  gz: 6,
  x: 9 * TILE_SIZE + 0.15,
  z: 5 * TILE_SIZE + TILE_SIZE * 0.64,
  yaw: 0,
};

export const DISPATCH_BED_POS = {
  floor: 0,
  gx: 7,
  gz: 6,
  x: 24.95,
  z: 20.42,
  yaw: 0,
  halfW: 0.96,
  halfD: 0.46,
};

export const DISPATCH_NIGHTSTAND_POS = {
  floor: 0,
  gx: 7,
  gz: 6,
  x: 26.32,
  z: 20.38,
  yaw: 0,
  halfW: 0.28,
  halfD: 0.28,
};

export const DISPATCH_BED_WAKE_POS = {
  floor: 0,
  x: 25.0,
  z: 21.42,
  yaw: 0.22,
};

export const SECTORS: readonly SectorZone[] = [
  {
    id: 'dispatch',
    name: 'ДИСПЕТЧЕРСКАЯ',
    minGx: 6,
    maxGx: 10,
    minGz: 6,
    maxGz: 8,
    labelGx: 8.5,
    labelGz: 7.7,
  },
  {
    id: 'archive',
    name: 'АРХИВ',
    minGx: 1,
    maxGx: 7,
    minGz: 1,
    maxGz: 2,
    labelGx: 4.5,
    labelGz: 2.1,
  },
  {
    id: 'reactor',
    name: 'РЕАКТОР',
    minGx: 9,
    maxGx: 15,
    minGz: 1,
    maxGz: 2,
    labelGx: 12.5,
    labelGz: 2.1,
  },
  {
    id: 'medbay',
    name: 'МЕДОТСЕК',
    minGx: 1,
    maxGx: 4,
    minGz: 12,
    maxGz: 13,
    labelGx: 3.0,
    labelGz: 13.1,
  },
  {
    id: 'quarantine',
    name: 'ШЛЮЗ',
    minGx: 6,
    maxGx: 10,
    minGz: 12,
    maxGz: 13,
    labelGx: 8.5,
    labelGz: 13.1,
  },
  {
    id: 'drainage',
    name: 'КОЛЛЕКТОР',
    minGx: 12,
    maxGx: 15,
    minGz: 12,
    maxGz: 13,
    labelGx: 14.0,
    labelGz: 13.1,
  },
  {
    id: 'galleries',
    name: 'ГАЛЕРЕЯ',
    minGx: 1,
    maxGx: 15,
    minGz: 4,
    maxGz: 10,
    labelGx: 8.5,
    labelGz: 4.7,
  },
];

export const PATROL_WAYPOINTS: readonly GridCoord[] = [
  { gx: 4, gz: 2 },
  { gx: 12, gz: 2 },
  { gx: 4, gz: 4 },
  { gx: 12, gz: 4 },
  { gx: 3, gz: 7 },
  { gx: 8, gz: 7 },
  { gx: 13, gz: 7 },
  { gx: 4, gz: 10 },
  { gx: 12, gz: 10 },
  { gx: 3, gz: 12 },
  { gx: 8, gz: 12 },
  { gx: 13, gz: 12 },
];

export interface OrientedBox2D {
  cx: number;
  cz: number;
  halfW: number; // along local X axis
  halfD: number; // along local Z axis
  cos: number;
  sin: number;
}

export function gridKey(gx: number, gz: number): string {
  return `${gx},${gz}`;
}

export function gridKey3D(floor: number, gx: number, gz: number): string {
  return `${floor}:${gx},${gz}`;
}

export function getFloorBaseY(floor: number): number {
  return floor * FLOOR_HEIGHT;
}

export function gridToWorld(gx: number, gz: number): WorldPoint {
  return {
    x: gx * TILE_SIZE,
    z: gz * TILE_SIZE,
  };
}

export function worldToGrid(x: number, z: number): GridCoord {
  return {
    gx: Math.round(x / TILE_SIZE),
    gz: Math.round(z / TILE_SIZE),
  };
}

export function getTileKind(gx: number, gz: number): TileKind {
  if (gx < 0 || gz < 0 || gx >= MAP_WIDTH || gz >= MAP_HEIGHT) {
    return 'wall';
  }
  const ch = MAP_ROWS[gz][gx];
  if (ch === '#') return 'wall';
  if (ch === 'D') return 'door';
  if (ch === 'A') return 'arch';
  if (ch === 'V') return 'vent';
  if (ch === 'X') return 'exit';
  return 'floor';
}

export function getArchways(): ArchwayDef[] {
  const arches: ArchwayDef[] = [];
  for (let floor = 0; floor < FLOOR_COUNT; floor++) {
    for (let gz = 0; gz < MAP_HEIGHT; gz++) {
      for (let gx = 0; gx < MAP_WIDTH; gx++) {
        if (MAP_ROWS[gz][gx] === 'A') {
          const wallLeft = getTileKind(gx - 1, gz) === 'wall';
          const wallRight = getTileKind(gx + 1, gz) === 'wall';
          const axis: 'ns' | 'ew' = wallLeft && wallRight ? 'ns' : 'ew';
          arches.push({
            floor,
            gx,
            gz,
            axis,
            sectorName: getSectorNameAt(gx, gz),
          });
        }
      }
    }
  }
  return arches;
}

export function getSectorNameAt(gx: number, gz: number): string {
  for (const s of SECTORS) {
    if (gx >= s.minGx && gx <= s.maxGx && gz >= s.minGz && gz <= s.maxGz) {
      return s.name;
    }
  }
  return 'КОРПУС-4';
}

/**
 * Checks whether a ceiling slab on `floor` at `(gx, gz)` is open for a stairwell climbing from `floor` to `floor + 1`.
 */
export function isCeilingOpening(gx: number, gz: number, floor: number): boolean {
  for (const st of STAIRWELLS) {
    if (st.bottomFloor === floor && st.gx === gx && (gz === st.rampStartGz || gz === st.rampEndGz)) {
      return true;
    }
  }
  return false;
}

/**
 * Checks whether a floor slab on `floor` at `(gx, gz)` is open for a stairwell descending from `floor` to `floor - 1`.
 */
export function isFloorOpening(gx: number, gz: number, floor: number): boolean {
  for (const st of STAIRWELLS) {
    if (st.topFloor === floor && st.gx === gx && (gz === st.rampStartGz || gz === st.rampEndGz)) {
      return true;
    }
  }
  return false;
}

/**
 * Returns all ventilation duct tiles in the 2D floor layout.
 */
export function getVentTiles(): GridCoord[] {
  const vents: GridCoord[] = [];
  for (let gz = 0; gz < MAP_HEIGHT; gz++) {
    for (let gx = 0; gx < MAP_WIDTH; gx++) {
      if (MAP_ROWS[gz][gx] === 'V') {
        vents.push({ gx, gz });
      }
    }
  }
  return vents;
}

export function getStairwellRailBoxes(floor: number): OrientedBox2D[] {
  const boxes: OrientedBox2D[] = [];
  const railHalfX = (TILE_SIZE - 0.32) / 2; // 1.64m — matches 3D handrail & stringer center 1:1
  for (const st of STAIRWELLS) {
    if (st.bottomFloor !== floor && st.topFloor !== floor) continue;
    const stairX = st.gx * TILE_SIZE;
    const zBottom = (st.rampStartGz + 0.5) * TILE_SIZE;
    const zTop = (st.rampEndGz - 0.5) * TILE_SIZE;
    const zMid = (zBottom + zTop) * 0.5;
    const halfD = (zBottom - zTop) * 0.5 + 0.08;
    for (const side of [-1, 1] as const) {
      boxes.push({
        cx: stairX + side * railHalfX,
        cz: zMid,
        halfW: 0.11,
        halfD,
        cos: 1,
        sin: 0,
      });
    }
  }
  return boxes;
}

/**
 * Solid steel bulkhead enclosing the under-stair cavity on `bottomFloor` (upper half of each stairwell flight).
 * Prevents players or the Stalker from walking underneath the stairs from the north end.
 */
export function getUnderStairBlockerBoxes(floor: number, entityY?: number): OrientedBox2D[] {
  const boxes: OrientedBox2D[] = [];
  for (const st of STAIRWELLS) {
    if (st.bottomFloor !== floor) continue;
    // When an entity is already ascending/descending on the stair treads above bottom-entry height,
    // do not block them at the midpoint of the flight.
    if (entityY !== undefined && entityY > st.bottomFloor * FLOOR_HEIGHT + 0.95) continue;
    const stairX = st.gx * TILE_SIZE;
    const zBottom = (st.rampStartGz + 0.5) * TILE_SIZE;
    const zTop = (st.rampEndGz - 0.5) * TILE_SIZE;
    const zMid = (zBottom + zTop) * 0.5;
    boxes.push({
      cx: stairX,
      cz: (zTop + zMid) * 0.5,
      halfW: TILE_SIZE * 0.47,
      halfD: (zMid - zTop) * 0.5 + 0.06,
      cos: 1,
      sin: 0,
    });
  }
  return boxes;
}

/**
 * Validates horizontal cardinal tile transitions around stairwells so BFS pathfinding
 * never walks through side railings, under-stair bulkheads, or upper-floor stair openings.
 */
export function isValidStairHorizontalStep(
  floor: number,
  fromGx: number,
  fromGz: number,
  toGx: number,
  toGz: number
): boolean {
  for (const st of STAIRWELLS) {
    if (floor !== st.bottomFloor && floor !== st.topFloor) continue;
    const fromInRamp =
      fromGx === st.gx && (fromGz === st.rampStartGz || fromGz === st.rampEndGz);
    const toInRamp =
      toGx === st.gx && (toGz === st.rampStartGz || toGz === st.rampEndGz);
    if (!fromInRamp && !toInRamp) continue;

    // Never cross side railings / stringers sideways
    if (fromGx !== toGx) return false;

    if (floor === st.bottomFloor) {
      // On bottomFloor, only bottomGz <-> rampStartGz is open; under-stair cavity at rampEndGz is sealed
      const validPair =
        (fromGz === st.bottomGz && toGz === st.rampStartGz) ||
        (fromGz === st.rampStartGz && toGz === st.bottomGz);
      if (!validPair) return false;
    } else {
      // On topFloor, only rampEndGz <-> topGz is open; rampStartGz <-> bottomGz is an open stairwell pit
      const validPair =
        (fromGz === st.topGz && toGz === st.rampEndGz) ||
        (fromGz === st.rampEndGz && toGz === st.topGz);
      if (!validPair) return false;
    }
  }
  return true;
}

/**
 * Computes continuous world Y elevation & logical floor index when walking across floors and stairwells.
 */
export function getStairwellElevation(
  x: number,
  z: number,
  currentFloor: number
): { y: number; floor: number; onStairs: boolean; stairId: string | null } {
  const halfLane = TILE_SIZE * 0.48;
  for (const st of STAIRWELLS) {
    if (currentFloor !== st.bottomFloor && currentFloor !== st.topFloor) continue;
    const stairX = st.gx * TILE_SIZE;
    if (Math.abs(x - stairX) > halfLane) continue;

    // Ramp rises going North (-Z): from south edge of rampStartGz to north edge of rampEndGz
    const zBottom = (st.rampStartGz + 0.5) * TILE_SIZE;
    const zTop = (st.rampEndGz - 0.5) * TILE_SIZE;
    if (z <= zBottom + 0.08 && z >= zTop - 0.08) {
      const t = Math.max(0, Math.min(1, (zBottom - z) / (zBottom - zTop)));
      const y = st.bottomFloor * FLOOR_HEIGHT + t * FLOOR_HEIGHT;
      const floor = t >= 0.5 ? st.topFloor : st.bottomFloor;
      return { y, floor, onStairs: true, stairId: st.id };
    }
  }

  return {
    y: currentFloor * FLOOR_HEIGHT,
    floor: currentFloor,
    onStairs: false,
    stairId: null,
  };
}

/**
 * Computes physical ground/tread support height for a continuous world Y position.
 * Strictly requires the entity to be above/on the treads (or entering at the bottom step) so
 * standing underneath a staircase can NEVER teleport an entity onto the treads or upper floor.
 */
export function getGroundSupportElevation(
  x: number,
  z: number,
  currentY: number,
  _currentFloor = 0
): { y: number; floor: number; onStairs: boolean; stairId: string | null } {
  const halfLane = TILE_SIZE * 0.48;
  for (const st of STAIRWELLS) {
    const minY = st.bottomFloor * FLOOR_HEIGHT - 0.45;
    const maxY = st.topFloor * FLOOR_HEIGHT + 0.55;
    if (currentY < minY || currentY > maxY) continue;
    const stairX = st.gx * TILE_SIZE;
    if (Math.abs(x - stairX) > halfLane) continue;

    const zBottom = (st.rampStartGz + 0.5) * TILE_SIZE;
    const zTop = (st.rampEndGz - 0.5) * TILE_SIZE;
    if (z <= zBottom + 0.08 && z >= zTop - 0.08) {
      const t = Math.max(0, Math.min(1, (zBottom - z) / (zBottom - zTop)));
      const bottomFloorY = st.bottomFloor * FLOOR_HEIGHT;
      const rampY = bottomFloorY + t * FLOOR_HEIGHT;
      const isAboveOrOnTreads = currentY >= rampY - 0.55;
      const isBottomStepEntry =
        rampY - bottomFloorY <= 0.85 && currentY >= bottomFloorY - 0.45;
      if (!isAboveOrOnTreads && !isBottomStepEntry) {
        continue;
      }
      const onTreads = Math.abs(currentY - rampY) <= 0.55 || isBottomStepEntry;
      return {
        y: rampY,
        floor: onTreads
          ? t >= 0.5
            ? st.topFloor
            : st.bottomFloor
          : Math.max(0, Math.min(FLOOR_COUNT - 1, Math.floor((currentY + 0.25) / FLOOR_HEIGHT))),
        onStairs: onTreads,
        stairId: st.id,
      };
    }
  }

  const g = worldToGrid(x, z);
  for (let f = FLOOR_COUNT - 1; f >= 0; f--) {
    const floorY = f * FLOOR_HEIGHT;
    if (floorY <= currentY + 0.42) {
      if (f > 0 && isFloorOpening(g.gx, g.gz, f)) {
        continue;
      }
      return {
        y: floorY,
        floor: f,
        onStairs: false,
        stairId: null,
      };
    }
  }

  return {
    y: 0,
    floor: 0,
    onStairs: false,
    stairId: null,
  };
}

/**
 * Computes exact 2D OBBs (2 side jambs + rotating thin door leaf) matching the 3D door model 1:1.
 * Note Three.js rotation.y = theta maps local (lx, lz) -> world (lx*cos + lz*sin, -lx*sin + lz*cos).
 */
export function getDoorHitboxes(door: DoorEntity): OrientedBox2D[] {
  const center = gridToWorld(door.gx, door.gz);
  const groupYaw = door.axis === 'ew' ? Math.PI / 2 : 0;
  const gCos = Math.cos(groupYaw);
  const gSin = Math.sin(groupYaw);

  const localToWorld = (lx: number, lz: number): WorldPoint => ({
    x: center.x + lx * gCos + lz * gSin,
    z: center.z - lx * gSin + lz * gCos,
  });

  // 1. Two solid side jambs anchored flush into the flanking walls
  const leftJambPos = localToWorld(-TILE_SIZE / 2 + DOOR_JAMB_WIDTH / 2, 0);
  const rightJambPos = localToWorld(TILE_SIZE / 2 - DOOR_JAMB_WIDTH / 2, 0);

  const jambLeft: OrientedBox2D = {
    cx: leftJambPos.x,
    cz: leftJambPos.z,
    halfW: DOOR_JAMB_WIDTH / 2,
    halfD: DOOR_JAMB_DEPTH / 2,
    cos: gCos,
    sin: gSin,
  };
  const jambRight: OrientedBox2D = {
    cx: rightJambPos.x,
    cz: rightJambPos.z,
    halfW: DOOR_JAMB_WIDTH / 2,
    halfD: DOOR_JAMB_DEPTH / 2,
    cos: gCos,
    sin: gSin,
  };

  // 2. Thin hinged door leaf rotated around pivot (-TILE_SIZE/2 + DOOR_JAMB_WIDTH, 0)
  const hingeLocalX = -TILE_SIZE / 2 + DOOR_JAMB_WIDTH;
  const leafSwing = getDoorSwingAngle(door.openAmount, door.openDir ?? 1);
  const leafYaw = groupYaw + leafSwing;
  const lCos = Math.cos(leafYaw);
  const lSin = Math.sin(leafYaw);

  const hingeWorld = localToWorld(hingeLocalX, 0);
  const halfLeaf = DOOR_LEAF_WIDTH / 2;
  const leafCenterX = hingeWorld.x + halfLeaf * lCos;
  const leafCenterZ = hingeWorld.z - halfLeaf * lSin;

  const leafBox: OrientedBox2D = {
    cx: leafCenterX,
    cz: leafCenterZ,
    halfW: halfLeaf,
    halfD: DOOR_LEAF_THICKNESS / 2,
    cos: lCos,
    sin: lSin,
  };

  return [jambLeft, jambRight, leafBox];
}

/**
 * Resolves circle vs oriented 2D box collision in exact local box space.
 */
export function resolveCircleOBB(
  x: number,
  z: number,
  radius: number,
  box: OrientedBox2D
): WorldPoint {
  const dx = x - box.cx;
  const dz = z - box.cz;

  const lx = dx * box.cos - dz * box.sin;
  const lz = dx * box.sin + dz * box.cos;

  const clampedX = Math.max(-box.halfW, Math.min(lx, box.halfW));
  const clampedZ = Math.max(-box.halfD, Math.min(lz, box.halfD));

  const diffX = lx - clampedX;
  const diffZ = lz - clampedZ;
  const distSq = diffX * diffX + diffZ * diffZ;

  if (distSq >= radius * radius) {
    return { x, z };
  }

  let pushLx = 0;
  let pushLz = 0;
  const dist = Math.sqrt(distSq);
  if (dist > 0.0001) {
    const push = radius - dist;
    pushLx = (diffX / dist) * push;
    pushLz = (diffZ / dist) * push;
  } else {
    const penX = box.halfW - Math.abs(lx);
    const penZ = box.halfD - Math.abs(lz);
    if (penX < penZ) {
      pushLx = (lx >= 0 ? 1 : -1) * (penX + radius);
    } else {
      pushLz = (lz >= 0 ? 1 : -1) * (penZ + radius);
    }
  }

  const wx = pushLx * box.cos + pushLz * box.sin;
  const wz = -pushLx * box.sin + pushLz * box.cos;
  return { x: x + wx, z: z + wz };
}

/**
 * Checks whether a 2D point lies inside an oriented 2D box (with optional margin).
 */
export function pointInOBB(px: number, pz: number, box: OrientedBox2D, margin = 0): boolean {
  const dx = px - box.cx;
  const dz = pz - box.cz;
  const lx = dx * box.cos - dz * box.sin;
  const lz = dx * box.sin + dz * box.cos;
  return Math.abs(lx) <= box.halfW + margin && Math.abs(lz) <= box.halfD + margin;
}

/**
 * Computes shortest horizontal distance from world point (px, pz) to the rotated door leaf surface.
 */
export function closestDistanceToDoorLeaf2D(px: number, pz: number, door: DoorEntity): number {
  const leaf = getDoorHitboxes(door)[2];
  const dx = px - leaf.cx;
  const dz = pz - leaf.cz;
  const lx = dx * leaf.cos - dz * leaf.sin;
  const lz = dx * leaf.sin + dz * leaf.cos;
  const cx = Math.max(-leaf.halfW, Math.min(lx, leaf.halfW));
  const cz = Math.max(-leaf.halfD, Math.min(lz, leaf.halfD));
  return Math.hypot(lx - cx, lz - cz);
}

/**
 * Casts a 3D eye ray against a door leaf's full 3D OBB (generously padded in thickness so aiming
 * anywhere across the open or closed door panel responds reliably, while rejecting wall-occluded hits).
 */
export function raycastDoorLeaf(
  originX: number,
  originY: number,
  originZ: number,
  dirX: number,
  dirY: number,
  dirZ: number,
  door: DoorEntity,
  maxDist = 2.95
): { dist: number; hitX: number; hitZ: number } | null {
  const leaf = getDoorHitboxes(door)[2];
  const floorY = door.floor * FLOOR_HEIGHT;
  const minY = floorY + 0.04;
  const maxY = floorY + WALL_HEIGHT - 0.34;

  // Transform ray origin & direction into leaf local OBB space
  const ox = originX - leaf.cx;
  const oz = originZ - leaf.cz;
  const lOx = ox * leaf.cos - oz * leaf.sin;
  const lOz = ox * leaf.sin + oz * leaf.cos;
  const lDx = dirX * leaf.cos - dirZ * leaf.sin;
  const lDz = dirX * leaf.sin + dirZ * leaf.cos;

  const halfW = leaf.halfW + 0.14;
  const halfD = leaf.halfD + 0.22;

  let tMin = 0.05;
  let tMax = maxDist;

  const slab = (o: number, d: number, minB: number, maxB: number): boolean => {
    if (Math.abs(d) < 1e-6) {
      return o >= minB && o <= maxB;
    }
    let t1 = (minB - o) / d;
    let t2 = (maxB - o) / d;
    if (t1 > t2) {
      const tmp = t1;
      t1 = t2;
      t2 = tmp;
    }
    tMin = Math.max(tMin, t1);
    tMax = Math.min(tMax, t2);
    return tMin <= tMax;
  };

  if (!slab(lOx, lDx, -halfW, halfW)) return null;
  if (!slab(originY, dirY, minY, maxY)) return null;
  if (!slab(lOz, lDz, -halfD, halfD)) return null;

  if (tMin > maxDist) return null;
  const hitX = originX + dirX * tMin;
  const hitZ = originZ + dirZ * tMin;
  // Ensure no solid concrete wall blocks the line from player eye to the door leaf hit point
  if (!hasLineOfSight(originX, originZ, hitX, hitZ, [], door.floor)) {
    return null;
  }
  return { dist: tMin, hitX, hitZ };
}

/**
 * Returns solid adjacent wall normals around a walkable grid cell (used for Stalker wall-crawling!).
 */
export function getAdjacentWalls(gx: number, gz: number): WorldPoint[] {
  const normals: WorldPoint[] = [];
  if (getTileKind(gx - 1, gz) === 'wall') normals.push({ x: 1, z: 0 });
  if (getTileKind(gx + 1, gz) === 'wall') normals.push({ x: -1, z: 0 });
  if (getTileKind(gx, gz - 1) === 'wall') normals.push({ x: 0, z: 1 });
  if (getTileKind(gx, gz + 1) === 'wall') normals.push({ x: 0, z: -1 });
  return normals;
}

// Doors eligible to be locked with a key (wing doors, never blocking Dispatch or stairwells)
const LOCKABLE_DOOR_COORDS: readonly { gx: number; gz: number; keyName: string }[] = [
  { gx: 4, gz: 3, keyName: 'Ключ от Архива' },
  { gx: 12, gz: 3, keyName: 'Ключ от Реактора' },
  { gx: 3, gz: 11, keyName: 'Ключ от Медотсека' },
  { gx: 13, gz: 11, keyName: 'Ключ от Коллектора' },
  { gx: 8, gz: 11, keyName: 'Ключ от Карантинного шлюза' },
];

export function createInitialDoors(
  rng: () => number = Math.random,
  enableLocks = true,
  maxLockedDoors = FLOOR_COUNT,
  maxFloor = FLOOR_COUNT - 1
): DoorEntity[] {
  const doors: DoorEntity[] = [];
  let idx = 1;
  for (let floor = 0; floor < FLOOR_COUNT; floor++) {
    for (let gz = 0; gz < MAP_HEIGHT; gz++) {
      for (let gx = 0; gx < MAP_WIDTH; gx++) {
        if (MAP_ROWS[gz][gx] === 'D') {
          const wallLeft = getTileKind(gx - 1, gz) === 'wall';
          const wallRight = getTileKind(gx + 1, gz) === 'wall';
          const axis: 'ns' | 'ew' = wallLeft && wallRight ? 'ns' : 'ew';
          doors.push({
            id: `door_f${floor}_${idx++}`,
            floor,
            gx,
            gz,
            axis,
            isOpen: false,
            openAmount: 0,
            locked: false,
            requiredKeyId: null,
            requiredKeyName: null,
            label: `Гермодверь · Эт.${floor + 1} · ${getSectorNameAt(gx, gz)}`,
            cooldownTimer: 0,
          });
        }
      }
    }
  }

  if (enableLocks && maxLockedDoors > 0) {
    let lockedCount = 0;
    const clampedMaxFloor = Math.max(0, Math.min(FLOOR_COUNT - 1, maxFloor));
    for (let floor = 0; floor <= clampedMaxFloor && lockedCount < maxLockedDoors; floor++) {
      const candidates = LOCKABLE_DOOR_COORDS.map((spec) => ({
        spec,
        door: doors.find((d) => d.floor === floor && d.gx === spec.gx && d.gz === spec.gz),
      })).filter((item): item is { spec: (typeof LOCKABLE_DOOR_COORDS)[number]; door: DoorEntity } =>
        Boolean(item.door)
      );
      if (candidates.length > 0) {
        const chosen = candidates[Math.floor(rng() * candidates.length)];
        const keyId = `key_f${floor}_${chosen.door.gx}_${chosen.door.gz}`;
        const fullKeyName = `${chosen.spec.keyName} (Эт.${floor + 1})`;
        chosen.door.locked = true;
        chosen.door.requiredKeyId = keyId;
        chosen.door.requiredKeyName = fullKeyName;
        lockedCount++;
      }
    }
  }

  return doors;
}

export interface VentGrateLinkSpec {
  gx: number;
  gz: number;
  axis: 'ns' | 'ew';
  doorCoords: readonly { gx: number; gz: number }[];
  roomLabel: string;
}

export const VENT_GRATE_LINKS: readonly VentGrateLinkSpec[] = [
  { gx: 1, gz: 3, axis: 'ns', doorCoords: [{ gx: 4, gz: 3 }], roomLabel: 'АРХИВ' },
  { gx: 15, gz: 3, axis: 'ns', doorCoords: [{ gx: 12, gz: 3 }], roomLabel: 'РЕАКТОР' },
  {
    gx: 8,
    gz: 2,
    axis: 'ew',
    doorCoords: [
      { gx: 4, gz: 3 },
      { gx: 12, gz: 3 },
    ],
    roomLabel: 'АРХИВ / РЕАКТОР',
  },
  { gx: 1, gz: 11, axis: 'ns', doorCoords: [{ gx: 3, gz: 11 }], roomLabel: 'МЕДОТСЕК' },
  { gx: 15, gz: 11, axis: 'ns', doorCoords: [{ gx: 13, gz: 11 }], roomLabel: 'КОЛЛЕКТОР' },
  {
    gx: 5,
    gz: 12,
    axis: 'ew',
    doorCoords: [
      { gx: 3, gz: 11 },
      { gx: 8, gz: 11 },
    ],
    roomLabel: 'МЕДОТСЕК / ШЛЮЗ',
  },
];

export function createInitialVentGrates(
  doors: readonly DoorEntity[],
  removedIds?: readonly string[]
): VentGrateEntity[] {
  const removedSet = new Set(removedIds ?? []);
  const grates: VentGrateEntity[] = [];

  for (let floor = 0; floor < FLOOR_COUNT; floor++) {
    for (const spec of VENT_GRATE_LINKS) {
      const linkedDoor = doors.find(
        (d) =>
          d.floor === floor &&
          d.requiredKeyId !== null &&
          spec.doorCoords.some((c) => c.gx === d.gx && c.gz === d.gz)
      );
      if (!linkedDoor) continue;
      const id = `grate_f${floor}_${spec.gx}_${spec.gz}`;
      const wp = gridToWorld(spec.gx, spec.gz);
      const removed = removedSet.has(id);
      grates.push({
        id,
        floor,
        gx: spec.gx,
        gz: spec.gz,
        x: wp.x,
        z: wp.z,
        axis: spec.axis,
        linkedDoorId: linkedDoor.id,
        linkedRoomLabel: spec.roomLabel,
        removed,
        removeProgress: removed ? 1 : 0,
      });
    }
  }
  return grates;
}

export function isVentBlockedByGrate(
  floor: number,
  gx: number,
  gz: number,
  ventGrates?: readonly VentGrateEntity[]
): boolean {
  if (!ventGrates || ventGrates.length === 0) return false;
  for (let i = 0; i < ventGrates.length; i++) {
    const g = ventGrates[i];
    if (!g.removed && g.floor === floor && g.gx === gx && g.gz === gz) {
      return true;
    }
  }
  return false;
}

const KEY_SPAWN_CANDIDATES: readonly GridCoord[] = [
  { gx: 7, gz: 7 }, // Dispatch West (clear of corner hospital bed)
  { gx: 9, gz: 6 }, // Dispatch NE
  { gx: 8, gz: 4 }, // North Corridor center
  { gx: 4, gz: 4 }, // North-West Corridor
  { gx: 12, gz: 4 }, // North-East Corridor
  { gx: 8, gz: 10 }, // South Corridor center
  { gx: 4, gz: 10 }, // South-West Corridor
  { gx: 12, gz: 10 }, // South-East Corridor
  { gx: 3, gz: 7 }, // West Gallery
  { gx: 13, gz: 7 }, // East Gallery
  { gx: 3, gz: 2 }, // Archive
  { gx: 13, gz: 2 }, // Reactor
  { gx: 2, gz: 12 }, // Medbay
  { gx: 14, gz: 12 }, // Collector
];

/**
 * Spawns physical keys for every locked door, guaranteed reachable from player spawn
 * BEFORE unlocking any locked doors or removing sealed vent grates (zero softlocks on every run!).
 */
export function createInitialKeys(
  doors: readonly DoorEntity[],
  rng: () => number = Math.random,
  ventGrates?: readonly VentGrateEntity[]
): KeyEntity[] {
  const lockedDoors = doors.filter((d) => d.locked && d.requiredKeyId);
  if (lockedDoors.length === 0) return [];

  const effectiveGrates = ventGrates ?? createInitialVentGrates(doors);
  // Build reachable set without opening locked doors or bypassing sealed vent grates
  const reachable = computeReachableTilesWithoutLockedDoors(doors, effectiveGrates);
  const pool: { floor: number; gx: number; gz: number }[] = [];
  for (let floor = 0; floor < FLOOR_COUNT; floor++) {
    for (const c of KEY_SPAWN_CANDIDATES) {
      if (reachable.has(gridKey3D(floor, c.gx, c.gz))) {
        pool.push({ floor, gx: c.gx, gz: c.gz });
      }
    }
  }

  const usedKeys = new Set<string>();
  const keys: KeyEntity[] = [];

  for (const door of lockedDoors) {
    // Prefer spawning the key on an accessible spot (may be same or different floor)
    const available = pool.filter((p) => !usedKeys.has(gridKey3D(p.floor, p.gx, p.gz)));
    const spot =
      available.length > 0
        ? available[Math.floor(rng() * available.length)]
        : { floor: 0, gx: 7, gz: 8 };
    usedKeys.add(gridKey3D(spot.floor, spot.gx, spot.gz));
    const wp = gridToWorld(spot.gx, spot.gz);
    keys.push({
      id: door.requiredKeyId!,
      name: door.requiredKeyName ?? `Ключ (Эт.${door.floor + 1})`,
      doorId: door.id,
      floor: spot.floor,
      gx: spot.gx,
      gz: spot.gz,
      x: wp.x + (rng() - 0.5) * 0.7,
      z: wp.z + (rng() - 0.5) * 0.7,
      sectorName: getSectorNameAt(spot.gx, spot.gz),
      collected: false,
    });
  }

  return keys;
}

export function createInitialLockers(): LockerEntity[] {
  const specs: Array<{ gx: number; gz: number; dir: 'N' | 'S' | 'E' | 'W' }> = [
    { gx: 6, gz: 8, dir: 'E' }, // Dispatch West wall (near spawn)
    { gx: 1, gz: 2, dir: 'E' }, // Archive West wall
    { gx: 15, gz: 2, dir: 'W' }, // Reactor East wall
    { gx: 1, gz: 6, dir: 'E' }, // West Gallery (clear of gx=2 stairs)
    { gx: 15, gz: 6, dir: 'W' }, // East Gallery (clear of gx=14 stairs)
    { gx: 1, gz: 13, dir: 'E' }, // Medbay West wall
    { gx: 15, gz: 13, dir: 'W' }, // Collector East wall
    { gx: 10, gz: 13, dir: 'W' }, // Quarantine East wall
  ];

  const lockers: LockerEntity[] = [];
  let idx = 1;
  for (let floor = 0; floor < FLOOR_COUNT; floor++) {
    for (const s of specs) {
      const center = gridToWorld(s.gx, s.gz);
      const wallOffset = TILE_SIZE * 0.36;
      const exitOffset = 0.78;
      let x = center.x;
      let z = center.z;
      let exitX = center.x;
      let exitZ = center.z;
      let facingYaw = 0;

      if (s.dir === 'E') {
        x = center.x - wallOffset;
        exitX = x + exitOffset;
        facingYaw = -Math.PI / 2;
      } else if (s.dir === 'W') {
        x = center.x + wallOffset;
        exitX = x - exitOffset;
        facingYaw = Math.PI / 2;
      } else if (s.dir === 'S') {
        z = center.z - wallOffset;
        exitZ = z + exitOffset;
        facingYaw = Math.PI;
      } else {
        z = center.z + wallOffset;
        exitZ = z - exitOffset;
        facingYaw = 0;
      }

      lockers.push({
        id: `locker_f${floor}_${idx++}`,
        floor,
        gx: s.gx,
        gz: s.gz,
        x,
        z,
        facingYaw,
        exitX,
        exitZ,
      });
    }
  }
  return lockers;
}

// 8 compact bunker wings (3 candidate spots each):
// Normal spawns 4 fuses distributed across ALL 3 floors; Hard/Nightmare spawns 8 fuses across ALL 3 floors!
export const FUSE_WING_POOLS: readonly (readonly GridCoord[])[] = [
  // Wing 0: NW Archive West
  [
    { gx: 1, gz: 1 },
    { gx: 2, gz: 2 },
    { gx: 3, gz: 1 },
  ],
  // Wing 1: NW Archive East
  [
    { gx: 6, gz: 1 },
    { gx: 7, gz: 2 },
    { gx: 5, gz: 2 },
  ],
  // Wing 2: NE Reactor West
  [
    { gx: 9, gz: 1 },
    { gx: 10, gz: 2 },
    { gx: 11, gz: 1 },
  ],
  // Wing 3: NE Reactor East
  [
    { gx: 15, gz: 1 },
    { gx: 14, gz: 2 },
    { gx: 13, gz: 1 },
  ],
  // Wing 4: SW Medbay
  [
    { gx: 1, gz: 12 },
    { gx: 3, gz: 13 },
    { gx: 4, gz: 12 },
  ],
  // Wing 5: SE Collector
  [
    { gx: 15, gz: 12 },
    { gx: 13, gz: 13 },
    { gx: 12, gz: 12 },
  ],
  // Wing 6: S Quarantine Airlock
  [
    { gx: 6, gz: 12 },
    { gx: 10, gz: 12 },
    { gx: 7, gz: 13 },
  ],
  // Wing 7: Side Galleries
  [
    { gx: 3, gz: 6 },
    { gx: 13, gz: 6 },
    { gx: 4, gz: 8 },
  ],
];

export interface CrateSpotSpec {
  gx: number;
  gz: number;
  ox: number;
  oz: number;
  yaw: number;
}

export const CRATE_SPAWN_SPOTS: readonly CrateSpotSpec[] = [
  { gx: 7, gz: 8, ox: -0.85, oz: 0.78, yaw: 0.18 }, // Dispatch SW
  { gx: 9, gz: 8, ox: 0.85, oz: 0.78, yaw: -0.24 }, // Dispatch SE
  { gx: 7, gz: 1, ox: 0.82, oz: -0.88, yaw: 0.35 }, // Archive NE
  { gx: 2, gz: 1, ox: -0.65, oz: -0.88, yaw: 0.12 }, // Archive NW
  { gx: 9, gz: 1, ox: -0.82, oz: -0.88, yaw: -0.15 }, // Reactor NW
  { gx: 14, gz: 1, ox: 0.65, oz: -0.88, yaw: 0.22 }, // Reactor NE
  { gx: 4, gz: 6, ox: 0.82, oz: -0.65, yaw: 0.25 }, // West Gallery alcove
  { gx: 12, gz: 6, ox: -0.82, oz: -0.65, yaw: -0.22 }, // East Gallery alcove
  { gx: 4, gz: 13, ox: 0.82, oz: 0.85, yaw: 0.3 }, // Medbay SE
  { gx: 2, gz: 13, ox: -0.65, oz: 0.85, yaw: -0.18 }, // Medbay SW
  { gx: 12, gz: 13, ox: -0.82, oz: 0.85, yaw: 0.2 }, // Collector SW
  { gx: 14, gz: 13, ox: 0.65, oz: 0.85, yaw: -0.32 }, // Collector SE
];

/** Indices into FUSE_WING_POOLS corresponding strictly to named bunker rooms (АРХИВ, РЕАКТОР, МЕДОТСЕК, КОЛЛЕКТОР). */
export const ROOM_FUSE_WING_INDICES: readonly number[] = [0, 1, 2, 3, 4, 5];

/**
 * Randomly scatters fuses across active floors.
 * Whenever >= 3 fuses are required (Night 2, 3, 4, Coop, Hard/Nightmare),
 * the 3rd fuse (fuse_3) ALWAYS spawns on Floor 3 (floor === 2) inside a room.
 */
export function createInitialFuses(
  difficulty: Difficulty = 'normal',
  rng: () => number = Math.random,
  overrideCount?: number,
  maxFloor = FLOOR_COUNT - 1
): FuseEntity[] {
  const requiredCount =
    typeof overrideCount === 'number'
      ? Math.max(1, Math.min(FUSE_WING_POOLS.length, overrideCount))
      : difficulty === 'nightmare'
        ? 8
        : difficulty === 'hard'
          ? 6
          : 4;
  const effectiveMaxFloor = requiredCount >= 3 ? Math.max(2, maxFloor) : maxFloor;
  const activeFloorCount = Math.max(1, Math.min(FLOOR_COUNT, effectiveMaxFloor + 1));

  // Shuffle all wing indices cleanly for varied layouts
  const allWings = FUSE_WING_POOLS.map((_, i) => i);
  for (let i = allWings.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [allWings[i], allWings[j]] = [allWings[j], allWings[i]];
  }

  let chosenWings: number[];
  const floorAssignments = new Array<number>(requiredCount).fill(0);

  if (requiredCount >= 3) {
    // Pick a room wing strictly for fuse_3 on Floor 3 (floor === 2)
    const roomWingIdx =
      ROOM_FUSE_WING_INDICES[Math.floor(rng() * ROOM_FUSE_WING_INDICES.length)];
    const otherWings = allWings.filter((w) => w !== roomWingIdx);
    chosenWings = [];
    for (let i = 0; i < requiredCount; i++) {
      if (i === 2) {
        chosenWings.push(roomWingIdx);
      } else {
        chosenWings.push(otherWings.shift() ?? allWings[i % allWings.length]);
      }
    }

    // Guarantee fuse_3 is on Floor 3 (index 2) and ensure Floor 1 (0) & Floor 2 (1) also get fuses
    floorAssignments[2] = 2;
    const otherSlots = Array.from({ length: requiredCount }, (_, i) => i).filter((i) => i !== 2);
    for (let i = otherSlots.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [otherSlots[i], otherSlots[j]] = [otherSlots[j], otherSlots[i]];
    }
    const baseOtherFloors = [0, 1];
    otherSlots.forEach((slotIdx, order) => {
      floorAssignments[slotIdx] =
        order < baseOtherFloors.length
          ? baseOtherFloors[order]
          : Math.floor(rng() * activeFloorCount);
    });
  } else {
    chosenWings = allWings.slice(0, requiredCount);
    for (let i = 0; i < requiredCount; i++) {
      floorAssignments[i] = i < activeFloorCount ? i : Math.floor(rng() * activeFloorCount);
    }
    for (let i = floorAssignments.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [floorAssignments[i], floorAssignments[j]] = [floorAssignments[j], floorAssignments[i]];
    }
  }

  return chosenWings.map((wingIdx, idx) => {
    const pool = FUSE_WING_POOLS[wingIdx];
    const pick = Math.min(pool.length - 1, Math.floor(rng() * pool.length));
    const spot = pool[pick];
    const floor = floorAssignments[idx];
    const p = gridToWorld(spot.gx, spot.gz);
    return {
      id: `fuse_${idx + 1}`,
      floor,
      gx: spot.gx,
      gz: spot.gz,
      x: p.x,
      z: p.z,
      sectorName: getSectorNameAt(spot.gx, spot.gz),
      collected: false,
    };
  });
}

/**
 * Spawns randomized supply crates across all 3 floors (8 crates per floor = 24 total),
 * keeping battery scarcity tense ("не много и не мало").
 */
export function createInitialCrates(
  fuses: readonly FuseEntity[],
  difficulty: Difficulty = 'normal',
  rng: () => number = Math.random
): CrateEntity[] {
  const occupied = new Set(fuses.map((f) => gridKey3D(f.floor, f.gx, f.gz)));
  const crates: CrateEntity[] = [];
  let idx = 1;

  for (let floor = 0; floor < FLOOR_COUNT; floor++) {
    const candidates = CRATE_SPAWN_SPOTS.filter((c) => !occupied.has(gridKey3D(floor, c.gx, c.gz)));
    // Shuffle & take 8 random crates per floor (always keeping Dispatch SW on Floor 0 accessible if free)
    const shuffled = [...candidates];
    for (let i = shuffled.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }
    const picked = shuffled.slice(0, 7);
    for (const spot of picked) {
      const p = gridToWorld(spot.gx, spot.gz);
      crates.push({
        id: `crate_${idx++}`,
        floor,
        gx: spot.gx,
        gz: spot.gz,
        x: p.x + spot.ox,
        z: p.z + spot.oz,
        yaw: spot.yaw,
        sectorName: getSectorNameAt(spot.gx, spot.gz),
        isOpen: false,
        openAmount: 0,
        hasBattery: rng() < BATTERY_CRATE_CHANCE,
        batteryCollected: false,
      });
    }
  }

  // Balance guardrails across 3 floors
  const minBatteries = difficulty === 'easy' ? 12 : difficulty === 'nightmare' ? 9 : 8;
  const maxBatteries = difficulty === 'easy' ? 17 : difficulty === 'nightmare' ? 14 : 13;
  let count = crates.filter((c) => c.hasBattery).length;

  if (count < minBatteries) {
    const empties = crates.filter((c) => !c.hasBattery);
    while (count < minBatteries && empties.length > 0) {
      const i = Math.floor(rng() * empties.length);
      empties[i].hasBattery = true;
      empties.splice(i, 1);
      count++;
    }
  } else if (count > maxBatteries) {
    const fulls = crates.filter((c) => c.hasBattery);
    while (count > maxBatteries && fulls.length > 0) {
      const i = Math.floor(rng() * fulls.length);
      fulls[i].hasBattery = false;
      fulls.splice(i, 1);
      count--;
    }
  }

  return crates;
}

const SAFE_ARCHIVE_SPOTS: readonly { gx: number; gz: number; ox: number; oz: number; yaw: number }[] = [
  { gx: 4, gz: 1, ox: 0.0, oz: -1.12, yaw: 0 }, // Archive North wall center (between shelving racks)
  { gx: 6, gz: 1, ox: 0.0, oz: -1.12, yaw: 0 }, // Archive North-East wall
  { gx: 2, gz: 1, ox: 0.55, oz: -1.12, yaw: 0 }, // Archive North-West wall
];

/**
 * Spawns the heavy Soviet Code Safe (holding Keycard #1) inside «АРХИВ» on Этаж 2 (floor 1
 * when unlocked, or floor 0 in single-floor chapters) with a fresh 4-digit PIN every run.
 */
export function createInitialCodeSafe(
  fuses: readonly FuseEntity[],
  crates: readonly CrateEntity[],
  rng: () => number = Math.random,
  maxFloor = FLOOR_COUNT - 1
): CodeSafeEntity {
  const occupied = new Set<string>([
    ...fuses.map((f) => gridKey3D(f.floor, f.gx, f.gz)),
    ...crates.map((c) => gridKey3D(c.floor, c.gx, c.gz)),
  ]);

  const targetFloor = maxFloor >= 1 ? 1 : 0;
  const freeInArchive = SAFE_ARCHIVE_SPOTS.filter(
    (spot) => !occupied.has(gridKey3D(targetFloor, spot.gx, spot.gz))
  );
  const chosenSpot = freeInArchive[0] ?? SAFE_ARCHIVE_SPOTS[0];

  const wp = gridToWorld(chosenSpot.gx, chosenSpot.gz);
  const pinNum = 1000 + Math.floor(rng() * 9000);
  const code = String(pinNum);

  return {
    id: 'code_safe_1',
    floor: targetFloor,
    gx: chosenSpot.gx,
    gz: chosenSpot.gz,
    x: wp.x + chosenSpot.ox,
    z: wp.z + chosenSpot.oz,
    yaw: chosenSpot.yaw,
    sectorName: getSectorNameAt(chosenSpot.gx, chosenSpot.gz),
    code,
    unlocked: false,
    openAmount: 0,
    keycardCollected: false,
  };
}

/**
 * Spawns Keycard #2 («Ключ-карта Б») hidden randomly inside one of the crawlable
 * metallic ventilation ducts across the 3 floors!
 */
export function createInitialVentKeycard(
  rng: () => number = Math.random,
  maxFloor = FLOOR_COUNT - 1
): KeycardEntity {
  const vents = getVentTiles();
  const activeFloors = Math.max(1, Math.min(FLOOR_COUNT, maxFloor + 1));
  const floor = Math.floor(rng() * activeFloors);
  const spot = vents[Math.floor(rng() * vents.length)] ?? { gx: 8, gz: 2 };
  const wp = gridToWorld(spot.gx, spot.gz);
  return {
    id: 'card_vent',
    name: 'Ключ-карта доступа Б (Вентиляция)',
    floor,
    gx: spot.gx,
    gz: spot.gz,
    x: wp.x,
    z: wp.z,
    sectorName: `ВЕНТИЛЯЦИЯ · ЭТ.${floor + 1}`,
    collected: false,
  };
}

const NOTE_RANDOM_SPOTS: readonly GridCoord[] = [
  { gx: 5, gz: 1 },
  { gx: 11, gz: 1 },
  { gx: 3, gz: 12 },
  { gx: 13, gz: 12 },
  { gx: 8, gz: 12 },
  { gx: 4, gz: 4 },
  { gx: 12, gz: 4 },
  { gx: 4, gz: 10 },
  { gx: 12, gz: 10 },
];

export function createInitialNotes(
  safe?: CodeSafeEntity,
  rng: () => number = Math.random,
  maxFloor = FLOOR_COUNT - 1
): FieldNoteContent[] {
  const hasSafe = Boolean(safe);
  const safeCode = safe ? safe.code : '4289';
  const safeFloorLabel = safe ? `Этаж ${safe.floor + 1}` : 'Этаж 2';
  const safeSectorLabel = safe ? safe.sectorName : 'АРХИВ';
  const clampedMaxFloor = Math.max(0, Math.min(FLOOR_COUNT - 1, maxFloor));

  // Pick randomized floor + location for notes 2..6 within accessible floors (Note 1 always near Floor 0 Dispatch)
  const pool: { floor: number; gx: number; gz: number }[] = [];
  for (let floor = 0; floor <= clampedMaxFloor; floor++) {
    for (const c of NOTE_RANDOM_SPOTS) {
      pool.push({ floor, gx: c.gx, gz: c.gz });
    }
  }
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }

  const pickSpot = (fallbackFloor: number, fallbackGx: number, fallbackGz: number) => {
    const item = pool.pop();
    return item ?? { floor: Math.min(fallbackFloor, clampedMaxFloor), gx: fallbackGx, gz: fallbackGz };
  };

  const s2 = pickSpot(0, 5, 1);
  const s3 = pickSpot(1, 11, 1);
  const s4 = pickSpot(1, 3, 12);
  const s5 = pickSpot(2, 13, 12);
  const s6 = pickSpot(2, 8, 12);

  const notes: Array<Omit<FieldNoteContent, 'x' | 'z' | 'read'>> = [
    {
      id: 'note_1',
      number: 1,
      title: 'Памятка дежурного смены',
      date: '14.11.1989 · 03:18',
      author: 'Инженер В. Кравцов',
      sectorName: 'ДИСПЕТЧЕРСКАЯ',
      floor: 0,
      gx: 10,
      gz: 7,
      body: [
        'Свет вырубило по всем трём ярусам. Чтобы открыть южный шлюз, вставь предохранители в щиток и приложи ключ-карты.',
        hasSafe
          ? `Карта А в сейфе (${safeFloorLabel}, «${safeSectorLabel}»), код — ${safeCode}. Вторая у электрика в вентиляции.`
          : 'Для запуска шлюза найди предохранители в крыльях первого этажа и вставь их в щиток.',
        'Оно не видит сквозь стены. Туши фонарь [F] и пригибайся [C]; бутылками [Q/G], радио и ТВ [E] можно отвлечь его от маршрута.',
      ],
    },
    {
      id: 'note_2',
      number: 2,
      title: 'Выписка по проекту «ЭХО-42»',
      date: '13.11.1989 · 21:40',
      author: 'С. н. с. Е. Сорокина',
      sectorName: getSectorNameAt(s2.gx, s2.gz),
      floor: s2.floor,
      gx: s2.gx,
      gz: s2.gz,
      body: [
        'После прорыва изолятора №4 объект ушёл в галереи. На инфразвуке 42 Гц он реагирует на любой резкий шум и луч фонаря.',
        'Включившийся телевизор, радио или звон стекла сбивают ему поиск. Четыре архивные кассеты лежат по секторам — их можно прогнать на деке в Диспетчерской.',
      ],
    },
    {
      id: 'note_3',
      number: 3,
      title: 'Записка техника по доступу',
      date: '14.11.1989 · 01:05',
      author: 'Техник П. Громов',
      sectorName: getSectorNameAt(s3.gx, s3.gz),
      floor: s3.floor,
      gx: s3.gx,
      gz: s3.gz,
      body: [
        hasSafe
          ? `Если связь не поднимется: сейф с картой А в секторе «${safeSectorLabel}» (${safeFloorLabel}), код ${safeCode}.`
          : 'Проверяй ящики и отсеки на всём ярусе: на 2-м этаже в «АРХИВЕ» хранится тяжёлый кодовый сейф с допуском.',
        'Батарейки лежат в ящиках снабжения и на столах — подзарядить фонарь можно только реальной батарейкой [R].',
      ],
    },
    {
      id: 'note_4',
      number: 4,
      title: 'Запись из медотсека',
      date: '14.11.1989 · 02:33',
      author: 'Врач Л. Морозова',
      sectorName: getSectorNameAt(s4.gx, s4.gz),
      floor: s4.floor,
      gx: s4.gx,
      gz: s4.gz,
      body: [
        'Савинов еле дотянул до шкафа [E] — правая нога у твари перебита, но бросается она резко. Замри внутри и следи за дыханием.',
        'Иногда оно уходит под потолок или в узкую вентиляцию [C] — не задерживайся в проходах, если лампы начали мигать.',
      ],
    },
    {
      id: 'note_5',
      number: 5,
      title: 'Листок из коллектора',
      date: '14.11.1989 · 03:49',
      author: 'Неизвестный сотрудник',
      sectorName: getSectorNameAt(s5.gx, s5.gz),
      floor: s5.floor,
      gx: s5.gx,
      gz: s5.gz,
      body: [
        'Этажи как под копирку — на 2-м и 3-м без фонаря легко перепутать поворот. Я слышал, как оно замирало прямо за углом и ждало шагов.',
        'Собери предохранители, подними щиток в Диспетчерской и беги к южному шлюзу с двумя картами.',
      ],
    },
    {
      id: 'note_6',
      number: 6,
      title: 'Обрывок журнала телеметрии',
      date: '14.11.1989 · 00:42',
      author: 'Оператор И. Белов',
      sectorName: getSectorNameAt(s6.gx, s6.gz),
      floor: s6.floor,
      gx: s6.gx,
      gz: s6.gz,
      body: [
        hasSafe
          ? `Датчики видят тварь между ярусами у обеих лестниц. Код сейфа записал на край: ${safeCode} (${safeFloorLabel}, «${safeSectorLabel}»).`
          : 'Датчики видят тварь между ярусами у обеих лестниц. Передвижение без бега больше не гарантирует отрыв.',
        'Не теряй схему комплекса [M] — на ней отмечены лестничные марши, двери и вентиляционные короба.',
      ],
    },
  ];

  return notes.map((n) => {
    const p = gridToWorld(n.gx, n.gz);
    return {
      ...n,
      x: p.x + 0.55,
      z: p.z - 0.55,
      read: false,
    };
  });
}

/**
 * Spawns finite survival consumables (sandwiches, energy drinks «Заряд-4», throwable glass bottles,
 * spare batteries) and 4 collectible archival VHS tapes across the bunker floors.
 */
export function createInitialWorldPickups(
  maxFloor = FLOOR_COUNT - 1,
  chapterId: ChapterId = 1
): WorldPickupEntity[] {
  const clampedMaxFloor = Math.max(0, Math.min(FLOOR_COUNT - 1, maxFloor));
  const chapterTapes = getVideoTapesForChapter(chapterId);

  const specs: Array<{
    id: string;
    kind: WorldPickupEntity['kind'];
    label: string;
    floor: number;
    gx: number;
    gz: number;
    ox: number;
    oz: number;
    tapeId?: string;
  }> = [
    // Floor 0 — Immediate tactical items in/around Dispatch, Archive, Reactor, Medbay
    { id: 'pickup_bottle_0', kind: 'bottle', label: 'Стеклянная бутылка', floor: 0, gx: 7, gz: 7, ox: -0.65, oz: -0.4 },
    { id: 'pickup_sandwich_0', kind: 'sandwich', label: 'Бутерброд смены', floor: 0, gx: 6, gz: 7, ox: 0.45, oz: 0.55 },
    { id: 'pickup_energy_0', kind: 'energy_drink', label: 'Энергетик «Заряд-4»', floor: 0, gx: 12, gz: 2, ox: 0.55, oz: -0.35 },
    { id: 'pickup_bottle_1', kind: 'bottle', label: 'Стеклянная бутылка', floor: 0, gx: 4, gz: 4, ox: -0.5, oz: 0.6 },
    { id: 'pickup_sandwich_1', kind: 'sandwich', label: 'Бутерброд смены', floor: 0, gx: 3, gz: 12, ox: -0.45, oz: 0.35 },
    { id: 'pickup_battery_0', kind: 'battery', label: 'Батарейка «Элемент-373»', floor: 0, gx: 13, gz: 12, ox: 0.4, oz: 0.45 },

    // Floor 1 — Mid-tier consumables
    { id: 'pickup_energy_1', kind: 'energy_drink', label: 'Энергетик «Заряд-4»', floor: 1, gx: 8, gz: 7, ox: -0.55, oz: 0.4 },
    { id: 'pickup_bottle_2', kind: 'bottle', label: 'Стеклянная бутылка', floor: 1, gx: 4, gz: 2, ox: 0.5, oz: -0.4 },
    { id: 'pickup_sandwich_2', kind: 'sandwich', label: 'Бутерброд смены', floor: 1, gx: 12, gz: 10, ox: 0.45, oz: -0.5 },
    { id: 'pickup_battery_1', kind: 'battery', label: 'Батарейка «Элемент-373»', floor: 1, gx: 3, gz: 7, ox: 0.5, oz: 0.35 },

    // Floor 2 — Upper-tier consumables
    { id: 'pickup_energy_2', kind: 'energy_drink', label: 'Энергетик «Заряд-4»', floor: 2, gx: 4, gz: 1, ox: 0.6, oz: 0.35 },
    { id: 'pickup_bottle_3', kind: 'bottle', label: 'Стеклянная бутылка', floor: 2, gx: 13, gz: 7, ox: -0.45, oz: 0.45 },
    { id: 'pickup_sandwich_3', kind: 'sandwich', label: 'Бутерброд смены', floor: 2, gx: 8, gz: 12, ox: -0.5, oz: -0.4 },

    // 4 Collectible Chapter-Specific Archival VHS Video Tapes
    {
      id: 'pickup_tape_1',
      kind: 'tape',
      label: chapterTapes[0].title,
      floor: 0,
      gx: 10,
      gz: 6,
      ox: 0.52,
      oz: 0.45,
      tapeId: chapterTapes[0].id,
    },
    {
      id: 'pickup_tape_2',
      kind: 'tape',
      label: chapterTapes[1].title,
      floor: 0,
      gx: 3,
      gz: 1,
      ox: -0.35,
      oz: 0.5,
      tapeId: chapterTapes[1].id,
    },
    {
      id: 'pickup_tape_3',
      kind: 'tape',
      label: chapterTapes[2].title,
      floor: Math.min(1, clampedMaxFloor),
      gx: 2,
      gz: 13,
      ox: 0.55,
      oz: -0.45,
      tapeId: chapterTapes[2].id,
    },
    {
      id: 'pickup_tape_4',
      kind: 'tape',
      label: chapterTapes[3].title,
      floor: Math.min(2, clampedMaxFloor),
      gx: 14,
      gz: 1,
      ox: -0.5,
      oz: 0.5,
      tapeId: chapterTapes[3].id,
    },
  ];

  const pickups: WorldPickupEntity[] = [];
  for (const s of specs) {
    if (s.floor > clampedMaxFloor && s.kind !== 'tape') continue;
    const p = gridToWorld(s.gx, s.gz);
    pickups.push({
      id: s.id,
      kind: s.kind,
      label: s.label,
      floor: s.floor,
      gx: s.gx,
      gz: s.gz,
      x: p.x + s.ox,
      z: p.z + s.oz,
      sectorName: getSectorNameAt(s.gx, s.gz),
      collected: false,
      tapeId: s.tapeId,
    });
  }
  return pickups;
}

/**
 * Spawns interactive environmental distractions (Soviet CRT TVs, shortwave Radios, and breakable glass bottles)
 * inspired by stealth-horror lures so players can actively pull the Stalker away from patrol routes.
 */
export function createInitialDistractions(): DistractionDeviceEntity[] {
  const perFloorSpecs: Array<{
    key: string;
    kind: DistractionDeviceEntity['kind'];
    label: string;
    gx: number;
    gz: number;
    ox: number;
    oz: number;
    yaw: number;
    noiseRadius: number;
  }> = [
    {
      key: 'tv_north',
      kind: 'tv',
      label: 'Телевизор «Горизонт»',
      gx: 7,
      gz: 4,
      ox: 0.0,
      oz: -1.18,
      yaw: 0,
      noiseRadius: 24.5,
    },
    {
      key: 'radio_archive',
      kind: 'radio',
      label: 'Радиоприёмник «ВЭФ-202»',
      gx: 5,
      gz: 2,
      ox: 0.88,
      oz: 0.92,
      yaw: Math.PI,
      noiseRadius: 22.5,
    },
    {
      key: 'tv_medbay',
      kind: 'tv',
      label: 'Телевизор «Рубин»',
      gx: 4,
      gz: 13,
      ox: 0.0,
      oz: 1.16,
      yaw: Math.PI,
      noiseRadius: 24.5,
    },
    {
      key: 'radio_reactor',
      kind: 'radio',
      label: 'Радиоприёмник «Океан»',
      gx: 11,
      gz: 2,
      ox: -0.78,
      oz: 0.92,
      yaw: Math.PI,
      noiseRadius: 22.5,
    },
    {
      key: 'breakable_south',
      kind: 'breakable',
      label: 'Ящик со склянками',
      gx: 11,
      gz: 10,
      ox: 0.65,
      oz: 1.05,
      yaw: Math.PI,
      noiseRadius: 25.0,
    },
    {
      key: 'breakable_west',
      kind: 'breakable',
      label: 'Стеклянные колбы',
      gx: 4,
      gz: 8,
      ox: 0.95,
      oz: 0.25,
      yaw: -Math.PI / 2,
      noiseRadius: 25.0,
    },
  ];

  const devices: DistractionDeviceEntity[] = [];
  for (let floor = 0; floor < FLOOR_COUNT; floor++) {
    for (const spec of perFloorSpecs) {
      const p = gridToWorld(spec.gx, spec.gz);
      devices.push({
        id: `dist_f${floor}_${spec.key}`,
        kind: spec.kind,
        label: spec.label,
        floor,
        gx: spec.gx,
        gz: spec.gz,
        x: p.x + spec.ox,
        z: p.z + spec.oz,
        yaw: spec.yaw,
        sectorName: getSectorNameAt(spec.gx, spec.gz),
        active: false,
        activeTimer: 0,
        broken: false,
        noiseRadius: spec.noiseRadius,
        pulseCooldown: 0,
      });
    }
  }
  return devices;
}

export const RED_EMERGENCY_LAMP_BOOST = 1.18;

export function createBunkerLamps(): LampDef[] {
  const coords: Array<{ gx: number; gz: number; color: number; intensity: number; emergency?: boolean }> = [
    // Dispatch Hub (warm welcoming amber industrial light)
    { gx: 8, gz: 7, color: 0xf2c26b, intensity: 8.8 },
    { gx: 6, gz: 6, color: 0xe3b15c, intensity: 6.4 },
    { gx: 10, gz: 6, color: 0xe3b15c, intensity: 6.4 },
    // North Corridor (cold industrial fluorescent contrast + localized red emergency sconces)
    { gx: 4, gz: 4, color: 0xb6d4c8, intensity: 6.6 },
    { gx: 6, gz: 4, color: 0xc92a2a, intensity: 4.1, emergency: true },
    { gx: 8, gz: 4, color: 0xe8bc66, intensity: 7.2 },
    { gx: 10, gz: 4, color: 0xc92a2a, intensity: 4.1, emergency: true },
    { gx: 12, gz: 4, color: 0xf0b254, intensity: 6.8 },
    // Stairwell bays (clear vertical landmark lighting)
    { gx: 2, gz: 7, color: 0xebb968, intensity: 7.4 },
    { gx: 14, gz: 7, color: 0xebb968, intensity: 7.4 },
    // NW Archive + Red emergency warning near vent alcove
    { gx: 2, gz: 2, color: 0xc82828, intensity: 3.9, emergency: true },
    { gx: 4, gz: 1, color: 0xb4d1b8, intensity: 7.0 },
    // NE Reactor + Red containment alert beacon
    { gx: 12, gz: 1, color: 0xf2a74b, intensity: 7.8 },
    { gx: 14, gz: 2, color: 0xd02c2c, intensity: 4.2, emergency: true },
    // South Corridor + Red emergency markers
    { gx: 4, gz: 10, color: 0xb0cfc4, intensity: 6.6 },
    { gx: 6, gz: 10, color: 0xc92a2a, intensity: 4.0, emergency: true },
    { gx: 8, gz: 10, color: 0xe8bc66, intensity: 7.2 },
    { gx: 10, gz: 10, color: 0xc92a2a, intensity: 4.1, emergency: true },
    { gx: 12, gz: 10, color: 0xa5c2d1, intensity: 6.6 },
    // SW Medbay + Red emergency light
    { gx: 3, gz: 12, color: 0xb6e3d8, intensity: 7.4 },
    { gx: 1, gz: 13, color: 0xc92a2a, intensity: 3.8, emergency: true },
    // S Quarantine Airlock (Primary red airlock beacon)
    { gx: 8, gz: 13, color: 0xdc3838, intensity: 8.2, emergency: true },
    // SE Flooded Collector + Red emergency light
    { gx: 13, gz: 12, color: 0x97bdd4, intensity: 7.2 },
    { gx: 15, gz: 13, color: 0xc92a2a, intensity: 3.8, emergency: true },
  ];

  const lamps: LampDef[] = [];
  let idx = 1;
  for (let floor = 0; floor < FLOOR_COUNT; floor++) {
    for (const c of coords) {
      const p = gridToWorld(c.gx, c.gz);
      const intensity = c.emergency ? c.intensity * RED_EMERGENCY_LAMP_BOOST : c.intensity;
      lamps.push({
        id: `lamp_f${floor}_${idx++}`,
        floor,
        x: p.x,
        z: p.z,
        color: c.color,
        baseIntensity: intensity,
        flickerSeed: idx * 1.73 + floor * 3.17,
        isEmergency: c.emergency,
      });
    }
  }
  return lamps;
}

/**
 * Checks whether a grid cell on `floor` is passable for BFS pathfinding.
 */
export function isTileWalkable(
  gx: number,
  gz: number,
  doors: readonly DoorEntity[],
  ignoreDoors = false,
  floor = 0,
  allowVents = true,
  respectLockedDoors = false,
  ventGrates?: readonly VentGrateEntity[]
): boolean {
  const kind = getTileKind(gx, gz);
  if (kind === 'wall' || kind === 'exit') return false;
  if (kind === 'vent') {
    if (!allowVents) return false;
    if (isVentBlockedByGrate(floor, gx, gz, ventGrates)) return false;
    return true;
  }
  if (kind === 'door') {
    const door = doors.find((d) => d.floor === floor && d.gx === gx && d.gz === gz);
    if (respectLockedDoors && door && door.locked) return false;
    if (ignoreDoors) return true;
    return door ? door.openAmount > 0.65 : false;
  }
  return true;
}

/**
 * Computes all 3D grid keys reachable from Floor 0 spawn without opening any locked doors
 * or passing through sealed ventilation grates.
 */
export function computeReachableTilesWithoutLockedDoors(
  doors: readonly DoorEntity[],
  ventGrates?: readonly VentGrateEntity[]
): Set<string> {
  const visited = new Set<string>();
  const start = { floor: 0, gx: PLAYER_SPAWN_GRID.gx, gz: PLAYER_SPAWN_GRID.gz };
  const startKey = gridKey3D(start.floor, start.gx, start.gz);
  visited.add(startKey);
  const queue: Array<{ floor: number; gx: number; gz: number }> = [start];

  const dirs = [
    { dx: 1, dz: 0 },
    { dx: -1, dz: 0 },
    { dx: 0, dz: 1 },
    { dx: 0, dz: -1 },
  ];

  let head = 0;
  while (head < queue.length) {
    const cur = queue[head++];
    for (const d of dirs) {
      const nx = cur.gx + d.dx;
      const nz = cur.gz + d.dz;
      const nk = gridKey3D(cur.floor, nx, nz);
      if (visited.has(nk)) continue;
      if (!isValidStairHorizontalStep(cur.floor, cur.gx, cur.gz, nx, nz)) continue;
      if (!isTileWalkable(nx, nz, doors, true, cur.floor, true, true, ventGrates)) continue;
      visited.add(nk);
      queue.push({ floor: cur.floor, gx: nx, gz: nz });
    }
    // Stairwell vertical transitions
    for (const st of STAIRWELLS) {
      if (cur.gx !== st.gx) continue;
      if (cur.floor === st.bottomFloor && cur.gz === st.rampStartGz) {
        const nk = gridKey3D(st.topFloor, st.gx, st.rampEndGz);
        if (!visited.has(nk)) {
          visited.add(nk);
          queue.push({ floor: st.topFloor, gx: st.gx, gz: st.rampEndGz });
        }
      } else if (cur.floor === st.topFloor && cur.gz === st.rampEndGz) {
        const nk = gridKey3D(st.bottomFloor, st.gx, st.rampStartGz);
        if (!visited.has(nk)) {
          visited.add(nk);
          queue.push({ floor: st.bottomFloor, gx: st.gx, gz: st.rampStartGz });
        }
      }
    }
  }
  return visited;
}

export interface WorldObstacleContext {
  crates?: readonly CrateEntity[];
  fuses?: readonly FuseEntity[];
  codeSafe?: CodeSafeEntity | null;
  lockers?: readonly LockerEntity[];
  notes?: readonly FieldNoteContent[];
  distractions?: readonly DistractionDeviceEntity[];
  ventGrates?: readonly VentGrateEntity[];
  ignoreLockerId?: string | null;
  entityY?: number;
}

const CORNER_CRATE_SPECS = [
  { gx: 6, gz: 6, ox: -1.12, oz: -1.08, rot: 0.14 },
  { gx: 10, gz: 6, ox: 1.1, oz: -1.08, rot: -0.22 },
  { gx: 1, gz: 1, ox: -1.1, oz: -1.05, rot: 0.08 },
  { gx: 15, gz: 1, ox: 1.1, oz: -1.05, rot: -0.18 },
] as const;

const DRUM_SPECS = [
  { gx: 15, gz: 2, ox: 0.95, oz: -0.95 },
  { gx: 1, gz: 2, ox: -0.95, oz: 0.9 },
  { gx: 1, gz: 13, ox: -0.95, oz: 0.95 },
  { gx: 15, gz: 13, ox: 0.95, oz: 0.95 },
  { gx: 6, gz: 8, ox: -0.95, oz: 0.95 },
] as const;

/**
 * Projects continuous world-space (x, z) coordinates 1:1 onto the tactical bunker blueprint SVG.
 * Grid tile (gx, gz) spans [gx*cell, (gx+1)*cell] with tile center at (gx*TILE_SIZE, gz*TILE_SIZE).
 */
export function projectWorldToMapSvg(
  worldX: number,
  worldZ: number,
  tileSize = TILE_SIZE,
  cell = 22
): { px: number; py: number } {
  return {
    px: (worldX / tileSize + 0.5) * cell,
    py: (worldZ / tileSize + 0.5) * cell,
  };
}

function computeStaticPropHitboxesForFloor(floor: number): OrientedBox2D[] {
  const boxes: OrientedBox2D[] = [];

  if (floor === 0) {
    // Main Breaker Panel + plinth (width 1.84m, depth 0.50m)
    boxes.push({
      cx: BREAKER_PANEL_POS.x,
      cz: BREAKER_PANEL_POS.z + 0.23,
      halfW: 0.92,
      halfD: 0.25,
      cos: 1,
      sin: 0,
    });
    // Dispatch VHS/DVD Video Player Desk (scaled 0.86 x 0.78 on 1.02 x 0.68 base)
    boxes.push({
      cx: VIDEO_PLAYER_STATION_POS.x,
      cz: VIDEO_PLAYER_STATION_POS.z,
      halfW: 0.44,
      halfD: 0.27,
      cos: 1,
      sin: 0,
    });
    // Dispatch Corner Hospital Bed & Bedside Nightstand
    boxes.push({
      cx: DISPATCH_BED_POS.x,
      cz: DISPATCH_BED_POS.z,
      halfW: DISPATCH_BED_POS.halfW,
      halfD: DISPATCH_BED_POS.halfD,
      cos: 1,
      sin: 0,
    });
    boxes.push({
      cx: DISPATCH_NIGHTSTAND_POS.x,
      cz: DISPATCH_NIGHTSTAND_POS.z,
      halfW: DISPATCH_NIGHTSTAND_POS.halfW,
      halfD: DISPATCH_NIGHTSTAND_POS.halfD,
      cos: 1,
      sin: 0,
    });
  }

  // Dispatch CRT Desk & Chair (present on all 3 floors)
  const dispatchDeskPos = gridToWorld(10, 8);
  boxes.push({
    cx: dispatchDeskPos.x + 1.1,
    cz: dispatchDeskPos.z,
    halfW: 0.35,
    halfD: 0.52,
    cos: 1,
    sin: 0,
  });
  boxes.push({
    cx: dispatchDeskPos.x + 0.30,
    cz: dispatchDeskPos.z + 0.22,
    halfW: 0.23,
    halfD: 0.23,
    cos: 1,
    sin: 0,
  });

  // Corner Industrial Crates (0.73 x 0.73)
  for (const cs of CORNER_CRATE_SPECS) {
    const p = gridToWorld(cs.gx, cs.gz);
    boxes.push({
      cx: p.x + cs.ox,
      cz: p.z + cs.oz,
      halfW: 0.37,
      halfD: 0.37,
      cos: Math.cos(cs.rot),
      sin: Math.sin(cs.rot),
    });
  }

  // Rusted Oil Drums (radius 0.32)
  for (const ds of DRUM_SPECS) {
    const p = gridToWorld(ds.gx, ds.gz);
    boxes.push({
      cx: p.x + ds.ox,
      cz: p.z + ds.oz,
      halfW: 0.32,
      halfD: 0.32,
      cos: 1,
      sin: 0,
    });
  }

  // Archive Steel Shelving Racks (1.56 x 0.46)
  for (const gx of [3, 5]) {
    const p = gridToWorld(gx, 1);
    boxes.push({
      cx: p.x,
      cz: p.z - TILE_SIZE * 0.36,
      halfW: 0.78,
      halfD: 0.23,
      cos: 1,
      sin: 0,
    });
  }

  // Reactor Pressure Tanks + side manifolds (width 1.40 x depth 0.92)
  for (const gx of [11, 13]) {
    const p = gridToWorld(gx, 1);
    boxes.push({
      cx: p.x,
      cz: p.z - TILE_SIZE * 0.32,
      halfW: 0.7,
      halfD: 0.46,
      cos: 1,
      sin: 0,
    });
  }

  // Medbay Steel Gurney (1.92 x 0.78)
  const medPos = gridToWorld(2, 13);
  boxes.push({
    cx: medPos.x,
    cz: medPos.z + TILE_SIZE * 0.3,
    halfW: 0.96,
    halfD: 0.39,
    cos: 1,
    sin: 0,
  });

  return boxes;
}

const STATIC_PROP_BOXES_CACHE: readonly (readonly OrientedBox2D[])[] = [
  computeStaticPropHitboxesForFloor(0),
  computeStaticPropHitboxesForFloor(1),
  computeStaticPropHitboxesForFloor(2),
];

/**
 * Exact 2D oriented bounding boxes for every static piece of furniture & machinery per floor,
 * matched 1:1 to `bunkerBuilder.ts` dimensions and positions.
 */
export function getStaticPropHitboxes(floor: number): OrientedBox2D[] {
  const cached = STATIC_PROP_BOXES_CACHE[floor];
  return cached ? cached.slice() : computeStaticPropHitboxesForFloor(floor);
}

const SCRATCH_PROP_BOXES: OrientedBox2D[] = [];

function fillWorldObstacleBoxes(
  floor: number,
  ctx: WorldObstacleContext | undefined,
  out: OrientedBox2D[]
): OrientedBox2D[] {
  out.length = 0;
  const cachedStatic = STATIC_PROP_BOXES_CACHE[floor];
  if (cachedStatic) {
    for (let i = 0; i < cachedStatic.length; i++) {
      out.push(cachedStatic[i]);
    }
  } else {
    const dyn = computeStaticPropHitboxesForFloor(floor);
    for (let i = 0; i < dyn.length; i++) {
      out.push(dyn[i]);
    }
  }
  if (!ctx) return out;

  if (ctx.crates) {
    for (const c of ctx.crates) {
      if (c.floor !== floor) continue;
      out.push({
        cx: c.x,
        cz: c.z,
        halfW: 0.37,
        halfD: 0.37,
        cos: Math.cos(c.yaw),
        sin: Math.sin(c.yaw),
      });
    }
  }

  if (ctx.fuses) {
    for (const f of ctx.fuses) {
      if (f.floor !== floor) continue;
      out.push({
        cx: f.x,
        cz: f.z,
        halfW: 0.37,
        halfD: 0.37,
        cos: 1,
        sin: 0,
      });
    }
  }

  if (ctx.codeSafe && ctx.codeSafe.floor === floor) {
    out.push({
      cx: ctx.codeSafe.x,
      cz: ctx.codeSafe.z,
      halfW: 0.42,
      halfD: 0.33,
      cos: Math.cos(ctx.codeSafe.yaw),
      sin: Math.sin(ctx.codeSafe.yaw),
    });
  }

  if (ctx.lockers) {
    for (const l of ctx.lockers) {
      if (l.floor !== floor || l.id === ctx.ignoreLockerId) continue;
      out.push({
        cx: l.x,
        cz: l.z,
        halfW: 0.46,
        halfD: 0.33,
        cos: Math.cos(l.facingYaw),
        sin: Math.sin(l.facingYaw),
      });
    }
  }

  if (ctx.notes) {
    for (const n of ctx.notes) {
      if (n.floor !== floor) continue;
      out.push({
        cx: n.x,
        cz: n.z,
        halfW: 0.52,
        halfD: 0.35,
        cos: 1,
        sin: 0,
      });
    }
  }

  if (ctx.distractions) {
    for (const d of ctx.distractions) {
      if (d.floor !== floor) continue;
      const halfW = d.kind === 'tv' ? 0.35 : d.kind === 'radio' ? 0.27 : 0.4;
      const halfD = d.kind === 'tv' ? 0.25 : d.kind === 'radio' ? 0.2 : 0.25;
      out.push({
        cx: d.x,
        cz: d.z,
        halfW,
        halfD,
        cos: Math.cos(d.yaw),
        sin: Math.sin(d.yaw),
      });
    }
  }

  return out;
}

/**
 * Collects exact 2D oriented bounding boxes for all solid furniture & dynamic props on `floor`.
 */
export function buildWorldObstacleBoxes(
  floor: number,
  ctx?: WorldObstacleContext
): OrientedBox2D[] {
  return fillWorldObstacleBoxes(floor, ctx, []);
}

/**
 * Resolves smooth circle collision against:
 * 1) Solid concrete walls & exit bulkhead AABBs
 * 2) Exact 3D-matched stairwell side railings & under-stair steel enclosures
 * 3) Exact 3D-matched door jambs and rotating thin door leaf OBBs on the entity's floor
 * 4) Exact 3D-matched static & dynamic furniture / prop hitboxes
 */
export function resolveCircleWallCollision(
  x: number,
  z: number,
  radius: number,
  doors: readonly DoorEntity[],
  ignoreDoors = false,
  floor = 0,
  canEnterVents = true,
  obstacles?: WorldObstacleContext
): WorldPoint {
  let rx = x;
  let rz = z;
  const center = worldToGrid(rx, rz);
  const half = TILE_SIZE * 0.5;

  // Pass 1: Solid wall, exit tiles, and optionally blocked vents (or vents sealed by bolted grates)
  for (let dz = -1; dz <= 1; dz++) {
    for (let dx = -1; dx <= 1; dx++) {
      const gx = center.gx + dx;
      const gz = center.gz + dz;
      const kind = getTileKind(gx, gz);
      const grateBlocked = kind === 'vent' && isVentBlockedByGrate(floor, gx, gz, obstacles?.ventGrates);
      const isSolid =
        kind === 'wall' || kind === 'exit' || (!canEnterVents && kind === 'vent') || grateBlocked;
      if (!isSolid) continue;

      const tileCenterX = gx * TILE_SIZE;
      const tileCenterZ = gz * TILE_SIZE;
      const minX = tileCenterX - half;
      const maxX = tileCenterX + half;
      const minZ = tileCenterZ - half;
      const maxZ = tileCenterZ + half;

      const closestX = Math.max(minX, Math.min(rx, maxX));
      const closestZ = Math.max(minZ, Math.min(rz, maxZ));

      const distX = rx - closestX;
      const distZ = rz - closestZ;
      const distSq = distX * distX + distZ * distZ;

      if (distSq < radius * radius) {
        const dist = Math.sqrt(distSq);
        if (dist > 0.0001) {
          const push = radius - dist;
          rx += (distX / dist) * push;
          rz += (distZ / dist) * push;
        } else {
          const penLeft = Math.abs(rx - minX);
          const penRight = Math.abs(maxX - rx);
          const penTop = Math.abs(rz - minZ);
          const penBottom = Math.abs(maxZ - rz);
          const minPen = Math.min(penLeft, penRight, penTop, penBottom);
          if (minPen === penLeft) rx = minX - radius;
          else if (minPen === penRight) rx = maxX + radius;
          else if (minPen === penTop) rz = minZ - radius;
          else rz = maxZ + radius;
        }
      }
    }
  }

  // Pass 2: Solid 3D-matched stairwell side railings & under-stair steel enclosures
  const stairRails = getStairwellRailBoxes(floor);
  for (const box of stairRails) {
    const res = resolveCircleOBB(rx, rz, radius, box);
    rx = res.x;
    rz = res.z;
  }
  const underStairBlockers = getUnderStairBlockerBoxes(floor, obstacles?.entityY);
  for (const box of underStairBlockers) {
    const res = resolveCircleOBB(rx, rz, radius, box);
    rx = res.x;
    rz = res.z;
  }

  // Pass 3: Exact model-matched door jambs & rotating thin door leaf OBBs (same floor only!)
  if (!ignoreDoors) {
    for (const door of doors) {
      if (door.floor !== floor) continue;
      if (Math.abs(door.gx - center.gx) > 1 || Math.abs(door.gz - center.gz) > 1) continue;
      const boxes = getDoorHitboxes(door);
      for (const box of boxes) {
        const res = resolveCircleOBB(rx, rz, radius, box);
        rx = res.x;
        rz = res.z;
      }
    }
  }

  // Pass 4: Exact 3D-matched static furniture & dynamic prop OBBs (zero-allocation scratch buffer)
  if (obstacles) {
    const propBoxes = fillWorldObstacleBoxes(floor, obstacles, SCRATCH_PROP_BOXES);
    for (let i = 0; i < propBoxes.length; i++) {
      const box = propBoxes[i];
      if (
        Math.abs(rx - box.cx) > box.halfW + box.halfD + radius + 0.25 ||
        Math.abs(rz - box.cz) > box.halfW + box.halfD + radius + 0.25
      ) {
        continue;
      }
      const res = resolveCircleOBB(rx, rz, radius, box);
      rx = res.x;
      rz = res.z;
    }
  }

  return { x: rx, z: rz };
}

/**
 * Strict ray-march between two world points on the same floor respecting solid walls,
 * diagonal wall-corner margins (prevents seeing through wall corners!), AND closed door leaves/jambs.
 */
export function hasLineOfSight(
  ax: number,
  az: number,
  bx: number,
  bz: number,
  doors: readonly DoorEntity[],
  floor = 0
): boolean {
  const dx = bx - ax;
  const dz = bz - az;
  const dist = Math.hypot(dx, dz);
  if (dist < 0.05) return true;

  const perpX = (-dz / dist) * 0.08;
  const perpZ = (dx / dist) * 0.08;

  const minX = Math.min(ax, bx) - TILE_SIZE;
  const maxX = Math.max(ax, bx) + TILE_SIZE;
  const minZ = Math.min(az, bz) - TILE_SIZE;
  const maxZ = Math.max(az, bz) + TILE_SIZE;
  const nearbyDoorBoxes: OrientedBox2D[] = [];
  for (const d of doors) {
    if (d.floor !== floor) continue;
    const p = gridToWorld(d.gx, d.gz);
    if (p.x >= minX && p.x <= maxX && p.z >= minZ && p.z <= maxZ) {
      const boxes = getDoorHitboxes(d);
      nearbyDoorBoxes.push(boxes[0], boxes[1], boxes[2]);
    }
  }

  const isWallBlockedAt = (px: number, pz: number): boolean => {
    const g = worldToGrid(px, pz);
    const kind = getTileKind(g.gx, g.gz);
    return kind === 'wall' || kind === 'exit';
  };

  const steps = Math.ceil(dist / 0.14);
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    const sx = ax + dx * t;
    const sz = az + dz * t;
    // Check center ray + thin side margins so rays never graze diagonally through solid corners
    if (
      isWallBlockedAt(sx, sz) ||
      isWallBlockedAt(sx + perpX, sz + perpZ) ||
      isWallBlockedAt(sx - perpX, sz - perpZ)
    ) {
      return false;
    }
    for (const box of nearbyDoorBoxes) {
      if (pointInOBB(sx, sz, box, 0.05)) {
        return false;
      }
    }
  }
  return true;
}

/**
 * Swept corridor clearance check verifying that an entity of `radius` can walk cleanly in a straight line
 * from (ax, az) to (bx, bz) without clipping wall corners, door jambs, stair railings, or furniture.
 */
export function hasBodyClearancePath(
  ax: number,
  az: number,
  bx: number,
  bz: number,
  doors: readonly DoorEntity[],
  floor = 0,
  radius = 0.46,
  obstacles?: WorldObstacleContext,
  allowVents = false
): boolean {
  if (!hasLineOfSight(ax, az, bx, bz, doors, floor)) return false;
  const dx = bx - ax;
  const dz = bz - az;
  const dist = Math.hypot(dx, dz);
  if (dist < 0.08) return true;

  const steps = Math.max(2, Math.ceil(dist / 0.3));
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const sx = ax + dx * t;
    const sz = az + dz * t;
    const col = resolveCircleWallCollision(
      sx,
      sz,
      radius,
      doors,
      true,
      floor,
      allowVents,
      obstacles
    );
    if (Math.hypot(col.x - sx, col.z - sz) > 0.08) {
      return false;
    }
  }
  return true;
}

/**
 * Multi-floor 3D BFS shortest path across all 3 floors using stairwells!
 * Backward-compatible with 2D GridCoord calls (defaults `floor = 0`).
 */
export function findGridPath(
  start: GridCoord,
  goal: GridCoord,
  doors: readonly DoorEntity[],
  ignoreDoors = true,
  allowVents = false,
  blockedKeys?: ReadonlySet<string>,
  ventGrates?: readonly VentGrateEntity[]
): GridCoord[] {
  const startFloor = start.floor ?? 0;
  const goalFloor = goal.floor ?? 0;

  // Pre-index doors in O(D) when door open state matters so inner BFS stays O(1) per tile
  let openDoorKeys: Set<string> | null = null;
  if (!ignoreDoors) {
    openDoorKeys = new Set<string>();
    for (const d of doors) {
      if (d.openAmount > 0.65) {
        openDoorKeys.add(gridKey3D(d.floor, d.gx, d.gz));
      }
    }
  }

  const canStep = (gx: number, gz: number, floor: number, ignoreBlocked = false): boolean => {
    const kind = getTileKind(gx, gz);
    if (kind === 'wall' || kind === 'exit') return false;
    if (kind === 'vent') {
      if (!allowVents) return false;
      if (isVentBlockedByGrate(floor, gx, gz, ventGrates)) return false;
      return true;
    }
    if (kind === 'door') {
      if (!ignoreDoors && !openDoorKeys!.has(gridKey3D(floor, gx, gz))) return false;
    }
    if (!ignoreBlocked && blockedKeys && blockedKeys.size > 0) {
      const k = gridKey3D(floor, gx, gz);
      if (blockedKeys.has(k)) {
        const isStart = floor === startFloor && gx === start.gx && gz === start.gz;
        const isGoal = floor === goalFloor && gx === goal.gx && gz === goal.gz;
        if (!isStart && !isGoal) return false;
      }
    }
    return true;
  };

  // If goal is unwalkable (e.g., player crawled into a vent tile while allowVents=false),
  // snap goal cleanly to the nearest walkable entrance tile instead of flood-filling all 3 floors!
  let targetGx = goal.gx;
  let targetGz = goal.gz;
  if (!canStep(targetGx, targetGz, goalFloor, true)) {
    let bestCandidate: { gx: number; gz: number; dist: number } | null = null;
    for (let radius = 1; radius <= 2 && !bestCandidate; radius++) {
      for (let dz = -radius; dz <= radius; dz++) {
        for (let dx = -radius; dx <= radius; dx++) {
          if (Math.abs(dx) + Math.abs(dz) !== radius) continue;
          const nx = goal.gx + dx;
          const nz = goal.gz + dz;
          if (!canStep(nx, nz, goalFloor, true)) continue;
          const dist = Math.abs(nx - start.gx) + Math.abs(nz - start.gz);
          if (!bestCandidate || dist < bestCandidate.dist) {
            bestCandidate = { gx: nx, gz: nz, dist };
          }
        }
      }
    }
    if (!bestCandidate) return [];
    targetGx = bestCandidate.gx;
    targetGz = bestCandidate.gz;
  }

  if (startFloor === goalFloor && start.gx === targetGx && start.gz === targetGz) {
    return [{ floor: startFloor, gx: start.gx, gz: start.gz }];
  }

  const startNode: GridCoord = { floor: startFloor, gx: start.gx, gz: start.gz };
  const startKey = gridKey3D(startFloor, start.gx, start.gz);
  const goalKey = gridKey3D(goalFloor, targetGx, targetGz);

  const queue: GridCoord[] = [startNode];
  const cameFrom = new Map<string, GridCoord | null>();
  cameFrom.set(startKey, null);

  const dirs = [
    { dx: 1, dz: 0 },
    { dx: -1, dz: 0 },
    { dx: 0, dz: 1 },
    { dx: 0, dz: -1 },
  ];

  let head = 0;
  const MAX_VISITS = 2500;
  while (head < queue.length && head < MAX_VISITS) {
    const cur = queue[head++];
    const curFloor = cur.floor ?? 0;
    const curK = gridKey3D(curFloor, cur.gx, cur.gz);
    if (curK === goalKey) break;

    for (const d of dirs) {
      const nx = cur.gx + d.dx;
      const nz = cur.gz + d.dz;
      const nk = gridKey3D(curFloor, nx, nz);
      if (cameFrom.has(nk)) continue;
      if (!isValidStairHorizontalStep(curFloor, cur.gx, cur.gz, nx, nz)) continue;
      if (!canStep(nx, nz, curFloor)) continue;
      cameFrom.set(nk, cur);
      queue.push({ floor: curFloor, gx: nx, gz: nz });
    }

    // Stairwell edges between adjacent floors (walking smoothly along rampStartGz <-> rampEndGz)
    for (const st of STAIRWELLS) {
      if (cur.gx !== st.gx) continue;
      if (curFloor === st.bottomFloor && cur.gz === st.rampStartGz) {
        const nk = gridKey3D(st.topFloor, st.gx, st.rampEndGz);
        if (!cameFrom.has(nk)) {
          cameFrom.set(nk, cur);
          queue.push({ floor: st.topFloor, gx: st.gx, gz: st.rampEndGz });
        }
      } else if (curFloor === st.topFloor && cur.gz === st.rampEndGz) {
        const nk = gridKey3D(st.bottomFloor, st.gx, st.rampStartGz);
        if (!cameFrom.has(nk)) {
          cameFrom.set(nk, cur);
          queue.push({ floor: st.bottomFloor, gx: st.gx, gz: st.rampStartGz });
        }
      } else if (curFloor === st.topFloor && cur.gz === st.rampStartGz) {
        // Mid-stair boundary recovery if path starts near the center threshold
        const nkUp = gridKey3D(st.topFloor, st.gx, st.rampEndGz);
        if (!cameFrom.has(nkUp)) {
          cameFrom.set(nkUp, cur);
          queue.push({ floor: st.topFloor, gx: st.gx, gz: st.rampEndGz });
        }
        const nkDown = gridKey3D(st.bottomFloor, st.gx, st.rampStartGz);
        if (!cameFrom.has(nkDown)) {
          cameFrom.set(nkDown, cur);
          queue.push({ floor: st.bottomFloor, gx: st.gx, gz: st.rampStartGz });
        }
      } else if (curFloor === st.bottomFloor && cur.gz === st.rampEndGz) {
        const nkDown = gridKey3D(st.bottomFloor, st.gx, st.rampStartGz);
        if (!cameFrom.has(nkDown)) {
          cameFrom.set(nkDown, cur);
          queue.push({ floor: st.bottomFloor, gx: st.gx, gz: st.rampStartGz });
        }
        const nkUp = gridKey3D(st.topFloor, st.gx, st.rampEndGz);
        if (!cameFrom.has(nkUp)) {
          cameFrom.set(nkUp, cur);
          queue.push({ floor: st.topFloor, gx: st.gx, gz: st.rampEndGz });
        }
      }
    }
  }

  if (!cameFrom.has(goalKey)) return [];

  const path: GridCoord[] = [];
  let node: GridCoord | null = { floor: goalFloor, gx: targetGx, gz: targetGz };
  while (node) {
    path.push(node);
    node = cameFrom.get(gridKey3D(node.floor ?? 0, node.gx, node.gz)) ?? null;
  }
  path.reverse();
  return path;
}

export function verifyMapConnectivity(): { ok: boolean; unreachable: string[] } {
  const doors = createInitialDoors(() => 0.5, true);
  const fuses = createInitialFuses('nightmare', () => 0.4);
  const crates = createInitialCrates(fuses, 'nightmare', () => 0.4);
  const safe = createInitialCodeSafe(fuses, crates, () => 0.4);
  const ventCard = createInitialVentKeycard(() => 0.4);
  const notes = createInitialNotes(safe, () => 0.4);
  const lockers = createInitialLockers();
  const keys = createInitialKeys(doors, () => 0.4);
  const unreachable: string[] = [];

  const check = (label: string, target: GridCoord, allowVents = true) => {
    const path = findGridPath(PLAYER_SPAWN_GRID, target, doors, true, allowVents);
    if (path.length === 0) unreachable.push(label);
  };

  for (let floor = 0; floor < FLOOR_COUNT; floor++) {
    FUSE_WING_POOLS.forEach((pool, w) => {
      pool.forEach((spot, i) => check(`f${floor}_fuse_pool_${w}_${i}`, { floor, ...spot }, false));
    });
    CRATE_SPAWN_SPOTS.forEach((spot, i) =>
      check(`f${floor}_crate_spot_${i}`, { floor, gx: spot.gx, gz: spot.gz }, false)
    );
  }
  for (const n of notes) check(n.id, { floor: n.floor, gx: n.gx, gz: n.gz }, false);
  for (const l of lockers) check(l.id, { floor: l.floor, gx: l.gx, gz: l.gz }, false);
  for (const k of keys) check(k.id, { floor: k.floor, gx: k.gx, gz: k.gz }, true);
  check('code_safe', { floor: safe.floor, gx: safe.gx, gz: safe.gz }, false);
  check('vent_keycard', { floor: ventCard.floor, gx: ventCard.gx, gz: ventCard.gz }, true);
  check('breaker_approach', { floor: 0, gx: 8, gz: 6 }, false);
  check('exit_approach', { floor: 0, gx: 8, gz: 13 }, false);
  STALKER_SPAWN_CANDIDATES.forEach((sp, i) => check(`stalker_spawn_${i}`, sp, false));

  return { ok: unreachable.length === 0, unreachable };
}
