import {
  BREAKER_PANEL_POS,
  DOOR_MAX_SWING_RAD,
  EXIT_BULKHEAD_POS,
  MAP_HEIGHT,
  MAP_WIDTH,
  PLAYER_SPAWN_YAW,
  TILE_SIZE,
  computeDoorOpenDir,
  createInitialCrates,
  createInitialDoors,
  createInitialFuses,
  createInitialLockers,
  gridToWorld,
  stepDoorCooldowns,
  stepDoorOpenAmount,
} from './bunkerMap.ts';
import {
  COOP_SLOT_COLORS,
  MAX_COOP_PLAYERS,
  type CoopLobbyState,
  type CoopMatchInitPayload,
  type CoopPlayerSync,
  type CoopStalkerSync,
  type CoopWorldEventPayload,
  type CoopWorldTickPayload,
} from './coopTypes.ts';
import { createStarterInventory } from './inventory.ts';
import { createInitialStalker, stepStalkerAI, type SoundStimulus } from './stalkerAI.ts';
import { STANDING_EYE_HEIGHT, getRequiredFuses } from './survivalRules.ts';
import {
  FLOOR_COUNT,
  PLAYER_SKINS,
  type CrateEntity,
  type Difficulty,
  type DoorEntity,
  type FuseEntity,
  type LockerEntity,
  type OutcomeType,
  type PlayerSkinId,
  type PlayerState,
  type StalkerState,
} from './types.ts';

function sanitizeSkin(raw: unknown, slot: number): PlayerSkinId {
  if (typeof raw === 'string') {
    const found = PLAYER_SKINS.find((s) => s.id === raw);
    if (found) return found.id;
  }
  return PLAYER_SKINS[slot % PLAYER_SKINS.length].id;
}

const ROOM_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

const COOP_SPAWN_OFFSETS: readonly { gx: number; gz: number }[] = [
  { gx: 7.65, gz: 8.0 },
  { gx: 8.35, gz: 8.0 },
  { gx: 7.2, gz: 7.65 },
  { gx: 8.8, gz: 7.65 },
];

export interface CoopServerPlayer {
  id: string;
  name: string;
  slot: number;
  color: string;
  skin: PlayerSkinId;
  floor: number;
  x: number;
  z: number;
  yaw: number;
  pitch: number;
  eyeHeight: number;
  flashlightOn: boolean;
  isCrouching: boolean;
  isSprinting: boolean;
  hidingLockerId: string | null;
  noiseLevel: number;
  noiseRadius: number;
  readingNote: boolean;
  alive: boolean;
  escaped: boolean;
  carriedFuseIds: string[];
}

export interface CoopRoom {
  roomCode: string;
  hostId: string;
  difficulty: Difficulty;
  phase: 'lobby' | 'playing' | 'gameover';
  outcome: OutcomeType;
  elapsedSec: number;
  players: Map<string, CoopServerPlayer>;
  doors: DoorEntity[];
  lastBroadcastDoors: Map<string, boolean>;
  lockers: LockerEntity[];
  fuses: FuseEntity[];
  crates: CrateEntity[];
  stalker: StalkerState;
  fusesInstalled: number;
  breakerPowered: boolean;
  pendingSounds: SoundStimulus[];
}

export interface CoopTickOutput {
  tick: CoopWorldTickPayload;
  events: CoopWorldEventPayload[];
  ended?: { outcome: OutcomeType; elapsedSec: number; reason: string };
}

function sanitizePlayerName(raw: string, slot: number): string {
  const cleaned = String(raw || '')
    .replace(/[\r\n\t<>]/g, '')
    .trim()
    .slice(0, 18);
  return cleaned || `Инженер-${slot + 1}`;
}

export function generateRoomCode(existing: Set<string>, rng: () => number = Math.random): string {
  for (let attempt = 0; attempt < 64; attempt++) {
    let code = '';
    for (let i = 0; i < 4; i++) {
      const idx = Math.floor(rng() * ROOM_CODE_ALPHABET.length);
      code += ROOM_CODE_ALPHABET[idx];
    }
    if (!existing.has(code)) return code;
  }
  return `K${Math.floor(100 + rng() * 899)}`;
}

