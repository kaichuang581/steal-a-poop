import { Fragment, useEffect, useRef, useState } from 'react';
import { turnClock } from '../model/turnClock';
import { useStore } from '../../state/store';
import { foldAccents } from '../../lib/lang';
import type { MouseEvent } from 'react';
import type { MessageView } from '../model/types';
import { BookIcon } from './Icons';
import { Tile } from '../kit';
import { IconSlab } from '../kit/modern';
import { PassIcon } from './PixelIcons';
import { MessageSlip } from './MessageSlip';
import { WolfHead } from '../raid/WolfHead';
import { PackGrid } from '../raid/look/PackGrid';
import { LOOK2 } from '../raid/look/switch';
import { SheepHead } from '../rooms/penArt';
import './hud-overlays.css';

interface Props {
  letter: string;
  typed: string;
  /** Your turn (Play enabled). */
  myTurn: boolean;
  /** Whose turn it is (for the "waiting" line). */
  turnName: string;
  onChange: (v: string) => void;
  /** Plays your word on your turn. */
  onSubmit: () => void;
  message: MessageView | null;
  /** Tutorial: a Hint book and its word ideas. */
  hints?: { ideas: string[]; onHint: () => void; onPick: (w: string) => void };
  /** This round's rule (its twist), shown beside the letter all round; `broken` when the word being typed breaks it. */
  rule?: { text: string; broken: boolean };
  /** Changes when the turn changes, to refocus the input. */
  turnKey: number | undefined;
  /** Changes each time one of your words is accepted: the strip flashes. */
  acceptKey: number;
  /** You are out (frozen): the strip says so and takes no input. */
  out: boolean;
  /** Hand the bomb to the next sheep; only given when you can pass this round. */
  onPass?: () => void;
  /** A Wolf Raid is on: the bar is the race's (see `RaidBar`). */
  raid?: RaidBar;
  /** Nothing to type and nothing to read here for now (a raid's result, choice and fleece): the bar keeps its place, unseen. */
  hidden?: boolean;
}

/**
 * A Wolf Raid in the word bar (raid/RaidBoard.tsx owns the rest of the raid's words). Before the race the key reads "?"
 * until the raid letter is shown; through the race the key is the letter your next word must start with, your chain is
 * laid out over it (the newest word's last letter lit: it is that letter), and the fuse is the race's clock: the wolf
 * runs along it at a sheep as the time burns away, the seconds beside it.
 */
export interface RaidBar {
  /** 'ready': the wolf is at the doors and the race has not begun. 'race': every word typed joins your chain. */
  stage: 'ready' | 'race';
  /** False until the raid letter is shown. */
  letterShown: boolean;
  /** Your chain so far, oldest first. */
  chain: readonly string[];
  /** The race on the game's own clock, ms. */
  startsAt: number;
  endsAt: number;
}

/** How many of the chain's newest words are laid out; older ones are counted in a "+N". */
const TRAIL = 3;

const keep = (e: MouseEvent) => e.preventDefault(); // buttons never take focus from the input

/**
 * The word bar: floating letters (chosen from the mockups, 2026-11-07). What the word needs on a line above (it starts
 * with the chain letter), the typed word in big white Fraunces letters floating over the barn with an ink shadow, a line
 * under it, and the Enter key as a small dark label that is Play on your turn. Small words in Nunito, small buttons
 * Home's slab (hud-overlays.css; Brian, 2026-11-23: no hand font, no paper).
 */
