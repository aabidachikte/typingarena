import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  ClientMessage,
  PlayerRole,
  ProgressPayload,
  RoomSettings,
  RoomSnapshot,
  ServerMessage,
} from '../types';

export const PROGRESS_THROTTLE_MS = 120;

export interface ThrottleTelemetry {
  keystrokesBuffered: number;
  framesSent: number;
}

export type ConnectionState = 'connecting' | 'connected' | 'disconnected';

function getWebSocketUrl(): string {
  const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${protocol}//${window.location.host}/ws`;
}

export function useArenaSocket() {
  const wsRef = useRef<WebSocket | null>(null);
  const lastProgressSentAtRef = useRef(0);
  const pendingProgressRef = useRef<ProgressPayload | null>(null);
  const throttleTimerRef = useRef<number | null>(null);

  const [connectionState, setConnectionState] =
    useState<ConnectionState>('connecting');
  const [playerId, setPlayerId] = useState<string | null>(null);
  const [room, setRoom] = useState<RoomSnapshot | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [latencyMs, setLatencyMs] = useState<number | null>(null);
  const [clockOffsetMs, setClockOffsetMs] = useState<number>(0);
  const [throttleStats, setThrottleStats] = useState<ThrottleTelemetry>({
    keystrokesBuffered: 0,
    framesSent: 0,
  });

  const clearThrottleTimer = useCallback(() => {
    if (throttleTimerRef.current !== null) {
      window.clearTimeout(throttleTimerRef.current);
      throttleTimerRef.current = null;
    }
  }, []);

  const sendRaw = useCallback((msg: ClientMessage) => {
    const socket = wsRef.current;
    if (socket && socket.readyState === WebSocket.OPEN) {
      socket.send(JSON.stringify(msg));
    }
  }, []);

  const connect = useCallback(() => {
    if (wsRef.current && wsRef.current.readyState <= WebSocket.OPEN) {
      return;
    }

    setConnectionState('connecting');
    const socket = new WebSocket(getWebSocketUrl());
    wsRef.current = socket;

    socket.onopen = () => {
      setConnectionState('connected');
      setErrorMsg(null);
      socket.send(JSON.stringify({ type: 'ping', clientTime: Date.now() }));
    };

    socket.onmessage = (event) => {
      let msg: ServerMessage;
      try {
        msg = JSON.parse(event.data as string) as ServerMessage;
      } catch {
        return;
      }

      switch (msg.type) {
        case 'pong': {
          const now = Date.now();
          const rtt = Math.max(1, now - msg.clientTime);
          setLatencyMs(rtt);
          setClockOffsetMs(msg.serverTime - (msg.clientTime + rtt / 2));
          break;
        }
        case 'welcome': {
          setPlayerId(msg.playerId);
          setRoom(msg.room);
          setClockOffsetMs(msg.room.serverTime - Date.now());
          setErrorMsg(null);
          setThrottleStats({ keystrokesBuffered: 0, framesSent: 0 });
          break;
        }
        case 'room_state': {
          setRoom(msg.room);
          if (msg.room.phase === 'lobby') {
            clearThrottleTimer();
            pendingProgressRef.current = null;
            setThrottleStats({ keystrokesBuffered: 0, framesSent: 0 });
          }
          break;
        }
        case 'countdown_tick': {
          setRoom((prev) =>
            prev && prev.code === msg.code
              ? {
                  ...prev,
                  phase: 'countdown',
                  countdownSeconds: msg.remaining,
                  countdownTargetAt: msg.targetAt,
                  serverTime: msg.serverTime,
                }
              : prev
          );
          break;
        }
        case 'race_started': {
          setRoom((prev) =>
            prev && prev.code === msg.code
              ? {
                  ...prev,
                  phase: 'racing',
                  startedAt: msg.startedAt,
                  countdownSeconds: 0,
                  serverTime: msg.serverTime,
                }
              : prev
          );
          break;
        }
        case 'player_progress': {
          setRoom((prev) => {
            if (!prev) return prev;
            return {
              ...prev,
              players: prev.players.map((p) =>
                p.id === msg.playerId
                  ? {
                      ...p,
                      cursorIndex: msg.cursorIndex,
                      progress: msg.progress,
                      wpm: msg.wpm,
                      rawWpm: msg.rawWpm,
                      accuracy: msg.accuracy,
                      errors: msg.errors,
                      status: msg.status,
                      placement: msg.placement,
                      finishedAt: msg.finishedAt,
                      elapsedMs: msg.elapsedMs,
                    }
                  : p
              ),
            };
          });
          break;
        }
        case 'race_finished': {
          setRoom(msg.room);
          break;
        }
        case 'error': {
          setErrorMsg(msg.message);
          break;
        }
      }
    };

    socket.onclose = () => {
      setConnectionState('disconnected');
    };
  }, [clearThrottleTimer]);

  useEffect(() => {
    connect();
    const pingInterval = window.setInterval(() => {
      sendRaw({ type: 'ping', clientTime: Date.now() });
    }, 5000);

    return () => {
      window.clearInterval(pingInterval);
      clearThrottleTimer();
      wsRef.current?.close();
    };
  }, [connect, clearThrottleTimer, sendRaw]);

  const flushProgress = useCallback(
    (payload: ProgressPayload) => {
      lastProgressSentAtRef.current = Date.now();
      pendingProgressRef.current = null;
      sendRaw({ type: 'progress_update', ...payload });
      setThrottleStats((prev) => ({
        ...prev,
        framesSent: prev.framesSent + 1,
      }));
    },
    [sendRaw]
  );

  /**
   * Throttles client-to-server progress updates (~120ms window) instead of firing
   * a WebSocket frame on every single keystroke, while flushing immediately on completion.
   */
  const emitProgress = useCallback(
    (payload: ProgressPayload) => {
      setThrottleStats((prev) => ({
        ...prev,
        keystrokesBuffered: prev.keystrokesBuffered + 1,
      }));

      if (payload.completed) {
        clearThrottleTimer();
        flushProgress(payload);
        return;
      }

      const now = Date.now();
      const elapsed = now - lastProgressSentAtRef.current;

      if (elapsed >= PROGRESS_THROTTLE_MS) {
        clearThrottleTimer();
        flushProgress(payload);
        return;
      }

      pendingProgressRef.current = payload;
      if (throttleTimerRef.current === null) {
        throttleTimerRef.current = window.setTimeout(() => {
          throttleTimerRef.current = null;
          if (pendingProgressRef.current) {
            flushProgress(pendingProgressRef.current);
          }
        }, PROGRESS_THROTTLE_MS - elapsed);
      }
    },
    [clearThrottleTimer, flushProgress]
  );

  const createRoom = useCallback(
    (name: string, settings: Partial<RoomSettings>, role: PlayerRole = 'racer') => {
      setErrorMsg(null);
      sendRaw({ type: 'create_room', name, role, settings });
    },
    [sendRaw]
  );

  const joinRoom = useCallback(
    (code: string, name: string, role: PlayerRole = 'racer') => {
      setErrorMsg(null);
      sendRaw({ type: 'join_room', code, name, role });
    },
    [sendRaw]
  );

  const leaveRoom = useCallback(() => {
    clearThrottleTimer();
    pendingProgressRef.current = null;
    setRoom(null);
    setPlayerId(null);
    wsRef.current?.close();
    wsRef.current = null;
    connect();
  }, [clearThrottleTimer, connect]);

  const setReady = useCallback(
    (ready: boolean) => sendRaw({ type: 'set_ready', ready }),
    [sendRaw]
  );

  const startRace = useCallback(
    () => sendRaw({ type: 'start_race' }),
    [sendRaw]
  );

  const updateSettings = useCallback(
    (settings: Partial<RoomSettings>, passageId?: string) =>
      sendRaw({ type: 'update_settings', settings, passageId }),
    [sendRaw]
  );

  const switchRole = useCallback(
    (role: PlayerRole) => sendRaw({ type: 'switch_role', role }),
    [sendRaw]
  );

  const nextRound = useCallback(
    () => sendRaw({ type: 'next_round' }),
    [sendRaw]
  );

  return {
    connectionState,
    playerId,
    room,
    errorMsg,
    latencyMs,
    clockOffsetMs,
    throttleStats,
    clearError: () => setErrorMsg(null),
    reconnect: connect,
    createRoom,
    joinRoom,
    leaveRoom,
    setReady,
    startRace,
    updateSettings,
    switchRole,
    nextRound,
    emitProgress,
  };
}
