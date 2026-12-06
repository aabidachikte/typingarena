import crypto from 'node:crypto';
import { PASSAGES, selectPassage } from '../shared/passages.js';
import type {
  Passage,
  PlayerRole,
  PlayerState,
  ProgressPayload,
  RoomSettings,
  RoomSnapshot,
  ServerMessage,
} from '../shared/types.js';
import { computeServerMetrics } from './metrics.js';

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const CODE_LENGTH = 6;
const MAX_RACERS_PER_ROOM = 10;
const COUNTDOWN_SECONDS = 3;

export const PLAYER_COLORS = [
  '#00f5d4', // Electric Mint
  '#ff6b6b', // Coral Red
  '#ffd166', // Amber Gold
  '#a78bfa', // Vivid Violet
  '#38bdf8', // Sky Cyan
  '#fb923c', // Tangerine
  '#f472b6', // Neon Pink
  '#4ade80', // Lime Green
  '#e879f9', // Magenta
  '#facc15', // Sun Yellow
];

interface InternalRoom {
  code: string;
  phase: RoomSnapshot['phase'];
  settings: RoomSettings;
  passage: Passage;
  countdownSeconds: number | null;
  countdownTargetAt: number | null;
  startedAt: number | null;
  finishedAt: number | null;
  roundNumber: number;
  players: Map<string, PlayerState>;
  colorCursor: number;
  nextPlacement: number;
  countdownTimers: NodeJS.Timeout[];
  cleanupTimer: NodeJS.Timeout | null;
  raceTimeoutTimer: NodeJS.Timeout | null;
}

export interface RoomManagerOptions {
  countdownStepMs?: number;
  emptyRoomGraceMs?: number;
  maxRaceDurationMs?: number;
  onBroadcast?: (roomCode: string, message: ServerMessage) => void;
}

export class RoomError extends Error {
  constructor(
    public readonly errorCode: string,
    message: string
  ) {
    super(message);
    this.name = 'RoomError';
  }
}

export class RoomManager {
  private readonly rooms = new Map<string, InternalRoom>();
  private readonly playerRoomIndex = new Map<string, string>();
  private readonly countdownStepMs: number;
  private readonly emptyRoomGraceMs: number;
  private readonly maxRaceDurationMs: number;
  private readonly onBroadcast?: (roomCode: string, message: ServerMessage) => void;

  constructor(options: RoomManagerOptions = {}) {
    this.countdownStepMs = options.countdownStepMs ?? 1000;
    this.emptyRoomGraceMs = options.emptyRoomGraceMs ?? 60_000;
    this.maxRaceDurationMs = options.maxRaceDurationMs ?? 600_000;
    this.onBroadcast = options.onBroadcast;
  }

  public getRoomSnapshot(code: string): RoomSnapshot | null {
    const room = this.rooms.get(normalizeCode(code));
    return room ? this.toSnapshot(room) : null;
  }

  public getPlayerRoomCode(playerId: string): string | undefined {
    return this.playerRoomIndex.get(playerId);
  }

  public getActiveRoomCount(): number {
    return this.rooms.size;
  }

  public createRoom(params: {
    playerId?: string;
    name: string;
    role?: PlayerRole;
    settings?: Partial<RoomSettings>;
  }): { playerId: string; room: RoomSnapshot } {
    const playerId = params.playerId ?? crypto.randomUUID();
    const cleanName = sanitizeName(params.name);
    const settings: RoomSettings = {
      mode: params.settings?.mode ?? 'english',
      language: params.settings?.language ?? 'any',
      difficulty: params.settings?.difficulty ?? 'any',
    };

    const code = this.generateUniqueCode();
    const passage = selectPassage(settings);
    const role: PlayerRole = params.role === 'spectator' ? 'spectator' : 'racer';

    const room: InternalRoom = {
      code,
      phase: 'lobby',
      settings,
      passage,
      countdownSeconds: null,
      countdownTargetAt: null,
      startedAt: null,
      finishedAt: null,
      roundNumber: 1,
      players: new Map(),
      colorCursor: 0,
      nextPlacement: 1,
      countdownTimers: [],
      cleanupTimer: null,
      raceTimeoutTimer: null,
    };

    const player = this.createPlayerState(room, {
      id: playerId,
      name: cleanName,
      role,
      isHost: true,
    });

    room.players.set(playerId, player);
    this.rooms.set(code, room);
    this.playerRoomIndex.set(playerId, code);

    return {
      playerId,
      room: this.toSnapshot(room),
    };
  }

