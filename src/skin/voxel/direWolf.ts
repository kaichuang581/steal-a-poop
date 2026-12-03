import type { BufferGeometry } from 'three';
import { buildGeometry } from './mesher';
import { shadeRaw } from './paint';
import { Grid } from './primitives';
import type { V3 } from './primitives';
import { CHAR } from './sheep';
import type { Part } from './sheep';

/**
 * The raid's wolf (Brian, 2026-12-03: "the models for it ... are really underwhelming"): a dire wolf built cell by
 * cell on the animals' own grid (CHAR), far bigger than a sheep once drawn (raid/RaidWolf.tsx draws it at WOLF_DRAW).
 * A deep chest and a tucked waist, a hump of shoulders with raised hackles down the spine, a pale ruff on the chest,
 * a long head with cheek tufts, a jaw that opens on a hinge over a tongue and fangs, one torn ear, clawed paws and a
 * heavy tail. Its eyes are a mesh of their own, so they can burn. Front is +z, the ground is y = 0, cells are CHAR.
 *
 * Every part's cells overlap its neighbour's only inside solid fur, never face on face: two flush faces flicker.
 * Legs stand one cell inside the flank and reach up into the body, so a swinging leg never opens a gap at its top.
 */
const s = CHAR;
const BACK = '#2A2E3B', FUR = '#434A5C', UNDER = '#6F778C', RUFF = '#99A2B7';
const INK = '#0E0F15', BONE = '#F1EBDC', CLAW = '#C9C3B4', GUM = '#6B2430', TONGUE = '#B84E5A', EAR = '#4B4553', EYE = '#FFD25E', WOOL = '#F4EFE6', WOOL_SHADE = '#D5CFC4';

type Range = readonly [number, number];
const fill = (g: Grid, [x0, x1]: Range, [y0, y1]: Range, [z0, z1]: Range, hex: string) => {
  for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++) g.set(x, y, z, shadeRaw(hex));
};
const paint = (g: Grid, x: number, y: number, z: number, hex: string) => { if (g.has(x, y, z)) g.set(x, y, z, shadeRaw(hex)); };
/** Cells are laid out about x = 0 as whole cells (-6..6), which the mesher draws from x*s to (x+1)*s: half a cell is taken off, so the model is centred. */
function part(g: Grid, pivot: V3): Part {
  const geo = buildGeometry(g.map, g.size);
  geo.translate(-pivot[0] - s / 2, -pivot[1], -pivot[2]);
  return { geo, pivot, voxels: g.count };
}
const at = (x: number, y: number, z: number): V3 => [x * s, y * s, z * s];

export interface DireWolfModel {
  body: Part;
  /** The skull, upper snout, ears and upper teeth; pivot at the nape. */
  head: Part;
  /** The lower jaw, tongue and lower fangs; a child of the head, hinged under the eyes. */
  jaw: Part;
  /** Both eyes, a mesh of their own (they glow); a child of the head. */
  eyes: Part;
  /** Where each eye is, in the head's own metres (for a halo). */
  eyeAt: [V3, V3];
  /** The tip of the muzzle, in the head's own metres (breath, the wool it carries off). */
  muzzle: V3;
  tail: Part;
  /** Front left, front right, hind left, hind right; pivots at the shoulder and the hip. */
  legs: [Part, Part, Part, Part];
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

