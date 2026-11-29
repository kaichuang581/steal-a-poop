import type { BufferGeometry } from 'three';
import { buildGeometry } from './mesher';
import { T } from './palette';
import { shade } from './paint';
import { Grid } from './primitives';
import type { RGB } from './primitives';

/** Pieces of the table itself (plan V3.2 Parts 3 and 4): the letter board and its ropes. (The platform and the wool pile
 * are gone: the middle of the table is the spinner, voxel/spinner.ts.) */

/** The classic 5 x 7 capitals, one string per row. */
const FONT: Record<string, string[]> = {
  A: ['.###.', '#...#', '#...#', '#####', '#...#', '#...#', '#...#'],
  B: ['####.', '#...#', '#...#', '####.', '#...#', '#...#', '####.'],
  C: ['.####', '#....', '#....', '#....', '#....', '#....', '.####'],
  D: ['####.', '#...#', '#...#', '#...#', '#...#', '#...#', '####.'],
  E: ['#####', '#....', '#....', '####.', '#....', '#....', '#####'],
  F: ['#####', '#....', '#....', '####.', '#....', '#....', '#....'],
  G: ['.####', '#....', '#....', '#.###', '#...#', '#...#', '.####'],
  H: ['#...#', '#...#', '#...#', '#####', '#...#', '#...#', '#...#'],
  I: ['#####', '..#..', '..#..', '..#..', '..#..', '..#..', '#####'],
  J: ['....#', '....#', '....#', '....#', '#...#', '#...#', '.###.'],
  K: ['#...#', '#..#.', '#.#..', '##...', '#.#..', '#..#.', '#...#'],
  L: ['#....', '#....', '#....', '#....', '#....', '#....', '#####'],
  M: ['#...#', '##.##', '#.#.#', '#.#.#', '#...#', '#...#', '#...#'],
  N: ['#...#', '##..#', '#.#.#', '#..##', '#...#', '#...#', '#...#'],
  O: ['.###.', '#...#', '#...#', '#...#', '#...#', '#...#', '.###.'],
  P: ['####.', '#...#', '#...#', '####.', '#....', '#....', '#....'],
  Q: ['.###.', '#...#', '#...#', '#...#', '#.#.#', '#..#.', '.##.#'],
  R: ['####.', '#...#', '#...#', '####.', '#.#..', '#..#.', '#...#'],
  S: ['.####', '#....', '#....', '.###.', '....#', '....#', '####.'],
  T: ['#####', '..#..', '..#..', '..#..', '..#..', '..#..', '..#..'],
  U: ['#...#', '#...#', '#...#', '#...#', '#...#', '#...#', '.###.'],
  V: ['#...#', '#...#', '#...#', '#...#', '#...#', '.#.#.', '..#..'],
  W: ['#...#', '#...#', '#...#', '#.#.#', '#.#.#', '##.##', '#...#'],
  X: ['#...#', '#...#', '.#.#.', '..#..', '.#.#.', '#...#', '#...#'],
  Y: ['#...#', '#...#', '.#.#.', '..#..', '..#..', '..#..', '..#..'],
  Z: ['#####', '....#', '...#.', '..#..', '.#...', '#....', '#####'],
};

export const BOARD = { width: 0.9, height: 0.6, thick: 0.08, bottom: 2.6 };

/** The font's glyph size, in cells. */
export const GLYPH = { w: 5, h: 7 };

/** Paints one glyph of the board font into `g` with its bottom-left cell at (x0, y0, z) (cells of the grid). */
export function paintGlyph(g: Grid, ch: string, x0: number, y0: number, z: number, c: RGB) {
  const rows = FONT[ch.toUpperCase()];
  if (!rows) return;
  rows.forEach((row, r) => [...row].forEach((px, col) => { if (px === '#') g.set(x0 + col, y0 + (GLYPH.h - 1 - r), z, c); }));
}

