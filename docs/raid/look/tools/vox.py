"""A small voxel renderer and rig for the plan's pictures: boxes -> cells -> merged faces -> posed -> z-buffer.

It is only a picture tool. It shows where things are, how big they are and which paint they take.
The game's own lights, corner shading and soft edges will look better.
"""
import math
import numpy as np
from PIL import Image, ImageFilter

DIRS = [((1, 0, 0), 0), ((-1, 0, 0), 0), ((0, 1, 0), 1), ((0, -1, 0), 1), ((0, 0, 1), 2), ((0, 0, -1), 2)]

def hex2rgb(h):
    h = h.lstrip('#')
    return np.array([int(h[i:i + 2], 16) for i in (0, 2, 4)], dtype=float)

def cells_of(boxes, colour_of):
    """boxes: list of {'c','b'} -> dict cell -> (rgb tuple, glow flag). Later boxes paint over earlier ones."""
    cells = {}
    for bx in boxes:
        x0, y0, z0, x1, y1, z1 = bx['b']
        c = bx['c']
        for x in range(x0, x1):
            for y in range(y0, y1):
                for z in range(z0, z1):
                    if c == 'none':
                        cells.pop((x, y, z), None)
                    else:
                        cells[(x, y, z)] = (colour_of(c), c.startswith('glow:'))
    return cells

def faces_of(cells):
    """Greedy-merged outside faces. Returns list of (corners 4x3, normal, colour hex, glow)."""
    out = []
    for (d, axis) in DIRS:
        planes = {}
        for cell, val in cells.items():
            n = (cell[0] + d[0], cell[1] + d[1], cell[2] + d[2])
            if n in cells:
                continue
            u, v = [a for a in (0, 1, 2) if a != axis]
            planes.setdefault((cell[axis]), {})[(cell[u], cell[v])] = val
        for k, grid in planes.items():
            done = set()
            for (a, b) in sorted(grid):
                if (a, b) in done:
                    continue
                val = grid[(a, b)]
                w = 1
                while (a + w, b) in grid and (a + w, b) not in done and grid[(a + w, b)] == val:
                    w += 1
                h = 1
                while all((a + i, b + h) in grid and (a + i, b + h) not in done and grid[(a + i, b + h)] == val for i in range(w)):
                    h += 1
                for i in range(w):
                    for j in range(h):
                        done.add((a + i, b + j))
                u, v = [x for x in (0, 1, 2) if x != axis]
                plane = k + (1 if d[axis] > 0 else 0)
                quad = []
                for (da, db) in ((0, 0), (w, 0), (w, h), (0, h)):
                    p = [0, 0, 0]
                    p[axis] = plane
                    p[u] = a + da
                    p[v] = b + db
                    quad.append(p)
                out.append((np.array(quad, dtype=float), np.array(d, dtype=float), val[0], val[1]))
    return out

def rot(yaw=0, pitch=0, roll=0):
    """R = Ry(yaw) . Rz(pitch) . Rx(roll), degrees, right-handed. three.js: Euler(roll, yaw, pitch, 'YZX')."""
    y, p, r = (math.radians(a) for a in (yaw, pitch, roll))
    Ry = np.array([[math.cos(y), 0, math.sin(y)], [0, 1, 0], [-math.sin(y), 0, math.cos(y)]])
    Rz = np.array([[math.cos(p), -math.sin(p), 0], [math.sin(p), math.cos(p), 0], [0, 0, 1]])
    Rx = np.array([[1, 0, 0], [0, math.cos(r), -math.sin(r)], [0, math.sin(r), math.cos(r)]])
    return Ry @ Rz @ Rx

def mat(R=None, t=(0, 0, 0)):
    M = np.eye(4)
    if R is not None:
        M[:3, :3] = R
    M[:3, 3] = t
    return M

def about(pivot, R):
    return mat(t=pivot) @ mat(R) @ mat(t=[-v for v in pivot])

