import { useStore } from '../state/store';
import { fuseBeat, fuseTones } from './fuseVoices';
import type { TickVoice } from './fuseVoices';

export type SoundKind = 'play' | 'bank' | 'fanfare' | 'fail' | 'trap' | 'roundEnd' | 'alarm' | 'boom' | 'poof' | 'doorShut' | 'doorOpen' | 'crunch' | 'whistle';

let ctx: AudioContext | null = null;
let master: GainNode | null = null;

/** One gain node in front of the speakers, set from the volume setting before every sound. */
function destination(c: AudioContext): GainNode {
  if (!master) {
    master = c.createGain();
    master.connect(c.destination);
  }
  master.gain.value = useStore.getState().volume;
  return master;
}

/** Creates/resumes the AudioContext. Browsers only allow this inside a user gesture. */
export function unlockAudio(): void {
  try {
    if (!ctx) {
      const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AC) return;
      ctx = new AC();
    }
    if (ctx.state === 'suspended') void ctx.resume();
  } catch {
    /* audio unavailable: the game stays silent */
  }
}

/** The running audio context, once the first tap or key press has unlocked it (music.ts plays through it). */
export function audioContext(): AudioContext | null {
  return ctx?.state === 'running' ? ctx : null;
}

/** Audio starts only after the first tap or key press; the music starts with it. */
export function installAudioUnlock(): void {
  const handler = () => {
    unlockAudio();
    if (ctx?.state === 'running') {
      void import('./music').then((m) => m.startMusic());
      window.removeEventListener('pointerdown', handler);
      window.removeEventListener('keydown', handler);
    }
  };
  window.addEventListener('pointerdown', handler);
  window.addEventListener('keydown', handler);
}

function out(): AudioContext | null {
  if (!ctx || ctx.state !== 'running' || useStore.getState().muted) return null;
  return ctx;
}

interface ToneOpts { freq: number; at?: number; dur: number; type?: OscillatorType; vol?: number; to?: number }

