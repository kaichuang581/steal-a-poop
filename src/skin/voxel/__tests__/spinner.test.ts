import { describe, expect, it } from 'vitest';
import { SPINNER, spinnerArrowGeometry, spinnerBaseGeometry } from '../spinner';

const box = (g: ReturnType<typeof spinnerBaseGeometry>) => { g.computeBoundingBox(); return g.boundingBox!; };

describe('the spinner in the middle of the table', () => {
  it('stands on the floor: a millstone no wider than its radius, the pivot up to the shaft', () => {
    const b = box(spinnerBaseGeometry());
    expect(b.min.y).toBeCloseTo(0, 5);
    expect(Math.max(-b.min.x, b.max.x, -b.min.z, b.max.z)).toBeLessThanOrEqual(SPINNER.stoneR + 0.04);
    expect(b.max.y).toBeGreaterThanOrEqual(SPINNER.shaftY - 0.04);
  });
  it('points along +z: the arrowhead reaches past the body, the tail vane behind the pivot', () => {
    const body = box(spinnerArrowGeometry('body')), head = box(spinnerArrowGeometry('head'));
    expect(head.max.z).toBeGreaterThan(body.max.z);
    expect(Math.abs(head.max.z - SPINNER.reach)).toBeLessThan(0.08);
    expect(body.min.z).toBeLessThan(-0.6);
    // Clear of the millstone it turns over, and short enough to stay inside the ring of seats.
    expect(Math.min(body.min.y, head.min.y)).toBeGreaterThan(SPINNER.stoneH);
    expect(head.max.z).toBeLessThan(1.5);
  });
});
