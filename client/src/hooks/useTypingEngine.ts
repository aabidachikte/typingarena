import { useCallback, useEffect, useState } from 'react';
import type { Passage, ProgressPayload, RoomPhase } from '../types';

export interface TypingStats {
  correctPrefix: number;
  wrongTail: string;
  totalKeystrokes: number;
  correctKeystrokes: number;
  errors: number;
  wpm: number;
  rawWpm: number;
  accuracy: number;
  progress: number;
  completed: boolean;
}

interface UseTypingEngineParams {
  passage: Passage;
  phase: RoomPhase;
  roundNumber: number;
  startedAt: number | null;
  enabled: boolean;
  onProgress: (payload: ProgressPayload) => void;
}

export function useTypingEngine({
  passage,
  phase,
  roundNumber,
  startedAt,
  enabled,
  onProgress,
}: UseTypingEngineParams) {
  const [correctPrefix, setCorrectPrefix] = useState(0);
  const [wrongTail, setWrongTail] = useState('');
  const [totalKeystrokes, setTotalKeystrokes] = useState(0);
  const [correctKeystrokes, setCorrectKeystrokes] = useState(0);
  const [errors, setErrors] = useState(0);
  const [completed, setCompleted] = useState(false);
  const [tickNow, setTickNow] = useState(() => Date.now());

  // Reset typing progress whenever a new round or passage starts.
  useEffect(() => {
    setCorrectPrefix(0);
    setWrongTail('');
    setTotalKeystrokes(0);
    setCorrectKeystrokes(0);
    setErrors(0);
    setCompleted(false);
  }, [passage.id, roundNumber]);

  // Keep live local WPM clock updating smoothly every 250ms while racing.
  useEffect(() => {
    if (phase !== 'racing' || completed) return;
    const interval = setInterval(() => setTickNow(Date.now()), 250);
    return () => clearInterval(interval);
  }, [phase, completed]);

  const emitSnapshot = useCallback(
    (
      nextPrefix: number,
      nextTotal: number,
      nextCorrectKeys: number,
      nextErrors: number,
      isDone: boolean
    ) => {
      onProgress({
        cursorIndex: nextPrefix,
        correctChars: nextPrefix,
        totalKeystrokes: nextTotal,
        correctKeystrokes: nextCorrectKeys,
        errors: nextErrors,
        completed: isDone,
      });
    },
    [onProgress]
  );

  const handleKeyInput = useCallback(
    (key: string, modifiers: { ctrlKey?: boolean; altKey?: boolean; metaKey?: boolean } = {}) => {
      if (!enabled || phase !== 'racing' || completed) return;
      const text = passage.text;

      if (key === 'Backspace') {
        if (wrongTail.length === 0) return;
        const nextTail =
          modifiers.altKey || modifiers.ctrlKey || modifiers.metaKey
            ? ''
            : wrongTail.slice(0, -1);
        setWrongTail(nextTail);
        return;
      }

      if (modifiers.ctrlKey || modifiers.metaKey || modifiers.altKey) {
        return;
      }

      let char: string | null = null;
      if (key === 'Enter' && passage.mode === 'code') {
        char = '\n';
      } else if (key.length === 1) {
        char = key;
      }

      if (char === null) return;

      const nextTotal = totalKeystrokes + 1;
      setTotalKeystrokes(nextTotal);

      if (wrongTail.length === 0 && text[correctPrefix] === char) {
        let nextPrefix = correctPrefix + 1;
        // In Code Mode, pressing Enter on newline automatically advances leading indentation spaces.
        if (passage.mode === 'code' && char === '\n') {
          while (nextPrefix < text.length && text[nextPrefix] === ' ') {
            nextPrefix += 1;
          }
        }
        const nextCorrectKeys = correctKeystrokes + 1;
        const isDone = nextPrefix >= text.length;

        setCorrectPrefix(nextPrefix);
        setCorrectKeystrokes(nextCorrectKeys);
        if (isDone) {
          setCompleted(true);
        }

        emitSnapshot(nextPrefix, nextTotal, nextCorrectKeys, errors, isDone);
      } else {
        const nextErrors = errors + 1;
        setErrors(nextErrors);
        if (wrongTail.length < 8) {
          setWrongTail((prev) => prev + char);
        }
        emitSnapshot(correctPrefix, nextTotal, correctKeystrokes, nextErrors, false);
      }
    },
    [
      enabled,
      phase,
      completed,
      passage.text,
      passage.mode,
      wrongTail,
      totalKeystrokes,
      correctPrefix,
      correctKeystrokes,
      errors,
      emitSnapshot,
    ]
  );

  const elapsedMs =
    startedAt && phase === 'racing' ? Math.max(tickNow - startedAt, 500) : 0;
  const minutes = elapsedMs > 0 ? elapsedMs / 60_000 : 0;
  const wpm =
    minutes > 0 && correctPrefix > 0
      ? Math.round(correctPrefix / 5 / minutes)
      : 0;
  const rawWpm =
    minutes > 0 && totalKeystrokes > 0
      ? Math.round(totalKeystrokes / 5 / minutes)
      : 0;
  const accuracy =
    totalKeystrokes > 0
      ? Math.round((correctKeystrokes / totalKeystrokes) * 1000) / 10
      : 100;
  const progress =
    passage.text.length > 0
      ? Math.round((correctPrefix / passage.text.length) * 1000) / 10
      : 0;

  const stats: TypingStats = {
    correctPrefix,
    wrongTail,
    totalKeystrokes,
    correctKeystrokes,
    errors,
    wpm,
    rawWpm,
    accuracy,
    progress,
    completed,
  };

  return {
    stats,
    handleKeyInput,
  };
}
