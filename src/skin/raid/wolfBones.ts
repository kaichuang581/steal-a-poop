/**
 * The raid wolf's skeleton, in the model's own cells (voxel/direWolf.ts builds the fur round these points, WolfRig.tsx
 * hinges the parts on them, wolfAct.ts places the paws with them). Pure numbers: nothing here draws.
 *
 * The model's front is +z, the ground y = 0, x = 0 its middle. A leg is two bones: shoulder to elbow to paw in front
 * (the upper one short, lying back along the chest, as a dog's does), hip to hock to paw behind. Both fold the same
 * way: the middle joint goes back and the paw comes forward under the body, which is how a wolf crouches. The paws
 * are placed on the floor and the two angles of each leg are solved from that (`solveLeg`), so a paw on the ground
 * stays where it was put while the body moves over it: no sliding, no floating.
 */

/** One cell of the model, metres (voxel/sheep.ts CHAR; a test holds the two equal). */
export const CELL = 0.04;

/** The trunk pitches about this point (the hips), and the hind legs hang from the body either side of it. */
export const HIPS = { y: 17, z: -7 } as const;
/** Where the neck ends and the head turns. */
export const NAPE = { y: 23, z: 17 } as const;
/** The jaw's hinge, under the eyes. */
export const HINGE = { y: 21, z: 23 } as const;
/** The tail's root on the croup, and where its second half is hinged (it is built lying straight back). */
export const TAIL = { y: 20, z: -10, mid: -16 } as const;

export interface LegBones {
  /** Left or right of the middle, cells. */
  x: number;
  /** The joint on the body (shoulder or hip), the joint that folds (elbow or hock), and the sole of the paw at rest. */
  top: { y: number; z: number };
  knee: { y: number; z: number };
  paw: { y: number; z: number };
  /** Which way the leg folds: -1 brings the paw forward of the upper bone's line (an elbow, a hock), +1 takes it back. */
  fold: 1 | -1;
}
const front = (x: number): LegBones => ({ x, top: { y: 15, z: 10 }, knee: { y: 11, z: 8.5 }, paw: { y: 0, z: 10.5 }, fold: -1 });
const hind = (x: number): LegBones => ({ x, top: { y: 15, z: -6 }, knee: { y: 6, z: -9 }, paw: { y: 0, z: -8 }, fold: -1 });
/** Front left, front right, hind left, hind right. */
export const LEGS: readonly [LegBones, LegBones, LegBones, LegBones] = [front(-4), front(4), hind(-4), hind(4)];

const len = (a: { y: number; z: number }, b: { y: number; z: number }) => Math.hypot(b.y - a.y, b.z - a.z);
/** The angle of the line from `a` to `b`, measured from straight down, positive toward the tail: what `rotation.x` adds to. */
const fromDown = (a: { y: number; z: number }, b: { y: number; z: number }) => Math.atan2(-(b.z - a.z), -(b.y - a.y));

/**
 * The two angles that put a leg's paw at `paw` with its top joint at `top` (both in cells, in the wolf's own upright
 * frame): `hip` turns the whole leg about its top joint and `knee` turns the lower bone about the middle joint, each
 * as `rotation.x` (positive swings what hangs below toward the tail). Out of reach, the leg is stretched straight at it.
 */
export function solveLeg(leg: LegBones, top: { y: number; z: number }, paw: { y: number; z: number }): { hip: number; knee: number } {
  const a = len(leg.top, leg.knee), b = len(leg.knee, leg.paw);
  const want = Math.max(Math.abs(a - b) + 0.05, Math.min(a + b - 0.02, len(top, paw)));
  // The knee's inside angle for that reach, against the one the leg is built with.
  const inside = Math.acos(Math.max(-1, Math.min(1, (a * a + b * b - want * want) / (2 * a * b))));
  const rest1 = fromDown(leg.top, leg.knee), rest2 = fromDown(leg.knee, leg.paw);
  // The lower bone's lean from the upper one: folded by (pi - inside) the way this leg folds.
  const lower = leg.fold * (Math.PI - inside);
  const knee = lower - (rest2 - rest1);
  // Where that puts the paw with the hip untouched, and the turn that carries it onto the line to the target.
  const ky = -a * Math.cos(rest1), kz = -a * Math.sin(rest1);
  const py = ky - b * Math.cos(rest1 + lower), pz = kz - b * Math.sin(rest1 + lower);
  const hip = Math.atan2(-(paw.z - top.z), -(paw.y - top.y)) - Math.atan2(-pz, -py);
  return { hip, knee };
}

/** Where a leg's paw ends up for two angles (the reverse of `solveLeg`), cells from the top joint. */
export function pawOf(leg: LegBones, hip: number, knee: number): { y: number; z: number } {
  const a = len(leg.top, leg.knee), b = len(leg.knee, leg.paw);
  const rest1 = fromDown(leg.top, leg.knee), rest2 = fromDown(leg.knee, leg.paw);
  const t1 = rest1 + hip, t2 = rest2 + hip + knee;
  return { y: -a * Math.cos(t1) - b * Math.cos(t2), z: -a * Math.sin(t1) - b * Math.sin(t2) };
}

/** A front leg's top joint once the trunk has pitched about the hips (`pitch` as rotation.x: positive bows the chest down). */
export function shoulderAt(leg: LegBones, pitch: number): { y: number; z: number } {
  const dy = leg.top.y - HIPS.y, dz = leg.top.z - HIPS.z, c = Math.cos(pitch), s = Math.sin(pitch);
  return { y: HIPS.y + dy * c - dz * s, z: HIPS.z + dy * s + dz * c };
}
