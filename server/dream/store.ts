import type { Pool } from 'pg';

/** One checked Counting Sheep run: sheep counted, letters in the longest word, whether the farmer was out cold. */
export interface DreamRun { sheep: number; longest: number; asleep: boolean; lang: 'en' | 'fr' }
/** A player's night: the best run of it, and how many runs (tries) it has had. */
export interface DreamRow extends DreamRun { tries: number; updatedAt: number }
/** A player's best run over some nights, for a board. */
export interface DreamBest { userId: string; sheep: number; longest: number; night: string; updatedAt: number }
/** Nights from `from` to `to`, both included (YYYY-MM-DD); null at either end is open. */
export interface NightRange { from: string | null; to: string | null }

/** Whether run `a` beats run `b`: more sheep, then the longer word. A tie keeps the run that came first. */
export const beats = (a: { sheep: number; longest: number }, b: { sheep: number; longest: number }): boolean =>
  a.sheep > b.sheep || (a.sheep === b.sheep && a.longest > b.longest);

/**
 * Where Counting Sheep scores live. `record` is the only write, and it is one step: the try is counted and the run kept
 * if it is the night's best, unless the night has had `maxTries` already (then nothing changes and it answers null).
 */
export interface DreamScoreStore {
  get(userId: string, night: string): Promise<DreamRow | null>;
  record(userId: string, night: string, run: DreamRun, maxTries: number, at: number): Promise<DreamRow | null>;
  /** Each player's best run with any sheep in the range, best first (ties: who got there first, then by id). */
  top(range: NightRange, limit: number): Promise<DreamBest[]>;
  /** One player's best run with any sheep in the range, or null. */
  best(userId: string, range: NightRange): Promise<DreamBest | null>;
  /** How many players' best runs in the range beat this one. */
  above(range: NightRange, run: { sheep: number; longest: number }): Promise<number>;
  erase(userId: string): Promise<void>;
}

const inRange = (night: string, r: NightRange) => (r.from === null || night >= r.from) && (r.to === null || night <= r.to);
const order = (a: DreamBest, b: DreamBest) => b.sheep - a.sheep || b.longest - a.longest || a.updatedAt - b.updatedAt || (a.userId < b.userId ? -1 : a.userId > b.userId ? 1 : 0);

export class MemoryDreamScoreStore implements DreamScoreStore {
  /** By `${userId}\n${night}`. */
  readonly rows = new Map<string, { userId: string; night: string; row: DreamRow }>();
  async get(userId: string, night: string) {
    const r = this.rows.get(`${userId}\n${night}`);
    return r ? { ...r.row } : null;
  }
  async record(userId: string, night: string, run: DreamRun, maxTries: number, at: number) {
    const key = `${userId}\n${night}`;
    const was = this.rows.get(key)?.row;
    if (was && was.tries >= maxTries) return null;
    const row: DreamRow = !was ? { ...run, tries: 1, updatedAt: at } : beats(run, was) ? { ...run, tries: was.tries + 1, updatedAt: at } : { ...was, tries: was.tries + 1 };
    this.rows.set(key, { userId, night, row });
    return { ...row };
  }
  private bests(range: NightRange): DreamBest[] {
    const by = new Map<string, DreamBest>();
    for (const { userId, night, row } of this.rows.values()) {
      if (row.sheep <= 0 || !inRange(night, range)) continue;
      const b: DreamBest = { userId, sheep: row.sheep, longest: row.longest, night, updatedAt: row.updatedAt };
      const was = by.get(userId);
      if (!was || order(b, was) < 0) by.set(userId, b);
    }
    return [...by.values()].sort(order);
  }
  async top(range: NightRange, limit: number) {
    return this.bests(range).slice(0, limit);
  }
  async best(userId: string, range: NightRange) {
    return this.bests(range).find((b) => b.userId === userId) ?? null;
  }
  async above(range: NightRange, run: { sheep: number; longest: number }) {
    return this.bests(range).filter((b) => beats(b, run)).length;
  }
  async erase(userId: string) {
    for (const [k, v] of this.rows) if (v.userId === userId) this.rows.delete(k);
  }
}

