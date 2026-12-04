import { STEAL_MS } from '../../engine/raid/raidConfig';
import type { RaidState } from '../../engine/raid/types';
import { BARN, FRAMING, SEAT_RING, homeShot, seatPosition } from '../scene/layout';
import type { Shot } from '../scene/layout';
import { CELL, LEGS, shoulderAt, solveLeg } from './wolfBones';

/**
 * What the raid's wolf does, as one pure function of the raid and the clock. No randomness and no state: the same raid
 * at the same moment is the same wolf, on every screen of a room, so the picture can be held and photographed and the
 * whole act can be tested without a canvas.
 *
 *  the warning   two eyes open in the dark outside the doors; it pads forward into the moonlight, plants its feet,
 *                sinks on its haunches and howls; then it gathers itself;
 *  the race      it springs over the back seat into the ring and circles inside it, past every sheep's nose: a walk,
 *                then a trot as the clock runs down, banking into the turn, its head swinging out at each sheep;
 *  the result    it slows to a prowl and keeps circling while the winner chooses;
 *  the fleece    it bounds round to the chosen sheep, drops into a crouch, springs, clamps its jaws on the wool of
 *                the sheep's back, wrenches a mouthful loose, and carries it out over the back seat;
 *  no fleece     it stops, snaps twice at the air and slinks out with nothing.
 *
 * How it moves (Brian, 2026-12-03: "really sloppily done, from animations to ui"): every pose is written as where
 * the paws are and how the trunk is held (a `Build`), and the legs' joints are solved from that (wolfBones.ts). A paw
 * on the floor stays where it was put while the body travels over it, so nothing slides; the hips sink as far as the
 * legs' reach asks, so nothing floats or sinks into the floor; and one act runs into the next through a short blend of
 * the two builds, so nothing snaps.
 *
 * Every move inside the ring is along one circle between the weathervane and the sheep, so it never walks through
 * either. The victim's model is never touched: the wool it takes is tufts (RaidWolf.tsx) and the tag's meter.
 */

/** How the rig is posed (WolfRig.tsx applies it). Angles in radians. */
export interface WolfPose {
  /** The trunk about the hips: positive bows the chest down, negative lifts it. */
  pitch: number;
  /** The whole figure banked about the floor: positive leans to its right. */
  roll: number;
  /** The hips lowered on the legs (m at the model's own scale). */
  drop: number;
  /** The head on the nape: pitch positive is nose down, yaw positive is to its left (+x), roll tilts. */
  headPitch: number;
  headYaw: number;
  headRoll: number;
  /** The jaw's opening. */
  jaw: number;
  /** The tail: lifted from its hang (positive is up), swung sideways; its end drooping further and trailing the swing. */
  tailLift: number;
  tailSwing: number;
  tailCurl: number;
  tailWhip: number;
  /** Front left, front right, hind left, hind right: each leg's angle to the ground at its top joint (positive swings the paw back), and its elbow's or hock's turn. */
  legs: [number, number, number, number];
  knees: [number, number, number, number];
  /** How hard the eyes burn, 0 to 1.5, and how far they have turned from amber to red, 0 to 1. */
  eyes: number;
  rage: number;
  /** A mouthful of wool in its teeth. */
  carry: boolean;
  /** How far it stands in shadow, 0 (its own colours) to 1 (a dark shape with eyes): out in the yard, and in the doors against the moon. */
  shade: number;
}
/** How far below level the tail hangs when it is not lifted (rad). */
export const TAIL_HANG = 0.95;

export type WolfAct = 'hidden' | 'lurk' | 'arrive' | 'howl' | 'gather' | 'leapIn' | 'circle' | 'prowl' | 'charge' | 'spring' | 'strike' | 'tug' | 'snap' | 'leave' | 'leapOut' | 'runOut';
export interface WolfFrame {
  show: boolean;
  act: WolfAct;
  /** The middle of its body on the floor (m), how high its paws are, and where it faces (0 is +z, positive turns to +x). */
  x: number; y: number; z: number; yaw: number;
  pose: WolfPose;
  /** Wool is leaving the victim: 0 before the bite, then 0 to 1 over the tug. */
  bite: number;
}

/** The wolf is drawn this many times its model (voxel/direWolf.ts): about twice a sheep's length, a head taller. */
export const WOLF_DRAW = 1.45;
/** A cell of the model as the barn's metres. */
const M = CELL * WOLF_DRAW;
/** Its circle inside the ring: clear of the weathervane's arrow (0.98 m) and of the sheep's noses (about 3.2 m). */
export const CIRCLE_R = 2.2;
/** Where it stands to howl, just outside the open doors and off their middle, clear of the letter board in the wide shot. */
export const DOOR = { x: 0.9, z: BARN.maxZ + 0.9 } as const;
/** It faces this way as it comes in and howls: three quarters on to the doors' shot, so its lifted head is seen from the side. */
const DOOR_YAW = Math.PI + 0.32;
/** Where its eyes first open: a few steps back from the doors, in the dark, on the line it walks in along. */
const LURK = { x: DOOR.x - Math.sin(DOOR_YAW) * 1.35, z: DOOR.z - Math.cos(DOOR_YAW) * 1.35 } as const;
/** Where it goes back to: out in the dark yard, past what any shot sees through the doors. */
const YARD = { x: 1.5, z: BARN.maxZ + 6 } as const;
/**
 * The warning's shares: its eyes open, it pads in, it howls (the head is up from HOWL_AT to HOWL_END), it gathers
 * itself. RaidBoard.tsx starts the howl's sound at HOWL_AT.
 */
export const EYES = 0.12, ARRIVE = 0.42, HOWL_AT = 0.5, HOWL_END = 0.86;
/** How deep in shadow it stands in the doors, with the moon behind it. */
const DOOR_SHADE = 0.42;
/** The leap over the back seat, in and out (ms), and how high its paws go (m). */
export const LEAP_MS = 760, LEAP_H = 1.75;
/** Laps of the circle in the race: a walk at first, a trot by the end (laps = L0 u + L1 u^2). */
const L0 = 0.6, L1 = 0.52;
/** After the race it slows to a prowl (laps a second), over this time constant (ms). */
const PROWL = 0.055, SLOW_MS = 380;
/**
 * The fleece's shares of STEAL_MS: the charge ends in a crouch at CHARGE; it springs and its jaws are over the wool
 * at REAR; they shut at BITE; the tug ends at SHAKE; then it leaves.
 */
