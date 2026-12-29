"""Builds the motor yacht's outside, bakes its light and writes /tmp/lv1/motoryacht-raw.glb.
Run: blender -b --factory-startup --python motoryacht.py -- [look|draft|final] [view…]"""
import json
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


BOW_GAPS, SUN_GAP = [(-2.75, -1.95), (1.95, 2.75)], (-2.42, -1.70)
AT_THE_BOW, AT_THE_STAIR = lambda p: p.x > 6, lambda p: p.x < -11
BOW_STEPS, FLIGHT = [(UPPER - (UPPER - FORE) * (k + 1) / 3, 0.31 * (k + 1)) for k in range(2)], {"foot": -15.22, "head": -12.52, "rises": 13}


def bow_edge(side, reach):
    """the brow of the upper deck across one of the gaps in its bulwark, `reach` metres further forward"""
    low, high = next(g for g in BOW_GAPS if g[0] * side > 0)
    front = [p for p in part_of(UPPER_LINE, lambda p: p.x > -2.2) if AT_THE_BOW(p)]
    ahead = open_normals(front)
    out = []
    for y in np.linspace(low + 0.02, high - 0.02, 9):
        k = min(range(len(front) - 1), key=lambda i: 0 if min(front[i].y, front[i + 1].y) <= y <= max(front[i].y, front[i + 1].y) else 1)
        t = (y - front[k].y) / (front[k + 1].y - front[k].y)
        out.append(front[k].lerp(front[k + 1], t) + ahead[k].lerp(ahead[k + 1], t).normalized() * reach)
    return out


def step_outline(side, back, reach):
    return bow_edge(side, back) + bow_edge(side, reach)[::-1]


def treads():
    """the far edge, near edge and height of every step up to the sun deck"""
    n = FLIGHT["rises"]
    going = (FLIGHT["head"] - FLIGHT["foot"]) / (n - 1)
    return [(FLIGHT["foot"] + going * k, FLIGHT["foot"] + going * (k + 1), UPPER + (SUN - UPPER) * (k + 1) / n) for k in range(n - 1)]


def ways():
    """the steps down to the foredeck and the stair up to the sun deck"""
    for side in (-1, 1):
        for z, reach in BOW_STEPS:
            f.prism("gloss", [tuple(p) for p in step_outline(side, -0.35, reach)], FORE - 0.01, z - 0.022, 0.012, 2)
            f.prism("teak", [tuple(p) for p in step_outline(side, reach - 0.33, reach + 0.012)], z - 0.024, z, 0.006, 2)
        for end in (0, -1):
            at = lambda reach, z: V((*bow_edge(side, reach)[end], z))
            f.tube("steel", f.curve([at(-0.20, UPPER + 0.965), at(0.02, UPPER + 0.965), at(0.20, UPPER + 0.90), at(0.72, FORE + 0.92), at(0.86, FORE + 0.80), at(0.88, FORE + 0.6), at(0.88, FORE)], 7), 0.021, 12)
            f.lathe("steel", at(0.88, FORE), at(0.88, FORE + 0.02), [(0.05, 0), (0.05, 0.5), (0.03, 1)], 18)
    y0, y1 = SUN_GAP
    steps = treads()
    for x0, x1, z in steps:
        f.box("teak", ((x0 + x1) / 2 + 0.01, (y0 + y1) / 2, z - 0.02), (x1 - x0 + 0.05, y1 - y0 - 0.05, 0.04), 0.010)
        f.box("lamp", (x0 - 0.014, (y0 + y1) / 2, z - 0.030), (0.006, 0.07, 0.008), 0.002, 1)
    slope = (SUN - UPPER) / (FLIGHT["head"] - FLIGHT["foot"])
    x0, x1 = FLIGHT["foot"] - 0.05, FLIGHT["head"] + 0.04
    line = lambda x: UPPER + 0.12 + slope * (x - FLIGHT["foot"])
    for y in (y0, y1):
        with f.wall((0, y + 0.02, 0), (1, 0, 0), (0, 0, 1)):
            f.prism("gloss", [(x0, UPPER), (x0 + 0.20, UPPER), (x1, line(x1) - 0.27), (x1, SUN - 0.01), (x1 - 0.14, SUN - 0.01), (x0, line(x0) + 0.08)], 0, 0.04, 0.010, 2)
        hand = lambda x: V((x, y, line(x) + 0.86))
        f.tube("steel", f.curve([V((x0 - 0.02, y, UPPER + 0.02)), V((x0 - 0.02, y, UPPER + 0.5)), V((x0 - 0.02, y, UPPER + 0.86)), V((x0 + 0.05, y, UPPER + 1.0)), hand(x0 + 0.22), hand(x1 - 0.42), V((x1 - 0.1, y, SUN + 0.99)), V((x1 + 0.24, y, SUN + 1.02))], 8), 0.021, 12)
        for x in (x0 + 0.9, x0 + 1.75):
            f.rod("steel", (x, y, line(x) + 0.02), (x, y, hand(x).z), 0.014, 12)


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


