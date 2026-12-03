import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { dreamSeed, fenceAt, setDreamLanguage } from '../../src/dream/dream';
import { createDictionary } from '../../src/engine';
import type { Dictionary } from '../../src/engine/dictionary';
import type { RouteRequest } from '../contracts';
import { createDreamRoutes } from '../routes/dream';
import { DreamScoreService, MAX_SHEEP, isNight, rangeOf, verifyRun } from './service';
import { MemoryDreamScoreStore } from './store';

// Counting Sheep's boards (Brian, 2026-12-03): a score is the words that made it, checked against the night's fences.
const dicts = {
  en: createDictionary(readFileSync('public/words.txt', 'utf8').split('\n')),
  fr: createDictionary(readFileSync('public/words-fr.txt', 'utf8').split('\n')),
};
const NOW = Date.UTC(2026, 11, 3, 12);
const NIGHT = '2026-12-03';

/** Words that clear the first `n` fences of a night, as a player would type them. */
function wordsFor(night: string, n: number, lang: 'en' | 'fr' = 'en', dict: Dictionary = dicts[lang]): string[] {
  setDreamLanguage(lang);
  const seed = dreamSeed(night), used = new Set<string>(), out: string[] = [];
  for (let i = 0; i < n; i++) {
    const start = fenceAt(seed, i).letters.join('');
    const w = dict.startingWith(start[0]).find((x) => x.startsWith(start) && x.length >= 3 && x.length <= 9 && !used.has(x));
    if (!w) throw new Error(`no word for ${start}`);
    used.add(w);
    out.push(w);
  }
  setDreamLanguage('en');
  return out;
}

describe('checking a run against its night', () => {
  it('takes words that clear each fence in order, and works out the count, the longest word and the farmer asleep', () => {
    const words = wordsFor(NIGHT, 12);
    expect(verifyRun(dicts, 'en', NIGHT, words)).toEqual({ sheep: 12, longest: Math.max(...words.map((w) => w.length)), asleep: false, lang: 'en' });
    expect(verifyRun(dicts, 'en', NIGHT, wordsFor(NIGHT, 31))).toMatchObject({ sheep: 31, asleep: true });
    expect(verifyRun(dicts, 'en', NIGHT, [])).toEqual({ sheep: 0, longest: 0, asleep: false, lang: 'en' });
  });
  it('refuses a word out of order, a word used twice, a made-up word, and anything that is not a list of words', () => {
    const words = wordsFor(NIGHT, 6);
    expect(verifyRun(dicts, 'en', NIGHT, [words[1], words[0], ...words.slice(2)])).toBeNull();
    expect(verifyRun(dicts, 'en', NIGHT, [...words, words[0]])).toBeNull();
    expect(verifyRun(dicts, 'en', NIGHT, [...words.slice(0, 5), `${fenceAt(dreamSeed(NIGHT), 5).letters.join('')}qqxz`])).toBeNull();
    expect(verifyRun(dicts, 'en', NIGHT, words.map((w) => w.toUpperCase()))).toBeNull();
    expect(verifyRun(dicts, 'en', NIGHT, 'sheep')).toBeNull();
    expect(verifyRun(dicts, 'en', NIGHT, [1, 2, 3])).toBeNull();
    expect(verifyRun(dicts, 'en', NIGHT, Array(MAX_SHEEP + 1).fill('sheep'))).toBeNull();
    // Another night's words do not fit this night's fences.
    expect(verifyRun(dicts, 'en', NIGHT, wordsFor('2026-12-04', 6))).toBeNull();
  });
  it('checks a French night against the French fences and words, and goes back to English after', () => {
    const fr = wordsFor(NIGHT, 8, 'fr');
    expect(verifyRun(dicts, 'fr', NIGHT, fr)).toMatchObject({ sheep: 8, lang: 'fr' });
    expect(verifyRun(dicts, 'en', NIGHT, fr)).toBeNull();
    expect(verifyRun(dicts, 'en', NIGHT, wordsFor(NIGHT, 8))).toMatchObject({ sheep: 8 });
  });
  it('knows a real date, and the nights each board covers', () => {
    expect(isNight('2026-12-03')).toBe(true);
    expect(isNight('2026-02-30')).toBe(false);
    expect(isNight('2026-12-3')).toBe(false);
    expect(isNight(20261203)).toBe(false);
    expect(rangeOf('day', NIGHT)).toEqual({ from: NIGHT, to: NIGHT });
    expect(rangeOf('month', NIGHT)).toEqual({ from: '2026-12-01', to: '2026-12-31' });
    expect(rangeOf('all', NIGHT)).toEqual({ from: null, to: null });
  });
});

