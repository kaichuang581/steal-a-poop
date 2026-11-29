import { Grid } from '../../voxel/primitives';
import { GLYPH, paintGlyph } from '../../voxel/table';
import { COLOURS } from '../models.gen';
import type { ModelData } from '../models.gen';
import { SIGN_CELL, SIGN_CHAINS, SIGN_GLYPH, SIGN_Z, signContentW, signSpan } from './signBoard';

if (GLYPH.w !== SIGN_GLYPH.w || GLYPH.h !== SIGN_GLYPH.h) throw new Error('signModel: the board font changed size');

const ix = (token: string) => {
  const i = COLOURS.indexOf(token);
  if (i < 0) throw new Error(`signBoard: no colour ${token}`);
  return i;
};
const PLANK_LOW = ix('wood:-1'), PLANK_HIGH = ix('wood:0'), SNOW = ix('snow:1'), PAINT = ix('houseCream:0'), GOLD = ix('glow:lit');

/** The board for these letters, as a model of the pack's own shape (boxes of [x0, y0, z0, x1, y1, z1, colour, part, season]). */
export function signModel(letters: readonly string[], lit: boolean): ModelData {
  const n = letters.length, s = signSpan(n), boxes: number[][] = [];
  const paint = lit ? GOLD : PAINT;
  // The letters first: the first box to claim a cell keeps it.
  const g = new Grid(SIGN_CELL), left = s.x0 + (s.x1 - s.x0 - signContentW(n)) / 2, base = s.y0 + 2;
  letters.forEach((ch, i) => paintGlyph(g, ch, left + 6 * i, base, SIGN_Z.face, [0, 0, 0]));
  for (const { x, y, z } of g.map.values()) boxes.push([x, y, z, x + 1, y + 1, z + 1, paint, 0, 0]);
  for (let d = 0; d < 3; d++) { const x = left + 6 * n + 2 * d; boxes.push([x, base, SIGN_Z.face, x + 1, base + 1, SIGN_Z.face + 1, paint, 0, 0]); }
  // Snow along the top edge, a cell in from each end and clear of the chains.
  const top = s.y1;
  let run = s.x0 + 1;
  for (const c of [...SIGN_CHAINS, s.x1 - 1]) { if (c > run) boxes.push([run, top, SIGN_Z.back, c, top + 1, SIGN_Z.face, SNOW, 0, 0]); run = c + 1; }
  // Two planks: the lower a step darker than the upper, which is the post's arm's wood.
  const seam = s.y0 + 5;
  boxes.push([s.x0, seam, SIGN_Z.back, s.x1, s.y1, SIGN_Z.face, PLANK_HIGH, 0, 0]);
  boxes.push([s.x0, s.y0, SIGN_Z.back, s.x1, seam, SIGN_Z.face, PLANK_LOW, 0, 0]);
  return { cell: SIGN_CELL, bounds: [s.x0, s.y0, SIGN_Z.back, s.x1, top + 1, SIGN_Z.front], lights: [], boxes };
}
