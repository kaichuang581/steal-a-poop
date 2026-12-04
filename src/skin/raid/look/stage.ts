import { RESULT_MS } from '../../../engine/raid/raidConfig';
import type { RaidState } from '../../../engine/raid/types';
import { BARN, SEAT_RING, seatPosition } from '../../scene/layout';
import { aim, phoneRaceShot, stealStart } from './shared';
import { homeShot } from '../../scene/layout';
import type { Shot } from '../../scene/layout';
import { CELL_M } from './cell';
import { clipPose, mix } from './clips';
import { addAngle, blink, breathe, earFlicks, ease, lookAt, walkPose, walkSpeed } from './motion';
import { BITE_POINT, point, solve } from './rig';
import type { Pose } from './rig';
import { WALKS, WOOL } from './wolf.gen';

/**
 * The raid, staged (docs/raid/look/04 and 05): where the new wolf is, which way it faces and what pose it holds at
 * any moment of a raid, and what the victim's whole body does at the fleece. Pure: the raid and the game's clock in,
 * a frame out, the same on every screen and every frame. Nothing random.
 *
 * The pack's clips are written for a warning of 1,600 ms and a fleece of 1,500; the game's are WARNING_MS and
 * STEAL_MS, so those two clips are played slower by the ratio (file 03, section 6; W0's answer 3).
 *
 * Space is the barn's, in metres. The wolf's root faces `yaw`: its nose points along (cos yaw, 0, -sin yaw).
 */
import { FLEECE_K, WARN_K } from './timing';
export { FLEECE_K, WARN_K };
const C = CELL_M;

/** The howl mark: on the snow outside the open back doors, in the moonlight, in the doors' opening. */
export const HOWL_MARK: { readonly x: number; readonly z: number } = { x: 0.2, z: BARN.maxZ + 1.7 };
/** Side on to the doors' camera, turned 22 degrees toward it (the camera is inside, at -z): its nose to the left of the picture. */
export const HOWL_YAW = (22 * Math.PI) / 180;
/** Where it trots from: 26 cells along its line, behind it, in the dark. */
const LURK = { x: HOWL_MARK.x - 26 * C * Math.cos(HOWL_YAW), z: HOWL_MARK.z + 26 * C * Math.sin(HOWL_YAW) };
/** The prowl circle round the ring's middle: half-way between the spinner's edge and the sheep's noses (04, section 2). */
export const PROWL_R = 2.15;
const CX = SEAT_RING.cx, CZ = SEAT_RING.cz;
/** The way round it goes (the build's: clockwise seen from above, +1). */
const DIR = 1;

const TAU = Math.PI * 2;
const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const wrapA = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const mixA = (a: number, b: number, u: number) => a + wrapA(b - a) * u;
/** The yaw that faces from (x, z) toward (tx, tz). */
export const yawTo = (x: number, z: number, tx: number, tz: number) => Math.atan2(-(tz - z), tx - x);
const fwd = (yaw: number) => ({ x: Math.cos(yaw), z: -Math.sin(yaw) });

/** A point on the circle at angle `a` (from +x, toward +z). */
const onCircle = (a: number) => ({ x: CX + Math.cos(a) * PROWL_R, z: CZ + Math.sin(a) * PROWL_R });

export interface LookEnv {
  n: number;
  ringOf: (seat: number) => number;
  stealAt?: number | null;
  goneAt?: number | null;
  /** In the choice: the seat whose ear tag is under the pointer or has the key focus. */
  looking?: number | null;
  /** Reduced motion: every ease is a straight 200 ms mix and the small moves are left out (04, section 9). */
  reduced?: boolean;
}

/** The victim's whole body, laid over its seat (05, section 3): cells along its seat's outward line, up, its turn. */
export interface BodyMove {
  /** Cells outward (away from the ring's middle) and up. */
  out: number; up: number;
  /** Turned this far from facing the middle (radians; PI faces out). */
  turn: number;
  /** Tipped this far nose down about its front feet (radians); and leaned sideways (radians, + to its right). */
  tip: number; lean: number;
  /** Scale of its height, and of its length and width. */
  sy: number; sxz: number;
  /** Shivering side to side (cells). */
  side: number;
  /** Its name tag slides under its feet (05, section 5; 06, section 3). */
  tagLow?: boolean;
}
export const STILL: BodyMove = { out: 0, up: 0, turn: 0, tip: 0, lean: 0, sy: 1, sxz: 1, side: 0 };

export interface Wool {
  /** The puff's middle (m), its height share (1 grown; 0 not there), and whether it rides in the jaws. */
  puff: { x: number; y: number; z: number; grow: number; squash: number; inJaws: boolean; yaw: number } | null;
  /** The strand from the rump to the jaws (m), shown while it stretches. */
  strand: { from: [number, number, number]; to: [number, number, number] } | null;
  /** Each cube: where (m), its size in cells (0 = gone). */
  cubes: { x: number; y: number; z: number; size: number; big: boolean }[];
}