  public joinRoom(params: {
    playerId?: string;
    code: string;
    name: string;
    role?: PlayerRole;
  }): { playerId: string; room: RoomSnapshot; assignedAsSpectator: boolean } {
    const code = normalizeCode(params.code);
    const room = this.rooms.get(code);
    if (!room) {
      throw new RoomError(
        'ROOM_NOT_FOUND',
        `Room "${code}" was not found. Check the 6-character code or create a new arena.`
      );
    }

    if (room.cleanupTimer) {
      clearTimeout(room.cleanupTimer);
      room.cleanupTimer = null;
    }

    const playerId = params.playerId ?? crypto.randomUUID();
    const cleanName = sanitizeName(params.name);

    const activeRacers = this.getConnectedRacers(room).length;
    const raceLocked = room.phase === 'countdown' || room.phase === 'racing';
    const roomFullForRacers = activeRacers >= MAX_RACERS_PER_ROOM;

    let assignedRole: PlayerRole =
      params.role === 'spectator' ? 'spectator' : 'racer';
    let assignedAsSpectator = false;

    if (assignedRole === 'racer' && (raceLocked || roomFullForRacers)) {
      assignedRole = 'spectator';
      assignedAsSpectator = true;
    }

    const hasConnectedHost = Array.from(room.players.values()).some(
      (p) => p.isHost && p.status !== 'disconnected'
    );

    const player = this.createPlayerState(room, {
      id: playerId,
      name: cleanName,
      role: assignedRole,
      isHost: !hasConnectedHost,
    });

    room.players.set(playerId, player);
    this.playerRoomIndex.set(playerId, code);

    const snapshot = this.toSnapshot(room);
    this.broadcast(code, { type: 'room_state', room: snapshot });

    return { playerId, room: snapshot, assignedAsSpectator };
  }

  public setReady(playerId: string, ready: boolean): RoomSnapshot {
    const room = this.requirePlayerRoom(playerId);
    const player = room.players.get(playerId)!;

    if (room.phase !== 'lobby') {
      throw new RoomError(
        'INVALID_PHASE',
        'Ready status can only be changed while in the lobby.'
      );
    }
    if (player.role !== 'racer') {
      throw new RoomError(
        'SPECTATOR_CANNOT_READY',
        'Switch to Racer role before readying up.'
      );
    }

    player.status = ready ? 'ready' : 'waiting';
    const snapshot = this.toSnapshot(room);
    this.broadcast(room.code, { type: 'room_state', room: snapshot });

    // Auto-start countdown when 2+ racers are in the lobby and all are ready.
    const racers = this.getConnectedRacers(room);
    if (racers.length >= 2 && racers.every((r) => r.status === 'ready')) {
      this.beginCountdown(room);
    }

    return this.toSnapshot(room);
  }

  public startRace(playerId: string): RoomSnapshot {
    const room = this.requirePlayerRoom(playerId);
    const player = room.players.get(playerId)!;

    if (!player.isHost) {
      throw new RoomError('FORBIDDEN', 'Only the room host can manually start the race.');
    }
    if (room.phase !== 'lobby') {
      throw new RoomError('INVALID_PHASE', 'Race has already started.');
    }

    const racers = this.getConnectedRacers(room);
    if (racers.length === 0) {
      throw new RoomError(
        'NO_RACERS',
        'At least one racer is needed to start a race.'
      );
    }

    // Mark the host ready if they initiated the start as a racer.
    if (player.role === 'racer') {
      player.status = 'ready';
    }

    this.beginCountdown(room);
    return this.toSnapshot(room);
  }

