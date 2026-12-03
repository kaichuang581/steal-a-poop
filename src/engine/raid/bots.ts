import { BOT_PROFILES, pickBotWord } from '../bots';
import type { Dictionary } from '../dictionary';
import { drawInt, drawRandom } from '../rng';
import type { RngState } from '../rng';
import type { Difficulty } from '../types';
import { neededLetter } from './chain';
import { BOT_RACE } from './raidConfig';
import type { BotRace } from './types';

/** A bot's race, fixed as it begins (plan 2.2): the chain it aims for and when it sends each word. */
export function planBotRaid(seat: number, level: Difficulty, raceStartsAt: number, r: RngState): BotRace {
  const p = BOT_RACE[level];
  const aim = drawInt(r, p.aim[0], p.aim[1]);
  const times: number[] = [];
  let t = raceStartsAt + drawInt(r, p.first[0], p.first[1]);
  for (let i = 0; i < aim; i++) {
    times.push(t);
    t += drawInt(r, p.between[0], p.between[1]);
  }
  return { seat, aim, times, stopped: false };
}

/** A bot's next word: the game's own picker, on its own chain's needed letter, no twist. It sees nobody else's chain. */
export function pickBotRaidWord(dict: Dictionary, chain: readonly string[], raidLetter: string, level: Difficulty, r: RngState): string | null {
  return pickBotWord({
    dict, chainLetter: neededLetter(chain, raidLetter), used: chain, modifier: 'none',
    prefer: BOT_PROFILES[level].prefer, random: () => drawRandom(r),
  });
}
