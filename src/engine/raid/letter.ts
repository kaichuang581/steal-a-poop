import type { Dictionary } from '../dictionary';
import { drawPick } from '../rng';
import type { RngState } from '../rng';
import { RAID_LETTERS, RAID_LETTER_MIN_WORDS } from './raidConfig';

/** The letters a raid can open on in this dictionary (English or French): the plan's list, each starting plenty of words. */
export function raidLetters(dict: Dictionary): string[] {
  const common = RAID_LETTERS.filter((l) => dict.startingWith(l).length >= RAID_LETTER_MIN_WORDS);
  if (common.length) return common;
  const any = RAID_LETTERS.filter((l) => dict.startingWith(l).length > 0);
  return any.length ? any : RAID_LETTERS;
}

/** One seeded letter, evenly among them, as the game picks its own start letters (it has no weights). */
export function pickRaidLetter(r: RngState, dict: Dictionary): string {
  return drawPick(r, raidLetters(dict));
}
