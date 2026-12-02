import { drawPick } from '../rng';
import type { RngState } from '../rng';
import { BIG_CHAIN, BIG_WOOL_TAKEN, MIN_CHAIN_TO_WIN, WOOL_PROTECT_AT, WOOL_TAKEN } from './raidConfig';
import type { RaidEntry, RaidSheep } from './types';

/**
 * Who wins (plan 1.5): the longest chain, MIN_CHAIN_TO_WIN or longer. A tie goes to the one that reached that length
 * first; then the one with the least wool; then a seeded draw. (The plan's "then the lowest points" is gone: there are
 * no points.) Null: the wolf leaves hungry.
 */
export function decideWinner(entries: readonly RaidEntry[], sheep: readonly RaidSheep[], r: RngState): number | null {
  const best = Math.max(0, ...entries.map((e) => e.words.length));
  if (best < MIN_CHAIN_TO_WIN) return null;
  let tied = entries.filter((e) => e.words.length === best);
  const first = Math.min(...tied.map((e) => e.reachedAt ?? Infinity));
  tied = tied.filter((e) => (e.reachedAt ?? Infinity) === first);
  const wool = (seat: number) => sheep.find((s) => s.seat === seat)?.lives ?? 0;
  const least = Math.min(...tied.map((e) => wool(e.seat)));
  tied = tied.filter((e) => wool(e.seat) === least);
  return tied.length === 1 ? tied[0].seat : drawPick(r, tied).seat;
}

/** Wool a winning chain takes: one, two from BIG_CHAIN on, never leaving the victim under WOOL_PROTECT_AT. */
export function woolToTake(chainLength: number, victimWool: number): number {
  if (chainLength < MIN_CHAIN_TO_WIN) return 0;
  const want = chainLength >= BIG_CHAIN ? BIG_WOOL_TAKEN : WOOL_TAKEN;
  return Math.max(0, Math.min(want, victimWool - WOOL_PROTECT_AT));
}

/** The sheep the winner may choose: every other sheep still in the game with more than WOOL_PROTECT_AT wool. */
export function eligibleTargets(sheep: readonly RaidSheep[], winner: number): number[] {
  return sheep.filter((s) => s.seat !== winner && !s.gone && s.lives > WOOL_PROTECT_AT).map((s) => s.seat);
}

/** Out of time, or the winner left (plan 1.6): the one with the most wool, then a seeded draw. */
export function autoTarget(sheep: readonly RaidSheep[], eligible: readonly number[], r: RngState): number {
  const pool = sheep.filter((s) => eligible.includes(s.seat));
  const most = Math.max(...pool.map((s) => s.lives));
  const top = pool.filter((s) => s.lives === most);
  return top.length === 1 ? top[0].seat : drawPick(r, top).seat;
}

/**
 * A bot's choice (plan 2.3): the sheep that last fleeced it, if it may; else as `autoTarget` (most wool, then a draw).
 * The plan's "most points" is gone: there are no points.
 */
export function pickBotTarget(
  sheep: readonly RaidSheep[], eligible: readonly number[], bot: number, lastFleecedBy: Readonly<Record<number, number>>, r: RngState,
): number {
  const foe = lastFleecedBy[bot];
  if (foe !== undefined && eligible.includes(foe)) return foe;
  return autoTarget(sheep, eligible, r);
}

/** The game's memory of who fleeced whom, after a raid. */
export function afterRaid(lastFleecedBy: Readonly<Record<number, number>>, winner: number | null, victim: number | null): Record<number, number> {
  return winner !== null && victim !== null ? { ...lastFleecedBy, [victim]: winner } : { ...lastFleecedBy };
}
