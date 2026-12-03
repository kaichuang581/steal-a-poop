import { useEffect, useRef } from 'react';
import { raidHowl, raidTick } from '../../audio/sound';
import { useStore } from '../../state/store';
import { CHOICE_SECONDS, LETTER_REVEAL_MS, RAID_LIGHT, RAID_SECONDS, WOOL_PROTECT_AT } from '../../engine/raid/raidConfig';
import type { RaidState } from '../../engine/raid/types';
import type { GameState } from '../../engine/types';
import { BoardFrame, SnowCap } from '../kit/surfaces';
import { InkCard, Ribbon, Slab } from '../kit/modern';
import { WolfHead } from './WolfHead';
import './raid.css';

/**
 * Wolf Raid, plain (docs/raid/PLAN_WOLF_RAID.md, step R2): the warning card, the race board (the raid letter, your own
 * chain, every living sheep's count, the clock), the result, the winner's choice and the fleece, in the kit's own pieces.
 * No wolf, no change of light, no tufts and no sound yet (R3). The words are typed in the table's own word bar.
 * Nothing here decides anything: it shows `game.raid` and sends the choice through the store's `act`.
 */
export function RaidBoard({ game, mySeat, name }: { game: GameState; mySeat: number; name: (seat: number) => string }) {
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

  // The howl as the warning comes up, and a knock on wood for each of the race's last three seconds.
  const up = now >= raid.startedAt;
  useEffect(() => { if (up) raidHowl(); }, [up, raid.startedAt]);
  const lastSecond = raid.phase === 'race' ? Math.ceil((raid.raceEndsAt - now) / 1000) : 0;
  const ticked = useRef(0);
  useEffect(() => {
    if (lastSecond >= 1 && lastSecond <= 3 && ticked.current !== lastSecond) { ticked.current = lastSecond; raidTick(lastSecond); }
  }, [lastSecond]);

  if (!up) return null;
  // The fleece itself is the table's (the tufts, the banner): the board steps aside for it.
  if (raid.phase === 'steal' || raid.phase === 'done') return null;

  if (raid.phase === 'warning') {
    const letter = now - raid.startedAt >= LETTER_REVEAL_MS;
    return (
      <div className="rd-warn" role="status">
        {letter
          ? <InkCard tone="barn" size="lg" icon={<span className="rd-tile rd-tile--big">{raid.letter.toUpperCase()}</span>} title="Raid letter" sub="Chain words. The longest chain fleeces a rival" />
          : <InkCard tone="barn" size="lg" icon={<WolfHead box={48} />} title="A wolf is near!" sub="Chain words. The longest chain fleeces a rival" />}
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

function Clock({ left, total }: { left: number; total: number }) {
  const share = Math.max(0, Math.min(1, left / total));
  return (
    <div className="rd-clock" data-late={left <= 3000 || undefined} role="timer" aria-label={`${Math.ceil(left / 1000)} seconds`}>
      <i style={{ transform: `scaleX(${share})` }} />
    </div>
  );
}

function Race({ raid, now, mySeat, name }: { raid: RaidState; now: number; mySeat: number; name: (seat: number) => string }) {
  const mine = raid.entries.find((e) => e.seat === mySeat)?.words ?? [];
  return (
    <>
      <Chain words={mine} />
      <ul className="rd-chips" aria-label="Chains so far">
        {raid.entries.map((e) => (
          <li key={e.seat} className="rd-chip" data-you={e.seat === mySeat || undefined}>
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

/**
 * The table's light eases to RAID_LIGHT while a raid is up (600 ms down, 400 ms back; plan 4.5), as a layer of ink
 * over the picture and under the name tags, so no frame changes the window's brightness by more than 8%. None under
 * reduced motion (plan 4.6).
 */
export function RaidDim({ reduced }: { reduced: boolean }) {
  const on = useStore((s) => s.game?.phase === 'raid' && !!s.game.raid && s.now >= s.game.raid.startedAt);
  return <div aria-hidden="true" className="rd-dim" data-on={(on && !reduced) || undefined} style={{ ['--rd-dim' as string]: 1 - RAID_LIGHT }} />;
}
