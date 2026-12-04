# 06. The interface

See `reference/pixel-grids.png` and the close-ups in `reference/build-today/`. The grids are in `data/pixel-art.json`.

Sizes are px at `--u` = 1 on a 1440 x 900 screen. The kit is the one already built (`PLAN_HOME_UI.md`; `PLAN_LEADERBOARD.md` section 4; `PLAN_PEN_LOBBY_POLISH.md` section 2). A grid is only ever drawn at a whole multiple of its size, and never turned.

## 0. What stays

The raid speaks through the table's own pieces: the alarm band, the word bar, the name tags, the ribbon. That was the right call and it stays. **Only their raid state changes here. If the same fault exists in a normal turn, list it in the pull request and leave it.**

Three things go: the 2D husky face (flaw A13), the hazard tape (C1) and the navy cards (C21).

## 1. The alarm band

| Part | Today | Now |
|---|---|---|
| Height | 132 | **104.** Its top edge stays where it is |
| Edges | Hazard tape: pairs of slanted strokes | One step of `--ink`, then one step of `--ember`, along the top and the bottom. Nothing else |
| The ends | 275 px of empty navy each side | **A claw rake at each end:** the `claw-rake` grid at 3 px (45 x 24) in `--ember`, its outer edge 56 from the screen's edge, centred top to bottom; the right one mirrored |
| The portrait | A husky face on a tile tilted 3 degrees | The `wolf-portrait` grid at 4 px (64 x 64) on a 72 x 72 `--ink` tile with a 2 px `--ember` frame and pixel corners. **Level** |
| The tag | "WOLF RAID", spaced capitals | "Wolf raid": sentence case, Nunito 800, 11.5, no extra letter spacing, on the same `--ember` tag, 22 high |
| The title and the line under it | | As today |
| The letter's label | "RAID LETTER", spaced capitals | "Raid letter": Nunito 800, 12, `--lantern-hi` |
| The content | Centred on the screen | Centred on the table's middle column, the same line the word bar is centred on |
| The seat panel | The band lies over it | While the band is up the panel slides 24 to the right and fades out over 120 ms. It returns as the band leaves |
| The chip at the top left | Says what the band says | Hidden while the band is up |

**How it comes and goes.**

| At (ms of the warning) | What |
|---|---|
| 0 to 160 | The band grows from its middle line to 104 high, by `out` |
| 100 to 220 | Its content fades in |
| 120 to 300 | Each claw rake is drawn in from left to right, a column at a time: three scratches |
| 1,600 | The content fades over 80 ms; the band closes to its middle line over 140 ms, by `in` |

The letter tile turns over when it does today.

## 2. The word bar, in the raid

