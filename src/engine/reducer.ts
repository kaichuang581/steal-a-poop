import { BOT_PROFILES, PERSONALITIES, bankThresholdFor, pickBotWord } from './bots';
import {
  AFTERMATH_MS, ANNOUNCE_MS, ANNOUNCE_TAIL_MS, BASE_TURN_MS, BOT_PRESSURE_FAIL, CARRY_OPENING_TURN_MS, PASS_MIN_MS, FIRST_ROUND_TURN_MS, INTRO_MS, LAST_ROUND_TURN_MS, PRACTICE_BOT_MS,
  CORNER_LETTERS, PRACTICE_TURN_MS, SOFT_GAME_PRESSURE, STUCK_LIMIT, TURN_MS_BY_ROUND,
} from './constants';
import type { Dictionary } from './dictionary';
import { ALL_MODIFIERS, modifierForRound } from './game';
import { drawInt, drawPick, drawRandom } from './rng';
import { computeWinners } from './standings';
import { carriedTurnMs, practiceTurnMs, roundTurnMs, turnDurationMs, wordShiftMs } from './timer';
import type { Action, ActionResult, Difficulty, EventKind, GameState, Round } from './types';
import { suggestCorrection } from './typos';
import { hasPlayableWord, validateWord } from './validation';
import { advanceRaid, chooseVictim, planRaid, raidNeedsAdvance, raidSettingFor, shouldRaid, startRaid, submitRaidWord } from './raid';
import type { RaidState } from './raid';
import { STEAL_MS } from './raid/raidConfig';

export interface EngineContext {
  dict: Dictionary;
}

const MAX_EVENTS = 40;
/**
 * The next seat after `seat` that can still take a turn this round: not frozen and under the round's turn count.
 * Null when nobody can.
 */
function nextSeat(s: GameState, seat: number): number | null {
  const n = s.players.length;
  // A practice run has no rounds: the two seats just take turns until the human's clock runs out.
  if (s.mode === 'practice') return (seat + 1) % n;
  for (let i = 1; i <= n; i++) {
    const p = s.players[(seat + i) % n];
    if (!p.frozen && p.turnsTaken < s.settings.turnsPerRound) return p.id;
  }
  return null;
}

function emit(s: GameState, at: number, kind: EventKind, seat: number | null, text: string, amount = 0, word?: string) {
  s.eventSeq += 1;
  s.events.push({ id: s.eventSeq, at, kind, seat, text, amount, ...(word ? { word } : {}) });
  if (s.events.length > MAX_EVENTS) s.events.splice(0, s.events.length - MAX_EVENTS);
}

/**
 * How long a bot takes to answer. Response times are tuned for a 10 s turn, so they scale with the round's turn
 * length: a bot answers at the same point of a 15 s first-round turn as of a 5 s last-round one.
 */
function botResponseMs(s: GameState, difficulty: Difficulty, turnMs: number = roundTurnMs(s.round)): number {
  const scale = turnMs / BASE_TURN_MS;
  const [lo, hi] = BOT_PROFILES[difficulty].responseMs;
  return drawInt(s, Math.round(lo * scale), Math.round(hi * scale));
}

/** Starts `seat`'s turn. `wait` is how long after `t` its fuse is lit (the beat after a bomb has gone off). */
function startTurn(s: GameState, seat: number, t: number, wait = 0) {
  const active = s.players[seat];
  t += wait;
  const tour = s.mode === 'tour';
  const roundBaseMs = turnDurationMs(0, s.modifier, roundTurnMs(s.round));
  // Time carry (normal games only): the opening turn is 10 s, then the last word's shift is applied to this turn once.
  const carryOn = s.mode === 'normal' && !!s.settings.timeCarry && s.settings.timeCarry !== 'off';
  const carriedMs = !carryOn ? roundBaseMs : s.history.length === 0 ? CARRY_OPENING_TURN_MS : carriedTurnMs(roundBaseMs, s.carryMs ?? 0);
  const baseMs = s.mode === 'practice' ? practiceTurnMs(s.settings.practiceClock ?? 15, s.players[0].wordsPlayed) : carriedMs;
  s.carryMs = 0;
  // A passed bomb: this sheep gets the fuse that was left, once.
  const turnBaseMs = s.passMs ?? baseMs;
  delete s.passMs;
  // Only the tour gives the human a long turn (its steps take reading): every other game runs on its own clock, so
  // the clock under the letter never says one thing on your turn and another on the bots'.
  const durationMs = tour && active.isHuman ? PRACTICE_TURN_MS : turnBaseMs;
  const endsAt = t + durationMs;
  let botActAt: number | null = null;
  if (!active.isHuman) {
    if (tour) botActAt = t + drawInt(s, 1200, 2200); // the tutorial's bots answer quickly
    else if (s.mode === 'practice') botActAt = t + drawInt(s, PRACTICE_BOT_MS[0], PRACTICE_BOT_MS[1]);
    else botActAt = Math.min(t + botResponseMs(s, active.difficulty!, turnBaseMs), endsAt - 50);
  }
  s.turn = { seat, startedAt: t, endsAt, durationMs, botActAt };
}

