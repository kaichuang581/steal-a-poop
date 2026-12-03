import { create } from 'zustand';
import type { Session } from '@supabase/supabase-js';
import { apiBase, appUrl, authEnabled } from './config';
import { getSupabase } from './supabase';

export interface Profile {
  nickname: string;
  country: string | null;
  /** unconfirmed: a username-only account (age never asked): progress is saved, chat and friends are off. */
  consentStatus: 'not_required' | 'pending' | 'granted' | 'refused' | 'withdrawn' | 'unconfirmed';
  /** Shown on public leaderboards. */
  leaderboardVisible?: boolean;
  createdAt: number;
}

/**
 * off: this build has no real sign-in (development).
 * loading: checking for a saved login.
 * signedOut: no login.
 * needsProfile: logged in, but nickname, date of birth and country are not set yet.
 * ready: fully signed up.
 * error: the game server could not be reached.
 */
export type AuthStatus = 'off' | 'loading' | 'signedOut' | 'needsProfile' | 'ready' | 'error';

export class ApiError extends Error {
  constructor(public code: string, public status: number) {
    super(code);
  }
}

interface AuthState {
  status: AuthStatus;
  session: Session | null;
  profile: Profile | null;
  /** Set when the person arrived from a password-reset email and must choose a new password. */
  recovery: boolean;
  /** A short message for the screen: "check your email", and so on. */
  notice: string | null;
  /** The notice came from a link the player opened (an email confirmed, a link that had expired): the sign-in form should open and show it. */
  prompt: boolean;
  email: string | null;
  init(): void;
  signUp(email: string, password: string, captchaToken?: string): Promise<void>;
  signIn(email: string, password: string, captchaToken?: string): Promise<void>;
  signInWith(provider: 'google' | 'facebook'): Promise<void>;
  requestReset(email: string, captchaToken?: string): Promise<void>;
  setNewPassword(password: string): Promise<void>;
  /** `age` and `parentConsent` are the sign-up form's (2026-11-14); `dateOfBirth` and `parentEmail` the older email path's. */
  finishProfile(input: { nickname: string; dateOfBirth?: string; age?: number; country: string; parentEmail?: string; parentConsent?: boolean; captchaToken?: string }): Promise<{ parentMailed: boolean }>;
  /** Country and age for an account made before the form asked for them; `parentConsent` when a parent pressed the button. */
  confirmAge(input: { age: number; country: string; parentConsent: boolean }): Promise<void>;
  /** Changes a signed-in player's nickname (the profile page). Throws ApiError: bad_nickname, nickname_taken, rate_limited. */
  rename(nickname: string): Promise<void>;
  /** The simple sign-up step: a username and nothing else. */
  finishUsername(nickname: string, captchaToken?: string): Promise<void>;
  refreshProfile(): Promise<void>;
  resendConsent(): Promise<void>;
  signOut(): Promise<void>;
  signOutEverywhere(): Promise<void>;
  deleteAccount(password?: string): Promise<void>;
  clearNotice(): void;
}