export const CHARGE = 0.36, REAR = 0.5, BITE = 0.56, SHAKE = 0.7;
/** It crouches this far short of where it bites from, and after the bite pulls this far back (m). */
const SPRING_M = 0.5, TUG_M = 0.42;
/** Leaving: the dash round to the back seat (ms, plus a share of the angle), the leap out, the run into the dark. */
const DASH_MS = 240, DASH_PER_RAD = 190, RUN_OUT_MS = 420;
/** The fleece's shot: it looks at this radius of the ring (between the wolf and its sheep), from this far back (m). */
const FLEECE_MID = 3.35, FLEECE_BACK = 5.8;
/** The doors' shot stays low while every sheep stands at least this far from its line of sight (m). */
const DOOR_CLEAR = 1.25;
/** A tall window's: from this far back, turned this far off the ring's radius (rad). */
const TALL_BACK = 5.6, TALL_TURN = 0.44;
/**
 * Where it bites from: beside the sheep's head, on the side away from the fleece's shot, turned in over its flank, so
 * its jaws come down on the wool of the back and the sheep stands in front of it in the picture. It stands off the
 * sheep's bearing by the widest of these (rad) that leaves it clear of the next sheep along (a crowded ring has little
 * room between two), always the same distance from its sheep (m); the wool it bites is at this radius.
 */
const STAND_OFFS = [0.33, 0.26, 0.2, 0.14, 0.08], STAND_GAP = 1.43, STAND_CLEAR = 1.3, WOOL_R = 4.15;
/** It leaves its circle for its stand only within this bearing of it (rad). */
const STAND_NEAR = 0.35;
/** One act runs into the next over this long (ms). */
const JOIN_MS = 160;

const TAU = Math.PI * 2;
const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const ease = (t: number) => { const k = clamp01(t); return k * k * (3 - 2 * k); };
const mix = (a: number, b: number, k: number) => a + (b - a) * k;
const frac = (v: number) => v - Math.floor(v);
/** The short way from one angle to another. */
const turn = (from: number, to: number) => Math.atan2(Math.sin(to - from), Math.cos(to - from));
const mixAngle = (a: number, b: number, k: number) => a + turn(a, b) * k;
/** A point of the ring's circle: bearing `a` from the camera's side (the table's own seat angles), radius `r`. */
const ring = (a: number, r: number) => ({ x: SEAT_RING.cx + Math.sin(a) * r, z: SEAT_RING.cz - Math.cos(a) * r });
/** A point's bearing and radius on the ring. */
const polar = (p: { x: number; z: number }) => ({ a: Math.atan2(p.x - SEAT_RING.cx, -(p.z - SEAT_RING.cz)), r: Math.hypot(p.x - SEAT_RING.cx, p.z - SEAT_RING.cz) });
/** Facing out of the ring at bearing `a`, and facing along it the way `dir` goes round. */
const outward = (a: number) => Math.PI - a;
const along = (a: number, dir: number) => (dir >= 0 ? Math.PI / 2 - a : -Math.PI / 2 - a);
/** A seat's bearing on the ring. */
export const bearingOf = (index: number, n: number) => { const p = seatPosition(index, n); return Math.atan2(p.x - SEAT_RING.cx, -(p.z - SEAT_RING.cz)); };
const BACK = Math.PI;

export interface WolfEnv {
  /** Seats at the table, and a seat's place on the ring (BarnSeat.index: yours is 0, at the back, before the doors). */
  n: number;
  ringOf: (seat: number) => number;
  /** When this screen saw the fleece begin, if it has: an older server's fleece may be a different length. */
  stealAt?: number | null;
  /** When the raid went away (it is over, or was called off): the wolf leaves from wherever it was. */
  goneAt?: number | null;
  /** The window's width over its height, for the raid's own shots (1.6 if not given). */
  aspect?: number;
  /** The phone's layout: the raid's board lies across the lower half of the picture, so the race has a shot of its own. */
  phone?: boolean;
}

// ---- how a pose is written: where the paws are and how the trunk is held

/** A paw: how far ahead of where it rests (cells along the body) and how high above the floor the figure stands on (cells). */
interface Foot { z: number; y: number }
type Feet = [Foot, Foot, Foot, Foot];
interface Build {
  pitch: number; roll: number;
  /** The hips lowered at least this far (cells); they sink further if a paw on the floor is out of a leg's reach. */
  drop: number;
  /** Front left, front right, hind left, hind right. */
  feet: Feet;
  /** The paws are where they are put, on the floor or off it: the hips do not sink to reach them (a leap). */
  air: boolean;
  /** Pitch, yaw, roll. */
  head: [number, number, number];
  jaw: number;
  /** Lift, swing, the end's droop, the end's own swing. */
  tail: [number, number, number, number];
  eyes: number; rage: number; shade: number; carry: boolean;
}
const SQUARE: Feet = [{ z: 0, y: 0 }, { z: 0, y: 0 }, { z: 0, y: 0 }, { z: 0, y: 0 }];
const STAND: Build = { pitch: 0, roll: 0, drop: 0, feet: SQUARE, air: false, head: [0.1, 0, 0], jaw: 0.05, tail: [0.1, 0, 0.3, 0], eyes: 1, rage: 0, shade: 0, carry: false };
const B = (over: Partial<Build>): Build => ({ ...STAND, ...over });
const feet = (fl: Foot, fr: Foot, hl: Foot, hr: Foot): Feet => [fl, fr, hl, hr];
const mixBuild = (a: Build, b: Build, k: number): Build => (k <= 0 ? a : k >= 1 ? b : {
  pitch: mix(a.pitch, b.pitch, k), roll: mix(a.roll, b.roll, k), drop: mix(a.drop, b.drop, k), air: k < 0.5 ? a.air : b.air,
  feet: a.feet.map((f, i) => ({ z: mix(f.z, b.feet[i].z, k), y: mix(f.y, b.feet[i].y, k) })) as Feet,
  head: [mix(a.head[0], b.head[0], k), mix(a.head[1], b.head[1], k), mix(a.head[2], b.head[2], k)], jaw: mix(a.jaw, b.jaw, k),
  tail: [mix(a.tail[0], b.tail[0], k), mix(a.tail[1], b.tail[1], k), mix(a.tail[2], b.tail[2], k), mix(a.tail[3], b.tail[3], k)],
  eyes: mix(a.eyes, b.eyes, k), rage: mix(a.rage, b.rage, k), shade: mix(a.shade, b.shade, k), carry: k < 0.5 ? a.carry : b.carry,
});
/** A build through its keys: `at` runs 0 to 1, each key a moment and the build held there; eased from one to the next. */
function keyed(at: number, keys: readonly (readonly [number, Build])[]): Build {
  if (at <= keys[0][0]) return keys[0][1];
  for (let i = 1; i < keys.length; i++) if (at <= keys[i][0]) return mixBuild(keys[i - 1][1], keys[i][1], ease((at - keys[i - 1][0]) / (keys[i][0] - keys[i - 1][0])));
  return keys[keys.length - 1][1];
}

