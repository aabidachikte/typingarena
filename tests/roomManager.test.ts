import assert from 'node:assert/strict';
import test from 'node:test';
import { RoomError, RoomManager } from '../server/roomManager.js';

test('creates room with 6-char code and joins case-insensitively', () => {
  const manager = new RoomManager({ emptyRoomGraceMs: 50 });
  const { playerId: hostId, room } = manager.createRoom({
    name: 'Alice',
    settings: { mode: 'code', language: 'typescript' },
  });

  assert.match(room.code, /^[A-Z2-9]{6}$/);
  assert.equal(room.passage.mode, 'code');
  assert.equal(room.passage.language, 'typescript');
  assert.equal(room.players[0]?.isHost, true);

  const joined = manager.joinRoom({
    code: room.code.toLowerCase(),
    name: 'Bob',
  });
  assert.equal(joined.room.players.length, 2);
  assert.equal(joined.assignedAsSpectator, false);
  assert.notEqual(joined.playerId, hostId);

  manager.disposeAll();
});

test('throws ROOM_NOT_FOUND for invalid room codes', () => {
  const manager = new RoomManager();
  assert.throws(
    () => manager.joinRoom({ code: 'ZZZZZZ', name: 'Bob' }),
    (err: unknown) => err instanceof RoomError && err.errorCode === 'ROOM_NOT_FOUND'
  );
  manager.disposeAll();
});

test('auto-starts countdown when 2+ racers ready up and finishes race cleanly', async () => {
  const manager = new RoomManager({ countdownStepMs: 25 });
  const { playerId: p1, room } = manager.createRoom({ name: 'Alice' });
  const { playerId: p2 } = manager.joinRoom({ code: room.code, name: 'Bob' });

  manager.setReady(p1, true);
  assert.equal(manager.getRoomSnapshot(room.code)?.phase, 'lobby');

  manager.setReady(p2, true);
  assert.equal(manager.getRoomSnapshot(room.code)?.phase, 'countdown');

  // Wait for 3 * 25ms = 75ms countdown to transition to racing
  await new Promise((r) => setTimeout(r, 120));

  const racingRoom = manager.getRoomSnapshot(room.code)!;
  assert.equal(racingRoom.phase, 'racing');
  assert.ok(racingRoom.startedAt !== null);

  // Mid-race joiner is automatically placed into spectator mode
  const lateJoin = manager.joinRoom({ code: room.code, name: 'Watcher' });
  assert.equal(lateJoin.assignedAsSpectator, true);
  assert.equal(
    lateJoin.room.players.find((p) => p.id === lateJoin.playerId)?.role,
    'spectator'
  );

  // Racer 1 finishes
  const len = racingRoom.passage.text.length;
  manager.updateProgress(p1, {
    cursorIndex: len,
    correctChars: len,
    totalKeystrokes: len,
    correctKeystrokes: len,
    errors: 0,
    completed: true,
  });

  assert.equal(manager.getRoomSnapshot(room.code)?.phase, 'racing');

  // Racer 2 disconnects mid-race -> preserved as disconnected and race finishes cleanly
  manager.handleDisconnect(p2);

  const finishedRoom = manager.getRoomSnapshot(room.code)!;
  assert.equal(finishedRoom.phase, 'finished');
  const p1State = finishedRoom.players.find((p) => p.id === p1)!;
  const p2State = finishedRoom.players.find((p) => p.id === p2)!;
  assert.equal(p1State.placement, 1);
  assert.ok(p1State.elapsedMs !== null && p1State.elapsedMs >= 1);
  assert.equal(p2State.status, 'disconnected');

  // Next round cleans up disconnected player and increments roundNumber
  const next = manager.nextRound(p1);
  assert.equal(next.phase, 'lobby');
  assert.equal(next.roundNumber, 2);
  assert.equal(next.players.some((p) => p.id === p2), false);

  manager.disposeAll();
});

test('promotes new host when host disconnects in lobby', () => {
  const manager = new RoomManager();
  const { playerId: host, room } = manager.createRoom({ name: 'Host' });
  const { playerId: guest } = manager.joinRoom({ code: room.code, name: 'Guest' });

  manager.handleDisconnect(host);

  const updated = manager.getRoomSnapshot(room.code)!;
  assert.equal(updated.players.length, 1);
  assert.equal(updated.players[0]?.id, guest);
  assert.equal(updated.players[0]?.isHost, true);

  manager.disposeAll();
});