  // ---- body: a deep chest on long legs, a tucked waist, the haunch, the shoulders' hump and a thick neck, one mesh
  const body = new Grid(s);
  fill(body, [-6, 6], [11, 22], [5, 14], FUR);    // the chest
  fill(body, [-4, 4], [14, 21], [1, 4], FUR);     // the waist, tucked up; the back slopes down to the rump
  fill(body, [-4, 4], [14, 20], [-3, 0], FUR);
  fill(body, [-5, 5], [12, 20], [-7, -4], FUR);   // the haunch
  fill(body, [-5, 5], [12, 19], [-10, -8], FUR);
  for (const x of [-6, 6]) for (let z = 5; z <= 14; z++) for (const y of [11, 12, 22]) body.del(x, y, z); // the chest's corners, rounded
  for (const x of [-5, 5]) for (let z = 5; z <= 14; z++) body.del(x, 11, z);
  for (const x of [-5, 5]) for (let z = -10; z <= -4; z++) for (const y of [12, 19, 20]) if (y !== 19 || z <= -8) body.del(x, y, z);
  for (let x = -5; x <= 5; x++) for (const y of [12, 13, 19]) body.del(x, y, -10);                       // the rump, rounded
  for (let x = -6; x <= 6; x++) for (let y = 11; y <= 22; y++) if (Math.abs(x) + (y < 14 ? 14 - y : 0) > 7) body.del(x, y, 5); // the chest's back edge
  fill(body, [-5, 5], [23, 24], [6, 13], BACK);   // the shoulders' hump
  fill(body, [-3, 3], [25, 25], [8, 12], BACK);
  const top = (z: number) => (z >= 1 ? 21 : z >= -7 ? 20 : 19);
  for (let z = -9; z <= 4; z++) fill(body, [-1, 1], [top(z) + 1, top(z) + 1], [z, z], BACK); // the spine
  fill(body, [-5, 5], [17, 25], [14, 16], FUR);   // the neck, thick, up to the nape
  fill(body, [-3, 3], [26, 26], [13, 16], BACK);
  for (const x of [-5, 5]) for (const y of [17, 25]) for (let z = 14; z <= 16; z++) body.del(x, y, z);
  // Countershading: the back dark, the belly pale.
  for (const v of [...body.map.values()]) {
    if (v.y >= (v.z >= 5 ? 21 : top(v.z) - 1)) v.c = shadeRaw(BACK);
    else if (!body.has(v.x, v.y - 1, v.z) || !body.has(v.x, v.y - 2, v.z)) v.c = shadeRaw(UNDER);
  }
  // The ruff: pale fur standing off the chest and round the neck, ragged along its lower edge.
  fill(body, [-5, 5], [13, 19], [15, 15], UNDER);
  fill(body, [-4, 4], [14, 18], [16, 16], RUFF);
  fill(body, [-2, 2], [15, 17], [17, 17], RUFF);
  for (const x of [-5, -3, -1, 1, 3, 5]) body.set(x, 12, 15, shadeRaw(UNDER));
  for (const x of [-4, -2, 0, 2, 4]) body.set(x, 13, 16, shadeRaw(RUFF));
  for (const x of [-6, 6]) for (let y = 14; y <= 20; y++) paint(body, x, y, 14, UNDER);
  for (const x of [-6, 6]) for (let y = 16; y <= 23; y += 2) body.set(x, y, 15, shadeRaw(UNDER));       // the mane's ends, standing off the neck
  // Hackles: a saw's edge of bristles over the hump and down the spine.
  for (let z = 8; z <= 12; z++) { body.set(0, 26, z, shadeRaw(BACK)); if (z % 2 === 0) body.set(0, 27, z, shadeRaw(BACK)); }
  for (const x of [-2, -1, 1, 2]) for (const z of [9, 11]) body.set(x, 26, z, shadeRaw(BACK));
  for (let z = 6; z <= 7; z++) for (let x = -1; x <= 1; x++) body.set(x, 25, z, shadeRaw(BACK));
  for (let z = -8; z <= 5; z++) { const k = ((z % 3) + 3) % 3, y = (z >= 5 ? 22 : top(z) + 1) + 1; if (k !== 2) body.set(0, y, z, shadeRaw(BACK)); if (k === 0) body.set(0, y + 1, z, shadeRaw(BACK)); }

