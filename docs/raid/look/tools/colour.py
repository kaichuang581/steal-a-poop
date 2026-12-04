"""OKLCH helpers and the game's colour ladder arithmetic (PLAN_DEPTH_AND_LIGHT.md 3.2)."""
import math

def _lin(c):
    c /= 255.0
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4

def _gam(c):
    c = max(0.0, min(1.0, c))
    return 12.92 * c if c <= 0.0031308 else 1.055 * c ** (1 / 2.4) - 0.055

def hex2rgb(h):
    h = h.lstrip('#')
    return tuple(int(h[i:i + 2], 16) for i in (0, 2, 4))

def rgb2hex(rgb):
    return '#%02X%02X%02X' % tuple(int(round(max(0, min(255, v)))) for v in rgb)

def rgb2oklab(rgb):
    r, g, b = (_lin(v) for v in rgb)
    l = 0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b
    m = 0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b
    s = 0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b
    l_, m_, s_ = l ** (1 / 3), m ** (1 / 3), s ** (1 / 3)
    return (0.2104542553 * l_ + 0.7936177850 * m_ - 0.0040720468 * s_,
            1.9779984951 * l_ - 2.4285922050 * m_ + 0.4505937099 * s_,
            0.0259040371 * l_ + 0.7827717662 * m_ - 0.8086757660 * s_)

def oklab2rgb(L, a, b):
    l_ = L + 0.3963377774 * a + 0.2158037573 * b
    m_ = L - 0.1055613458 * a - 0.0638541728 * b
    s_ = L - 0.0894841775 * a - 1.2914855480 * b
    l, m, s = l_ ** 3, m_ ** 3, s_ ** 3
    r = 4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s
    g = -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s
    bb = -0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s
    return tuple(255 * _gam(v) for v in (r, g, bb))

def hex2lch(h):
    L, a, b = rgb2oklab(hex2rgb(h))
    return L, math.hypot(a, b), math.degrees(math.atan2(b, a)) % 360

def lch2hex(L, C, H):
    return rgb2hex(oklab2rgb(L, C * math.cos(math.radians(H)), C * math.sin(math.radians(H))))

def ladder(step0_hex):
    """Five steps (-2..+2): lightness moves 0.035 a step, strength scaled by 1 - 0.04*step, L kept in 0.26..0.95."""
    L, C, H = hex2lch(step0_hex)
    out = []
    for s in (-2, -1, 0, 1, 2):
        out.append(lch2hex(max(0.26, min(0.95, L + 0.035 * s)), C * (1 - 0.04 * s), H))
    return out

def contrast(h1, h2):
    def lum(h):
        r, g, b = (_lin(v) for v in hex2rgb(h))
        return 0.2126 * r + 0.7152 * g + 0.0722 * b
    a, b = sorted((lum(h1), lum(h2)), reverse=True)
    return (a + 0.05) / (b + 0.05)

LADDER = {
    'snow':       ['#D8D2C9', '#E3DDD5', '#EEE9E1', '#F3EEE6', '#F3EEE7'],
    'barnRed':    ['#A3412D', '#AD4D3A', '#B75946', '#C06653', '#CA725F'],
    'trimWhite':  ['#CEC0AC', '#D9CCB8', '#E4D7C4', '#EFE3D0', '#F9EDDA'],
    'slate':      ['#715961', '#7B636B', '#856D75', '#8E7780', '#99828A'],
    'wood':       ['#885A33', '#926540', '#9B704C', '#A57B58', '#AF8564'],
    'darkWood':   ['#5B3923', '#65432E', '#6E4D38', '#775743', '#81614E'],
    'stone':      ['#867B71', '#90867C', '#9A9087', '#A59B92', '#AFA69D'],
    'hay':        ['#CAA153', '#D4AC62', '#DEB870', '#E8C37F', '#F3CF8E'],
    'straw':      ['#D0B476', '#DBBF84', '#E5CB91', '#F0D69F', '#FBE2AD'],
    'iron':       ['#382E2A', '#413633', '#4A403C', '#544945', '#5D534F'],
    'brass':      ['#DBA342', '#E5AE54', '#EFBA64', '#F9C675', '#FFD38F'],
    'scarfRed':   ['#AC473D', '#B65349', '#BF6055', '#C96C61', '#D3786D'],
    'wool':       ['#D8CEBE', '#E3D9CA', '#EEE5D6', '#F6EDDF', '#F6EDE0'],
    'faceDark':   ['#3B2C2A', '#433533', '#4D3F3C', '#564846', '#5F524F'],
    'pink':       ['#D49A95', '#DEA6A0', '#E8B1AC', '#F3BDB8', '#FDC9C4'],
    'ink':        ['#2D2020', '#2E2221', '#362A2A', '#3F3333', '#483C3C'],
    'pine':       ['#306A56', '#3D7460', '#497E6A', '#568875', '#62927F'],
}

if __name__ == '__main__':
    for name in ('stone', 'iron', 'slate', 'pink', 'wool'):
        mine = ladder(LADDER[name][2])
        print(name, 'game', LADDER[name])
        print(' ' * len(name), 'mine', mine)
    for name, row in LADDER.items():
        print('%-10s' % name, ' '.join('%.3f' % hex2lch(h)[0] for h in row), ' C0=%.3f H0=%.0f' % hex2lch(row[2])[1:])