function concludeTurn(s: GameState, ctx: EngineContext, t: number, wait = 0) {
  const turn = s.turn!;
  if (s.phase === 'gameOver') { s.turn = null; return; }
  s.players[turn.seat].turnsTaken += 1;
  s.turn = null;
  // Frozen players are skipped, so the round ends once every unfrozen player has used their turns.
  const next = nextSeat(s, turn.seat);
  if (next === null) { s.lastSeat = turn.seat; return endRound(s, t, wait); }
  // A Wolf Raid comes between two turns: it holds the next sheep's turn back whole, and starts once the bomb that may
  // have just gone off is done going off (`wait`).
  const alive = s.players.filter((p) => !p.frozen);
  const taken = s.players.reduce((n, p) => n + p.turnsTaken, 0);
  if (shouldRaid({ gap: s.raidGap ?? null, turnsTaken: taken, alive: alive.length, gameOver: false })) {
    s.raidGap = null;
    s.phase = 'raid';
    s.raidNext = next;
    s.raid = startRaid({
      seed: s.seed, round: s.round, now: t + wait,
      sheep: alive.map((p) => ({ seat: p.id, isHuman: p.isHuman, difficulty: p.difficulty, lives: p.lives })),
      lastFleecedBy: s.raidLog?.lastFleecedBy,
    }, ctx);
    emit(s, t + wait, 'raid', null, 'A wolf is near!', 0, s.raid.letter);
    return;
  }
  startTurn(s, next, t, wait);
}

/**
 * The fleece, as it starts (plan 4.4: the victim's meter drops at once): the victim loses the wool the winning chain
 * took (never its last: nobody is chosen on one wool, so a raid freezes nobody) and nobody gains any (Kai, 2026-12-02:
 * wool is destroyed). Once a raid: `raidPaid`.
 */
function payRaid(s: GameState) {
  const r = s.raid;
  const o = r?.outcome;
  if (!r || s.raidPaid || !o || o.why !== 'fleeced' || o.winner === null || o.victim === null) return;
  s.raidPaid = true;
  const at = r.phase === 'steal' ? r.phaseEndsAt - STEAL_MS : r.phaseEndsAt;
  const log = s.raidLog ?? { lastFleecedBy: {}, won: {}, fleeced: {} };
  const victim = s.players[o.victim];
  if (o.wool > 0) victim.lives = Math.max(1, victim.lives - o.wool);
  log.lastFleecedBy = { ...log.lastFleecedBy, [o.victim]: o.winner };
  log.won = { ...log.won, [o.winner]: (log.won[o.winner] ?? 0) + 1 };
  log.fleeced = { ...log.fleeced, [o.victim]: (log.fleeced[o.victim] ?? 0) + 1 };
  log.revenge = o.victim;
  s.raidLog = log;
  emit(s, at, 'raid', o.victim, `${s.players[o.winner].name} fleeced ${victim.name}!`, o.wool);
}

/** The raid is over. The turn it held back starts now, whole: the raid used no game time. */
function finishRaid(s: GameState, r: RaidState) {
  const at = r.phaseEndsAt;
  const o = r.outcome;
  payRaid(s);
  if (!o || o.why !== 'fleeced') {
    const log = s.raidLog ?? { lastFleecedBy: {}, won: {}, fleeced: {} };
    if (o?.winner != null) log.won = { ...log.won, [o.winner]: (log.won[o.winner] ?? 0) + 1 };
    log.revenge = null;
    s.raidLog = log;
    emit(s, at, 'raid', null, o?.why === 'no_target' ? 'Every sheep is on its last wool: the wolf leaves with nothing' : 'The wolf leaves hungry', 0);
  }
  s.raidPaid = false;
  s.raid = null;
  const next = s.raidNext;
  s.raidNext = null;
  s.phase = 'playing';
  if (next == null || s.players[next].frozen) {
    const after = nextSeat(s, next ?? 0);
    if (after === null) return endRound(s, at);
    return startTurn(s, after, at);
  }
  startTurn(s, next, at);
}