export interface LookFrame {
  show: boolean;
  /** Only its two eyes are drawn (in the dark). */
  eyesOnly: boolean;
  opacity: number;
  eyeFade: number;
  x: number; y: number; z: number; yaw: number;
  pose: Pose;
  /** Where the pool of moonlight lies (m) and its radius in cells, and how strong it is (0 to 1). */
  pool: { x: number; z: number; r: number; on: number };
  /** The small pool (on the winner, or the sheep looked at). */
  small: { x: number; z: number; on: number } | null;
  /** The moment, for the shot and the sounds. */
  act: 'none' | 'lurk' | 'arrive' | 'howl' | 'enter' | 'prowl' | 'halt' | 'hungry' | 'wait' | 'fleece' | 'leave';
  /** Ms into the moment (the pack's ms for the warning and the fleece). */
  t: number;
  /** Seats and how their bodies move (only those that move). */
  bodies: Map<number, BodyMove>;
  wool: Wool | null;
  /** The seat the wolf looks at (for the sheep's own eyes), or null. */
  watching: number | null;
}

// ---- the path in: from the howl mark through the doors, between the seats, onto the circle

interface Path { pts: { x: number; z: number }[]; lens: number[]; total: number; join: number; joinA: number }
const pathCache = new Map<number, Path>();
/** Seat bearings round the middle, as angles from +x toward +z. */
const seatA = (i: number, n: number) => { const p = seatPosition(i, n); return Math.atan2(p.z - CZ, p.x - CX); };
function pathIn(n: number): Path {
  const hit = pathCache.get(n);
  if (hit) return hit;
  // The gap between two seats nearest the doors, if it is wide enough to pass (0.5 rad); else the widest.
  const doorA = Math.PI / 2; // +z
  const as = Array.from({ length: n }, (_, i) => seatA(i, n)).sort((a, b) => a - b);
  const gaps = as.map((a, i) => { const b = i + 1 < as.length ? as[i + 1] : as[0] + TAU; return { mid: (a + b) / 2, gap: b - a }; });
  const open = gaps.filter((g) => g.gap >= 0.5).sort((g, h) => Math.abs(wrapA(g.mid - doorA)) - Math.abs(wrapA(h.mid - doorA)));
  const best = n <= 1 ? doorA : (open[0] ?? gaps.sort((g, h) => h.gap - g.gap)[0]).mid;
  const outside = { x: CX + Math.cos(best) * 4.1, z: Math.min(BARN.maxZ - 0.6, CZ + Math.sin(best) * 4.1) };
  const door = { x: Math.max(BARN.backDoor.minX + 0.6, Math.min(BARN.backDoor.maxX - 0.6, outside.x)), z: BARN.maxZ };
  const joinA = best + DIR * 0.35;
  const join = onCircle(joinA);
  const pts = [HOWL_MARK, door, outside, join];
  const lens = [0];
  for (let i = 1; i < pts.length; i++) lens.push(lens[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z));
  const p = { pts, lens, total: lens[lens.length - 1], join: lens[lens.length - 1], joinA };
  pathCache.set(n, p);
  return p;
}
/** A point `s` metres along the way in and then round the circle. */
function along(path: Path, s: number): { x: number; z: number } {
  if (s >= path.join) return onCircle(path.joinA + (DIR * (s - path.join)) / PROWL_R);
  const { pts, lens } = path;
  let i = 1;
  while (i < lens.length - 1 && lens[i] < s) i++;
  const u = clamp01((s - lens[i - 1]) / Math.max(1e-6, lens[i] - lens[i - 1]));
  return { x: pts[i - 1].x + (pts[i].x - pts[i - 1].x) * u, z: pts[i - 1].z + (pts[i].z - pts[i - 1].z) * u };
}
/** Its heading at `s`: the line through a little before and after, so a corner is rounded. */
function headingAt(path: Path, s: number): number {
  const a = along(path, Math.max(0, s - 0.35)), b = along(path, s + 0.35);
  return yawTo(a.x, a.z, b.x, b.z);
}

const TROT_V = walkSpeed('trot') * C, PROWL_V = walkSpeed('prowl') * C;
/** Metres along the way in after `ms` of the race: a trot until 30 cells short of the circle, then a prowl. */
function raceDistance(path: Path, ms: number): { s: number; gait: 'trot' | 'prowl'; since: number } {
  const sw = Math.max(0, path.join - 30 * C), tSw = (sw / TROT_V) * 1000;
  if (ms < tSw) return { s: (TROT_V * ms) / 1000, gait: 'trot', since: ms };
  return { s: sw + (PROWL_V * (ms - tSw)) / 1000, gait: 'prowl', since: ms - tSw };
}
/** A walk's pose after `metres` along: the phase is the distance over the stride, so planted paws stay put. */
function walkAt(gait: 'trot' | 'prowl' | 'slink', metres: number): Pose {
  const g = WALKS[gait];
  const phase = (((metres / C / (g.stride / g.duty)) % 1) + 1) % 1;
  return clipFree(gait, phase);
}
const clipFree = (gait: 'trot' | 'prowl' | 'slink', phase: number) => walkPose(gait, phase);

// ---- who is where

