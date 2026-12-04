# 04. The raid, moment by moment

See `reference/howl-shot.png` and `before-and-after.png`. The fleece has its own file (05). Times are ms from the start of each moment; they are also in `data/clips.json`.

## 0. The rule: one shot, one frame, one thing to look at

Today the interface is drawn on the wolf, a name tag covers its face, and the bite happens behind a hat. That is what "not well made" looks like. In this plan every moment has:

- **one shot** (where the camera is);
- **one frame for the wolf**: a box on the screen that the whole wolf must stay inside for the whole moment;
- **zones the wolf never enters**: the alarm band, the word bar, the seat panel, the pick row;
- **one pool of light**, on the thing to look at.

**How a frame is given.** As shares of the screen: "23% to 77% across, 29.5% to 74.5% down". On a phone with its keyboard open, the shares are of what is left above the keyboard.

**How a shot is placed.** This pack does not know where the door, the ring and the walls are in the barn. So each shot is given as a rule (where the camera stands relative to the wolf) and a frame. Start from the rule, then shift and pull the camera until the wolf's drawn box fits its frame at every frame of the moment. Shift the picture the way Home does (a view offset), not by moving the set. **A test checks the frame** (section 10).

*An example.* In the warning the frame is the white box in `howl-shot.png`. The band is above it and the word bar below it. The wolf's ear tips, its tail and its paws are all inside the box, from the first frame of the howl to the last.

## 1. The warning: a howl inside the moon (1,600 ms)

**What you see.** Two amber eyes open in the dark beside the door. The wolf trots into the moonlight, sets its feet, dips its head, and throws it back: a black wolf shape inside a full moon. Its breath leaves its mouth in three small puffs. Then it drops low and its eyes open into a squint.

| At (ms) | The wolf | Else |
|---|---|---|
| 0 | Hidden in the dark, 26 cells to the right of the howl mark. **Only its two eyes are drawn.** They blink once at 90 ms for 60 ms | The table's light eases down as today. The band comes in (file 06) |
| 150 to 700 | The whole wolf is drawn. `trot` to the howl mark: 26 cells in 550 ms. A puff of snow at each paw | The pool of moonlight fades in on the mark over 300 ms |
| 700 | `stand`: it sets its feet | |
| 820 | The dip: `stand` with the body 1 lower, the neck −12, the head −8 | |
| 1,000 | `howl`, arrived at by `back`: the head goes a tenth too far and settles | **The howl sound starts here** (section 8) |
| 1,000 to 1,450 | Held. The jaw quivers. Breath puffs leave the mouth at 1,050, 1,200 and 1,350 | |
| 1,450 to 1,600 | Down to `stalk` by `inOut`. Eyes: closed until 1,500, then squint | The band leaves at 1,600 |

**The shot ("the door").**

| | Value |
|---|---|
| The camera | Inside the barn, looking out through the door, **low**: its eye 12 cells above the floor, tipped up about 3 degrees. Today it is lower still and looks up the wolf's chest |
| The howl mark | On the snow outside, in the moonlight, in the door's opening |
| The wolf's heading | **Side on to the camera, turned 22 degrees toward it.** The howl is read from its outline: muzzle, ears, chest, tail |
| The wolf's frame | Desktop: 23% to 77% across, 29.5% to 74.5% down. It fills about 39% of the screen's height. Phone: 6% to 94% across, 40% to 72% down |
| The moon | **A full moon stands behind the wolf's head and chest.** Its disc is 30% of the screen's height across. Its middle is on the line from the wolf's chest to its head, 62% of the way up. It is unlit, never hazed, far behind the hill, and shown only in this shot |
| The moon's model | The dream's `moonFull` if the repo has it (`PLAN_COUNTING_SHEEP_VOXEL.md`, file 03, section 6), in its own paint. If not, stop and ask. If the sky has its own moon in this shot, hide that one here |
| The door | Each door post is within the outer 20% of the screen. No flat wall is wider than 20% of the screen on either side (flaw B3) |
| Never in the wolf's frame | The band, the word bar's zone, the seat panel, any chip |

**Why the moon (flaw B1).** A grey wolf against night snow has no outline: today the two differ by 0.05 in lightness. A moon behind it gives the one picture everybody knows, and it works at the size of a phone.

## 2. The race (10,000 ms)

**What you see.** The wolf pads in through the door and prowls a circle inside the ring, low, its head turning to each sheep it passes. Each sheep leans back as it goes by. When a sheep's word is taken, the wolf's nearer ear flicks toward it. A pool of moonlight travels with the wolf.

