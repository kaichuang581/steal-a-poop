"""Writes data/poses.json, data/clips.json, data/palette.json and data/pixel-art.json from the tools' own tables."""
import json, os, copy
import wolf_def, pixelart, chomp
from colour import LADDER, hex2lch, contrast
from vox import Model
from rig import solve, point, BITE_POINT, PAW_PIVOT_HEIGHT
from poses import POSES
from gait import GAITS, speed

HERE = os.path.dirname(os.path.abspath(__file__))
D = os.path.join(HERE, '..', 'data')
m = Model(wolf_def.write(os.path.join(D, 'wolf.json')), wolf_def.col)

# ---- poses ------------------------------------------------------------------------------------------------
poses = {}
for name, p in POSES.items():
    if name == 'landing':        # not a pose of its own: the clip gives it as rearback with two numbers added
        continue
    W, rep = solve(m, p)
    q = copy.deepcopy(p)
    q.pop('root', None)          # a height used only for the pose picture; in the game the clip moves the root
    q['solved_legs_for_reference'] = {k: {'upper': float(v['upper']), 'lower': float(v['lower']), 'paw': float(v['paw'])} for k, v in rep.items()}
    q['bite_point_cells'] = [round(float(x), 2) for x in point(m, W, 'head', BITE_POINT)]
    poses[name] = q
json.dump({
    'conventions': {
        'angles': 'degrees. A bone turns about its pivot by R = Ry(yaw) . Rz(pitch) . Rx(roll); in three.js: new Euler(roll, yaw, pitch, "YZX"), in radians.',
        'yaw': 'plus turns to the wolf\'s left', 'pitch': 'plus lifts the forward end. For a leg it swings the paw forward. For the tail, minus lifts it.',
        'roll': 'plus tips the top to the wolf\'s right',
        'body': 'dx, dy in cells: moves the whole body (the hips bone and all it carries) against the paws',
        'feet': 'each paw: "at" [x, z] is where the paw\'s pivot stands over the ground, in the wolf\'s own frame (cells); "lift" raises it; "toe" tilts the paw (plus lifts the toes). Or "angles" [upper, lower, paw] for a leg in the air.',
        'paw_pivot_height_cells': PAW_PIVOT_HEIGHT,
        'two_bone_rule': 'front legs fold with the middle joint pointing forward; hind legs with the hock pointing back',
        'leaving_the_floor': 'between a key where a paw is planted and a key where its leg is in the air, mix the leg\'s three angles (for the planted key, use solved_legs_for_reference); do not move a target through the air',
        'planted_paw': 'a paw with lift 0 is turned so its sole lies flat on the ground whatever the leg does',
        'eyes': 'open: eyesTop and eyesBottom shown. squint: lidsTop and eyesBottom. closed: lidsTop and lidsBottom.',
        'mouth': 'the part mouthInside (tongue, lower teeth) is shown only while the jaw is open 2 degrees or more',
        'bite_point': 'the point between the jaw tips, (24.5, 18, 0) in the head\'s rest space; bite_point_cells is where it is in each pose, with the wolf at the origin',
        'solved_legs_for_reference': 'what this pack\'s solver gave for the upper leg, the lower leg and the paw (pitch, degrees, each against the bone above it). The game solves the legs itself from "at"; use these to compare, and for a leg leaving or meeting the floor.',
    },
    'rest_paw_targets': {'frontR': [5, 5], 'frontL': [5, -5], 'hindR': [-10, 4], 'hindL': [-10, -4]},
    'poses': poses}, open(os.path.join(D, 'poses.json'), 'w'), indent=1)

