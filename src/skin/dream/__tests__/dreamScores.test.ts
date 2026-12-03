import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';

// Counting Sheep's boards (Brian, 2026-12-03): a finished run of tonight's dream goes to the server as the word typed for
// each sheep, signed in only, and never for practice or last night's dream.
const api = vi.fn();
const apiToken = vi.fn();
vi.mock('../../../auth/authStore', () => ({ api: (...a: unknown[]) => api(...a) }));
vi.mock('../../ranked/rankedStore', () => ({ apiToken: () => apiToken() }));
const { dreamRunsSent, sendDreamRun } = await import('../dreamScores');

describe('sending a run to the Counting Sheep boards', () => {
  beforeEach(() => { api.mockReset(); apiToken.mockReset(); });

  it('sends the night, the language and the words, and counts it as sent', async () => {
    apiToken.mockResolvedValue('dev:Ann#1');
    api.mockResolvedValue({ tries: 1 });
    const before = dreamRunsSent();
    await sendDreamRun('2026-12-03', ['sun', 'grass', 'stream']);
    expect(api).toHaveBeenCalledWith('POST', '/api/dream/score', 'dev:Ann#1', { night: '2026-12-03', lang: 'en', words: ['sun', 'grass', 'stream'] });
    expect(dreamRunsSent()).toBe(before + 1);
  });

  it('sends nothing with nobody signed in, or with a sheep whose word is missing', async () => {
    apiToken.mockResolvedValue(null);
    await sendDreamRun('2026-12-03', ['sun']);
    apiToken.mockResolvedValue('dev:Ann#1');
    await sendDreamRun('2026-12-03', ['sun', undefined, 'stream']);
    expect(api).not.toHaveBeenCalled();
  });

  it('stays quiet when the server refuses or cannot be reached', async () => {
    apiToken.mockResolvedValue('dev:Ann#1');
    api.mockRejectedValue(new Error('no_tries'));
    const before = dreamRunsSent();
    await expect(sendDreamRun('2026-12-03', ['sun'])).resolves.toBeUndefined();
    expect(dreamRunsSent()).toBe(before);
  });

  it('the dream sends a run of tonight\'s dream only: not practice, not last night\'s', () => {
    const screen = readFileSync('src/skin/dream/DreamScreen.tsx', 'utf8');
    const sends = screen.match(/^.*sendDreamRun\(.*$/gm) ?? [];
    expect(sends.filter((l) => !l.includes('import'))).toHaveLength(2);
    for (const line of sends.filter((l) => !l.includes('import'))) expect(line).toMatch(/if \(!repair\) void sendDreamRun\(night, /);
    // Both places are inside the branches practice never reaches.
    expect(screen).toMatch(/if \(practice\) recordPracticeBest\(L\.count\);\n\s*else \{\n\s*setStreak\(recordDream/);
    expect(screen).toMatch(/&& !practice\) \{\n\s*recordDream\(recordOf\(live\.current/);
  });
});
