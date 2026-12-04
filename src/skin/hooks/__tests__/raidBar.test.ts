import { describe, expect, it } from 'vitest';
import type { GameState } from '../../../engine/types';
import { barEmptiesOn, barTakesKeys, raidBarStage } from '../raidBar';

// Brian, 2026-12-04 (docs/raid/look/07, section 2): letters typed in a raid stayed in the normal round's bar and could
// not be deleted. After any raid the bar is empty and takes keys.
const at = (phase: GameState['phase'], raid?: string) => ({ phase, raid: raid ? ({ phase: raid } as GameState['raid']) : null });

describe('the word bar through a raid', () => {
  it('names the stage of every phase', () => {
    expect(raidBarStage(at('playing'))).toBe('table');
    expect(raidBarStage(at('intro'))).toBe('table');
    for (const p of ['warning', 'race']) expect(raidBarStage(at('raid', p))).toBe('race');
    for (const p of ['result', 'choose', 'steal', 'done']) expect(raidBarStage(at('raid', p))).toBe('after');
  });
  it('empties going into the raid, at the race end, and back at the table; keeps a word typed ahead into the race', () => {
    const path = [at('playing'), at('raid', 'warning'), at('raid', 'race'), at('raid', 'result'), at('raid', 'choose'), at('raid', 'steal'), at('playing')].map(raidBarStage);
    const empties = path.slice(1).map((s, i) => barEmptiesOn(path[i], s));
    expect(empties).toEqual([true, false, true, false, false, true]);
    // Every way out of a race (time up into the result; a raid called off; the game over) empties it.
    for (const to of [at('raid', 'result'), at('raid', 'done'), at('playing'), at('gameOver')]) expect(barEmptiesOn('race', raidBarStage(to))).toBe(true);
  });
  it('takes keys at the table and in the race, never while hidden after it', () => {
    expect(barTakesKeys('table')).toBe(true);
    expect(barTakesKeys('race')).toBe(true);
    expect(barTakesKeys('after')).toBe(false);
  });
});
