import type { LegName, Pose } from './rig';
import { LEG_NAMES, TRUNK, solve } from './rig';
import { POSES, REST_PAWS, WALKS } from './wolf.gen';
import type { Angles, FootData, PoseData } from './wolf.gen';

/**
 * How the new wolf moves between poses (docs/raid/look/03): the eases, the blend of two poses, the walks and the signs
 * of life. The pack's own `tools/blend.py` and `tools/gait.py`, line for line. Pure: a time goes in, a pose comes out.
 */
export const EASE = {
  linear: (u: number) => u,
  in: (u: number) => u * u * u,
  out: (u: number) => 1 - (1 - u) ** 3,
  inOut: (u: number) => (u < 0.5 ? 4 * u ** 3 : 1 - (-2 * u + 2) ** 3 / 2),
  /** Slow at first, then all at once: a bite, a landing. */
  snap: (u: number) => u ** 5,
  /** Overshoots by a tenth, then settles. */
  back: (u: number) => 1 + 2.70158 * (u - 1) ** 3 + 1.70158 * (u - 1) ** 2,
  hold: (u: number) => (u < 1 ? 0 : 1),
} as const;
export type EaseName = keyof typeof EASE;
export const ease = (name: string | undefined, u: number) => (EASE[(name ?? 'linear') as EaseName] ?? EASE.linear)(Math.max(0, Math.min(1, u)));

const lerp = (a: number, b: number, u: number) => a + (b - a) * u;
const clone = (p: Pose): Pose => JSON.parse(JSON.stringify(p));
/** A named pose of the pack, as a fresh copy. */
export const pose = (name: string): Pose => clone(POSES[name] as Pose);

/** Two poses mixed by `u` (03, section 2): angles, the body and paw places in a line; eyes switch half way. */
export function blend(A: Pose, B: Pose, u: number): Pose {
  const P: Pose = {};
  for (const b of TRUNK) {
    const a = (A[b] as Angles) ?? {}, c = (B[b] as Angles) ?? {};
    P[b] = { yaw: lerp(a.yaw ?? 0, c.yaw ?? 0, u), pitch: lerp(a.pitch ?? 0, c.pitch ?? 0, u), roll: lerp(a.roll ?? 0, c.roll ?? 0, u) };
  }
  const ba = A.body ?? {}, bc = B.body ?? {};
  P.body = { dx: lerp(ba.dx ?? 0, bc.dx ?? 0, u), dy: lerp(ba.dy ?? 0, bc.dy ?? 0, u), dz: lerp(ba.dz ?? 0, bc.dz ?? 0, u) };
  const ra = A.root ?? {}, rc = B.root ?? {}, pa = ra.pos ?? [0, 0, 0], pc = rc.pos ?? [0, 0, 0];
  P.root = { pos: [lerp(pa[0], pc[0], u), lerp(pa[1], pc[1], u), lerp(pa[2], pc[2], u)], yaw: lerp(ra.yaw ?? 0, rc.yaw ?? 0, u) };
  const feet: Partial<Record<LegName, FootData>> = {};
  for (const leg of LEG_NAMES) {
    const fa = A.feet?.[leg] ?? {}, fc = B.feet?.[leg] ?? {};
    if (fa.angles && fc.angles) feet[leg] = { angles: [0, 1, 2].map((i) => lerp(fa.angles![i], fc.angles![i], u)) as unknown as [number, number, number] };
    else if (fa.angles || fc.angles) feet[leg] = { ...(u < 0.5 ? fa : fc) };
    else {
      const d: { at?: [number, number]; lift: number; toe: number; knee?: string } = { lift: lerp(fa.lift ?? 0, fc.lift ?? 0, u), toe: lerp(fa.toe ?? 0, fc.toe ?? 0, u) };
      if (fa.at && fc.at) d.at = [lerp(fa.at[0], fc.at[0], u), lerp(fa.at[1], fc.at[1], u)];
      else if (fa.at || fc.at) d.at = [...(fa.at ?? fc.at)!] as [number, number];
      const knee = (u < 0.5 ? fa : fc).knee;
      if (knee) d.knee = knee;
      feet[leg] = d;
    }
  }
  P.feet = feet;
  P.eyes = (u < 0.5 ? A : B).eyes ?? 'open';
  if (A.keepSide && B.keepSide) P.keepSide = true;
  return P;
}