const seatXZ = (env: LookEnv, seat: number) => seatPosition(env.ringOf(seat), env.n);
/** The relative bearing (degrees, + to the wolf's left) of a point from a wolf at (x, z) facing yaw. */
function bearing(x: number, z: number, yaw: number, tx: number, tz: number): number {
  const f = fwd(yaw), vx = tx - x, vz = tz - z;
  const ahead = vx * f.x + vz * f.z, right = vx * Math.sin(yaw) + vz * Math.cos(yaw);
  return (Math.atan2(-right, ahead) * 180) / Math.PI;
}
/** The seat nearest the wolf's head, and how far its nose is from the sheep (cells). */
function nearest(env: LookEnv, raid: RaidState, hx: number, hz: number): { seat: number; d: number } | null {
  let best: { seat: number; d: number } | null = null;
  for (const s of raid.sheep) {
    if (s.gone) continue;
    const p = seatXZ(env, s.seat), d = Math.hypot(p.x - hx, p.z - hz) / C;
    if (!best || d < best.d) best = { seat: s.seat, d };
  }
  return best;
}

/** The wolf's head (m) in a pose, placed at (x, z) facing yaw. */
export function headOf(pose: Pose, x: number, y: number, z: number, yaw: number): [number, number, number] {
  const { world } = solve(pose);
  const p = point(world, 'head', [17, 22, 0]);
  const f = fwd(yaw), r = { x: Math.sin(yaw), z: Math.cos(yaw) };
  return [x + (p[0] * f.x + p[2] * r.x) * C, y + p[1] * C, z + (p[0] * f.z + p[2] * r.z) * C];
}

// ---- the fleece (05)

/** The puff's middle in the victim's own frame (cells): +x outward through its seat, once it has turned to run. */
const PUFF = { x: -5.5, y: 16.6 } as const;
/** The pack's sheep had its puff 15.6 cells up; ours is 1.0 higher, so the wolf's body rises by that in the bite (05, 6). */
const RAISE = PUFF.y - 15.6;
let stanceCache: number | null = null;
/** How far behind the puff's middle the wolf's root stands to bite (cells), from the pose `bite` itself. */
function stanceBack(): number {
  if (stanceCache !== null) return stanceCache;
  const P = clipPose('fleece', 820);
  addBody(P, RAISE);
  const b = point(solve(P).world, 'head', BITE_POINT);
  stanceCache = PUFF.x - b[0];
  return stanceCache;
}
const addBody = (P: Pose, dy: number) => { const b = (P.body ??= {}); b.dy = (b.dy ?? 0) + dy; };

/** The victim's moves at `t` ms of the pack's fleece (05, section 3). */
export function victimMove(t: number, reduced = false): BodyMove {
  const m: BodyMove = { ...STILL };
  const span = (a: number, b: number) => clamp01((t - a) / (b - a));
  if (t < 120) m.up = 2 * Math.sin(Math.PI * span(0, 120));
  if (t >= 140 && t < 1250) m.turn = Math.PI * ease(reduced ? 'linear' : 'back', span(140, 300));
  if (t >= 140 && t < 300) m.up = 2 * Math.sin(Math.PI * span(140, 300));
  if (t >= 300 && t < 640 && !reduced) m.up = 1.2 * Math.abs(Math.sin(3 * Math.PI * span(300, 640)));
  if (!reduced) {
    if (t >= 820 && t < 900) { const u = span(820, 880); m.sy = 1 - 0.14 * u; m.sxz = 1 + 0.07 * u; }
    if (t >= 900 && t < 1150) {
      const u = ease('out', span(900, 1010));
      m.sy = 0.86 + (1.06 - 0.86) * u; m.sxz = 1.07 + (0.96 - 1.07) * u;
      m.out = -3 * u; m.tip = ((10 * Math.PI) / 180) * u;
      if (t >= 1010) m.out += (Math.floor((t - 900) / 25) % 2 ? 0.4 : -0.4);
    }
    if (t >= 1150 && t < 1250) {
      const u = span(1150, 1250);
      m.out = -3 + 5 * ease('out', u); m.tip = ((10 * Math.PI) / 180) * (1 - u);
      m.sy = u < 0.5 ? 1 + 0.07 * Math.sin(Math.PI * u * 2) : 1 - 0.07 * Math.sin(Math.PI * (u - 0.5) * 2); m.sxz = 1;
    }
  } else if (t >= 1150 && t < 1250) m.out = 2;
  if (t >= 1250 && t < 1450) {
    const u = span(1250, 1450);
    m.turn = Math.PI * (1 - ease(reduced ? 'linear' : 'back', u));
    m.up = reduced ? 0 : 2 * Math.sin(Math.PI * u);
    m.out = 2 * (1 - clamp01((u - 0.7) / 0.3));
  }
  if (t >= 1450 && t < 1500 && !reduced) m.up = 1.2 * Math.sin(Math.PI * span(1450, 1500));
  return m;
}

/** The tufts' speeds and gravity (the pack's data). */
const TUFT_V = WOOL.tufts.velocity_cells_per_second, CHOMP_V = WOOL.chomp_cubes.velocity_cells_per_second, G = WOOL.tufts.gravity_cells_per_second2;

// ---- the frame

