import type { Route } from '../contracts';
import type { DreamScoreService } from '../dream/service';
import { isDreamPeriod, isNight } from '../dream/service';
import { RateLimiter } from '../ratelimit';
import { limitKey } from '../address';

const bad = (error: string, status = 400) => ({ status, json: { error } });
const utcDay = (ms: number) => new Date(ms).toISOString().slice(0, 10);

/**
 * Counting Sheep's leaderboards. A signed-in player's browser sends each finished run of tonight's dream (a guest is
 * refused, as on every board); anyone may read the boards, with nobody's own place; signed in, the same boards say
 * where you stand. `period` is day, month or all; `date` is the asker's own night (their local date), which the
 * server takes only within a day of its own.
 */
export function createDreamRoutes(deps: { dream: DreamScoreService; now?: () => number }): Route[] {
  const now = deps.now ?? Date.now;
  const sends = new RateLimiter(10, 60_000);
  const read = new RateLimiter(60, 60_000);
  const byIp = new RateLimiter(60, 60_000);
  const limited = bad('rate_limited', 429);
  // The board asked for: a period, and a night the server would take a run for (else its own UTC date).
  const which = (q: Record<string, string>) => {
    const period = q.period ?? 'day';
    if (!isDreamPeriod(period)) return null;
    const night = q.date && isNight(q.date) && deps.dream.isCurrent(q.date) ? q.date : utcDay(now());
    return { period, night };
  };
  return [
    {
      method: 'POST', path: '/api/dream/score', auth: 'user',
      handler: async (req) => {
        if (!sends.allow(req.user!.userId, now())) return limited;
        const b = req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};
        const r = await deps.dream.submit(req.user!.userId, b.night, b.lang, b.words);
        if (r.ok) return { status: 200, json: { tries: r.tries, best: r.best } };
        return bad(r.reason, r.reason === 'no_tries' ? 409 : 400);
      },
    },
    {
      // A board and your place on it. No account ids in it.
      method: 'GET', path: '/api/dream/top', auth: 'user',
      handler: async (req) => {
        if (!read.allow(req.user!.userId, now())) return limited;
        const w = which(req.query);
        return w ? { status: 200, json: await deps.dream.board(req.user!.userId, w.period, w.night) } : bad('bad_request');
      },
    },
    {
      // The same board for anyone: names and scores, nobody's own place. The list is the service's one-a-minute copy.
      method: 'GET', path: '/api/dream/board', auth: 'none',
      handler: async (req) => {
        if (!byIp.allow(limitKey(req.ip), now())) return limited;
        const w = which(req.query);
        return w ? { status: 200, json: await deps.dream.board('', w.period, w.night) } : bad('bad_request');
      },
    },
  ];
}
