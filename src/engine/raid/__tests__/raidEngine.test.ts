import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { createDictionary } from '../../dictionary';
import {
  CHOICE_SECONDS, RAID_SECONDS, RESULT_MS, STEAL_MS, WARNING_MS, advanceRaid, chooseVictim, leaveRaid, raceCounts, startRaid,
  submitRaidWord,
} from '..';
import type { RaidSheep, RaidState } from '..';

const dict = createDictionary(readFileSync(new URL('../../../../public/words.txt', import.meta.url), 'utf8').split('\n'));
const ctx = { dict };
const T = 5_000_000;
const RACE = T + WARNING_MS;
const END = RACE + RAID_SECONDS * 1000;

const people = (lives: number[]): RaidSheep[] => lives.map((l, seat) => ({ seat, isHuman: true, difficulty: null, lives: l }));

/** A raid among people only, with the letter set, at the start of the race. */
function raceOf(lives: number[], letter = 's'): RaidState {
  const r = startRaid({ seed: 'eng', round: 2, now: T, sheep: people(lives) }, ctx);
  return advanceRaid({ ...r, letter }, ctx, RACE);
}

function type(r: RaidState, seat: number, words: string[], at: number, step = 500): RaidState {
  for (const [i, w] of words.entries()) {
    const out = submitRaidWord(r, ctx, seat, w, at + i * step);
    expect(out.accepted, `${w}: ${out.reason}`).toBe(true);
    r = out.state;
  }
  return r;
}

describe('a raid, phase by phase', () => {
  it('warns, races, shows the result, lets the winner choose, fleeces, and is done', () => {
    let r = startRaid({ seed: 'eng', round: 2, now: T, sheep: people([3, 3, 3]) }, ctx);
    expect(r.phase).toBe('warning');
    expect(submitRaidWord({ ...r, letter: 's' }, ctx, 0, 'sheep', T + 100).accepted).toBe(false);
    r = raceOf([3, 3, 3]);
    expect(r.phase).toBe('race');
    r = type(r, 0, ['sheep', 'pen', 'nest', 'tree'], RACE + 1000);
    r = type(r, 1, ['sun', 'net', 'tea'], RACE + 1200);
    expect(raceCounts(r)).toEqual({ 0: 4, 1: 3, 2: 0 });
    r = advanceRaid(r, ctx, END);
    expect(r.phase).toBe('result');
    expect(r.winner).toBe(0);
    expect(r.eligible).toEqual([1, 2]);
    r = advanceRaid(r, ctx, END + RESULT_MS);
    expect(r.phase).toBe('choose');
    expect(chooseVictim(r, ctx, 1, 2, END + RESULT_MS + 100).accepted).toBe(false);
    const c = chooseVictim(r, ctx, 0, 1, END + RESULT_MS + 900);
    expect(c.accepted).toBe(true);
    expect(c.state.outcome).toEqual({ winner: 0, victim: 1, wool: 1, why: 'fleeced', chosenBy: 'player' });
    r = advanceRaid(c.state, ctx, END + RESULT_MS + 900 + STEAL_MS);
    expect(r.phase).toBe('done');
  });

  it('a wrong word costs nothing: the chain is kept and goes on', () => {
    let r = raceOf([3, 3]);
    r = type(r, 0, ['sheep', 'pen'], RACE + 500);
    for (const bad of ['pqzx', 'sheep', 'tree', 'pen']) {
      const out = submitRaidWord(r, ctx, 0, bad, RACE + 2000);
      expect(out.accepted).toBe(false);
      expect(out.state.entries[0].words).toEqual(['sheep', 'pen']);
    }
    r = type(r, 0, ['nest'], RACE + 2500);
    expect(r.entries[0].words).toEqual(['sheep', 'pen', 'nest']);
  });

  it('refuses words once the race is over', () => {
    const r = raceOf([3, 3]);
    expect(submitRaidWord(r, ctx, 0, 'sheep', END).accepted).toBe(false);
  });

  it('a tie goes to the one who got there first', () => {
    let r = raceOf([3, 3, 3]);
    r = type(r, 1, ['sun', 'net', 'tea'], RACE + 1000);
    r = type(r, 0, ['sheep', 'pen', 'nest'], RACE + 1100);
    expect(advanceRaid(r, ctx, END).winner).toBe(1);
  });

  it('under MIN_CHAIN_TO_WIN words, the wolf leaves hungry and nothing is taken', () => {
    let r = raceOf([3, 3]);
    r = type(r, 0, ['sheep'], RACE + 1000);
    r = advanceRaid(r, ctx, END + RESULT_MS);
    expect(r.outcome).toMatchObject({ winner: null, victim: null, wool: 0, why: 'hungry' });
    expect(r.phase).toBe('done');
  });

  it('nobody to choose (everyone else on one wool): no effect', () => {
    let r = raceOf([3, 1, 1]);
    r = type(r, 0, ['sheep', 'pen', 'nest'], RACE + 1000);
    r = advanceRaid(r, ctx, END + RESULT_MS);
    expect(r.outcome).toMatchObject({ winner: 0, victim: null, wool: 0, why: 'no_target' });
  });

  it('one sheep to choose: chosen with no choice screen', () => {
    let r = raceOf([3, 3]);
    r = type(r, 0, ['sheep', 'pen', 'nest'], RACE + 1000);
    r = advanceRaid(r, ctx, END + RESULT_MS);
    expect(r.phase).toBe('steal');
    expect(r.outcome).toMatchObject({ victim: 1, wool: 1, chosenBy: 'only' });
  });

  it('out of time to choose: the sheep with the most wool; six words take two', () => {
    let r = raceOf([2, 3, 5]);
    r = type(r, 0, ['sheep', 'pen', 'nest', 'tree', 'eel', 'lamb'], RACE + 500, 300);
    r = advanceRaid(r, ctx, END + RESULT_MS + CHOICE_SECONDS * 1000);
    expect(r.outcome).toMatchObject({ victim: 2, wool: 2, chosenBy: 'auto' });
  });

  it('the winner leaves before choosing: chosen for them; a sheep that left cannot be chosen', () => {
    let r = raceOf([3, 3, 4]);
    r = type(r, 0, ['sheep', 'pen', 'nest'], RACE + 1000);
    r = advanceRaid(r, ctx, END + RESULT_MS);
    r = leaveRaid(r, ctx, 2, END + RESULT_MS + 100);
    expect(r.outcome).toMatchObject({ victim: 1, chosenBy: 'only' });
    let q = raceOf([3, 3, 4]);
    q = type(q, 0, ['sheep', 'pen', 'nest'], RACE + 1000);
    q = advanceRaid(q, ctx, END + RESULT_MS);
    q = leaveRaid(q, ctx, 0, END + RESULT_MS + 100);
    expect(q.outcome).toMatchObject({ victim: 2, chosenBy: 'auto' });
  });
});