def parted(path, gaps, within):
    """an open line broken wherever it crosses one of the spans of y in `gaps`"""
    runs, run = [], []
    shut = lambda p: not (within(p) and any(a < p.y < b for a, b in gaps))
    for a, b in zip(path, path[1:]):
        cuts = sorted({0.0, 1.0, *(t for y in sum(gaps, ()) if abs(b.y - a.y) > 1e-9 for t in [(y - a.y) / (b.y - a.y)] if 0 < t < 1)})
        for t0, t1 in zip(cuts, cuts[1:]):
            if shut(a.lerp(b, (t0 + t1) / 2)):
                run += [a.lerp(b, t0)] if not run else []
                run.append(a.lerp(b, t1))
            elif run:
                runs.append(run)
                run = []
    return runs + ([run] if run else [])


def bulwark(path, z, tall, lean, mat="gloss", cap="steel", inset=0.10, middle=None):
    m = open_normals(path)
    row = lambda o, h: [V((*(p + d * o), z + h)) for p, d in zip(path, m)]
    middle = middle or sum(path, V((0, 0))) / len(path)
    ref = (middle.x, middle.y, z)
    sheet(mat, [row(-inset, 0), row(-inset - lean, tall)], ref)
    sheet(mat, [row(-inset - 0.13, 0), row(-inset - 0.13 - lean, tall)], ref, flip=True)
    sheet(mat, [row(-inset - lean, tall), row(-inset - lean - 0.02, tall + 0.02), row(-inset - lean - 0.11, tall + 0.02), row(-inset - lean - 0.13, tall)], (middle.x, middle.y, -50))
    f.tube(cap, [p + V((0, 0, 0.045)) for p in row(-inset - lean - 0.065, tall)], 0.024, 12)
    for i, along in ((0, path[0] - path[1]), (-1, path[-1] - path[-2])):
        end = [row(-inset, 0)[i], row(-inset - lean, tall)[i], row(-inset - lean - 0.02, tall + 0.02)[i], row(-inset - lean - 0.11, tall + 0.02)[i], row(-inset - lean - 0.13, tall)[i], row(-inset - 0.13, 0)[i]]
        facing = (end[1] - end[0]).cross(end[-1] - end[0]).dot(V((*along, 0))) > 0
        f.add(mat, end, [list(range(6)) if facing else list(range(6))[::-1]])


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
    for run in parted(front, BOW_GAPS, AT_THE_BOW):
        bulwark(run, UPPER, 0.92, 0.04, middle=V((4.0, 0)))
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
    for run in parted([p - d * 0.22 for p, d in zip(aft, open_normals(aft))], [SUN_GAP], AT_THE_STAIR):
        rail([V((*p, SUN)) for p in run], 1.02, glazed=True)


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
        a, b = sorted((house.find(gap["aft"] - 0.12, side * 3.1), house.find(-8.4, side * 3.3)))
        n = 6
        w = (b - a) / n
        for k in range(n):
            pane(house, a + w * k + 0.0125, a + w * (k + 1) - 0.0125, gap["sill"] - 0.36, gap["head"], 0.05, "glazing", ref, 0.012)
        light = V((5.4, side * 3.02, UPPER + 0.62))
        f.box("black", light, (0.36, 0.16, 0.24), 0.02)
        f.lathe("navGreen" if side < 0 else "navRed", light + V((0.02, side * 0.06, -0.07)), light + V((0.02, side * 0.06, 0.07)), [(0.05, 0), (0.055, 0.2), (0.055, 0.8), (0.05, 1)], 20)
        lifebuoy(house, house.find(-8.98, side * 3.3), UPPER + 1.15, ref)
    aft_doors(house, -10.0, 2.7, UPPER, ref)


