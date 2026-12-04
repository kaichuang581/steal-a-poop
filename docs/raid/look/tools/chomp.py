"""The chomp, staged: the wolf, the sheep, the wool puff and the tufts at any time of the fleece. Picture tool."""
import math, copy
import numpy as np
import wolf_def, sheep_standin
from vox import Model, Camera, Light, render, mat, rot, about
from rig import solve, visible_parts, point, BITE_POINT
from poses import POSES
from blend import blend, EASE

import os
WOLF = Model(wolf_def.write(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'data', 'wolf.json')), wolf_def.col)
SHEEP = Model(sheep_standin.sheep(), sheep_standin.col)
def cube_model(colour, size):
    sx, sy, sz = size
    return Model({'bones': [{'name': 'root', 'parent': None, 'pivot_cells': [0, 0, 0]}, {'name': 'body', 'parent': 'root', 'pivot_cells': [0, 0, 0]}],
                  'parts': {'body': [{'n': 'c', 'c': colour, 'b': [0, 0, 0, sx, sy, sz]}]}}, sheep_standin.col)
PUFF = cube_model('wool:2', (4, 2, 6))
TUFT = cube_model('wool:2', (1, 1, 1))
TUFT2 = cube_model('wool:1', (2, 2, 2))

# The fleece frame: the victim's seat is the origin, +x points outward from the ring's centre through the seat.
P = np.array([-5.0, 15.6, 0.0])           # the middle of the wool puff, on the top of the sheep's rump, once it has turned to run
YAW = 0.0                                 # the wolf comes from the centre, heading outward
MARK = np.array([-72.0, 0.0, 0.0])        # where the wolf sat (picture only; in the game it is the wolf's mark)

def stance(pose_name='bite'):
    W, _ = solve(WOLF, POSES[pose_name])
    b = point(WOLF, W, 'head', BITE_POINT)
    s = P - rot(YAW, 0, 0) @ b
    assert abs(s[1]) < 0.6, ('the bite pose does not land on the puff', s)
    s[1] = 0.0
    return s
STANCE = stance()

# keys of the wolf's body during the fleece: (ms, pose, ease into this key)
KEYS = [(0, 'sit', 'linear'), (140, 'windup', 'out'), (300, 'windup', 'linear'), (380, 'leap', 'out'), (590, 'leap', 'linear'),
        (640, 'landing', 'in'), (700, 'rearback', 'out'), (760, 'rearback', 'linear'), (820, 'bite', 'snap'), (900, 'bite', 'linear'),
        (1010, 'tug', 'out'), (1150, 'tug', 'linear'), (1280, 'proud', 'back'), (1500, 'proud', 'linear')]
# the landing: the pose rearback, sunk a further 1.4 cells with the jaws part open: the body gives as the paws take its weight
POSES['landing'] = copy.deepcopy(POSES['rearback'])
POSES['landing']['body'] = {'dy': POSES['rearback']['body']['dy'] - 1.4, 'dx': POSES['rearback']['body']['dx']}
POSES['landing']['jaw'] = {'pitch': -30}
LEAP_T0, LEAP_T1, LEAP_HEIGHT = 300, 640, 11.0

_LEGS = {}
def leg_angles(pose_name, leg):
    """The three angles of one leg in a pose: as given if it is in the air, as solved if it is planted."""
    f = POSES[pose_name].get('feet', {}).get(leg, {})
    if 'angles' in f:
        return list(f['angles'])
    if pose_name not in _LEGS:
        _LEGS[pose_name] = solve(WOLF, POSES[pose_name])[1]
    r = _LEGS[pose_name][leg]
    return [r['upper'], r['lower'], r['paw']]

