import { BufferGeometry, Color } from 'three';
import { buildGeometry } from '../../voxel/mesher';
import { solid } from '../../voxel/paint';
import type { Mat } from '../../voxel/paint';
import { Grid } from '../../voxel/primitives';
import { ATTACHED, COLOURS, GLOWS, PARTS } from './wolf.gen';

/**
 * The new raid wolf's parts, as cells and as meshes (docs/raid/look/02, sections 6 and 7). Each part's boxes are filled
 * into its own grid in the file's order (a later box paints over an earlier one; `none` empties), at whole cells, and
 * meshed by the same builder the sheep use. Nothing here is retyped from the data: the boxes are read from wolf.gen.ts.
 */

/** A part's cells: "x,y,z" to its colour token ("material:step", or "glow:wolfEye"). */
export function partCells(name: string): Map<string, string> {
  const cells = new Map<string, string>();
  for (const [x0, y0, z0, x1, y1, z1, c] of PARTS[name]) {
    const token = COLOURS[c];
    for (let x = x0; x < x1; x++) for (let y = y0; y < y1; y++) for (let z = z0; z < z1; z++) {
      if (token === 'none') cells.delete(`${x},${y},${z}`);
      else cells.set(`${x},${y},${z}`, token);
    }
  }
  return cells;
}

/** The bone a part hangs on. */
export const boneOf = (part: string): string => ATTACHED[part] ?? part;
export const PART_NAMES = Object.keys(PARTS);

/** A colour token as linear RGB: a step of LADDER, or a glow's own colour (drawn unlit). */
export function tokenColour(token: string): [number, number, number] {
  const [kind, step] = token.split(':');
  if (kind === 'glow') { const k = new Color(GLOWS[step].colour); return [k.r, k.g, k.b]; }
  return solid(kind as Mat, Number(step));
}

export interface WolfPartMesh { name: string; bone: string; lit: BufferGeometry | null; glow: BufferGeometry | null; cells: number }
let built: WolfPartMesh[] | null = null;
/**
 * Every part's meshes, built once, in cells (the rig's own unit): the lit cells with corner shade like the sheep, the
 * glowing cells (the eyes) apart, to be drawn unlit. Geometry stays in the wolf's rest space: each bone's group carries
 * the matrix that turns it about its pivot.
 */
export function wolfMeshes(): WolfPartMesh[] {
  if (built) return built;
  built = PART_NAMES.map((name) => {
    const lit = new Grid(1), glow = new Grid(1);
    const cells = partCells(name);
    for (const [key, token] of cells) {
      const [x, y, z] = key.split(',').map(Number);
      (token.startsWith('glow:') ? glow : lit).set(x, y, z, tokenColour(token));
    }
    return {
      name, bone: boneOf(name), cells: cells.size,
      lit: lit.count ? buildGeometry(lit.map, 1, { merge: true }) : null,
      glow: glow.count ? buildGeometry(glow.map, 1, { ao: false, merge: true }) : null,
    };
  });
  return built;
}
