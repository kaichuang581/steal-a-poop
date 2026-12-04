"""Draws every picture in reference/ from the data. Run: python3 pictures.py   (needs Pillow and NumPy)."""
import os, sys, math, copy
import numpy as np
from PIL import Image, ImageDraw, ImageFont
import wolf_def, sheep_standin, pixelart
from vox import Model, Camera, Light, render, mat, rot, hex2rgb
from rig import solve, visible_parts, point, BITE_POINT
from poses import POSES
from gait import GAITS, gait_pose, speed
import chomp

HERE = os.path.dirname(os.path.abspath(__file__))
REF = os.path.join(HERE, '..', 'reference')
os.makedirs(REF, exist_ok=True)
def font(size, bold=False):
    for p in ('/usr/share/fonts/truetype/dejavu/DejaVuSans%s.ttf' % ('-Bold' if bold else ''),):
        if os.path.exists(p):
            return ImageFont.truetype(p, size)
    return ImageFont.load_default()
F14, F16, F20 = font(14), font(16, True), font(22, True)
BG, FLOOR, INK = '#ECEBE6', '#D9CDB6', '#2A2A2A'
WOLF = Model(wolf_def.write(os.path.join(HERE, '..', 'data', 'wolf.json')), wolf_def.col)
SHEEP = Model(sheep_standin.sheep(), sheep_standin.col)

def label(im, text, xy=(12, 10), f=F16, fill=INK):
    ImageDraw.Draw(im).text(xy, text, font=f, fill=fill)
    return im
