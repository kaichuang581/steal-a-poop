import { WebSocketServer } from 'ws';
import type { AuthUser, DailyGate, GameResultSink, VerifyToken } from './contracts';
import type { WebSocket } from 'ws';
import type { IncomingMessage, Server } from 'node:http';
import { utcDateKey } from '../src/engine';
import type { EngineContext } from '../src/engine';
import { ChatService } from './chat';
import { RateLimiter } from './ratelimit';
import { RoomManager, rankedPlaces, toGameResult } from './rooms';
import type { ClientAction } from './rooms';
import type { RoomError, Visibility } from './types';
import { BlockList } from './blocks';
import type { AuditLog } from './moderation/audit';
import type { RevocationBus } from './auth/revocations';
import type { Cosmetics } from '../src/net/protocol';
import { isAdminAvatar, isAvatarId, withAge, withOrange } from '../src/avatars/ids';
import { ADMIN_HASH } from '../src/lib/adminHash';
import { isAdminProof } from './adminProof';
import { clientAddress, limitKey } from './address';
import { isGuestId } from './guest';
import type { RatingChange } from '../src/lib/ranked';

export type { AuthUser, VerifyToken } from './contracts';

export interface ServerOptions {
  /** Listen on this port, or attach to `httpServer` when one is given. */
  port: number;
  httpServer?: Server;
  ctx: EngineContext;
  dictFr?: EngineContext['dict'];
  chat: ChatService;
  verifyToken: VerifyToken;
  /** Told about every finished game (rooms and Daily Table). The accounts lane stores them. */
  onGameFinished?: GameResultSink;
  /** Without a gate, the server-run Daily Table is unavailable: it must never be playable without limit. */
  dailyGate?: DailyGate;
  /** Personal block lists. Without one, an in-memory list is used. */
  blocks?: BlockList;
  /** Where host actions (kick, mute) are logged. */
  audit?: AuditLog;
  /** Told when a login ends or an account changes, so open connections can be closed or refreshed. */
  revocations?: RevocationBus;
  /** Cosmetics shown beside names in rooms. */
  cosmetics?: { cosmetics(userId: string): Promise<Cosmetics>; cachedCosmetics(userId: string): Cosmetics | undefined; onCosmetics(l: (userId: string, c: Cosmetics) => void): () => void };
  randomInt: (n: number) => number;
  now?: () => number;
  /** How long a dropped connection keeps its seat before a bot takes over. */
  reconnectGraceMs?: number;
  tickMs?: number;
  reviewEveryMs?: number;
  limits?: ConnectionLimits;
  /** Whether a room name may be shown in the public list (the same check as player names). Unset: any name. */
  nameAllowed?: (name: string) => boolean;
  /** Accounts allowed to wear the admin avatar (Brian's photo), besides moderators. */
  adminUserIds?: readonly string[];
  /** SHA-256 of the admin password; a browser that sends the password beside an admin avatar may wear it. Unset: the game's own. */
  adminHash?: string;
  /** Ranked ratings. Without it there is no ranked queue: `ranked` is refused. */
  ranked?: {
    /** Reads a player's rating so their name can carry it at the table. */
    load(userId: string): Promise<number>;
    cached(userId: string): number | undefined;
    /** A ranked game is over: rates everyone by where they finished and stores it. */
    finish(places: readonly { userId: string; place: number }[]): Promise<Record<string, RatingChange>>;
  };
}

export interface ConnectionLimits {
  /** Site origins allowed to open a socket. Unset means not checked (tests and local development only). */
  allowedOrigins?: readonly string[];
  /** Open sockets per address. Default 20 (a household or classroom can share one). */
  maxPerIp?: number;
  /** Open sockets in total. Default 2000. */
  maxTotal?: number;
  /** How often to ping every socket; one that misses a whole interval is dropped. Default 25 s. */
  heartbeatMs?: number;
  /** How often each socket is pinged to measure its round trip. Default 5 s. */
  rttProbeMs?: number;
  /** Read the client address from the proxy's header (Fly-Client-IP, then X-Forwarded-For) instead of the socket. Only turn on behind a proxy you control. */
  trustProxy?: boolean;
  /** How long a finished game stays in memory. Default 10 minutes. */
  finishedRoomTtlMs?: number;
  /** After telling clients the server is restarting, wait this long before closing them. Default 1000 ms. */
  shutdownGraceMs?: number;
  /** How long before a login expires the client is asked for a fresh token. Default 60 s. */
  reauthLeadMs?: number;
  /** How long after expiry a connection that never refreshed is closed. Default 30 s. */
  sessionGraceMs?: number;
  /** Per-type message budgets as [max, windowMs] per player ("*" is the overall budget). */
  messageLimits?: Record<string, readonly [number, number]>;
}

