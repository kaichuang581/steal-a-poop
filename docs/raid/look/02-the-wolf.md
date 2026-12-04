# 02. The wolf

See `reference/wolf-turnaround.png`, `wolf-head.png` and `wolf-bones.png`. Everything here is in `data/wolf.json`.

## 0. The rule: the wolf is data

Claude Code is weak at making 3D models, so it makes none here. The wolf is a file: 100 boxes with exact corners and exact colours, sorted into 26 parts that hang on 22 bones. **The game loads the boxes. Nobody retypes them, rounds them or "improves" them.** If the wolf looks wrong, say so in the pull request and stop: the fix is made in this pack's data.

## 1. What it looks like, and why

A storybook wolf in the game's own chunky style: a big head, a deep chest, a tucked waist, a low bushy tail.

*An example.* From the side you see, front to back: a long muzzle with a black nose and one small fang over the lip; an amber eye under a dark brow; a pale mask over the cheeks and throat; a thick neck with a dark mane; a chest twice as deep as the waist; a dark ridge along the spine; and a tail that hangs in fat steps to a dark tip.

| Part of the look | What it is | The flaw it answers |
|---|---|---|
| **A big head** | The skull is 9 cells long, 9 tall and 12 wide: as wide as the chest. The muzzle is 6 long, 6 wide and 5 tall | A7, A12: it must read as a face from the table's high camera, and a long muzzle is what makes a wolf a wolf |
| **The mask** | The lower half of the skull, the cheek tufts, the lips, the jaw and the throat are pale; the upper half is coat; the brow and ears are dark | A7: from in front and from above there are three clear bands, dark, mid and pale, with the eyes between the first two |
| **Cheek tufts** | Two pale tufts, 2 cells thick, stand out from the cheeks and end in a point below the jaw | The face is 16 wide at the cheeks and 12 above: the wolf's own outline, seen from the front |
| **The brow** | A dark band across the top front of the skull, with a centre piece one cell lower between the eyes | It gives the frown without any part sticking out, so it reads from every angle |
| **Ears** | Stepped triangles: 4 wide at the foot, then 3, 2 and 1; 5 tall; their outer edge straight; pink inside | A8 |
| **A fang each side** | One cell of ivory hangs below the lip beside the jaw, even with the mouth shut | Character, at the same size as a sheep's eye |
| **Deep chest, tucked waist** | The chest is 15 cells from brisket to withers and 12 wide; the waist is 9 and 8 | A5 |
| **The spine ridge** | A dark strip 4 to 6 cells wide stands 1 cell above the back from the withers to the tail's root. The withers stand 2 above that | A3: one clean ridge, not planks. From above it is a stripe on a grey back, never a dark blot |
| **The chest front** | One pale bib in two flat pieces | A4 |
| **Legs** | Posts 4 by 4 cells under big shoulders and haunches that are part of the body's outline; paws 7 long and 6 wide, pale, with three dark toes | A6 |
| **The tail** | 16 cells long in fat steps, thicker at the brush (6 wide) than at the root (4), dark at the tip, hanging | A11 |
| **Nothing thinner than one cell, and nothing 1 cell thick but the face's details, the toes and the ridge** | The same grain as the sheep: big flat masses, with single cells kept for eyes, teeth and toes | A3 |

## 2. Its size

| Measure | Cells |
|---|---|
| Nose to rump | 40 |
| With the tail | 56 |
| Withers (the top of the shoulder hump) | 23 |
| Back at the hips | 20 |
| Top of the skull; ear tips | 26; 31 |
| Widest: the cheek tufts; the chest; the hips; the waist | 16; 12; 10; 8 |
| Belly above the ground, at the chest | 8 |

**The cell is the sheep's own cell.** The wolf is drawn at one to one, like every model. It is never scaled in the game.

**The size check, and a stop.** No sheep data was at hand for this pack. On the build's pictures a sheep's back stands about 15 cells high and today's wolf about 22 at the back and 45 from nose to rump. So this wolf should stand about one and a half times as high as a sheep's back: as today.

In step W0, measure in the game: the sheep's cell size; the height of the top of a sheep's wool (no hat) in cells; today's wolf's cell size, back height and length. Then:

- If 23 cells of the sheep's cell is between 1.3 and 1.7 times the sheep's back height: go on.
- If not: **stop and report the numbers.** The model will be issued again at another size. Do not scale it and do not change its cell.

The picture's sheep is a stand-in. The game's sheep is not changed.

## 3. Its paints

Six materials (the limit is six), all the game's own but one new row.

**The new row.** Add to `LADDER` (in `src/skin/voxel/paint.ts`, or wherever it lives now):

```ts
wolfGrey: ['#60564F', '#696059', '#736A63', '#7D746D', '#877F78'],
```

It was made from step 0 `#736A63` (lightness 0.53, strength 0.016, hue 60) by the ladder's own arithmetic. Make it again with the repo's ladder tool; if any channel differs by more than 1, use the tool's row and say so.