export class CoopRoomManager {
  private rooms = new Map<string, CoopRoom>();
  private playerToRoom = new Map<string, string>();
  private rng: () => number;

  constructor(rng: () => number = Math.random) {
    this.rng = rng;
  }

  public getRoomCount(): number {
    return this.rooms.size;
  }

  public getRoom(roomCode: string): CoopRoom | undefined {
    return this.rooms.get(roomCode.toUpperCase());
  }

  public getRoomForPlayer(playerId: string): CoopRoom | undefined {
    const code = this.playerToRoom.get(playerId);
    return code ? this.rooms.get(code) : undefined;
  }

  public getAllPlayingRooms(): CoopRoom[] {
    const out: CoopRoom[] = [];
    for (const room of this.rooms.values()) {
      if (room.phase === 'playing') out.push(room);
    }
    return out;
  }

  public createRoom(
    playerId: string,
    name: string,
    difficulty: Difficulty,
    skin?: PlayerSkinId
  ): { room: CoopRoom; lobby: CoopLobbyState } {
    this.leaveRoom(playerId);
    const code = generateRoomCode(new Set(this.rooms.keys()), this.rng);
    const spawn = gridToWorld(COOP_SPAWN_OFFSETS[0].gx, COOP_SPAWN_OFFSETS[0].gz);

    const player: CoopServerPlayer = {
      id: playerId,
      name: sanitizePlayerName(name, 0),
      slot: 0,
      color: COOP_SLOT_COLORS[0],
      skin: sanitizeSkin(skin, 0),
      floor: 0,
      x: spawn.x,
      z: spawn.z,
      yaw: PLAYER_SPAWN_YAW,
      pitch: 0,
      eyeHeight: STANDING_EYE_HEIGHT,
      flashlightOn: true,
      isCrouching: false,
      isSprinting: false,
      hidingLockerId: null,
      noiseLevel: 0.04,
      noiseRadius: 0,
      readingNote: false,
      alive: true,
      escaped: false,
      carriedFuseIds: [],
    };

    const diff: Difficulty = difficulty === 'nightmare' ? 'nightmare' : 'normal';
    const fuses = createInitialFuses(diff, this.rng);
    const doors = createInitialDoors(this.rng, false);
    const lastBroadcastDoors = new Map<string, boolean>();
    for (const d of doors) lastBroadcastDoors.set(d.id, d.isOpen);

    const room: CoopRoom = {
      roomCode: code,
      hostId: playerId,
      difficulty: diff,
      phase: 'lobby',
      outcome: 'none',
      elapsedSec: 0,
      players: new Map([[playerId, player]]),
      doors,
      lastBroadcastDoors,
      lockers: createInitialLockers(),
      fuses,
      crates: createInitialCrates(fuses, diff, this.rng),
      stalker: createInitialStalker(FLOOR_COUNT - 1, this.rng),
      fusesInstalled: 0,
      breakerPowered: false,
      pendingSounds: [],
    };

    this.rooms.set(code, room);
    this.playerToRoom.set(playerId, code);
    return { room, lobby: this.toLobbyState(room) };
  }

