"""Shared plush-ornament kit: every animal follows the hanging pixel puppy ornament.
Design coordinates follow the puppy script (rope axis at y = 6.5); shift() moves
everything so the rope (the spin axis) sits on x = y = 0 as the renderer expects."""
import math, random
YOFF = 6.5
BASE_PAL = {
    "pad": (70, 58, 64), "nose": (50, 40, 46), "eye": (40, 28, 38), "white": (255, 255, 255),
    "tongue": (246, 126, 138), "tongue_d": (214, 90, 110), "blush": (248, 160, 144), "mouth": (120, 70, 56),
    "red": (226, 52, 62), "red_d": (184, 34, 54), "snow": (250, 250, 255),
    "green": (44, 150, 84), "green_l": (104, 200, 112), "berry": (236, 44, 64),
    "gold": (252, 204, 72), "gold_d": (196, 134, 40), "rope_r": (228, 56, 66), "rope_w": (250, 244, 234),
}
def E(c, r, col, **kw): d = {"op": "ellipsoid", "center": list(c), "radius": r if isinstance(r, (int, float)) else list(r), "color": col}; d.update(kw); return d
def C(a, b, r, col, **kw): d = {"op": "capsule", "from": list(a), "to": list(b), "radius": r if isinstance(r, (int, float)) else list(r), "color": col}; d.update(kw); return d
def T(pts, r, col, **kw): d = {"op": "tube", "points": [list(p) for p in pts], "radius": r, "color": col}; d.update(kw); return d
def disk(x, z, r, col, depth=2, side="front"): return {"op": "surface", "side": side, "shape": "disk", "x": x, "z": z, "r": r, "color": col, "depth": depth}
def line(a, b, w, col, depth=2, side="front"): return {"op": "surface", "side": side, "shape": "line", "from": list(a), "to": list(b), "width": w, "color": col, "depth": depth}

def bez(P0, P1, P2, t): return tuple((1 - t) ** 2 * a + 2 * (1 - t) * t * b + t * t * c for a, b, c in zip(P0, P1, P2))

def hat(head_c, head_r, s=1.0, lean=0.0, tip=1):
    """Santa hat on a head (centre, radii). s scales it, tip = +1 curls right, -1 left."""
    cx, cy, cz = head_c; top = cz + head_r[2]
    P0 = (cx, cy + .5, top - 1.1 * s); P1 = (cx + (.5 + lean) * s * tip, cy + 1, top + 12.4 * s); P2 = (cx + 10.5 * s * tip, cy + 2, top + 5.9 * s)
    ops = []
    def seg(t0, t1, col, n=6):
        ts = [t0 + (t1 - t0) * i / (n - 1) for i in range(n)]
        pts = [bez(P0, P1, P2, t) for t in ts]; rr = [round((6.0 * (1 - t) + 1.3 * t) * s, 2) for t in ts]
        ops.append(T([[round(v, 2) for v in p] for p in pts], rr, col))
    seg(0, .5, "red", 8); seg(.5, .62, "red_d", 3); seg(.62, 1, "red", 6)
    BY, BZ = cy + .8, top - 1.6 * s
    ops.append(E((cx, BY, BZ), (6.2 * s, 5.9 * s, 1.3 * s), "snow"))
    rnd = random.Random(5)
    for a in [i / 26 * math.tau for i in range(26)]:
        r = (1.6 + .35 * rnd.random()) * s
        ops.append(E((round(cx + 6.3 * s * math.cos(a), 2), round(BY + 5.9 * s * math.sin(a), 2), round(BZ + .5 * rnd.random(), 2)), round(r, 2), "snow"))
    pc = (P2[0] + .8 * s * tip, P2[1], P2[2] - 1.4 * s)
    ops.append(E(pc, 2.3 * s, "snow"))
    for k in range(8):
        a = k / 8 * math.tau; e = (k % 3 - 1) * .7
        ops.append(E((round(pc[0] + 2 * s * math.cos(a) * math.cos(e), 2), round(pc[1] + 2 * s * math.sin(a) * math.cos(e), 2), round(pc[2] + 2 * s * math.sin(e), 2)), round((.9 + .25 * (k % 3)) * s, 2), "snow"))
    # holly on the brim, front-left
    hx, hy, hz = cx - 6.0 * s * tip, cy - 4.2 * s, BZ + 1.8 * s
    ops += [E((hx, hy, hz), (2.1 * s, .8 * s, 1.1 * s), "green"), E((hx - .3 * s, hy - .3 * s, hz + .2 * s), (1.2 * s, .5 * s, .5 * s), "green_l"),
            E((hx + 3.1 * s * tip, hy - 1.3 * s, hz + .4 * s), (2.0 * s, .8 * s, 1.1 * s), "green"), E((hx + 3.4 * s * tip, hy - 1.7 * s, hz + .6 * s), (1.1 * s, .5 * s, .5 * s), "green_l")]
    for d in [(1.4, -1.4, -.6), (2.1, -1.2, .6), (.8, -.9, .5)]:
        ops.append(E((hx + d[0] * s * tip, hy + d[1] * s, hz + d[2] * s), .85 * s, "berry"))
    return ops, (P2[0], P2[1], P2[2])

