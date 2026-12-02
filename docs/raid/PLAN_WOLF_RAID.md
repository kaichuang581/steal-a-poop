# Wolf Raid: a surprise chain race that fleeces a rival's wool (main game)

Written 30 November 2026. It changes the main game only. Counting Sheep, the Hunt, the Daily Table, Practice and the
Tutorial are not touched (section 1.9). Saved here word for word (tables set as Markdown); the R0 survey that answers
it is [R0-survey.md](R0-survey.md).

## What Brian asked for (30 November 2026)

An event that gives you a chance at a word combo: write as many words as you can. If you really complete the combo, you
steal a life from someone else, or destroy someone else's life.

Why: a friend said the game is fun at first but not as exciting as Krillion. The bar is a thing players talk about and
come back for. This plan adds one moment of surprise and one moment of choice to every round.

## The rule in one line

Once per round a wolf howls and everyone races at the same time to build the longest word chain in 10 seconds. The
winner picks a rival and fleeces them of wool (a life).

An example. Round 2, after the third turn, the lights dim and a wolf stands on the ridge. The card says "Raid letter: S".
Everyone types at once. Brian types SHEEP, PEN, NEST, TREE: a chain of 4 (each word starts with the last letter of the
one before). Alex gets 3, the bots get 2 and 3. Brian wins. He taps Alex's sheep. Wool tufts fly from Alex's sheep to
Brian's, Alex goes from 3 wool to 2, and the banner reads "Brian fleeced Alex!". The game then carries on with the next
turn as if nothing had happened.

## 0. Three things Claude Code must know before it starts

- The sheep is never shown shorn (standing rule, 21 November 2026). A raid takes wool from the lives meter, never from
  the model. The victim's sheep keeps its full coat on screen until it is frozen in ice, as the game already does when
  all lives are lost. The word is "fleece" in the game's text, never "shear" and never "naked".
- Do not model anything by hand (Claude Code is weak at it, Brian's words). The wolf is the game's own wolf model drawn
  as a dark unlit silhouette. If no usable voxel wolf exists in the repo, stop and say so (section 5.2).
- The game's voxel style and tokens apply (LADDER, solid(), the kit's slabs, Fraunces 800 and Nunito 800). No generic
  UI, no copied look from another game, no harsh colour contrasts, no blocky voxel clouds.

## 1. The rules, in full

### 1.1 The setting (the lobby's choices, Krillion-style)

A new row in the lobby's settings card (the one that already holds time per turn, rounds and lives): Wolf raids, three
choices.

| Choice | Meaning | Default |
|---|---|---|
| Off | No raids. The game plays exactly as it does today | |
| Rare | One raid in the whole game, in round 2 | |
| Normal | One raid in every round | Yes |

- With Off, the game must behave identically to today (section 7, check 1).
- The setting is stored with the other lobby settings and travels with them (saved, shown, shared in a room code if the
  others are).
- Not offered, and always off, in: Daily Table (its fairness depends on a fixed game), Practice, Tutorial, and Counting
  Sheep and the Hunt.
- Quick Game uses the lobby's setting like any game.

### 1.2 When a raid happens

A raid happens between two turns, never in the middle of one.

| Rule | Value |
|---|---|
| Which gap | At the start of each round that has a raid, pick one gap from the three gaps after turn 2, after turn 3 and after turn 4 of that round's 5 turns. Never before turn 1, never after turn 5 |
| How it is picked | With the game's seeded random source (the same one the twists use), so a recorded game replays the same. Never Math.random() |
| Players needed | At least 2 sheep still alive (not frozen). If fewer, the raid is skipped and nothing is saved for later |
| If the game would end first | The raid is skipped |
| Two raids in one gap | Never. One at most per round |
| The twist of the round | Independent of it. A raid may fall in a round with any twist |

### 1.3 The warning (1.6 seconds, no game time used)

| At (ms) | What |
|---|---|
| 0 | The turn clock is paused. The table's light eases down to 75% over 600 ms. The wolf silhouette appears on the ridge (section 5.2). The howl plays |
| 0 | A card, top centre, 92 px under the top bar (70 on phones), the game's own card component: icon wolf-head, title "A wolf is near!", second line "Chain words. The longest chain fleeces a rival" |
| 1,000 | The card changes to the raid letter: the letter large in a lantern tile, with "Raid letter" |
| 1,600 | The race begins |