async function api<T>(method: 'GET' | 'POST', path: string, token: string | null, body?: unknown): Promise<T> {
  const base = apiBase();
  if (!base) throw new ApiError('no_server', 0);
  let res: Response;
  try {
    res = await fetch(base + path, {
      method,
      headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiError('network', 0);
  }
  const json = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) throw new ApiError(json.error ?? `http_${res.status}`, res.status);
  return json;
}
export { api };

/** The current access token, or null. The game connection asks for this each time it connects. */
export async function getAccessToken(): Promise<string | null> {
  const sb = await getSupabase();
  if (!sb) return null;
  const { data } = await sb.auth.getSession();
  return data.session?.access_token ?? null;
}

/** Plain-language text for the errors the screens can show. */
export function describeAuthError(code: string): string {
  switch (code) {
    case 'captcha_failed': return 'The bot check did not pass. Please try again.';
    case 'rate_limited': return 'Too many tries. Please wait a while and try again.';
    case 'user_exists': return 'That email already has an account. Choose Log in instead.';
    case 'wrong_login': return 'Wrong email or password.';
    case 'email_not_confirmed': return 'Open the link in the email we sent you, then log in.';
    case 'weak_password': return 'Choose a longer password: at least 8 characters.';
    case 'bad_email': return 'That email address does not look right.';
    case 'email_limit': return 'We cannot send any more sign-up emails right now. Use Continue with Google, or try again in an hour.';
    case 'signup_off': return 'New accounts are switched off right now.';
    case 'link_expired': return 'That link has expired or was already used. Log in, or sign up again for a new one.';
    case 'profile_exists': return 'This account is already set up.';
    case 'email_required': return 'Your sign-in did not share an email address. Use email sign-up instead.';
    case 'bad_nickname': return 'Choose a different nickname: 2 to 12 letters, numbers, spaces, dots, dashes or underscores, and nothing rude.';
    case 'nickname_taken': return 'That nickname is taken. Try another.';
    case 'bad_dob': return 'Enter a real date of birth.';
    case 'bad_country': return 'Choose your country.';
    case 'country_not_supported': return 'Sorry, the game is not available in your country yet.';
    case 'cannot_create_account': return 'We could not create this account.';
    case 'parent_consent_required': return 'Because of your age, a parent needs to agree first.';
    case 'bad_age': return 'Choose your age.';
    case 'parent_refused': return 'A parent said no for this account, so it cannot be used. You can still play as a guest.';
    case 'parent_email_required': return 'Because of your age, a parent or guardian must agree first. Enter their email address.';
    case 'parent_email_invalid': return 'That parent email address does not look right.';
    case 'parent_email_same': return 'The parent email must be a different address from yours.';
    case 'consent_unavailable': return 'We cannot ask a parent for permission right now. Please try again later.';
    case 'reauth_required': return 'For safety, sign in again and then delete the account right away.';
    case 'network': case 'no_server': return 'Cannot reach the game server. Check your connection and try again.';
    default: return 'Something went wrong. Please try again.';
  }
}

/** A Supabase sign-in error: its message, and (from newer servers) a code such as `user_already_exists`. */
interface SupabaseError { message?: string; status?: number; code?: string }

/**
 * Which of this game's error codes a Supabase error is, so the form can say what to change. Before, every one of them
 * was shown as "Something went wrong", and a player could not tell a mistyped password from an address already in use.
 */
export function supabaseErrorCode(error: SupabaseError): string {
  const code = error.code ?? '', text = (error.message ?? '').toLowerCase();
  const has = (...parts: string[]) => parts.some((p) => text.includes(p));
  if (code === 'captcha_failed' || has('captcha')) return 'captcha_failed';
  if (code === 'over_email_send_rate_limit' || has('email rate limit')) return 'email_limit';
  if (error.status === 429 || code.startsWith('over_') || has('rate limit', 'only request this after')) return 'rate_limited';
  if (code === 'user_already_exists' || code === 'email_exists' || has('already registered', 'already been registered')) return 'user_exists';
  if (code === 'invalid_credentials' || has('invalid login credentials')) return 'wrong_login';
  if (code === 'email_not_confirmed' || has('email not confirmed')) return 'email_not_confirmed';
  if (code === 'weak_password' || has('password should', 'weak password')) return 'weak_password';
  if (code === 'email_address_invalid' || has('invalid email', 'email address', 'valid email')) return 'bad_email';
  if (code === 'signup_disabled' || code === 'email_provider_disabled' || has('signups not allowed', 'signup is disabled', 'signups are disabled')) return 'signup_off';
  if (code === 'otp_expired' || has('link is invalid', 'has expired')) return 'link_expired';
  return error.message ?? 'auth_error';
}

/** What a link brought back to this page: a sign-in code, an error, or nothing. Read before Supabase tidies the address. */
function linkReturn(): 'code' | 'error' | 'none' {
  try {
    const q = new URLSearchParams(location.search ?? ''), h = new URLSearchParams(String(location.hash ?? '').replace(/^#/, ''));
    if (['error', 'error_code', 'error_description'].some((k) => q.has(k) || h.has(k))) return 'error';
    return q.has('code') ? 'code' : 'none';
  } catch {
    return 'none';
  }
}

/** Takes a link's leftovers out of the address, and leaves everything else (a party link's `?join=`, say). */
function tidyAddress(): void {
  try {
    const url = new URL(location.href);
    for (const k of ['code', 'error', 'error_code', 'error_description']) url.searchParams.delete(k);
    if (/(^|[#&])error(_code|_description)?=/.test(url.hash)) url.hash = '';
    history.replaceState(history.state, '', url.pathname + url.search + url.hash);
  } catch {
    // An address that cannot be rewritten is left as it is.
  }
}

export const useAuth = create<AuthState>((set, get) => {
  const token = () => get().session?.access_token ?? null;

  async function loadProfile() {
    try {
      const { profile } = await api<{ profile: Profile | null }>('GET', '/api/account/me', token());
      set({ profile, status: profile ? 'ready' : 'needsProfile' });
    } catch (e) {
      // A refused login means the saved session is dead; anything else is a connection problem.
      if (e instanceof ApiError && e.status === 401) {
        await (await getSupabase())?.auth.signOut({ scope: 'local' });
        set({ session: null, profile: null, status: 'signedOut' });
      } else {
        set({ status: 'error' });
      }
    }
  }

  const failOnError = (error: SupabaseError | null) => {
    if (error) throw new ApiError(supabaseErrorCode(error), error.status ?? 400);
  };

  return {
    status: authEnabled() ? 'loading' : 'off',
    session: null,
    profile: null,
    recovery: false,
    notice: null,
    prompt: false,
    email: null,

    init() {
      void (async () => {
      // What the address says before Supabase reads it: a link from an email comes back with a code, or with an error.
      const came = linkReturn();
      const sb = await getSupabase();
      if (!sb) return set({ status: 'off' });
      sb.auth.onAuthStateChange((event, session) => {
        set({ session, email: session?.user.email ?? null });
        if (event === 'PASSWORD_RECOVERY') set({ recovery: true });
        if (event === 'SIGNED_OUT' || !session) set({ profile: null, status: 'signedOut' });
        // Called inside Supabase's lock: do the network work after it returns.
        else if (event === 'SIGNED_IN' || event === 'INITIAL_SESSION') {
          // Signed in from signed out: "check your email" has been done, so it is not said again on the next step.
          if (get().status === 'signedOut' || get().status === 'loading') set({ notice: null, prompt: false });
          setTimeout(() => void loadProfile(), 0);
        }
      });
      if (came === 'none') return;
      // A link that did not sign this browser in. The usual reason: the email was opened on another device or browser
      // than the one that signed up, so the sign-up is confirmed but there is no login here. Say what to do next.
      const { data } = await sb.auth.getSession();
      if (data.session) return;
      set({ notice: came === 'error' ? describeAuthError('link_expired') : 'Your email is confirmed. Log in with your email and password to finish.', prompt: true });
      tidyAddress();
      })();
    },

    async signUp(email, password, captchaToken) {
      const sb = (await getSupabase())!;
      const { data, error } = await sb.auth.signUp({ email, password, options: { emailRedirectTo: appUrl(), captchaToken } });
      failOnError(error);
      // With email confirmation on, Supabase answers a sign-up for an address that already has an account as if it
      // worked, with a user that has no identities and no email sent. Say so, or the player waits for an email for ever.
      const identities = (data.user as { identities?: unknown[] } | null)?.identities;
      if (!data.session && Array.isArray(identities) && identities.length === 0) throw new ApiError('user_exists', 422);
      // With email confirmation on, there is no session until the link in the email is opened.
      if (!data.session) set({ notice: 'Check your email and open the link we sent to finish signing up.' });
    },

    async signIn(email, password, captchaToken) {
      const { error } = await (await getSupabase())!.auth.signInWithPassword({ email, password, options: { captchaToken } });
      failOnError(error);
    },

    async signInWith(provider) {
      const { error } = await (await getSupabase())!.auth.signInWithOAuth({ provider, options: { redirectTo: appUrl() } });
      failOnError(error);
    },

    async requestReset(email, captchaToken) {
      const { error } = await (await getSupabase())!.auth.resetPasswordForEmail(email, { redirectTo: appUrl(), captchaToken });
      failOnError(error);
      // Same message whether or not the address has an account, so it cannot be used to find out who plays.
      set({ notice: 'If that address has an account, we sent a link to choose a new password.' });
    },

    async setNewPassword(password) {
      const { error } = await (await getSupabase())!.auth.updateUser({ password });
      failOnError(error);
      set({ recovery: false, notice: 'Password changed.' });
    },

    async finishProfile(input) {
      const out = await api<{ profile: Profile; parentMailed: boolean }>('POST', '/api/account/profile', token(), input);
      set({ profile: out.profile, status: 'ready' });
      return { parentMailed: out.parentMailed };
    },

    async confirmAge(input) {
      const out = await api<{ profile: Profile }>('POST', '/api/account/age', token(), input);
      set({ profile: out.profile, status: 'ready' });
    },

    async finishUsername(nickname, captchaToken) {
      const out = await api<{ profile: Profile }>('POST', '/api/account/username', token(), { nickname, captchaToken });
      set({ profile: out.profile, status: 'ready' });
    },

    async rename(nickname) {
      const out = await api<{ profile: Profile }>('POST', '/api/account/nickname', token(), { nickname });
      set({ profile: out.profile });
    },

    async refreshProfile() {
      await loadProfile();
    },

    async resendConsent() {
      await api('POST', '/api/account/consent/resend', token());
      set({ notice: 'We sent your parent another email.' });
    },

    async signOut() {
      // Tell the game server first, so this login stops working there at once, even if it is copied elsewhere.
      await api('POST', '/api/account/logout', token()).catch(() => undefined);
      await (await getSupabase())?.auth.signOut({ scope: 'local' });
      set({ session: null, profile: null, status: 'signedOut' });
    },

    async signOutEverywhere() {
      await api('POST', '/api/account/logout-all', token()).catch(() => undefined);
      await (await getSupabase())?.auth.signOut({ scope: 'global' }); // also ends the refresh tokens on every device
      set({ session: null, profile: null, status: 'signedOut' });
    },

    async deleteAccount(password) {
      const sb = (await getSupabase())!;
      // Deleting needs a login from the last few minutes, so ask for the password again and start a fresh session.
      if (password && get().email) {
        const { error } = await sb.auth.signInWithPassword({ email: get().email!, password });
        failOnError(error);
        const { data } = await sb.auth.getSession();
        set({ session: data.session });
      }
      await api('POST', '/api/account/delete', token(), { confirm: 'DELETE' });
      await sb.auth.signOut({ scope: 'local' }).catch(() => undefined);
      set({ session: null, profile: null, status: 'signedOut', notice: 'Your account was deleted.' });
    },

    clearNotice() {
      set({ notice: null, prompt: false });
    },
  };
});