function tone(c: AudioContext, { freq, at = 0, dur, type = 'sine', vol = 0.15, to }: ToneOpts) {
  const t0 = c.currentTime + at;
  const osc = c.createOscillator();
  const gain = c.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (to) osc.frequency.exponentialRampToValueAtTime(to, t0 + dur);
  gain.gain.setValueAtTime(0.0001, t0);
  gain.gain.exponentialRampToValueAtTime(vol * gainScale, t0 + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(gain).connect(destination(c));
  osc.start(t0);
  osc.stop(t0 + dur + 0.03);
}

/** A small bell: the note, its glassy partials, a little of the octave. Every chime in the game is one of these. */
function bell(c: AudioContext, freq: number, at: number, dur: number, vol: number) {
  tone(c, { freq, at, dur, vol });
  tone(c, { freq: freq * 2.76, at, dur: dur * 0.35, vol: vol * 0.18 });
  tone(c, { freq: freq * 5.4, at, dur: dur * 0.12, vol: vol * 0.07 });
}
/** A knock on wood: a short triangle that drops a little, with a soft body under it. */
function wood(c: AudioContext, freq: number, at: number, vol: number) {
  tone(c, { freq: freq * 1.25, at, dur: 0.07, type: 'triangle', vol, to: freq });
  tone(c, { freq: freq / 2, at, dur: 0.09, vol: vol * 0.5 });
}
/** C major pentatonic from C5: every pitched sound picks from it, so nothing clashes with the music. */
const PENTA = [523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1174.66, 1318.51, 1567.98, 1760, 2093];

/** Scales every tone's volume while a sound is being scheduled (the dream's alarm plays at low gain). */
let gainScale = 1;

/**
 * How the bomb sounds when it goes off: a shop cosmetic (src/skin/shop/catalog.ts, `burstExplodes`). A worn burst that
 * is not an explosion (a haystack, an aurora) goes off with the soft 'poof', not the ice blast. Never changes the timing.
 */
let softBoom = false;
export function setSoftBoom(soft: boolean): void { softBoom = soft; }

/** `exact` plays the kind asked for; otherwise 'boom' is whatever the worn burst sounds like. */
export function playSound(kind: SoundKind, gain = 1, exact = false): void {
  const c = out();
  if (!c) return;
  gainScale = gain;
  try { schedule(c, kind === 'boom' && softBoom && !exact ? 'poof' : kind); } finally { gainScale = 1; }
}

/**
 * Every sound the game makes, made of tones in the music's key: no buzzy waves and no noise (2026-11-22: a friend of
 * Brian's found the sounds "extremely annoying"; Brian, 2026-11-08: no static). Wood, bells and soft thumps, to fit a
 * farm in the snow.
 */
function schedule(c: AudioContext, kind: SoundKind): void {
  switch (kind) {
    case 'play': // a word taken: a knock and a bell a fifth up
      wood(c, 784, 0, 0.11);
      bell(c, 1174.66, 0.05, 0.28, 0.08);
      break;
    case 'bank': // wool banked: little bells running up the scale
      for (let i = 0; i < 6; i++) bell(c, PENTA[i + 4], i * 0.055, 0.3, 0.045);
      break;
    case 'fanfare': // the winner: a rising call on a soft horn, the last chord held
      [[0, 392], [0.12, 523.25], [0.24, 659.25]].forEach(([at, f]) => {
        tone(c, { freq: f, at, dur: 0.22, type: 'triangle', vol: 0.09 });
        tone(c, { freq: f * 2, at, dur: 0.16, vol: 0.02 });
      });
      for (const f of [523.25, 659.25, 783.99]) tone(c, { freq: f, at: 0.36, dur: 0.9, type: 'triangle', vol: 0.06 });
      bell(c, 2093, 0.36, 0.7, 0.035);
      break;
    case 'fail': // not a word: two soft knocks going down, no buzzer
      wood(c, 330, 0, 0.09);
      wood(c, 262, 0.1, 0.08);
      break;
    case 'trap': // a slip (the dream's crash): a soft slide down and a thud
      tone(c, { freq: 660, dur: 0.28, type: 'triangle', vol: 0.06, to: 220 });
      tone(c, { freq: 110, at: 0.24, dur: 0.2, vol: 0.16, to: 70 });
      break;
    case 'roundEnd':
      [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => bell(c, f, i * 0.1, 0.45, 0.06));
      break;
    case 'crunch': // your word breaks the frost: a few tiny ice ticks and a clear ping
      [3136, 2637, 3520, 2349].forEach((f, i) => tone(c, { freq: f, at: i * 0.014, dur: 0.035, type: 'triangle', vol: 0.04 }));
      bell(c, 1567.98, 0.02, 0.18, 0.07);
      break;
    case 'boom': // the ice bomb: a deep, round thump, a crack, and ice tinkling down after
      tone(c, { freq: 110, dur: 0.9, vol: 0.55, to: 30 });
      tone(c, { freq: 55, at: 0.02, dur: 1.1, vol: 0.45, to: 24 });
      tone(c, { freq: 240, dur: 0.22, type: 'triangle', vol: 0.12, to: 70 });
      tone(c, { freq: 2600, dur: 0.12, type: 'triangle', vol: 0.07, to: 1100 });
      [10, 7, 9, 5, 8, 6, 10, 4, 7, 9, 5, 8].forEach((p, i) => bell(c, PENTA[p], 0.12 + i * 0.085 + (i % 3) * 0.02, 0.35, 0.03 - i * 0.0015));
      break;
    case 'poof': // the shell falling open and something coming out: a soft pop and three small rising notes
      tone(c, { freq: 190, dur: 0.22, type: 'sine', vol: 0.4, to: 80 });
      tone(c, { freq: 95, at: 0.02, dur: 0.3, type: 'sine', vol: 0.25, to: 50 });
      [659.25, 880, 1318.51].forEach((f, i) => bell(c, f, 0.1 + i * 0.09, 0.5, 0.07));
      break;
    case 'doorShut': // the barn doors meeting: a heavy wooden thud
      tone(c, { freq: 78, dur: 0.32, type: 'sine', vol: 0.3, to: 42 });
      wood(c, 160, 0, 0.06);
      break;
    case 'doorOpen': // the latch lifting
      wood(c, 1046.5, 0, 0.03);
      wood(c, 784, 0.06, 0.025);
      break;
    case 'whistle': // Practice's coach: one short two-tone whistle, 0.34 s in all
      tone(c, { freq: 1567.98, dur: 0.14, vol: 0.09 });
      tone(c, { freq: 2093, at: 0.15, dur: 0.18, vol: 0.09 });
      break;
    case 'alarm': // a new round: a farm hand bell rung three times (was a klaxon and a siren). The dream's alarm clock too.
      [[0, 880], [0.2, 659.25], [0.4, 880]].forEach(([at, f]) => bell(c, f, at, 0.6, 0.075));
      break;
  }
}

/** `progress` runs 0 -> 1 across the last 3 seconds; pitch rises with it. */
export function playTick(progress: number): void {
  const c = out();
  if (!c) return;
  // A soft wooden tick that climbs as time runs out (was an electronic beep).
  wood(c, 700 + progress * 600, 0, 0.045);
}

/**
 * The menu: one soft tick each time the choice moves, the same every time (Brian, 2026-11-22: a note per item, falling in
 * pitch, read as "bubbles ... too inconsistent it should be the same sound"). No glide, so it clicks rather than bloops.
 */
export function menuTick(): void {
  const c = out();
  if (!c) return;
  tone(c, { freq: 1568, dur: 0.028, type: 'triangle', vol: 0.03 });
  tone(c, { freq: 784, dur: 0.035, vol: 0.02 });
}

// The bomb's clock: one sound on each whole second left, all scheduled on the audio clock so they land exactly on the
// beat whatever the screen is doing. What a second sounds like is the fuse voice worn (fuseVoices.ts); when it sounds
// is the same for every voice.
interface Sounding { source: AudioScheduledSourceNode; gain: GainNode; at: number }
let clockNodes: Sounding[] = [];
let sampleNodes: Sounding[] = [];

/** Silences sounds already scheduled: one not begun yet never plays; one ringing fades in a blink, so it does not click. */
function hush(nodes: Sounding[]): void {
  const now = ctx?.currentTime ?? 0;
  for (const n of nodes) {
    try {
      if (n.at > now) { n.source.stop(); n.source.disconnect(); n.gain.disconnect(); continue; }
      const g = n.gain.gain;
      if (typeof g.cancelAndHoldAtTime === 'function') g.cancelAndHoldAtTime(now); else g.cancelScheduledValues(now);
      g.setTargetAtTime(0, now, 0.015);
      n.source.stop(now + 0.1);
    } catch { /* already finished */ }
  }
}

export function stopBombClock(): void {
  hush(clockNodes);
  clockNodes = [];
}

/** How the bomb's fuse sounds: a shop cosmetic (src/skin/shop/catalog.ts, TICK_VOICE). Never changes the timing. */
export type { TickVoice } from './fuseVoices';
let tickVoice: TickVoice = 'chime';
export function setTickVoice(v: TickVoice): void { tickVoice = v; }

/** Schedules the fuse's sounds for a turn that has `remainingMs` left out of `totalMs`. Replaces any already scheduled. */
export function startBombClock(remainingMs: number, totalMs: number): void {
  stopBombClock();
  const c = out();
  if (!c || remainingMs <= 0 || totalMs <= 0) return;
  const t0 = c.currentTime;
  const dest = destination(c);
  // Nothing for a second the turn does not have: after a bomb has gone off the fuse is lit a beat later, and until
  // then more time is left than the turn is long.
  const whole = Math.floor(totalMs / 1000), secs = Math.min(Math.floor(remainingMs / 1000), whole);
  for (let r = secs; r >= 1; r--) {
    // Sound when `r` whole seconds are left. Time from now to that moment, on the audio clock.
    const at = t0 + (remainingMs - r * 1000) / 1000;
    const through = 1 - r / Math.max(1, totalMs / 1000);
    fuseBeat(c, dest, tickVoice, { at, left: r, through, step: whole - r }, (source, gain, starts) => clockNodes.push({ source, gain, at: starts }), gainScale);
  }
}

/** What a sample plays: three calm seconds of a ten-second turn, then its last three, `SAMPLE_GAP` seconds apart. */
const SAMPLE: readonly [left: number, through: number][] = [[10, 0], [9, 0.1], [8, 0.2], [3, 0.7], [2, 0.8], [1, 0.9]];
const SAMPLE_GAP = 0.6;
/** Until when (performance.now) a sample is playing: the music steps back for it (musicDuck). */
let sampleUntil = 0;

/**
 * A sample of a fuse voice for the shop. Stops the sample before it, if one is still playing. Returns how long this
 * one lasts in milliseconds (0 if nothing can be heard: sound is off, or audio has not been unlocked yet).
 */
export function previewTick(voice: TickVoice): number {
  stopPreviewTick();
  const c = out();
  if (!c) return 0;
  const dest = destination(c);
  const t0 = c.currentTime + 0.05;
  SAMPLE.forEach(([left, through], i) => fuseBeat(c, dest, voice, { at: t0 + i * SAMPLE_GAP, left, through, step: i }, (source, gain, starts) => sampleNodes.push({ source, gain, at: starts })));
  const tail = Math.max(...fuseTones(voice, { at: 0, left: 1, through: 0.9, step: SAMPLE.length - 1 }).map((t) => t.lasts));
  const ms = Math.round((0.05 + (SAMPLE.length - 1) * SAMPLE_GAP + Math.min(tail, 0.6)) * 1000);
  sampleUntil = performance.now() + ms;
  return ms;
}
/** Cuts a sample short: another is starting, or the thing that played it has gone. */
export function stopPreviewTick(): void {
  hush(sampleNodes);
  sampleNodes = [];
  sampleUntil = 0;
}
/** How much of itself the music should play at: it steps back while a fuse sound is being sampled, so the sample is heard. */
export function musicDuck(): number {
  const now = performance.now();
  return now < sampleUntil ? 0.25 : now < raidUntil ? 0.3 : 1;
}

/** The Feed Sack machine's reel: a short wooden click as each tile passes the window. */
export function reelClick(): void {
  const c = out();
  if (!c) return;
  tone(c, { freq: 900, dur: 0.035, type: 'triangle', vol: 0.05, to: 600 });
}

/** The machine's bell when the reel stops: brighter and longer the rarer the tier (0 common to 3 legendary). */
export function reelDing(tier: number): void {
  const c = out();
  if (!c) return;
  const base = [660, 784, 988, 1175][Math.max(0, Math.min(3, tier))];
  tone(c, { freq: base, dur: 0.35 + tier * 0.15, type: 'triangle', vol: 0.12 });
  tone(c, { freq: base * 1.5, at: 0.08, dur: 0.3 + tier * 0.15, type: 'sine', vol: 0.06 });
  if (tier >= 2) tone(c, { freq: base * 2, at: 0.16, dur: 0.5, type: 'sine', vol: 0.05 });
}

/** The machine's lever going down: a wooden clunk and the ratchet catching. */
export function leverPull(): void {
  const c = out();
  if (!c) return;
  tone(c, { freq: 190, dur: 0.14, type: 'triangle', vol: 0.14, to: 70 });
  wood(c, 620, 0.11, 0.035);
  wood(c, 520, 0.17, 0.03);
}

/** A little rising tune for a rare prize; a longer one for a legendary. */
export function fanfare(legendary: boolean): void {
  const c = out();
  if (!c) return;
  const notes = legendary ? [523.25, 659.25, 783.99, 1046.5, 1318.5, 1568] : [523.25, 659.25, 783.99, 1046.5];
  notes.forEach((freq, i) => {
    tone(c, { freq, at: 0.25 + i * 0.11, dur: 0.24, type: 'triangle', vol: 0.11 });
    tone(c, { freq: freq * 2, at: 0.25 + i * 0.11, dur: 0.18, type: 'sine', vol: 0.03 });
  });
}

/** The Trading Post: a coin dropped on the counter. */
export function coinClink(): void {
  const c = out();
  if (!c) return;
  tone(c, { freq: 2100, dur: 0.07, type: 'triangle', vol: 0.09 });
  tone(c, { freq: 3150, at: 0.05, dur: 0.16, type: 'sine', vol: 0.06 });
}
/** A sack picked up off the counter: a soft double brush of burlap. */
export function burlapRustle(): void {
  const c = out();
  if (!c) return;
  tone(c, { freq: 240, dur: 0.06, type: 'triangle', vol: 0.05, to: 140 });
  tone(c, { freq: 200, at: 0.07, dur: 0.07, type: 'triangle', vol: 0.04, to: 110 });
}
/** A Golden Bell spent: one clear ring. */
export function bellChime(): void {
  const c = out();
  if (!c) return;
  tone(c, { freq: 1318.5, dur: 0.5, type: 'sine', vol: 0.1 });
  tone(c, { freq: 2637, dur: 0.3, type: 'sine', vol: 0.04 });
}
/** The Barn Book opened: a page turned. */
export function pageTurn(): void {
  const c = out();
  if (!c) return;
  tone(c, { freq: 520, dur: 0.09, type: 'triangle', vol: 0.045, to: 260 });
  tone(c, { freq: 760, at: 0.06, dur: 0.08, type: 'triangle', vol: 0.03, to: 380 });
}

/**
 * Wolf Raid (docs/raid/PLAN_WOLF_RAID.md 4.5; made frightening on 2026-12-03, Brian: "make it more exciting/scary").
 * The plan asks for sound files; the game has none, every sound is made here, so these follow the game's own rules:
 * sines and triangles only, no noise, nothing that clips. A howl is a voice whose pitch is drawn as a curve; a growl
 * is a low note made to rumble by swelling it some thirty times a second; a heartbeat is two soft thumps.
 */
interface VoiceOpts { at?: number; dur: number; curve: readonly (readonly [number, number])[]; vol: number; vibrato?: readonly [rate: number, depth: number]; rumble?: number; attack?: number; release?: number; type?: OscillatorType }
/** One note whose pitch follows `curve` ([seconds, hertz] points), swelling in over `attack` and dying over `release`. */
function voice(c: AudioContext, { at = 0, dur, curve, vol, vibrato, rumble, attack = 0.09, release = 0.3, type = 'sine' }: VoiceOpts) {
  const t0 = c.currentTime + at;
  const osc = c.createOscillator(), gain = c.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(curve[0][1], t0);
  for (const [t, f] of curve.slice(1)) osc.frequency.linearRampToValueAtTime(f, t0 + t);
  gain.gain.setValueAtTime(0.0001, t0);
  gain.gain.linearRampToValueAtTime(vol * gainScale, t0 + attack);
  gain.gain.setValueAtTime(vol * gainScale, t0 + Math.max(attack, dur - release));
  gain.gain.linearRampToValueAtTime(0.0001, t0 + dur);
  const stops: OscillatorNode[] = [osc];
  if (vibrato) {
    const lfo = c.createOscillator(), depth = c.createGain();
    lfo.frequency.value = vibrato[0];
    depth.gain.setValueAtTime(0, t0);
    depth.gain.linearRampToValueAtTime(vibrato[1], t0 + dur * 0.5);
    lfo.connect(depth).connect(osc.frequency);
    lfo.start(t0);
    stops.push(lfo);
  }
  let last: AudioNode = gain;
  if (rumble) {
    // The rumble: the note's loudness swung between a quarter and the whole of itself, `rumble` times a second.
    const am = c.createGain(), lfo = c.createOscillator(), depth = c.createGain();
    am.gain.value = 0.62;
    lfo.frequency.value = rumble;
    depth.gain.value = 0.38;
    lfo.connect(depth).connect(am.gain);
    lfo.start(t0);
    stops.push(lfo);
    gain.connect(am);
    last = am;
  }
  osc.connect(gain);
  last.connect(destination(c));
  osc.start(t0);
  for (const o of stops) o.stop(t0 + dur + 0.05);
}
/** A soft thump, as a heart's or a heavy paw's: a low sine that drops. */
function thump(c: AudioContext, freq: number, at: number, vol: number, dur = 0.14) {
  tone(c, { freq, at, dur, vol, to: freq * 0.68 });
}

/** Until when (performance.now) a raid is up: the music steps back under it (musicDuck). */
let raidUntil = 0;
/** Called while a raid is up, each call good for `ms` more: the music plays under the wolf, not over it. */
export function raidHush(ms = 1500): void { raidUntil = performance.now() + ms; }

/**
 * The raid begins: the light goes with one deep thump, and `after` seconds on (as the wolf lifts its head in the
 * doors) it howls: a voice that climbs, holds with a waver and falls away, its overtones over it, and a second wolf
 * answering from far off.
 */
export function raidHowl(after = 0): void {
  const c = out();
  if (!c) return;
  thump(c, 74, 0, 0.2, 0.7);
  thump(c, 49, 0.02, 0.14, 0.9);
  const howl = (at: number, k: number, vol: number, dur: number) => {
    const curve = [[0, 196 * k], [0.32 * dur / 2.3, 380 * k], [0.55 * dur / 2.3, 440 * k], [1.5 * dur / 2.3, 452 * k], [2.0 * dur / 2.3, 392 * k], [dur, 300 * k]] as const;
    voice(c, { at, dur, curve, vol, vibrato: [5.2, 7 * k], attack: 0.16, release: 0.6 });
    voice(c, { at, dur, curve: curve.map(([t, f]) => [t, f * 2] as const), vol: vol * 0.26, vibrato: [5.2, 14 * k], attack: 0.22, release: 0.7 });
    voice(c, { at, dur, curve: curve.map(([t, f]) => [t, f * 3] as const), vol: vol * 0.07, attack: 0.3, release: 0.8 });
  };
  howl(after, 1, 0.1, 2.3);
  howl(after + 1.1, 0.84, 0.03, 1.9);
}
/** A growl, `dur` seconds of it: low, rumbling, rising a little as it goes. `hard` for the charge. */
export function raidGrowl(dur = 0.9, hard = false): void {
  const c = out();
  if (!c) return;
  const v = hard ? 0.15 : 0.1;
  voice(c, { dur, curve: [[0, 78], [dur, hard ? 104 : 88]], vol: v, rumble: 27, attack: 0.08, release: 0.2 });
  voice(c, { dur, curve: [[0, 117], [dur, hard ? 156 : 132]], vol: v * 0.5, rumble: 31, attack: 0.08, release: 0.2, type: 'triangle' });
  voice(c, { dur, curve: [[0, 234], [dur, hard ? 300 : 262]], vol: v * 0.12, rumble: 27, attack: 0.1, release: 0.2, type: 'triangle' });
}
/** One beat of the heart under the race: lub, dub. `k` 0 to 1 is how near the end is: louder, a little higher. */
export function raidHeart(k = 0): void {
  const c = out();
  if (!c) return;
  thump(c, 58 + 8 * k, 0, 0.13 + 0.07 * k, 0.15);
  thump(c, 50 + 6 * k, 0.15, 0.09 + 0.05 * k, 0.17);
}
/** Each of the race's last three seconds: a knock on wood, a step higher each second. */
export function raidTick(secondsLeft: number): void {
  const c = out();
  if (!c) return;
  wood(c, secondsLeft <= 1 ? 880 : secondsLeft === 2 ? 783.99 : 659.25, 0, 0.08);
}
/** Its jaws shut on the wool: two hard clacks and the thud of its paws. */
export function raidSnap(): void {
  const c = out();
  if (!c) return;
  wood(c, 330, 0, 0.2);
  wood(c, 262, 0.05, 0.16);
  thump(c, 82, 0, 0.2, 0.25);
}
/** It goes with nothing: a short whine that falls, and its paws padding off. */
export function raidWhine(): void {
  const c = out();
  if (!c) return;
  voice(c, { dur: 0.55, curve: [[0, 560], [0.2, 600], [0.55, 350]], vol: 0.05, vibrato: [7, 12], attack: 0.05, release: 0.25 });
  thump(c, 70, 0.5, 0.08);
  thump(c, 64, 0.72, 0.06);
}
/** The fleece: two soft bells falling, and a puff of wool (a low glide). Playful, never a jeer. */
export function fleeceSound(): void {
  const c = out();
  if (!c) return;
  bell(c, 1046.5, 0, 0.5, 0.09);
  bell(c, 783.99, 0.12, 0.6, 0.08);
  tone(c, { freq: 330, at: 0.05, dur: 0.35, type: 'triangle', vol: 0.04, to: 196 });
}
