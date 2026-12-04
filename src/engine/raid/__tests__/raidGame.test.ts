import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { createDictionary } from '../../dictionary';
import { createGame } from '../../game';
import { advance, apply } from '../../reducer';
import type { GameMode, GameState } from '../../types';
import type { RaidSetting } from '../types';

const dict = createDictionary(readFileSync(new URL('../../../../public/words.txt', import.meta.url), 'utf8').split('\n'));
const ctx = { dict };
const T = 1_000_000;

function game(raids: RaidSetting | undefined, seed = 'raid-game', mode: GameMode = 'normal') {
  return createGame({ seed, now: T, humanName: 'Me', playerCount: 4, difficulty: 'medium', mode, settings: raids ? { raids } : {} }, dict);
}
/** Every game with raids has one at a seeded turn (docs/raid, per-turn schedule), so any seed will do. */
function raidSeed(prefix: string): string {
  return game('normal', `${prefix}-0`).seed;
}

/** Runs a game in 50 ms steps until `stop` says so (or 15 game minutes). The human never answers. */
function runUntil(s: GameState, stop: (g: GameState, t: number) => boolean, from = T): { s: GameState; t: number } {
  for (let t = from; t < from + 15 * 60_000; t += 50) {
    s = advance(s, ctx, t);
    if (stop(s, t)) return { s, t };
  }
  return { s, t: from + 15 * 60_000 };
}

