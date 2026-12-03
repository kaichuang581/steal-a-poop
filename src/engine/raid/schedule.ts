import { hashSeed } from '../rng';
import { drawInt } from '../rng';
import type { GameSettings } from '../settings';
import type { GameMode } from '../types';
import { GAP_FROM, GAP_TO, RARE_ROUND } from './raidConfig';
import type { RaidSetting } from './types';

/**
 * The setting a game plays. A game whose settings carry no `raids` has none: the classic look, saved games from before
 * them. The painted Quick Game sets it, RAID_DEFAULT unless chosen; the server sets it for the casual queue, lobbies and
 * ranked (ROOM_RAIDS in server/rooms.ts, Brian, 2026-12-03). Raids are only ever in normal games (never Practice or the Tutorial) and never at the Daily
 * Table, whose fairness needs a fixed game (plan 1.1, 1.9).
 */
export function raidSettingFor(settings: GameSettings, mode: GameMode, seed: string): RaidSetting {
  if (mode !== 'normal' || seed.startsWith('daily:')) return 'off';
  return settings.raids ?? 'off';
}

/** Whether a round has a raid at all. */
export function roundHasRaid(setting: RaidSetting, round: number): boolean {
  return setting === 'normal' || (setting === 'rare' && round === RARE_ROUND);
}

/**
 * A raid draws only from its own streams, made from the game's seed and the round, never from the game's: so a game
 * with raids plays every turn, bot and letter of the main game exactly as the same game without them. Each bot's race
 * has a stream of its own (`bot<seat>`): drawn one after another from one stream, the bots listed later came out a
 * little weaker over thousands of raids, and the first-listed bot won the most (the R1 balance run).
 */
export function raidStream(seed: string, round: number, what: 'gap' | 'raid' | `bot${number}`): { rng: number } {
  return { rng: hashSeed(`${seed}:${what}:${round}`) };
}

/**
 * The gap of a round the raid falls in: the raid comes after this many turns of the round have been taken. `turns` is
 * the round's turns as it opens (unfrozen sheep x turnsPerRound). Null: no raid this round.
 */
export function planRaid(setting: RaidSetting, round: number, turns: number, seed: string): number | null {
  if (!roundHasRaid(setting, round) || turns < 2) return null;
  const lo = Math.max(1, Math.ceil(turns * GAP_FROM));
  const hi = Math.max(lo, Math.min(turns - 1, Math.floor(turns * GAP_TO)));
  return drawInt(raidStream(seed, round, 'gap'), lo, hi);
}

/** Whether a raid starts now, between two turns: its gap is reached, two sheep are still in and the game goes on. */
export function shouldRaid(args: { gap: number | null; turnsTaken: number; alive: number; gameOver: boolean }): boolean {
  return args.gap !== null && !args.gameOver && args.alive >= 2 && args.turnsTaken === args.gap;
}
