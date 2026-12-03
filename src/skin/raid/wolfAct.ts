import { STEAL_MS } from '../../engine/raid/raidConfig';
import type { RaidState } from '../../engine/raid/types';
import { BARN, FRAMING, SEAT_RING, homeShot, seatPosition } from '../scene/layout';
import type { Shot } from '../scene/layout';

/**
 * What the raid's wolf does, as one pure function of the raid and the clock (Brian, 2026-12-03: "make it more
 * exciting/scary"). No randomness and no state: the same raid at the same moment is the same wolf, on every screen of
 * a room, so the picture can be held and photographed and the whole act can be tested without a canvas.
 *
 *  the warning   it pads in out of the dark to the open doors, plants its feet and howls;
 *  the race      it leaps over the back seat into the ring and circles inside it, past every sheep's nose, quicker
 *                as the clock runs down, its head swinging out at each sheep it passes;
 *  the result    it slows to a prowl and keeps circling while the winner chooses;
 *  the fleece    it charges round to the chosen sheep, rears over it, snaps down on the wool of its back, shakes the
 *                mouthful loose, then bounds round to the doors and out over the back seat with the wool in its teeth;
 *  no fleece     it snaps at the air and leaves the same way with nothing.
 *
 * Every move inside the ring is along one circle between the weathervane and the sheep, so it never walks through
 * either. The victim's model is never touched: the wool it takes is tufts (RaidWolf.tsx) and the tag's meter.
 */

/** How the rig is posed (WolfRig.tsx applies it). Angles in radians. */
export interface WolfPose {
  /** The trunk about the hips: positive bows the chest down, negative rears. */
  pitch: number;
  /** The whole figure lowered (m at the model's own scale), for a crouch. */
  drop: number;
  /** The head on the nape: pitch positive is nose down, yaw positive is to its left (+x), roll tilts. */
  headPitch: number;
  headYaw: number;
  headRoll: number;
  /** The jaw's opening. */
  jaw: number;
  /** The tail: lifted from its hang (positive is up) and swung sideways. */
  tailLift: number;
  tailSwing: number;
  /** Front left, front right, hind left, hind right, each leg's angle to the ground: positive swings the paw back. */
  legs: [number, number, number, number];
  /** How hard the eyes burn, 0 to 1.5, and how far they have turned from amber to red, 0 to 1. */
  eyes: number;
  rage: number;
  /** A mouthful of wool in its teeth. */
  carry: boolean;
  /** How far it stands in shadow, 0 (its own colours) to 1 (a dark shape with eyes): out in the yard, and in the doors against the moon. */
  shade: number;
}
export const REST: WolfPose = { pitch: 0, drop: 0, headPitch: 0.1, headYaw: 0, headRoll: 0, jaw: 0.06, tailLift: 0.1, tailSwing: 0, legs: [0, 0, 0, 0], eyes: 1, rage: 0, carry: false, shade: 0 };

export type WolfAct = 'hidden' | 'arrive' | 'howl' | 'leapIn' | 'circle' | 'prowl' | 'charge' | 'rear' | 'strike' | 'shake' | 'snap' | 'leave' | 'leapOut' | 'runOut';
export interface WolfFrame {
  show: boolean;
  act: WolfAct;
  /** The middle of its body on the floor (m), how high its paws are, and where it faces (0 is +z, positive turns to +x). */
  x: number; y: number; z: number; yaw: number;
  pose: WolfPose;
  /** Wool is leaving the victim: 0 before the bite, then 0 to 1 over the shake. */
  bite: number;
}