const NONE: LookFrame = {
  show: false, eyesOnly: false, opacity: 0, eyeFade: 0, x: 0, y: 0, z: 0, yaw: 0, pose: {}, pool: { x: 0, z: 0, r: 34, on: 0 },
  small: null, act: 'none', t: 0, bodies: new Map(), wool: null, watching: null,
};

function living(P: Pose, ms: number, reduced: boolean): Pose {
  breathe(P, ms, reduced ? 0.5 : 1);
  blink(P, ms);
  if (!reduced) earFlicks(P, ms);
  return P;
}

/** The race's end, as a place and heading: where the halt leaves it (its mark). */
function raceEnd(raid: RaidState, env: LookEnv) {
  const path = pathIn(env.n), raceMs = raid.raceEndsAt - raid.raceStartsAt;
  const d = raceDistance(path, raceMs);
  // The halt: each paw finishes its step; the body glides on a little as it stops (250 ms).
  const s = d.s + PROWL_V * 0.125;
  const p = along(path, s);
  return { x: p.x, z: p.z, yaw: headingAt(path, s), s };
}

/** The pack's eases, or a straight mix under reduced motion. */
const ez = (name: string, u: number, reduced?: boolean) => ease(reduced ? 'linear' : name, u);

export function lookFrame(raid: RaidState | null, now: number, env: LookEnv): LookFrame {
  if (!raid || now < raid.startedAt) return NONE;
  const reduced = !!env.reduced;
  const f: LookFrame = { ...NONE, show: true, opacity: 1, eyeFade: 1, bodies: new Map(), pool: { x: 0, z: 0, r: 34, on: 1 } };
  const path = pathIn(env.n);
  const sinceStart = now - raid.startedAt;

  // ---- the warning: eyes, the trot to the mark, the howl (clip 'arrive', slowed to WARNING_MS)
  if (now < raid.raceStartsAt) {
    const t = Math.min(1600, sinceStart / WARN_K);
    f.t = t;
    let P = clipPose('arrive', t);
    let x = HOWL_MARK.x, z = HOWL_MARK.z;
    if (t < 150) { x = LURK.x; z = LURK.z; f.eyesOnly = true; f.act = 'lurk'; if (t >= 90 && t < 150) P.eyes = 'closed'; }
    else if (t < 700) {
      const u = (t - 150) / 550;
      x = LURK.x + (HOWL_MARK.x - LURK.x) * u; z = LURK.z + (HOWL_MARK.z - LURK.z) * u;
      P = walkAt('trot', u * 26 * C);
      f.act = 'arrive';
    } else f.act = t < 1000 ? 'arrive' : 'howl';
    if (t >= 1000 && t < 1450 && !reduced) addAngle(P, 'jaw', 'pitch', -2 * Math.sin((2 * Math.PI * (t - 1000)) / 70));
    Object.assign(f, { x, z, yaw: HOWL_YAW, pose: P });
    f.pool = { x: HOWL_MARK.x, z: HOWL_MARK.z, r: 34, on: clamp01((t - 150) / 300) };
    return f;
  }

  const raceMs = raid.raceEndsAt - raid.raceStartsAt;
  const sinceRace = now - raid.raceStartsAt;
  const o = raid.outcome;
  const gone = env.goneAt ?? null;

  // ---- the race: in through the doors, then round the circle, looking at each sheep it passes
  if (sinceRace < raceMs) {
    const d = raceDistance(path, sinceRace);
    const p = along(path, d.s), yaw = headingAt(path, d.s);
    const P = living(walkAt(d.gait, d.s), sinceRace, reduced);
    const head = headOf(P, p.x, 0, p.z, yaw);
    const near = nearest(env, raid, head[0], head[2]);
    if (near && d.s > path.lens[1]) {
      const sp = seatXZ(env, near.seat);
      lookAt(P, Math.max(-60, Math.min(60, bearing(p.x, p.z, yaw, sp.x, sp.z))), 0);
      f.watching = near.seat;
    }
    // A sheep leans back (5 degrees, nose up) while the wolf's head is within 24 cells of it.
    if (!reduced) for (const s of raid.sheep) {
      const sp = seatXZ(env, s.seat), dc = Math.hypot(sp.x - head[0], sp.z - head[2]) / C;
      if (dc < 24) f.bodies.set(s.seat, { ...STILL, tip: (-5 * Math.PI) / 180 * clamp01((24 - dc) / 4) });
    }
    Object.assign(f, { x: p.x, z: p.z, yaw, pose: P, act: d.gait === 'trot' ? 'enter' : 'prowl', t: sinceRace });
    f.pool = { x: p.x, z: p.z, r: 34, on: 1 };
    return f;
  }

  // From here the wolf stands at its mark (where the race ended), unless nobody won.
  const mark = raceEnd(raid, env);
  const afterRace = sinceRace - raceMs;
  const hungry = raid.winner === null || (o !== null && o.victim === null);

  // ---- nobody won: hungry, then out by the way it came, at a slink
  if (hungry) {
    const t = afterRace;
    let P = clipPose('hungry', Math.min(t, 500));
    let x = mark.x, z = mark.z, yaw = mark.yaw;
    if (t >= 500) {
      // Back along the circle to where it joined, then out along the way in, backwards.
      const v = walkSpeed('slink') * C, s = (v * (t - 500)) / 1000;
      const arc = Math.max(0, mark.s - path.join);
      let q: { x: number; z: number }, h: number;
      if (s < arc) { q = along(path, mark.s - s); h = headingAt(path, mark.s - s) + Math.PI; }
      else { const back = path.join - (s - arc); q = back > 0 ? along(path, back) : { x: HOWL_MARK.x, z: HOWL_MARK.z + (-back) }; h = back > 0 ? headingAt(path, back) + Math.PI : -Math.PI / 2; }
      x = q.x; z = q.z; yaw = h;
      P = mix(clipPose('hungry', 500), walkAt('slink', s), clamp01((t - 500) / 200));
      if (z > BARN.maxZ + 1.5) { const fade = clamp01((z - BARN.maxZ - 1.5) / 1.2); f.opacity = 1 - fade; f.eyeFade = 1 - clamp01((z - BARN.maxZ - 2.2) / 1.2); }
      if (f.eyeFade <= 0) return NONE;
    }
    Object.assign(f, { x, z, yaw, pose: P, act: 'hungry', t });
    f.pool = { x, z, r: 34, on: t < 500 ? 1 : 1 - clamp01((z - BARN.maxZ + 0.5) / 1.5) };
    return f;
  }

  const winnerXZ = raid.winner !== null ? seatXZ(env, raid.winner) : null;
  const toWinner = winnerXZ ? yawTo(mark.x, mark.z, winnerXZ.x, winnerXZ.z) : mark.yaw;

  // ---- the result: halt, turn to the winner in two small steps, sit, nod
  if (raid.phase === 'result' || (raid.phase === 'choose' && afterRace < RESULT_MS) || (afterRace < RESULT_MS && raid.phase !== 'steal' && raid.phase !== 'done')) {
    const t = Math.min(1000, afterRace);
    const P = living(clipPose('halt', t), t, reduced);
    const turnU = t < 250 ? 0 : t < 425 ? 0.5 * ez('inOut', (t - 250) / 175, reduced) : 0.5 + 0.5 * ez('inOut', (t - 425) / 175, reduced);
    const yaw = mixA(mark.yaw, toWinner, clamp01(turnU));
    if (winnerXZ) lookAt(P, bearing(mark.x, mark.z, yaw, winnerXZ.x, winnerXZ.z) * clamp01(t / 160), 0);
    Object.assign(f, { x: mark.x, z: mark.z, yaw, pose: P, act: 'halt', t, watching: raid.winner });
    f.pool = { x: mark.x, z: mark.z, r: 34, on: 1 };
    if (winnerXZ) f.small = { x: winnerXZ.x, z: winnerXZ.z, on: clamp01((t - 250) / 300) };
    return f;
  }

  // ---- the choice: it sits, sweeps its tail, looks at the sheep under the pointer (or each in turn)
  if (raid.phase === 'choose') {
    const t = afterRace - RESULT_MS;
    const P = living(clipPose('wait', t), t, reduced);
    const cycle = raid.eligible.length ? raid.eligible[Math.floor(t / (raid.sheep.find((s) => s.seat === raid.winner)?.isHuman ? 900 : 400)) % raid.eligible.length] : null;
    const look = env.looking != null && raid.eligible.includes(env.looking) ? env.looking : cycle;
    if (look != null) {
      const lp = seatXZ(env, look);
      lookAt(P, bearing(mark.x, mark.z, toWinner, lp.x, lp.z), 0);
      f.small = { x: lp.x, z: lp.z, on: 1 };
      if (!reduced) f.bodies.set(look, { ...STILL, side: Math.floor(t / 40) % 2 ? 0.3 : -0.3 });
    }
    addAngle(P, 'tail1', 'yaw', reduced ? 0 : 14 * Math.sin((2 * Math.PI * t) / 1400));
    Object.assign(f, { x: mark.x, z: mark.z, yaw: toWinner, pose: P, act: 'wait', t, watching: look });
    f.pool = { x: mark.x, z: mark.z, r: 34, on: 1 };
    return f;
  }

  // ---- the fleece (05), then the way out (04, section 5)
  if (!o || o.victim === null) return NONE;
  const start = stealStart(raid, env.stealAt);
  const tf = (now - start) / FLEECE_K;
  const vs = seatXZ(env, o.victim);
  const outA = Math.atan2(vs.z - CZ, vs.x - CX), out = { x: Math.cos(outA), z: Math.sin(outA) };
  const outYaw = yawTo(0, 0, out.x, out.z);
  const back = stanceBack();
  const stance = { x: vs.x + out.x * back * C, z: vs.z + out.z * back * C };
  const puffAt = { x: vs.x + out.x * PUFF.x * C, z: vs.z + out.z * PUFF.x * C };

  if (tf < 1500 && gone === null) {
    const t = Math.max(0, tf);
    const P = clipPose('fleece', t);
    if (t >= 590) addBody(P, RAISE * clamp01((t - 590) / 50));
    let x = mark.x, z = mark.z, y = 0, yaw: number;
    const face = yawTo(mark.x, mark.z, stance.x, stance.z);
    if (t < 300) yaw = mixA(toWinner, face, ez('out', t / 140, reduced));
    else if (t < 640) {
      const u = (t - 300) / 340;
      const dist = Math.hypot(stance.x - mark.x, stance.z - mark.z) / C, H = Math.max(6, Math.min(14, 0.26 * dist));
      x = mark.x + (stance.x - mark.x) * u; z = mark.z + (stance.z - mark.z) * u; y = H * 4 * u * (1 - u) * C;
      yaw = mixA(face, outYaw, ez('inOut', u, reduced));
    } else { x = stance.x; z = stance.z; yaw = outYaw; }
    Object.assign(f, { x, y, z, yaw, pose: P, act: 'fleece', t, watching: o.victim });
    const v = victimMove(t, reduced);
    f.bodies.set(o.victim, v);
    // The sheep each side lean 6 degrees away until the snap; every other sheep hops once at 1,150.
    if (!reduced) {
      const ring = raid.sheep.filter((s) => !s.gone).map((s) => s.seat).sort((a, b) => env.ringOf(a) - env.ringOf(b));
      const i = ring.indexOf(o.victim);
      for (const [k, s] of ring.entries()) {
        if (s === o.victim) continue;
        const side = ring.length > 2 && (k === (i + 1) % ring.length ? 1 : k === (i - 1 + ring.length) % ring.length ? -1 : 0);
        if (side && t < 1250) f.bodies.set(s, { ...STILL, lean: (side * 6 * Math.PI) / 180 * (t < 1150 ? clamp01(t / 150) : 1 - ez('back', (t - 1150) / 100)) });
        else if (t >= 1150 && t < 1350) f.bodies.set(s, { ...STILL, up: Math.sin((Math.PI * (t - 1150)) / 200) });
      }
    }
    f.wool = woolAt(t, o.wool, vs, out, { x, y, z, yaw, pose: P }, v, reduced);
    const mid = { x: (x + puffAt.x) / 2, z: (z + puffAt.z) / 2 };
    f.pool = { x: mid.x, z: mid.z, r: t < 640 ? 34 + 6 * (t / 640) : 40, on: 1 };
    return f;
  }

  // ---- the way out: proud, a hop toward the doors, a trot round the circle and out, a look back at the doors
  const t = gone !== null && tf < 1500 ? 1500 + (now - gone) : (tf - 1500) * FLEECE_K;
  const exitFrom = stance;
  let P = clipPose('leave_with_wool', Math.min(t, 180));
  const toDoorA = Math.PI / 2;
  const fromA = Math.atan2(exitFrom.z - CZ, exitFrom.x - CX);
  const v = TROT_V, s = Math.max(0, (v * (t - 180)) / 1000);
  // Round the circle the short way to its point nearest the doors, then straight out.
  const dA = wrapA(toDoorA - fromA), arcLen = Math.abs(dA) * PROWL_R;
  const reach = Math.hypot(exitFrom.x - onCircle(fromA).x, exitFrom.z - onCircle(fromA).z);
  let x: number, z: number, yaw: number;
  if (t < 180) {
    x = exitFrom.x; z = exitFrom.z;
    yaw = mixA(outYaw, yawTo(exitFrom.x, exitFrom.z, onCircle(fromA + Math.sign(dA) * 0.3).x, onCircle(fromA + Math.sign(dA) * 0.3).z), ez('inOut', t / 180, reduced));
    f.y = reduced ? 0 : 1.5 * C * Math.sin((Math.PI * t) / 180);
  } else if (s < reach) {
    const c = onCircle(fromA), u = s / Math.max(1e-6, reach);
    x = exitFrom.x + (c.x - exitFrom.x) * u; z = exitFrom.z + (c.z - exitFrom.z) * u; yaw = yawTo(exitFrom.x, exitFrom.z, c.x, c.z);
    P = walkAt('trot', s);
  } else if (s < reach + arcLen) {
    const a = fromA + Math.sign(dA) * ((s - reach) / PROWL_R), q = onCircle(a);
    x = q.x; z = q.z; yaw = yawTo(0, 0, -Math.sin(a) * Math.sign(dA), Math.cos(a) * Math.sign(dA));
    P = walkAt('trot', s);
  } else {
    const k = s - reach - arcLen, q = onCircle(toDoorA);
    x = q.x; z = q.z + k; yaw = -Math.PI / 2;
    P = walkAt('trot', s);
    // A look back at the threshold, over 200 ms.
    const tThr = 180 + ((reach + arcLen + (BARN.maxZ - q.z)) / v) * 1000;
    if (t >= tThr && t < tThr + 600) { const u = Math.sin(Math.PI * clamp01((t - tThr) / 600)); addAngle(P, 'neck', 'yaw', 50 * u); addAngle(P, 'head', 'yaw', 30 * u); }
    if (z > BARN.maxZ + 0.8) {
      const outMs = ((z - BARN.maxZ - 0.8) / v) * 1000;
      f.opacity = 1 - clamp01(outMs / 250);
      f.eyeFade = 1 - clamp01((outMs - 250) / 300);
      if (f.eyeFade <= 0) return NONE;
    }
  }
  if (t >= 0) addAngle(P, 'jaw', 'pitch', 0);
  Object.assign(f, { x, z, yaw, pose: P, act: 'leave', t });
  const carried = headOf(P, x, f.y, z, yaw);
  f.wool = { puff: { x: carried[0], y: carried[1] - 1.5 * C, z: carried[2], grow: 1, squash: 0.8, inJaws: true, yaw }, strand: null, cubes: lyingTufts(t + 1500, o.wool, vs, out, puffAt, reduced) };
  f.pool = { x, z, r: 34 * (1 - clamp01((z - BARN.maxZ + 1) / 2)), on: 1 - clamp01((z - BARN.maxZ) / 1.5) };
  return f;
}

