import type { PlayerState, ProgressPayload } from '../shared/types.js';

export interface ComputedMetrics {
  cursorIndex: number;
  progress: number;
  wpm: number;
  rawWpm: number;
  accuracy: number;
  errors: number;
  isComplete: boolean;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

function roundOneDecimal(value: number): number {
  return Math.round(value * 10) / 10;
}

/**
 * Computes authoritative race metrics on the server using the official server race start timestamp.
 */
export function computeServerMetrics(
  payload: ProgressPayload,
  passageLength: number,
  startedAt: number,
  now: number = Date.now()
): ComputedMetrics {
  const safeLength = Math.max(1, passageLength);
  const cursorIndex = clamp(Math.floor(payload.cursorIndex), 0, safeLength);
  const correctChars = clamp(Math.floor(payload.correctChars), 0, safeLength);
  const totalKeystrokes = Math.max(0, Math.floor(payload.totalKeystrokes));
  const correctKeystrokes = clamp(
    Math.floor(payload.correctKeystrokes),
    0,
    totalKeystrokes
  );
  const errors = Math.max(0, Math.floor(payload.errors));

  const isComplete =
    Boolean(payload.completed) &&
    correctChars === safeLength &&
    cursorIndex === safeLength;

  const rawElapsedMs = Math.max(1, now - startedAt);
  // Smooth out WPM in the first 500ms so single-keystroke bursts do not spike to 5000+ WPM.
  const wpmElapsedMs = isComplete ? rawElapsedMs : Math.max(rawElapsedMs, 500);
  const minutes = wpmElapsedMs / 60_000;

  const wpm = correctChars > 0 ? Math.round(correctChars / 5 / minutes) : 0;
  const rawWpm =
    totalKeystrokes > 0 ? Math.round(totalKeystrokes / 5 / minutes) : 0;
  const accuracy =
    totalKeystrokes > 0
      ? roundOneDecimal((correctKeystrokes / totalKeystrokes) * 100)
      : 100;
  const progress = isComplete
    ? 100
    : roundOneDecimal((correctChars / safeLength) * 100);

  return {
    cursorIndex,
    progress,
    wpm: clamp(wpm, 0, 350),
    rawWpm: clamp(rawWpm, 0, 450),
    accuracy,
    errors,
    isComplete,
  };
}

/**
 * Ranks racers for the live race track and final post-race leaderboard.
 */
export function rankRacers(players: PlayerState[]): PlayerState[] {
  const racers = players.filter((p) => p.role === 'racer');
  return [...racers].sort((a, b) => {
    if (a.placement !== null && b.placement !== null) {
      return a.placement - b.placement;
    }
    if (a.placement !== null) return -1;
    if (b.placement !== null) return 1;

    if (a.status === 'disconnected' && b.status !== 'disconnected') return 1;
    if (b.status === 'disconnected' && a.status !== 'disconnected') return -1;

    if (b.progress !== a.progress) return b.progress - a.progress;
    if (b.wpm !== a.wpm) return b.wpm - a.wpm;
    return a.joinedAt - b.joinedAt;
  });
}
