import math, random
from kit import E, C, T, disk, line
from template import animal
HY, HZ = -3, 26.5
A = {}

def spots(col, n, seed, r=1.5, front=False, zr=(8, 23), body=((0, 2, 15), (6.6, 7.1, 9.1))):
    rnd = random.Random(seed); out = []
    (cx, cy, cz), (rx, ry, rz) = body
    while len(out) < n:
        th = rnd.uniform(0, math.tau); ph = rnd.uniform(-1.2, 1.2)
        x, y, z = cx + rx * math.cos(ph) * math.cos(th), cy + ry * math.cos(ph) * math.sin(th), cz + rz * math.sin(ph)
        if not front and y < -2: continue
        if not zr[0] < z < zr[1]: continue
        rr = r * rnd.uniform(.75, 1.25)
        out.append(E((round(x, 2), round(y, 2), round(z, 2)), (rr, rr, rr * 1.1), col, mode="paint"))
    return out

def stripes(col, zs, w=.55, front=False):
    """Tiger/zebra bands over the back and flanks (and the chest when front)."""
    out = []
    for i, z in enumerate(zs):
        out.append(E((0, 2 if front else 4.5, z), (9, 10 if front else 8, w), col, mode="paint", rotate=[(-14 if i % 2 else 10), 0, 0]))
    return out

def head_stripes(col, hz=HZ, hy=HY):
    return [line((0, hz + 4.5), (0, hz + 6.6), .7, col, 2), line((-1.6, hz + 4.3), (-1.2, hz + 6.2), .55, col, 2), line((1.6, hz + 4.3), (1.2, hz + 6.2), .55, col, 2)]

def antlers(col, hz, hy, big=False):
    k = 1.5 if big else 1.0
    ops = [C((3.3, hy + 1, hz + 4.8), (5.8 * k, hy + 1, hz + 8 + 3 * k), .6, col, mirror="x", radius_end=.45),
           C((4.6 * k, hy + 1, hz + 6.5 + 1.5 * k), (7.4 * k, hy + 1, hz + 7.2 + 1.5 * k), .45, col, mirror="x"),
           C((5.3 * k, hy + 1, hz + 7.6 + 2.3 * k), (4.2 * k, hy + .5, hz + 9.5 + 3.4 * k), .4, col, mirror="x")]
    if big:
        ops += [C((6.6, hy + 1, hz + 11.6), (9.5, hy + 1.4, hz + 13.4), .45, col, mirror="x")]
    return ops

A["puppy"] = dict(name="Golden puppy", fur=(238, 216, 170), fur_d=(212, 184, 134), fur_l=(250, 238, 206), ear=(214, 182, 128))

nz = 10
A["giraffe"] = dict(name="Giraffe", fur=(244, 202, 104), fur_d=(200, 146, 62), fur_l=(252, 238, 200), ear=(244, 202, 104), pal={"spot": (186, 112, 50), "ossi": (130, 84, 52)},
    neck=nz, head_r=(6.2, 6.4, 5.8), muzzle="long", ears="side", ear_at=(5.8, HZ + nz + 2.0), ear_len=4.0, tail="thin", tuft="spot",
    body_paint=spots("spot", 16, 3, 1.5, front=True, zr=(9, 22)),
    head_extra=[C((2.6, HY + 1.4, HZ + nz + 4.2), (3.6, HY + 1.6, HZ + nz + 8.6), .75, "fur_d", mirror="x"), E((3.6, HY + 1.6, HZ + nz + 9.0), 1.15, "ossi", mirror="x")]
        + spots("spot", 7, 9, 1.2, front=True, zr=(21, 33), body=((0, -1.5, HZ + nz * .45), (3.4, 3.4, 8))),
    hat_s=.62, hat_dy=1.5, hat_tip=-1, half_w=19)

