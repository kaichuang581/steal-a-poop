import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// Wolf Raid, R4 (plan section 5 and check 5): every line the raid puts on screen has French, and no English line says
// "shear". French is the page-level swap of exact lines and patterns (src/skin/i18n/translate.ts).
const root = new URL('../../../../', import.meta.url);
const read = (p: string) => readFileSync(new URL(p, root), 'utf8');
const exact = JSON.parse(read('public/i18n-fr.json')) as Record<string, string>;
const patterns = (JSON.parse(read('public/i18n-fr-patterns.json')) as [string, string][]).map(([p]) => new RegExp(p));
const french = (line: string) => line in exact || patterns.some((re) => re.test(line));

/** The raid's lines as they come up, values filled in. */
const LINES = [
  'Wolf raids', 'Raids', 'Off', 'Rare', 'Normal', 'No wolf', 'A wolf may come: 1 chance in 4 each round', 'A wolf may come: 1 chance in 2 each round',
  'A wolf is near!', 'Wolf raid', 'A wolf is at the doors!', 'Chain words. The longest chain fleeces a rival', 'Raid letter',
  'A wolf is at the doors. Get ready to chain words', 'get ready…', 'type ahead…', 'starts with', 'Chain 0', 'Chain 12', 'Your chain',
  'the longest chain wins', 'You won the raid!', 'Maple won the raid!', 'A chain of 4', 'Maple is choosing…',
  'Choose a sheep to fleece', 'Last wool', 'Fleeced you', '1  Maple (3 wool)', 'Maple: protected (last wool)',
  'Maple fleeced Juniper!', '1 wool to the wolf', '2 wool to the wolf', 'The wolf leaves hungry',
  'Every sheep is on its last wool: the wolf leaves with nothing', 'wants revenge', 'Raids won', 'Times fleeced', 'Already in your chain.',
];

describe('the raid in French', () => {
  it('has a French line for every line it shows', () => {
    expect(LINES.filter((l) => !french(l))).toEqual([]);
  });
  it('never says "shear" in English', () => {
    const files = ['src/skin/raid/RaidBoard.tsx', 'src/skin/components/InputStrip.tsx', 'src/engine/reducer.ts', 'src/skin/screens/PaintedGame.tsx', 'src/skin/screens/PaintedHome.tsx'];
    for (const f of files) expect(read(f).match(/\bshear\w*/gi)?.filter((w) => !/^sheared$/i.test(w)) ?? []).toEqual([]);
    expect(LINES.some((l) => /shear/i.test(l))).toBe(false);
  });
});