def wolf_at(t):
    pose = copy.deepcopy(POSES[KEYS[-1][1]] if t > KEYS[-1][0] else POSES[KEYS[0][1]])
    for a, b in zip(KEYS, KEYS[1:]):
        if a[0] <= t <= b[0]:
            u = EASE[b[2]]((t - a[0]) / max(1, b[0] - a[0]))
            pose = blend(POSES[a[1]], POSES[b[1]], u)
            # a leg that leaves the floor, or comes back to it: mix its three angles, do not move its target
            for leg in ('frontR', 'frontL', 'hindR', 'hindL'):
                fa, fb = POSES[a[1]]['feet'][leg], POSES[b[1]]['feet'][leg]
                if ('angles' in fa) != ('angles' in fb) and 0 < u < 1:
                    A, B = leg_angles(a[1], leg), leg_angles(b[1], leg)
                    pose['feet'][leg] = {'angles': [A[i] + (B[i] - A[i]) * u for i in range(3)]}
            break
    if t < LEAP_T0:
        pos = MARK.copy()
        if t >= 140:   # the rear wiggles: two swings
            pose.setdefault('hips', {})['yaw'] = 7 * math.sin(2 * math.pi * 12.5 * (t - 140) / 1000)
    elif t < LEAP_T1:
        u = (t - LEAP_T0) / (LEAP_T1 - LEAP_T0)
        pos = MARK + (STANCE - MARK) * u
        pos[1] = LEAP_HEIGHT * 4 * u * (1 - u)
        h = pose.setdefault('hips', {})
        h['pitch'] = h.get('pitch', 0) + 10 * (1 - 2 * u)       # nose up while it rises, down as it comes in
    else:
        pos = STANCE.copy()
    if 900 <= t <= 1150:   # the shake while it tugs: three half swings
        pose.setdefault('head', {})['roll'] = 12 * math.sin(math.pi * 3 * (t - 900) / 250)
    if t >= 1150:          # two chews, and the tail wags
        for c in (1220, 1340):
            if c <= t < c + 120:
                pose.setdefault('jaw', {})['pitch'] = -10 - 8 * math.sin(math.pi * (t - c) / 120)
        pose.setdefault('tail1', {})['yaw'] = 20 * math.sin(2 * math.pi * 5 * (t - 1150) / 1000)
    pose['root'] = {'pos': [pos[0], pos[1], pos[2]], 'yaw': YAW}
    return pose

def sheep_at(t):
    """The sheep's 4x4 in the fleece frame. It never loses its coat: only its whole body moves."""
    sx = sy = sz = 1.0
    dx = lift = 0.0
    yaw = 180.0
    pitch = 0.0
    if t < 140:
        lift = 2.0 * math.sin(math.pi * min(1, t / 120))                      # a start
    elif t < 300:
        u = (t - 140) / 160
        yaw = 180 * (1 - EASE['back'](u))
        lift = 2.0 * math.sin(math.pi * u)                                     # it hops round to run
    elif t < 640:
        yaw = 0
        u = (t - 300) / 340
        lift = 1.2 * abs(math.sin(math.pi * 3 * u))                            # three small hops on the spot
    else:
        yaw = 0
    if 820 <= t < 900:                       # the bite lands: squash
        u = min(1, (t - 820) / 60)
        sy, sx, sz = 1 - 0.14 * u, 1 + 0.07 * u, 1 + 0.07 * u
    elif 900 <= t < 1150:                    # tugged: stretched, dragged back, rear lifted, feet scrabbling
        u = EASE['out'](min(1, (t - 900) / 110))
        sy, sx, sz = 0.86 + 0.20 * u, 1.07 - 0.11 * u, 1.07 - 0.11 * u
        dx = -3.0 * u + 0.4 * (1 if int((t - 900) / 25) % 2 == 0 else -1)
        pitch = -10 * u
    elif 1150 <= t < 1250:                   # let go: springs forward and bounces
        u = (t - 1150) / 100
        k = math.cos(math.pi * u)
        sy, sx, sz = 1 + 0.07 * k, 1 - 0.035 * k, 1 - 0.035 * k
        dx = -3.0 + 5.0 * EASE['out'](u)
        pitch = -10 * (1 - u)
    elif 1250 <= t < 1450:                   # turns back round to its place, cross
        u = (t - 1250) / 200
        yaw = 180 * EASE['back'](u)
        dx = 2.0 * (1 - u)
        lift = 2.0 * math.sin(math.pi * u)
    elif t >= 1450:
        yaw = 180
        lift = 1.2 * math.sin(math.pi * min(1, (t - 1450) / 50)) if t < 1500 else 0
    S = np.diag([sx, sy, sz, 1.0])
    tip = mat(t=(3, 0, 0)) @ mat(rot(0, pitch, 0)) @ mat(t=(-3, 0, 0))
    return mat(t=(dx, lift, 0)) @ mat(rot(yaw, 0, 0)) @ tip @ S