  public updateSettings(
    playerId: string,
    settings: Partial<RoomSettings>,
    passageId?: string
  ): RoomSnapshot {
    const room = this.requirePlayerRoom(playerId);
    const player = room.players.get(playerId)!;

    if (!player.isHost) {
      throw new RoomError('FORBIDDEN', 'Only the room host can update room settings.');
    }
    if (room.phase !== 'lobby') {
      throw new RoomError(
        'INVALID_PHASE',
        'Settings can only be changed in the lobby.'
      );
    }

    room.settings = {
      mode: settings.mode ?? room.settings.mode,
      language: settings.language ?? room.settings.language,
      difficulty: settings.difficulty ?? room.settings.difficulty,
    };

    if (passageId) {
      const explicit = PASSAGES.find((p) => p.id === passageId);
      room.passage = explicit ?? selectPassage(room.settings, room.passage.id);
    } else {
      room.passage = selectPassage(room.settings, room.passage.id);
    }

    // Reset ready states so all players confirm on the updated passage.
    for (const p of room.players.values()) {
      if (p.role === 'racer' && p.status === 'ready') {
        p.status = 'waiting';
      }
    }

    const snapshot = this.toSnapshot(room);
    this.broadcast(room.code, { type: 'room_state', room: snapshot });
    return snapshot;
  }

  public switchRole(playerId: string, role: PlayerRole): RoomSnapshot {
    const room = this.requirePlayerRoom(playerId);
    const player = room.players.get(playerId)!;

    if (room.phase !== 'lobby' && room.phase !== 'finished') {
      throw new RoomError(
        'INVALID_PHASE',
        'Cannot switch roles while a countdown or race is active.'
      );
    }

    if (role === 'racer' && player.role !== 'racer') {
      if (this.getConnectedRacers(room).length >= MAX_RACERS_PER_ROOM) {
        throw new RoomError(
          'ROOM_FULL',
          `Maximum of ${MAX_RACERS_PER_ROOM} active racers reached.`
        );
      }
    }

    player.role = role;
    player.status = 'waiting';
    player.progress = 0;
    player.cursorIndex = 0;
    player.wpm = 0;
    player.rawWpm = 0;
    player.accuracy = 100;
    player.errors = 0;
    player.placement = null;
    player.finishedAt = null;
    player.elapsedMs = null;

    const snapshot = this.toSnapshot(room);
    this.broadcast(room.code, { type: 'room_state', room: snapshot });
    return snapshot;
  }

  public updateProgress(playerId: string, payload: ProgressPayload): void {
    const room = this.requirePlayerRoom(playerId);
    const player = room.players.get(playerId)!;

    if (room.phase !== 'racing' || room.startedAt === null) {
      return;
    }
    if (player.role !== 'racer' || player.status !== 'racing') {
      return;
    }

    const now = Date.now();
    const metrics = computeServerMetrics(
      payload,
      room.passage.text.length,
      room.startedAt,
      now
    );

    player.cursorIndex = metrics.cursorIndex;
    player.progress = metrics.progress;
    player.wpm = metrics.wpm;
    player.rawWpm = metrics.rawWpm;
    player.accuracy = metrics.accuracy;
    player.errors = metrics.errors;

    if (metrics.isComplete) {
      player.status = 'finished';
      player.finishedAt = now;
      player.elapsedMs = Math.max(1, now - room.startedAt);
      player.placement = room.nextPlacement++;
    }

    this.broadcast(room.code, {
      type: 'player_progress',
      playerId: player.id,
      cursorIndex: player.cursorIndex,
      progress: player.progress,
      wpm: player.wpm,
      rawWpm: player.rawWpm,
      accuracy: player.accuracy,
      errors: player.errors,
      status: player.status,
      placement: player.placement,
      finishedAt: player.finishedAt,
      elapsedMs: player.elapsedMs,
    });

    if (metrics.isComplete) {
      const stillRacing = Array.from(room.players.values()).some(
        (p) => p.role === 'racer' && p.status === 'racing'
      );
      if (!stillRacing) {
        this.finishRace(room);
      }
    }
  }

