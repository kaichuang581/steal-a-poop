import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { DREAM_TRIES, getDream, getDreamStreak, markDreamStarted, recordDream, triesLeft, triesUsed } from '../daily';

// Three tries a night at tonight's dream (Brian, 2026-12-03), and the record keeps the best run.
describe('tries at tonight\'s dream', () => {
  // A minimal in-memory localStorage for the node test environment.
  beforeEach(() => {
    const data = new Map<string, string>();
    (globalThis as { localStorage?: Storage }).localStorage = {
      getItem: (k: string) => data.get(k) ?? null,
      setItem: (k: string, v: string) => void data.set(k, v),
      removeItem: (k: string) => void data.delete(k),
      clear: () => data.clear(),
      key: () => null,
      get length() { return data.size; },
    } as Storage;
  });
  afterEach(() => { delete (globalThis as { localStorage?: Storage }).localStorage; });

  const night = '2026-12-03';
  const run = (count: number, extra: { asleep?: boolean; longest?: number } = {}) => {
    markDreamStarted(night);
    return recordDream({ date: night, status: 'done', count, ...extra });
  };

  it('gives three tries a night, and starting is what uses one', () => {
    expect(DREAM_TRIES).toBe(3);
    expect(triesLeft(night)).toBe(3);
    markDreamStarted(night);
    expect(triesLeft(night)).toBe(2);
    recordDream({ date: night, status: 'done', count: 4 });
    expect(triesLeft(night)).toBe(2);
    run(2);
    run(1);
    expect(triesLeft(night)).toBe(0);
    expect(triesUsed(getDream(night))).toBe(3);
  });

  it('keeps the best run of the night, whatever order the runs came in', () => {
    run(5, { longest: 6 });
    run(3, { longest: 9 });
    expect(getDream(night)).toMatchObject({ count: 5, longest: 6, status: 'done', tries: 2 });
    run(9, { asleep: true });
    expect(getDream(night)).toMatchObject({ count: 9, asleep: true, status: 'done', tries: 3 });
  });

  it('breaks a tie on sheep by the farmer asleep, then the longer word', () => {
    run(30, { longest: 5 });
    run(30, { longest: 8 });
    expect(getDream(night)?.longest).toBe(8);
    run(30, { longest: 12, asleep: false });
    expect(getDream(night)?.longest).toBe(12);
  });

  it('keeps the best run while a new try is under way', () => {
    run(7);
    markDreamStarted(night);
    expect(getDream(night)).toMatchObject({ count: 7, status: 'done', tries: 2 });
  });

  it('counts the night once in the streak, however many tries', () => {
    expect(run(3)).toBe(1);
    expect(run(8)).toBe(1);
    expect(run(2)).toBe(1);
    expect(getDreamStreak('2026-12-04')).toBe(1);
  });

  it('reads a record from before tries were counted as one try used', () => {
    localStorage.setItem('sap:dream', JSON.stringify({ date: night, status: 'done', count: 6 }));
    expect(triesUsed(getDream(night))).toBe(1);
    expect(triesLeft(night)).toBe(2);
    run(4);
    expect(getDream(night)).toMatchObject({ count: 6, tries: 2 });
  });

  it('a repair begun after tonight\'s dream leaves tonight\'s record alone', () => {
    run(11);
    markDreamStarted('2026-12-02');
    expect(getDream(night)).toMatchObject({ count: 11, tries: 1 });
  });

  it('starts each night afresh', () => {
    run(1); run(1); run(1);
    expect(triesLeft(night)).toBe(0);
    expect(triesLeft('2026-12-04')).toBe(3);
  });
});