/** A leg's whole reach, a little short of straight (cells). */
const REACH = LEGS.map((l) => Math.hypot(l.knee.y - l.top.y, l.knee.z - l.top.z) + Math.hypot(l.paw.y - l.knee.y, l.paw.z - l.knee.z) - 0.25);
/** The build as the rig's angles: the hips sink until every paw on the floor is within its leg's reach, then each leg is solved. */
export function posed(b: Build): WolfPose {
  const tops = LEGS.map((l, i) => (i < 2 ? shoulderAt(l, b.pitch) : l.top));
  let drop = b.drop;
  if (!b.air) for (let i = 0; i < 4; i++) {
    const f = b.feet[i];
    if (f.y > 0.6) continue;
    const dz = LEGS[i].paw.z + f.z - tops[i].z, tall = Math.sqrt(Math.max(1, REACH[i] ** 2 - dz * dz));
    drop = Math.max(drop, tops[i].y - f.y - tall);
  }
  const legs = [0, 0, 0, 0] as WolfPose['legs'], knees = [0, 0, 0, 0] as WolfPose['knees'];
  for (let i = 0; i < 4; i++) {
    const s = solveLeg(LEGS[i], { y: tops[i].y - drop, z: tops[i].z }, { y: b.feet[i].y, z: LEGS[i].paw.z + b.feet[i].z });
    legs[i] = s.hip; knees[i] = s.knee;
  }
  return {
    pitch: b.pitch, roll: b.roll, drop: drop * CELL, headPitch: b.head[0], headYaw: b.head[1], headRoll: b.head[2], jaw: b.jaw,
    tailLift: b.tail[0], tailSwing: b.tail[1], tailCurl: b.tail[2], tailWhip: b.tail[3], legs, knees, eyes: b.eyes, rage: b.rage, carry: b.carry, shade: b.shade,
  };
}
export const REST: WolfPose = posed(STAND);

// ---- gaits: each paw is on the floor for `duty` of a stride, carried back under the body, then lifted forward

interface Gait { stride: number; duty: number; lift: number; offs: readonly [number, number, number, number] }
/** A stride's length is the barn's metres; a paw's lift is cells. The walk is four beats, the trot two, the bound hind then fore. */
const WALK: Gait = { stride: 1.15, duty: 0.62, lift: 2.4, offs: [0.25, 0.75, 0, 0.5] };
const TROT: Gait = { stride: 1.7, duty: 0.48, lift: 3.4, offs: [0, 0.5, 0.5, 0] };
const BOUND: Gait = { stride: 2.7, duty: 0.34, lift: 4.6, offs: [0.5, 0.6, 0, 0.1] };
function steps(g: Gait, dist: number, k: number): Feet {
  const half = ((g.stride * g.duty) / (2 * M)) * k;
  return g.offs.map((o) => {
    const u = frac(dist / g.stride + o);
    if (u < g.duty) return { z: half - (2 * half * u) / g.duty, y: 0 };
    const v = (u - g.duty) / (1 - g.duty);
    return { z: -half + 2 * half * ease(v), y: g.lift * k * Math.sin(Math.PI * v) };
  }) as Feet;
}
/** How it is travelling `dist` m along its way at `v` m/s: the paws, and what the trunk and the tail do with them. */
function stride(dist: number, v: number, only?: Gait): { feet: Feet; bob: number; pitch: number; hop: number; sway: number; whip: number } {
  const moving = clamp01(v / 0.45);
  const trot = only ? (only === TROT ? 1 : 0) : ease((v - 1.25) / 0.5) * (1 - ease((v - 3.3) / 0.9));
  const bound = only ? (only === BOUND ? 1 : 0) : ease((v - 3.3) / 0.9);
  const walk = 1 - trot - bound;
  const w = steps(WALK, dist, moving), t = steps(TROT, dist, moving), b = steps(BOUND, dist, moving);
  const pw = (dist / WALK.stride) * TAU, pt = (dist / TROT.stride) * TAU, pb = (dist / BOUND.stride) * TAU;
  const phase = walk * pw + trot * pt + bound * pb;
  return {
    feet: w.map((f, i) => ({ z: walk * f.z + trot * t[i].z + bound * b[i].z, y: walk * f.y + trot * t[i].y + bound * b[i].y })) as Feet,
    // The trunk dips twice a stride at a walk and a trot; at a bound it rocks and leaves the floor.
    bob: moving * (walk * 0.3 * Math.sin(2 * pw) + trot * 0.55 * Math.sin(2 * pt)),
    pitch: bound * 0.11 * Math.sin(pb + 0.6),
    hop: bound * 0.16 * Math.max(0, Math.sin(pb + 2.2)),
    sway: Math.sin(phase) * moving, whip: Math.sin(phase - 1.1) * moving,
  };
}

const frame = (act: WolfAct, p: { x: number; z: number }, y: number, yaw: number, b: Build, bite = 0): WolfFrame => ({ show: true, act, x: p.x, y, z: p.z, yaw, pose: posed(b), bite });
const hidden = (): WolfFrame => ({ show: false, act: 'hidden', x: YARD.x, y: 0, z: YARD.z, yaw: Math.PI, pose: { ...REST, eyes: 0 }, bite: 0 });

/** Its stand for the sheep at ring place `index`: the bearing and the radius (see STAND_OFFS). */
function fleeceStand(index: number, n: number, side: number): { at: number; r: number } {
  const target = bearingOf(index, n), R = SEAT_RING.rx;
  let pick = { at: target, r: R - STAND_GAP };
  for (const off of STAND_OFFS) {
    const c = Math.cos(off), at = target - side * off, r = R * c - Math.sqrt(Math.max(0, R * R * (c * c - 1) + STAND_GAP * STAND_GAP)), p = ring(at, r);
    pick = { at, r };
    let clear = Infinity;
    for (let i = 0; i < n; i++) if (i !== index) { const s = seatPosition(i, n); clear = Math.min(clear, Math.hypot(s.x - p.x, s.z - p.z)); }
    if (clear >= STAND_CLEAR) break;
  }
  return pick;
}

/**
 * Which way round the ring from the victim the fleece's shot stands (+1: the way the bearings grow), and where: along
 * the ring's tangent at the sheep, kept within the barn's walls, on whichever side is clearer of the other sheep,
 * further back, and nearer the open front (the back wall has the tree and the hay).
 */
