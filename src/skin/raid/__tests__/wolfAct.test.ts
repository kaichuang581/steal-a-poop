import { describe, expect, it } from 'vitest';
import { RAID_SECONDS, RESULT_MS, STEAL_MS, WARNING_MS } from '../../../engine/raid/raidConfig';
import type { RaidState } from '../../../engine/raid/types';
import { BARN, SEAT_RING, homeShot, seatPosition } from '../../scene/layout';
import { BITE, NIGHT_IN_MS, NIGHT_OUT_MS, SHAKE, nightAt, raidShot, wolfFrame } from '../wolfAct';
import type { WolfEnv, WolfFrame } from '../wolfAct';

/**
 * The raid's wolf (wolfAct.ts) is one pure function of the raid and the clock. These tests walk whole raids, a frame
 * at a time, at every table size and for every victim, and hold the act to what the table needs of it: it is the same
 * on every screen, it never jumps, it stays out of the sheep (but to leap over the back seat and to bite), it is gone
 * before and after, the barn's night eases and never flashes, and the raid's own shots stand inside the barn.
 */
const T0 = 50_000, STEP = 16;
const RACE_AT = T0 + WARNING_MS, RACE_END = RACE_AT + RAID_SECONDS * 1000, STEAL_AT = RACE_END + RESULT_MS + 1500, GONE = STEAL_AT + STEAL_MS;

/** The raid as the engine would hold it at `t`: a fleece of `victim` by seat 0, or (victim null) a hungry wolf. */
function raidAt(t: number, n: number, victim: number | null): RaidState | null {
  if (t >= (victim === null ? RACE_END + RESULT_MS : GONE)) return null;
  const seats = Array.from({ length: n }, (_, i) => i);
  const base: RaidState = {
    rng: 1, round: 2, phase: 'warning', startedAt: T0, phaseEndsAt: RACE_AT, raceStartsAt: RACE_AT, raceEndsAt: RACE_END, letter: 'b',
    sheep: seats.map((seat) => ({ seat, isHuman: seat === 0, difficulty: seat === 0 ? null : 'medium', lives: 3 })),
    entries: seats.map((seat) => ({ seat, words: [], reachedAt: null })), bots: [], lastFleecedBy: {}, winner: null, eligible: [], botChoiceAt: null, outcome: null,
  };
  if (t < RACE_AT) return base;
  if (t < RACE_END) return { ...base, phase: 'race', phaseEndsAt: RACE_END };
  if (victim === null) return { ...base, phase: 'result', phaseEndsAt: RACE_END + RESULT_MS, outcome: { winner: null, victim: null, wool: 0, why: 'hungry', chosenBy: null } };
  if (t < RACE_END + RESULT_MS) return { ...base, phase: 'result', winner: 0, phaseEndsAt: RACE_END + RESULT_MS };
  if (t < STEAL_AT) return { ...base, phase: 'choose', winner: 0, phaseEndsAt: STEAL_AT, eligible: seats.filter((s) => s !== 0) };
  return { ...base, phase: 'steal', winner: 0, phaseEndsAt: GONE, outcome: { winner: 0, victim, wool: 1, why: 'fleeced', chosenBy: 'player' } };
}

