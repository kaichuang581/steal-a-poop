# R7: the raid, refined (2026-12-03)

Brian, 2026-12-03: "heavily refine the wolf raid, its really sloppily done, from animations to ui, even the wolf model
vould probably be slightly refined. make sure ur being cohesive and ur actually trying and not just doing whatever."

This replaces R6's wolf, its animation, and every word the raid puts on the screen ([R6-scarier.md](R6-scarier.md)).
The raid's rules and timings (R1, R2, R5, and R6's engine numbers) did not change, and no fenced file changed.

Pictures: [the warning](r7/1-warning.jpg), [the race](r7/2-race.jpg), [the choice](r7/3-choice.jpg),
[the fleece](r7/4-fleece.jpg), [a phone](r7/5-phone.jpg).

## What was wrong (looked at in full-size captures, moment by moment)

- **The wolf moved like a toy.** Its legs were single stiff pieces swung from the body; its paws slid over the floor
  as it walked; poses cut from one to the next; the bite put its head inside the sheep.
- **The model had flat, unfinished parts**: a comb of single cubes for a mane, a slab for a tail, a pale square plate
  on its chest, cheek tufts that read as earmuffs, soft orange blobs for eyes.
- **The interface was a second interface.** The raid had its own corner board (a snowy panel with tiles, chips and a
  track) and its own warning card, in a style nothing else at the table uses; the word bar under it still said
  "The wolf's turn. Get ready" and showed the table's letter, not the raid's; the letter sign over the table showed a
  letter that meant nothing in the raid; the fleece's banner lay over the wolf.
- **The night hid the sheep**: at a fifth of the light everywhere, white wool went blue-grey and the wolf, lit by the
  barn's few lamps, was a navy blot from its far side.

## What a raid is now

1. **The warning** is the table's own alarm band (the one that calls faster turns and new rules), in the wolf's tone:
   barn red, claw marks raked along its edges instead of chevrons, the wolf's head in its badge, "A wolf is at the
   doors!", and at its right end the raid letter turned over in its slot 1.5 s in. Below it the camera is on the
   doors: two eyes open in the dark of the yard, the wolf walks into the moonlight (its paws stay where it puts
   them), sets its feet, sinks on its haunches and howls, then crouches.
2. **The race is typed in the word bar**, which is the race's own for as long as it lasts: the key is the letter your
   next word must start with (a "?" until the raid letter is shown), your chain is laid out over it as small dark
   labels with the newest word's last letter lit, "Chain N" counts it, and the fuse under your word is the race's
   clock: the wolf's head runs along it at a sheep's as the time burns away, the seconds at its end. The letter sign
   over the table shows the same letter as the key.
3. **Everyone's chain is on their name tag**: a count after the wool balls, and the leader's tag is the lantern one
   (the tag that marks whose turn it is in a normal turn). A rival's newest word is said over its head for a moment
   as it lands. The round tab reads "Wolf raid, the longest chain wins" for the raid's length.
