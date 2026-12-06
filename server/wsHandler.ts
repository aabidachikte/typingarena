import { WebSocket, WebSocketServer } from 'ws';
import type { ClientMessage, ServerMessage } from '../shared/types.js';
import { RoomError, RoomManager } from './roomManager.js';

interface TrackedSocket {
  ws: WebSocket;
  playerId: string | null;
  roomCode: string | null;
  isAlive: boolean;
}

export function attachWebSocketHandler(
  wss: WebSocketServer,
  roomManager: RoomManager
): { cleanup: () => void } {
  const socketsByPlayerId = new Map<string, TrackedSocket>();
  const roomMembers = new Map<string, Set<TrackedSocket>>();

  const send = (ws: WebSocket, message: ServerMessage) => {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(message));
    }
  };

  const broadcastToRoom = (roomCode: string, message: ServerMessage) => {
    const members = roomMembers.get(roomCode);
    if (!members) return;
    const serialized = JSON.stringify(message);
    for (const member of members) {
      if (member.ws.readyState === WebSocket.OPEN) {
        member.ws.send(serialized);
      }
    }
  };

  const subscribeSocketToRoom = (
    tracked: TrackedSocket,
    roomCode: string,
    playerId: string
  ) => {
    if (tracked.roomCode && tracked.roomCode !== roomCode) {
      roomMembers.get(tracked.roomCode)?.delete(tracked);
    }
    tracked.playerId = playerId;
    tracked.roomCode = roomCode;
    socketsByPlayerId.set(playerId, tracked);

    let set = roomMembers.get(roomCode);
    if (!set) {
      set = new Set();
      roomMembers.set(roomCode, set);
    }
    set.add(tracked);
  };

  const detachSocket = (tracked: TrackedSocket) => {
    if (tracked.roomCode) {
      const set = roomMembers.get(tracked.roomCode);
      set?.delete(tracked);
      if (set && set.size === 0) {
        roomMembers.delete(tracked.roomCode);
      }
    }
    if (tracked.playerId) {
      socketsByPlayerId.delete(tracked.playerId);
      roomManager.handleDisconnect(tracked.playerId);
    }
    tracked.playerId = null;
    tracked.roomCode = null;
  };

  wss.on('connection', (ws) => {
    const tracked: TrackedSocket = {
      ws,
      playerId: null,
      roomCode: null,
      isAlive: true,
    };

    ws.on('pong', () => {
      tracked.isAlive = true;
    });

    ws.on('message', (raw) => {
      let msg: ClientMessage;
      try {
        msg = JSON.parse(raw.toString()) as ClientMessage;
      } catch {
        send(ws, {
          type: 'error',
          code: 'INVALID_JSON',
          message: 'Malformed WebSocket payload.',
        });
        return;
      }

      try {
        switch (msg.type) {
          case 'ping': {
            send(ws, {
              type: 'pong',
              clientTime: msg.clientTime,
              serverTime: Date.now(),
            });
            break;
          }

          case 'create_room': {
            if (tracked.playerId) {
              detachSocket(tracked);
            }
            const { playerId, room } = roomManager.createRoom({
              name: msg.name,
              role: msg.role,
              settings: msg.settings,
            });
            subscribeSocketToRoom(tracked, room.code, playerId);
            send(ws, { type: 'welcome', playerId, room });
            break;
          }

          case 'join_room': {
            if (tracked.playerId) {
              detachSocket(tracked);
            }
            const { playerId, room } = roomManager.joinRoom({
              code: msg.code,
              name: msg.name,
              role: msg.role,
            });
            subscribeSocketToRoom(tracked, room.code, playerId);
            send(ws, { type: 'welcome', playerId, room });
            break;
          }

          case 'set_ready': {
            if (!tracked.playerId) {
              throw new RoomError('NOT_IN_ROOM', 'Join a room first.');
            }
            roomManager.setReady(tracked.playerId, Boolean(msg.ready));
            break;
          }

          case 'start_race': {
            if (!tracked.playerId) {
              throw new RoomError('NOT_IN_ROOM', 'Join a room first.');
            }
            roomManager.startRace(tracked.playerId);
            break;
          }

          case 'update_settings': {
            if (!tracked.playerId) {
              throw new RoomError('NOT_IN_ROOM', 'Join a room first.');
            }
            roomManager.updateSettings(
              tracked.playerId,
              msg.settings ?? {},
              msg.passageId
            );
            break;
          }

          case 'switch_role': {
            if (!tracked.playerId) {
              throw new RoomError('NOT_IN_ROOM', 'Join a room first.');
            }
            roomManager.switchRole(tracked.playerId, msg.role);
            break;
          }

          case 'next_round': {
            if (!tracked.playerId) {
              throw new RoomError('NOT_IN_ROOM', 'Join a room first.');
            }
            roomManager.nextRound(tracked.playerId);
            break;
          }

          case 'progress_update': {
            if (!tracked.playerId) return;
            roomManager.updateProgress(tracked.playerId, {
              cursorIndex: msg.cursorIndex,
              correctChars: msg.correctChars,
              totalKeystrokes: msg.totalKeystrokes,
              correctKeystrokes: msg.correctKeystrokes,
              errors: msg.errors,
              completed: msg.completed,
            });
            break;
          }

          default: {
            send(ws, {
              type: 'error',
              code: 'UNKNOWN_MESSAGE',
              message: 'Unsupported WebSocket message type.',
            });
          }
        }
      } catch (err) {
        if (err instanceof RoomError) {
          send(ws, {
            type: 'error',
            code: err.errorCode,
            message: err.message,
          });
        } else {
          send(ws, {
            type: 'error',
            code: 'SERVER_ERROR',
            message: 'An unexpected server error occurred.',
          });
        }
      }
    });

    ws.on('close', () => {
      detachSocket(tracked);
    });

    ws.on('error', () => {
      detachSocket(tracked);
    });
  });

  const heartbeatInterval = setInterval(() => {
    for (const clientSet of roomMembers.values()) {
      for (const tracked of clientSet) {
        if (!tracked.isAlive) {
          tracked.ws.terminate();
          detachSocket(tracked);
          continue;
        }
        tracked.isAlive = false;
        if (tracked.ws.readyState === WebSocket.OPEN) {
          tracked.ws.ping();
        }
      }
    }
  }, 25_000);
  heartbeatInterval.unref?.();

  return {
    cleanup: () => {
      clearInterval(heartbeatInterval);
      roomManager.disposeAll();
    },
    broadcastToRoom,
  } as { cleanup: () => void; broadcastToRoom: typeof broadcastToRoom };
}
