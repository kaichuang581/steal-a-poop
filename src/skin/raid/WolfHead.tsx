import wolf from '../assets/raid/wolf-head.png?no-inline';
import { PackGrid } from './look/PackGrid';
import { LOOK2 } from './look/switch';

/** The wolf head's own size, in art pixels (src/skin/assets/raid/wolf-head.png, drawn by tools/art/wolfHead.py). */
export const WOLF_W = 24;
export const WOLF_H = 22;

/**
 * Wolf Raid's icon (Brian, 2026-12-03: "make a wolf head icon"): a front-on grey wolf drawn to the rules of his six
 * animal heads (one-pixel dark outline, three tones of fur, small eyes, a pale muzzle), shown at the largest whole
 * multiple of its own pixels that fits `box` CSS pixels, never smoothed. Never under 1x (24 x 22).
 */
export function WolfHead({ box = 24, label = '' }: { box?: number; label?: string }) {
  // The new look (docs/raid/look/06, section 8): the pack's own grids, in the 3D wolf's paints, so the two are one
  // animal. The portrait (16 x 16) where there is room for it at 3 px or more, else the small head (11 x 9) at 2 px.
  if (LOOK2) return box >= 48
    ? <PackGrid name="wolf-portrait" px={Math.max(3, Math.min(4, Math.floor(box / 16)))} className="rd-wolf-head" label={label} />
    : <PackGrid name="wolf-head-small" px={2} className="rd-wolf-head" label={label} />;
  const k = Math.max(1, Math.floor(box / WOLF_W));
  return (
    <img src={wolf} width={WOLF_W * k} height={WOLF_H * k} alt={label} aria-hidden={label ? undefined : true}
      draggable={false} className="rd-wolf-head" style={{ imageRendering: 'pixelated' }} />
  );
}
