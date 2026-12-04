import { STEAL_MS } from '../../../engine/raid/raidConfig';
import type { RaidState } from '../../../engine/raid/types';
import { FRAMING, SEAT_RING, homeShot } from '../../scene/layout';
import type { Shot } from '../../scene/layout';

/**
 * What the raid's look shares with the table, kept from the R7 wolf when it was taken out (W7): when this screen saw
 * the fleece begin, the barn's night, how a shot aims past its subject, and a phone's shot of the race.
 */
const clamp01 = (t: number) => Math.max(0, Math.min(1, t));
const ease = (t: number) => { const k = clamp01(t); return k * k * (3 - 2 * k); };

/** When the fleece began on this screen: the engine's own moment where the two agree, else when it was first seen. */
export function stealStart(raid: RaidState, seen: number | null | undefined): number {
  const own = raid.phaseEndsAt - STEAL_MS;
  return seen != null && Math.abs(seen - own) > 400 ? seen : own;
}

/** The barn's night: how long it takes to fall as the raid begins and to lift once the raid is over (ms). */
export const NIGHT_IN_MS = 600, NIGHT_OUT_MS = 450;

/**
 * How far the barn has gone to night, 0 to 1, and a little over while a sheep is fleeced. It is read off the game's
 * clock, so it eases down and back at the same moments on every screen and never jumps: nothing flashes.
 */
export function nightAt(raid: RaidState | null, now: number, env: { stealAt?: number | null; goneAt?: number | null }): number {
  if (!raid || now < raid.startedAt) return 0;
  const gone = env.goneAt ?? null;
  const left = gone !== null && now > gone ? 1 - ease((now - gone) / NIGHT_OUT_MS) : 1;
  const fleece = raid.phase === 'steal' && raid.outcome?.victim != null ? ease((now - stealStart(raid, env.stealAt)) / 300) : 0;
  return ease((now - raid.startedAt) / NIGHT_IN_MS) * left * (1 + 0.08 * fleece);
}

/**
 * Where a shot must look for `subject` to stand at (u, v) of the picture, as shares of its width and height from the
 * top left. The table's canvas shows the top-left part of the camera's view (layout.ts, `swoopCrop`), so what the
 * camera looks at is drawn right of and below the picture's middle: the shot looks past its subject by that much.
 */
export function aim(eye: readonly [number, number, number], subject: readonly [number, number, number], fov: number, aspect: number, u: number, v: number): [number, number, number] {
  const k = FRAMING.crop ?? 1;
  const fx = subject[0] - eye[0], fz = subject[2] - eye[2], flat = Math.hypot(fx, fz) || 1;
  const tall = (2 * Math.hypot(flat, subject[1] - eye[1]) * Math.tan((fov * Math.PI) / 360)) / k;
  const dx = (k / 2 - u) * tall * aspect, dy = (k / 2 - v) * tall;
  return [subject[0] - (fz / flat) * dx, subject[1] - dy, subject[2] + (fx / flat) * dx];
}

/** How far down a phone's screen the ring's middle is drawn through the race (0 the top, 1 the bottom). */
const PHONE_RING_V = 0.42;

/**
 * A phone's shot through the race, the result and the choice: its board lies where the table's wide shot draws the
 * ring, so the same camera looks lower and the ring is drawn in the open band over the board.
 */
export function phoneRaceShot(aspect: number): Shot & { key: string } {
  const home = homeShot(true);
  return { key: 'raid-race', position: home.position, target: aim(home.position, [SEAT_RING.cx, 0.9, SEAT_RING.cz], home.fov, aspect, 0.5, PHONE_RING_V), fov: home.fov };
}
