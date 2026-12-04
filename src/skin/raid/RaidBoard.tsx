import { useEffect, useRef, useState } from 'react';
import { raidGrowl, raidHeart, raidHowl, raidHush, raidTick } from '../../audio/sound';
import { LOOK2 } from './look/switch';
import { useStore } from '../../state/store';
import { CHOICE_SECONDS, LETTER_REVEAL_MS, WOOL_PROTECT_AT } from '../../engine/raid/raidConfig';
import type { RaidState } from '../../engine/raid/types';
import type { GameState } from '../../engine/types';
import { Alarm } from '../components/Alarm';
import { Notice } from '../components/Notice';
import { PixelHead } from '../avatars/AvatarIcon';
import { WolfHead } from './WolfHead';
import { HOWL_AT } from './wolfAct';
import './raid.css';
import './look/look.css';
import { PackGrid } from './look/PackGrid';

/**
 * Wolf Raid's words on the screen, in the table's own pieces (Brian, 2026-12-03: "heavily refine the wolf raid ...
 * make sure ur being cohesive"). Nothing here is a board of its own any more:
 *
 * - the warning is the table's alarm band in the wolf's tone (components/Alarm.tsx, `raid`): claw marks along its
 *   edges, the wolf's head in its badge, the raid letter turned over at its right end;
 * - the race is typed in the word bar, which shows your chain and the race's clock (InputStrip `raid`), and counted
 *   on every sheep's name tag, the leader's lit (PaintedGame, NamePlate `trail`);
 * - the winner is named on a ribbon (components/Notice.tsx), and theirs to choose from is a row of cards where the
 *   word bar was: each sheep's head, name and wool, a number key on each, the ones on their last wool put aside.
 *
 * The fleece itself is the table's (RaidWolf, and its banner in PaintedGame). Nothing here decides anything: it shows
 * `game.raid`, makes the raid's sounds on its clock, and sends the choice through the store's `act`. It renders when
 * something it shows changes, never every frame: what moves with the clock is drawn by its own frame loop.
 */