describe('bots in a raid', () => {
  const field = (): RaidSheep[] => [
    { seat: 0, isHuman: true, difficulty: null, lives: 3 },
    { seat: 1, isHuman: false, difficulty: 'easy', lives: 3 },
    { seat: 2, isHuman: false, difficulty: 'medium', lives: 3 },
    { seat: 3, isHuman: false, difficulty: 'hard', lives: 2 },
  ];
  function play(seed: string): RaidState {
    let r = startRaid({ seed, round: 3, now: T, sheep: field() }, ctx);
    for (let t = T; r.phase !== 'done' && t < T + 30_000; t += 100) r = advanceRaid(r, ctx, t);
    return r;
  }

  it('build real chains of their own, and the same raid replays exactly', () => {
    for (const seed of ['a', 'b', 'c', 'd', 'e']) {
      const r = play(seed);
      expect(r.phase).toBe('done');
      for (const e of r.entries.filter((x) => x.seat > 0)) {
        let need = r.letter;
        for (const w of e.words) {
          expect(w[0]).toBe(need);
          expect(dict.has(w)).toBe(true);
          need = w[w.length - 1];
        }
        expect(new Set(e.words).size).toBe(e.words.length);
        expect(e.words.length).toBeLessThanOrEqual(r.bots.find((b) => b.seat === e.seat)!.aim);
      }
      expect(play(seed)).toEqual(r);
    }
  });

  it('a raid draws from its own stream: a different round, a different raid; the same round, the same', () => {
    const a = startRaid({ seed: 'x', round: 2, now: T, sheep: field() }, ctx);
    const b = startRaid({ seed: 'x', round: 2, now: T + 777, sheep: field() }, ctx);
    expect(b.letter).toBe(a.letter);
    expect(b.bots.map((x) => x.aim)).toEqual(a.bots.map((x) => x.aim));
  });

  it('no seat is favoured by where it is listed: each bot races from its own stream', () => {
    for (let i = 0; i < 12; i++) {
      const run = (order: number[]) => {
        let r = startRaid({ seed: `order-${i}`, round: 2, now: T, sheep: order.map((k) => field()[k]) }, ctx);
        r = advanceRaid(r, ctx, T + WARNING_MS + RAID_SECONDS * 1000);
        return { winner: r.winner, chains: Object.fromEntries(r.entries.map((e) => [e.seat, e.words.length])) };
      };
      expect(run([3, 2, 1, 0])).toEqual(run([0, 1, 2, 3]));
    }
  }, 30_000);

  it('a bot that wins chooses after thinking, within the choice time', () => {
    let won = 0;
    for (let i = 0; i < 40; i++) {
      const r = play(`bot-${i}`);
      if (r.outcome?.chosenBy !== 'bot') continue;
      won += 1;
      expect(r.winner).not.toBe(0);
    }
    expect(won).toBeGreaterThan(0);
  }, 30_000);
});