const readRow = (r: Record<string, unknown>): DreamRow => ({
  sheep: Number(r.sheep), longest: Number(r.longest), asleep: r.asleep === true, lang: r.lang === 'fr' ? 'fr' : 'en', tries: Number(r.tries), updatedAt: Number(r.updated_at),
});
const readBest = (r: Record<string, unknown>): DreamBest => ({
  userId: String(r.user_id), sheep: Number(r.sheep), longest: Number(r.longest), night: String(r.night), updatedAt: Number(r.updated_at),
});

/** Each player's best run with any sheep in the nights $1 to $2 (either may be null). */
const BESTS = `select distinct on (user_id) user_id, sheep, longest, night, updated_at from dream_scores
  where sheep > 0 and ($1::text is null or night >= $1::text) and ($2::text is null or night <= $2::text)
  order by user_id, sheep desc, longest desc, updated_at, night`;

export class PostgresDreamScoreStore implements DreamScoreStore {
  constructor(private pool: Pick<Pool, 'query'>) {}
  async get(userId: string, night: string) {
    const { rows } = await this.pool.query('select sheep, longest, asleep, tries, lang, updated_at from dream_scores where user_id = $1 and night = $2', [userId, night]);
    return rows[0] ? readRow(rows[0]) : null;
  }
  async record(userId: string, night: string, run: DreamRun, maxTries: number, at: number) {
    // One statement, so two runs sent at once cannot both take the last try or overwrite each other's best.
    const { rows } = await this.pool.query(
      `insert into dream_scores as d (user_id, night, sheep, longest, asleep, tries, lang, updated_at) values ($1, $2, $3, $4, $5, 1, $6, $7)
       on conflict (user_id, night) do update set
         tries = d.tries + 1,
         sheep = case when ${BETTER} then excluded.sheep else d.sheep end,
         longest = case when ${BETTER} then excluded.longest else d.longest end,
         asleep = case when ${BETTER} then excluded.asleep else d.asleep end,
         lang = case when ${BETTER} then excluded.lang else d.lang end,
         updated_at = case when ${BETTER} then excluded.updated_at else d.updated_at end
       where d.tries < $8
       returning sheep, longest, asleep, tries, lang, updated_at`,
      [userId, night, run.sheep, run.longest, run.asleep, run.lang, at, maxTries],
    );
    return rows[0] ? readRow(rows[0]) : null;
  }
  async top(range: NightRange, limit: number) {
    const { rows } = await this.pool.query(`select * from (${BESTS}) b order by sheep desc, longest desc, updated_at, user_id limit $3`, [range.from, range.to, limit]);
    return rows.map(readBest);
  }
  async best(userId: string, range: NightRange) {
    const { rows } = await this.pool.query(
      `select user_id, sheep, longest, night, updated_at from dream_scores
       where user_id = $3 and sheep > 0 and ($1::text is null or night >= $1::text) and ($2::text is null or night <= $2::text)
       order by sheep desc, longest desc, updated_at, night limit 1`,
      [range.from, range.to, userId],
    );
    return rows[0] ? readBest(rows[0]) : null;
  }
  async above(range: NightRange, run: { sheep: number; longest: number }) {
    const { rows } = await this.pool.query(`select count(*) as n from (${BESTS}) b where sheep > $3 or (sheep = $3 and longest > $4)`, [range.from, range.to, run.sheep, run.longest]);
    return Number(rows[0]?.n ?? 0);
  }
  async erase(userId: string) {
    await this.pool.query('delete from dream_scores where user_id = $1', [userId]);
  }
}

/** The new run beats the night's best so far (the same rule as `beats`). */
const BETTER = '(excluded.sheep > d.sheep or (excluded.sheep = d.sheep and excluded.longest > d.longest))';