  public nextRound(playerId: string): RoomSnapshot {
    const room = this.requirePlayerRoom(playerId);
    const player = room.players.get(playerId)!;

    if (room.phase !== 'finished') {
      throw new RoomError(
        'INVALID_PHASE',
        'A new round can only be started after the current race finishes.'
      );
    }
    if (!player.isHost && player.role !== 'racer') {
      throw new RoomError(
        'FORBIDDEN',
        'Only the host or a racer can advance to the next round.'
      );
    }

    this.clearRoomTimers(room);

    room.phase = 'lobby';
    room.roundNumber += 1;
    room.countdownSeconds = null;
    room.countdownTargetAt = null;
    room.startedAt = null;
    room.finishedAt = null;
    room.nextPlacement = 1;
    room.passage = selectPassage(room.settings, room.passage.id);

    for (const [id, p] of room.players.entries()) {
      if (p.status === 'disconnected') {
        room.players.delete(id);
        continue;
      }
      p.status = 'waiting';
      p.progress = 0;
      p.cursorIndex = 0;
      p.wpm = 0;
      p.rawWpm = 0;
      p.accuracy = 100;
      p.errors = 0;
      p.placement = null;
      p.finishedAt = null;
      p.elapsedMs = null;
    }

    this.ensureHostAssigned(room);

    const snapshot = this.toSnapshot(room);
    this.broadcast(room.code, { type: 'room_state', room: snapshot });
    return snapshot;
  }

  public handleDisconnect(playerId: string): void {
    const code = this.playerRoomIndex.get(playerId);
    if (!code) return;

    this.playerRoomIndex.delete(playerId);
    const room = this.rooms.get(code);
    if (!room) return;

    const player = room.players.get(playerId);
    if (!player) return;

    if (room.phase === 'racing' && player.role === 'racer' && player.status === 'racing') {
      // Preserve disconnected racer on the track & leaderboard so rivals see what happened.
      player.status = 'disconnected';
      player.isHost = false;
      this.ensureHostAssigned(room);

      this.broadcast(code, {
        type: 'player_progress',
        playerId: player.id,
        cursorIndex: player.cursorIndex,
        progress: player.progress,
        wpm: player.wpm,
        rawWpm: player.rawWpm,
        accuracy: player.accuracy,
        errors: player.errors,
        status: player.status,
        placement: player.placement,
        finishedAt: player.finishedAt,
        elapsedMs: player.elapsedMs,
      });

      const stillRacing = Array.from(room.players.values()).some(
        (p) => p.role === 'racer' && p.status === 'racing'
      );
      if (!stillRacing) {
        this.finishRace(room);
      } else {
        this.broadcast(code, { type: 'room_state', room: this.toSnapshot(room) });
      }
    } else {
      room.players.delete(playerId);
      this.ensureHostAssigned(room);

      if (room.phase === 'countdown' && this.getConnectedRacers(room).length === 0) {
        this.clearCountdownTimers(room);
        room.phase = 'lobby';
        room.countdownSeconds = null;
        room.countdownTargetAt = null;
      }

      if (this.getConnectedPlayers(room).length > 0) {
        this.broadcast(code, { type: 'room_state', room: this.toSnapshot(room) });
      }
    }

    if (this.getConnectedPlayers(room).length === 0) {
      this.scheduleRoomCleanup(room);
    }
  }