A["deer"] = dict(name="Sika deer", fur=(204, 128, 74), fur_d=(156, 90, 52), fur_l=(250, 234, 210), ear=(204, 128, 74), pal={"spot": (252, 242, 224), "antler": (232, 208, 160)},
    head_r=(6.8, 6.4, 6.2), muzzle="long", ears="side", ear_len=4.8, tail="ball", tail_r=2.0,
    body_paint=spots("spot", 14, 4, 1.0, zr=(12, 23)), head_extra=antlers("antler", HZ, HY), hat_s=.66, hat_dy=.6)

A["rabbit"] = dict(name="White bunny", fur=(250, 248, 246), fur_d=(222, 214, 218), fur_l=(255, 255, 255), ear=(250, 248, 246), inner=(246, 172, 186),
    pal={"nose": (232, 120, 146)}, muzzle="short", ears="long", ear_at=(3.6, HZ + 4.2), ear_h=11, tail="ball", tail_r=2.8, hat_s=.6, hat_dy=1.0, hat_dz=.5, top_dz=4)

A["panda"] = dict(name="Panda", fur=(246, 246, 240), fur_d=(214, 214, 214), fur_l=(255, 255, 255), ear=(44, 40, 52), inner=(44, 40, 52), pal={"blk": (44, 40, 52)},
    leg="blk", arm="blk", paw="blk", pad_col="fur_l", toes=False, chest=False, muzzle="short",
    ears="round", ear_r=2.7, ear_at=(5.6, HZ + 5.0), tail="ball", tail_r=2.0, tail_col="fur",
    body_paint=[E((0, 1.5, 19.5), (7.2, 7.2, 2.6), "blk", mode="paint")],
    face_under=[E((3.4, HY - 5.4, HZ + .4), (1.9, 1, 2.4), "blk", mirror="x", rotate=[0, -25, 0])], hat_s=.8)

A["elephant"] = dict(name="Baby elephant", fur=(170, 180, 200), fur_d=(134, 142, 164), fur_l=(200, 208, 224), ear=(170, 180, 200), inner=(234, 178, 190), pal={"tusk": (252, 246, 230)},
    muzzle="flat", ears="flap", tail="thin", tuft="fur_d",
    face_ops=[T([(0, HY - 5.2, HZ - 1.2), (0, HY - 8.2, HZ - 3.6), (0, HY - 9.6, HZ - 6.8), (0, HY - 11.4, HZ - 6.2)], [[2.5] * 3, [2.0] * 3, [1.6] * 3, [1.4] * 3], "fur"),
              E((0, HY - 12, HZ - 5.9), (1.2, .6, 1.2), "fur_d"),
              C((2.6, HY - 5.6, HZ - 3.6), (3.0, HY - 7.6, HZ - 4.4), .6, "tusk", mirror="x", radius_end=.4)],
    blush_at=(5.0, HZ - 1.8), hat_s=.85)

A["lion"] = dict(name="Lion cub", fur=(240, 186, 96), fur_d=(204, 144, 66), fur_l=(252, 232, 186), ear=(240, 186, 96), inner=(252, 220, 170), pal={"mane": (198, 104, 50), "mane_l": (222, 134, 62)},
    fuzz={"mane": .12, "mane_l": .12}, muzzle="short", ears="round", ear_r=2.0, ear_at=(5.4, HZ + 5.6), tail="thin", tuft="mane",
    head_extra=[E((0, HY + 2.6, HZ - .4), (10, 4.2, 9.4), "mane")] + [E((round(8.6 * math.cos(a), 2), HY + 1.2, round(HZ - .4 + 8.2 * math.sin(a), 2)), 2.3, "mane_l" if i % 2 else "mane") for i, a in enumerate([k / 14 * math.tau for k in range(14)])],
    half_w=20, hat_s=.85, hat_dy=-.5)