/** Every frame of a raid as RaidWolf.tsx would draw it: the raid is kept while the wolf leaves, after the game drops it. */
function walk(n: number, victim: number | null, each: (f: WolfFrame, t: number, night: number, kept: RaidState | null, env: WolfEnv) => void): void {
  let kept: RaidState | null = null, goneAt: number | null = null, stealAt: number | null = null;
  for (let t = T0 - 200; t < GONE + 4000; t += STEP) {
    const live = raidAt(t, n, victim);
    if (live) { kept = live; goneAt = null; if (live.phase === 'steal' && stealAt === null) stealAt = t; } else if (kept && goneAt === null) goneAt = t;
    const env: WolfEnv = { n, ringOf: (seat) => seat, stealAt, goneAt };
    each(wolfFrame(kept, t, env), t, nightAt(kept, t, env), kept, env);
  }
}
const numbers = (f: WolfFrame) => [f.x, f.y, f.z, f.yaw, f.bite, f.pose.pitch, f.pose.drop, f.pose.headPitch, f.pose.headYaw, f.pose.headRoll, f.pose.jaw, f.pose.tailLift, f.pose.tailSwing, f.pose.eyes, f.pose.rage, f.pose.shade, ...f.pose.legs];
const TABLES = [2, 3, 4, 5, 6, 8, 10];
// The tests that walk every table size and every victim frame by frame take seconds, and a build machine under load
// takes several times longer (one took 5.5 s against the default 5 s on 2026-12-03): they say how long they may take.
const SLOW = 30_000;
const victims = (n: number) => [null, ...Array.from({ length: n }, (_, i) => i)].filter((v) => v !== 0 || n > 1) as (number | null)[];

describe("the raid's wolf", () => {
  it('is the same wolf for the same raid at the same moment', () => {
    walk(4, 2, (f, t, _night, kept, env) => { expect(wolfFrame(kept, t, env)).toEqual(f); });
  });

  it('is not there before the raid, and is gone again after it', () => {
    for (const n of TABLES) for (const v of victims(n)) {
      const shown: number[] = [];
      walk(n, v, (f, t) => { if (f.show) shown.push(t); });
      expect(shown[0]).toBeGreaterThanOrEqual(T0);
      expect(shown[shown.length - 1]).toBeLessThan((v === null ? RACE_END + RESULT_MS : GONE) + 3000);
      expect(shown.length).toBeGreaterThan(500);
    }
  }, SLOW);

  it('is posed in finite numbers and never jumps from one frame to the next', () => {
    for (const n of TABLES) for (const v of victims(n)) {
      let last: WolfFrame | null = null;
      walk(n, v, (f) => {
        expect(numbers(f).every(Number.isFinite)).toBe(true);
        if (f.show && last?.show) expect(Math.hypot(f.x - last.x, f.y - last.y, f.z - last.z)).toBeLessThan(0.5);
        last = f;
      });
    }
  }, SLOW);

  it('keeps out of the sheep: it only passes over the back seat in the air, and stands off the one it bites', () => {
    for (const n of TABLES) for (const v of victims(n)) {
      walk(n, v, (f) => {
        if (!f.show) return;
        for (let i = 0; i < n; i++) {
          const p = seatPosition(i, n), d = Math.hypot(f.x - p.x, f.z - p.z);
          if (d < 0.9) expect(f.y).toBeGreaterThan(1.1); // over it, in the leap
          if (f.y < 0.2) expect(d).toBeGreaterThan(1.2);
        }
        expect(Math.abs(f.x)).toBeLessThan(BARN.maxX);
        // On the floor inside the barn it is within the ring of seats, never out among the hay and the walls.
        if (f.y < 0.2 && f.z < BARN.maxZ - 0.5) expect(Math.hypot(f.x - SEAT_RING.cx, f.z - SEAT_RING.cz)).toBeLessThan(3.6);
      });
    }
  }, SLOW);

  it('bites when the strike lands, and carries the wool away', () => {
    const biteAt = STEAL_AT + BITE * STEAL_MS;
    walk(6, 3, (f, t) => {
      if (t < biteAt - STEP) expect(f.bite).toBe(0);
      if (t > biteAt + STEP && t < STEAL_AT + SHAKE * STEAL_MS && f.show) { expect(f.bite).toBeGreaterThan(0); expect(f.pose.carry).toBe(true); }
      if (f.act === 'leapOut') expect(f.pose.carry).toBe(true);
    });
    // A hungry wolf carries nothing.
    walk(6, null, (f) => { expect(f.pose.carry).toBe(false); expect(f.bite === 0 || f.act === 'leave' || f.act === 'leapOut' || f.act === 'runOut').toBe(true); });
  });
});

