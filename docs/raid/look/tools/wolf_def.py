"""The wolf, as data: parts (bones), boxes in whole cells, pivots. Run to write data/wolf.json.

Axes, in cells: x forward (the nose is at +x), y up (the ground is y = 0), z to the wolf's right (a right-handed frame).
A box is [x0, y0, z0, x1, y1, z1]: it fills from the first corner up to, not including, the second.
Within one part, a later box paints over an earlier one. Colour "none" empties the cells.
"""
import json, os, sys
from colour import LADDER, ladder, lch2hex, hex2lch

WOLF_GREY_STEP0 = lch2hex(0.53, 0.016, 60)
PALETTE = dict(LADDER)
PALETTE['wolfGrey'] = ladder(WOLF_GREY_STEP0)
GLOWS = {'wolfEye': '#EFBA64'}

def col(c):
    if c.startswith('glow:'):
        return GLOWS[c[5:]]
    m, s = c.split(':')
    return PALETTE[m][int(s) + 2]

# ---- bones: name -> (parent, pivot in cells) --------------------------------------------------
BONES = [
    ('root',      None,       (0, 0, 0)),
    ('hips',      'root',     (-9, 16, 0)),
    ('chest',     'hips',     (-2, 16, 0)),
    ('neck',      'chest',    (7, 18, 0)),
    ('head',      'neck',     (12, 21, 0)),
    ('jaw',       'head',     (20, 18, 0)),
    ('earR',      'head',     (14, 26, 4.5)),
    ('earL',      'head',     (14, 26, -4.5)),
    ('tail1',     'hips',     (-12, 17, 0)),
    ('tail2',     'tail1',    (-17, 15, 0)),
    ('frontUpR',  'chest',    (5, 14, 5)),
    ('frontLowR', 'frontUpR', (5, 8, 5)),
    ('frontPawR', 'frontLowR', (5, 2, 5)),
    ('frontUpL',  'chest',    (5, 14, -5)),
    ('frontLowL', 'frontUpL', (5, 8, -5)),
    ('frontPawL', 'frontLowL', (5, 2, -5)),
    ('hindUpR',   'hips',     (-9.5, 14, 4)),
    ('hindLowR',  'hindUpR',  (-10, 8, 4)),
    ('hindPawR',  'hindLowR', (-10, 2, 4)),
    ('hindUpL',   'hips',     (-9.5, 14, -4)),
    ('hindLowL',  'hindUpL',  (-10, 8, -4)),
    ('hindPawL',  'hindLowL', (-10, 2, -4)),
]
# parts that are drawn with a bone but switched on and off (eyes and lids, mouth insides)
ATTACH = {'eyesTop': 'head', 'eyesBottom': 'head', 'lidsTop': 'head', 'lidsBottom': 'head', 'mouthInside': 'jaw'}

B = []  # (part, name, colour, box)
def box(part, name, c, x0, y0, z0, x1, y1, z1):
    assert x1 > x0 and y1 > y0 and z1 > z0, name
    B.append((part, name, c, [x0, y0, z0, x1, y1, z1]))
def both(part_r, part_l, name, c, x0, y0, z0, x1, y1, z1):
    """z0..z1 given for the right side (positive z); mirrored for the left. Call with (right part, left part)."""
    box(part_r, name, c, x0, y0, z0, x1, y1, z1)
    box(part_l, name, c, x0, y0, -z1, x1, y1, -z0)
def pair(part, name, c, x0, y0, z0, x1, y1, z1):
    both(part, part, name, c, x0, y0, z0, x1, y1, z1)

COAT, COAT_UP, COAT_LOW = 'wolfGrey:0', 'wolfGrey:1', 'wolfGrey:2'
SADDLE, MANE = 'iron:1', 'iron:0'
PALE, MASK = 'stone:2', 'trimWhite:-2'