def lifebuoy(wall, s, z, ref):
    radius, thick = 0.29, 0.060
    at, out = wall(s, z), normal_of(wall, s, z, ref)
    along = V((0, 0, 1)).cross(out).normalized()
    up = out.cross(along)
    spot = lambda turn, far, proud: at + (along * math.cos(turn) + up * math.sin(turn)) * far + out * proud
    f.torus("orange", at + out * (thick + 0.004), out, radius, thick, 48, 16)
    for quarter in range(4):
        middle = math.tau * (quarter + 0.5) / 4
        f.tube("gloss", [spot(middle + d, radius, thick + 0.004) for d in np.linspace(-0.14, 0.14, 7)], thick + 0.002, 20)
    for turn in (-math.pi / 2 - 0.55, -math.pi / 2 + 0.55, math.pi / 2):
        rim = radius + thick + 0.010
        f.tube("steel", [spot(turn, rim, -0.01), spot(turn, rim, 2 * thick), spot(turn, rim - 0.012, 2 * thick + 0.016), spot(turn, rim - 0.05, 2 * thick + 0.016)], 0.008, 10)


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
        f.rod("steel", (1.02, side * 1.95, SUN), (0.86, side * 1.95, 9.77), 0.045, 20)
        with f.wall((4.0, side * 4.47, 5.42), (-side, 0, 0), (0, 0, 1)):
            lettering(NAME, 0.38, 0.012, "stripe")


def mast():
    z = HARDTOP
    fin = lambda y: [tuple(p) for p in rounded([(-4.5, z - 0.02, 0.03), (-1.5, z - 0.02, 0.03), (-2.95, z + 1.0, 2.0), (-3.75, z + 3.1, 0.12), (-4.25, z + 3.1, 0.12), (-4.2, z + 1.1, 2.0)], 6)]
    for y, t in ((0.62, 0.16), (-0.62, 0.16)):
        with f.wall((0, y + t / 2, 0), (1, 0, 0), (0, 0, 1)):
            f.prism("gloss", fin(y), 0, t, 0.05, 4)
    for zz, aft, fore, wide in ((z + 1.25, -3.80, -1.85, 1.5), (z + 2.15, -4.14, -2.50, 1.35), (z + 3.05, -4.39, -3.59, 1.35)):
        f.box("gloss", ((aft + fore) / 2, 0, zz), (fore - aft, wide, 0.10), 0.045, 4)
    for name, x, zz, long, seat in (("scanner", -2.18, z + 1.30, 2.1, 0.30), ("sweeper", -2.80, z + 2.20, 1.5, 0.26)):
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
        horn(1.62, s * 0.5, z)
        f.lathe("black", (1.6, s * 1.35, z), (1.6, s * 1.35, z + 0.2), [(0.05, 0), (0.05, 1)], 16)
        f.lathe("steel", (1.5, s * 1.35, z + 0.32), (1.76, s * 1.35, z + 0.32), [(0.10, 0), (0.16, 0.3), (0.16, 1), (0.145, 0.99)], 28)
        f.lathe("lamp", (1.72, s * 1.35, z + 0.32), (1.75, s * 1.35, z + 0.32), [(0.142, 0), (0.142, 1)], 28)


