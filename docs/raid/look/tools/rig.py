"""Poses for the wolf: bone angles, two-bone legs solved to paw targets, paws kept flat when planted.

Angles are degrees. yaw + turns to the wolf's left, pitch + lifts the forward end (for a leg: swings the paw forward),
roll + tips the top to the wolf's right. A bone's rotation is R = Ry(yaw) . Rz(pitch) . Rx(roll) about its pivot.
"""
import math, json, os
import numpy as np
from vox import rot, mat, about

LEGS = {
    'frontR': ('frontUpR', 'frontLowR', 'frontPawR', +1),   # last: bend sign, +1 = the middle joint points forward
    'frontL': ('frontUpL', 'frontLowL', 'frontPawL', +1),
    'hindR':  ('hindUpR', 'hindLowR', 'hindPawR', -1),      # -1 = the middle joint (hock) points backward
    'hindL':  ('hindUpL', 'hindLowL', 'hindPawL', -1),
}
PAW_PIVOT_HEIGHT = 2.0   # the paw's pivot is 2 cells above its sole

def R_of(a):
    a = a or {}
    return rot(a.get('yaw', 0), a.get('pitch', 0), a.get('roll', 0))

def solve(model, pose):
    """pose -> (bone -> world 4x4, report). See data/poses.json for the fields."""
    bones = model.bones
    local = {}
    root = pose.get('root', {})
    pos = np.array(root.get('pos', [0, 0, 0]), dtype=float)
    local['root'] = mat(t=pos) @ mat(rot(root.get('yaw', 0), root.get('pitch', 0), root.get('roll', 0)))
    for b in ('hips', 'chest', 'neck', 'head', 'jaw', 'earR', 'earL', 'tail1', 'tail2'):
        local[b] = about(bones[b][1], R_of(pose.get(b)))
    body = pose.get('body', {})
    local['hips'] = mat(t=(body.get('dx', 0), body.get('dy', 0), body.get('dz', 0))) @ local['hips']
    report = {}
    feet = pose.get('feet', {})
    for leg, (up, low, paw, bend) in LEGS.items():
        f = feet.get(leg, {})
        if 'angles' in f:
            a_up, a_low, a_paw = f['angles']
            local[up] = about(bones[up][1], rot(0, a_up, 0))
            local[low] = about(bones[low][1], rot(0, a_low, 0))
            local[paw] = about(bones[paw][1], rot(0, a_paw, 0))
            report[leg] = {'upper': a_up, 'lower': a_low, 'paw': a_paw, 'planted': False}
            continue
        # world matrix of the parent of the upper bone
        W = model.matrices(local)
        parent = bones[up][0]
        Wp = W[parent]
        H = bones[up][1]
        K0 = bones[low][1]
        A0 = bones[paw][1]
        at = f.get('at', [A0[0], A0[2]])           # ground target of the paw's pivot, in root space (x, z)
        lift = f.get('lift', 0.0)
        target_root = np.array([at[0], PAW_PIVOT_HEIGHT + lift, at[1], 1.0])
        target_world = local['root'] @ target_root
        t = np.linalg.inv(Wp) @ target_world       # in the parent's rest space
        d = np.array([t[0] - H[0], t[1] - H[1]])
        L1 = math.hypot(K0[0] - H[0], K0[1] - H[1])
        L2 = math.hypot(A0[0] - K0[0], A0[1] - K0[1])
        dist = np.linalg.norm(d)
        reach = min(max(dist, abs(L1 - L2) + 1e-3), L1 + L2 - 1e-3)
        phi = math.atan2(d[1], d[0])
        alpha = math.acos(max(-1, min(1, (L1 * L1 + reach * reach - L2 * L2) / (2 * L1 * reach))))
        # two candidate knee positions; pick by the x of the joint
        cands = []
        for sgn in (1, -1):
            k = np.array([H[0] + L1 * math.cos(phi + sgn * alpha), H[1] + L1 * math.sin(phi + sgn * alpha)])
            cands.append(k)
        bend_now = {'forward': 1, 'back': -1}.get(f.get('knee'), bend)
        k = max(cands, key=lambda p: p[0]) if bend_now > 0 else min(cands, key=lambda p: p[0])
        a_up = math.degrees(math.atan2(k[1] - H[1], k[0] - H[0]) - math.atan2(K0[1] - H[1], K0[0] - H[0]))
        end = np.array([H[0], H[1]]) + d / max(dist, 1e-6) * reach
        a_low_world = math.degrees(math.atan2(end[1] - k[1], end[0] - k[0]) - math.atan2(A0[1] - K0[1], A0[0] - K0[0]))
        a_low = a_low_world - a_up
        a_up = (a_up + 180) % 360 - 180
        a_low = (a_low + 180) % 360 - 180
        local[up] = about(bones[up][1], rot(0, a_up, 0))
        local[low] = about(bones[low][1], rot(0, a_low, 0))
        # the paw: flat to the ground when planted, else a given toe angle in the world
        W = model.matrices({**local, paw: np.eye(4)})
        Rlow = W[low][:3, :3]
        want = local['root'][:3, :3] @ rot(0, f.get('toe', 0.0), 0)
        Rpaw = np.linalg.inv(Rlow) @ want
        local[paw] = about(bones[paw][1], Rpaw)
        a_paw = math.degrees(math.atan2(Rpaw[1, 0], Rpaw[0, 0]))
        report[leg] = {'upper': round(a_up, 1), 'lower': round(a_low, 1), 'paw': round(a_paw, 1), 'planted': lift == 0,
                       'stretch': round(dist / (L1 + L2), 3), 'out_of_reach': bool(dist > L1 + L2 - 1e-3)}
    return model.matrices(local), report

def visible_parts(model, pose):
    eyes = pose.get('eyes', 'open')
    hide = set()
    if eyes == 'open':
        hide |= {'lidsTop', 'lidsBottom'}
    elif eyes == 'squint':
        hide |= {'eyesTop', 'lidsBottom'}
    else:
        hide |= {'eyesTop', 'eyesBottom'}
    if abs((pose.get('jaw') or {}).get('pitch', 0)) < 2:
        hide.add('mouthInside')
    return [p for p in model.faces if p not in hide]


BITE_POINT = (24.5, 18.0, 0.0)   # between the jaw tips, in the head's rest space (cells)
def point(model, W, bone, p):
    import numpy as np
    return (W[bone] @ np.array([p[0], p[1], p[2], 1.0]))[:3]
