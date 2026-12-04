import { BONES } from './wolf.gen';
import type { Angles, FootData, PoseData } from './wolf.gen';

/**
 * The new raid wolf's rig (docs/raid/look/02, section 4; 03, section 2), as plain numbers: a pose goes in, every
 * bone's matrix comes out. It is the pack's own `tools/rig.py`, line for line, so the game's wolf stands exactly as the
 * pack's pictures were drawn. Nothing here draws or holds state.
 *
 * Space is the wolf's own, in cells: x forward (the nose at +x), y up (the ground at 0), z to the wolf's right. A bone
 * turns about its pivot by R = Ry(yaw) . Rz(pitch) . Rx(roll), degrees. Matrices are 4 x 4, row-major.
 */
export type M4 = Float64Array;
export type V3 = [number, number, number];

const DEG = Math.PI / 180;
export const I4 = (): M4 => { const m = new Float64Array(16); m[0] = m[5] = m[10] = m[15] = 1; return m; };
export function mul(a: M4, b: M4): M4 {
  const o = new Float64Array(16);
  for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) {
    let s = 0;
    for (let k = 0; k < 4; k++) s += a[r * 4 + k] * b[k * 4 + c];
    o[r * 4 + c] = s;
  }
  return o;
}
export const translate = (x: number, y: number, z: number): M4 => { const m = I4(); m[3] = x; m[7] = y; m[11] = z; return m; };
/** R = Ry(yaw) . Rz(pitch) . Rx(roll), degrees, as a 4 x 4. */
export function rot(yaw = 0, pitch = 0, roll = 0): M4 {
  const y = yaw * DEG, p = pitch * DEG, r = roll * DEG;
  const cy = Math.cos(y), sy = Math.sin(y), cp = Math.cos(p), sp = Math.sin(p), cr = Math.cos(r), sr = Math.sin(r);
  // Ry . Rz
  const a = [cy * cp, -cy * sp, sy, sp, cp, 0, -sy * cp, sy * sp, cy];
  // (Ry . Rz) . Rx
  const m = I4();
  m[0] = a[0]; m[1] = a[1] * cr + a[2] * sr; m[2] = -a[1] * sr + a[2] * cr;
  m[4] = a[3]; m[5] = a[4] * cr + a[5] * sr; m[6] = -a[4] * sr + a[5] * cr;
  m[8] = a[6]; m[9] = a[7] * cr + a[8] * sr; m[10] = -a[7] * sr + a[8] * cr;
  return m;
}
/** A turn `R` about the point `p`. */
export const about = (p: readonly number[], R: M4): M4 => mul(mul(translate(p[0], p[1], p[2]), R), translate(-p[0], -p[1], -p[2]));
/** The inverse of a rigid transform (a turn and a shift). */
export function rigidInverse(m: M4): M4 {
  const o = I4();
  for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) o[r * 4 + c] = m[c * 4 + r];
  for (let r = 0; r < 3; r++) o[r * 4 + 3] = -(o[r * 4] * m[3] + o[r * 4 + 1] * m[7] + o[r * 4 + 2] * m[11]);
  return o;
}
export const apply = (m: M4, p: readonly number[]): V3 => [
  m[0] * p[0] + m[1] * p[1] + m[2] * p[2] + m[3],
  m[4] * p[0] + m[5] * p[1] + m[6] * p[2] + m[7],
  m[8] * p[0] + m[9] * p[1] + m[10] * p[2] + m[11],
];
const rotOnly = (m: M4): M4 => { const o = I4(); for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) o[r * 4 + c] = m[r * 4 + c]; return o; };

