# Wolf Raid, R0: survey (read-only)

2 December 2026, against `f6254d9` (main after PR 91). Nothing in the game was changed. The plan is
[PLAN_WOLF_RAID.md](PLAN_WOLF_RAID.md).

**Verdict: R1 should not start yet.** The plan was written against an older game. Seven of its rules contradict how the
game works today or a standing rule of Brian's (section A). Section 3 of the plan says "if what is found contradicts a
rule here, stop and report", so this is that report. Section C lists the questions Brian has to answer.

## A. Where the plan contradicts the game (blocking)

| # | The plan says | The game today | Why it blocks |
|---|---|---|---|
| A1 | Wool "moves to the winner, capped" (1.6, decision 4) | Nobody ever gains wool. Brian, 2026-11-13: "idk why it says that getting someone killed will 'give you a wool ball' ... fix it immediately". `gainWool`, `woolCap` and the trap payout were removed from `reducer.ts` for this | The default reward is the very rule he had taken out. Either he reverses it on purpose, or the default must be "destroyed only" (his decision 4, option 2) |
| A2 | "that round's 5 turns", gaps after turn 2, 3 or 4 | A round is every unfrozen sheep taking `settings.turnsPerRound` turns (2 by default; 2, 3, 5 or 7). With 6 sheep a round is 12 turns; late in a game with 2 sheep it is 4 | "After turn 4" does not exist in some rounds and is early in others. The gaps need restating, for example as a share of the round's turns, or "after the k-th turn of the round" with k drawn from what that round has |
| A3 | Ties broken on "lowest points"; bots target "most points"; second place "a small point bonus to the pile" (decision 6); "the pile, the points ... equal" (check 4); "banks, steals" (check 1) | No points, no pile, no banking (`apply` rejects `bank` as `no_bank`), no steals (removed 2026-11-07). `pile` is always 0 | Those rules read nothing. Replace "points" with something that exists: `wordsPlayed`, or skip straight to the seeded draw |
| A4 | Never X, Z, Q, J "the trap letters" | There are no traps. The game's hard letters are `CORNER_LETTERS`: X, Z, Q, J, **Y, K** (used by the stuck-letter reset) | The plan's letter list includes K. Use the corner set, as the stuck reset does |
| A5 | "Not offered in the Daily Table, the Hunt" | The Hunt was removed 2026-11-08. The Daily Table still exists as an engine mode (`'daily'` in `src/state/store.ts`) but has no menu entry in the painted game | Harmless, but the exclusions should name what exists: daily, practice, tour |
| A6 | "Rooms need the game server, which was not live as of 3 November"; build only Quick Game and bot lobbies | Rooms, the casual queue, lobbies with fill-in bots and ranked all run the engine **on the server** (`server/rooms.ts` imports `advance`, `apply`, `createGame` from `src/engine`). A "lobby against bots" is a server room. Only Custom game with no server is a local game | "Quick Game and lobbies against bots" cannot be done without the server. Client-only means: Custom game, offline. And ranked must decide: raids on or off (a raid that takes wool changes ratings) |
| A7 | Race words must pass "the same rules as the main game", but "the raid uses the normal rules, not the twist's" | `validateWord` applies the round's twist through `ctx.modifier` | Not a contradiction, only a reading: the race calls `validateWord` with `modifier: 'none'` and `used` = the sheep's own chain. That gives the chain rule, no repeats and the French dictionary for free. Recorded here so R1 does not write a second validator |

## B. Each item of section 3.2

