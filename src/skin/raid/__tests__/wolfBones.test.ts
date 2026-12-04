import { describe, expect, it } from 'vitest';
import { RAID_SECONDS, RESULT_MS, STEAL_MS, WARNING_MS } from '../../../engine/raid/raidConfig';
import type { RaidState } from '../../../engine/raid/types';
import { direWolfModel } from '../../voxel/direWolf';
import { CHAR } from '../../voxel/sheep';
import { REST, WOLF_DRAW, wolfFrame } from '../wolfAct';
import type { WolfEnv, WolfPose } from '../wolfAct';
import { CELL, HIPS, LEGS, pawOf, shoulderAt, solveLeg } from '../wolfBones';

/**
 * The raid wolf's skeleton (wolfBones.ts): the model is built round it, the rig is hinged on it and the act places the
 * paws with it, so the three must agree. These hold the leg solver to its own reverse, the model's pivots to the
 * bones, and every frame of a whole raid to the floor: a paw is never under it, and a wolf standing on it has a paw on it.
 */
const T0 = 50_000, STEP = 16;
const RACE_AT = T0 + WARNING_MS, RACE_END = RACE_AT + RAID_SECONDS * 1000, STEAL_AT = RACE_END + RESULT_MS + 1500, GONE = STEAL_AT + STEAL_MS;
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

/** How high each paw's sole is over the floor the figure stands on, in cells, as the rig would draw the pose. */
function soles(p: WolfPose): number[] {
  return LEGS.map((leg, i) => {
    const top = i < 2 ? shoulderAt(leg, p.pitch) : leg.top;
    return top.y - p.drop / CELL + pawOf(leg, p.legs[i], p.knees[i]).y;
  });
}

describe('the raid wolf\'s skeleton', () => {
  it('is measured in the model\'s own cells', () => {
    expect(CELL).toBe(CHAR);
  });

  it('solves a leg and gets the same paw back', () => {
    for (const leg of LEGS) {
      // Paws within the leg's reach: lifted, and carried forward and back under the body.
      for (const [dy, dz] of [[0, 0], [2, 3], [3, -4], [5, 1], [4, 6], [5, -6]] as const) {
        const want = { y: leg.paw.y + dy, z: leg.paw.z + dz };
        const s = solveLeg(leg, leg.top, want), got = pawOf(leg, s.hip, s.knee);
        expect(leg.top.y + got.y).toBeCloseTo(want.y, 3);
        expect(leg.top.z + got.z).toBeCloseTo(want.z, 3);
      }
      // Asked for nothing, it does nothing.
      const rest = solveLeg(leg, leg.top, leg.paw);
      expect(Math.abs(rest.hip)).toBeLessThan(1e-6);
      expect(Math.abs(rest.knee)).toBeLessThan(1e-6);
    }
  });

  it('is what the model hinges its parts on', () => {
    const m = direWolfModel();
    expect(m.body.pivot[1]).toBeCloseTo(HIPS.y * CELL, 5);
    m.legs.forEach((leg, i) => {
      expect(leg.upper.pivot[1]).toBeCloseTo(LEGS[i].top.y * CELL, 5);
      expect(leg.lower.pivot[1]).toBeCloseTo(LEGS[i].knee.y * CELL, 5);
      expect(Math.sign(leg.upper.pivot[0])).toBe(Math.sign(LEGS[i].x));
    });
  });

  it('stands at rest with all four paws on the floor', () => {
    for (const y of soles(REST)) expect(Math.abs(y)).toBeLessThan(0.05);
  });

  it('never puts a paw under the floor, and stands on it whenever it is on the ground', () => {
    for (const n of [2, 4, 7, 10]) {
      for (const victim of [1, n - 1, null]) {
        const env: WolfEnv = { n, ringOf: (seat) => seat };
        let goneAt: number | null = null;
        for (let t = T0 - 200; t < GONE + 2500; t += STEP) {
          const raid = raidAt(t, n, victim);
          if (!raid && goneAt === null && t > T0) goneAt = t;
          const f = wolfFrame(raid, t, { ...env, goneAt });
          if (!f.show) continue;
          // Over the barn's floor: the figure's own height is added to the paws' (a leap carries them up with it).
          const low = Math.min(...soles(f.pose)) + f.y / (CELL * WOLF_DRAW);
          const where = `${n} seats, victim ${victim}, ${f.act} at ${t - T0} ms`;
          expect(low, where).toBeGreaterThan(-0.6);
          // Standing, walking, trotting, biting and tugging, some paw bears its weight (a bound and a leap have moments of flight).
          if (['lurk', 'arrive', 'howl', 'circle', 'prowl', 'strike', 'tug', 'snap'].includes(f.act)) expect(low, where).toBeLessThan(1.2);
        }
      }
    }
  });
});
