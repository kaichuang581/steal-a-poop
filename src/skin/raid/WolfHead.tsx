import wolf from '../assets/raid/wolf-head.png?no-inline';

/** The wolf head's own size, in art pixels (src/skin/assets/raid/wolf-head.png, drawn by tools/art/wolfHead.py). */
export const WOLF_W = 24;
export const WOLF_H = 22;

/**
 * Wolf Raid's icon (Brian, 2026-12-03: "make a wolf head icon"): a front-on grey wolf drawn to the rules of his six
 * animal heads (one-pixel dark outline, three tones of fur, small eyes, a pale muzzle), shown at the largest whole
 * multiple of its own pixels that fits `box` CSS pixels, never smoothed. Never under 1x (24 x 22).
 */
export function WolfHead({ box = 24, label = '' }: { box?: number; label?: string }) {
  const k = Math.max(1, Math.floor(box / WOLF_W));
  return (
    <img src={wolf} width={WOLF_W * k} height={WOLF_H * k} alt={label} aria-hidden={label ? undefined : true}
      draggable={false} className="rd-wolf-head" style={{ imageRendering: 'pixelated' }} />
  );
}
