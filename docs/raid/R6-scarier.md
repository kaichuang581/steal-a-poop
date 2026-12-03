# R6: the raid, made frightening (2026-12-03)

Brian, 2026-12-03: "fully refine the wolf raid thing, make it more exciting/scary, the models for it and just overall
are really underwhelming." This replaces what R3 built for the look ([R3-look.md](R3-look.md), section 2): the ink
wolf standing in the doors, the 25% dim, the tufts that flew to the wolf, the warning card. The rules of the raid
(who wins, what is taken, the race, the choice) are R1, R2 and R5 and did not change.

## What a raid looks like now

1. **The light goes.** A deep thump, the music steps back, and over 0.6 s the barn falls to a blue moonlit night:
   about a fifth of its light is left, the warm lamps losing most. A shaft of moonlight lies on the floor inside the
   open back doors. Nothing flashes: the night eases down and back.
2. **The wolf comes.** The table's camera cuts to the doors. Two amber eyes come out of the dark of the yard; a dire
   wolf pads in, plants its feet in the doorway, throws its head back and howls (a second wolf answers from far off).
   On the left of the picture the raid's name, "Wolf raid!", slams down torn by three claw marks, and 1.5 s in the
   raid letter drops into its place.
3. **It stares, crouches, and leaps** over the back sheep into the ring as the race starts.
4. **The race.** The camera is back on the whole table. The wolf circles inside the ring, past every sheep's nose,
   quicker as the clock runs down, its head swinging out at each sheep it passes. The sheep watch it. A heart beats
   under the race, quicker toward the end; the last three seconds are knocked on wood and the wolf growls. The
   board's clock is a chase: the wolf's head closes on a sheep's along a track, the seconds beside it, and the sheep
   in the lead has its chip lit.
5. **The fleece.** The wolf growls and charges round to the chosen sheep, the camera drops beside them, its eyes go
   red, it rears over the sheep, snaps down on the wool of its back and shakes its head; wool bursts off in tufts and
   falls. It trots away round the ring and bounds out over the back seat with a mouthful of wool. If nobody is
   fleeced it snaps at the air, whines and leaves with nothing.
6. **The light comes back** over 0.45 s as it goes.

On a phone the raid's board lies across the lower half of the screen, where the table's wide shot draws the ring. So
through the race, the result and the choice the phone has a shot of its own (`raid-race`): the same camera looking
lower, so the ring and the wolf circling in it are drawn in the open band between the names and the board.

## Where it lives

