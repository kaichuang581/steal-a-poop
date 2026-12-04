"""A stand-in sheep for the pictures only. The game uses its own sheep, unchanged."""
from colour import LADDER
PAL = dict(LADDER)
PAL['face'] = ['#C99C8C', '#D3A796', '#DDB2A1', '#E7BDAC', '#F1C9B7']
def col(c):
    m, s = c.split(':')
    return PAL[m][int(s) + 2]
def sheep(extra_puff=False, hat=True):
    b = []
    def box(name, c, *v):
        b.append({'n': name, 'c': c, 'b': list(v)})
    box('wool', 'wool:0', -7, 2, -5, 5, 14, 5)
    box('wool top', 'wool:1', -6, 14, -4, 4, 15, 4)
    box('wool rump', 'wool:0', -8, 4, -4, -7, 12, 4)
    box('face', 'face:0', 5, 5, -4, 8, 11, 4)
    box('snout', 'face:1', 8, 5, -3, 9, 8, 3)
    box('nose', 'pink:-2', 9, 6, -1, 10, 8, 1)
    box('eye', 'ink:0', 8, 9, 2, 9, 10, 3)
    box('eye', 'ink:0', 8, 9, -3, 9, 10, -2)
    box('ear', 'face:-1', 4, 9, 5, 6, 11, 7)
    box('ear', 'face:-1', 4, 9, -7, 6, 11, -5)
    for x in (-6, 2):
        for z in (-4, 2):
            box('leg', 'wood:1', x, 0, z, x + 2, 2, z + 2)
    if hat:
        box('hat', 'scarfRed:-1', 0, 15, -3, 6, 16, 3)
        box('hat', 'scarfRed:0', 1, 16, -2, 5, 17, 2)
        box('hat', 'scarfRed:-1', 2, 17, -1, 4, 19, 1)
        box('pompom', 'trimWhite:2', 2, 19, -1, 4, 21, 1)
    if extra_puff:
        box('wool puff', 'wool:2', -5, 15, -2, -2, 17, 2)
    parts = {'body': b}
    data = {'bones': [{'name': 'root', 'parent': None, 'pivot_cells': [0, 0, 0]}, {'name': 'body', 'parent': 'root', 'pivot_cells': [0, 0, 0]}], 'parts': parts}
    return data
