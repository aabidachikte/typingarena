import express from 'express';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';
import { PASSAGES } from '../shared/passages.js';
import type { ServerMessage } from '../shared/types.js';
import { RoomManager, type RoomManagerOptions } from './roomManager.js';
import { attachWebSocketHandler } from './wsHandler.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export interface ArenaServerInstance {
  app: express.Express;
  server: http.Server;
  wss: WebSocketServer;
  roomManager: RoomManager;
  close: () => Promise<void>;
}

export function createArenaServer(
  options: Omit<RoomManagerOptions, 'onBroadcast'> = {}
): ArenaServerInstance {
  const app = express();
  app.use(express.json());

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws' });

  // Late-bound broadcaster so RoomManager can push directly to subscribed room sockets.
  let broadcaster: ((roomCode: string, message: ServerMessage) => void) | null =
    null;

  const roomManager = new RoomManager({
    ...options,
    onBroadcast: (code, message) => {
      broadcaster?.(code, message);
    },
  });

  const wsBinding = attachWebSocketHandler(wss, roomManager) as {
    cleanup: () => void;
    broadcastToRoom: (roomCode: string, message: ServerMessage) => void;
  };
  broadcaster = wsBinding.broadcastToRoom;

  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      activeRooms: roomManager.getActiveRoomCount(),
      passagesCount: PASSAGES.length,
      timestamp: Date.now(),
    });
  });

  app.get('/api/passages', (_req, res) => {
    res.json({ passages: PASSAGES });
  });

  app.get('/api/rooms/:code', (req, res) => {
    const snapshot = roomManager.getRoomSnapshot(req.params.code);
    if (!snapshot) {
      res.status(404).json({ error: 'Room not found' });
      return;
    }
    res.json({
      code: snapshot.code,
      phase: snapshot.phase,
      settings: snapshot.settings,
      playerCount: snapshot.players.filter((p) => p.status !== 'disconnected')
        .length,
      roundNumber: snapshot.roundNumber,
    });
  });

  if (process.env.NODE_ENV === 'production') {
    const clientDistDir = path.resolve(__dirname, '../../../dist/client');
    app.use(express.static(clientDistDir));
    app.get('*splat', (_req, res) => {
      res.sendFile(path.join(clientDistDir, 'index.html'));
    });
  }

  return {
    app,
    server,
    wss,
    roomManager,
    close: async () => {
      wsBinding.cleanup();
      for (const client of wss.clients) {
        client.terminate();
      }
      await new Promise<void>((resolve) => wss.close(() => resolve()));
      server.closeAllConnections();
      await new Promise<void>((resolve) => server.close(() => resolve()));
    },
  };
}

const isMainModule =
  process.argv[1] &&
  path.resolve(process.argv[1]) === path.resolve(__filename);

if (isMainModule) {
  const port = Number(process.env.PORT ?? 3001);
  const arena = createArenaServer();
  arena.server.listen(port, () => {
    console.log(
      `[TypingArena] HTTP + WebSocket server listening on http://localhost:${port}`
    );
  });
}
