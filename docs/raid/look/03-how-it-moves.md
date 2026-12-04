# 03. How it moves

See `reference/wolf-poses.png` and `wolf-walks.png`. The numbers are in `data/poses.json` and `data/clips.json`.

## 1. Six rules of the wolf's movement

These are what "well made" means for movement. Every clip in this pack follows them, and so must anything added later.

| # | Rule | An example |
|---|---|---|
| 1 | **A paw on the ground does not slide.** A planted paw stays where it landed in the barn while the body passes over it. The wolf's speed comes from its stride, never the other way round | In the prowl each paw is planted for 72% of a step. If the wolf must go faster, its steps get quicker; its paws never skate |
| 2 | **Wind-up, action, follow-through.** Every action starts by going a little the other way, and ends by going a little too far and settling | Before the howl the head dips. Before the spring the wolf sinks and its rear wiggles. After the snap its head jerks past the proud pose and comes back |
| 3 | **Slow things ease; a hit snaps.** Moves that start from rest use `out` or `inOut`. A bite and a landing use `snap`: slow at first, then all at once | The jaws take 60 ms to shut. After 50 of them they are only two fifths of the way; the rest happens in the last 10 |
| 4 | **The head leads; the tail follows.** The head turns first, the body after. The tail's tip always moves a quarter of a beat behind its root | When it looks at a sheep, the head is there in 160 ms and the tail swings after it |
| 5 | **One fast thing at a time, then a held beat.** After the chomp lands, the whole scene holds still for 80 ms | You see the bite because nothing else moves |
| 6 | **Nothing is random, and it is never dead still.** Every wiggle, shake and tuft follows a fixed pattern. While it stands or sits it breathes, blinks, flicks an ear and moves its tail | The same raid looks the same on every screen and in every replay |

## 2. What the numbers mean

- **Angles** are degrees. A bone turns about its pivot by yaw, then pitch, then roll: `R = Ry(yaw) · Rz(pitch) · Rx(roll)`. In three.js that is `new Euler(roll, yaw, pitch, 'YZX')`, in radians.
- **Yaw** plus turns to the wolf's left. **Pitch** plus lifts the forward end: the nose goes up; a leg swings its paw forward. **For the tail, minus lifts it** (its far end is behind its pivot). **Roll** plus tips the top to the wolf's right.
- **`body`** (`dx`, `dy`, in cells) moves the whole body against the paws: it is added to the `hips` bone. A crouch is `dy` below zero.
- **`feet`**: for each paw, `at` is where its pivot stands over the ground in the wolf's own frame, `lift` raises it, and `toe` tilts it (plus lifts the toes). A leg in the air has `angles` for its upper bone, lower bone and paw instead.
- **Legs are solved, not posed.** From the paw's place the game works out the two leg bones. Front legs fold with the middle joint pointing forward. Hind legs fold with the hock pointing back.
- **A leg that leaves the floor, or comes back to it.** Between a key where the paw is planted and a key where the leg is in the air, mix the leg's three angles (for the planted key, the angles its solution gives). Do not move a target through the air.
- **A planted paw lies flat.** With `lift` 0 the paw is turned so its sole is flat on the ground, whatever the leg above it does.

**How far each bone ever turns** (use these as limits, and for the flicker check of file 02):

| Bone | Pitch | Yaw | Roll |
|---|---|---|---|
| `hips` | −9 to +20 | −7 to +7 | |
| `chest` | −5 to +6 | −3 to +3 | |
| `neck` | −40 to +34 | −40 to +40 | |
| `head` | −50 to +30 | −35 to +35 | −12 to +12 |
| `jaw` | −44 to 0 | | |
| `earR`, `earL` | −16 to +44 | | −24 to +24 |
| `tail1` | −58 to +30 | −20 to +20 | |
| `tail2` | −22 to +80 | −14 to +14 | |

## 3. The poses

Thirteen. Each is a whole body. The table gives the idea; every number is in `data/poses.json`.

