import { useEffect, useRef } from 'react';
import { raidGrowl, raidHeart, raidHowl, raidHush, raidTick } from '../../audio/sound';
import { useStore } from '../../state/store';
import { CHOICE_SECONDS, LETTER_REVEAL_MS, RAID_SECONDS, WOOL_PROTECT_AT } from '../../engine/raid/raidConfig';
import type { RaidState } from '../../engine/raid/types';
import type { GameState } from '../../engine/types';
import { BoardFrame, SnowCap } from '../kit/surfaces';
import { Ribbon, Slab } from '../kit/modern';
import { SheepHead } from '../rooms/penArt';
import { WolfHead } from './WolfHead';
import './raid.css';

/**
 * Wolf Raid's words on the screen (docs/raid/PLAN_WOLF_RAID.md; Brian, 2026-12-03: "make it more exciting/scary"): the
 * warning (the raid's name torn by three claw marks, then the raid letter dropped in), the race board (the raid letter,
 * your own chain, every living sheep's count with the leader lit, and the clock: the wolf closing on a sheep along a
 * track, with the seconds beside it), the result and the winner's choice. The fleece is the table's own (RaidWolf).
 * The words are typed in the table's own word bar. Nothing here decides anything: it shows `game.raid`, makes the
 * raid's sounds on its clock, and sends the choice through the store's `act`.
 *
 * `cinema`: the table is on the raid's own shot of the doors (a computer, motion on), where the wolf stands right of
 * the middle: the warning is written large on the left. Otherwise it is a short strip at the top, as the card was.
 */
export function RaidBoard({ game, mySeat, name, cinema = false }: { game: GameState; mySeat: number; name: (seat: number) => string; cinema?: boolean }) {
  const raid = game.raid!;
  const now = useStore((s) => s.now);
  const act = useStore((s) => s.act);
  const choosing = raid.phase === 'choose' && raid.winner === mySeat;
  // Number keys choose, as the eligible sheep are numbered on the card.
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

  // The sounds. As the raid begins the light goes with a thump and the wolf howls once it has reached the doors; the
  // music steps back for as long as it is in the barn. Under the race a heart beats, quicker as the clock runs down;
  // the last three seconds are knocked on wood and the wolf growls.
  const up = now >= raid.startedAt;
  useEffect(() => { if (up) raidHowl(((raid.raceStartsAt - raid.startedAt) / 1000) * 0.36); }, [up, raid.startedAt, raid.raceStartsAt]);
  const second = Math.floor(now / 1000);
  useEffect(() => { if (up) raidHush(); }, [up, second]);
  const left = raid.phase === 'race' ? raid.raceEndsAt - now : -1;
  const racing = left >= 0 && now >= raid.raceStartsAt;
  // A beat every 860 ms at first and every 430 at the end: the beat's number is counted from the race's start.
  const gone = racing ? 1 - left / Math.max(1, raid.raceEndsAt - raid.raceStartsAt) : 0;
  const beat = racing ? Math.floor((gone + gone * gone * 0.5) * ((raid.raceEndsAt - raid.raceStartsAt) / 860)) : -1;
  const beaten = useRef(-1);
  useEffect(() => { if (beat >= 0 && beat !== beaten.current) { beaten.current = beat; raidHeart(gone); } }, [beat, gone]);
  const lastSecond = raid.phase === 'race' ? Math.ceil(left / 1000) : 0;
  const ticked = useRef(0);
  useEffect(() => {
    if (lastSecond >= 1 && lastSecond <= 3 && ticked.current !== lastSecond) { ticked.current = lastSecond; raidTick(lastSecond); if (lastSecond === 3) raidGrowl(1.1); }
  }, [lastSecond]);

  if (!up) return null;
  // The fleece itself is the table's (the tufts, the banner): the board steps aside for it.
  if (raid.phase === 'steal' || raid.phase === 'done') return null;

  if (raid.phase === 'warning') {
    const letter = now - raid.startedAt >= LETTER_REVEAL_MS;
    return (
      <div className="rd-alarm hm" role="status" data-cinema={cinema || undefined}>
        <span className="rd-claws" aria-hidden="true"><i /><i /><i /></span>
        <span className="rd-alarm-head"><WolfHead box={cinema ? 72 : 48} /></span>
        <strong className="rd-alarm-title">Wolf raid!</strong>
        <span className="rd-alarm-sub">Chain words. The longest chain fleeces a rival</span>
        {/* The letter's place is kept from the start, so nothing moves when it drops in. */}
        <span className="rd-alarm-letter" data-on={letter || undefined}>
          <span className="rd-alarm-slot">{letter && <span className="rd-tile rd-tile--big">{raid.letter.toUpperCase()}</span>}</span>
          <small>Raid letter</small>
        </span>
      </div>
    );
  }

  return (
    <section className="rd-board hm rc rc-board" aria-label="Wolf raid" data-phase={raid.phase}>
      <BoardFrame corners={['bl', 'br']} />
      <SnowCap icicles />
      <header className="rd-head">
        <Ribbon icon={<WolfHead />}>Wolf raid!</Ribbon>
        <span className="rd-letter"><span className="rd-tile rd-tile--big">{raid.letter.toUpperCase()}</span><small>Raid letter</small></span>
      </header>
      {raid.phase === 'race' && <Race raid={raid} now={now} mySeat={mySeat} name={name} />}
      {raid.phase === 'result' && <Result raid={raid} mySeat={mySeat} name={name} />}
      {raid.phase === 'choose' && (choosing
        ? <Choose raid={raid} now={now} game={game} mySeat={mySeat} name={name} onPick={(t) => void act({ type: 'raidChoose', seat: mySeat, target: t })} />
        : <p className="rd-line">{`${name(raid.winner!)} is choosing…`}</p>)}
    </section>
  );
}

