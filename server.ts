import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { WebSocket, WebSocketServer } from 'ws';
import { CoopRoomManager, type CoopRoom } from './src/game/coopRoom.ts';
import type { ClientToServerMessage, ServerToClientMessage } from './src/game/coopTypes.ts';
import { buildWindowsGameZip } from './src/windows/windowsBundleBuilder.ts';
import { FeedbackStore } from './src/server/feedbackStore.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const DIST_DIR = path.resolve(__dirname, 'dist');
const DIST_INDEX_HTML = path.join(DIST_DIR, 'index.html');
const IS_PROD =
  process.env.NODE_ENV === 'production' ||
  (process.env.npm_lifecycle_event === 'start' && fs.existsSync(DIST_INDEX_HTML));

async function startServer(): Promise<void> {
  const app = express();
  app.use(express.json({ limit: '16kb' }));

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws' });

  const roomManager = new CoopRoomManager();
  const feedbackStore = new FeedbackStore(path.resolve(__dirname, 'data'));
  const sockets = new Map<string, WebSocket>();

  function sendTo(playerId: string, msg: ServerToClientMessage): void {
    const ws = sockets.get(playerId);
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(msg));
    }
  }

  function broadcastRoom(room: CoopRoom, msg: ServerToClientMessage): void {
    const raw = JSON.stringify(msg);
    for (const pid of room.players.keys()) {
      const ws = sockets.get(pid);
      if (ws && ws.readyState === WebSocket.OPEN) {
        ws.send(raw);
      }
    }
  }

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, rooms: roomManager.getRoomCount() });
  });

  app.get('/api/feedback', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json({ ok: true, items: feedbackStore.list(30) });
  });

  app.post('/api/feedback', (req, res) => {
    const clientKey = req.ip || req.socket.remoteAddress || 'local';
    const result = feedbackStore.submit(req.body ?? {}, clientKey);
    if (!result.ok) {
      res.status(result.status).json({ ok: false, error: result.error });
      return;
    }
    res.status(201).json({ ok: true, entry: result.entry });
  });

  app.get('/api/windows-bundle', (_req, res) => {
    try {
      const distDir = path.resolve(__dirname, 'dist');
      const zipBuf = buildWindowsGameZip(distDir);
      res.setHeader('Content-Type', 'application/zip');
      res.setHeader('Content-Disposition', 'attachment; filename="KORPUS-4-Windows.zip"');
      res.setHeader('Cache-Control', 'no-store');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.send(zipBuf);
    } catch {
      res.status(503).json({
        error: 'Сборка dist не найдена на сервере. Пересоберите проект и повторите загрузку.',
      });
    }
  });

  wss.on('connection', (ws) => {
    const playerId = crypto.randomUUID();
    sockets.set(playerId, ws);

    ws.on('message', (data) => {
      let msg: ClientToServerMessage;
      try {
        msg = JSON.parse(String(data)) as ClientToServerMessage;
      } catch {
        sendTo(playerId, { type: 'error', message: 'Некорректный формат сообщения.' });
        return;
      }

      if (msg.type === 'create_room') {
        const { lobby } = roomManager.createRoom(playerId, msg.name, msg.difficulty, msg.skin);
        sendTo(playerId, { type: 'room_joined', playerId, lobby });
      } else if (msg.type === 'join_room') {
        const res = roomManager.joinRoom(playerId, msg.roomCode, msg.name, msg.skin);
        if (!res.ok) {
          sendTo(playerId, { type: 'error', message: res.error });
          return;
        }
        sendTo(playerId, { type: 'room_joined', playerId, lobby: res.lobby });
        broadcastRoom(res.room, { type: 'lobby_state', lobby: res.lobby });
      } else if (msg.type === 'leave_room') {
        const left = roomManager.leaveRoom(playerId);
        if (left && left.room && left.lobby) {
          if (left.droppedFusesEvent) {
            broadcastRoom(left.room, { type: 'world_event', event: left.droppedFusesEvent });
          }
          broadcastRoom(left.room, { type: 'lobby_state', lobby: left.lobby });
          if (left.ended) {
            broadcastRoom(left.room, {
              type: 'match_ended',
              outcome: left.ended.outcome,
              elapsedSec: left.ended.elapsedSec,
              reason: left.ended.reason,
            });
          }
        }
      } else if (msg.type === 'set_difficulty') {
        const lobby = roomManager.setDifficulty(playerId, msg.difficulty);
        const room = roomManager.getRoomForPlayer(playerId);
        if (lobby && room) {
          broadcastRoom(room, { type: 'lobby_state', lobby });
        }
      } else if (msg.type === 'set_skin') {
        const lobby = roomManager.setSkin(playerId, msg.skin);
        const room = roomManager.getRoomForPlayer(playerId);
        if (lobby && room) {
          broadcastRoom(room, { type: 'lobby_state', lobby });
        }
      } else if (msg.type === 'start_match' || msg.type === 'restart_match') {
        const res = roomManager.startMatch(playerId);
        if (!res.ok) {
          sendTo(playerId, { type: 'error', message: res.error });
          return;
        }
        broadcastRoom(res.room, { type: 'lobby_state', lobby: roomManager.toLobbyState(res.room) });
        for (const [pid, init] of res.perPlayerInit.entries()) {
          sendTo(pid, { type: 'match_started', init });
        }
      } else if (msg.type === 'player_pose') {
        roomManager.updatePlayerPose(playerId, msg);
      } else if (msg.type === 'player_noise') {
        roomManager.pushPlayerNoise(playerId, msg.x, msg.z, msg.radius, msg.priority);
      } else if (msg.type === 'player_interact') {
        const res = roomManager.handleInteraction(playerId, msg.kind, msg.id);
        if (!res) return;
        for (const ev of res.events) {
          broadcastRoom(res.room, { type: 'world_event', event: ev });
        }
        if (res.ended) {
          broadcastRoom(res.room, {
            type: 'match_ended',
            outcome: res.ended.outcome,
            elapsedSec: res.ended.elapsedSec,
            reason: res.ended.reason,
          });
          broadcastRoom(res.room, {
            type: 'lobby_state',
            lobby: roomManager.toLobbyState(res.room),
          });
        }
      }
    });

    ws.on('close', () => {
      sockets.delete(playerId);
      const left = roomManager.leaveRoom(playerId);
      if (left && left.room && left.lobby) {
        if (left.droppedFusesEvent) {
          broadcastRoom(left.room, { type: 'world_event', event: left.droppedFusesEvent });
        }
        broadcastRoom(left.room, { type: 'lobby_state', lobby: left.lobby });
        if (left.ended) {
          broadcastRoom(left.room, {
            type: 'match_ended',
            outcome: left.ended.outcome,
            elapsedSec: left.ended.elapsedSec,
            reason: left.ended.reason,
          });
        }
      }
    });
  });

  // Optimized authoritative co-op loop: simulates cleanly at ~15Hz (66ms) with delta doors & zero idle overhead
  const TICK_MS = 66;
  let lastTickMs = Date.now();
  setInterval(() => {
    const activeRooms = roomManager.getAllPlayingRooms();
    const now = Date.now();
    const dt = Math.min(0.1, Math.max(0.01, (now - lastTickMs) / 1000));
    lastTickMs = now;
    if (activeRooms.length === 0) return;

    for (const room of activeRooms) {
      const out = roomManager.stepRoom(room, dt);
      for (const ev of out.events) {
        broadcastRoom(room, { type: 'world_event', event: ev });
      }
      broadcastRoom(room, { type: 'world_tick', tick: out.tick });
      if (out.ended) {
        broadcastRoom(room, {
          type: 'match_ended',
          outcome: out.ended.outcome,
          elapsedSec: out.ended.elapsedSec,
          reason: out.ended.reason,
        });
        broadcastRoom(room, {
          type: 'lobby_state',
          lobby: roomManager.toLobbyState(room),
        });
      }
    }
  }, TICK_MS);

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(
      express.static(DIST_DIR, {
        setHeaders: (res, filePath) => {
          if (filePath.endsWith('.html')) {
            res.setHeader('Cache-Control', 'no-store');
          }
        },
      })
    );
    app.get('*', (req, res) => {
      if (req.path.startsWith('/api/') || req.path.startsWith('/assets/') || path.extname(req.path)) {
        res.status(404).end();
        return;
      }
      if (!fs.existsSync(DIST_INDEX_HTML)) {
        res.status(503).type('text/plain; charset=utf-8').send('Сборка игры не найдена.');
        return;
      }
      res.setHeader('Cache-Control', 'no-store');
      res.sendFile(DIST_INDEX_HTML);
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Korpus-4 server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
