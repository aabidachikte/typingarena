import assert from 'node:assert/strict';
import test from 'node:test';
import { computeServerMetrics, rankRacers } from '../server/metrics.js';
import type { PlayerState } from '../shared/types.js';

test('computeServerMetrics calculates accurate progress, WPM, and accuracy', () => {
  const startedAt = 10_000;
  // 30 seconds elapsed, 150 correct chars => 30 words / 0.5 min = 60 WPM
  const now = startedAt + 30_000;
  const result = computeServerMetrics(
    {
      cursorIndex: 150,
      correctChars: 150,
      totalKeystrokes: 160,
      correctKeystrokes: 150,
      errors: 10,
      completed: false,
    },
    300,
    startedAt,
    now
  );

  assert.equal(result.progress, 50);
  assert.equal(result.wpm, 60);
  assert.equal(result.rawWpm, 64);
  assert.equal(result.accuracy, 93.8);
  assert.equal(result.isComplete, false);
});

test('computeServerMetrics rejects premature completion when chars do not match length', () => {
  const startedAt = 1_000;
  const result = computeServerMetrics(
    {
      cursorIndex: 90,
      correctChars: 90,
      totalKeystrokes: 90,
      correctKeystrokes: 90,
      errors: 0,
      completed: true,
    },
    100,
    startedAt,
    startedAt + 10_000
  );

  assert.equal(result.isComplete, false);
  assert.equal(result.progress, 90);
});

test('computeServerMetrics marks complete only when cursorIndex and correctChars match passageLength', () => {
  const startedAt = 1_000;
  const result = computeServerMetrics(
    {
      cursorIndex: 100,
      correctChars: 100,
      totalKeystrokes: 102,
      correctKeystrokes: 100,
      errors: 2,
      completed: true,
    },
    100,
    startedAt,
    startedAt + 12_000
  );

  assert.equal(result.isComplete, true);
  assert.equal(result.progress, 100);
  assert.equal(result.wpm, 100);
});

test('rankRacers orders finished players by placement, then active progress, then disconnected', () => {
  const base: Omit<PlayerState, 'id' | 'name' | 'placement' | 'progress' | 'status' | 'wpm'> = {
    role: 'racer',
    color: '#00f5d4',
    isHost: false,
    cursorIndex: 0,
    rawWpm: 0,
    accuracy: 100,
    errors: 0,
    finishedAt: null,
    elapsedMs: null,
    joinedAt: 1,
  };

  const ranked = rankRacers([
    { ...base, id: 'dc', name: 'Dropped', placement: null, progress: 80, status: 'disconnected', wpm: 90 },
    { ...base, id: 'p2', name: 'Second', placement: 2, progress: 100, status: 'finished', wpm: 75 },
    { ...base, id: 'active', name: 'Active', placement: null, progress: 65, status: 'racing', wpm: 70 },
    { ...base, id: 'p1', name: 'First', placement: 1, progress: 100, status: 'finished', wpm: 95 },
  ]);

  assert.deepEqual(
    ranked.map((p) => p.id),
    ['p1', 'p2', 'active', 'dc']
  );
});
