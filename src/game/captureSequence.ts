import {
  EXIT_BULKHEAD_POS,
  PLAYER_RADIUS,
  TILE_SIZE,
  findGridPath,
  getFloorBaseY,
  getGroundSupportElevation,
  resolveCircleWallCollision,
  worldToGrid,
  type WorldObstacleContext,
} from './bunkerMap';
import type { DoorEntity, GridCoord } from './types';

export type CapturePhaseId =
  | 'idle'
  | 'approach'
  | 'eye_contact'
  | 'leg_grab'
  | 'drag_dispatch'
  | 'dispatch_blackout'
  | 'completed';

export type CaptureVariant = 'caught' | 'exit_intercept';

export interface CaptureWaypoint {
  x: number;
  y: number;
  z: number;
  floor: number;
}

export interface CaptureSequenceState {
  active: boolean;
  variant: CaptureVariant;
  phase: CapturePhaseId;
  phaseElapsed: number;
  totalElapsed: number;
  approachDuration: number;
  dragDuration: number;
  fov: number;
  fadeAlpha: number;
  playerStart: CaptureWaypoint;
  playerYawStart: number;
  playerPitchStart: number;
  stalkerStart: CaptureWaypoint;
  stalkerYawStart: number;
  standPos: CaptureWaypoint;
  stalkerYawContact: number;
  dragWaypoints: CaptureWaypoint[];
  dragCumDist: number[];
  totalDragDist: number;
  doorOpenProgress: number;
  /** Pre-walk lead time on Nights 1-3 exit intercept before Stalker sprints in */
  exitLeadDuration: number;
  deathReason: string;
  fromCeiling: boolean;
  caughtInVent: boolean;
  cues: {
    approachStarted: boolean;
    contactHalted: boolean;
    handGrabStarted: boolean;
    dragStarted: boolean;
    blackoutStarted: boolean;
  };
}

export interface CaptureStepSample {
  cameraPos: { x: number; y: number; z: number };
  cameraLookAt: { x: number; y: number; z: number };
  cameraRoll: number;
  fov: number;
  fadeAlpha: number;
  bloodSplatter: 0;
  jumpscareFlash: 0;
  stalkerPos: { x: number; y: number; z: number };
  stalkerYaw: number;
  stalkerFloor: number;
  stalkerSpeed: number;
  stalkerMoving: boolean;
  handGrabProgress: number;
  draggingActive: boolean;
  eyeContactProgress: number;
  exitDoorOpenProgress: number;
  justEnteredPhase: CapturePhaseId | null;
  completed: boolean;
}