| Paint | Hex | Lightness | Where |
|---|---|---|---|
| `iron −1` | `#413633` | 0.34 | Ear tips |
| `iron 0` | `#4A403C` | 0.38 | Ears, the mane on the neck and withers, the crown stripe, the tail's tip |
| `iron +1` | `#544945` | 0.42 | The spine ridge, the brow, the upper eyelids |
| `wolfGrey −1` | `#696059` | 0.50 | The lower eyelids |
| `wolfGrey 0` | `#736A63` | 0.53 | The coat: body, neck, skull, tail root |
| `wolfGrey +1` | `#7D746D` | 0.57 | Shoulders, haunches, ruff, muzzle bridge, tail brush |
| `wolfGrey +2` | `#877F78` | 0.60 | Lower legs |
| `stone +2` | `#AFA69D` | 0.73 | Paws, belly, brisket |
| `trimWhite −2` | `#CEC0AC` | 0.81 | The mask: cheeks, tufts, lips, jaw, throat, bib |
| `trimWhite +2` | `#F9EDDA` | 0.95 | Fangs and lower teeth (4 cells) |
| `pink −2`, `pink −1` | `#D49A95`, `#DEA6A0` | 0.74, 0.78 | Inside the ears; the tongue |
| `ink 0` | `#362A2A` | 0.30 | Nose, toes, the roof of the mouth |
| glow `wolfEye` | `#EFBA64` | | The eyes (section 5) |

**Why warm greys (flaws A1, A2).** The wolf should be a grey thing in blue moonlight, not a blue thing. The light supplies the blue (file 04, section 6). The steps were chosen so everything in the scene sits on one ladder of lightness with no two neighbours confused:

| Mane | Ridge | Coat | Lower legs | Paws | Mask | The barn floor | A sheep's wool |
|---|---|---|---|---|---|---|---|
| 0.38 | 0.42 | 0.53 | 0.60 | 0.73 | 0.81 | 0.85 | 0.93 |

The coat is 0.40 darker than wool and 0.32 darker than the floor, so the wolf is a dark shape on a light floor beside light sheep. Its own pale parts are 0.11 darker than wool, so a tuft of wool in its mouth still shows.

The big masses that meet differ by at most 0.28 in lightness (the mask on the coat), which keeps the wolf free of harsh edges. Only single-cell details go further: the nose, the toes and the teeth.

## 4. Its bones

22 bones. A bone's pivot is the point it turns about, in cells, in the wolf's own frame: **x forward (the nose is at +x), y up (the ground is 0), z to the wolf's right.** `reference/wolf-bones.png` shows them.

| Bone | Hangs from | Pivot (x, y, z) | What it carries |
|---|---|---|---|
| `root` | (the scene) | 0, 0, 0 | The wolf's place and heading. It is on the ground, under the middle of the four paws |
| `hips` | `root` | −9, 16, 0 | Hips, waist, rump. **The whole body turns and shifts with this bone** |
| `chest` | `hips` | −2, 16, 0 | Chest, brisket, withers, the lower bib |
| `neck` | `chest` | 7, 18, 0 | Neck, ruff, mane, throat, the upper bib |
| `head` | `neck` | 12, 21, 0 | Skull, cheeks, tufts, brow, muzzle, nose, fangs, and the eye parts |
| `jaw` | `head` | 20, 18, 0 | The lower jaw, and the mouth's insides |
| `earR`, `earL` | `head` | 14, 26, ±4.5 | One ear each |
| `tail1` | `hips` | −12, 17, 0 | The tail's root |
| `tail2` | `tail1` | −17, 15, 0 | The brush and the tip |
| `frontUpR`, `frontUpL` | `chest` | 5, 14, ±5 | Shoulder and elbow cuff |
| `frontLowR`, `frontLowL` | the one above | 5, 8, ±5 | Foreleg |
| `frontPawR`, `frontPawL` | the one above | 5, 2, ±5 | Paw and toes |
| `hindUpR`, `hindUpL` | `hips` | −9.5, 14, ±4 | Haunch, hock cuff and hock |
| `hindLowR`, `hindLowL` | the one above | −10, 8, ±4 | Shank |
| `hindPawR`, `hindPawL` | the one above | −10, 2, ±4 | Paw and toes |

`R` is the wolf's right (+z), `L` its left.

**Legs are two bones and a paw.** Upper and lower are 6 cells each in front, 6.02 and 6 behind. The paw's pivot is 2 cells above its sole. File 03 says how they are solved.

**How the joints stay closed.** No gap may open when a joint turns:

- At an elbow or a hock, the lower leg reaches 2 cells up into a "cuff" on the upper leg that has the lower leg's own colour. The two overlap in one colour, so the seam cannot be seen at any angle.
- At the spine, the chest carries a plug 3 cells long that lies hidden inside the waist.
- The neck's foot lies inside the chest, the skull's back wraps the neck's top, the jaw's back lies inside the cheeks, the tail's root lies inside the rump, and each leg's lower end lies inside its paw.

If today's wolf already has a skeleton that fits these bones, keep its code and give it these pivots and parts. If it does not fit, say so in W0.

## 5. Its eyes and its mouth

