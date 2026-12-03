import { readFileSync } from 'node:fs';
import { Pool } from 'pg';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { MemoryDreamScoreStore, PostgresDreamScoreStore } from './store';
import type { DreamRun, DreamScoreStore } from './store';

const run = (sheep: number, longest = 5, lang: 'en' | 'fr' = 'en'): DreamRun => ({ sheep, longest, asleep: sheep >= 30, lang });
const all = { from: null, to: null };

/** The same behaviour for the memory store and the real database. */
function behaves(make: () => Promise<DreamScoreStore>) {
  it('has nothing before a first run', async () => {
    const s = await make();
    expect(await s.get('u1', '2026-12-03')).toBeNull();
    expect(await s.top(all, 10)).toEqual([]);
    expect(await s.best('u1', all)).toBeNull();
    expect(await s.above(all, { sheep: 0, longest: 0 })).toBe(0);
  });
  it('counts every try, keeps the best run, and stops at the limit', async () => {
    const s = await make();
    expect(await s.record('u1', '2026-12-03', run(7, 6), 3, 100)).toMatchObject({ sheep: 7, longest: 6, tries: 1, updatedAt: 100 });
    expect(await s.record('u1', '2026-12-03', run(3, 9), 3, 200)).toMatchObject({ sheep: 7, longest: 6, tries: 2, updatedAt: 100 });
    expect(await s.record('u1', '2026-12-03', run(7, 8, 'fr'), 3, 300)).toMatchObject({ sheep: 7, longest: 8, tries: 3, lang: 'fr', updatedAt: 300 });
    expect(await s.record('u1', '2026-12-03', run(40), 3, 400)).toBeNull();
    expect(await s.get('u1', '2026-12-03')).toMatchObject({ sheep: 7, longest: 8, tries: 3, asleep: false });
    // Another night is a fresh one.
    expect(await s.record('u1', '2026-12-04', run(2), 3, 500)).toMatchObject({ sheep: 2, tries: 1 });
  });
  it('lists each player once, by their best in the range, best first', async () => {
    const s = await make();
    await s.record('ann', '2026-11-30', run(50, 7), 3, 1);
    await s.record('ann', '2026-12-03', run(12, 7), 3, 2);
    await s.record('bo', '2026-12-03', run(20, 4), 3, 3);
    await s.record('cy', '2026-12-02', run(20, 9), 3, 4);
    await s.record('dee', '2026-12-03', run(20, 4), 3, 5); // ties bo, but later
    await s.record('zero', '2026-12-03', run(0, 0), 3, 6); // no sheep: on no board
    const ids = (rows: { userId: string }[]) => rows.map((r) => r.userId);
    expect(ids(await s.top({ from: '2026-12-03', to: '2026-12-03' }, 10))).toEqual(['bo', 'dee', 'ann']);
    expect(ids(await s.top({ from: '2026-12-01', to: '2026-12-31' }, 10))).toEqual(['cy', 'bo', 'dee', 'ann']);
    expect(ids(await s.top(all, 10))).toEqual(['ann', 'cy', 'bo', 'dee']);
    expect(ids(await s.top(all, 2))).toEqual(['ann', 'cy']);
    expect(await s.best('ann', { from: '2026-12-01', to: '2026-12-31' })).toMatchObject({ sheep: 12, night: '2026-12-03' });
    expect(await s.best('ann', all)).toMatchObject({ sheep: 50, night: '2026-11-30' });
    expect(await s.best('zero', all)).toBeNull();
    expect(await s.above({ from: '2026-12-03', to: '2026-12-03' }, { sheep: 12, longest: 7 })).toBe(2);
    expect(await s.above(all, { sheep: 20, longest: 4 })).toBe(2);
  });
  it('forgets a player', async () => {
    const s = await make();
    await s.record('u1', '2026-12-03', run(5), 3, 1);
    await s.record('u2', '2026-12-03', run(6), 3, 1);
    await s.erase('u1');
    expect(await s.get('u1', '2026-12-03')).toBeNull();
    expect((await s.top(all, 10)).map((r) => r.userId)).toEqual(['u2']);
  });
}

describe('MemoryDreamScoreStore', () => {
  behaves(async () => new MemoryDreamScoreStore());
});

const url = process.env.TEST_DATABASE_URL;
describe.skipIf(!url)('PostgresDreamScoreStore against a real Postgres (set TEST_DATABASE_URL)', () => {
  const pool = new Pool({ connectionString: url, options: '-c search_path=test_dream' });
  const admin = new Pool({ connectionString: url });
  const migration = readFileSync('db/migrations/109_dream_scores.sql', 'utf8');
  afterAll(async () => {
    await pool.end();
    await admin.end();
  });
  beforeEach(async () => {
    await admin.query('drop schema if exists test_dream cascade');
    await admin.query('create schema test_dream');
    await pool.query(migration);
  });
  it('the migration can be run twice and turns on row-level security', async () => {
    await expect(pool.query(migration)).resolves.toBeDefined();
    const { rows } = await pool.query("select relrowsecurity from pg_class where relname = 'dream_scores' and relnamespace = 'test_dream'::regnamespace");
    expect(rows[0]?.relrowsecurity).toBe(true);
  });
  it('refuses a night that is not a date', async () => {
    await expect(new PostgresDreamScoreStore(pool).record('u1', 'tonight', run(1), 3, 1)).rejects.toThrow();
  });
  it('two runs sent at once take one try each and keep the better', async () => {
    const s = new PostgresDreamScoreStore(pool);
    await s.record('u1', '2026-12-03', run(1), 3, 1);
    const both = await Promise.all([s.record('u1', '2026-12-03', run(9), 3, 2), s.record('u1', '2026-12-03', run(4), 3, 3), s.record('u1', '2026-12-03', run(8), 3, 4)]);
    expect(both.filter((r) => r === null)).toHaveLength(1);
    expect(await s.get('u1', '2026-12-03')).toMatchObject({ tries: 3 });
  });
  behaves(async () => new PostgresDreamScoreStore(pool));
});