| File | What |
| --- | --- |
| src/skin/voxel/direWolf.ts | The model: a dire wolf on the animals' own grid, in parts (body, head, jaw, tail, four legs, a mouthful of wool, eyes as their own mesh). Deep chest, hackles, a pale ruff, a torn ear, fangs, a tongue, claws. |
| src/skin/raid/WolfRig.tsx | The model as a jointed figure. It is handed a `WolfPose` every frame (`set`) and holds no clock. Its fur is drawn after the night, so it keeps its own light; `shade` turns it to a dark shape with eyes; the eyes have halos that turn from amber to red with `rage`. |
| src/skin/raid/wolfAct.ts | Everything the wolf does, pure: `wolfFrame(raid, now, env)` (where it is and how it is posed), `nightAt` (how dark the barn is), `raidShot` (the raid's two camera shots), `wolfHead` (where the sheep look). No randomness, no state: the same raid at the same moment is the same picture on every screen of a room. |
| src/skin/raid/RaidWolf.tsx | Draws it in the table's scene: the night (one full-screen layer that multiplies the picture, drawn after the barn and the sheep and before the wolf), the moon's shaft, the rig, the wool tufts (36 at most, fixed paths). |
| src/skin/raid/RaidBoard.tsx, raid.css | The warning (`.rd-alarm`), the chase clock (`.rd-track`), the leader's chip, and the raid's sounds on its clock. |
| src/audio/sound.ts | `raidHowl`, `raidGrowl`, `raidHeart`, `raidTick`, `raidSnap`, `raidWhine`, `raidHush`. Sines and triangles only, as every sound of the game. |
| src/skin/raid/RaidWolfPreview.tsx | `?preview=raidwolf` (development only): the wolf alone, every act. |

## Engine numbers that changed (raidConfig.ts, a fenced file; the fences were pinned again)

| Constant | Before | Now | Why |
| --- | --- | --- | --- |
| RAID_LIGHT | 0.75 | 0.22 | A quarter off the light was hardly seen. |
| WARNING_MS | 1600 | 2600 | The wolf has to arrive, howl and be seen. The clock is held meanwhile. |
| LETTER_REVEAL_MS | 1000 | 1500 | The letter drops after the title has landed. |
| STEAL_MS | 1500 | 2200 | The charge, the bite, the shake, the wool carried off. |

A raid is 1.7 s longer than before (1.0 s of warning, 0.7 s of fleece). Rooms run the engine on the server, so online
games take these times once the server is deployed. The website must be deployed first: an older server with the new
page only makes the online warning and fleece shorter than the act was written for (the act reads the raid's own
times, so nothing breaks).

## Rules for any change here

- **The act is a pure function of the raid and the clock.** Do not give the wolf state, a spring or a random number.
  src/skin/raid/__tests__/wolfAct.test.ts walks whole raids frame by frame for tables of 2 to 10 and every victim: no
  jump over 0.5 m in a frame, never inside a sheep or the weathervane (on the floor it keeps 1.2 m from every seat;
  it passes over a sheep only in the air), always inside the barn, the night never changing by more than 9% of
  itself in a frame, the camera never inside a sheep.
- **Seats are not evenly spaced** (`seatAngles` in scene/layout.ts: at ten players the back seat's neighbours are 28
  degrees away). Where the wolf stands to fleece is chosen per table (`fleeceStand`): the widest offset from its
  sheep that keeps it 1.3 m clear of the next one.
- **The table's picture is cropped** (`FRAMING.crop`, 1.275: the canvas shows the top-left part of a larger view), so
  what a camera looks at is drawn at 64% of the width and height, not the middle. `aim` in wolfAct.ts places a
  subject at a chosen point of the screen; use it for any new shot.
- **The night is one layer, not the lights.** Turning the barn's lights down would darken the wolf and the tufts
  too. The layer multiplies what is already drawn; whatever must keep its light draws after it (`WOLF_ORDER` 60
  against the night's 50).
- **For children** (plan 4.6): nothing blinks more than three times a second, no flash, brightness eases. The wolf
  bites wool, never the sheep: no blood, no wound, and the sheep's own model never changes (it is never shorn bare).
- **Reduced motion**: no night, no camera shots, no tufts, no slam; the wolf simply stands in the doors while the
  raid is up, and the warning is the compact strip.
- **Wool is destroyed** (Kai, 2026-12-02): the wolf carries it off. Never draw it going to the winner.
- **Every graphics level gets the whole act.** R3 stood the wolf still on the Low level; the act is cheap (one layer
  over the picture, one figure of about ten draws, 36 small cubes at most), so only reduced motion stills it now.
- **The sounds are not motion.** The growl, the snap and the wool are heard under reduced motion too.

## Checked

Photographed with the game's clock held, at 1280 x 800 and 390 x 844: before, the eyes arriving, the howl, the letter,
the leap, four moments of the race, the result, the hungry ending, the choice, and the charge, rear, strike, shake and
exit of a fleece; at tables of 2, 4, 8 and 10; under reduced motion. Pictures: docs/raid/r6/ (desktop.webp: twelve
moments in order; phone.webp; ten-seats.webp: the fleece at a full table).

Known: on a phone shorter than about 700 px the band over the board is too low to hold the whole ring, so the
front of the wolf's circle passes behind the board there.

Not checked: a real graphics chip (this machine draws in software), a real phone, how any of it sounds (the sounds
are checked by what they schedule: src/audio/__tests__/raidSound.test.ts), and an online room (the server was not
run with these times).
