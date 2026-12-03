/**
 * Wolf Raid's balance run (docs/raid/PLAN_WOLF_RAID.md, section 2.4): many raids of a four-sheep game, seat 0 a person
 * typed by a model, seats 1 to 3 the game's own bots. Prints the win rate of each seat and how often the wolf leaves
 * hungry, as Markdown. Report only: nothing here tunes anything.
 *
 *   npx vite-node tools/raid/balance.ts -- [raids=2000] [level=medium]
 *
 * The person is a model, not a measurement: how long a word takes them (first word, then between words) and how often
 * a word they send is refused (the time is lost, the chain kept). Three typists are run.
 */
import { readFileSync } from 'node:fs';
import { createDictionary } from '../../src/engine/dictionary';
import { drawInt, drawRandom, hashSeed } from '../../src/engine/rng';
import type { Difficulty } from '../../src/engine/types';
import {
  WARNING_MS, advanceRaid, neededLetter, pickBotRaidWord, startRaid, submitRaidWord,
} from '../../src/engine/raid';
import type { RaidState } from '../../src/engine/raid';

const dict = createDictionary(readFileSync(new URL('../../public/words.txt', import.meta.url), 'utf8').split('\n'));
const ctx = { dict };
const [raids = 2000, level = 'medium'] = process.argv.slice(2).filter((a) => a !== '--').map((a, i) => (i === 0 ? Number(a) : a)) as [number, Difficulty];

interface Typist { name: string; first: [number, number]; between: [number, number]; miss: number }
const TYPISTS: Typist[] = [
  { name: 'slow (a young child, a phone)', first: [4000, 6500], between: [3500, 5500], miss: 0.25 },
  { name: 'average', first: [2800, 4500], between: [2200, 3800], miss: 0.15 },
  { name: 'fast (a practised adult, a keyboard)', first: [1800, 3000], between: [1500, 2600], miss: 0.08 },
];

function run(typist: Typist, i: number) {
  const T = 1_000_000;
  const lives = [3, 3, 3, 3].map((_, s) => 2 + ((i + s) % 3));
  let r: RaidState = startRaid({
    seed: `bal-${i}`, round: 2 + (i % 4), now: T,
    sheep: lives.map((l, seat) => ({ seat, isHuman: seat === 0, difficulty: seat === 0 ? null : level, lives: l })),
  }, ctx);
  const me = { rng: hashSeed(`typist-${i}`) };
  let next = r.raceStartsAt + drawInt(me, ...typist.first);
  for (let t = T; r.phase !== 'done'; t += 50) {
    r = advanceRaid(r, ctx, Math.min(t, next));
    if (r.phase === 'race' && next <= t && next < r.raceEndsAt) {
      const chain = r.entries[0].words;
      const word = drawRandom(me) < typist.miss ? null : pickBotRaidWord(dict, chain, r.letter, 'medium', me);
      if (word && word[0] === neededLetter(chain, r.letter)) r = submitRaidWord(r, ctx, 0, word, next).state;
      next += drawInt(me, ...typist.between);
    }
    r = advanceRaid(r, ctx, t);
  }
  return r;
}

const pct = (n: number, d: number) => `${((100 * n) / d).toFixed(1)}%`;
const lines = [`Raids: ${raids} per typist, seat 0 the person, seats 1 to 3 ${level} bots.`, '',
  '| Typist | Seat 0 (person) | Seat 1 | Seat 2 | Seat 3 | Wolf leaves hungry | No one to fleece | Mean winning chain | Mean raid length |',
  '|---|---|---|---|---|---|---|---|---|'];
for (const typist of TYPISTS) {
  const wins = [0, 0, 0, 0];
  let hungry = 0, noTarget = 0, chainSum = 0, msSum = 0;
  for (let i = 0; i < raids; i++) {
    const r = run(typist, i);
    if (r.winner === null) hungry += 1;
    else { wins[r.winner] += 1; chainSum += r.entries[r.winner].words.length; }
    if (r.outcome?.why === 'no_target') noTarget += 1;
    msSum += r.phaseEndsAt - r.startedAt;
  }
  const won = raids - hungry;
  lines.push(`| ${typist.name} | ${wins.map((w) => pct(w, raids)).join(' | ')} | ${pct(hungry, raids)} | ${pct(noTarget, raids)} | ${(chainSum / Math.max(1, won)).toFixed(2)} | ${(msSum / raids / 1000).toFixed(1)} s |`);
}
lines.push('', `Raid length counts from the warning (${WARNING_MS} ms) to the end of the fleece, choice included.`);
console.log(lines.join('\n'));
