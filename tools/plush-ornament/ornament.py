"""Plush ornament renderer: voxel models -> pixel-art frames, numpy only.

A model is data (see kit.py / template.py): a palette, design-unit bounds and parts made of
shape ops. build() voxelises every part (1 design unit = 3 voxels). render() splats the surface
voxels of every part through an orthographic camera into a z-buffer, then shades them with a
stepped toon ramp (checker dither at the steps, ambient occlusion, fur noise, gloss) and draws a
1-pixel outline around the silhouette and wherever one surface passes in front of another.
The turntable, grid backdrop and sparkles are drawn in screen space.
"""
import math, random
import numpy as np

S = 3                                   # voxels per design unit
EL = math.radians(24)                   # camera elevation
V = np.array((0.0, -math.cos(EL), math.sin(EL)))      # toward the camera
U = np.array((0.0, math.sin(EL), math.cos(EL)))       # screen up
LIGHT = np.array((-.48, -.58, .66)); LIGHT /= np.linalg.norm(LIGHT)
HALF = (LIGHT + V) / np.linalg.norm(LIGHT + V)
STEPS = (.92, .52, .34, .18)
TONES = np.array(((1.16, 1.13, 1.05), (1, 1, 1), (.74, .64, .69), (.50, .38, .48), (.30, .20, .32)))
SCENE = dict(background=(20, 54, 48), grid=(30, 70, 60), floor=(40, 96, 72), wall=(60, 168, 104), wall_base=(24, 104, 66),
             shadow=(10, 34, 32), rim=((228, 56, 66), (250, 244, 234)), accent=(255, 214, 90), sparkles=((255, 255, 255), (255, 224, 110)))


def to_lin(c):
    c = np.asarray(c, np.float64) / 255
    return np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4)


def to_8bit(x):
    x = np.clip(x, 0, 1)
    return np.round(np.where(x <= .0031308, x * 12.92, 1.055 * x ** (1 / 2.4) - .055) * 255).astype(np.uint8)


def Rx(a): c, s = math.cos(a), math.sin(a); return np.array(((1, 0, 0), (0, c, -s), (0, s, c)))
def Ry(a): c, s = math.cos(a), math.sin(a); return np.array(((c, 0, s), (0, 1, 0), (-s, 0, c)))
def Rz(a): c, s = math.cos(a), math.sin(a); return np.array(((c, -s, 0), (s, c, 0), (0, 0, 1)))
AXIS = {"x": Rx, "y": Ry, "z": Rz}


def box_blur(a, r):
    """Mean over a (2r+1)^3 cube, edges clamped (separable running sums)."""
    a = a.astype(np.float32)
    for ax in range(3):
        n = a.shape[ax]
        p = np.concatenate([np.take(a, [0] * r, ax), a, np.take(a, [n - 1] * r, ax)], ax)
        c = np.cumsum(p, ax, dtype=np.float32)
        c = np.concatenate([np.zeros_like(np.take(c, [0], ax)), c], ax)
        a = (np.take(c, range(2 * r + 1, n + 2 * r + 1), ax) - np.take(c, range(0, n), ax)) / (2 * r + 1)
    return a


def grow(occ, k):
    """Binary dilation by k voxels (6-neighbour steps)."""
    o = occ.copy()
    for _ in range(k):
        p = np.pad(o, 1)
        o = o | p[2:, 1:-1, 1:-1] | p[:-2, 1:-1, 1:-1] | p[1:-1, 2:, 1:-1] | p[1:-1, :-2, 1:-1] | p[1:-1, 1:-1, 2:] | p[1:-1, 1:-1, :-2]
    return o