/** The three angles a leg has in a pose: as given in the air, as solved when planted. */
const legCache = new Map<string, Record<LegName, [number, number, number]>>();
export function legAngles(name: string, leg: LegName): [number, number, number] {
  const f = (POSES[name] as PoseData).feet?.[leg];
  if (f?.angles) return [...f.angles] as [number, number, number];
  let all = legCache.get(name);
  if (!all) {
    const { legs } = solve(pose(name));
    all = Object.fromEntries(LEG_NAMES.map((l) => [l, [legs[l].upper, legs[l].lower, legs[l].paw]])) as Record<LegName, [number, number, number]>;
    legCache.set(name, all);
  }
  return [...all[leg]] as [number, number, number];
}
/**
 * Two named poses mixed, and a leg that leaves the floor or comes back to it mixes its three angles rather than moving
 * its target through the air (03, section 2).
 */
export function blendNamed(a: string, b: string, u: number): Pose {
  const P = blend(pose(a), pose(b), u);
  if (u > 0 && u < 1) for (const leg of LEG_NAMES) {
    const fa = (POSES[a] as PoseData).feet?.[leg], fb = (POSES[b] as PoseData).feet?.[leg];
    if (!!fa?.angles !== !!fb?.angles) {
      const A = legAngles(a, leg), B = legAngles(b, leg);
      P.feet![leg] = { angles: [0, 1, 2].map((i) => lerp(A[i], B[i], u)) as unknown as [number, number, number] };
    }
  }
  return P;
}

/** Adds angles and a body shift on top of a pose (a clip's `add`, a sign of life). */
export function addTo(P: Pose, add: Readonly<Record<string, Angles & { dx?: number; dy?: number; dz?: number }>> | undefined, k = 1): Pose {
  if (!add) return P;
  for (const [bone, a] of Object.entries(add)) {
    if (bone === 'body') {
      const b = (P.body ??= {});
      b.dx = (b.dx ?? 0) + (a.dx ?? 0) * k; b.dy = (b.dy ?? 0) + (a.dy ?? 0) * k; b.dz = (b.dz ?? 0) + (a.dz ?? 0) * k;
      continue;
    }
    const cur = ((P[bone] as Angles) ?? {});
    P[bone] = { yaw: (cur.yaw ?? 0) + (a.yaw ?? 0) * k, pitch: (cur.pitch ?? 0) + (a.pitch ?? 0) * k, roll: (cur.roll ?? 0) + (a.roll ?? 0) * k };
  }
  return P;
}
export const addAngle = (P: Pose, bone: string, key: 'yaw' | 'pitch' | 'roll', v: number) => {
  const cur = ((P[bone] as Angles) ?? {});
  P[bone] = { ...cur, [key]: (cur[key] ?? 0) + v };
};

// ---- the walks (03, section 4)

const FRONT = REST_PAWS.frontR, HIND = REST_PAWS.hindR;
export type WalkName = 'prowl' | 'trot' | 'slink';
/** The one speed at which a walk's paws do not slide, in cells a second. */
export const walkSpeed = (name: WalkName) => { const g = WALKS[name]; return g.stride / (g.duty * g.period); };
/**
 * A walk at `phase` (0 to 1 of a cycle): the walk's base pose with four paws taking turns. A planted paw is carried back
 * under the body at exactly the stride's speed, so a wolf moved forward at `walkSpeed` keeps it still on the floor.
 */
