import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
// @ts-expect-error the packer is a plain script
import { render, renderPixels } from '../../../../../tools/raid/packWolf.mjs';
import { LADDER } from '../../../voxel/paint';
import { PARTS } from '../wolf.gen';
import { PART_NAMES, partCells, wolfMeshes } from '../wolfModel';

// docs/raid/look/02, section 9: the wolf is the pack's data, unchanged.
const wolf = JSON.parse(readFileSync(new URL('../../../../../docs/raid/look/data/wolf.json', import.meta.url), 'utf8'));
const palette = JSON.parse(readFileSync(new URL('../../../../../docs/raid/look/data/palette.json', import.meta.url), 'utf8'));

describe('the wolf is data', () => {
  it('the generated file matches the pack (run `node tools/raid/packWolf.mjs` after changing the data)', () => {
    expect(readFileSync(new URL('../wolf.gen.ts', import.meta.url), 'utf8')).toBe(render());
    expect(readFileSync(new URL('../pixels.gen.ts', import.meta.url), 'utf8')).toBe(renderPixels());
  });
  it('has the pack\'s 100 boxes in 26 parts', () => {
    expect(PART_NAMES.length).toBe(26);
    expect(Object.values(PARTS).reduce((n, b) => n + b.length, 0)).toBe(100);
  });
  it('fills every part with the cells and paints the JSON gives, counted independently', () => {
    let total = 0;
    for (const [name, boxes] of Object.entries(wolf.parts as Record<string, { c: string; b: number[] }[]>)) {
      const want = new Map<string, string>();
      for (const { c, b } of boxes) for (let x = b[0]; x < b[3]; x++) for (let y = b[1]; y < b[4]; y++) for (let z = b[2]; z < b[5]; z++) {
        if (c === 'none') want.delete(`${x},${y},${z}`); else want.set(`${x},${y},${z}`, c);
      }
      const got = partCells(name);
      expect(got.size, name).toBe(want.size);
      const count = (m: Map<string, string>) => { const o: Record<string, number> = {}; for (const v of m.values()) o[v] = (o[v] ?? 0) + 1; return o; };
      expect(count(got), name).toEqual(count(want));
      total += got.size;
    }
    expect(total).toBe(6504);
  });
  it('uses six materials of LADDER, with the new wolfGrey row made by the ladder\'s own arithmetic', () => {
    expect(LADDER.wolfGrey).toEqual(palette.new_ladder_row.steps_minus2_to_plus2);
    const mats = new Set<string>();
    for (const name of PART_NAMES) for (const t of partCells(name).values()) if (!t.startsWith('glow:')) mats.add(t.split(':')[0]);
    expect([...mats].sort()).toEqual([...wolf.materials].sort());
    for (const m of mats) expect(m in LADDER).toBe(true);
  });
  it('meshes every part, the eyes apart and unlit', () => {
    const meshes = wolfMeshes();
    expect(meshes.length).toBe(26);
    const glowing = meshes.filter((m) => m.glow).map((m) => m.name).sort();
    expect(glowing).toEqual(['eyesBottom', 'eyesTop']);
    const tris = meshes.reduce((n, m) => n + (m.lit?.index?.count ?? 0) / 3 + (m.glow?.index?.count ?? 0) / 3, 0);
    // docs/raid/look/08, section 3: the wolf in 6,000 triangles at most.
    expect(tris).toBeLessThanOrEqual(6000);
  });
});
