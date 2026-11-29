import type { BufferGeometry } from 'three';
import { buildGeometry } from './mesher';
import { T } from './palette';
import { shade } from './paint';
import { Grid } from './primitives';
import type { RGB } from './primitives';

/**
 * The middle of the table (Brian, 2026-11-29, of the wool pile on its round boards: "the wool and wood thing in the
 * middle needs to be changed or reworked. firstly it super ugly, secondly it serves no purpose"). The pile belonged to
 * the old points rules, which are long gone. In its place stands a weathervane laid flat to turn on a millstone: a
 * brass arrow on an iron pivot, a red arrowhead, a brass tail vane and an iron rooster riding the pivot, all on the 0.04 m
 * grid. The table turns the arrow to point at whoever has the floor (BarnTable `Spinner`), so it says whose turn it is
 * from any shot of the middle; it spins when a bomb goes off and its head burns red in a turn's last seconds.
 *
 * Model space: the pivot's foot at the origin, +y up, the arrow pointing along +z.
 */
const S = 0.04;
const c = (hex: string): RGB => shade(hex);
/** Where the arrow turns: the shaft's height above the floor. */
export const SPINNER = { shaftY: 0.36, stoneR: 0.52, stoneH: 0.12, reach: 0.98 } as const;

let base: BufferGeometry | null = null;
/** The millstone, its brass ring and the iron pivot: what stays still. */
export function spinnerBaseGeometry(): BufferGeometry {
  if (base) return base;
  const g = new Grid(S), R = SPINNER.stoneR / S, H = Math.round(SPINNER.stoneH / S);
  const stone = c(T.stone[1]), top = c(T.stone[0]), rim = c(T.stone[2]), ring = c(T.brass[1]), iron = c(T.hoof[1]);
  for (let x = Math.floor(-R); x <= Math.ceil(R); x++)
    for (let z = Math.floor(-R); z <= Math.ceil(R); z++) {
      const r = Math.hypot(x + 0.5, z + 0.5);
      if (r > R) continue;
      for (let y = 0; y < H; y++) {
        const edge = r > R - 1.2;
        let col = y === H - 1 ? top : edge ? rim : stone;
        // A brass ring let into the stone's top, and the eight grooves a millstone has, one cell deep.
        if (y === H - 1 && r > R * 0.78 && r < R * 0.78 + 1.1) col = ring;
        const a = Math.atan2(z + 0.5, x + 0.5), groove = Math.abs(((a / (Math.PI / 4)) % 1 + 1) % 1 - 0.5) < 0.06 && r > 3 && r < R * 0.74;
        if (y === H - 1 && groove) continue;
        g.set(x, y, z, col);
      }
    }
  // The pivot: an iron post up through the stone to the shaft, two cells square.
  const post = Math.round(SPINNER.shaftY / S);
  for (let y = H; y < post; y++) for (let x = -1; x <= 0; x++) for (let z = -1; z <= 0; z++) g.set(x, y, z, iron);
  base = buildGeometry(g.map, S);
  return base;
}

/** The rooster on the pivot, in the vane's side view: columns run tail (0) to beak (8), rows from its foot (0) up. */
const ROOSTER = [
  '....I....',
  '...III...',
  '..IIIIII.',
  '.TTIIIII.',
  'TTT.IIII.',
  'TT...III.',
  'T....IIIB',
  '.....III.',
  '......RR.',
];

const arrows = new Map<string, BufferGeometry>();
/**
 * What turns: the brass shaft, the tail vane and the rooster (`part` 'body'), or the arrowhead alone (`part` 'head'),
 * which the table lights from within in a turn's last seconds.
 */
export function spinnerArrowGeometry(part: 'body' | 'head'): BufferGeometry {
  const hit = arrows.get(part);
  if (hit) return hit;
  const g = new Grid(S), y0 = Math.round(SPINNER.shaftY / S);
  const brass = c(T.brass[1]), brassDark = c(T.brass[2]), iron = c(T.hoof[1]), red = c(T.barn[0]), comb = c(T.collar[0]), beak = c(T.brass[0]);
  if (part === 'body') {
    // The shaft: two cells tall, one wide, from the tail to the arrowhead's foot.
    for (let z = -16; z <= 15; z++) for (let y = y0; y <= y0 + 1; y++) g.set(-1, y, z, y === y0 ? brassDark : brass);
    // The tail vane: a feather cut in steps, standing up and down from the shaft.
    for (let z = -22; z <= -14; z++) {
      const k = (-14 - z) / 8, up = Math.round(2 + 4 * k), down = Math.round(1 + 2 * k);
      for (let y = y0 - down; y <= y0 + 1 + up; y++) if (!((z - y) % 3 === 0 && k > 0.4)) g.set(-1, y, z, (y + z) % 2 ? brass : brassDark);
    }
    // The rooster rides the pivot, facing the way the arrow points.
    const footY = y0 + 2;
    ROOSTER.forEach((row, r) => [...row].forEach((ch, col) => {
      if (ch === '.') return;
      const z = col - 4, y = footY + r;
      g.set(-1, y, z, ch === 'R' ? comb : ch === 'B' ? beak : iron);
    }));
  } else {
    // The arrowhead: a flat triangle two cells thick, its point at the arrow's reach.
    for (let z = 16; z <= Math.round(SPINNER.reach / S); z++) {
      const half = Math.max(0, Math.round((Math.round(SPINNER.reach / S) - z) * 0.55));
      for (let x = -1 - half; x <= half; x++) for (let y = y0; y <= y0 + 1; y++) g.set(x, y, z, red);
    }
  }
  const geo = buildGeometry(g.map, S);
  arrows.set(part, geo);
  return geo;
}