const glyphs = new Map<string, BufferGeometry>();
/** One letter of the board font as a flat voxel glyph, 1 voxel thick, built about its centre at `cell` m per cell. */
export function letterGeometry(ch: string, cell: number, hex = '#5B3A1E'): BufferGeometry {
  const key = `${ch}:${cell}:${hex}`;
  const hit = glyphs.get(key);
  if (hit) return hit;
  const g = new Grid(cell);
  paintGlyph(g, ch, 0, 0, 0, shade(hex));
  const geo = buildGeometry(g.map, cell);
  geo.translate(-(GLYPH.w / 2) * cell, -(GLYPH.h / 2) * cell, -cell / 2);
  glyphs.set(key, geo);
  return geo;
}

const boards = new Map<string, BufferGeometry>();

const PLANK_TONES: RGB[] = [shade('#93653F'), shade('#8A5D39'), shade('#986A44')];

/** The board's letters are cut from the title's carved face, so the sign over the table matches the title on Home. */
const BOARD_FONT = "800 100px Fraunces";

/** Resolves once the display face is loaded (at once where there is no document, as in tests). */
export function boardFontReady(): Promise<void> {
  if (typeof document === 'undefined' || !document.fonts) return Promise.resolve();
  return document.fonts.load(BOARD_FONT).then(() => undefined, () => undefined);
}

/**
 * The letter as a mask of cells, `h` cells tall: drawn in the display face at 6x and averaged down, so every stroke
 * and serif lands on whole cells instead of a small bitmap stretched over a grid it does not divide. Where there is
 * no canvas or the face has not loaded, the 5 x 7 board font scaled by a whole number of cells.
 */
export function letterMask(ch: string, h: number): boolean[][] {
  const up = ch.toUpperCase();
  // The fallback scales the 5 x 7 font by a whole number, so it still divides evenly.
  const k = Math.max(1, Math.round(h / GLYPH.h));
  const fromFont = () => (FONT[up] ?? FONT.A).flatMap((row) => {
    const line = [...row].flatMap((px) => Array<boolean>(k).fill(px === '#'));
    return Array.from({ length: k }, () => line);
  });
  if (typeof document === 'undefined' || !document.fonts?.check(BOARD_FONT)) return fromFont();
  const K = 6;
  const c = document.createElement('canvas');
  const ctx = c.getContext('2d', { willReadFrequently: true });
  if (!ctx) return fromFont();
  ctx.font = BOARD_FONT;
  const m100 = ctx.measureText(up);
  const tall100 = m100.actualBoundingBoxAscent + m100.actualBoundingBoxDescent;
  const size = (100 * h * K) / tall100;
  ctx.font = `800 ${size}px Fraunces`;
  const m = ctx.measureText(up);
  const wPx = Math.ceil(m.actualBoundingBoxLeft + m.actualBoundingBoxRight);
  const w = Math.max(1, Math.ceil(wPx / K));
  c.width = w * K;
  c.height = h * K;
  ctx.font = `800 ${size}px Fraunces`;
  ctx.fillStyle = '#000';
  ctx.textBaseline = 'alphabetic';
  // The face's hairlines (where a bowl meets its stem) are thinner than a cell; a stroke round the glyph thickens every
  // line by about a cell so none drops out, while the heavy strokes stay heavy.
  const tx = (c.width - wPx) / 2 + m.actualBoundingBoxLeft, ty = m.actualBoundingBoxAscent;
  ctx.fillText(up, tx, ty);
  ctx.strokeStyle = '#000';
  ctx.lineWidth = K * 0.9;
  ctx.lineJoin = 'round';
  ctx.strokeText(up, tx, ty);
  const px = ctx.getImageData(0, 0, c.width, c.height).data;
  const mask: boolean[][] = [];
  for (let r = 0; r < h; r++) {
    const row: boolean[] = [];
    for (let col = 0; col < w; col++) {
      let sum = 0;
      for (let y = 0; y < K; y++) for (let x = 0; x < K; x++) sum += px[((r * K + y) * c.width + col * K + x) * 4 + 3];
      row.push(sum / (K * K * 255) > 0.4);
    }
    mask.push(row);
  }
  return mask;
}