The warning is the same for every sheep, including bots. Nothing in it is random per player.

### 1.4 The race (10 seconds)

Everyone races at the same time. No turn order.

The raid letter. One letter, chosen with the seeded source from A B C D E F G H I K L M N O P R S T W (never X, Z, Q or J,
the trap letters). Weight it as the game weights its start letters if it has weights (find them).

What counts as a chain. Each sheep builds its own chain.

- The first word must start with the raid letter.
- Each next word must start with the last letter of the word before it. (This is the game's own core rule.)
- Every word must pass the game's existing word check (the same dictionary, minimum length, language and rules as the
  main game, for English and French). Do not write a second validator.
- No word may appear twice in the same sheep's chain.
- Other sheep may use the same words. Nobody can block anybody.

A wrong word (not in the dictionary, wrong first letter, repeated): the tray shakes, the word is cleared, the chain is not
broken, and no wool is lost. A mistake costs only time. (This keeps the race fun and the stakes on the steal, not on
typos.)

What each player sees.

- Their own chain: a stack of word tiles, newest on top.
- A row of every living sheep's head with a number: how long that sheep's chain is right now. It updates live. The words
  themselves are never shown to others, so nobody can copy, and a number is enough to feel the pressure.
- The clock: a bar that drains over 10 s. In the last 3 s it blinks its outline twice a second (the game's last-3-seconds
  style, not a flash).

Input. The same typing tray and keys as the main game. Enter submits. A phone uses the same on-screen path the main game
uses.

### 1.5 The result

| Case | Result |
|---|---|
| The longest chain is 3 words or more | That sheep wins the raid |
| A tie for longest | The sheep that reached that length first wins. Time is measured from the race start to the accepted Enter of the last word of the chain, from the game's own clock (the server's in a room) |
| Still tied to the millisecond | The sheep with the lowest wool wins; then the lowest points; then a seeded draw |
| The longest chain is under 3 | No winner. Banner "The wolf leaves hungry". Nothing is taken |
| Nobody entered a word | The same as above |

### 1.6 The reward: fleecing a rival

Who can be chosen. Any other living sheep with 2 or more wool. A sheep on 1 wool is protected: a raid never freezes
anyone. If nobody is eligible, the wolf leaves with nothing and the banner says so.

How many wool.

| Winning chain | Wool taken |
|---|---|
| 3 to 5 words | 1 |
| 6 words or more | 2 (but never more than the victim has less 1) |

Who gets it. The wool moves to the winner, but never above the lobby's starting wool (the lives the lobby set). Anything
above is lost. Example: Brian has 3 of 3 wool and fleeces Alex for 1: Alex loses 1, Brian stays at 3. Brian had 2 of 3:
Brian gains 1. So both of Brian's words are true: wool is stolen when it helps, and simply destroyed when it does not.

Choosing the target. 4 seconds. The winner taps a sheep (or presses its number key 1 to 7 on desktop, as on the table).
The eligible sheep glow; ineligible ones are dimmed with a small shield (protected). The other players see "Brian is
choosing…". If the time runs out: the eligible sheep with the most wool is chosen (tie: the highest points, then a seeded
draw).

Bots as winners choose with section 2.3.

### 1.7 What the raid never touches

- The shared pile, banking and stealing the pile, points, and the twists.
- The turn order and which sheep goes next: after the raid the game resumes exactly at the turn that was next.
- The turn clock: it was paused, so no turn is shortened.
- Round and game length. A raid adds about 18 s to a round (1.6 warning, 10 race, 1 result, up to 4 choice, 1.5 steal).
  Report the number; it is the main cost of the feature.

### 1.8 If a sheep is frozen by the raid

It cannot be. The 1-wool protection means a raid alone never takes the last wool. (The usual losses of wool in the main
game are unchanged.)

### 1.9 Where raids never happen

Daily Table, Practice, Tutorial, Counting Sheep, the Hunt. Their code and strings are not touched.