/** Every message type has a budget, so no single kind of message can flood the server. */
export const DEFAULT_MESSAGE_LIMITS: Record<string, readonly [number, number]> = {
  '*': [120, 10_000],
  hello: [5, 60_000],
  rooms: [10, 10_000],
  create: [10, 60_000],
  join: [30, 60_000],
  quick: [30, 60_000],
  ranked: [30, 60_000],
  options: [60, 60_000],
  leave: [10, 60_000],
  start: [10, 60_000],
  daily: [5, 60_000],
  act: [40, 10_000],
  chat: [12, 10_000],
  report: [10, 60_000],
  appeal: [5, 3_600_000],
  block: [30, 60_000],
  unblock: [30, 60_000],
  mute: [30, 60_000],
  kick: [20, 60_000],
  auth: [10, 60_000],
  avatar: [10, 60_000],
  again: [20, 60_000],
  // A sign of life (anti-AFK): the page sends one at most every two seconds while its player is doing something.
  here: [20, 10_000],
};

type ClientMsg =
  | { t: 'hello'; token: string }
  | { t: 'rooms' }
  | { t: 'create'; visibility: Visibility; roomName?: string; turnsPerRound?: unknown; lives?: unknown; twists?: unknown; bots?: unknown; botLevel?: unknown; lang?: unknown }
  | { t: 'join'; code: string }
  | { t: 'quick'; lang?: unknown }
  | { t: 'ranked'; lang?: unknown }
  | { t: 'options'; turnsPerRound?: unknown; lives?: unknown; twists?: unknown; visibility?: unknown; bots?: unknown; botLevel?: unknown }
  | { t: 'leave' }
  /** After a room's game: queue again (a queue's table), or back to the same lobby (a lobby someone made). */
  | { t: 'again' }
  /** A sign of life from the page: its player pressed a key, tapped or moved the pointer (anti-AFK). */
  | { t: 'here' }
  | { t: 'start' }
  | { t: 'daily' }
  | { t: 'act'; action: ClientAction }
  | { t: 'chat'; text: string }
  | { t: 'report'; messageId: number }
  | { t: 'appeal'; note: string }
  | { t: 'block'; userId: string }
  | { t: 'unblock'; userId: string }
  | { t: 'mute'; on: boolean; userId?: string }
  | { t: 'kick'; userId: string }
  | { t: 'auth'; token: string }
  | { t: 'avatar'; id: string | null; proof?: string; orange?: number; age?: number };

const MAX_PAYLOAD = 4096;