function Chain({ words }: { words: readonly string[] }) {
  if (!words.length) return <p className="rd-empty">Type a word in the bar below</p>;
  const shown = [...words].reverse().slice(0, 5);
  return (
    <ol className="rd-chain" aria-label="Your chain">
      {shown.map((w, i) => (
        <li key={words.length - i} className="rd-word" data-old={i > 0 || undefined}>
          {w.toUpperCase().split('').map((c, j) => <span key={j} className="rd-tile" data-last={j === w.length - 1 || undefined}>{c}</span>)}
        </li>
      ))}
    </ol>
  );
}

/** The clock: the wolf closes on a sheep along a track as the time runs out, the seconds left beside it. */
function Clock({ left, total }: { left: number; total: number }) {
  const share = Math.max(0, Math.min(1, left / total)), secs = Math.max(0, Math.ceil(left / 1000));
  return (
    <div className="rd-clock" data-late={left <= 3000 || undefined} role="timer" aria-label={`${secs} seconds`}>
      <div className="rd-track">
        <i style={{ transform: `scaleX(${share})` }} />
        <span className="rd-track-wolf" style={{ left: `${(1 - share) * 100}%` }}><WolfHead /></span>
        <span className="rd-track-sheep"><SheepHead px={3} /></span>
      </div>
      <b className="rd-secs" aria-hidden="true">{secs}</b>
    </div>
  );
}

/** Who is ahead: the longest chain, and of equal chains the one that got there first (the raid's own rule). */
function leaderOf(raid: RaidState): number | null {
  let best: RaidState['entries'][number] | null = null;
  for (const e of raid.entries) {
    if (!e.words.length) continue;
    if (!best || e.words.length > best.words.length || (e.words.length === best.words.length && (e.reachedAt ?? Infinity) < (best.reachedAt ?? Infinity))) best = e;
  }
  return best ? best.seat : null;
}

function Race({ raid, now, mySeat, name }: { raid: RaidState; now: number; mySeat: number; name: (seat: number) => string }) {
  const mine = raid.entries.find((e) => e.seat === mySeat)?.words ?? [];
  const lead = leaderOf(raid);
  return (
    <>
      <Chain words={mine} />
      <ul className="rd-chips" aria-label="Chains so far">
        {raid.entries.map((e) => (
          <li key={e.seat} className="rd-chip" data-you={e.seat === mySeat || undefined} data-lead={e.seat === lead || undefined}>
            <span className="rd-chip-name">{e.seat === mySeat ? 'You' : name(e.seat)}</span>
            <b className="rd-chip-n" key={e.words.length}>{e.words.length}</b>
          </li>
        ))}
      </ul>
      <Clock left={raid.raceEndsAt - now} total={RAID_SECONDS * 1000} />
    </>
  );
}

function Result({ raid, mySeat, name }: { raid: RaidState; mySeat: number; name: (seat: number) => string }) {
  if (raid.winner === null) return <p className="rd-line">The wolf leaves hungry</p>;
  const n = raid.entries.find((e) => e.seat === raid.winner)!.words.length;
  return <p className="rd-line">{raid.winner === mySeat ? `You won the raid with a chain of ${n}!` : `${name(raid.winner)} won the raid with a chain of ${n}`}</p>;
}

function Choose({ raid, now, game, mySeat, name, onPick }: {
  raid: RaidState; now: number; game: GameState; mySeat: number; name: (seat: number) => string; onPick: (seat: number) => void;
}) {
  const rest = raid.sheep.filter((s) => s.seat !== mySeat && !s.gone);
  return (
    <>
      <p className="rd-line rd-line--win">You won the raid!</p>
      <p className="rd-sub">Choose a sheep to fleece</p>
      <div className="rd-picks">
        {rest.map((s) => {
          const k = raid.eligible.indexOf(s.seat);
          return k >= 0
            ? <Slab key={s.seat} size="sm" tone="lantern" onClick={() => onPick(s.seat)}>{`${k + 1}  ${name(s.seat)} (${game.players[s.seat].lives} wool)`}</Slab>
            : <Slab key={s.seat} size="sm" tone="night" disabled title="Protected (last wool)">{`${name(s.seat)}: protected (last wool)`}</Slab>;
        })}
      </div>
      <Clock left={raid.phaseEndsAt - now} total={CHOICE_SECONDS * 1000} />
    </>
  );
}


/** For tests and the protected line: a sheep at or under this cannot be chosen. */
export const PROTECTED_AT = WOOL_PROTECT_AT;

