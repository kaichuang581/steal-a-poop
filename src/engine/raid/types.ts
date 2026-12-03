import type { Difficulty } from '../types';

/** The lobby's choice (plan 1.1). */
export type RaidSetting = 'off' | 'rare' | 'normal';

export type RaidPhase = 'warning' | 'race' | 'result' | 'choose' | 'steal' | 'done';

/** A sheep as the raid sees it, taken from the game when the raid starts. */
export interface RaidSheep {
  seat: number;
  isHuman: boolean;
  /** Null for a human. */
  difficulty: Difficulty | null;
  lives: number;
  /** Left the game during the raid: its chain still counts, it cannot be chosen, a choice it owes is made for it. */
  gone?: boolean;
}

/** One sheep's chain. */
export interface RaidEntry {
  seat: number;
  words: string[];
  /** When its chain reached its present length (ms since the race began), for the tie-break. Null with no word. */
  reachedAt: number | null;
}

/** A bot's race, fixed when the race begins. */
export interface BotRace {
  seat: number;
  aim: number;
  /** When it sends each of its words, absolute time; it stops early if its picker finds none. */
  times: number[];
  /** Done: it reached its aim or found no word. */
  stopped: boolean;
}

export interface RaidOutcome {
  winner: number | null;
  victim: number | null;
  /** Wool the victim loses. Nobody gains any. */
  wool: number;
  /** Why there was no fleece: nobody made the shortest winning chain, or nobody could be chosen. */
  why: 'fleeced' | 'hungry' | 'no_target';
  /** How the victim was picked. */
  chosenBy: 'player' | 'bot' | 'auto' | 'only' | null;
}

export interface RaidState {
  /** Mulberry32 state of the raid's own stream (seed + round): the game's stream is never drawn from. */
  rng: number;
  round: number;
  phase: RaidPhase;
  /** When the raid began (the warning). */
  startedAt: number;
  /** When the current phase ends. */
  phaseEndsAt: number;
  raceStartsAt: number;
  raceEndsAt: number;
  letter: string;
  sheep: RaidSheep[];
  entries: RaidEntry[];
  bots: BotRace[];
  /** Who last fleeced each seat, for a bot's revenge (and the "wants revenge" tag). */
  lastFleecedBy: Record<number, number>;
  winner: number | null;
  /** Seats that may be chosen. */
  eligible: number[];
  /** A bot winner's choice lands at this time. */
  botChoiceAt: number | null;
  outcome: RaidOutcome | null;
}
