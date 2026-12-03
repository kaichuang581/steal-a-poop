# R5: tuning, from the simulation (2026-12-03)

The plan's R5 is "tuning by Brian's playtest". There was no playtest. Kai, 2026-12-03, asked to "pick from the sim", so
these numbers come from a simulation, NOT from people playing. Replace them as soon as a playtest says otherwise.

## What changed

| Constant (raidConfig.ts) | Before | Now |
| --- | --- | --- |
| RAID_SECONDS | 15 | 10 (the plan's own number) |
| MIN_CHAIN_TO_WIN | 3 | 2 |

Nothing else changed: same gap, wool taken, big chain at 6, protection on the last wool, and bot aims.
So a chain of 2 to 5 now takes one wool, where it used to be 3 to 5, and 6 or more still takes two.

## How it was picked

I set four criteria before running anything:

1. An average typist against Medium bots should win as close as possible to the plan's 25–33% (one of 3 to 4 sheep).
2. The wolf should leave hungry no more than 15% of the time in that same case.
3. A slow typist against Easy bots should still win at least about 20%.
4. Ties go to the shorter race.

The tool is `npx vite-node tools/raid/balance.ts -- 600 <level>`, with 600 raids for each line. The three typists
(slow, average, fast) are my own invented model, not measured from anyone.

### Medium bots: win rate and how often the wolf left hungry

| Race | Chain | Slow wins | Average wins | Average hungry | Fast wins |
| --- | --- | --- | --- | --- | --- |
| 10 s | 2 | 11.3% | 72.7% | 1.5% | 98.2% |
| 11 s | 2 | 13.2% | 75.7% | 0.2% | 98.8% |
| 12 s | 2 | 13.0% | 77.0% | 0.0% | 99.5% |
| 13 s | 2 | 13.0% | 78.8% | 0.0% | 99.7% |
| 15 s | 2 | 14.7% | 81.2% | 0.0% | 99.8% |
| 10 s | 3 | 0.0% | 41.8% | 57.3% | 96.3% |
| 11 s | 3 | 0.0% | 61.0% | 35.2% | 98.0% |
| 12 s | 3 | 0.3% | 69.2% | 23.5% | 98.8% |
| 13 s | 3 | 2.7% | 76.3% | 10.0% | 99.7% |
| 15 s | 3 (before) | 13.5% | 80.7% | 1.3% | 99.8% |

Criterion 2 leaves every chain-of-2 setting, plus 13 s and 15 s with a chain of 3. Of those, 10 s with a chain of 2 and
13 s with a chain of 3 come closest to criterion 1.

### The two finalists against Easy and Hard bots

| Setting | Bots | Slow wins (hungry) | Average wins | Fast wins |
| --- | --- | --- | --- | --- |
| 10 s, chain 2 | Easy | 31.8% (46.5%) | 84.3% | 99.5% |
| 13 s, chain 3 | Easy | 3.7% (95.8%) | 81.0% | 99.7% |
| 10 s, chain 2 | Hard | 0.7% | 40.2% | 93.5% |
| 13 s, chain 3 | Hard | 0.5% | 45.5% | 96.0% |

13 s with a chain of 3 fails criterion 3: a slow typist almost never wins against Easy bots, and the wolf leaves hungry
96% of the time. 10 s with a chain of 2 passes it, so that is the pick.

## What the simulation says that a tuning pass cannot fix

- **Criterion 1 is out of reach with these two constants.** No setting brings an average typist against Medium bots
  anywhere near 25–33%; the closest that passes criterion 2 is 72.7%. What holds the bots back is their answer time
  (`BOT_PROFILES.responseMs`: 3 to 7 s a word for Medium), not the race's length or the chain needed. Raids come out
  even only if the bots race faster than they play turns. Kai's own call on 2026-12-02 ("slow the bots to the game's
  own speed") rules that out, and bot speed is not a 7.1 constant.
- **Slow typists against Easy bots:** the wolf leaves hungry 46.5% of the time, because a 10 s race rarely gives two
  words to either side.
- **Everything here rests on the typist model.** If real players type faster or slower than the model, every line moves.
  Only a playtest can show that.
