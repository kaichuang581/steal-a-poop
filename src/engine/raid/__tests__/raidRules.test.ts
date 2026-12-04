import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CORNER_LETTERS } from '../../constants';
import { createDictionary } from '../../dictionary';
import { DEFAULT_SETTINGS } from '../../settings';
import {
  BIG_CHAIN, MIN_CHAIN_TO_WIN, RAID_CHANCE, RAID_DEFAULT, autoTarget, afterRaid, canExtend, decideWinner, eligibleTargets,
  neededLetter, pickBotTarget, pickRaidLetter, planBotRaid, planRaid, raidLetters, raidChance, raidSettingFor, shouldRaid,
  woolToTake, BOT_RACE,
} from '..';
import type { RaidEntry, RaidSheep } from '..';

const small = createDictionary(['sheep', 'pen', 'nest', 'tree', 'eel', 'lamb', 'barn', 'net', 'ten', 'ewe', 'egg', 'goat']);
const fr = createDictionary(readFileSync(new URL('../../../../public/words-fr.txt', import.meta.url), 'utf8').split('\n'));
const en = createDictionary(readFileSync(new URL('../../../../public/words.txt', import.meta.url), 'utf8').split('\n'));

const sheep = (lives: number[], humans = 1): RaidSheep[] =>
  lives.map((l, seat) => ({ seat, isHuman: seat < humans, difficulty: seat < humans ? null : 'medium', lives: l }));
const entry = (seat: number, n: number, reachedAt: number | null): RaidEntry => ({ seat, words: Array(n).fill('w'), reachedAt });

describe('the setting', () => {
  it('is Normal by the lobby\'s default, off where nothing chose it, and always off at the Daily Table, in practice and in the tutorial', () => {
    expect(RAID_DEFAULT).toBe('normal');
    expect(raidSettingFor(DEFAULT_SETTINGS, 'normal', 'quick:1')).toBe('off');
    expect(raidSettingFor({ ...DEFAULT_SETTINGS, raids: RAID_DEFAULT }, 'normal', 'quick:1')).toBe('normal');
    expect(raidSettingFor({ ...DEFAULT_SETTINGS, raids: 'rare' }, 'normal', 'x')).toBe('rare');
    expect(raidSettingFor({ ...DEFAULT_SETTINGS, raids: 'normal' }, 'normal', 'daily:2026-12-02')).toBe('off');
    expect(raidSettingFor({ ...DEFAULT_SETTINGS, raids: 'normal' }, 'practice', 'x')).toBe('off');
    expect(raidSettingFor({ ...DEFAULT_SETTINGS, raids: 'normal' }, 'tour', 'x')).toBe('off');
  });
  it('a round has a raid by chance: 1 in 2 on Normal, 1 in 4 on Rare, never on Off (docs/raid/look/07)', () => {
    expect(RAID_CHANCE).toEqual({ off: 0, rare: 0.25, normal: 0.5 });
    expect(raidChance('off')).toBe(0);
    // The share over 20,000 seeded rounds (the pack's check 1.6.3).
    for (const [setting, lo, hi] of [['normal', 0.49, 0.51], ['rare', 0.24, 0.26]] as const) {
      let hits = 0;
      for (let i = 0; i < 20000; i++) if (planRaid(setting, 1 + (i % 7), 12, `share-${i}`) !== null) hits++;
      expect(hits / 20000).toBeGreaterThanOrEqual(lo);
      expect(hits / 20000).toBeLessThanOrEqual(hi);
    }
    for (let round = 1; round < 10; round++) expect(planRaid('off', round, 12, 'x')).toBeNull();
  });
  it('the same seed gives the same raids, and the gap does not depend on the flip', () => {
    for (let round = 1; round <= 8; round++) {
      const rare = planRaid('rare', round, 12, 'same'), normal = planRaid('normal', round, 12, 'same');
      expect(planRaid('rare', round, 12, 'same')).toBe(rare);
      // Both draws are made every round: where both settings raid, the gap is the same one.
      if (rare !== null && normal !== null) expect(rare).toBe(normal);
      // A round Rare raids, Normal raids too (the same flip, a lower bar).
      if (rare !== null) expect(normal).not.toBeNull();
    }
  });
});