/** The wolf is drawn this many times its model (voxel/direWolf.ts): about twice a sheep's length, a head taller. */
export const WOLF_DRAW = 1.45;
/** Its circle inside the ring: clear of the weathervane's arrow (0.98 m) and of the sheep's noses (about 3.2 m). */
export const CIRCLE_R = 2.2;
/** Where it stands to howl, just outside the open doors and off their middle, clear of the letter board in the wide shot. */
export const DOOR = { x: 0.9, z: BARN.maxZ + 0.9 } as const;
/** Where it comes from and goes back to: out in the dark yard, past what any shot sees through the doors. */
const YARD = { x: 1.5, z: BARN.maxZ + 6 } as const;
/** The warning's shares: walking in, howling, gathering itself. */
const ARRIVE = 0.34, HOWL_END = 0.88;
/** How far it turns from square on to howl (rad), and how deep in shadow it stands in the doors with the moon behind it. */
const HOWL_TURN = 0.7, DOOR_SHADE = 0.5;
/** The leap over the back seat, in and out (ms), and how high its paws go (m). */
export const LEAP_MS = 620, LEAP_H = 1.75;
/** Laps of the circle in the race: a walk at first, a trot by the end (laps = L0 u + L1 u^2). */
const L0 = 0.6, L1 = 0.52;
/** After the race it slows to a prowl (laps a second), over this time constant (ms). */
const PROWL = 0.055, SLOW_MS = 380;
/** The fleece's shares of STEAL_MS: charge, rear, strike (the bite lands at its end), shake; then it leaves. */
export const CHARGE = 0.36, REAR = 0.5, BITE = 0.56, SHAKE = 0.7;
/** Leaving: the dash round to the back seat (ms, plus a share of the angle), the leap out, the run into the dark. */
const DASH_MS = 240, DASH_PER_RAD = 190, RUN_OUT_MS = 420;
/** The fleece's shot: it looks at this radius of the ring (between the wolf and its sheep), from this far back (m). */
const FLEECE_MID = 3.35, FLEECE_BACK = 5.8;
/** The doors' shot stays low while every sheep stands at least this far from its line of sight (m). */
const DOOR_CLEAR = 1.25;
/** A tall window's: from this far back, turned this far off the ring's radius (rad). */
const TALL_BACK = 5.6, TALL_TURN = 0.44;
/**
 * Where it stands to fleece a sheep: beside the sheep's head, on the side away from the fleece's shot, turned in over
 * its flank, so its jaws come down on the wool of the back and the sheep stands in front of it in the picture. It
 * stands off the sheep's bearing by the widest of these (rad) that leaves it clear of the next sheep along (a crowded
 * ring has little room between two), always the same distance from its sheep (m); the wool it bites is at this radius.
 */
const STAND_OFFS = [0.33, 0.26, 0.2, 0.14, 0.08], STAND_GAP = 1.43, STAND_CLEAR = 1.3, WOOL_R = 4.15;
/** It leaves its circle for its stand only within this bearing of it (rad). */
const STAND_NEAR = 0.35;
/** A stride's length at a walk and at a gallop (m). */
const STRIDE = 1.5, BOUND = 2.6;

const TAU = Math.PI * 2;
const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const ease = (t: number) => { const k = clamp01(t); return k * k * (3 - 2 * k); };
const easeOut = (t: number) => 1 - (1 - clamp01(t)) ** 2;
const mix = (a: number, b: number, k: number) => a + (b - a) * k;
/** The short way from one angle to another. */
const turn = (from: number, to: number) => Math.atan2(Math.sin(to - from), Math.cos(to - from));
const mixAngle = (a: number, b: number, k: number) => a + turn(a, b) * k;
/** A point of the ring's circle: bearing `a` from the camera's side (the table's own seat angles), radius `r`. */
const ring = (a: number, r: number) => ({ x: SEAT_RING.cx + Math.sin(a) * r, z: SEAT_RING.cz - Math.cos(a) * r });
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

const walk = (phase: number, amp: number): [number, number, number, number] => [Math.sin(phase) * amp, -Math.sin(phase) * amp, -Math.sin(phase) * amp, Math.sin(phase) * amp];
const gallop = (phase: number, amp: number): [number, number, number, number] => [Math.sin(phase) * amp, Math.sin(phase + 0.5) * amp, Math.sin(phase + Math.PI) * amp, Math.sin(phase + Math.PI + 0.5) * amp];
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

/** The leap over the back seat: `k` 0 to 1 from `a` to `b`. */
function leap(k: number, a: { x: number; z: number }, b: { x: number; z: number }, yaw: number, pose: Partial<WolfPose>, act: WolfAct): WolfFrame {
  const e = ease(k), up = Math.sin(Math.PI * clamp01(k));
  return {
    show: true, act, x: mix(a.x, b.x, e), y: up * LEAP_H, z: mix(a.z, b.z, e), yaw,
    pose: {
      ...REST, pitch: mix(-0.5, 0.38, e), headPitch: mix(0.25, -0.1, e), jaw: 0.3 + 0.3 * up, tailLift: 0.9,
      legs: [mix(-0.2, -1.05, up), mix(-0.2, -0.95, up), mix(0.2, 1.0, up), mix(0.2, 0.9, up)], eyes: 1.25, rage: 0.5, ...pose,
    },
    bite: 0,
  };
}

