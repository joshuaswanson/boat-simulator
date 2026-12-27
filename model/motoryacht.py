"""Builds the motor yacht's outside, bakes its light and writes /tmp/lv1/motoryacht-raw.glb.
Run: blender -b --factory-startup --python motoryacht.py -- [look|draft|final] [view…]"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from motoryacht_kit import *
from motoryacht_lines import DRAUGHT, FORE, HARDTOP, MAIN, PLATFORM, STEM, STERN, SUN, UPPER, breadth, clamp, ease, keel, lerp, sheer, stem
from room_bake import assemble, bake

NAME, PORT = "DAMASK ROSE", "GEORGE TOWN"
COLOURS = {
    "gloss": ((0.80, 0.80, 0.79), 0.12), "antifoul": ((0.018, 0.022, 0.035), 0.6), "stripe": ((0.012, 0.022, 0.055), 0.15), "teak": ((0.34, 0.21, 0.115), 0.6), "varnish": ((0.24, 0.085, 0.028), 0.12),
    "soffit": ((0.78, 0.78, 0.76), 0.4), "glazing": ((0.006, 0.007, 0.009), 0.03), "windscreen": ((0.02, 0.025, 0.028), 0.02), "clear": ((0.5, 0.55, 0.55), 0.05), "black": ((0.008, 0.008, 0.009), 0.25),
    "steel": ((0.70, 0.70, 0.69), 0.14, 1.0), "cushion": ((0.70, 0.67, 0.60), 0.85), "piping": ((0.05, 0.07, 0.12), 0.7), "accent": ((0.035, 0.06, 0.12), 0.85), "nonskid": ((0.66, 0.66, 0.64), 0.8),
    "rope": ((0.05, 0.06, 0.10), 0.8), "rubber": ((0.02, 0.02, 0.02), 0.7), "chain": ((0.42, 0.42, 0.41), 0.4, 1.0), "stone": ((0.10, 0.10, 0.105), 0.12), "tile": ((0.12, 0.36, 0.42), 0.2), "pool": ((0.05, 0.22, 0.27), 0.03),
    "lamp": ((1.0, 0.86, 0.66), 0.5, 0.0, 0.0), "navRed": ((0.7, 0.02, 0.01), 0.3), "navGreen": ((0.02, 0.5, 0.12), 0.3), "scanner": ((0.80, 0.80, 0.79), 0.2), "sweeper": ((0.80, 0.80, 0.79), 0.2), "orange": ((0.75, 0.16, 0.02), 0.6),
}
INSIDE = V((0, 0, 1.5))
MAIN_TOP = 4.82
MOVING = {}


def stations(a, b, n, tight=1.7):
    return [a + (b - a) * (1 - (1 - k / n) ** tight) for k in range(n + 1)]


def beside(x, z, side=1, out=0.0):
    return V((x, side * (breadth(x, z) + out), z))


def tip():
    x = STEM
    for _ in range(40):
        x = stem(sheer(x))
    return x


def hull():
    aft = [STERN + 1.1 - 1.1 * math.cos(a) for a in np.linspace(0, math.pi / 2, 12)] + list(np.linspace(-23.5, 8, 90))
    fore = [(k / 80) ** 1.7 for k in range(80, -1, -1)][1:]
    heights = [lambda x, t=t: lerp(keel(x), 0.10, 1 - (1 - t) ** 1.6) for t in np.arange(12) / 12] + [lambda x: 0.10, lambda x: 0.30] + [lambda x, t=t: lerp(0.30, sheer(x), t) for t in np.arange(1, 19) / 18]

    def row(height):
        out = [(x, max(min(height(x), sheer(x)), keel(x))) for x in aft]
        for q in fore:
            x = 20.0
            for _ in range(14):
                x = lerp(stem(height(x)), 8, q)
            out.append((x, height(x)))
        return out
    end = tip()
    xs = [x for x, _ in row(lambda x: sheer(x))]
    for side in (-1, 1):
        points = [[beside(x, z, side) if j < len(aft) + len(fore) - 1 else V((x, 0, z)) for j, (x, z) in enumerate(row(h))] for h in heights]
        sheet(lambda i: "antifoul" if i < 12 else "stripe" if i < 13 else "gloss", points, INSIDE)
        for a, b, deck in ((STERN + 0.12, -19.9, PLATFORM), (-19.9, 0.3, MAIN), (8.6, end + 1e-3, FORE)):
            run = [x for x in xs if a < x < b]
            inner = lambda x, z: V((x, side * max(breadth(x, z) - 0.13, 0), z))
            foot = lambda x: max(deck, (x - 21.2) / 0.66 + 0.08) if x > 21.2 else deck
            sheet("gloss", [[inner(x, foot(x)) for x in run], [inner(x, max(sheer(x) - 0.015, deck)) for x in run]], (sum(run) / len(run), side * 30, 2))
            top = [x for x in run if sheer(x) > deck + 0.05]
            cap = lambda x, o, h: V((x, side * max(breadth(x, sheer(x)) + o, 0), sheer(x) + h))
            sheet("varnish", [[cap(x, o, h) for x in top] for o, h in ((0.012, -0.03), (0.022, 0.0), (0.016, 0.024), (-0.02, 0.038), (-0.10, 0.038), (-0.145, 0.024), (-0.152, 0.0), (-0.142, -0.03))], (0, 0, -40))
        f.tube("steel", [beside(x, 2.12 + 0.35 * ease(x, 6, 25), side, 0.015) for x in xs if -19.3 < x < 22.2], 0.035, 10)
    end = [*np.linspace(keel(STERN), 0.10, 6), 0.30, sheer(STERN)]
    sheet(lambda i: "antifoul" if i < 5 else "stripe" if i < 6 else "gloss", [[beside(STERN, z, s) for s in (-1, 1)] for z in end], INSIDE)
    for side in (-1, 1):
        surface = lambda x, z, side=side: beside(x, z, side)
        for k in range(5):
            x = 0.35 + 1.92 * k
            pane(surface, x, x + 1.78, 3.02, 4.12, 0.16, "glazing", INSIDE, 0.014, "black", 0.016)
        for x in (-11.4, -9.3, -5.6, -3.5, 2.1, 4.2, 8.2, 10.3):
            pane(surface, x, x + 1.35, 1.16, 1.56, 0.19, "glazing", INSIDE, 0.012, "steel", 0.017)
        for x in (13.2, 14.6, 16.0):
            pane(surface, x, x + 0.62, 2.95, 3.40, 0.22, "glazing", INSIDE, 0.012, "steel", 0.017)
        for x in (-16.8, -14.0):
            pane(surface, x, x + 1.5, 1.22, 1.50, 0.05, "black", INSIDE, 0.006, "steel", 0.008)
        for x in (-19.2, -16.0, -8.0, 9.4, 18.6):
            pane(surface, x, x + 0.46, sheer(x) - (0.40 if x < 9 else 0.62), sheer(x) - (0.22 if x < 9 else 0.42), 0.085, "black", INSIDE, 0.010, "steel", 0.016)
        pane(surface, 18.1, 19.5, 2.78, 3.86, 0.22, "steel", INSIDE, 0.008, "steel", 0.018)
        anchor(side)


def anchor(side):
    x, z = 18.75, 3.25
    p, n = beside(x, z, side), normal_of(lambda u, v: beside(u, v, side), x, z, INSIDE)
    up = (V((0.25, 0, 1)) - n * V((0.25, 0, 1)).dot(n)).normalized()
    with f.wall(p + n * 0.02, up.cross(n), up):
        f.lathe("black", (0, 0.33, 0), (0, 0.33, 0.03), [(0.15, 0), (0.15, 1), (0.10, 1)], 28)
        f.torus("steel", (0, 0.33, 0.02), (0, 0, 1), 0.16, 0.028, 36, 12)
        f.box("steel", (0, 0.02, 0.09), (0.085, 0.72, 0.075), 0.02, 4)
        f.rod("steel", (-0.36, -0.30, 0.08), (0.36, -0.30, 0.08), 0.055, 20)
        for s in (-1, 1):
            f.prism("steel", [(s * 0.10, -0.36), (s * 0.40, -0.34), (s * 0.36, -0.02), (s * 0.25, 0.26), (s * 0.18, 0.02)][::s], 0.055, 0.11, 0.014)


def stern():
    aft = [x for x in np.linspace(STERN + 0.10, -19.7, 26)]
    side = [(x, breadth(x, PLATFORM) - 0.12) for x in aft]
    flat("teak", [V(p) for p in side] + [V((x, -y)) for x, y in side[::-1]], PLATFORM)
    block, top = 2.35, 3.28
    prow = lambda y, x0, x1, z0, z1: [[V((x0, y0, z0)) for y0 in y], [V((x1, y0, z1)) for y0 in y]]
    ys = list(np.linspace(-block, block, 9))
    sheet("gloss", prow(ys, -21.75, -21.15, PLATFORM, top), (0, 0, 2))
    sheet("gloss", [[V((-21.15, y, top)) for y in ys], [V((-21.10, y, top + 0.03)) for y in ys], [V((-20.95, y, top + 0.03)) for y in ys], [V((-20.90, y, top)) for y in ys], [V((-20.90, y, MAIN)) for y in ys]], (-21.02, 0, 0))
    lean = lambda u, v: V((lerp(-21.75, -21.15, (v - PLATFORM) / (top - PLATFORM)), u, v))
    pane(lean, -1.95, 1.95, 0.72, 2.22, 0.10, "gloss", (0, 0, 2), 0.014, "black", 0.007)
    for s in (-1, 1):
        sheet("gloss", [[V((-21.75, s * block, PLATFORM)), V((-19.6, s * block, PLATFORM))], [V((-21.75 + 0.6 * (MAIN - PLATFORM) / (top - PLATFORM), s * block, MAIN)), V((-19.6, s * block, MAIN))]], (-20.5, 0, 1.5))
        sheet("gloss", [[V((-21.35, s * block, MAIN)), V((-20.90, s * block, MAIN))], [V((-21.15, s * block, top)), V((-20.90, s * block, top))]], (-21, 0, 2.8))
        n = 7
        rise, tread = (MAIN - PLATFORM) / n, 0.30
        for k in range(n):
            x, z = -21.95 + tread * k, PLATFORM + rise * (k + 1)
            y0, y1 = block, breadth(x, 1.5) - 0.11
            f.box("gloss", (x + 0.17 + (2.2 - tread * k) / 2 - 0.17, s * (y0 + y1) / 2, z - rise / 2 - 0.012), (2.2 - tread * k, y1 - y0, rise - 0.02), 0.01)
            f.box("teak", (x + tread / 2 + 0.004, s * (y0 + y1) / 2, z - 0.010), (tread + 0.03, y1 - y0 - 0.04, 0.026), 0.008)
            f.box("lamp", (x - 0.004, s * (y0 + y1) / 2, z - 0.06), (0.006, 0.34, 0.014), 0.002, 1)
        f.tube("steel", f.curve([(-22.0, s * 2.42, 0.62), (-22.0, s * 2.42, 1.45), (-21.8, s * 2.42, 1.62), (-20.1, s * 2.42, 3.30), (-19.85, s * 2.42, 3.34), (-19.75, s * 2.42, 3.2), (-19.75, s * 2.42, MAIN)], 7), 0.021, 12)
        for x in (-23.9, -22.7):
            f.lathe("steel", (x, s * 2.9, PLATFORM), (x, s * 2.9, PLATFORM + 0.16), [(0.06, 0), (0.035, 0.3), (0.035, 0.7), (0.075, 0.85), (0.06, 1)], 20)
        f.tube("steel", f.curve([(-24.55, s * 1.2, 0.66), (-24.72, s * 1.2, 0.9), (-24.95, s * 1.2, 0.75), (-24.98, s * 1.2, -0.7)], 7), 0.018, 10)
    with f.wall((-21.52, 0, 1.62), (0, -1, 0), (0.60, 0, 2.68)):
        with f.turned((0, 0.13, 0.03)):
            lettering(NAME, 0.40, 0.012, "stripe")
        with f.turned((0, -0.23, 0.03)):
            lettering(PORT, 0.17, 0.008, "stripe")
    f.rod("varnish", (-21.02, 0, top), (-21.62, 0, top + 2.0), 0.032, 16, r1=0.02)
    f.lathe("steel", (-21.62, 0, top + 2.0), (-21.64, 0, top + 2.07), [(0.02, 0), (0.035, 0.4), (0.02, 0.9), (0.002, 1)], 16)


def port_line(xs, z, inset):
    return [V((x, breadth(x, z) - inset)) for x in xs]


def closed_line(port):
    return port + [V((p.x, -p.y)) for p in port[::-1]]


def decks():
    run = list(np.linspace(0.4, -19.72, 40))
    flat("teak", closed_line(port_line(run, MAIN, 0.12) + [V((-19.72, 2.35)), V((-20.92, 2.35))]), MAIN)
    run = [x for x in stations(8.8, stem(FORE), 60)[::-1] if breadth(x, FORE) > 0.14]
    flat("teak", closed_line(port_line(run, FORE, 0.12)), FORE)


def upper_line():
    nose = [V((9.4 + 2.5 * math.cos(a) ** 0.85, 4.52 * math.sin(a) ** 0.62)) if 0 < a else V((11.9, 0)) for a in np.linspace(0.0, math.pi / 2 - 1e-6, 26)]
    sides = [V((x, min(breadth(x, 4.95), 4.5) + 0.03)) for x in np.linspace(9.0, -15.6, 30)]
    y = sides[-1].y
    tail = [V((-15.9 - 1.5 * math.sin(a), y - 1.5 + 1.5 * math.cos(a))) for a in np.linspace(0, math.pi / 2, 10)]
    return closed_line(nose + sides + tail)


UPPER_LINE = upper_line()
SUN_LINE = rounded(mirrored([(8.45, 1.7, 0.7), (6.9, 3.35, 1.0), (4.2, 3.78, 1.2), (-12.5, 3.78, 1.3)]))
HARDTOP_LINE = rounded(mirrored([(2.9, 2.1, 0.9), (-6.6, 2.75, 1.1)]))


def spots(path, inset, z, every, keep=lambda p: True):
    inner = [p - m * inset for p, m in zip(path, outward(path))]
    ring = inner + inner[:1]
    long = np.concatenate([[0], np.cumsum([(b - a).length for a, b in zip(ring, ring[1:])])])
    n = round(long[-1] / every)
    for k in range(n):
        s = long[-1] * (k + 0.5) / n
        i = min(int(np.searchsorted(long, s, "right")) - 1, len(ring) - 2)
        p = ring[i].lerp(ring[i + 1], (s - long[i]) / max(long[i + 1] - long[i], 1e-9))
        if keep(p):
            f.lathe("steel", (*p, z + 0.004), (*p, z - 0.007), [(0.058, 0), (0.058, 0.6), (0.045, 1)], 20)
            f.lathe("lamp", (*p, z), (*p, z - 0.0085), [(0.042, 0), (0.042, 1)], 16)


def part_of(path, keep):
    """the longest unbroken run of an outline that passes `keep`"""
    n = len(path)
    start = next(i for i in range(n) if keep(path[i]) and not keep(path[i - 1]))
    out = []
    for k in range(n):
        p = path[(start + k) % n]
        if not keep(p):
            break
        if not out or (p - out[-1]).length > 1e-3:
            out.append(p)
    return out


def bulwark(path, z, tall, lean, mat="gloss", cap="steel", inset=0.10):
    m = open_normals(path)
    row = lambda o, h: [V((*(p + d * o), z + h)) for p, d in zip(path, m)]
    middle = sum(path, V((0, 0))) / len(path)
    ref = (middle.x, middle.y, z)
    sheet(mat, [row(-inset, 0), row(-inset - lean, tall)], ref)
    sheet(mat, [row(-inset - 0.13, 0), row(-inset - 0.13 - lean, tall)], ref, flip=True)
    sheet(mat, [row(-inset - lean, tall), row(-inset - lean - 0.02, tall + 0.02), row(-inset - lean - 0.11, tall + 0.02), row(-inset - lean - 0.13, tall)], (middle.x, middle.y, -50))
    f.tube(cap, [p + V((0, 0, 0.045)) for p in row(-inset - lean - 0.065, tall)], 0.024, 12)


def open_normals(path):
    out = []
    for i, p in enumerate(path):
        d = (path[min(i + 1, len(path) - 1)] - path[max(i - 1, 0)]).normalized()
        m = V((d.y, -d.x))
        out.append(m)
    c = sum(path, V((0, 0))) / len(path)
    s = 1 if sum(m.dot(p - c) for m, p in zip(out, path)) > 0 else -1
    return [m * s for m in out]


def lofts():
    slab(UPPER_LINE, UPPER, 0.30)
    slab(SUN_LINE, SUN, 0.28)
    slab(HARDTOP_LINE, HARDTOP, 0.24, tread="gloss")
    under = UPPER - 0.30
    spots(UPPER_LINE, 0.62, under, 1.25, lambda p: p.x < -1.2)
    spots(SUN_LINE, 0.45, SUN - 0.28, 1.15)
    spots(HARDTOP_LINE, 0.55, HARDTOP - 0.24, 1.2)
    for x in np.arange(-16.4, -12.3, 1.3):
        for y in (-1.2, 1.2):
            f.lathe("lamp", (x, y, under + 0.002), (x, y, under - 0.006), [(0.05, 0), (0.05, 1)], 16)
    front = part_of(UPPER_LINE, lambda p: p.x > -2.2)
    bulwark(front, UPPER, 0.92, 0.04)
    aft = [V((*(p - m * 0.17), UPPER)) for p, m in zip(part_of(UPPER_LINE, lambda p: p.x < -2.0), open_normals(part_of(UPPER_LINE, lambda p: p.x < -2.0)))]
    rail(aft, 1.02, glazed=True)
    brow = rounded(mirrored([(6.0, 1.45, 0.9), (4.5, 3.30, 1.3), (-13.0, 3.50, 0.5)]))
    front = part_of(brow, lambda p: p.x > -1.8)
    bulwark(front, SUN, 0.62, 0.20, inset=0.0)
    glass = part_of(brow, lambda p: p.x > 0.4)
    m = open_normals(glass)
    screen = lambda o, h: [V((*(p + d * o), SUN + h)) for p, d in zip(glass, m)]
    c = (0, 0, SUN)
    sheet("smoked", [screen(-0.27, 0.66), screen(-0.43, 1.08)], c)
    sheet("smoked", [screen(-0.282, 0.66), screen(-0.442, 1.08)], c, flip=True)
    f.tube("steel", screen(-0.436, 1.085), 0.016, 10)
    aft = part_of(SUN_LINE, lambda p: p.x < -1.6)
    rail([V((*(p - d * 0.22), SUN)) for p, d in zip(aft, open_normals(aft))], 1.02, glazed=True)


COLOURS["smoked"] = ((0.02, 0.025, 0.03), 0.03)


def houses():
    low = rounded(mirrored([(0.6, 3.42, 0.05), (-12.0, 3.42, 0.5)]))
    high = rounded(mirrored([(0.6, 3.32, 0.05), (-11.7, 3.32, 0.5)]))
    main = Skin(low, high, MAIN, MAIN_TOP)
    ref = (-6, 0, 3.6)
    main.wall("gloss", ref)
    for side in (-1, 1):
        a, b = sorted((main.find(-0.7, side * 3.42), main.find(-11.2, side * 3.42)))
        n = 5
        for k in range(n):
            w = (b - a) / n
            pane(main, a + w * k + 0.0125, a + w * (k + 1) - 0.0125, MAIN + 0.55, MAIN + 2.12, 0.05, "glazing", ref, 0.012, lean=0.0)
        x = -0.28
        y0, y1 = 3.3, breadth(x, 3.6) - 0.05
        sheet("gloss", [[V((x, side * y0, z)), V((x, side * y1, z))] for z in (MAIN, MAIN_TOP)], (3, 0, 3.5))
        with f.wall((x - 0.005, side * (y0 + y1) / 2, MAIN), (0, -1, 0), (0, 0, 1)):
            f.box("gloss", (0, 1.05, 0.01), (0.72, 1.92, 0.03), 0.012)
            f.box("glazing", (0, 1.45, 0.024), (0.36, 0.72, 0.012), 0.005)
            f.box("steel", (0.27, 1.02, 0.05), (0.03, 0.16, 0.03), 0.01)
    aft_doors(main, -12.0, 2.75, MAIN, ref)
    (house, ring), ref = wheelhouse(z=UPPER), (0, 0, UPPER + 1.2)
    gap = {"sill": UPPER + WHEELHOUSE["sill"], "head": UPPER + WHEELHOUSE["head"], "aft": WHEELHOUSE["aft"]}
    house.wall("gloss", ref, [(ring[0] + house.long, ring[-1] + house.long, gap["sill"], gap["head"])], step=0.5)
    for a, b in zip(ring, ring[1:]):
        pane(house, a + 0.028, b - 0.028, gap["sill"] + 0.03, gap["head"] - 0.03, 0.03, "windscreen", ref, -0.03, step=0.1)
    inward = lambda s, z, d: house(s, z) - normal_of(house, s, z, ref) * d
    around = np.linspace(ring[0], ring[-1], 120)
    for z, up in ((gap["sill"], 1), (gap["head"], -1)):
        sheet("black", [[inward(s, z, d) for s in around] for d in (-0.004, 0.14)], (4, 0, z - up * 40))
        sheet("black", [[inward(s, z + up * h, 0.0) - V((0, 0, 0)) + normal_of(house, s, z, ref) * 0.004 for s in around] for h in (-0.07, 0.032)], ref)
    for s in ring:
        rows = [[inward(s + ds, z, d) for ds, d in ((-0.032, 0.14), (-0.032, -0.004), (0.032, -0.004), (0.032, 0.14))] for z in np.linspace(gap["sill"], gap["head"], 3)]
        middle = inward(s, (gap["sill"] + gap["head"]) / 2, 0.07)
        sheet("black", rows, middle)
    for side in (-1, 1):
        a, b = sorted((house.find(gap["aft"] - 0.12, side * 3.1), house.find(-8.9, side * 3.3)))
        n = 6
        w = (b - a) / n
        for k in range(n):
            pane(house, a + w * k + 0.0125, a + w * (k + 1) - 0.0125, gap["sill"] - 0.36, gap["head"], 0.05, "glazing", ref, 0.012)
        light = V((5.4, side * 3.02, UPPER + 0.62))
        f.box("black", light, (0.36, 0.16, 0.24), 0.02)
        f.lathe("navGreen" if side < 0 else "navRed", light + V((0.02, side * 0.06, -0.07)), light + V((0.02, side * 0.06, 0.07)), [(0.05, 0), (0.055, 0.2), (0.055, 0.8), (0.05, 1)], 20)
    aft_doors(house, -10.0, 2.7, UPPER, ref)


def aft_doors(skin, x, half, z, ref):
    a, b = sorted((skin.find(x, half), skin.find(x, -half)))
    n = 4
    w = (b - a) / n
    for k in range(n):
        pane(skin, a + w * k + 0.02, a + w * (k + 1) - 0.02, z + 0.07, z + 2.16, 0.03, "glazing", ref, 0.014, "steel", 0.013)
        if k in (1, 2):
            s = a + w * (k + (0.94 if k == 1 else 0.06))
            f.tube("steel", [skin(s, z + 0.85) + V((-0.015, 0, 0)), skin(s, z + 0.85) + V((-0.06, 0, 0)), skin(s, z + 1.35) + V((-0.06, 0, 0)), skin(s, z + 1.35) + V((-0.015, 0, 0))], 0.012, 10)


def wings():
    for side in (-1, 1):
        def blade(y, outline, thick=0.20, mat="gloss", bevel=0.045):
            with f.wall((0, side * y + thick / 2, 0), (1, 0, 0), (0, 0, 1)):
                f.prism(mat, outline, 0, thick, bevel, 4)
        smoothed = lambda pts: [tuple(p) for p in rounded([(x, z, r) for x, z, r in pts], 6)]
        blade(4.30, smoothed([(-15.9, 4.82, 0.05), (-12.4, 4.82, 0.05), (-14.4, 4.35, 1.6), (-15.9, 3.26, 0.05), (-18.6, 3.26, 0.05), (-16.7, 4.0, 1.6)]))
        blade(3.86, smoothed([(-11.6, 7.40, 0.05), (-7.6, 7.40, 0.05), (-9.8, 6.85, 1.6), (-11.4, 5.04, 0.05), (-14.0, 5.04, 0.05), (-12.2, 6.5, 1.6)]))
        blade(2.62, smoothed([(-6.4, SUN, 0.05), (-4.3, SUN, 0.05), (-3.6, 8.8, 0.8), (-1.6, 9.78, 0.3), (-5.6, 9.78, 0.3), (-5.5, 8.9, 0.8)]), 0.24)
        f.rod("steel", (1.7, side * 1.95, SUN), (1.5, side * 1.95, 9.77), 0.045, 20)
        with f.wall((4.0, side * 4.47, 5.42), (-side, 0, 0), (0, 0, 1)):
            lettering(NAME, 0.38, 0.012, "stripe")


def mast():
    z = HARDTOP
    fin = lambda y: [tuple(p) for p in rounded([(-4.5, z - 0.02, 0.03), (-1.5, z - 0.02, 0.03), (-2.95, z + 1.0, 2.0), (-3.75, z + 3.1, 0.12), (-4.25, z + 3.1, 0.12), (-4.2, z + 1.1, 2.0)], 6)]
    for y, t in ((0.62, 0.16), (-0.62, 0.16)):
        with f.wall((0, y + t / 2, 0), (1, 0, 0), (0, 0, 1)):
            f.prism("gloss", fin(y), 0, t, 0.05, 4)
    for zz, long, wide in ((z + 1.25, 1.5, 1.5), (z + 2.15, 1.25, 1.35), (z + 3.05, 0.80, 1.35)):
        f.box("gloss", (-3.05 - 0.52 * (zz - z - 1.25), 0, zz), (long, wide, 0.10), 0.045, 4)
    for name, x, zz, long, seat in (("scanner", -2.75, z + 1.30, 2.1, 0.30), ("sweeper", -3.35, z + 2.20, 1.5, 0.26)):
        f.lathe("gloss", (x, 0, zz), (x, 0, zz + seat), [(0.21, 0), (0.21, 0.55), (0.15, 0.85), (0.07, 0.9), (0.07, 1)], 32)
        f.box(name, (x, 0, zz + seat + 0.07), (0.15, long, 0.13), 0.05, 4)
        MOVING[name] = (V((x, 0, zz + seat)), V((0, 0, 1)))
    for s in (-1, 1):
        f.box("gloss", (-3.3, s * 1.25, z + 1.24), (0.55, 1.4, 0.09), 0.04, 4)
        dome(-3.3, s * 1.75, z + 1.28, 0.52)
        dome(-0.2, s * 1.7, z, 0.36)
        for x, tall in ((-4.9, 2.6), (-5.7, 3.4)):
            f.rod("steel", (x, s * 2.1, z), (x, s * 2.1, z + 0.18), 0.028, 14)
            f.rod("gloss", (x, s * 2.1, z + 0.16), (x - 0.10 * tall, s * 2.1, z + tall), 0.014, 10, r1=0.004)
    f.rod("steel", (-4.0, 0, z + 3.1), (-4.0, 0, z + 4.2), 0.025, 14)
    for h in (3.35, 3.75, 4.2):
        f.lathe("black", (-4.0, 0, z + h), (-4.0, 0, z + h + 0.05), [(0.07, 0), (0.07, 1)], 20)
        f.lathe("lamp", (-4.0, 0, z + h + 0.05), (-4.0, 0, z + h + 0.15), [(0.05, 0), (0.055, 0.3), (0.05, 0.9), (0.01, 1)], 20)
    f.lathe("gloss", (-4.0, 0.42, z + 3.1), (-4.0, 0.42, z + 3.34), [(0.04, 0), (0.04, 0.4), (0.09, 0.55), (0.09, 0.8), (0.02, 1)], 20)
    f.rod("steel", (-4.0, -0.42, z + 3.1), (-4.0, -0.42, z + 3.55), 0.012, 10)
    for a in range(3):
        t = a * math.tau / 3
        f.rod("black", (-4.0, -0.42, z + 3.55), (-4.0 + 0.12 * math.cos(t), -0.42 + 0.12 * math.sin(t), z + 3.55), 0.005, 6)
        f.lathe("black", (-4.0 + 0.12 * math.cos(t), -0.42 + 0.12 * math.sin(t), z + 3.52), (-4.0 + 0.12 * math.cos(t), -0.42 + 0.12 * math.sin(t), z + 3.58), [(0.02, 0), (0.03, 0.5), (0.02, 1)], 10)
    for s in (-1, 1):
        f.lathe("steel", (2.5, s * 0.5, z + 0.12), (3.05, s * 0.5, z + 0.12), [(0.03, 0), (0.035, 0.5), (0.05, 0.8), (0.10, 1), (0.085, 0.99), (0.02, 0.8)], 24)
        f.lathe("black", (1.6, s * 1.35, z), (1.6, s * 1.35, z + 0.2), [(0.05, 0), (0.05, 1)], 16)
        f.lathe("steel", (1.5, s * 1.35, z + 0.32), (1.76, s * 1.35, z + 0.32), [(0.10, 0), (0.16, 0.3), (0.16, 1), (0.145, 0.99)], 28)
        f.lathe("lamp", (1.72, s * 1.35, z + 0.32), (1.75, s * 1.35, z + 0.32), [(0.142, 0), (0.142, 1)], 28)


def dome(x, y, z, r):
    f.lathe("gloss", (x, y, z), (x, y, z + r * 2.05), [(r * 0.55, 0), (r * 0.6, 0.06)] + [(r * math.sin(a), (r * 1.05 - r * math.cos(a)) / (r * 2.05)) for a in np.linspace(0.75, math.pi - 0.01, 18)], 44)
    f.torus("stripe", (x, y, z + r * 0.62), (0, 0, 1), r * 0.915, 0.006, 44, 6)


def sofa(x, y, z, long, turn=0, deep=0.86, arms=(1, 1)):
    """faces local +x"""
    with f.turned((x, y, z), "Z", turn):
        f.box("gloss", (0, 0, 0.13), (deep, long, 0.20), 0.03, 4)
        n = max(round(long / 0.85), 1)
        w = long / n
        for k in range(n):
            v = -long / 2 + w * (k + 0.5)
            cushion(0.06, v, 0.24, deep - 0.10, w - 0.015, 0.19)
            with f.turned((-deep / 2 + 0.15, v, 0.42), "Y", -12):
                cushion(0, 0, 0, 0.19, w - 0.02, 0.44, r=0.07)
        for s, on in zip((-1, 1), arms):
            if on:
                cushion(0.02, s * (long / 2 + 0.09), 0.05, deep, 0.17, 0.56, r=0.07)
        for k in range(max(n // 2, 1)):
            v = between(-long / 2 + 0.4, long / 2 - 0.4)
            with f.turned((-0.10, v, 0.45), "Z", between(-25, 25)):
                with f.turned((0, 0, 0), "Y", -24):
                    f.box("accent", (0, 0, 0.20), (0.13, 0.42, 0.40), 0.055, 4)


def table(x, y, z, long, wide, tall=0.74, turn=0):
    with f.turned((x, y, z), "Z", turn):
        outline = [tuple(p) for p in rounded([(long / 2, wide / 2, wide * 0.42), (-long / 2, wide / 2, wide * 0.42), (-long / 2, -wide / 2, wide * 0.42), (long / 2, -wide / 2, wide * 0.42)], 12)]
        f.prism("varnish", outline, tall - 0.045, tall, 0.012, 3)
        for s in ((-1, 1) if long > 1.6 else (0,)):
            f.lathe("steel", (s * long * 0.28, 0, 0), (s * long * 0.28, 0, tall - 0.045), [(0.26, 0), (0.25, 0.02), (0.06, 0.06), (0.05, 0.9), (0.14, 1)], 36)


def dining_chair(x, y, z, turn):
    with f.turned((x, y, z), "Z", turn):
        for sx in (-1, 1):
            for sy in (-1, 1):
                f.rod("varnish", (sx * 0.23, sy * 0.23, 0), (sx * 0.21, sy * 0.24, 0.62 if sx > 0 else 0.86), 0.017, 10)
        for s in (-1, 1):
            f.box("varnish", (0, s * 0.245, 0.635), (0.50, 0.05, 0.026), 0.012)
        f.box("varnish", (0, 0, 0.40), (0.48, 0.48, 0.03), 0.01)
        cushion(0.01, 0, 0.415, 0.46, 0.46, 0.075, r=0.03)
        with f.turned((-0.21, 0, 0.62), "Y", -8):
            f.box("cushion", (0, 0, 0.12), (0.035, 0.47, 0.30), 0.015, 4)


def lounger(x, y, z, turn=0):
    with f.turned((x, y, z), "Z", turn):
        for s in (-1, 1):
            f.box("varnish", (0, s * 0.31, 0.27), (1.95, 0.045, 0.06), 0.012)
            for sx in (-0.8, 0.8):
                f.rod("varnish", (sx, s * 0.31, 0), (sx, s * 0.31, 0.27), 0.022, 10)
        cushion(0.34, 0, 0.29, 1.22, 0.62, 0.10, r=0.04)
        with f.turned((-0.27, 0, 0.29), "Y", 32):
            cushion(-0.36, 0, 0, 0.72, 0.62, 0.10, r=0.04)
            f.box("accent", (-0.58, 0, 0.14), (0.24, 0.46, 0.09), 0.04, 4)
        for k in range(3):
            f.box("cushion", (0.78, 0, 0.405 + 0.025 * k), (0.30, 0.40 - 0.01 * k, 0.024), 0.011)


def living():
    sofa(-20.38, 0, MAIN, 3.9)
    table(-18.75, 0, MAIN, 2.6, 1.15, turn=90)
    for s in (-1, 0, 1):
        dining_chair(-17.75, s * 0.75, MAIN, 180)
    for s in (-1, 1):
        dining_chair(-18.75, s * 1.75, MAIN, -90 * s)
        sofa(-13.6, s * 2.3, MAIN, 1.5, turn=-90 * s)
    table(-13.4, 0, UPPER, 3.8, 1.25)
    for k in range(5):
        for s in (-1, 1):
            dining_chair(-14.9 + 0.75 * k, s * 0.98, UPPER, -90 * s)
    for x, t in ((-15.75, 0), (-11.05, 180)):
        dining_chair(x, 0, UPPER, t)
    for k in range(4):
        lounger(-9.9, -2.25 + 1.5 * k, SUN, 180)
    x = 2.4
    pool = [(1.05, 0), (1.04, -0.10), (1.02, -0.42), (0.74, -0.46), (0.70, -0.56), (0.02, -0.57)]
    circle = lambda r, h: [V((x + r * math.cos(t), r * math.sin(t), SUN + 0.61 + h)) for t in np.linspace(0, math.tau, 60, endpoint=False)]
    rim = lambda r, h: circle(r, h - 0.61)
    sheet("gloss", [rim(r, h) for r, h in ((1.42, 0.0), (1.42, 0.03), (1.37, 0.06), (1.37, 0.56), (1.31, 0.60))], (x, 0, SUN + 0.3), closed=True)
    sheet("varnish", [rim(r, h) for r, h in ((1.39, 0.595), (1.42, 0.605), (1.42, 0.625), (1.40, 0.635), (1.07, 0.635), (1.05, 0.625), (1.045, 0.60))], (x, 0, SUN - 30), closed=True)
    sheet("tile", [circle(r, h) for r, h in pool], (x, 0, SUN - 30), closed=True)
    flat("pool", [p.xy for p in circle(1.045, 0)], SUN + 0.52)
    for s in (-1, 1):
        cushion(4.15, s * 0.95, SUN + 0.30, 1.15, 1.75, 0.16)
        f.box("gloss", (4.15, s * 0.95, SUN + 0.15), (1.2, 1.8, 0.30), 0.03, 4)
        cushion(2.3, s * 2.35, SUN + 0.30, 2.2, 0.85, 0.16)
        f.box("gloss", (2.3, s * 2.35, SUN + 0.15), (2.25, 0.9, 0.30), 0.03, 4)
    bar = [tuple(p) for p in rounded([(-2.1, 1.7, 0.4), (-3.3, 1.7, 0.2), (-3.3, -1.7, 0.2), (-2.1, -1.7, 0.4)], 8)]
    with f.turned((0, 0, SUN)):
        f.prism("gloss", bar, 0, 1.02, 0.02, 3)
        f.prism("stone", [(px + (0.06 if px > -2.7 else 0), py * 1.03) for px, py in bar], 1.02, 1.065, 0.012, 3)
        f.box("steel", (-2.8, 0.7, 1.068), (0.42, 0.62, 0.012), 0.004)
        f.tube("steel", f.curve([(-3.05, 0.7, 1.06), (-3.05, 0.7, 1.34), (-2.95, 0.7, 1.40), (-2.86, 0.7, 1.33)], 7), 0.012, 10)
        for k in range(4):
            y = -1.2 + 0.8 * k
            f.lathe("steel", (-1.45, y, 0), (-1.45, y, 0.72), [(0.21, 0), (0.20, 0.02), (0.035, 0.05), (0.03, 1)], 28)
            f.torus("steel", (-1.45, y, 0.28), (0, 0, 1), 0.15, 0.010, 32, 8)
            f.lathe("cushion", (-1.45, y, 0.72), (-1.45, y, 0.81), [(0.18, 0), (0.20, 0.3), (0.20, 0.7), (0.16, 1)], 32)
    for s in (-1, 1):
        sofa(-5.0, s * 1.55, SUN, 1.5, turn=180, arms=(0, 0))


def foredeck():
    z = FORE
    sofa(13.0, 0, z, 3.0)
    table(14.2, 0, z, 1.3, 0.7, 0.45, 90)
    outline = [tuple(p) for p in rounded([(17.1, 1.0, 0.6), (15.1, 1.7, 0.4), (15.1, -1.7, 0.4), (17.1, -1.0, 0.6)], 8)]
    with f.turned((0, 0, z)):
        f.prism("gloss", outline, 0, 0.32, 0.02, 3)
        f.prism("cushion", [(16.05 + (px - 16.05) * 0.97, py * 0.97) for px, py in outline], 0.32, 0.47, 0.05, 4)
        for s in (-1, 0, 1):
            f.box("accent", (15.45, s * 0.85, 0.55), (0.30, 0.52, 0.13), 0.055, 4)
    for s in (-1, 1):
        x, y = 20.3, s * 0.62
        f.box("steel", (x, y, z + 0.02), (0.95, 0.58, 0.04), 0.012)
        f.box("gloss", (x - 0.22, y, z + 0.20), (0.36, 0.40, 0.34), 0.05, 4)
        f.lathe("steel", (x + 0.18, y, z + 0.04), (x + 0.18, y, z + 0.60), [(0.20, 0), (0.20, 0.12), (0.13, 0.22), (0.11, 0.5), (0.12, 0.72), (0.17, 0.86), (0.17, 0.95), (0.05, 1)], 36)
        links = [(x + 0.30, y * 0.95, z + 0.10), (21.2, s * 0.50, z + 0.08), (21.6, s * 0.46, z + 0.05), (21.75, s * 0.45, z - 0.05)]
        spine = f.curve(links, 9)
        long = np.cumsum([0] + [(b - a).length for a, b in zip(spine, spine[1:])])
        for k in range(int(long[-1] / 0.075)):
            d = 0.075 * k
            i = min(int(np.searchsorted(long, d, "right")) - 1, len(spine) - 2)
            p, t = spine[i].lerp(spine[i + 1], (d - long[i]) / (long[i + 1] - long[i])), (spine[i + 1] - spine[i]).normalized()
            across = V((0, 0, 1)) if k % 2 else t.cross(V((0, 0, 1))).normalized()
            f.tube("chain", [p + t * (0.055 * math.cos(a)) + across * (0.030 * math.sin(a)) for a in np.linspace(0, math.tau, 12, endpoint=False)], 0.0105, 6, closed=True)
        f.lathe("steel", (21.75, s * 0.45, z), (21.75, s * 0.45, z + 0.05), [(0.15, 0), (0.15, 0.7), (0.10, 1), (0.08, 0.6)], 28)
        for bx, by in ((18.3, 1.55), (19.4, 1.18)):
            for dx in (-0.16, 0.16):
                f.lathe("steel", (bx + dx, s * by, z), (bx + dx, s * by, z + 0.30), [(0.085, 0), (0.06, 0.1), (0.06, 0.75), (0.085, 0.85), (0.075, 1)], 24)
            f.box("steel", (bx, s * by, z + 0.012), (0.56, 0.22, 0.024), 0.01)
        with f.turned((19.0, s * 0.30, z)):
            for k in range(7):
                f.torus("rope", (0, 0, 0.022 + 0.0), (0, 0, 1), 0.09 + 0.040 * k, 0.019, 44, 8)
        f.lathe("gloss", (17.9, s * 0.75, z), (17.9, s * 0.75, z + 0.26), [(0.10, 0), (0.09, 0.4), (0.09, 0.5), (0.17, 0.55), (0.17, 0.8), (0.10, 1)], 28)
    f.box("gloss", (18.0, 0, z + 0.04), (0.80, 0.80, 0.08), 0.03, 4)
    f.box("windscreen", (18.0, 0, z + 0.085), (0.60, 0.60, 0.012), 0.005)
    f.rod("steel", (24.15, 0, 5.65), (24.45, 0, 7.4), 0.024, 14, r1=0.015)
    f.lathe("steel", (24.45, 0, 7.4), (24.46, 0, 7.47), [(0.02, 0), (0.032, 0.5), (0.002, 1)], 14)


def side_gear():
    for s in (-1, 1):
        for x in (-6.5, -7.9):
            with f.turned((x, s * 3.95, UPPER + 0.38), "X", 0):
                f.lathe("gloss", (-0.55, 0, 0), (0.55, 0, 0), [(0.02, 0), (0.24, 0.015), (0.28, 0.05), (0.28, 0.485), (0.295, 0.49), (0.295, 0.51), (0.28, 0.515), (0.28, 0.95), (0.24, 0.985), (0.02, 1)], 40)
                for d in (-0.32, 0.32):
                    f.torus("steel", (d, 0, 0), (1, 0, 0), 0.285, 0.010, 44, 8)
                    f.box("steel", (d, 0, -0.32), (0.06, 0.44, 0.10), 0.02)
        ring = V((-9.35, s * 3.37, UPPER + 1.05))
        f.torus("orange", ring + V((0, s * 0.05, 0)), (0, 1, 0), 0.29, 0.060, 48, 16)
        for x in (-16.8, -11.5, -4.2):
            f.box("steel", (x, s * (breadth(x, MAIN) - 0.33), MAIN + 0.012), (0.50, 0.16, 0.024), 0.008)
            for d in (-0.14, 0.14):
                f.lathe("steel", (x + d, s * (breadth(x, MAIN) - 0.33), MAIN), (x + d, s * (breadth(x, MAIN) - 0.33), MAIN + 0.24), [(0.06, 0), (0.045, 0.1), (0.045, 0.75), (0.065, 0.86), (0.055, 1)], 20)


VIEWS = {
    "quarter": ((-46, 40, 13), (0, 0, 3.6), 38), "bow": ((48, 34, 9), (2, 0, 3.8), 40), "anchor": ((21, 9, 5), (18.6, 2, 3.2), 45), "mast": ((-14, 9, 14), (-2.5, 0, 11.3), 45), "side": ((2, 74, 6), (0, 0, 4.6), 42), "stern": ((-37, 10, 8), (-18, 0, 3.2), 35),
    "above": ((-28, -24, 34), (0, 0, 5), 38), "wheel": ((22, 9, 9), (7, 0, 6.2), 38), "sun": ((-13, 10, 14), (-1, 0, 8), 32), "nose": ((31, 9, 10), (17, 0, 4.6), 35),
}
PARTS = (hull, stern, decks, lofts, houses, wings, mast, living, foredeck, side_gear)


def picture_it(names):
    whole = assemble("motoryacht", PARTS, COLOURS, {})
    lo, hi = [V(whole.bound_box[i]) for i in (0, 6)]
    print("BOUNDS", lo, hi)
    use_gpu(40)
    scene = bpy.context.scene
    scene.view_settings.view_transform = "AgX"
    scene.world = bpy.data.worlds.new("sky")
    scene.world.use_nodes = True
    nodes, links = scene.world.node_tree.nodes, scene.world.node_tree.links
    sky = nodes.new("ShaderNodeTexSky")
    sky.sun_elevation, sky.sun_rotation = math.radians(28), math.radians(140)
    links.new(sky.outputs[0], nodes["Background"].inputs[0])
    nodes["Background"].inputs[1].default_value = 0.16
    bpy.ops.mesh.primitive_plane_add(size=900)
    sea = material("sea", (0.004, 0.018, 0.026), 0.12)
    bpy.context.object.data.materials.append(sea)
    from room_bake import look
    for name in names:
        eye, to, lens = VIEWS[name]
        look(f"my-{name}", eye, to, lens, (1400, 860), 0.4)


mode = sys.argv[sys.argv.index("--") + 1]
if mode == "look":
    picture_it(sys.argv[sys.argv.index("--") + 2:] or list(VIEWS))
else:
    room.walls = {}
    bake("motoryacht", PARTS, mode, MOVING, [], COLOURS, {})
    print("MOVING", {k: (tuple(a), tuple(b)) for k, (a, b) in MOVING.items()})
