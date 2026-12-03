/**
 * Wolf Raid's numbers (docs/raid/PLAN_WOLF_RAID.md, section 7.1). Nothing else in src/engine/raid holds a number.
 * Kai, 2026-12-02: the plan's defaults, and wool is destroyed, never given to the winner (decision 4, option 2; nobody
 * gains wool since 2026-11-13).
 */
import { BOT_PROFILES } from '../bots';
import type { Difficulty } from '../types';
import type { RaidSetting } from './types';

/** The setting a game with none chosen plays (the plan: Normal). */
export const RAID_DEFAULT: RaidSetting = 'normal';
/** Rare: the one round that has a raid. */
export const RARE_ROUND = 2;

/** The table's light while a raid is up (plan 7.1). */
export const RAID_LIGHT = 0.75;
/**
 * The race's length. The plan had 10; Kai made it 15 after the R2 balance run; R5 (Kai, 2026-12-03: "pick from the
 * sim") put it back to 10 with a chain of two, from a simulation, not a playtest: docs/raid/R5-tuning.md.
 */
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

/** The shortest chain that wins a raid (R5: 2, was 3; docs/raid/R5-tuning.md). */
export const MIN_CHAIN_TO_WIN = 2;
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

/**
 * How a bot races: the chain it aims for (plan section 2.2), and how long each word takes it, first and between, which
 * is the game's own answer time for its level (`BOT_PROFILES.responseMs`, tuned for a 10 s turn, the length of the
 * race). Kai, 2026-12-02, after the R1 balance run: "slow the bots to the game's own speed". The plan's own times
 * (1.4 to 3.6 s a word) were two to three times quicker than the same bot anywhere else in the game.
 * The aims were raised the same day (Kai: "raise the caps"), so a bot keeps chaining until the clock stops it; at the
 * game's speed the race's clock, not the aim, is what ends most bots' races.
 */
export const BOT_RACE: Record<Difficulty, { aim: [number, number]; first: [number, number]; between: [number, number] }> = {
  easy: { aim: [2, 5], first: BOT_PROFILES.easy.responseMs, between: BOT_PROFILES.easy.responseMs },
  medium: { aim: [3, 8], first: BOT_PROFILES.medium.responseMs, between: BOT_PROFILES.medium.responseMs },
  hard: { aim: [4, 10], first: BOT_PROFILES.hard.responseMs, between: BOT_PROFILES.hard.responseMs },
};
/** How long a bot that won thinks before it chooses. */
export const BOT_THINK_MS: [number, number] = [1200, 2200];
