import { PackGrid } from './look/PackGrid';

/**
 * Wolf Raid's icon: the look pack's own grids (docs/raid/look/06, section 8), in the 3D wolf's paints, so the icon and
 * the wolf are one animal. The portrait (16 x 16) where there is room for it at 3 px or more, else the small head
 * (11 x 9) at 2 px. Never smoothed. (It replaced the icon of 2026-12-03, assets/raid/wolf-head.png, at W7.)
 */
export function WolfHead({ box = 24, label = '' }: { box?: number; label?: string }) {
  return box >= 48
    ? <PackGrid name="wolf-portrait" px={Math.max(3, Math.min(4, Math.floor(box / 16)))} className="rd-wolf-head" label={label} />
    : <PackGrid name="wolf-head-small" px={2} className="rd-wolf-head" label={label} />;
}
