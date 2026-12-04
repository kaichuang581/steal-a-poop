import { drawInt, drawRandom, hashSeed } from '../rng';
import type { GameSettings } from '../settings';
import type { GameMode } from '../types';
import { EXPECTED_ROUNDS, EXTRA_RAIDS, FIRST_FROM, FIRST_TO, RAID_CHANCE, RAID_SPACING } from './raidConfig';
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

/** The chance a round of this setting has a raid (0 for Off). */
export function raidChance(setting: RaidSetting): number {
  return RAID_CHANCE[setting] ?? 0;
}

/**
 * A raid draws only from its own streams, made from the game's seed and the round, never from the game's: so a game
 * with raids plays every turn, bot and letter of the main game exactly as the same game without them. Each bot's race
 * has a stream of its own (`bot<seat>`): drawn one after another from one stream, the bots listed later came out a
 * little weaker over thousands of raids, and the first-listed bot won the most (the R1 balance run).
 */
export function raidStream(seed: string, round: number, what: 'chance' | 'gap' | 'raid' | `bot${number}`): { rng: number } {
  return { rng: hashSeed(`${seed}:${what}:${round}`) };
}

/** The turn of the game (all rounds counted) after which its guaranteed raid is due; null with raids off. */
export function firstRaidTurn(setting: RaidSetting, seed: string): number | null {
  if (setting === 'off') return null;
  return drawInt(raidStream(seed, 0, 'gap'), FIRST_FROM, FIRST_TO);
}

/** The chance of a further raid after any one turn: the extras a game should average over its expected turns. */
export function turnRaidChance(setting: RaidSetting, sheep: number, turnsPerRound: number): number {
  const extra = EXTRA_RAIDS[setting] ?? 0;
  if (extra <= 0) return 0;
  // Longer games (3 turns a round) get more extras: about 1 raid in the shortest, 3 or 4 in the longest (Brian, 2026-12-04).
  return Math.min(1, (extra * turnsPerRound / 2) / Math.max(1, sheep * turnsPerRound * EXPECTED_ROUNDS));
}

/**
 * Whether a raid comes after this turn. `turns` counts every turn taken in the game, this one included; `last` is the
 * turn of the previous raid (null: none yet). The first is due once its seeded turn is reached (held over if that
 * moment is a round's end or too few sheep remain); the rest are a seeded chance per turn, never within RAID_SPACING of
 * the last. Draws only from the raid's own streams: off draws nothing, and the main game plays the same either way.
 */
export function raidDue(args: { setting: RaidSetting; seed: string; turns: number; last: number | null; sheep: number; turnsPerRound: number }): boolean {
  const { setting, seed, turns, last, sheep, turnsPerRound } = args;
  const first = firstRaidTurn(setting, seed);
  if (first === null) return false;
  if (last === null) return turns >= first;
  if (turns - last < RAID_SPACING) return false;
  return drawRandom(raidStream(seed, turns, 'chance')) < turnRaidChance(setting, sheep, turnsPerRound);
}

/** Whether a raid starts now, between two turns: it is due, two sheep are still in and the game goes on. */
export function shouldRaid(args: { due: boolean; alive: number; gameOver: boolean }): boolean {
  return args.due && !args.gameOver && args.alive >= 2;
}
