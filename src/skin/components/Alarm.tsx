import { useCallback, useEffect, useRef, useState } from 'react';
import type { CSSProperties, ReactNode } from 'react';
import { AlarmArt } from './eventArt';
import './hud-overlays.css';
import './alarm.css';

export type AlarmTone = 'speed' | 'twist' | 'raid';

export interface AlarmSpec {
  id: number;
  tone: AlarmTone;
  /** The small line over the title: what kind of alarm this is ("Round 3: faster", "Round 2: new rule"). */
  label: string;
  title: ReactNode;
  sub?: ReactNode;
  /** How long it stays up; the queue's default otherwise. */
  ms?: number;
}

/**
 * The alarm band, dropped in over the table for the moments that change the game's rules on the spot: faster turns
 * and a new rule (alarm.css; Brian, 2026-11-29: "the event popups also look really low effort"). It opens from a line
 * in a flash, a strip of chevrons runs along each edge in its colour, its picture stands in a badge beside the words,
 * the news is set big, a light sweeps across once, and it shuts back to a line as its time runs out (`ms`).
 *
 * `raid` is the wolf's (raid/RaidBoard.tsx): barn red, the strips are claw marks raked along its edges, and it opens
 * with no flash (the barn has just gone dark). `badge` puts another picture in the badge (the wolf's head); `aside`
 * stands at the row's right end (the raid letter's tile).
 */
const CHEVRONS = Array.from({ length: 80 }, (_, i) => <b key={i} />);
export function Alarm({ tone, label, title, sub, compact = false, ms = 2600, badge, aside }: Omit<AlarmSpec, 'id'> & { compact?: boolean; badge?: ReactNode; aside?: ReactNode }) {
  return (
    <div className={`kit-alarm hm rc kit-alarm-${tone} ${compact ? 'kit-alarm-compact' : ''}`} role="alert" style={{ '--ms': `${ms}ms` } as CSSProperties}>
      <div className="kit-alarm-band">
        <i className="kit-alarm-chevrons" data-edge="top" aria-hidden="true">{CHEVRONS}</i>
        <i className="kit-alarm-chevrons" data-edge="bottom" aria-hidden="true">{CHEVRONS}</i>
        <i className="kit-alarm-shine" aria-hidden="true" />
        <div className="kit-alarm-row">
          <span className="kit-alarm-badge" aria-hidden="true">{badge ?? (tone !== 'raid' && <AlarmArt tone={tone} px={compact ? 2 : 4} />)}</span>
          <div className="kit-alarm-text">
            <span className="kit-alarm-label">{label}</span>
            <span className="kit-alarm-title">{title}</span>
            {sub && <span className="kit-alarm-sub">{sub}</span>}
          </div>
          {aside && <div className="kit-alarm-aside">{aside}</div>}
        </div>
      </div>
    </div>
  );
}

/** An alarm still waiting after this long is old news (a backgrounded tab catching up): it is dropped, not shown. */
const STALE_MS = 6000;
/** The most alarms that can wait their turn; older ones are dropped first. */
const MAX_QUEUE = 3;

/**
 * One alarm at a time: pushes queue up and show one after the other, each for its own time (or `defaultMs`), so a
 * round's "faster" and "new rule" never pile on top of each other. `clear` drops the lot (the game ended).
 */
export function useAlarms(defaultMs = 2600): [AlarmSpec | null, (a: Omit<AlarmSpec, 'id'>) => void, () => void] {
  const [current, setCurrent] = useState<AlarmSpec | null>(null);
  const queue = useRef<(AlarmSpec & { queuedAt: number })[]>([]);
  const showing = useRef(false);
  const timer = useRef(0);
  const show = useCallback(() => {
    let next = queue.current.shift();
    while (next && performance.now() - next.queuedAt > STALE_MS) next = queue.current.shift();
    if (!next) {
      showing.current = false;
      setCurrent(null);
      return;
    }
    showing.current = true;
    setCurrent(next);
    timer.current = window.setTimeout(show, next.ms ?? defaultMs);
  }, [defaultMs]);
  const push = useCallback((a: Omit<AlarmSpec, 'id'>) => {
    queue.current.push({ ...a, id: Math.random(), queuedAt: performance.now() });
    if (queue.current.length > MAX_QUEUE) queue.current.splice(0, queue.current.length - MAX_QUEUE);
    if (!showing.current) show();
  }, [show]);
  const clear = useCallback(() => {
    queue.current = [];
    window.clearTimeout(timer.current);
    showing.current = false;
    setCurrent(null);
  }, []);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  return [current, push, clear];
}