/** Where it is on its circle `tau` ms after the race ended: the trot's own speed dying away to a prowl. */
function afterRace(raid: RaidState, tau: number): { a: number; dist: number } {
  const span = raid.raceEndsAt - raid.raceStartsAt - LEAP_MS;
  const end = BACK + TAU * (L0 + L1), w1 = (L0 + 2 * L1) / span, wp = PROWL / 1000;
  const laps = wp * tau + (w1 - wp) * SLOW_MS * (1 - Math.exp(-tau / SLOW_MS));
  return { a: end + TAU * laps, dist: TAU * CIRCLE_R * (L0 + L1 + laps) };
}

/** Leaving, `te` ms after it turned to go from bearing `a0`, facing `yaw0`: round to the back seat, over it, away. */
function leaving(te: number, a0: number, yaw0: number, carry: boolean, r0 = CIRCLE_R): WolfFrame {
  const d = turn(a0, BACK), dir = d >= 0 ? 1 : -1, dash = DASH_MS + DASH_PER_RAD * Math.abs(d);
  const base: WolfPose = { ...REST, carry, eyes: 1.1, rage: carry ? 0.4 : 0.15, jaw: carry ? 0.22 : 0.1, tailLift: carry ? 0.7 : -0.1, headPitch: carry ? -0.05 : 0.3 };
  const from = ring(BACK, CIRCLE_R + 0.3), door = { x: 0.2, z: BARN.maxZ + 0.6 };
  if (te < dash) {
    // Back onto its circle first (it may leave from beside a sheep), then round it.
    const k = te / dash, a = a0 + d * ease(k), r = mix(mix(r0, CIRCLE_R, ease(k / 0.25)), CIRCLE_R + 0.3, ease((k - 0.6) / 0.4)), p = ring(a, r);
    // It turns from where it faced onto the circle, and at the end out toward the doors.
    const facing = mixAngle(mixAngle(yaw0, along(a, dir), ease(k / 0.35)), outward(BACK), ease((k - 0.7) / 0.3));
    const phase = (Math.abs(d) * CIRCLE_R * ease(k) / BOUND) * TAU;
    return { show: true, act: 'leave', ...p, y: Math.abs(Math.sin(phase)) * 0.1, yaw: Math.abs(d) < 0.02 ? mixAngle(yaw0, outward(BACK), ease(k)) : facing, pose: { ...base, pitch: 0.1 * Math.sin(phase), legs: gallop(phase, 0.7) }, bite: 1 };
  }
  if (te < dash + LEAP_MS) return { ...leap((te - dash) / LEAP_MS, from, door, outward(BACK), { ...base, tailLift: 0.9 }, 'leapOut'), bite: 1 };
  const k = (te - dash - LEAP_MS) / RUN_OUT_MS;
  if (k >= 1) return hidden();
  const phase = k * 2.2 * TAU;
  return {
    show: true, act: 'runOut', x: mix(door.x, YARD.x, k), y: Math.abs(Math.sin(phase)) * 0.12, z: mix(door.z, YARD.z, k), yaw: mixAngle(0, Math.atan2(YARD.x - door.x, YARD.z - door.z), ease(k * 2)),
    pose: { ...base, pitch: 0.1 * Math.sin(phase), legs: gallop(phase, 0.75), eyes: base.eyes * (1 - ease((k - 0.5) * 2)), shade: ease(k * 1.4) }, bite: 1,
  };
}