  public joinRoom(
    playerId: string,
    rawCode: string,
    name: string,
    skin?: PlayerSkinId
  ): { ok: true; room: CoopRoom; lobby: CoopLobbyState } | { ok: false; error: string } {
    const code = String(rawCode || '')
      .trim()
      .toUpperCase();
    const room = this.rooms.get(code);
    if (!room) {
      return { ok: false, error: `Комната «${code || '????'}» не найдена.` };
    }
    if (room.players.has(playerId)) {
      return { ok: true, room, lobby: this.toLobbyState(room) };
    }
    if (room.phase === 'playing') {
      return { ok: false, error: 'Смена в этой комнате уже началась.' };
    }
    if (room.players.size >= MAX_COOP_PLAYERS) {
      return { ok: false, error: `Комната заполнена (максимум ${MAX_COOP_PLAYERS} игрока).` };
    }

    this.leaveRoom(playerId);

    // Pick lowest free slot 0..3
    const usedSlots = new Set(Array.from(room.players.values()).map((p) => p.slot));
    let slot = 0;
    while (usedSlots.has(slot) && slot < MAX_COOP_PLAYERS) slot++;
    const spawnOffset = COOP_SPAWN_OFFSETS[slot % COOP_SPAWN_OFFSETS.length];
    const spawn = gridToWorld(spawnOffset.gx, spawnOffset.gz);

    const member: CoopServerPlayer = {
      id: playerId,
      name: sanitizePlayerName(name, slot),
      slot,
      color: COOP_SLOT_COLORS[slot % COOP_SLOT_COLORS.length],
      skin: sanitizeSkin(skin, slot),
      floor: 0,
      x: spawn.x,
      z: spawn.z,
      yaw: PLAYER_SPAWN_YAW,
      pitch: 0,
      eyeHeight: STANDING_EYE_HEIGHT,
      flashlightOn: true,
      isCrouching: false,
      isSprinting: false,
      hidingLockerId: null,
      noiseLevel: 0.04,
      noiseRadius: 0,
      readingNote: false,
      alive: true,
      escaped: false,
      carriedFuseIds: [],
    };

    room.players.set(playerId, member);
    this.playerToRoom.set(playerId, code);
    return { ok: true, room, lobby: this.toLobbyState(room) };
  }

  public leaveRoom(
    playerId: string
  ): {
    roomCode: string;
    room: CoopRoom | null;
    lobby: CoopLobbyState | null;
    droppedFusesEvent?: CoopWorldEventPayload;
    ended?: { outcome: OutcomeType; elapsedSec: number; reason: string };
  } | null {
    const code = this.playerToRoom.get(playerId);
    if (!code) return null;
    this.playerToRoom.delete(playerId);

    const room = this.rooms.get(code);
    if (!room) return null;

    const leaving = room.players.get(playerId);
    let droppedFusesEvent: CoopWorldEventPayload | undefined;

    // Drop any carried fuses cleanly if leaving mid-match so teammates can finish
    if (leaving && room.phase === 'playing' && leaving.carriedFuseIds.length > 0) {
      droppedFusesEvent = this.dropPlayerFuses(room, leaving);
    }

    room.players.delete(playerId);

    if (room.players.size === 0) {
      this.rooms.delete(code);
      return { roomCode: code, room: null, lobby: null };
    }

    if (room.hostId === playerId) {
      const nextHost = room.players.values().next().value;
      if (nextHost) room.hostId = nextHost.id;
    }

    const ended = room.phase === 'playing' ? this.evaluateMatchEnd(room) : undefined;
    return {
      roomCode: code,
      room,
      lobby: this.toLobbyState(room),
      droppedFusesEvent,
      ended,
    };
  }

  public setDifficulty(playerId: string, difficulty: Difficulty): CoopLobbyState | null {
    const room = this.getRoomForPlayer(playerId);
    if (!room || room.hostId !== playerId || room.phase === 'playing') return null;
    room.difficulty = difficulty === 'nightmare' ? 'nightmare' : 'normal';
    return this.toLobbyState(room);
  }

  public setSkin(playerId: string, skin: PlayerSkinId): CoopLobbyState | null {
    const room = this.getRoomForPlayer(playerId);
    if (!room || room.phase === 'playing') return null;
    const p = room.players.get(playerId);
    if (!p) return null;
    p.skin = sanitizeSkin(skin, p.slot);
    return this.toLobbyState(room);
  }