function fleeceEye(index: number, n: number): { side: 1 | -1; x: number; z: number } {
  const a = bearingOf(index, n), mid = ring(a, FLEECE_MID), tx = Math.cos(a), tz = Math.sin(a);
  const eyes = ([1, -1] as const).map((side) => {
    const x = Math.max(BARN.minX + 0.9, Math.min(BARN.maxX - 0.9, mid.x + FLEECE_BACK * tx * side));
    const z = Math.min(BARN.maxZ - 0.9, mid.z + FLEECE_BACK * tz * side);
    let clear = Infinity;
    for (let i = 0; i < n; i++) if (i !== index) { const p = seatPosition(i, n); clear = Math.min(clear, Math.hypot(p.x - x, p.z - z)); }
    // Rounded, so two sides that are mirror images of each other tie exactly and the first is taken on every screen.
    return { side, x, z, score: Math.round((Math.min(clear, 1.8) + 0.25 * Math.hypot(x - mid.x, z - mid.z) - 0.15 * Math.max(0, z)) * 100) };
  });
  return eyes[0].score >= eyes[1].score ? eyes[0] : eyes[1];
}

/** When the fleece began on this screen: the engine's own moment where the two agree, else when it was first seen. */
export function stealStart(raid: RaidState, seen: number | null | undefined): number {
  const own = raid.phaseEndsAt - STEAL_MS;
  return seen != null && Math.abs(seen - own) > 400 ? seen : own;
}

/** Crouched to spring: the haunches loaded under it, the chest low, the head out level with the back. */
const crouch = (over: Partial<Build> = {}): Build => B({
  pitch: 0.2, drop: 5.2, feet: feet({ z: 1.5, y: 0 }, { z: 0.5, y: 0 }, { z: 2.5, y: 0 }, { z: 1.5, y: 0 }),
  head: [0.02, 0, 0], jaw: 0.3, tail: [0.75, 0, 0.1, 0], eyes: 1.3, rage: 0.6, ...over,
});

/**
 * The leap over the back seat: `k` 0 to 1 from `a` to `b`. It rises steeply off its haunches, sails over the sheep
 * stretched out, and comes down on its forepaws. The figure is carried up by `y`; while it is low the pushing paws
 * (the hind ones at the start, the fore ones at the end) are held on the floor beneath it.
 */
function leap(k: number, a: { x: number; z: number }, b: { x: number; z: number }, yaw: number, over: Partial<Build>, act: WolfAct): WolfFrame {
  const e = ease(k), y = Math.sin(Math.PI * clamp01(k)) * LEAP_H, floor = -y / M;
  const hindOff = ease((k - 0.1) / 0.14), foreDown = ease((k - 0.8) / 0.14), hindDown = ease((k - 0.9) / 0.1);
  // Hind paws: on the floor as it pushes off, trailing straight back in flight, drawn up under it to land.
  const hind = (side: number): Foot => ({
    z: mix(mix(2, -9 + side, ease(k / 0.24)), 0.5 + side, ease((k - 0.52) / 0.4)),
    y: Math.max(floor, mix(mix(floor, 6.5, hindOff), floor, hindDown) - 3 * Math.sin(Math.PI * clamp01((k - 0.5) / 0.5))),
  });
  // Fore paws: snatched up first, reaching out ahead through the flight, down first to take the landing.
  const fore = (side: number): Foot => ({
    z: mix(mix(1 + side, 8.5 + side, ease(k / 0.3)), 2.5 + side, ease((k - 0.74) / 0.22)),
    y: Math.max(floor, mix(mix(0, 7.5, ease(k / 0.2)), floor, foreDown)),
  });
  const build = B({
    air: true, pitch: mix(mix(0.2, -0.5, ease(k / 0.18)), 0.32, ease((k - 0.3) / 0.52)) * (1 - 0.7 * ease((k - 0.9) / 0.1)),
    drop: mix(5.2, 0.5, ease(k / 0.16)) + 3 * ease((k - 0.86) / 0.14),
    feet: feet(fore(0.5), fore(-0.5), hind(0.5), hind(-0.5)),
    head: [mix(0.02, -0.18, ease(k / 0.3)) + 0.3 * ease((k - 0.55) / 0.35), 0, 0], jaw: 0.3 + 0.35 * Math.sin(Math.PI * clamp01(k)),
    tail: [mix(0.75, 1.05, ease(k / 0.3)) - 0.35 * ease((k - 0.6) / 0.4), 0, -0.1, 0], eyes: 1.3, rage: 0.6, ...over,
  });
  return frame(act, { x: mix(a.x, b.x, e), z: mix(a.z, b.z, e) }, y, yaw, build);
}

/** Where it is on its circle `tau` ms after the race ended, and how fast: the trot's own speed dying away to a prowl. */
function afterRace(raid: RaidState, tau: number): { a: number; dist: number; v: number } {
  const span = raid.raceEndsAt - raid.raceStartsAt - LEAP_MS;
  const end = BACK + TAU * (L0 + L1), w1 = (L0 + 2 * L1) / span, wp = PROWL / 1000;
  const laps = wp * tau + (w1 - wp) * SLOW_MS * (1 - Math.exp(-tau / SLOW_MS));
  return { a: end + TAU * laps, dist: TAU * CIRCLE_R * (L0 + L1 + laps), v: TAU * CIRCLE_R * 1000 * (wp + (w1 - wp) * Math.exp(-tau / SLOW_MS)) };
}

/** On its circle at bearing `a`, `dist` m along it at `v` m/s: the gait, the bank, the head swung out at the sheep it passes. `hot` is 0 to 1 in the race's last seconds. */
function circling(a: number, dist: number, v: number, hot: number, env: WolfEnv, t: number): Build {
  const g = stride(dist, v);
  // A feint at each sheep it passes: the head goes out to it and the jaws clap shut as it comes level.
  let near = 0;
  for (let i = 0; i < env.n; i++) near = Math.max(near, Math.exp(-((turn(a + 0.16, bearingOf(i, env.n)) / 0.24) ** 2)));
  // It banks into the turn, as anything running a tight circle does: the ring's middle is on its right.
  const bank = Math.min(0.2, (0.55 * v * v) / (9.8 * CIRCLE_R));
  return B({
    pitch: 0.05 + 0.05 * hot + g.pitch, roll: bank, drop: 1 + 1.6 * hot + g.bob, feet: g.feet,
    head: [0.2 - 0.12 * near - 0.05 * g.bob, 0.36 + 0.14 * Math.sin((t / 1900) * TAU) + 0.5 * near, -0.1 * near - 0.5 * bank],
    jaw: 0.08 + 0.2 * hot + 0.5 * near * (1 - near ** 4), tail: [0.12 + 0.4 * hot, 0.22 * g.sway, 0.3 - 0.2 * hot, 0.34 * g.whip], eyes: 1 + 0.4 * hot, rage: hot,
  });
}