/**
 * The letter board: three planks 0.9 by 0.6 m on the 0.02 m grid, hung on two ropes, with the chain letter cut into
 * the face toward the camera (-z) and painted cream, in the title's display face (V6 Part 5.2). The planks have dark
 * seams, a darker rim, bevelled top corners and two brass nails. Built around the ropes' hook on the beam, so the
 * whole thing swings from there. The trap version is the letter alone, in ice, for the ice block the component adds.
 */
export function letterBoardGeometry(letter: string, trap: boolean, beamY: number): BufferGeometry {
  const fontReady = typeof document !== 'undefined' && !!document.fonts?.check(BOARD_FONT);
  const key = `${letter}:${trap ? 'ice' : 'wood'}:${beamY}:${fontReady}`;
  const hit = boards.get(key);
  if (hit) return hit;
  const s = 0.02;
  const g = new Grid(s);
  const pivotY = beamY - 0.15;
  const W = Math.round(BOARD.width / s), H = Math.round(BOARD.height / s), D = Math.round(BOARD.thick / s);
  const x0 = -Math.floor(W / 2), y0 = Math.round((BOARD.bottom - pivotY) / s), z0 = -Math.floor(D / 2);
  const front = z0; // the camera reads the board from -z
  const seamEvery = H / 3;
  if (!trap) {
    const dark = shade(T.beam[2]), seam = shade('#4A3120');
    for (let x = 0; x < W; x++)
      for (let y = 0; y < H; y++) {
        const fromTop = H - 1 - y;
        // Bevel the two top corners off.
        if (fromTop + Math.min(x, W - 1 - x) < 2) continue;
        const plank = Math.floor(y / seamEvery);
        const isSeam = y > 0 && y % seamEvery === 0;
        const rim = x === 0 || x === W - 1 || y === 0 || fromTop === 0 || fromTop + Math.min(x, W - 1 - x) === 2;
        // One warm tone a plank and nothing within it (docs/miniature/01, rule R3: no grain).
        const grain: RGB = PLANK_TONES[plank % PLANK_TONES.length];
        for (let z = 0; z < D; z++) {
          if (isSeam && z === 0) continue; // the seam is a groove between planks
          g.set(x0 + x, y0 + y, z0 + z, isSeam ? seam : rim && z === 0 ? dark : grain);
        }
      }
    // Brass nails, one in each top corner of the face.
    for (const x of [3, W - 4]) g.set(x0 + x, y0 + H - 4, front - 1, shade(T.brass[1]));
  }
  // Ropes, two cells thick and twisted, from the board's top corners up to the hook.
  for (const sx of [-1, 1]) {
    const rx = Math.round((sx * 0.35) / s);
    for (let y = y0 + H; y <= 0; y++) for (const dx of [0, 1]) g.set(rx + dx, y, -1 + dx, shade(T.hay[(y + dx) % 3 === 0 ? 2 : 1]));
  }
  // The letter: cut one cell into the face and painted cream (or, on the trap, standing proud in ice).
  const lh = Math.round(0.46 / s);
  const mask = letterMask(letter, lh);
  const lw = mask[0]?.length ?? 0;
  const lx0 = -Math.floor(lw / 2), ly0 = y0 + Math.round((H - lh) / 2);
  const paint = trap ? shade(T.ice[2]) : shade('#F3E7CC');
  mask.forEach((row, r) => row.forEach((on, c) => {
    if (!on) return;
    // The camera reads the face from -z, where +x runs right to left, so the columns are laid out mirrored.
    const x = lx0 + (lw - 1 - c), y = ly0 + (lh - 1 - r);
    if (trap) { for (let z = front - 1; z <= front; z++) g.set(x, y, z, paint); return; }
    g.del(x, y, front);
    g.set(x, y, front + 1, paint);
  }));
  const geo = buildGeometry(g.map, s);
  boards.set(key, geo);
  return geo;
}
