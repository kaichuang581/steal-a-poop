import { describe, expect, it } from 'vitest';
import { RESULT_MS, STEAL_MS, WARNING_MS } from '../../../../engine/raid/raidConfig';
import type { RaidState } from '../../../../engine/raid/types';
import { CELL_M } from '../cell';
import { BITE_POINT, point, solve } from '../rig';
import { FLEECE_K, STILL, lookFrame, victimMove } from '../stage';
import { seatPosition, SEAT_RING } from '../../../scene/layout';

const RACE = 10000;
function raid(n: number, over: Partial<RaidState> = {}): RaidState {
  const sheep = Array.from({ length: n }, (_, s) => ({ seat: s, isHuman: s === 0, botLevel: null, wool: 3, gone: false })) as unknown as RaidState['sheep'];
  return {
    rng: 1, round: 1, phase: 'race', startedAt: 0, phaseEndsAt: WARNING_MS + RACE, raceStartsAt: WARNING_MS, raceEndsAt: WARNING_MS + RACE,
    letter: 'b', sheep, entries: [], bots: [], lastFleecedBy: {}, winner: 0, eligible: sheep.map((s) => s.seat).filter((s) => s !== 0),
    botChoiceAt: null, outcome: null, ...over,
  } as RaidState;
}
const S0 = WARNING_MS + RACE + RESULT_MS + 1500;
const steal = (n: number, victim: number, wool = 1) => raid(n, { phase: 'steal', phaseEndsAt: S0 + STEAL_MS, outcome: { winner: 0, victim, wool, why: 'fleeced', chosenBy: 'player' } as RaidState['outcome'] });
const env = (n: number) => ({ n, ringOf: (s: number) => s });

describe('the staged raid (docs/raid/look/04, 05)', () => {
  it('the bite lands: at 820 ms the jaws are within half a cell of the puff, at every seat of a 4- and a 10-seat table', () => {
    for (const n of [4, 10]) for (let v = 1; v < n; v++) {
      const f = lookFrame(steal(n, v), S0 + 820 * FLEECE_K, env(n));
      const jaws = point(solve(f.pose).world, 'head', BITE_POINT);
      const fx = Math.cos(f.yaw), fz = -Math.sin(f.yaw), rx = Math.sin(f.yaw), rz = Math.cos(f.yaw);
      const J = [f.x + (jaws[0] * fx + jaws[2] * rx) * CELL_M, f.y + jaws[1] * CELL_M, f.z + (jaws[0] * fz + jaws[2] * rz) * CELL_M];
      const p = f.wool!.puff!;
      expect(Math.hypot(J[0] - p.x, J[1] - p.y, J[2] - p.z) / CELL_M, `seat ${v} of ${n}`).toBeLessThan(0.5);
    }
  });
  it('the victim is whole at 1,500 ms: its place, heading and scale as at 0', () => {
    for (const reduced of [false, true]) {
      const a = victimMove(0, reduced), b = victimMove(1500, reduced);
      for (const k of ['out', 'up', 'turn', 'tip', 'lean', 'sy', 'sxz', 'side'] as const) expect(Math.abs(b[k] - STILL[k]), k).toBeLessThan(0.01);
      expect(a.turn).toBe(0);
    }
  });
  it('never squashes a sheep past 14% of its height or 7% of its footprint', () => {
    for (let t = 0; t <= 1500; t += 5) { const m = victimMove(t); expect(m.sy).toBeGreaterThanOrEqual(0.859); expect(m.sy).toBeLessThanOrEqual(1.071); expect(Math.abs(m.sxz - 1)).toBeLessThanOrEqual(0.0701); }
  });
  it('plays a whole raid with nothing missing and no jumps: the same frame twice, and the wolf moves smoothly', { timeout: 60000 }, () => {
    for (const n of [2, 4, 7, 10]) for (const r of [raid(n), steal(n, n - 1, 2)]) {
      let prev: ReturnType<typeof lookFrame> | null = null;
      for (let now = 0; now < S0 + STEAL_MS + 4000; now += 33) {
        const live = now < WARNING_MS ? { ...r, phase: 'warning' as const } : now < WARNING_MS + RACE ? { ...r, phase: 'race' as const }
          : r.outcome ? (now < S0 ? { ...r, phase: 'choose' as const } : r) : { ...r, phase: 'choose' as const };
        const f = lookFrame(live, now, env(n));
        expect(lookFrame(live, now, env(n))).toEqual(f);
        if (!f.show) { prev = null; continue; }
        for (const v of [f.x, f.y, f.z, f.yaw]) expect(Number.isFinite(v)).toBe(true);
        if (prev?.show && !prev.eyesOnly && !f.eyesOnly && f.act === prev.act) expect(Math.hypot(f.x - prev.x, f.z - prev.z), `${n} ${f.act} at ${now}`).toBeLessThan(0.4);
        prev = f;
      }
    }
  });
  it('the prowl circle stays inside the ring, clear of the sheep', () => {
    for (const n of [2, 4, 10]) for (let now = WARNING_MS + 4000; now < WARNING_MS + RACE; now += 50) {
      const f = lookFrame(raid(n), now, env(n));
      const d = Math.hypot(f.x - SEAT_RING.cx, f.z - SEAT_RING.cz);
      expect(d).toBeLessThan(2.3);
      for (let i = 0; i < n; i++) { const p = seatPosition(i, n); expect(Math.hypot(p.x - f.x, p.z - f.z)).toBeGreaterThan(1.2); }
    }
  });
});