const named = async (id: string) => (id.startsWith('hidden') ? null : `Name of ${id}`);
const boot = (now = () => NOW) => new DreamScoreService(new MemoryDreamScoreStore(), dicts, now, named);

describe('the Counting Sheep service', () => {
  it('takes a run only for a night someone could be dreaming now', async () => {
    const s = boot();
    expect(await s.submit('u1', '2026-12-01', 'en', wordsFor('2026-12-01', 3))).toEqual({ ok: false, reason: 'wrong_night' });
    expect(await s.submit('u1', '2026-12-05', 'en', [])).toEqual({ ok: false, reason: 'wrong_night' });
    expect(await s.submit('u1', 'tonight', 'en', [])).toEqual({ ok: false, reason: 'wrong_night' });
    expect(await s.submit('u1', '2026-12-02', 'en', wordsFor('2026-12-02', 3))).toMatchObject({ ok: true });
    expect(await s.submit('u1', '2026-12-04', 'en', wordsFor('2026-12-04', 3))).toMatchObject({ ok: true });
    expect(await s.submit('u1', NIGHT, 'de', [])).toEqual({ ok: false, reason: 'bad_run' });
    expect(await s.submit('u1', NIGHT, 'en', ['zzzz'])).toEqual({ ok: false, reason: 'bad_run' });
  });
  it('gives a night three tries and keeps the best of them', async () => {
    const s = boot();
    expect(await s.submit('u1', NIGHT, 'en', wordsFor(NIGHT, 9))).toMatchObject({ ok: true, tries: 1, best: { sheep: 9 } });
    expect(await s.submit('u1', NIGHT, 'en', wordsFor(NIGHT, 4))).toMatchObject({ ok: true, tries: 2, best: { sheep: 9 } });
    expect(await s.submit('u1', NIGHT, 'en', wordsFor(NIGHT, 14))).toMatchObject({ ok: true, tries: 3, best: { sheep: 14 } });
    expect(await s.submit('u1', NIGHT, 'en', wordsFor(NIGHT, 20))).toEqual({ ok: false, reason: 'no_tries' });
    // A refused run does not use a try.
    expect(await s.submit('u2', NIGHT, 'en', ['zzzz'])).toMatchObject({ ok: false });
    expect(await s.submit('u2', NIGHT, 'en', wordsFor(NIGHT, 1))).toMatchObject({ ok: true, tries: 1 });
  });
  it('lists the night, the month and all time, names only who may be named, and says where the asker stands', async () => {
    let now = Date.UTC(2026, 10, 30, 12);
    const s = boot(() => now);
    await s.submit('ann', '2026-11-30', 'en', wordsFor('2026-11-30', 25));
    now = NOW;
    await s.submit('ann', NIGHT, 'en', wordsFor(NIGHT, 3));
    await s.submit('bo', NIGHT, 'en', wordsFor(NIGHT, 8));
    await s.submit('cy', '2026-12-02', 'en', wordsFor('2026-12-02', 10));
    await s.submit('hidden-dee', NIGHT, 'en', wordsFor(NIGHT, 40));
    const names = (b: { top: { name: string; sheep: number }[] }) => b.top.map((r) => `${r.name}:${r.sheep}`);
    expect(names(await s.board('', 'day', NIGHT))).toEqual(['Name of bo:8', 'Name of ann:3']);
    expect(names(await s.board('', 'month', NIGHT))).toEqual(['Name of cy:10', 'Name of bo:8', 'Name of ann:3']);
    expect(names(await s.board('', 'all', NIGHT))).toEqual(['Name of ann:25', 'Name of cy:10', 'Name of bo:8']);
    const mine = await s.board('ann', 'day', NIGHT);
    expect(mine.you).toEqual({ place: 3, sheep: 3, longest: expect.any(Number) });
    expect(mine.top.find((r) => r.you)?.name).toBe('Name of ann');
    expect((await s.board('', 'day', NIGHT)).you).toBeNull();
    expect((await s.board('nobody', 'all', NIGHT)).you).toBeNull();
    expect(JSON.stringify(await s.board('ann', 'all', NIGHT))).not.toMatch(/userId|"ann"|hidden/);
  });
  it('shows a new best at once, and forgets an erased player', async () => {
    const s = boot();
    await s.submit('bo', NIGHT, 'en', wordsFor(NIGHT, 2));
    expect((await s.board('', 'day', NIGHT)).top.map((r) => r.sheep)).toEqual([2]);
    await s.submit('bo', NIGHT, 'en', wordsFor(NIGHT, 6));
    expect((await s.board('', 'day', NIGHT)).top.map((r) => r.sheep)).toEqual([6]);
    await s.erase('bo');
    expect((await s.board('', 'day', NIGHT)).top).toEqual([]);
  });
});