/** Wool can't go below zero or above the cap; at zero the sheep freezes. Returns true if it froze. */
function loseWool(s: GameState, seat: number, t: number, why: string): boolean {
  const p = s.players[seat];
  if (p.frozen || p.lives <= 0) return false;
  p.lives -= 1;
  emit(s, t, 'lifeLost', seat, `${p.name} lost a wool ball${why ? ` (${why})` : ''}`, p.lives);
  if (p.lives > 0) return false;
  p.frozen = true;
  p.frozenAt = t;
  emit(s, t, 'frozen', seat, `${p.name} is frozen solid`);
  checkLastSheep(s, t);
  return true;
}

/** The game ends the moment one sheep (or none) is left unfrozen: last sheep standing wins. */
function checkLastSheep(s: GameState, t: number) {
  if (s.phase === 'gameOver') return;
  const alive = s.players.filter((p) => !p.frozen);
  if (alive.length > 1) return;
  s.phase = 'gameOver';
  s.introEndsAt = null;
  s.winners = computeWinners(s.players);
  emit(s, t, 'gameOver', null, alive.length ? `${alive[0].name} is the last sheep standing` : 'Game over');
}

/**
 * What a round's start announces (V3 alarms, Brian 2026-11-05 and 2026-11-23): faster turns when this round's turn is
 * shorter than the last one's, and its twist. Normal games only: the tutorial and practice announce nothing.
 */
export function roundAnnouncements(s: GameState): { faster: boolean; twist: boolean } {
  if (s.mode !== 'normal' || s.round <= 1) return { faster: false, twist: false };
  return { faster: roundTurnMs(s.round) < roundTurnMs(s.round - 1), twist: ALL_MODIFIERS.includes(s.modifier) };
}

/**
 * A round ends: the next one opens with its intro. The intro starts once the bomb that ended the round has finished
 * going off (`wait`, the aftermath), and lasts long enough for every announcement to be read before the first fuse is
 * lit (ANNOUNCE_MS each, then ANNOUNCE_TAIL_MS); a round with nothing to announce keeps the plain INTRO_MS from `t`.
 * The roundStart event carries `wait` as its amount: when the screen should start announcing.
 */
function endRound(s: GameState, t: number, wait = 0) {
  s.pile = 0;
  s.trap = null;
  if (s.phase === 'gameOver') return;
  s.round = (s.round + 1) as Round;
  s.modifier = modifierForRound(s.modifierDeck, s.round);
  s.used = [];
  s.history = [];
  for (const p of s.players) {
    p.turnsTaken = 0;
  }
  s.phase = 'intro';
  const a = roundAnnouncements(s), n = Number(a.faster) + Number(a.twist);
  s.introEndsAt = n ? t + wait + n * ANNOUNCE_MS + ANNOUNCE_TAIL_MS : t + Math.max(wait, INTRO_MS);
  emit(s, t, 'roundStart', null, `Round ${s.round}`, n ? wait : 0);
}

// There are no traps (Brian, 2026-11-13: "idk why it says that getting someone killed will 'give you a wool ball' because
// that is not how the game works? if that is how the game works for some odd reason fix it immediately"). A word ending
// in X, Z, Q or J used to trap the next sheep: if it ran out of time, the sheep that set the trap gained a wool ball.
// Now nothing is ever gained. Wool is only lost, by running out of time, and `GameState.trap` is always null (the field
// and the `trapSprung` event kind stay in the types so saved games and an older server's states still read).

function recordWord(s: GameState, seat: number, word: string, points: number) {
  const p = s.players[seat];
  p.lastWord = word;
  p.wordsPlayed += 1;
  if (word.length > p.longestWord.length) p.longestWord = word;
  if (!p.bestWord || points > p.bestWord.points) p.bestWord = { word, points };
  s.used.push(word);
  s.chainLetter = word[word.length - 1];
  s.stuck = null;
  if (s.settings.timeCarry === 'more') s.carryMs = wordShiftMs(word);
  else if (s.settings.timeCarry === 'less') s.carryMs = -wordShiftMs(word);
}