  public startMatch(
    playerId: string
  ): { ok: true; room: CoopRoom; perPlayerInit: Map<string, CoopMatchInitPayload> } | { ok: false; error: string } {
    const room = this.getRoomForPlayer(playerId);
    if (!room) return { ok: false, error: 'Вы не находитесь в комнате.' };
    if (room.hostId !== playerId) {
      return { ok: false, error: 'Только хост может начать смену.' };
    }

    room.phase = 'playing';
    room.outcome = 'none';
    room.elapsedSec = 0;
    room.doors = createInitialDoors(this.rng, false);
    room.lastBroadcastDoors = new Map<string, boolean>();
    for (const d of room.doors) room.lastBroadcastDoors.set(d.id, d.isOpen);
    room.lockers = createInitialLockers();
    room.fuses = createInitialFuses(room.difficulty, this.rng);
    room.crates = createInitialCrates(room.fuses, room.difficulty, this.rng);
    room.stalker = createInitialStalker(FLOOR_COUNT - 1, this.rng);
    room.fusesInstalled = 0;
    room.breakerPowered = false;
    room.pendingSounds = [];

    for (const p of room.players.values()) {
      const sp = COOP_SPAWN_OFFSETS[p.slot % COOP_SPAWN_OFFSETS.length];
      const w = gridToWorld(sp.gx, sp.gz);
      p.floor = 0;
      p.x = w.x;
      p.z = w.z;
      p.yaw = PLAYER_SPAWN_YAW;
      p.pitch = 0;
      p.eyeHeight = STANDING_EYE_HEIGHT;
      p.flashlightOn = true;
      p.isCrouching = false;
      p.isSprinting = false;
      p.hidingLockerId = null;
      p.noiseLevel = 0.04;
      p.noiseRadius = 0;
      p.readingNote = false;
      p.alive = true;
      p.escaped = false;
      p.carriedFuseIds = [];
    }

    const playersSync = this.toPlayersSync(room);
    const stalkerSync = this.toStalkerSync(room.stalker);
    const doorsSync = room.doors.map((d) => ({ id: d.id, isOpen: d.isOpen, openDir: d.openDir }));
    const requiredFuses = getRequiredFuses(room.difficulty);

    const perPlayerInit = new Map<string, CoopMatchInitPayload>();
    for (const pid of room.players.keys()) {
      perPlayerInit.set(pid, {
        roomCode: room.roomCode,
        difficulty: room.difficulty,
        localPlayerId: pid,
        fuses: room.fuses.map((f) => ({ ...f })),
        crates: room.crates.map((c) => ({ ...c })),
        doors: doorsSync,
        players: playersSync,
        stalker: stalkerSync,
        fusesInstalled: room.fusesInstalled,
        requiredFuses,
        breakerPowered: room.breakerPowered,
      });
    }

    return { ok: true, room, perPlayerInit };
  }

  public updatePlayerPose(
    playerId: string,
    pose: {
      floor?: number;
      x: number;
      z: number;
      yaw: number;
      pitch: number;
      eyeHeight: number;
      flashlightOn: boolean;
      isCrouching: boolean;
      isSprinting: boolean;
      hidingLockerId: string | null;
      noiseLevel: number;
      noiseRadius: number;
      readingNote: boolean;
    }
  ): void {
    const room = this.getRoomForPlayer(playerId);
    if (!room || room.phase !== 'playing') return;
    const p = room.players.get(playerId);
    if (!p || !p.alive || p.escaped) return;

    const maxX = (MAP_WIDTH - 1) * TILE_SIZE;
    const maxZ = (MAP_HEIGHT - 1) * TILE_SIZE;
    if (typeof pose.floor === 'number' && Number.isFinite(pose.floor)) {
      p.floor = Math.max(0, Math.min(2, Math.round(pose.floor)));
    }
    p.x = Math.max(TILE_SIZE * 0.5, Math.min(maxX, Number.isFinite(pose.x) ? pose.x : p.x));
    p.z = Math.max(TILE_SIZE * 0.5, Math.min(maxZ, Number.isFinite(pose.z) ? pose.z : p.z));
    p.yaw = Number.isFinite(pose.yaw) ? pose.yaw : p.yaw;
    p.pitch = Math.max(-1.4, Math.min(1.4, Number.isFinite(pose.pitch) ? pose.pitch : p.pitch));
    p.eyeHeight = Math.max(0.8, Math.min(2.0, Number.isFinite(pose.eyeHeight) ? pose.eyeHeight : p.eyeHeight));
    p.flashlightOn = Boolean(pose.flashlightOn);
    p.isCrouching = Boolean(pose.isCrouching);
    p.isSprinting = Boolean(pose.isSprinting);
    p.hidingLockerId = typeof pose.hidingLockerId === 'string' ? pose.hidingLockerId : null;
    p.noiseLevel = Math.max(0, Math.min(1, Number.isFinite(pose.noiseLevel) ? pose.noiseLevel : 0));
    p.noiseRadius = Math.max(0, Math.min(30, Number.isFinite(pose.noiseRadius) ? pose.noiseRadius : 0));
    p.readingNote = Boolean(pose.readingNote);
  }

