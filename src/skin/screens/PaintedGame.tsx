import { MiniBomb } from '../components/BombClock';
import { CHEERS } from '../season';
import { BOMB_TOSS_S } from '../voxel/bomb';
import { BLAST_PALETTE, burstExplodes } from '../shop/catalog';
import { payEarly, PayoutLines, usePayout } from '../shop/Payout';
import type { GameReward } from '../shop/economy';
import type { GameState } from '../../engine/types';
import { useWallet } from '../shop/store';
import { playSound } from '../../audio/sound';
import { AFTERMATH_MS } from '../../engine/constants';
import { playBarnDoors, whenDoorsOpen, whenDoorsShut } from '../components/BarnDoors';
import { buzz } from '../hooks/buzz';
import { Jumpscare, WordBlast } from '../components/Jumpscare';
import { bombSize, wordsSinceBoom } from '../model/bombCharge';
import { shareCard } from '../share/card';
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { ALL_MODIFIERS, ANNOUNCE_MS, breaksRule, normalizeWord, previewBotTurn, rankPlayers, roundTurnMs, startingWool, utcDateKey } from '../../engine';
import { getDream } from '../../dream/daily';
import { farmSheepLine } from '../../lib/record';
import { useRoomStore } from '../../state/roomStore';
import { useStore } from '../../state/store';
import { useAvatar } from '../avatars/store';
import { ChatPanel } from '../../ui/ChatPanel';
import { AcornIcon, BookIcon, ChainIcon, ChatIcon, CloseIcon, GustIcon, LeafIcon, SeedlingIcon, SnowflakeIcon } from '../components/Icons';
import { Notice } from '../components/Notice';
import { ChainList, RulesCard } from '../components/RulesCard';
import { GameTips } from '../components/GameTips';
import { useGameLoop } from '../../ui/hooks';
import { usePhoneLayout } from '../device';
import { RewardBanner } from '../../ui/social/RewardBanner';
import { PaintedTour } from '../tour/PaintedTour';
import { RatedSlip } from '../ranked/RatedSlip';
import '../ranked/ranked.css';
import { TourMarks } from '../tour/TourMarks';
import { useGameSounds } from '../../ui/useGameSounds';
import { InputStrip } from '../components/InputStrip';
import { RaidBoard, raidLeader } from '../raid/RaidBoard';
import { RaidWolf } from '../raid/RaidWolf';
import { WolfHead } from '../raid/WolfHead';
import { fleeceSound, raidGrowl, raidSnap, raidWhine } from '../../audio/sound';
import { BITE, raidShot, stealStart } from '../raid/wolfAct';
import { FLEECE_K } from '../raid/look/timing';
import { LOOK2 } from '../raid/look/switch';
import type { RaidBody } from '../table/BarnTable';
/** When the jaws shut, as a share of the fleece: the new look's 820 ms of its clip (docs/raid/look/05), else today's. */
const BITE_AT = LOOK2 ? (820 * FLEECE_K) / STEAL_MS : BITE;
/** When the fleece ribbon comes: after the snap in the new look (1,200 ms of its clip), at the bite today. */
const RIBBON_AT = LOOK2 ? 1200 * FLEECE_K : BITE * STEAL_MS + 120;
import { LETTER_REVEAL_MS, STEAL_MS } from '../../engine/raid/raidConfig';
import { Ledger } from '../components/Ledger';
import { TallyBoard } from '../components/TallyBoard';
import { FrostRim } from '../components/FrostRim';
import { Ice } from '../kit';
import { Corner, Dialog, IconSlab, Scrim, Slab } from '../kit/modern';
import './game-hud.css';
import { TwistSign } from '../components/TwistSign';
import { LedgerRow } from '../components/Ledger';
import { Podium } from '../table/Podium';
import type { PodiumEntry } from '../table/Podium';
import { useCoveredFps } from '../perf/governor';
import { SoundMenu } from '../components/SoundMenu';
import { Alarm, useAlarms } from '../components/Alarm';
import { useHour, useMotionLevel } from '../hooks/useAmbient';
import { localDateKey } from '../hooks/useToday';
import { useWordInput } from '../hooks/useWordInput';
import { keystrokeAt, lastRejectAt, seedOf, typingScript } from '../model/botTyping';
import { useVisualEvents } from '../model/events';
import type { VisualEvent } from '../model/events';
import { TWIST_TEXT } from '../model/types';
import type { PlayerView } from '../model/types';
import { streakDays, useTableView } from '../model/useTableView';
import { BarnTable } from '../table/BarnTable';
import type { BarnMoments } from '../table/BarnTable';
import { DevLine } from '../table/DevStats';
// The rink (docs/trading-post-practice P1) loads with a practice run, behind the loading screen.
const PracticeRink = lazy(() => import('../tp/rink/PracticeRink').then((m) => ({ default: m.PracticeRink })));
import { NamePlate } from '../kit/NamePlate';
import { PlaceExtras } from '../table/places';
import { coatLevel } from '../table/Sheep';
import type { SheepState } from '../table/Sheep';
import { PAINTED_GAME_TITLE } from '../../config';

interface Fx { id: number; node: ReactNode; high?: boolean }
/**
 * The end of a game, in ms (Brian, 2026-11-13: "some sort of a animation that transitions between the end of the game
 * and the win screen. rn its too abrupt"). The win screen used to take the table the instant the last bomb went off,
 * so the bang and the freeze were never seen. Now the table plays them out (`bang`), then turns to the winner, who
 * is named and has a moment (`winner`), and only then does the screen change, behind the loading doors' short dark fade.
 */
const FINALE = { bang: AFTERMATH_MS, winner: 2400 };
/** How long before a fuse is lit, in the beat after a bomb, the table turns to the sheep that is up next, in ms: the camera's swing. */
const PREROLL_MS = 650;
/** How long a practice run's end board waits for a worn Trading Post act to be seen, in ms. */
const ACT_WATCH_MS = 1900;
/** The rules a word can be seen to break while it is still being typed. */
const LIVE_RULES = new Set(['no_e', 'no_a', 'no_s', 'five_max']);
const BADGE = { easy: <SeedlingIcon size={12} />, medium: <LeafIcon size={12} />, hard: <AcornIcon size={12} /> } as const;
interface Mood { state: SheepState; key: number }