### 1.10 Ego and pride (Brian's second priority after fun)

- The banner names both players: "Brian fleeced Alex!". It stays in the game log.
- A victim's name gets a small ember tag "wants revenge" until the next raid ends. It is only a tag. It gives no bonus.
- The results screen of the whole game gains one line each: "Raids won: 2" and "Times fleeced: 1". No profile page
  change, no leaderboard change.
- No sound or text may mock the victim. Tone is playful, not cruel (the game is for children).

## 2. Bots

### 2.1 They race too

Each bot plays the raid with the game's existing bot word picker, limited to words that start with the bot's current
needed letter. It must not see any other sheep's chain.

### 2.2 How strong a bot is

Use the game's existing bot levels (find them; if there are three, use these numbers, otherwise scale to the levels that
exist).

| Level | Chain it aims for (chosen at random from the range) | Time to first word | Time between words |
|---|---|---|---|
| Easy | 1 to 3 | 2.4 to 3.6 s | 2.0 to 3.2 s |
| Medium | 2 to 5 | 1.8 to 3.0 s | 1.5 to 2.6 s |
| Hard | 3 to 6 | 1.4 to 2.4 s | 1.2 to 2.2 s |

A bot stops when it reaches its aim, runs out of time, or its picker finds no word. Times come from the seeded source. A
bot's chain count shows live like any sheep's.

### 2.3 How a bot chooses a target

In this order: (1) the sheep that last fleeced it (revenge); (2) the eligible sheep with the most points; (3) the eligible
sheep with the most wool; (4) a seeded draw. It thinks for 1.2 to 2.2 s, then "chooses" with the same animation as a
player.

### 2.4 Balance check

Simulate 2,000 raids of a 4-sheep game (one average human typist model, three Medium bots) with the engine and report the
win rate of each seat and the chance a raid ends with no winner. The target: the human wins about a quarter to a third of
the time, and "wolf leaves hungry" under 10%. Report; do not tune alone. Brian decides (section 9).

## 3. How it is built

Claude Code does not know this repo from this file. Step R0 is a read-only survey, and everything below says "find" where
it depends on the code. If what is found contradicts a rule here, stop and report.

### 3.1 The engine is pure

New folder src/game/raid/ (put it beside the main game's rules; if the code is split into client and server, put it where
both can import it).

| File | Holds |
|---|---|
| types.ts | RaidSetting (off, rare, normal), RaidPhase (idle, warning, race, result, choose, steal, done), RaidState, RaidEvent |
| schedule.ts | planRaids(setting, roundIndex, rng) returns the gap (2, 3 or 4) or none. shouldRaid(state) applies the players-alive rule |
| letter.ts | pickRaidLetter(rng, weights?) |
| chain.ts | canExtend(chain, word, validator): first letter, last letter, no repeat, the game's validator. Pure |
| result.ts | decideWinner(entries) with the tie rules of 1.5. woolToTake(chainLength, victimWool). eligibleTargets(...). transfer(...) with the cap |
| bots.ts | planBotRaid(level, rng) and pickBotTarget(...) |
| engine.ts | The phase machine. It takes the current time as an argument and has no timers and no Date.now() inside, so a recorded game replays the same |
| *.test.ts | Tests (section 7) |

### 3.2 Hooking it in

Find, and report in R0: the turn loop and the place between turns; where wool (lives) is stored and changed, and the
existing "lose wool" and "frozen" paths; the word validator; the bot module; the seeded random source; the lobby settings
and how they are saved and sent; the i18n files (English and French); the audio helper; the scene and the camera that
faces the sheep whose turn it is.

The hook is one call between turns: `if (raid.shouldStart(state)) pauseTurnClock(); startRaid()`. When the raid is done,
the clock resumes and the game continues. The main game's own functions are called, not copied.

### 3.3 Rooms

Rooms need the game server, which was not live as of 3 November 2026. This plan builds the engine so the server can run
it (the server decides the letter, accepts words with its own timestamps, and sends each sheep's count; a client never
decides a winner). Do not build the server here. Until Rooms are live, raids run in Quick Game and lobbies against bots.
In a room whose server does not support raids, the setting is shown as "Off" and is not selectable. Report in R0 what the
server code looks like today.