  public disposeAll(): void {
    for (const room of this.rooms.values()) {
      this.clearRoomTimers(room);
      if (room.cleanupTimer) {
        clearTimeout(room.cleanupTimer);
        room.cleanupTimer = null;
      }
    }
    this.rooms.clear();
    this.playerRoomIndex.clear();
  }

  private beginCountdown(room: InternalRoom): void {
    this.clearCountdownTimers(room);

    const now = Date.now();
    const targetAt = now + COUNTDOWN_SECONDS * this.countdownStepMs;
    room.phase = 'countdown';
    room.countdownSeconds = COUNTDOWN_SECONDS;
    room.countdownTargetAt = targetAt;

    for (const p of room.players.values()) {
      if (p.role === 'racer' && p.status !== 'disconnected') {
        p.status = 'ready';
        p.progress = 0;
        p.cursorIndex = 0;
        p.wpm = 0;
        p.rawWpm = 0;
        p.accuracy = 100;
        p.errors = 0;
        p.placement = null;
        p.finishedAt = null;
        p.elapsedMs = null;
      }
    }

    this.broadcast(room.code, { type: 'room_state', room: this.toSnapshot(room) });
    this.broadcast(room.code, {
      type: 'countdown_tick',
      code: room.code,
      remaining: COUNTDOWN_SECONDS,
      targetAt,
      serverTime: now,
    });

    for (let step = 1; step < COUNTDOWN_SECONDS; step++) {
      const remaining = COUNTDOWN_SECONDS - step;
      const timer = setTimeout(() => {
        if (room.phase !== 'countdown') return;
        room.countdownSeconds = remaining;
        this.broadcast(room.code, {
          type: 'countdown_tick',
          code: room.code,
          remaining,
          targetAt,
          serverTime: Date.now(),
        });
      }, step * this.countdownStepMs);
      room.countdownTimers.push(timer);
    }

    const startTimer = setTimeout(() => {
      if (room.phase !== 'countdown') return;
      this.beginRace(room);
    }, COUNTDOWN_SECONDS * this.countdownStepMs);
    room.countdownTimers.push(startTimer);
  }

  private beginRace(room: InternalRoom): void {
    this.clearCountdownTimers(room);
    const startedAt = Date.now();

    room.phase = 'racing';
    room.countdownSeconds = 0;
    room.countdownTargetAt = null;
    room.startedAt = startedAt;
    room.finishedAt = null;
    room.nextPlacement = 1;

    for (const p of room.players.values()) {
      if (p.role === 'racer' && p.status !== 'disconnected') {
        p.status = 'racing';
      }
    }

    this.broadcast(room.code, {
      type: 'race_started',
      code: room.code,
      startedAt,
      serverTime: startedAt,
    });
    this.broadcast(room.code, { type: 'room_state', room: this.toSnapshot(room) });

    room.raceTimeoutTimer = setTimeout(() => {
      if (room.phase === 'racing') {
        this.finishRace(room);
      }
    }, this.maxRaceDurationMs);
  }

  private finishRace(room: InternalRoom): void {
    if (room.phase === 'finished') return;
    this.clearRoomTimers(room);

    room.phase = 'finished';
    room.finishedAt = Date.now();

    const snapshot = this.toSnapshot(room);
    this.broadcast(room.code, { type: 'race_finished', room: snapshot });
    this.broadcast(room.code, { type: 'room_state', room: snapshot });
  }

  private createPlayerState(
    room: InternalRoom,
    params: { id: string; name: string; role: PlayerRole; isHost: boolean }
  ): PlayerState {
    const color =
      PLAYER_COLORS[room.colorCursor % PLAYER_COLORS.length] ?? '#00f5d4';
    room.colorCursor += 1;

    return {
      id: params.id,
      name: params.name,
      role: params.role,
      color,
      isHost: params.isHost,
      status: 'waiting',
      progress: 0,
      cursorIndex: 0,
      wpm: 0,
      rawWpm: 0,
      accuracy: 100,
      errors: 0,
      placement: null,
      finishedAt: null,
      elapsedMs: null,
      joinedAt: Date.now(),
    };
  }