  public pushPlayerNoise(
    playerId: string,
    x: number,
    z: number,
    radius: number,
    priority: 'normal' | 'alarm' | 'distraction' = 'normal'
  ): void {
    const room = this.getRoomForPlayer(playerId);
    if (!room || room.phase !== 'playing') return;
    const p = room.players.get(playerId);
    if (!p || !p.alive || p.escaped) return;
    room.pendingSounds.push({
      x: Number.isFinite(x) ? x : p.x,
      z: Number.isFinite(z) ? z : p.z,
      floor: p.floor,
      radius: Math.max(0, Math.min(48, radius)),
      priority,
    });
  }

  public handleInteraction(
    playerId: string,
    kind: 'fuse' | 'crate' | 'door' | 'breaker' | 'exit',
    id: string
  ): {
    room: CoopRoom;
    events: CoopWorldEventPayload[];
    ended?: { outcome: OutcomeType; elapsedSec: number; reason: string };
  } | null {
    const room = this.getRoomForPlayer(playerId);
    if (!room || room.phase !== 'playing') return null;
    const p = room.players.get(playerId);
    if (!p || !p.alive || p.escaped) return null;

    const events: CoopWorldEventPayload[] = [];
    const requiredFuses = getRequiredFuses(room.difficulty);

    if (kind === 'fuse') {
      const fuse = room.fuses.find((f) => f.id === id);
      if (fuse && !fuse.collected && Math.hypot(p.x - fuse.x, p.z - fuse.z) <= 4.2) {
        fuse.collected = true;
        p.carriedFuseIds.push(fuse.id);
        events.push({
          kind: 'fuse_taken',
          fuseId: fuse.id,
          playerId: p.id,
          playerName: p.name,
          fusesCarried: p.carriedFuseIds.length,
        });
      }
    } else if (kind === 'crate') {
      const crate = room.crates.find((c) => c.id === id);
      if (crate && Math.hypot(p.x - crate.x, p.z - crate.z) <= 4.2) {
        if (!crate.isOpen) {
          crate.isOpen = true;
          crate.openAmount = 1;
          room.pendingSounds.push({ x: crate.x, z: crate.z, radius: 7.5, priority: 'normal' });
          events.push({
            kind: 'crate_opened',
            crateId: crate.id,
            hasBattery: crate.hasBattery,
            playerId: p.id,
            playerName: p.name,
          });
        } else if (crate.hasBattery && !crate.batteryCollected) {
          crate.batteryCollected = true;
          events.push({
            kind: 'crate_battery_taken',
            crateId: crate.id,
            playerId: p.id,
            playerName: p.name,
          });
        }
      }
    } else if (kind === 'door') {
      const door = room.doors.find((d) => d.id === id);
      if (door && (door.cooldownTimer ?? 0) <= 0) {
        const dp = gridToWorld(door.gx, door.gz);
        if (Math.hypot(p.x - dp.x, p.z - dp.z) <= 4.4) {
          const nextOpen = !door.isOpen;
          if (nextOpen) {
            door.openDir = computeDoorOpenDir(door, p.x, p.z);
          }
          door.isOpen = nextOpen;
          door.cooldownTimer = 1.0;
          room.pendingSounds.push({ x: dp.x, z: dp.z, radius: 13.5, priority: 'normal' });
          events.push({
            kind: 'door_toggled',
            doorId: door.id,
            isOpen: door.isOpen,
            openDir: door.openDir,
            playerName: p.name,
          });
        }
      }
    } else if (kind === 'breaker') {
      if (Math.hypot(p.x - BREAKER_PANEL_POS.x, p.z - BREAKER_PANEL_POS.z) <= 4.6) {
        if (room.breakerPowered) {
          events.push({
            kind: 'status_message',
            message: 'Питание уже подано — бегите к южному шлюзу!',
          });
        } else if (p.carriedFuseIds.length > 0 && room.fusesInstalled < requiredFuses) {
          // Each completed 5s / 10s timed installation inserts ONE fuse into the panel
          p.carriedFuseIds.splice(0, 1);
          room.fusesInstalled = Math.min(requiredFuses, room.fusesInstalled + 1);
          const allIn = room.fusesInstalled >= requiredFuses;
          if (allIn) {
            room.breakerPowered = true;
          }
          room.pendingSounds.push({
            x: BREAKER_PANEL_POS.x,
            z: BREAKER_PANEL_POS.z,
            radius: allIn ? 48 : 15,
            priority: allIn ? 'alarm' : 'normal',
          });
          events.push({
            kind: 'breaker_updated',
            fusesInstalled: room.fusesInstalled,
            requiredFuses,
            breakerPowered: room.breakerPowered,
            playerName: p.name,
            alarmTriggered: allIn,
          });
        } else if (room.fusesInstalled >= requiredFuses) {
          room.breakerPowered = true;
          room.pendingSounds.push({
            x: BREAKER_PANEL_POS.x,
            z: BREAKER_PANEL_POS.z,
            radius: 48,
            priority: 'alarm',
          });
          events.push({
            kind: 'breaker_updated',
            fusesInstalled: room.fusesInstalled,
            requiredFuses,
            breakerPowered: true,
            playerName: p.name,
            alarmTriggered: true,
          });
        } else {
          events.push({
            kind: 'status_message',
            message: `Нужно ещё ${requiredFuses - room.fusesInstalled} предохр. для запуска щитка`,
            sound: 'locked',
          });
        }
      }
    } else if (kind === 'exit') {
      if (Math.hypot(p.x - EXIT_BULKHEAD_POS.x, p.z - EXIT_BULKHEAD_POS.z) <= 4.8) {
        if (!room.breakerPowered) {
          events.push({
            kind: 'status_message',
            message: 'Шлюз обесточен — восстановите питание на главном щитке',
            sound: 'locked',
          });
        } else {
          p.escaped = true;
          events.push({
            kind: 'player_escaped',
            playerId: p.id,
            playerName: p.name,
          });
        }
      }
    }

    const ended = this.evaluateMatchEnd(room);
    return { room, events, ended };
  }