def horn(x, y, z):
    """an air horn: its trumpet and sounder held in saddles on a foot bolted to the roof"""
    axis = z + 0.15
    f.box("steel", (x + 0.17, y, z + 0.004), (0.46, 0.13, 0.024), 0.006, 2)
    for at in (x + 0.02, x + 0.32):
        f.box("steel", (at, y, z + 0.066), (0.030, 0.060, 0.125), 0.006, 2)
        f.torus("steel", (at, y, axis), (1, 0, 0), 0.040, 0.011, 28, 10)
        for s in (-1, 1):
            f.lathe("steel", (at, y + s * 0.046, z + 0.014), (at, y + s * 0.046, z + 0.026), [(0.011, 0), (0.011, 0.8), (0.004, 1)], 6)
    f.lathe("black", (x - 0.13, y, axis), (x - 0.02, y, axis), [(0.02, 0), (0.062, 0.06), (0.066, 0.2), (0.066, 0.8), (0.058, 0.95), (0.03, 1)], 28)
    f.lathe("steel", (x - 0.04, y, axis), (x + 0.55, y, axis), [(0.030, 0), (0.034, 0.5), (0.050, 0.8), (0.100, 1), (0.085, 0.99), (0.02, 0.8)], 28)
    f.cable("black", [(x - 0.075, y, axis - 0.055), (x - 0.085, y, z + 0.055), (x - 0.12, y, z + 0.016), (x - 0.19, y, z + 0.004), (x - 0.22, y, z - 0.02)], 0.009, 6, 8)


def dome(x, y, z, r):
    f.lathe("gloss", (x, y, z), (x, y, z + r * 2.05), [(r * 0.55, 0), (r * 0.6, 0.06)] + [(r * math.sin(a), (r * 1.05 - r * math.cos(a)) / (r * 2.05)) for a in np.linspace(0.75, math.pi - 0.01, 18)], 44)
    f.torus("stripe", (x, y, z + r * 0.62), (0, 0, 1), r * 0.915, 0.006, 44, 6)


def living():
    x = 2.4
    pool = [(1.05, 0), (1.04, -0.10), (1.02, -0.42), (0.74, -0.46), (0.70, -0.56), (0.02, -0.57)]
    circle = lambda r, h: [V((x + r * math.cos(t), r * math.sin(t), SUN + 0.61 + h)) for t in np.linspace(0, math.tau, 60, endpoint=False)]
    rim = lambda r, h: circle(r, h - 0.61)
    sheet("gloss", [rim(r, h) for r, h in ((1.42, 0.0), (1.42, 0.03), (1.37, 0.06), (1.37, 0.56), (1.31, 0.60))], (x, 0, SUN + 0.3), closed=True)
    sheet("varnish", [rim(r, h) for r, h in ((1.39, 0.595), (1.42, 0.605), (1.42, 0.625), (1.40, 0.635), (1.07, 0.635), (1.05, 0.625), (1.045, 0.60))], (x, 0, SUN - 30), closed=True)
    sheet("tile", [circle(r, h) for r, h in pool], (x, 0, SUN - 30), closed=True)
    for s in (-1, 1):
        f.box("gloss", (4.46, s * 0.95, SUN + 0.15), (1.2, 1.8, 0.30), 0.03, 4)
        f.box("gloss", (2.3, s * 2.35, SUN + 0.15), (2.25, 0.9, 0.30), 0.03, 4)
    bar = [tuple(p) for p in rounded([(-2.1, 1.7, 0.4), (-3.3, 1.7, 0.2), (-3.3, -1.7, 0.2), (-2.1, -1.7, 0.4)], 8)]
    with f.turned((0, 0, SUN)):
        f.prism("gloss", bar, 0, 1.02, 0.02, 3)
        f.prism("stone", [(px + (0.06 if px > -2.7 else 0), py * 1.03) for px, py in bar], 1.02, 1.065, 0.012, 3)
        f.box("steel", (-2.8, 0.7, 1.068), (0.42, 0.62, 0.012), 0.004)
        f.tube("steel", f.curve([(-3.05, 0.7, 1.06), (-3.05, 0.7, 1.34), (-2.95, 0.7, 1.40), (-2.86, 0.7, 1.33)], 7), 0.012, 10)


