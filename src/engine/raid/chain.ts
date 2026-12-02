import type { Dictionary } from '../dictionary';
import { validateWord } from '../validation';
import type { ValidationResult } from '../validation';

/** The letter a sheep's next word must start with: the raid letter, then the last letter of its last word. */
export function neededLetter(chain: readonly string[], raidLetter: string): string {
  const last = chain[chain.length - 1];
  return last ? last[last.length - 1] : raidLetter;
}

/**
 * Whether `word` extends the chain. It is the game's own check (dictionary, length, language), with the chain's needed
 * letter, the sheep's own chain as the words used, and no twist: the raid plays the plain rules (plan section 6).
 */
export function canExtend(chain: readonly string[], word: string, raidLetter: string, dict: Dictionary): ValidationResult {
  return validateWord(word, { dict, chainLetter: neededLetter(chain, raidLetter), used: chain, modifier: 'none' });
}