def grid(tiles, cols, pad=0):
    w, h = tiles[0].size
    rows = (len(tiles) + cols - 1) // cols
    sheet = Image.new('RGB', (cols * w + pad * (cols - 1), rows * h + pad * (rows - 1)), BG)
    for i, t in enumerate(tiles):
        sheet.paste(t, ((i % cols) * (w + pad), (i // cols) * (h + pad)))
    return sheet
def wolf_objs(pose, root=None):
    p = copy.deepcopy(pose)
    if root:
        p['root'] = root
    W, rep = solve(WOLF, p)
    return (WOLF, W, visible_parts(WOLF, p)), W
def sheep_obj(pos=(0, 0, 0), yaw=0):
    return (SHEEP, SHEEP.matrices({'root': mat(rot(yaw, 0, 0), pos)}), None)

# ---- 1. the turnaround --------------------------------------------------------------------------------------
def turnaround():
    size = (820, 560)
    obj, W = wolf_objs({})
    tiles = []
    views = [
        ('Side (rest pose), with a stand-in sheep for size', Camera((6, 15, 300), (6, 15, 0), ortho=60), [obj, sheep_obj((37, 0, 0), 0)]),
        ('Front', Camera((300, 15, 0.001), (0, 15, 0), ortho=50), [obj]),
        ('Back', Camera((-300, 15, 0.001), (0, 15, 0), ortho=50), [obj]),
        ('From above (the nose is to the right)', Camera((-1, 300, 0.001), (-1, 0, 0), ortho=64, up=(0, 0, -1)), [obj]),
        ('Three quarters, front', Camera((84, 54, 84), (0, 13, 0), fov=22), [obj]),
        ('From high behind: near the table camera', Camera((-70, 96, 70), (-3, 10, 0), fov=22), [obj]),
    ]
    for name, cam, objs in views:
        im = render(objs, cam, size, ground=(FLOOR, 0, 90), bg=BG)
        label(im, name)
        if name.startswith('Side'):
            d = ImageDraw.Draw(im)
            s = size[1] / 60.0
            x0 = size[0] / 2 + (-29 - 6) * s
            y0 = size[1] / 2 + 15 * s + 16
            for c in range(0, 76, 5):
                x = x0 + c * s
                d.line([x, y0, x, y0 + (9 if c % 10 == 0 else 5)], fill=INK, width=2)
            d.line([x0, y0, x0 + 75 * s, y0], fill=INK, width=2)
            d.text((x0, y0 + 12), 'ticks every 5 cells; long ticks every 10', font=F14, fill=INK)
            yw = size[1] / 2 + (15 - 23) * s
            d.line([x0 - 6, yw, x0 + 30 * s, yw], fill='#B3261E', width=1)
            d.text((x0, yw - 20), 'withers: 23 cells', font=F14, fill='#B3261E')
        tiles.append(im)
    grid(tiles, 3, 6).save(os.path.join(REF, 'wolf-turnaround.png'))

# ---- 2. the head --------------------------------------------------------------------------------------------
def head():
    size = (640, 520)
    shots = [
        ('Eyes open', {}, (62, 26, 52), (16, 21, 0)),
        ('Squint (the upper half of each eye becomes a lid)', {'eyes': 'squint'}, (62, 26, 52), (16, 21, 0)),
        ('Eyes closed', {'eyes': 'closed'}, (62, 26, 52), (16, 21, 0)),
        ('Jaw open 44 degrees: tongue, lower teeth, dark roof', {'jaw': {'pitch': -44}}, (62, 22, 52), (16, 20, 0)),
        ('Front', {}, (110, 22, 0.01), (16, 22, 0)),
        ('Side, jaw open 20 degrees', {'jaw': {'pitch': -20}}, (17, 22, 110), (17, 22, 0)),
        ('From high in front: what the table camera sees', {}, (70, 70, 26), (16, 20, 0)),
        ('Ears back 38 degrees, as in the howl', {'earR': {'pitch': 38}, 'earL': {'pitch': 38}}, (62, 26, 52), (16, 21, 0)),
    ]
    tiles = []
    for name, extra, eye, tgt in shots:
        p = copy.deepcopy(POSES['stand']); p.update(extra)
        obj, W = wolf_objs(p)
        im = render([obj], Camera(eye, tgt, fov=22), size, ground=(FLOOR, 0, 90), bg=BG)
        tiles.append(label(im, name))
    grid(tiles, 4, 6).save(os.path.join(REF, 'wolf-head.png'))

# ---- 3. the bones -------------------------------------------------------------------------------------------
def rig_picture():
    size = (1500, 900)
    obj, W = wolf_objs({})
    cam = Camera((-1, 15.5, 300), (-1, 15.5, 0), ortho=40)
    im = render([obj], cam, size, ground=(FLOOR, 0, 90), bg=BG)
    im = Image.blend(im, Image.new('RGB', size, BG), 0.45)
    d = ImageDraw.Draw(im)
    pts = {}
    for name, (parent, piv) in WOLF.bones.items():
        if name.endswith('L'):
            continue
        x, y, _ = cam.project(np.array([piv[0], piv[1], piv[2]]), size[0], size[1])
        pts[name] = (float(x), float(y))
    for name, (parent, piv) in WOLF.bones.items():
        if name in pts and parent in pts and name != 'hips':
            d.line([pts[parent], pts[name]], fill='#B3261E', width=3)
    offs = {'root': (10, 8), 'hips': (-14, -30), 'chest': (-20, 14), 'neck': (-52, -8), 'head': (-16, -32), 'jaw': (10, 6), 'earR': (10, -26), 'tail1': (-18, -30),
            'tail2': (-64, 4), 'frontUpR': (12, -10), 'frontLowR': (12, -8), 'frontPawR': (12, -22), 'hindUpR': (12, -8), 'hindLowR': (-104, -8), 'hindPawR': (-104, -22)}
    for name, (x, y) in pts.items():
        d.ellipse([x - 7, y - 7, x + 7, y + 7], fill='#B3261E', outline='#FFFFFF', width=2)
        ox, oy = offs.get(name, (10, -10))
        piv = WOLF.bones[name][1]
        d.text((x + ox, y + oy), '%s (%g, %g)' % (name.replace('R', '') if name[-1] == 'R' and name != 'earR' else name, piv[0], piv[1]), font=F16, fill=INK)
    label(im, 'The bones and their pivots, in cells (x forward, y up). Each left and right pair shares these numbers; z is in data/wolf.json.', f=F16)
    im.save(os.path.join(REF, 'wolf-bones.png'))

# ---- 4. the poses -------------------------------------------------------------------------------------------
POSE_NOTES = {'stand': 'stand: alert', 'stalk': 'stalk: the body of the prowl', 'howl': 'howl', 'sit': 'sit: waiting for the pick',
              'look_left': 'look_left: sitting, head turned to a sheep', 'windup': 'windup: before the spring', 'leap': 'leap: in the air',
              'rearback': 'rearback: jaws wide, above the wool', 'bite': 'bite: the chomp lands', 'tug': 'tug: pulling the wool',
              'proud': 'proud: wool in its mouth', 'carry': 'carry: the body of the trot out', 'slink': 'slink: leaving hungry'}
def poses_picture():
    tiles = []
    for n, note in POSE_NOTES.items():
        obj, W = wolf_objs(POSES[n])
        a = render([obj], Camera((-1, 18, 150), (-1, 17, 0), fov=22), (520, 380), ground=(FLOOR, 0, 90), bg=BG)
        b = render([obj], Camera((86, 62, 86), (0, 15, 0), fov=22), (520, 380), ground=(FLOOR, 0, 90), bg=BG)
        t = Image.new('RGB', (1040, 380), BG); t.paste(a, (0, 0)); t.paste(b, (520, 0))
        tiles.append(label(t, note))
    grid(tiles, 2, 6).save(os.path.join(REF, 'wolf-poses.png'))

# ---- 5. the walks -------------------------------------------------------------------------------------------
def walks_picture():
    rows = []
    for name, note in (('prowl', 'prowl: round the ring during the race'), ('trot', 'trot: in at the door, and out with the wool'), ('slink', 'slink: out at a low scuttle when nobody won')):
        tiles = []
        for i in range(8):
            obj, W = wolf_objs(gait_pose(name, i / 8))
            im = render([obj], Camera((-1, 22, 150), (-1, 13, 0), fov=20), (420, 290), ground=(FLOOR, 0, 90), bg=BG)
            tiles.append(label(im, ('%s   %.1f cells a second' % (note, speed(name))) if i == 0 else 'frame %d of 8' % (i + 1), f=F14))
        rows.append(grid(tiles, 8))
    sheet = Image.new('RGB', (rows[0].width, sum(r.height for r in rows) + 12), BG)
    y = 0
    for r in rows:
        sheet.paste(r, (0, y)); y += r.height + 6
    sheet.save(os.path.join(REF, 'wolf-walks.png'))

# ---- 6. the chomp -------------------------------------------------------------------------------------------
CHOMP_FRAMES = [(0, 'It was sitting. The pick is made'), (240, 'Wind-up and wiggle. The sheep hops round to run'), (470, 'The spring: one arc'),
                (620, 'Landing'), (720, 'Jaws wide; the fleece stands up in fright'), (820, 'CHOMP. The sheep squashes'),
                (1000, 'The tug: a strand of wool; the sheep dragged, tipped'), (1200, 'It snaps: tufts fly, the sheep springs away'),
                (1300, 'Two chews, tail wagging'), (1480, 'The sheep has turned back, cross; whole as always')]
def chomp_picture():
    tiles = []
    for t, note in CHOMP_FRAMES:
        im = chomp.frame(t, chomp.cam_at(t), (720, 430), ground=(FLOOR, 0, 150), bg=BG)
        label(im, '%d ms' % t, f=F20)
        label(im, note, xy=(12, 40), f=F14)
        tiles.append(im)
    grid(tiles, 5, 6).save(os.path.join(REF, 'chomp-storyboard.png'))
    # the same moments from the table camera's side: does it read from high up?
    tiles = []
    for t in (720, 820, 1000, 1160):
        cam = Camera((-16 - 40, 105, 96), (-16, 8, 0), fov=22)
        im = chomp.frame(t, cam, (720, 430), ground=(FLOOR, 0, 150), bg=BG)
        tiles.append(label(im, '%d ms, from high up' % t, f=F16))
    grid(tiles, 4, 6).save(os.path.join(REF, 'chomp-from-above.png'))

# ---- 7. the howl shot ---------------------------------------------------------------------------------------
def boxes_model(boxes):
    return Model({'bones': [{'name': 'root', 'parent': None, 'pivot_cells': [0, 0, 0]}, {'name': 'body', 'parent': 'root', 'pivot_cells': [0, 0, 0]}],
                  'parts': {'body': [{'n': n, 'c': c, 'b': b} for n, c, b in boxes]}}, lambda c: {'moon': '#E9E6DA', 'night': '#2C3D66'}.get(c[5:]) if c.startswith('glow:') else (wolf_def.col(c) if c.split(':')[0] in wolf_def.PALETTE and c.split(':')[0] not in sheep_standin.PAL else sheep_standin.col(c)))
def howl_shot():
    W_, H_ = 1152, 720
    barn = boxes_model([
        ('wall left', 'barnRed:-2', [-150, 0, -3, -40, 120, 3]), ('wall right', 'barnRed:-2', [40, 0, -3, 150, 120, 3]), ('wall over', 'barnRed:-2', [-40, 84, -3, 40, 120, 3]),
        ('post', 'darkWood:0', [-44, 0, -5, -40, 88, 5]), ('post', 'darkWood:0', [40, 0, -5, 44, 88, 5]), ('lintel', 'darkWood:1', [-44, 84, -5, 44, 88, 5]),
        ('floor', 'straw:-2', [-150, -2, 3, 150, 0, 200]), ('threshold', 'darkWood:-1', [-40, -2, -5, 40, 0, 5]),
        ('snow', 'snow:-2', [-300, -2, -520, 300, 0, -5]), ('ridge', 'snow:-2', [-300, 0, -330, 300, 10, -300]), ('ridge', 'snow:-1', [-300, 0, -300, 300, 5, -270]),
        ('pine', 'pine:-2', [-78, 10, -322, -70, 34, -314]), ('pine', 'pine:-2', [-84, 10, -328, -64, 20, -308]),
        ('pine', 'pine:-2', [96, 10, -322, 104, 30, -314]), ('pine', 'pine:-2', [90, 10, -328, 110, 18, -308]),
    ])
    disc = []
    R = 15
    for j in range(-R, R):
        half = int(round(math.sqrt(max(0, R * R - (j + 0.5) ** 2))))
        if half > 0:
            disc.append(('moon', 'glow:moon', [-half, j, 0, half, j + 1, 1]))
    moon = boxes_model(disc)
    pose = copy.deepcopy(POSES['howl'])
    root = {'pos': [-10, 0, -34], 'yaw': -22}
    obj, W = wolf_objs(pose, root=root)
    cam = Camera((-20, 12, 180), (-8, 21, -34), fov=26)
    headp = point(WOLF, W, 'head', (16, 22, 0))
    chest = point(WOLF, W, 'chest', (4, 16, 0))
    aim = headp * 0.62 + chest * 0.38
    k = 3.6
    mpos = cam.eye + (aim - cam.eye) * k
    light = Light(direction=(0.40, 0.55, -0.72), ambient=0.34, diffuse=0.70, tint=(0.78, 0.85, 1.0), rim=((-0.3, 0.5, 0.8), 0.06, (1.0, 0.72, 0.42)))
    S = k * 1.0
    objs = [(barn, barn.matrices({}), None), (moon, moon.matrices({'root': mat(t=tuple(mpos)) @ np.diag([S, S, 1, 1.0])}), None), obj]
    im = render(objs, cam, (W_, H_), light=light, bg='#101B36', ground=None, shadow=False)
    d = ImageDraw.Draw(im, 'RGBA')
    band = (0, 96, W_, 200)
    bar = (316, 548, 836, 708)
    safe = (264, 212, 888, 536)
    d.rectangle(band, fill=(22, 32, 63, 170), outline=(240, 166, 60, 255), width=2)
    d.text((16, 104), 'The alarm band: 104 high (it was 132)', font=F16, fill='#FFFFFF')
    d.rectangle(bar, outline=(240, 166, 60, 255), width=2)
    d.text((bar[0] + 10, bar[3] - 28), 'The word bar\'s zone: nothing of the wolf in here', font=F16, fill='#FFFFFF')
    d.rectangle(safe, outline=(255, 255, 255, 255), width=3)
    d.text((safe[0] + 10, safe[1] + 8), 'The wolf\'s frame: all of it stays inside this box', font=F16, fill='#FFFFFF')
    xs, ys = [], []
    for part, cells in WOLF.cells.items():
        M = W[WOLF.bone_of(part)]
        for c in cells:
            p = (M @ np.array([c[0] + 0.5, c[1] + 0.5, c[2] + 0.5, 1.0]))[:3]
            x, y, dd = cam.project(p, W_, H_)
            xs.append(float(x)); ys.append(float(y))
    box = (min(xs), min(ys), max(xs), max(ys))
    label(im, 'The warning shot: the howl in profile inside the moon, clear of the band and the word bar', xy=(16, 12), f=F16, fill='#FFFFFF')
    im.save(os.path.join(REF, 'howl-shot.png'))
    return {'wolf_box_px': [round(v) for v in box], 'safe_frame_px': list(safe), 'inside': bool(box[0] >= safe[0] and box[1] >= safe[1] and box[2] <= safe[2] and box[3] <= safe[3]),
            'wolf_height_share': round((box[3] - box[1]) / H_, 3)}

# ---- 8. the pixel grids -------------------------------------------------------------------------------------
def pixel_picture():
    grey0 = wolf_def.PALETTE['wolfGrey'][2]; grey1 = wolf_def.PALETTE['wolfGrey'][3]
    cols = {k: v[1] for k, v in pixelart.PIXEL_COLOURS.items()}
    cols['G'], cols['g'] = grey0, grey1
    tiles = []
    for name, g in pixelart.GRIDS.items():
        rows = g['rows']
        s = 10
        im = Image.new('RGB', (max(len(rows[0]) * s + 40, 330), len(rows) * s + 80), '#16203F')
        d = ImageDraw.Draw(im)
        for j, r in enumerate(rows):
            for i, ch in enumerate(r):
                if ch != '.':
                    col = cols[ch]
                    if name in ('chain-link', 'shield-small') and ch == 'X':
                        col = '#9AA6CC'
                    if name == 'claw-rake':
                        col = '#C4552F'
                    d.rectangle([20 + i * s, 50 + j * s, 20 + (i + 1) * s - 1, 50 + (j + 1) * s - 1], fill=col)
        d.text((12, 10), name, font=F16, fill='#FFFFFF')
        d.text((12, 30), '%d x %d' % (len(rows[0]), len(rows)), font=F14, fill='#9AA6CC')
        tiles.append(im)
    w = sum(t.width for t in tiles) + 10 * (len(tiles) - 1)
    h = max(t.height for t in tiles)
    sheet = Image.new('RGB', (w, h), '#16203F')
    x = 0
    for t in tiles:
        sheet.paste(t, (x, 0)); x += t.width + 10
    sheet.save(os.path.join(REF, 'pixel-grids.png'))

# ---- 9. today beside the plan -------------------------------------------------------------------------------
def before_after():
    today = os.path.join(REF, 'build-today')
    def crop(name, box, size):
        return Image.open(os.path.join(today, name)).convert('RGB').crop(box).resize(size, Image.LANCZOS)
    w, h = 760, 470
    a1 = label(crop('2-race.jpg', (740, 280, 1090, 496), (w, h)), 'Today: the prowl', fill='#FFFFFF')
    obj, W = wolf_objs(gait_pose('prowl', 0.3))
    b1 = label(render([obj], Camera((30, 78, 96), (0, 9, 0), fov=22), (w, h), ground=(FLOOR, 0, 90), bg=BG), 'The plan: the prowl, from about the same height')
    a2 = label(crop('4-fleece.jpg', (280, 215, 905, 602), (w, h)), 'Today: the fleece. Neither face shows', fill='#FFFFFF')
    b2 = label(chomp.frame(820, chomp.cam_at(820), (w, h), ground=(FLOOR, 0, 150), bg=BG), 'The plan: the chomp at 820 ms, side on')
    a3 = label(crop('1-warning.jpg', (430, 235, 1010, 594), (w, h)), 'Today: the howl, under the word bar', fill='#FFFFFF')
    b3 = Image.open(os.path.join(REF, 'howl-shot.png')).convert('RGB').crop((196, 200, 956, 670)).resize((w, h), Image.LANCZOS)
    label(b3, 'The plan: the howl inside the moon', xy=(12, 438), fill='#FFFFFF')
    grid([a1, b1, a2, b2, a3, b3], 2, 6).save(os.path.join(REF, 'before-and-after.png'))

if __name__ == '__main__':
    which = sys.argv[1:] or ['turnaround', 'head', 'rig', 'poses', 'walks', 'chomp', 'howl', 'pixels', 'before']
    if 'turnaround' in which: turnaround()
    if 'head' in which: head()
    if 'rig' in which: rig_picture()
    if 'poses' in which: poses_picture()
    if 'walks' in which: walks_picture()
    if 'chomp' in which: chomp_picture()
    if 'howl' in which:
        import json
        r = howl_shot()
        cp = os.path.join(HERE, '..', 'data', 'checks.json')
        if os.path.exists(cp):
            c = json.load(open(cp)); c['howl_shot_at_1152x720'] = r; json.dump(c, open(cp, 'w'), indent=1)
        print(r)
    if 'before' in which: before_after()
    if 'pixels' in which: pixel_picture()
    print('done', which)