# ---- hips (with the waist) ---------------------------------------------------------------------
box('hips', 'hips underside',  COAT_UP, -12, 10, -4, -6, 12, 4)
box('hips', 'hips',            COAT,    -12, 12, -5, -6, 18, 5)
box('hips', 'hips, top',       COAT,    -12, 18, -4, -6, 19, 4)
box('hips', 'saddle, hips',    SADDLE,  -12, 18, -2, -6, 20, 2)
box('hips', 'rump',            COAT,    -13, 13, -4, -12, 19, 4)
box('hips', 'saddle, rump',    SADDLE,  -13, 18, -2, -12, 19, 2)
box('hips', 'belly',           PALE,    -6, 11, -3, -1, 13, 3)
box('hips', 'waist',           COAT,    -6, 13, -4, -1, 18, 4)
box('hips', 'waist, top',      COAT,    -6, 18, -3, -1, 19, 3)
box('hips', 'saddle, waist',   SADDLE,  -6, 18, -2, -1, 20, 2)
# ---- chest -------------------------------------------------------------------------------------
box('chest', 'chest',          COAT,    -1, 11, -6, 8, 19, 6)
box('chest', 'chest, top',     COAT,    -1, 19, -5, 8, 20, 5)
box('chest', 'brisket',        PALE,    0, 8, -5, 8, 11, 5)
box('chest', 'saddle, chest',  SADDLE,  -1, 19, -3, 8, 21, 3)
box('chest', 'withers',        MANE,    1, 21, -3, 8, 23, 3)
box('chest', 'bib, lower',     MASK,    8, 9, -4, 10, 13, 4)
box('chest', 'spine plug',     COAT,    -4, 14, -3, -1, 17, 3)
# ---- neck --------------------------------------------------------------------------------------
box('neck', 'neck, lower',     COAT,    7, 14, -4, 11, 22, 4)
box('neck', 'neck, upper',     COAT,    9, 17, -4, 13, 25, 4)
box('neck', 'ruff',            COAT_UP, 7, 13, -5, 9, 19, 5)
box('neck', 'bib, upper',      MASK,    10, 13, -3, 12, 20, 3)
box('neck', 'mane, lower',     MANE,    6, 22, -3, 10, 24, 3)
box('neck', 'mane, upper',     MANE,    9, 25, -3, 11, 26, 3)
box('neck', 'throat',          MASK,    11, 14, -4, 13, 17, 4)
# ---- head --------------------------------------------------------------------------------------
box('head', 'cheeks',          MASK,    11, 17, -6, 20, 21, 6)
box('head', 'skull',           COAT,    11, 21, -6, 20, 26, 6)
box('head', 'crown stripe',    MANE,    11, 25, -2, 18, 26, 2)
box('head', 'brow',            SADDLE,  18, 24, -6, 20, 26, 6)
box('head', 'brow, centre',    SADDLE,  19, 23, -2, 20, 24, 2)
box('head', 'muzzle bridge',   COAT_UP, 20, 21, -3, 26, 23, 3)
box('head', 'lips',            MASK,    20, 18, -3, 26, 21, 3)
box('head', 'mouth roof',      'ink:0', 20, 18, -2, 25, 19, 2)
box('head', 'nose',            'ink:0', 26, 21, -2, 27, 23, 2)
pair('head', 'cheek tuft',         MASK, 11, 16, 6, 15, 21, 8)
pair('head', 'cheek tuft, point',  MASK, 11, 14, 6, 13, 16, 7)
pair('head', 'fang',               'trimWhite:2', 23, 17, 2, 24, 18, 3)
pair('head', 'eye socket',         'none', 19, 22, 4, 20, 24, 6)
pair('eyesTop', 'eye, upper half',    'glow:wolfEye', 19, 23, 4, 20, 24, 6)
pair('eyesBottom', 'eye, lower half', 'glow:wolfEye', 19, 22, 4, 20, 23, 6)
pair('lidsTop', 'lid, upper half',    SADDLE,         19, 23, 4, 20, 24, 6)
pair('lidsBottom', 'lid, lower half', 'wolfGrey:-1',  19, 22, 4, 20, 23, 6)
# ---- ears --------------------------------------------------------------------------------------
both('earR', 'earL', 'ear, base',   MANE,      13, 26, 2, 15, 28, 6)
both('earR', 'earL', 'ear, middle', MANE,      13, 28, 3, 15, 29, 6)
both('earR', 'earL', 'ear, upper',  MANE,      13, 29, 4, 15, 30, 6)
both('earR', 'earL', 'ear, tip',    'iron:-1', 13, 30, 5, 14, 31, 6)
both('earR', 'earL', 'ear, inside', 'pink:-2', 14, 26, 3, 15, 28, 5)
both('earR', 'earL', 'ear, inside, top', 'pink:-2', 14, 28, 4, 15, 29, 5)
# ---- jaw ---------------------------------------------------------------------------------------
box('jaw', 'jaw',              MASK,    19, 16, -2, 25, 18, 2)
box('mouthInside', 'tongue',   'pink:-1', 20, 18, -1, 24, 19, 1)
pair('mouthInside', 'lower tooth', 'trimWhite:2', 23, 18, 1, 24, 19, 2)
# ---- tail --------------------------------------------------------------------------------------
box('tail1', 'tail, root',     COAT,    -18, 13, -2, -12, 18, 2)
box('tail1', 'saddle, tail',   SADDLE,  -18, 17, -2, -13, 18, 2)
box('tail2', 'tail, brush',    COAT_UP, -23, 9, -3, -17, 16, 3)
box('tail2', 'tail, brush end', COAT_UP, -27, 6, -3, -22, 12, 3)
box('tail2', 'tail, tip',      MANE,    -29, 5, -2, -26, 9, 2)
# ---- front legs --------------------------------------------------------------------------------
both('frontUpR', 'frontUpL', 'shoulder',      COAT_UP,  1, 9, 3, 7, 15, 7)
both('frontUpR', 'frontUpL', 'elbow cuff',    COAT_LOW, 3, 7, 3, 7, 9, 7)
both('frontLowR', 'frontLowL', 'foreleg',     COAT_LOW, 3, 1, 3, 7, 9, 7)
both('frontPawR', 'frontPawL', 'front paw',   PALE,     2, 0, 2, 9, 2, 8)
both('frontPawR', 'frontPawL', 'toe, inner',  'ink:0',  9, 0, 2, 10, 1, 3)
both('frontPawR', 'frontPawL', 'toe, middle', 'ink:0',  9, 0, 4, 10, 1, 6)
both('frontPawR', 'frontPawL', 'toe, outer',  'ink:0',  9, 0, 7, 10, 1, 8)
# ---- hind legs ---------------------------------------------------------------------------------
both('hindUpR', 'hindUpL', 'haunch',          COAT_UP,  -11, 8, 2, -5, 16, 6)
both('hindUpR', 'hindUpL', 'hock cuff',       COAT_LOW, -12, 6, 2, -8, 8, 6)
both('hindLowR', 'hindLowL', 'shank',         COAT_LOW, -12, 1, 2, -8, 8, 6)
both('hindUpR', 'hindUpL', 'hock',             COAT_LOW, -13, 6, 2, -12, 8, 6)
both('hindPawR', 'hindPawL', 'hind paw',      PALE,     -13, 0, 1, -6, 2, 7)
both('hindPawR', 'hindPawL', 'toe, inner',    'ink:0',  -6, 0, 1, -5, 1, 2)
both('hindPawR', 'hindPawL', 'toe, middle',   'ink:0',  -6, 0, 3, -5, 1, 5)
both('hindPawR', 'hindPawL', 'toe, outer',    'ink:0',  -6, 0, 6, -5, 1, 7)

