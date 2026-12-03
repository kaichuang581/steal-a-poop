import { ADMIN2_AVATAR_ID, ADMIN4_AVATAR_ID, isAdminAvatar } from '../avatars/ids';
import { adminProof } from '../lib/admin';
import { getKaiyanLook } from '../skin/avatars/kaiyanLook';
import { getAvatar } from '../skin/avatars/store';
import { getLang } from '../lib/lang';
import { create } from 'zustand';
import type { Action, ActionResult } from '../engine';
import { load, save } from '../lib/storage';
import { NetClient } from '../net/client';
import { getServerUrl } from '../net/config';
import { describeError } from '../net/protocol';
import type { ChatMsg, ModerationStatus, PublicRoomInfo, RoomSettingsDTO, RoomViewDTO, ServerMsg } from '../net/protocol';
import { authEnabled } from '../auth/config';
import { getAccessToken } from '../auth/authStore';
import { guestToken } from '../auth/guest';
import { bridge } from './bridge';
import { useSocial } from './socialStore';
import { useStore } from './store';

/** The avatar message: an admin avatar carries the admin password (while admin is unlocked), so the server can tell it is allowed. */
function avatarMessage(id: string | null): { t: 'avatar'; id: string | null; proof?: string; orange?: number; age?: number } {
  const proof = isAdminAvatar(id) ? adminProof() : null;
  const orange = id === ADMIN2_AVATAR_ID ? getKaiyanLook(id).orange : undefined; // Juan's tint, so the room sees it too
  const age = id === ADMIN4_AVATAR_ID ? getKaiyanLook(id).age : undefined; // and the fourth avatar's age
  return { t: 'avatar', id, ...(proof ? { proof } : {}), ...(orange ? { orange } : {}), ...(age ? { age } : {}) };
}

const RULES_KEY = 'sap:chatRulesAccepted';
const ACT_TIMEOUT_MS = 4000;
const CHAT_KEEP = 200;

interface RoomStore {
  /** The lobby screen is showing. */
  open: boolean;
  status: 'off' | 'connecting' | 'online' | 'reconnecting' | 'closed';
  statusDetail: string | null;
  user: { userId: string; name: string } | null;
  publicRooms: PublicRoomInfo[];
  room: RoomViewDTO | null;
  mySeat: number | null;
  /** Server clock minus this browser's clock, in ms. */
  skew: number;
  chat: ChatMsg[];
  unread: number;
  chatNotice: { reason: string; until: number | null } | null;
  /** The player's own moderation case, pushed by the server whenever it changes. */
  moderation: ModerationStatus | null;
  /** Ids this player has blocked. The server never sends their messages; this is for the buttons. */
  blocked: string[];
  /** The player has read and accepted the chat rules on this browser. */
  rulesAccepted: boolean;
  notice: string | null;

  /** What the last finished game paid, for the end screen. */
  lastReward: Reward | null;
  /** Opens the connection without showing the lobby (a signed-in player stays connected, so entering a room is quick). */
  connect(): void;
  disconnect(): void;
  /** Tells the server which avatar you picked (null: the default sheep). Quiet if offline. */
  sendAvatar(id: string | null): void;
  /** Starts today's server-run Daily Table. */
  startDaily(): void;
  openLobby(name: string): void;
  /**
   * Connects if need be, then does one thing: the casual queue, a new lobby, or a party code. No lobby screen in between;
   * the room appears when the server answers. `entering` is true until it does.
   */
  enter(name: string, intent: Intent): void;
  entering: boolean;
  closeLobby(): void;
  refresh(): void;
  create(visibility: 'public' | 'private', roomName?: string): void;
  join(code: string): void;
  /** Quick start: straight into the fullest open room, or a new one. */
  quick(): void;
  /** Host only: game length, and whether the room is open to quick-start players. */
  setOptions(patch: Partial<RoomSettingsDTO> & { visibility?: 'public' | 'private' }): void;
  leave(): void;
  /**
   * Play again, from the end screen of a room's game (Brian, 2026-12-03). A queue's table: the server takes the player
   * out of it and into the same queue in one step. A lobby someone made: it goes back to its waiting room, same code.
   */
  again(): void;
  /** A sign of life: the player did something with keys, pointer or touch. Told to the server sparingly (anti-AFK). */
  sign(): void;
  /**
   * The lobby is waiting again (someone else asked to play again first), but this player's end screen is still up:
   * the finished game is kept in the game store until they ask too, or the next game starts.
   */
  held: boolean;
  start(): void;
  sendChat(text: string): void;
  report(messageId: number): void;
  appeal(note: string): void;
  block(userId: string): void;
  unblock(userId: string): void;
  /** Host only. With a userId: silence that player. Without: stop chat for everyone but the host. */
  mute(on: boolean, userId?: string): void;
  kick(userId: string): void;
  acceptRules(): void;
  markRead(): void;
  clearNotice(): void;
}

