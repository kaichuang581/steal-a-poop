import type { BufferGeometry } from 'three';
import { HINGE, HIPS, LEGS, NAPE, TAIL } from '../raid/wolfBones';
import type { LegBones } from '../raid/wolfBones';
import { buildGeometry } from './mesher';
import { shadeRaw } from './paint';
import { Grid } from './primitives';
import type { V3 } from './primitives';
import { CHAR } from './sheep';
import type { Part } from './sheep';

/**
 * The raid's wolf (Brian, 2026-12-03: "even the wolf model could probably be slightly refined"): a dire wolf built cell
 * by cell on the animals' own grid (CHAR), far bigger than a sheep once drawn (raid/wolfAct.ts WOLF_DRAW).
 *
 * What makes it read as a wolf, and at night:
 *  - a grey coat in three tones that touch in steps: a dark saddle down the back and over the crown, mid grey flanks,
 *    pale legs, belly, cheeks and muzzle. Nothing is black but its nose, lips and claws, so its shape and its gait
 *    show in the dark barn (the first model was near black all over and read as a blob);
 *  - legs with joints: an elbow in front, the hock's backward step behind (raid/wolfBones.ts has the bones);
 *  - a deep chest, a tucked waist, a level back that falls to the croup, a mane standing in broad steps, never a comb
 *    of single cubes;
 *  - a long head with a pale face under a dark brow, so the amber eyes sit in a band of shadow; tall three-step ears,
 *    the left one torn; two long fangs that show only past the lip;
 *  - a heavy tail in two parts, built lying straight back (the rig hangs it and lets its end trail).
 *
 * Every part's cells overlap its neighbour's only inside solid fur, never face on face: two flush faces flicker.
 * Front is +z, the ground is y = 0, x = 0 is its middle.
 */
const s = CHAR;
const SADDLE = '#454C60', COAT = '#666F86', PALE = '#A2AABF', CREAM = '#D3D8E4';
const INK = '#14161F', BONE = '#F1EBDC', GUM = '#6B2430', TONGUE = '#B84E5A', EAR_IN = '#6E5563', EYE = '#FFD25E', WOOL = '#F4EFE6', WOOL_SHADE = '#D5CFC4';

type Range = readonly [number, number];
const fill = (g: Grid, [x0, x1]: Range, [y0, y1]: Range, [z0, z1]: Range, hex: string) => {
  for (let x = Math.min(x0, x1); x <= Math.max(x0, x1); x++) for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++) g.set(x, y, z, shadeRaw(hex));
};
const paint = (g: Grid, x: number, y: number, z: number, hex: string) => { if (g.has(x, y, z)) g.set(x, y, z, shadeRaw(hex)); };
const cut = (g: Grid, [x0, x1]: Range, [y0, y1]: Range, [z0, z1]: Range) => {
  for (let x = Math.min(x0, x1); x <= Math.max(x0, x1); x++) for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++) g.del(x, y, z);
};
/** Cells are laid out about x = 0 as whole cells (-5..5), which the mesher draws from x*s to (x+1)*s: half a cell is taken off, so the model is centred. */
function part(g: Grid, pivot: V3): Part {
  const geo = buildGeometry(g.map, g.size);
  geo.translate(-pivot[0] - s / 2, -pivot[1], -pivot[2]);
  return { geo, pivot, voxels: g.count };
}
const at = (x: number, y: number, z: number): V3 => [x * s, y * s, z * s];

