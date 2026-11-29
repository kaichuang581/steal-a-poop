/**
 * A sign's board, in voxels (Brian, 2026-11-29: "the sign for the word doesnt matter that much so deaccentuate it and
 * actually make it cohesive with the rest of the map, it looks so clearly pasted with low effort"). It hangs from the
 * signpost's two chains and is built on the signpost's own grid (0.05 m cells, `MODELS.signpost`) from the dream's
 * colours, so it is lit, shaded and fogged like the post it hangs from: two planks of the post's wood, a line of snow
 * on its top edge, and the letters your word must start with standing one cell proud in cream paint, then three dots.
 * Once your word is taken the letters burn the lantern's gold. No HTML board over the scene any more.
 *
 * Cells are the signpost's: x along the lane, y up, z toward the camera, from the post's foot. This file is only the
 * board's measure (the page reads it to place the box the tiles fly to); signModel.ts builds it, in the world's chunk.
 */
export const SIGN_CELL = 0.05;
/** The chains' lower ends (signpost notes): x -21.5 and -5.5, y 75, z 2.5 cells. The board hangs from there. */
export const SIGN_HANG = { x: -13.5, y: 75, z: 2.5 } as const;
export const SIGN_CHAINS = [-22, -6] as const;
/** The board font's letters (voxel/table.ts `GLYPH`): 5 x 7 cells. */
export const SIGN_GLYPH = { w: 5, h: 7 } as const;
/** Letters one cell apart; one cell, then three dots one cell apart. */
export const signContentW = (n: number): number => (SIGN_GLYPH.w + 1) * n + 5;
/** The board's cells for `n` letters: never narrower than the chains' span, never past the post (x -1). */
export function signSpan(n: number): { x0: number; x1: number; y0: number; y1: number; pad: number } {
  const c = signContentW(Math.max(1, n)), pad = n >= 3 ? 1 : 2, w = Math.max(17, c + 2 * pad);
  const x0 = SIGN_HANG.x - w / 2, x1 = SIGN_HANG.x + w / 2;
  return { x0, x1, y0: SIGN_HANG.y - (SIGN_GLYPH.h + 4), y1: SIGN_HANG.y, pad };
}
/** Its back, its face (where the letters stand) and its letters' front, in cells of z. */
export const SIGN_Z = { back: 1, face: 3, front: 4 } as const;