**Eyes.** Each eye is 2 cells tall, 1 deep and 2 wide, set into the front corner of the skull so it shows from the front, the side and above. The skull has an empty socket there (the two boxes with colour `none`). Four small parts fill it, all on the `head` bone:

| Part | Cells | Paint |
|---|---|---|
| `eyesTop` | The upper half of both eyes | glow `wolfEye` |
| `eyesBottom` | The lower half of both eyes | glow `wolfEye` |
| `lidsTop` | The same cells as `eyesTop` | `iron +1`, the brow's paint |
| `lidsBottom` | The same cells as `eyesBottom` | `wolfGrey −1` |

| Eyes | Shown |
|---|---|
| `open` | `eyesTop`, `eyesBottom` |
| `squint` | `lidsTop`, `eyesBottom`: the brow comes down over half the eye |
| `closed` | `lidsTop`, `lidsBottom` |

Never show an eye part and the lid part of the same half together.

**The glow (flaw A9).** The eye cells are drawn in their own colour, unlit, never tinted and never hazed. Each eye has one soft round sprite of the same colour, 0.10 m in radius, at strength 0.35. On screen the sprite is never wider than two and a half times the eye. No bloom pass on it. The eyes do not flash, pulse or flicker.

**The mouth.** The part `mouthInside` (a tongue and two lower teeth, on the `jaw` bone) is shown only while the jaw is open 2 degrees or more. With the jaw shut it would lie inside the muzzle. The roof of the mouth is dark, so an open mouth reads as dark with a pink tongue and two pale teeth. Nothing is red.

## 6. Getting the data into the game

1. Copy this pack to `docs/raid/look/`.
2. Add a generator beside the one the dream uses (`tools/dream/packModels.mjs`), for example `tools/raid/packWolf.mjs`. It reads `docs/raid/look/data/wolf.json`, `poses.json` and `clips.json` and writes one generated file beside today's wolf code (for example `src/skin/raid/wolf.gen.ts`): the bones with their parents and pivots; each part's bone, cell boxes and paints as plain number rows; the poses; the clips. The file is generated: never edit it by hand. **A test fails if it does not match the JSON** (compare a hash).
3. It loads only with the raid's own chunk, never in the main bundle.
4. Each part is filled into its own `Grid` at the wolf's cell size, with `solid(material, step)` for its paint, box by box in the file's order (a later box paints over an earlier one; `none` empties the cells). It is meshed by the same builder, with the same settings, as the sheep. One mesh per part, hung on its bone.
5. At rest every part is on one grid of whole cells. Parts leave that grid only when a bone turns.

**Boxes in the file:**

```json
{"n": "brow, centre", "c": "iron:1", "b": [19, 23, -2, 20, 24, 2]}
```

`b` is `[x0, y0, z0, x1, y1, z1]` in cells and fills from the first corner up to, not including, the second. `c` is `material:step`, or `glow:wolfEye`, or `none`.

## 7. The parts

| Part | Bone | Boxes | | Part | Bone | Boxes |
|---|---|---|---|---|---|---|
| `hips` | `hips` | 10 | | `tail1` | `tail1` | 2 |
| `chest` | `chest` | 7 | | `tail2` | `tail2` | 3 |
| `neck` | `neck` | 7 | | `frontUpR`, `frontUpL` | their own | 2 each |
| `head` | `head` | 17 | | `frontLowR`, `frontLowL` | their own | 1 each |
| `eyesTop`, `eyesBottom` | `head` | 2 each | | `frontPawR`, `frontPawL` | their own | 4 each |
| `lidsTop`, `lidsBottom` | `head` | 2 each | | `hindUpR`, `hindUpL` | their own | 3 each |
| `earR`, `earL` | their own | 6 each | | `hindLowR`, `hindLowL` | their own | 1 each |
| `jaw` | `jaw` | 1 | | `hindPawR`, `hindPawL` | their own | 4 each |
| `mouthInside` | `jaw` | 3 | | | | |

100 boxes, 6,504 cells.

## 8. What goes

Today's wolf model: its boxes, its plank saddle, its plate ruff, its paints. Its skeleton code, its walking code and its place in the scene stay where they can serve the new bones (W0 says which).

The 2D husky face goes too (file 06, section 1).

## 9. Checks for this file

1. The generated file matches the JSON (the hash test).
2. For every part built in the game: the number of filled cells, the bounds, and the count of cells of each paint equal those computed from `wolf.json`.
3. **The prop board.** Add `?preview=wolf` (dev only): the wolf alone on the studio colour `#ECEBE6`, in the six views of `wolf-turnaround.png` and the eight of `wolf-head.png`. Put the game's boards beside the pack's in the pull request. Brian compares them at the stop.
4. The size check of section 2, with the numbers.
5. **No flicker.** At rest the pack found none. In the game, turn each bone slowly through its range (file 03, section 2) on the prop board and look at every joint; record a clip.
6. The style lint passes: no off-ladder size, no off-palette colour, no random colour.
7. Cost: say how many triangles and draw calls the wolf takes. The limits are 6,000 and 30 (file 08).
