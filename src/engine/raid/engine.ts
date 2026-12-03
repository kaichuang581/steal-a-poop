/**
 * Wolf Raid's phase machine (docs/raid/PLAN_WOLF_RAID.md). Pure: every function takes the time and returns a new state;
 * no timers, no clock, no Math.random. It draws only from its own stream (`raidStream`), never the game's.
 *
 * warning (WARNING_MS) -> race (RAID_SECONDS) -> result (RESULT_MS) -> choose (CHOICE_SECONDS, skipped when there is
 * nothing to choose) -> steal (STEAL_MS) -> done. The game holds its turn clock from the raid's start to `done`.
 */
import type { Dictionary } from '../dictionary';
import { drawInt } from '../rng';
import { pickBotRaidWord, planBotRaid } from './bots';
import { canExtend } from './chain';
import { pickRaidLetter } from './letter';
import { CHOICE_SECONDS, BOT_THINK_MS, RAID_SECONDS, RESULT_MS, STEAL_MS, WARNING_MS } from './raidConfig';
import { autoTarget, decideWinner, eligibleTargets, pickBotTarget, woolToTake } from './result';
import { raidStream } from './schedule';
import type { RaidOutcome, RaidSheep, RaidState } from './types';

export interface RaidContext {
  dict: Dictionary;
}

export interface RaidStart {
  seed: string;
  round: number;
  now: number;
  /** The sheep still in the game (not frozen), in seat order. */
  sheep: RaidSheep[];
  lastFleecedBy?: Record<number, number>;
}

export interface RaidResult {
  state: RaidState;
  accepted: boolean;
  reason?: string;
}

/** A raid begins: the warning. The letter and every bot's race are drawn now, each bot's from its own stream. */
export function startRaid(input: RaidStart, ctx: RaidContext): RaidState {
  const r = raidStream(input.seed, input.round, 'raid');
  const letter = pickRaidLetter(r, ctx.dict);
  const raceStartsAt = input.now + WARNING_MS;
  const raceEndsAt = raceStartsAt + RAID_SECONDS * 1000;
  const sheep = input.sheep.map((s) => ({ ...s }));
  const bots = sheep.filter((s) => !s.isHuman && s.difficulty).map((s) => planBotRaid(s.seat, s.difficulty!, raceStartsAt, raidStream(input.seed, input.round, `bot${s.seat}`)));
  return {
    rng: r.rng, round: input.round, phase: 'warning', startedAt: input.now, phaseEndsAt: raceStartsAt,
    raceStartsAt, raceEndsAt, letter, sheep,
    entries: sheep.map((s) => ({ seat: s.seat, words: [], reachedAt: null })),
    bots, lastFleecedBy: { ...(input.lastFleecedBy ?? {}) }, winner: null, eligible: [], botChoiceAt: null, outcome: null,
  };
}

/** True once the raid has something due by `now`. */
export function raidNeedsAdvance(r: RaidState, now: number): boolean {
  if (r.phase === 'done') return false;
  if (now >= r.phaseEndsAt) return true;
  if (r.phase === 'race') return r.bots.some((b) => !b.stopped && b.times[r.entries.find((e) => e.seat === b.seat)!.words.length] <= now);
  if (r.phase === 'choose') return r.botChoiceAt !== null && now >= r.botChoiceAt;
  return false;
}

function entryOf(r: RaidState, seat: number) {
  return r.entries.find((e) => e.seat === seat);
}

/** Adds a word to a chain at `at`. The word has been checked. */
function extend(r: RaidState, seat: number, word: string, at: number) {
  const e = entryOf(r, seat)!;
  e.words.push(word);
  e.reachedAt = at - r.raceStartsAt;
}

