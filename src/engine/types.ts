import type { GameSettings } from './settings';
import type { RaidState } from './raid/types';

export type Difficulty = 'easy' | 'medium' | 'hard';
export type Personality = 'cautious' | 'greedy' | 'random';
/** 1 up to the game's `settings.rounds`. */
export type Round = number;

export type RoundModifier =
  | 'none'
  | 'no_e'
  | 'six_plus'
  | 'double_letter'
  | 'no_a'
  | 'no_s'
  | 'five_max'
  | 'ends_vowel'
  | 'has_o'
  | 'vowel_double'
  | 'double_points_fast';

/** 'raid': a Wolf Raid holds the table between two turns (src/engine/raid); nobody's fuse is lit. */
export type Phase = 'intro' | 'playing' | 'raid' | 'gameOver';

/**
 * normal: full rules. practice: a 1v1 speed run against one bot: one life, no rounds, the score is the words you play.
 * tour: no penalties, hints and scripted bots, used by the interactive tutorial.
 */
export type GameMode = 'normal' | 'practice' | 'tour';

export interface Player {
  /** Seat index. Seat 0 is always the human. Turns go seat 0 -> 1 -> ... -> n-1 -> 0. */
  id: number;
  name: string;
  emoji: string;
  color: string;
  isHuman: boolean;
  difficulty: Difficulty | null;
  /** The last round this sheep passed the bomb in (once a round). */
  passedRound?: number;
  personality: Personality | null;
  /** Bots bank once the pile reaches this value. 0 for the human. */
  bankThreshold: number;
  /** Unused since the game became last-sheep-standing (no points); always 0. Kept so saved games and rooms still load. */
  banked: number;
  /** Wool balls: the sheep's lives. A turn that runs out costs one; none left and the sheep freezes. */
  lives: number;
  /** Out of wool: skipped for the rest of the game. The last unfrozen sheep wins. */
  frozen: boolean;
  /** When the sheep froze (game time), so later freezes rank above earlier ones. Null while it is still in. */
  frozenAt: number | null;
  /** Turns used this round. A round ends when every unfrozen player has used the round's turns. */
  turnsTaken: number;
  lastWord: string | null;
  wordsPlayed: number;
  longestWord: string;
  bestWord: { word: string; points: number } | null;
}

export interface TurnState {
  seat: number;
  /**
   * When the fuse is lit. After a bomb has gone off this is a little in the future (AFTERMATH_MS): the turn is the
   * next sheep's already, but its clock has not started. `endsAt` is always `startedAt + durationMs`.
   */
  startedAt: number;
  endsAt: number;
  durationMs: number;
  /** When the active bot acts. Null for a human turn. */
  botActAt: number | null;
}

export interface Trap {
  trapperSeat: number;
  victimSeat: number;
  letter: string;
}

export interface ChainEntry {
  round: Round;
  seat: number;
  kind: 'play' | 'bank' | 'timeout' | 'invalid' | 'pass';
  word: string | null;
  points: number;
}

export type EventKind =
  | 'roundStart'
  | 'play'
  | 'pass'
  | 'bank'
  | 'timeout'
  | 'invalid'
  | 'trapSprung'
  | 'burn'
  | 'chainReset'
  | 'seatBot'
  | 'lifeLost'
  | 'frozen'
  | 'gameOver'
  /** A Wolf Raid began, or ended (seat: the victim, amount: wool taken; or no seat when the wolf left hungry). */
  | 'raid';

export interface GameEvent {
  id: number;
  at: number;
  kind: EventKind;
  seat: number | null;
  text: string;
  amount: number;
  /** The word, for play events. */
  word?: string;
}

export interface GameState {
  seed: string;
  /** The game length settings this game was created with (plan V3.3 Part 2). */
  settings: GameSettings;
  /** Mulberry32 state. Every random draw advances it, so replays are exact. */
  rng: number;
  mode: GameMode;
  phase: Phase;
  round: Round;
  modifier: RoundModifier;
  /** One modifier per round, drawn at game start. */
  modifierDeck: RoundModifier[];
  chainLetter: string;
  /** Time carry: ms the next turn is stretched (+) or squeezed (-) by the last word. Absent or 0 when off. */
  carryMs?: number;
  /** A pass: the next turn lasts this long (the fuse that was left), once. */
  passMs?: number;
  pile: number;
  used: string[];
  players: Player[];
  turn: TurnState | null;
  /** The seat that took the last turn of the round before: the next round opens with the seat after it. */
  lastSeat?: number;
  introEndsAt: number | null;
  /** How many sheep in a row have run out of time on `letter` (normal games): at STUCK_LIMIT the chain moves on. */
  stuck?: { letter: string; count: number } | null;
  trap: Trap | null;
  /** Wolf Raid: every turn taken in the game so far, and the turn after which the last raid came (null: none yet). */
  raidTurns?: number;
  raidLast?: number | null;
  /** Retired (raids were once planned a round at a time): read by nothing, kept so old saves still load. */
  raidGap?: number | null;
  /** The raid on now (phase 'raid'), and the seat whose turn it holds back. */
  raid?: RaidState | null;
  raidNext?: number | null;
  /** The raid's fleece has been taken from the victim (as the steal begins, not when the raid ends). */
  raidPaid?: boolean;
  /** Who last fleeced each seat (a bot's revenge), and each seat's raids won and times fleeced (the results' lines). */
  /** `revenge`: the last raid's victim, who "wants revenge" until the next raid ends (plan 1.10); only a tag. */
  raidLog?: { lastFleecedBy: Record<number, number>; won: Record<number, number>; fleeced: Record<number, number>; revenge?: number | null };
  history: ChainEntry[];
  events: GameEvent[];
  eventSeq: number;
  winners: number[] | null;
}

export type Action =
  | { type: 'play'; seat: number; word: string }
  | { type: 'bank'; seat: number }
  /** Hand the bomb to the next sheep without playing a word: once a round, and they get the fuse that is left. */
  | { type: 'pass'; seat: number }
  /** Wolf Raid: a word for this sheep's chain in the race, and the winner's choice of whom to fleece. */
  | { type: 'raidWord'; seat: number; word: string }
  | { type: 'raidChoose'; seat: number; target: number };

export interface ActionResult {
  state: GameState;
  /** False when the action was rejected and nothing changed. */
  accepted: boolean;
  /** Rejection reason, or the validation reason for a submitted word that failed. */
  reason?: string;
  /** A one-edit fix for a clear typo. Nothing has changed; the player confirms by resubmitting it. */
  suggestion?: string;
}