TUFT_DIRS = [(-1.0, 1.6, 0.2), (-0.4, 2.0, -0.9), (0.5, 1.9, 0.8), (1.1, 1.5, -0.3), (-0.9, 1.2, -1.0), (0.2, 2.3, 0.1), (0.9, 1.1, 1.1),
             (-1.3, 0.9, 0.6), (0.0, 1.4, -1.3), (1.4, 0.8, 0.4), (-0.6, 1.8, 1.0), (0.6, 1.3, -1.0), (-0.2, 1.0, 1.4), (1.0, 2.0, -0.6)]
def extras_at(t, wolf_W):
    """The puff, the strand and the tufts: list of (model, 4x4)."""
    out = []
    mouth = point(WOLF, wolf_W, 'head', BITE_POINT)
    S = sheep_at(t)
    anchor = (S @ np.array([P[0], 14.5, P[2], 1.0]))[:3]
    in_mouth = wolf_W['head'] @ mat(t=(22.5, 17.2, -3)) @ np.diag([1, 0.8, 1, 1.0])
    if 640 <= t < 820:                       # the fleece stands up in fright: a puff grows on the rump
        u = EASE['back'](min(1, (t - 640) / 100))
        out.append((PUFF, S @ mat(t=(P[0] - 2, 14, -3)) @ np.diag([1, max(0.05, u), 1, 1.0])))
    elif 820 <= t < 900:
        out.append((PUFF, S @ mat(t=(P[0] - 2, 14, -3)) @ np.diag([1, 0.6, 1, 1.0])))
    elif 900 <= t < 1150:                    # the strand: five cubes from the rump to the mouth
        for i in range(5):
            p = anchor + (mouth - anchor) * (i / 4)
            out.append((TUFT, mat(t=(p[0] - 0.5, p[1] - 0.5, p[2] - 0.5))))
        out.append((PUFF, in_mouth))
    if 820 <= t < 1020:                      # four wool cubes jump from under the jaws as they shut
        dt = (t - 820) / 1000
        for i, d in enumerate(((0.4, 1.6, 1.2), (-0.3, 1.9, -1.1), (0.9, 1.3, -0.8), (-0.8, 1.5, 0.9))):
            p = np.array([P[0], 16.0, P[2]]) + np.array(d) * 18.0 * dt + np.array([0, -90.0, 0]) * dt * dt / 2
            out.append((TUFT, mat(t=(p[0], p[1], p[2]))))
    if t >= 1150:                            # carried in the mouth; fourteen tufts fly from where the strand broke
        out.append((PUFF, in_mouth))
        dt = (t - 1150) / 1000
        origin = np.array([P[0] - 3.0, 19.0, P[2]])
        for i, d in enumerate(TUFT_DIRS):
            v = np.array(d) * 20.0
            p = origin + v * dt + np.array([0, -90.0, 0]) * dt * dt / 2
            p[1] = max(p[1], 0.5)
            s = 1.0 if dt < 0.5 else max(0.0, 1 - (dt - 0.5) / 0.25)
            if s > 0:
                out.append((TUFT2 if i % 4 == 0 else TUFT, mat(t=(p[0], p[1], p[2])) @ np.diag([s, s, s, 1.0])))
    return out

def cam_at(t, dist=135.0, fov=24.0):
    """The chase shot: side on, from the right of the wolf's path, a little above; it trucks with the leap."""
    if t < 300:
        cx = MARK[0] + 8
    elif t < 640:
        cx = (MARK[0] + 8) + (-16 - (MARK[0] + 8)) * EASE['inOut']((t - 300) / 340)
    else:
        cx = -16
    if t >= 640:                              # it pushes in a fifth while the wolf rears back
        dist = dist * (1 - 0.20 * EASE['out'](min(1, (t - 640) / 180)))
    return Camera((cx, 14 + 0.36 * dist, dist), (cx, 13, 0), fov=fov)

def frame(t, cam, size, light=None, ground=('#D9CDB6', 0, 140), bg='#ECEBE6'):
    pose = wolf_at(t)
    W, rep = solve(WOLF, pose)
    objs = [(WOLF, W, visible_parts(WOLF, pose)), (SHEEP, SHEEP.matrices({'root': sheep_at(t)}), None)]
    for mdl, M in extras_at(t, W):
        objs.append((mdl, mdl.matrices({'root': M}), None))
    return render(objs, cam, size, light=light, ground=ground, bg=bg)