class Model:
    def __init__(self, data, colour_of):
        self.bones = {b['name']: (b['parent'], np.array(b['pivot_cells'], dtype=float)) for b in data['bones']}
        self.order = [b['name'] for b in data['bones']]
        self.attached = data.get('attached', {})
        self.cells = {p: cells_of(bx, colour_of) for p, bx in data['parts'].items()}
        self.faces = {p: faces_of(c) for p, c in self.cells.items()}

    def bone_of(self, part):
        return self.attached.get(part, part)

    def matrices(self, local):
        """local: bone -> 4x4 local transform (already 'about the pivot'). Returns bone -> world 4x4."""
        W = {}
        for name in self.order:
            parent, _ = self.bones[name]
            L = local.get(name, np.eye(4))
            W[name] = L if parent is None else W[parent] @ L
        return W

class Camera:
    def __init__(self, eye, target, fov=30, ortho=None, up=(0, 1, 0)):
        self.eye = np.array(eye, dtype=float)
        f = np.array(target, dtype=float) - self.eye
        f /= np.linalg.norm(f)
        r = np.cross(f, np.array(up, dtype=float))
        r /= np.linalg.norm(r)
        u = np.cross(r, f)
        self.R = np.stack([r, u, -f])
        self.fov = fov
        self.ortho = ortho

    def project(self, P, W, H):
        v = (P - self.eye) @ self.R.T
        depth = -v[..., 2]
        if self.ortho:
            s = H / self.ortho
            x = W / 2 + v[..., 0] * s
            y = H / 2 - v[..., 1] * s
        else:
            s = (H / 2) / math.tan(math.radians(self.fov) / 2)
            d = np.maximum(depth, 1e-3)
            x = W / 2 + v[..., 0] * s / d
            y = H / 2 - v[..., 1] * s / d
        return x, y, depth

class Light:
    def __init__(self, direction=(-0.45, 0.80, 0.40), ambient=0.56, diffuse=0.52, tint=(1, 1, 1), rim=None):
        d = np.array(direction, dtype=float)
        self.d = d / np.linalg.norm(d)
        self.ambient, self.diffuse = ambient, diffuse
        self.tint = np.array(tint, dtype=float)
        self.rim = rim  # (direction, strength, rgb 0..1)

    def shade(self, rgb, n, glow):
        if glow:
            return rgb
        k = self.ambient + self.diffuse * max(0.0, float(n @ self.d))
        c = rgb * k * self.tint
        if self.rim:
            rd = np.array(self.rim[0], dtype=float)
            rd /= np.linalg.norm(rd)
            c = c + 255 * np.array(self.rim[2]) * self.rim[1] * max(0.0, float(n @ rd))
        return np.clip(c, 0, 255)

