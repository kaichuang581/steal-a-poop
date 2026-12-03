import { check, DREAM_LENGTH, dreamSeed, fenceAt, setDreamLanguage } from '../../src/dream/dream';
import { DREAM_TRIES } from '../../src/dream/daily';
import type { Dictionary } from '../../src/engine/dictionary';
import type { DreamBest, DreamRun, DreamScoreStore, NightRange } from './store';

/**
 * The Counting Sheep leaderboards (Brian, 2026-12-03: "an extra section where people can see the highest counting sheep
 * score for day, month, and all time"). The dream is played in the browser, so the server cannot watch a run. What it
 * can do, and does: the browser sends the word it typed for each sheep, and the server checks every one against that
 * night's own fences (the same seeded rules, src/dream/dream.ts) and its dictionary. So a score on a board was made
 * with real words, each starting with its fence's letters and none used twice. What it cannot check is how fast they
 * were typed. A night takes at most DREAM_TRIES runs, as in the game, and keeps the best.
 */
export const DREAM_BOARD_SIZE = 100;
/** The most sheep a run may report: far past anything a person reaches (the speed tops out near fence 100). */
export const MAX_SHEEP = 500;
const BOARD_TTL_MS = 60_000;
const DAY_MS = 86_400_000;
const NIGHT = /^\d{4}-\d{2}-\d{2}$/;
const WORD = /^[a-z]{1,30}$/;

export type DreamPeriod = 'day' | 'month' | 'all';
export const isDreamPeriod = (v: unknown): v is DreamPeriod => v === 'day' || v === 'month' || v === 'all';

export interface DreamBoard {
  /** The best runs, best first. Names only: no account ids leave the server. */
  top: { place: number; name: string; sheep: number; longest: number; you: boolean }[];
  /** The asker's own best on this board and where it stands, or null without one. */
  you: { place: number; sheep: number; longest: number } | null;
  /** The nights the board covers, so the page can say which. */
  from: string | null;
  to: string | null;
}

export type Submitted = { ok: true; tries: number; best: { sheep: number; longest: number } }
  | { ok: false; reason: 'bad_run' | 'wrong_night' | 'no_tries' };

const utcDay = (ms: number) => new Date(ms).toISOString().slice(0, 10);
/** A real calendar date in YYYY-MM-DD, not just the shape. */
export function isNight(v: unknown): v is string {
  if (typeof v !== 'string' || !NIGHT.test(v)) return false;
  const t = Date.parse(`${v}T00:00:00Z`);
  return Number.isFinite(t) && utcDay(t) === v;
}

/**
 * Checks a run's words against the fences of that night's dream, in that language. Each word must clear its fence in
 * order (a real word of three letters or more, starting with the fence's letters, not used before that night), so the
 * count is the number of words. Null if any word does not.
 */
export function verifyRun(dicts: { en: Dictionary; fr: Dictionary }, lang: 'en' | 'fr', night: string, words: unknown): DreamRun | null {
  if (!Array.isArray(words) || words.length > MAX_SHEEP || !words.every((w) => typeof w === 'string' && WORD.test(w))) return null;
  // The fence words and starts are per language and module-wide; the server sets them for each check (it builds fences
  // nowhere else, and a check runs start to end without a pause, so nothing can change them under it).
  setDreamLanguage(lang);
  const seed = dreamSeed(night), used = new Set<string>();
  let longest = 0;
  for (let i = 0; i < words.length; i++) {
    const w = words[i] as string;
    if (!check(dicts[lang], fenceAt(seed, i), w, used).ok) return null;
    used.add(w);
    longest = Math.max(longest, w.length);
  }
  return { sheep: words.length, longest, asleep: !!DREAM_LENGTH && words.length >= DREAM_LENGTH.fences, lang };
}
/** The nights a board covers: one night, its calendar month, or every night. */
export function rangeOf(period: DreamPeriod, night: string): NightRange {
  if (period === 'all') return { from: null, to: null };
  if (period === 'day') return { from: night, to: night };
  return { from: `${night.slice(0, 7)}-01`, to: `${night.slice(0, 7)}-31` };
}

export class DreamScoreService {
  private boards = new Map<string, { at: number; rows: (DreamBest & { name: string })[] }>();

  constructor(
    private store: DreamScoreStore,
    private dicts: { en: Dictionary; fr: Dictionary },
    private now: () => number = Date.now,
    /** A player's public name, or null when they are not to be listed (hidden, deleted or banned), as on the other boards. */
    private nameOf: (userId: string) => Promise<string | null> = async () => null,
  ) {}

  /**
   * Whether `night` is a night someone could be dreaming now: the dream's date is the player's own local date, which is
   * the server's UTC date, the day before it or the day after it somewhere in the world.
   */
  isCurrent(night: string): boolean {
    if (!isNight(night)) return false;
    const today = Date.parse(`${utcDay(this.now())}T00:00:00Z`), at = Date.parse(`${night}T00:00:00Z`);
    return Math.abs(at - today) <= DAY_MS;
  }

  /** A finished run of tonight's dream: checked word by word, then counted as one of the night's tries. */
  async submit(userId: string, night: unknown, lang: unknown, words: unknown): Promise<Submitted> {
    if (typeof night !== 'string' || !this.isCurrent(night)) return { ok: false, reason: 'wrong_night' };
    if (lang !== 'en' && lang !== 'fr') return { ok: false, reason: 'bad_run' };
    const run = verifyRun(this.dicts, lang, night, words);
    if (!run) return { ok: false, reason: 'bad_run' };
    const at = this.now();
    const row = await this.store.record(userId, night, run, DREAM_TRIES, at);
    if (!row) return { ok: false, reason: 'no_tries' };
    // A new best for the night changes the boards: the next reading asks the store again.
    if (row.updatedAt === at && run.sheep > 0) this.boards.clear();
    return { ok: true, tries: row.tries, best: { sheep: row.sheep, longest: row.longest } };
  }

  /** A board: the best runs of one night, of that night's month, or of all time, and where the asker stands on it. */
  async board(userId: string, period: DreamPeriod, night: string): Promise<DreamBoard> {
    const range = rangeOf(period, night);
    const key = `${range.from}:${range.to}`, at = this.now();
    let hit = this.boards.get(key);
    if (!hit || at - hit.at > BOARD_TTL_MS) {
      // A few spare rows, so players who may not be named do not leave the board short.
      const raw = await this.store.top(range, DREAM_BOARD_SIZE + 20);
      const named = await Promise.all(raw.map(async (r) => ({ ...r, name: await this.nameOf(r.userId) })));
      hit = { at, rows: named.filter((r): r is typeof r & { name: string } => r.name !== null).slice(0, DREAM_BOARD_SIZE) };
      if (this.boards.size > 64) this.boards.clear(); // made-up dates must not grow the cache
      this.boards.set(key, hit);
    }
    const mine = userId ? await this.store.best(userId, range) : null;
    const you = mine ? { place: (await this.store.above(range, mine)) + 1, sheep: mine.sheep, longest: mine.longest } : null;
    return {
      top: hit.rows.map((r, i) => ({ place: i + 1, name: r.name, sheep: r.sheep, longest: r.longest, you: !!userId && r.userId === userId })),
      you, from: range.from, to: range.to,
    };
  }

  async erase(userId: string): Promise<void> {
    this.boards.clear();
    await this.store.erase(userId);
  }
}