class Model:
    """Voxelises a model dict. Grid cell centres are in design units in self.x/y/z (broadcastable)."""

    def __init__(self, m):
        self.m = m
        self.names = list(m["palette"])
        self.col = {n: i + 1 for i, n in enumerate(self.names)}
        lo, hi = np.array(m["bounds"]["min"], float), np.array(m["bounds"]["max"], float)
        self.lo = lo
        self.shape = tuple(int(round(v)) for v in (hi - lo) * S)
        ax = [lo[i] + (np.arange(self.shape[i]) + .5) / S for i in range(3)]
        self.ax = ax
        self.x, self.y, self.z = ax[0][:, None, None], ax[1][None, :, None], ax[2][None, None, :]
        self.grids = {}
        for p in m["parts"]:
            self.grids[p["name"]] = np.zeros(self.shape, np.uint8)
        for p in m["parts"]:
            for op in p["ops"]:
                self.apply(self.grids[p["name"]], op)

    # ---- shapes
    def ellipsoid(self, c, r, rot=None):
        dx, dy, dz = self.x - c[0], self.y - c[1], self.z - c[2]
        if rot is not None:
            a, b, g = (math.radians(v) for v in rot)
            M = (Rz(g) @ Ry(b) @ Rx(a)).T              # world offset -> shape frame
            dx, dy, dz = (M[0, 0] * dx + M[0, 1] * dy + M[0, 2] * dz, M[1, 0] * dx + M[1, 1] * dy + M[1, 2] * dz,
                          M[2, 0] * dx + M[2, 1] * dy + M[2, 2] * dz)
        return (dx / r[0]) ** 2 + (dy / r[1]) ** 2 + (dz / r[2]) ** 2 <= 1

    def chain(self, pts, rads):
        out = np.zeros(self.shape, bool)
        for (a, ra), (b, rb) in zip(zip(pts, rads), zip(pts[1:], rads[1:])):
            n = int(np.linalg.norm(b - a) * S * 1.5) + 2
            for t in np.linspace(0, 1, n):
                out |= self.ellipsoid(a + (b - a) * t, ra + (rb - ra) * t)
        return out

    @staticmethod
    def rad(r):
        return np.array(r, float) if isinstance(r, (list, tuple)) else np.array((r, r, r), float)

    def shape_mask(self, op, f):
        k = op["op"]
        if k == "ellipsoid":
            rot = op.get("rotate")
            if rot is not None and f[0] < 0:
                rot = (rot[0], -rot[1], -rot[2])
            return self.ellipsoid(np.array(op["center"]) * f, self.rad(op["radius"]), rot)
        if k == "capsule":
            r0 = self.rad(op["radius"]); r1 = self.rad(op.get("radius_end", op["radius"]))
            return self.chain([np.array(op["from"]) * f, np.array(op["to"]) * f], [r0, r1])
        if k == "tube":
            pts = [np.array(p) * f for p in op["points"]]
            r = op["radius"]
            rads = [self.rad(x) for x in r] if isinstance(r, list) and len(r) == len(pts) and not all(isinstance(v, (int, float)) for v in r) else [self.rad(r)] * len(pts)
            return self.chain(pts, rads)
        if k == "box":
            a, b = np.array(op["min"]) * f, np.array(op["max"]) * f
            a, b = np.minimum(a, b), np.maximum(a, b)
            return (self.x >= a[0]) & (self.x <= b[0]) & (self.y >= a[1]) & (self.y <= b[1]) & (self.z >= a[2]) & (self.z <= b[2])
        if k == "region":
            return self.region(op)
        raise ValueError(f"unknown op {k}")

    def region(self, op):
        m = np.ones(self.shape, bool)
        for key, v in op.items():
            if key[1:] in ("_above", "_below"):
                a = {"x": self.x, "y": self.y, "z": self.z}[key[0]]
                m = m & ((a > v) if key.endswith("above") else (a < v))
        return m

    def apply(self, g, op):
        k = op["op"]
        if k == "surface":
            return self.surface(g, op)
        if k == "wrap":
            return self.wrap(g, op)
        if k == "twist":
            band = (np.floor((self.x * .6 + self.y + self.z) / op.get("width", 1.3)) % 2).astype(bool)
            g[(g == self.col[op["on"]]) & band] = self.col[op["color"]]
            return
        flips = [np.array((1.0, 1, 1))]
        if op.get("mirror") == "x": flips.append(np.array((-1.0, 1, 1)))
        if op.get("mirror") == "y": flips.append(np.array((1.0, -1, 1)))
        m = np.zeros(self.shape, bool)
        for f in flips:
            m |= np.broadcast_to(self.shape_mask(op, f), self.shape)
        mode = op.get("mode", "add")
        if mode == "carve":
            g[m] = 0
        elif mode == "paint" or k == "region":
            g[m & (g > 0)] = self.col[op["color"]]
        else:
            g[m] = self.col[op["color"]]

    def surface(self, g, op):
        """Paint the first voxels met when looking at the part from the front (-y) or the back."""
        X, Z = self.ax[0][:, None], self.ax[2][None, :]
        if op.get("shape", "disk") == "disk":
            mask = (X - op["x"]) ** 2 + (Z - op["z"]) ** 2 <= op.get("r", 1) ** 2
        else:
            a, b = np.array(op["from"], float), np.array(op["to"], float); d = b - a
            t = np.clip(((X - a[0]) * d[0] + (Z - a[1]) * d[1]) / max(d @ d, 1e-9), 0, 1)
            mask = (X - a[0] - t * d[0]) ** 2 + (Z - a[1] - t * d[1]) ** 2 <= (op.get("width", .5) / 2) ** 2
        occ = g > 0; c = self.col[op["color"]]; ny = g.shape[1]
        sides = {"front": (1,), "back": (-1,), "both": (1, -1)}[op.get("side", "front")]
        for sd in sides:
            first = occ.argmax(1) if sd > 0 else ny - 1 - occ[:, ::-1].argmax(1)
            ix, iz = np.nonzero(mask & occ.any(1))
            for k in range(op.get("depth", 2)):
                iy = np.clip(first[ix, iz] + sd * k, 0, ny - 1)
                ok = g[ix, iy, iz] > 0
                g[ix[ok], iy[ok], iz[ok]] = c

    def wrap(self, g, op):
        """Bands on the skin of an earlier part: rope loops, belts, stripes."""
        occ = self.grids[op["of"]] > 0
        skin = grow(occ, op.get("gap", 2)) & ~occ
        w = op.get("width", .42); A = {"x": self.x, "y": self.y, "z": self.z}
        band = np.zeros(self.shape, bool)
        for r in op.get("rings", []):
            band |= np.broadcast_to(np.abs(A[r["axis"]] - r["at"]) < w, self.shape)
        for r in op.get("cross", []):
            dz = self.z - r["z"]; k = r.get("slope", .55)
            band |= np.broadcast_to((np.abs(self.x - r["x"] - k * dz) < w) | (np.abs(self.x - r["x"] + k * dz) < w), self.shape)
        if op.get("within"):
            band &= np.broadcast_to(self.region(op["within"]), self.shape)
        g[skin & band] = self.col[op["color"]]


