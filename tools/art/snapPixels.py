# Puts a picture made by an image model in a pixel-art style onto one true pixel grid, so it reads as real pixel art.
#
# Such pictures have pixels of several sizes, soft edges and thousands of near-identical colours. This:
#   1. reduces the picture to a few colours (k-means, seeded from the most distinct colours, so small bright ones such
#      as a scarf's red survive),
#   2. lays a grid of GW x GH cells over it and gives each cell the colour most of its middle has,
#   3. removes faint lone speckles (a cell whose four neighbours agree and whose colour is close to theirs),
#   4. writes the grid scaled up by whole pixels (nearest neighbour), so every pixel is a square of one size.
#
#   python3 tools/art/snapPixels.py <in.png> <out.png> <GW> <GH> <scale> [colours=48] [--crop x,y,w,h] [--js <name>]
#
# --crop cuts the source first (in its own pixels). --js also writes the grid as pixel data,
# tools/art/pixels/<name>.js, which tools/renderPlayArt.mjs paints for drawPlayArt(<name>): the Queue chooser's
# pictures are made that way, so the bake manifest's model for them is that file's text.
#
# The link preview (public/og.png) was made this way on 2026-11-29, from a picture Brian made with ChatGPT:
# 240 x 126 cells, scale 5, 48 colours, then by hand: the moon's stray teal and pale pixels taken out. Later that day
# its title was redrawn as Home's letter tiles and its colours moved onto the --hm-* ramps, on the same grid (CLAUDE.md).
# Needs Pillow and numpy.
import sys

import numpy as np
from PIL import Image


def main():
    args, flags = [], {}
    argv = sys.argv[1:]
    while argv:
        a = argv.pop(0)
        if a.startswith('--'): flags[a[2:]] = argv.pop(0)
        else: args.append(a)
    if len(args) < 5:
        sys.exit('usage: snapPixels.py <in.png> <out.png> <GW> <GH> <scale> [colours] [--crop x,y,w,h] [--js name]')
    img = Image.open(args[0]).convert('RGB')
    if 'crop' in flags:
        x, y, w, h = (int(v) for v in flags['crop'].split(','))
        img = img.crop((x, y, x + w, y + h))
    src = np.asarray(img).astype(float)
    H, W, _ = src.shape
    GW, GH, scale = int(args[2]), int(args[3]), int(args[4])
    K = int(args[5]) if len(args) > 5 else 48

    # 1. The palette, from a sample of the picture's pixels.
    rng = np.random.default_rng(7)
    X = src.reshape(-1, 3)[rng.choice(H * W, min(60000, H * W), replace=False)]
    C = [X.mean(0)]
    for _ in range(K - 1):
        d = np.min([((X - c) ** 2).sum(1) for c in C], axis=0)
        C.append(X[d.argmax()])
    C = np.array(C)
    for _ in range(25):
        lab = ((X[:, None, :] - C[None, :, :]) ** 2).sum(2).argmin(1)
        for k in range(K):
            m = lab == k
            if m.any():
                C[k] = X[m].mean(0)
    flat = src.reshape(-1, 3)
    lab = np.empty(H * W, dtype=int)
    for s in range(0, H * W, 50000):
        lab[s:s + 50000] = ((flat[s:s + 50000, None, :] - C[None, :, :]) ** 2).sum(2).argmin(1)
    L = lab.reshape(H, W)

    # 2. Each cell takes the colour most of its middle (its inner 60%) has.
    G = np.zeros((GH, GW), dtype=int)
    for j in range(GH):
        y0, y1 = j * H / GH, (j + 1) * H / GH
        a, b = int(round(y0 + (y1 - y0) * 0.2)), int(round(y1 - (y1 - y0) * 0.2))
        for i in range(GW):
            x0, x1 = i * W / GW, (i + 1) * W / GW
            c, d = int(round(x0 + (x1 - x0) * 0.2)), int(round(x1 - (x1 - x0) * 0.2))
            G[j, i] = np.bincount(L[a:max(a + 1, b), c:max(c + 1, d)].ravel(), minlength=K).argmax()

    # 3. Faint lone speckles go; a lone cell of a clearly different colour (a star, a glint) stays.
    for _ in range(2):
        Gn = G.copy()
        for j in range(1, GH - 1):
            for i in range(1, GW - 1):
                n = [G[j - 1, i], G[j + 1, i], G[j, i - 1], G[j, i + 1]]
                if n.count(n[0]) == 4 and G[j, i] != n[0] and np.abs(C[G[j, i]] - C[n[0]]).sum() < 80:
                    Gn[j, i] = n[0]
        G = Gn

    # 4. Square pixels of one size.
    grid = C[G].round().clip(0, 255).astype('uint8')
    out = Image.fromarray(grid)
    out.resize((GW * scale, GH * scale), Image.NEAREST).save(args[1])
    print(f'{args[1]}: {GW} x {GH} cells at {scale}x, {len(np.unique(G))} colours')
    if 'js' in flags:
        write_js(flags['js'], grid)


def write_js(name, grid):
    """The grid as pixel data: a palette, and each row as runs (a palette letter, then its length when over 1)."""
    import os
    letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz'
    colours = {}
    for row in grid:
        for c in row:
            colours.setdefault('#%02X%02X%02X' % tuple(int(v) for v in c), None)
    pal = list(colours)
    if len(pal) > len(letters):
        sys.exit(f'{len(pal)} colours: at most {len(letters)} fit the pixel data')
    index = {hx: letters[i] for i, hx in enumerate(pal)}
    rows = []
    for row in grid:
        runs, last, n = [], None, 0
        for c in row:
            ch = index['#%02X%02X%02X' % tuple(int(v) for v in c)]
            if ch == last: n += 1
            else:
                if last: runs.append(last + (str(n) if n > 1 else ''))
                last, n = ch, 1
        runs.append(last + (str(n) if n > 1 else ''))
        rows.append(''.join(runs))
    here = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'pixels')
    os.makedirs(here, exist_ok=True)
    path = os.path.join(here, f'{name}.js')
    with open(path, 'w') as f:
        f.write(f'// {name}: written by tools/art/snapPixels.py --js {name}. Do not edit by hand; make it again from its source.\n')
        f.write('/* eslint-disable */\n')
        f.write('var PLAY_PIXELS = typeof PLAY_PIXELS === \'undefined\' ? {} : PLAY_PIXELS;\n')
        f.write(f'PLAY_PIXELS[{name!r}] = {{ w: {grid.shape[1]}, h: {grid.shape[0]}, pal: {pal!r}, rows: [\n')
        for r in rows: f.write(f'  {r!r},\n')
        f.write(']};\n')
    print(f'{path}: {len(pal)} colours')


if __name__ == '__main__':
    main()
