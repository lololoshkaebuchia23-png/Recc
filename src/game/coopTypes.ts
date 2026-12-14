import type {
  CrateEntity,
  Difficulty,
  DoorEntity,
  FuseEntity,
  OutcomeType,
  PlayerSkinId,
  StalkerPhase,
  StalkerStance,
} from './types.ts';

export const MAX_COOP_PLAYERS = 4;

export const COOP_SLOT_COLORS: readonly string[] = [
  '#D4A43E', // Slot 0: Amber gold
  '#60A5FA', // Slot 1: Cold steel blue
  '#4ADE80', // Slot 2: Phosphor green
  '#F472B6', // Slot 3: Signal rose
];

export interface CoopLobbyMember {
  id: string;
  name: string;
  slot: number;
  color: string;
  skin: PlayerSkinId;
  isHost: boolean;
}

export interface CoopLobbyState {
  roomCode: string;
  hostId: string;
  difficulty: Difficulty;
  phase: 'lobby' | 'playing' | 'gameover';
  members: CoopLobbyMember[];
}

export interface CoopPlayerSync {
  id: string;
  name: string;
  slot: number;
  color: string;
  skin: PlayerSkinId;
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
  alive: boolean;
  escaped: boolean;
  fusesCarried: number;
}

export interface CoopStalkerSync {
  x: number;
  z: number;
  yaw: number;
  phase: StalkerPhase;
  stance: StalkerStance;
  wallNormal: { x: number; z: number } | null;
  walkCycle: number;
  emInterference: number;
  justFootstep: boolean;
  justChangedPhase: StalkerPhase | null;
}

export interface CoopDoorSync {
  id: string;
  isOpen: boolean;
  openDir?: 1 | -1;
}

export interface CoopMatchInitPayload {
  roomCode: string;
  difficulty: Difficulty;
  localPlayerId: string;
  fuses: FuseEntity[];
  crates: CrateEntity[];
  doors: CoopDoorSync[];
  players: CoopPlayerSync[];
  stalker: CoopStalkerSync;
  fusesInstalled: number;
  requiredFuses: number;
  breakerPowered: boolean;
}

export interface CoopWorldTickPayload {
  elapsedSec: number;
  players: CoopPlayerSync[];
  stalker: CoopStalkerSync;
  doors: CoopDoorSync[];
  fusesInstalled: number;
  breakerPowered: boolean;
}

export type CoopWorldEventPayload =
  | {
      kind: 'fuse_taken';
      fuseId: string;
      playerId: string;
      playerName: string;
      fusesCarried: number;
    }
  | {
      kind: 'fuse_dropped';
      fuses: { id: string; x: number; z: number }[];
      playerName: string;
    }
  | {
      kind: 'crate_opened';
      crateId: string;
      hasBattery: boolean;
      playerId: string;
      playerName: string;
    }
  | {
      kind: 'crate_battery_taken';
      crateId: string;
      playerId: string;
      playerName: string;
    }
  | {
      kind: 'door_toggled';
      doorId: string;
      isOpen: boolean;
      openDir?: 1 | -1;
      playerName: string;
    }
  | {
      kind: 'breaker_updated';
      fusesInstalled: number;
      requiredFuses: number;
      breakerPowered: boolean;
      playerName: string;
      alarmTriggered: boolean;
    }
  | {
      kind: 'player_escaped';
      playerId: string;
      playerName: string;
    }
  | {
      kind: 'player_caught';
      playerId: string;
      playerName: string;
      sawInLocker: boolean;
    }
  | {
      kind: 'status_message';
      message: string;
      sound?: 'locked' | 'note';
    };

// Client -> Server messages
export type ClientToServerMessage =
  | { type: 'create_room'; name: string; difficulty: Difficulty; skin?: PlayerSkinId }
  | { type: 'join_room'; roomCode: string; name: string; skin?: PlayerSkinId }
  | { type: 'leave_room' }
  | { type: 'set_difficulty'; difficulty: Difficulty }
  | { type: 'set_skin'; skin: PlayerSkinId }
  | { type: 'start_match' }
  | { type: 'restart_match' }
  | {
      type: 'player_pose';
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
  | {
      type: 'player_interact';
      kind: 'fuse' | 'crate' | 'door' | 'breaker' | 'exit';
      id: string;
    }
  | {
      type: 'player_noise';
      x: number;
      z: number;
      radius: number;
      priority?: 'normal' | 'alarm' | 'distraction';
    };

// Server -> Client messages
export type ServerToClientMessage =
  | { type: 'room_joined'; playerId: string; lobby: CoopLobbyState }
  | { type: 'lobby_state'; lobby: CoopLobbyState }
  | { type: 'match_started'; init: CoopMatchInitPayload }
  | { type: 'world_tick'; tick: CoopWorldTickPayload }
  | { type: 'world_event'; event: CoopWorldEventPayload }
  | { type: 'match_ended'; outcome: OutcomeType; elapsedSec: number; reason: string }
  | { type: 'error'; message: string };