/** The wolf at `now`. `raid` is the raid as last seen (it is kept while the wolf leaves, after the game has dropped it). */
export function wolfFrame(raid: RaidState | null, now: number, env: WolfEnv): WolfFrame {
  if (!raid || now < raid.startedAt) return hidden();
  const gone = env.goneAt ?? null;
  if (gone === null || now <= gone) return wolfActing(raid, now, env);
  // The raid is over. A fleece's own clock carries the wolf out; it runs on past the raid's.
  if ((raid.phase === 'steal' || raid.phase === 'done') && raid.winner !== null) return wolfActing(raid, now, env);
  // Nobody won, or it was called off: it goes from where it stood. Outside the ring it only backs into the dark.
  const at = wolfActing(raid, gone, env);
  if (!at.show) return at;
  if (at.act === 'arrive' || at.act === 'howl' || at.act === 'leapIn') {
    const k = (now - gone) / 500;
    return k >= 1 ? hidden() : { ...at, act: 'runOut', x: mix(at.x, YARD.x, ease(k)), y: at.y * (1 - ease(k)), z: mix(at.z, YARD.z, ease(k)), pose: { ...at.pose, eyes: at.pose.eyes * (1 - ease(k)), shade: mix(at.pose.shade, 1, ease(k)) } };
  }
  return leaving(now - gone, Math.atan2(at.x - SEAT_RING.cx, -(at.z - SEAT_RING.cz)), at.yaw, false);
}

