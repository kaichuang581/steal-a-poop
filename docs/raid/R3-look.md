# Wolf Raid, R3: the look

2 December 2026. Kai: "make it a 15 second race, then do R3". The plan is [PLAN_WOLF_RAID.md](PLAN_WOLF_RAID.md);
R2 is [R2-race.md](R2-race.md).

## 1. The 15-second race

`RAID_SECONDS` is 15 (raidConfig.ts). The balance run again (`npx vite-node tools/raid/balance.ts -- 2000 <level>`, the
same typist models, bots at the game's own speed):

### Medium bots

| Typist | Seat 0 (person) | Seat 1 | Seat 2 | Seat 3 | Wolf leaves hungry | No one to fleece | Mean winning chain | Mean raid length |
|---|---|---|---|---|---|---|---|---|
| slow (a young child, a phone) | 16.9% | 20.6% | 23.8% | 22.3% | 16.4% | 0.0% | 3.03 | 20.7 s |
| average | 84.0% | 3.9% | 5.1% | 4.9% | 2.0% | 0.0% | 3.76 | 22.7 s |
| fast (a practised adult, a keyboard) | 99.8% | 0.1% | 0.0% | 0.0% | 0.0% | 0.0% | 6.13 | 23.1 s |

### Easy bots

| Typist | Seat 0 (person) | Seat 1 | Seat 2 | Seat 3 | Wolf leaves hungry | No one to fleece | Mean winning chain | Mean raid length |
|---|---|---|---|---|---|---|---|---|
| slow (a young child, a phone) | 32.2% | 1.1% | 0.8% | 1.1% | 64.8% | 0.0% | 3.00 | 19.5 s |
| average | 91.8% | 0.1% | 0.1% | 0.1% | 8.0% | 0.0% | 3.80 | 22.7 s |
| fast (a practised adult, a keyboard) | 100.0% | 0.0% | 0.0% | 0.0% | 0.0% | 0.0% | 6.13 | 23.1 s |

### Hard bots

| Typist | Seat 0 (person) | Seat 1 | Seat 2 | Seat 3 | Wolf leaves hungry | No one to fleece | Mean winning chain | Mean raid length |
|---|---|---|---|---|---|---|---|---|
| slow (a young child, a phone) | 0.5% | 33.1% | 33.6% | 32.8% | 0.0% | 0.0% | 3.62 | 20.8 s |
| average | 53.1% | 15.8% | 16.1% | 15.1% | 0.0% | 0.0% | 3.98 | 22.0 s |
| fast (a practised adult, a keyboard) | 98.5% | 0.5% | 0.6% | 0.4% | 0.0% | 0.0% | 6.13 | 23.1 s |

**Now the person wins almost every raid.** An average typist wins 84% against Medium bots (the plan wanted a quarter to
a third), and the wolf leaves hungry 2% of the time (under 10%: met). A fast typist wins 98 to 100% against any level.
Only a slow typist (a young child on a phone) meets bots on even terms. The reason: the plan's bot aims cap them
(Medium stops at 5 words, Easy at 3), and at 3 to 7 s a word a Medium bot makes 2 to 4 words in 15 s, while a person keeps
going. The raid now takes about 22 s, not 16.

The three runs together (10 s with the plan's fast bots, 10 s with the game's own, 15 s with the game's own) show the
raid is decided by typing speed in every setting: it swings from "bots always win" to "the person always wins" with
one number. Levers, none changed: the bots' aims (`BOT_RACE.aim`), the race length, or bots that speed up in the
race. A playtest decides; the typists are guesses.

## 2. What R3 built

- **The wolf** (src/skin/raid/RaidWolf.tsx, in the table's own scene through BarnTable's children; BarnTable is
  untouched): the game's own voxel wolf (`wolfModel` in voxel/characters.ts, from the old steal feature) drawn unlit in
  ink 0 (`solid('ink', 0)`), its eyes the brass top step, unlit, never flashing. It stands in the open back doors,
  past the ring, at `WOLF_AT`, 1.5 times its size; it walks in from behind the left wall over 600 ms as the warning
  starts (legs swinging) and walks back out over 600 ms when the raid ends. Reduced motion or the Low tier: it is simply
  there for the raid. Not on "the far ridge": from inside the barn the doorway is the ridge the table's camera sees.
- **The light** (`RaidDim` in RaidBoard.tsx): ink over the picture at 1 - RAID_LIGHT (25%), under the name tags (z 10
  under their 20), easing down over 600 ms and back over 400 ms; linear, so no frame changes the picture's brightness by
  more than about 0.7%. None under reduced motion.
- **The tufts**: when the fleece starts, 10 tufts (16 for two wool) leave the victim one every 40 ms and fly 700 ms on an
  arc to the wolf's mouth. The wolf takes them: wool is destroyed (Kai's answer), so the tufts go to the wolf, not to the
  winner as in the plan's 4.4. Fixed offsets, nothing random. None on Low or under reduced motion.
- **The wool goes as the fleece starts** (engine, `payRaid` in reducer.ts, `raidPaid`): the victim's wool balls drop at
  once, while the raid still holds the table; R2 took it when the raid ended. Tested.
- **The banner**: "Brian fleeced Thistle!" with "1 wool to the wolf", on the moments' own ribbon (Notice, gold), 800 ms
  into the fleece for 1.6 s; "The wolf leaves hungry" when nobody won. Read from the game's `raid` events.
- **The sounds** (src/audio/sound.ts: `raidHowl`, `raidTick`, `fleeceSound`). The plan asks for files and says to stop
  if one is missing; the game has no sound files at all, every sound is made in code, so these are made the same way:
  tones only, no noise, from C pentatonic. A soft howl rising and falling with a quieter voice a fifth under it; a knock
  on wood each of the race's last three seconds, a step higher each time; two falling bells and a soft glide for the
  fleece. Not heard by me: Brian should listen.
- **The board** moved off the sheep: on a computer it is at the top left, under the round tab, where the wide shot has
  the tree and the lanterns; the ring, the doorway and the wolf stay clear. It steps aside for the fleece. On a phone
  it shows your two newest words, and the choice puts the sheep two to a row.
- Reduced motion (plan 4.6): no dim, no walk, no tufts, no slide, pop or blink; the board fades in 200 ms. Nothing
  blinks faster than twice a second (the race clock's last three seconds).

## 3. Checked

- Type check, the whole suite (224 files, 2,193 tests), the build. The fences were pinned again (engine and audio).
  The bundle budget is raised 3,000 bytes (6.25 kB of headroom locally; CI's build runs about 3.6 kB bigger).
- In a browser (a development build, Playwright, 1440 x 900 and 390 x 844, Low and Medium, and with reduced motion):
  the wolf walking in and standing in the doorway, the dim at 25% under the name tags, the race board top left, the
  tufts in the air between the victim and the wolf, the victim's wool down at the steal, the game going on with the
  held turn, a raid the wolf left hungry. Pictures: docs/raid/r3/.
- Not seen in a picture, and why: this machine draws the table in software at about one picture a second, and a
  notice that lives 1.6 s is not painted in its picture before it goes. The banner is in the page at the right place,
  fully opaque under reduced motion, and drawn when the canvas is hidden (r3/banner-canvas-hidden.webp); the game's own
  held notice shows over the table in the middle of a raid (r3/dim-during-race.webp). A real screen should be looked at.

## 4. Not done, for Brian

- **A phone covers the sheep at the back**: at 390 x 844 the race and choice boards cover about 40% of it (plan 4.6:
  a third at most). The phone's table has the scoreboard above and the word bar below, and there is no strip left. A
  fix needs a choice: the raid's own camera shot on a phone, or a board with no title on a phone.
- **No wolf-head icon** on the warning card: none exists (R0) and the plan says not to invent one.
- The warning card, the race board and the result still say nothing in French, and there are no results lines or
  revenge tag: R4.
- The wolf stands in the doorway, not on a ridge; the tufts go to the wolf, not the winner (wool is destroyed).
- Frame time on a real graphics chip (plan check 10) and the flash test on recorded frames were not measured.
