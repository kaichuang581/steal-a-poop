/**
 * Wolf Raid's numbers (docs/raid/PLAN_WOLF_RAID.md, section 7.1). Nothing else in src/engine/raid holds a number.
 * Kai, 2026-12-02: the plan's defaults, and wool is destroyed, never given to the winner (decision 4, option 2; nobody
 * gains wool since 2026-11-13).
 */
import type { Difficulty } from '../types';
import type { RaidSetting } from './types';

/** The setting a game with none chosen plays (the plan: Normal). */
export const RAID_DEFAULT: RaidSetting = 'normal';
/** Rare: the one round that has a raid. */
export const RARE_ROUND = 2;

/** The race's length. */
export const RAID_SECONDS = 10;
/** The warning before the race: the card, the howl. The clock is held. */
export const WARNING_MS = 1600;
/** When the warning card turns to the raid letter. */
export const LETTER_REVEAL_MS = 1000;
/** The result is shown this long before the choice. */
export const RESULT_MS = 1000;
/** The winner's time to choose a sheep. */
export const CHOICE_SECONDS = 4;
/** The fleece itself, before the game goes on. */
export const STEAL_MS = 1500;

/** The shortest chain that wins a raid. */
export const MIN_CHAIN_TO_WIN = 3;
/** A chain this long or longer takes two wool. */
export const BIG_CHAIN = 6;
/** Wool taken by a winning chain under BIG_CHAIN, and at BIG_CHAIN or more. */
export const WOOL_TAKEN = 1;
export const BIG_WOOL_TAKEN = 2;
/** A sheep with this much wool or less cannot be chosen: a raid never freezes anyone. */
export const WOOL_PROTECT_AT = 1;

/**
 * Which gap of a round the raid falls in. The plan's "after turn 2, 3 or 4 of 5" read as shares of the round's turns
 * (a round is every unfrozen sheep taking `turnsPerRound` turns): after a turn between the first and the second third.
 */
export const GAP_FROM = 1 / 3;
export const GAP_TO = 2 / 3;

/** The raid letter: the plan's list less K (a corner letter); a letter must also start this many words in the language. */
export const RAID_LETTERS = 'abcdefghilmnoprstw'.split('');
export const RAID_LETTER_MIN_WORDS = 300;

/** How a bot races (plan section 2.2): the chain it aims for, ms to its first word and between words, inclusive. */
export const BOT_RACE: Record<Difficulty, { aim: [number, number]; first: [number, number]; between: [number, number] }> = {
  easy: { aim: [1, 3], first: [2400, 3600], between: [2000, 3200] },
  medium: { aim: [2, 5], first: [1800, 3000], between: [1500, 2600] },
  hard: { aim: [3, 6], first: [1400, 2400], between: [1200, 2200] },
};
/** How long a bot that won thinks before it chooses. */
export const BOT_THINK_MS: [number, number] = [1200, 2200];
