# Wolf Raid, R1: the engine

2 December 2026. The plan is [PLAN_WOLF_RAID.md](PLAN_WOLF_RAID.md), the survey [R0-survey.md](R0-survey.md). Kai's
answers to the survey: use the defaults, and wool is destroyed only.

## What was built

`src/engine/raid/`, pure and time-in (no timers, no clock, no `Math.random`), in `src/engine` so the client and the
server both import it. Nothing calls it yet: no screen, the reducer and the server are unchanged.

| File | Holds |
|---|---|
| raidConfig.ts | Every number (plan 7.1, plus the result, steal and think times of 1.7 and 2.3, and the bots' table of 2.2) |
| types.ts | `RaidSetting`, `RaidPhase`, `RaidState`, `RaidOutcome` |
| schedule.ts | `raidSettingFor` (off outside normal games and at the Daily Table), `roundHasRaid`, `planRaid` (the gap), `shouldRaid`, `raidStream` |
| letter.ts | `raidLetters`, `pickRaidLetter` (English and French) |
| chain.ts | `neededLetter`, `canExtend`: the game's own `validateWord` with the chain's letter, the sheep's chain as the words used and no twist |
| result.ts | `decideWinner`, `woolToTake`, `eligibleTargets`, `autoTarget`, `pickBotTarget`, `afterRaid` |
| bots.ts | `planBotRaid` (aim and times), `pickBotRaidWord` (the game's `pickBotWord`) |
| engine.ts | `startRaid`, `advanceRaid`, `submitRaidWord`, `chooseVictim`, `leaveRaid`, `raceCounts` |

`GameSettings.raids` ('off', 'rare', 'normal') is stored with the game's settings; nothing reads it yet.

Decisions taken in R1 (from the survey, Kai's "use the defaults"):
- Wool is destroyed. `RaidOutcome.wool` is what the victim loses; nobody gains.
- The gap: after a seeded turn between the first and second third of the round's turns (`GAP_FROM`, `GAP_TO`).
- No points: ties go to the first to reach the length, then the least wool, then a seeded draw. Out of time to
  choose: the most wool, then a draw. A bot: revenge, then the most wool, then a draw.
- The letter: the plan's list less K, each starting 300 or more words in the dictionary in play.
- Its own randomness: a raid never draws from the game's stream. It draws from `${seed}:gap:${round}`,
  `${seed}:raid:${round}` (letter, words, choices) and `${seed}:bot<seat>:${round}` (one per bot). So turning raids on
  cannot change a single turn, bot answer or letter of the main game (plan check 4 holds by construction, and R2's
  hook will be tested for it).
- Phases: warning 1.6 s, race 10 s, result 1 s, choice up to 4 s (skipped with one or no sheep to choose), fleece 1.5 s.

## Checks

- `src/engine/raid/__tests__`: 31 tests. The gaps (never before the first turn or after the last, always in the middle
  third, replayed the same), Off, Rare and Normal, never a corner letter in English or French, the chain (first letter,
  next letter, no repeat, a wrong word refused while the chain is kept, the twist ignored), the winner and its ties,
  the 1-wool protection, one and two wool, nobody to choose, one to choose, out of time to choose, a winner who left, a
  bot's revenge, bots building real chains to their aim, a raid replayed exactly, and no seat favoured by its listing.
- Check 1, Off unchanged: `offUnchanged.test.ts` plays a recorded five-sheep game to its end with raids off and pins
  its record (every word, turn, wool loss and the result) as it is before any hook. It must stay green through R2.
- The whole suite: 223 files, 2,188 tests, every one passes. Type check and build pass. The main bundle is unchanged to the
  byte (nothing on the client imports the raid yet). The fences were pinned again (`src/engine/index.ts`,
  `src/engine/settings.ts`, and the new files): a decision for Brian, as the gate says.
- Not run: anything on a screen (R2 onwards).

## A fault found and fixed while measuring

The first balance run had seat 1 winning 36% to seats 2 and 3's 31%, all three the same Medium bot. Every bot's race
was drawn one after another from one stream, and over thousands of raids the bots listed later came out a little
weaker (mean aims 3.53, 3.49, 3.46). Now each bot's race has its own stream, keyed by its seat, so where a sheep is
listed cannot matter (a test reorders the field and gets the same raid).

## The balance run (plan 2.4)

`npx vite-node tools/raid/balance.ts -- 2000 <level>`: 2,000 raids per typist, seat 0 a person typed by a model, seats
1 to 3 bots at the plan's numbers. The person is a model, not a measurement: how long they take to their first word and
between words, and how often a word they send is refused (the time is lost):

| Typist | First word | Between words | Refused |
|---|---|---|---|
| slow (a young child, a phone) | 4.0 to 6.5 s | 3.5 to 5.5 s | 25% |
| average | 2.8 to 4.5 s | 2.2 to 3.8 s | 15% |
| fast (a practised adult, a keyboard) | 1.8 to 3.0 s | 1.5 to 2.6 s | 8% |

### Medium bots

| Typist | Seat 0 (person) | Seat 1 | Seat 2 | Seat 3 | Wolf leaves hungry | No one to fleece | Mean winning chain | Mean raid length |
|---|---|---|---|---|---|---|---|---|
| slow (a young child, a phone) | 0.0% | 31.6% | 33.2% | 34.1% | 1.1% | 0.0% | 4.04 | 15.8 s |
| average | 0.4% | 31.6% | 33.2% | 34.1% | 0.7% | 0.0% | 4.04 | 15.8 s |
| fast (a practised adult, a keyboard) | 36.8% | 19.9% | 21.1% | 22.1% | 0.1% | 0.0% | 4.25 | 16.6 s |

### Easy bots

| Typist | Seat 0 (person) | Seat 1 | Seat 2 | Seat 3 | Wolf leaves hungry | No one to fleece | Mean winning chain | Mean raid length |
|---|---|---|---|---|---|---|---|---|
| slow (a young child, a phone) | 0.0% | 23.1% | 23.3% | 24.5% | 29.1% | 0.0% | 3.00 | 14.9 s |
| average | 14.9% | 22.1% | 22.4% | 23.9% | 16.6% | 0.0% | 3.00 | 15.6 s |
| fast (a practised adult, a keyboard) | 88.2% | 2.6% | 4.3% | 4.0% | 0.9% | 0.0% | 3.91 | 17.8 s |

### Hard bots

| Typist | Seat 0 (person) | Seat 1 | Seat 2 | Seat 3 | Wolf leaves hungry | No one to fleece | Mean winning chain | Mean raid length |
|---|---|---|---|---|---|---|---|---|
| slow (a young child, a phone) | 0.0% | 32.4% | 33.7% | 33.9% | 0.0% | 0.0% | 5.06 | 15.8 s |
| average | 0.0% | 32.4% | 33.7% | 33.9% | 0.0% | 0.0% | 5.06 | 15.8 s |
| fast (a practised adult, a keyboard) | 3.6% | 31.1% | 32.4% | 33.0% | 0.0% | 0.0% | 5.09 | 15.9 s |

Mean raid length is the whole raid, warning to fleece (the plan estimated about 18 s; it is 15 to 18).

### What it says

**The plan's target is missed by a mile.** It wanted the person to win a quarter to a third of raids against three
Medium bots. The average typist wins 0.4%. Only a practised adult on a keyboard reaches the target (36.8%), and
against Hard bots even they win 3.6%. Against Easy bots the average typist wins 15%, and then the wolf leaves hungry
17% of the time (the target was under 10%).

The cause is the plan's bot table (2.2), not the rules: a Medium bot sends its first chained word at 1.8 to 3.0 s and
one every 1.5 to 2.6 s after, which is faster than the game's own Medium bot answers a single word in a normal turn
(3 to 7 s, `BOT_PROFILES`). A chained word under a 10 s clock is harder for a person than an ordinary turn, so the bots
are two to three times quicker than they are anywhere else in the game.

Not tuned: the plan says report, and the numbers are Brian's (R5). Two levers, both in `BOT_RACE`: the bots' times
(something near the game's own response times, 3 to 5 s a word for Medium) or their aims (Medium 1 to 4). Either would
need a person to play it, because the typist models above are guesses.
