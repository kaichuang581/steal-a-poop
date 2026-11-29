import { useEffect, useRef } from 'react';
import { turnClock } from '../model/turnClock';

/**
 * The frost that creeps in from the screen's edges in a turn's last three seconds (Brian, 2026-11-29: "premise is great
 * but it genuinely just looks like a bunch of what looks to be ice flat rectangles coming in ... add things u may need to
 * to make it more flashy"). One canvas drawn at a quarter of the screen's resolution and shown with square pixels, like
 * the game's other pixel art:
 *   - a rim of ice whose inner edge wanders (a fixed noise along the edge, never new noise each frame), thicker in the
 *     corners, with a dark line of old ice along its inner edge, a bright band inside that, and packed frost toward the
 *     screen's edge, speckled;
 *   - crystals that branch inward from the rim, past it, and grow as the time runs out;
 *   - icicles hanging from the top edge, longer as it deepens;
 *   - a cold dithered haze just inside the ice, and glints that come and go;
 *   - in the last second the rim beats twice a second, as the fuse does.
 * Nothing about it is random from one frame to the next: every shape comes from a hash of its place.
 */
const P = 4;
/** How deep the ice reaches at the turn's end, as a share of the screen's shorter side. */
const REACH = 0.085;

const hash = (a: number, b: number, c = 0): number => {
  let h = (a * 374761393 + b * 668265263 + c * 2147483647) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
/** Smooth noise along a line, 0 to 1, with a wavelength of `w` cells. */
const noise1 = (s: number, w: number, k: number): number => {
  const x = s / w, i = Math.floor(x), f = x - i, u = f * f * (3 - 2 * f);
  return hash(i, k) * (1 - u) + hash(i + 1, k) * u;
};

// Colours, as 0xAABBGGRR for the canvas's bytes (little-endian).
const rgba = (r: number, g: number, b: number, a: number) => ((Math.round(a * 255) << 24) | (b << 16) | (g << 8) | r) >>> 0;
const C = {
  line: rgba(38, 78, 120, 0.95),
  rim: rgba(236, 249, 255, 0.97),
  ice: rgba(188, 226, 246, 0.93),
  pack: rgba(156, 205, 234, 0.9),
  speck: rgba(222, 243, 252, 0.95),
  glint: rgba(255, 255, 255, 1),
  haze: rgba(170, 214, 240, 0.32),
  hazeFar: rgba(170, 214, 240, 0.16),
  crystal: rgba(232, 248, 255, 0.95),
  crystalEdge: rgba(70, 120, 165, 0.75),
  icicle: rgba(210, 238, 252, 0.96),
  icicleShade: rgba(120, 175, 214, 0.95),
};

type Ray = { dir: [number, number]; len: number };
interface Crystal extends Ray { x0: number; y0: number; shoots: (Ray & { at: number })[] }
interface Field { w: number; h: number; band: Int32Array; eff: Float32Array; crystals: Crystal[]; icicles: { x: number; len: number; w: number }[] }

/** The rim's shape for a canvas `w` x `h` cells: each cell near an edge and how far inside the ice's edge it lies. */
function fieldFor(w: number, h: number): Field {
  const max = Math.ceil(REACH * Math.min(w, h)) + 14, per = 2 * (w + h);
  const cells: number[] = [], effs: number[] = [];
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const dx = Math.min(x, w - 1 - x), dy = Math.min(y, h - 1 - y), d = Math.min(dx, dy);
      if (d > max) continue;
      // Where along the edge this cell is, so the rim's line wanders along it.
      const s = dy <= dx ? (y < h / 2 ? x : w + h + (w - x)) : (x < w / 2 ? w + h + w + (h - y) : w + y);
      const corner = Math.max(0, 1 - Math.hypot(dx, dy) / (0.2 * Math.min(w, h)));
      // The edge wanders either side of its line, by a long wave and a short one, and a cell's own grain.
      const e = d - corner * corner * 6 - 6 * (noise1(s % per, 23, 1) - 0.5) - 3 * (noise1(s % per, 7, 2) - 0.5) - 0.8 * hash(x, y, 3);
      cells.push(y * w + x);
      effs.push(e);
    }
  // Crystals: from points along the edges, growing inward at a slant, each with two or three side shoots.
  const crystals: Field['crystals'] = [];
  const along = (t: number): [number, number, number, number] => {
    const p = t * per;
    if (p < w) return [p, 0, 0, 1];
    if (p < w + h) return [w - 1, p - w, -1, 0];
    if (p < 2 * w + h) return [w - 1 - (p - w - h), h - 1, 0, -1];
    return [0, h - 1 - (p - 2 * w - h), 1, 0];
  };
  const n = Math.round(per / 30);
  for (let i = 0; i < n; i++) {
    const [x0, y0, nx, ny] = along((i + 0.3 + 0.4 * hash(i, 9)) / n);
    const ang = (hash(i, 10) - 0.5) * 1.1, len = 6 + 8 * hash(i, 11);
    const turn = (a2: number): [number, number] => [nx * Math.cos(a2) - ny * Math.sin(a2), nx * Math.sin(a2) + ny * Math.cos(a2)];
    crystals.push({ x0, y0, dir: turn(ang), len, shoots: [0, 1, 2].map((j) => ({ at: 0.3 + 0.2 * j, dir: turn(ang + (j % 2 ? 1 : -1)), len: len * (0.4 - 0.08 * j) })) });
  }
  // Icicles along the top edge.
  const icicles: Field['icicles'] = [];
  for (let x = 6; x < w - 6; x += 7 + Math.floor(9 * hash(x, 12))) icicles.push({ x, len: 0.5 + hash(x, 13), w: hash(x, 14) < 0.35 ? 3 : 2 });
  return { w, h, band: Int32Array.from(cells), eff: Float32Array.from(effs), crystals, icicles };
}

