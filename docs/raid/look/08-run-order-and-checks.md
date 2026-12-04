# 08. Run order, checks, and what Brian decides

## 1. Run order

One branch and one pull request for each step, named `raid/look-<step>`, from the tip of `main`. ■ means: stop, and wait for Brian.

**The raid is live.** So from W2 to W6 the new look runs only behind a dev switch, `?raid=look2`. Players keep today's raid until W7 turns the new one on for everyone. W1 is the exception: it ships as soon as it is done.

| # | Step | Files | What Brian sees |
|---|---|---|---|
| W0 | **Read and report. Change nothing.** The list is in section 2. ■ | all | A one-page report |
| W1 | **The chance, and the stuck letters.** Ships on its own. ■ | 07 | A raid in about half the rounds; an empty word bar after every raid |
| W2 | **The wolf on the prop board.** The paint row, the generator, the generated file, the parts on their bones, the eyes and mouth. Nothing a player sees changes. ■ Brian compares the game's boards with `wolf-turnaround.png` and `wolf-head.png` | 02 | The wolf, standing still, from six sides |
| W3 | **It moves, on the boards.** The leg solver, the 13 poses, the three walks, the signs of life, the clip player. Still nothing a player sees. ■ Brian compares with `wolf-poses.png` and `wolf-walks.png` | 03 | The pose board; the walks |
| W4 | **The warning and the race**, behind the switch: the door shot, the moon, the howl, the way in, the prowl, the sheep leaning, the pool of light, paw puffs and breath, the howl's cue. ■ | 04 §1, §2, §6 to §8; 06 §3 (the rule that keeps name tags off the wolf) | The howl inside the moon; the prowl |
| W5 | **The result and the choice**, behind the switch: the mark, the nod, the wait and the look; the ear tags and the numbers on the name tags; a raid nobody wins. ■ | 04 §3, §4; 06 §3, §6 | The wolf sitting and looking where the pointer is; the ear tags |
| W6 | **The chomp and the way out**, behind the switch. ■ Brian compares with `chomp-storyboard.png` | 05; 04 §5; 06 §5 (when the fleece ribbon comes) | The fleece |
| W7 | **The rest of the interface, phones, reduced motion, the Low tier, the cost.** Today's wolf and the husky face are removed; the switch goes; the new look is on for everyone. ■ | 06 §1, §2, §3 (the rest), §4, §5, §7; 04 §9 | The finished raid |

W1 is first because it is small and it is what Brian's friend and Brian will notice soonest. W2 and W3 stop before anything is staged because a wrong wolf or a wrong walk would spoil every step after them.

## 2. What W0 reports

| # | Question |
|---|---|
| 1 | Where does today's wolf live: its model, its bones, its walking, its clips? Does its skeleton fit the 22 bones of file 02? How are its paws kept planted today? |
| 2 | **The sheep:** its cell size; the height of the top of its wool in cells (no hat); the wool's bounds; whether sheep already have whole-body moves for a hop, a lean or a shiver. **Today's wolf:** its cell size, its back's height and its length in cells. Then the size check of file 02, section 2 |
| 3 | The lengths of the raid's five moments in its settings (file 03, section 6 assumes 1,600, 10,000, 1,000, 4,000 and 1,500 ms) |
| 4 | How each of the raid's shots is placed today, on desktop and on phones (the build has a third raid shot on phones) |
| 5 | How the raid's light is made: how the table is dimmed, and what the "pool of moonlight" is (a light, a decal, a colour grade) |
| 6 | When the howl sound and the fleece sound start today |
| 7 | What happens today when nobody wins, and how the wolf leaves after a fleece (flaw B15) |
| 8 | Whether the dream's `moonFull` model is in the repo |
| 9 | Which raid settings the lobby has (Off, Rare, Normal, or on and off), and where the function is that decides a round's raid |
| 10 | Where the typed text of the word bar lives in a normal turn and in the raid, and what empties it (file 07, section 2) |
| 11 | Whether "Maple fleeced Juniper!" in the build's picture was test data (flaw C20) |
| 12 | Which settings the sheep's meshes are built with (corner shading, soft edges), so the wolf's match |
| 13 | Anything in this pack that the code makes impossible or pointless |

## 3. Checks, and what done means

Each file ends with its own checks. These hold for every step from W2 on:

1. **The usual.** Type check, all tests and the build pass.
2. **Proof that no rule changed.** Record one game with raids on, with fixed words, a fixed seed and a fixed clock, after W1. After every later step it gives the same record to the millisecond: every word, count, winner, pick, wool and turn. The look changes nothing the engine knows.
3. **Every moment lasts as long as the settings say**, and the next turn starts on the same frame as before.
4. **The frame test** (file 04, check 1) and **the seen test** (file 05, check 3).
5. **The light targets** (file 04, section 6), with numbers.
6. **The flash test** on a whole raid: brightness changes by at most 8% a frame; nothing blinks more than three times a second.
7. **Reduced motion:** the list of file 04, section 9, shown in a clip.
8. **No shorn sheep, in any picture or clip of any pull request.** And the victim is whole at 1,500 ms (file 05, check 4).
9. **Nothing random:** the same raid from one recording draws the same on every frame (wolf, sheep, tufts, puffs).
10. **Cost,** with numbers in every pull request:

    | Thing | Limit |
    |---|---|
    | The wolf | 6,000 triangles; 30 draw calls |
    | Small effects | 60 cubes at once, in at most 3 draw calls |
    | Frame time in any moment of the raid | At most 1.0 ms more than today's raid, on the High and the Low tier |
    | The raid's chunk | Say by how many bytes it and the main bundle change. The wolf's data loads only with the raid |

    If a limit is missed: stop and report. Never thin the wolf to meet a number.