| Item | Where |
|---|---|
| Turn loop, the place between turns | `src/engine/reducer.ts`: `concludeTurn` (word played, pass) and `failTurn` → `concludeTurn(s, t, AFTERMATH_MS)` (time-out). Between them `nextSeat` picks who is next, and `startTurn` lights the fuse at `t + wait`. A raid fits as a new `GameState` field checked in `concludeTurn` before `startTurn`, holding `startTurn` back (exactly as the round's announcements hold `introEndsAt`). `advance(state, ctx, now)` is the only clock; it is already pure and time-in |
| Wool | `Player.lives`, `Player.frozen`, `Player.frozenAt`. Loss: `loseWool` (emits `lifeLost`, freezes at 0, calls `checkLastSheep`). No gain path exists (A1). Starting wool: `startingWool(settings)` |
| Word check | `validateWord` in `src/engine/validation.ts`; `breaksRule` is the twist check alone |
| Bots | `src/engine/bots.ts`: three levels `easy`, `medium`, `hard` (`BOT_PROFILES`), `pickBotWord` (takes `chainLetter`, `used`, `modifier`). So the plan's table of three levels applies as written |
| Seeded random | `src/engine/rng.ts` (Mulberry32 in `GameState.rng`; `drawRandom`, `drawInt`, `drawPick`, `shuffle`). Note: any draw a raid makes shifts every later draw, so "Off = identical" holds only if Off draws nothing. Check 1 must be a test that pins a seeded game's record with raids Off |
| Start letters | No weights. `createGame` and `drawChainLetter` filter to letters with 300+ words (`MIN_START_WORDS`) and pick evenly. The raid letter should do the same, minus `CORNER_LETTERS` |
| Settings | Engine: `GameSettings` in `src/engine/settings.ts`. Rooms: `RoomSettings` and `setOptions` in `server/types.ts` / `server/rooms.ts`, sent to the engine in `rooms.ts` around line 400. Custom game (offline): `SetupSheet.tsx`. Lobby editor: `src/skin/rooms/PaintedRoom.tsx`. There is no "room code" that carries settings; a party code only names a room |
| i18n | There are no keyed language files. French is a page-level swap of exact English lines: `public/i18n-fr.json` and `public/i18n-fr-patterns.json` (`src/skin/i18n/translate.ts`). The plan's `raid.*` keys would be a new system; the existing way is to add each English line and its French there |
| Audio | `src/audio/sound.ts`. Every sound is synthesised in code (no audio files at all; `SoundKind` lists them). `raidHowl`, `raidTick` and `fleece` do not exist. Brian's sound rule of 2026-11-22: bells, wood and soft thumps, no noise. A howl would have to be written as a synthesised voice |
| Scene and camera | `src/skin/table/BarnTable.tsx` (the speaker camera, `dazed`, `upNext`), `src/skin/screens/PaintedGame.tsx` (moments, alarms), the weathervane in `voxel/spinner.ts` |

## C. Assets the plan requires

| Asset | Exists? |
|---|---|
| Voxel wolf | **Yes**: `wolfModel()` in `src/skin/voxel/characters.ts` (lean grey wolf, ~1.1 m long, body, head, tail, four legs, eyes in `WOLF_EYE`), from the old steal feature. Nothing in the game draws it now; only its test uses it. As an unlit silhouette its per-voxel tone picks would not show |
| Wolf-head icon | **No.** Brian's menu icons (`src/skin/assets/menu`) and the pixel grids in `boards/art.tsx`, `rooms/penArt.tsx`, `components/eventArt.tsx` have none. The plan forbids inventing it: needs Brian's art or his yes to a drawn grid |
| `raidHowl`, `raidTick`, `fleece` sounds | **No**, and the game has no sound files to be missing: all are written in code. Needs his yes to synthesised voices |
| A "gain wool" animation | **No** (there is no gain, A1) |

## D. Numbers worth knowing before deciding

- A round today, default settings (2 turns each), 4 sheep, round 3+ (5 s turns): 8 turns of about 3.5 to 5 s, roughly
  35 to 45 s. The plan's raid adds about 18 s (1.6 + 10 + 1 + up to 4 + 1.5): **40 to 50% longer rounds** once turns are
  short. On "Normal" that is the main cost, as the plan says.
- The race is a 10 s chain sprint while the main game's turns have shrunk to 5 s; a hard bot under the plan's numbers
  writes its first word at 1.4 to 2.4 s and one every 1.2 to 2.2 s, so 4 to 6 words in 10 s. Whether an average child
  typist beats three medium bots a quarter of the time is exactly what the R1 balance run must answer.

## E. Questions for Brian (each blocks R1)

1. **Wool going to the winner** reverses his 2026-11-13 "nobody gains wool". Reverse it for raids, or destroy only?
2. **The gap**: the plan's "after turn 2, 3 or 4 of 5" does not match rounds of `turnsPerRound` x sheep. Suggested: after
   a seeded turn between a third and two thirds of the round's turns.
3. **Points** no longer exist. Tie-break and bot targeting go: chain time, then lowest wool, then seeded draw; bots
   target revenge, then most wool, then seeded draw. Decision 6 (point bonus) is dropped. Agreed?
4. **Where raids run**: client-only now means Custom game offline; anything with other people or the queue is a server
   change. Build the server part with the engine (it shares `src/engine`, so it is cheap), or Custom game only?
   And ranked: raids off?
5. **Assets**: a wolf-head icon (his drawing, or may one be drawn as a pixel grid?) and three synthesised sounds.
6. **Text**: add lines to the French swap files the way every other screen does, instead of the plan's keyed files?

I recommend answering 1 to 4 before R1, because each one changes the engine's data and its tests. 5 and 6 can wait
until R2/R3.
