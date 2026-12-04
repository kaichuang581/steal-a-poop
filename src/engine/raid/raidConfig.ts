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
/**
 * The chance that a round has a raid, flipped at the start of every round (docs/raid/look/07, section 1; Brian,
 * 2026-12-04: "make it a chance of happening, a friend finds it slightly too frequent"). It was one raid in every round
 * on Normal and one in round 2 on Rare.
 */
export const RAID_CHANCE: Record<RaidSetting, number> = { off: 0, rare: 0.25, normal: 0.5 };

/**
 * Raids by the turn (Brian, 2026-12-04: "its too uncommon ... roughly 2 times per game ... guaranteed at least once at a
 * randomized turn ... then add the chance thing"). Every game with raids has ONE at a seeded turn, after FIRST_FROM to
 * FIRST_TO turns of the game (all rounds counted; the shortest bot game measured ran 17). Normal adds a chance after
 * every later turn, sized so that the extras average EXTRA_RAIDS a game: bot games measured about 4.5 rounds (26 to 88
 * turns, 4 to 6 seats, quick to long), so the chance is EXTRA_RAIDS over the turns of EXPECTED_ROUNDS rounds of the
 * table. Two raids are never nearer than RAID_SPACING turns. Rare is the guaranteed one only.
 */
export const FIRST_FROM = 5;
export const FIRST_TO = 10;
export const EXTRA_RAIDS: Record<RaidSetting, number> = { off: 0, rare: 0, normal: 1.2 };
export const EXPECTED_ROUNDS = 4;
export const RAID_SPACING = 5;

/**
 * The share of the table's light left while a raid is up (plan 7.1), in linear light: a fifth of the light still shows
 * every sheep. It was 0.75, a dimming hardly seen; Brian, 2026-12-03: "make it more exciting/scary". The barn now goes
 * to night round the wolf (raid/RaidWolf.tsx), easing down and back, never a flash.
 */
export const RAID_LIGHT = 0.22;
/**
 * The race's length. The plan had 10; Kai made it 15 after the R2 balance run; R5 (Kai, 2026-12-03: "pick from the
 * sim") put it back to 10 with a chain of two, from a simulation, not a playtest: docs/raid/R5-tuning.md.
 */
export const RAID_SECONDS = 10;
/**
 * The warning before the race: the wolf comes to the doors and howls, the letter is shown. The clock is held. It was
 * 1600 with the letter at 1000: too short for the wolf to arrive and be seen (2026-12-03).
 */
export const WARNING_MS = 2600;
/** When the warning turns to the raid letter. */
export const LETTER_REVEAL_MS = 1500;
/** The result is shown this long before the choice. */
export const RESULT_MS = 1000;
/** The winner's time to choose a sheep. */
export const CHOICE_SECONDS = 4;
/** The fleece itself, before the game goes on: the wolf's charge, its bite, the wool carried off (it was 1500; 2026-12-03). */
export const STEAL_MS = 2200;

/** The shortest chain that wins a raid (R5: 2, was 3; docs/raid/R5-tuning.md). */
export const MIN_CHAIN_TO_WIN = 2;
/** A chain this long or longer takes two wool. */
export const BIG_CHAIN = 6;
/** Wool taken by a winning chain under BIG_CHAIN, and at BIG_CHAIN or more. */
export const WOOL_TAKEN = 1;
export const BIG_WOOL_TAKEN = 2;
/** A sheep with this much wool or less cannot be chosen: a raid never freezes anyone. */
export const WOOL_PROTECT_AT = 1;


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