| Pose | What it is | Body | Head and neck | Tail, ears, eyes |
|---|---|---|---|---|
| `stand` | Alert, feet square | Down 0.6 | Neck +6, head −5 | Tail hanging; eyes open |
| `stalk` | The body of the prowl: low, head below the shoulders | Down 2.4; chest tipped −5 | Neck −34, head +30: the muzzle stays level, near the floor | Tail low and still; ears a little back; squint |
| `howl` | Head thrown back | Down 2.6, front raised (hips +6, chest +5); front paws set 1.5 forward and 1 wider | Neck +34, head +25: the muzzle points 70 degrees up; jaw open 16 | Ears back 38; eyes closed |
| `sit` | Waiting, like a dog told to sit | Down 6.0, tipped up 20; hind paws 5 forward, so each hock rests on the floor behind its paw | Neck −12, head −12: the face stays level | Tail along the floor behind; eyes open |
| `look_left` | The sit with the head turned as far as it goes: neck yaw 34, head yaw 30. For the picture; the game turns the head by `look_at` | as `sit` | | Squint |
| `windup` | Before the spring: chest to the floor, rear up | Down 4.3, back 3; hips −9 | Head +16: it looks at the sheep from under its brow | Tail up and stiff (−40); ears forward; squint |
| `leap` | In the air | Up 2 against its paws; hips +8, chest +6 | Jaw open 30 | Front legs reach forward, hind legs trail; ears back; tail streams |
| `rearback` | Landed, jaws wide above the wool | Down 2.4; front raised | Neck +26, head −14; **jaw open 44** | Ears forward; eyes open; tail up |
| `bite` | The chomp lands | Down 1.2, forward 2.5 | **Neck +34, head −50:** an arched neck, the muzzle tipped 16 degrees down onto the puff; jaw 9 (shut on wool) | Ears back; eyes shut tight |
| `tug` | Pulling | Down 2.4, back 2.5 | Neck +16, head −10, and a roll that swings | Tail out to one side |
| `proud` | Wool in its mouth, head high | Down 1.0 | Neck +16, head +2 | Tail high (−58); eyes closed, pleased |
| `carry` | The body of the trot out | Down 2.8 | Neck +14 | Tail high; squint |
| `slink` | Leaving hungry | Down 2.0 | Neck −40: nose to the floor | Ears flat and out (roll 24); tail curled under (tail2 +80); squint |

**The bite is an arched neck, not a nod.** A sheep's back is at the height of the wolf's chin, so a wolf that only drops its head bites the air below the wool. In `bite` the neck lifts 34 and the head tips down 50: the jaws come down onto the top of the rump from above.

## 4. The walks

A walk is a pose plus four paws taking turns.

| Walk | Body | Stride (cells) | One cycle (s) | On the ground | Paw lift | Body bob | Speed (cells a second) | Used |
|---|---|---|---|---|---|---|---|---|
| `prowl` | `stalk` | 10 | 0.90 | 72% | 2.2 | 0.35 | 15.4 | Round the ring in the race |
| `trot` | `carry` | 11 | 0.46 | 50% | 3.0 | 0.70 | 47.8 | In at the door; out with the wool |
| `slink` | `slink` | 9 | 0.50 | 55% | 1.6 | 0.30 | 32.7 | Out, when nobody won |

- **Order of the paws.** `prowl`: left hind, left front, right hind, right front, a quarter of a cycle apart (three paws are down most of the time, which is what makes it creep). `trot` and `slink`: the two diagonal pairs take turns.
- **A planted paw** stays where it landed in the barn. **A swinging paw** travels to its next place, one stride on, by `inOut`, rising by `lift × sin(π u)` and tipping its toes down then up (`toe = −14 × sin(2π u) × min(1, lift ÷ 1.2)`: no tilt until the paw is clear of the floor).
- **The body:** `dy` adds `bob × cos(4π × phase)`; the hips sway `sway × sin(2π × phase)` degrees of yaw and the chest sways the other way (3 for the prowl, 2 for the others); the chest nods 1.5 degrees twice a cycle.
- **The tail** swings `tail × sin(2π × phase)` degrees of yaw (8, 14, 0), and its tip a quarter of a cycle later.
- **Speed.** A walk has exactly one speed at which its paws do not slide: stride ÷ (share on the ground × cycle). If a path needs another speed, change the cycle's length by up to a fifth. Never move a planted paw.
- **Turning.** On a curve each paw's next place is taken on the curve, and the body's heading follows the path, eased over 120 ms.
- **Starting and stopping.** A walk ends with each paw finishing its own step and planting at the next pose's place; the body eases to that pose over the same time. It never cuts.

If today's wolf already walks with planted paws, keep its code and give it these numbers.

## 5. Signs of life

Laid over whatever pose or walk is playing. All fixed, none random.

