import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { createDictionary } from '../../dictionary';
import { createGame } from '../../game';
import { advance, apply } from '../../reducer';
import type { GameSettings } from '../../settings';
import type { GameState } from '../../types';

const dict = createDictionary(readFileSync(new URL('../../../../public/words.txt', import.meta.url), 'utf8').split('\n'));
const ctx = { dict };
const T = 1_000_000;

/**
 * A recorded game: seed, clock and the human's words fixed. The human answers its first two turns of each round with
 * the first word the dictionary has for the letter, and lets the rest run out; the bots play as they do.
 */
function record(raids?: GameSettings['raids']): { state: GameState; log: string[] } {
  let s = createGame({ seed: 'raid-off-pin', now: T, humanName: 'Me', playerCount: 5, difficulty: 'medium',
    settings: raids ? { raids } : {} }, dict);
  const log: string[] = [];
  const seen = new Set<number>();
  for (let t = T; s.phase !== 'gameOver' && t < T + 20 * 60_000; t += 100) {
    s = advance(s, ctx, t);
    const turn = s.turn;
    if (s.phase === 'playing' && turn?.seat === 0 && t >= turn.startedAt + 1500 && s.players[0].turnsTaken === 0) {
      const word = dict.startingWith(s.chainLetter).find((w) => !s.used.includes(w) && apply(s, ctx, { type: 'play', seat: 0, word: w }, t).accepted);
      if (word) s = apply(s, ctx, { type: 'play', seat: 0, word }, t).state;
    }
    for (const e of s.events) if (!seen.has(e.id)) { seen.add(e.id); log.push(`${e.at}:${e.kind}:${e.seat}:${e.amount}:${e.word ?? ''}`); }
  }
  return { state: s, log };
}

const hash = (x: unknown) => createHash('sha256').update(JSON.stringify(x)).digest('hex').slice(0, 16);

describe('Wolf raids Off: the game is the game it was (plan 7.2, check 1)', () => {
  it('a game with raids off plays to the millisecond as a game with no raid setting', () => {
    const off = record('off'), none = record();
    expect(off.log).toEqual(none.log);
    const strip = (g: GameState) => ({ ...g, settings: { ...g.settings, raids: undefined } });
    expect(strip(off.state)).toEqual(strip(none.state));
  });
  it('and its record is pinned (taken before any raid could start): every word, turn, wool loss and the result', () => {
    const { state, log } = record('off');
    expect(state.phase).toBe('gameOver');
    expect(hash(log)).toBe('f407f7f77c38ba80');
  });
});