def render(objects, cam, size, light=None, bg='#ECEBE6', ground=None, ss=2, shadow=True):
    """objects: list of (Model, bone->world 4x4, visible parts or None). ground: (hex, y, half-size in cells)."""
    light = light or Light()
    W, H = size[0] * ss, size[1] * ss
    col = np.zeros((H, W, 3), dtype=float)
    col[:] = hex2rgb(bg)
    zb = np.full((H, W), np.inf)
    quads = []
    foot = []
    if ground:
        g, gy, half = ground
        n_t = 24
        step = 2 * half / n_t
        for i in range(n_t):
            for j in range(n_t):
                x0, z0 = -half + i * step, -half + j * step
                q = np.array([[x0, gy, z0 + step], [x0 + step, gy, z0 + step], [x0 + step, gy, z0], [x0, gy, z0]], dtype=float)
                quads.append((q, np.array([0, 1.0, 0]), hex2rgb(g), False, True))
    for model, Wm, visible in objects:
        for part, faces in model.faces.items():
            if visible is not None and part not in visible:
                continue
            M = Wm[model.bone_of(part)]
            R = M[:3, :3]
            for q, n, rgb, glow in faces:
                qw = q @ R.T + M[:3, 3]
                quads.append((qw, R @ n, hex2rgb(rgb) if isinstance(rgb, str) else np.array(rgb, dtype=float), glow, False))
                if shadow and ground:
                    foot.append(qw.mean(axis=0))
    # soft shadow on the ground
    sh = None
    if shadow and ground and foot:
        g, gy, half = ground
        pts = np.array(foot)
        pts[:, 1] = gy
        x, y, d = cam.project(pts, W, H)
        im = Image.new('L', (W, H), 0)
        px = im.load()
        from PIL import ImageDraw
        dr = ImageDraw.Draw(im)
        rad = max(2, int(0.012 * H))
        for xi, yi, di in zip(x, y, d):
            if di > 0:
                dr.ellipse([xi - rad * 1.6, yi - rad * 0.8, xi + rad * 1.6, yi + rad * 0.8], fill=255)
        sh = np.asarray(im.filter(ImageFilter.GaussianBlur(rad * 1.2)), dtype=float) / 255.0
    def split(q, depth=0):
        d = cam.project(q, W, H)[2]
        if (d > 0.5).all() or depth >= 5:
            return [q]
        if (d <= 0.5).all():
            return []
        m01, m12, m23, m30, c = (q[0] + q[1]) / 2, (q[1] + q[2]) / 2, (q[2] + q[3]) / 2, (q[3] + q[0]) / 2, q.mean(axis=0)
        out = []
        for sub in (np.array([q[0], m01, c, m30]), np.array([m01, q[1], m12, c]), np.array([c, m12, q[2], m23]), np.array([m30, c, m23, q[3]])):
            out += split(sub, depth + 1)
        return out
    pieces = []
    for qw, n, rgb, glow, is_ground in quads:
        for sub in split(qw):
            pieces.append((sub, n, rgb, glow, is_ground))
    for qw, n, rgb, glow, is_ground in pieces:
        centre = qw.mean(axis=0)
        view = cam.R[2] if cam.ortho else cam.eye - centre
        if float(n @ view) <= 0:
            continue
        x, y, d = cam.project(qw, W, H)
        if (d <= 0.5).any():
            continue
        c = light.shade(rgb, n, glow)
        for tri in ((0, 1, 2), (0, 2, 3)):
            xs, ys, ds = x[list(tri)], y[list(tri)], d[list(tri)]
            x0, x1 = int(max(0, math.floor(xs.min()))), int(min(W - 1, math.ceil(xs.max())))
            y0, y1 = int(max(0, math.floor(ys.min()))), int(min(H - 1, math.ceil(ys.max())))
            if x1 < x0 or y1 < y0:
                continue
            gx, gy2 = np.meshgrid(np.arange(x0, x1 + 1) + 0.5, np.arange(y0, y1 + 1) + 0.5)
            den = (ys[1] - ys[2]) * (xs[0] - xs[2]) + (xs[2] - xs[1]) * (ys[0] - ys[2])
            if abs(den) < 1e-9:
                continue
            w0 = ((ys[1] - ys[2]) * (gx - xs[2]) + (xs[2] - xs[1]) * (gy2 - ys[2])) / den
            w1 = ((ys[2] - ys[0]) * (gx - xs[2]) + (xs[0] - xs[2]) * (gy2 - ys[2])) / den
            w2 = 1 - w0 - w1
            e = -1e-4
            inside = (w0 >= e) & (w1 >= e) & (w2 >= e)
            if not inside.any():
                continue
            depth = w0 * ds[0] + w1 * ds[1] + w2 * ds[2]
            sub = zb[y0:y1 + 1, x0:x1 + 1]
            m = inside & (depth < sub - (1e-6 if not is_ground else 0))
            if not m.any():
                continue
            sub[m] = depth[m]
            if is_ground and sh is not None:
                s = sh[y0:y1 + 1, x0:x1 + 1][m]
                col[y0:y1 + 1, x0:x1 + 1][m] = c * (1 - 0.34 * s[:, None])
            else:
                col[y0:y1 + 1, x0:x1 + 1][m] = c
    im = Image.fromarray(np.clip(col, 0, 255).astype(np.uint8))
    if ss > 1:
        im = im.resize(size, Image.LANCZOS)
    return im