A["tiger"] = dict(name="Tiger cub", fur=(246, 152, 58), fur_d=(204, 104, 38), fur_l=(252, 246, 234), ear=(246, 152, 58), inner=(252, 246, 234), pal={"stripe": (52, 40, 48)},
    muzzle="short", ears="round", ear_r=2.1, ear_at=(5.6, HZ + 5.2), tail="thin", tuft="stripe",
    body_paint=stripes("stripe", [11, 14.5, 18, 21.5], .5), muzzle_col="fur_l", cheek_col="fur_l", face_paint=head_stripes("stripe") + [line((7.2, HZ + 1.8), (5.0, HZ + 1.2), .6, "stripe"), line((-7.2, HZ + 1.8), (-5.0, HZ + 1.2), .6, "stripe"), line((7.2, HZ - .2), (5.4, HZ - .2), .6, "stripe"), line((-7.2, HZ - .2), (-5.4, HZ - .2), .6, "stripe")], hat_s=.85)

A["cow"] = dict(name="Dairy cow", fur=(250, 247, 238), fur_d=(214, 210, 204), fur_l=(255, 255, 255), ear=(52, 48, 58), inner=(240, 170, 176), pal={"spot": (52, 48, 58), "horn": (236, 220, 170), "nose": (150, 82, 96)},
    muzzle="snout", head_r=(7.2, 6.6, 6.4), ears="side", tail="thin", tuft="spot", pal_inner=True,
    body_paint=spots("spot", 9, 7, 2.4, front=False), face_under=[E((-4.0, HY - 5.0, HZ + 1.4), (2.0, 1.2, 1.9), "spot")],
    head_extra=[C((4.0, HY + .6, HZ + 4.8), (5.4, HY + .6, HZ + 7.2), .8, "horn", mirror="x", radius_end=.5)], hat_s=.75, hat_dy=1)
A["cow"]["pal"]["inner"] = (246, 176, 184)

A["pig"] = dict(name="Piglet", fur=(248, 184, 190), fur_d=(224, 142, 156), fur_l=(252, 208, 212), ear=(248, 184, 190), inner=(236, 138, 156),
    pal={"nose": (196, 90, 112)}, muzzle="snout", ears="point", ear_at=(4.8, HZ + 4.4), ear_h=3.6, tail="curl", chest_col="fur_l", hat_s=.85, blush=False)

A["sheep"] = dict(name="Fluffy sheep", fur=(250, 248, 238), fur_d=(222, 218, 204), fur_l=(255, 253, 246), ear=(232, 204, 178), inner=(246, 186, 180),
    pal={"face": (236, 210, 184)}, fuzz={"fur": .16, "fur_l": .14}, head_col="face", cheek_col="face", muzzle="short", muzzle_col="face",
    leg="face", arm="face", paw="face", ears="side", ear_len=3.6, tail="ball", tail_r=2.2, chest=False,
    body_extra=[E((round(6.2 * math.cos(a), 2), round(2 + 6.8 * math.sin(a), 2), z), 2.6, "fur") for z in (12, 17, 21) for a in [k / 9 * math.tau + z for k in range(9)]],
    head_extra=[E((x, HY - 2.5, HZ + 5.6), 2.2, "fur") for x in (-3, 0, 3)], hat_s=.85, hat_dz=.6, half_w=20)

A["cat"] = dict(name="Tabby cat", fur=(178, 182, 196), fur_d=(138, 142, 158), fur_l=(255, 252, 248), ear=(178, 182, 196), inner=(250, 186, 186), pal={"stripe": (112, 114, 132), "nose": (232, 120, 140)},
    muzzle="short", ears="point", tail="thin", tuft="stripe", body_paint=stripes("stripe", [12, 16, 20], .6), face_paint=head_stripes("stripe"), hat_s=.8, hat_dy=.5)

A["fox"] = dict(name="Red fox", fur=(240, 128, 54), fur_d=(198, 92, 38), fur_l=(255, 248, 238), ear=(240, 128, 54), inner=(255, 248, 238), pal={"sock": (82, 58, 56)},
    muzzle="long", muzzle_col="fur_l", ears="point", ear_h=6, ear_at=(4.6, HZ + 4.4), leg="fur", arm="sock", paw="sock", pad_col="fur_d",
    tail="bushy", tail_tip="fur_l", tail_big=1.1, hat_s=.75, hat_dy=.5, cheek_col="fur_l")

