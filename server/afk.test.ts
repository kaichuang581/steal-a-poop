import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it } from 'vitest';
import WebSocket from 'ws';
import { createDictionary } from '../src/engine';
import { ctx } from '../src/engine/__tests__/helpers';
import { ChatService } from './chat';
import { ChatFilter } from './filter';
import { startServer } from './index';
import { RoomManager } from './rooms';
import { AFK_TURNS } from './types';

// Anti-AFK (Brian, 2026-12-03: "dont make it too intense like it disconnects after 5 seconds, but if someone like closes
// their computer or closes the browser then make it so they disconnect after a bit"). A page that is open but gives no
// sign of life through two of its player's turns in a row loses its seat to a bot. Nobody else is ever judged.

const STEP = 250;
function table(opts: { lives?: 1 | 2 | 3 | 5; ranked?: boolean } = {}) {
  let t = 1_000_000, seed = 4242;
  const m = new RoomManager({ ctx, now: () => t, randomInt: (n) => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff), seed % n) });
  let code: string;
  if (opts.ranked) {
    const a = m.rankedJoin('u0', 'Ana'), b = m.rankedJoin('u1', 'Ben');
    if (!a.ok || !b.ok) throw new Error('ranked join failed');
    code = a.code;
  } else {
    const made = m.createRoom('u0', 'Ana', { visibility: 'private' });
    if (!made.ok) throw new Error('create failed');
    code = made.code;
    t += 10;
    if (!m.join('u1', 'Ben', code).ok) throw new Error('join failed');
    if (opts.lives) m.setOptions('u0', { lives: opts.lives });
    m.start('u0');
  }
  const taken: { userId: string; code: string }[] = [];
  // Turns that ran out, by seat, counted from the game's numbered events (its history starts afresh every round).
  const ranOut: Record<number, number> = {};
  let read = 0;
  /** Runs the table until `until` says stop (or five minutes pass); `alive` are the players whose pages keep giving signs. */
  const run = (alive: string[], until: () => boolean) => {
    for (let i = 0; i < (5 * 60_000) / STEP && !until(); i++) {
      t += STEP;
      for (const id of alive) if (m.roomFor(id)) m.seen(id);
      m.tick();
      for (const e of m.room(code)?.game?.events ?? []) if (e.id > read) { read = e.id; if (e.kind === 'timeout' && e.seat !== null) ranOut[e.seat] = (ranOut[e.seat] ?? 0) + 1; }
      taken.push(...m.takeAway());
    }
  };
  const timeouts = (seat: number) => ranOut[seat] ?? 0;
  return { m, code, run, taken, timeouts, room: () => m.room(code) };
}

describe('a player who is away', () => {
  it(`loses the seat to a bot after ${AFK_TURNS} turns in a row with no sign of life, and is told once`, () => {
    const { m, code, run, taken, timeouts, room } = table();
    m.seen('u0'); // the page said hello when it connected, and nothing since
    run(['u1'], () => taken.length > 0);
    expect(taken).toEqual([{ userId: 'u0', code }]);
    expect(timeouts(0)).toBe(AFK_TURNS);
    expect(m.roomFor('u0')).toBeNull();
    expect(room()!.members.map((x) => x.userId)).toEqual(['u1']);
    // The game goes on: a bot has the seat and what was left of its wool.
    expect(room()!.phase).toBe('playing');
    expect(room()!.game!.players[0]).toMatchObject({ isHuman: false, lives: 3 - AFK_TURNS });
    expect(room()!.seatOf).toEqual({ u1: 1 });
    expect(m.takeAway()).toEqual([]);
  });

  it('is left alone while their page gives signs of life, even if every turn runs out', () => {
    const { m, run, taken, room } = table();
    m.seen('u0');
    run(['u0', 'u1'], () => room()!.phase !== 'playing');
    expect(taken).toEqual([]);
    expect(room()!.phase).toBe('finished');
    expect(m.roomFor('u0')).not.toBeNull();
  });

  it('starts the count again with any sign of life between the two turns', () => {
    const { m, run, taken, timeouts, room } = table({ lives: 5 });
    m.seen('u0');
    run(['u1'], () => timeouts(0) === 1);
    m.seen('u0'); // one key, during the other player's turn
    run(['u1'], () => timeouts(0) === 2);
    expect(taken).toEqual([]);
    expect(m.roomFor('u0')).not.toBeNull();
    // Nothing more from them: the next turn is the second in a row, and they are out.
    run(['u1'], () => taken.length > 0 || room()!.phase !== 'playing');
    expect(taken.map((a) => a.userId)).toEqual(['u0']);
    expect(timeouts(0)).toBe(3);
  });

  it('is never judged on a page that reports nothing (an older page), or once its connection is gone', () => {
    for (const forget of [false, true]) {
      const { m, run, taken, timeouts, room } = table();
      if (forget) { m.seen('u0'); m.unwatch('u0'); }
      expect(m.watched('u0')).toBe(false);
      run(['u1'], () => room()!.phase !== 'playing');
      expect(taken).toEqual([]);
      expect(timeouts(0)).toBe(3); // frozen by the bombs, as before
      expect(m.roomFor('u0')).not.toBeNull();
    }
  });

  it('keeps the end screen when the second bomb is the one that ends the game', () => {
    const { m, run, taken, room } = table({ lives: 2 });
    m.seen('u0');
    run(['u1'], () => room()!.phase !== 'playing');
    expect(room()!.phase).toBe('finished');
    expect(taken).toEqual([]);
    expect(m.roomFor('u0')).not.toBeNull();
  });

  it('in a ranked game is placed as having left', () => {
    const { m, run, taken, room } = table({ ranked: true });
    m.seen('u0');
    run(['u1'], () => taken.length > 0 || room()?.phase === 'finished');
    expect(taken.map((a) => a.userId)).toEqual(['u0']);
    expect(room()!.leftAt.u0).toBeTypeOf('number');
  });
});

