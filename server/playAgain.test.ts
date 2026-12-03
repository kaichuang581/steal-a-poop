import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it } from 'vitest';
import WebSocket from 'ws';
import { createDictionary } from '../src/engine';
import { ctx } from '../src/engine/__tests__/helpers';
import { ChatService } from './chat';
import { ChatFilter } from './filter';
import { startServer } from './index';
import { RoomManager } from './rooms';
import type { Room } from './types';

// Play again (Brian, 2026-12-03: "make a play again feature on the end screen so people dont have to click again and
// again"). A lobby someone made goes back to its waiting room with the same code; a queue's player queues again.

function manager(onFinished?: (room: Room) => void) {
  let t = 1_000_000, seed = 12345;
  const m = new RoomManager({ ctx, now: () => t, randomInt: (n) => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff), seed % n), onFinished });
  return { m, tick: (ms: number) => (t += ms) };
}
function playOut(m: RoomManager, tick: (ms: number) => number, code: string) {
  for (let i = 0; i < 600 && m.room(code)!.phase === 'playing'; i++) { tick(60_000); m.tick(); }
}
function lobbyOfTwo(onFinished?: (room: Room) => void) {
  const h = manager(onFinished);
  const made = h.m.createRoom('u0', 'Host', { visibility: 'private' });
  if (!made.ok) throw new Error('create failed');
  h.tick(10);
  expect(h.m.join('u1', 'Guest', made.code).ok).toBe(true);
  return { ...h, code: made.code };
}

describe('play again in a lobby', () => {
  it('brings a finished lobby back to its waiting room: same code, same people, nothing of the old game', () => {
    const { m, tick, code } = lobbyOfTwo();
    expect(m.start('u0').ok).toBe(true);
    playOut(m, tick, code);
    expect(m.view(code)!.phase).toBe('finished');
    // Any member may ask, not only the host.
    expect(m.again('u1')).toEqual({ ok: true, code });
    const v = m.view(code)!;
    expect(v).toMatchObject({ code, phase: 'lobby', game: null, seatOf: {}, botNames: [], startAt: null, hostId: 'u0', queue: false, ranked: false });
    expect(v.members.map((x) => x.userId)).toEqual(['u0', 'u1']);
    expect(m.room(code)).toMatchObject({ gameId: null, finishedAt: null, reported: false });
    // It is a lobby again in every way: found by its code, and not swept as a finished game.
    expect(m.join('u2', 'Third', code).ok).toBe(true);
    tick(60 * 60_000);
    expect(m.sweepFinished(10 * 60_000)).toEqual([]);
    expect(m.view(code)!.members).toHaveLength(3);
  });

  it('asking twice is harmless, and the host can open the gate again: a second game, reported on its own', () => {
    const finished: (string | null)[] = [];
    const { m, tick, code } = lobbyOfTwo((r) => finished.push(r.gameId));
    m.start('u0');
    playOut(m, tick, code);
    expect(m.again('u0').ok).toBe(true);
    expect(m.again('u1')).toEqual({ ok: true, code }); // already back: nothing changes
    expect(m.view(code)!.phase).toBe('lobby');
    tick(1000);
    expect(m.start('u0').ok).toBe(true);
    expect(m.view(code)!.phase).toBe('playing');
    expect(m.view(code)!.game!.players.filter((p) => p.isHuman).map((p) => p.name)).toEqual(['Host', 'Guest']);
    playOut(m, tick, code);
    expect(finished).toHaveLength(2);
    expect(finished[0]).not.toBe(finished[1]);
  });

  it('whoever left before it came back is not in it, and bots sit down again only after a quiet spell', () => {
    const { m, tick, code } = lobbyOfTwo();
    m.start('u0');
    playOut(m, tick, code);
    expect(m.leave('u1').ok).toBe(true);
    expect(m.again('u0').ok).toBe(true);
    expect(m.view(code)!.members.map((x) => x.userId)).toEqual(['u0']);
    m.tick();
    expect(m.view(code)!.botNames).toEqual([]);
  });

  it('is refused while the game is running, for a queue\'s table, and for someone in no room', () => {
    const { m, code } = lobbyOfTwo();
    m.start('u0');
    expect(m.again('u1')).toEqual({ ok: false, error: 'room_started' });
    expect(m.view(code)!.phase).toBe('playing');
    expect(m.again('nobody')).toEqual({ ok: false, error: 'not_in_room' });
    const q = m.quickJoin('q0', 'Quinn');
    if (!q.ok) throw new Error('quick join failed');
    m.room(q.code)!.phase = 'finished';
    expect(m.again('q0')).toEqual({ ok: false, error: 'not_in_room' });
    expect(m.view(q.code)!.phase).toBe('finished');
  });
});