| Part | Today | Now |
|---|---|---|
| "Starts with" | Spaced capitals in pale grey on the floor: about 1.9 to 1 | Sentence case, Nunito 800, 13, `--wool`, with a 2 px `--ink` outline all round. It then passes 4.5 to 1 on any floor |
| **The letters you type** | Hollow orange outlines: about 1.5 to 1 | **Solid:** `--wool-hi`, with a 2 px `--ink` outline all round and a 4 px `--ink` drop under them (the recipe of Counting Sheep's rising count). Same size as today |
| The letter you must start with, before you type | A hollow outline | Solid `--lantern-hi`, with the same outline and drop |
| "type ahead…" | Bare text, over the wolf in the warning | On an `--ink` tag, 26 high, Nunito 800, 13, `--frost`. (The wolf is no longer under it: file 04, section 1) |
| "to play" | White on the floor: about 4.0 to 1 | Nunito 800, 13, `--wool`, with the 2 px `--ink` outline |
| The chain row's words | Only the newest word's last letter is lit | **In every word the first letter and the last letter are `--lantern-hi`;** the letters between are `--wool`. You can read the chain's rule off the row: each word's last letter is the next word's first |
| Between two words | A small triangle | The `chain-link` grid at 2 px (18 x 8) in `--frost`, 6 px each side |
| A new word | Appears | Its chip slides in 12 px from the right over 120 ms, and the row closes up |
| "Chain 4" | | As today. The number grows to 1.25 times and back in 120 ms each time it rises |
| **The fuse** | A 3 px line, about 1.7 to 1 | A groove 6 high: `--ink` with one step of `--night-3` along its top. The fill is `--lantern`, and `--ember` in the last 3 seconds. It does not blink |
| The wolf on the fuse | The husky face | The `wolf-head-small` grid at 2 px (22 x 18) at the fill's end. It hops 2 px on each whole second (60 ms up, 60 down) |
| The sheep on the fuse | | As today. In the last 3 seconds it shivers 1 px side to side, changing every 80 ms |
| At zero | | The wolf's head reaches the sheep's: show `wolf-head-snap` for 160 ms, then `wolf-head-small` again. A small echo of the chomp to come |
| Letters left unsent when the race ends | They stay, stuck (the bug) | They fall away: each drops 14 px and fades over 160 ms, 20 ms apart, from the left. Then the bar is empty and works (file 07, section 2) |

**The chain row and the spinner (flaw C10)** are kept apart by the camera, not by the row (file 04, section 2).

## 3. The name tags

| Part | Today | Now |
|---|---|---|
| The chain count | A 16 px box, the smallest thing on the tag | A tile 22 high and at least 22 wide; the number in Fraunces 800, 15. Its colours as today |
| A sheep with no words yet | No box, so the tag changes width when its first word lands | The tile shows 0 from the race's first frame |
| When a count rises | | The tile grows to 1.25 times and back in 120 ms |
| The leader's tag | Lit | As today |
| **During the choice** | Nothing says which sheep a card is | On each sheep that can be picked, the small icon at the tag's left end becomes its ear tag's number: a 20 x 20 `--lantern` square with pixel corners, the number in Fraunces 800, 14, `--ink` |
| Losing a wool | | At 1,150 ms of the fleece one wool mark rises 10 px off the tag and fades over 200 ms |
| **A tag on the wolf** | Tansy's tag covers its face; Nettle's sits on its head | **Never.** In any moment of the raid, when a tag's box touches the box round the wolf's head (grown by 12 px), that tag slides to below its sheep's feet over 120 ms. It returns when the two have been apart for 300 ms |

## 4. The seat panel

| Part | Today | Now |
|---|---|---|
| Under the band | Half hidden | Slides away (section 1) |
| Each row's second line, in the race | A dash | **The sheep's chain as pips:** one 6 x 4 `--lantern` pip for each word, 2 apart, up to 10; then "+3" in Nunito 800, 10, `--frost`. A sheep with no words shows nothing |
| The leader's row, in the race | | A 3 px `--lantern` bar down its left edge |
| Each row's second line, in the rest of the raid | A dash | Empty |

## 5. The ribbons

| Part | Today | Now |
|---|---|---|
| The icon tile | Tilted about 4 degrees; the husky face | **Level.** The `wolf-head-small` grid at 2 px |
| The chip ("A chain of 4", "1 wool to the wolf") | Under the ribbon, so ribbon, chip, hanging sign and name tag stack in one column | **On the ribbon's own line:** an `--ink` tag 26 high, 8 px after the ribbon's notched end, centred on the ribbon's height. Ribbon and tag are centred together where the ribbon is centred today. The whole thing is 48 high and never reaches the hanging sign |
| The fleece ribbon's sunburst | Smooth orange triangles | **Removed** |
| When the fleece ribbon comes | During the bite | At 1,200 ms of the fleece, after the snap. It drops 12 px into place over 160 ms, by `back` |
| The teal sliver at its right end | A drawing fault | Found and fixed |
| The names on it | Maple and Juniper, with Brian, Clover, Nettle and Tansy seated | The seated sheep's names. If the picture was test data, say so in W0 |
| "The wolf leaves hungry" | | The same rules: level tile, no burst |

## 6. The pick row: ear tags, not cards

**The idea.** Farm sheep wear numbered tags in their ears. The winner picks a sheep by its ear tag: "number 2". It belongs to this game and to no other, and it is not another blue card.

*An example.* Brian wins. Three orange ear tags drop into a row at the bottom: 1 Clover, 2 Sorrel, 3 Tansy. In the barn each of those sheep's name tags now starts with the same number. Brian moves over tag 2: it rises, the wolf's head turns to Sorrel, a small pool of moonlight lands on Sorrel, and Sorrel shivers. He presses 2.

**One tag.** The `ear-tag` grid at 4 px (96 x 88): a tag with a neck and a punched hole.

| Part | Value |
|---|---|
| Its paints | Face `--lantern`; the lit top row `--lantern-hi`; the two bottom rows (its side) `--lantern-lip`; the outline and the hole `--ink` |
| The number | Fraunces 800, 26, `--ink`. 12 from the tag's left edge, its top 22 from the tag's top |
| The sheep's head | The sheep's own 2D head (the one on the cards today), 28 x 28, 10 from the right edge, its top 24 from the top. Different animals then look different |
| The name | Fraunces 800, 15, `--ink`, centred, its top 54 from the top; one line, at most 80 wide, ending in "…" |
| Its wool | The `wool-tuft` grid at 2 px (10 x 8), one for each wool, 4 apart, inside an `--ink` pill 14 high with 4 of padding, centred, its top 70 from the top |

**The row.**

| Part | Value |
|---|---|
| Where | Centred on the table's middle column; the tags' lower edges 56 above the screen's bottom (where the cards are today); 12 between tags |
| The prompt | "Choose a sheep to fleece" on an `--ink` tag 26 high (Nunito 800, 13, `--wool`), centred, 10 above the tags |
| The timer | 10 under the tags, as wide as the row: the fuse's groove (6 high, `--lantern`, then `--ember` for the last second), with no heads. The seconds at its right end as today |
| Coming in | Each tag drops 12 px into place over 180 ms, by `back`, 50 ms after the one on its left. No swinging: a turned pixel tag is jagged |
| Pointer over, or key focus | The tag rises 4 px. Key focus also shows `outline: 3px solid var(--wool); outline-offset: 3px` |
| Pressed | Drops 4 px in 60 ms |
| Picked | The other tags fade to 40% over 100 ms; then the row leaves over 120 ms |
| Keys | 1 to 9 pick. Left and Right move the focus; Enter and Space pick. Anything today's cards do stays |
| Click area | At least 44 x 44 |
| "Fleeced you last time" (the tag the build already shows) | An `--ember` strip 16 high hung under that tag, overlapping it by 2, 16 narrower than the tag; the build's own wording in Nunito 800, 11, `--wool` |
| A sheep on its last wool | Shown after the others, 20 further on: the same grid with face `--night-3`, top row `--night-2`, side `--ink`; text in `--frost`; the `shield-small` grid at 2 px in place of the number. It cannot be focused or picked. Its name tag in the barn gets no number |
| When someone else is choosing | The build's "… is choosing…", on an `--ink` tag |

## 7. Phones

| Part | Today | Now |
|---|---|---|
| The band | Its title wraps to two lines; it takes 28% of the screen | 84 high. The title on one line at Fraunces 800, 22, shrinking to 18 before it may wrap (French runs longer). The portrait at 3 px (48 x 48). No claw rakes. The line under the title is left out if it would make a third line |
| The pick row | Cards wrap two and one | Tags at 3 px (72 x 66): number 20, head 22, name 13. At most 4 in a row, 8 apart. **Rows are balanced:** with `n` tags there are `ceil(n / 4)` rows, and no row has more than one tag more than another (5 is 3 and 2; 9 is 3, 3 and 3). No tag is alone on a row unless it is the only tag |
| The ribbon | Its chip lies on the far sheep's face | One line, as in section 5. If it is wider than the screen less 24, the tag goes under the ribbon's left end |
| The keyboard | Not shown in any picture | With the keyboard open, the word bar sits above it and every frame of file 04 is a share of the height that is left. Show this in the pull request |
| The seat chips wrapping three and one | | The table's own; not changed here (flaw C27) |

## 8. The grids

| Grid | Size | Drawn at | Where |
|---|---|---|---|
| `wolf-portrait` | 16 x 16 | 4 px; 3 px on phones | The band |
| `wolf-head-small` | 11 x 9 | 2 px | The fuse, the ribbons |
| `wolf-head-snap` | 11 x 10 | 2 px | The fuse at zero |
| `chain-link` | 9 x 4 | 2 px | Between the chain's words |
| `claw-rake` | 15 x 8 | 3 px | The band's ends |
| `ear-tag` | 24 x 22 | 4 px; 3 px on phones | The pick row |
| `wool-tuft` | 5 x 4 | 2 px | Wool on an ear tag |
| `shield-small` | 7 x 8 | 2 px | A sheep on its last wool |

The two wolf heads use the wolf's own paints (`data/pixel-art.json` names them), so the 2D wolf and the 3D wolf are one animal.

## 9. Wording

Only the case of three labels changes, in English and in French: "Wolf raid", "Raid letter", "Starts with". File 07 changes one hint in the lobby. Nothing else is reworded. List the French in the pull request for Brian to check.

## 10. Checks for this file

1. A 3x detail sheet, each beside today's close-up: the band whole and both its ends; the portrait; the word bar with nothing typed, with three letters typed, and with a chain of five; the fuse at 10, 3 and 0 seconds; a name tag at 0, at 4, as leader, and in the choice; the seat panel in the race; both ribbons; an ear tag at rest, raised, focused, pressed, "fleeced you", and last wool; the pick row with 1, 3, 7 and 9 tags.
2. **Contrast.** Every text in the raid passes 4.5 to 1 (3 to 1 for text of 24 px and more) against the lightest and the darkest thing it can lie on. Measure the word bar's text on the barn floor in the pool of moonlight and outside it.
3. **Nothing on anything.** A test at 1440 x 900, 1152 x 720, 390 x 844 and 360 x 640 with the keyboard open, through a whole raid: the band, the seat panel, the ribbon with its tag, the hanging sign, the pick row and the word bar never overlap one another; no name tag touches the wolf's head box.
4. The pick row by keyboard alone, and with a screen reader: each tag says its number, the sheep's name and its wool.
5. English and French at every size. No label in the raid is in capitals.
6. The kit's surface test passes on every new piece.
