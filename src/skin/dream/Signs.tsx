import type { RefObject } from 'react';
import { FIELD } from '../../dream/dream';
import type { FenceView } from './DreamStage';
import type { Live } from './run';
import { PLAN_M, projectDream, SIGNPOST } from './camera';
import { worldX } from './stage';
import type { DreamView } from './stage';
import { SIGN_CELL, SIGN_Z, signSpan } from './world3d/signBoard';

/**
 * The signs: each fence's board is a voxel board hung from its signpost in the scene (world3d/signBoard.ts). Over each
 * lies an empty box of the same size on screen, which the flying tiles aim at and a counted sheep's star sets off from.
 * One box per fence in the queue of four; the dream's loop moves each to its fence.
 */
export const SLOTS = 4;

/** The boxes over the signs' boards: one a slot, moved by `placeSigns`. */
export function Signs({ fences, tags, root }: { fences: readonly FenceView[]; tags: readonly RefObject<HTMLDivElement | null>[]; root: RefObject<HTMLDivElement | null> }) {
  return (
    <div ref={root} className="dr-tags dr-signs" aria-hidden="true">
      {tags.map((tag, slot) => { const f = fences.find((v) => v.index % SLOTS === slot); return <div key={slot} ref={tag} className="dr-tag dr-sign-tag" data-fence={f?.index} />; })}
    </div>
  );
}

const FW = FIELD.fenceW;
/**
 * One frame of the signs: each fence's box goes where the camera puts its board's face, at the board's size.
 * Reads the run; writes only the DOM, and a box's size only when it changes.
 */
export function placeSigns(L: Live, v: DreamView, tags: readonly RefObject<HTMLDivElement | null>[], state: string[]): void {
  const used = new Set<number>();
  for (const fe of L.fences) {
    const slot = fe.index % SLOTS, tag = tags[slot].current;
    used.add(slot);
    if (!tag) continue;
    const s = signSpan(fe.f.letters.length), x = worldX(fe.x + FW / 2) / PLAN_M + SIGNPOST.dx, z = SIGNPOST.z + SIGN_Z.front * SIGN_CELL;
    const [ax, ay] = projectDream(v, x + s.x0 * SIGN_CELL, s.y1 * SIGN_CELL, z), [bx, by] = projectDream(v, x + s.x1 * SIGN_CELL, s.y0 * SIGN_CELL, z);
    tag.style.transform = `translate3d(${ax.toFixed(1)}px, ${ay.toFixed(1)}px, 0)`;
    const size = `${Math.round(bx - ax)}x${Math.round(by - ay)}`;
    if (state[slot] !== size) {
      state[slot] = size;
      tag.style.width = `${Math.round(bx - ax)}px`;
      tag.style.height = `${Math.round(by - ay)}px`;
    }
  }
  tags.forEach((tag, i) => { if (!used.has(i) && tag.current && state[i] !== 'off') { state[i] = 'off'; tag.current.style.transform = 'translate3d(-9999px, 0, 0)'; } });
}
