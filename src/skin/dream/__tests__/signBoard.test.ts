import { describe, expect, it } from 'vitest';
import { MODELS } from '../models.gen';
import { SIGN_HANG, signSpan } from '../world3d/signBoard';
import { signModel } from '../world3d/signModel';

const cells = (letters: string[], lit = false) => {
  const m = signModel(letters, lit), set = new Map<string, number>();
  for (const [x0, y0, z0, x1, y1, z1, c] of m.boxes)
    for (let x = x0; x < x1; x++) for (let y = y0; y < y1; y++) for (let z = z0; z < z1; z++) { const k = `${x},${y},${z}`; if (!set.has(k)) set.set(k, c); }
  return set;
};

describe('the sign\'s board, in voxels', () => {
  it('hangs from both chains and never reaches the post', () => {
    const post = MODELS.signpost.boxes[0];
    for (const n of [1, 2, 3]) {
      const s = signSpan(n);
      expect(s.x0).toBeLessThanOrEqual(-22);
      expect(s.x1).toBeGreaterThanOrEqual(-5);
      expect(s.x1).toBeLessThanOrEqual(post[0]);
      expect(s.y1).toBe(SIGN_HANG.y);
      expect((s.x0 + s.x1) / 2).toBe(SIGN_HANG.x);
    }
  });
  it('is one piece: every cell touches the board', () => {
    for (const word of [['R'], ['G', 'R'], ['S', 'T', 'R'], ['M', 'W', 'Q']]) {
      const c = cells(word), seen = new Set<string>(), start = [...c.keys()].find((k) => c.get(k) !== undefined)!;
      const todo = [start];
      while (todo.length) {
        const k = todo.pop()!;
        if (seen.has(k)) continue;
        seen.add(k);
        const [x, y, z] = k.split(',').map(Number);
        for (const [dx, dy, dz] of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]) { const n = `${x + dx},${y + dy},${z + dz}`; if (c.has(n) && !seen.has(n)) todo.push(n); }
      }
      expect(seen.size).toBe(c.size);
    }
  });
  it('stands its letters one cell proud of the board, inside it, cream until the word is taken and gold after', () => {
    const plain = signModel(['S', 'T'], false), lit = signModel(['S', 'T'], true);
    const face = plain.boxes.filter((b) => b[2] === 3), s = signSpan(2);
    expect(face.length).toBeGreaterThan(20);
    for (const b of face) { expect(b[0]).toBeGreaterThanOrEqual(s.x0); expect(b[3]).toBeLessThanOrEqual(s.x1); expect(b[1]).toBeGreaterThan(s.y0); expect(b[4]).toBeLessThan(s.y1); }
    expect(new Set(face.map((b) => b[6])).size).toBe(1);
    expect(lit.boxes.filter((b) => b[2] === 3).map((b) => b[6])).not.toContain(face[0][6]);
  });
});
