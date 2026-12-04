import { STEAL_MS, WARNING_MS } from '../../../engine/raid/raidConfig';

/**
 * How much the pack's clips are slowed to the game's own lengths (docs/raid/look/04): the warning's 1,600 ms clip to
 * WARNING_MS, the fleece's 1,500 ms clip to STEAL_MS. Kept apart from stage.ts so the table can read them without
 * loading the wolf.
 */
export const WARN_K = WARNING_MS / 1600;
export const FLEECE_K = STEAL_MS / 1500;