export type Intent = { t: 'quick' } | { t: 'ranked' } | ({ t: 'create'; visibility: 'public' | 'private' } & Partial<RoomSettingsDTO>) | { t: 'join'; code: string };

export interface Reward {
  coins: number;
  parts: { label: string; coins: number }[];
  balance: number;
}

let net: NetClient | null = null;

/**
 * The login for a real server: the account's token when signed in, otherwise a guest token with the typed name, so
 * anyone can open a lobby without an account. Fetched fresh on every connect, like the account token.
 */
function signInToken(name: string): () => Promise<string | null> {
  return async () => (await getAccessToken()) ?? guestToken(name);
}

/**
 * The development sign-in (no accounts configured): "dev:<name>#<id>". The id is kept per tab, so two people who typed
 * the same name are two players, and a reload or a dropped connection comes back as the same one. A real server refuses it.
 */
function devToken(name: string): string {
  let id = '';
  try {
    id = sessionStorage.getItem('sap:devId') ?? '';
    if (!id) {
      id = Math.random().toString(36).slice(2, 10);
      sessionStorage.setItem('sap:devId', id);
    }
  } catch { /* storage blocked: the name alone still signs in */ }
  const clean = name.replace(/#/g, '').slice(0, 12);
  return id ? `dev:${clean}#${id}` : `dev:${clean}`;
}
let dailyWhenOnline = false;
let pendingIntent: Intent | null = null;
/** This player asked to play again and the answer is on its way: the lobby that comes back is theirs to see at once. */
let askedAgain = false;
/**
 * Anti-AFK (Brian, 2026-12-03). A server that listens for signs of life says so in its welcome (`presence`); the page
 * then tells it when its player does anything at all, at most once every SIGN_EVERY_MS and only while in a room. Two of
 * a player's turns in a row with no sign and the server gives the seat to a bot (server/rooms.ts `noteIdle`).
 */
let presence = false;
let lastSign = 0;
export const SIGN_EVERY_MS = 2000;
let welcomedAt = 0;
let lastRoomMsgAt = 0;
let pending: ((r: ActionResult | null) => void)[] = [];

function noticeFrom(c: { banned: boolean; suspendedUntil: number | null }): { reason: string; until: number | null } | null {
  return c.banned ? { reason: 'banned', until: null } : c.suspendedUntil ? { reason: 'suspended', until: c.suspendedUntil } : null;
}

export const useRoomStore = create<RoomStore>((set, get) => {
  const send = (msg: Parameters<NetClient['send']>[0]) => {
    // A French player is matched with French tables and their lobby plays the French word list.
    if (getLang() === 'fr' && (msg.t === 'create' || msg.t === 'quick' || msg.t === 'ranked')) msg = { ...msg, lang: 'fr' };
    if (!net?.send(msg)) set({ notice: 'Not connected to the game server.' });
  };

  const onMessage = (msg: ServerMsg) => {
    switch (msg.t) {
      case 'welcome':
        set({
          user: { userId: msg.userId, name: msg.name },
          skew: msg.serverNow - Date.now(),
          chatNotice: noticeFrom(msg.chat),
          moderation: msg.moderation ?? null,
        });
        // After a server restart the room is gone. The server sends the room right after the welcome if it still exists.
        if (get().room) {
          const code = get().room!.code;
          setTimeout(() => {
            if (lastRoomMsgAt < welcomedAt && get().room?.code === code) {
              set({ room: null, mySeat: null, chat: [], unread: 0, held: false, notice: 'The server restarted, so that game ended.' });
              useStore.setState({ game: null, mode: 'quick', mySeat: 0 });
            }
          }, 2000);
        }
        welcomedAt = Date.now();
        net?.send(avatarMessage(getAvatar()));
        // A fresh connection is itself a sign of life, and it starts the server's watch on this page.
        presence = !!msg.presence;
        if (presence) { lastSign = Date.now(); net?.send({ t: 'here' }); }
        send({ t: 'rooms' });
        if (pendingIntent) {
          send(pendingIntent);
          pendingIntent = null;
        }
        if (dailyWhenOnline) {
          dailyWhenOnline = false;
          send({ t: 'daily' });
        }
        break;
      case 'blocks':
        set((s) => ({ blocked: msg.list, chat: s.chat.filter((m) => !msg.list.includes(m.userId)) }));
        break;
      case 'reward':
        set({ lastReward: { coins: msg.coins, parts: msg.parts, balance: msg.balance } });
        useSocial.getState().setBalance(msg.balance);
        break;
      case 'reauth':
        // The server wants a fresh login token before the old one expires.
        void getAccessToken().then((token) => token && net?.send({ t: 'auth', token }));
        break;
      case 'shutdown':
        set({ notice: 'The server is restarting. Reconnecting in a moment…' });
        break;
      case 'kicked':
        set({ notice: 'The host removed you from the room.' });
        break;
      case 'away':
        set({ notice: 'You were away for two turns, so you were taken out of the game.' });
        break;
      case 'moderation':
        // The server decides; the chat locks or unlocks to match, with no reload.
        set({ moderation: msg.status, chatNotice: noticeFrom(msg.status) });
        break;
      case 'rooms':
        set({ publicRooms: msg.list, skew: msg.serverNow - Date.now() });
        break;
      case 'room': {
        lastRoomMsgAt = Date.now();
        const previous = get().room;
        const same = previous?.code === msg.view.code;
        // A lobby brought back for another game by someone else: this player's end screen stays up until they ask too.
        const held = !msg.view.game && same && !askedAgain && (get().held || previous!.phase === 'finished');
        if (!msg.view.game || !same) askedAgain = false;
        set({
          // While the end screen is held, the seats of the game on it are kept: the podium reads who wore what from them.
          room: held ? { ...msg.view, seatOf: previous!.seatOf } : msg.view,
          mySeat: msg.you.seat,
          skew: msg.serverNow - Date.now(),
          chat: same ? get().chat : [],
          entering: false,
          held,
          ...(same ? {} : { unread: 0, lastReward: null }), // a new table (queued again): the old one's pay and chat are not its own
        });
        // Feed the table: the game screen reads the same store it uses for solo games.
        useStore.setState(
          msg.view.game
            ? { game: msg.view.game, mode: 'room', mySeat: msg.you.seat ?? 0, now: Date.now() + (msg.serverNow - Date.now()) }
            : held ? {} : { game: null },
        );
        break;
      }
      case 'left':
        askedAgain = false;
        set({ room: null, mySeat: null, chat: [], unread: 0, lastReward: null, held: false });
        useStore.setState({ game: null, mode: 'quick', mySeat: 0 });
        break;
      case 'result': {
        const resolve = pending.shift();
        resolve?.({ state: undefined as never, accepted: msg.accepted, reason: msg.reason ?? undefined, suggestion: msg.suggestion ?? undefined });
        break;
      }
      case 'chat':
        if (get().blocked.includes(msg.message.userId)) break; // belt and braces: the server already withholds these
        set((s) => ({ chat: [...s.chat, msg.message].slice(-CHAT_KEEP), unread: s.unread + 1 }));
        break;
      case 'chatBlocked':
        set({ chatNotice: { reason: msg.reason, until: msg.until }, notice: msg.reason === 'rate_limited' ? 'You are sending messages too fast.' : null });
        break;
      case 'reportResult':
        set({ notice: msg.ok ? 'Thanks. Your report was sent for review.' : 'Could not send that report.' });
        break;
      case 'appealResult':
        set({ notice: msg.ok ? 'Your appeal was sent. A person will review it.' : msg.reason === 'appeal_already_open' ? 'You already have an appeal open.' : 'There is nothing to appeal.' });
        break;
      case 'error':
        askedAgain = false;
        set({ notice: describeError(msg.error), entering: false });
        break;
    }
  };

  const act = (action: Action): Promise<ActionResult | null> =>
    new Promise((resolve) => {
      const body =
        action.type === 'bank' ? ({ type: 'bank' } as const)
        : action.type === 'pass' ? ({ type: 'pass' } as const)
        : action.type === 'play' ? ({ type: 'play', word: action.word } as const)
        : action.type === 'raidWord' ? ({ type: 'raidWord', word: action.word } as const)
        : action.type === 'raidChoose' ? ({ type: 'raidChoose', target: action.target } as const)
        : null;
      if (!body || !net?.send({ t: 'act', action: body })) return resolve(null);
      const timer = setTimeout(() => resolve(null), ACT_TIMEOUT_MS);
      pending.push((r) => {
        clearTimeout(timer);
        resolve(r);
      });
    });

  bridge.act = act;
  bridge.leaveRoom = () => get().leave();
  bridge.skew = () => get().skew;

  return {
    open: false,
    entering: false,
    status: 'off',
    statusDetail: null,
    user: null,
    publicRooms: [],
    room: null,
    mySeat: null,
    skew: 0,
    chat: [],
    unread: 0,
    chatNotice: null,
    moderation: null,
    blocked: [],
    lastReward: null,
    held: false,
    rulesAccepted: load<boolean>(RULES_KEY, false),
    notice: null,

    connect() {
      const url = getServerUrl();
      if (!url || net) return;
      // With real sign-in the token is the Supabase login (fetched fresh on every connect). The dev stub is for local servers only.
      const nickname = `Player${Math.floor(Math.random() * 900 + 100)}`;
      net = new NetClient(url, authEnabled() ? signInToken(nickname) : devToken(nickname), {
        onMessage,
        onStatus: (status, detail) => set({ status, statusDetail: detail ?? null }),
      });
      net.connect();
    },
    disconnect() {
      net?.close();
      net = null;
      pending = [];
      dailyWhenOnline = false;
      pendingIntent = null;
      askedAgain = false;
      presence = false;
      set({ open: false, entering: false, status: 'off', user: null, publicRooms: [], room: null, notice: null, lastReward: null, held: false });
    },
    openLobby(name) {
      const url = getServerUrl();
      set({ open: true, notice: null });
      if (!url) return set({ notice: 'The game server is not set up yet.' });
      if (net) return;
      // Development sign-in (no accounts configured): the typed nickname becomes the dev token. The server only accepts it locally.
      const nickname = name.trim() || `Player${Math.floor(Math.random() * 900 + 100)}`;
      net = new NetClient(url, authEnabled() ? signInToken(nickname) : devToken(nickname), {
        onMessage,
        onStatus: (status, detail) => set({ status, statusDetail: detail ?? null }),
      });
      net.connect();
    },
    enter(name, intent) {
      const url = getServerUrl();
      if (!url) return set({ notice: 'The game server is not set up yet.' });
      set({ notice: null, entering: true });
      if (net && get().status === 'online') return send(intent);
      pendingIntent = intent;
      if (net && get().status !== 'closed') return; // already on its way up: the welcome sends it
      net?.close();
      const nickname = name.trim() || `Player${Math.floor(Math.random() * 900 + 100)}`;
      net = new NetClient(url, authEnabled() ? signInToken(nickname) : devToken(nickname), {
        onMessage,
        onStatus: (status, detail) => {
          set({ status, statusDetail: detail ?? null });
          if (status === 'closed' && pendingIntent) {
            pendingIntent = null;
            set({ entering: false, notice: 'Could not reach the game server. Try again in a moment.' });
          }
        },
      });
      net.connect();
    },
    closeLobby() {
      if (get().room) get().leave();
      // A signed-in player stays connected.
      if (authEnabled()) return set({ open: false, notice: null });
      net?.close();
      net = null;
      pending = [];
      set({ open: false, status: 'off', user: null, publicRooms: [], notice: null });
    },
    sendAvatar: (id) => { net?.send(avatarMessage(id)); },
    startDaily() {
      if (!getServerUrl()) return;
      get().connect();
      if (get().status === 'online') send({ t: 'daily' });
      else dailyWhenOnline = true; // sent as soon as the connection is up
    },
    refresh: () => send({ t: 'rooms' }),
    create: (visibility, roomName) => send({ t: 'create', visibility, roomName }),
    join: (code) => send({ t: 'join', code }),
    quick: () => send({ t: 'quick' }),
    setOptions: (patch) => send({ t: 'options', ...patch }),
    leave: () => send({ t: 'leave' }),
    sign() {
      if (!presence || !get().room) return;
      const at = Date.now();
      if (at - lastSign < SIGN_EVERY_MS) return;
      lastSign = at;
      net?.send({ t: 'here' });
    },
    again() {
      const room = get().room;
      if (!room || get().entering) return;
      // Already waiting again (someone else asked first): only this player's end screen is in the way.
      if (room.phase === 'lobby') {
        set({ held: false });
        useStore.setState({ game: null });
        return;
      }
      askedAgain = true;
      set({ notice: null, entering: true });
      send({ t: 'again' });
      if (get().notice) { askedAgain = false; set({ entering: false }); } // not connected: `send` has said so
    },
    start: () => send({ t: 'start' }),
    sendChat: (text) => send({ t: 'chat', text }),
    report: (messageId) => send({ t: 'report', messageId }),
    appeal: (note) => send({ t: 'appeal', note }),
    block: (userId) => send({ t: 'block', userId }),
    unblock: (userId) => send({ t: 'unblock', userId }),
    mute: (on, userId) => send(userId === undefined ? { t: 'mute', on } : { t: 'mute', on, userId }),
    kick: (userId) => send({ t: 'kick', userId }),
    acceptRules() {
      save(RULES_KEY, true);
      set({ rulesAccepted: true });
    },
    markRead: () => set({ unread: 0 }),
    clearNotice: () => set({ notice: null }),
  };
});

// Signs of life: anything the player does with keys, pointer or touch counts (the store sends few of them on).
if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
  const sign = () => useRoomStore.getState().sign();
  for (const type of ['keydown', 'pointerdown', 'pointermove', 'touchstart', 'wheel']) window.addEventListener(type, sign, { passive: true, capture: true });
}