export function FrostRim() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const cv = ref.current, ctx = cv?.getContext('2d');
    if (!cv || !ctx) return;
    let field: Field | null = null, img: ImageData | null = null, raf = 0;
    const draw = (t: number) => {
      raf = requestAnimationFrame(draw);
      const w = Math.ceil(window.innerWidth / P), h = Math.ceil(window.innerHeight / P);
      if (!field || field.w !== w || field.h !== h) {
        cv.width = w; cv.height = h;
        field = fieldFor(w, h);
        img = ctx.createImageData(w, h);
      }
      const left = turnClock().secondsLeft ?? 0, frost = Math.min(1, Math.max(0, (3 - left) / 3));
      // The last second beats twice: the rim swells a little and the haze thickens.
      const beat = left < 1 ? Math.max(0, Math.cos(((1 - left) * 2 % 1) * Math.PI * 2)) ** 6 : 0;
      const R = (0.1 + 0.9 * frost) * REACH * Math.min(w, h) + beat * 2;
      const px = new Uint32Array(img!.data.buffer);
      px.fill(0);
      const { band, eff } = field;
      const tick = Math.floor(t / 140);
      for (let i = 0; i < band.length; i++) {
        const c = band[i], e = eff[i], d = R - e;
        if (d < -7) continue;
        const x = c % w, y = (c - x) / w;
        if (d < 0) { if ((x + y) % 2 === 0 && (d > -3.5 + beat * 2 || (x % 4 === 0 && y % 4 === 0))) px[c] = d > -3.5 ? C.haze : C.hazeFar; continue; }
        if (d < 1) px[c] = C.line;
        else if (d < 2.6) px[c] = C.rim;
        else if (d < 6) px[c] = hash(x, y, 5) < 0.04 ? C.speck : C.ice;
        else px[c] = hash(x, y, 6) < 0.06 ? C.speck : C.pack;
        if (d > 1.5 && hash(x, y, 7) < 0.012 && hash(x, y, tick) < 0.3) px[c] = C.glint;
      }
      // Crystals grow with the frost from the rim's edge inward, each with three side shoots.
      const grow = Math.min(1, Math.max(0, (frost - 0.15) * 1.4));
      const plot = (x0: number, y0: number, dir: [number, number], from: number, to: number) => {
        for (let k = Math.floor(from); k < to; k++) {
          const x = Math.round(x0 + dir[0] * k), y = Math.round(y0 + dir[1] * k);
          if (x < 0 || y < 0 || x >= w || y >= h) continue;
          px[y * w + x] = C.crystal;
          if (y + 1 < h && px[(y + 1) * w + x] !== C.crystal) px[(y + 1) * w + x] = C.crystalEdge;
        }
      };
      if (grow > 0) for (const cr of field.crystals) {
        const base = R * 0.55, reach = cr.len * grow;
        plot(cr.x0, cr.y0, cr.dir, base, base + reach);
        for (const sh of cr.shoots) {
          if (grow < sh.at) continue;
          const at = base + sh.at * reach;
          plot(cr.x0 + cr.dir[0] * at, cr.y0 + cr.dir[1] * at, sh.dir, 1, sh.len * (grow - sh.at) / (1 - sh.at) + 1);
        }
      }
      // Icicles from the top edge.
      for (const ic of field.icicles) {
        const len = Math.round(ic.len * R * 0.8);
        for (let y = 0; y < len; y++) {
          const k = 1 - y / Math.max(1, len), wd = Math.max(1, Math.round(ic.w * k + 0.4));
          for (let dx = 0; dx < wd; dx++) { const x = ic.x + dx; if (x < w && y < h) px[y * w + x] = dx === wd - 1 && wd > 1 ? C.icicleShade : C.icicle; }
        }
      }
      ctx.putImageData(img!, 0, 0);
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, []);
  return <canvas ref={ref} className="sk-frost-rim" aria-hidden="true" />;
}