def foredeck():
    z = FORE
    outline = [tuple(p) for p in rounded([(17.1, 1.0, 0.6), (15.1, 1.7, 0.4), (15.1, -1.7, 0.4), (17.1, -1.0, 0.6)], 8)]
    with f.turned((0, 0, z)):
        f.prism("gloss", outline, 0, 0.32, 0.02, 3)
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
            with f.turned((x, s * 3.17, SUN + 0.38), "X", 0):
                f.lathe("gloss", (-0.55, 0, 0), (0.55, 0, 0), [(0.02, 0), (0.24, 0.015), (0.28, 0.05), (0.28, 0.485), (0.295, 0.49), (0.295, 0.51), (0.28, 0.515), (0.28, 0.95), (0.24, 0.985), (0.02, 1)], 40)
                for d in (-0.32, 0.32):
                    f.torus("steel", (d, 0, 0), (1, 0, 0), 0.285, 0.010, 44, 8)
                    f.box("steel", (d, 0, -0.32), (0.06, 0.44, 0.10), 0.02)
        for x in (-16.8, -11.5, -4.2):
            f.box("steel", (x, s * (breadth(x, MAIN) - 0.33), MAIN + 0.012), (0.50, 0.16, 0.024), 0.008)
            for d in (-0.14, 0.14):
                f.lathe("steel", (x + d, s * (breadth(x, MAIN) - 0.33), MAIN), (x + d, s * (breadth(x, MAIN) - 0.33), MAIN + 0.24), [(0.06, 0), (0.045, 0.1), (0.045, 0.75), (0.065, 0.86), (0.055, 1)], 20)


