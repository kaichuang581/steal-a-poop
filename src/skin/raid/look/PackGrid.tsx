import type { ReactElement } from 'react';
import { PIXEL_GRIDS, PIXEL_LETTERS } from './pixels.gen';

/**
 * One of the look pack's pixel grids (docs/raid/look/data/pixel-art.json), drawn as square cells at a whole number of
 * CSS pixels each, never smoothed and never turned (06, section 8). Its letters' paints are the pack's; `X`, which the
 * pack names with each grid, is given by the caller (a token, so it follows the kit's colours). `flip` mirrors it.
 */
export function PackGrid({ name, px, x = 'currentColor', flip = false, className, label }: { name: string; px: number; x?: string; flip?: boolean; className?: string; label?: string }) {
  const g = PIXEL_GRIDS[name];
  const w = Math.max(...g.rows.map((r) => r.length)), h = g.rows.length;
  const rects: ReactElement[] = [];
  g.rows.forEach((row, y) => {
    for (let i = 0; i < row.length;) {
      const ch = row[i];
      let j = i + 1;
      while (j < row.length && row[j] === ch) j++;
      if (ch !== '.') {
        const fill = ch === 'X' ? x : PIXEL_LETTERS[ch]?.hex_in_the_pictures ?? x;
        rects.push(<rect key={`${y}-${i}`} x={flip ? w - j : i} y={y} width={j - i} height={1} fill={fill} />);
      }
      i = j;
    }
  });
  return (
    <svg className={className} width={w * px} height={h * px} viewBox={`0 0 ${w} ${h}`} shapeRendering="crispEdges"
      role={label ? 'img' : undefined} aria-label={label || undefined} aria-hidden={label ? undefined : true}>{rects}</svg>
  );
}
