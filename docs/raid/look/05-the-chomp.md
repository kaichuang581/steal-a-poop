# 05. The chomp

See `reference/chomp-storyboard.png` (ten moments from the side) and `chomp-from-above.png` (four of them from high up). The numbers are in `data/clips.json` under `fleece`, `sheep` and `wool`. Times are ms from the pick.

## 1. The idea

**The sheep turns to run, the wolf lands behind it, and the camera stands to the side.** Both animals are in profile, facing the same way, like a chase. The bite is on a puff of wool on top of the sheep's rump, far from its head and its hat.

*What you see, in a second and a half.* The wolf sinks, its rear wiggles, its tail goes stiff. The picked sheep jumps, spins round and hops on the spot. The wolf springs in one arc and lands behind it. The sheep's fleece stands up in fright: a puff on its rump. The wolf rears its head back, jaws wide. **Chomp.** The sheep squashes; everything holds still for a blink. The wolf pulls; the wool stretches into a strand; the sheep is dragged back with its rear in the air, feet scrabbling. The strand snaps. Tufts fly. The sheep springs away, spins back and stamps, cross and whole. The wolf chews twice with its eyes shut and its tail wagging, a mouthful of wool sticking out both sides of its jaws.

**Why this staging (flaws B7 to B11).**

| Today | Now |
|---|---|
| The camera is behind the victim; neither face shows | Side on: the wolf's whole head and the sheep's face are in outline the whole time |
| The bite is behind the sheep's hat | The bite is at the other end of the sheep from its hat |
| The jaws never read as open or shut | The jaw goes from 44 degrees open to shut in 60 ms, in profile |
| The victim stands still | It starts, turns, hops, squashes, is dragged, springs away and turns back |
| Six small squares of wool | A puff 4 by 2 by 6 cells, a strand, four cubes at the bite and fourteen tufts at the snap |

## 2. The timeline

| At (ms) | The wolf | The victim | The wool | The camera | Interface and sound |
|---|---|---|---|---|---|
| 0 | `sit`, at its mark. The pick is made. Its head snaps to the victim | Starts: up 2 cells and down, in 120 | | On the wolf | The pick row leaves (file 06) |
| 0 to 140 | Turns to face the victim and sinks to `windup`, by `out` | | | | The victim's name tag slides under its feet |
| 140 to 300 | `windup`, held. **Its rear wiggles twice** (hips yaw ±7, 12.5 swings a second). Tail stiff and up | **Hops round to face away from the wolf** (through 180 degrees, by `back`, rising 2 cells) | | | |
| 300 | Leaves the floor | | | Starts to travel with it | |
| 300 to 640 | **One arc** to the bite stance. Pose `leap` from 380 to 590; from 590 it reaches for the floor (toward `rearback`). Its body tips nose up while it rises and nose down as it comes in (hips pitch +10 to −10) | Three small hops on the spot, 1.2 cells high | | Travels with the spring, by `inOut`, to hold both animals | |
| 640 | **Its paws land** at the bite stance. The body sinks a further 1.4 cells as they take its weight, then rises into `rearback` by 700 | Stands stiff | **The puff grows** on its rump over 100 ms, by `back` | Starts to push in | Landing burst of straw (file 04, section 7) |
| 700 to 760 | `rearback`, held: head high, **jaws 44 degrees open** above the puff, eyes wide | | | Pushes in a fifth, by `out`, done at 820 | |
| 760 to 820 | **`bite`, by `snap`.** The neck arches and the head drives down 9 cells | | | | |
| **820** | **The jaws shut on the puff.** Eyes shut tight | **Squash** over 60 ms: height × 0.86, length and width × 1.07 | The puff is pressed to 0.6 of its height. Four wool cubes jump from under the jaws | | **The fleece sound** |
| 820 to 900 | **Held.** Nothing moves but the squash finishing and the four cubes | Held from 880 | | Held | |
| 900 to 1,010 | `tug`, by `out`: the body rocks back 5 cells and the head lifts | Over 110 ms: height × 1.06, length and width × 0.96; **dragged 3 cells back; rear lifted (tipped 10 degrees nose down about its front feet)** | The puff is in the wolf's jaws. **A strand of five cubes** joins it to the rump | | |
| 900 to 1,150 | The head shakes: three half swings of roll, ±12 | Shakes 0.4 of a cell forward and back, changing every 25 ms: its feet scrabble | The strand follows the jaws | | |
| **1,150** | The strand snaps. The head jerks up toward `proud`, by `back` | **Let go:** springs 5 cells forward by `out`; bounces (height × 1.07, then × 0.93) | **14 tufts fly** from the strand's middle. The puff stays in the jaws | | **One wool leaves the victim's name tag** |
| 1,200 | | | | | The ribbon comes in (file 06) |
| 1,220 and 1,340 | **Two chews** (the jaw opens 8 degrees more and shuts, 120 ms each). Eyes closed. The tail wags, 5 a second | | Tufts fall, lie on the floor, and shrink away from 1,650 | | |
| 1,250 to 1,450 | `proud` | Hops round to face the wolf again, back to its place | | | The victim's name tag returns |
| 1,450 to 1,500 | | One cross hop, 1.2 cells | | | |
| 1,500 | The moment ends. `leave_with_wool` (file 04, section 5) | In its place, as it was before | | The game's own camera | |

