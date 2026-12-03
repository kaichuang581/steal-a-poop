import { describe, expect, it } from 'vitest';
import { RoomManager } from './rooms';
import { MIN_TABLE, QUEUE_FULL_WAIT_MS } from './types';
import { ctx } from '../src/engine/__tests__/helpers';
import { RAID_DEFAULT } from '../src/engine/raid/raidConfig';

// Wolf raids in server-run rooms (Kai, 2026-12-03: "turn raids on for online rooms too"). Ranked stays without them.
function queueGame() {
  let t = 1_000_000, seed = 11;
  const m = new RoomManager({ ctx, now: () => t, randomInt: (n) => ((seed = (seed * 48271) % 2147483647), seed % n) });
  const made = m.quickJoin('a', 'Ana');
  if (!made.ok) throw new Error('quick join failed');
  let ms = 0;
  const at = (step: number) => { ms += step; t = 1_000_000 + ms; m.tick(); };
  const view = () => m.view(made.code)!;
  while (view().botNames.length < MIN_TABLE - 1) at(100);
  at(QUEUE_FULL_WAIT_MS);
  return { m, at, view };
}

describe('wolf raids in rooms', () => {
  it('a casual room game deals raids at the default setting', () => {
    const { view } = queueGame();
    expect(view().phase).toBe('playing');
    expect(view().game!.settings.raids).toBe(RAID_DEFAULT);
  });

  it('the game reaches a raid, and a raid word and a choice go through the room', () => {
    const { m, at, view } = queueGame();
    for (let i = 0; i < 20_000 && view().game!.phase !== 'raid' && view().game!.phase !== 'gameOver'; i++) at(100);
    const game = view().game!;
    expect(game.phase).toBe('raid');
    const raid = game.raid!;
    for (let i = 0; i < 200 && view().game!.raid?.phase !== 'race'; i++) at(50);
    expect(view().game!.raid?.phase).toBe('race');
    const r = m.act('a', { type: 'raidWord', word: `${raid.letter}zzzz` });
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.result.accepted).toBe(false);
    const choose = m.act('a', { type: 'raidChoose', target: 1 });
    expect(choose.ok).toBe(true);
  });
});