function playTurn(s: GameState, ctx: EngineContext, seat: number, word: string, t: number) {
  recordWord(s, seat, word, word.length);
  s.history.push({ round: s.round, seat, kind: 'play', word, points: 0 });
  emit(s, t, 'play', seat, `${s.players[seat].name}: ${word.toUpperCase()}`, 0, word);
  concludeTurn(s, ctx, t);
}

/** Who loses wool when a turn runs out: everyone in a normal game; in a practice run only the human, whose one life ends it. */
function woolAtStake(s: GameState, seat: number): boolean {
  if (s.mode === 'tour') return false;
  if (s.mode === 'practice') return s.players[seat].isHuman;
  return true;
}

/**
 * Only a turn with no word submitted ends this way. A bad word never costs a turn. Running out costs a wool ball. When
 * STUCK_LIMIT sheep in a row have run out on the same letter, the chain moves to a fresh one (normal games; Brian,
 * 2026-11-23: "after 2 people die to the same thing, the bomb resets with a new letter").
 */
function failTurn(s: GameState, seat: number, t: number, ctx: EngineContext) {
  const p = s.players[seat];
  s.history.push({ round: s.round, seat, kind: 'timeout', word: null, points: 0 });
  s.carryMs = 0;
  emit(s, t, 'timeout', seat, `Time's up for ${p.name}`, 0);
  if (woolAtStake(s, seat)) loseWool(s, seat, t, '');
  if (s.mode === 'normal' && s.phase !== 'gameOver') {
    const letter = s.chainLetter;
    s.stuck = s.stuck?.letter === letter ? { letter, count: s.stuck.count + 1 } : { letter, count: 1 };
    if (s.stuck.count >= STUCK_LIMIT) {
      // A fresh start: never the letter that was stuck, nor a corner letter (X, Z, Q, J, Y, K).
      drawChainLetter(s, ctx, t, `${s.stuck.count} sheep in a row ran out on ${letter.toUpperCase()}`, [letter, ...CORNER_LETTERS]);
      s.stuck = null;
    }
  }
  // The bomb has gone off: the table takes a beat before the next fuse is lit.
  concludeTurn(s, ctx, t, AFTERMATH_MS);
}

const ALPHABET = 'abcdefghijklmnopqrstuvwxyz'.split('');

/**
 * A round can open on a letter nothing is legal for (letter E under "No E" is the classic case, and
 * the chain letter carries over between rounds). Pick another seeded letter so no round is dead.
 */
function ensurePlayable(s: GameState, ctx: EngineContext, at: number) {
  if (hasPlayableWord(ctx.dict, s.chainLetter, s.used, s.modifier)) return;
  drawChainLetter(s, ctx, at, 'No legal word starts here');
}

/** Moves the chain to a fresh seeded letter with legal words left, favouring letters with plenty of them. */
function drawChainLetter(s: GameState, ctx: EngineContext, at: number, why: string, avoid: readonly string[] = []) {
  const allowed = ALPHABET.filter((l) => hasPlayableWord(ctx.dict, l, s.used, s.modifier));
  const kept = allowed.filter((l) => !avoid.includes(l));
  const options = kept.length ? kept : allowed;
  if (!options.length) return;
  const common = options.filter((l) => ctx.dict.startingWith(l).length >= 300);
  const pool = common.length ? common : options;
  s.chainLetter = pool[Math.floor(drawRandom(s) * pool.length)];
  emit(s, at, 'chainReset', null, `${why}, so the chain letter is now ${s.chainLetter.toUpperCase()}`, 0, s.chainLetter);
}

type Due = { at: number; kind: 'botAct' | 'timeout' };

function nextDue(s: GameState, now: number): Due | null {
  const turn = s.turn!;
  const candidates: Due[] = [];
  if (turn.botActAt !== null) candidates.push({ at: turn.botActAt, kind: 'botAct' });
  candidates.push({ at: turn.endsAt, kind: 'timeout' });
  let best: Due | null = null;
  for (const c of candidates) if (c.at <= now && (!best || c.at < best.at)) best = c;
  return best;
}

/** What the bot on turn does: fumble, or play a word. Draws from the game's random stream like any bot action. */
export type BotPlan = { kind: 'bank' } | { kind: 'fail' } | { kind: 'play'; word: string };

/**
 * A bot's chance of fumbling: its base, plus more as turns get shorter (none at 15 s, BOT_PRESSURE_FAIL at 5 s), plus a
 * little more every round spent at 5 s, so the game always closes in on its last sheep. A soft game adds a little more.
 */