| Sign | What | When |
|---|---|---|
| Breath | Chest pitch ±0.8 and body `dy` ±0.15, a slow sine: one breath every 2,600 ms | Always, except in the air and from 760 to 1,150 ms of the fleece |
| Blink | Eyes closed for 110 ms | At 2,800 and 6,900 ms of every 7,000, while the eyes are open or squinting. Never during the fleece |
| Ear flick | One ear: pitch −16 for 90 ms, and back | The ear nearest a sheep whose word has just been taken. Otherwise the right ear at 1,700 ms and the left at 5,300 ms of every 7,000 |
| Look | The head turns to a point: neck yaw up to 40, head yaw up to 35, head pitch up to 20, over 160 ms by `out`. If the point is further round, the body turns to it in two small steps | Prowl: the nearest sheep. Waiting: the sheep whose ear tag is under the pointer or has the key focus; with none, each sheep that can be picked, in seat order, for 900 ms. After the race: the winner |
| Jaw quiver | Jaw pitch ±3, 14 times a second | The howl's held note |
| Tail sweep | Tail yaw ±14, 0.8 times a second, along the floor | Sitting |

## 6. The clips

| Clip | The moment | Length (ms) | What happens |
|---|---|---|---|
| `arrive` | The warning | 1,600 | Eyes in the dark; trots into the light; sets its feet; dips; howls; drops to a stalk |
| `enter` | The race's first seconds | | Trots, then prowls onto the circle |
| `prowl` | The race | loops | Round the ring, looking at each sheep it passes |
| `halt` | The result | 1,000 | Finishes its step where it is (that place is its mark); turns to the winner; sits; nods |
| `wait` | The choice | loops | Sits; looks from sheep to sheep; licks its lips once |
| `fleece` | The fleece | 1,500 | File 05 |
| `leave_with_wool` | After the fleece, while the next turn begins | about 2,000 | Turns, trots out with the wool, looks back once at the door |
| `hungry` | The result, when nobody won | 500, then the walk out | Its belly rumbles; ears flat, tail under; scuttles out |

Keys, eases and added angles are in `data/clips.json`. Between two keys every angle, body shift and paw place is mixed in a straight line by the eased share; the eyes change at the half-way point.

**The lengths.** These clips assume the raid's moments last 1,600 (warning), 10,000 (race), 1,000 (result), 4,000 (choice) and 1,500 ms (fleece). In W0, read the real values from the raid's settings. If one differs, multiply every time of that moment's clip, and of its tables in files 04 and 05, by (real length ÷ length here), and say so. **Do not change the settings.**

`leave_with_wool` and `hungry` go on after their moment ends. They are scenery by then: the next turn starts on time and nothing waits for the wolf.

## 7. What the sheep do

**Only a sheep's whole body is moved, turned or scaled, about the point between its feet. Its model, its coat and what it wears never change.** If the sheep already have moves of their own for a hop, a lean or a shiver, use those and match these sizes.

| When | Who | What |
|---|---|---|
| The race: the wolf's head comes within 24 cells | That sheep | Leans back 5 degrees (nose up), eased over 200 ms; comes upright when the wolf has passed |
| The choice: the wolf looks at it | That sheep | Shivers: 0.3 of a cell side to side, changing every 40 ms |
| The fleece | The victim | Starts, hops round to run, hops on the spot, is bitten, tugged, let go, and turns back, cross. File 05, section 3 |
| The fleece, 0 to 1,150 ms | The sheep on each side of the victim | Lean 6 degrees away from it; come upright after the snap |
| The fleece, 1,150 ms | Every other sheep | One small hop of 1 cell: relief |

With the sheep's squash and stretch (file 05), the height changes by at most 14% and the footprint by at most 7%, for a quarter of a second. That is the only time a sheep changes shape, and it is a scale of the whole sheep, not a change to its model.

## 8. Putting a pose on the wolf, in order

Each frame:

1. Take the body from the clip's two nearest keys, or from the walk.
2. Add the clip's added angles (the wiggle, the shake, the chews).
3. Add the signs of life.
4. Add the look, within its limits.
5. Place the root (the clip's path, or the walk's).
6. Solve each leg to its paw's place; flatten each planted paw.
7. Set the eye parts and the mouth's insides.

## 9. Checks for this file

1. **The pose board.** Add the 13 poses to `?preview=wolf`, each from the side and from three quarters, as in `wolf-poses.png`. Put the game's board beside the pack's. Brian compares them at the stop.
2. **The walk board.** Eight frames of each walk, as in `wolf-walks.png`, and a clip of each walk in a straight line and round a circle 30 cells in radius.
3. **No sliding.** A test: over two full cycles of each walk at its own speed, and round the circle, each paw's place in the barn changes by less than 0.05 of a cell while it is planted.
4. **Paws reach, nothing sinks.** For every pose, every clip sampled every 10 ms, and every walk: no leg is asked to reach further than it can; no part is more than 0.3 of a cell under the floor; every planted paw's sole is flat within 1 degree.
5. A unit test of the leg solver against `solved_legs_for_reference` in `poses.json`: within 1 degree for every pose.
6. The same raid, played twice from one recording, gives the same wolf on every frame.