# ---- clips ------------------------------------------------------------------------------------------------
clips = {
 'conventions': {
    'time': 'milliseconds from the start of the beat the clip belongs to',
    'key': '{"at": ms, "pose": name in poses.json, "ease": curve used to arrive at this key, "add": angles added on top of the pose}',
    'eases': {'linear': 'u', 'in': 'u^3', 'out': '1 - (1 - u)^3', 'inOut': 'u < 0.5 ? 4u^3 : 1 - (-2u + 2)^3 / 2', 'snap': 'u^5',
              'back': '1 + 2.70158 (u - 1)^3 + 1.70158 (u - 1)^2', 'hold': 'the old pose until the key, then the new one'},
    'blend': 'between two keys every angle, body offset and paw target is mixed in a straight line by the eased share; eyes switch at the half-way point',
    'scaling': 'if a beat\'s length in the game\'s raid settings differs from the length given here, multiply every time of that clip by (game length / length here)',
 },
 'walks': {k: {**{kk: vv for kk, vv in v.items()}, 'speed_cells_per_second': round(speed(k), 1)} for k, v in GAITS.items()},
 'walk_rule': {
    'phase': 'one cycle is "period" seconds. A paw\'s own phase is (cycle phase + its offset) mod 1',
    'planted': 'while its phase is under "duty" the paw is planted: it stays where it landed IN THE WORLD and the body passes over it',
    'swing': 'for the rest of the cycle, with u from 0 to 1: it travels from its lift-off place to the next landing place (one stride ahead of the last) by inOut(u); lift = "lift" x sin(pi u); toe = -14 x sin(2 pi u) x min(1, lift / 1.2) degrees (no tilt until the paw is clear of the floor)',
    'body': 'dy += bob x cos(4 pi phase). hips yaw += sway x sin(2 pi phase); chest yaw -= the same. chest pitch += 1.5 x sin(4 pi phase)',
    'tail': 'tail1 yaw += tail x sin(2 pi phase); tail2 yaw += tail x sin(2 pi (phase - 0.25))',
    'no_sliding': 'the wolf moves at speed_cells_per_second x (the cell in metres). If a path needs another speed, change "period", never the paws',
    'turning': 'on a curve the next landing place is taken on the curve; the body\'s yaw follows the path\'s tangent, eased over 120 ms',
 },
 'overlays': {
    'breath': {'what': 'chest pitch +/- 0.8 and body dy +/- 0.15, a sine, one breath every 2,600 ms', 'when': 'always, except in the air and during the bite'},
    'blink': {'what': 'eyes closed for 110 ms', 'when': 'at 2,800 ms and 6,900 ms of every 7,000 ms, while the eyes are open or squinting; never during the fleece'},
    'ear_flick': {'what': 'one ear: pitch -16 for 90 ms and back', 'when': 'the ear nearest a sheep whose word has just been taken; else the right ear at 1,700 ms and the left at 5,300 ms of every 7,000 ms'},
    'look_at': {'what': 'the head turns to a point: neck yaw up to 40 either way, head yaw up to 35, head pitch up to 20; eased over 160 ms; the rest by turning the body in two small steps',
                'when': 'prowl: the nearest sheep. wait: the candidate under the pointer or the key focus; with none, each candidate in seat order for 900 ms. halt: the winner'},
    'jaw_quiver': {'what': 'jaw pitch +/- 3 at 14 a second', 'when': 'the howl\'s hold, 1,000 to 1,450 ms'},
    'tail_sweep': {'what': 'tail1 yaw +/- 14, a sine, 0.8 a second', 'when': 'wait (sitting)'},
 },
 'clips': {
  'arrive': {'beat': 'warning', 'length_ms': 1600, 'keys': [
      {'at': 0, 'pose': 'stalk', 'ease': 'hold', 'note': 'only the two eyes are drawn; they open at 0 and blink once at 90 for 60 ms'},
      {'at': 150, 'walk': 'trot', 'note': 'the whole wolf is drawn; it trots from the dark to the howl mark, 26 cells in 550 ms'},
      {'at': 700, 'pose': 'stand', 'ease': 'out', 'note': 'it sets its feet'},
      {'at': 820, 'pose': 'stand', 'ease': 'inOut', 'add': {'body': {'dy': -1.0}, 'neck': {'pitch': -12}, 'head': {'pitch': -8}}, 'note': 'the dip before the howl'},
      {'at': 1000, 'pose': 'howl', 'ease': 'back'},
      {'at': 1450, 'pose': 'howl', 'ease': 'linear', 'note': 'held; jaw_quiver; breath puffs at 1,050, 1,200 and 1,350'},
      {'at': 1600, 'pose': 'stalk', 'ease': 'inOut', 'note': 'the eyes go from closed to squint at 1,500'}]},
  'enter': {'beat': 'race, first seconds', 'keys': [
      {'at': 0, 'walk': 'trot', 'note': 'from the howl mark toward the prowl circle, until 30 cells from it'},
      {'at': 'then', 'walk': 'prowl', 'note': 'joins the circle on its tangent and keeps going round'}]},
  'prowl': {'beat': 'race', 'loop': True, 'keys': [{'at': 0, 'walk': 'prowl', 'note': 'look_at the nearest sheep; ear_flick at each word taken'}]},
  'halt': {'beat': 'result', 'length_ms': 1000, 'keys': [
      {'at': 0, 'walk': 'prowl', 'note': 'each paw finishes its own step; no new step starts'},
      {'at': 250, 'pose': 'stand', 'ease': 'out', 'note': 'where the race\'s end found it: this place is the wolf\'s mark'},
      {'at': 600, 'pose': 'stand', 'ease': 'inOut', 'note': 'the head turns to the winner first (look_at), then the body in two small steps, done by 600'},
      {'at': 850, 'pose': 'sit', 'ease': 'back'},
      {'at': 925, 'pose': 'sit', 'ease': 'inOut', 'add': {'neck': {'pitch': -8}, 'head': {'pitch': -14}}, 'note': 'a nod to the winner'},
      {'at': 1000, 'pose': 'sit', 'ease': 'inOut'}]},
  'wait': {'beat': 'choice', 'loop': True, 'keys': [{'at': 0, 'pose': 'sit', 'note': 'look_at, tail_sweep, blink; at 1,200 ms the jaw opens 12 degrees for 120 ms (it licks its lips)'}]},
  'fleece': {'beat': 'fleece', 'length_ms': 1500, 'keys': [({'at': t, 'pose': 'rearback', 'ease': e, 'add': {'body': {'dy': -1.4}, 'jaw': {'pitch': 14}}, 'note': 'the landing: the body gives 1.4 cells as the paws take its weight; the jaw is only 30 open'} if p == 'landing' else {'at': t, 'pose': p, 'ease': e}) for t, p, e in chomp.KEYS],
      'root': {'0_to_300': 'at the wolf\'s mark, turned to the victim',
               '300_to_640': 'one arc to the bite stance: along the ground in a straight line at a steady speed; height = leap_height x 4u(1 - u)',
               'leap_height_cells': 'the greater of 6 and the lesser of 14 and 0.26 x the distance in cells (11 in the pictures, for 43 cells)',
               'from_640': 'the bite stance: the place and heading at which the pose "bite" puts the bite point on the middle of the wool puff'},
      'adds': [
          {'from': 140, 'to': 300, 'what': 'hips yaw = 7 x sin(2 pi x 12.5 x seconds since 140): the rear wiggles twice'},
          {'from': 300, 'to': 640, 'what': 'hips pitch += 10 x (1 - 2u), u the share of the arc: nose up while it rises, down as it comes in'},
          {'from': 900, 'to': 1150, 'what': 'head roll = 12 x sin(3 pi x share of the span): three half swings while it tugs'},
          {'from': 1220, 'to': 1340, 'what': 'jaw pitch = -10 - 8 x sin(pi x share): a chew; again from 1,340 to 1,460'},
          {'from': 1150, 'to': 1500, 'what': 'tail1 yaw = 20 x sin(2 pi x 5 x seconds since 1,150): the tail wags'}]},
  'leave_with_wool': {'beat': 'after the fleece; the next turn has begun', 'keys': [
      {'at': 0, 'pose': 'proud'},
      {'at': 180, 'pose': 'carry', 'ease': 'inOut', 'note': 'it turns toward the door with one hop of 1.5 cells'},
      {'at': 180, 'walk': 'trot', 'note': 'along the prowl circle to its point nearest the door, then straight out; the puff stays in its mouth'},
      {'at': 'at the threshold', 'pose': 'carry', 'add': {'neck': {'yaw': 50}, 'head': {'yaw': 30}}, 'ease': 'out', 'note': 'one look back over 200 ms, toward the ring'},
      {'at': 'then', 'walk': 'trot', 'note': 'out into the dark; the body fades over 250 ms, the eyes 300 ms later'}]},
  'hungry': {'beat': 'result, when nobody won', 'keys': [
      {'at': 0, 'pose': 'stand', 'ease': 'out'},
      {'at': 200, 'pose': 'stand', 'add': {'body': {'dy': -0.4}}, 'note': 'its belly rumbles: body dy +/- 0.4 at 14 a second until 500'},
      {'at': 500, 'pose': 'slink', 'ease': 'inOut', 'note': 'ears flat, tail under'},
      {'at': 500, 'walk': 'slink', 'note': 'along the prowl circle to its point nearest the door, then out at a low scuttle; no look back'}]},
 },
 'sheep': {
    'rule': 'only a sheep\'s whole body is moved, turned and scaled. Its model, its coat and its worn items never change.',
    'victim': [
        {'from': 0, 'to': 140, 'what': 'a start: rises 2 cells and lands'},
        {'from': 140, 'to': 300, 'what': 'hops round to face away from the wolf: yaw through 180 degrees by "back", rising 2 cells on the way'},
        {'from': 300, 'to': 640, 'what': 'three small hops on the spot, 1.2 cells high'},
        {'from': 640, 'to': 820, 'what': 'stands stiff; the wool puff grows on its rump over 100 ms by "back"'},
        {'from': 820, 'to': 900, 'what': 'squash over 60 ms: height x 0.86, length and width x 1.07; held'},
        {'from': 900, 'to': 1150, 'what': 'over 110 ms by "out": height x 1.06, length and width x 0.96; dragged 3 cells toward the wolf; tipped 10 degrees nose down about its front feet; and it shakes 0.4 cells forward and back, changing every 25 ms'},
        {'from': 1150, 'to': 1250, 'what': 'let go: springs 5 cells forward (ending 2 past its place) by "out"; height x 1.07 then x 0.93; the tip returns to level'},
        {'from': 1250, 'to': 1450, 'what': 'hops round to face the wolf again (yaw 180 by "back"), rising 2 cells, and returns to its place'},
        {'from': 1450, 'to': 1500, 'what': 'one cross hop of 1.2 cells'}],
    'neighbours': [
        {'from': 0, 'to': 120, 'what': 'the sheep on each side of the victim lean 6 degrees away from it (roll), and hold'},
        {'from': 1150, 'to': 1350, 'what': 'they come upright by "back"'}],
    'everyone_else': [{'from': 1150, 'to': 1270, 'what': 'one small hop of 1 cell: relief'}],
    'as_the_wolf_passes_in_the_race': 'a sheep leans 5 degrees back (pitch, nose up) while the wolf\'s head is within 24 cells of it; eased over 200 ms',
    'at_the_wait': 'the candidate the wolf looks at shivers: 0.3 cells side to side, changing every 40 ms',
 },
 'wool': {
    'puff': {'size_cells': [4, 2, 6], 'paint': 'wool +2', 'where': 'on the top of the rump, its middle at the bite point; it is added for the fleece and is not part of the sheep',
             'in_the_mouth': 'from 900 ms it rides in the wolf\'s jaws, 0.8 of its height, sticking out one cell each side'},
    'chomp_cubes': {'count': 4, 'size_cells': 1, 'paint': 'wool +2', 'what': 'at 820 ms they jump from under the jaws and fall; gone by 1,020',
                    'velocity_cells_per_second': [[7.2, 28.8, 21.6], [-5.4, 34.2, -19.8], [16.2, 23.4, -14.4], [-14.4, 27.0, 16.2]], 'gravity_cells_per_second2': 90},
    'strand': {'cubes': 5, 'size_cells': 1, 'paint': 'wool +2', 'what': 'from 900 to 1,150 ms, evenly spaced on the straight line from the rump\'s top to the bite point'},
    'tufts': {'count': 14, 'big_ones': 'every fourth (0, 4, 8, 12) is 2 x 2 x 2 in wool +1; the others are single cubes in wool +2',
              'start': 'at 1,150 ms, from 3 cells behind and 3.5 above the puff\'s place',
              'velocity_cells_per_second': [[round(c * 20, 1) for c in d] for d in chomp.TUFT_DIRS],
              'gravity_cells_per_second2': 90, 'floor': 'they stop at the ground and lie there',
              'end': 'full size for 500 ms, then shrink to nothing over 250 ms',
              'directions_are': 'x toward the sheep\'s head, y up, z across; never random'},
    'two_wool': 'when two wool are taken: the puff is 4 x 3 x 6, there are 22 tufts (the 14, then the first 8 again with x and z swapped), and the second wool dot leaves the tag 80 ms after the first',
 },
}
json.dump(clips, open(os.path.join(D, 'clips.json'), 'w'), indent=1)

