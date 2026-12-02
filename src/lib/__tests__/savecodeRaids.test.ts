import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { applyImport, SAVE_PREFIX } from '../savecode';

// Wolf Raid, R4: the table's raid choice travels in a save code like its other rules; anything else is dropped.
let data: Map<string, string>;
beforeEach(() => {
  data = new Map();
  (globalThis as { localStorage?: Storage }).localStorage = {
    getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v),
    removeItem: (k: string) => void data.delete(k), clear: () => data.clear(), key: () => null, get length() { return data.size; },
  } as Storage;
});
afterEach(() => { delete (globalThis as { localStorage?: Storage }).localStorage; });

const b64 = (x: string) => btoa(x).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const fnv = (x: string) => { let h = 2166136261; for (let i = 0; i < x.length; i++) h = Math.imul(h ^ x.charCodeAt(i), 16777619) >>> 0; return h.toString(16).padStart(8, '0'); };
const code = (settings: unknown) => { const body = b64(JSON.stringify({ v: 1, at: 'x', data: { 'sap:settings': settings } })); return `${SAVE_PREFIX}${body}.${fnv(body)}`; };

describe('the save code and Wolf raids', () => {
  it('keeps off, rare and normal', () => {
    for (const raids of ['off', 'rare', 'normal']) {
      data.clear();
      applyImport(code({ game: { raids } }));
      expect(JSON.parse(data.get('sap:settings')!)).toEqual({ game: { raids } });
    }
  });
  it('drops anything else', () => {
    applyImport(code({ game: { raids: 'always', twists: true } }));
    expect(JSON.parse(data.get('sap:settings')!)).toEqual({ game: { twists: true } });
  });
});