// ---- the wool (05, section 4)

function woolAt(t: number, wool: number, vs: { x: number; z: number }, out: { x: number; z: number },
  wolf: { x: number; y: number; z: number; yaw: number; pose: Pose }, v: BodyMove, reduced: boolean): Wool | null {
  if (t < 640) return null;
  const tall = wool >= 2 ? 3 : 2;
  const rump = { x: vs.x + out.x * (PUFF.x + v.out) * C, z: vs.z + out.z * (PUFF.x + v.out) * C };
  const grow = ez('back', clamp01((t - 640) / 100), reduced);
  const jaws = point(solve(wolf.pose).world, 'head', BITE_POINT);
  const f = fwd(wolf.yaw), r = { x: Math.sin(wolf.yaw), z: Math.cos(wolf.yaw) };
  const J: [number, number, number] = [wolf.x + (jaws[0] * f.x + jaws[2] * r.x) * C, wolf.y + jaws[1] * C, wolf.z + (jaws[0] * f.z + jaws[2] * r.z) * C];
  const sheepTop = (PUFF.y - 1.6 + v.up) * C * v.sy;
  const puffY = (PUFF.y + v.up) * C * v.sy - (tall - 2) * 0.5 * C;
  const inJaws = t >= 900;
  const res: Wool = {
    puff: inJaws ? { x: J[0], y: J[1], z: J[2], grow: 1, squash: 0.8, inJaws: true, yaw: wolf.yaw } : { x: rump.x, y: puffY, z: rump.z, grow, squash: t >= 820 ? 0.6 : 1, inJaws: false, yaw: wolf.yaw },
    strand: t >= 900 && t < 1150 ? { from: [rump.x, sheepTop, rump.z], to: J } : null,
    cubes: [],
  };
  // Four cubes jump from under the jaws at the chomp.
  if (t >= 820 && t < 1020 && !reduced) for (const [vx, vy, vz] of CHOMP_V) {
    const s = (t - 820) / 1000, y = puffY + (vy * s - 0.5 * G * s * s) * C;
    res.cubes.push({ x: rump.x + (vx * f.x + vz * r.x) * s * C, y: Math.max(0.5 * C, y), z: rump.z + (vx * f.z + vz * r.z) * s * C, size: 1, big: false });
  }
  res.cubes.push(...lyingTufts(t, wool, vs, out, { x: (rump.x + J[0]) / 2, z: (rump.z + J[2]) / 2, y: (sheepTop + J[1]) / 2 } as { x: number; z: number }, reduced));
  return res;
}