# ---- palette ----------------------------------------------------------------------------------------------
pal = wolf_def.PALETTE
def L(c):
    return round(hex2lch(wolf_def.col(c))[0], 3)
used = {}
for part, boxes in wolf_def.build().items():
    for b in boxes:
        if b['c'] not in ('none',):
            used.setdefault(b['c'], set()).add(b['n'])
json.dump({
    'new_ladder_row': {'name': 'wolfGrey', 'steps_minus2_to_plus2': pal['wolfGrey'], 'step_0_in_OKLCH': [0.53, 0.016, 60],
                       'made_by': 'the ladder\'s own arithmetic: lightness moves 0.035 a step; strength is scaled by 1 - 0.04 x step'},
    'paints_used': {c: {'hex': wolf_def.col(c), 'lightness': L(c), 'on': sorted(n)} for c, n in sorted(used.items())},
    'glow': wolf_def.GLOWS,
    'lightness_ladder_of_the_scene': {'mane iron 0': L('iron:0'), 'saddle iron +1': L('iron:1'), 'coat wolfGrey 0': L('wolfGrey:0'), 'lower legs wolfGrey +2': L('wolfGrey:2'),
                                      'paws stone +2': L('stone:2'), 'mask trimWhite -2': L('trimWhite:-2'), 'floor straw 0': L('straw:0'), 'sheep wool 0': L('wool:0')},
    'raid_light_targets': {
        'what': 'measured on a screenshot of the fleece at 820 ms, on faces that look at the camera, as OKLCH lightness L and strength C',
        'victim_wool': {'L_at_least': 0.80, 'C_at_most': 0.035},
        'victim_hat_red': {'L_at_least': 0.44, 'C_at_least': 0.10, 'hue_between': [15, 40]},
        'wolf_coat': {'L_between': [0.40, 0.52], 'C_at_most': 0.045},
        'wolf_mask': {'L_between': [0.62, 0.76]},
        'wool_minus_wolf_coat': {'L_gap_at_least': 0.30},
        'wolf_coat_minus_floor_behind_it': {'L_gap_at_least': 0.14, 'either_way': True},
        'today': {'victim_wool': {'L': 0.58, 'C': 0.035, 'hue': 295}, 'wolf_coat': {'L': 0.47, 'C': 0.051, 'hue': 280}, 'wolf_saddle': {'L': 0.29, 'C': 0.062, 'hue': 276},
                  'hat_red': {'L': 0.30, 'C': 0.103}, 'floor': {'L': 0.68, 'C': 0.075, 'hue': 66}},
    },
}, open(os.path.join(D, 'palette.json'), 'w'), indent=1)

# ---- pixel grids ------------------------------------------------------------------------------------------
cols = {k: {'token': v[0], 'hex_in_the_pictures': v[1]} for k, v in pixelart.PIXEL_COLOURS.items()}
cols['G']['hex_in_the_pictures'] = pal['wolfGrey'][2]
cols['g']['hex_in_the_pictures'] = pal['wolfGrey'][3]
json.dump({'letters': cols, 'grids': pixelart.GRIDS}, open(os.path.join(D, 'pixel-art.json'), 'w'), indent=1)
print('wrote poses.json (%d poses), clips.json (%d clips), palette.json, pixel-art.json (%d grids)' % (len(poses), len(clips['clips']), len(pixelart.GRIDS)))
