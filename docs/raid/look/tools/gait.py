"""The wolf's walks. A walk is a base pose plus four paws that take turns: planted while the body passes over them, then swung forward."""
import math, copy
from poses import POSES, FRONT, HIND
from blend import EASE

GAITS = {
    # stride and lift in cells, period in seconds, duty = share of the period a paw is on the ground
    'prowl': {'base': 'stalk', 'stride': 10.0, 'period': 0.90, 'duty': 0.72, 'lift': 2.2, 'bob': 0.35, 'sway': 3.0, 'tail': 8.0,
              'offsets': {'hindL': 0.00, 'frontL': 0.75, 'hindR': 0.50, 'frontR': 0.25}},
    'trot':  {'base': 'carry', 'stride': 11.0, 'period': 0.46, 'duty': 0.50, 'lift': 3.0, 'bob': 0.70, 'sway': 2.0, 'tail': 14.0,
              'offsets': {'hindL': 0.50, 'frontL': 0.00, 'hindR': 0.00, 'frontR': 0.50}},
    'slink': {'base': 'slink', 'stride': 9.0, 'period': 0.50, 'duty': 0.55, 'lift': 1.6, 'bob': 0.30, 'sway': 2.0, 'tail': 0.0,
              'offsets': {'hindL': 0.50, 'frontL': 0.00, 'hindR': 0.00, 'frontR': 0.50}},
}
def speed(name):
    g = GAITS[name]
    return g['stride'] / (g['duty'] * g['period'])     # cells a second: the paws do not slide at exactly this speed

def gait_pose(name, phase):
    g = GAITS[name]
    pose = copy.deepcopy(POSES[g['base']])
    S, duty = g['stride'], g['duty']
    feet = {}
    for leg, (x0, z0), side in (('frontR', FRONT, 1), ('frontL', FRONT, -1), ('hindR', HIND, 1), ('hindL', HIND, -1)):
        p = (phase + g['offsets'][leg]) % 1.0
        if p < duty:
            dx, lift, toe = S / 2 - S * (p / duty), 0.0, 0.0
        else:
            u = (p - duty) / (1 - duty)
            dx = -S / 2 + S * EASE['inOut'](u)
            lift = g['lift'] * math.sin(math.pi * u)
            toe = -14 * math.sin(2 * math.pi * u) * min(1.0, lift / 1.2)   # no tilt until the paw is clear of the floor
        feet[leg] = {'at': [x0 + dx, side * z0], 'lift': lift, 'toe': toe}
    pose['feet'] = feet
    two = 2 * math.pi * phase
    body = pose.setdefault('body', {})
    body['dy'] = body.get('dy', 0) + g['bob'] * math.cos(2 * two)
    for bone, sign in (('hips', 1), ('chest', -1)):
        b = pose.setdefault(bone, {})
        b['yaw'] = b.get('yaw', 0) + sign * g['sway'] * math.sin(two)
    c = pose.setdefault('chest', {})
    c['pitch'] = c.get('pitch', 0) + 1.5 * math.sin(2 * two)
    for bone, lag in (('tail1', 0.0), ('tail2', 0.25)):
        b = pose.setdefault(bone, {})
        b['yaw'] = b.get('yaw', 0) + g['tail'] * math.sin(2 * math.pi * (phase - lag))
    return pose