| Thing | Rule |
|---|---|
| The way in | `trot` from the howl mark through the door until 30 cells from the circle, then `prowl`, joining the circle along its edge |
| The prowl circle | Round the ring's middle, in the free band between the spinner and the sheep: its radius is half-way between (the spinner's outer edge + 12 cells) and (the sheep's noses − 12 cells). Keep the direction the build walks today |
| The wolf | `prowl`, with `look_at` the nearest sheep and `ear_flick` at each word taken |
| The sheep | Lean back as its head comes within 24 cells (file 03, section 7) |
| The shot | **The table's own shot, as today.** One rule is added: the spinner's drawn box ends at least 16 px above the word bar's zone, so the chain row never lies on it (flaw C10). Do it with a view offset |
| The frame | The whole prowl circle is inside the picture, on desktop and on phones (flaw B13) |
| The pool of light | Under the wolf (section 6) |
| Paw puffs | Straw, at each landing (section 7) |
| The end | When time is up the wolf does not start another step (section 3) |

## 3. The result (1,000 ms)

**When someone won.** The wolf finishes its step where it is. That place is **its mark**. Its head turns to the winner, its body follows in two small steps, it sits, and it nods once: the winner gets to say whom it visits.

| At (ms) | The wolf | Else |
|---|---|---|
| 0 to 250 | Each paw finishes its own step; `stand` by 250 | The ribbon comes in (file 06) |
| 250 to 600 | The head turns to the winner (160 ms); the body turns to face them in two small steps | A second, small pool of light comes up on the winner |
| 600 to 850 | `sit`, arrived at by `back` | |
| 850 to 1,000 | A nod: neck −8, head −14 at 925, and back | |

**When nobody won.** `hungry`: it stands; its belly rumbles (the body shakes 0.4 of a cell, 14 times a second, from 200 to 500); its ears go flat and its tail curls under; and it scuttles out along the circle and through the door by `slink`, without looking back. The pool of light goes with it and is gone at the door.

## 4. The choice (up to 4,000 ms)

**What you see.** The wolf sits at its mark, tail sweeping the floor. As the winner moves over the ear tags, the wolf's head turns to that sheep, the small pool of light jumps to it, and that sheep shivers. With no tag chosen yet, the wolf looks at each sheep that can be picked in turn, 900 ms each. Once, at 1,200 ms, it licks its lips.

| Thing | Rule |
|---|---|
| The wolf | `wait`: `sit` with `look_at`, `tail_sweep`, `blink` |
| The tag under the pointer, or with the key focus | The wolf looks at that sheep. The small pool moves to it over 160 ms. It shivers |
| A sheep that cannot be picked (its last wool) | The wolf never looks at it. It gets no pool |
| Which sheep is which | During the choice each sheep's name tag shows its ear tag's number (file 06, section 3) |
| A bot chooses | The wolf looks at each sheep that can be picked for 400 ms, in seat order, and ends on the bot's pick |
| The shot | The table's own shot. The wolf's mark is on the prowl circle, so it is in the picture |
| Never on the wolf | A name tag (file 06, section 3), the pick row, a ribbon |

## 5. The fleece, and the way out

The fleece is file 05. After it:

| At (ms after the fleece ends) | The wolf |
|---|---|
| 0 | `proud`, the wool puff in its jaws. **The next turn begins on time; the wolf is scenery from here** |
| 0 to 180 | Turns toward the door with one hop of 1.5 cells; `carry` |
| 180 on | `trot` along the prowl circle to its point nearest the door, then straight out. The puff stays in its mouth. The pool of light follows and shrinks |
| At the threshold | One look back toward the ring: neck yaw 50, head yaw 30, over 200 ms |
| Then | Out into the dark. The body fades over 250 ms; the eyes are the last thing seen, and fade 300 ms later |

The camera does whatever the game does for the next turn. If the wolf's path would cross the sheep whose turn it is, it keeps to the circle and passes behind the spinner instead.

## 6. Light

**The fault today (flaws A2, B12).** The raid's light turns everything outside one small patch blue-violet, and the patch misses the fleece: the victim's wool measures L 0.58, lavender; its red hat L 0.30.

**The pool of moonlight.**

| | Value |
|---|---|
| What it is | One round patch of cool white light on the floor and on whatever stands in it, colour `#DDE6FF` (the dream's moonlight) |
| Size | 34 cells in radius, with a soft edge 10 cells wide. At the fleece: 40 |
| Where | Warning: the howl mark. Race, result, choice: under the wolf, following it 200 ms behind. Fleece: half-way between the wolf's head and the victim. Leaving: under the wolf, shrinking to nothing at the door |
| The small pool | 16 cells in radius. On the winner in the result; on the sheep the wolf looks at in the choice |
| How | Keep the way the build makes its pool today (W0 reports it). Change its place, size, colour and strength until the targets are met |
| Outside the pools | As dark and as blue as today |
| Coming and going | It fades in and out over 300 ms. It never jumps, except the small pool between two sheep (160 ms) |

**The targets.** Measured on a screenshot of the fleece at 820 ms, on faces that look at the camera (`data/palette.json`, `raid_light_targets`):

| Thing | Target | Today |
|---|---|---|
| The victim's wool | Lightness at least 0.80; colour strength at most 0.035 | 0.58, lavender |
| The victim's red hat | Lightness at least 0.44; strength at least 0.10; hue 15 to 40 | 0.30 |
| The wolf's coat | Lightness 0.40 to 0.52; strength at most 0.045 (a grey, not a blue) | 0.47, strength 0.051, blue |
| The wolf's mask | Lightness 0.62 to 0.76 | |
| Wool minus the wolf's coat | At least 0.30 | 0.11 |
| The wolf's coat against the floor behind it | At least 0.14 apart | |

**Shadows.** The wolf casts a shadow on the floor with the sheep's own settings. In the air its shadow stays on the floor under it: that is how the height of the spring is read.

**Safety (the game is for children).** From one frame to the next the picture's average brightness changes by at most 8%. Nothing blinks more than three times a second. Nothing flashes.

## 7. Small effects

All are cubes of whole cells in fixed patterns. None is random.

| Effect | What | When |
|---|---|---|
| Paw puff, in the barn | 3 cubes of `straw −1`, 1 cell each, hop 2 cells up and out from the paw and fall, over 240 ms | Each paw landing on the barn floor |
| Paw puff, on snow | The same in `snow +2` | Each paw landing outside |
| Breath | 3 cubes of `snow +2` leave the mouth along the muzzle's line at 14 cells a second, rise 3 cells, and shrink to nothing over 700 ms | 1,050, 1,200 and 1,350 ms of the warning |
| Eyes in the dark | The two eye parts and their glow, alone | 0 to 150 ms of the warning; the last 300 ms of the way out |
| Landing | 8 cubes of `straw −1` burst outward in a ring from under the front paws, 3 cells, over 300 ms | 640 ms of the fleece |
| The wool | File 05, section 4 | |

At most 24 paw-puff cubes at once. **Never:** footprints, dents or ruts (`CLAUDE.md`); blocky clouds; sparkles; a screen shake; a flash; anything red but the sheep's own things.

## 8. Sound: two cues move, no file changes

| Cue | Today | Now |
|---|---|---|
| The howl | (W0 reports when it starts) | Starts at 1,000 ms of the warning, as the head reaches the top. Move the cue, not the pose |
| The fleece | (W0 reports) | Plays at 820 ms of the fleece: the frame the jaws shut |
| The ticks of the last three seconds, and everything else | | As today |

No new sound. If a file is missing, stop and ask.

## 9. Phones, reduced motion, the Low tier

- **Phones.** The same moments. Each shot has its phone frame above. With the keyboard open, a frame's shares are of the height left above it.
- **Reduced motion** (`prefers-reduced-motion` or `:root.reduce-motion`): the wolf still walks and takes its poses, with every ease replaced by a straight 200 ms mix. No rear wiggle, no head shake, no jaw quiver, no squash or stretch of a sheep, no hops by the other sheep, no held beat. The camera cuts where it would travel. Paw puffs, breath and the landing burst are left out. The wool tufts do not fly: they appear lying on the floor and fade. The pools of light fade as usual.
- **The Low tier:** no paw puffs, no breath, 8 tufts in place of 14. The wolf itself is the same.

## 10. Checks for this file

1. **The frame test.** For each moment, at 1440 x 900, 1152 x 720, 390 x 844, and 360 x 640 with the keyboard open: play it, and at every frame project the wolf's box. It must lie inside its frame, and must not touch the band, the word bar's zone, the seat panel or the pick row. In the race the whole prowl circle must be in the picture and the spinner's box must end 16 px above the word bar's zone.
2. Screenshots beside the build's five, at the same sizes: the howl at 1,200 ms; the race with the wolf passing a sheep; the result at 925 ms; the choice with a tag under the pointer; the way out at the look back; a raid nobody won at 400 ms.
3. **The light targets** of section 6, measured with `tools/depth/measure.py` (or by sampling), with the numbers in the pull request.
4. The flash test on a recording of a whole raid.
5. Clips of the whole raid at 1440 x 900 and 390 x 844, and the same with reduced motion.
6. The howl sound starts within one frame of 1,000 ms; the fleece sound within one frame of 820 ms.