export const CAPTURE_CONSTANT_FOV = 72;
export const CAPTURE_EYE_CONTACT_SEC = 1.65;
export const CAPTURE_LEG_GRAB_SEC = 1.25;
export const CAPTURE_DRAG_DURATION_SEC = 3.0;
export const CAPTURE_BLACKOUT_SEC = 1.35;
export const CAPTURE_CONTACT_DIST = 1.38;
export const DISPATCH_TARGET_GRID: GridCoord = { floor: 0, gx: 8, gz: 7 };

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function smoothstep01(v: number): number {
  const t = clamp01(v);
  return t * t * (3 - 2 * t);
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function normalizeAngleDiff(target: number, current: number): number {
  let d = target - current;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

export function createInitialCaptureSequenceState(): CaptureSequenceState {
  const origin: CaptureWaypoint = { x: 0, y: 0, z: 0, floor: 0 };
  return {
    active: false,
    variant: 'caught',
    phase: 'idle',
    phaseElapsed: 0,
    totalElapsed: 0,
    approachDuration: 0.75,
    dragDuration: CAPTURE_DRAG_DURATION_SEC,
    fov: CAPTURE_CONSTANT_FOV,
    fadeAlpha: 0,
    playerStart: { ...origin },
    playerYawStart: 0,
    playerPitchStart: 0,
    stalkerStart: { ...origin },
    stalkerYawStart: 0,
    standPos: { ...origin },
    stalkerYawContact: 0,
    dragWaypoints: [{ ...origin }],
    dragCumDist: [0],
    totalDragDist: 0,
    doorOpenProgress: 0,
    exitLeadDuration: 0,
    deathReason: '',
    fromCeiling: false,
    caughtInVent: false,
    cues: {
      approachStarted: false,
      contactHalted: false,
      handGrabStarted: false,
      dragStarted: false,
      blackoutStarted: false,
    },
  };
}

/**
 * Builds a real navigable bunker corridor polyline from the capture site back into Dispatch Hall (8,7)
 * so the player is physically dragged through corridors/stairwells with zero teleportation.
 */
export function buildCaptureDragWaypoints(
  startX: number,
  startY: number,
  startZ: number,
  startFloor: number,
  doors: readonly DoorEntity[],
  variant: CaptureVariant
): CaptureWaypoint[] {
  if (variant === 'exit_intercept') {
    const bx = EXIT_BULKHEAD_POS.x;
    const bz = EXIT_BULKHEAD_POS.z;
    const rawPts: CaptureWaypoint[] = [
      { x: bx, y: 0, z: bz + 3.7, floor: 0 },
      { x: bx, y: 0, z: bz - 0.6, floor: 0 },
      { x: bx, y: 0, z: 12 * TILE_SIZE, floor: 0 },
      { x: bx, y: 0, z: 10 * TILE_SIZE, floor: 0 },
      { x: bx, y: 0, z: 8.5 * TILE_SIZE, floor: 0 },
      { x: bx, y: 0, z: 7 * TILE_SIZE, floor: 0 },
    ];
    return rawPts;
  }

  const startGrid = worldToGrid(startX, startZ);
  const path = findGridPath(
    { floor: startFloor, gx: startGrid.gx, gz: startGrid.gz },
    DISPATCH_TARGET_GRID,
    doors,
    true,
    true
  );

  const waypoints: CaptureWaypoint[] = [{ x: startX, y: startY, z: startZ, floor: startFloor }];
  for (let i = 1; i < path.length; i++) {
    const tile = path[i];
    const fl = tile.floor ?? 0;
    const w = gridToWorldPoint(tile.gx, tile.gz);
    const support = getGroundSupportElevation(w.x, w.z, getFloorBaseY(fl), fl);
    const prev = waypoints[waypoints.length - 1];
    if (Math.hypot(w.x - prev.x, w.z - prev.z) > 0.15 || Math.abs(support.y - prev.y) > 0.1) {
      waypoints.push({ x: w.x, y: support.y, z: w.z, floor: support.floor });
    }
  }

  const dispatchWorld = gridToWorldPoint(DISPATCH_TARGET_GRID.gx, DISPATCH_TARGET_GRID.gz);
  if (waypoints.length < 2) {
    waypoints.push({ x: dispatchWorld.x, y: 0, z: dispatchWorld.z, floor: 0 });
  }
  return waypoints;
}

function gridToWorldPoint(gx: number, gz: number): { x: number; z: number } {
  return { x: gx * TILE_SIZE, z: gz * TILE_SIZE };
}

function computePolylineDistances(pts: readonly CaptureWaypoint[]): { cum: number[]; total: number } {
  const cum = [0];
  let total = 0;
  for (let i = 1; i < pts.length; i++) {
    const seg = Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y, pts[i].z - pts[i - 1].z);
    total += seg;
    cum.push(total);
  }
  return { cum, total };
}

export function sampleCaptureDragPolyline(
  pts: readonly CaptureWaypoint[],
  cum: readonly number[],
  total: number,
  uRaw: number
): { pos: CaptureWaypoint; dirX: number; dirZ: number } {
  if (pts.length === 0) {
    return { pos: { x: 0, y: 0, z: 0, floor: 0 }, dirX: 0, dirZ: -1 };
  }
  if (pts.length === 1 || total <= 0.001) {
    return { pos: { ...pts[0] }, dirX: 0, dirZ: -1 };
  }
  const targetD = clamp01(uRaw) * total;
  let segIdx = 0;
  for (let i = 1; i < cum.length; i++) {
    if (targetD <= cum[i] || i === cum.length - 1) {
      segIdx = i - 1;
      break;
    }
  }
  const a = pts[segIdx];
  const b = pts[Math.min(pts.length - 1, segIdx + 1)];
  const segLen = Math.max(0.0001, cum[segIdx + 1] - cum[segIdx]);
  const frac = clamp01((targetD - cum[segIdx]) / segLen);
  const pos: CaptureWaypoint = {
    x: lerp(a.x, b.x, frac),
    y: lerp(a.y, b.y, frac),
    z: lerp(a.z, b.z, frac),
    floor: frac < 0.5 ? a.floor : b.floor,
  };
  const hLen = Math.hypot(b.x - a.x, b.z - a.z);
  const dirX = hLen > 0.01 ? (b.x - a.x) / hLen : 0;
  const dirZ = hLen > 0.01 ? (b.z - a.z) / hLen : -1;
  return { pos, dirX, dirZ };
}

export interface StartCaptureParams {
  variant: CaptureVariant;
  playerX: number;
  playerY: number;
  playerZ: number;
  playerFloor: number;
  playerYaw: number;
  playerPitch: number;
  stalkerX: number;
  stalkerY: number;
  stalkerZ: number;
  stalkerFloor: number;
  stalkerYaw: number;
  doors: readonly DoorEntity[];
  obstacles?: WorldObstacleContext;
  fromCeiling?: boolean;
  caughtInVent?: boolean;
  deathReason: string;
}

/**
 * Initializes a grounded 5-phase capture sequence from the Stalker's REAL starting position
 * (never teleporting to face, never zooming FOV, zero gore/screamer flash).
 */
export function startCaptureSequence(
  state: CaptureSequenceState,
  params: StartCaptureParams
): void {
  Object.assign(state, createInitialCaptureSequenceState());
  state.active = true;
  state.variant = params.variant;
  state.phase = 'approach';
  state.fov = CAPTURE_CONSTANT_FOV;
  state.fadeAlpha = 0;
  state.deathReason = params.deathReason;
  state.fromCeiling = Boolean(params.fromCeiling);
  state.caughtInVent = Boolean(params.caughtInVent);

  if (params.variant === 'exit_intercept') {
    const bx = EXIT_BULKHEAD_POS.x;
    const bz = EXIT_BULKHEAD_POS.z;
    state.playerStart = { x: bx, y: 0, z: bz + 3.7, floor: 0 };
    state.playerYawStart = Math.PI; // walking outward toward +Z
    state.playerPitchStart = -0.04;
    state.stalkerStart = { x: bx, y: 0, z: bz - 5.8, floor: 0 };
    state.stalkerYawStart = 0; // facing +Z toward open airlock
    state.standPos = { x: bx, y: 0, z: bz + 3.7 - CAPTURE_CONTACT_DIST, floor: 0 };
    state.stalkerYawContact = 0;
    state.exitLeadDuration = 3.2; // 1.45s doors open + 1.75s walk toward night air before turning back
    state.approachDuration = 1.65;
  } else {
    state.playerStart = {
      x: params.playerX,
      y: params.playerY,
      z: params.playerZ,
      floor: params.playerFloor,
    };
    state.playerYawStart = params.playerYaw;
    state.playerPitchStart = params.playerPitch;
    state.stalkerStart = {
      x: params.stalkerX,
      y: getFloorBaseY(params.stalkerFloor),
      z: params.stalkerZ,
      floor: params.stalkerFloor,
    };
    state.stalkerYawStart = params.stalkerYaw;

    // Direction from player toward Monster's real starting coordinates (or player forward if stacked)
    let dirX = params.stalkerX - params.playerX;
    let dirZ = params.stalkerZ - params.playerZ;
    let dLen = Math.hypot(dirX, dirZ);
    if (dLen < 0.08) {
      dirX = -Math.sin(params.playerYaw);
      dirZ = -Math.cos(params.playerYaw);
      dLen = 1;
    } else {
      dirX /= dLen;
      dirZ /= dLen;
    }

    // Place final face-to-face stand position ~1.08m in front of player and verify wall clearance
    let sx = params.playerX + dirX * CAPTURE_CONTACT_DIST;
    let sz = params.playerZ + dirZ * CAPTURE_CONTACT_DIST;
    const col = resolveCircleWallCollision(
      sx,
      sz,
      PLAYER_RADIUS * 0.85,
      params.doors,
      false,
      params.playerFloor,
      true,
      params.obstacles
    );
    sx = col.x;
    sz = col.z;
    // Guarantee non-clipping minimum separation of >= 0.92m if wall nudged slightly
    const postDist = Math.hypot(sx - params.playerX, sz - params.playerZ);
    if (postDist < 0.92) {
      const oppX = params.playerX - dirX * CAPTURE_CONTACT_DIST;
      const oppZ = params.playerZ - dirZ * CAPTURE_CONTACT_DIST;
      const colOpp = resolveCircleWallCollision(
        oppX,
        oppZ,
        PLAYER_RADIUS * 0.85,
        params.doors,
        false,
        params.playerFloor,
        true,
        params.obstacles
      );
      if (Math.hypot(colOpp.x - params.playerX, colOpp.z - params.playerZ) > postDist) {
        sx = colOpp.x;
        sz = colOpp.z;
      }
    }

    state.standPos = { x: sx, y: params.playerY, z: sz, floor: params.playerFloor };
    state.stalkerYawContact = Math.atan2(params.playerX - sx, params.playerZ - sz);
    const travelDist = Math.hypot(sx - state.stalkerStart.x, sz - state.stalkerStart.z);
    state.approachDuration = Math.max(0.48, Math.min(1.5, travelDist / 5.2));
  }

  state.dragWaypoints = buildCaptureDragWaypoints(
    state.playerStart.x,
    state.playerStart.y,
    state.playerStart.z,
    state.playerStart.floor,
    params.doors,
    params.variant
  );
  const distData = computePolylineDistances(state.dragWaypoints);
  state.dragCumDist = distData.cum;
  state.totalDragDist = distData.total;
  state.dragDuration = CAPTURE_DRAG_DURATION_SEC;
}

/**
 * Advances the 5-phase capture sequence deterministically and outputs camera + Stalker transforms.
 */
export function stepCaptureSequence(
  state: CaptureSequenceState,
  dtRaw: number,
  doors?: readonly DoorEntity[],
  obstacles?: WorldObstacleContext
): CaptureStepSample {
  const dt = Math.max(0.001, Math.min(0.05, dtRaw));
  const prevPhase = state.phase;
  let justEnteredPhase: CapturePhaseId | null = null;

  state.totalElapsed += dt;
  state.phaseElapsed += dt;

  // Nights 1-3 exit intercept includes an opening blast-door + step-out lead-in before Stalker runs up
  const totalApproachPhaseSec = state.exitLeadDuration + state.approachDuration;

  if (state.phase === 'approach' && state.phaseElapsed >= totalApproachPhaseSec) {
    state.phase = 'eye_contact';
    state.phaseElapsed = 0;
  } else if (state.phase === 'eye_contact' && state.phaseElapsed >= CAPTURE_EYE_CONTACT_SEC) {
    state.phase = 'leg_grab';
    state.phaseElapsed = 0;
  } else if (state.phase === 'leg_grab' && state.phaseElapsed >= CAPTURE_LEG_GRAB_SEC) {
    state.phase = 'drag_dispatch';
    state.phaseElapsed = 0;
  } else if (state.phase === 'drag_dispatch' && state.phaseElapsed >= state.dragDuration) {
    state.phase = 'dispatch_blackout';
    state.phaseElapsed = 0;
  } else if (state.phase === 'dispatch_blackout' && state.phaseElapsed >= CAPTURE_BLACKOUT_SEC) {
    state.phase = 'completed';
    state.active = false;
  }

  if (state.phase !== prevPhase) {
    justEnteredPhase = state.phase;
  }

  const pe = state.phaseElapsed;
  let camX = state.playerStart.x;
  let camY = state.playerStart.y + 1.62;
  let camZ = state.playerStart.z;
  let lookX = state.standPos.x;
  let lookY = state.standPos.y + 1.54;
  let lookZ = state.standPos.z;
  let camRoll = 0;

  let sx = state.standPos.x;
  let sy = state.standPos.y;
  let sz = state.standPos.z;
  let sYaw = state.stalkerYawContact;
  let sFloor = state.standPos.floor;
  let sSpeed = 0;
  let sMoving = false;
  let handGrabProgress = 0;
  let draggingActive = false;
  let eyeContactProgress = 0;

  if (state.phase === 'approach') {
    if (state.variant === 'exit_intercept') {
      const bx = EXIT_BULKHEAD_POS.x;
      const bz = EXIT_BULKHEAD_POS.z;
      if (pe < 1.45) {
        // Blast doors slide open
        state.doorOpenProgress = smoothstep01(pe / 1.4);
        camX = bx;
        camY = 1.62;
        camZ = bz - 1.6;
        lookX = bx;
        lookY = 1.58;
        lookZ = bz + 4.0;
        sx = state.stalkerStart.x;
        sy = state.stalkerStart.y;
        sz = state.stalkerStart.z;
        sYaw = 0;
      } else if (pe < state.exitLeadDuration) {
        // Player steps outside toward open exit threshold
        state.doorOpenProgress = 1;
        const w = (pe - 1.45) / (state.exitLeadDuration - 1.45);
        const we = smoothstep01(w);
        camX = bx;
        camY = 1.64 + Math.sin(w * Math.PI * 5) * 0.025;
        camZ = lerp(bz - 1.6, state.playerStart.z, we);
        lookX = bx;
        lookY = lerp(1.58, 1.75, we);
        lookZ = bz + 10.0;
        sx = state.stalkerStart.x;
        sy = state.stalkerStart.y;
        sz = state.stalkerStart.z;
        sYaw = 0;
      } else {
        // Player hears footsteps and turns back as Stalker runs up smoothly without teleporting!
        state.doorOpenProgress = 1;
        const aT = clamp01((pe - state.exitLeadDuration) / state.approachDuration);
        const ae = aT * aT * (2.2 - 1.2 * aT);
        const turnT = smoothstep01(aT / 0.42);
        sx = lerp(state.stalkerStart.x, state.standPos.x, clamp01(ae));
        sy = 0;
        sz = lerp(state.stalkerStart.z, state.standPos.z, clamp01(ae));
        sYaw = 0;
        sSpeed = 5.5;
        sMoving = true;
        camX = state.playerStart.x;
        camY = 1.64;
        camZ = state.playerStart.z;
        lookX = lerp(bx, sx, turnT);
        lookY = lerp(1.75, 1.92, turnT);
        lookZ = lerp(bz + 10.0, sz, turnT);
      }
    } else {
      const aT = clamp01(pe / Math.max(0.01, state.approachDuration));
      const ae = smoothstep01(aT);
      sx = lerp(state.stalkerStart.x, state.standPos.x, ae);
      sy = lerp(state.stalkerStart.y, state.standPos.y, ae);
      sz = lerp(state.stalkerStart.z, state.standPos.z, ae);
      const yawDiff = normalizeAngleDiff(state.stalkerYawContact, state.stalkerYawStart);
      sYaw = state.stalkerYawStart + yawDiff * ae;
      sSpeed = aT < 0.92 ? 5.2 : 1.2;
      sMoving = aT < 0.96;

      // Smoothly turn camera to center Stalker face without changing FOV
      const camTurn = smoothstep01(clamp01(aT / 0.72));
      const startLookX = state.playerStart.x - Math.sin(state.playerYawStart) * 2.2;
      const startLookY = state.playerStart.y + 1.58 + Math.sin(state.playerPitchStart) * 2.0;
      const startLookZ = state.playerStart.z - Math.cos(state.playerYawStart) * 2.2;
      camX = state.playerStart.x;
      camY = Math.max(state.playerStart.y + 1.48, state.playerStart.y + 1.58);
      camZ = state.playerStart.z;
      lookX = lerp(startLookX, sx, camTurn);
      lookY = lerp(startLookY, sy + 1.92, camTurn);
      lookZ = lerp(startLookZ, sz, camTurn);
    }
    state.fadeAlpha = 0;
  } else if (state.phase === 'eye_contact') {
    eyeContactProgress = clamp01(pe / CAPTURE_EYE_CONTACT_SEC);
    sx = state.standPos.x;
    sy = state.standPos.y;
    sz = state.standPos.z;
    sYaw = state.stalkerYawContact;
    camX = state.playerStart.x;
    camY = state.playerStart.y + 1.56 + Math.sin(pe * 2.1) * 0.008;
    camZ = state.playerStart.z;
    lookX = sx;
    lookY = sy + 1.95;
    lookZ = sz;
    state.fadeAlpha = 0;
  } else if (state.phase === 'leg_grab') {
    handGrabProgress = clamp01(pe / CAPTURE_LEG_GRAB_SEC);
    const ge = smoothstep01(handGrabProgress);
    sx = state.standPos.x;
    sy = state.standPos.y;
    sz = state.standPos.z;
    sYaw = state.stalkerYawContact;
    // Player is knocked back down to the floor while Stalker bends down and clamps onto ankles/legs
    const knockDrop = smoothstep01(clamp01(handGrabProgress / 0.72));
    camX = lerp(state.playerStart.x, state.playerStart.x - Math.sin(sYaw) * 0.14, knockDrop);
    camY = lerp(state.playerStart.y + 1.56, state.playerStart.y + 0.44, knockDrop);
    camZ = lerp(state.playerStart.z, state.playerStart.z - Math.cos(sYaw) * 0.14, knockDrop);
    lookX = sx;
    lookY = lerp(sy + 1.92, sy + 0.56, ge);
    lookZ = sz;
    camRoll = -0.09 * smoothstep01(clamp01((handGrabProgress - 0.35) / 0.65));
    state.fadeAlpha = 0;
  } else if (state.phase === 'drag_dispatch') {
    draggingActive = true;
    const u = smoothstep01(clamp01(pe / Math.max(0.1, state.dragDuration)));
    const sampled = sampleCaptureDragPolyline(
      state.dragWaypoints,
      state.dragCumDist,
      state.totalDragDist,
      u
    );
    let px = sampled.pos.x;
    let pz = sampled.pos.z;
    if (doors && obstacles) {
      const col = resolveCircleWallCollision(
        px,
        pz,
        PLAYER_RADIUS * 0.72,
        doors,
        false,
        sampled.pos.floor,
        true,
        obstacles
      );
      px = col.x;
      pz = col.z;
    }

    // Monster bends/hauls backward ~1.12m ahead along drag path gripping player's ankles toward Dispatch
    const leadU = clamp01(u + 1.12 / Math.max(1.5, state.totalDragDist));
    const leadSampled = sampleCaptureDragPolyline(
      state.dragWaypoints,
      state.dragCumDist,
      state.totalDragDist,
      leadU
    );
    sx = leadSampled.pos.x;
    sy = leadSampled.pos.y;
    sz = leadSampled.pos.z;
    if (doors && obstacles) {
      const sCol = resolveCircleWallCollision(
        sx,
        sz,
        PLAYER_RADIUS * 0.78,
        doors,
        false,
        leadSampled.pos.floor,
        true,
        obstacles
      );
      sx = sCol.x;
      sz = sCol.z;
    }
    sFloor = leadSampled.pos.floor;
    sYaw = Math.atan2(px - sx, pz - sz);
    sSpeed = 2.6;
    sMoving = true;

    const dragSway = Math.sin(pe * 7.2) * 0.032;
    const perpX = -sampled.dirZ;
    const perpZ = sampled.dirX;
    camX = px + perpX * dragSway;
    camY = sampled.pos.y + 0.32 + Math.abs(Math.sin(pe * 7.2)) * 0.022;
    camZ = pz + perpZ * dragSway;
    lookX = sx;
    lookY = sy + 0.62;
    lookZ = sz;
    camRoll = Math.sin(pe * 3.6) * 0.055 - 0.05;
    state.fadeAlpha = 0;
  } else {
    // dispatch_blackout or completed
    const lastPt = state.dragWaypoints[state.dragWaypoints.length - 1] ?? {
      x: DISPATCH_TARGET_GRID.gx * TILE_SIZE,
      y: 0,
      z: DISPATCH_TARGET_GRID.gz * TILE_SIZE,
      floor: 0,
    };
    const prevPt = state.dragWaypoints[Math.max(0, state.dragWaypoints.length - 2)] ?? lastPt;
    let dx = lastPt.x - prevPt.x;
    let dz = lastPt.z - prevPt.z;
    const dl = Math.hypot(dx, dz);
    if (dl > 0.05) {
      dx /= dl;
      dz /= dl;
    } else {
      dx = 0;
      dz = -1;
    }

    sx = lastPt.x + dx * 0.92;
    sy = lastPt.y;
    sz = lastPt.z + dz * 0.92;
    sFloor = lastPt.floor;
    sYaw = Math.atan2(lastPt.x - sx, lastPt.z - sz);

    camX = lastPt.x;
    camY = lastPt.y + 0.28;
    camZ = lastPt.z;
    lookX = sx;
    lookY = sy + 1.25;
    lookZ = sz;
    camRoll = -0.14;
    const fT = state.phase === 'completed' ? 1 : clamp01(pe / CAPTURE_BLACKOUT_SEC);
    state.fadeAlpha = smoothstep01(fT);
  }

  state.fov = CAPTURE_CONSTANT_FOV;

  return {
    cameraPos: { x: camX, y: camY, z: camZ },
    cameraLookAt: { x: lookX, y: lookY, z: lookZ },
    cameraRoll: camRoll,
    fov: CAPTURE_CONSTANT_FOV,
    fadeAlpha: state.fadeAlpha,
    bloodSplatter: 0,
    jumpscareFlash: 0,
    stalkerPos: { x: sx, y: sy, z: sz },
    stalkerYaw: sYaw,
    stalkerFloor: sFloor,
    stalkerSpeed: sSpeed,
    stalkerMoving: sMoving,
    handGrabProgress,
    draggingActive,
    eyeContactProgress,
    exitDoorOpenProgress: state.doorOpenProgress,
    justEnteredPhase,
    completed: state.phase === 'completed',
  };
}