// Over the wire: the welcome says the server listens, a sign of life is taken quietly, and the player taken out is
// told why before being told they have left.
const dict = createDictionary(readFileSync('public/words.txt', 'utf8').split('\n'));
type Msg = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const servers: { close: () => Promise<void> }[] = [];
const sockets: WebSocket[] = [];
afterEach(async () => {
  for (const ws of sockets.splice(0)) ws.terminate();
  for (const s of servers.splice(0)) await s.close();
});
async function client(port: number, name: string) {
  const ws = new WebSocket(`ws://127.0.0.1:${port}`);
  sockets.push(ws);
  const msgs: Msg[] = [];
  ws.on('message', (d) => { msgs.push(JSON.parse(d.toString()) as Msg); });
  await new Promise((resolve, reject) => { ws.once('open', resolve); ws.once('error', reject); });
  const send = (m: object) => ws.send(JSON.stringify(m));
  const wait = async (pred: (m: Msg) => boolean, tick?: () => void): Promise<Msg> => {
    const until = Date.now() + 8000;
    for (;;) {
      const hit = msgs.find(pred);
      if (hit) return hit;
      if (Date.now() > until) throw new Error(`timed out; got ${msgs.map((m) => m.t).join(',')}`);
      tick?.();
      await new Promise((r) => setTimeout(r, 10));
    }
  };
  send({ t: 'hello', token: `dev:${name}` });
  return { send, wait, msgs, welcome: await wait((m) => m.t === 'welcome') };
}

describe('anti-AFK over the wire', () => {
  it('says it listens, takes a sign of life quietly, and tells the player taken out why, then that they have left', async () => {
    let t = Date.now(), seed = 9;
    const server = await startServer({
      port: 0, ctx: { dict }, chat: new ChatService({ now: Date.now, filter: new ChatFilter({ blocklist: [], isWord: (w) => dict.has(w) }) }),
      randomInt: (n) => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff), seed % n), tickMs: 5, reviewEveryMs: 60_000, limits: { shutdownGraceMs: 0 }, now: () => t,
      verifyToken: async (token) => (token.startsWith('dev:') ? { userId: token, name: token.slice(4), chatAllowed: true, isModerator: false } : null),
    });
    servers.push(server);
    const ana = await client(server.port, 'Ana'), ben = await client(server.port, 'Ben');
    expect(ana.welcome.presence).toBe(true);
    ana.send({ t: 'create', visibility: 'private' });
    const code = (await ana.wait((m) => m.t === 'room')).view.code as string;
    ben.send({ t: 'join', code });
    await ana.wait((m) => m.t === 'room' && m.view.members.length === 2);
    ana.send({ t: 'here' }); // Ana's page is watched from here on, and then she walks away
    ben.send({ t: 'here' });
    ana.send({ t: 'start' });
    await ana.wait((m) => m.t === 'room' && m.view.phase === 'playing');
    // The server's clock runs fast; Ben's page keeps giving signs of life, Ana's gives none.
    await ana.wait((m) => m.t === 'away', () => { t += 1000; ben.send({ t: 'here' }); });
    const order = ana.msgs.map((m) => m.t);
    expect(order.indexOf('left')).toBeGreaterThan(order.indexOf('away'));
    expect(ana.msgs.some((m) => m.t === 'error')).toBe(false);
    expect(ben.msgs.some((m) => m.t === 'error' || m.t === 'away')).toBe(false);
    expect(server.rooms.roomFor('dev:Ana')).toBeNull();
    // Ben's table goes on with a bot in her seat.
    const last = await ben.wait((m) => m.t === 'room' && m.view.members.length === 1);
    expect(last.view.phase).toBe('playing');
    expect(server.rooms.room(code)!.game!.players[0].isHuman).toBe(false);
  });
});
