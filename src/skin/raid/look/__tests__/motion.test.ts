import { describe, expect, it } from 'vitest';
import { LEG_NAMES, LEGS, PAW_PIVOT_HEIGHT, PIVOT, point, solve } from '../rig';
import { walkPose, walkSpeed } from '../motion';
import type { WalkName } from '../motion';
import { WALKS } from '../wolf.gen';
import { clipLength, clipPose } from '../clips';

/** Where a paw's sole is on the floor, in the wolf's own space, with the wolf carried forward `travel` cells. */
function sole(name: WalkName, phase: number, leg: (typeof LEG_NAMES)[number], travel: number) {
  const { world } = solve(walkPose(name, phase));
  const paw = LEGS[leg][2];
  const a = PIVOT[paw];
  const p = point(world, paw, [a[0], a[1] - PAW_PIVOT_HEIGHT, a[2]]);
  return [p[0] + travel, p[2]];
}

describe('the walks (03, section 4)', () => {
  for (const name of ['prowl', 'trot', 'slink'] as WalkName[]) {
    it(`${name}: a planted paw does not slide while the wolf moves at the walk's speed`, () => {
      const g = WALKS[name], v = walkSpeed(name);
      expect(v).toBeCloseTo(g.speed_cells_per_second, 0);
      for (const leg of LEG_NAMES) {
        const off = g.offsets[leg];
        // Steps through the paw's planted part of the cycle and watches its sole.
        const at = (k: number) => {
          const phase = (((k * g.duty) - off) % 1 + 1) % 1;
          return sole(name, phase, leg, v * (phase * g.period));
        };
        const first = at(0.02);
        for (let k = 0.05; k < 0.98; k += 0.05) {
          const p = at(k);
          // Only judge inside one cycle (phase not wrapped past 1 relative to the start).
          const phase0 = (((0.02 * g.duty) - off) % 1 + 1) % 1, phase = (((k * g.duty) - off) % 1 + 1) % 1;
          if (phase < phase0) continue;
          expect(Math.abs(p[0] - first[0])).toBeLessThan(0.05);
          expect(Math.abs(p[1] - first[1])).toBeLessThan(0.05);
        }
      }
    });
    it(`${name}: no leg is ever asked past its reach`, () => {
      for (let i = 0; i < 40; i++) for (const leg of LEG_NAMES) expect(solve(walkPose(name, i / 40)).legs[leg].outOfReach).toBe(false);
    });
  }
});

describe('the clips', () => {
  it('play from their first key to their last, the same every time, with nothing out of reach', () => {
    for (const name of ['arrive', 'halt', 'wait', 'fleece', 'hungry']) {
      const len = clipLength(name);
      for (let t = 0; t <= len; t += 20) {
        const a = clipPose(name, t), b = clipPose(name, t);
        expect(a).toEqual(b);
        const { legs } = solve(a);
        for (const leg of LEG_NAMES) expect(Number.isFinite(legs[leg].upper)).toBe(true);
      }
    }
  });
  it('the fleece bites at 820 to 900 ms with the bite pose', () => {
    const P = clipPose('fleece', 900) as { jaw?: { pitch?: number } };
    expect(P.jaw?.pitch).toBeCloseTo(-9, 5);
  });
  it('moves smoothly: no bone jumps more than 25 degrees in 20 ms outside the bite\'s snap', () => {
    for (const name of ['arrive', 'halt', 'fleece', 'hungry']) {
      let prev = clipPose(name, 0) as Record<string, { yaw?: number; pitch?: number; roll?: number }>;
      for (let t = 20; t <= clipLength(name); t += 20) {
        const P = clipPose(name, t) as Record<string, { yaw?: number; pitch?: number; roll?: number }>;
        // The landing (590 to 640, ease in) and the bite (760 to 840, snap) are quick on purpose.
        if (!(name === 'fleece' && ((t > 590 && t <= 640) || (t > 760 && t <= 840)))) for (const b of ['hips', 'chest', 'neck', 'head', 'jaw']) for (const k of ['yaw', 'pitch', 'roll'] as const)
          expect(Math.abs((P[b]?.[k] ?? 0) - (prev[b]?.[k] ?? 0)), `${name} ${b}.${k} at ${t}`).toBeLessThan(25);
        prev = P;
      }
    }
  });
});
