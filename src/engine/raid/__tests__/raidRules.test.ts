import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CORNER_LETTERS } from '../../constants';
import { createDictionary } from '../../dictionary';
import { DEFAULT_SETTINGS } from '../../settings';
import {
  BIG_CHAIN, FIRST_FROM, FIRST_TO, RAID_SPACING, MIN_CHAIN_TO_WIN, RAID_DEFAULT, autoTarget, afterRaid, canExtend, decideWinner, eligibleTargets,
  neededLetter, pickBotTarget, pickRaidLetter, planBotRaid, raidDue, firstRaidTurn, turnRaidChance, raidLetters, raidSettingFor, shouldRaid,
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
  it('every game has one raid at a seeded turn from 5 to 10, on Rare and Normal, never on Off', () => {
    expect(firstRaidTurn('off', 'x')).toBeNull();
    const seen = new Set<number>();
    for (let i = 0; i < 400; i++) {
      for (const setting of ['rare', 'normal'] as const) {
        const first = firstRaidTurn(setting, `g-${i}`)!;
        expect(first).toBeGreaterThanOrEqual(FIRST_FROM);
        expect(first).toBeLessThanOrEqual(FIRST_TO);
        expect(firstRaidTurn(setting, `g-${i}`)).toBe(first);
        seen.add(first);
      }
    }
    expect(seen.size).toBe(FIRST_TO - FIRST_FROM + 1);
  });
  it('the first raid is due from its turn on, held over until it has come', () => {
    const base = { setting: 'normal' as const, seed: 's', last: null, sheep: 4, turnsPerRound: 2 };
    const first = firstRaidTurn('normal', 's')!;
    expect(raidDue({ ...base, turns: first - 1 })).toBe(false);
    expect(raidDue({ ...base, turns: first })).toBe(true);
    expect(raidDue({ ...base, turns: first + 3 })).toBe(true);
    expect(raidDue({ ...base, setting: 'off', turns: 50 })).toBe(false);
  });
  it('later raids are a chance a turn, on Normal only, never within the spacing of the last', () => {
    expect(turnRaidChance('rare', 4, 2)).toBe(0);
    expect(turnRaidChance('off', 4, 2)).toBe(0);
    expect(turnRaidChance('normal', 4, 3)).toBeGreaterThan(turnRaidChance('normal', 4, 2) / 2);
    const base = { setting: 'normal' as const, seed: 'later', sheep: 4, turnsPerRound: 3 };
    let hits = 0;
    for (let turns = 20; turns < 4020; turns++) {
      const due = raidDue({ ...base, turns, last: turns - 1 });
      expect(due).toBe(false); // spacing
      if (raidDue({ ...base, turns, last: turns - RAID_SPACING })) hits++;
    }
    const p = turnRaidChance('normal', 4, 3);
    expect(hits / 4000).toBeGreaterThan(p * 0.6);
    expect(hits / 4000).toBeLessThan(p * 1.4);
    for (let turns = 20; turns < 400; turns++) expect(raidDue({ ...base, setting: 'rare', turns, last: turns - RAID_SPACING })).toBe(false);
  });
  it('starts only between turns, with two sheep in, and not once the game is over', () => {
    expect(shouldRaid({ due: true, alive: 2, gameOver: false })).toBe(true);
    expect(shouldRaid({ due: false, alive: 4, gameOver: false })).toBe(false);
    expect(shouldRaid({ due: true, alive: 1, gameOver: false })).toBe(false);
    expect(shouldRaid({ due: true, alive: 3, gameOver: true })).toBe(false);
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
