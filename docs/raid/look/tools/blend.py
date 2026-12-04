"""Blending two poses, and the easing curves the clips use."""
import math
BONES = ('hips', 'chest', 'neck', 'head', 'jaw', 'earR', 'earL', 'tail1', 'tail2')
def lerp(a, b, u):
    return a + (b - a) * u
EASE = {
    'linear': lambda u: u,
    'in': lambda u: u * u * u,
    'out': lambda u: 1 - (1 - u) ** 3,
    'inOut': lambda u: 4 * u ** 3 if u < 0.5 else 1 - (-2 * u + 2) ** 3 / 2,
    'snap': lambda u: u ** 5,                               # slow start, hits at the end: a bite, a landing
    'back': lambda u: 1 + 2.70158 * (u - 1) ** 3 + 1.70158 * (u - 1) ** 2,   # overshoots by a tenth, then settles
    'hold': lambda u: 0.0 if u < 1 else 1.0,
}
def blend(A, B, u):
    P = {}
    for b in BONES:
        a, c = A.get(b) or {}, B.get(b) or {}
        P[b] = {k: lerp(a.get(k, 0), c.get(k, 0), u) for k in ('yaw', 'pitch', 'roll')}
    a, c = A.get('body', {}), B.get('body', {})
    P['body'] = {k: lerp(a.get(k, 0), c.get(k, 0), u) for k in ('dx', 'dy', 'dz')}
    a, c = A.get('root', {}), B.get('root', {})
    pa, pc = a.get('pos', [0, 0, 0]), c.get('pos', [0, 0, 0])
    P['root'] = {'pos': [lerp(pa[i], pc[i], u) for i in range(3)], 'yaw': lerp(a.get('yaw', 0), c.get('yaw', 0), u)}
    P['feet'] = {}
    for leg in ('frontR', 'frontL', 'hindR', 'hindL'):
        fa, fc = A.get('feet', {}).get(leg, {}), B.get('feet', {}).get(leg, {})
        if 'angles' in fa and 'angles' in fc:
            P['feet'][leg] = {'angles': [lerp(x, y, u) for x, y in zip(fa['angles'], fc['angles'])]}
        elif 'angles' in fa or 'angles' in fc:
            P['feet'][leg] = dict(fa if u < 0.5 else fc)
        else:
            ata, atc = fa.get('at'), fc.get('at')
            d = {'lift': lerp(fa.get('lift', 0), fc.get('lift', 0), u), 'toe': lerp(fa.get('toe', 0), fc.get('toe', 0), u)}
            if ata and atc:
                d['at'] = [lerp(ata[0], atc[0], u), lerp(ata[1], atc[1], u)]
            elif ata or atc:
                d['at'] = ata or atc
            knee = (fa if u < 0.5 else fc).get('knee')
            if knee:
                d['knee'] = knee
            P['feet'][leg] = d
    P['eyes'] = (A if u < 0.5 else B).get('eyes', 'open')
    return P
