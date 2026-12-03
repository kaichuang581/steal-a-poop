import { api } from '../../auth/authStore';
import { getLang } from '../../lib/lang';
import { apiToken } from '../ranked/rankedStore';

let sent = 0;
/** How many runs have reached the server this visit: the leaderboards ask again after one, not show a copy from before. */
export const dreamRunsSent = (): number => sent;

/**
 * Sends a finished run of tonight's dream to the Counting Sheep boards (Brian, 2026-12-03): the word typed for each
 * sheep, in order, which the server checks against the night's own fences (server/dream/service.ts). Signed-in players
 * only, as the boards list no guests; quiet with no game server or nobody signed in. Never practice, and never last
 * night's dream played today.
 */
export async function sendDreamRun(night: string, words: readonly (string | undefined)[]): Promise<void> {
  if (words.some((w) => typeof w !== 'string')) return;
  const token = await apiToken().catch(() => null);
  if (!token) return;
  try {
    await api('POST', '/api/dream/score', token, { night, lang: getLang(), words });
    sent++;
  } catch {
    // A server from before the boards, the night's tries already used there, or no connection: the run still counts here.
  }
}