A["bear"] = dict(name="Brown bear", fur=(176, 118, 76), fur_d=(134, 86, 54), fur_l=(230, 196, 158), ear=(176, 118, 76), inner=(230, 196, 158),
    muzzle="short", ears="round", ear_r=2.4, tail="ball", tail_r=2.0, tail_col="fur", hat_s=.85)

A["polar"] = dict(name="Polar bear", fur=(246, 247, 244), fur_d=(208, 216, 228), fur_l=(255, 255, 255), ear=(246, 247, 244), inner=(214, 222, 236),
    muzzle="short", ears="round", ear_r=2.2, tail="ball", tail_r=2.0, tail_col="fur", hat_s=.85, pad_col="nose")

A["koala"] = dict(name="Koala", fur=(170, 176, 190), fur_d=(130, 136, 152), fur_l=(236, 236, 240), ear=(170, 176, 190), inner=(246, 246, 250),
    muzzle="flat", ears="round", ear_r=3.6, ear_at=(7.4, HZ + 3.6), tail="none", face_ops=[E((0, HY - 6.8, HZ - 1.6), (1.7, 1.4, 2.5), "nose")], hat_s=.8, half_w=21)

A["monkey"] = dict(name="Little monkey", fur=(152, 98, 66), fur_d=(112, 70, 46), fur_l=(242, 210, 176), ear=(152, 98, 66), inner=(242, 210, 176),
    muzzle="flat", ears="round", ear_r=2.4, ear_at=(7.6, HZ + .5), tail="thin", tuft="fur",
    face_ops=[E((0, HY - 4.4, HZ - .8), (5.2, 3.2, 4.8), "fur_l"), E((0, HY - 6.4, HZ - 2.6), (3.2, 2.2, 2.2), "fur_l"), E((.8, HY - 8.5, HZ - 2.0), .45, "nose", mirror="x")],
    face_paint=[line((-1.3, HZ - 3.6), (1.3, HZ - 3.6), .45, "mouth")], eye=(2.3, HZ + .4, 1.0), blush_at=(4.4, HZ - 2.0), hat_s=.85)

A["raccoon"] = dict(name="Raccoon", fur=(156, 156, 166), fur_d=(96, 94, 106), fur_l=(244, 244, 246), ear=(156, 156, 166), inner=(244, 244, 246), pal={"mask": (60, 56, 68)},
    muzzle="short", ears="point", ear_h=3.6, tail="bushy", tail_rings=[11.5, 15, 18.5], ring_col="mask",
    face_under=[E((3.8, HY - 5.2, HZ + .6), (2.8, 1.2, 1.7), "mask", mirror="x")], face_paint=[line((0, HZ + 3.4), (0, HZ + 6), .9, "fur_d")], hat_s=.8)

A["redpanda"] = dict(name="Red panda", fur=(214, 98, 46), fur_d=(156, 62, 36), fur_l=(252, 242, 228), ear=(214, 98, 46), inner=(252, 242, 228), pal={"blk": (64, 40, 42)},
    leg="blk", arm="blk", paw="blk", chest_col="blk", muzzle="short", ears="point", ear_h=3.8, tail="bushy", tail_rings=[11.5, 15, 18.5], ring_col="fur_d",
    face_under=[E((3.6, HY - 5.6, HZ + 2.8), (1.6, 1, 1.2), "fur_l", mirror="x"), E((5.2, HY - 4.4, HZ - 3), (2.2, 1.2, 2), "fur_l", mirror="x")], hat_s=.8)

A["zebra"] = dict(name="Zebra", fur=(250, 250, 248), fur_d=(214, 214, 220), fur_l=(255, 255, 255), ear=(250, 250, 248), inner=(60, 56, 68), pal={"stripe": (48, 44, 56), "snoutz": (120, 116, 132)},
    muzzle="long", muzzle_col="snoutz", ears="side", ear_len=4.2, tail="thin", tuft="stripe", leg="fur", paw="stripe", pad_col="fur_d",
    body_paint=stripes("stripe", [10, 12.8, 15.6, 18.4, 21.2], .55, front=True),
    head_extra=[C((0, HY + 1, HZ + 6.2), (0, HY + 6.2, HZ - 1.2), (1.1, 1.6, 1.6), "stripe")],
    face_paint=head_stripes("stripe") + [line((6.4, HZ + 2), (4.6, HZ + 1.2), .5, "stripe"), line((-6.4, HZ + 2), (-4.6, HZ + 1.2), .5, "stripe")], hat_s=.75, hat_dy=-.5)