describe('the gap', () => {
  it('is never before the first turn nor after the last, falls in the middle third, and replays the same', () => {
    let seen = 0;
    for (let turns = 2; turns <= 70; turns++) {
      for (let round = 1; round <= 12; round++) {
        const gap = planRaid('normal', round, turns, `seed-${turns}`);
        expect(planRaid('normal', round, turns, `seed-${turns}`)).toBe(gap);
        if (gap === null) continue;
        seen++;
        expect(gap).toBeGreaterThanOrEqual(1);
        expect(gap).toBeLessThanOrEqual(turns - 1);
        if (turns >= 6) {
          expect(gap).toBeGreaterThanOrEqual(Math.ceil(turns / 3));
          expect(gap).toBeLessThanOrEqual(Math.floor((2 * turns) / 3));
        }
      }
    }
    expect(seen).toBeGreaterThan(300);
  });
  it('has no gap in a round of one turn, nor in a round without a raid', () => {
    expect(planRaid('normal', 1, 1, 's')).toBeNull();
    expect(planRaid('off', 1, 8, 's')).toBeNull();
  });
  it('starts only between turns, with two sheep in, and not once the game is over', () => {
    expect(shouldRaid({ gap: 3, turnsTaken: 3, alive: 2, gameOver: false })).toBe(true);
    expect(shouldRaid({ gap: 3, turnsTaken: 2, alive: 4, gameOver: false })).toBe(false);
    expect(shouldRaid({ gap: 3, turnsTaken: 3, alive: 1, gameOver: false })).toBe(false);
    expect(shouldRaid({ gap: 3, turnsTaken: 3, alive: 3, gameOver: true })).toBe(false);
    expect(shouldRaid({ gap: null, turnsTaken: 3, alive: 3, gameOver: false })).toBe(false);
  });
});

describe('the raid letter', () => {
  it('is never a corner letter, in English or French', () => {
    for (const dict of [en, fr]) {
      const letters = raidLetters(dict);
      expect(letters.length).toBeGreaterThan(8);
      for (const l of letters) expect(CORNER_LETTERS.has(l)).toBe(false);
      for (let i = 0; i < 200; i++) expect(letters).toContain(pickRaidLetter({ rng: i * 7919 }, dict));
    }
  });
});

describe('the chain', () => {
  it('starts on the raid letter, then on the last letter of the word before', () => {
    expect(neededLetter([], 's')).toBe('s');
    expect(neededLetter(['sheep', 'pen'], 's')).toBe('n');
    expect(canExtend([], 'sheep', 's', small).ok).toBe(true);
    expect(canExtend([], 'pen', 's', small)).toEqual({ ok: false, reason: 'wrong_start' });
    expect(canExtend(['sheep'], 'pen', 's', small).ok).toBe(true);
  });
  it('refuses a word twice in one chain, and a word not in the dictionary', () => {
    expect(canExtend(['net', 'ten'], 'net', 'n', small)).toEqual({ ok: false, reason: 'already_used' });
    expect(canExtend(['sheep'], 'pxq', 's', small).ok).toBe(false);
  });
  it('plays the plain rules, whatever the round\'s twist', () => {
    // "eel" has an E; under the No E twist the game would refuse it. The raid does not.
    expect(canExtend(['sheep', 'pen', 'nest', 'tree'], 'eel', 's', small).ok).toBe(true);
  });
});

