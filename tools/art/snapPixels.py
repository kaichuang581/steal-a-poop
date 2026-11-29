# Puts a picture made by an image model in a pixel-art style onto one true pixel grid, so it reads as real pixel art.
#
# Such pictures have pixels of several sizes, soft edges and thousands of near-identical colours. This:
#   1. reduces the picture to a few colours (k-means, seeded from the most distinct colours, so small bright ones such
#      as a scarf's red survive),
#   2. lays a grid of GW x GH cells over it and gives each cell the colour most of its middle has,
#   3. removes faint lone speckles (a cell whose four neighbours agree and whose colour is close to theirs),
#   4. writes the grid scaled up by whole pixels (nearest neighbour), so every pixel is a square of one size.
#
#   python3 tools/art/snapPixels.py <in.png> <out.png> <GW> <GH> <scale> [colours=48]
#
# The link preview (public/og.png) was made this way on 2026-11-29, from a picture Brian made with ChatGPT:
# 240 x 126 cells, scale 5, 48 colours, then by hand: the moon's stray teal and pale pixels taken out.
# Needs Pillow and numpy.
import sys

import numpy as np
from PIL import Image


def main():
    if len(sys.argv) < 6:
        sys.exit('usage: snapPixels.py <in.png> <out.png> <GW> <GH> <scale> [colours]')
    src = np.asarray(Image.open(sys.argv[1]).convert('RGB')).astype(float)
    H, W, _ = src.shape
    GW, GH, scale = int(sys.argv[3]), int(sys.argv[4]), int(sys.argv[5])
    K = int(sys.argv[6]) if len(sys.argv) > 6 else 48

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
    out = Image.fromarray(C[G].round().clip(0, 255).astype('uint8'))
    out.resize((GW * scale, GH * scale), Image.NEAREST).save(sys.argv[2])
    print(f'{sys.argv[2]}: {GW} x {GH} cells at {scale}x, {len(np.unique(G))} colours')


if __name__ == '__main__':
    main()