export function botFailRate(s: GameState, difficulty: Difficulty): number {
  const ms = roundTurnMs(s.round);
  const squeeze = (FIRST_ROUND_TURN_MS - ms) / (FIRST_ROUND_TURN_MS - LAST_ROUND_TURN_MS);
  const floorRounds = Math.max(0, s.round - TURN_MS_BY_ROUND.length);
  const soft = s.settings.softGame ? SOFT_GAME_PRESSURE : 0;
  return Math.min(0.85, BOT_PROFILES[difficulty].failRate + BOT_PRESSURE_FAIL * (squeeze + soft) + floorRounds * 0.05);
}

function decideBotTurn(s: GameState, ctx: EngineContext): BotPlan {
  const bot = s.players[s.turn!.seat];
  const scripted = s.mode === 'tour'; // tutorial bots never fumble
  const profile = BOT_PROFILES[bot.difficulty!];
  if (!scripted && drawRandom(s) < botFailRate(s, bot.difficulty!)) return { kind: 'fail' };
  const word = pickBotWord({
    dict: ctx.dict, chainLetter: s.chainLetter, used: s.used, modifier: s.modifier,
    prefer: profile.prefer, random: () => drawRandom(s), corner: s.mode === 'practice' ? profile.corner : undefined,
  });
  return word ? { kind: 'play', word } : { kind: 'fail' };
}

function runBotTurn(s: GameState, ctx: EngineContext, t: number) {
  const turn = s.turn!;
  turn.botActAt = null;
  const plan = decideBotTurn(s, ctx);
  // A bot that can't find a word doesn't give up at once: like a person, it stares at the clock until it runs out.
  if (plan.kind !== 'play') {
    // A practice bot can't end the run, so its fumble just hands you a fresh letter at once.
    if (s.mode === 'practice') {
      drawChainLetter(s, ctx, t, `${s.players[turn.seat].name} fumbled`);
      concludeTurn(s, ctx, t);
    }
    return;
  }
  playTurn(s, ctx, turn.seat, plan.word, t);
  // A run never dead-ends on you: the letter the bot leaves always has a legal word.
  if (s.mode === 'practice') ensurePlayable(s, ctx, t);
}

/**
 * What the bot on turn is going to do, for display only (the table types its word out): the same decision the bot
 * makes when it acts, taken on a copy, so the game and its random stream are untouched. Null on a human's turn.
 */
export function previewBotTurn(state: GameState, ctx: EngineContext): BotPlan | null {
  const t = state.turn;
  if (state.phase !== 'playing' || !t || t.botActAt === null || state.players[t.seat].isHuman) return null;
  return decideBotTurn(structuredClone(state), ctx);
}

export function needsAdvance(s: GameState, now: number): boolean {
  if (s.phase === 'intro') return s.introEndsAt !== null && now >= s.introEndsAt;
  if (s.phase === 'raid') return !!s.raid && raidNeedsAdvance(s.raid, now);
  const t = s.turn;
  if (s.phase !== 'playing' || !t) return false;
  return t.endsAt <= now || (t.botActAt !== null && t.botActAt <= now);
}

/**
 * Runs everything that became due by `now` (intro end, bot moves, timeouts) in timestamp order. Returns the same object if nothing was due.
 */
export function advance(state: GameState, ctx: EngineContext, now: number): GameState {
  if (!needsAdvance(state, now)) return state;
  const s = structuredClone(state);
  for (;;) {
    if (s.phase === 'intro') {
      if (s.introEndsAt === null || now < s.introEndsAt) break;
      const at = s.introEndsAt;
      s.introEndsAt = null;
      s.phase = 'playing';
      ensurePlayable(s, ctx, at);
      // The order keeps going round the table across rounds (Brian, 2026-11-24: turns were being skipped): a round opens
      // with the seat after the one that took the last turn. Round 1 opens with seat 0. Frozen seats are passed over.
      const first = nextSeat(s, s.lastSeat ?? s.players.length - 1);
      // The round's Wolf Raid, if it has one: after how many of its turns (its own seeded stream, not the game's).
      const raids = raidSettingFor(s.settings, s.mode, s.seed);
      if (raids !== 'off') {
        const turns = s.players.filter((p) => !p.frozen).length * s.settings.turnsPerRound;
        s.raidGap = planRaid(raids, s.round, turns, s.seed);
      }
      if (first === null) checkLastSheep(s, at);
      else startTurn(s, first, at);
      continue;
    }
    if (s.phase === 'raid') {
      if (!s.raid) break;
      const r = advanceRaid(s.raid, ctx, now);
      s.raid = r;
      payRaid(s);
      if (r.phase !== 'done') break;
      finishRaid(s, r);
      continue;
    }
    if (s.phase !== 'playing' || !s.turn) break;
    const due = nextDue(s, now);
    if (!due) break;
    switch (due.kind) {
      case 'timeout':
        failTurn(s, s.turn.seat, due.at, ctx);
        break;
      case 'botAct':
        runBotTurn(s, ctx, due.at);
        break;
    }
  }
  return s;
}