export const PIVOT: Readonly<Record<string, readonly [number, number, number]>> = Object.fromEntries(BONES.map((b) => [b.name, b.pivot]));
export const PARENT: Readonly<Record<string, string | null>> = Object.fromEntries(BONES.map((b) => [b.name, b.parent]));
export const ORDER: readonly string[] = BONES.map((b) => b.name);
/** The bones a pose turns by angles (the legs are solved). */
export const TRUNK = ['hips', 'chest', 'neck', 'head', 'jaw', 'earR', 'earL', 'tail1', 'tail2'] as const;
export type LegName = 'frontR' | 'frontL' | 'hindR' | 'hindL';
/** Each leg's three bones, and which way its middle joint points: +1 forward (an elbow), -1 back (a hock). */
export const LEGS: Readonly<Record<LegName, readonly [string, string, string, 1 | -1]>> = {
  frontR: ['frontUpR', 'frontLowR', 'frontPawR', 1],
  frontL: ['frontUpL', 'frontLowL', 'frontPawL', 1],
  hindR: ['hindUpR', 'hindLowR', 'hindPawR', -1],
  hindL: ['hindUpL', 'hindLowL', 'hindPawL', -1],
};
export const LEG_NAMES = Object.keys(LEGS) as LegName[];
/** The paw's pivot is this far above its sole (cells). */
export const PAW_PIVOT_HEIGHT = 2;
/** Between the jaw tips, in the head's rest space (cells): what closes on the wool. */
export const BITE_POINT: V3 = [24.5, 18, 0];

/** A pose as the rig reads it: the pack's PoseData, with numbers only. */
export interface Pose {
  root?: { pos?: readonly [number, number, number]; yaw?: number; pitch?: number; roll?: number };
  body?: { dx?: number; dy?: number; dz?: number };
  feet?: Partial<Record<LegName, FootData>>;
  eyes?: string;
  /** A walk: a planted paw keeps its side place under the hips' sway (the leg rolls at the hip). */
  keepSide?: boolean;
  [bone: string]: unknown;
}
const anglesOf = (pose: Pose, bone: string): Angles => (pose[bone] as Angles | undefined) ?? {};
const R_of = (a: Angles) => rot(a.yaw ?? 0, a.pitch ?? 0, a.roll ?? 0);

/** Every bone's world matrix from its local one, parents first. */
export function matrices(local: Readonly<Record<string, M4>>): Record<string, M4> {
  const W: Record<string, M4> = {};
  for (const name of ORDER) {
    const L = local[name] ?? I4(), parent = PARENT[name];
    W[name] = parent === null ? L : mul(W[parent], L);
  }
  return W;
}

export interface LegReport { upper: number; lower: number; paw: number; planted: boolean; stretch: number; outOfReach: boolean }
export interface Solved { local: Record<string, M4>; world: Record<string, M4>; legs: Record<LegName, LegReport> }

