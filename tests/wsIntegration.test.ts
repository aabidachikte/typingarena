import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import test from 'node:test';
import { WebSocket } from 'ws';
import { createArenaServer } from '../server/index.js';
import type { ClientMessage, ServerMessage } from '../shared/types.js';

function connectClient(url: string): Promise<{
  ws: WebSocket;
  nextMessage: (predicate?: (m: ServerMessage) => boolean) => Promise<ServerMessage>;
  send: (msg: ClientMessage) => void;
}> {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(url);
    const queue: ServerMessage[] = [];
    const waiters: Array<{
      predicate: (m: ServerMessage) => boolean;
      resolve: (m: ServerMessage) => void;
    }> = [];

    ws.on('message', (raw) => {
      const msg = JSON.parse(raw.toString()) as ServerMessage;
      const waiterIdx = waiters.findIndex((w) => w.predicate(msg));
      if (waiterIdx !== -1) {
        const [waiter] = waiters.splice(waiterIdx, 1);
        waiter?.resolve(msg);
      } else {
        queue.push(msg);
      }
    });

    ws.once('open', () => {
      resolve({
        ws,
        send: (msg) => ws.send(JSON.stringify(msg)),
        nextMessage: (predicate = () => true) => {
          const queuedIdx = queue.findIndex(predicate);
          if (queuedIdx !== -1) {
            const [msg] = queue.splice(queuedIdx, 1);
            return Promise.resolve(msg!);
          }
          return new Promise((res, rej) => {
            const timeout = setTimeout(
              () => rej(new Error('Timed out waiting for WebSocket message')),
              3000
            );
            waiters.push({
              predicate,
              resolve: (m) => {
                clearTimeout(timeout);
                res(m);
              },
            });
          });
        },
      });
    });

    ws.once('error', reject);
  });
}

test('full multiplayer WebSocket race lifecycle with spectator and ghost progress broadcast', async () => {
  const arena = createArenaServer({
    countdownStepMs: 25,
    emptyRoomGraceMs: 100,
  });

  const clients: Array<Awaited<ReturnType<typeof connectClient>>> = [];

  try {
    await new Promise<void>((resolve, reject) => {
      arena.server.once('error', reject);
      arena.server.listen(0, '127.0.0.1', () => resolve());
    });

    const { port } = arena.server.address() as AddressInfo;
    const baseHttp = `http://127.0.0.1:${port}`;
    const baseWs = `ws://127.0.0.1:${port}/ws`;

    const healthRes = await fetch(`${baseHttp}/api/health`);
    assert.equal(healthRes.status, 200);
    const healthJson = (await healthRes.json()) as { status: string };
    assert.equal(healthJson.status, 'ok');

    const c1 = await connectClient(baseWs);
    const c2 = await connectClient(baseWs);
    const spec = await connectClient(baseWs);
    clients.push(c1, c2, spec);
    c1.send({
      type: 'create_room',
      name: 'RacerOne',
      settings: { mode: 'code', language: 'python' },
    });
    const welcome1 = await c1.nextMessage((m) => m.type === 'welcome');
    assert.equal(welcome1.type, 'welcome');
    const roomCode = welcome1.room.code;

    const previewRes = await fetch(`${baseHttp}/api/rooms/${roomCode}`);
    assert.equal(previewRes.status, 200);

    c2.send({ type: 'join_room', code: roomCode, name: 'RacerTwo' });
    const welcome2 = await c2.nextMessage((m) => m.type === 'welcome');
    assert.equal(welcome2.type, 'welcome');

    spec.send({
      type: 'join_room',
      code: roomCode,
      name: 'LiveWatcher',
      role: 'spectator',
    });
    const welcomeSpec = await spec.nextMessage((m) => m.type === 'welcome');
    assert.equal(welcomeSpec.type, 'welcome');
    assert.equal(
      welcomeSpec.room.players.find((p) => p.id === welcomeSpec.playerId)?.role,
      'spectator'
    );

    // Ready up both racers -> triggers synced 3-2-1 countdown & race_started
    c1.send({ type: 'set_ready', ready: true });
    c2.send({ type: 'set_ready', ready: true });

    const tick3 = await c1.nextMessage((m) => m.type === 'countdown_tick');
    const tick2 = await c1.nextMessage((m) => m.type === 'countdown_tick');
    const tick1 = await c1.nextMessage((m) => m.type === 'countdown_tick');
    assert.equal(tick3.type, 'countdown_tick');
    assert.equal(tick2.type, 'countdown_tick');
    assert.equal(tick1.type, 'countdown_tick');
    assert.deepEqual(
      [tick3.remaining, tick2.remaining, tick1.remaining],
      [3, 2, 1]
    );

    const specTick3 = await spec.nextMessage((m) => m.type === 'countdown_tick');
    assert.equal(specTick3.type, 'countdown_tick');
    assert.equal(specTick3.targetAt, tick3.targetAt);

    const startedMsg = await spec.nextMessage((m) => m.type === 'race_started');
    assert.equal(startedMsg.type, 'race_started');

    // Racer 1 emits partial progress -> verify spectator & Racer 2 receive ghost cursor index
    c1.send({
      type: 'progress_update',
      cursorIndex: 18,
      correctChars: 18,
      totalKeystrokes: 19,
      correctKeystrokes: 18,
      errors: 1,
      completed: false,
    });

    const ghostBroadcast = await spec.nextMessage(
      (m) => m.type === 'player_progress' && m.playerId === welcome1.playerId
    );
    assert.equal(ghostBroadcast.type, 'player_progress');
    assert.equal(ghostBroadcast.cursorIndex, 18);

    // Racer 1 finishes passage, Racer 2 finishes shortly after
    const textLen = welcome1.room.passage.text.length;
    c1.send({
      type: 'progress_update',
      cursorIndex: textLen,
      correctChars: textLen,
      totalKeystrokes: textLen + 1,
      correctKeystrokes: textLen,
      errors: 1,
      completed: true,
    });

    c2.send({
      type: 'progress_update',
      cursorIndex: textLen,
      correctChars: textLen,
      totalKeystrokes: textLen,
      correctKeystrokes: textLen,
      errors: 0,
      completed: true,
    });

    const finishedMsg = await c1.nextMessage((m) => m.type === 'race_finished');
    assert.equal(finishedMsg.type, 'race_finished');
    const p1Result = finishedMsg.room.players.find(
      (p) => p.id === welcome1.playerId
    )!;
    const p2Result = finishedMsg.room.players.find(
      (p) => p.id === welcome2.playerId
    )!;
    assert.equal(p1Result.placement, 1);
    assert.equal(p2Result.placement, 2);
  } finally {
    for (const c of clients) {
      c.ws.close();
    }
    await arena.close();
  }
});