export interface WolfLeg {
  /** Shoulder to elbow, or hip to hock; pivot at the shoulder or hip. */
  upper: Part;
  /** Elbow or hock down to the paw; a child of `upper`, pivot at that joint. */
  lower: Part;
}
export interface DireWolfModel {
  body: Part;
  /** The skull, snout, ears and upper fangs; pivot at the nape. */
  head: Part;
  /** The lower jaw, tongue and lower fangs; a child of the head, hinged under the eyes. */
  jaw: Part;
  /** Both eyes, a mesh of their own (they glow); a child of the head. */
  eyes: Part;
  /** Where each eye is, in the head's own metres (for its glint). */
  eyeAt: [V3, V3];
  /** The tail's root half (pivot on the croup) and its end (a child of the root, pivot where the two meet). */
  tail: Part;
  tailEnd: Part;
  /** Front left, front right, hind left, hind right. */
  legs: [WolfLeg, WolfLeg, WolfLeg, WolfLeg];
  /** A mouthful of wool, in the head's frame at the jaws. */
  wool: BufferGeometry;
  /** The middle of the body, between the fore and hind legs, along z: whoever places the wolf places this point. */
  mid: number;
  /** Nose to tail and ground to ear tips, metres at scale 1. */
  size: { length: number; height: number; shoulder: number; nose: number };
}

let wolf: DireWolfModel | null = null;

