import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { useStore } from '../../state/store';
import { fleeceSound, musicDuck, raidGrowl, raidHeart, raidHowl, raidHush, raidSnap, raidTick, raidWhine, unlockAudio } from '../sound';
import { FakeContext, FakeParam } from './fakeAudio';
import type { FakeOsc } from './fakeAudio';

/**
 * Wolf Raid's sounds, on a stand-in for Web Audio. They are made in code like every other sound of the game, and keep
 * its rules: sines and triangles only, no noise (the stand-in throws if a buffer is asked for), nothing loud enough to
 * clip, and nothing at all while the game's sounds are off.
 */
let ctx: FakeContext;
beforeAll(() => {
  vi.stubGlobal('window', { AudioContext: class extends FakeContext { constructor() { super(); ctx = this; } } });
  unlockAudio();
});
afterEach(() => { useStore.setState({ muted: false }); ctx.oscs = []; ctx.currentTime = 0; vi.restoreAllMocks(); });

const SOUNDS: Record<string, () => void> = {
  howl: () => raidHowl(0.9),
  growl: () => raidGrowl(1.1),
  charge: () => raidGrowl(0.8, true),
  heart: () => raidHeart(0),
  'heart at the end': () => raidHeart(1),
  'tick 3': () => raidTick(3),
  'tick 1': () => raidTick(1),
  snap: () => raidSnap(),
  whine: () => raidWhine(),
  fleece: () => fleeceSound(),
};
/** The oscillators that are heard: one that plays into a parameter is a waver or a rumble, not a note. */
const heard = (): FakeOsc[] => ctx.oscs.filter((o) => !(o.gain.to instanceof FakeParam));

describe("the raid's sounds", () => {
  it('are tones only: sines and triangles, and never a noise buffer', () => {
    for (const [name, play] of Object.entries(SOUNDS)) {
      ctx.oscs = [];
      expect(play, name).not.toThrow();
      expect(heard().length, name).toBeGreaterThan(0);
      for (const o of ctx.oscs) expect(['sine', 'triangle'], name).toContain(o.type);
    }
  });
  it('are never loud enough to clip, alone or with the heart and a growl under the last seconds', () => {
    for (const [name, play] of Object.entries(SOUNDS)) {
      ctx.oscs = [];
      play();
      for (const o of heard()) expect(o.peak, name).toBeLessThanOrEqual(0.25);
    }
    ctx.oscs = [];
    raidHeart(1); raidGrowl(1.1); raidTick(3);
    expect(heard().reduce((sum, o) => sum + o.peak, 0)).toBeLessThan(1);
  });
  it('every note ends: each oscillator is started and given its stop', () => {
    for (const [name, play] of Object.entries(SOUNDS)) {
      ctx.oscs = [];
      play();
      for (const o of ctx.oscs) { expect(o.startAt, name).toBeGreaterThanOrEqual(0); expect(o.stopAt, name).toBeGreaterThan(o.startAt); }
    }
  });
  it('the howl waits for the wolf: the thump is at once, the voice `after` seconds on, an answer after that', () => {
    ctx.currentTime = 10;
    raidHowl(0.9);
    const starts = [...new Set(heard().map((o) => Number(o.startAt.toFixed(2))))].sort((a, b) => a - b);
    expect(starts[0]).toBe(10);
    expect(starts).toContain(10.9);
    expect(starts.at(-1)).toBe(12);
    // The howl climbs: its first voice starts low and is drawn up before it falls away.
    const voice = heard().find((o) => Math.abs(o.startAt - 10.9) < 1e-6)!;
    const pitch = voice.frequency.events.map((e) => e[1]);
    expect(Math.max(...pitch)).toBeGreaterThan(pitch[0] * 2);
    expect(pitch.at(-1)!).toBeLessThan(Math.max(...pitch));
  });
  it('the heart is louder and a little higher as the race runs out', () => {
    raidHeart(0);
    const calm = heard().map((o) => [o.freq, o.peak]);
    ctx.oscs = [];
    raidHeart(1);
    const late = heard().map((o) => [o.freq, o.peak]);
    expect(late).toHaveLength(calm.length);
    late.forEach(([f, p], i) => { expect(f).toBeGreaterThan(calm[i][0]); expect(p).toBeGreaterThan(calm[i][1]); });
  });
  it('make nothing while the sounds are off', () => {
    useStore.setState({ muted: true });
    for (const play of Object.values(SOUNDS)) play();
    expect(ctx.oscs).toHaveLength(0);
  });
});

describe('the music under a raid', () => {
  it('steps back while the raid is up, and comes back when it has gone', () => {
    const clock = vi.spyOn(performance, 'now');
    clock.mockReturnValue(1_000_000);
    expect(musicDuck()).toBe(1);
    raidHush();
    expect(musicDuck()).toBe(0.3);
    clock.mockReturnValue(1_001_400);
    expect(musicDuck()).toBe(0.3);
    clock.mockReturnValue(1_001_600);
    expect(musicDuck()).toBe(1);
  });
});