/** The bot word due first by `until`, if any: [time, seat]. */
function nextBotWord(r: RaidState, until: number): { at: number; seat: number } | null {
  let best: { at: number; seat: number } | null = null;
  for (const b of r.bots) {
    if (b.stopped) continue;
    const at = b.times[entryOf(r, b.seat)!.words.length];
    if (at === undefined || at > until || at >= r.raceEndsAt) continue;
    if (!best || at < best.at || (at === best.at && b.seat < best.seat)) best = { at, seat: b.seat };
  }
  return best;
}

function runBotWord(r: RaidState, ctx: RaidContext, seat: number, at: number) {
  const bot = r.bots.find((b) => b.seat === seat)!;
  const sheep = r.sheep.find((s) => s.seat === seat)!;
  const chain = entryOf(r, seat)!.words;
  const word = pickBotRaidWord(ctx.dict, chain, r.letter, sheep.difficulty!, r);
  if (!word) { bot.stopped = true; return; }
  extend(r, seat, word, at);
  if (chain.length >= bot.aim) bot.stopped = true;
}

/** The victim is chosen: the fleece. */
function steal(r: RaidState, victim: number, chosenBy: RaidOutcome['chosenBy'], at: number) {
  const v = r.sheep.find((s) => s.seat === victim)!;
  const wool = woolToTake(entryOf(r, r.winner!)!.words.length, v.lives);
  r.outcome = { winner: r.winner, victim, wool, why: 'fleeced', chosenBy };
  r.phase = 'steal';
  r.botChoiceAt = null;
  r.phaseEndsAt = at + STEAL_MS;
}

/** The race is over: who won, and whom they may choose. */
function closeRace(r: RaidState, at: number) {
  r.winner = decideWinner(r.entries, r.sheep, r);
  r.eligible = r.winner === null ? [] : eligibleTargets(r.sheep, r.winner);
  if (r.winner === null) r.outcome = { winner: null, victim: null, wool: 0, why: 'hungry', chosenBy: null };
  else if (!r.eligible.length) r.outcome = { winner: r.winner, victim: null, wool: 0, why: 'no_target', chosenBy: null };
  r.phase = 'result';
  r.phaseEndsAt = at + RESULT_MS;
}

function openChoice(r: RaidState, at: number) {
  if (r.outcome) { r.phase = 'done'; r.phaseEndsAt = at; return; }
  const winner = r.sheep.find((s) => s.seat === r.winner)!;
  // Only one sheep can be chosen: it is chosen, with no choice to make (plan section 6).
  if (r.eligible.length === 1) return steal(r, r.eligible[0], 'only', at);
  if (winner.gone) return steal(r, autoTarget(r.sheep, r.eligible, r), 'auto', at);
  r.phase = 'choose';
  r.phaseEndsAt = at + CHOICE_SECONDS * 1000;
  r.botChoiceAt = winner.isHuman ? null : at + drawInt(r, BOT_THINK_MS[0], BOT_THINK_MS[1]);
}

/** Runs everything due by `now`, in time order. Returns the same object if nothing was due. */
export function advanceRaid(state: RaidState, ctx: RaidContext, now: number): RaidState {
  if (!raidNeedsAdvance(state, now)) return state;
  const r = structuredClone(state);
  for (;;) {
    if (r.phase === 'warning') {
      if (now < r.phaseEndsAt) break;
      r.phase = 'race';
      r.phaseEndsAt = r.raceEndsAt;
      continue;
    }
    if (r.phase === 'race') {
      const due = nextBotWord(r, now);
      if (due) { runBotWord(r, ctx, due.seat, due.at); continue; }
      if (now < r.raceEndsAt) break;
      closeRace(r, r.raceEndsAt);
      continue;
    }
    if (r.phase === 'result') {
      if (now < r.phaseEndsAt) break;
      openChoice(r, r.phaseEndsAt);
      continue;
    }
    if (r.phase === 'choose') {
      if (r.botChoiceAt !== null && r.botChoiceAt <= Math.min(now, r.phaseEndsAt)) {
        steal(r, pickBotTarget(r.sheep, r.eligible, r.winner!, r.lastFleecedBy, r), 'bot', r.botChoiceAt);
        continue;
      }
      if (now < r.phaseEndsAt) break;
      steal(r, autoTarget(r.sheep, r.eligible, r), 'auto', r.phaseEndsAt);
      continue;
    }
    if (r.phase === 'steal') {
      if (now < r.phaseEndsAt) break;
      r.phase = 'done';
      continue;
    }
    break;
  }
  return r;
}

