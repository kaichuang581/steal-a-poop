# Wolf Raid, R4: the setting, the French, the results lines and the revenge tag

2 December 2026. Kai: "lower the bot aims, then do R4"; asked whether lowering was meant (it makes the bots weaker), Kai
chose "Raise the caps". The plan is [PLAN_WOLF_RAID.md](PLAN_WOLF_RAID.md).

## The bots' aims, raised

`BOT_RACE.aim` in src/engine/raid/raidConfig.ts: easy 2 to 5 (was 1 to 3), medium 3 to 8 (2 to 5), hard 4 to 10 (3 to 6).
Balance at 15 s, 2000 raids each (`npx vite-node tools/raid/balance.ts -- 2000 <level>`), the person's share:

| Bots | Typist | Before (R3) | After |
|---|---|---|---|
| Easy | slow / average / fast | 32.2% / 91.8% / 100% | 31.7% / 91.7% / 100% |
| Medium | slow / average / fast | 16.9% / 84.0% / 99.8% | 13.3% / 82.0% / 99.8% |
| Hard | slow / average / fast | 0.5% / 53.1% / 98.5% | 0.5% / 48.8% / 98.3% |

Raising the caps moved little, as expected: at the game's own answer times (medium 3 to 7 s a word) a bot reaches only
2 to 5 words in 15 s, so the clock, not the aim, stops it. The plan's target (an average child beats medium bots a
quarter to a third of the time) is still far off. The levers that would move it are the race's length
(`RAID_SECONDS`) and the bots' speed in the race (`BOT_RACE.first` / `between`), both Brian's to set after a playtest.

## What was built

- **The setting** (plan 4.1): a "Raids" row in the Custom game sheet (SetupSheet's rows, PaintedHome.tsx): Off, Rare,
  Normal, the hint "A wolf howls and sheep race to fleece each other". It is one of the rules Custom shows, beside
  turns, wool and twists, as the plan puts it beside the lobby's rules; on the default sheet it would have made the
  rows scroll by 11 to 27 px on a computer and cut the hint. The row's name is "Raids", its spoken label "Wolf raids":
  "Wolf raids" does not fit the 116 px name column. Its icon is the lantern, standing in for the wolf head the plan
  names (none exists; Brian's to draw). The choice is kept with the table's rules (`settings.game.raids`) and carried in
  a save code (src/lib/savecode.ts; anything but off, rare and normal is dropped). "Sit down" says ", no raids" when
  they are off. Rooms, the queue and ranked still have none (the server's engine; not decided).
- **The revenge tag** (plan 1.10): the engine keeps the last raid's victim in `raidLog.revenge` from its fleece until
  the next raid ends (then that raid's victim, or nobody). The table shows a small barn-red "wants revenge" over that
  sheep's name tag, in the tag's own shape (src/skin/raid/raid.css, `.rd-revenge`), not on a frozen sheep. Only a tag.
- **The results lines** (plan 1.10): "Raids won" and "Times fleeced" tiles on the game's scoreboard, only when the game
  had raids.
- **French** (plan section 5): every line the raid shows is in public/i18n-fr.json or i18n-fr-patterns.json.
  "Off" keeps the game's existing "Désactivé", so "Normal" stays "Normal" (singular) beside it, not the plan's plural
  "Normaux". "1  Maple (3 wool)" reads "1  Maple (3 laine(s))".

## Checks

Type check, `npm test` (226 files), the build and the size check pass. Tests: src/engine/raid/__tests__/raidGame.test.ts
(the revenge tag through a second raid), src/lib/__tests__/savecodeRaids.test.ts, src/skin/raid/__tests__/raidText.test.ts
(a French line for every raid line; no English line says "shear"). In a browser (development build, software
rendering): the row at 1440 x 900, 1280 x 720 (French) and 390 x 844; a raid won, the fleece, the tag (pictures in r4/)
and the results tiles, desktop and phone; no page errors.

## Open, for Brian

- The balance above. - The wolf-head icon. - Rooms, the queue and ranked. - The phone board's share of the table (R3).
- Pre-existing and not the raid's: the Custom sheet's "Length", "Custom", "About 7 min", "You and five farm sheep",
  "Wool" and its hint, and "Sit down"'s summary are still English in French.