export function direWolfModel(): DireWolfModel {
  if (wolf) return wolf;

  // ---- body: a deep chest, a tucked waist, the haunch, the withers and a thick neck reaching forward, one mesh
  const body = new Grid(s);
  fill(body, [-5, 5], [12, 23], [5, 15], COAT);     // the chest
  fill(body, [-2, 2], [11, 11], [7, 13], COAT);     // its keel, between the front legs
  fill(body, [-4, 4], [15, 22], [1, 4], COAT);      // the waist, tucked up toward the haunch
  fill(body, [-4, 4], [16, 22], [-3, 0], COAT);
  fill(body, [-5, 5], [13, 22], [-9, -4], COAT);    // the haunch
  fill(body, [-4, 4], [15, 21], [-10, -10], COAT);  // the rump
  fill(body, [-4, 4], [24, 24], [6, 15], COAT);     // the withers
  fill(body, [-4, 4], [16, 25], [14, 17], COAT);    // the neck, up and forward to the nape
  fill(body, [-3, 3], [26, 26], [14, 17], COAT);
  // Long edges rounded: a cell off each corner of the chest and the haunch, two off the neck's.
  for (let z = 5; z <= 15; z++) { for (const x of [-5, 5]) for (const y of [12, 13, 23]) body.del(x, y, z); for (const x of [-4, 4]) body.del(x, 12, z); }
  for (let z = -9; z <= -4; z++) { for (const x of [-5, 5]) for (const y of [13, 14, 22]) body.del(x, y, z); for (const x of [-4, 4]) body.del(x, 13, z); }
  for (let z = 16; z <= 17; z++) for (const x of [-4, 4]) for (const y of [16, 17, 25]) body.del(x, y, z);
  for (const x of [-4, 4]) for (let z = -3; z <= 4; z++) body.del(x, 22, z);
  cut(body, [-5, 5], [22, 22], [-9, -8]);            // the croup falls to the tail
  cut(body, [-5, 5], [12, 13], [5, 5]);              // the chest's hind edge, stepped up to the waist
  cut(body, [-5, 5], [13, 14], [-4, -4]);            // and the haunch's fore edge
  // The mane: a ridge three cells wide from the nape to the middle of the back, and a taller crest on the withers.
  const top = (x: number, z: number) => { let y = 40; while (y > 0 && !body.has(x, y, z)) y--; return y; };
  const ridge: [number, number, number][] = [];
  for (let z = 2; z <= 17; z++) for (let x = -1; x <= 1; x++) ridge.push([x, top(x, z) + 1, z]);
  for (let z = 9; z <= 13; z++) ridge.push([0, top(0, z) + 2, z]);
  for (const [x, y, z] of ridge) body.set(x, y, z, shadeRaw(SADDLE));
  // The coat: the saddle lies over the back and comes a step further down the shoulder (the cape); the belly is pale.
  const low = (x: number, z: number) => { let y = 0; while (y < 40 && !body.has(x, y, z)) y++; return y; };
  for (const v of [...body.map.values()]) {
    const t = top(v.x, v.z), cape = v.z >= 6 && v.z <= 14 ? 3 : 2;
    if (t - v.y < cape && v.y >= 19) v.c = shadeRaw(SADDLE);
    else if (v.y - low(v.x, v.z) < 2 && v.y <= 17) v.c = shadeRaw(PALE);
  }
  // The bib: pale fur down the throat and the front of the chest, cream at its middle, standing a cell proud.
  for (let x = -4; x <= 4; x++) for (let y = 14; y <= 20; y++) for (const z of [15, 17]) if (body.has(x, y, z) && !body.has(x, y, z + 1)) paint(body, x, y, z, PALE);
  // A ruff, not a plate: broad at the throat and narrowing to a point on the breastbone, its upper rows a cell proud.
  for (const [y, half] of [[20, 3], [19, 3], [18, 2], [17, 2], [16, 1], [15, 1], [14, 0]] as const) fill(body, [-half, half], [y, y], [16, 16], PALE);
  for (const [y, half] of [[20, 2], [19, 2], [18, 1], [17, 0]] as const) fill(body, [-half, half], [y, y], [18, 18], y >= 19 ? CREAM : PALE);

  // ---- head: a broad skull, a long snout, cheek ruffs, tall ears, the upper fangs; its plug reaches back into the neck
  const head = new Grid(s);
  fill(head, [-4, 4], [21, 27], [17, 23], COAT);
  fill(head, [-3, 3], [21, 25], [13, 16], COAT);                 // the plug inside the neck
  for (let z = 17; z <= 23; z++) for (const x of [-4, 4]) { head.del(x, 27, z); head.del(x, 21, z); }
  for (let x = -4; x <= 4; x++) head.del(x, 27, 23);             // the forehead steps down to the brow
  fill(head, [-2, 2], [21, 23], [24, 30], COAT);                 // the snout
  fill(head, [-3, 3], [21, 23], [24, 25], COAT);                 // its root, broad under the eyes
  fill(head, [-2, 2], [24, 24], [24, 26], COAT);                 // the stop, stepping up to the brow
  for (const x of [-2, 2]) for (const z of [29, 30]) head.del(x, 23, z);
  // The face: a dark crown and brow, pale cheeks and muzzle, the dark coming down the bridge of the nose.
  for (const v of [...head.map.values()]) {
    if (v.z < 17) continue;
    if (v.z <= 23 && (v.y >= 26 || (v.y === 25 && (v.z <= 20 || v.z === 23)))) v.c = shadeRaw(SADDLE);
    else if (v.z <= 23 && v.y <= 23 && Math.abs(v.x) >= 3) v.c = shadeRaw(PALE);
    else if (v.z >= 24 && (Math.abs(v.x) >= 2 || v.y <= 21)) v.c = shadeRaw(PALE);
    else if (v.z >= 24 && v.y >= 23 && Math.abs(v.x) <= 1 && v.z <= 28) v.c = shadeRaw(SADDLE);
  }
  for (let z = 24; z <= 29; z++) for (let x = -1; x <= 1; x++) paint(head, x, 21, z, GUM);   // the roof of the mouth
  for (let x = -2; x <= 2; x++) paint(head, x, 21, 30, INK);                                  // the lip, under the nose
  fill(head, [-1, 1], [23, 23], [31, 31], INK);                  // the nose
  head.set(0, 22, 31, shadeRaw(INK));
  for (let x = -1; x <= 1; x++) paint(head, x, 23, 30, INK);
  for (const sx of [-1, 1]) {
    fill(head, [5 * sx, 5 * sx], [20, 23], [17, 19], PALE);      // cheek ruffs, swept back and down
    fill(head, [5 * sx, 5 * sx], [19, 19], [17, 17], PALE);
    head.del(5 * sx, 23, 19);
    fill(head, [2 * sx, 2 * sx], [19, 20], [28, 28], BONE);      // the fang
    // The ear: three cells at its root, two, then one; dark behind, its hollow facing forward.
    fill(head, [2 * sx, 4 * sx], [28, 29], [18, 19], SADDLE);
    fill(head, [3 * sx, 4 * sx], [30, 31], [18, 19], SADDLE);
    fill(head, [4 * sx, 4 * sx], [32, 33], [18, 18], SADDLE);
    for (const y of [28, 29, 30]) paint(head, 3 * sx, y, 19, EAR_IN);
  }
  cut(head, [-4, -4], [32, 33], [18, 18]); head.del(-3, 31, 19); head.del(-4, 30, 19);   // the left ear is torn

  // ---- eyes: on the face under the brow, at the skull's front corners, so they show from in front and from the side
  const eyes = new Grid(s);
  for (const sx of [-1, 1]) for (const x of [3, 4]) { head.del(x * sx, 24, 23); eyes.set(x * sx, 24, 23, shadeRaw(EYE)); }

  // ---- jaw: hinged under the eyes; a pale chin, the tongue, two fangs that stand up when it opens
  const jaw = new Grid(s);
  fill(jaw, [-2, 2], [19, 20], [23, 27], PALE);
  fill(jaw, [-1, 1], [19, 20], [28, 29], PALE);
  fill(jaw, [-1, 1], [18, 18], [24, 27], CREAM);
  for (let z = 23; z <= 28; z++) { paint(jaw, 0, 20, z, z <= 24 ? GUM : TONGUE); paint(jaw, -1, 20, z, GUM); paint(jaw, 1, 20, z, GUM); }
  for (let x = -1; x <= 1; x++) paint(jaw, x, 20, 29, INK);
  for (const sx of [-1, 1]) jaw.set(sx, 21, 28, shadeRaw(BONE));

  // ---- tail: long and bushy, built lying straight back from the croup: thickest a third of the way along, dark along
  // its top and at its end, pale beneath
  const tail = new Grid(s), tailEnd = new Grid(s);
  const brush = (g: Grid, z0: number, z1: number, wide: number, tall: number) => {
    for (let z = z1; z <= z0; z++) for (let x = -wide; x <= wide; x++) for (let y = 19 - tall; y <= 19 + tall; y++) {
      if (Math.abs(x) === 2 && Math.abs(y - 19) === tall) continue;
      g.set(x, y, z, shadeRaw(y >= 19 + tall || (wide < 2 && y >= 20) ? SADDLE : y <= 19 - tall ? PALE : COAT));
    }
  };
  brush(tail, -10, -12, 1, 1);
  brush(tail, -13, -17, 2, 2);
  brush(tailEnd, -15, -19, 2, 2);                                // its first cells lie inside the root's
  brush(tailEnd, -20, -22, 1, 1);
  for (const v of tailEnd.map.values()) if (v.z <= -21) v.c = shadeRaw(SADDLE);
  tailEnd.set(0, 19, -23, shadeRaw(SADDLE));

  // ---- legs: a cell inside the flank, reaching up into the body; pale shanks, dark toes
  const leg = (b: LegBones, i: number): WolfLeg => {
    const sx = Math.sign(b.x), x0 = b.x - 1, x1 = b.x + 1, out = b.x + 2 * sx, fore = i < 2;
    const up = new Grid(s), lo = new Grid(s);
    if (fore) {
      fill(up, [b.x, b.x], [11, 16], [9, 10], COAT);             // the upper arm, inside the chest
      fill(up, [out, out], [11, 16], [8, 11], COAT);             // the shoulder's muscle, on the chest's side
      for (const [y, z] of [[16, 8], [16, 11], [11, 11]] as const) up.del(out, y, z);
      fill(up, [x0, x1], [10, 11], [7, 9], COAT);                // the elbow, under the chest's hind edge
      fill(lo, [x0, x1], [2, 12], [9, 11], COAT);                // the forearm; its top lies inside the chest
      fill(lo, [x0, x1], [0, 1], [9, 13], PALE);                 // the paw
      fill(lo, [x0, x1], [2, 2], [12, 12], PALE);
      for (const v of lo.map.values()) if (v.y <= 6) v.c = shadeRaw(PALE);
      for (const x of [x0, x1]) lo.set(x, 0, 14, shadeRaw(INK)); // claws
      for (let x = x0; x <= x1; x++) paint(lo, x, 0, 13, COAT);  // toes
    } else {
      fill(up, [x0, x1], [9, 15], [-9, -5], COAT);               // the thigh
      fill(up, [out, out], [10, 18], [-9, -4], COAT);            // its muscle, a slab on the haunch's side
      for (const [y, z] of [[18, -9], [18, -4], [10, -4], [10, -9], [11, -4], [17, -4]] as const) up.del(out, y, z);
      fill(up, [x0, x1], [6, 9], [-10, -7], COAT);               // the second thigh, back down to the hock
      fill(up, [x0, x1], [5, 6], [-10, -9], COAT);
      cut(up, [x0, x1], [9, 10], [-5, -5]);
      for (const v of up.map.values()) if (v.y <= 7) v.c = shadeRaw(PALE);
      fill(lo, [x0, x1], [2, 7], [-10, -8], PALE);               // the hock down to the paw; its top lies inside the thigh's end
      fill(lo, [x0, x1], [0, 1], [-10, -6], PALE);
      fill(lo, [x0, x1], [2, 2], [-7, -7], PALE);
      for (const x of [x0, x1]) lo.set(x, 0, -5, shadeRaw(INK));
      for (let x = x0; x <= x1; x++) paint(lo, x, 0, -6, COAT);
    }
    return { upper: part(up, at(b.x, b.top.y, b.top.z)), lower: part(lo, at(b.x, b.knee.y, b.knee.z)) };
  };
  const legs = LEGS.map(leg) as [WolfLeg, WolfLeg, WolfLeg, WolfLeg];

  // ---- the wool it carries off: a lump in its teeth
  const clump = new Grid(s);
  fill(clump, [-3, 3], [18, 21], [29, 32], WOOL);
  fill(clump, [-2, 2], [17, 22], [30, 33], WOOL);
  for (const x of [-3, 3]) for (const [y, z] of [[18, 29], [21, 29], [18, 32], [21, 32]] as const) clump.del(x, y, z);
  for (const v of clump.map.values()) if (v.y <= 18) v.c = shadeRaw(WOOL_SHADE);
  fill(clump, [-4, -4], [19, 20], [30, 31], WOOL); fill(clump, [4, 4], [19, 20], [30, 31], WOOL);

  const headPivot = at(0, NAPE.y, NAPE.z);
  const rel = (x: number, y: number, z: number): V3 => [x * s - headPivot[0], y * s - headPivot[1], z * s - headPivot[2]];
  const wool = buildGeometry(clump.map, s);
  wool.translate(-headPivot[0] - s / 2, -headPivot[1], -headPivot[2]);
  wolf = {
    body: part(body, at(0, HIPS.y, HIPS.z)),
    head: part(head, headPivot),
    jaw: part(jaw, at(0, HINGE.y, HINGE.z)),
    eyes: part(eyes, headPivot),
    eyeAt: [rel(-3.5, 24.5, 24.3), rel(3.5, 24.5, 24.3)],
    tail: part(tail, at(0, TAIL.y, TAIL.z)),
    tailEnd: part(tailEnd, at(0, TAIL.y, TAIL.mid)),
    legs,
    wool,
    mid: 1 * s,
    size: { length: 55 * s, height: 34 * s, shoulder: 26 * s, nose: 31 * s },
  };
  return wolf;
}