  private ensureHostAssigned(room: InternalRoom): void {
    const connected = this.getConnectedPlayers(room);
    if (connected.length === 0) return;

    const alreadyHasHost = connected.some((p) => p.isHost);
    if (alreadyHasHost) return;

    for (const p of room.players.values()) {
      p.isHost = false;
    }

    const sorted = [...connected].sort((a, b) => {
      if (a.role !== b.role) return a.role === 'racer' ? -1 : 1;
      return a.joinedAt - b.joinedAt;
    });

    if (sorted[0]) {
      sorted[0].isHost = true;
    }
  }

  private getConnectedPlayers(room: InternalRoom): PlayerState[] {
    return Array.from(room.players.values()).filter(
      (p) => p.status !== 'disconnected'
    );
  }

  private getConnectedRacers(room: InternalRoom): PlayerState[] {
    return Array.from(room.players.values()).filter(
      (p) => p.role === 'racer' && p.status !== 'disconnected'
    );
  }

  private requirePlayerRoom(playerId: string): InternalRoom {
    const code = this.playerRoomIndex.get(playerId);
    if (!code) {
      throw new RoomError('NOT_IN_ROOM', 'Join or create a room first.');
    }
    const room = this.rooms.get(code);
    if (!room || !room.players.has(playerId)) {
      throw new RoomError('ROOM_NOT_FOUND', 'Your room no longer exists.');
    }
    return room;
  }

  private clearCountdownTimers(room: InternalRoom): void {
    for (const timer of room.countdownTimers) {
      clearTimeout(timer);
    }
    room.countdownTimers = [];
  }

  private clearRoomTimers(room: InternalRoom): void {
    this.clearCountdownTimers(room);
    if (room.raceTimeoutTimer) {
      clearTimeout(room.raceTimeoutTimer);
      room.raceTimeoutTimer = null;
    }
  }

  private scheduleRoomCleanup(room: InternalRoom): void {
    if (room.cleanupTimer) {
      clearTimeout(room.cleanupTimer);
    }
    room.cleanupTimer = setTimeout(() => {
      if (this.getConnectedPlayers(room).length === 0) {
        this.clearRoomTimers(room);
        this.rooms.delete(room.code);
      }
    }, this.emptyRoomGraceMs);
  }

  private generateUniqueCode(): string {
    for (let attempt = 0; attempt < 32; attempt++) {
      let code = '';
      for (let i = 0; i < CODE_LENGTH; i++) {
        code += CODE_ALPHABET[crypto.randomInt(0, CODE_ALPHABET.length)];
      }
      if (!this.rooms.has(code)) {
        return code;
      }
    }
    throw new RoomError('CODE_GEN_FAILED', 'Unable to allocate a room code.');
  }

  private toSnapshot(room: InternalRoom): RoomSnapshot {
    return {
      code: room.code,
      phase: room.phase,
      settings: { ...room.settings },
      passage: room.passage,
      countdownSeconds: room.countdownSeconds,
      countdownTargetAt: room.countdownTargetAt,
      startedAt: room.startedAt,
      finishedAt: room.finishedAt,
      roundNumber: room.roundNumber,
      players: Array.from(room.players.values()).map((p) => ({ ...p })),
      serverTime: Date.now(),
    };
  }

  private broadcast(roomCode: string, message: ServerMessage): void {
    this.onBroadcast?.(roomCode, message);
  }
}

function normalizeCode(code: string): string {
  return code.trim().toUpperCase();
}

function sanitizeName(name: string): string {
  const trimmed = name.trim().replace(/\s+/g, ' ');
  if (!trimmed) return 'Anonymous Racer';
  return trimmed.slice(0, 20);
}