A["zebra"]["pal"]["nose"] = (130, 126, 140)

A["hippo"] = dict(name="Hippo", fur=(178, 154, 196), fur_d=(140, 116, 160), fur_l=(240, 186, 196), ear=(178, 154, 196), inner=(240, 186, 196),
    muzzle="flat", ears="round", ear_r=1.6, ear_at=(5.0, HZ + 5.6), tail="short",
    face_ops=[E((0, HY - 5.6, HZ - 3.0), (5.6, 4.0, 3.8), "fur"), E((1.9, HY - 9.4, HZ - 1.6), (.7, .5, .5), "fur_d", mirror="x"), E((0, HY - 6, HZ - 5.6), (4.2, 3.2, 1.2), "fur_l", mode="paint")],
    eye=(3.6, HZ + 2.4, .95), blush_at=(5.8, HZ - .4), hat_s=.85, cheeks=False)

A["hamster"] = dict(name="Hamster", fur=(244, 182, 104), fur_d=(214, 146, 76), fur_l=(255, 250, 242), ear=(244, 182, 104), inner=(250, 186, 186), pal={"nose": (232, 120, 146)},
    muzzle="short", ears="round", ear_r=1.8, ear_at=(5.2, HZ + 5), tail="none", cheek_col="fur_l", chest_col="fur_l", hat_s=.85,
    head_extra=[E((5.6, HY - 2.6, HZ - 2.6), (2.8, 2.4, 2.6), "fur_l", mirror="x")])

A["mouse"] = dict(name="Little mouse", fur=(196, 196, 206), fur_d=(156, 156, 170), fur_l=(246, 246, 250), ear=(196, 196, 206), inner=(248, 180, 192), pal={"nose": (232, 120, 146), "tailp": (246, 176, 186)},
    muzzle="short", ears="round", ear_r=3.5, ear_at=(6.4, HZ + 4.2), tail="thin", tail_col="tailp", tuft="tailp", hat_s=.75, half_w=20)

A["squirrel"] = dict(name="Squirrel", fur=(206, 124, 62), fur_d=(160, 90, 44), fur_l=(252, 236, 210), ear=(206, 124, 62), inner=(252, 236, 210),
    muzzle="short", ears="point", ear_h=4.6, tail="bushy", tail_big=1.35, tail_col="fur", hat_s=.75, top_dz=1)

A["alpaca"] = dict(name="Alpaca", fur=(248, 238, 218), fur_d=(222, 206, 176), fur_l=(255, 250, 240), ear=(232, 212, 180), inner=(246, 196, 186), pal={"face": (236, 218, 190)},
    fuzz={"fur": .16}, neck=7, head_r=(6.0, 5.8, 5.6), muzzle="long", muzzle_col="face", ears="point", ear_h=4.4, ear_at=(3.6, HZ + 7 + 4.2), tail="ball", tail_r=2.4,
    head_extra=[E((x, HY - 1.6, HZ + 7 + 4.6), 2.2, "fur") for x in (-2.4, 0, 2.4)] + [E((0, -1.2, 22 + k * 2.2), (4.2, 4.2, 1.8), "fur") for k in range(4)],
    hat_s=.6, hat_dz=1.2, hat_tip=-1)

A["reindeer"] = dict(name="Reindeer", fur=(156, 104, 70), fur_d=(116, 74, 50), fur_l=(238, 218, 192), ear=(156, 104, 70), inner=(238, 218, 192), pal={"antler": (226, 196, 150), "nose": (232, 54, 66)},
    muzzle="long", ears="side", ear_len=4.2, tail="ball", tail_r=2.0, head_extra=antlers("antler", HZ, HY, big=True), hat_s=.62, hat_dy=.6, half_w=21,
    gloss_nose=True)