// The queue's half is the server's message: leave the finished table and queue again in one step.
const dict = createDictionary(readFileSync('public/words.txt', 'utf8').split('\n'));
type Msg = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const servers: { close: () => Promise<void> }[] = [];
const sockets: WebSocket[] = [];
afterEach(async () => {
  for (const ws of sockets.splice(0)) ws.terminate();
  for (const s of servers.splice(0)) await s.close();
});
async function boot(ranked = false) {
  let seed = 5;
  const loads: string[] = [];
  const server = await startServer({
    ranked: ranked ? { load: async (id) => { loads.push(id); return 0; }, cached: () => 0, finish: async () => ({}) } : undefined,
    port: 0, ctx: { dict }, chat: new ChatService({ now: Date.now, filter: new ChatFilter({ blocklist: [], isWord: (w) => dict.has(w) }) }),
    randomInt: (n) => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff), seed % n), tickMs: 50, reviewEveryMs: 60_000, limits: { shutdownGraceMs: 0 },
    verifyToken: async (token) => (token.startsWith('dev:') ? { userId: token, name: token.slice(4), chatAllowed: true, isModerator: false } : null),
  });
  servers.push(server);
  return Object.assign(server, { loads });
}
async function client(port: number, name: string) {
  const ws = new WebSocket(`ws://127.0.0.1:${port}`);
  sockets.push(ws);
  const msgs: Msg[] = [];
  let wake: (() => void)[] = [];
  ws.on('message', (d) => { msgs.push(JSON.parse(d.toString()) as Msg); wake.splice(0).forEach((w) => w()); });
  await new Promise((resolve, reject) => { ws.once('open', resolve); ws.once('error', reject); });
  const send = (m: object) => ws.send(JSON.stringify(m));
  /** The first message from `from` on that fits. */
  const wait = async (pred: (m: Msg) => boolean, from = 0): Promise<Msg> => {
    const until = Date.now() + 2500;
    for (;;) {
      const hit = msgs.slice(from).find(pred);
      if (hit) return hit;
      if (Date.now() > until) throw new Error(`timed out; got ${msgs.slice(from).map((m) => m.t).join(',')}`);
      await new Promise<void>((r) => { wake.push(r); setTimeout(r, 100); });
    }
  };
  send({ t: 'hello', token: `dev:${name}` });
  await wait((m) => m.t === 'welcome');
  return { send, wait, msgs };
}

