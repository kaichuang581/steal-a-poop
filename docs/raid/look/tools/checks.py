"""Checks on the pack's own data. Writes data/checks.json and prints a summary."""
import json, os, sys, math, itertools
import numpy as np
import wolf_def
from colour import hex2lch, contrast
from vox import Model, DIRS
from rig import solve, point, BITE_POINT
from poses import POSES
from gait import GAITS, gait_pose, speed

HERE = os.path.dirname(os.path.abspath(__file__))
data = wolf_def.write(os.path.join(HERE, '..', 'data', 'wolf.json'))
m = Model(data, wolf_def.col)
out = {}

# 1. counts and materials
mats = data['materials']
out['boxes'] = data['box_count']
out['cells'] = sum(len(c) for c in m.cells.values())
out['materials'] = mats
out['materials_ok'] = len(mats) <= 6
lo = [min(c[i] for cells in m.cells.values() for c in cells) for i in range(3)]
hi = [max(c[i] for cells in m.cells.values() for c in cells) + 1 for i in range(3)]
out['bounds_cells'] = {'min': lo, 'max': hi, 'nose_to_rump': 27 - (-13), 'withers': 23, 'ear_tips': hi[1]}

# 2. faces of two different parts that lie in one plane, one on the other, with different colours (they would flicker)
def unit_faces(cells):
    f = {}
    for cell, val in cells.items():
        for d, axis in DIRS:
            n = (cell[0] + d[0], cell[1] + d[1], cell[2] + d[2])
            if n in cells:
                continue
            u, v = [a for a in (0, 1, 2) if a != axis]
            plane = cell[axis] + (1 if d[axis] > 0 else 0)
            f[(axis, plane, cell[u], cell[v], d[axis])] = val[0]
    return f
F = {p: unit_faces(c) for p, c in m.cells.items()}
switched = {'eyesTop', 'eyesBottom', 'lidsTop', 'lidsBottom'}
clash = []
for a, b in itertools.combinations(F, 2):
    if a in switched and b in switched:
        continue
    if 'mouthInside' in (a, b):      # hidden while the jaw is shut; turned away from the roof once it opens
        continue
    for k, ca in F[a].items():
        cb = F[b].get(k)
        if cb is not None and cb != ca:
            clash.append((a, b, k))
out['flicker_faces'] = len(clash)
out['flicker_examples'] = [[a, b, list(k)] for a, b, k in clash[:12]]

# 3. every pose: paws reach, nothing under the ground, planted paws flat on it
CORNERS = {}
for part, cells in m.cells.items():
    pts = []
    for cc in cells:
        for dx in (0, 1):
            for dy in (0, 1):
                for dz in (0, 1):
                    pts.append((cc[0] + dx, cc[1] + dy, cc[2] + dz, 1.0))
    CORNERS[part] = np.array(pts).T
def lowest_point(W):
    return min(float((W[m.bone_of(part)] @ P)[1].min()) for part, P in CORNERS.items())
pose_report = {}
for name, p in POSES.items():
    W, rep = solve(m, p)
    pose_report[name] = {'lowest_point': round(lowest_point(W), 2), 'out_of_reach': [k for k, v in rep.items() if v.get('out_of_reach')],
                         'legs': {k: [v.get('upper'), v.get('lower')] for k, v in rep.items()},
                         'bite_point': [round(float(x), 2) for x in point(m, W, 'head', BITE_POINT)]}
out['poses'] = pose_report
out['poses_ok'] = all((not r['out_of_reach']) and (r['lowest_point'] > -0.3 or n == 'leap') for n, r in pose_report.items())

# 4. walks: paws always in reach, nothing under the ground; the speed at which the paws do not slide
walks = {}
for g in GAITS:
    bad = 0
    low = 1e9
    for i in range(48):
        W, rep = solve(m, gait_pose(g, i / 48))
        bad += sum(1 for v in rep.values() if v.get('out_of_reach'))
        low = min(low, lowest_point(W))
    walks[g] = {'out_of_reach_frames': bad, 'lowest_point': round(low, 2), 'speed_cells_per_second': round(speed(g), 1)}
out['walks_ok'] = all(w['out_of_reach_frames'] == 0 and w['lowest_point'] > -0.3 for w in walks.values())
out['walks'] = walks

# 4a. the staged fleece, every 10 ms: paws in reach, nothing under the ground
import chomp
low = 1e9
bad = 0
for t in range(0, 1501, 10):
    Wc, rep = solve(chomp.WOLF, chomp.wolf_at(t))
    bad += sum(1 for v in rep.values() if v.get('out_of_reach'))
    low = min(low, lowest_point(Wc))
out['fleece_every_10ms'] = {'out_of_reach_samples': bad, 'lowest_point': round(low, 2)}
out['fleece_ok'] = bad == 0 and low > -0.3

# 4b. the bite: at 820 ms of the staged fleece the jaws are on the puff
Wb, _ = solve(chomp.WOLF, chomp.wolf_at(820))
bp = point(chomp.WOLF, Wb, 'head', BITE_POINT)
out['bite_at_820ms'] = {'bite_point': [round(float(v), 2) for v in bp], 'puff_middle': [float(v) for v in chomp.P], 'apart_cells': round(float(np.linalg.norm(bp - chomp.P)), 2),
                        'wolf_root_behind_puff_cells': round(float(chomp.P[0] - chomp.STANCE[0]), 2)}

# 5. colour: how far apart the wolf's paints are, and against wool and the floor
pal = wolf_def.PALETTE
L = lambda c: round(hex2lch(wolf_def.col(c))[0], 3)
out['lightness'] = {'saddle iron:1': L('iron:1'), 'mane iron:0': L('iron:0'), 'coat wolfGrey:0': L('wolfGrey:0'), 'legs wolfGrey:2': L('wolfGrey:2'),
                    'paws stone:2': L('stone:2'), 'mask trimWhite:-2': L('trimWhite:-2'), 'sheep wool:0': L('wool:0'), 'floor straw:0': L('straw:0')}
out['wolfGrey'] = pal['wolfGrey']
json.dump(out, open(os.path.join(HERE, '..', 'data', 'checks.json'), 'w'), indent=1)
print('boxes', out['boxes'], 'cells', out['cells'], 'materials', mats, 'bounds', lo, hi)
print('flicker faces', out['flicker_faces'], out['flicker_examples'][:6])
for n, r in pose_report.items():
    print('%-10s low %6.2f reach %s bite %s' % (n, r['lowest_point'], r['out_of_reach'], r['bite_point']))
print(walks, out['walks_ok'], out['poses_ok'], out['fleece_every_10ms'])
print(out['lightness'])