def deck_plan():
    """the floors, walls and rails that loose things meet, for viewer/motoryacht/deck-plan.js"""
    box = lambda x, y, long, wide: [V((x + a * long / 2, y + b * wide / 2)) for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
    solids, fences = [], []
    solid = lambda path, low, high: solids.append([round(low, 3), round(high, 3), [[round(p.x, 3), round(-p.y, 3)] for p in path if True]])

    def fence(path, low, tops):
        tops = tops if isinstance(tops, list) else [tops] * len(path)
        fences.append([round(low, 3), [[round(p.x, 3), round(-p.y, 3), round(t, 3)] for p, t in zip(path, tops)]])
    solid([V(p) for p in [(x, breadth(x, PLATFORM) - 0.05) for x in np.linspace(STERN, -19.7, 14)] + [(x, 0.05 - breadth(x, PLATFORM)) for x in np.linspace(-19.7, STERN, 14)]], -0.5, PLATFORM)
    solid(closed_line(port_line(list(np.linspace(0.4, -19.72, 24)), MAIN, 0.05) + [V((-19.72, 2.35)), V((-20.92, 2.35))]), -0.5, MAIN)
    solid(closed_line(port_line([x for x in stations(8.8, stem(FORE), 30)[::-1] if breadth(x, FORE) > 0.14], FORE, 0.05)), -0.5, FORE)
    thin = lambda path, gap: [p for i, p in enumerate(path) if i == 0 or (p - path[i - 1]).length > gap]
    solid(thin(UPPER_LINE, 0.02), UPPER - 0.30, UPPER)
    solid(thin(SUN_LINE, 0.02), SUN - 0.28, SUN)
    solid(thin(HARDTOP_LINE, 0.02), HARDTOP - 0.24, HARDTOP)
    solid(box(-21.25, 0, 0.70, 4.70), PLATFORM, 3.31)
    for s in (-1, 1):
        for k in range(7):
            x, z = -21.95 + 0.30 * k, PLATFORM + (MAIN - PLATFORM) / 7 * (k + 1)
            outer = breadth(x, 1.5) - 0.05
            solid(box((x - 19.72) / 2, s * (2.35 + outer) / 2, -19.72 - x, outer - 2.35), PLATFORM - 0.1, z)
        solid(box(-15.1, s * 4.30, 2.6, 0.2), MAIN, 4.8)
        solid(box(-10.9, s * 3.86, 2.6, 0.2), UPPER, SUN - 0.2)
        solid(box(-4.6, s * 2.62, 2.4, 0.24), SUN, HARDTOP - 0.2)
        solid(box(0.94, s * 1.95, 0.10, 0.10), SUN, HARDTOP - 0.2)
        solid(box(4.46, s * 0.95, 1.2, 1.8), SUN, SUN + 0.30)
        solid(box(2.3, s * 2.35, 2.25, 0.9), SUN, SUN + 0.30)
        solid(box(20.3, s * 0.62, 0.95, 0.58), FORE, FORE + 0.55)
        solid(box(-7.2, s * 3.17, 2.6, 0.56), SUN, SUN + 0.66)
        for z, reach in BOW_STEPS:
            solid(step_outline(s, -0.35, reach), FORE - 0.02, z)
    solid(rounded(mirrored([(0.6, 3.42, 0.05), (-12.0, 3.42, 0.5)]), 4), MAIN, MAIN_TOP)
    solid(closed_line(port_line(list(np.linspace(8.9, -0.28, 14)), 4.0, 0.0)), -0.5, UPPER - 0.1)
    for x0, x1, z in treads():
        solid(box((x0 + x1) / 2, sum(SUN_GAP) / 2, x1 - x0, SUN_GAP[1] - SUN_GAP[0]), z - 0.2, z)
    house = wheelhouse(z=UPPER)[0]
    solid([V(house(house.long * k / 60, UPPER + 0.5)).xy for k in range(60)], UPPER, SUN - 0.2)
    solid([V((2.4 + 1.40 * math.cos(t), 1.40 * math.sin(t))) for t in np.linspace(0, math.tau, 28, endpoint=False)], SUN, SUN + 0.635)
    solid(rounded([(-2.1, 1.7, 0.4), (-3.3, 1.7, 0.2), (-3.3, -1.7, 0.2), (-2.1, -1.7, 0.4)], 4), SUN, SUN + 1.065)
    solid(rounded([(17.1, 1.0, 0.6), (15.1, 1.7, 0.4), (15.1, -1.7, 0.4), (17.1, -1.0, 0.6)], 4), FORE, FORE + 0.32)
    for s in (-1, 1):
        xs = np.linspace(-0.3, -20.6, 30)
        fence([V((x, s * (breadth(x, MAIN) - 0.17))) for x in xs], MAIN, [sheer(x) for x in xs])
    bow = [x for x in stations(8.8, stem(FORE), 30) if breadth(x, FORE) > 0.14]
    fence([V((x, breadth(x, FORE) - 0.17)) for x in bow] + [V((x, 0.17 - breadth(x, FORE))) for x in bow[::-1]], FORE, [sheer(x) for x in bow] + [sheer(x) for x in bow[::-1]])

    def round_the_edge(path, keep, inset, low, tall, gaps=(), within=lambda p: False):
        edge = part_of(path, keep)
        for run in parted([p - m * inset for p, m in zip(edge, open_normals(edge))], list(gaps), within):
            fence(thin(run, 0.05), low, low + tall)
    round_the_edge(UPPER_LINE, lambda p: p.x > -2.2, 0.22, UPPER, 0.94, BOW_GAPS, AT_THE_BOW)
    round_the_edge(UPPER_LINE, lambda p: p.x < -2.0, 0.17, UPPER, 1.04)
    brow = rounded(mirrored([(6.0, 1.45, 0.9), (4.5, 3.30, 1.3), (-13.0, 3.50, 0.5)]))
    round_the_edge(brow, lambda p: p.x > 0.4, 0.25, SUN, 1.08)
    for s in (-1, 1):
        fence([V((0.7, s * 3.30)), V((-1.8, s * 3.36))], SUN, SUN + 0.64)
    round_the_edge(SUN_LINE, lambda p: p.x < -1.6, 0.22, SUN, 1.04, [SUN_GAP], AT_THE_STAIR)
    return {"solids": solids, "fences": fences}


VIEWS = {
    "bowsteps": ((17.5, 5.5, 8.6), (12.0, 1.4, 5.0), 34), "sunstair": ((-20.5, -7.5, 9.6), (-13.2, -1.6, 6.4), 34), "fromabove": ((5.5, 0.6, 9.3), (13.0, 1.6, 4.6), 30), "stairside": ((-16.8, 0.2, 6.75), (-12.6, -2.2, 6.6), 24),
    "quarter": ((-46, 40, 13), (0, 0, 3.6), 38), "bow": ((48, 34, 9), (2, 0, 3.8), 40), "anchor": ((21, 9, 5), (18.6, 2, 3.2), 45), "mast": ((-14, 9, 14), (-2.5, 0, 11.3), 45), "side": ((2, 74, 6), (0, 0, 4.6), 42), "stern": ((-37, 10, 8), (-18, 0, 3.2), 35),
    "buoy": ((-10.6, 6.4, 6.9), (-8.8, 3.2, 6.2), 40), "above": ((-28, -24, 34), (0, 0, 5), 38), "wheel": ((22, 9, 9), (7, 0, 6.2), 38), "sun": ((-13, 10, 14), (-1, 0, 8), 32), "nose": ((31, 9, 10), (17, 0, 4.6), 35),
}
PARTS = (hull, stern, decks, lofts, houses, wings, mast, living, foredeck, side_gear, ways)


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


LIGHT_CELL = 0.5
FLOORS = {"platform": (PLATFORM, -24.75, -20), "main": (MAIN, -21, 0), "upper": (UPPER, -17.5, 12), "sun": (SUN, -13, 8.5), "fore": (FORE, 9, 24.5)}


def deck_light():
    """how much daylight and lamplight falls on each deck, sampled from the bake"""
    from mathutils.bvhtree import BVHTree
    from mathutils.geometry import barycentric_transform
    whole = bpy.data.objects["motoryacht"]
    mesh, light = whole.data, np.load("/tmp/lv1/motoryacht_light.npy")
    mesh.calc_loop_triangles()
    tris = [tuple(t.vertices) for t in mesh.loop_triangles]
    tree = BVHTree.FromPolygons([v.co for v in mesh.vertices], tris)
    uv, size, out = mesh.uv_layers["light"].uv, light.shape[0], {}
    for name, (z, x0, x1) in FLOORS.items():
        columns, rows, cells = round((x1 - x0) / LIGHT_CELL) + 1, 19, []
        for j in range(rows):
            for i in range(columns):
                spot, _, n, _ = tree.ray_cast(V((x0 + LIGHT_CELL * i, 4.5 - LIGHT_CELL * j, z + 1.2)), V((0, 0, -1)), 1.45)
                if spot is None:
                    cells.append(None)
                    continue
                t = mesh.loop_triangles[n]
                p = barycentric_transform(spot, *(mesh.vertices[v].co for v in t.vertices), *(V((*uv[l].vector, 0)) for l in t.loops))
                cells.append([round(float(c), 4) for c in light[min(int((1 - p.y) * size), size - 1), min(int(p.x * size), size - 1)]])
        known = [c for c in cells if c]
        middle = [round(float(np.median([c[k] for c in known])), 4) for k in (0, 1)]
        out[name] = {"level": z, "x": x0, "columns": columns, "rows": rows, "light": [v for c in cells for v in (c or middle)]}
    return out


def write_plan(light):
    where = Path(__file__).parent / "viewer" / "motoryacht" / "deck-plan.js"
    if light is None and where.exists():
        light = json.loads(where.read_text().split("export const LIT = ")[1])
    plan = {**deck_plan(), "cell": LIGHT_CELL}
    where.write_text(f"export const PLAN = {json.dumps(plan, separators=(',', ':'))}\nexport const LIT = {json.dumps(light or {}, separators=(',', ':'))}\n")
    print("PLAN", len(plan["solids"]), len(plan["fences"]), where.stat().st_size)


mode = sys.argv[sys.argv.index("--") + 1]
if mode == "look":
    picture_it(sys.argv[sys.argv.index("--") + 2:] or list(VIEWS))
elif mode == "plan":
    write_plan(None)
else:
    room.walls = {}
    bake("motoryacht", PARTS, mode, MOVING, [], COLOURS, {})
    print("MOVING", {k: (tuple(a), tuple(b)) for k, (a, b) in MOVING.items()})
    write_plan(deck_light())
