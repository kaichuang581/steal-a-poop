# Wolf Raid, the look: a new wolf, how it moves, and the chomp

Written 4 December 2026 against the build shown on "Wolf Raid, Refined" (shipped to `main`). Save this pack as `docs/raid/look/` in the repo. It is a plan on top of that build, not a restart.

## What Brian asked for (4 December 2026)

1. An in-depth plan for the raid as built. It should not only look better: it should be more refined and well made in how it is put together.
2. Not once a round. Make it a chance of happening: a friend finds it slightly too frequent.
3. A bug: letters you typed in the raid and did not enter stay in the normal round, cannot be deleted, and are stuck there.
4. Focus on the look only: how it moves, what the wolf looks like, the chomp. Only a short note about the bug.

**How "more refined and well made" is read here.** Three things: how the wolf is built (its body, joints and proportions), how each movement is built (a wind-up, the action, a follow-through, and paws that never slide), and how each moment is staged (one thing to look at, and nothing in front of it). It is not a rewrite of the game's code.

## What this pack does

| Ask | Answer |
|---|---|
| What the wolf looks like | A new wolf, given as data: 100 boxes on 22 bones, in the game's own warm greys. Nobody models anything by hand (file 02) |
| How it moves | 13 poses, three walks and 8 clips, given as data, with every paw solved to the ground (file 03) |
| The chomp | The fleece restaged as one side-on chase: wind-up, one spring, jaws wide, the chomp, a tug on a strand of wool, the snap, two proud chews (file 05) |
| Refined, well made | Every moment gets a shot with a frame the wolf must stay inside, so nothing covers it; 58 flaws found on the build's pictures are listed and fixed (files 01, 04, 06) |
| A chance, not once a round | Each round, a coin flip decides whether a wolf comes (file 07, section 1) |
| The stuck letters | A short note: what must happen, where to look, and a test (file 07, section 2) |

*An example of the difference.* Today, at the fleece, the camera looks at the victim's rump: the wolf's head is behind the sheep's hat, and a name tag sits on top of it. In this plan the sheep hops round to run, the wolf lands behind it, and the camera stands to the side: you see the wolf's jaws open, snap shut on a puff of wool, pull it into a strand, and the sheep's face the whole time.

## What does not change (binding)

- Every rule of the raid and of the main game.
- Every length of time in the raid's settings. The clips here fit inside them (file 03, section 6).
- Every sound file. Two cues move to match the pictures (file 04, section 8): when they play, not what they are.
- The sheep's model. **The sheep is never shown shorn.** The wool the wolf takes is a puff that stands up on its rump for the fleece and is not part of the sheep.
- The raid's engine files stay fenced. The fence is opened for one change only: the schedule (file 07, section 1).
- The interface keeps the table's own pieces (alarm band, word bar, name tags, ribbon). Only their raid state changes. The main game's own states are not touched.
- The game's text never says "shear".

## Contents

| File | What it holds |
|---|---|
| `01-what-is-wrong-today.md` | Every flaw found on the build's five pictures, numbered, with the file that fixes it |
| `02-the-wolf.md` | The wolf: its look, its size, its paints, its 22 bones, its eyes and mouth, and how the data gets into the game |
| `03-how-it-moves.md` | The rules of its movement, the poses, the walks, the small signs of life, the clips, and what the sheep do |
| `04-the-raid-staged.md` | Each moment of the raid: what happens when, the shot, the light, the small effects, the two sound cues |
| `05-the-chomp.md` | The fleece, 10 ms at a time |
| `06-interface.md` | The alarm band, the word bar, the name tags, the seat panel, the ribbons, the pick row, phones |
| `07-chance-and-the-stuck-letters.md` | The chance of a raid; the note on the bug |
| `08-run-order-and-checks.md` | Eight steps, the checks, what Brian did not ask for, his open choices, the prompt for Claude Code |
| `data/wolf.json` | The wolf: bones, pivots, 100 boxes |
| `data/poses.json` | The 13 poses and the meaning of every number in them |
| `data/clips.json` | The walks, the clips, the signs of life, the sheep's moves, the wool |
| `data/palette.json` | The new paint row, every paint used, the light targets |
| `data/pixel-art.json` | Eight pixel grids for the interface |
| `data/checks.json` | What `tools/checks.py` measured |
| `reference/` | 10 pictures drawn from the data; the build's five pictures and ten close-ups in `build-today/` |
| `tools/` | The code that made the data, the pictures and the checks |

## Which source wins

1. **The data** for every box, pivot, angle, time and colour.
2. **The text** for behaviour, and for anything the data does not hold.
3. **The pictures** last. They show where things are, how big they are and which paint they take. They were drawn by a simple renderer: the game's own lights, corner shading and soft edges will look better.

If two of these disagree, stop and say so.

## What was checked for this pack

| Check | Result |
|---|---|
| Every picture comes from the data | `tools/pictures.py` draws all ten from the same tables (`wolf_def.py`, `poses.py`, `gait.py`, `chomp.py`) that `build_data.py` writes the JSON from |
| No two parts flicker | 0 faces of different parts lie in one plane, one over the other, in different colours |
| The style rules | 6 materials (the limit is 6), all from `LADDER` plus one new row made by the ladder's own arithmetic; every box is whole cells |
| Paws reach, nothing sinks | In all 13 poses, in 48 frames of each walk, and at every 10 ms of the staged fleece, every planted paw reaches its place and nothing dips more than 0.3 of a cell under the ground |
| The bite lands | At 820 ms of the staged fleece the jaws are 0.15 of a cell from the puff's middle |
| The howl fits its frame | At 1152 x 720 the wolf's box is 358 to 678 across and 235 to 514 down, inside the frame of 264 to 888 and 212 to 536 |
| The new paint row | This pack's ladder arithmetic was tested on five of the game's rows first; it gives the same colours to within 1 in 255 |

## What could not be checked here, and must be in the game

- **The sheep's size.** No sheep data was at hand. The pictures use a stand-in 15 cells tall, measured from the build's pictures. File 02, section 2 has the rule and the stop.
- **Today's wolf**: how its bones, walks and clips are coded. Step W0 reads it and reports before anything is built.
- **The barn**: where the door, the ring and the walls are. Every shot is given as a frame on the screen and a rule for the camera, not as a place.
- **The game's light** on the new paints (file 04, section 6 has the targets).
- **Speed**: triangles, draw calls, frame time.
- **The lengths of the raid's moments.** The clips assume 1,600, 10,000, 1,000, 4,000 and 1,500 ms. If the settings differ, file 03, section 6 says what to do.
- **The stuck letters.** The cause was not seen; file 07 gives two places to look and says they are guesses.

## Running the tools

Python 3 with Pillow and NumPy. From `tools/`:

```
python3 build_data.py     # writes data/wolf.json, poses.json, clips.json, palette.json, pixel-art.json
python3 checks.py         # writes data/checks.json
python3 pictures.py       # draws reference/*.png (the last sheet needs reference/build-today/)
```
