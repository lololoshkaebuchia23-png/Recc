import {
  ClientToServerMessage,
  CoopLobbyState,
  CoopMatchInitPayload,
  CoopWorldEventPayload,
  CoopWorldTickPayload,
  ServerToClientMessage,
} from '../game/coopTypes';
import { Difficulty, OutcomeType } from '../game/types';

export interface CoopClientCallbacks {
  onConnectionChange?: (status: 'disconnected' | 'connecting' | 'connected') => void;
  onRoomJoined?: (playerId: string, lobby: CoopLobbyState) => void;
  onLobbyState?: (lobby: CoopLobbyState) => void;
  onMatchStarted?: (init: CoopMatchInitPayload) => void;
  onWorldTick?: (tick: CoopWorldTickPayload) => void;
  onWorldEvent?: (event: CoopWorldEventPayload) => void;
  onMatchEnded?: (outcome: OutcomeType, elapsedSec: number, reason: string) => void;
  onError?: (message: string) => void;
}

export class CoopNetworkClient {
  private ws: WebSocket | null = null;
  private callbacks: CoopClientCallbacks;
  private queue: ClientToServerMessage[] = [];
  private status: 'disconnected' | 'connecting' | 'connected' = 'disconnected';
  private closedManually = false;

  constructor(callbacks: CoopClientCallbacks) {
    this.callbacks = callbacks;
  }

  public getStatus(): 'disconnected' | 'connecting' | 'connected' {
    return this.status;
  }

  public connect(): void {
    if (this.ws && (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)) {
      return;
    }
    this.closedManually = false;
    this.setStatus('connecting');

    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const url = `${proto}//${window.location.host}/ws`;
    const ws = new WebSocket(url);
    this.ws = ws;

    ws.onopen = () => {
      this.setStatus('connected');
      while (this.queue.length > 0 && ws.readyState === WebSocket.OPEN) {
        const next = this.queue.shift()!;
        ws.send(JSON.stringify(next));
      }
    };

    ws.onmessage = (ev) => {
      try {
        const msg = JSON.parse(String(ev.data)) as ServerToClientMessage;
        this.handleMessage(msg);
      } catch {
        // Ignore malformed frame
      }
    };

    ws.onerror = () => {
      if (!this.closedManually) {
        this.callbacks.onError?.('Не удалось подключиться к серверу комнаты.');
      }
    };

    ws.onclose = () => {
      this.ws = null;
      this.setStatus('disconnected');
    };
  }

  public disconnect(): void {
    this.closedManually = true;
    this.queue.length = 0;
    if (this.ws) {
      try {
        if (this.ws.readyState === WebSocket.OPEN) {
          this.ws.send(JSON.stringify({ type: 'leave_room' } satisfies ClientToServerMessage));
        }
        this.ws.close();
      } catch {
        // Ignore
      }
      this.ws = null;
    }
    this.setStatus('disconnected');
  }

  public send(msg: ClientToServerMessage): void {
    if (!this.ws || this.ws.readyState === WebSocket.CLOSED || this.ws.readyState === WebSocket.CLOSING) {
      this.queue.push(msg);
      this.connect();
      return;
    }
    if (this.ws.readyState === WebSocket.CONNECTING) {
      this.queue.push(msg);
      return;
    }
    if (this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(msg));
    }
  }

  public createRoom(name: string, difficulty: Difficulty, skin?: import('../game/types').PlayerSkinId): void {
    this.send({ type: 'create_room', name, difficulty, skin });
  }

  public joinRoom(roomCode: string, name: string, skin?: import('../game/types').PlayerSkinId): void {
    this.send({ type: 'join_room', roomCode, name, skin });
  }

  public leaveRoom(): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ type: 'leave_room' } satisfies ClientToServerMessage));
    }
  }

  public setDifficulty(difficulty: Difficulty): void {
    this.send({ type: 'set_difficulty', difficulty });
  }

  public setSkin(skin: import('../game/types').PlayerSkinId): void {
    this.send({ type: 'set_skin', skin });
  }

  public startMatch(): void {
    this.send({ type: 'start_match' });
  }

  public restartMatch(): void {
    this.send({ type: 'restart_match' });
  }

  private setStatus(next: 'disconnected' | 'connecting' | 'connected'): void {
    if (this.status === next) return;
    this.status = next;
    this.callbacks.onConnectionChange?.(next);
  }

  private handleMessage(msg: ServerToClientMessage): void {
    if (msg.type === 'room_joined') {
      this.callbacks.onRoomJoined?.(msg.playerId, msg.lobby);
    } else if (msg.type === 'lobby_state') {
      this.callbacks.onLobbyState?.(msg.lobby);
    } else if (msg.type === 'match_started') {
      this.callbacks.onMatchStarted?.(msg.init);
    } else if (msg.type === 'world_tick') {
      this.callbacks.onWorldTick?.(msg.tick);
    } else if (msg.type === 'world_event') {
      this.callbacks.onWorldEvent?.(msg.event);
    } else if (msg.type === 'match_ended') {
      this.callbacks.onMatchEnded?.(msg.outcome, msg.elapsedSec, msg.reason);
    } else if (msg.type === 'error') {
      this.callbacks.onError?.(msg.message);
    }
  }
}