/** A pose's bones: the trunk by its angles, each leg solved to its paw's place (or set by its angles in the air). */
export function solve(pose: Pose): Solved {
  const local: Record<string, M4> = {};
  const root = pose.root ?? {}, pos = root.pos ?? [0, 0, 0];
  local.root = mul(translate(pos[0], pos[1], pos[2]), rot(root.yaw ?? 0, root.pitch ?? 0, root.roll ?? 0));
  for (const b of TRUNK) local[b] = about(PIVOT[b], R_of(anglesOf(pose, b)));
  const body = pose.body ?? {};
  local.hips = mul(translate(body.dx ?? 0, body.dy ?? 0, body.dz ?? 0), local.hips);
  const legs = {} as Record<LegName, LegReport>;
  for (const leg of LEG_NAMES) {
    const [up, low, paw, bend] = LEGS[leg];
    const f = pose.feet?.[leg] ?? {};
    if (f.angles) {
      const [aUp, aLow, aPaw] = f.angles;
      local[up] = about(PIVOT[up], rot(0, aUp, 0));
      local[low] = about(PIVOT[low], rot(0, aLow, 0));
      local[paw] = about(PIVOT[paw], rot(0, aPaw, 0));
      legs[leg] = { upper: aUp, lower: aLow, paw: aPaw, planted: false, stretch: 0, outOfReach: false };
      continue;
    }
    const Wp = matrices(local)[PARENT[up]!];
    const H = PIVOT[up], K0 = PIVOT[low], A0 = PIVOT[paw];
    const at = f.at ?? [A0[0], A0[2]];
    const lift = f.lift ?? 0;
    const target = apply(local.root, [at[0], PAW_PIVOT_HEIGHT + lift, at[1]]);
    const t = apply(rigidInverse(Wp), target);
    // The leg swings in its own plane; a paw asked to one side of that plane (the hips' sway turns the plane, while a
    // planted paw stays put on the floor) is reached by rolling the whole leg about the hip, so the paw does not slide.
    // Only a walk asks for it (`keepSide`): the pack's still poses are solved in the plane, exactly as it drew them.
    const zr = A0[2] - H[2], yt = t[1] - H[1], zt = t[2] - H[2];
    const side = !!pose.keepSide && Math.abs(zt - zr) > 1e-9;
    const dy = side ? -Math.sqrt(Math.max(0, yt * yt + zt * zt - zr * zr)) : yt;
    const roll = side ? Math.atan2(zt, yt) - Math.atan2(zr, dy) : 0;
    const dx = t[0] - H[0];
    const L1 = Math.hypot(K0[0] - H[0], K0[1] - H[1]), L2 = Math.hypot(A0[0] - K0[0], A0[1] - K0[1]);
    const dist = Math.hypot(dx, dy);
    const reach = Math.min(Math.max(dist, Math.abs(L1 - L2) + 1e-3), L1 + L2 - 1e-3);
    const phi = Math.atan2(dy, dx);
    const alpha = Math.acos(Math.max(-1, Math.min(1, (L1 * L1 + reach * reach - L2 * L2) / (2 * L1 * reach))));
    const cands = [1, -1].map((s) => [H[0] + L1 * Math.cos(phi + s * alpha), H[1] + L1 * Math.sin(phi + s * alpha)] as const);
    const bendNow = f.knee === 'forward' ? 1 : f.knee === 'back' ? -1 : bend;
    const k = bendNow > 0 ? (cands[0][0] >= cands[1][0] ? cands[0] : cands[1]) : (cands[0][0] <= cands[1][0] ? cands[0] : cands[1]);
    let aUp = (Math.atan2(k[1] - H[1], k[0] - H[0]) - Math.atan2(K0[1] - H[1], K0[0] - H[0])) / DEG;
    const n = Math.max(dist, 1e-6), end = [H[0] + (dx / n) * reach, H[1] + (dy / n) * reach];
    const aLowWorld = (Math.atan2(end[1] - k[1], end[0] - k[0]) - Math.atan2(A0[1] - K0[1], A0[0] - K0[0])) / DEG;
    let aLow = aLowWorld - aUp;
    const wrap = (a: number) => ((((a + 180) % 360) + 360) % 360) - 180;
    aUp = wrap(aUp); aLow = wrap(aLow);
    local[up] = about(H, roll ? mul(rot(0, 0, roll / DEG), rot(0, aUp, 0)) : rot(0, aUp, 0));
    local[low] = about(K0, rot(0, aLow, 0));
    // The paw: flat to the ground while planted (whatever the leg above does), else tipped by its toe in the world.
    const W = matrices({ ...local, [paw]: I4() });
    const want = mul(rotOnly(local.root), rot(0, f.toe ?? 0, 0));
    const Rpaw = mul(rigidInverse(rotOnly(W[low])), want);
    local[paw] = about(A0, Rpaw);
    legs[leg] = {
      upper: aUp, lower: aLow, paw: Math.atan2(Rpaw[4], Rpaw[0]) / DEG, planted: lift === 0,
      stretch: dist / (L1 + L2), outOfReach: dist > L1 + L2 - 1e-3,
    };
  }
  return { local, world: matrices(local), legs };
}

/** Which of the eye and mouth parts a pose shows (02, section 5): never an eye and its lid on the same half. */
export function hiddenParts(pose: Pose): Set<string> {
  const eyes = pose.eyes ?? 'open';
  const hide = new Set<string>(eyes === 'open' ? ['lidsTop', 'lidsBottom'] : eyes === 'squint' ? ['eyesTop', 'lidsBottom'] : ['eyesTop', 'eyesBottom']);
  if (Math.abs(anglesOf(pose, 'jaw').pitch ?? 0) < 2) hide.add('mouthInside');
  return hide;
}

/** A point given in one bone's rest space, where the pose puts it. */
export const point = (world: Readonly<Record<string, M4>>, bone: string, p: readonly number[]): V3 => apply(world[bone], p);

/** The pack's poses as the rig reads them (leg angles in the air included). */
export const asPose = (p: PoseData): Pose => p as Pose;
