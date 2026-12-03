import { beforeEach, describe, expect, it, vi } from 'vitest';

// Play again from a room's end screen (Brian, 2026-12-03: "make a play again feature on the end screen so people dont
// have to click again and again"): what the room store sends, and which screen each answer leaves the player on. The
// game screen shows while the game store holds a game; the lobby shows while it holds none and there is a room.

type Sent = { t: string } & Record<string, unknown>;
const sent: Sent[] = [];
let deliver: (msg: Record<string, unknown>) => void = () => undefined;
let online = true;

vi.mock('../../net/client', () => ({
  NetClient: class {
    constructor(_url: string, _token: unknown, private handlers: { onMessage: (m: Record<string, unknown>) => void; onStatus: (s: string) => void }) { deliver = handlers.onMessage; }
    connect() { this.handlers.onStatus('online'); }
    send(m: Sent) { if (!online) return false; sent.push(m); return true; }
    close() { /* nothing to close */ }
  },
}));
vi.mock('../../net/config', () => ({ getServerUrl: () => 'ws://test.invalid' }));

import { useRoomStore } from '../roomStore';
import { useStore } from '../store';

const game = (seed: string, phase: 'playing' | 'gameOver') => ({ seed, phase, players: [] }) as never;
const view = (code: string, phase: 'lobby' | 'playing' | 'finished', over: { queue?: boolean; members?: string[]; seed?: string } = {}) => ({
  code, name: 'Table', visibility: 'private', hostId: 'u0', queue: over.queue ?? false, settings: {}, botNames: [],
  members: (over.members ?? ['u0', 'u1']).map((userId) => ({ userId, name: userId })),
  phase, min: 2, max: 10, chatMuted: false, mutedIds: [], ranked: false, startAt: null, rated: null,
  seatOf: phase === 'lobby' ? {} : { u0: 0, u1: 1 },
  game: phase === 'lobby' ? null : game(over.seed ?? `${code}:1`, phase === 'finished' ? 'gameOver' : 'playing'),
});
const room = (v: ReturnType<typeof view>) => deliver({ t: 'room', view: v, serverNow: Date.now(), you: { userId: 'u0', seat: v.seatOf.u0 ?? null } });
const again = () => useRoomStore.getState().again();
const shown = () => (useStore.getState().game ? `game ${String(useStore.getState().game!.seed)}` : useRoomStore.getState().room ? `lobby ${useRoomStore.getState().room!.code}` : 'home');
const asked = () => sent.filter((m) => m.t === 'again').length;

beforeEach(() => {
  useRoomStore.getState().disconnect();
  useStore.setState({ game: null, mode: 'quick', mySeat: 0 });
  online = true;
  useRoomStore.getState().enter('Ana', { t: 'quick' });
  deliver({ t: 'welcome', userId: 'u0', name: 'Ana', serverNow: Date.now(), chat: { banned: false, suspendedUntil: null }, moderation: null });
  sent.length = 0;
});

describe('play again, from a queue\'s table', () => {
  it('asks the server once, and the new table it answers with is shown at once', () => {
    room(view('OLDQQ', 'finished', { queue: true }));
    useRoomStore.setState({ lastReward: { coins: 5, parts: [], balance: 5 } });
    expect(shown()).toBe('game OLDQQ:1');
    again();
    again(); // a second press while the answer is on its way
    expect(asked()).toBe(1);
    expect(useRoomStore.getState().entering).toBe(true);
    room(view('NEWQQ', 'lobby', { queue: true, members: ['u0'] }));
    expect(shown()).toBe('lobby NEWQQ');
    expect(useRoomStore.getState()).toMatchObject({ entering: false, held: false, lastReward: null, chat: [] });
  });

  it('a refusal leaves the end screen up and the button usable again', () => {
    room(view('OLDQQ', 'finished', { queue: true }));
    again();
    deliver({ t: 'error', error: 'rate_limited' });
    expect(shown()).toBe('game OLDQQ:1');
    expect(useRoomStore.getState()).toMatchObject({ entering: false, notice: 'Slow down a little and try again.' });
    again();
    expect(asked()).toBe(2);
  });

  it('says so when there is no connection, and asks nothing', () => {
    room(view('OLDQQ', 'finished', { queue: true }));
    online = false;
    again();
    expect(asked()).toBe(0);
    expect(useRoomStore.getState()).toMatchObject({ entering: false, notice: 'Not connected to the game server.' });
    expect(shown()).toBe('game OLDQQ:1');
  });
});

describe('play again, in a lobby someone made', () => {
  it('whoever asks goes straight back to the lobby', () => {
    room(view('PARTY', 'finished'));
    again();
    expect(asked()).toBe(1);
    room(view('PARTY', 'lobby'));
    expect(shown()).toBe('lobby PARTY');
    expect(useRoomStore.getState().held).toBe(false);
  });

  it('whoever did not ask keeps their end screen until they ask too, and then nothing is sent', () => {
    room(view('PARTY', 'finished'));
    room(view('PARTY', 'lobby')); // a friend pressed Play again
    expect(shown()).toBe('game PARTY:1');
    expect(useRoomStore.getState().held).toBe(true);
    // The podium still knows who sat where.
    expect(useRoomStore.getState().room).toMatchObject({ phase: 'lobby', seatOf: { u0: 0, u1: 1 } });
    room(view('PARTY', 'lobby', { members: ['u0', 'u1', 'u2'] })); // someone joins meanwhile
    expect(shown()).toBe('game PARTY:1');
    expect(useRoomStore.getState().room!.members).toHaveLength(3);
    again();
    expect(asked()).toBe(0);
    expect(shown()).toBe('lobby PARTY');
    expect(useRoomStore.getState().held).toBe(false);
  });

  it('a held end screen gives way to the next game when the host starts it', () => {
    room(view('PARTY', 'finished'));
    room(view('PARTY', 'lobby'));
    expect(useRoomStore.getState().held).toBe(true);
    room(view('PARTY', 'playing', { seed: 'PARTY:2' }));
    expect(shown()).toBe('game PARTY:2');
    expect(useRoomStore.getState().held).toBe(false);
    // And that game's end is an end screen like any other.
    room(view('PARTY', 'finished', { seed: 'PARTY:2' }));
    again();
    room(view('PARTY', 'lobby'));
    expect(shown()).toBe('lobby PARTY');
  });

  it('news of the finished table that arrives before the answer does not lose the ask', () => {
    room(view('PARTY', 'finished'));
    again();
    room(view('PARTY', 'finished', { members: ['u0'] })); // a friend left in the meantime
    room(view('PARTY', 'lobby', { members: ['u0'] }));
    expect(shown()).toBe('lobby PARTY');
  });

  it('leaving from a held end screen goes home', () => {
    room(view('PARTY', 'finished'));
    room(view('PARTY', 'lobby'));
    useStore.getState().quit();
    expect(sent.some((m) => m.t === 'leave')).toBe(true);
    deliver({ t: 'left' });
    expect(shown()).toBe('home');
    expect(useRoomStore.getState().held).toBe(false);
  });
});

describe('a lobby that was never in a game', () => {
  it('is simply shown: nothing is held', () => {
    room(view('FRESH', 'lobby'));
    room(view('FRESH', 'lobby', { members: ['u0', 'u1', 'u2'] }));
    expect(shown()).toBe('lobby FRESH');
    expect(useRoomStore.getState().held).toBe(false);
  });
});
