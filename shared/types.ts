export type PassageMode = 'english' | 'code';

export type CodeLanguage =
  | 'typescript'
  | 'python'
  | 'rust'
  | 'go'
  | 'javascript'
  | 'sql';

export type PassageDifficulty = 'casual' | 'standard' | 'intense';

export interface Passage {
  id: string;
  mode: PassageMode;
  title: string;
  source: string;
  language?: CodeLanguage;
  difficulty: PassageDifficulty;
  text: string;
}

export type RoomPhase = 'lobby' | 'countdown' | 'racing' | 'finished';

export type PlayerRole = 'racer' | 'spectator';

export type PlayerStatus =
  | 'waiting'
  | 'ready'
  | 'racing'
  | 'finished'
  | 'disconnected';

export interface PlayerState {
  id: string;
  name: string;
  role: PlayerRole;
  color: string;
  isHost: boolean;
  status: PlayerStatus;
  progress: number;
  cursorIndex: number;
  wpm: number;
  rawWpm: number;
  accuracy: number;
  errors: number;
  placement: number | null;
  finishedAt: number | null;
  elapsedMs: number | null;
  joinedAt: number;
}

export interface RoomSettings {
  mode: PassageMode;
  language: CodeLanguage | 'any';
  difficulty: PassageDifficulty | 'any';
}

export interface RoomSnapshot {
  code: string;
  phase: RoomPhase;
  settings: RoomSettings;
  passage: Passage;
  countdownSeconds: number | null;
  countdownTargetAt: number | null;
  startedAt: number | null;
  finishedAt: number | null;
  roundNumber: number;
  players: PlayerState[];
  serverTime: number;
}

export interface ProgressPayload {
  cursorIndex: number;
  correctChars: number;
  totalKeystrokes: number;
  correctKeystrokes: number;
  errors: number;
  completed: boolean;
}

export type ClientMessage =
  | {
      type: 'create_room';
      name: string;
      role?: PlayerRole;
      settings?: Partial<RoomSettings>;
    }
  | {
      type: 'join_room';
      code: string;
      name: string;
      role?: PlayerRole;
    }
  | {
      type: 'set_ready';
      ready: boolean;
    }
  | {
      type: 'update_settings';
      settings: Partial<RoomSettings>;
      passageId?: string;
    }
  | {
      type: 'switch_role';
      role: PlayerRole;
    }
  | {
      type: 'start_race';
    }
  | {
      type: 'next_round';
    }
  | ({
      type: 'progress_update';
    } & ProgressPayload)
  | {
      type: 'ping';
      clientTime: number;
    };

export type ServerMessage =
  | {
      type: 'welcome';
      playerId: string;
      room: RoomSnapshot;
    }
  | {
      type: 'room_state';
      room: RoomSnapshot;
    }
  | {
      type: 'countdown_tick';
      code: string;
      remaining: number;
      targetAt: number;
      serverTime: number;
    }
  | {
      type: 'race_started';
      code: string;
      startedAt: number;
      serverTime: number;
    }
  | {
      type: 'player_progress';
      playerId: string;
      cursorIndex: number;
      progress: number;
      wpm: number;
      rawWpm: number;
      accuracy: number;
      errors: number;
      status: PlayerStatus;
      placement: number | null;
      finishedAt: number | null;
      elapsedMs: number | null;
    }
  | {
      type: 'race_finished';
      room: RoomSnapshot;
    }
  | {
      type: 'error';
      code: string;
      message: string;
    }
  | {
      type: 'pong';
      clientTime: number;
      serverTime: number;
    };