class Part:
    def __init__(self, name, g, model, pivot, ao, noise, fuzz, flat, smooth):
        occ = g > 0
        p = np.pad(occ, 1)
        inner = p[2:, 1:-1, 1:-1] & p[:-2, 1:-1, 1:-1] & p[1:-1, 2:, 1:-1] & p[1:-1, :-2, 1:-1] & p[1:-1, 1:-1, 2:] & p[1:-1, 1:-1, :-2]
        surf = occ & ~inner
        idx = np.argwhere(surf)
        B = box_blur(occ, smooth)
        gx, gy, gz = np.gradient(B)
        n = -np.stack([gx[surf], gy[surf], gz[surf]], 1)
        n /= np.linalg.norm(n, axis=1, keepdims=True) + 1e-9
        self.name = name
        self.c = g[surf].astype(np.int32)
        self.n = n
        self.bias = ao[surf] + noise[surf] * fuzz[self.c] + flat[self.c] * 3
        self.p = (model.lo * S + idx + .5) - pivot          # voxel units, relative to the pivot
        self.pivot = pivot
        self.wiggle = None


class Ornament:
    def __init__(self, m, size=(240, 272), wiggles=None):
        self.model = M = Model(m)
        self.W, self.H = size
        names = M.names
        self.pal = np.zeros((len(names) + 1, 3)); self.dark = np.zeros_like(self.pal)
        fuzz = np.zeros(len(names) + 1, np.float32); flat = fuzz.copy(); self.gloss = np.zeros(len(names) + 1)
        mat = m.get("material", {})
        for n, c in m["palette"].items():
            i = M.col[n]
            self.pal[i] = to_lin(c)
            self.dark[i] = to_lin((c[0] * .34 + 10, c[1] * .24 + 5, c[2] * .34 + 15))
            fuzz[i] = mat.get("fur", {}).get(n, 0); self.gloss[i] = mat.get("gloss", {}).get(n, 0); flat[i] = n in mat.get("flat", [])
        total = np.zeros(M.shape, bool)
        for g in M.grids.values(): total |= g > 0
        ao = np.clip((.5 - box_blur(total, 8)) * .6, -.2, .12).astype(np.float32)
        rng = np.random.default_rng(3)
        sh = M.shape
        coarse = rng.random((sh[0] // 3 + 2, sh[1] // 3 + 2, sh[2] // 9 + 2)).astype(np.float32)
        noise = np.repeat(np.repeat(np.repeat(coarse, 3, 0), 3, 1), 9, 2)[:sh[0], :sh[1], :sh[2]]
        noise = box_blur(noise, 1); noise = (noise - noise.mean()) / (noise.std() + 1e-9)
        self.parts = []
        for p in m["parts"]:
            g = M.grids[p["name"]]
            thin = (g > 0).sum() < 6000
            part = Part(p["name"], g, M, np.array(p.get("pivot", (0, 0, 0)), float) * S, ao, noise, fuzz, flat, 1 if thin else 3)
            if wiggles and p["name"] in wiggles: part.wiggle = wiggles[p["name"]]
            self.parts.append(part)
        hang = m.get("hang") or {}
        pts = np.concatenate([q.p + q.pivot for q in self.parts])
        self.hang = np.array(hang.get("point", (0, 0, pts[:, 2].max() / S)), float) * S
        self.swing = math.radians(hang.get("swing_degrees", 4))
        self.sc = dict(SCENE); self.sc.update(m.get("scene") or {})
        self.glints = [np.array(g[:3], float) * S for g in m.get("glints", [])]
        # framing: fit the spinning model and the turntable
        zmin, zmax = pts[:, 2].min(), max(pts[:, 2].max(), self.hang[2])
        rad = np.hypot(pts[:, 0], pts[:, 1]).max()
        self.R = max(rad * .9, 24.0)
        self.floor = zmin - max(24.0, (zmax - zmin) * .25)
        reach = max(rad, self.R + 4.5)
        top = zmax * math.cos(EL) + reach * math.sin(EL)
        bot = self.floor * math.cos(EL) - reach * math.sin(EL)
        self.pix = max((top - bot) / (self.H * .9), 2 * reach / (self.W * .94))
        self.mid = (top + bot) / 2
        r = random.Random(7)
        self.stars = [(np.array((reach * r.uniform(.75, 1.15) * math.cos(a), reach * r.uniform(.75, 1.15) * math.sin(a), r.uniform(zmin, zmax + 12))),
                       r.choice((2, 3, 3, 4, 5)), i % 2, r.randrange(24)) for i, a in enumerate(r.uniform(0, math.tau) for _ in range(18))]
        self.glint_phase = [r.randrange(24) for _ in self.glints]

    def to_screen(self, P):
        sx = P[:, 0] / self.pix + self.W / 2
        sy = self.H / 2 - (P @ U - self.mid) / self.pix
        return sx, sy, P @ V

    def render(self, turn=0.0, phase=0.0, alpha=False, swing=True, tick=None):
        """turn: fraction of a full spin; phase: animation phase 0-1 (swing, wiggles); tick: twinkle clock in 12 fps frames."""
        W, H = self.W, self.H
        tick = int(round(turn * 48)) if tick is None else tick
        T = Rz(math.tau * turn)
        k = 1.0 if swing else 0.0
        SW = Ry(self.swing * k * .75 * math.sin(phase * math.tau + 1)) @ Rx(self.swing * k * math.sin(2 * phase * math.tau))
        depth = np.full(H * W, -np.inf); col = np.zeros((H * W, 3)); dark = np.zeros((H * W, 3)); filled = np.zeros(H * W, bool)
        yy, xx = np.divmod(np.arange(H * W), W)
        chk = ((xx + yy) % 2).astype(np.float64)
        for part in self.parts:
            O = np.eye(3)
            if part.wiggle:
                ax, deg, beats = part.wiggle
                O = AXIS[ax](math.radians(deg) * math.sin(beats * phase * math.tau))
            Mw = T @ SW
            P = ((part.p @ O.T) + part.pivot - self.hang) @ SW.T + self.hang
            P = P @ T.T
            N = part.n @ (Mw @ O).T
            sx, sy, d = self.to_screen(P)
            # each voxel covers about 1/pix pixels: splat it at a 3x3 spread of its footprint
            f = .42 / self.pix
            offs = [(a * f, b_ * f) for a in (-1, 0, 1) for b_ in (-1, 0, 1)]
            ix = np.concatenate([np.floor(sx + ox).astype(int) for ox, oy in offs])
            iy = np.concatenate([np.floor(sy + oy).astype(int) for ox, oy in offs])
            d, N, c, b = np.tile(d, 9), np.tile(N, (9, 1)), np.tile(part.c, 9), np.tile(part.bias, 9)
            ok = (ix >= 0) & (ix < W) & (iy >= 0) & (iy < H)
            ix, iy, d, N, c, b = ix[ok], iy[ok], d[ok], N[ok], c[ok], b[ok]
            pid = iy * W + ix
            order = np.argsort(d)
            pid, d, N, c, b = pid[order], d[order], N[order], c[order], b[order]
            win = d > depth[pid]
            pid, d, N, c, b = pid[win], d[win], N[win], c[win], b[win]
            lv = (N @ LIGHT) * .55 + .43 + b + (chk[pid] - .5) * .08
            tone = np.select([lv >= s for s in STEPS], range(4), 4)
            spec = ((N @ HALF) > .9) * self.gloss[c]
            rgb = self.pal[c] * TONES[tone] * (1 - spec[:, None]) + spec[:, None]
            depth[pid] = d; col[pid] = rgb; dark[pid] = self.dark[c]; filled[pid] = True
        # close single-pixel holes left by the splat
        D = depth.reshape(H, W); F = filled.reshape(H, W); Cc = col.reshape(H, W, 3); Dk = dark.reshape(H, W, 3)
        for _ in range(2):
            nb = [np.roll(F, s, a) for a in (0, 1) for s in (1, -1)]
            hole = ~F & (sum(n.astype(int) for n in nb) >= 3)
            if not hole.any(): break
            for a, s in ((1, 1), (1, -1), (0, 1), (0, -1)):
                fill = hole & np.roll(F, s, a)
                j = np.roll(np.arange(H * W).reshape(H, W), s, a)[fill]
                Cc[fill] = Cc.reshape(-1, 3)[j]; Dk[fill] = Dk.reshape(-1, 3)[j]; D[fill] = D.reshape(-1)[j]
                F = F | fill; hole &= ~fill
        # outlines: around the silhouette and where a nearer surface overlaps a farther one
        out = np.zeros((H, W), bool); ocol = np.zeros((H, W, 3))
        for a, s in ((1, 1), (1, -1), (0, 1), (0, -1)):
            nF = np.roll(F, s, a); nD = np.roll(D, s, a); nK = np.roll(Dk, s, a)
            edge = ~F & nF & ~out
            ocol[edge] = nK[edge]; out |= edge
            inner = F & nF & (np.where(F & nF, nD, 0) - np.where(F & nF, D, 0) > 6) & ~out
            ocol[inner] = Dk[inner]; out |= inner
        img = np.zeros((H, W, 3)); img[:] = to_lin(self.sc["background"])
        grid = (np.arange(H)[:, None] % 16 == 0) | (np.arange(W)[None, :] % 16 == 0)
        img[grid] = to_lin(self.sc["grid"])
        if not alpha:
            self._table(img, turn)
        img[F] = Cc[F]; img[out] = ocol[out]
        mask = F | out
        if not alpha:
            self._stars(img, T, SW, tick)
        o = to_8bit(img)
        a = (mask * 255).astype(np.uint8) if alpha else np.full((H, W), 255, np.uint8)
        return np.dstack([o, a])

    def _plane(self, z):
        X, Y = np.meshgrid(np.arange(self.W) + .5, np.arange(self.H) + .5)
        x = (X - self.W / 2) * self.pix
        up = (self.H / 2 - Y) * self.pix + self.mid
        y = (up - z * math.cos(EL)) / math.sin(EL)
        return x, y

    def _table(self, img, turn):
        R, F0, h = self.R, self.floor, 7.2
        chk = (np.add.outer(np.arange(self.H), np.arange(self.W)) % 2).astype(bool)
        x, y = self._plane(F0); r0 = np.hypot(x, y)
        x1, y1 = self._plane(F0 + h); r1 = np.hypot(x1, y1); th = (np.arctan2(y1, x1) - turn * math.tau) % math.tau
        side = (r0 < R) & (r1 >= R) & (y1 < 0)
        img[side & chk] = to_lin(self.sc["wall"]); img[side & ~chk] = to_lin(self.sc["wall_base"])
        top = r1 < R
        img[top & chk] = to_lin(self.sc["floor"])
        img[top & (r1 < R * .55)] = to_lin(self.sc["shadow"])
        img[top & (r1 >= R * .55) & (r1 < R * .66) & chk] = to_lin(self.sc["shadow"])
        ring = (r1 > R - 2.7) & (r1 < R + 1.5)
        seg = np.floor(th / (math.tau / 20)).astype(int) % 2
        img[ring & (seg == 0)] = to_lin(self.sc["rim"][0]); img[ring & (seg == 1)] = to_lin(self.sc["rim"][1])
        dot = ring & ((th % (math.tau / 5)) < .09)
        img[dot] = to_lin(self.sc["accent"])

    def _stars(self, img, T, SW, tick):
        seq = (1, 2, 2, 3, 3, 2, 2, 1)
        items = [(p, sz, self.sc["sparkles"][ci], ph) for p, sz, ci, ph in self.stars]
        for g, ph in zip(self.glints, self.glint_phase):
            items.append((T @ (self.hang + SW @ (g - self.hang)), 2, (255, 255, 255), ph))
        for p, sz, c, ph in items:
            k = (tick - ph) % 24
            if k >= len(seq): continue
            arm = max(1, round(seq[k] * sz / 3))
            sx, sy, _ = self.to_screen(p[None])
            cx, cy = int(sx[0]), int(sy[0])
            lc = to_lin(c)
            for dx in range(-arm, arm + 1):
                if 0 <= cy < self.H and 0 <= cx + dx < self.W: img[cy, cx + dx] = lc
            for dy in range(-arm, arm + 1):
                if 0 <= cy + dy < self.H and 0 <= cx < self.W: img[cy + dy, cx] = lc

    def slices(self, max_side=64):
        """Sprite stack: top-down slices (ground first) with the toon light baked in."""
        M = self.model
        rgb = np.zeros(M.shape + (3,)); occ = np.zeros(M.shape, bool)
        for g in M.grids.values():                          # solid interiors, mid tone
            m = g > 0
            rgb[m] = self.pal[g[m]] * TONES[1]; occ |= m
        for part in self.parts:                             # lit surfaces on top
            idx = np.round(part.p + part.pivot - M.lo * S - .5).astype(int)
            lv = (part.n @ LIGHT) * .5 + .5 + part.bias
            tone = np.select([lv >= s for s in STEPS], range(4), 4)
            rgb[idx[:, 0], idx[:, 1], idx[:, 2]] = self.pal[part.c] * TONES[tone]
            occ[idx[:, 0], idx[:, 1], idx[:, 2]] = True
        xs, ys, zs = (np.nonzero(occ.any(axis=t))[0] for t in ((1, 2), (0, 2), (0, 1)))
        # keep the spin axis (x = y = 0) in the middle of every slice
        ax0 = -M.lo[:2] * S
        half = int(max(abs(xs[0] - ax0[0]), abs(xs[-1] + 1 - ax0[0]), abs(ys[0] - ax0[1]), abs(ys[-1] + 1 - ax0[1]))) + 1
        k = max(1, math.ceil(2 * half / max_side))
        half = math.ceil(half / k) * k
        cx, cy = int(round(ax0[0])), int(round(ax0[1]))
        pad = ((max(0, half - cx), max(0, cx + half - M.shape[0])), (max(0, half - cy), max(0, cy + half - M.shape[1])), (0, 0))
        occ = np.pad(occ, pad); rgb = np.pad(rgb, pad + ((0, 0),))
        cx += pad[0][0]; cy += pad[1][0]
        occ = occ[cx - half:cx + half, cy - half:cy + half, zs[0]:zs[-1] + 1]; rgb = rgb[cx - half:cx + half, cy - half:cy + half, zs[0]:zs[-1] + 1]
        nz = math.ceil(occ.shape[2] / k) * k
        occ = np.pad(occ, ((0, 0), (0, 0), (0, nz - occ.shape[2]))); rgb = np.pad(rgb, ((0, 0), (0, 0), (0, nz - rgb.shape[2]), (0, 0)))
        X, Y, Z = occ.shape[0] // k, occ.shape[1] // k, nz // k
        o = occ.reshape(X, k, Y, k, Z, k).sum((1, 3, 5))
        c = (rgb * occ[..., None]).reshape(X, k, Y, k, Z, k, 3).sum((1, 3, 5)) / np.maximum(o, 1)[..., None]
        solid = o * 7 >= k ** 3
        strip = np.zeros((Y, X * Z, 4), np.uint8)
        for z in range(Z):
            s = strip[:, z * X:(z + 1) * X]
            s[..., :3] = to_8bit(c[:, ::-1, z].transpose(1, 0, 2))      # row 0 = back (+y): the front points down
            s[..., 3] = solid[:, ::-1, z].T * 255
        return strip, {"width": X, "height": Y, "slices": Z, "scale": k}
