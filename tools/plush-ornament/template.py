"""One parametric plush ornament: the hanging pixel puppy's body, rope, bell and hat,
with species features switched on by a small spec dict."""
import math
from kit import E, C, T, disk, line, hat, harness, model, YOFF

def animal(sp):
    g = lambda k, d=None: sp.get(k, d)
    pal = {"fur": g("fur"), "fur_d": g("fur_d"), "fur_l": g("fur_l"), "ear": g("ear", g("fur_d")), "inner": g("inner", (240, 170, 170))}
    pal.update(g("pal", {}))
    fur = {"fur": .10, "fur_d": .10, "fur_l": .10, "ear": .10, "snow": .07}
    fur.update(g("fuzz", {}))
    # ---------------- body (sitting plush) ----------------
    bs = g("body_s", 1.0)
    B = [E((0, 2, 15), (6.5 * bs, 7 * bs, 9), "fur"), E((0, 1, 19), (5.6 * bs, 5.6 * bs, 5.5), "fur")]
    leg = g("leg", "fur"); paw = g("paw", "fur_l")
    B += [E((5.5 * bs, 4, 10.5), (4.3, 5.6, 4.7), leg, mirror="x"),
          E((7.0 * bs, -3.4, 8.2), (2.6, 3.7, 2.5), paw, mirror="x"),
          E((3.2, -4.5, 12.5), (2.3, 2.6, 6.5), g("arm", leg), mirror="x"),
          E((3.2, -6.3, 7.6), (2.7, 3.4, 2.0), paw, mirror="x")]
    if g("chest", True):
        B += [E((0, -3.2, 14.5), (3.6, 3.2, 5.5), g("chest_col", "fur_l"), mode="paint"),
              E((0, -4.9, 17.2), (2.6, 1.5, 2.3), g("chest_col", "fur_l")), E((2.0, -4.6, 18.2), (1.8, 1.4, 1.8), g("chest_col", "fur_l"), mirror="x"),
              E((0, -4.9, 15.2), (1.6, 1.3, 1.7), g("chest_col", "fur_l"))]
    B += g("body_extra", [])
    if g("pads", True):
        B += [disk(7.3 * bs, 8.2, 1.55, g("pad_col", "pad"), 3), disk(-7.3 * bs, 8.2, 1.55, g("pad_col", "pad"), 3)]
    if g("toes", True):
        for s in (-1, 1):
            for o in (-.85, .85):
                B.append(line((s * 3.2 + o, 5.9), (s * 3.2 + o, 7.9), .4, "fur_d"))
    B += g("body_paint", [])
    # ---------------- neck + head ----------------
    nz = g("neck", 0.0)                       # extra height of the head (long necks)
    hr = g("head_r", (7.4, 6.8, 6.6)); hx, hy, hz = 0, -3 + g("head_dy", 0), 26.5 + nz
    Hc = (hx, hy, hz)
    H = []
    if nz:
        H.append(T([(0, 0.5, 20), (0, -1.5, 20 + nz * .5), (0, hy + 1.5, hz - 2)], [[3.6, 3.6, 3.6], [3.0, 3.0, 3.0], [3.2, 3.2, 3.2]], "fur"))
    H.append(E(Hc, hr, g("head_col", "fur")))
    if g("cheeks", True):
        H += [E((5.8 * hr[0] / 7.4, hy - 1.5, hz - 3.1), (2.7, 2.6, 2.4), g("cheek_col", g("head_col", "fur")), mirror="x"),
              E((6.6 * hr[0] / 7.4, hy - .6, hz - 4.1), (1.5, 1.6, 1.5), g("cheek_col", g("head_col", "fur")), mirror="x")]
    fy = hy - hr[1]                            # front of the face
    mz = g("muzzle", "dog")
    ex, ez, er = g("eye", (3.7, hz + .7, 1.0))
    if mz == "dog":
        H += [E((0, hy - 6, hz - 2.2), (3.9, 3.6, 3.0), g("muzzle_col", "fur_l")),
              E((0, hy - 9.3, hz - .8), (1.8, 1.2, 1.4), "nose")]
        nfz = hz - 2.2; mfy = hy - 9.4
    elif mz == "long":                         # horse, deer, giraffe, alpaca
        H += [E((0, hy - 5.8, hz - 2.4), (3.6, 4.2, 3.0), g("muzzle_col", "fur_l")),
              E((1.3, hy - 9.6, hz - 1.7), .6, "nose", mirror="x")]
        nfz = hz - 2.5
    elif mz == "short":                        # cats, bears, mice: small round snout
        H += [E((0, hy - 5.6, hz - 2.4), (3.1, 2.4, 2.2), g("muzzle_col", "fur_l")),
              E((0, hy - 7.9, hz - 1.5), (1.1, .7, .8), "nose")]
        nfz = hz - 2.4
    elif mz == "snout":                        # pig
        H += [{"op": "capsule", "from": [0, hy - 6, hz - 2.2], "to": [0, hy - 8.4, hz - 2.2], "radius": [2.6, 1, 2.0], "color": "inner"},
              E((.9, hy - 9.3, hz - 2.2), (.45, .5, .6), "nose", mirror="x")]
        nfz = hz - 2.2
    elif mz == "beak":
        H += [E((0, hy - 6.6, hz - 1.8), (2.4, 2.2, 1.2), "beak"), E((0, hy - 6.4, hz - 2.9), (1.9, 1.8, .8), "beak_d")]
        nfz = hz - 2
    elif mz == "flat":                         # monkey, koala face
        H += g("face_ops", [])
        nfz = hz - 2
    H += g("head_extra", [])
    H += g("face_under", [])
    # eyes + blush + mouth
    H += [disk(ex, ez, er, "eye", 3), disk(-ex, ez, er, "eye", 3), disk(ex - .35, ez + .4, .36, "white", 1), disk(-ex - .35, ez + .4, .36, "white", 1)]
    if g("blush", True):
        bx, bz = g("blush_at", (6.1, hz - 1.7))
        H += [disk(bx, bz, .9, "blush"), disk(-bx, bz, .9, "blush")]
    if mz == "dog":
        H += [line((0, hz - 3.5), (0, hz - 1.7), .44, "mouth"), line((-2.4, hz - 3.2), (0, hz - 4.0), .44, "mouth"), line((2.4, hz - 3.2), (0, hz - 4.0), .44, "mouth")]
        if g("tongue", True):
            H += [E((0, hy - 8.9, hz - 4.5), (1.2, .9, 1.5), "tongue")]
    elif mz in ("short", "long"):
        mzz = nfz - (1.0 if mz == "short" else 1.4)
        H += [line((0, mzz + .7), (0, mzz), .4, "mouth"), line((-1.3, mzz + .2), (0, mzz - .3), .4, "mouth"), line((1.3, mzz + .2), (0, mzz - .3), .4, "mouth")]
    H += g("face_paint", [])
    # ---------------- ears ----------------
    et = g("ears", "floppy"); EL = []
    if et == "floppy":
        EL = [E((7.8, hy + .5, hz - 2.2), (1.8, 3.7, 5.4), "ear"), E((8.1, hy + .1, hz - 6.1), (1.6, 2.7, 1.9), "ear"), E((8.0, hy + 1.4, hz - 6.5), (1.3, 1.6, 1.5), "fur_d")]
        piv = (7, hy + .5, hz + 2)
    elif et == "round":
        r = g("ear_r", 2.6); ax, az = g("ear_at", (5.4, hz + 5.0))
        EL = [E((ax, hy + .8, az), (r, 1.3, r), "ear"), E((ax, hy - .1, az - .2), (r * .55, .6, r * .55), "inner")]
        piv = (ax, hy + .8, az - r)
    elif et == "point":
        ax, az = g("ear_at", (4.6, hz + 4.6)); h = g("ear_h", 5.0)
        EL = [C((ax, hy + .8, az), (ax + 1.0, hy + .8, az + h), (2.4, 1.2, 1.2), "ear", radius_end=(.4, .4, .4)),
              C((ax + .1, hy - .1, az + .2), (ax + .9, hy - .2, az + h - 1.4), (1.3, .5, .6), "inner", radius_end=(.3, .3, .3))]
        piv = (ax, hy + .8, az)
    elif et == "long":                         # rabbit
        ax, az = g("ear_at", (3.2, hz + 5)); h = g("ear_h", 12)
        EL = [C((ax, hy + 1.2, az), (ax + 2.2, hy + 1.2, az + h), (1.9, 1.3, 1.9), "ear", radius_end=(1.6, 1.1, 1.6)),
              C((ax + .2, hy + .1, az + 1.5), (ax + 2.0, hy + .0, az + h - .8), (1.0, .4, 1.0), "inner", radius_end=(.8, .4, .8))]
        piv = (ax, hy + 1.2, az)
    elif et == "side":                         # cow, deer, giraffe: leaf ears sticking out sideways
        ax, az = g("ear_at", (7.0, hz + 2.4)); L = g("ear_len", 4.4)
        EL = [C((ax - .5, hy + 1.2, az), (ax + L, hy + 1.2, az + .6), (1.6, 1.0, 2.0), "ear", radius_end=(.7, .7, 1.0)),
              C((ax + .3, hy + .4, az), (ax + L - .6, hy + .4, az + .5), (1.0, .45, 1.2), "inner", radius_end=(.4, .4, .5))]
        piv = (ax - .5, hy + 1.2, az)
    elif et == "flap":                         # elephant
        EL = [E((8.6, hy + 2.0, hz - 1.2), (2.0, 4.8, 6.6), "ear"), E((8.0, hy + .5, hz - 1.4), (1.4, 3.4, 5.0), "inner")]
        piv = (6.8, hy + 2.0, hz + 1)
    elif et == "none":
        EL = []; piv = (0, 0, 0)
    EL += g("ear_extra", [])
    # ---------------- hat ----------------
    hs = g("hat_s", 1.0)
    HAT, tipp = hat((0, hy + g("hat_dy", 0), hz + g("hat_dz", 0)), hr, hs, tip=g("hat_tip", 1))
    HAT += g("hat_extra", [])
    # ---------------- tail ----------------
    tt = g("tail", "dog"); TL = []
    tp = (0, 8.5, 9)
    if tt == "dog":
        for k in range(1):
            TL.append(T([(0, 8.5, 9), (0, 12, 10.3), (0, 15.5, 14)], [[2.0, 2.2, 2.2], [1.6, 1.8, 1.8], [1.3, 1.4, 1.4]], "fur"))
        TL += [E((0, 15.2, 13.8), (1.2, 1.5, 1.6), "fur_l")]
    elif tt == "ball":
        TL = [E((0, 9.5, 9.5), g("tail_r", 2.6), g("tail_col", "fur_l"))]
    elif tt == "thin":                         # cow, lion, zebra, giraffe: rope tail with a tuft
        TL = [T([(0, 8.5, 11), (0, 11.5, 9), (0, 12.8, 5.5)], .55, g("tail_col", "fur")), E((0, 13.0, 4.6), (1.3, 1.3, 1.8), g("tuft", "fur_d"))]
    elif tt == "bushy":                        # fox, squirrel, red panda, raccoon
        big = g("tail_big", 1.0)
        TL = [T([(0, 8.5, 9), (0, 13, 10), (0, 15.5, 15), (0, 14.5, 20 * big)], [[2.2, 2.2, 2.2], [3.2 * big] * 3, [3.4 * big] * 3, [2.4 * big] * 3], g("tail_col", "fur"))]
        if g("tail_tip"): TL.append({"op": "region", "z_above": 18 * big, "color": g("tail_tip")})
        for z in g("tail_rings", []): TL.append(E((0, 14.6, z), (3.8 * big, 3.8 * big, .9), g("ring_col", "fur_d"), mode="paint"))
    elif tt == "curl":                         # pig
        TL = [T([(0, 8.5, 12), (0, 10.5, 12.8), (1.2, 11.2, 14.2), (0, 10.4, 15), (-.8, 10.2, 13.6)], .55, g("tail_col", "fur"))]
    elif tt == "flat":                         # penguin / chick little tail
        TL = [E((0, 8.8, 8.0), (2.6, 2.0, 1.2), g("tail_col", "fur_d"))]
    elif tt == "short":
        TL = [C((0, 8.5, 10), (0, 11, 9.5), 1.4, g("tail_col", "fur"), radius_end=.9)]
    TL += g("tail_extra", [])
    # ---------------- rope ----------------
    knot = g("knot_z", 36 + nz * .55)
    top = max(tipp[2] + 6, hz + hr[2] + 13 * hs) + g("top_dz", 0)
    R = harness(12.6, 19.6, 6.3, 3.0, 8.2, knot, round(top, 2), (0, -6.3, 16.1))
    parts = [{"name": "body", "ops": B}, {"name": "head", "ops": H}, {"name": "hat", "ops": HAT}]
    if EL:
        parts.append({"name": "ear_r", "pivot": list(piv), "ops": EL})
        parts.append({"name": "ear_l", "pivot": [-piv[0], piv[1], piv[2]], "ops": [flipx(o) for o in EL]})
    if TL:
        parts.append({"name": "tail", "pivot": list(tp), "ops": TL})
    parts.append({"name": "rope", "ops": R})
    zmax = top + 3
    bounds = {"min": [-g("half_w", 19), -14 + min(0, g("head_dy", 0)) - g("front_extra", 0), 3], "max": [g("half_w", 19), 22 + YOFF, zmax]}
    return model(sp["name"], pal, fur, parts, round(top - .3, 2), bounds,
                 glints=[(-ex - .35, fy - .2, ez + .4, 2), (0, -7.8, 16.4, 3), (0, YOFF - 1.5, top + .2, 3)])

def flipx(o):
    o = dict(o)
    if o.get("op") == "surface":
        if "x" in o and isinstance(o["x"], (int, float)): o["x"] = -o["x"]
        if "from" in o: o["from"] = [-o["from"][0], o["from"][1]]; o["to"] = [-o["to"][0], o["to"][1]]
        return o
    for k in ("center", "from", "to"):
        if k in o: o[k] = [-o[k][0], o[k][1], o[k][2]]
    if "points" in o: o["points"] = [[-p[0], p[1], p[2]] for p in o["points"]]
    if o.get("op") == "surface":
        if "x" in o and isinstance(o["x"], (int, float)): o["x"] = -o["x"]
        if "from" in o: o["from"] = [-o["from"][0], o["from"][1]]; o["to"] = [-o["to"][0], o["to"][1]]
    if "rotate" in o: o["rotate"] = [o["rotate"][0], -o["rotate"][1], -o["rotate"][2]]
    return o
