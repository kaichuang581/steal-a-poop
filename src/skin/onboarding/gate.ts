import type { AuthStatus, Profile } from '../../auth/authStore';
import { load, save } from '../../lib/storage';

/**
 * The account form (requested by Kai, 2026-11-14): an account gives its country and age; if its country's rules say
 * so, a parent presses the agree button once. After that, nothing is held back.
 *
 * Guests are not asked anything (Brian, 2026-11-29: "remove the welcome to the barn thing ... make it so that u only
 * have to give ur info if u want to make an account. make guest the auto so it just pops u into the site"). A new
 * visitor is a guest at once; Log in opens the form for an account. This also removed the guests' age check before
 * chat: Brian chose that knowingly (asked the same day, "Remove it completely").
 *
 * An account's answers are kept on the server, so an account is asked once whatever device it signs in on; a copy is
 * kept in this browser (`sap:age-check`).
 */
export interface AgeCheck {
  country: string;
  age: number;
  /** A parent pressed the agree button. */
  parent: boolean;
  at: number;
}

export const AGE_CHECK_KEY = 'sap:age-check';

export function loadAgeCheck(): AgeCheck | null {
  const raw = load<Partial<AgeCheck> | null>(AGE_CHECK_KEY, null);
  if (!raw || typeof raw.country !== 'string' || typeof raw.age !== 'number' || typeof raw.parent !== 'boolean') return null;
  return { country: raw.country, age: raw.age, parent: raw.parent, at: typeof raw.at === 'number' ? raw.at : 0 };
}

export function saveAgeCheck(check: AgeCheck): void {
  save(AGE_CHECK_KEY, check);
}

/**
 * Which part of the form to show, or null when the player is in.
 *  choose:   pick email or Google (only from Log in: guests are never stopped)
 *  profile:  signed in for the first time: username, country, age
 *  age:      an account made before this form (no age yet, or waiting on a parent's email): country and age
 *  refused:  a parent said no to this account by email
 *  wait:     still finding out whether the saved sign-in is good
 */
export type GateStep = 'choose' | 'profile' | 'age' | 'refused' | 'wait';

export function gateStep(status: AuthStatus, profile: Profile | null): GateStep | null {
  switch (status) {
    case 'loading': return 'wait';
    case 'needsProfile': return 'profile';
    case 'ready':
      if (!profile) return 'wait';
      if (profile.consentStatus === 'refused' || profile.consentStatus === 'withdrawn') return 'refused';
      if ((profile.consentStatus === 'not_required' || profile.consentStatus === 'granted') && profile.country) return null;
      return 'age';
    // Signed out, accounts switched off, or the server could not be reached: a guest, let straight in.
    default: return null;
  }
}