A["penguin"] = dict(name="Penguin", fur=(56, 62, 84), fur_d=(40, 44, 62), fur_l=(250, 250, 250), pal={"beak": (252, 170, 60), "beak_d": (226, 128, 40)},
    leg="fur", arm="fur", paw="beak", pads=False, toes=False, chest=False, muzzle="beak", ears="none", tail="flat", head_col="fur",
    body_paint=[E((0, -2.5, 14.5), (5.4, 5.2, 8.2), "fur_l", mode="paint")],
    face_under=[E((2.4, HY - 4.8, HZ + .2), (3.0, 2.2, 3.4), "fur_l", mirror="x")], blush_at=(4.6, HZ - 1.6), hat_s=.85)

A["chick"] = dict(name="Little chick", fur=(252, 220, 94), fur_d=(232, 182, 60), fur_l=(255, 240, 172), pal={"beak": (252, 150, 50), "beak_d": (220, 110, 40)},
    leg="fur", arm="fur", paw="beak", pads=False, toes=False, chest=False, muzzle="beak", ears="none", tail="flat", hat_s=.8, hat_tip=-1,
    head_extra=[C((0, HY - 1, HZ + 6), (1.2, HY - 2, HZ + 8.6), .7, "fur_d"), C((0, HY - 1, HZ + 6), (-1.4, HY - 1.6, HZ + 8.0), .6, "fur_d")])

def spikes(seed, n, center, radii, zr, col="spine"):
    rnd = random.Random(seed); out = []
    (cx, cy, cz), (rx, ry, rz) = center, radii
    while len(out) < n:
        th = rnd.uniform(0, math.pi); ph = rnd.uniform(-.9, 1.3)
        d = (math.cos(ph) * math.cos(th), math.cos(ph) * math.sin(th), math.sin(ph))
        p = (cx + rx * d[0], cy + ry * d[1], cz + rz * d[2])
        if not zr[0] < p[2] < zr[1]: continue
        q = (p[0] + 2.4 * d[0], p[1] + 2.4 * d[1] + .8, p[2] + 2.4 * d[2] + .4)
        out.append(C(tuple(round(v, 2) for v in p), tuple(round(v, 2) for v in q), .9, col, radius_end=.3))
    return out

A["hedgehog"] = dict(name="Hedgehog", fur=(232, 206, 170), fur_d=(196, 166, 128), fur_l=(248, 232, 206), ear=(214, 180, 140), inner=(246, 190, 186), pal={"spine": (122, 92, 70)},
    muzzle="short", ears="round", ear_r=1.6, ear_at=(5.6, HZ + 3.4), tail="none",
    body_extra=spikes(1, 46, (0, 2.6, 15), (6.6, 7.2, 9.2), (8, 24)), head_extra=spikes(2, 22, (0, HY + 1.4, HZ + .5), (7.2, 6.4, 6.4), (HZ - 3, HZ + 5.6)),
    hat_s=.8, hat_dz=.8, half_w=21)

A["rhino"] = dict(name="Rhino", fur=(176, 172, 168), fur_d=(138, 134, 132), fur_l=(212, 208, 204), ear=(176, 172, 168), inner=(232, 190, 190), pal={"horn": (246, 238, 222)},
    muzzle="flat", ears="point", ear_h=3.4, ear_at=(4.8, HZ + 4.6), tail="thin", tuft="fur_d",
    face_ops=[E((0, HY - 5.4, HZ - 2.6), (4.4, 4.2, 3.4), "fur_l"), C((0, HY - 8.2, HZ - 1.0), (0, HY - 9.4, HZ + 3.0), 1.4, "horn", radius_end=.4),
              C((0, HY - 6.4, HZ + 1.6), (0, HY - 6.8, HZ + 3.4), .9, "horn", radius_end=.3), E((1.6, HY - 9.4, HZ - 3.2), (.6, .4, .5), "fur_d", mirror="x")],
    eye=(4.2, HZ + 1.6, .95), hat_s=.8, hat_dy=1.5)