/** The tufts from the snap at 1,150 ms: 14 (22 for two wool), fixed speeds, falling to the floor, gone by 1,900. */
function lyingTufts(t: number, wool: number, vs: { x: number; z: number }, out: { x: number; z: number }, from: { x: number; z: number; y?: number }, reduced: boolean) {
  const cubes: Wool['cubes'] = [];
  if (t < 1150 || t > 1900) return cubes;
  const s = (t - 1150) / 1000;
  const shrink = t < 1650 ? 1 : 1 - clamp01((t - 1650) / 250);
  const list = TUFT_V.map((v, i) => ({ v, i }));
  if (wool >= 2) list.push(...TUFT_V.slice(0, 8).map((v, i) => ({ v: [v[2], v[1], v[0]] as unknown as typeof v, i })));
  // x of a tuft's speed is toward the sheep's head: the sheep faces outward then, so its head is along `out`.
  const side = { x: -out.z, z: out.x };
  const y0 = from.y ?? 16 * C;
  for (const { v, i } of list) {
    const big = i % 4 === 0;
    const k = reduced ? 1.2 : s;
    let y = y0 + (v[1] * k - 0.5 * G * k * k) * C;
    if (reduced) y = 0;
    cubes.push({
      x: from.x + (v[0] * out.x + v[2] * side.x) * Math.min(k, 0.9) * C, y: Math.max((big ? 1 : 0.5) * C, y),
      z: from.z + (v[0] * out.z + v[2] * side.z) * Math.min(k, 0.9) * C, size: (big ? 2 : 1) * shrink, big,
    });
  }
  void vs;
  return cubes;
}