describe('the Counting Sheep routes', () => {
  const anyone = (query: Record<string, string> = {}, ip = '203.0.113.9'): RouteRequest => ({ params: {}, query, body: null, user: null, session: null, ip });
  const player = (userId: string, body: unknown = null, query: Record<string, string> = {}): RouteRequest => ({ params: {}, query, body, user: { userId } as never, session: null, ip: '203.0.113.9' });
  const routes = () => {
    const rs = createDreamRoutes({ dream: boot(), now: () => NOW });
    return (path: string) => rs.find((r) => r.path === path)!;
  };
  it('takes a signed-in player\'s run and refuses a bad one', async () => {
    const r = routes();
    expect(r('/api/dream/score').auth).toBe('user');
    expect((await r('/api/dream/score').handler(player('u1', { night: NIGHT, lang: 'en', words: wordsFor(NIGHT, 5) }))).json).toMatchObject({ tries: 1, best: { sheep: 5 } });
    expect((await r('/api/dream/score').handler(player('u1', { night: NIGHT, lang: 'en', words: ['nope'] }))).status).toBe(400);
    expect((await r('/api/dream/score').handler(player('u1', null))).status).toBe(400);
  });
  it('shows the boards to anyone, by period, and refuses a period it does not know', async () => {
    const r = routes();
    await r('/api/dream/score').handler(player('u1', { night: NIGHT, lang: 'en', words: wordsFor(NIGHT, 5) }));
    expect(r('/api/dream/board').auth).toBe('none');
    const day = await r('/api/dream/board').handler(anyone({ period: 'day', date: NIGHT }));
    expect((day.json as { top: unknown[] }).top).toHaveLength(1);
    // A date far from today falls back to the server's own night.
    const far = await r('/api/dream/board').handler(anyone({ period: 'day', date: '2020-01-01' }));
    expect(far.json).toMatchObject({ from: NIGHT, to: NIGHT });
    expect((await r('/api/dream/board').handler(anyone({ period: 'year' }))).status).toBe(400);
    const top = await r('/api/dream/top').handler(player('u1', null, { period: 'month', date: NIGHT }));
    expect(top.json).toMatchObject({ you: { place: 1, sheep: 5 }, from: '2026-12-01', to: '2026-12-31' });
  });
  it('is limited by address', async () => {
    const r = routes();
    let last = 200;
    for (let i = 0; i < 61; i++) last = (await r('/api/dream/board').handler(anyone())).status;
    expect(last).toBe(429);
    expect((await r('/api/dream/board').handler(anyone({}, '198.51.100.7'))).status).toBe(200);
  });
});
