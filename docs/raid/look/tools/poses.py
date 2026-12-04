"""The wolf's poses. Angles in degrees, offsets and paw targets in cells. See 03-how-it-moves.md for the meaning.

'body' moves the whole body against the paws (dx forward, dy up). 'feet' gives each paw's pivot target on the ground in the
wolf's own frame (x forward, z right) with 'lift' above the ground and 'toe' (the paw's tilt, + lifts the toes); or
'angles' [upper, lower, paw] for a leg in the air.
"""
FRONT, HIND = (5, 5), (-10, 4)

def feet(fr=None, fl=None, hr=None, hl=None):
    d = {}
    for name, v, (x, z), s in (('frontR', fr, FRONT, 1), ('frontL', fl, FRONT, -1), ('hindR', hr, HIND, 1), ('hindL', hl, HIND, -1)):
        v = v or {}
        if 'angles' in v:
            d[name] = {'angles': v['angles']}
        else:
            d[name] = {'at': [x + v.get('dx', 0), s * z + v.get('dz', 0)], 'lift': v.get('lift', 0), 'toe': v.get('toe', 0)}
            if 'knee' in v:
                d[name]['knee'] = v['knee']
    return d

POSES = {
 'stand': {
  'body': {'dy': -0.6}, 'neck': {'pitch': 6}, 'head': {'pitch': -5},
  'tail1': {'pitch': 5}, 'tail2': {'pitch': 6}, 'feet': feet(), 'eyes': 'open'},
 'stalk': {
  'body': {'dy': -2.4, 'dx': 0.5}, 'hips': {'pitch': -4}, 'chest': {'pitch': -5}, 'neck': {'pitch': -34}, 'head': {'pitch': 30},
  'earR': {'pitch': 14}, 'earL': {'pitch': 14}, 'tail1': {'pitch': 4}, 'tail2': {'pitch': -14},
  'feet': feet(fr={'dx': 1}, fl={'dx': -2}, hr={'dx': -2}, hl={'dx': 1.5}), 'eyes': 'squint'},
 'howl': {
  'body': {'dy': -2.6, 'dx': -1.0}, 'hips': {'pitch': 6}, 'chest': {'pitch': 5}, 'neck': {'pitch': 34}, 'head': {'pitch': 25},
  'jaw': {'pitch': -16}, 'earR': {'pitch': 38}, 'earL': {'pitch': 38}, 'tail1': {'pitch': -6}, 'tail2': {'pitch': -4},
  'feet': feet(fr={'dx': 1.5, 'dz': 1}, fl={'dx': 1.5, 'dz': -1}, hr={'dx': -1, 'dz': 0.5}, hl={'dx': -1, 'dz': -0.5}), 'eyes': 'closed'},
 'sit': {
  'body': {'dy': -6.0, 'dx': -1.5}, 'hips': {'pitch': 20}, 'chest': {'pitch': 4}, 'neck': {'pitch': -12}, 'head': {'pitch': -12},
  'tail1': {'pitch': -44}, 'tail2': {'pitch': -18},
  'feet': feet(fr={'dx': -2.0}, fl={'dx': -2.0}, hr={'dx': 5.0, 'dz': 1}, hl={'dx': 5.0, 'dz': -1}), 'eyes': 'open'},
 'windup': {
  'body': {'dy': -4.3, 'dx': -3.0}, 'hips': {'pitch': -9}, 'chest': {'pitch': -4}, 'neck': {'pitch': -6}, 'head': {'pitch': 16},
  'earR': {'pitch': -10}, 'earL': {'pitch': -10}, 'tail1': {'pitch': -40}, 'tail2': {'pitch': -14},
  'feet': feet(fr={'dx': 2.5, 'dz': 1}, fl={'dx': 2.5, 'dz': -1}, hr={'dx': 1.0, 'dz': 1}, hl={'dx': 1.0, 'dz': -1}), 'eyes': 'squint'},
 'leap': {
  'root': {'pos': [0, 9, 0]}, 'body': {'dy': 2.0}, 'hips': {'pitch': 8}, 'chest': {'pitch': 6}, 'neck': {'pitch': -10}, 'head': {'pitch': 2},
  'jaw': {'pitch': -30}, 'earR': {'pitch': 34}, 'earL': {'pitch': 34}, 'tail1': {'pitch': -26}, 'tail2': {'pitch': -10},
  'feet': feet(fr={'angles': [62, -30, 22]}, fl={'angles': [50, -38, 22]}, hr={'angles': [-58, 34, -44]}, hl={'angles': [-46, 26, -44]}), 'eyes': 'open'},
 'rearback': {
  'body': {'dy': -2.4, 'dx': -1.5}, 'hips': {'pitch': 4}, 'chest': {'pitch': 6}, 'neck': {'pitch': 26}, 'head': {'pitch': -14},
  'jaw': {'pitch': -44}, 'earR': {'pitch': -8}, 'earL': {'pitch': -8}, 'tail1': {'pitch': -30}, 'tail2': {'pitch': -10},
  'feet': feet(fr={'dx': 1}, fl={'dx': 1}), 'eyes': 'open'},
 'bite': {
  'body': {'dy': -1.2, 'dx': 2.5}, 'neck': {'pitch': 34}, 'head': {'pitch': -50},
  'jaw': {'pitch': -9}, 'earR': {'pitch': 30}, 'earL': {'pitch': 30}, 'tail1': {'pitch': -34}, 'tail2': {'pitch': -10},
  'feet': feet(fr={'dx': 1}, fl={'dx': 1}), 'eyes': 'closed'},
 'tug': {
  'body': {'dy': -2.4, 'dx': -2.5}, 'hips': {'pitch': 3}, 'chest': {'pitch': 5}, 'neck': {'pitch': 16}, 'head': {'pitch': -10, 'roll': 12},
  'jaw': {'pitch': -9}, 'earR': {'pitch': 30}, 'earL': {'pitch': 30}, 'tail1': {'pitch': -22, 'yaw': 14}, 'tail2': {'pitch': -8, 'yaw': 10},
  'feet': feet(fr={'dx': 1.5}, fl={'dx': 1.5}, hr={'dx': -1}, hl={'dx': -1}), 'eyes': 'closed'},
 'proud': {
  'body': {'dy': -1.0}, 'chest': {'pitch': 3}, 'neck': {'pitch': 16}, 'head': {'pitch': 2},
  'jaw': {'pitch': -10}, 'tail1': {'pitch': -58}, 'tail2': {'pitch': -22}, 'feet': feet(), 'eyes': 'closed'},
 'carry': {
  'body': {'dy': -2.8}, 'chest': {'pitch': 2}, 'neck': {'pitch': 14}, 'head': {'pitch': -4},
  'jaw': {'pitch': -10}, 'tail1': {'pitch': -52}, 'tail2': {'pitch': -18}, 'feet': feet(), 'eyes': 'squint'},
 'slink': {
  'body': {'dy': -2.0}, 'hips': {'pitch': 3}, 'chest': {'pitch': -4}, 'neck': {'pitch': -40}, 'head': {'pitch': 12},
  'earR': {'pitch': 44, 'roll': 24}, 'earL': {'pitch': 44, 'roll': -24}, 'tail1': {'pitch': 30}, 'tail2': {'pitch': 80},
  'feet': feet(fr={'dx': -1.5}, fl={'dx': 1.5}, hr={'dx': 1.5}, hl={'dx': -1.5}), 'eyes': 'squint'},
 'look_left': {
  'body': {'dy': -6.0, 'dx': -1.5}, 'hips': {'pitch': 20}, 'chest': {'pitch': 4}, 'neck': {'pitch': -12, 'yaw': 34}, 'head': {'pitch': -12, 'yaw': 30, 'roll': -8},
  'earR': {'pitch': -8}, 'earL': {'pitch': -8}, 'tail1': {'pitch': -44, 'yaw': -16}, 'tail2': {'pitch': -18, 'yaw': -12},
  'feet': feet(fr={'dx': -2.0}, fl={'dx': -2.0}, hr={'dx': 5.0, 'dz': 1}, hl={'dx': 5.0, 'dz': -1}), 'eyes': 'squint'},
}