export function RaidBoard({ game, mySeat, name, avatar, phone = false, looking }: {
  game: GameState; mySeat: number; name: (seat: number) => string; avatar: (seat: number) => string | null; phone?: boolean;
  /** The sheep under the pointer or the key focus in the pick row, for the wolf to look at (the new look). */
  looking?: { current: number | null };
}) {
  const raid = game.raid!;
  const act = useStore((s) => s.act);
  const choosing = raid.phase === 'choose' && raid.winner === mySeat;
  // Number keys choose, as the cards are numbered.
  useEffect(() => {
    if (!choosing) return;
    const onKey = (e: KeyboardEvent) => {
      const k = Number(e.key);
      if (!Number.isInteger(k) || k < 1 || k > raid.eligible.length) return;
      e.preventDefault();
      e.stopPropagation();
      void act({ type: 'raidChoose', seat: mySeat, target: raid.eligible[k - 1] });
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [choosing, raid.eligible, mySeat, act]);

  // The sounds. As the raid begins the light goes with a thump and the wolf howls as it lifts its head in the doors;
  // the music steps back for as long as it is in the barn. Under the race a heart beats, quicker as the clock runs
  // down; the last three seconds are knocked on wood and the wolf growls.
  const up = useStore((s) => s.now >= raid.startedAt);
  const warn = raid.raceStartsAt - raid.startedAt;
  // The new look's howl starts as the head reaches the top: 1,000 ms of its 1,600 ms clip (docs/raid/look/04, section 8).
  useEffect(() => { if (up) raidHowl(LOOK2 ? (warn / 1000) * (1000 / 1600) : (warn / 1000) * HOWL_AT); }, [up, raid.startedAt, warn]);
  const second = useStore((s) => Math.floor(s.now / 1000));
  useEffect(() => { if (up) raidHush(); }, [up, second]);
  // A beat every 860 ms at first and every 430 at the end: the beat's number is counted from the race's start.
  const beat = useStore((s) => {
    if (raid.phase !== 'race' || s.now < raid.raceStartsAt || s.now > raid.raceEndsAt) return -1;
    const gone = (s.now - raid.raceStartsAt) / Math.max(1, raid.raceEndsAt - raid.raceStartsAt);
    return Math.floor((gone + gone * gone * 0.5) * ((raid.raceEndsAt - raid.raceStartsAt) / 860));
  });
  const beaten = useRef(-1);
  useEffect(() => {
    if (beat < 0 || beat === beaten.current) return;
    beaten.current = beat;
    const s = useStore.getState();
    raidHeart(Math.max(0, Math.min(1, (s.now - raid.raceStartsAt) / Math.max(1, raid.raceEndsAt - raid.raceStartsAt))));
  }, [beat, raid.raceStartsAt, raid.raceEndsAt]);
  const lastSecond = useStore((s) => (raid.phase === 'race' ? Math.ceil((raid.raceEndsAt - s.now) / 1000) : 0));
  const ticked = useRef(0);
  useEffect(() => {
    if (lastSecond >= 1 && lastSecond <= 3 && ticked.current !== lastSecond) { ticked.current = lastSecond; raidTick(lastSecond); if (lastSecond === 3) raidGrowl(1.1); }
  }, [lastSecond]);
  const letterShown = useStore((s) => s.now - raid.startedAt >= LETTER_REVEAL_MS);

  if (!up) return null;

  if (raid.phase === 'warning') {
    return (
      <div className="rd-top" data-phone={phone || undefined}>
        <Alarm tone="raid" compact={phone} ms={warn} label="Wolf raid" title="A wolf is at the doors!" sub="Chain words. The longest chain fleeces a rival"
          badge={<WolfHead box={phone ? 48 : 72} />}
          aside={(
            // The letter's place is kept from the start, so nothing moves when it is turned over.
            <span className="rd-letter" data-on={letterShown || undefined}>
              <span className="rd-slot">{letterShown && <b className="rd-tile">{raid.letter.toUpperCase()}</b>}</span>
              <small>Raid letter</small>
            </span>
          )} />
        {LOOK2 && !phone && <>
          <span className="rd-rake" data-side="l" style={{ ['--ms' as string]: `${warn}ms` }}><PackGrid name="claw-rake" px={3} x="var(--hm-ember)" /></span>
          <span className="rd-rake" data-side="r" style={{ ['--ms' as string]: `${warn}ms` }}><PackGrid name="claw-rake" px={3} x="var(--hm-ember)" flip /></span>
        </>}
      </div>
    );
  }

  // The winner's ribbon stays through the result and the choice; a raid nobody won is said as the wolf goes (PaintedGame).
  if ((raid.phase === 'result' || raid.phase === 'choose') && raid.winner !== null) {
    const mine = raid.winner === mySeat, n = raid.entries.find((e) => e.seat === raid.winner)?.words.length ?? 0;
    return (
      <>
        <div className="rd-top rd-top--ribbon" data-phone={phone || undefined}>
          <Notice tone={mine ? 'gold' : 'wood'} size={phone ? 'md' : 'lg'} icon={<WolfHead />}
            title={mine ? 'You won the raid!' : `${name(raid.winner)} won the raid!`}
            sub={raid.phase === 'choose' && !mine ? `${name(raid.winner)} is choosing…` : `A chain of ${n}`} />
        </div>
        {choosing && <Choose raid={raid} game={game} mySeat={mySeat} name={name} avatar={avatar} phone={phone} looking={looking} onPick={(t) => void act({ type: 'raidChoose', seat: mySeat, target: t })} />}
      </>
    );
  }
  return null;
}

/** Who is ahead: the longest chain, and of equal chains the one that got there first (the raid's own rule). */
export function raidLeader(raid: RaidState): number | null {
  let best: RaidState['entries'][number] | null = null;
  for (const e of raid.entries) {
    if (!e.words.length) continue;
    if (!best || e.words.length > best.words.length || (e.words.length === best.words.length && (e.reachedAt ?? Infinity) < (best.reachedAt ?? Infinity))) best = e;
  }
  return best ? best.seat : null;
}

/**
 * The winner's choice, where the word bar was: a card for every other sheep still at the table (its head, its name,
 * its wool), the ones that can be chosen numbered for the keyboard, the ones on their last wool put aside. Under them
 * the choice's own clock burns down as the word bar's fuse does; when it runs out the raid chooses (the engine's rule).
 */
function Choose({ raid, game, mySeat, name, avatar, phone, onPick, looking }: {
  raid: RaidState; game: GameState; mySeat: number; name: (seat: number) => string; avatar: (seat: number) => string | null; phone: boolean; onPick: (seat: number) => void;
  looking?: { current: number | null };
}) {
  useEffect(() => () => { if (looking) looking.current = null; }, [looking]);
  const point = (seat: number | null) => () => { if (looking) looking.current = seat; };
  const rest = raid.sheep.filter((s) => s.seat !== mySeat && !s.gone);
  const fuse = useRef<HTMLSpanElement>(null), secs = useRef<HTMLElement>(null);
  const ends = raid.phaseEndsAt;
  useEffect(() => {
    let raf = 0, said = '';
    const draw = () => {
      const ms = Math.max(0, ends - useStore.getState().now);
      fuse.current?.style.setProperty('--left', Math.min(1, ms / (CHOICE_SECONDS * 1000)).toFixed(4));
      const text = String(Math.ceil(ms / 1000));
      if (secs.current && text !== said) { said = text; secs.current.textContent = text; }
      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [ends]);
  const max = Math.max(...game.players.map((p) => p.lives), 1);
  if (LOOK2) return <EarTags raid={raid} game={game} mySeat={mySeat} name={name} avatar={avatar} phone={phone} onPick={onPick} point={point} fuse={fuse} secs={secs} />;
  return (
    <div className="rd-choose hm rc" role="group" aria-label="Choose a sheep to fleece" data-many={rest.length > 5 || undefined}>
      <p className="rd-choose-ask">Choose a sheep to fleece</p>
      <div className="rd-cards">
        {rest.map((s) => {
          const k = raid.eligible.indexOf(s.seat), open = k >= 0, lives = game.players[s.seat].lives;
          return (
            <button key={s.seat} type="button" className="rd-card hm-slab hm-slab--night" disabled={!open} onClick={() => onPick(s.seat)}
              onPointerEnter={point(s.seat)} onPointerLeave={point(null)} onFocus={point(s.seat)} onBlur={point(null)}
              aria-label={open ? `${k + 1}  ${name(s.seat)} (${lives} wool)` : `${name(s.seat)}: protected (last wool)`}>
              {open && <kbd className="rd-card-key" aria-hidden="true">{k + 1}</kbd>}
              <span className="rd-card-head" aria-hidden="true"><PixelHead id={avatar(s.seat) ?? 'sheep'} box={phone ? 24 : 48} /></span>
              <b className="rd-card-name" aria-hidden="true">{name(s.seat)}</b>
              {open
                ? <span className="np-lives rd-card-wool" aria-hidden="true">{Array.from({ length: Math.max(max, lives) }, (_, i) => <i key={i} data-off={i >= lives || undefined} />)}</span>
                : <span className="rd-card-safe" aria-hidden="true">Last wool</span>}
              {open && raid.lastFleecedBy[mySeat] === s.seat && <span className="rd-card-tag" aria-hidden="true">Fleeced you</span>}
            </button>
          );
        })}
      </div>
      <span className="rd-count" role="timer" aria-label="Time to choose">
        <span ref={fuse} className="rd-count-fuse" aria-hidden="true"><i /></span>
        <b ref={secs} className="rd-count-secs" />
      </span>
    </div>
  );
}

/**
 * The pick row in the new look (docs/raid/look/06, section 6): ear tags, not cards. Farm sheep wear numbered tags in
 * their ears; the winner picks one by its number. Each tag is the pack's `ear-tag` grid (4 px, 3 on a phone) with the
 * number, the sheep's own head, its name and its wool; a sheep on its last wool is shown after the others, night
 * coloured with a shield, and cannot be picked. Pointing at a tag (or focusing it) turns the wolf's head to that sheep.
 * Keys 1 to 9 pick, as before; Left and Right move the focus; Enter and Space pick.
 */
function EarTags({ raid, game, mySeat, name, avatar, phone, onPick, point, fuse, secs }: {
  raid: RaidState; game: GameState; mySeat: number; name: (seat: number) => string; avatar: (seat: number) => string | null; phone: boolean;
  onPick: (seat: number) => void; point: (seat: number | null) => () => void;
  fuse: React.RefObject<HTMLSpanElement | null>; secs: React.RefObject<HTMLElement | null>;
}) {
  const rest = raid.sheep.filter((s) => s.seat !== mySeat && !s.gone);
  const open = rest.filter((s) => raid.eligible.includes(s.seat)), safe = rest.filter((s) => !raid.eligible.includes(s.seat));
  const [picked, setPicked] = useState<number | null>(null);
  const px = phone ? 3 : 4;
  const move = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    const all = [...(e.currentTarget.parentElement?.querySelectorAll<HTMLButtonElement>('.rd-ear:not(:disabled)') ?? [])];
    const i = all.indexOf(e.currentTarget);
    all[(i + (e.key === 'ArrowRight' ? 1 : -1) + all.length) % all.length]?.focus();
    e.preventDefault();
  };
  const tag = (s: RaidState['sheep'][number], k: number | null) => {
    const lives = game.players[s.seat].lives, isOpen = k !== null;
    return (
      <button key={s.seat} type="button" className="rd-ear" data-safe={isOpen ? undefined : ''} data-picked={picked === s.seat || undefined}
        disabled={!isOpen} style={{ animationDelay: `${(k ?? open.length) * 50}ms` }}
        onClick={() => { setPicked(s.seat); onPick(s.seat); }} onKeyDown={move}
        onPointerEnter={isOpen ? point(s.seat) : undefined} onPointerLeave={point(null)} onFocus={isOpen ? point(s.seat) : undefined} onBlur={point(null)}
        aria-label={isOpen ? `${k! + 1}, ${name(s.seat)}, ${lives} wool` : `${name(s.seat)}: protected (last wool)`}>
        {isOpen ? <PackGrid name="ear-tag" px={px} x="var(--hm-ink)" /> : <span className="rd-ear-night"><PackGrid name="ear-tag" px={px} x="var(--hm-ink)" /></span>}
        {isOpen ? <b className="rd-ear-n" aria-hidden="true">{k! + 1}</b> : <span className="rd-ear-n" aria-hidden="true"><PackGrid name="shield-small" px={2} x="var(--hm-frost)" /></span>}
        <span className="rd-ear-head" aria-hidden="true"><PixelHead id={avatar(s.seat) ?? 'sheep'} box={phone ? 22 : 28} /></span>
        <b className="rd-ear-name" aria-hidden="true">{name(s.seat)}</b>
        <span className="rd-ear-wool" aria-hidden="true">{Array.from({ length: lives }, (_, i) => <PackGrid key={i} name="wool-tuft" px={2} />)}</span>
        {isOpen && raid.lastFleecedBy[mySeat] === s.seat && <span className="rd-ear-tag" aria-hidden="true">Fleeced you</span>}
      </button>
    );
  };
  return (
    <div className="rd-ears hm rc" role="group" aria-label="Choose a sheep to fleece">
      <p className="rd-ears-ask">Choose a sheep to fleece</p>
      <div className="rd-ears-row">
        {open.map((s, k) => tag(s, k))}
        {safe.map((s) => tag(s, null))}
      </div>
      <span className="rd-count" role="timer" aria-label="Time to choose">
        <span ref={fuse} className="rd-count-fuse" aria-hidden="true"><i /></span>
        <b ref={secs} className="rd-count-secs" />
      </span>
    </div>
  );
}

/** For tests and the protected line: a sheep at or under this cannot be chosen. */
export const PROTECTED_AT = WOOL_PROTECT_AT;