4. **The winner is named on a ribbon** (the table's moments), and the winner's choice stands where the word bar was:
   a card for every other sheep (its head, its name, its wool), a number key on each, the ones on their last wool put
   aside, and the choice's clock under them. A sheep that fleeced you last time is tagged "Fleeced you".
5. **The fleece**: the wolf bounds round to its sheep, crouches, springs, stands over it with a forepaw on its back
   and its jaws wide, shuts them on the wool, wrenches it loose shaking its head, and lifts a mouthful of white wool
   high as tufts float off the sheep's back and drift. It carries the wool out over the back seat. The banner
   ("Maple fleeced Juniper!") stands where the alarm band does, above the two of them, not over them.
6. **The night** leaves a pool of moonlight where the moment is: on the wolf in the doors, on the whole ring through
   the race, on the wolf and its sheep for the fleece. Inside it wool is white; outside it the barn is as dark as R6.

## Where it lives

| File | What |
| --- | --- |
| src/skin/raid/wolfBones.ts | New. The skeleton in the model's cells: hips, nape, jaw hinge, tail, and four two-bone legs (shoulder, elbow, paw; hip, hock, paw). `solveLeg` gives the two angles that put a paw where it is asked for; `pawOf` is its reverse. Pure numbers. |
| src/skin/voxel/direWolf.ts | The model, rebuilt round the skeleton: a deep chest and tucked waist, a mane ridge and crest, a dark saddle over a grey coat and a pale belly, a tapered ruff, a two-part tail built with a brush, upper and lower legs, a longer muzzle with one fang a side, three-step ears (one torn), two-cell eyes. |
| src/skin/raid/WolfRig.tsx | The model as a jointed figure: bank, sink, trunk pitch, head, jaw, two-part tail, and each leg's two joints. The eyes glow as cells with a small square star of light each (no soft halo). Under the raid's night its coat takes a cool gain over 1, so it reads as a grey wolf from any side. |
| src/skin/raid/wolfAct.ts | Everything the wolf does, still one pure function of the raid and the clock. A pose is now written as a `Build` (where the four paws are, how the trunk is held, head, jaw, tail) and `posed` turns it into joint angles: the hips sink until every paw on the floor is in reach, then each leg is solved. Walk, trot and bound are paw paths measured by the distance travelled, so paws on the floor do not slide. Acts join through blends. `raidFocus` says where the night's pool of light is. |
| src/skin/raid/RaidWolf.tsx | The night with its pool of moonlight (the pool keeps more red over the fleece, so the victim's red hat under the wolf's jaws still looks like a hat), the rig, and the wool: 44 tufts on fixed paths that burst toward the wolf, slow in the air and drift down. |
| src/skin/raid/RaidBoard.tsx, raid.css | The raid's words, now made of the table's pieces: the alarm band, the ribbon, and the choice cards. It renders when something it shows changes, not every frame. |
| src/skin/components/Alarm.tsx, alarm.css | The alarm band's third tone, `raid`, with a `badge` and an `aside`. |
| src/skin/components/InputStrip.tsx, hud-overlays.css | The word bar's raid mode (`raid`), and `hidden` for the result, the choice and the fleece. |
| src/skin/kit/NamePlate.tsx, nameplate.css | A `trail` slot after the wool balls, and the count tile (`.np-count`). |
| src/skin/screens/PaintedGame.tsx | Wires the above: counts and the leader on the tags, rivals' words, the round tab, the letter sign, the high slot for the raid's banners. |
| src/skin/hooks/useWordInput.ts | A word still being typed as the race ends is cleared (it belonged to the raid's chain). |

## Rules for any later change

- The raid's interface is the table's: the alarm band, the ribbon, the word bar and the name tags. Do not bring back
  a board of its own, and give NamePlate or InputStrip a slot rather than drawing another tag or bar.
- A pose is a `Build`: put the paws somewhere and let `posed` solve the legs. Never write leg angles by hand, and
  never move a leg's root.
- The wolf's act is pure: no state, no springs, no random numbers.
- For children: nothing flashes (the raid's band opens with no flash), nothing blinks faster than twice a second, no
  blood. The wolf takes wool; the sheep keeps its coat. Seen from the side, anything red near the wolf's mouth must be
  plainly what it is: the mouthful is white wool, lifted clear of the sheep's hat, and the pool's light keeps the hat red.
- No middle dots; every line has French (raidText.test.ts).

## Checks

- `npx tsc -b`, `npx vitest run` (239 files, 2,382 tests), `npx vite build`, `npm run size`, `node tools/gate/fences.mjs`.
- New tests, src/skin/raid/__tests__/wolfBones.test.ts: the skeleton is in the model's cells; the leg solver and its
  reverse agree; the model's pivots are the bones; at rest all four paws are on the floor; through whole raids at 2,
  4, 7 and 10 seats no paw goes under the floor and a standing, walking, biting or tugging wolf always has a paw on it.
  The R6 tests (wolfAct.test.ts) pass unchanged.
- Looked at, moment by moment, at 1280 x 800 and 1440 x 900 and on a 390 x 844 phone, at 4 and 10 seats, in French,
  and under reduced motion (scratch scripts that stage a raid with the clock held).
- One real raid played end to end in a browser: the warning, three words typed into a chain, the counts on the tags,
  the choice by number key, the fleece, and the keyboard back in the word bar for the next turn.

## Not checked, and choices of mine

- This machine draws in software: a real graphics chip, a real phone and how any of it sounds were not checked. The
  sounds are R6's; only the howl's moment moved (it starts as the head lifts).
- An online room was not played (the server did not change).
- The size limit went up 4,000 bytes (scripts/check-bundle-size.mjs): the skeleton, the poses and the new interface
  are 4.2 kB over the build before them.
- Choices for Brian to overrule: the letter sign over the table shows your own next letter during a raid; the round
  tab says "Wolf raid" for its length; a rival's newest word is shown over its head for 1.2 s; the pool of light makes
  the ring brighter than R6's night (the yard, the walls and the roof are as dark as before).