  public stepRoom(room: CoopRoom, dt: number): CoopTickOutput {
    room.elapsedSec += dt;
    const events: CoopWorldEventPayload[] = [];

    // Smooth door physics openAmount & cooldowns on server so LOS & Stalker collisions match clients 1:1
    stepDoorCooldowns(room.doors, dt);
    for (const d of room.doors) {
      d.openAmount = stepDoorOpenAmount(d.openAmount, d.isOpen, dt);
    }

    // Select active target player for Stalker AI: nearest alive, non-escaped, non-note-reading survivor
    const activePlayers = Array.from(room.players.values()).filter(
      (p) => p.alive && !p.escaped && !p.readingNote
    );

    if (activePlayers.length > 0) {
      // Feed audible sprint/walk noise from all non-target active players into pendingSounds too
      let target = activePlayers[0];
      let bestScore = Infinity;
      for (const candidate of activePlayers) {
        const dist = Math.hypot(candidate.x - room.stalker.x, candidate.z - room.stalker.z);
        const loudBonus = candidate.noiseRadius > 10 ? -4.5 : 0;
        const hidePenalty = candidate.hidingLockerId ? 6.0 : 0;
        const score = dist + loudBonus + hidePenalty;
        if (score < bestScore) {
          bestScore = score;
          target = candidate;
        }
      }
      for (const other of activePlayers) {
        if (other.id !== target.id && other.noiseRadius >= 11) {
          room.pendingSounds.push({
            x: other.x,
            z: other.z,
            radius: other.noiseRadius,
            priority: 'normal',
          });
        }
      }

      const targetAdapter = this.toPlayerStateAdapter(target, room);
      const aiRes = stepStalkerAI(
        room.stalker,
        targetAdapter,
        room.doors,
        room.difficulty,
        dt,
        room.pendingSounds,
        this.rng,
        {
          obstacles: {
            crates: room.crates,
            fuses: room.fuses,
            lockers: room.lockers,
          },
        }
      );
      room.pendingSounds.length = 0;

      if (aiRes.openedDoorId) {
        const opened = room.doors.find((d) => d.id === aiRes.openedDoorId);
        if (opened) {
          events.push({
            kind: 'door_toggled',
            doorId: opened.id,
            isOpen: true,
            openDir: opened.openDir,
            playerName: 'Тварь',
          });
        }
      }

      // Check catch against target (or any exposed alive survivor colliding directly with Stalker!)
      const caughtVictim = aiRes.caught
        ? target
        : activePlayers.find(
            (p) =>
              !p.hidingLockerId &&
              Math.hypot(p.x - room.stalker.x, p.z - room.stalker.z) < 1.15
          );

      if (caughtVictim) {
        caughtVictim.alive = false;
        caughtVictim.hidingLockerId = null;
        const sawInLocker = room.stalker.sawPlayerEnterLocker;
        events.push({
          kind: 'player_caught',
          playerId: caughtVictim.id,
          playerName: caughtVictim.name,
          sawInLocker,
        });

        // Drop carried fuses at victim's position so teammates can finish!
        if (caughtVictim.carriedFuseIds.length > 0) {
          events.push(this.dropPlayerFuses(room, caughtVictim));
        }

        // Briefly reset Stalker phase so it smoothly transitions to hunting next survivor instead of instant double-kill
        room.stalker.phase = 'investigate';
        room.stalker.stateTimer = 4.0;
        room.stalker.sawPlayerEnterLocker = false;
      }
    } else {
      room.pendingSounds.length = 0;
    }

    const ended = this.evaluateMatchEnd(room);

    // Optimized delta door serialization: only transmit doors whose state actually changed!
    const changedDoors: { id: string; isOpen: boolean; openDir?: 1 | -1 }[] = [];
    for (const d of room.doors) {
      if (room.lastBroadcastDoors.get(d.id) !== d.isOpen) {
        room.lastBroadcastDoors.set(d.id, d.isOpen);
        changedDoors.push({ id: d.id, isOpen: d.isOpen, openDir: d.openDir });
      }
    }

    const tick: CoopWorldTickPayload = {
      elapsedSec: Math.floor(room.elapsedSec),
      players: this.toPlayersSync(room),
      stalker: this.toStalkerSync(room.stalker),
      doors: changedDoors,
      fusesInstalled: room.fusesInstalled,
      breakerPowered: room.breakerPowered,
    };

    return { tick, events, ended };
  }