export async function startServer(opts: ServerOptions) {
  const now = opts.now ?? Date.now;
  const grace = opts.reconnectGraceMs ?? 15_000;
  const rooms = new RoomManager({
    ctx: opts.ctx,
    dictFr: opts.dictFr,
    now,
    randomInt: opts.randomInt,
    onClosed: (code) => opts.chat.dropRoom(code),
    onFinished: (room) => {
      // A failing sink must never break the game or the server.
      try {
        void Promise.resolve(opts.onGameFinished?.(toGameResult(room, now()))).catch(() => undefined);
      } catch {
        /* ignored on purpose */
      }
      // A ranked game: rate everyone who sat down, then show the table what changed.
      if (room.ranked && opts.ranked) {
        try {
          void opts.ranked.finish(rankedPlaces(room)).then((rated) => {
            room.rated = rated;
            broadcastRoom(room.code);
          }).catch(() => undefined);
        } catch {
          /* ignored on purpose */
        }
      }
    },
  });
  const sockets = new Map<string, WebSocket>(); // userId -> live socket
  const names = new Map<string, string>();
  const pendingLeave = new Map<string, ReturnType<typeof setTimeout>>();
  const createLimit = new RateLimiter(3, 60_000);
  const joinLimit = new RateLimiter(20, 60_000);
  const blockLimit = new RateLimiter(30, 60_000);
  const lim = opts.limits ?? {};
  const allowedOrigins = lim.allowedOrigins ? new Set(lim.allowedOrigins) : null;
  const maxPerIp = lim.maxPerIp ?? 20;
  const maxTotal = lim.maxTotal ?? 2000;
  let closing = false;
  const perIp = new Map<string, number>();
  let total = 0;
  // Connections per address count an IPv6 address by its /64 (limitKey), so one network cannot rotate past the limit.
  const addressOf = (req: IncomingMessage): string => limitKey(clientAddress(req, lim.trustProxy));
  // Decided before the upgrade completes, so a refused client costs almost nothing.
  const verifyClient = (info: { origin: string; req: IncomingMessage }, cb: (ok: boolean, code?: number, message?: string) => void) => {
    if (closing) return cb(false, 503, 'server restarting');
    if (allowedOrigins && !allowedOrigins.has(info.origin)) return cb(false, 403, 'origin not allowed');
    if (total >= maxTotal) return cb(false, 503, 'server full');
    if ((perIp.get(addressOf(info.req)) ?? 0) >= maxPerIp) return cb(false, 429, 'too many connections');
    cb(true);
  };
  const wss = opts.httpServer
    ? new WebSocketServer({ server: opts.httpServer, maxPayload: MAX_PAYLOAD, verifyClient })
    : new WebSocketServer({ port: opts.port, maxPayload: MAX_PAYLOAD, verifyClient });
  if (!opts.httpServer) await new Promise<void>((resolve) => wss.once('listening', () => resolve()));

  const send = (ws: WebSocket | undefined, msg: object) => {
    if (ws && ws.readyState === ws.OPEN) ws.send(JSON.stringify(msg));
  };
  const sendTo = (userId: string, msg: object) => send(sockets.get(userId), msg);
  const roomMembers = (code: string) => rooms.view(code)?.members.map((m) => m.userId) ?? [];
  const broadcastRoom = (code: string) => {
    const view = rooms.view(code);
    if (!view) return;
    const serverNow = now(); // timers in the game state are in server time; clients correct for the difference
    const dressed = { ...view, members: view.members.map((m) => ({ ...m, cosmetics: opts.cosmetics?.cachedCosmetics(m.userId), avatar: avatars.get(m.userId), rating: view.ranked ? opts.ranked?.cached(m.userId) : undefined })) };
    for (const m of view.members) sendTo(m.userId, { t: 'room', view: dressed, serverNow, you: { userId: m.userId, seat: view.seatOf[m.userId] ?? null } });
  };
  /** Anti-AFK: whoever the rooms took out for being away is told why, then that they have left; their table sees the bot. */
  const tellAway = () => {
    for (const a of rooms.takeAway()) {
      sendTo(a.userId, { t: 'away' });
      sendTo(a.userId, { t: 'left' });
      broadcastRoom(a.code);
    }
  };
  /** The avatar each connected player picked: a validated id from a fixed list, never text. */
  const avatars = new Map<string, string>();
  const blocks = opts.blocks ?? new BlockList();
  const sendBlocks = (userId: string) => sendTo(userId, { t: 'blocks', list: blocks.list(userId) });
  const hostAction = (hostId: string, action: 'host_kick' | 'host_mute' | 'host_unmute', roomCode: string, target: string | null) => {
    void opts.audit?.record({ at: now(), actor: hostId, action, userId: target ?? undefined, details: { roomCode } }).catch(() => {});
  };
  const fail = (ws: WebSocket, error: RoomError | 'bad_message' | 'rate_limited' | 'not_signed_in' | 'ranked_unavailable') => send(ws, { t: 'error', error });

  async function handle(ws: WebSocket, userRef: { user: AuthUser | null }, msg: ClientMsg) {
    if (msg.t === 'hello') {
      const user = typeof msg.token === 'string' ? await opts.verifyToken(msg.token) : null;
      // The socket may have closed while the token was checked: taking the seat back now would leave it held forever.
      if (ws.readyState !== ws.OPEN) return;
      if (!user) return ws.close(4001, 'bad token');
      // A socket belongs to one account. A second hello may refresh the same login, never switch to another.
      if (userRef.user && userRef.user.userId !== user.userId) return ws.close(4001, 'one account per connection');
      userRef.user = user;
      trackSession(ws, user);
      names.set(user.userId, user.name);
      const timer = pendingLeave.get(user.userId);
      if (timer) {
        clearTimeout(timer);
        pendingLeave.delete(user.userId); // back within the grace period: keep the seat
      }
      const old = sockets.get(user.userId);
      sockets.set(user.userId, ws);
      if (old && old !== ws) old.close(4002, 'signed in elsewhere');
      // A new connection: nothing is known of this page yet. `presence` tells it this server listens for signs of life.
      if (old !== ws) rooms.unwatch(user.userId);
      send(ws, { t: 'welcome', userId: user.userId, name: user.name, serverNow: now(), presence: true, chat: opts.chat.state(user.userId), moderation: opts.chat.status(user.userId) });
      await opts.cosmetics?.cosmetics(user.userId).catch(() => undefined); // so the first room view already shows what they wear
      sendBlocks(user.userId);
      const room = rooms.roomFor(user.userId);
      if (room) broadcastRoom(room.code);
      return;
    }
    const user = userRef.user;
    if (!user) return fail(ws, 'not_signed_in');
    const { userId, name } = user;
    // Anti-AFK: the page says its player is there, and from then on anything a person does counts as a sign of life
    // (not what the page sends by itself: its avatar, the room list, a fresh login).
    if (msg.t === 'here') return rooms.seen(userId);
    if (msg.t !== 'avatar' && msg.t !== 'rooms' && msg.t !== 'auth' && rooms.watched(userId)) rooms.seen(userId);

    switch (msg.t) {
      case 'avatar': {
        if (msg.id !== null && !isAvatarId(msg.id)) return fail(ws, 'bad_message');
        // The admin avatars are Brian's photos: the client's admin lock is only a convenience, so the server decides who
        // may wear them in front of other players: a moderator, an account on the admin list, or whoever sends the admin
        // password with it (never the hash, which anyone can read).
        // Refused quietly (the others just see the plain sheep): the client resends its avatar on every connect, and an
        // error here would show "Something went wrong" each time.
        if (isAdminAvatar(msg.id) && !user.isModerator && !(opts.adminUserIds ?? []).includes(userId) && !isAdminProof(msg.proof, opts.adminHash ?? ADMIN_HASH)) {
          if (avatars.delete(userId)) { const here = rooms.roomFor(userId); if (here) broadcastRoom(here.code); }
          return;
        }
        // Juan's orange amount rides on the id the room sees (`admin2~12`), built here from a clamped number: a client
        // never gets to send text of its own into the member list.
        const shown = msg.id === null ? null : withAge(withOrange(msg.id, msg.orange), msg.age);
        if ((avatars.get(userId) ?? null) === shown) return; // no change, nothing to send
        if (shown === null) avatars.delete(userId); else avatars.set(userId, shown);
        const here = rooms.roomFor(userId);
        if (here) broadcastRoom(here.code);
        return;
      }
      case 'auth': {
        // A fresh token for the same login before the old one expires. Anything else ends the connection.
        const fresh = typeof msg.token === 'string' ? await opts.verifyToken(msg.token).catch(() => null) : null;
        if (!fresh || fresh.userId !== userId) return void ws.close(4003, 'session invalid');
        trackSession(ws, fresh);
        return;
      }
      case 'rooms':
        return send(ws, { t: 'rooms', list: rooms.listPublic(), serverNow: now() });
      case 'create': {
        if (!createLimit.allow(userId, now())) return fail(ws, 'rate_limited');
        // A room's name is shown to everyone browsing rooms, so it passes the same check as a player's name.
        const asked = typeof msg.roomName === 'string' ? msg.roomName : undefined;
        const roomName = asked && opts.nameAllowed && !opts.nameAllowed(asked.trim()) ? undefined : asked;
        const r = rooms.createRoom(userId, name, { visibility: msg.visibility === 'private' ? 'private' : 'public', roomName, lang: msg.lang === 'fr' ? 'fr' : 'en' });
        if (!r.ok) return fail(ws, r.error);
        // The game length picked on the way in. A value that is not on the list leaves the room on the standard game.
        rooms.setOptions(userId, { turnsPerRound: msg.turnsPerRound, lives: msg.lives, twists: msg.twists });
        // And the farm sheep, sent apart so that a bad number there cannot cost the lobby its game length.
        rooms.setOptions(userId, { bots: msg.bots, botLevel: msg.botLevel });
        return broadcastRoom(r.code);
      }
      case 'join': {
        if (!joinLimit.allow(userId, now())) return fail(ws, 'rate_limited');
        const r = rooms.join(userId, name, String(msg.code ?? ''));
        if (!r.ok) return fail(ws, r.error);
        return broadcastRoom(r.code);
      }
      case 'quick': {
        if (!joinLimit.allow(userId, now())) return fail(ws, 'rate_limited');
        const r = rooms.quickJoin(userId, name, msg.lang === 'fr' ? 'fr' : 'en');
        if (!r.ok) return fail(ws, r.error);
        return broadcastRoom(r.code);
      }
      case 'ranked': {
        if (!opts.ranked) return fail(ws, 'ranked_unavailable');
        // Ranked is for accounts: a guest has nothing to be rated on, and neither has a player whose results are not kept.
        if (isGuestId(userId) || user.resultsAllowed === false) return fail(ws, 'account_required');
        if (!joinLimit.allow(userId, now())) return fail(ws, 'rate_limited');
        await opts.ranked.load(userId).catch(() => undefined); // so the table shows their rank from the first view
        if (ws.readyState !== ws.OPEN) return;
        const r = rooms.rankedJoin(userId, name, msg.lang === 'fr' ? 'fr' : 'en');
        if (!r.ok) return fail(ws, r.error);
        return broadcastRoom(r.code);
      }
      case 'options': {
        const r = rooms.setOptions(userId, { turnsPerRound: msg.turnsPerRound, lives: msg.lives, twists: msg.twists, visibility: msg.visibility, bots: msg.bots, botLevel: msg.botLevel });
        if (!r.ok) return fail(ws, r.error);
        return broadcastRoom(r.code);
      }
      case 'leave': {
        if (!rooms.roomFor(userId)) return send(ws, { t: 'left' }); // the room may already be gone (a finished game is cleaned up)
        const r = rooms.leave(userId);
        if (!r.ok) return fail(ws, r.error);
        send(ws, { t: 'left' });
        return broadcastRoom(r.code);
      }
      case 'again': {
        const room = rooms.roomFor(userId);
        if (!room || room.kind === 'daily') return fail(ws, 'not_in_room');
        // A lobby someone made goes back to its waiting room: the same code, the same people.
        if (!room.queue) {
          const r = rooms.again(userId);
          if (!r.ok) return fail(ws, r.error);
          return broadcastRoom(r.code);
        }
        // A queue's table is over for good, so the player leaves it and queues again in one step: the same queue, the
        // same language, the same checks as joining it from the menu.
        if (room.phase !== 'finished') return fail(ws, 'room_started');
        const ranked = room.ranked, lang = room.lang ?? 'en';
        if (ranked && (!opts.ranked || isGuestId(userId) || user.resultsAllowed === false)) return fail(ws, 'account_required');
        if (!joinLimit.allow(userId, now())) return fail(ws, 'rate_limited');
        if (ranked) {
          await opts.ranked!.load(userId).catch(() => undefined);
          if (ws.readyState !== ws.OPEN) return;
        }
        // The wait above may have outlived the old table. A second ask that came in meanwhile has already moved them
        // on; a table swept or left by hand is simply no longer there to leave.
        const here = rooms.roomFor(userId);
        if (here && here !== room) return;
        if (here) {
          const left = rooms.leave(userId);
          if (left.ok) broadcastRoom(left.code);
        }
        const r = ranked ? rooms.rankedJoin(userId, name, lang) : rooms.quickJoin(userId, name, lang);
        if (!r.ok) {
          send(ws, { t: 'left' }); // out of the old table and in no new one: the player is told so, then why
          return fail(ws, r.error);
        }
        return broadcastRoom(r.code);
      }
      case 'daily': {
        if (!opts.dailyGate) return fail(ws, 'daily_unavailable');
        if (rooms.roomFor(userId)) return fail(ws, 'already_in_room'); // checked first, so the attempt is not wasted
        const date = utcDateKey(new Date(now()));
        let reserved = false;
        try {
          reserved = await opts.dailyGate.reserve(userId, date);
        } catch {
          return fail(ws, 'daily_unavailable');
        }
        if (!reserved) return fail(ws, 'daily_used');
        const r = rooms.startDaily(userId, name, date);
        if (!r.ok) return fail(ws, r.error);
        return broadcastRoom(r.code);
      }
      case 'start': {
        const r = rooms.start(userId);
        if (!r.ok) return fail(ws, r.error);
        return broadcastRoom(r.code);
      }
      case 'act': {
        const a = msg.action;
        const valid = a && ((a.type === 'bank') || (a.type === 'pass')
          || ((a.type === 'play' || a.type === 'raidWord') && typeof a.word === 'string' && a.word.length <= 40)
          || (a.type === 'raidChoose' && Number.isInteger(a.target) && a.target >= 0 && a.target < 16));
        if (!valid) return fail(ws, 'bad_message');
        const r = rooms.act(userId, a);
        if (!r.ok) return fail(ws, r.error);
        send(ws, { t: 'result', accepted: r.result.accepted, reason: r.result.reason ?? null, suggestion: r.result.suggestion ?? null });
        const room = rooms.roomFor(userId);
        if (room && r.result.accepted) broadcastRoom(room.code);
        tellAway();
        return;
      }
      case 'chat': {
        const room = rooms.roomFor(userId);
        if (!room) return fail(ws, 'not_in_room');
        // Accounts that may not chat (for example under 13 without parental consent) are refused here.
        if (!user.chatAllowed) return send(ws, { t: 'chatBlocked', reason: 'not_allowed', until: null, retryAfterMs: null });
        // A host mute stops the message before it is checked or recorded: it is not a rule violation.
        if (rooms.isMuted(userId)) return send(ws, { t: 'chatBlocked', reason: 'muted', until: null, retryAfterMs: null });
        const res = opts.chat.submit({ userId, name, roomCode: room.code, text: String(msg.text ?? '') });
        if (res.delivered) {
          // Anyone who blocked the sender never receives the message, and is not told it existed.
          for (const id of roomMembers(room.code)) if (id === userId || !blocks.isBlocked(id, userId)) sendTo(id, { t: 'chat', message: res.message });
        } else {
          // Only the sender hears about a held message; nobody else ever receives it.
          send(ws, { t: 'chatBlocked', reason: res.reason, until: 'until' in res ? res.until : null, retryAfterMs: 'retryAfterMs' in res ? res.retryAfterMs : null });
        }
        return;
      }
      case 'report': {
        const room = rooms.roomFor(userId);
        if (!room) return fail(ws, 'not_in_room');
        const r = opts.chat.report({ reporterId: userId, messageId: Number(msg.messageId), roomCode: room.code });
        return send(ws, { t: 'reportResult', ok: r.ok, reason: r.reason ?? null });
      }
      case 'appeal': {
        const r = opts.chat.appeal(userId, String(msg.note ?? ''));
        return send(ws, { t: 'appealResult', ok: r.ok, reason: r.reason ?? null });
      }
      case 'block': {
        if (!blockLimit.allow(userId, now())) return fail(ws, 'rate_limited');
        const r = blocks.block(userId, String(msg.userId ?? ''));
        if (r === 'self') return fail(ws, 'cannot_target');
        if (r !== 'ok') return fail(ws, 'bad_message');
        return sendBlocks(userId);
      }
      case 'unblock':
        blocks.unblock(userId, String(msg.userId ?? ''));
        return sendBlocks(userId);
      case 'mute': {
        const target = msg.userId === undefined ? undefined : String(msg.userId);
        const on = msg.on === true;
        const r = rooms.setMute(userId, on, target);
        if (!r.ok) return fail(ws, r.error);
        hostAction(userId, on ? 'host_mute' : 'host_unmute', r.code, target ?? null);
        return broadcastRoom(r.code);
      }
      case 'kick': {
        const target = String(msg.userId ?? '');
        const r = rooms.kick(userId, target);
        if (!r.ok) return fail(ws, r.error);
        hostAction(userId, 'host_kick', r.code, target);
        sendTo(target, { t: 'kicked' });
        sendTo(target, { t: 'left' });
        return broadcastRoom(r.code);
      }
      default:
        return fail(ws, 'bad_message');
    }
  }

  // One limiter per message type, keyed by player (or by connection before sign-in).
  const budgets = { ...DEFAULT_MESSAGE_LIMITS, ...lim.messageLimits };
  const limiters = new Map<string, RateLimiter>();
  const limiterFor = (type: string) => {
    // Own keys only: `in` would also find "constructor", "toString" and the rest on the prototype (a function, not a
    // budget), and a client could crash the server with {"t":"constructor"}.
    const key = Object.hasOwn(budgets, type) ? type : '*';
    let l = limiters.get(key);
    if (!l) {
      const [max, windowMs] = budgets[key];
      l = new RateLimiter(max, windowMs);
      limiters.set(key, l);
    }
    return l;
  };
  const abuse = new RateLimiter(30, 10_000); // refusals; a client that ignores them is disconnected
  const heartbeat = new WeakMap<WebSocket, { alive: boolean; pingAt: number; rtt: number | null; lastPong: number }>();
  // The login behind each connection: when it expires (the client is asked for a fresh token before then) and which session it is.
  const conns = new WeakMap<WebSocket, { userId: string; sessionId: string | null; expiresAt: number | null; asked: boolean }>();
  const trackSession = (ws: WebSocket, user: AuthUser) => conns.set(ws, { userId: user.userId, sessionId: user.session?.id ?? null, expiresAt: user.session?.expiresAt ?? null, asked: false });
  let connectionSeq = 0;

  wss.on('connection', (ws, req) => {
    const ip = addressOf(req);
    const connKey = `conn:${++connectionSeq}`;
    perIp.set(ip, (perIp.get(ip) ?? 0) + 1);
    total += 1;
    const ref: { user: AuthUser | null } = { user: null };
    heartbeat.set(ws, { alive: true, pingAt: 0, rtt: null, lastPong: Date.now() });
    ws.on('pong', () => {
      const h = heartbeat.get(ws);
      if (!h) return;
      h.alive = true;
      h.lastPong = Date.now();
      h.rtt = h.lastPong - h.pingAt;
    });
    ws.on('error', () => undefined); // a broken socket is handled by 'close'; it must not crash the server
    // terminate, not close: a polite close waits up to 30 s for the other side, holding the connection slot all along.
    const helloTimer = setTimeout(() => !ref.user && ws.terminate(), 5000);
    ws.on('message', (data) => {
      // Nothing a client sends may take the process down: every room and game lives in it.
      try {
        let msg: ClientMsg;
        try {
          msg = JSON.parse(data.toString()) as ClientMsg;
        } catch {
          return fail(ws, 'bad_message');
        }
        if (!msg || typeof msg !== 'object' || typeof msg.t !== 'string') return fail(ws, 'bad_message');
        // Every message counts against the overall budget and its own type's budget.
        const who = ref.user?.userId ?? connKey;
        const at = now();
        if (!limiterFor('*').allow(who, at) || !limiterFor(msg.t).allow(who, at)) {
          if (!abuse.allow(who, at)) {
            // Say why (4008), but do not wait on a flooding client to agree: the slot is freed within a second either way.
            ws.close(4008, 'too many messages');
            return void setTimeout(() => ws.terminate(), 1000).unref?.();
          }
          return fail(ws, 'rate_limited');
        }
        handle(ws, ref, msg).catch(() => fail(ws, 'bad_message'));
      } catch {
        fail(ws, 'bad_message');
      }
    });
    ws.on('close', () => {
      clearTimeout(helloTimer);
      total -= 1;
      const left = (perIp.get(ip) ?? 1) - 1;
      if (left <= 0) perIp.delete(ip);
      else perIp.set(ip, left);
      const user = ref.user;
      if (!user || sockets.get(user.userId) !== ws) return;
      sockets.delete(user.userId);
      rooms.unwatch(user.userId); // no page, no signs of life to judge: the grace below decides the seat
      if (!rooms.roomFor(user.userId)) return;
      // Hold the seat briefly so a dropped connection does not hand the player's seat to a bot.
      pendingLeave.set(
        user.userId,
        setTimeout(() => {
          pendingLeave.delete(user.userId);
          const r = rooms.leave(user.userId);
          if (r.ok) broadcastRoom(r.code);
        }, grace),
      );
    });
  });

  const tickTimer = setInterval(() => {
    for (const code of rooms.tick()) broadcastRoom(code);
    tellAway();
  }, opts.tickMs ?? 100);
  // Tell a player right away when their case changes, so the chat unlocks (or locks) without a reload.
  const unsubscribeModeration = opts.chat.onChange((userId) => {
    const ws = sockets.get(userId);
    if (ws) send(ws, { t: 'moderation', status: opts.chat.status(userId) });
  });
  // A logout (this session or all) closes the matching connection at once; an account change makes the client reconnect.
  const unsubscribeRevocations = opts.revocations?.on((userId, sessionId, reason) => {
    const ws = sockets.get(userId);
    const c = ws && conns.get(ws);
    if (!ws || !c) return;
    if (sessionId !== null && c.sessionId !== sessionId) return;
    ws.close(reason === 'logout' ? 4003 : 4004, reason === 'logout' ? 'signed out' : 'account changed');
  });
  // When someone changes what they wear, their room sees it straight away.
  const unsubscribeCosmetics = opts.cosmetics?.onCosmetics((userId) => {
    const r = rooms.roomFor(userId);
    if (r) broadcastRoom(r.code);
  });
  const reviewTimer = setInterval(() => void opts.chat.processReviews(), opts.reviewEveryMs ?? 5000);

  // Heartbeat: a socket that has not answered a ping for two heartbeat periods is gone (a phone that lost
  // signal, a laptop that slept). Pings go out more often than that so round trips can be measured.
  // 30 s without an answer, then the reconnect grace: a closed computer is out of its game about 45 s on (it was 65 s;
  // Brian, 2026-12-03: "closes their computer ... make it so they disconnect after a bit"). A page that comes back
  // inside the grace keeps its seat.
  const heartbeatMs = lim.heartbeatMs ?? 15_000;
  const heartbeatTimer = setInterval(() => {
    const at = Date.now();
    for (const ws of wss.clients) {
      const h = heartbeat.get(ws);
      if (!h) continue;
      if (at - h.lastPong > heartbeatMs * 2) {
        ws.terminate(); // the 'close' handler then holds the seat for the reconnect grace period
        continue;
      }
      const c = conns.get(ws);
      if (c?.expiresAt) {
        if (at > c.expiresAt + (lim.sessionGraceMs ?? 30_000)) {
          ws.close(4003, 'session expired'); // never refreshed: the login is over
          continue;
        }
        if (at > c.expiresAt - (lim.reauthLeadMs ?? 60_000) && !c.asked) {
          c.asked = true;
          send(ws, { t: 'reauth' });
        }
      }
      h.pingAt = at;
      try {
        ws.ping();
      } catch {
        ws.terminate();
      }
    }
  }, Math.min(heartbeatMs, lim.rttProbeMs ?? 5000));

  // Housekeeping: forget finished games and idle rate-limit entries.
  const finishedTtl = lim.finishedRoomTtlMs ?? 10 * 60_000;
  const sweepTimer = setInterval(() => {
    rooms.sweepFinished(finishedTtl);
    const at = now();
    for (const l of limiters.values()) l.prune(at);
    for (const l of [createLimit, joinLimit, blockLimit, abuse]) l.prune(at);
    opts.chat.prune();
    for (const id of [...names.keys()]) if (!sockets.has(id) && !rooms.roomFor(id)) names.delete(id);
  }, Math.min(30_000, Math.max(1000, finishedTtl / 4)));

  return {
    port: opts.httpServer ? ((opts.httpServer.address() as { port: number } | null)?.port ?? opts.port) : (wss.address() as { port: number }).port,
    rooms,
    chat: opts.chat,
    /** Open sockets, for monitoring. */
    connections: () => total,
    isOnline: (userId: string) => sockets.get(userId)?.readyState === 1,
    /** Guests connected now (id and name): the guest friends list's online dots. */
    onlineGuests: (): Array<{ userId: string; name: string }> => [...sockets].filter(([id, ws]) => isGuestId(id) && ws.readyState === 1).map(([id]) => ({ userId: id, name: names.get(id) ?? '' })),
    /** Sends a message to one signed-in player, if they are connected. */
    notify: (userId: string, msg: object) => sendTo(userId, msg),
    async close() {
      closing = true; // new connections are refused from here on
      clearInterval(tickTimer);
      clearInterval(reviewTimer);
      clearInterval(heartbeatTimer);
      clearInterval(sweepTimer);
      unsubscribeModeration();
      unsubscribeRevocations?.();
      unsubscribeCosmetics?.();
      // Tell everyone before cutting them off, so the app can say "restarting" instead of "connection lost".
      for (const ws of wss.clients) send(ws, { t: 'shutdown', reconnectInMs: 3000 });
      const grace = lim.shutdownGraceMs ?? 1000;
      if (grace > 0) await new Promise((r) => setTimeout(r, grace));
      for (const ws of wss.clients) ws.close(1001, 'server restarting');
      await opts.chat.flush(); // pending moderation writes must not be lost on shutdown
      for (const t of pendingLeave.values()) clearTimeout(t);
      await new Promise((r) => setTimeout(r, 50));
      for (const ws of wss.clients) ws.terminate(); // anyone who did not close in time
      await new Promise<void>((resolve) => wss.close(() => resolve()));
    },
  };
}