/** Leaving, `te` ms after it turned to go from the point at bearing `a0`, radius `r0`, facing `yaw0`, posed as `was`: round to the back seat, over it, away. */
function leaving(te: number, a0: number, yaw0: number, carry: boolean, r0: number, was: Build): WolfFrame {
  const d = turn(a0, BACK), dir = d >= 0 ? 1 : -1, dash = DASH_MS + DASH_PER_RAD * Math.abs(d);
  // With the wool: head high, tail up. With nothing: head low, tail tucked.
  const mood: Partial<Build> = carry ? { carry, eyes: 1.1, rage: 0.4, jaw: 0.2, head: [-0.12, 0, 0], tail: [0.8, 0, 0, 0] } : { carry, eyes: 0.9, rage: 0.1, jaw: 0.08, head: [0.36, 0, 0], tail: [-0.3, 0, 0.5, 0] };
  const from = ring(BACK, CIRCLE_R + 0.3), door = { x: 0.2, z: BARN.maxZ + 0.6 };
  if (te < dash) {
    // Back onto its circle first (it may leave from beside a sheep), then round it.
    const k = te / dash, e = ease(k), a = a0 + d * e, r = mix(mix(r0, CIRCLE_R, ease(k / 0.25)), CIRCLE_R + 0.3, ease((k - 0.6) / 0.4)), p = ring(a, r);
    // It turns from where it faced onto the circle, and at the end out toward the doors.
    const facing = Math.abs(d) < 0.02 ? mixAngle(yaw0, outward(BACK), e) : mixAngle(mixAngle(yaw0, along(a, dir), ease(k / 0.35)), outward(BACK), ease((k - 0.7) / 0.3));
    const way = Math.abs(d) * CIRCLE_R + Math.abs(r0 - CIRCLE_R), v = (way * 6 * k * (1 - k) * 1000) / dash, g = stride(way * e, v);
    const run = B({ ...mood, pitch: 0.04 + g.pitch, roll: -dir * Math.min(0.16, (0.4 * v * v) / (9.8 * CIRCLE_R)), drop: 1.2 + g.bob, feet: g.feet, tail: [mood.tail![0], 0.2 * g.sway, mood.tail![2], 0.3 * g.whip] });
    // Gathering for the leap at the end of the dash.
    const built = mixBuild(mixBuild(was, run, ease(te / JOIN_MS)), crouch({ ...mood, drop: 4.2 }), ease((k - 0.82) / 0.18));
    return frame('leave', p, g.hop * (1 - ease((k - 0.8) / 0.2)), facing, built, 1);
  }
  if (te < dash + LEAP_MS) return { ...leap((te - dash) / LEAP_MS, from, door, outward(BACK), mood, 'leapOut'), bite: 1 };
  const k = (te - dash - LEAP_MS) / RUN_OUT_MS;
  if (k >= 1) return hidden();
  const way = Math.hypot(YARD.x - door.x, YARD.z - door.z), g = stride(way * k, (way * 1000) / RUN_OUT_MS, BOUND);
  const run = B({ ...mood, pitch: 0.04 + g.pitch, drop: 1.5, feet: g.feet, eyes: mood.eyes! * (1 - ease((k - 0.5) * 2)), shade: ease(k * 1.4) });
  const landed = B({ ...mood, pitch: 0.1, drop: 3.5 });
  return frame('runOut', { x: mix(door.x, YARD.x, k), z: mix(door.z, YARD.z, k) }, g.hop * ease(k * 4), mixAngle(0, Math.atan2(YARD.x - door.x, YARD.z - door.z), ease(k * 2)), mixBuild(landed, run, ease(k * 3.5)), 1);
}

/** The wolf at `now`. `raid` is the raid as last seen (it is kept while the wolf leaves, after the game has dropped it). */
export function wolfFrame(raid: RaidState | null, now: number, env: WolfEnv): WolfFrame {
  if (!raid || now < raid.startedAt) return hidden();
  const gone = env.goneAt ?? null;
  if (gone === null || now <= gone) return wolfActing(raid, now, env).frame;
  // The raid is over. A fleece's own clock carries the wolf out; it runs on past the raid's.
  if ((raid.phase === 'steal' || raid.phase === 'done') && raid.winner !== null) return wolfActing(raid, now, env).frame;
  // Nobody won, or it was called off: it goes from where it stood. Outside the ring it only backs into the dark.
  const { frame: at, build } = wolfActing(raid, gone, env);
  if (!at.show) return at;
  if (at.y > 0.05 || at.z > BARN.maxZ - 0.5) {
    const k = (now - gone) / 500;
    return k >= 1 ? hidden() : { ...at, act: 'runOut', x: mix(at.x, YARD.x, ease(k)), y: at.y * (1 - ease(k)), z: mix(at.z, YARD.z, ease(k)), pose: { ...at.pose, eyes: at.pose.eyes * (1 - ease(k)), shade: mix(at.pose.shade, 1, ease(k)) } };
  }
  const from = polar(at);
  return leaving(now - gone, from.a, at.yaw, false, from.r, build);
}

