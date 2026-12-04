import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { LEG_NAMES, solve } from '../rig';
import type { Pose } from '../rig';

// docs/raid/look/03, check 5: the leg solver against the pack's own solution for every pose, within 1 degree.
const poses = JSON.parse(readFileSync(new URL('../../../../../docs/raid/look/data/poses.json', import.meta.url), 'utf8')).poses as Record<string, Pose & { solved_legs_for_reference?: Record<string, { upper: number; lower: number; paw: number }> }>;

describe('the rig', () => {
  it('solves every leg of every pose as the pack did, within 1 degree', () => {
    let checked = 0;
    for (const [name, pose] of Object.entries(poses)) {
      const ref = pose.solved_legs_for_reference;
      if (!ref) continue;
      const { legs } = solve(pose);
      for (const leg of LEG_NAMES) {
        if (!ref[leg]) continue;
        for (const k of ['upper', 'lower', 'paw'] as const) {
          expect(Math.abs(legs[leg][k] - ref[leg][k]), `${name} ${leg} ${k}`).toBeLessThan(1);
          checked++;
        }
      }
    }
    expect(checked).toBeGreaterThan(100);
  });
  it('reaches every planted paw, in every pose', () => {
    for (const [name, pose] of Object.entries(poses)) {
      const { legs } = solve(pose);
      for (const leg of LEG_NAMES) if (legs[leg].planted) expect(legs[leg].outOfReach, `${name} ${leg}`).toBe(false);
    }
  });
});
