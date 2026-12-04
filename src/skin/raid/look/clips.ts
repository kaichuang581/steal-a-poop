import type { LegName, Pose } from './rig';
import { LEG_NAMES, solve } from './rig';
import { CLIPS, WALKS } from './wolf.gen';
import type { ClipKey } from './wolf.gen';
import { addAngle, addTo, blend, ease, pose, walkPose } from './motion';
import type { WalkName } from './motion';

/**
 * The pack's clips (docs/raid/look/data/clips.json), played: a clip's name and a time in, a pose out. Pure. Only the
 * keys with a time in ms are played here; keys that wait on a place ("then", "at the threshold") belong to the staged
 * raid (act), which joins clips together and moves the wolf about. The clip's own adds (the fleece's wiggle, arc, shake,
 * chews and wag) and its signs of life written in its notes (the lip lick in `wait`, the belly rumble in `hungry`) are
 * here, from the clip's text.
 */
const timed = (name: string): (ClipKey & { at: number })[] =>
  CLIPS[name].keys.filter((k): k is ClipKey & { at: number } => typeof k.at === 'number');

/** The pose one key asks for, at the clip's time `ms` (a walk keeps walking from its key's start). */
function keyPose(k: ClipKey & { at: number }, ms: number): Pose {
  let P: Pose;
  if (k.walk) {
    const g = WALKS[k.walk];
    P = walkPose(k.walk as WalkName, (((ms - k.at) / 1000 / g.period) % 1 + 1) % 1);
  } else P = pose(k.pose ?? 'stand');
  return addTo(P, k.add);
}

/** Two poses mixed, a leg that leaves or meets the floor mixing its three angles (03, section 2). */
export function mix(A: Pose, B: Pose, u: number): Pose {
  const P = blend(A, B, u);
  if (u <= 0 || u >= 1) return P;
  type Legs = ReturnType<typeof solve>['legs'];
  let la: Legs | null = null, lb: Legs | null = null;
  for (const leg of LEG_NAMES as LegName[]) {
    const fa = A.feet?.[leg], fb = B.feet?.[leg];
    if (!!fa?.angles === !!fb?.angles) continue;
    la ??= solve(A).legs; lb ??= solve(B).legs;
    const a = la[leg], b = (lb as Legs)[leg];
    P.feet![leg] = { angles: [a.upper + (b.upper - a.upper) * u, a.lower + (b.lower - a.lower) * u, a.paw + (b.paw - a.paw) * u] };
  }
  return P;
}

/** The clip's length in ms (a looping clip with no length: one cycle of its first walk, or 2,400). */
export function clipLength(name: string): number {
  const c = CLIPS[name];
  if (c.length_ms) return c.length_ms;
  const keys = timed(name);
  const last = keys[keys.length - 1]?.at ?? 0;
  const w = keys.find((k) => k.walk);
  return Math.max(last, w ? WALKS[w.walk!].period * 1000 : 2400);
}

/** The clip's pose at `ms` (held at its last key past the end; a looping clip wraps). */
export function clipPose(name: string, ms: number): Pose {
  const c = CLIPS[name];
  const len = clipLength(name);
  const t = c.loop ? ((ms % len) + len) % len : Math.max(0, Math.min(ms, c.length_ms ?? Infinity));
  const keys = timed(name);
  let i = 0;
  while (i + 1 < keys.length && keys[i + 1].at <= t) i++;
  const a = keys[i], b = keys[i + 1];
  let P: Pose;
  if (!b) P = keyPose(a, t);
  else {
    const u = (t - a.at) / Math.max(1, b.at - a.at);
    P = mix(keyPose(a, t), keyPose(b, t), ease(b.ease, u));
  }
  return extras(name, P, t);
}

/** What a clip's text asks on top of its keys. */
function extras(name: string, P: Pose, t: number): Pose {
  const span = (from: number, to: number) => (t >= from && t < to ? (t - from) / (to - from) : -1);
  if (name === 'fleece') {
    if (t >= 140 && t < 300) addAngle(P, 'hips', 'yaw', 7 * Math.sin(2 * Math.PI * 12.5 * ((t - 140) / 1000)));
    const arc = span(300, 640);
    if (arc >= 0) addAngle(P, 'hips', 'pitch', 10 * (1 - 2 * arc));
    const shake = span(900, 1150);
    if (shake >= 0) addAngle(P, 'head', 'roll', 12 * Math.sin(3 * Math.PI * shake));
    for (const from of [1220, 1340]) {
      const c = span(from, from + 120);
      if (c >= 0) { const cur = (P.jaw as { pitch?: number } | undefined)?.pitch ?? 0; addAngle(P, 'jaw', 'pitch', -10 - 8 * Math.sin(Math.PI * c) - cur); }
    }
    if (t >= 1150 && t <= 1500) addAngle(P, 'tail1', 'yaw', 20 * Math.sin(2 * Math.PI * 5 * ((t - 1150) / 1000)));
  }
  if (name === 'wait') {
    const lick = span(1200, 1320);
    if (lick >= 0) addAngle(P, 'jaw', 'pitch', -12 * Math.sin(Math.PI * lick));
  }
  if (name === 'hungry' && t >= 200 && t < 500) {
    const b = (P.body ??= {}); b.dy = (b.dy ?? 0) + 0.4 * Math.sin(2 * Math.PI * 14 * ((t - 200) / 1000));
  }
  if (name === 'arrive' && t >= 1500) P.eyes = P.eyes === 'closed' ? 'squint' : P.eyes;
  return P;
}