export function walkPose(name: WalkName, phase: number): Pose {
  const g = WALKS[name];
  const P = pose(g.base);
  const S = g.stride, duty = g.duty;
  const feet: Partial<Record<LegName, FootData>> = {};
  for (const [leg, [x0, z0], side] of [['frontR', FRONT, 1], ['frontL', FRONT, -1], ['hindR', HIND, 1], ['hindL', HIND, -1]] as const) {
    const p = (((phase + g.offsets[leg]) % 1) + 1) % 1;
    let dx: number, lift = 0, toe = 0;
    if (p < duty) dx = S / 2 - S * (p / duty);
    else {
      const u = (p - duty) / (1 - duty);
      dx = -S / 2 + S * EASE.inOut(u);
      lift = g.lift * Math.sin(Math.PI * u);
      toe = -14 * Math.sin(2 * Math.PI * u) * Math.min(1, lift / 1.2);
    }
    feet[leg] = { at: [x0 + dx, side * Math.abs(z0)], lift, toe };
  }
  P.feet = feet;
  P.keepSide = true;
  const two = 2 * Math.PI * phase;
  const body = (P.body ??= {});
  body.dy = (body.dy ?? 0) + g.bob * Math.cos(2 * two);
  addAngle(P, 'hips', 'yaw', g.sway * Math.sin(two));
  addAngle(P, 'chest', 'yaw', -g.sway * Math.sin(two));
  addAngle(P, 'chest', 'pitch', 1.5 * Math.sin(2 * two));
  addAngle(P, 'tail1', 'yaw', g.tail * Math.sin(2 * Math.PI * phase));
  addAngle(P, 'tail2', 'yaw', g.tail * Math.sin(2 * Math.PI * (phase - 0.25)));
  return P;
}

// ---- signs of life (03, section 5), all fixed, none random

/** Breath: chest pitch +/-0.8 and body dy +/-0.15, one breath every 2,600 ms. */
export function breathe(P: Pose, ms: number, k = 1) {
  const s = Math.sin((2 * Math.PI * ms) / 2600) * k;
  addAngle(P, 'chest', 'pitch', 0.8 * s);
  const b = (P.body ??= {}); b.dy = (b.dy ?? 0) + 0.15 * s;
}
/** Blinks: the eyes closed for 110 ms at 2,800 and 6,900 ms of every 7,000, while open or squinting. */
export function blink(P: Pose, ms: number) {
  const m = ((ms % 7000) + 7000) % 7000;
  if ((P.eyes ?? 'open') !== 'closed' && ((m >= 2800 && m < 2910) || (m >= 6900 && m < 7010))) P.eyes = 'closed';
}
/** The ears flick in turn: the right at 1,700 ms of every 7,000, the left at 5,300, pitch -16 for 90 ms. */
export function earFlicks(P: Pose, ms: number) {
  const m = ((ms % 7000) + 7000) % 7000;
  if (m >= 1700 && m < 1790) addAngle(P, 'earR', 'pitch', -16 * Math.sin((Math.PI * (m - 1700)) / 90));
  if (m >= 5300 && m < 5390) addAngle(P, 'earL', 'pitch', -16 * Math.sin((Math.PI * (m - 5300)) / 90));
}
/** One ear flicked at `since` ms ago (toward a sheep whose word was taken). */
export function earFlick(P: Pose, ear: 'earR' | 'earL', since: number) {
  if (since >= 0 && since < 90) addAngle(P, ear, 'pitch', -16 * Math.sin((Math.PI * since) / 90));
}
/** The look: the head turns to a bearing (degrees, plus to the wolf's left) and a lift, within its limits. */
export function lookAt(P: Pose, yaw: number, pitch = 0) {
  const neck = Math.max(-40, Math.min(40, yaw * 0.55)), head = Math.max(-35, Math.min(35, yaw - neck));
  addAngle(P, 'neck', 'yaw', neck);
  addAngle(P, 'head', 'yaw', head);
  addAngle(P, 'head', 'pitch', Math.max(-20, Math.min(20, pitch)));
}