function wolfActing(raid: RaidState, now: number, env: WolfEnv): WolfFrame {
  const warn = Math.max(1, raid.raceStartsAt - raid.startedAt), race = raid.raceEndsAt - raid.raceStartsAt;
  // ---- the warning: in from the dark, the howl
  if (now < raid.raceStartsAt) {
    const u = (now - raid.startedAt) / warn;
    if (u < ARRIVE) {
      // Out of the dark: at first only its eyes, then its shape against the moonlit snow.
      const k = easeOut(u / ARRIVE), dist = Math.hypot(DOOR.x - YARD.x, DOOR.z - YARD.z) * k, phase = (dist / STRIDE) * TAU;
      return {
        show: true, act: 'arrive', x: mix(YARD.x, DOOR.x, k), y: 0, z: mix(YARD.z, DOOR.z, k), yaw: Math.PI,
        pose: { ...REST, headPitch: 0.3, legs: walk(phase, 0.42 * (1 - k * 0.6)), eyes: 0.7 + 0.6 * k, tailLift: 0, shade: mix(1, DOOR_SHADE, k) }, bite: 0,
      };
    }
    const h = (u - ARRIVE) / (HOWL_END - ARRIVE), up = ease(h / 0.22) * (1 - ease((h - 0.86) / 0.14)), down = ease((u - HOWL_END) / (1 - HOWL_END));
    return {
      // It turns three quarters on to howl, so its lifted head is seen from the side, and back to the ring to spring.
      show: true, act: 'howl', x: DOOR.x, y: 0, z: DOOR.z, yaw: Math.PI + HOWL_TURN * up,
      pose: {
        ...REST, pitch: mix(-0.2 * up, 0.24, down), drop: 0.1 * down, headPitch: mix(mix(0.3, -1.05, up), 0.45, down), headRoll: 0.05 * Math.sin(h * 9) * up,
        jaw: mix(0.08 + 0.5 * up, 0.3, down), tailLift: mix(0.5 * up, 0.8, down), legs: [mix(-0.12 * up, -0.55, down), mix(-0.12 * up, -0.55, down), 0.14 * up, 0.14 * up], eyes: 1.1 + 0.25 * up, rage: 0.6 * down,
        shade: mix(DOOR_SHADE, 0.12, down),
      },
      bite: 0,
    };
  }
  // ---- the race: over the back seat and round the ring
  const tr = now - raid.raceStartsAt;
  if (raid.phase === 'warning' || raid.phase === 'race' || tr < race) {
    if (tr < LEAP_MS) {
      const k = tr / LEAP_MS;
      return leap(k, DOOR, ring(BACK, CIRCLE_R), mixAngle(Math.PI, along(BACK, 1), ease((k - 0.6) / 0.4)), { shade: 0.12 * (1 - ease(k)) }, 'leapIn');
    }
    const u = clamp01((tr - LEAP_MS) / Math.max(1, race - LEAP_MS)), laps = L0 * u + L1 * u * u;
    return circling(BACK + TAU * laps, TAU * CIRCLE_R * laps, 0.42 + 0.2 * u, clamp01((tr - (race - 3000)) / 3000), env, tr);
  }
  const tau = now - raid.raceEndsAt;
  const prowl = () => { const c = afterRace(raid, tau); return circling(c.a, c.dist, 0.4, 1 - 0.6 * clamp01(tau / 900), env, race + tau, 'prowl'); };
  // ---- nobody won: it snaps at the air (it goes when the raid does, `goneAt`)
  if (raid.winner === null) {
    const f = prowl(), k = clamp01((tau - 150) / 700), shake = Math.sin(clamp01(k) * Math.PI);
    return { ...f, act: 'snap', pose: { ...f.pose, headYaw: f.pose.headYaw + Math.sin(k * TAU * 2) * 0.45 * shake, headPitch: -0.1 * shake, jaw: 0.1 + 0.5 * Math.abs(Math.sin(k * TAU * 1.5)) * shake, tailLift: -0.15, rage: 0.5 } };
  }
  if (raid.phase !== 'steal' && raid.phase !== 'done') return prowl();
  // ---- the fleece
  const o = raid.outcome;
  const start = stealStart(raid, env.stealAt), ts = now - start, k = ts / STEAL_MS;
  const c0 = afterRace(raid, start - raid.raceEndsAt);
  if (!o || o.victim === null) return leaving(Math.max(0, ts), c0.a, along(c0.a, 1), false);
  const index = env.ringOf(o.victim), target = bearingOf(index, env.n);
  // It comes at the sheep's shoulder from the side the shot does not stand on, and turns in over its flank.
  const { at, r: standR } = fleeceStand(index, env.n, fleeceEye(index, env.n).side), stand = ring(at, standR), wool = ring(target, WOOL_R);
  const face = Math.atan2(wool.x - stand.x, wool.z - stand.z);
  const d = turn(c0.a, at), dir = d >= 0 ? 1 : -1;
  if (k < CHARGE) {
    const e = ease(k / CHARGE), a = c0.a + d * e, phase = ((Math.abs(d) * CIRCLE_R * e) / BOUND + 0.2) * TAU;
    // It keeps to its circle until it is nearly level with its stand, so it passes clear of the sheep on the way.
    const p = ring(a, mix(CIRCLE_R, standR, ease((e - 0.5) / 0.5) * ease(1 - Math.abs(turn(a, at)) / STAND_NEAR)));
    const far = Math.abs(d) > 0.25;
    return {
      show: true, act: 'charge', ...p, y: far ? Math.abs(Math.sin(phase)) * 0.12 : 0,
      yaw: mixAngle(mixAngle(along(c0.a, 1), along(a, dir), far ? ease(e / 0.3) : 0), face, ease((e - 0.5) / 0.5)),
      pose: { ...REST, pitch: far ? 0.1 * Math.sin(phase) : 0.12, drop: 0.08 * e, headPitch: 0.3, jaw: 0.35, tailLift: 0.8, legs: far ? gallop(phase, 0.72) : walk(phase, 0.3), eyes: 1.4, rage: 1 },
      bite: 0,
    };
  }
  if (k < BITE) {
    // Up on its hind legs over the sheep, then down on the wool of its back: the jaws shut as the strike ends.
    const up = k < REAR ? easeOut((k - CHARGE) / (REAR - CHARGE)) : 1, hit = k < REAR ? 0 : ease((k - REAR) / (BITE - REAR));
    return {
      show: true, act: k < REAR ? 'rear' : 'strike', ...stand, y: 0, yaw: face,
      pose: {
        ...REST, pitch: mix(-0.78 * up, -0.4, hit), headPitch: mix(0.7 * up, 1.22, hit), jaw: mix(0.9 * up, 0.04, hit), tailLift: 0.9,
        legs: [mix(-0.4 * up, -0.95, hit), mix(-0.65 * up, -1.05, hit), 0.14 * up, 0.22 * up], eyes: 1.5, rage: 1,
      },
      bite: 0,
    };
  }
  const sinceBite = (k - BITE) / (SHAKE - BITE);
  if (k < SHAKE) {
    // It wrenches the mouthful loose, head from side to side, and comes back down on all fours with it.
    const back = ease(sinceBite), wag = Math.sin(sinceBite * TAU * 2.5) * (1 - 0.5 * back);
    return {
      show: true, act: 'shake', ...stand, y: 0, yaw: face + 0.1 * wag,
      pose: { ...REST, pitch: mix(-0.4, -0.05, back), headPitch: mix(1.22, 0.1, back), headYaw: 0.55 * wag, headRoll: 0.25 * wag, jaw: 0.2, tailLift: 0.9, tailSwing: 0.45 * wag, legs: [mix(-0.95, 0, back), mix(-1.05, 0, back), 0, 0], eyes: 1.35, rage: 0.8, carry: true },
      bite: clamp01(sinceBite),
    };
  }
  return leaving((k - SHAKE) * STEAL_MS, at, face, true, standR);
}

