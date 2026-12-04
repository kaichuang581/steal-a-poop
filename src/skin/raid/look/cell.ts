import { SHEEP_SCALE } from '../../scene/layout';
import { CHAR, SHEEP_DRAW } from '../../voxel/sheep';

/**
 * One cell of the new wolf in the barn's metres: the sheep's own cell as the table draws it (CHAR x SHEEP_DRAW x
 * SHEEP_SCALE, 0.0765 m), so the wolf is never scaled against the sheep (docs/raid/look/02, section 2).
 */
export const CELL_M = CHAR * SHEEP_DRAW * SHEEP_SCALE;