export function InputStrip({ letter, typed, myTurn, turnName, onChange, onSubmit, message, hints, turnKey, acceptKey, out, onPass, rule, raid, hidden = false }: Props) {
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => ref.current?.focus(), [turnKey]);
  // Unseen, the field cannot hold the keyboard: it takes it back the moment the bar is shown again.
  useEffect(() => { if (!hidden) ref.current?.focus(); }, [hidden]);
  const [flash, setFlash] = useState(false);
  useEffect(() => {
    if (!acceptKey) return;
    setFlash(true);
    const id = setTimeout(() => setFlash(false), 650);
    return () => clearTimeout(id);
  }, [acceptKey]);
  const L = raid && !raid.letterShown ? '?' : letter.toUpperCase();
  const letters = [...typed.trim()];
  const mode = out ? 'out' : myTurn ? 'mine' : 'wait';
  // The fuse under your word burns down with your turn's clock, read as it draws (no render a frame), ember in the
  // last three seconds.
  const fuse = useRef<HTMLSpanElement>(null);
  const track = useRef<HTMLSpanElement>(null), secs = useRef<HTMLElement>(null);
  const racing = raid?.stage === 'race', raceFrom = raid?.startsAt ?? 0, raceTo = raid?.endsAt ?? 0, inRaid = !!raid;
  useEffect(() => {
    const el = fuse.current;
    if (!el) return;
    let raf = 0;
    if (inRaid) {
      // The race's clock, on the game's own: whole until the race starts, then burning down to its end.
      let said = '';
      const draw = () => {
        const now = useStore.getState().now, ms = raceTo - Math.max(now, raceFrom);
        const left = racing ? Math.max(0, Math.min(1, ms / Math.max(1, raceTo - raceFrom))) : 1;
        for (const e of [el, track.current]) e?.style.setProperty('--left', left.toFixed(4));
        const low = racing && ms <= 3000;
        el.toggleAttribute('data-low', low);
        track.current?.toggleAttribute('data-low', low);
        const text = String(Math.max(0, Math.ceil(ms / 1000)));
        if (secs.current && text !== said) { said = text; secs.current.textContent = text; }
        raf = requestAnimationFrame(draw);
      };
      raf = requestAnimationFrame(draw);
      return () => cancelAnimationFrame(raf);
    }
    if (mode !== 'mine') { el.style.setProperty('--left', '1'); el.removeAttribute('data-low'); return; }
    const draw = () => {
      const { secondsLeft, fraction } = turnClock();
      el.style.setProperty('--left', String(Math.max(0, Math.min(1, fraction)).toFixed(4)));
      el.toggleAttribute('data-low', secondsLeft !== null && secondsLeft <= 3);
      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [mode, turnKey, inRaid, racing, raceFrom, raceTo]);
  const chain = raid?.chain ?? [], shown = chain.slice(-TRAIL), more = chain.length - shown.length;
  const prompt = {
    mine: <>Your turn: type a word starting with <b>{L}</b> and press Enter</>,
    wait: raid ? <>A wolf is at the doors. Get ready to chain words</> : <>{`${turnName}’s turn. Get ready`}</>,
    out: <>You’re frozen solid: out of wool. Watch who’s the last sheep standing</>,
  }[mode];
  const placeholder = { mine: 'type your word…', wait: raid && !raid.letterShown ? 'get ready…' : 'type ahead…', out: '' }[mode];
  return (
    <div className="sk-input hm rc px-2 pb-[max(12px,env(safe-area-inset-bottom))] pt-1 sm:px-4" data-hidden={hidden || undefined} data-raid={raid?.stage} aria-hidden={hidden || undefined}>
      <div className="mx-auto max-w-3xl">
        <MessageSlip message={message} />
        {hints && hints.ideas.length > 0 && (
          <div className="md-card hm rc sk-pop sk-ideas" data-tone="lantern" aria-label="Word ideas">
            <span className="sk-ideas-try"><BookIcon size={16} /> try:</span>
            {hints.ideas.map((w) => (
              <button key={w} onMouseDown={keep} onClick={() => hints.onPick(w)} className="sk-idea" aria-label={w}>
                {[...w].map((ch, i) => <Tile key={i} size="mini">{ch.toUpperCase()}</Tile>)}
              </button>
            ))}
          </div>
        )}
        {/* On your own turn the line under it already says it all, and in a raid the alarm band does; the prompt stays for the screen reader. */}
        <p className={`sk-input-prompt ${mode === 'mine' || (raid && !out) ? 'sr-only' : ''}`} aria-live="polite" data-mode={mode}>{prompt}</p>
        {/* Floating letters: no box. The chain letter above, the word big over the barn, Enter's key below. */}
        <div className={`sk-input-bar kit-float ${flash ? 'sk-accept-flash' : ''}`} data-mode={mode} data-tour="input"
          onMouseDown={(e) => { if ((e.target as HTMLElement).tagName !== 'BUTTON') { e.preventDefault(); ref.current?.focus(); } }}>
          {/* A raid's race: your chain so far over the bar, the newest word last, its last letter lit (the next word starts
              with it). The row keeps its height from the race's first moment, so nothing moves when the first word lands. */}
          {racing && !out && (
            <ol className="sk-raid-trail" aria-label="Your chain">
              {more > 0 && <li className="sk-raid-more">{`+${more}`}</li>}
              {shown.map((w, i) => LOOK2 ? (
                // The new look: each word's first and last letters lit, a chain link between two words, so the row reads
                // as the rule it follows (docs/raid/look/06, section 2).
                <Fragment key={more + i}>
                  {i > 0 && <li className="sk-raid-link" aria-hidden="true"><PackGrid name="chain-link" px={2} x="var(--hm-frost)" /></li>}
                  <li className="sk-raid-word" data-new={i === shown.length - 1 || undefined}><b>{w.slice(0, 1).toUpperCase()}</b>{w.slice(1, -1).toUpperCase()}{w.length > 1 && <b>{w.slice(-1).toUpperCase()}</b>}</li>
                </Fragment>
              ) : (
                <li key={more + i} className="sk-raid-word" data-new={i === shown.length - 1 || undefined}>{w.slice(0, -1).toUpperCase()}<b>{w.slice(-1).toUpperCase()}</b></li>
              ))}
            </ol>
          )}
          <p className="kit-float-need">
            <small>{raid && LOOK2 ? 'Starts with' : 'starts with'}</small>
            <span key={raid ? L : 'key'} className="kit-float-chain sk-input-letter sk-chain-tile" data-mode={raid?.stage === 'ready' && raid.letterShown ? 'mine' : mode} data-flip={raid && L !== '?' ? '' : undefined} title="Starts with">{L}</span>
            {rule && !raid && <span className="sk-rule" data-broken={rule.broken || undefined} title="This round's rule">{rule.text}</span>}
            {racing && !out && <span key={chain.length} className="sk-rule sk-raid-count" title="Your chain">{`Chain ${chain.length}`}</span>}
          </p>
          {/* The typed word, letter by letter, as well as in the speech bubble over your sheep; the real input sits on top, invisible, so typing, pasting and phone
              keyboards all work as usual. The first letter is gold when it fits the chain, red when it does not. */}
          <div className="kit-float-word sk-input-tiles" style={{ '--len': Math.max(6, letters.length) } as React.CSSProperties}>
            {letters.length ? letters.map((ch, i) => (
              // Until a raid's letter is shown, a word typed ahead is not marked right or wrong: that would give it away.
              <span key={i} className="sk-type-tile"
                data-hit={i === 0 && L !== '?' && ch.toLowerCase() === letter.toLowerCase() ? '' : undefined}
                data-miss={i === 0 && L !== '?' && ch.toLowerCase() !== letter.toLowerCase() ? '' : undefined}
                data-first={i === 0 && L !== '?' ? (ch.toLowerCase() === letter.toLowerCase() ? 'ok' : 'bad') : undefined}>{ch.toUpperCase()}</span>
            )) : mode === 'mine' ? <span className="sk-ghost" aria-hidden="true">{L}</span> : placeholder ? <span className="kit-float-ph sk-input-placeholder">{placeholder}</span> : null}
            {!out && <span className="sk-type-caret" aria-hidden="true" />}
            <input
              ref={ref}
              value={typed}
              disabled={out}
              onChange={(e) => onChange(foldAccents(e.target.value).replace(/[^a-zA-Z]/g, ''))}
              onKeyDown={(e) => { if (e.key === 'Enter') onSubmit(); }}
              onBlur={(e) => {
                if (!e.relatedTarget) requestAnimationFrame(() => ref.current?.focus());
              }}
              autoFocus
              autoCapitalize="off" autoCorrect="off" autoComplete="off" spellCheck={false}
              enterKeyHint="send" maxLength={30}
              aria-label={`Type a word starting with ${L}`}
              className="sk-input-ghost"
            />
          </div>
          {raid ? (
            // The race's clock: the fuse, the wolf at its burning end running at the sheep, the seconds beside it.
            <span ref={track} className="sk-fuse-raid" data-stage={raid.stage} role="timer" aria-label="Wolf raid">
              <span className="sk-fuse-sheep" aria-hidden="true"><SheepHead px={3} /></span>
              <span ref={fuse} className="kit-float-rule sk-fuse" data-mode="mine" aria-hidden="true"><i /></span>
              <span className="sk-fuse-wolf" aria-hidden="true"><WolfHead /></span>
              <b ref={secs} className="sk-fuse-secs" />
            </span>
          ) : <span ref={fuse} className="kit-float-rule sk-fuse" data-mode={mode} aria-hidden="true"><i /></span>}
          <div className="kit-float-row hm">
            {onPass && myTurn && (
              <IconSlab onMouseDown={keep} onClick={onPass} aria-label="Pass the bomb" title="Pass the bomb" className="sk-input-hint"><PassIcon size={20} /></IconSlab>
            )}
            {hints && (
              <IconSlab onMouseDown={keep} onClick={hints.onHint} disabled={!myTurn} aria-label="Hint" className="sk-input-hint"><BookIcon size={20} /></IconSlab>
            )}
            <button type="button" onMouseDown={keep} onClick={onSubmit} disabled={!myTurn} className="kit-float-go sk-input-go" aria-label="Play"><b>Enter</b> to play</button>
          </div>
        </div>
      </div>
    </div>
  );
}