  // ---- head: a broad skull, cheek ruffs, a heavy snout, tall ears, the upper teeth; its plug reaches back into the neck
  const head = new Grid(s);
  fill(head, [-4, 4], [20, 26], [17, 23], FUR);
  fill(head, [-4, 4], [27, 27], [17, 21], BACK);                 // the crown; the forehead steps down to the brow
  fill(head, [-3, 3], [21, 25], [13, 16], FUR);                  // the plug inside the neck
  for (let x = -4; x <= 4; x++) for (let z = 17; z <= 23; z++) paint(head, x, 26, z, BACK);
  for (const sx of [-1, 1]) { paint(head, 2 * sx, 25, 23, INK); paint(head, 3 * sx, 25, 23, INK); paint(head, 4 * sx, 26, 23, INK); paint(head, 2 * sx, 24, 23, INK); } // the brows, slanting down to the snout
  for (const sx of [-1, 1]) {
    fill(head, [5 * sx, 5 * sx], [19, 24], [17, 20], UNDER);     // cheek ruffs, swept back and down
    fill(head, [6 * sx, 6 * sx], [20, 22], [17, 18], RUFF);
    fill(head, [5 * sx, 5 * sx], [18, 18], [17, 18], RUFF);
    fill(head, [4 * sx, 4 * sx], [19, 19], [17, 20], UNDER);
    head.set(7 * sx, 21, 17, shadeRaw(RUFF));
    for (let z = 19; z <= 23; z++) { paint(head, 4 * sx, 20, z, UNDER); paint(head, 4 * sx, 21, z, UNDER); }
    for (let z = 21; z <= 23; z++) paint(head, 4 * sx, 22, z, UNDER);
  }
  fill(head, [-2, 2], [21, 23], [24, 30], FUR);                  // the snout
  fill(head, [-2, 2], [24, 24], [24, 27], FUR);                  // its stop, stepping up to the brow
  fill(head, [-3, 3], [21, 22], [24, 25], FUR);                  // the muzzle's root, broad under the eyes
  for (const x of [-2, 2]) head.del(x, 23, 30);
  for (let z = 24; z <= 30; z++) for (let x = -3; x <= 3; x++) { paint(head, x, 24, z, BACK); if (!head.has(x, 24, z)) paint(head, x, 23, z, BACK); } // its bridge
  for (let z = 24; z <= 30; z++) for (const x of [-3, -2, 2, 3]) { if (!head.has(x + Math.sign(x), 22, z)) { paint(head, x, 22, z, UNDER); paint(head, x, 21, z, INK); } } // pale sides over a dark lip
  for (let x = -2; x <= 2; x++) paint(head, x, 21, 30, INK);
  for (let x = -2; x <= 2; x++) paint(head, x, 22, 30, UNDER);                                       // the muzzle's pale end, under the nose
  for (const x of [-2, 2]) for (let z = 28; z <= 29; z++) paint(head, x, 22, z, UNDER);
  for (let z = 24; z <= 29; z++) for (let x = -1; x <= 1; x++) paint(head, x, 21, z, GUM);            // the roof of the mouth
  fill(head, [-1, 1], [23, 23], [31, 31], INK);                  // the nose
  head.set(0, 22, 31, shadeRaw(INK));
  for (let x = -1; x <= 1; x++) paint(head, x, 23, 30, INK);
  for (const sx of [-1, 1]) {                                    // upper teeth: a long fang at the front, two behind it
    fill(head, [2 * sx, 2 * sx], [19, 20], [28, 28], BONE);
    head.set(2 * sx, 20, 26, shadeRaw(BONE));
    head.set(3 * sx, 20, 24, shadeRaw(BONE));
    head.set(sx, 20, 30, shadeRaw(BONE));
  }
  for (const sx of [-1, 1]) {                                    // ears, tall and pointed
    fill(head, [Math.min(2 * sx, 4 * sx), Math.max(2 * sx, 4 * sx)], [28, 29], [18, 19], BACK);
    fill(head, [Math.min(3 * sx, 4 * sx), Math.max(3 * sx, 4 * sx)], [30, 31], [18, 19], BACK);
    fill(head, [4 * sx, 4 * sx], [32, 33], [18, 18], BACK);
    for (const y of [28, 29, 30]) paint(head, 3 * sx, y, 19, EAR);  // the ear's inside, seen from in front
  }
  head.del(-4, 33, 18); head.del(-4, 32, 18); head.del(-3, 31, 19); head.del(-4, 30, 19); // the left ear is torn
  // A scar through the right brow and down the cheek.
  for (const [x, y, z] of [[4, 23, 23], [4, 22, 23], [4, 21, 23]] as const) paint(head, x, y, z, RUFF);

  // ---- eyes: on the face under the brow, either side of the snout's root; the outer cell stands taller, so the stare slants
  const eyes = new Grid(s);
  for (const sx of [-1, 1]) for (const [x, y] of [[3, 24], [4, 24], [4, 25]] as const) { head.del(x * sx, y, 23); eyes.set(x * sx, y, 23, shadeRaw(EYE)); }

  // ---- jaw: hinged under the eyes; a pale chin, dark lips, the tongue, fangs that stand up when it opens
  const jaw = new Grid(s);
  fill(jaw, [-1, 1], [19, 20], [23, 29], UNDER);
  fill(jaw, [-2, 2], [19, 20], [23, 25], UNDER);
  fill(jaw, [-1, 1], [18, 18], [24, 27], UNDER);
  for (let z = 25; z <= 26; z++) jaw.set(0, 17, z, shadeRaw(RUFF));
  for (let z = 23; z <= 29; z++) for (const x of [-2, -1, 1, 2]) if (!jaw.has(x + Math.sign(x), 20, z)) paint(jaw, x, 20, z, INK);
  for (let z = 24; z <= 28; z++) paint(jaw, 0, 20, z, z === 24 ? GUM : TONGUE);
  for (let z = 23; z <= 25; z++) paint(jaw, -1, 20, z, GUM), paint(jaw, 1, 20, z, GUM);
  paint(jaw, 0, 20, 29, INK);
  for (const sx of [-1, 1]) { jaw.set(sx, 21, 28, shadeRaw(BONE)); jaw.set(sx, 21, 26, shadeRaw(BONE)); }

