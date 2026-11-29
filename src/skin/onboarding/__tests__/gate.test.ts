import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Profile } from '../../../auth/authStore';
import { AGE_CHECK_KEY, gateStep, loadAgeCheck, saveAgeCheck } from '../gate';

const profile = (over: Partial<Profile> = {}): Profile => ({ nickname: 'Maya', country: 'US', consentStatus: 'not_required', createdAt: 0, ...over });
const check = (age: number, country = 'US', parent = false) => ({ age, country, parent, at: 1 });

function memoryStorage() {
  const m = new Map<string, string>();
  return { getItem: (k: string) => (m.has(k) ? m.get(k)! : null), setItem: (k: string, v: string) => { m.set(k, String(v)); }, removeItem: (k: string) => { m.delete(k); } };
}

describe('the account form', () => {
  beforeEach(() => vi.stubGlobal('localStorage', memoryStorage()));

  it('lets a new visitor straight in as a guest, asking nothing (Brian, 2026-11-29)', () => {
    expect(gateStep('signedOut', null)).toBeNull();
    expect(gateStep('off', null)).toBeNull();
  });

  it('asks a new account for its username, country and age', () => {
    expect(gateStep('needsProfile', null)).toBe('profile');
  });

  it('lets a set-up account in on any device, whatever this browser says', () => {
    expect(gateStep('ready', profile())).toBeNull();
    expect(gateStep('ready', profile({ consentStatus: 'granted' }))).toBeNull();
  });

  it('asks an older account for the answers it never gave, and stops one a parent refused', () => {
    expect(gateStep('ready', profile({ consentStatus: 'unconfirmed', country: null }))).toBe('age');
    expect(gateStep('ready', profile({ consentStatus: 'pending' }))).toBe('age');
    expect(gateStep('ready', profile({ consentStatus: 'refused' }))).toBe('refused');
    expect(gateStep('ready', profile({ consentStatus: 'withdrawn' }))).toBe('refused');
  });

  it('waits while the saved sign-in is checked', () => {
    expect(gateStep('loading', null)).toBe('wait');
  });

  it('keeps the answers in this browser, and ignores damaged ones', () => {
    saveAgeCheck(check(9, 'GB', true));
    expect(loadAgeCheck()).toEqual(check(9, 'GB', true));
    localStorage.setItem(AGE_CHECK_KEY, '{"age":"nine"}');
    expect(loadAgeCheck()).toBeNull();
  });
});