/**
 * A word sent in the race. A wrong one (not a word, wrong first letter, already in this sheep's chain) is refused and
 * costs nothing: the chain stays as it was (plan 1.4).
 */
export function submitRaidWord(state: RaidState, ctx: RaidContext, seat: number, word: string, now: number): RaidResult {
  const r = structuredClone(advanceRaid(state, ctx, now));
  if (r.phase !== 'race' || now < r.raceStartsAt || now >= r.raceEndsAt) return { state: r, accepted: false, reason: 'not_racing' };
  const sheep = r.sheep.find((s) => s.seat === seat);
  if (!sheep || !sheep.isHuman || sheep.gone) return { state: r, accepted: false, reason: 'no_such_player' };
  const v = canExtend(entryOf(r, seat)!.words, word, r.letter, ctx.dict);
  if (!v.ok) return { state: r, accepted: false, reason: v.reason };
  extend(r, seat, v.word, now);
  return { state: r, accepted: true };
}

/** The winner chooses whom to fleece. */
export function chooseVictim(state: RaidState, ctx: RaidContext, seat: number, target: number, now: number): RaidResult {
  const r = structuredClone(advanceRaid(state, ctx, now));
  if (r.phase !== 'choose') return { state: r, accepted: false, reason: 'not_choosing' };
  if (seat !== r.winner || !r.sheep.find((s) => s.seat === seat)?.isHuman) return { state: r, accepted: false, reason: 'not_winner' };
  if (!r.eligible.includes(target)) return { state: r, accepted: false, reason: 'protected' };
  steal(r, target, 'player', now);
  return { state: r, accepted: true };
}

/**
 * A sheep left mid-raid (plan section 6): what it entered still counts; it cannot be chosen; a choice it owes is made
 * for it at once; if it was the one chosen before the fleece, another is chosen by the automatic rule.
 */
export function leaveRaid(state: RaidState, ctx: RaidContext, seat: number, now: number): RaidState {
  const r = structuredClone(advanceRaid(state, ctx, now));
  const sheep = r.sheep.find((s) => s.seat === seat);
  if (!sheep || sheep.gone) return r;
  sheep.gone = true;
  r.eligible = r.eligible.filter((s) => s !== seat);
  if (r.phase === 'choose') {
    if (seat === r.winner) {
      if (r.eligible.length) steal(r, autoTarget(r.sheep, r.eligible, r), 'auto', now);
      else { r.outcome = { winner: r.winner, victim: null, wool: 0, why: 'no_target', chosenBy: null }; r.phase = 'done'; r.phaseEndsAt = now; }
    } else if (!r.eligible.length) {
      r.outcome = { winner: r.winner, victim: null, wool: 0, why: 'no_target', chosenBy: null };
      r.phase = 'done';
      r.phaseEndsAt = now;
    } else if (r.eligible.length === 1) steal(r, r.eligible[0], 'only', now);
  } else if (r.phase === 'steal' && r.outcome?.victim === seat) {
    if (r.eligible.length) steal(r, autoTarget(r.sheep, r.eligible, r), 'auto', now);
    else { r.outcome = { winner: r.winner, victim: null, wool: 0, why: 'no_target', chosenBy: null }; r.phase = 'done'; r.phaseEndsAt = now; }
  }
  return r;
}

/** Each sheep's chain length now: all the race board shows of anyone else (never their words). */
export function raceCounts(r: RaidState): Record<number, number> {
  return Object.fromEntries(r.entries.map((e) => [e.seat, e.words.length]));
}