  private dropPlayerFuses(room: CoopRoom, player: CoopServerPlayer): CoopWorldEventPayload {
    const dropped: { id: string; x: number; z: number }[] = [];
    for (let i = 0; i < player.carriedFuseIds.length; i++) {
      const fid = player.carriedFuseIds[i];
      const fuse = room.fuses.find((f) => f.id === fid);
      if (fuse) {
        fuse.collected = false;
        fuse.x = player.x + (i - (player.carriedFuseIds.length - 1) * 0.5) * 0.55;
        fuse.z = player.z;
        dropped.push({ id: fuse.id, x: fuse.x, z: fuse.z });
      }
    }
    player.carriedFuseIds = [];
    return {
      kind: 'fuse_dropped',
      fuses: dropped,
      playerName: player.name,
    };
  }

  private evaluateMatchEnd(
    room: CoopRoom
  ): { outcome: OutcomeType; elapsedSec: number; reason: string } | undefined {
    if (room.phase !== 'playing') return undefined;
    const all = Array.from(room.players.values());
    if (all.length === 0) return undefined;

    const aliveNotEscaped = all.filter((p) => p.alive && !p.escaped);
    const escapedPlayers = all.filter((p) => p.escaped);

    if (aliveNotEscaped.length === 0) {
      room.phase = 'gameover';
      if (escapedPlayers.length > 0) {
        room.outcome = 'escaped';
        const names = escapedPlayers.map((p) => p.name).join(', ');
        return {
          outcome: 'escaped',
          elapsedSec: Math.floor(room.elapsedSec),
          reason:
            escapedPlayers.length === all.length
              ? 'Весь отряд выбрался через южный гермошлюз!'
              : `Выжившие (${names}) прорвались через южный шлюз.`,
        };
      } else {
        room.outcome = 'caught';
        return {
          outcome: 'caught',
          elapsedSec: Math.floor(room.elapsedSec),
          reason: 'Весь отряд погиб в темноте «Корпуса-4».',
        };
      }
    }
    return undefined;
  }

