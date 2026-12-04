import type { GameState } from '../../engine/types';

/**
 * Where the word bar is in a raid's life, for what it keeps (docs/raid/look/07, section 2): `table` in a normal turn,
 * `race` through the warning and the race (a word typed ahead in the warning is the race's), `after` through the
 * result, the choice and the fleece, when the bar is hidden and keeps nothing.
 */
export type RaidBarStage = 'table' | 'race' | 'after';
export function raidBarStage(game: Pick<GameState, 'phase' | 'raid'>): RaidBarStage {
  if (game.phase !== 'raid') return 'table';
  const p = game.raid?.phase;
  return p === 'warning' || p === 'race' ? 'race' : 'after';
}
/** Every change of stage empties the bar: what was typed belongs to the stage it was typed in. */
export const barEmptiesOn = (from: RaidBarStage, to: RaidBarStage): boolean => from !== to;
/** The bar takes keys in every stage but `after`. */
export const barTakesKeys = (stage: RaidBarStage): boolean => stage !== 'after';
