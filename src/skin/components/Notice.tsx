import type { CSSProperties, ReactNode } from 'react';
import './callout.css';

export type NoticeTone = 'wood' | 'ice' | 'cold' | 'gold';

/**
 * A moment over the table (time's up, a freeze, a pass, a new letter, whose turn it is, the winner): a ribbon cut into
 * the boards' stepped V at both ends, in the moment's colour (callout.css; Brian, 2026-11-29: "the event popups also
 * look really low effort"). Night for news, lantern for yours and the winner's, barn red bursting from a star for time's
 * up, frost for a freeze. Its picture stands in a square badge over the left end; `letter` stands in a wool tile at the
 * right end (a new letter); the line under it is a small dark label. `ms`, when given, is how long it is up: it shuts
 * itself in the last 200 ms. `snow` is kept for callers and draws nothing.
 */
export function Notice({ tone = 'wood', icon, title, sub, size = 'md', className, letter, ms }: {
  tone?: NoticeTone; icon?: ReactNode; title: ReactNode; sub?: ReactNode; size?: 'sm' | 'md' | 'lg'; snow?: boolean; className?: string;
  letter?: string; ms?: number;
}) {
  return (
    <div className={`sk-callout hm rc sk-callout-${tone} sk-callout-${size} ${className ?? ''}`} data-badge={icon ? '' : undefined}
      style={ms ? ({ '--ms': `${ms}ms` } as CSSProperties) : undefined} role="status">
      <div className="sk-callout-ribbon">
        <i className="sk-callout-face" aria-hidden="true"><i className="sk-callout-shine" /></i>
        {icon && <span className="sk-callout-badge" aria-hidden="true">{icon}</span>}
        <span>{title}</span>
        {letter && <b className="sk-callout-tile">{letter}</b>}
      </div>
      {sub && <span className="sk-callout-sub">{sub}</span>}
    </div>
  );
}