/** On its circle at bearing `a`, `dist` m along it: the walk, the head swung out at the sheep it passes. `hot` is 0 to 1 in the race's last seconds. */
function circling(a: number, dist: number, amp: number, hot: number, env: WolfEnv, t: number, act: WolfAct = 'circle'): WolfFrame {
  const p = ring(a, CIRCLE_R), phase = (dist / STRIDE) * TAU;
  // A feint at each sheep it passes: the head goes out to it and the jaws clap shut as it comes level.
  let near = 0;
  for (let i = 0; i < env.n; i++) near = Math.max(near, Math.exp(-((turn(a + 0.16, bearingOf(i, env.n)) / 0.24) ** 2)));
  return {
    show: true, act, ...p, y: Math.abs(Math.sin(phase)) * 0.035, yaw: along(a, 1),
    pose: {
      ...REST, pitch: 0.08 + 0.05 * hot, drop: 0.05 + 0.06 * hot, headPitch: 0.24 - 0.12 * near, headYaw: 0.42 + 0.16 * Math.sin((t / 1900) * TAU) + 0.5 * near, headRoll: -0.12 * near,
      jaw: 0.1 + 0.2 * hot + 0.5 * near * (1 - near ** 4), tailLift: 0.15 + 0.35 * hot, tailSwing: Math.sin(phase * 0.5) * 0.25, legs: walk(phase, amp), eyes: 1 + 0.4 * hot, rage: hot,
    },
    bite: 0,
  };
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

/** Where its head is (m), for the sheep to watch and for its breath. */
export function wolfHead(f: WolfFrame): [number, number, number] {
  const reach = 1.1 * WOLF_DRAW * Math.cos(f.pose.pitch), rise = -Math.sin(f.pose.pitch) * 1.1 * WOLF_DRAW;
  return [f.x + Math.sin(f.yaw) * reach, f.y + 0.82 * WOLF_DRAW + rise, f.z + Math.cos(f.yaw) * reach];
}

/**
 * Where a shot must look for `subject` to stand at (u, v) of the picture, as shares of its width and height from the
 * top left. The table's canvas shows the top-left part of the camera's view (layout.ts, `swoopCrop`), so what the
 * camera looks at is drawn right of and below the picture's middle: the shot looks past its subject by that much.
 */
function aim(eye: readonly [number, number, number], subject: readonly [number, number, number], fov: number, aspect: number, u: number, v: number): [number, number, number] {
  const k = FRAMING.crop ?? 1;
  const fx = subject[0] - eye[0], fz = subject[2] - eye[2], flat = Math.hypot(fx, fz) || 1;
  // The picture's height at the subject (m), and how far the camera's axis must pass to the subject's right and below it.
  const tall = (2 * Math.hypot(flat, subject[1] - eye[1]) * Math.tan((fov * Math.PI) / 360)) / k;
  const dx = (k / 2 - u) * tall * aspect, dy = (k / 2 - v) * tall;
  return [subject[0] - (fz / flat) * dx, subject[1] - dy, subject[2] + (fx / flat) * dx];
}

/** How far down a phone's screen the ring's middle is drawn through the race (0 the top, 1 the bottom): over the board. */
const PHONE_RING_V = 0.29;

/**
 * The raid's own shots, with motion on: the warning is seen low from inside the ring, past the back seat to the wolf
 * in the doors (in a wide window it stands right of the picture's middle; the warning is written on the left); the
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
    return { key: 'raid-door', position: [...eye], target: aim(eye, [to.x, 1.4, to.z], fov, aspect, tall ? 0.5 : 0.61, 0.5), fov };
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