## 4. The interface

Sizes are px at --u = 1 on a 1440 x 900 screen. Use the kit already built (PLAN_HOME_UI.md, PLAN_HOME_CARDS_POLISH.md,
PLAN_PEN_LOBBY_POLISH.md): slabs, Boards, Wells, Tiles, the card component. Colours are the game's tokens, never hex.

### 4.1 The lobby row

One row in the settings card, built like the other rows (two fixed columns: a 116 label column with an ink icon tile 32,
then the controls). Label "Wolf raids" in Fraunces 800, 16, --wool, icon wolf-head. Three joined choice slabs (34 face
plus 6 side, 6 apart, equal widths): "Off", "Rare", "Normal"; the chosen one lantern, the others wool; Fraunces 800, 16,
--ink. The hint under the controls (Nunito 800, 12, --frost): "A wolf howls and sheep race to fleece each other".

### 4.2 The raid board

A Board from the kit, centred across the table, its middle 46% of the way down, so the table and the sheep still show
around it. Desktop: 460 wide. Phones: the window's width less 24, as a sheet at the bottom no taller than 62% of the
height.

| # | Part | Value |
|---|---|---|
| 1 | Title ribbon | The kit's title ribbon, ember: "Wolf raid!" |
| 2 | The raid letter | A lantern tile 64 face plus 8 side, the letter in Fraunces 800, 40, --ink, at the left; to its right "Raid letter" (Nunito 800, 12, --frost) |
| 3 | The chain | A Well, 5 tiles high at most. Each word is a row of 22 px wool tiles (Fraunces 800, 14, --ink). The newest word is on top and slides in from below over 120 ms. The last letter of each word is lantern, to show what the next word must start with. Older words dim to 70% |
| 4 | The typing tray | The main game's tray, unchanged |
| 5 | The race board | Under the chain: one chip for each living sheep, 52 wide, 8 apart: the sheep's head (the game's sheep-head grid at 3 px) and its count in Fraunces 800, 20, --wool-hi. Your own chip is outlined in --lantern. The count pops 1.25x for 120 ms when it rises |
| 6 | The clock | A bar 10 high under the chips, full width less 40, draining left to right: lantern until the last 3 s, then ember with the outline blinking twice a second |

Phones: tiles 18, chips 44, the letter tile 52.

### 4.3 The choice

The raid board is replaced by a card: "You won the raid!" / "Choose a sheep to fleece", with a 4-second bar. On the table,
each eligible sheep gets a ring in --lantern and its number; protected sheep get a small shield icon and are dimmed. Tap
or the number key chooses. Others see "Brian is choosing…".

### 4.4 The fleece (1.5 s)

| At (ms) | What |
|---|---|
| 0 | The chosen sheep is highlighted. The camera goes to the victim, then to the winner by 700 ms |
| 100 | 10 wool tufts (cream trimWhite cubes of 0.05, never random: fixed offsets) leave the victim's meter and fly along a flat arc to the winner's meter over 700 ms, one every 40 ms. With two wool, 16 tufts |
| 100 | The victim's wool meter drops by the game's existing "lose wool" animation. The winner's rises by the existing gain animation, or pops once if there is none |
| 800 | The banner: "Brian fleeced Alex!" for 1.6 s |
| 1,500 | The light eases back to 100% and the wolf leaves. The turn clock resumes |

The victim's model is never changed. Only the meter moves. No bare sheep, ever.

### 4.5 Wolf, light, sound

- The wolf: the game's own wolf model, drawn unlit in ink 0 (the dark shape technique of the moon show in
  PLAN_COUNTING_SHEEP_VOXEL.md), on the far ridge, behind the barn row. Its eyes are two cubes of --lantern-hi that do not
  flash. If there is no voxel wolf in the repo (the earlier sprite wolf was rejected), stop and ask Brian: do not model
  one.
- Light: the table's light eases to 75% in 600 ms and back in 400 ms. The window's average brightness never changes by
  more than 8% from one frame to the next, and nothing flashes.