export function PaintedGame() {
  useGameLoop();
  useGameSounds();
  const input = useWordInput();
  const [dimmed, setDimmed] = useState<Set<number>>(new Set());
  const view = useTableView({ typed: input.typed, message: input.message, dimmed })!;
  // Who wears what: your own pick, and what the room says the others picked (bots and offline players wear nothing).
  const myAvatar = useAvatar();
  const room = useRoomStore((s) => s.room);
  const avatarOf = (p: { id: string; isYou: boolean }): string | null => {
    if (p.isYou) return myAvatar;
    if (!room) return null;
    const uid = Object.keys(room.seatOf).find((u) => room.seatOf[u] === Number(p.id));
    return room.members.find((m) => m.userId === uid)?.avatar ?? null;
  };
  const game = useStore((s) => s.game)!;
  const mySeat = useStore((s) => s.mySeat);
  const storeMode = useStore((s) => s.mode);
  // Walking out of a ranked game is a loss; the leave dialog says so.
  const rankedRoom = useRoomStore((s) => !!s.room?.ranked);
  const quit = useStore((s) => s.quit);
  const dict = useStore((s) => s.dict);
  // The store's clock moves every frame and is never selected here (plan file 17, change 11): this screen renders when
  // something it shows changes. What follows the clock frame by frame reads it as it draws (model/turnClock.ts).
  const mobile = usePhoneLayout();
  const reduced = useMotionLevel() === 'reduced';
  const deviceHour = useHour();
  const [moods, setMoods] = useState<Record<number, Mood>>({});
  const [moments, setMoments] = useState<BarnMoments>({});
  const [fx, setFx] = useState<Fx[]>([]);
  const [sheet, setSheet] = useState<'cheat' | 'chain' | 'chat' | 'leave' | null>(null);
  const [alarm, pushAlarm, clearAlarms] = useAlarms(mobile ? 2600 : 3000);
  // Announcements waiting for the bang that ended a round to play out (cleared with the alarms).
  const alarmWaits = useRef<number[]>([]);
  useEffect(() => () => alarmWaits.current.forEach((id) => window.clearTimeout(id)), []);
  // Each alarm jolts the barn once: the class comes off for a frame and back on, so the jolt restarts per alarm.
  const [shake, setShake] = useState(false);
  useEffect(() => {
    if (!alarm || reduced) return;
    setShake(false);
    const raf = requestAnimationFrame(() => setShake(true));
    const id = setTimeout(() => setShake(false), 560);
    return () => { cancelAnimationFrame(raf); clearTimeout(id); };
  }, [alarm?.id, reduced]); // eslint-disable-line react-hooks/exhaustive-deps
  // Rooms play in the big barn at night.
  const hour = storeMode === 'room' ? 'night' : deviceHour;
  const n = game.players.length;
  const rel = (seat: number) => (seat - mySeat + n) % n;
  const name = (id: string) => game.players[Number(id)]?.name ?? '';
  const practice = storeMode === 'practice';
  // The round's rule, said beside the letter all round long (Brian, 2026-11-23: "make it clearer what event is in play.
  // after the popup, people kind of just forget about it"). Rules a word breaks as it is typed (a letter it must not
  // have, too long) show red at once; the rest are checked when it is played, as before.
  const twistNow = view.twist && view.twist !== 'vowelDouble' && ALL_MODIFIERS.includes(game.modifier) ? view.twist : null;
  const typedNow = normalizeWord(input.typed);
  const roundRule = twistNow ? {
    text: TWIST_TEXT[twistNow],
    broken: !!typedNow && LIVE_RULES.has(game.modifier) && breaksRule(typedNow, game.modifier) !== null,
  } : undefined;
  // A practice run has its own place: the two of you, out on the ice.
  const Stage = BarnTable;
  const dreamWaiting = useDreamWaiting();
  // Wool balls are lives: every sheep shows them, with an empty ring for each one lost.
  const maxLives = startingWool(game.settings);
  const k = () => Math.random();
  const rootRef = useRef<HTMLDivElement>(null);
  const [hit, setHit] = useState(0);
  const [boom, setBoom] = useState(0);
  const [blast, setBlast] = useState<{ key: number; words: string[]; power: number; glow?: string } | null>(null);
  // A worn Trading Post burst that is not an explosion (a haystack, an aurora): the screen does not flash, crack and
  // shake as for the ice blast; it glows at its edges in the burst's colour. Read through a ref by the event handler.
  const wornBurst = useWallet().equipped.blast;
  const softGlow = useRef<string | undefined>(undefined);
  softGlow.current = burstExplodes(wornBurst) ? undefined : BLAST_PALETTE[wornBurst]?.flame[2];
  // A practice run ends on the bang, and its board comes down over the very spot. A worn act is watched first: the
  // board waits ACT_WATCH_MS for it (not for the frost blast, not under reduced motion, not for the admin's end preview).
  const overAt = useRef<number | null>(null);
  if (game.phase !== 'gameOver') overAt.current = null; else if (overAt.current === null) overAt.current = performance.now();
  const watchingAct = storeMode === 'practice' && !reduced && softGlow.current !== undefined && !String(game.seed).startsWith('preview:')
    && overAt.current !== null && performance.now() - overAt.current < ACT_WATCH_MS;
  const [, afterAct] = useState(0);
  useEffect(() => {
    if (!watchingAct) return;
    const t = setTimeout(() => afterAct((v) => v + 1), ACT_WATCH_MS);
    return () => clearTimeout(t);
  }, [watchingAct]);
  // The game is paid for the moment it ends: its board (which shows the payment) only comes up after the finale or
  // the act, and a player who left in between got nothing.
  useEffect(() => {
    if (game.phase !== 'gameOver') return;
    if (storeMode === 'quick') payEarly(`quick:${game.seed}`, quickReward(game, mySeat));
    if (storeMode === 'practice') payEarly(`practice:${game.seed}`, practiceReward(game, useStore.getState().practiceResult?.score ?? game.players[0].wordsPlayed));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [game.phase === 'gameOver', game.seed]);
  // The finale (see FINALE): 'bang', then 'winner', then 'results', the win screen. A game that was already over
  // when this screen came up (a room joined late, the admin's end preview), a practice run and reduced motion go
  // straight to the results.
  const over = game.phase === 'gameOver';
  const sawItEnd = useRef(!over);
  if (!over) sawItEnd.current = true;
  const [finale, setFinale] = useState<'none' | 'bang' | 'winner' | 'results'>('none');
  useEffect(() => {
    if (!over) { setFinale('none'); return; }
    if (storeMode === 'practice') return;
    if (reduced || !sawItEnd.current || String(game.seed).startsWith('preview:')) { setFinale('results'); return; }
    setFinale('bang');
    let unhook = () => {};
    const toWinner = setTimeout(() => setFinale('winner'), FINALE.bang);
    const toResults = setTimeout(() => {
      playBarnDoors({ label: 'Counting the wool', quick: true });
      unhook = whenDoorsShut(() => setFinale('results'));
    }, FINALE.bang + FINALE.winner);
    return () => { clearTimeout(toWinner); clearTimeout(toResults); unhook(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [over, storeMode, reduced]);
  // Under the results the podium covers the table whole: once the podium has drawn, the table stops drawing.
  const tableFps = useCoveredFps(over && finale === 'results', 'podium');
  // The bomb swells with every word played since it last went off, more for a long word.
  const bombSz = useMemo(() => bombSize(wordsSinceBoom(game.history)), [game.history.length]); // eslint-disable-line react-hooks/exhaustive-deps
  /** A blast: the whole table jolts and a frosty edge flashes (neither under reduced motion). */
  const jolt = (px = 9, punch = 1, frost = true) => {
    if (reduced) return;
    if (frost) setHit(Math.random() + 1);
    rootRef.current?.animate?.(
      [{ transform: 'translate(0,0)' }, { transform: `translate(${-px}px,${px * 0.45}px)` }, { transform: `translate(${px * 0.9}px,${-px * 0.55}px)` }, { transform: `translate(${-px * 0.55}px,${px * 0.33}px)` }, { transform: `translate(${px * 0.33}px,${-px * 0.22}px)` }, { transform: 'translate(0,0)' }],
      { duration: px > 9 ? 650 : 380, easing: 'ease-out' },
    );
    if (punch > 1) rootRef.current?.animate?.([{ scale: String(punch) }, { scale: '1' }], { duration: 900, easing: 'cubic-bezier(0.1, 0.8, 0.2, 1)' });
  };

  // `high`: where the alarm band stands, clear of the middle of the table (a raid's fleece is watched there).
  const flash = (node: ReactNode, ms = 900, high = false) => {
    const id = Math.random();
    setFx((list) => [...list.slice(-5), { id, node, high }]);
    setTimeout(() => setFx((list) => list.filter((f) => f.id !== id)), ms);
  };
  // Wolf Raid's banners: the fleece names both sheep as the wolf's jaws shut (the bite, `BITE` of the way through the
  // fleece), for 1.6 s; a raid nobody won says the wolf leaves hungry. Read from the game's 'raid' events, each once.
  const raidSeen = useRef(0);
  useEffect(() => {
    const fresh = game.events.filter((e) => e.kind === 'raid' && e.id > raidSeen.current);
    if (!fresh.length) return;
    raidSeen.current = fresh[fresh.length - 1].id;
    for (const e of fresh) {
      if (e.seat !== null && e.amount > 0) {
        window.setTimeout(() => flash(<Notice tone="cold" size={mobile ? 'md' : 'lg'} icon={<WolfHead />} title={e.text} sub={e.amount === 1 ? '1 wool to the wolf' : `${e.amount} wool to the wolf`} ms={1600} />, 1600, true), RIBBON_AT);
      } else if (e.seat === null && e.text !== 'A wolf is near!') {
        raidWhine();
        flash(<Notice tone="wood" size="md" icon={<WolfHead />} title={e.text} ms={1600} />, 1600, true);
      }
    }
  }, [game.eventSeq]);
  // What the raid is up to, for the sheep and the sounds: its phases as the clock reaches them, the fleece split at the
  // bite. Every sheep starts as the wolf comes, shivers while it circles them, and the one it fleeces is knocked dazed.
  const raidStage = useStore((s) => {
    const r = s.game?.phase === 'raid' ? s.game.raid : null;
    if (!r || s.now < r.startedAt) return null;
    if (r.phase !== 'steal') return r.phase;
    return s.now >= stealStart(r, null) + BITE_AT * STEAL_MS ? 'bitten' : 'steal';
  });
  const raidLetterShown = useStore((s) => { const r = s.game?.phase === 'raid' ? s.game.raid : null; return !!r && s.now - r.startedAt >= LETTER_REVEAL_MS; });
  // The race on the name tags: every sheep's chain so far, the leader's tag lit; and each rival's newest word said over
  // its head for a moment as it lands (their words are never shown as they type).
  const raidOn = raidStage === 'race' || raidStage === 'result' || raidStage === 'choose' ? game.raid ?? null : null;
  const raidLead = raidOn ? raidLeader(raidOn) : null;
  const chainsKey = game.raid ? game.raid.entries.map((e) => e.words.length).join(',') : '';
  const [raidSaid, setRaidSaid] = useState<Record<number, string>>({});
  const chainsSeen = useRef<Record<number, number>>({});
  useEffect(() => {
    const r = game.raid;
    if (!r) { chainsSeen.current = {}; setRaidSaid((m) => (Object.keys(m).length ? {} : m)); return; }
    for (const e of r.entries) {
      const had = chainsSeen.current[e.seat] ?? 0;
      chainsSeen.current[e.seat] = e.words.length;
      if (e.words.length <= had || e.seat === mySeat) continue;
      const seat = e.seat, word = e.words[e.words.length - 1];
      setRaidSaid((m) => ({ ...m, [seat]: word }));
      window.setTimeout(() => setRaidSaid((m) => { if (m[seat] !== word) return m; const next = { ...m }; delete next[seat]; return next; }), 1200);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chainsKey]);
  useEffect(() => {
    const r = game.raid;
    const flock = (state: SheepState) => setMoods((m) => {
      const next = { ...m };
      for (const p of game.players) { const now = m[Number(p.id)]?.state; if (!p.frozen && now !== 'freezing' && now !== 'frozen' && now !== 'thawing') next[Number(p.id)] = { state, key: k() }; }
      return next;
    });
    if (raidStage === null) {
      // The wolf has gone: the shivering stops (a dazed sheep gets up by itself).
      setMoods((m) => Object.fromEntries(Object.entries(m).filter(([, v]) => v.state !== 'cold' && v.state !== 'startled')));
      return;
    }
    // The fleece is heard whatever the motion setting: the growl as it charges, the snap and the wool at the bite.
    const fleeced = r?.outcome?.victim != null && (r.outcome.wool ?? 0) > 0;
    if (raidStage === 'steal' && fleeced) raidGrowl(0.85, true);
    else if (raidStage === 'bitten' && fleeced) { raidSnap(); fleeceSound(); }
    if (reduced) return;
    if (raidStage === 'warning') flock('startled');
    // The new look moves the sheep's whole bodies itself (raid/look/stage.ts): no shiver for the race, no daze at the bite.
    else if (LOOK2) return;
    else if (raidStage === 'race') flock('cold');
    else if (raidStage === 'result' && r && r.winner !== null) mood(r.winner, 'happy');
    else if (raidStage === 'steal' && fleeced) mood(r!.outcome!.victim!, 'startled');
    else if (raidStage === 'bitten' && fleeced) mood(r!.outcome!.victim!, 'dazed');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [raidStage]);
  // The raid's own shots (wolfAct.ts): the doors as it howls, the fleece side on (from above in a tall window). Reduced
  // motion keeps the table's wide shot throughout.
  const raidEnv = { n, ringOf: rel, phone: mobile };
  // The new look's wolf, rig and staged raid load as their own chunk when a game with raids opens (look/scene.ts).
  const raidsOn = !!game.settings.raids && game.settings.raids !== 'off';
  const [look, setLook] = useState<typeof import('../raid/look/scene') | null>(null);
  useEffect(() => {
    if (!LOOK2 || !raidsOn || look) return;
    let live = true;
    void import('../raid/look/scene').then((m) => { if (live) setLook(m); });
    return () => { live = false; };
  }, [raidsOn, look]);
  const shotOf = LOOK2 && look ? look.lookShot : raidShot;
  const raidShotKey = useStore((s) => (reduced ? null : shotOf(s.game?.phase === 'raid' ? s.game.raid ?? null : null, s.now, { ...raidEnv, aspect: window.innerWidth / Math.max(1, window.innerHeight) })?.key ?? null));
  const raidCam = useMemo(() => {
    const s = useStore.getState();
    const shot = raidShotKey ? shotOf(s.game?.phase === 'raid' ? s.game.raid ?? null : null, s.now, { ...raidEnv, aspect: window.innerWidth / Math.max(1, window.innerHeight) }) : null;
    return shot;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [raidShotKey, mobile, look]);
  // Where the wolf's head is (RaidWolf writes it every frame): the sheep watch it while it is in the barn.
  const wolfGaze = useMemo((): [number, number, number] => [0, 1.4, 8], []);
  // The new look's whole-sheep moves (written by LookRaid every frame, read by the table) and the sheep the winner
  // points at in the pick row (the wolf looks at it).
  const raidBodies = useMemo(() => new Map<number, RaidBody>(), []);
  const raidLooking = useMemo(() => ({ current: null as number | null }), []);
  // Development only: hold an alarm or one of the moments on screen, for a script to photograph (CLAUDE.md, "The table's
  // moments ..."). Never in the build players load.
  useEffect(() => {
    if (!import.meta.env.DEV) return;
    const w = window as unknown as { __pushAlarm?: unknown; __notice?: unknown };
    w.__pushAlarm = pushAlarm;
    w.__notice = (kind: string, ms = 60000) => {
      const all: Record<string, ReactNode> = {
        turn: <Notice tone="gold" size="lg" title="Your turn!" letter="R" sub="a word starting with R" ms={ms} />,
        their: <Notice tone="wood" size="md" title="Maple’s turn" ms={ms} />,
        boom: <Notice tone="cold" size="lg" icon={<GustIcon size={22} />} title="BOOM! Time’s up!" sub="Maple lost a wool ball" ms={ms} />,
        frozen: <Notice tone="ice" size="lg" icon={<SnowflakeIcon size={26} />} title="Maple is frozen solid!" sub="out of wool, out of the game" ms={ms} />,
        letter: <Notice tone="wood" icon={<MiniBomb size={22} />} title="New letter" letter="D" sub="two sheep in a row ran out on Q" ms={ms} />,
        pass: <Notice tone="wood" size="sm" icon={<MiniBomb size={22} />} title="Bomb passed!" sub="Maple handed it to Hazel" ms={ms} />,
        win: <Notice tone="gold" size="lg" title="You win!" sub="last sheep standing" ms={ms} />,
        fleece: <Notice tone="cold" size={mobile ? 'md' : 'lg'} icon={<WolfHead />} title="Maple fleeced Juniper!" sub="1 wool to the wolf" ms={ms} />,
        hungry: <Notice tone="wood" size="md" icon={<WolfHead />} title="The wolf leaves hungry" ms={ms} />,
      };
      flash(all[kind] ?? all.their, ms, kind === 'fleece' || kind === 'hungry');
    };
  });
  const mood = (seat: string | number, state: SheepState) =>
    setMoods((m) => ({ ...m, [Number(seat)]: { state, key: k() } }));

  // The winner's moment, once the last bang has played out: the table turns to them (see `upNext` below), a gold
  // board names them, they hop, and the fanfare plays.
  useEffect(() => {
    const won = game.winners ?? [];
    if (finale !== 'winner' || !won.length) return;
    for (const w of won) mood(w, 'happy');
    playSound('fanfare');
    flash(
      <Notice tone="gold" size="lg" ms={FINALE.winner} title={won.includes(mySeat) ? 'You win!' : won.length > 1 ? 'A tie!' : `${name(String(won[0]))} wins!`} sub="last sheep standing" />,
      FINALE.winner,
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [finale]);

  // A lost turn dims a card until the next turn starts.
  useEffect(() => setDimmed(new Set()), [game.turn?.seat]);

  // The beat after a bomb has gone off (the engine lights the next fuse AFTERMATH_MS later): first the sheep it went
  // off beside is dazed and the table watches it, then, PREROLL_MS before the fuse is lit, the table turns to the
  // sheep that is up next, so the camera has arrived and the turn has been called when its clock starts.
  const [boomSeat, setBoomSeat] = useState<number | null>(null);
  // Which part of that beat the clock is in, and no more of the clock than that: 'dazed' until PREROLL_MS before the
  // fuse is lit, then 'next', then 'lit' (and 'lit' whenever no fuse is waiting).
  const beat = useStore((s) => {
    const untilLit = s.game?.turn && s.game.phase === 'playing' ? s.game.turn.startedAt - s.now : 0;
    return untilLit > PREROLL_MS ? 'dazed' : untilLit > 0 ? 'next' : 'lit';
  });
  const dazedSeat = beat === 'dazed' && boomSeat !== null && !game.players[boomSeat]?.frozen ? boomSeat : null;
  const upNextSeat = beat === 'next' && game.turn ? game.turn.seat : null;
  // The seat whose fuse is lit: none in that beat, and none between rounds.
  const litSeat = game.turn && game.phase === 'playing' && beat === 'lit' ? game.turn.seat : undefined;

  // Every change of the floor is called out: as the camera swings to the new speaker a board over the table names
  // whose turn it is (gold for yours), so the swing never leaves you guessing who is on. The tour has its own cards.
  const turnSeat = litSeat ?? upNextSeat ?? undefined;
  const turnStartedAt = game.turn?.startedAt;
  useEffect(() => {
    // A practice run changes turns too fast for a board, and with two seats the letter and the word bar say it all.
    if (turnSeat === undefined || game.phase !== 'playing' || storeMode === 'tour' || practice) return;
    const me = turnSeat === mySeat;
    flash(
      <Notice tone={me ? 'gold' : 'wood'} size={me ? 'lg' : 'md'} className="sk-turn-call" title={me ? 'Your turn!' : `${name(String(turnSeat))}’s turn`}
        letter={me ? (game.chainLetter ?? '').toUpperCase() || undefined : undefined} sub={me ? `a word starting with ${(game.chainLetter ?? '').toUpperCase()}` : undefined} />,
      1200,
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [turnSeat, turnStartedAt]);

  // The bomb lands beside each new speaker (see Bomb) and they flinch as it hits the floor, unless they are busy being cold.
  useEffect(() => {
    if (litSeat === undefined || reduced) return;
    const id = setTimeout(() => setMoods((m) => {
      const now = m[litSeat]?.state;
      if (now === 'cold' || now === 'freezing' || now === 'frozen' || now === 'thawing') return m;
      return { ...m, [litSeat]: { state: 'startled', key: k() } };
    }), BOMB_TOSS_S * 1000);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [litSeat, turnStartedAt]);

  // A played word lands with a stamp: big gold letters, a burst of light and a puff of wool tufts.
  const burst = (word: string, by: string, mine: boolean) => {
    const tufts = Array.from({ length: 8 }, (_, i) => {
      const a = (i / 8) * Math.PI * 2 + Math.random() * 0.5, d = 70 + Math.random() * 50;
      return <span key={i} className="sk-word-burst-tuft" style={{ '--dx': `${Math.cos(a) * d}px`, '--dy': `${Math.sin(a) * d * 0.6}px` } as React.CSSProperties} />;
    });
    const size = Math.min(64, Math.max(34, 520 / Math.max(6, word.length)));
    flash(
      <div className={`sk-word-burst ${mine ? 'sk-word-burst-mine' : ''}`} data-rare={/[xzqj]/i.test(word) || undefined}>
        <span className="sk-word-burst-ring" />
        {!reduced && tufts}
        <span className="sk-word-burst-word" style={{ fontSize: mine ? size * 1.15 : size }}>{word.toUpperCase()}</span>
        <span className="sk-word-burst-by">{mine ? CHEERS[Math.floor(Math.random() * CHEERS.length)] : by}</span>
      </div>,
      1300,
    );
  };

  useVisualEvents((e: VisualEvent) => {
    switch (e.type) {
      case 'accepted':
        setMoments((m) => ({ ...m, tuftIn: { key: k(), from: rel(Number(e.playerId)) } }));
        if (e.word.length >= 8) mood(e.playerId, 'proud');
        if (!practice) burst(e.word, name(e.playerId), Number(e.playerId) === mySeat); // on the rink the bubble and the board say it
        // Your word lands with a crunch (it breaks the frost) and, on a phone, a tiny buzz.
        if (Number(e.playerId) === mySeat) { playSound('crunch'); buzz(12); }
        break;
      case 'passed':
        mood(e.playerId, 'happy');
        flash(<Notice tone="wood" size="sm" snow={false} icon={<MiniBomb size={22} />} title="Bomb passed!" sub={e.toId ? `${name(e.playerId)} handed it to ${name(e.toId)}` : undefined} ms={1400} />, 1400);
        break;
      case 'timedOut':
        setDimmed((d) => new Set(d).add(Number(e.playerId)));
        if (Number(e.playerId) === mySeat) buzz([60, 40, 120]);
        // Every time-out blows the bomb up, learning games included.
        {
          // Everything said since the bomb last went off comes out and goes up with it; a bigger bomb is a bigger blast.
          const words = wordsSinceBoom(useStore.getState().game?.history ?? [], true);
          const power = bombSize(words);
          const glow = softGlow.current;
          // On the rink the worn burst, the coach's whistles and a 6 px shake are the bang (P3 section 7).
          if (!practice) {
            if (glow) jolt(8, 1, false); else { jolt(70 + 34 * power, 1.25 + 0.12 * power); setBoom(k() + 1); }
            setBlast({ key: k() + 1, words: words.slice(-14), power, glow });
          }
          setMoments((m) => ({ ...m, boom: { key: k(), at: rel(Number(e.playerId)), power } }));
        }
        // The sheep it went off beside is dazed for the table's beat (a sheep that froze is busy freezing instead).
        setBoomSeat(Number(e.playerId));
        mood(e.playerId, 'dazed');
        if (game.players[Number(e.playerId)]?.isHuman && storeMode === 'tour') {
          flash(<Notice tone="cold" icon={<GustIcon size={22} />} title="BOOM! Time’s up!" sub="no wool lost while you practise" ms={1500} />, 1500);
          break; // learning: no loss
        }
        setMoments((m) => ({ ...m, gust: { key: k(), at: rel(Number(e.playerId)) } }));
        if (!practice) flash(
          <Notice tone="cold" size="lg" icon={<GustIcon size={22} />} title="BOOM! Time’s up!"
            sub={`${name(e.playerId)} lost a wool ball`} ms={1500} />,
          1500,
        );
        break;
      case 'frozen':
        mood(e.playerId, 'freezing');
        setMoments((m) => ({ ...m, freeze: { key: k(), at: rel(Number(e.playerId)) } }));
        if (!practice) flash(<Notice tone="ice" size="lg" icon={<SnowflakeIcon size={26} />} title={`${name(e.playerId)} is frozen solid!`} sub="out of wool, out of the game" ms={2000} />, 2000);
        break;
      case 'thawed':
        mood(e.playerId, 'thawing');
        break;
      case 'roundStart':
        // The round's alarms, one after the other: faster turns (every round until the floor), then the twist.
        // Each is up for ANNOUNCE_MS, starting once the bomb that ended the round has gone off; the engine holds the
        // first fuse until they are done (Brian, 2026-11-23: the popup must "actually stall the timer").
        if (e.round > 1 && storeMode !== 'tour') {
          const announce = () => {
            if (e.faster) pushAlarm({ tone: 'speed', label: `Round ${e.round}: faster`, title: `${e.turnSeconds}-second turns`, sub: 'the clock is shorter from here on', ms: ANNOUNCE_MS });
            if (e.twist && e.twist !== 'vowelDouble') pushAlarm({ tone: 'twist', label: `Round ${e.round}: new rule`, title: TWIST_TEXT[e.twist], sub: 'for this round only', ms: ANNOUNCE_MS });
          };
          if (e.delayMs > 0) alarmWaits.current.push(window.setTimeout(announce, e.delayMs)); else announce();
        }
        break;
      case 'chainReset':
        // A fresh letter (two sheep in a row ran out on one): said once the bang has been seen.
        if (!practice && storeMode !== 'tour') {
          window.setTimeout(() => flash(<Notice tone="wood" icon={<MiniBomb size={22} />} title="New letter" letter={e.letter.toUpperCase()} sub={e.why} ms={2400} />, 2400), 700);
        }
        break;
      case 'gameEnd':
        alarmWaits.current.forEach((id) => window.clearTimeout(id));
        alarmWaits.current = [];
        clearAlarms();
        break;
      default:
        break;
    }
  });

  // A new game starts with no leftover moods except the thaw the events just set, and a fresh coat.
  useEffect(() => {
    setMoods((m) => Object.fromEntries(Object.entries(m).filter(([, v]) => v.state === 'thawing')));
  }, [game.seed]);

  const speaker = view.currentPlayerId === '' ? null : rel(Number(view.currentPlayerId));
  // A bot on turn types into its tag like a person: thinks, types in bursts, slips and backspaces, then sends. A bot
  // that is going to run out of time starts words and gives up on them.
  const turn = game.turn;
  const botScript = useMemo(() => {
    if (!turn || !dict || game.players[turn.seat].isHuman) return null;
    const plan = previewBotTurn(game, { dict });
    const word = plan?.kind === 'play' ? plan.word : null;
    const end = word && turn.botActAt != null ? turn.botActAt : turn.endsAt;
    return { from: turn.startedAt, script: typingScript(word, Math.max(400, end - turn.startedAt), seedOf(`${game.seed}:${turn.startedAt}:${turn.seat}`), game.chainLetter, turn.durationMs) };
    // One script per turn: the plan is taken when the turn starts.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [turn?.startedAt, turn?.seat, dict]);
  // Where the script has got to is asked of the clock by two selectors: they answer every frame, and the screen
  // renders only when an answer changes (a key, a wipe, the shake starting or stopping).
  const typing = botScript && turn && !game.players[turn.seat].isHuman ? botScript : null;
  const botTyped = useStore((s) => {
    const botElapsed = typing ? s.now - typing.from : -1;
    return botElapsed >= 0 ? keystrokeAt(typing!.script, botElapsed)?.text ?? '' : '';
  });
  // A bounced try shakes the tag red for a beat, outliving the wipe that follows it.
  const botReject = useStore((s) => {
    const botElapsed = typing ? s.now - typing.from : -1;
    const botRejectKey = botElapsed >= 0 ? lastRejectAt(typing!.script, botElapsed) : null;
    return !!botRejectKey && botElapsed - botRejectKey.at < 380;
  });
  // The table settles in as the loading screen lifts, not behind it, where its move was never seen.
  const [revealed, setRevealed] = useState(false);
  useEffect(() => whenDoorsOpen(() => setRevealed(true)), []);
  const signState = game.phase === 'gameOver' ? 'raised' : game.phase === 'intro' ? 'lowering' : 'hung';
  const ranked = rankPlayers(game.players).map((p) => view.players[p.id]);
  const showTally = game.phase === 'intro' && game.round > 1 && storeMode !== 'tour';
  const winners = new Set(game.phase === 'gameOver' ? game.winners ?? [] : []);
  const stateOf = (p: PlayerView): Mood => {
    const m = moods[Number(p.id)];
    if (p.frozen && (!m || (m.state !== 'freezing' && m.state !== 'frozen'))) return { state: 'frozen', key: 0 };
    if (m) return m;
    return { state: game.phase === 'gameOver' && winners.has(Number(p.id)) ? 'proud' : 'idle', key: 0 };
  };

  return (
    <div ref={rootRef} className={`${revealed ? 'sk-settle-in' : ''} relative flex h-full flex-col overflow-hidden`}>
      {boom > 0 && <div key={boom} className="sk-boom" aria-hidden="true"><i /><i /><i /></div>}
      {/* Frost creeps in from the screen's edges in the last three seconds of a turn (not on the ice, which has its own red edge). */}
      {!practice && game.turn && game.phase === 'playing' && view.secondsLeft <= 3 && <FrostRim />}
      {blast && !reduced && <Jumpscare key={`j${blast.key}`} power={blast.power} glow={blast.glow} />}
      {blast && !reduced && <WordBlast key={`w${blast.key}`} words={blast.words} power={blast.power} />}
      {hit > 0 && <div key={hit} className="sk-hit-flash" aria-hidden="true" />}
      <div className={`absolute inset-0 ${shake ? 'sk-alarm-shake' : ''}`} data-table>
        {practice ? (
          // Practice's own place (docs/trading-post-practice P1 to P4): the rink, its board, its coach and its report.
          <Suspense fallback={null}><PracticeRink input={input} reduced={reduced} phone={mobile} fps={tableFps} boomKey={moments.boom?.key} dreamWaiting={dreamWaiting}
            states={[0, 1].map((seat) => stateOf(view.players.find((p) => Number(p.id) === seat)!)) as [Mood, Mood]} /></Suspense>
        ) : (
        <Stage
          fps={tableFps}
          bombSize={bombSz} pile={view.pile} speaker={speaker} dazed={dazedSeat === null ? null : rel(dazedSeat)}
          upNext={finale === 'winner' && game.winners?.length ? rel(game.winners[0]) : upNextSeat === null ? null : rel(upNextSeat)}
          // The clock as of this render, to the whole second: the bomb reads the running clock itself as it draws.
          fraction={view.turnSeconds ? view.secondsLeft / view.turnSeconds : 0}
          // In a raid the letter over the table is the one your own next word starts with, as the word bar's key is.
          secondsLeft={game.turn ? view.secondsLeft : null} letter={raidStage !== null && raidLetterShown ? input.raidLetter : view.letter ?? ''} isTrap={view.isTrapLetter}
          hour={hour} reduced={reduced} phone={mobile} blizzard={view.twist === 'doublePointsShort'} moments={moments}
          shot={raidCam} gaze={raidStage !== null ? wolfGaze : null} bodies={LOOK2 ? raidBodies : null}
          seats={view.players.map((p) => {
            const st = stateOf(p);
            return {
              seat: Number(p.id), index: rel(Number(p.id)), level: coatLevel(p.lives, maxLives), state: st.state, stateKey: st.key,
              dimmed: p.dimmed, scarf: winners.has(Number(p.id)) && winners.size === 1, thinking: p.id === view.currentPlayerId && !p.isYou, avatar: avatarOf(p),
              // Over each head: the name tag every place shares (kit/NamePlate: yours lantern, the speaker's barn red)
              // and, while a sheep speaks or you type ahead, a speech bubble with the word as it is typed.
              label: (() => {
                const seat = Number(p.id), chain = raidOn?.entries.find((e) => e.seat === seat)?.words.length ?? 0;
                const speaking = raidStage === null && p.id === view.currentPlayerId;
                const said = !p.isYou && raidStage === 'race' ? raidSaid[seat] ?? '' : '';
                const typed = p.isYou ? input.typed : speaking ? botTyped : said;
                // Yours only once you type: before that the word bar under the table says it, and an empty bubble over
                // your head was the same line twice (Brian, 2026-11-29, of the screen's clutter).
                const say = p.isYou ? !p.frozen && !!input.typed && raidStage !== 'warning' : (speaking || !!said) && !!typed;
                const L = (view.letter ?? '').toLowerCase();
                return (
                  <div className="sk-head" data-speaker={speaking || undefined} data-frozen={p.frozen || undefined}>
                    {say && (
                      <div className={`sk-say ${!p.isYou && botReject && !said ? 'sk-tag-reject' : ''}`} data-wait={(!speaking && !said) || undefined} data-said={said || undefined}
                        aria-label={p.isYou ? undefined : `${p.name} is typing`}>
                        {typed ? [...typed].map((ch, i) => (
                          <span key={i} data-first={i === 0 && p.isYou && raidStage === null ? (ch.toLowerCase() === L ? 'ok' : 'bad') : undefined}>{ch.toUpperCase()}</span>
                        )) : <span className="sk-say-ph">{`a word with ${L.toUpperCase()}…`}</span>}
                        {speaking && <i className="sk-say-caret" aria-hidden="true" />}
                      </div>
                    )}
                    {/* Wolf Raid (plan 1.10): the last raid's victim "wants revenge" until the next raid ends. Only a tag. */}
                    {game.raidLog?.revenge === Number(p.id) && !p.frozen && <span className="rd-revenge hm rc">wants revenge</span>}
                    <NamePlate
                      tokens name={p.name} you={p.isYou} turn={speaking || raidLead === seat} frozen={p.frozen} className="sk-seat-plate"
                      // Online, a filled seat is not marked (Brian, 2026-11-14: "dont say they are bots"); offline you chose the bots.
                      lead={p.difficulty && !room ? <span className="np-badge" role="img" aria-label={`${p.difficulty} bot`}>{BADGE[p.difficulty]}</span> : undefined}
                      lives={{ left: p.lives, max: maxLives }}
                      // A raid's race: the sheep's chain so far, counted after its wool.
                      trail={chain > 0 ? <span key={chain} className="np-count" role="img" aria-label={`chain of ${chain}`}>{chain}</span> : undefined}
                      over={p.frozen ? <Ice /> : undefined}
                    />
                  </div>
                );
              })(),
            };
          })}
        >
          <PlaceExtras mode={view.mode} reduced={reduced} streak={view.streakDays} />
          {storeMode === 'tour' && <TourMarks speaker={speaker} n={n} />}
          {raidsOn && (LOOK2
            ? look && <look.LookRaid n={n} ringOf={rel} still={reduced} gaze={wolfGaze} bodies={raidBodies} looking={raidLooking} />
            : <RaidWolf n={n} ringOf={rel} still={reduced} gaze={wolfGaze} />)}
        </Stage>
        )}
      </div>

      {/* A soft vignette holds the eye on the pile (plan V3.2 Part 2). */}
      {!practice && (
        <div className="pointer-events-none absolute inset-0 z-[5]" style={{ background: 'radial-gradient(ellipse at center, transparent 58%, rgba(59, 48, 40, 0.28) 100%)' }} aria-hidden="true" />
      )}

      {/* Top row: round and twist (left), controls (right). The letter and the clock live in the scene. Clear of a notch
          (plan file 14, change 5): every inset is 0 on a computer, so nothing moves there. */}
      <header className="pointer-events-none relative z-40 flex items-start justify-between gap-2 p-2 pt-[max(8px,env(safe-area-inset-top))] pr-[max(8px,env(safe-area-inset-right))] pl-[max(8px,env(safe-area-inset-left))]">
        <div className="flex flex-col items-start gap-1">
          {practice ? null : (
            <div className="sk-hud-tab sk-hud-card hm rc">
              <span className="sk-hud-round">{game.phase === 'gameOver'
                ? <span className="sk-hud-big">Game over after {view.round} round{view.round === 1 ? '' : 's'}</span>
                : raidStage !== null ? <>
                  <span className="sk-hud-big">Wolf raid</span>
                  <span className="sk-hud-small">the longest chain wins</span>
                </> : <>
                  <span className="sk-hud-big">Round <b>{view.round}</b></span>
                  <span className="sk-hud-small">{`${game.players.filter((p) => !p.frozen).length} sheep left${mobile ? '' : game.turn ? `, ${Math.round((game.turn.endsAt - game.turn.startedAt) / 1000)} s turns` : view.turnSeconds ? `, ${Math.round(view.turnSeconds)} s turns` : ''}`}</span>
                </>}</span>
              <TwistSign twist={view.twist} state={signState} compact={mobile} />
            </div>
          )}
        </div>
        {/* Home's corner: square wool slabs (Brian, 2026-11-23: the round wooden pegs were "outdated ui"). */}
        <Corner className="pointer-events-auto flex-wrap justify-end">
          <IconSlab onClick={() => setSheet('cheat')} aria-label="How to play" title="How to play"><BookIcon /></IconSlab>
          <IconSlab onClick={() => setSheet('chain')} aria-label="Chain history" title="Chain history"><ChainIcon /></IconSlab>
          {storeMode === 'room' && <IconSlab onClick={() => setSheet('chat')} aria-label="Room chat" title="Room chat"><ChatIcon /></IconSlab>}
          <SoundMenu />
          <IconSlab onClick={() => setSheet('leave')} aria-label="Leave game" title="Leave game"><CloseIcon /></IconSlab>
        </Corner>
      </header>

      {practice ? null : (
        <Ledger players={ranked} turnId={view.currentPlayerId} maxLives={maxLives} compact={mobile}
          lastWords={Object.fromEntries(ranked.map((p) => [p.id, game.players[Number(p.id)].lastWord]))} />
      )}

      {/* Feedback words float over the middle of the table. */}
      <div className={`pointer-events-none absolute inset-x-0 z-[25] flex flex-col items-center gap-5 top-[30%]`} aria-hidden="true">
        {fx.filter((f) => !f.high).map((f) => <div key={f.id}>{f.node}</div>)}
      </div>
      <div className="rd-top rd-top--ribbon" data-phone={mobile || undefined} aria-hidden="true">
        {fx.filter((f) => f.high).map((f) => <div key={f.id}>{f.node}</div>)}
      </div>

      {/* The alarm: faster turns, a twist. One at a time, right across the screen, over everything but
          the end board, with the screen's edges flashing its colour. */}
      {alarm && game.phase !== 'gameOver' && (
        <>
          <div key={`flash-${alarm.id}`} className={`sk-alarm-flash sk-alarm-flash-${alarm.tone} z-[33]`} aria-hidden="true" />
          <div className="pointer-events-none absolute inset-x-0 top-[15%] z-[34]">
            <Alarm key={alarm.id} tone={alarm.tone} label={alarm.label} title={alarm.title} sub={alarm.sub} compact={mobile} ms={alarm.ms ?? (mobile ? 2600 : 3000)} />
          </div>
        </>
      )}

      {/* A Wolf Raid between two turns (src/engine/raid): its warning, race, choice and fleece, over the table. */}
      {game.phase === 'raid' && game.raid && <RaidBoard game={game} mySeat={mySeat} name={(seat) => name(String(seat))} avatar={(seat) => avatarOf({ id: String(seat), isYou: seat === mySeat })} phone={mobile} looking={raidLooking} />}

      {/* Every solo table opens by saying who is at it, so nobody takes the farm's sheep for people. Over the letter card,
          which can sit anywhere the barn's camera puts it. */}
      {game.phase === 'intro' && game.round === 1 && (storeMode === 'quick' || storeMode === 'daily') && (
        <div className="pointer-events-none absolute inset-x-0 top-[15%] z-[34] flex justify-center px-3">
          <Notice tone="wood" size="lg" title={farmSheepLine(n - 1)} />
        </div>
      )}

      {showTally && (
        <div className="absolute inset-0 z-30 flex items-center justify-center p-4">
          <TallyBoard players={ranked} round={game.round - 1} isGameEnd={false} maxLives={maxLives} nextTurnSeconds={roundTurnMs(game.round) / 1000} />
        </div>
      )}

      {/* The input strip leaves with the game: the end board is the only thing to act on. */}
      {game.phase !== 'gameOver' && !practice && (
        <div className="relative z-20 mt-auto">
          <InputStrip
            letter={raidStage !== null ? input.raidLetter : view.letter ?? ''} typed={input.typed} myTurn={input.myTurn}
            turnName={game.phase === 'raid' ? 'The wolf' : (view.currentPlayerId || view.nextPlayerId) === '' ? 'Next sheep' : name(view.currentPlayerId || view.nextPlayerId)}
            onChange={input.onChange} onSubmit={input.submit} acceptKey={input.acceptKey} out={!!game.players[mySeat]?.frozen}
            message={input.message} turnKey={game.turn?.seat}
            rule={raidStage !== null ? undefined : roundRule}
            // A Wolf Raid: the bar is the race's through the warning and the race, and steps aside for the rest.
            raid={game.raid && (raidStage === 'warning' || raidStage === 'race') ? {
              stage: raidStage === 'race' ? 'race' : 'ready', letterShown: raidLetterShown, startsAt: game.raid.raceStartsAt, endsAt: game.raid.raceEndsAt,
              chain: game.raid.entries.find((e) => e.seat === mySeat)?.words ?? [],
            } : undefined}
            hidden={raidStage !== null && raidStage !== 'warning' && raidStage !== 'race'}
            onPass={storeMode !== 'tour' && !practice && game.phase === 'playing' && game.players[mySeat]?.passedRound !== game.round ? () => void useStore.getState().act({ type: 'pass', seat: mySeat }) : undefined}
            hints={input.learning ? { ideas: input.ideas, onHint: input.hintIdeas, onPick: input.useIdea } : undefined}
          />
        </div>
      )}

      {/* Coach tips only while a turn is running: never over the round tally or the end board. */}
      {storeMode === 'tour' ? <PaintedTour /> : <div className={game.phase === 'playing' ? '' : 'hidden'}><GameTips /></div>}
      {game.phase === 'gameOver' && (practice ? null : finale === 'results' && (
        <Results players={ranked} podium={ranked.map((p, i) => ({ key: p.id, name: p.name, place: i + 1, avatar: avatarOf(p), level: coatLevel(Math.max(p.lives, 1), maxLives), isYou: p.isYou }))} />
      ))}
      {sheet && sheet !== 'leave' && (
        <Sheet title={{ cheat: 'How to play', chain: 'Chain history', chat: 'Room chat' }[sheet]} onClose={() => setSheet(null)}>
          {sheet === 'cheat' && <RulesCard />}
          {sheet === 'chain' && <ChainList game={game} />}
          {sheet === 'chat' && <div className="sk-chat-card rc-well"><ChatPanel height="h-56" compact /></div>}
        </Sheet>
      )}
      {sheet === 'leave' && (
        <Scrim onClose={() => setSheet(null)}>
          <Dialog label="Leave game" title="Leave this table?" className="sk-leave" onClick={(e) => e.stopPropagation()}>
            <p>{storeMode === 'daily' ? 'Your daily attempt is used.' : rankedRoom ? 'Leaving a ranked game counts as a loss: you are placed as if you had just frozen. A farm sheep takes your seat.' : 'This game will end.'}</p>
            <div className="md-row">
              <Slab tone="lantern" autoFocus onClick={() => setSheet(null)}>Stay</Slab>
              <Slab onClick={quit}>Leave</Slab>
            </div>
          </Dialog>
        </Scrim>
      )}
      <DevLine />
    </div>
  );
}

/** A clipboard for the rules, the chain and the chat (V6 Part 6.2): paper under a brass clip on a light board. */
function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  return (
    // Laid over the part of the screen that can be seen (--vvtop, --vvh: the visual viewport, which the keyboard
    // shortens), so with the keyboard up the sheet stands above it, not behind it (plan file 14, change 4).
    <div className="fixed inset-x-0 z-50 flex items-end justify-center p-3 sm:items-center" style={{ top: 'var(--vvtop, 0px)', height: 'var(--vvh, 100dvh)', background: 'color-mix(in srgb, var(--ink) 45%, transparent)' }} onClick={onClose}>
      <Dialog title={title} onClose={onClose} className="sk-table-sheet" onClick={(e) => e.stopPropagation()}>
        {children}
      </Dialog>
    </div>
  );
}

const DREAM_LINE = 'Tonight’s dream is still waiting: Counting Sheep, on the farm.';
/** Read once: the table renders often and this reads storage. */
const useDreamWaiting = () => useMemo(() => !getDream(localDateKey(new Date())), []);

/** What a finished game earns in the Trading Post (shop/economy.ts): the same for the early payment and for the board that shows it. */
const wordsOf = (game: GameState, seat: number) => game.history.filter((h) => h.seat === seat && h.kind === 'play' && h.word).map((h) => h.word!);
const quickReward = (game: GameState, seat: number): GameReward => ({ mode: 'quick', won: !!game.winners?.includes(seat), words: wordsOf(game, seat) });
const practiceReward = (game: GameState, score: number): GameReward => ({ mode: 'practice', score, words: wordsOf(game, 0) });

function Results({ players, podium }: { players: PlayerView[]; podium: PodiumEntry[] }) {
  const game = useStore((s) => s.game)!;
  const mode = useStore((s) => s.mode);
  const mySeat = useStore((s) => s.mySeat);
  const streak = useStore((s) => s.streak);
  const dailyDate = useStore((s) => s.dailyDate);
  const rematch = useStore((s) => s.rematch);
  const quit = useStore((s) => s.quit);
  const [copied, setCopied] = useState(false);
  // Play again after a room's game (Brian, 2026-12-03): a queue's player queues again, a lobby goes back to its waiting
  // room. `held`: someone else has already brought the lobby back, and this end screen is all that is in the way.
  const queued = useRoomStore((s) => !!s.room?.queue);
  const asking = useRoomStore((s) => s.entering);
  const held = useRoomStore((s) => s.held);
  const again = useRoomStore((s) => s.again);
  // The scoreboard is up at once beside the podium; it can be hidden for a screenshot and shown again.
  const stats = true;
  const [hidden, setHidden] = useState(false);
  const reducedMotion = useStore((s) => s.reduceMotion);
  const phone = usePhoneLayout();
  // Read once: the table renders often and this reads storage.
  const days = useMemo(() => (mode === 'daily' ? streakDays(new Date(`${dailyDate ?? utcDateKey(new Date())}T12:00:00Z`)) : []), [mode, dailyDate]);
  const result = useStore((s) => s.gameResult);
  const dreamWaiting = useDreamWaiting();
  const me = game.players[mySeat];
  // Wool Coins for a finished Quick Game (not rooms, the daily or the tutorial), paid once.
  const payout = usePayout(mode === 'quick' ? `quick:${game.seed}` : null, quickReward(game, mySeat));
  const tiles: [string, number, number | undefined, boolean | undefined][] = [
    ['Wool kept', me.lives, result?.bests.wool, result?.beat.wool],
  ];

  const place = players.findIndex((p) => p.isYou) + 1;
  const share = async () => {
    const text = [
      `${PAINTED_GAME_TITLE}${mode === 'daily' && dailyDate ? `: Daily ${dailyDate}` : ''}`,
      place === 1 ? `Last sheep standing out of ${game.players.length}!` : `Lasted to #${place} of ${game.players.length}`,
      `Longest word: ${me.longestWord.length} letters`,
      mode === 'daily' && streak > 1 ? `${streak}-day streak` : '',
      `${location.origin}${import.meta.env.BASE_URL}`,
    ].filter(Boolean).join('\n');
    await shareCard({
      title: PAINTED_GAME_TITLE,
      headline: place === 1 ? `Last sheep standing of ${game.players.length}!` : `Lasted to #${place} of ${game.players.length}`,
      lines: [`Longest word: ${me.longestWord.length} letters`],
    }, text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <>
      <Podium entries={podium} reduced={reducedMotion} phone={phone} aside={stats && !hidden} />
      {stats && hidden && (
        <span className="sk-final-show hm rc"><Slab size="sm" onClick={() => setHidden(false)}>Show the scoreboard</Slab></span>
      )}
      {stats && !hidden && (
        <div className="sk-final-wrap">
          {/* The scoreboard: the modern kit's dialog (Brian, 2026-11-23: the dashed see-through box was outdated). */}
          <Dialog label="Game over" className="sk-final" onClose={() => setHidden(true)} closeLabel="Hide the scoreboard"
            title={(() => { const w = players.find((p) => game.winners?.map(String).includes(p.id)) ?? players[0]; return w.isYou ? 'You are the last sheep standing!' : `${w.name} is the last sheep standing!`; })()}>
            <ol className="sk-final-rows">
              {players.map((p, i) => <LedgerRow key={p.id} player={p} place={i + 1} maxLives={startingWool(game.settings)} ringed={game.winners?.map(String).includes(p.id)} />)}
            </ol>
            <p className="sk-final-note">{place === 1 ? 'You outlasted everyone. The knitted scarf is yours.' : `You lasted to #${place} of ${game.players.length}. The last sheep standing gets the knitted scarf.`}</p>
            {mode === 'room' && <RatedSlip />}
            {dreamWaiting && <p className="sk-final-note">{DREAM_LINE}</p>}
            <div className="sk-final-stats">
              {tiles.map(([key, v, best, beat]) => (
                <div key={key} className="sk-final-stat rc-tile" data-beat={beat || undefined}>
                  <b>{v}</b><span>{key}{best !== undefined ? `, ${beat ? 'new best!' : `best ${best}`}` : ''}</span>
                </div>
              ))}
              <div className="sk-final-stat rc-tile" data-beat={result?.beat.longest || undefined}>
                <b>{me.longestWord ? me.longestWord.toUpperCase() : '–'}</b>
                <span>Longest word{result?.bests.longest ? `, ${result.beat.longest ? 'new best!' : `best ${result.bests.longest.toUpperCase()}`}` : ''}</span>
              </div>
              {/* Wolf Raid (plan 1.10): how many raids you won and how often you were fleeced, only when the game had raids. */}
              {game.settings.raids && game.settings.raids !== 'off' && (<>
                <div className="sk-final-stat rc-tile"><b>{game.raidLog?.won[mySeat] ?? 0}</b><span>Raids won</span></div>
                <div className="sk-final-stat rc-tile"><b>{game.raidLog?.fleeced[mySeat] ?? 0}</b><span>Times fleeced</span></div>
              </>)}
            </div>
            {payout && <PayoutLines payout={payout} className="sk-final-note" />}
            {mode === 'room' && <RewardBanner />}
            {mode === 'daily' && (
              <div className="sk-final-streak" aria-label={`Daily streak: ${days.filter(Boolean).length} of the last 7 days played`}>
                <span className="sk-final-days" aria-hidden="true">{days.map((on, i) => <i key={i} data-on={on || undefined} data-today={i === days.length - 1 || undefined} />)}</span>
                <span>Daily streak: <b>{streak}</b></span>
              </div>
            )}
            <div className="md-stack sk-final-actions">
              {held && <p className="sk-final-note">The lobby is open again.</p>}
              {mode === 'quick' && <Slab tone="lantern" onClick={rematch} autoFocus>Play again</Slab>}
              {mode === 'room' && <Slab tone="lantern" onClick={again} disabled={asking} autoFocus data-again>{!asking ? 'Play again' : queued ? 'Finding a game…' : 'Opening the lobby…'}</Slab>}
              <div className="md-row">
                <Slab onClick={share}>{copied ? 'Copied!' : 'Share'}</Slab>
                <Slab onClick={quit}>{mode === 'room' ? 'Leave room' : 'Back to the farm'}</Slab>
              </div>
            </div>
          </Dialog>
        </div>
      )}
    </>
  );
}