describe('play again in a queue', () => {
  it('leaves the finished table and queues again in one step; the next player to ask lands at the same new table', async () => {
    const server = await boot();
    const ana = await client(server.port, 'Ana'), ben = await client(server.port, 'Ben');
    ana.send({ t: 'quick' });
    const first = (await ana.wait((m) => m.t === 'room')).view.code as string;
    ben.send({ t: 'quick' });
    await ana.wait((m) => m.t === 'room' && m.view.members.length === 2);
    // The game is over (set by hand: a real one takes minutes).
    const old = server.rooms.room(first)!;
    old.phase = 'finished';
    old.finishedAt = Date.now();

    let from = ana.msgs.length;
    const benFrom = ben.msgs.length;
    ana.send({ t: 'again' });
    const next = await ana.wait((m) => m.t === 'room', from);
    expect(next.view.code).not.toBe(first);
    expect(next.view).toMatchObject({ phase: 'lobby', queue: true, ranked: false, game: null });
    expect(next.view.members.map((x: Msg) => x.name)).toEqual(['Ana']);
    // Nothing told her she had left: the screen goes from the results straight to the new table.
    expect(ana.msgs.slice(from).some((m) => m.t === 'left' || m.t === 'error')).toBe(false);
    // Whoever stayed at the old table sees her gone.
    const stayed = await ben.wait((m) => m.t === 'room' && m.view.code === first && m.view.members.length === 1, benFrom);
    expect(stayed.view.phase).toBe('finished');

    from = ben.msgs.length;
    ben.send({ t: 'again' });
    const joined = await ben.wait((m) => m.t === 'room', from);
    expect(joined.view.code).toBe(next.view.code);
    expect(joined.view.members.map((x: Msg) => x.name)).toEqual(['Ana', 'Ben']);
    expect(server.rooms.room(first)).toBeNull(); // the old table closed with its last player
  });

  it('a ranked table\'s player goes back into the ranked queue, never the casual one', async () => {
    const server = await boot(true);
    const ana = await client(server.port, 'Ana'), ben = await client(server.port, 'Ben');
    ana.send({ t: 'ranked' });
    const first = (await ana.wait((m) => m.t === 'room')).view.code as string;
    ben.send({ t: 'ranked' });
    await ana.wait((m) => m.t === 'room' && m.view.members.length === 2);
    const old = server.rooms.room(first)!;
    old.phase = 'finished';
    old.finishedAt = Date.now();
    server.loads.length = 0;
    const from = ana.msgs.length;
    ana.send({ t: 'again' });
    const next = await ana.wait((m) => m.t === 'room' && m.view.code !== first, from);
    expect(next.view).toMatchObject({ phase: 'lobby', queue: true, ranked: true, game: null, startAt: null });
    expect(next.view.members.map((x: Msg) => x.name)).toEqual(['Ana']);
    expect(server.loads).toEqual(['dev:Ana']); // her rating is read again, as when queueing from the menu
    expect(ana.msgs.slice(from).some((m) => m.t === 'left' || m.t === 'error')).toBe(false);
  });

  it('is refused while the queue\'s game is still running, and with no room at all', async () => {
    const server = await boot();
    const ana = await client(server.port, 'Ana');
    ana.send({ t: 'again' });
    expect((await ana.wait((m) => m.t === 'error')).error).toBe('not_in_room');
    ana.send({ t: 'quick' });
    const code = (await ana.wait((m) => m.t === 'room')).view.code as string;
    server.rooms.room(code)!.phase = 'playing';
    const from = ana.msgs.length;
    ana.send({ t: 'again' });
    expect((await ana.wait((m) => m.t === 'error', from)).error).toBe('room_started');
    expect(server.rooms.roomFor('dev:Ana')?.code).toBe(code);
  });

  it('a lobby someone made comes back for everyone in it, by the same message', async () => {
    const server = await boot();
    const ana = await client(server.port, 'Ana'), ben = await client(server.port, 'Ben');
    ana.send({ t: 'create', visibility: 'private' });
    const code = (await ana.wait((m) => m.t === 'room')).view.code as string;
    ben.send({ t: 'join', code });
    await ana.wait((m) => m.t === 'room' && m.view.members.length === 2);
    const room = server.rooms.room(code)!;
    room.phase = 'finished';
    room.finishedAt = Date.now();
    const a = ana.msgs.length, b = ben.msgs.length;
    ben.send({ t: 'again' });
    for (const [c, from] of [[ana, a], [ben, b]] as const) {
      const back = await c.wait((m) => m.t === 'room', from);
      expect(back.view).toMatchObject({ code, phase: 'lobby', game: null });
      expect(back.view.members).toHaveLength(2);
    }
  });
});