def build():
    parts = {}
    for part, name, c, b in B:
        parts.setdefault(part, []).append({'n': name, 'c': c, 'b': b})
    return parts

def write(path):
    parts = build()
    bones = [{'name': n, 'parent': p, 'pivot_cells': list(piv)} for n, p, piv in BONES]
    out = {
        'id': 'wolf', 'cell': 'the sheep model\'s own cell size (0.05 m in the pictures)',
        'axes': 'x forward (nose at +x), y up (ground at 0), z to the wolf\'s right (right-handed); whole cells',
        'box_rule': '[x0,y0,z0,x1,y1,z1] fills from the first corner up to, not including, the second. Within a part, later boxes paint over earlier ones; colour "none" empties the cells.',
        'bones': bones,
        'attached': ATTACH,
        'parts': parts,
        'box_count': len(B),
        'materials': sorted({c.split(':')[0] for _, _, c, _ in B if not c.startswith('glow') and c != 'none'}),
        'glows': {'wolfEye': {'colour': GLOWS['wolfEye'], 'radius_m': 0.10, 'strength': 0.35}},
        'new_ladder_row': {'wolfGrey': PALETTE['wolfGrey'], 'made_from_step_0': WOLF_GREY_STEP0},
    }
    with open(path, 'w') as f:
        json.dump(out, f, indent=1)
    return out

if __name__ == '__main__':
    o = write(os.path.join(os.path.dirname(__file__), '..', 'data', 'wolf.json'))
    print('boxes', o['box_count'], 'materials', o['materials'], 'wolfGrey', PALETTE['wolfGrey'])
    print('L of wolfGrey', ['%.3f' % hex2lch(h)[0] for h in PALETTE['wolfGrey']])
