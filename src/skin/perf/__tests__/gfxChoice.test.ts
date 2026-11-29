import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  applyPendingTier, chooseGfx, getGfxChoice, getTier, GFX_KEY, GFX_PICK, pinnedTier, readRemembered, proposeTier,
  resetTierForTests, resetTierRulesForTests, subscribeTier,
} from '../tier';

const store = new Map<string, string>();
beforeEach(() => {
  store.clear();
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
    removeItem: (k: string) => void store.delete(k),
  });
});
afterEach(() => { resetTierForTests(); resetTierRulesForTests(); vi.unstubAllGlobals(); });

describe('the Graphics choice in Settings', () => {
  it('a chosen tier applies at once, is kept on the device and tells listeners', () => {
    let told = 0;
    const off = subscribeTier(() => told++);
    chooseGfx('high');
    off();
    expect(getTier()).toBe('high');
    expect(getGfxChoice()).toBe('high');
    expect(store.get(GFX_KEY)).toBe(`${GFX_PICK}high`);
    expect(readRemembered(store.get(GFX_KEY) ?? null)).toBeNull();
    expect(told).toBe(1);
  });

  it('a chosen tier holds: the frames cannot move it', () => {
    chooseGfx('high');
    expect(pinnedTier()).toBe('high');
    proposeTier('low');
    expect(applyPendingTier()).toBe(false);
    expect(getTier()).toBe('high');
  });

  it('Low can be chosen, and Medium after it in the same visit', () => {
    chooseGfx('low');
    expect(getTier()).toBe('low');
    chooseGfx('medium');
    expect(getTier()).toBe('medium');
  });

  it('a session that starts on a remembered Low and climbs to Medium replaces the memory', () => {
    resetTierForTests('low');
    proposeTier('medium');
    expect(applyPendingTier()).toBe(true);
    expect(getTier()).toBe('medium');
    expect(readRemembered(store.get(GFX_KEY) ?? null)).toBe('medium');
  });

  it('Auto forgets the choice and a remembered Low, and starts on Medium with the frames judging', () => {
    store.set(GFX_KEY, `low@${Date.now()}`);
    chooseGfx('low');
    chooseGfx('auto');
    expect(getTier()).toBe('medium');
    expect(pinnedTier()).toBeNull();
    expect(store.has(GFX_KEY)).toBe(false);
    proposeTier('high');
    expect(applyPendingTier()).toBe(true);
    expect(getTier()).toBe('high');
  });
});