describe('a Wolf Raid in a game', () => {
  it('comes between two turns at its gap, holds the table, and the held turn then runs whole', () => {
    const { s: during, t } = runUntil(game('normal', raidSeed('raid-game')), (g) => g.phase === 'raid');
    expect(during.phase).toBe('raid');
    expect(during.turn).toBeNull();
    expect(during.raid).toBeTruthy();
    const taken = during.players.reduce((n, p) => n + p.turnsTaken, 0);
    expect(taken).toBeGreaterThanOrEqual(5); // the game's first raid comes after its 5th to 10th turn (or the next gap between turns)
    expect(during.events.some((e) => e.kind === 'raid' && e.text === 'A wolf is near!')).toBe(true);
    // A word for the table during the raid is refused; a raid word before the race is refused too.
    expect(apply(during, ctx, { type: 'play', seat: 0, word: 'sheep' }, t).accepted).toBe(false);
    const { s: after } = runUntil(during, (g) => g.phase !== 'raid', t);
    expect(after.phase).toBe('playing');
    expect(after.turn!.seat).toBe(during.raidNext);
    expect(after.turn!.endsAt - after.turn!.startedAt).toBe(after.turn!.durationMs);
  });

  it('leaves the main game as it was: the same next seat, letter, words, randomness and turn length (plan check 4)', () => {
    const { s: on } = runUntil(game('normal', raidSeed('raid-game')), (g) => g.phase === 'raid');
    const seat = on.raidNext!;
    // The same game with raids off, at the moment the raid began: the next turn has just been set up.
    const { s: off } = runUntil(game('off', raidSeed('raid-game')), (g) => g.phase === 'playing' && g.turn?.seat === seat
      && g.players.reduce((n, p) => n + p.turnsTaken, 0) === on.players.reduce((n, p) => n + p.turnsTaken, 0));
    const { s: back } = runUntil(on, (g) => g.phase !== 'raid', on.raid!.startedAt);
    expect(back.turn!.seat).toBe(off.turn!.seat);
    expect(back.chainLetter).toBe(off.chainLetter);
    expect(back.used).toEqual(off.used);
    expect(back.rng).toBe(off.rng);
    expect(back.turn!.durationMs).toBe(off.turn!.durationMs);
    expect(back.turn!.botActAt! - back.turn!.startedAt).toBe(off.turn!.botActAt! - off.turn!.startedAt);
  });

  it('a person races and chooses; the victim loses wool, never its last, and nobody gains', () => {
    // The human never answers, so by the first raid (turn 5 to 10) it would be frozen out: give everyone wool to spare.
    const dealt = game('normal', raidSeed('raid-person'));
    for (const p of dealt.players) p.lives = 9;
    let { s, t } = runUntil(dealt, (g) => g.phase === 'raid' && g.raid!.phase === 'race');
    const letter = s.raid!.letter;
    // Seat 0 plays a long chain at once from the dictionary.
    let chain: string[] = [];
    for (let i = 0; i < 6; i++) {
      const need = chain.length ? chain[chain.length - 1].slice(-1) : letter;
      const word = dict.startingWith(need).find((w) => !chain.includes(w) && w.length <= 6
        && apply(s, ctx, { type: 'raidWord', seat: 0, word: w }, t + 10 * i).accepted)!;
      s = apply(s, ctx, { type: 'raidWord', seat: 0, word }, t + 10 * i).state;
      chain = [...chain, word];
    }
    const before = s.players.map((p) => p.lives);
    ({ s, t } = runUntil(s, (g) => g.raid?.phase === 'choose' || g.phase !== 'raid', t));
    expect(s.raid?.phase).toBe('choose');
    if (s.raid?.phase === 'choose') {
      expect(apply(s, ctx, { type: 'raidChoose', seat: 1, target: 2 }, t).accepted).toBe(false);
      const target = s.raid.eligible[0];
      s = apply(s, ctx, { type: 'raidChoose', seat: 0, target }, t).state;
      // The wool goes as the fleece starts (plan 4.4), while the raid still holds the table, and only once.
      expect(s.phase).toBe('raid');
      expect(s.raid!.phase).toBe('steal');
      const taken = before[target] - s.players[target].lives;
      expect(taken).toBeGreaterThan(0);
      s = advance(s, ctx, t + 500);
      expect(before[target] - s.players[target].lives).toBe(taken);
      ({ s } = runUntil(s, (g) => g.phase !== 'raid', t));
      expect(s.players[target].lives).toBe(before[target] - Math.min(2, before[target] - 1));
      expect(s.players[0].lives).toBe(before[0]);
      expect(s.raidLog!.won[0]).toBe(1);
      expect(s.raidLog!.fleeced[target]).toBe(1);
      expect(s.raidLog!.lastFleecedBy[target]).toBe(0);
      // The victim "wants revenge" (plan 1.10) until the next raid ends: then it is that raid's victim, or nobody.
      expect(s.raidLog!.revenge).toBe(target);
      const firstEvent = s.events.filter((e) => e.kind === 'raid').at(-1)!.id;
      ({ s, t } = runUntil(s, (g) => g.phase === 'raid', t));
      expect(s.phase).toBe('raid');
      expect(s.raidLog!.revenge).toBe(target);
      ({ s } = runUntil(s, (g) => g.phase !== 'raid' && !!g.events.length, t));
      const next = s.events.filter((e) => e.kind === 'raid' && e.id > firstEvent && e.text !== 'A wolf is near!');
      const fleece = next.find((e) => e.seat !== null && e.amount > 0);
      expect(s.raidLog!.revenge).toBe(fleece ? fleece.seat : null);
      // The second raid ends with a fleece by someone (the seeded bots decide who: with the raid now coming later, the
      // revenge seat is not always the winner).
      expect(fleece).toBeTruthy();
    }
    for (const p of s.players) expect(p.frozen ? 0 : p.lives).toBeGreaterThanOrEqual(p.frozen ? 0 : 1);
  });

  it('Off and an unset game have no raid; Normal and Rare have at least one, the first after turn 5 to 10, spaced apart', () => {
    const turnsOfRaids = (raids: RaidSetting | undefined) => {
      let s = game(raids, 'raid-rare');
      const at: number[] = [];
      let seen = 0;
      for (let t = T; s.phase !== 'gameOver' && t < T + 15 * 60_000; t += 50) {
        s = advance(s, ctx, t);
        if (s.phase === 'raid' && s.raid && s.raid.startedAt !== seen) { seen = s.raid.startedAt; at.push(s.raidLast ?? -1); }
      }
      return at;
    };
    expect(turnsOfRaids('off')).toEqual([]);
    expect(turnsOfRaids(undefined)).toEqual([]);
    for (const setting of ['rare', 'normal'] as const) {
      const at = turnsOfRaids(setting);
      expect(at.length).toBeGreaterThanOrEqual(1);
      expect(at[0]).toBeGreaterThanOrEqual(5);
      for (let i = 1; i < at.length; i++) expect(at[i] - at[i - 1]).toBeGreaterThanOrEqual(5);
    }
    expect(turnsOfRaids('rare').length).toBe(1);
  });

  it('never comes in practice, the tutorial or at the Daily Table', () => {
    for (const [mode, seed] of [['practice', 'p'], ['tour', 't'], ['normal', 'daily:2026-12-02']] as const) {
      const { s } = runUntil(game('normal', seed, mode), (g) => g.phase === 'raid' || g.phase === 'gameOver');
      expect(s.phase).not.toBe('raid');
    }
  });
});