## 3. The victim, exactly

Only its whole body moves, turns and scales, about the point between its feet (the tip at 900 is about its front feet). **Its model, its coat and its hat never change, and at 1,500 ms it is exactly as it was at 0.**

| From, to (ms) | Move |
|---|---|
| 0 to 120 | Up 2 cells and down: `2 × sin(π u)` |
| 140 to 300 | Yaw from facing the ring's middle to facing outward, by `back`; up 2 cells on the way |
| 300 to 640 | Three hops on the spot: `1.2 × |sin(3π u)|` |
| 640 to 820 | Still |
| 820 to 880 | Height × 0.86; length and width × 1.07 |
| 900 to 1,010 | Height to × 1.06; length and width to × 0.96; 3 cells toward the wolf; tipped 10 degrees nose down. Held to 1,150 with the shake |
| 1,150 to 1,250 | 5 cells away from the wolf (it ends 2 past its place); the tip goes level; height × 1.07 then × 0.93, then × 1 |
| 1,250 to 1,450 | Yaw back to face the ring's middle, by `back`; up 2 cells on the way; the last 2 cells back to its place |
| 1,450 to 1,500 | Up 1.2 cells and down |

It never leaves its seat by more than 3 cells, never falls over, and is never lifted off its front feet.

**The others** (file 03, section 7): the sheep on each side lean 6 degrees away from 0 to 1,150 and come upright by `back`; every other sheep gives one hop of 1 cell at 1,150.

## 4. The wool

**The puff is not the sheep's coat.** It is a block added on top of the rump for the fleece. When it is gone the sheep is whole.

| Piece | What | When |
|---|---|---|
| The puff | 4 long, 2 tall, 6 wide, in `wool +2`. On the sheep's centre line, on top of the wool, its rear edge 1 cell in from the wool's rear edge | Grows from nothing at 640 over 100 ms, by `back` |
| Pressed | 0.6 of its height | 820 to 900 |
| In the jaws | It rides in the wolf's mouth at 0.8 of its height, sticking out one cell each side | From 900 until the wolf is out of the door |
| The four cubes | Single cubes of `wool +2` jump from under the jaws and fall | 820; gone by 1,020 |
| The strand | Five single cubes of `wool +2`, evenly spaced on the straight line from the top of the rump to the bite point | 900 to 1,150 |
| The tufts | 14: ten single cubes of `wool +2` and four of 2 by 2 by 2 in `wool +1` (numbers 0, 4, 8 and 12). Each has its own fixed speed and direction (`data/clips.json`), falls at 90 cells a second squared, stops at the floor, stays 500 ms from the snap, then shrinks to nothing over 250 | From 1,150 |
| The name tag | One wool mark rises 10 px off the victim's tag and fades over 200 ms | 1,150 |

**Two wool.** When the winner's chain takes two: the puff is 4 by 3 by 6; there are 22 tufts (the 14, then the first 8 again with their sideways and forward speeds swapped); and the second wool leaves the tag 80 ms after the first. The wolf still bites once.

**The engine and the tag.** If the engine takes the wool before 1,150 ms, hold the name tag's marks until 1,150 in the drawing code only. The engine's state is not delayed.

## 5. The shot ("the chase")

