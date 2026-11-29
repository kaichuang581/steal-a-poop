import { Pix } from '../kit/surfaces';

/**
 * The pixel pictures the table's moments carry (Brian, 2026-11-29: "the event popups also look really low effort"):
 * drawn on the game's grid, outlined in ink, lit from the top left, as Home's and the pen's icons are.
 */

/** Faster turns: a stopwatch with its hand sweeping and three speed lines behind it. */
const SPEED = [
  '.......OOOO.....',
  '........OO......',
  '.....OOOOOOOO...',
  '....OWWWWWWWWO..',
  'XX.OWWWWOWWWWWO.',
  '...OWWWWOWWWWWO.',
  'XXXOWWWWOWWWWWO.',
  '...OWWWWOOOWWWO.',
  '.XXOWWWWWWWWWWO.',
  '...OWWWWWWWWWWO.',
  '....OWWWWWWWWO..',
  '.....OOOOOOOO...',
];
/** A new rule: a sign on a post with a big "!" painted on it. */
const RULE = [
  '..OOOOOOOOOOOO..',
  '.OWWWWWWWWWWWWO.',
  '.OWWWWWOOWWWWWO.',
  '.OWWWWWOOWWWWWO.',
  '.OWWWWWOOWWWWWO.',
  '.OWWWWWOOWWWWWO.',
  '.OWWWWWWWWWWWWO.',
  '.OWWWWWOOWWWWWO.',
  '.OSSSSSSSSSSSSO.',
  '..OOOOOOOOOOOO..',
  '.......OO.......',
  '.......OO.......',
];
/** The alarm's picture for its kind, in the alarm's colour. */
export function AlarmArt({ tone, px = 4 }: { tone: 'speed' | 'twist'; px?: number }) {
  const face = tone === 'speed' ? 'var(--hm-lantern)' : 'var(--hm-frost)';
  return (
    <Pix px={px} rows={tone === 'speed' ? SPEED : RULE}
      colors={{ O: 'var(--hm-ink)', W: face, S: 'var(--hm-night-3)', X: face }} />
  );
}