describe("the barn's night", () => {
  it('falls as the raid begins, lifts when it is over, and never jumps', () => {
    for (const v of [null, 2]) {
      let last = 0, deepest = 0;
      walk(4, v, (_f, t, night) => {
        expect(night).toBeGreaterThanOrEqual(0);
        expect(night).toBeLessThanOrEqual(1.09);
        // No flash: a frame changes the light by a small step only (the game is for children).
        expect(Math.abs(night - last)).toBeLessThan(0.09);
        if (t < T0) expect(night).toBe(0);
        if (t > T0 + NIGHT_IN_MS && t < RACE_END) expect(night).toBe(1);
        if (t > (v === null ? RACE_END + RESULT_MS : GONE) + NIGHT_OUT_MS + STEP) expect(night).toBe(0);
        last = night; deepest = Math.max(deepest, night);
      });
      expect(deepest).toBeGreaterThanOrEqual(1);
    }
  });
});

describe("the raid's own shots", () => {
  const shots = (n: number, v: number | null, aspect: number) => {
    const keys: (string | null)[] = [];
    walk(n, v, (_f, t, _night, kept, env) => {
      const live = raidAt(t, n, v), shot = raidShot(live, t, { ...env, aspect, phone: aspect < 1 });
      keys.push(shot ? shot.key : null);
      if (!shot) return;
      expect([...shot.position, ...shot.target, shot.fov].every(Number.isFinite)).toBe(true);
      // A phone's shot of the race is the table's own wide camera, looking lower: the ring is drawn higher, over the board.
      if (shot.key === 'raid-race') {
        const home = homeShot(true);
        expect(shot.position).toEqual(home.position);
        expect(shot.fov).toBe(home.fov);
        expect(shot.target[1]).toBeLessThan(home.target[1]);
        expect(Math.hypot(shot.target[0] - SEAT_RING.cx, shot.target[2] - SEAT_RING.cz)).toBeLessThan(SEAT_RING.rx);
        return;
      }
      // Inside the barn's side and back walls (its front is open), above the floor, under the letter board.
      expect(Math.abs(shot.position[0])).toBeLessThan(BARN.maxX);
      expect(shot.position[2]).toBeLessThan(BARN.maxZ);
      expect(shot.position[1]).toBeGreaterThan(0.8);
      expect(shot.position[1]).toBeLessThan(2.7);
      // Not standing in a sheep: off its seat, or above its head.
      for (let i = 0; i < n; i++) { const p = seatPosition(i, n); if (Math.hypot(shot.position[0] - p.x, shot.position[2] - p.z) < 0.7) expect(shot.position[1]).toBeGreaterThan(1.8); }
      expect(kept).not.toBeNull();
    });
    return keys;
  };

  it('are the doors for the warning and the fleece for the bite, and the table\'s own shot between', () => {
    for (const aspect of [1.6, 0.46]) for (const n of TABLES) for (const v of victims(n)) {
      const keys = shots(n, v, aspect), seen = [...new Set(keys)];
      // A phone has a shot for the race too: its board lies over the ring in the table's own wide shot.
      const race = aspect < 1 ? ['raid-race'] : [];
      expect(seen).toEqual(v === null ? [null, 'raid-door', ...race] : [null, 'raid-door', ...race, `raid-fleece/${v}`]);
    }
  }, SLOW);

  it('do not change while they hold: one shot for the warning, one for the fleece (and on a phone one for the race)', () => {
    for (const aspect of [1.6, 0.46]) {
      const held = new Map<string, string>();
      walk(8, 5, (_f, t, _night, _kept, env) => {
        const shot = raidShot(raidAt(t, 8, 5), t, { ...env, aspect, phone: aspect < 1 });
        if (!shot) return;
        const as = JSON.stringify([shot.position, shot.target, shot.fov]);
        expect(held.get(shot.key) ?? as).toBe(as);
        held.set(shot.key, as);
      });
      expect(held.size).toBe(aspect < 1 ? 3 : 2);
    }
  });
});