def harness(z1, z2, half_w, front_y, back_y, knot_z, top_z, bell, front_x=5.3, back_x=3.6, x_cross=0.0):
    """The puppy's candy-cane rope: two loops round the body, a cross between them,
    four straps up to a knot, one rope to the gold clasp, a green bow and a bell."""
    zc = (z1 + z2) / 2; kz = (z2 - z1) / 2 / half_w
    K = (0, YOFF, knot_z); TOP = (0, YOFF, top_z)
    ops = [{"op": "wrap", "of": "body", "rings": [{"axis": "z", "at": z1}, {"axis": "z", "at": z2}],
            "cross": [{"x": x_cross, "z": zc, "slope": round(1 / kz, 3)}], "within": {"z_above": z1 - .5, "z_below": z2 + .5}, "width": .42, "color": "rope_w"}]
    ops += [C((front_x, front_y, z2), K, .42, "rope_w", mirror="x"), C((back_x, back_y, z1), K, .42, "rope_w", mirror="x"),
            C(K, TOP, .45, "rope_w"), E(K, (1.1, 1.1, 1.0), "rope_w"), {"op": "twist", "color": "rope_r", "on": "rope_w"},
            E((2.0, YOFF + .9, knot_z + .4), (1.8, .8, 1.3), "green", mirror="x"), E((2.2, YOFF + 1.2, knot_z + .6), (.9, .5, .6), "green_l", mirror="x"),
            E((1.2, YOFF + 1.1, knot_z - 1.9), (.7, .6, 1.5), "green", mirror="x"), E((0, YOFF + 1.2, knot_z + .1), (.8, .7, .8), "red"),
            E(bell, 1.45, "gold"),
            {"op": "box", "min": [-1.3, YOFF - 1.3, top_z - 1.3], "max": [1.3, YOFF + 1.3, top_z + 1.1], "color": "gold"},
            {"op": "box", "min": [-1.3, YOFF - 1.3, top_z - 1.3], "max": [1.3, YOFF + 1.3, top_z - .6], "color": "gold_d", "mode": "paint"}]
    return ops

def shift(obj, dy=-YOFF):
    """Move every y coordinate so the rope sits on the spin axis."""
    if isinstance(obj, list): return [shift(o, dy) for o in obj]
    if not isinstance(obj, dict): return obj
    out = {}
    for k, v in obj.items():
        if k in ("center", "from", "to", "min", "max", "point") and isinstance(v, list) and len(v) == 3 and all(isinstance(x, (int, float)) for x in v):
            out[k] = [v[0], round(v[1] + dy, 3), v[2]]
        elif k == "points" and obj.get("op") == "tube":
            out[k] = [[p[0], round(p[1] + dy, 3), p[2]] for p in v]
        elif k in ("y_above", "y_below"): out[k] = v + dy
        elif k == "rings": out[k] = [dict(r, at=r["at"] + dy) if r["axis"] == "y" else r for r in v]
        elif k == "glints": out[k] = [[g[0], g[1] + dy, g[2], g[3]] for g in v]
        else: out[k] = shift(v, dy)
    return out

def model(name, pal, fur, parts, top_z, bounds, glints=(), gloss_extra=None):
    p = dict(BASE_PAL); p.update(pal)
    gloss = {"nose": .9, "eye": 1, "tongue": .5, "berry": 1, "gold": 1, "gold_d": 1}
    gloss.update(gloss_extra or {})
    m = {"name": name, "palette": {k: list(v) for k, v in p.items()},
         "material": {"fur": fur, "gloss": {k: v for k, v in gloss.items() if k in p}, "flat": ["white"]},
         "bounds": bounds, "parts": parts, "hang": {"point": [0, YOFF, top_z], "swing_degrees": 4},
         "scene": {"snow": False}, "glints": [list(g) for g in glints]}
    return shift(m)
