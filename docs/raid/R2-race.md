# Wolf Raid, R2: the race with bots, plain

2 December 2026. Kai: "slow the bots to the game's own speed, then do R2". The plan is
[PLAN_WOLF_RAID.md](PLAN_WOLF_RAID.md); R1's engine notes are [R1-engine.md](R1-engine.md). R2 is a stop for Brian:
he plays it to judge the rule before anything is spent on its look.

## 1. The bots, at the game's own speed

`BOT_RACE` (src/engine/raid/raidConfig.ts) now reads each level's time per word from the game's own bots
(`BOT_PROFILES.responseMs`: easy 4 to 9 s, medium 3 to 7 s, hard 2 to 6 s, the answer times for a 10 s turn, which is
the race's length), for the first word and every word after. The aims stay the plan's. The balance run again
(`npx vite-node tools/raid/balance.ts -- 2000 <level>`, the same typist models as R1):

### Medium bots

| Typist | Seat 0 (person) | Seat 1 | Seat 2 | Seat 3 | Wolf leaves hungry | No one to fleece | Mean winning chain | Mean raid length |
|---|---|---|---|---|---|---|---|---|
| slow (a young child, a phone) | 0.0% | 0.2% | 0.1% | 0.5% | 99.2% | 0.0% | 3.00 | 12.6 s |
| average | 42.1% | 0.1% | 0.1% | 0.3% | 57.5% | 0.0% | 3.00 | 14.9 s |
| fast (a practised adult, a keyboard) | 96.9% | 0.0% | 0.0% | 0.0% | 3.1% | 0.0% | 3.93 | 17.9 s |

### Easy bots

| Typist | Seat 0 (person) | Seat 1 | Seat 2 | Seat 3 | Wolf leaves hungry | No one to fleece | Mean winning chain | Mean raid length |
|---|---|---|---|---|---|---|---|---|
| slow (a young child, a phone) | 0.0% | 0.0% | 0.0% | 0.0% | 100.0% | 0.0% | 0.00 | 12.6 s |
| average | 42.1% | 0.0% | 0.0% | 0.0% | 57.9% | 0.0% | 3.00 | 14.9 s |
| fast (a practised adult, a keyboard) | 96.9% | 0.0% | 0.0% | 0.0% | 3.1% | 0.0% | 3.93 | 17.9 s |

### Hard bots

| Typist | Seat 0 (person) | Seat 1 | Seat 2 | Seat 3 | Wolf leaves hungry | No one to fleece | Mean winning chain | Mean raid length |
|---|---|---|---|---|---|---|---|---|
| slow (a young child, a phone) | 0.0% | 13.8% | 13.9% | 14.1% | 58.2% | 0.0% | 3.01 | 13.9 s |
| average | 31.3% | 11.1% | 12.2% | 11.7% | 33.8% | 0.0% | 3.01 | 15.4 s |
| fast (a practised adult, a keyboard) | 94.2% | 1.4% | 1.4% | 1.4% | 1.8% | 0.0% | 3.92 | 17.9 s |

**It swings from one extreme to the other.** In R1 the bots were too fast and the person never won. At the game's own
speed an easy or medium bot almost never makes three chained words in 10 s, so the raid is won by the person or by
nobody: with an average typist the wolf leaves hungry 58% of the time, and with a slow typist (a young child, a phone)
99%. Hard bots win about a third between them. The plan's targets (the person wins a quarter to a third, hungry under
10%) are met by no level at these numbers.

