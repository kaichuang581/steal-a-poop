import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// Anti-AFK, the page's half (Brian, 2026-12-03): a server that listens for signs of life says so in its welcome, and the
// page then tells it, sparingly, that its player is doing something. An older server is told nothing: it would answer
// every sign with an error.

type Sent = { t: string } & Record<string, unknown>;
const sent: Sent[] = [];
let deliver: (msg: Record<string, unknown>) => void = () => undefined;

vi.mock('../../net/client', () => ({
  NetClient: class {
    constructor(_url: string, _token: unknown, private handlers: { onMessage: (m: Record<string, unknown>) => void; onStatus: (s: string) => void }) { deliver = handlers.onMessage; }
    connect() { this.handlers.onStatus('online'); }
    send(m: Sent) { sent.push(m); return true; }
    close() { /* nothing to close */ }
  },
}));
vi.mock('../../net/config', () => ({ getServerUrl: () => 'ws://test.invalid' }));

import { SIGN_EVERY_MS, useRoomStore } from '../roomStore';
import { useStore } from '../store';

const signs = () => sent.filter((m) => m.t === 'here').length;
const sign = () => useRoomStore.getState().sign();
const welcome = (presence?: boolean) => deliver({ t: 'welcome', userId: 'u0', name: 'Ana', serverNow: Date.now(), ...(presence === undefined ? {} : { presence }), chat: { banned: false, suspendedUntil: null }, moderation: null });
const room = (phase: 'lobby' | 'playing' = 'playing') => deliver({
  t: 'room', serverNow: Date.now(), you: { userId: 'u0', seat: phase === 'lobby' ? null : 0 },
  view: { code: 'TABLE', name: 'Table', visibility: 'private', hostId: 'u0', queue: false, settings: {}, botNames: [], members: [{ userId: 'u0', name: 'Ana' }], phase, min: 2, max: 10, chatMuted: false, mutedIds: [], ranked: false, startAt: null, rated: null, seatOf: phase === 'lobby' ? {} : { u0: 0 }, game: phase === 'lobby' ? null : ({ seed: 's', phase: 'playing', players: [] } as never) },
});

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-12-03T12:00:00Z'));
  useRoomStore.getState().disconnect();
  useStore.setState({ game: null, mode: 'quick', mySeat: 0 });
  useRoomStore.getState().enter('Ana', { t: 'quick' });
  sent.length = 0;
});
afterEach(() => { vi.useRealTimers(); });

describe('signs of life', () => {
  it('a new connection to a server that listens is itself one', () => {
    welcome(true);
    expect(signs()).toBe(1);
  });

  it('are sent while in a room, at most one every two seconds, however busy the player is', () => {
    welcome(true);
    room();
    sent.length = 0;
    for (let ms = 0; ms < 10_000; ms += 50) { vi.advanceTimersByTime(50); sign(); } // typing and moving the pointer for ten seconds
    expect(signs()).toBe(10_000 / SIGN_EVERY_MS);
  });

  it('are not sent outside a room: the menu is nobody\'s business', () => {
    welcome(true);
    sent.length = 0;
    vi.advanceTimersByTime(60_000);
    sign();
    expect(signs()).toBe(0);
    room('lobby');
    sign();
    expect(signs()).toBe(1);
  });

  it('are never sent to a server that does not say it listens (it would answer each with an error)', () => {
    for (const said of [undefined, false]) {
      welcome(said);
      room();
      vi.advanceTimersByTime(60_000);
      sign();
      expect(signs()).toBe(0);
    }
  });

  it('stop with the connection, and start again with the next welcome', () => {
    welcome(true);
    room();
    useRoomStore.getState().disconnect();
    sent.length = 0;
    vi.advanceTimersByTime(60_000);
    sign();
    expect(signs()).toBe(0);
  });
});

describe('taken out for being away', () => {
  it('the player is told why, and lands on the menu', () => {
    welcome(true);
    room();
    deliver({ t: 'away' });
    deliver({ t: 'left' });
    expect(useRoomStore.getState()).toMatchObject({ room: null, notice: 'You were away for two turns, so you were taken out of the game.' });
    expect(useStore.getState().game).toBeNull();
  });
});
