/**
 * The wolf raid's new look (docs/raid/look) is on with `?raid=look2` while it is being built (W4 to W6); players keep
 * today's raid until W7 turns it on for everyone.
 */
export const LOOK2 = typeof location !== 'undefined' && new URLSearchParams(location.search).get('raid') === 'look2';

// The new look's styles (raid/look/look.css) hang on this mark, so none of them applies to today's raid.
if (LOOK2 && typeof document !== 'undefined') document.documentElement.dataset.raidLook = '2';
