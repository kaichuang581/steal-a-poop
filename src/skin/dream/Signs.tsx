import type { CSSProperties, RefObject } from 'react';
import { FIELD } from '../../dream/dream';
import type { FenceView, StageLive } from './DreamStage';
import { FLIGHT } from './fly';
import { signHeight } from './frame';
import { isClose } from './run';
import { PLAN_M, projectDream, SIGNPOST } from './camera';
import { ART, drawnLift, screenX, SHEEP_ART, SHEEP_CENTRE, worldX } from './stage';
import type { DreamView } from './stage';

/**
 * The signs (docs/dream/02-layout-and-interface.md, section 6): each fence's board is HTML hung over its obstacle, on
 * a post the scenery draws. One board per fence in the queue of four; the dream's loop moves each to its fence.
 */
export const SLOTS = 4;

/**
 * A sign's board (Brian, 2026-11-29: "make the sign where u see the word better, i like the fence post but i dont like
 * the blue and orange thing also it has these weird 3 gaps on the sign"), the same in every world because it is the
 * thing you read. A board of two planks hung from the post's chains, in the post's own wood, nailed at its top corners,
 * with one line painted on it: the letters your word must start with in gold, then "…". When your word is taken the
 * rest of it is painted on after them in cream, letter by letter as the tiles arrive, and the "…" goes. No sunk
 * squares, no empty plank, no navy face and no ember outline.
 */
export function SignBoard({ view }: { view: FenceView }) {
  const must = view.letters.map((ch) => ch.toUpperCase());
  const rest = view.locked ? [...view.word.toUpperCase()].slice(must.length) : [];
  return (
    <div className="dr-sign" data-wrong={view.wrong || undefined} data-done={view.locked || undefined}>
      <div className="dr-sign-board">
        <i className="dr-sign-seam" />
        <i className="dr-sign-nail" data-side="l" /><i className="dr-sign-nail" data-side="r" />
        <div className="dr-sign-line" style={{ '--n': must.length + Math.max(1, rest.length) } as CSSProperties}>
          {must.map((ch, i) => <b key={`m${i}`} className="dr-sign-ch" data-must>{ch}</b>)}
          {view.locked
            ? rest.map((ch, i) => <b key={`r${i}`} className="dr-sign-ch dr-sign-ch--in" style={{ animationDelay: `${FLIGHT.ms + i * FLIGHT.stagger}ms` }}>{ch}</b>)
            : <b className="dr-sign-ch dr-sign-more" aria-hidden="true" />}
        </div>
      </div>
    </div>
  );
}

/** The signs' boards over the dream: one tag a slot, moved by `placeSigns`. */
export function Signs({ fences, tags, root }: { fences: readonly FenceView[]; tags: readonly RefObject<HTMLDivElement | null>[]; root: RefObject<HTMLDivElement | null> }) {
  return (
    <div ref={root} className="dr-tags dr-signs" aria-hidden="true">
      {tags.map((tag, slot) => { const f = fences.find((v) => v.index % SLOTS === slot); return <div key={slot} ref={tag} className="dr-tag dr-sign-tag" data-fence={f?.index}>{f && <SignBoard view={f} />}</div>; })}
    </div>
  );
}

/**
 * How high a sign hangs in a view: its board's top, CSS px above the ground line, so that the board's bottom clears
 * the standing sheep by a gap. The sheep leaps through that height, so a jumped fence's board gives way to it.
 */
export function signLayout(v: DreamView, ui: { u: number; phone: boolean }): { hang: number } {
  const gap = ui.phone ? 10 : 16 * ui.u, stand = ART * SHEEP_ART.hat * v.s;
  return { hang: stand + gap + signHeight(ui.phone, ui.u) };
}

const FW = FIELD.fenceW, near = FIELD.sheepX + FIELD.sheepW;
/**
 * A board's size, measured once for what it says: reading it every frame made the browser lay the page out again
 * each frame the sheep was near a sign.
 */
const sizes = new WeakMap<HTMLElement, { key: string; w: number; h: number }>();
function boardSize(board: HTMLElement): { w: number; h: number } {
  const key = `${board.textContent}|${board.hasAttribute('data-done')}`, was = sizes.get(board);
  if (was && was.key === key) return was;
  const now = { key, w: board.offsetWidth, h: board.offsetHeight };
  sizes.set(board, now);
  return now;
}
/**
 * The last guard of v3/08, section 5: whether the drawn sheep's box (its hat included, at its height in the leap) and
 * a board hung at `mid`, `top` overlap on screen, so the board fades to 35% while they do. The board's size is read
 * from the page only when the sheep is near it.
 */
function overSheep(L: StageLive, v: DreamView, mid: number, top: number, tag: HTMLElement): boolean {
  const x0 = screenX(v, SHEEP_CENTRE - ART * SHEEP_ART.tail), x1 = screenX(v, SHEEP_CENTRE + ART * SHEEP_ART.nose);
  if (Math.abs(mid - (x0 + x1) / 2) > (x1 - x0) / 2 + 200) return false;
  const lift = L.jumpAt === null ? 0 : drawnLift(L.t - L.jumpAt), board = tag.firstElementChild as HTMLElement | null;
  if (!board) return false;
  const { w, h } = boardSize(board), y0 = v.ground - (lift + ART * SHEEP_ART.hat) * v.s;
  return mid - w / 2 < x1 && mid + w / 2 > x0 && top < v.ground - lift * v.s && top + h > y0;
}
/**
 * One frame of the signs: moves each fence's board to the point the camera gives for its signpost's chain ends
 * (docs/dream/v3/08, section 5: hung level from 3.75 m, so the jumping sheep passes under it) and says what its fence
 * is doing (close, knocked, being leapt). Reads the run; writes only the DOM.
 */
export function placeSigns(L: StageLive, v: DreamView, tags: readonly RefObject<HTMLDivElement | null>[], state: string[]): void {
  const used = new Set<number>();
  for (const fe of L.fences) {
    const slot = fe.index % SLOTS, mid = worldX(fe.x + FW / 2) / PLAN_M;
    used.add(slot);
    const [x, y] = projectDream(v, mid + SIGNPOST.dx + SIGNPOST.hangX, SIGNPOST.hangY, SIGNPOST.z + SIGNPOST.hangZ);
    const tag = tags[slot].current;
    if (!tag) continue;
    tag.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`;
    const hit = fe.knockedAt !== null || (L.crashAt !== null && !fe.passed && !fe.jumped && fe.x < near && fe.x + FW > FIELD.sheepX);
    const close = isClose(fe) && !hit, clear = overSheep(L, v, x, y, tag), s = `${hit ? 'k' : ''}${close ? 'c' : ''}${clear ? 'j' : ''}`;
    if (state[slot] !== s) {
      state[slot] = s;
      tag.toggleAttribute('data-knock', hit);
      tag.toggleAttribute('data-close', close);
      tag.toggleAttribute('data-clear', clear);
    }
  }
  tags.forEach((tag, i) => { if (!used.has(i) && tag.current && state[i] !== 'off') { state[i] = 'off'; tag.current.style.transform = 'translate3d(-9999px, 0, 0)'; } });
}