  // ---- tail: heavy and bushy, hanging; the rig lifts it
  const tail = new Grid(s);
  fill(tail, [-1, 1], [17, 20], [-12, -10], BACK);
  fill(tail, [-2, 2], [14, 20], [-17, -13], BACK);
  fill(tail, [-1, 1], [12, 17], [-21, -18], FUR);
  fill(tail, [0, 0], [11, 14], [-23, -22], UNDER);
  for (const x of [-2, 2]) for (const [y, z] of [[14, -17], [20, -13], [14, -13], [20, -17], [20, -16], [14, -14], [20, -14]] as const) tail.del(x, y, z);
  for (let x = -2; x <= 2; x++) for (let z = -17; z <= -13; z++) { paint(tail, x, 14, z, FUR); paint(tail, x, 15, z, FUR); }
  for (let z = -16; z <= -12; z += 2) tail.set(0, 21, z, shadeRaw(BACK));

  // ---- legs: one cell inside the flank, reaching up into the body; dark socks, pale claws
  const front = (sx: number) => {
    const g = new Grid(s), x0 = sx > 0 ? 3 : -5, x1 = x0 + 2;
    fill(g, [x0, x1], [0, 10], [9, 11], FUR);
    fill(g, [x0 + 1, x0 + 1], [11, 14], [10, 10], FUR);           // up inside the chest
    fill(g, [x0, x1], [6, 10], [8, 8], FUR);                      // the elbow's fur
    fill(g, [6 * sx, 6 * sx], [5, 10], [9, 11], FUR);             // the forearm, heavy under the shoulder
    g.set(x0 + 1, 5, 8, shadeRaw(FUR));
    fill(g, [x0, x1], [0, 1], [9, 13], BACK);                     // the paw
    fill(g, [x0, x1], [2, 2], [9, 12], BACK);
    for (const x of [x0, x1]) g.set(x, 0, 14, shadeRaw(CLAW));    // claws
    for (let y = 3; y <= 10; y++) paint(g, sx > 0 ? x0 : x1, y, 10, UNDER);
    return part(g, at(x0 + 1, 12, 10.5));
  };
  const hind = (sx: number) => {
    const g = new Grid(s), x0 = sx > 0 ? 3 : -5, x1 = x0 + 2, out = 6 * sx;
    fill(g, [x0, x1], [0, 6], [-10, -8], FUR);                    // the shank, set back
    fill(g, [x0, x1], [5, 11], [-9, -6], FUR);                    // up to the hip, under the haunch
    fill(g, [x0 + 1, x0 + 1], [12, 15], [-8, -7], FUR);
    fill(g, [out, out], [9, 18], [-9, -4], FUR);                  // the thigh, a slab on the haunch's side
    for (const [y, z] of [[18, -9], [18, -4], [9, -4], [9, -9], [10, -4], [17, -4]] as const) g.del(out, y, z);
    fill(g, [x0, x1], [0, 1], [-10, -6], BACK);                   // the paw
    fill(g, [x0, x1], [2, 2], [-10, -7], BACK);
    for (const x of [x0, x1]) g.set(x, 0, -5, shadeRaw(CLAW));
    return part(g, at(x0 + 1, 13, -7));
  };
  const legs = [front(-1), front(1), hind(-1), hind(1)] as [Part, Part, Part, Part];

  // ---- the wool it carries off: a lump in its teeth
  const clump = new Grid(s);
  fill(clump, [-3, 3], [18, 21], [29, 32], WOOL);
  fill(clump, [-2, 2], [17, 22], [30, 33], WOOL);
  for (const x of [-3, 3]) for (const [y, z] of [[18, 29], [21, 29], [18, 32], [21, 32]] as const) clump.del(x, y, z);
  for (const v of clump.map.values()) if (v.y <= 18) v.c = shadeRaw(WOOL_SHADE);
  clump.set(-4, 19, 30, shadeRaw(WOOL)); clump.set(4, 20, 31, shadeRaw(WOOL)); clump.set(1, 23, 31, shadeRaw(WOOL));

  const headPivot = at(0, 22, 17);
  const rel = (x: number, y: number, z: number): V3 => [x * s - headPivot[0], y * s - headPivot[1], z * s - headPivot[2]];
  const wool = buildGeometry(clump.map, s);
  wool.translate(-headPivot[0] - s / 2, -headPivot[1], -headPivot[2]);
  wolf = {
    body: part(body, at(0, 17, -7)),
    head: part(head, headPivot),
    jaw: part(jaw, at(0, 21, 23)),
    eyes: part(eyes, headPivot),
    eyeAt: [rel(-3.6, 24.7, 24), rel(3.6, 24.7, 24)],
    muzzle: rel(0, 21, 32),
    tail: part(tail, at(0, 19, -10)),
    legs,
    wool,
    mid: 1 * s,
    size: { length: 55 * s, height: 34 * s, shoulder: 26 * s, nose: 31 * s },
  };
  return wolf;
}