describe('the winner', () => {
  const r = () => ({ rng: 42 });
  it('needs a chain of MIN_CHAIN_TO_WIN', () => {
    expect(MIN_CHAIN_TO_WIN).toBe(2);
    expect(decideWinner([entry(0, 1, 100), entry(1, 1, 50)], sheep([3, 3]), r())).toBeNull();
    expect(decideWinner([entry(0, 0, null), entry(1, 0, null)], sheep([3, 3]), r())).toBeNull();
    expect(decideWinner([entry(0, 2, 900), entry(1, 1, 50)], sheep([3, 3]), r())).toBe(0);
  });
  it('breaks a tie on who got there first, then the least wool, then a seeded draw', () => {
    expect(decideWinner([entry(0, 4, 900), entry(1, 4, 800)], sheep([3, 3]), r())).toBe(1);
    expect(decideWinner([entry(0, 4, 800), entry(1, 4, 800)], sheep([2, 3]), r())).toBe(0);
    const a = decideWinner([entry(0, 4, 800), entry(1, 4, 800), entry(2, 4, 800)], sheep([3, 3, 3]), r());
    expect([0, 1, 2]).toContain(a);
    expect(decideWinner([entry(0, 4, 800), entry(1, 4, 800), entry(2, 4, 800)], sheep([3, 3, 3]), r())).toBe(a);
  });
});

describe('the fleece', () => {
  it('takes one wool, two from BIG_CHAIN on, and never the last', () => {
    expect(BIG_CHAIN).toBe(6);
    expect(woolToTake(3, 3)).toBe(1);
    expect(woolToTake(5, 5)).toBe(1);
    expect(woolToTake(6, 5)).toBe(2);
    expect(woolToTake(9, 2)).toBe(1);
    expect(woolToTake(9, 1)).toBe(0);
    expect(woolToTake(2, 5)).toBe(1);
    expect(woolToTake(1, 5)).toBe(0);
  });
  it('protects a sheep on one wool, and never offers the winner or a sheep that left', () => {
    const s = sheep([3, 1, 2, 4]);
    s[3].gone = true;
    expect(eligibleTargets(s, 0)).toEqual([2]);
    expect(eligibleTargets(sheep([3, 1, 1]), 0)).toEqual([]);
  });
  it('chooses by itself the sheep with the most wool', () => {
    expect(autoTarget(sheep([3, 2, 5, 4]), [1, 2, 3], { rng: 1 })).toBe(2);
  });
  it('a bot takes revenge when it can, else the most wool', () => {
    const s = sheep([3, 2, 5, 4]);
    expect(pickBotTarget(s, [0, 1, 2], 3, { 3: 1 }, { rng: 1 })).toBe(1);
    expect(pickBotTarget(s, [0, 2], 3, { 3: 1 }, { rng: 1 })).toBe(2);
    expect(afterRaid({ 1: 0 }, 2, 1)).toEqual({ 1: 2 });
    expect(afterRaid({ 1: 0 }, null, null)).toEqual({ 1: 0 });
  });
});

describe('bots race to their level', () => {
  it('aim and timing stay in the plan\'s ranges, and replay the same', () => {
    for (const level of ['easy', 'medium', 'hard'] as const) {
      const p = BOT_RACE[level];
      for (let i = 0; i < 300; i++) {
        const b = planBotRaid(1, level, 0, { rng: i });
        expect(b.aim).toBeGreaterThanOrEqual(p.aim[0]);
        expect(b.aim).toBeLessThanOrEqual(p.aim[1]);
        expect(b.times).toHaveLength(b.aim);
        expect(b.times[0]).toBeGreaterThanOrEqual(p.first[0]);
        expect(b.times[0]).toBeLessThanOrEqual(p.first[1]);
        for (let k = 1; k < b.times.length; k++) {
          expect(b.times[k] - b.times[k - 1]).toBeGreaterThanOrEqual(p.between[0]);
          expect(b.times[k] - b.times[k - 1]).toBeLessThanOrEqual(p.between[1]);
        }
        expect(planBotRaid(1, level, 0, { rng: i })).toEqual(b);
      }
    }
  });
});