// ---- the shots (04, sections 1 and 2; 05, section 5)

export interface ShotEnv extends LookEnv { aspect?: number; phone?: boolean }

/** How far from `from` along the flat direction (dx, dz) the barn's walls allow a camera (m). */
function room(from: { x: number; z: number }, dx: number, dz: number): number {
  const lim = (p: number, d: number, lo: number, hi: number) => (d > 1e-6 ? (hi - p) / d : d < -1e-6 ? (lo - p) / d : Infinity);
  return Math.min(lim(from.x, dx, BARN.minX + 0.4, BARN.maxX - 0.4), lim(from.z, dz, BARN.minZ + 0.4, BARN.maxZ - 0.4));
}

/**
 * The raid's shots in the new look, or null for the table's own. The warning: "the door", low inside the barn looking
 * out through the doors at the howl mark (over a sheep's head if one stands on that line). The race, the result and the
 * choice: the table's own (a phone's own raid shot, as today). The fleece: "the chase", side on to the wolf's spring,
 * 20 degrees up, from the side from which both animals face right; the other side, or nearer with a wider lens, if a
 * wall is in the way. From 1,500 ms: the game's own.
 */
export function lookShot(raid: RaidState | null, now: number, env: ShotEnv): (Shot & { key: string }) | null {
  if (!raid || now < raid.startedAt) return null;
  const aspect = env.aspect ?? 1.6, tall = aspect < 1, crop = 1.275;
  if (now < raid.raceStartsAt - 120) {
    // The howl fills about 39% of the picture's height (a phone: 32%): the camera stands as far back along its line
    // as that needs, off the doors' middle so the back seat's sheep is not on the line (or over its head if one is).
    const fov = tall ? 66 : 62, share = tall ? 0.32 : 0.39;
    const subject = [HOWL_MARK.x - 0.5, 1.2, HOWL_MARK.z] as const;
    const D = ((32 * C) / share) * crop / (2 * Math.tan((fov * Math.PI) / 360));
    const dir = { x: 2.6, z: -5.0 }, dl = Math.hypot(dir.x, dir.z);
    const from = { x: subject[0] + (dir.x / dl) * D, z: subject[2] + (dir.z / dl) * D };
    const lx = subject[0] - from.x, lz = subject[2] - from.z, len = Math.hypot(lx, lz);
    let clear = Infinity;
    for (let i = 0; i < env.n; i++) {
      const p = seatPosition(i, env.n), k = clamp01(((p.x - from.x) * lx + (p.z - from.z) * lz) / (len * len));
      clear = Math.min(clear, Math.hypot(p.x - from.x - lx * k, p.z - from.z - lz * k));
    }
    const eye = [from.x, clear < 1.0 ? 2.3 : 12 * C, from.z] as const;
    return { key: 'look-door', position: [...eye], target: aim(eye, subject, fov, aspect, 0.5, tall ? 0.56 : 0.52), fov };
  }
  const o = raid.outcome;
  if (raid.phase !== 'steal' || !o || o.victim === null) {
    // The race, the result and the choice: the table's wide shot, so the whole prowl circle is in the picture (a phone
    // keeps its own raid shot, which lifts the ring clear of the board).
    if (env.phone) return raid.phase === 'done' ? null : phoneRaceShot(aspect);
    if (raid.phase === 'done') return null;
    const home = homeShot(false);
    return { key: 'look-table', ...home };
  }
  const tf = (now - stealStart(raid, env.stealAt)) / FLEECE_K;
  if (tf > 1500) return null;
  const f = lookFrame(raid, Math.min(now, stealStart(raid, env.stealAt) + 820 * FLEECE_K), env);
  const vs = seatXZ(env, o.victim), outA = Math.atan2(vs.z - CZ, vs.x - CX), out = { x: Math.cos(outA), z: Math.sin(outA) };
  // The action's middle at the bite: between the wolf's root and the sheep; before the spring, the wolf at its mark.
  const mark = raceEnd(raid, env);
  const late = env.reduced ? tf >= 300 : tf >= 300;
  const mid = late ? { x: (f.x + vs.x) / 2, z: (f.z + vs.z) / 2 } : { x: mark.x, z: mark.z };
  const width = (late ? 78 : 96) * C * (tall ? 0.8 : 1);
  const lookY = 13 * C;
  let best: { d: number; dir: { x: number; z: number }; D: number } | null = null;
  for (const side of [1, -1]) {
    const dir = { x: out.z * side, z: -out.x * side };
    const need = (width * crop) / (2 * Math.tan((40 * Math.PI) / 360) * aspect) / Math.cos((20 * Math.PI) / 180);
    const D = Math.min(need, room(mid, -dir.x, -dir.z) / Math.cos((20 * Math.PI) / 180));
    if (!best || D >= need - 1e-6 && best.D < need - 1e-6 || D > best.D) best = { d: side, dir, D };
    if (D >= need - 1e-6) break;
  }
  const { dir, D } = best!;
  const flat = D * Math.cos((20 * Math.PI) / 180);
  const eye = [mid.x - dir.x * flat, lookY + D * Math.sin((20 * Math.PI) / 180), mid.z - dir.z * flat] as const;
  const fov = Math.min(70, (2 * Math.atan((width * crop) / (2 * D * aspect)) * 180) / Math.PI);
  return { key: `look-chase/${o.victim}/${late ? 1 : 0}`, position: [...eye], target: aim(eye, [mid.x, lookY, mid.z], fov, aspect, 0.5, tall ? 0.42 : 0.47), fov };
}