/** The wolf while the raid runs: the frame, and the build it was posed from (the next act blends out of it). */
function wolfActing(raid: RaidState, now: number, env: WolfEnv): { frame: WolfFrame; build: Build } {
  const made = (act: WolfAct, p: { x: number; z: number }, y: number, yaw: number, build: Build, bite = 0) => ({ frame: frame(act, p, y, yaw, build, bite), build });
  const flown = (f: WolfFrame) => ({ frame: f, build: crouch() });
  const warn = Math.max(1, raid.raceStartsAt - raid.startedAt), race = raid.raceEndsAt - raid.raceStartsAt;
  const leapYaw = Math.atan2(ring(BACK, CIRCLE_R).x - DOOR.x, ring(BACK, CIRCLE_R).z - DOOR.z);
  // ---- the warning: eyes in the dark, into the doors, the howl, the crouch
  if (now < raid.raceStartsAt) {
    const u = (now - raid.startedAt) / warn;
    const low = B({ pitch: 0.03, drop: 0.8, head: [0.34, 0, 0], tail: [-0.05, 0, 0.35, 0], shade: 1 });
    if (u < EYES) return made('lurk', LURK, 0, DOOR_YAW, { ...low, eyes: 1.15 * ease(u / EYES) });
    if (u < ARRIVE) {
      // Out of the dark: its shape comes into the moonlight a step at a time.
      const k = (u - EYES) / (ARRIVE - EYES), e = k * k * (3 - 2 * k) * 0.55 + k * 0.45, way = Math.hypot(DOOR.x - LURK.x, DOOR.z - LURK.z);
      const v = (way * (0.45 + 0.55 * 6 * k * (1 - k)) * 1000) / ((ARRIVE - EYES) * warn), g = stride(way * e, v, WALK);
      const walking = { ...low, drop: 0.8 + g.bob, feet: g.feet, head: [0.34 - 0.05 * g.bob, 0.1 * g.sway, 0] as Build['head'], tail: [-0.05, 0.16 * g.sway, 0.35, 0.24 * g.whip] as Build['tail'], eyes: 1.15, shade: mix(1, DOOR_SHADE, ease(k)) };
      return made('arrive', { x: mix(LURK.x, DOOR.x, e), z: mix(LURK.z, DOOR.z, e) }, 0, DOOR_YAW, mixBuild(walking, B({ ...low, shade: DOOR_SHADE, eyes: 1.15 }), ease((k - 0.8) / 0.2)));
    }
    const planted = B({ ...low, shade: DOOR_SHADE, eyes: 1.15 });
    // The howl: the chest lifts off planted forefeet (so the haunches sink), the head goes back and the muzzle up.
    const howl = (sway: number) => B({ pitch: -0.24, drop: 1, head: [-1.02, 0, 0.05 * sway], jaw: 0.3, tail: [0.3, 0.1 * sway, 0.2, 0.14 * sway], eyes: 1.35, shade: DOOR_SHADE });
    if (u < HOWL_END) {
      const h = (u - ARRIVE) / (HOWL_END - ARRIVE), rise = (HOWL_AT - ARRIVE) / (HOWL_END - ARRIVE);
      const up = ease(h / rise) * (1 - ease((h - 0.84) / 0.16));
      return made('howl', DOOR, 0, DOOR_YAW, mixBuild(planted, howl(Math.sin(h * 9)), up));
    }
    const k = (u - HOWL_END) / (1 - HOWL_END);
    return made('gather', DOOR, 0, mixAngle(DOOR_YAW, leapYaw, ease(k)), mixBuild(planted, crouch({ shade: 0.12 }), ease(k)));
  }
  // ---- the race: over the back seat and round the ring
  const tr = now - raid.raceStartsAt, span = Math.max(1, race - LEAP_MS);
  const lapsAt = (u: number) => L0 * u + L1 * u * u, speedAt = (u: number) => (TAU * CIRCLE_R * (L0 + 2 * L1 * u) * 1000) / span;
  if (raid.phase === 'warning' || raid.phase === 'race' || tr < race) {
    if (tr < LEAP_MS) {
      const k = tr / LEAP_MS;
      return flown(leap(k, DOOR, ring(BACK, CIRCLE_R), mixAngle(leapYaw, along(BACK, 1), ease((k - 0.55) / 0.45)), { shade: 0.12 * (1 - ease(k)) }, 'leapIn'));
    }
    const u = clamp01((tr - LEAP_MS) / span), a = BACK + TAU * lapsAt(u), hot = clamp01((tr - (race - 3000)) / 3000);
    // It comes out of the landing's crouch into its walk.
    const build = mixBuild(B({ pitch: 0.1, drop: 3.5 }), circling(a, TAU * CIRCLE_R * lapsAt(u), speedAt(u), hot, env, tr), ease((tr - LEAP_MS) / 260));
    return made('circle', ring(a, CIRCLE_R), 0, along(a, 1), build);
  }
  const tau = now - raid.raceEndsAt;
  const prowling = (at: number) => { const c = afterRace(raid, at); return { c, build: circling(c.a, c.dist, c.v, 1 - 0.6 * clamp01(at / 900), env, race + at) }; };
  // ---- nobody won: it stops, snaps twice at the air and hangs its head (it goes when the raid does, `goneAt`)
  if (raid.winner === null) {
    const { c, build } = prowling(tau), k = clamp01((tau - 200) / 800), snap = Math.abs(Math.sin(k * TAU)) * Math.sin(Math.PI * k);
    const angry = B({ pitch: -0.06 * snap, drop: 1.4, feet: build.feet, head: [-0.3 * snap + 0.3 * ease((k - 0.85) / 0.15), build.head[1] * (1 - k) + 0.3 * Math.sin(k * TAU), 0], jaw: 0.12 + 0.62 * snap, tail: [-0.25, 0, 0.5, 0], eyes: 1.1, rage: 0.5 });
    return made('snap', ring(c.a, CIRCLE_R), 0, along(c.a, 1), mixBuild(build, angry, ease(tau / 260)));
  }
  if (raid.phase !== 'steal' && raid.phase !== 'done') { const { c, build } = prowling(tau); return made('prowl', ring(c.a, CIRCLE_R), 0, along(c.a, 1), build); }
  // ---- the fleece
  const o = raid.outcome;
  const start = stealStart(raid, env.stealAt), ts = now - start, k = ts / STEAL_MS;
  const p0 = prowling(start - raid.raceEndsAt), c0 = p0.c;
  if (!o || o.victim === null) { const f = leaving(Math.max(0, ts), c0.a, along(c0.a, 1), false, CIRCLE_R, p0.build); return { frame: f, build: p0.build }; }
  const index = env.ringOf(o.victim), target = bearingOf(index, env.n);
  // It comes at the sheep's shoulder from the side the shot does not stand on, and turns in over its flank.
  const { at, r: standR } = fleeceStand(index, env.n, fleeceEye(index, env.n).side), stand = ring(at, standR), wool = ring(target, WOOL_R);
  const face = Math.atan2(wool.x - stand.x, wool.z - stand.z), fx = Math.sin(face), fz = Math.cos(face);
  // It crouches a spring short of its stand, and after the bite pulls back from it.
  const set = { x: stand.x - fx * SPRING_M, z: stand.z - fz * SPRING_M }, setAt = polar(set), pulled = { x: stand.x - fx * TUG_M, z: stand.z - fz * TUG_M };
  const d = turn(c0.a, setAt.a), dir = d >= 0 ? 1 : -1;
  const low = crouch({ rage: 1, eyes: 1.45, jaw: 0.42, head: [0.06, 0, 0] });
  if (k < CHARGE) {
    const q = k / CHARGE, e = ease(q), a = c0.a + d * e, way = Math.abs(d) * CIRCLE_R + Math.abs(setAt.r - CIRCLE_R);
    // It keeps to its circle until it is nearly level with its stand, so it passes clear of the sheep on the way.
    const p = ring(a, mix(CIRCLE_R, setAt.r, ease((e - 0.5) / 0.5) * ease(1 - Math.abs(turn(a, setAt.a)) / STAND_NEAR)));
    const v = (way * 6 * q * (1 - q) * 1000) / (CHARGE * STEAL_MS), g = stride(way * e, v);
    const run = B({ pitch: 0.06 + g.pitch, roll: -dir * Math.min(0.18, (0.5 * v * v) / (9.8 * CIRCLE_R)) * (1 - e), drop: 1.6 + g.bob, feet: g.feet, head: [0.18, 0, 0], jaw: 0.38, tail: [0.6, 0.2 * g.sway, 0.05, 0.3 * g.whip], eyes: 1.4, rage: 1 });
    const yaw = mixAngle(mixAngle(along(c0.a, 1), along(a, dir), Math.abs(d) > 0.25 ? ease(e / 0.3) : 0), face, ease((e - 0.5) / 0.5));
    return made('charge', p, g.hop * (1 - e), yaw, mixBuild(mixBuild(p0.build, run, ease(ts / JOIN_MS)), low, ease((q - 0.72) / 0.28)));
  }
  // It stands tall over the sheep, one forepaw up on its back, jaws wide over the wool; then they shut on it.
  const over = B({ pitch: -0.05, drop: 0, feet: feet({ z: 7.5, y: 17.5 }, { z: 2, y: 0 }, { z: -1, y: 0 }, { z: 0.5, y: 0 }), head: [0.1, 0, 0], jaw: 1.0, tail: [0.85, 0, -0.1, 0], eyes: 1.5, rage: 1 });
  const shut: Build = { ...over, pitch: 0, head: [0.3, 0, 0], jaw: 0.12 };
  if (k < REAR) {
    // The spring: off its haunches, forepaws snatched up, across the gap in one low bound.
    const q = (k - CHARGE) / (REAR - CHARGE), hop = Math.sin(Math.PI * q) * 0.3, floor = -hop / M;
    const sprung = B({ ...low, air: true, pitch: -0.26, drop: 0.6, feet: feet({ z: 6.5, y: 12 }, { z: 5, y: 7 }, { z: -5 * q, y: floor }, { z: -4 * q, y: floor }), head: [-0.1, 0, 0], jaw: 0.95, tail: [0.95, 0, -0.1, 0] });
    const landing: Build = { ...over, air: true, feet: feet(over.feet[0], { z: 2, y: floor }, { z: -1, y: floor }, { z: 0.5, y: floor }) };
    return made('spring', { x: mix(set.x, stand.x, ease(q)), z: mix(set.z, stand.z, ease(q)) }, hop, face, keyed(q, [[0, low], [0.45, sprung], [1, landing]]));
  }
  if (k < BITE) return made('strike', stand, 0, face, mixBuild(over, shut, ease((k - REAR) / (BITE - REAR))));
  if (k < SHAKE) {
    // It wrenches the mouthful loose: backing off with its head low, shaking it from side to side, and lifts its prize
    // high, well clear of the sheep's head and its hat (seen from the side, a mouthful held low lay over the red hat).
    const q = (k - BITE) / (SHAKE - BITE), back = ease(q / 0.75), wag = Math.sin(q * TAU * 2.25) * (1 - 0.6 * ease((q - 0.6) / 0.4)), up = ease((q - 0.22) / 0.5);
    const holding = B({
      pitch: mix(0, -0.1, up), drop: mix(0.6, 0.4, up), feet: feet({ z: mix(7.5, 3 - 2.5 * back, back), y: 17.5 * (1 - ease(q / 0.3)) }, { z: 2 - 3 * back, y: 0 }, { z: 1.5 - 3 * back, y: 0 }, { z: 3 - 3 * back, y: 0 }),
      head: [mix(0.3, -0.3, up), 0.5 * wag, 0.24 * wag], jaw: 0.2, tail: [0.85, 0.4 * wag, 0, 0.5 * wag], eyes: 1.35, rage: mix(1, 0.6, up), carry: true,
    });
    return made('tug', { x: mix(stand.x, pulled.x, back), z: mix(stand.z, pulled.z, back) }, 0, face + 0.08 * wag, holding, clamp01(q));
  }
  const proud = B({ pitch: -0.08, drop: 1.2, feet: feet({ z: 0.5, y: 0 }, { z: -1, y: 0 }, { z: -1.5, y: 0 }, { z: 0, y: 0 }), head: [-0.26, 0, 0], jaw: 0.2, tail: [0.85, 0, 0, 0], eyes: 1.35, rage: 0.6, carry: true });
  const from = polar(pulled);
  return { frame: leaving((k - SHAKE) * STEAL_MS, from.a, face, true, from.r, proud), build: proud };
}