What sets it is not the bots' speed alone but the plan's own frame: 10 s for a chain of at least 3. A word every 3 to 7
s fits two words in 10 s. Levers, all in raidConfig.ts, none changed: the race's length (`RAID_SECONDS`), the shortest
winning chain (`MIN_CHAIN_TO_WIN`, Brian's decision 3 offers 2), or bots faster in the race than at the table. Each
needs a person to play it: the typists are guesses. My suggestion for the playtest is a 15 s race, or a shortest chain
of 2, and to watch how often the wolf leaves hungry.

## 2. What R2 built

- The engine hook (src/engine/reducer.ts, types.ts; approved engine change, Kai): a new phase `'raid'`. When a round
  opens, its gap is planned (`raidGap`); when that many of its turns are taken, `concludeTurn` starts the raid instead
  of the next turn, after the bomb that may have just gone off (`wait`), and keeps who was next (`raidNext`). `advance`
  runs the raid; when it is done the victim loses the wool (never below 1), `raidLog` keeps who fleeced whom and each
  seat's raids won and times fleeced (for R4's lines and a bot's revenge), and the held turn starts whole. Two new
  actions: `raidWord` and `raidChoose`. Events of kind `'raid'` say when one starts and how it ended.
- Where raids happen: only where a game's settings say so. No `raids` field means off, so the classic look, the server's
  rooms and queues, the daily table and saved games have none. The painted Quick Game passes `RAID_DEFAULT` (Normal)
  unless chosen (PaintedHome). On a site with a game server, the painted game reaches a Quick Game only through the
  admin's end preview and a rematch; without one, through Create lobby's "Set the table". So on the live site nobody
  meets a raid yet: rooms need the server part.
- The screen (src/skin/raid/RaidBoard.tsx, raid.css), from the kit only: the warning as an ink card ("A wolf is near!",
  then the raid letter), the race on the snowy board (the lantern ribbon "Wolf raid!", the raid letter, your chain
  newest on top with each word's last letter lit, every living sheep's count with yours ringed, the 10 s clock that
  turns barn red and blinks twice a second in its last 3 s), the result, the choice (lantern slabs numbered 1 to n,
  keys 1 to n, the protected ones greyed with "protected (last wool)"), and the fleece line. Words are typed in the
  table's own word bar (useWordInput: during the race it sends `raidWord`; a wrong word shakes the bar, is cleared and
  costs nothing). The bar reads "The wolf's turn. Get ready" while the raid holds the table.
- Tests: src/engine/raid/__tests__/raidGame.test.ts (a raid between two turns at its gap, the table held, the held turn
  whole; plan check 4, that after a raid the next seat, letter, words, random stream and turn length equal the same
  game without one; a person racing and choosing, the victim's wool, nobody gaining; Rare is round 2 only; none in
  practice, the tutorial or at the Daily Table). offUnchanged.test.ts (the recorded game with raids off) is unchanged
  and green.

## 3. Checked

- Played in a browser (a development build, Playwright, at 1440 x 900 and 390 x 844): the warning, the raid letter,
  a wrong word refused with the chain kept, a chain of four, the bots' counts, the choice by key 1, "Brian fleeced
  Thistle!", Thistle from 3 wool to 2 and nobody gaining, the game going on with the held turn, and a second raid the
  wolf left hungry. No page errors. This machine draws the table in software at about 1.6 pictures a second, so the
  script pushed the game's clock on through the store's offset; the game itself was not changed for it.
- Pictures: docs/raid/r2/ (desktop: warning, letter, race at four words, choice, fleece, hungry; phone: race, choice,
  fleece).
- Type check, the whole suite (224 files, 2,193 tests), the build. The fences were pinned again (engine files): a
  decision for Brian, as the gate says.
- Bundle: the main chunk grew 3.9 kB (the raid engine, which the server will share, and the board). The budget is
  raised 5,000 bytes (scripts/check-bundle-size.mjs), Brian's choice of 2026-11-17; loading the board apart made the
  total larger, so it is not.
- Not measured: frame time on a real graphics chip (plan check 10). The board is plain DOM over the table.

## 4. Not done, and seen while doing it (for R3 and Brian)

- The board covers the sheep at the back of the ring (your own, from the table's camera), against plan 4.6's "never
  more than a third". R3 places it.
- The victim's wool drops when the fleece ends (1.5 s after the choice), not as it starts (plan 4.4 has it at 100 ms).
- The plan's race board shows each sheep's head; R2 shows names. No wolf, light, tufts or sound: R3.
- No lobby row, French, results lines or revenge tag: R4. The board's English lines are not yet in the French files.
- Rooms: `replaceWithBot` does not tell a running raid that a person left (rooms have no raids yet).