11. **The style lint** passes on every raid file: no off-ladder size, no off-palette colour, no `Math.random`.
12. **Words:** no player-facing text says "shear"; no raid label is in capitals; every new or changed line has its French.
13. **Screenshots in every pull request,** beside the build's five and their close-ups, at 1440 x 900 and 390 x 844.

## 4. Changes Brian did not ask for, to confirm at the stops

- A whole new wolf: its shape, and its colour (warm grey in place of blue).
- The full moon behind the howl.
- At the fleece the victim turns to run and the other sheep react. (Whole bodies only; no model changes.)
- The wolf sits, nods to the winner, and looks at the sheep under the pointer.
- The fleece's camera: side on, travelling with the spring.
- The 80 ms of stillness when the jaws shut.
- The wolf trots out with the wool in its mouth, and scuttles out when nobody wins.
- The pool of light follows the wolf.
- Ear tags in place of the cards, and their numbers on the name tags.
- The seat panel's chain pips, and the panel sliding away under the band.
- The band: 104 high, claw rakes, no hazard tape. The fleece ribbon: no sunburst, and later.
- The word bar's solid letters, thicker fuse and chain links, in the raid only.
- Two sound cues moved in time.
- "Rare" becomes 1 chance in 4; the lobby's hint is reworded.

## 5. Open choices for Brian (the defaults are used unless he says otherwise)

| # | Choice | Default | Other |
|---|---|---|---|
| 1 | The chance on Normal | 1 in 2 each round | 1 in 3; or 2 in 3 |
| 2 | A guard on the chance | None: pure chance | Never two rounds running; or at least one raid in a game of three rounds or more |
| 3 | The wolf's coat | Warm mid grey (`wolfGrey` step 0 at lightness 0.53) | A darker charcoal (0.47). Not blue |
| 4 | The howl | Inside a full moon | No moon: against the sky with a pale rim of light |
| 5 | The fleece | The sheep turns to run; side on | The sheep stays facing in and the wolf reaches over its shoulder (this would need its own staging) |
| 6 | The pick | Ear tags | Today's cards in a colour that is not navy |
| 7 | The seat panel in the race | Chain pips | Left as it is |
| 8 | The wool | Carried out in its mouth | Swallowed at 1,460 ms (the puff shrinks into the mouth); it trots out licking its lips |
| 9 | The first thing seen | Two eyes in the dark for 150 ms | The whole wolf from the first frame |
| 10 | The held beat at the chomp | 80 ms | 50; or none |

## 6. The entry for `CLAUDE.md`

Add this in W0. Fill in each date when Brian answers.

```markdown
## The wolf raid's look (docs/raid/look/, from 2026-12-04)

Standing rules (docs/raid/look/README.md has the full text):
- The wolf is data: docs/raid/look/data/wolf.json, poses.json, clips.json, through the generated file. Never type,
  round or reshape a box, an angle or a time. If it looks wrong, stop and say so.
- The sheep is never shown shorn. The wolf's teeth and paws never touch a sheep: only the wool puff, which is not
  part of the sheep. A sheep is moved, turned and scaled as a whole; its model never changes.
- A paw on the ground does not slide. Nothing in the raid is random.
- The wolf stays inside its frame in every shot; no name tag, ribbon or bar is ever drawn on it.
- After any raid the word bar is empty and takes keys.
- No raid label is in capitals. No text says "shear".
- The raid's engine files are fenced. The look never changes a rule, a length of time or a sound file.
```

## 7. The prompt for Claude Code (one step per session)

```
You are doing one step of docs/raid/look (the wolf raid's look). Step: W0.
1. With the Read tool, read CLAUDE.md to its last line, then docs/raid/look/README.md and every plan file the step
   names in file 08, every word. Open the pictures in docs/raid/look/reference/ that those files name, and the
   build's pictures in reference/build-today/.
2. Branch raid/look-<step> from the tip of main. For W0, change nothing: read and report (file 08, section 2).
3. Make only this step's changes. From W2 to W6 the new look runs only with ?raid=look2; players keep today's raid.
4. The wolf, its poses and its clips come from docs/raid/look/data through the generated file: never type, round
   or reshape a box, an angle or a time. Every colour comes from LADDER through solid() or from the kit's tokens;
   every pixel grid from data/pixel-art.json; every string from the language files, in English and French.
   If a number, a model (the moon) or a sound is missing, stop and ask. Do not invent it, model it or swap it.
5. The pictures in reference/ show where things are, how big they are and which paint they take. They were drawn
   by a simple renderer: match their shapes, poses, places and paints, and let the game's own lights do better.
6. Run the checks of the step's files and of file 08, section 3. Put the pictures, the clips, the numbers and the
   cost in the pull request, with anything you could not do. Then stop and wait for Brian.
Never: change a rule, a length of time or a sound file; touch the raid's engine outside the one function of file
07; draw a sheep shorn or change a sheep's model; let the wolf's teeth or paws touch a sheep; model anything by
hand; use Math.random; add a footprint, a flash or a screen shake; write "shear"; restyle the main game's own
states; push to main.
```