/** The barn's night: how long it takes to fall as the raid begins and to lift once the raid is over (ms). */
export const NIGHT_IN_MS = 600, NIGHT_OUT_MS = 450;
/**
 * How far the barn has gone to night, 0 to 1, and a little over while a sheep is fleeced. It is read off the game's
 * clock like the wolf, so it eases down and back at the same moments on every screen and never jumps: nothing flashes.
 */
export function nightAt(raid: RaidState | null, now: number, env: Pick<WolfEnv, 'stealAt' | 'goneAt'>): number {
  if (!raid || now < raid.startedAt) return 0;
  const gone = env.goneAt ?? null;
  const left = gone !== null && now > gone ? 1 - ease((now - gone) / NIGHT_OUT_MS) : 1;
  const fleece = raid.phase === 'steal' && raid.outcome?.victim != null ? ease((now - stealStart(raid, env.stealAt)) / 300) : 0;
  return ease((now - raid.startedAt) / NIGHT_IN_MS) * left * (1 + 0.08 * fleece);
}

/**
 * Where the night leaves its pool of moonlight, and how wide (m): on the wolf while it stands in the doors, on the
 * whole ring through the race and the choice, and on the wolf and its sheep for the fleece. It moves from one to the
 * next on the game's clock, as the night itself does. `fleece` is how far it is the fleece's (0 to 1): there the pool keeps more red.
 */