  public toLobbyState(room: CoopRoom): CoopLobbyState {
    const members = Array.from(room.players.values())
      .sort((a, b) => a.slot - b.slot)
      .map((p) => ({
        id: p.id,
        name: p.name,
        slot: p.slot,
        color: p.color,
        skin: p.skin,
        isHost: p.id === room.hostId,
      }));
    return {
      roomCode: room.roomCode,
      hostId: room.hostId,
      difficulty: room.difficulty,
      phase: room.phase,
      members,
    };
  }

  private toPlayersSync(room: CoopRoom): CoopPlayerSync[] {
    return Array.from(room.players.values())
      .sort((a, b) => a.slot - b.slot)
      .map((p) => ({
        id: p.id,
        name: p.name,
        slot: p.slot,
        color: p.color,
        skin: p.skin,
        floor: p.floor,
        x: Math.round(p.x * 100) / 100,
        z: Math.round(p.z * 100) / 100,
        yaw: Math.round(p.yaw * 1000) / 1000,
        pitch: Math.round(p.pitch * 1000) / 1000,
        eyeHeight: Math.round(p.eyeHeight * 100) / 100,
        flashlightOn: p.flashlightOn,
        isCrouching: p.isCrouching,
        isSprinting: p.isSprinting,
        hidingLockerId: p.hidingLockerId,
        alive: p.alive,
        escaped: p.escaped,
        fusesCarried: p.carriedFuseIds.length,
      }));
  }

  private toStalkerSync(s: StalkerState): CoopStalkerSync {
    return {
      x: Math.round(s.x * 100) / 100,
      z: Math.round(s.z * 100) / 100,
      yaw: Math.round(s.yaw * 1000) / 1000,
      phase: s.phase,
      stance: s.stance,
      wallNormal: s.wallNormal ? { x: s.wallNormal.x, z: s.wallNormal.z } : null,
      walkCycle: Math.round(s.walkCycle * 100) / 100,
      emInterference: Math.round(s.emInterference * 100) / 100,
      justFootstep: s.justFootstep,
      justChangedPhase: s.justChangedPhase,
    };
  }

  private toPlayerStateAdapter(p: CoopServerPlayer, room: CoopRoom): PlayerState {
    return {
      x: p.x,
      y: p.floor * 3.8,
      z: p.z,
      floor: p.floor,
      yaw: p.yaw,
      pitch: p.pitch,
      eyeHeight: p.eyeHeight,
      stamina: 100,
      staminaExhausted: false,
      battery: 100,
      spareBatteries: 0,
      flashlightOn: p.flashlightOn,
      isCrouching: p.isCrouching,
      inVent: false,
      isSprinting: p.isSprinting,
      isCranking: false,
      isInstallingFuse: false,
      fuseInstallElapsed: 0,
      hidingLockerId: p.hidingLockerId,
      breathRemaining: 15,
      noiseLevel: p.noiseLevel,
      noiseRadius: p.noiseRadius,
      fusesCarried: p.carriedFuseIds.length,
      fusesInstalled: room.fusesInstalled,
      breakerPowered: room.breakerPowered,
      keysHeld: [],
      keycardsHeld: ['card_safe', 'card_vent'],
      keycardsApplied: ['card_safe', 'card_vent'],
      notesReadIds: [],
      exploredTiles: new Set(),
      inventory: createStarterInventory(),
      selectedSlot: 0,
      energyBoostTimer: 0,
      consumeLockTimer: 0,
      stealthVisibility: p.flashlightOn ? 0.92 : p.isCrouching ? 0.2 : 0.52,
      stealthLabel: p.flashlightOn ? 'НА СВЕТУ' : p.isCrouching ? 'В ТЕНИ' : 'ЗАМЕТЕН',
      tapesCollectedIds: [],
      tapesWatchedIds: [],
      handInjured: false,
      eyeInjured: false,
      legInjured: false,
    };
  }
}

export { DOOR_MAX_SWING_RAD };