- Sound (the game's audio helper): raidHowl at the warning, raidTick for each of the last 3 seconds, fleece at the steal.
  If a file is missing, stop and ask; do not substitute a beep.

### 4.6 Reduced motion and safety (binding, the game is for children)

With prefers-reduced-motion or :root.reduce-motion: no light dim (a plain 200 ms cross-fade of the board), no wolf
animation (it simply shows), no flying tufts (the meters change with a 200 ms fade), no pop. Nothing may blink more than
three times a second. The raid board never covers the sheep whose coat is shown on the table by more than a third.

## 5. Text (English and French)

Every line needs a French twin of matching meaning; list them in the pull request for Brian to check. Nothing is
hard-coded.

| Key | English | French |
|---|---|---|
| raid.setting.label | Wolf raids | Raids du loup |
| raid.setting.off / rare / normal | Off / Rare / Normal | Désactivés / Rares / Normaux |
| raid.setting.hint | A wolf howls and sheep race to fleece each other | Le loup hurle et les moutons se disputent la laine |
| raid.warn.title | A wolf is near! | Un loup rôde ! |
| raid.warn.sub | Chain words. The longest chain fleeces a rival | Enchaîne les mots. La plus longue chaîne tond un rival |
| raid.letter | Raid letter | Lettre du raid |
| raid.title | Wolf raid! | Raid du loup ! |
| raid.win.title | You won the raid! | Tu as gagné le raid ! |
| raid.win.sub | Choose a sheep to fleece | Choisis un mouton à tondre |
| raid.choosing | {name} is choosing… | {name} choisit… |
| raid.fleeced | {winner} fleeced {victim}! | {winner} a pris la laine de {victim} ! |
| raid.hungry | The wolf leaves hungry | Le loup repart affamé |
| raid.protected | Protected (last wool) | Protégé (dernière laine) |
| raid.revenge | wants revenge | veut sa revanche |
| results.raidsWon | Raids won | Raids gagnés |
| results.fleeced | Times fleeced | Fois tondu |

A note for the French: "tondre" means to shear. It is used here only in text, never as a picture. The English game text
never uses "shear".

## 6. Edge cases

| Case | What happens |
|---|---|
| A player leaves or loses connection during the race | Their chain stays counted for what they entered. If they win, the choice is auto-made as in 1.6 |
| A player is hidden (tab in the background) | The race clock is the game's clock. They simply score what they entered |
| The winner leaves before choosing | Auto-target as in 1.6 |
| The chosen sheep is frozen or gone before the steal | Choose again by the auto rule |
| Only 2 sheep alive | The raid runs. If the winner can take only the other sheep, it is auto-chosen with no choice screen |
| A raid in the last round, last gap | Allowed (the gap after turn 4); never after turn 5 |
| The game's twist changes the word rules of the round | The raid uses the normal rules, not the twist's |
| Language French | The validator, the dictionary and the letters are French. The letter list excludes the trap letters the game uses for French |
| A slow device | The race is not shortened. Only effects are dropped (Low tier: no tufts, no wolf animation) |
| The same game replayed from a recording | The same letter, same gap, same bot times, same result |

## 7. Tuning constants and checks

### 7.1 Constants (one file, raidConfig.ts; nothing else holds a number)

| Name | Value |
|---|---|
| RAID_SECONDS | 10 |
| WARNING_MS | 1600 |
| CHOICE_SECONDS | 4 |
| MIN_CHAIN_TO_WIN | 3 |
| BIG_CHAIN | 6 |
| GAPS_ALLOWED | after turn 2, 3 or 4 |
| RAID_LIGHT | 0.75 |
| WOOL_PROTECT_AT | 1 |

### 7.2 Checks

1. Off means unchanged. With raids Off, a recorded game (fixed words, fixed seed, fixed clock) gives the same record, to
   the millisecond, as before this plan: every word, bank, steal, turn, wool change and the result.
2. Unit tests of engine, schedule, chain, result and bots: the gaps (never before turn 1 or after turn 5); ties (earliest,
   then wool, then points, then seed); the 1-wool protection; the cap on transfer (3 of 3 stays 3); two wool for 6 or
   more; no target means no effect; a chain with a repeated word is refused; a wrong word does not break a chain.
3. A raid replayed from a recording gives the same letter, gap, bot times and result.
4. The pile, the points and the turn order after a raid equal those of the same game with no raid at that gap (a test
   that runs the two and compares them).
5. Strings: no hard-coded text; every key has English and French; no English line contains "shear".
6. The flash test and the reduced-motion list of 4.6.
7. The balance report of 2.4.
8. Screenshots at 1440 x 900 and 390 x 844 (keyboard open): the lobby row, the warning, the race at 0, 2 and 4 words, the
   choice, the fleece, "wolf leaves hungry", and the results line, each beside today's table.
9. No sheep is ever drawn shorn in any of those screenshots.
10. Cost: frame time within 1 ms of today's on the main game's table, with numbers in the pull request. Bundle: say how
    many bytes the main bundle changes.
11. The style lint of the game passes: no off-palette colour, no Math.random, no hard-coded hex.

## 8. Run order

One branch and one pull request for each step. ■ means: stop and wait for Brian. Branch from the tip of main's current
work, named raid/<step>.

| # | Step | What Brian sees |
|---|---|---|
| R0 | Survey (read-only). Report every item of 3.2, the state of Rooms, the bot levels, and whether a voxel wolf, the three sounds and the wolf-head icon exist. Change nothing. ■ | A one-page report |
| R1 | The engine and its tests, and the config. No screen changes. Setting is stored but has no effect yet | Green tests; the balance report |
| R2 | The race with bots, plain. The warning card, the race board, the result, the choice and the steal using the game's existing meters, with no wolf, no light change, no tufts and no sound. Quick Game only. ■ | A playable raid, to judge the rule first |
| R3 | The look. The wolf silhouette, the light, the tufts, the banner, the sounds, reduced motion. ■ | The raid as it will ship |
| R4 | The lobby row, the French, the results lines, the revenge tag. ■ | The finished feature |
| R5 | Tuning by Brian's playtest. Only the constants of 7.1 change | The final numbers |

R2 comes before R3 on purpose: if the rule is not fun in plain form, art will not save it, and nothing expensive has been
spent.

## 9. What Brian decides (defaults are used unless he says otherwise)

| # | Choice | Default | Other |
|---|---|---|---|
| 1 | How often | Once a round | Once a game; or only when the pile passes a size |
| 2 | The race | 10 s, chain of first letter then last letter | A fixed shared letter for every word (a "starts with S" rush); or words that contain the raid letter |
| 3 | Smallest winning chain | 3 | 2, or 4 |
| 4 | What the wool does | Moves to the winner, capped; the extra is lost | Destroyed only; or moves with no cap |
| 5 | Protection | A sheep on 1 wool cannot be chosen | Anyone, so a raid can freeze a sheep |
| 6 | Second place | Nothing | A small point bonus to the pile |
| 7 | Rooms | Off until the server is live | Wait, and build the server part with it |
| 8 | A win by a bot | The bot chooses with 2.3 | A random eligible sheep |

## 10. The prompt for Claude Code (one step per session)

```
You are doing one step of docs/raid/PLAN_WOLF_RAID.md (Wolf Raid, version 1). Step: R0.
1. With the Read tool, read CLAUDE.md to its last line, then docs/raid/PLAN_WOLF_RAID.md, every word. For visuals, also read
   PLAN_HOME_UI.md, PLAN_HOME_CARDS_POLISH.md and PLAN_PEN_LOBBY_POLISH.md for the kit.
2. Branch raid/<step> from the tip of main. For R0, change nothing: only read and report.
3. Make only this step's changes. Every number comes from raidConfig.ts, every colour from LADDER through solid() or from
   the kit's tokens, every string from the language files in English and French. If a number or an asset (the wolf model,
   a sound, an icon) is missing, stop and ask; do not invent it, model it or substitute it.
4. Run the checks of section 7 that this step touches. Put the screenshots, the numbers and anything you could not do in
   the pull request. Then stop and wait for Brian.
Never: change a rule of the main game, the pile, the turn order or the clocks outside a raid; draw a sheep shorn; use the
word "shear" in game text; use Math.random in the game; touch Counting Sheep, the Hunt, the Daily Table, Practice, the
Tutorial or Home; push to main.
```