export function raidFocus(raid: RaidState | null, now: number, env: WolfEnv, wolf: WolfFrame): { x: number; y: number; z: number; r: number; fleece: number } {
  const table = { x: SEAT_RING.cx, y: 0.6, z: SEAT_RING.cz, r: 6.2 };
  if (!raid || !wolf.show) return { ...table, fleece: 0 };
  let on = now < raid.raceStartsAt ? 1 : 1 - ease((now - raid.raceStartsAt - 150) / 700), at = { x: wolf.x, y: 1, z: wolf.z, r: 3.2 }, fleece = 0;
  const o = raid.outcome;
  if ((raid.phase === 'steal' || raid.phase === 'done') && o && o.victim !== null) {
    const ts = now - stealStart(raid, env.stealAt), sheep = seatPosition(env.ringOf(o.victim), env.n);
    on = ease(ts / 350) * (1 - ease((ts - SHAKE * STEAL_MS - 150) / 450));
    at = { x: (wolf.x + sheep.x) / 2, y: 1, z: (wolf.z + sheep.z) / 2, r: 3 };
    fleece = on;
  }
  return { x: mix(table.x, at.x, on), y: mix(table.y, at.y, on), z: mix(table.z, at.z, on), r: mix(table.r, at.r, on), fleece };
}

/** Where its head is (m), for the sheep to watch and for the night's pool of light. */
export function wolfHead(f: WolfFrame): [number, number, number] {
  const reach = 1.1 * WOLF_DRAW * Math.cos(f.pose.pitch), rise = -Math.sin(f.pose.pitch) * 1.1 * WOLF_DRAW;
  return [f.x + Math.sin(f.yaw) * reach, f.y + 0.82 * WOLF_DRAW + rise - f.pose.drop * WOLF_DRAW, f.z + Math.cos(f.yaw) * reach];
}

/**
 * Where a shot must look for `subject` to stand at (u, v) of the picture, as shares of its width and height from the
 * top left. The table's canvas shows the top-left part of the camera's view (layout.ts, `swoopCrop`), so what the
 * camera looks at is drawn right of and below the picture's middle: the shot looks past its subject by that much.
 */
export function aim(eye: readonly [number, number, number], subject: readonly [number, number, number], fov: number, aspect: number, u: number, v: number): [number, number, number] {
  const k = FRAMING.crop ?? 1;
  const fx = subject[0] - eye[0], fz = subject[2] - eye[2], flat = Math.hypot(fx, fz) || 1;
  // The picture's height at the subject (m), and how far the camera's axis must pass to the subject's right and below it.
  const tall = (2 * Math.hypot(flat, subject[1] - eye[1]) * Math.tan((fov * Math.PI) / 360)) / k;
  const dx = (k / 2 - u) * tall * aspect, dy = (k / 2 - v) * tall;
  return [subject[0] - (fz / flat) * dx, subject[1] - dy, subject[2] + (fx / flat) * dx];
}

/** How far down a phone's screen the ring's middle is drawn through the race (0 the top, 1 the bottom): between the row of names and the word bar. */
const PHONE_RING_V = 0.42;

/**
 * The raid's own shots, with motion on: the warning is seen low from inside the ring, past the back seat to the wolf
 * in the doors (it stands under the alarm band, a little right of the picture's middle and below it); the
 * fleece square on to the wolf and its sheep, both seen from the side, or in a tall window from above the ring's
 * middle. Null: the table's own shot.
 */
export function raidShot(raid: RaidState | null, now: number, env: WolfEnv): (Shot & { key: string }) | null {
  if (!raid || now < raid.startedAt) return null;
  const aspect = env.aspect ?? 1.6, tall = aspect < 1;
  if (now < raid.raceStartsAt - 120) {
    // Off to one side of the back seat, so its sheep stands in the picture's corner and the wolf is clear of it. A
    // crowded ring has a sheep on that line: the shot looks over its head. A tall window takes a wider lens.
    const from = { x: 2.3, z: 1.5 }, to = { x: DOOR.x - 0.1, z: DOOR.z }, lx = to.x - from.x, lz = to.z - from.z, len = Math.hypot(lx, lz);
    let clear = Infinity;
    for (let i = 0; i < env.n; i++) {
      const p = seatPosition(i, env.n), k = Math.max(0, Math.min(1, ((p.x - from.x) * lx + (p.z - from.z) * lz) / (len * len)));
      clear = Math.min(clear, Math.hypot(p.x - from.x - lx * k, p.z - from.z - lz * k));
    }
    const eye = [from.x, clear < DOOR_CLEAR ? 2.4 : 1.05, from.z] as const, fov = tall ? 60 : 42;
    return { key: 'raid-door', position: [...eye], target: aim(eye, [to.x, 1.4, to.z], fov, aspect, tall ? 0.5 : 0.57, tall ? 0.58 : 0.66), fov };
  }
  const o = raid.outcome;
  if (raid.phase !== 'steal' || !o || o.victim === null) {
    // On a phone the board covers where the table's wide shot draws the ring: through the race, the result and the
    // choice the same camera looks lower, so the ring and the wolf circling in it are drawn in the open band over the board.
    if (!env.phone || raid.phase === 'steal' || raid.phase === 'done') return null;
    const home = homeShot(true);
    return { key: 'raid-race', position: home.position, target: aim(home.position, [SEAT_RING.cx, 0.9, SEAT_RING.cz], home.fov, aspect, 0.5, PHONE_RING_V), fov: home.fov };
  }
  const start = stealStart(raid, env.stealAt);
  if (now > start + SHAKE * STEAL_MS + 250) return null;
  const index = env.ringOf(o.victim), a = bearingOf(index, env.n);
  const at = fleeceEye(index, env.n), mid = ring(a - at.side * 0.14, FLEECE_MID);
  if (tall) {
    // A tall window cannot hold the two of them side by side: it looks along the ring's radius from past its middle,
    // a little to the side the wolf does not stand on, so the sheep is in front and the wolf rises behind it. Under
    // the letter board (2.6 m), and wide of the weathervane.
    const c = Math.cos(TALL_TURN) * TALL_BACK, s = Math.sin(TALL_TURN) * TALL_BACK * at.side;
    const base = ring(a, FLEECE_MID), eye = [base.x + Math.sin(a) * -c + Math.cos(a) * s, 2.3, base.z + Math.cos(a) * c + Math.sin(a) * s] as const;
    return { key: `raid-fleece/${o.victim}`, position: [...eye], target: aim(eye, [mid.x, 1.15, mid.z], 66, aspect, 0.5, 0.5), fov: 66 };
  }
  // A crowded ring is looked at from over the nearer sheep's heads.
  const eye = [at.x, env.n > 6 ? 2.6 : 1.9, at.z] as const;
  return { key: `raid-fleece/${o.victim}`, position: [...eye], target: aim(eye, [mid.x, 1.3, mid.z], 44, aspect, 0.5, 0.5), fov: 44 };
}
