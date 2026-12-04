import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { RoomManager, ROOM_RAIDS } from './rooms';
import { planRaid } from '../src/engine/raid';
import { createDictionary } from '../src/engine/dictionary';

// Wolf Raids online (Brian, 2026-12-03: "turn on raids for both competitive and casual play"): every table the server
// deals plays them, and a person's raid words and choice reach the engine through the room.
const dict = createDictionary(readFileSync(new URL('../public/words.txt', import.meta.url), 'utf8').split('\n'));
const ctx = { dict };

function rooms(start = 5) {
  let t = 1_000_000, seed = start;
  const m = new RoomManager({ ctx, now: () => t, randomInt: (n) => ((seed = (seed * 48271) % 2147483647), seed % n) });
  const step = (ms: number) => { t += ms; m.tick(); };
  return { m, step, now: () => t };
}

function lobbyGame(people = 2, start = 5) {
  const r = rooms(start);
  const made = r.m.createRoom('host', 'Host', { visibility: 'private' });
  if (!made.ok) throw new Error('create failed');
  for (let i = 1; i < people; i++) if (!r.m.join(`p${i}`, `Pia${i}`, made.code).ok) throw new Error('join failed');
  expect(r.m.start('host').ok).toBe(true);
  return { ...r, code: made.code, game: () => r.m.room(made.code)!.game! };
}

describe('Wolf Raids in online games', () => {
  it('a lobby game, the casual queue and ranked all deal raids', () => {
    expect(ROOM_RAIDS).not.toBe('off');
    const { game } = lobbyGame();
    expect(game().settings.raids).toBe(ROOM_RAIDS);

    const q = rooms();
    const made = q.m.quickJoin('a', 'Ana');
    if (!made.ok) throw new Error('quick join failed');
    q.m.join('b', 'Ben', made.code);
    expect(q.m.start('a').ok).toBe(true);
    expect(q.m.room(made.code)!.game!.settings.raids).toBe(ROOM_RAIDS);

    const k = rooms();
    const one = k.m.rankedJoin('x', 'Xia');
    if (!one.ok) throw new Error('ranked join failed');
    k.m.rankedJoin('y', 'Yan');
    for (let i = 0; i < 300 && k.m.room(one.code)!.phase === 'lobby'; i++) k.step(100);
    expect(k.m.room(one.code)!.game!.settings.raids).toBe(ROOM_RAIDS);
  });

  it('a raid comes, and a person races and chooses through the room', () => {
    // Three people, so the winner has two sheep to choose from (with one, the choice is made for them).
    // A raid is a chance each round (docs/raid/look/07): this table is dealt so that round 1 has one, so that nobody
    // is yet down to the last wool the raid may not take.
    let table = lobbyGame(3);
    for (let start = 6; planRaid(ROOM_RAIDS, 1, table.game().players.length * table.game().settings.turnsPerRound, table.game().seed) === null; start++) table = lobbyGame(3, start);
    const { m, step, now, game } = table;
    const users = ['host', 'p1', 'p2'];
    // Both play a word on each turn, so nobody is down to the last wool (which a raid may not take) when the wolf comes.
    for (let i = 0; i < 3000 && !(game().phase === 'raid' && game().raid?.phase === 'race' && now() >= game().raid!.raceStartsAt); i++) {
      const g = game();
      if (g.phase === 'playing' && g.turn && now() >= g.turn.startedAt) {
        for (const w of dict.startingWith(g.chainLetter).filter((w) => w.length >= 4 && w.length <= 7).slice(0, 80)) {
          const r = m.act(users[g.turn.seat], { type: 'play', word: w });
          if (r.ok && r.result.accepted) break;
        }
      }
      step(100);
    }
    expect(game().phase).toBe('raid');
    const letter = game().raid!.letter;
    let chain: string[] = [];
    for (let i = 0; i < 3; i++) {
      const need = chain.length ? chain[chain.length - 1].slice(-1) : letter;
      const word = dict.startingWith(need).find((w) => !chain.includes(w) && w.length <= 6 && w.length >= 3)!;
      const r = m.act('host', { type: 'raidWord', word });
      expect(r.ok && r.result.accepted).toBe(true);
      chain = [...chain, word];
    }
    // A table word in the middle of a raid is refused by the engine, not by the room.
    const play = m.act('p1', { type: 'play', word: 'sheep' });
    expect(play.ok && play.result.accepted).toBe(false);
    for (let i = 0; i < 300 && game().raid?.phase !== 'choose'; i++) step(100);
    const raid = game().raid!;
    expect(raid.phase).toBe('choose');
    expect(raid.eligible.length).toBeGreaterThan(1);
    const victim = raid.eligible[1];
    const before = game().players[victim].lives;
    const pick = m.act('host', { type: 'raidChoose', target: victim });
    expect(pick.ok && pick.result.accepted).toBe(true);
    for (let i = 0; i < 300 && game().phase === 'raid'; i++) step(100);
    expect(game().phase).not.toBe('raid');
    expect(game().raidLog?.won[0]).toBe(1);
    expect(game().players[victim].lives).toBe(before - 1);
  });

  it('the Daily Table stays raid-free', () => {
    const { m } = rooms();
    const d = m.startDaily('solo', 'Sol', '2026-12-03');
    if (!d.ok) throw new Error('daily failed');
    const g = m.room(d.code)!.game!;
    expect(g.settings.raids ?? 'off').toBe('off');
  });
});