| | Value |
|---|---|
| Where the camera stands | To one side of the line from the wolf's mark to the victim, at right angles to it. About 20 degrees above the floor: its height above the action is 0.36 of its distance from it. It looks at a point 13 cells above the floor |
| 0 to 300 | The wolf's box is centred: 30% to 70% across |
| 300 to 640 | It travels sideways with the spring, by `inOut`, to where it holds both animals |
| 640 to 820 | It pushes in a fifth, by `out` |
| From 820 | The wolf from rump to nose, and the whole sheep, lie between 12% and 88% across. The bite point is about 64% across and 45% down. The wolf's tail may leave the picture |
| How wide | At 16 to 10 the picture holds about 96 cells across until 640 and about 78 from 820 |
| Which side | The side from which the animals face right. If a wall or a prop would hide any part of the wolf's body or the sheep for more than 3 frames, or the camera would stand inside a wall: the other side. If both fail: raise the camera to 30 degrees and try both again. Say in the pull request which seats needed what |
| Other sheep | From 20 degrees up the camera sees over the sheep on each side. If one still covers the bite point, use the other side |
| Name tags | No tag may touch a box drawn round the wolf's head and the puff, grown by 24 px. The victim's tag slides under its feet from 0 to 120 and returns at 1,450. Any other tag that would touch the box does the same |
| The rest of the interface | The action sits above the word bar's zone and to the left of the seat panel. The ribbon comes in at 1,200, above 22% of the screen's height, and never over the wolf's head |
| Phones | The same shot. From 820 the wolf from shoulder to nose and the whole sheep lie between 8% and 92% across; its hind end may leave the picture |
| Reduced motion | The camera does not travel or push in: it cuts at 300 to where it would be at 820 |

`chomp-from-above.png` shows the bite from the table's height. It still reads, but less clearly. The side shot is the plan.

## 6. Where the wolf lands

- **The puff's middle** is found from the sheep: on its centre line, 3 cells in from the rear edge of its wool, 1.6 cells above the top of its wool there (15.6 cells above the floor on the picture's sheep).
- **The bite stance** is the place and heading at which the pose `bite` puts the wolf's bite point on the puff's middle. The bite point is between the jaw tips, at (24.5, 18, 0) in the head's rest space. In `bite`, with the wolf at the origin facing +x, it is at (23.2, 15.8, 0): so the wolf's root stands 23.2 cells behind the puff's middle, facing the way the sheep now faces.
- **If the real sheep is taller or shorter.** If its puff's middle is not 15.8 cells up: raise or lower the wolf's body in `rearback`, `bite` and `tug` by the difference, up to 1.5 cells. Past that, add 3.5 degrees to the neck's pitch in `bite` for each further cell. Past 3 cells in all, stop and report.
- **The arc.** The root goes from the mark to the stance in a straight line over the floor at a steady speed, from 300 to 640 ms. Its height is `H × 4u(1 − u)`, with `H` the greater of 6 and the lesser of 14 and 0.26 × the distance in cells. (In the pictures the distance is 43 cells and `H` is 11.)
- **Room.** The wolf lands on the open floor inside the ring. If a sheep's seat leaves less than 24 cells of open floor on the middle's side, stop and report.

## 7. The tone (binding)

The game is for children. The chomp is cheeky, not cruel.

- **The sheep is never shown shorn**, and never hurt. The wolf's teeth and paws never touch the sheep: only the puff.
- Nothing is red but the sheep's own hat. No drool, no growl lines, no fear marks drawn on the sheep.
- The sheep ends cross, not frightened: it turns back and stamps.
- Nothing flashes. No screen shake. The held beat is 80 ms of stillness, not a freeze-frame effect.
- The text says "fleeced". It never says "shear" or "bite".

## 8. Checks for this file

1. **The storyboard.** Ten frames from the game at the storyboard's times (0, 240, 470, 620, 720, 820, 1,000, 1,200, 1,300, 1,480 ms), beside `chomp-storyboard.png`. Brian compares them at the stop.
2. A clip of the fleece at full speed and at a quarter speed, at 1440 x 900 and 390 x 844; for the victim at each seat of a 4-seat and a 10-seat table; with one wool and with two; and with reduced motion.
3. **Seen.** A test, at every frame from 640 to 1,280 ms, for each seat of both tables: the wolf's head box, the puff and the sheep's face box are in the picture, and no name tag, ribbon or other sheep covers the head box or the puff.
4. **Whole.** A test: at 1,500 ms the victim's place, heading and scale equal those at 0 to within 0.01, and its mesh is the same object, untouched.
5. **The bite lands.** A test: at 820 ms the wolf's bite point is within 0.5 of a cell of the puff's middle, for each seat.
6. The light targets (file 04, section 6) are measured on the frame at 820 ms.
7. The fleece still lasts exactly as long as the raid's settings say, and the next turn starts on the same frame as before.