/**
 * A human left mid-game: a bot takes the seat and keeps the score, so the round keeps its size.
 * If it is their turn the bot answers on its normal schedule.
 */
export function replaceWithBot(state: GameState, seat: number, difficulty: Difficulty, now: number): GameState {
  const player = state.players[seat];
  if (!player || !player.isHuman || state.phase === 'gameOver') return state;
  const s = structuredClone(state);
  const p = s.players[seat];
  const personality = drawPick(s, PERSONALITIES);
  p.isHuman = false;
  p.difficulty = difficulty;
  p.personality = personality;
  p.bankThreshold = bankThresholdFor(personality, drawRandom(s));
  emit(s, now, 'seatBot', seat, `${p.name} left. A bot took their seat`);
  if (s.turn && s.turn.seat === seat) {
    // From when its fuse is lit, if that is still to come (the beat after a bomb): a bot never answers inside the beat.
    s.turn.botActAt = Math.max(now, s.turn.startedAt) + botResponseMs(s, difficulty);
  }
  return s;
}

/** Applies a human action at time `now`. Never mutates the input state. */
export function apply(state: GameState, ctx: EngineContext, action: Action, now: number): ActionResult {
  const s = structuredClone(advance(state, ctx, now));
  const reject = (reason: string): ActionResult => ({ state: s, accepted: false, reason });
  if (action.type === 'raidWord' || action.type === 'raidChoose') {
    if (s.phase !== 'raid' || !s.raid) return reject('no_raid');
    const out = action.type === 'raidWord'
      ? submitRaidWord(s.raid, ctx, action.seat, action.word, now)
      : chooseVictim(s.raid, ctx, action.seat, action.target, now);
    s.raid = out.state;
    payRaid(s);
    return out.accepted ? { state: s, accepted: true } : reject(out.reason ?? 'refused');
  }
  const turn = s.turn;
  if (s.phase !== 'playing' || !turn) return reject('not_playing');
  const player = s.players[action.seat];
  if (!player || !player.isHuman) return reject('no_such_player');
  const vctx = { dict: ctx.dict, chainLetter: s.chainLetter, used: s.used, modifier: s.modifier };
  const check = (word: string) => validateWord(word, vctx);
  // Only a word that is not in the dictionary or starts with the wrong letter can be a typo.
  const typoFix = (reason: string, word: string) =>
    reason === 'not_in_dictionary' || reason === 'wrong_start' ? suggestCorrection(word, vctx) : null;

  switch (action.type) {
    case 'play': {
      if (action.seat !== turn.seat) return reject('not_your_turn');
      const v = check(action.word);
      if (!v.ok) {
        // Never a penalty and the turn keeps running. A clear typo comes back with a suggested fix.
        const suggestion = typoFix(v.reason, action.word);
        return suggestion ? { ...reject(v.reason), suggestion } : reject(v.reason);
      }
      playTurn(s, ctx, turn.seat, v.word, now);
      return { state: s, accepted: true };
    }
    case 'pass': {
      if (action.seat !== turn.seat) return reject('not_your_turn');
      if (s.mode !== 'normal') return reject('no_pass');
      if (player.passedRound === s.round) return reject('already_passed');
      player.passedRound = s.round;
      // The fuse that is left: never more than the whole turn, if the bomb is passed before its fuse was even lit.
      s.passMs = Math.max(PASS_MIN_MS, Math.min(turn.durationMs, turn.endsAt - now));
      s.history.push({ round: s.round, seat: turn.seat, kind: 'pass', word: null, points: 0 });
      emit(s, now, 'pass', turn.seat, `${player.name} passed the bomb`);
      s.carryMs = 0;
      concludeTurn(s, ctx, now);
      return { state: s, accepted: true };
    }
    case 'bank':
      // There is no pile to bank any more: words just pass the turn on.
      return reject('no_bank');
  }
}
