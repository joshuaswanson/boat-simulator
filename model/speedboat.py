"""Builds the speedboat and writes /tmp/lv1/speedboat-raw.glb and /tmp/lv1/speedboat_light.npy.
Run: blender -b --factory-startup --python speedboat.py -- look|draft|final [views]"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from motoryacht_kit import *
from mathutils.bvhtree import BVHTree
from room_bake import assemble, bake, look
from speedboat_lines import AISLE, BOW_BENCH, BOW_SOLE, BRIDGE, SOLE, STEM, STERN, WELL_AFT, WELL_FORE, WELL_ROUND, aisle_y, breadth, chine_y, chine_z, clamp, crown, ease, inside_y, keel, lerp, rail_y, rail_z, well_y

BLUE, WHITE, RED = (0.010, 0.060, 0.230), (0.74, 0.75, 0.74), (0.50, 0.020, 0.014)
COLOURS = {
    "white": (WHITE, 0.2), "liner": ((0.70, 0.70, 0.68), 0.45), "blue": (BLUE, 0.15), "red": (RED, 0.3), "black": ((0.014, 0.014, 0.016), 0.4), "rubber": ((0.018, 0.018, 0.018), 0.75), "plastic": ((0.024, 0.025, 0.027), 0.55),
    "vinyl": ((0.68, 0.67, 0.63), 0.5), "accent": ((0.030, 0.085, 0.22), 0.5), "piping": (BLUE, 0.5), "stitch": ((0.40, 0.40, 0.38), 0.7), "teak": ((0.30, 0.205, 0.125), 0.75), "caulk": ((0.030, 0.030, 0.030), 0.8),
    "steel": ((0.60, 0.60, 0.59), 0.2, 1.0), "alloy": ((0.55, 0.56, 0.57), 0.35, 1.0), "void": ((0.004, 0.004, 0.004), 0.9), "tint": ((0.03, 0.035, 0.04), 0.05), "letters": (BLUE, 0.35), "ink": ((0.012, 0.012, 0.014), 0.4),
    "dash": ((0.036, 0.038, 0.042), 0.6), "wood": ((0.17, 0.060, 0.022), 0.2), "navRed": ((0.55, 0.02, 0.01), 0.25), "navGreen": ((0.02, 0.42, 0.10), 0.25), "beacon": ((0.9, 0.9, 0.86), 0.25), "lit": ((0.55, 0.20, 0.02), 0.4), "rope": ((0.56, 0.55, 0.50), 0.95),
    "wheelgrip": ((0.022, 0.022, 0.024), 0.6), "wheelsteel": ((0.60, 0.60, 0.59), 0.2, 1.0), "wheelhub": ((0.024, 0.025, 0.027), 0.5), "leversteel": ((0.60, 0.60, 0.59), 0.2, 1.0), "levergrip": ((0.022, 0.022, 0.024), 0.5),
    "driveleg": ((0.030, 0.031, 0.034), 0.35), "drivesteel": ((0.55, 0.55, 0.54), 0.3, 1.0), "propsteel": ((0.62, 0.62, 0.60), 0.18, 1.0),
}
SIDES = (1, -1)
UP, OUT, FORE = V((0, 0, 1)), V((0, 1, 0)), V((1, 0, 0))
HELM_Y = -0.56
WHEEL, WHEEL_AXIS = V((0.075, HELM_Y, 0.835)), V((-0.86, 0, 0.51)).normalized()
LEVER = V((0.02, -1.000, 0.735))
DRIVE, PROP = V((-3.02, 0, -0.22)), V((-3.36, 0, -0.60))
FACE = V((-0.80, 0, 0.60)).normalized()
GAUGES, SCREEN = V((0.352, HELM_Y, 1.015)), V((0.352, -0.880, 1.005))
STATIONS = sorted({*np.linspace(STERN, 0.6, 30), *np.linspace(0.6, 2.9, 40), *np.linspace(2.9, STEM, 12)})


def capped(mat, half, x, away):
    """closes a body whose half section is `half` with a flat end facing along x"""
    ring = [V((x, p.x, p.y)) for p in half] + [V((x, -p.x, p.y)) for p in half[::-1] if p.x > 1e-5]
    kept = [p for i, p in enumerate(ring) if (p - ring[i - 1]).length > 1e-5]
    panel(mat, kept, (away, 0, 0))


def both(mat, half, xs, ref, flip=False):
    rows = [half(x) for x in xs]
    for s in SIDES:
        sheet(mat, [[V((x, s * row[k].x, row[k].y)) for x, row in zip(xs, rows)] for k in range(len(rows[0]))], ref, flip)


def bottom(x):
    """the half section from the keel out to the rail, with two lifting strakes and a reversed chine"""
    low, wide, high = keel(x), chine_y(x), chine_z(x)
    fade = clamp((STEM - 0.35 - x) / 1.1)
    at = lambda t, drop=0.0: V((wide * t, lerp(low, high, t) - drop * fade))
    under = [at(0), at(0.12), at(0.30), at(0.355, 0.026), at(0.375), at(0.60), at(0.665, 0.026), at(0.69), at(0.90), at(1.0, 0.028), V((wide + 0.020 * fade, high - 0.012 * fade)), V((wide + 0.016 * fade, high + 0.006))]
    return under + [V((max(breadth(x, z), wide + 0.016 * fade * (1 - t) ** 3), z)) for t in np.linspace(0.08, 1, 12) for z in (lerp(high, rail_z(x), t),)]


def hull():
    both("white", bottom, STATIONS, (0, 0, 0.3))
    capped("white", bottom(STERN), STERN, -1)
    capped("white", bottom(STEM), STEM, 1)
    along = np.linspace(STERN, STEM, 90)
    port = [V((x, rail_y(x) + 0.004, rail_z(x) - 0.004)) for x in along]
    loop = port + [V((p.x, -p.y, p.z)) for p in port[::-1]]
    f.tube("rubber", loop, 0.026, 12, closed=True)
    f.tube("steel", [p + V((0.0, 0.022 * math.copysign(1, p.y), 0)) if p.x < STEM - 0.02 else p + V((0.022, 0, 0)) for p in loop], 0.0085, 8, closed=True)


def floor_z(x):
    return BOW_SOLE if x > 0.97 else SOLE


def rims():
    """matching runs along the opening in the deck and along the rail outside it, from the stern to the centre of the bow"""
    inner = [V((x, well_y(x), crown(x))) for x in np.linspace(WELL_AFT, WELL_ROUND, 46)]
    outer = [V((x, rail_y(x), rail_z(x))) for x in np.linspace(WELL_AFT, WELL_ROUND, 46)]
    wide, full = well_y(WELL_ROUND), rail_y(WELL_ROUND)
    for p in np.linspace(0, 1, 30)[1:]:
        g = math.cos(p * math.pi / 2)
        x = WELL_ROUND + (WELL_FORE - WELL_ROUND) * (1 - g * g) ** (1 / 2.4)
        inner.append(V((x, wide * g if p < 1 else 0.0, crown(x))))
        low, high = WELL_ROUND, STEM
        for _ in range(40):
            mid = (low + high) / 2
            low, high = (mid, high) if rail_y(mid) > max(full * g, rail_y(STEM)) else (low, mid)
        outer.append(V((low, rail_y(low), rail_z(low))))
    inner.append(inner[-1].copy())
    outer.append(V((STEM, 0, rail_z(STEM))))
    return inner, outer


def coaming(p, q):
    """the section of the gunwale from the rail q up, over and in to the opening p"""
    across = V((p.x - q.x, p.y - q.y, 0))
    wide, way = across.length, across.normalized()
    top = lambda d: crown(lerp(q.x, p.x, d / wide)) + 0.055 * wide * math.sin(math.pi * clamp(d / wide)) * clamp((wide - 0.2) / 0.3)
    spots = [(0, q.z)] + [(0.003, q.z + 0.03), (0.012, q.z + 0.052), (0.028, q.z + 0.068)] + [(d, top(d)) for d in np.linspace(0.05, wide - 0.05, 7)] + [(wide - 0.022, top(wide) - 0.004), (wide - 0.006, top(wide) - 0.016), (wide, top(wide) - 0.034), (wide - 0.012, top(wide) - 0.052)]
    return [V((q.x, q.y, 0)) + way * d + V((0, 0, z)) for d, z in spots]


def deck():
    inner, outer = rims()
    runs = [coaming(p, q) for p, q in zip(inner, outer)]
    for s in SIDES:
        sheet("white", [[V((c[k].x, s * c[k].y, c[k].z)) for c in runs] for k in range(len(runs[0]))], (0.2, 0, -2.0))
        lip = [c[-1] for c in runs]
        sheet("liner", [[V((p.x, s * p.y, p.z)) for p in lip], *[[V((p.x, s * min(max(p.y - o, 0), inside_y(p.x, z(p.x))), z(p.x))) for p in lip] for o, z in ((0.004, lambda x: 0.64), (0.020, lambda x: 0.42), (0.035, lambda x: floor_z(x) - 0.03))]], (0.2, 0, 0.5), flip=True)
        for a, b in ((-1.55, -0.52), (-0.42, 0.05), (1.10, 1.92)):
            xs = np.linspace(a, b, 16)
            y = lambda x, t: lerp(rail_y(x) - 0.045, well_y(x) + 0.040, t)
            sheet("dash", [[V((x, s * y(x, t), crown(x) + 0.0075 - 0.006 * (t in (0, 1)))) for x in xs] for t in (0, 0.06, 0.94, 1)], (0, 0, -3))

    def aft(x):
        wide, low = rail_y(x), rail_z(x)
        return [V(p) for p in ((wide, low), (wide - 0.003, low + 0.03), (wide - 0.012, low + 0.052), (wide - 0.028, low + 0.068), (wide - 0.05, low + 0.075), (wide - 0.16, low + 0.076), (wide - 0.30, low + 0.07), (0, low + 0.07))]
    xs = [STERN, STERN + 0.012, STERN + 0.035, *np.linspace(STERN + 0.07, WELL_AFT, 14)]
    drop = lambda x: 0.045 * (1 - math.sqrt(1 - clamp((STERN + 0.05 - x) / 0.05) ** 2))
    shaped = lambda x: [V((p.x, max(p.y - drop(x), rail_z(x)))) for p in aft(x)]
    both("white", shaped, xs, (-2.2, 0, -1.5))
    capped("white", shaped(STERN), STERN, -1)
    f.box("liner", (WELL_AFT - 0.012, 0, 0.42), (0.03, 2 * well_y(WELL_AFT) + 0.04, 0.72), 0.004, 1)


def sole():
    xs = sorted({*np.linspace(WELL_AFT + 0.01, WELL_ROUND, 30), *np.linspace(WELL_ROUND, WELL_FORE - 0.02, 12)})
    for z, a, b in ((SOLE, WELL_AFT, 0.97), (BOW_SOLE, 0.97, 2.12)):
        part = [a + 0.001, *[x for x in xs if a + 0.01 < x < b - 0.01], b]
        sheet("teak", [[V((x, t * inside_y(x, z), z)) for x in part] for t in (-1, 0, 1)], (0, 0, -3))
        for y in np.arange(-0.98, 0.99, 0.07):
            run = [x for x in part if inside_y(x, z) - 0.02 > abs(y) and not (abs(y) > 0.36 and x > 0.98)]
            if len(run) > 1:
                f.tube("caulk", [V((x, y, z - 0.0015)) for x in (run[0], run[-1])], 0.0035, 4)
    panel("liner", [V((0.97, y, z)) for y, z in ((-0.9, SOLE - 0.01), (0.9, SOLE - 0.01), (0.9, BOW_SOLE), (-0.9, BOW_SOLE))], (-1, 0, 0))
    f.tube("alloy", [V((0.968, y, BOW_SOLE - 0.002)) for y in (-AISLE, AISLE)], 0.009, 10)
    for s in SIDES:
        f.tube("caulk", [V((x, s * (min(well_y(x), 2) - 0.06), SOLE - 0.0005)) for x in xs if x < 0.6], 0.0045, 6)


def pad(mat, path, tall, puff=0.02, soft=0.045, trim="piping", base=0.0):
    """a stuffed cushion on the current frame's plane, over a closed outline"""
    normals, middle = outward(path), sum(path, V((0, 0))) / len(path)
    round_ = [(soft * (1 - math.cos(a)), base + tall - soft * (1 - math.sin(a))) for a in np.linspace(0, math.pi / 2, 6)]
    rows = [[V((*(p - m * o), z)) for p, m in zip(path, normals)] for o, z in [(0.006, base), (0, base + 0.01), *round_]]
    inner = [V((p.x, p.y)) for p in rows[-1]]
    rows += [[V((*p.lerp(middle, t), base + tall + puff * (1 - (1 - t) ** 2.2))) for p in inner] for t in (0.12, 0.3, 0.55, 0.8, 1.0)]
    sheet(mat, rows, (middle.x, middle.y, base + tall * 0.4), closed=True)
    if trim:
        f.tube(trim, [V((*(p - m * soft * 0.25), base + tall - soft * 0.30)) for p, m in zip(path, normals)][::2], 0.0045, 6, closed=True)


def slab_of(cx, cy, long, wide, r=0.06):
    return rounded([(cx - long / 2, cy - wide / 2, r), (cx + long / 2, cy - wide / 2, r), (cx + long / 2, cy + wide / 2, r), (cx - long / 2, cy + wide / 2, r)])


def seam(points, r=0.0028):
    f.tube("stitch", points, r, 5)


def quilt(cx, cy, long, wide, tall, puff, along=(), across=(), soft=0.045):
    """seams sewn over a pad of the given size, running lengthwise at some offsets and crosswise at others"""
    a, b = long / 2 - soft, wide / 2 - soft
    top = lambda x, y: V((cx + x, cy + y, tall + puff * (1 - max(abs(x) / a, abs(y) / b) ** 2.2) + 0.0018))
    for y in along:
        seam([top(x, y) for x in np.linspace(-a, a, 21)])
    for x in across:
        seam([top(x, y) for y in np.linspace(-b, b, 21)])


def sunpad():
    """two sunbathing cushions over the engine, and the bench across the front of them"""
    z = rail_z(-2.3) + 0.066
    for s in SIDES:
        with f.turned((0, 0, z)):
            pad("vinyl", slab_of(-2.36, s * 0.465, 0.90, 0.90, 0.09), 0.085, 0.018)
    with f.turned((0, 0, z)):
        for s in SIDES:
            quilt(-2.36, s * 0.465, 0.90, 0.90, 0.085, 0.018, across=(-0.27, 0, 0.27))
    wide = well_y(-1.5) - 0.055
    f.box("liner", (-1.46, 0, 0.215), (0.54, 2 * wide, 0.27), 0.02, 4)
    for k in (-1, 0, 1):
        with f.turned((0, 0, 0.345)):
            pad("accent" if k == 0 else "vinyl", slab_of(-1.455, k * wide * 0.667, 0.57, wide * 0.655, 0.07), 0.125, 0.02)
        with f.wall((-1.722, k * wide * 0.667, 0.67), (0, 1, 0), (-0.17, 0, 1)):
            pad("accent" if k == 0 else "vinyl", slab_of(0, 0, wide * 0.655, 0.36, 0.07), 0.095, 0.018)
            quilt(0, 0, wide * 0.655, 0.36, 0.095, 0.018, across=(-0.13, 0.0, 0.13))
            f.box("liner", (0, 0, 0.004), (wide * 0.655 - 0.055, 0.305, 0.02), 0.006, 2)
        with f.turned((0, 0, 0.345)):
            quilt(-1.455, k * wide * 0.667, 0.57, wide * 0.655, 0.125, 0.02, along=(-0.13, 0.0, 0.13))
    for s in SIDES:
        with f.wall((-1.188, s * 0.45, 0.215), (0, 1, 0), UP):
            f.surround("black", (0, 0, 0), 0.52, 0.17, 0.03, [(-0.002, 0.0), (0.004, 0.004), (0.010, 0.0)], 5)
            f.rod("steel", (0, 0.045, 0), (0, 0.045, 0.012), 0.016, 18)


def bolsters():
    """padded panels along the inside of the cockpit and the bow"""
    for s in SIDES:
        for x0, x1, low, high in ((-1.18, 0.20, 0.36, 0.70), (1.10, WELL_FORE, 0.62, 0.80)):
            xs = [x for x in rims_x() if x0 <= x <= x1]
            high = min(high, crown(x0) - 0.08)
            depth = lambda t: 0.045 * max(1 - abs(2 * t - 1) ** 5, 0) ** 0.5
            places = [V((x, max(well_y(x) - 0.010, 0))) for x in xs]
            slopes = [(places[min(i + 1, len(xs) - 1)] - places[max(i - 1, 0)]).normalized() for i in range(len(xs))]
            if x1 > 1:
                slopes[-1] = V((0, -1))
            faded = lambda x: min(1, 30 * (x - x0 + 0.002), 1 if x1 > 1 else 30 * (x1 - x + 0.002))
            rows = []
            for t in np.linspace(0, 1, 13):
                z = lambda x: lerp(low, high + crown(x) - crown(x0), t)
                inset = [p + V((w.y, -w.x)) * (depth(t) * faded(x) + 0.03 * clamp((0.62 - z(x)) / 0.56)) for p, w, x in zip(places, slopes, xs)]
                rows.append([V((p.x, s * max(min(p.y, inside_y(p.x, z(x))), 0), z(x))) for p, x in zip(inset, xs)])
            sheet("vinyl", rows, (0.5, 0, 0.6), flip=True)
            f.tube("piping", [p + V((0, -s * 0.001, 0)) for p in rows[9]], 0.004, 6)
            f.tube("piping", [p + V((0, -s * 0.001, 0)) for p in rows[3]], 0.004, 6)
        with f.wall((-0.92, s * (well_y(-0.92) - 0.030), 0.240), (s, 0, 0), UP):
            f.lathe("black", (0, 0, 0), (0, 0, 0.012), [(0.088, 0), (0.088, 0.5), (0.080, 1), (0.070, 0.7)], 36)
            for r in (0.016, 0.032, 0.048, 0.064):
                f.torus("steel" if r == 0.016 else "black", (0, 0, 0.010), UP, r, 0.004, 32, 6)


def rims_x():
    return sorted({*np.linspace(-1.76, WELL_ROUND, 60), *[WELL_ROUND + (WELL_FORE - WELL_ROUND) * math.sin(a) for a in np.linspace(0.05, math.pi / 2, 24)]})


def bow_lounge():
    """the seats round the bow, with their moulded base"""
    x0, x1 = 1.00, WELL_FORE - 0.03
    xs = sorted({x0, *[x for x in rims_x() if x0 + 0.01 < x < x1 and not 1.45 < x < 2.08], *[1.45 + 0.62 * math.sin(a) for a in np.linspace(0, math.pi / 2, 18)], 2.0705})

    def half(x):
        out, into = max(min(well_y(x) - 0.030, inside_y(x, BOW_BENCH)), 0.012), min(aisle_y(x), max(well_y(x) - 0.05, 0))
        tuck = min(0.012, into)
        foot = min(into + tuck, inside_y(x, BOW_SOLE))
        lift = (BOW_BENCH - BOW_SOLE) * math.sqrt(clamp((x1 + 0.02 - x) / 0.10))
        r = min(0.045, (out - into) * 0.3)
        return [V((foot, BOW_SOLE - 0.01)), V((into + tuck, 0.44)), V((into, 0.452)), V((into, max(BOW_SOLE + lift - r, 0.453)))] + [V((into + r * (1 - math.cos(a)), BOW_SOLE + lift - r + r * math.sin(a))) for a in np.linspace(0.3, math.pi / 2, 5)] + [V((lerp(into + r, out, t), BOW_SOLE + lift + 0.02 * math.sin(math.pi * t))) for t in (0.2, 0.4, 0.6, 0.8, 1.0)]
    both(lambda i: "liner" if i < 2 else "vinyl", half, xs, (1.4, 0, 0.0))
    for s in SIDES:
        f.tube("piping", [V((x, s * (half(x)[6].x), half(x)[6].y + 0.001)) for x in xs if aisle_y(x) > 0.02], 0.0045, 6)
        for x in (1.42, 1.80, 2.12):
            seam([V((x, s * p.x, p.y + 0.0005)) for p in half(x)[8:]])
        with f.wall((0.995, s * 0.655, 0.765), (0, 1, 0), (-0.05, 0, 1)):
            f.box("liner", (0, 0, 0.002), (0.605, 0.245, 0.02), 0.006, 2)
            pad("accent", slab_of(0, 0, 0.66, 0.30, 0.07), 0.075, 0.018)
            quilt(0, 0, 0.66, 0.30, 0.075, 0.018, across=(-0.11, 0.11))
    seam([V((x, 0, half(x)[-1].y + 0.0005 - 0.02 * 0)) for x in xs if aisle_y(x) <= 0.02], 0.003)


def bucket(cy):
    """a helm chair on its pedestal"""
    x, seat = -0.50, 0.50
    f.lathe("steel", (x, cy, SOLE), (x, cy, seat - 0.12), [(0.135, 0), (0.135, 0.025), (0.12, 0.045), (0.048, 0.07), (0.044, 0.98), (0.060, 1)], 36)
    f.box("plastic", (x, cy, seat - 0.105), (0.30, 0.30, 0.035), 0.012, 4)
    f.box("white", (x, cy, seat - 0.055), (0.50, 0.52, 0.075), 0.030, 4)
    with f.turned((0, 0, seat - 0.03)):
        pad("vinyl", slab_of(x - 0.02, cy, 0.40, 0.46, 0.09), 0.095, 0.02)
        pad("accent", slab_of(x + 0.205, cy, 0.125, 0.50, 0.055), 0.125, 0.012)
    with f.turned((0, 0, seat - 0.03)):
        quilt(x - 0.02, cy, 0.40, 0.46, 0.095, 0.02, along=(-0.09, 0.09))
    n, tall = 21, 0.58
    foot = V((x - 0.235, cy, seat - 0.045))

    def ring(v):
        """one level of the back: its padded front, then its shell"""
        end = math.sqrt(max(1 - (2 * abs(v - 0.5)) ** 9, 0.0))
        half = lerp(0.265, 0.225, v ** 2) * (0.75 + 0.25 * end)
        wing = lambda u: 0.115 * abs(u) ** 3 * (1 - 0.35 * v)
        thick = 0.082 * (0.35 + 0.65 * end)
        at = lambda u, d: foot + V((wing(u) + d - 0.16 * v - 0.05 * v * v, u * half, tall * v))
        front = [at(u, thick * (0.55 + 0.45 * math.sqrt(max(1 - abs(u) ** 8, 0)))) for u in np.linspace(-1, 1, n)]
        back = [at(u, -0.012 * (1 - abs(u) ** 6)) for u in np.linspace(1, -1, n)]
        return front + back
    levels = [ring(v) for v in (0, 0.012, 0.03, 0.07, *np.linspace(0.14, 0.86, 9), 0.93, 0.97, 0.988, 1)]
    rows = [[level[k % (2 * n)] for level in levels] for k in range(2 * n + 1)]
    sheet(lambda i: "white" if i >= n - 1 else "accent" if i in (0, 1, 2, n - 2, n - 3, n - 4) else "vinyl", rows, foot + V((-0.09, 0, 0.29)))
    for k, away in ((0, -1), (-1, 1)):
        panel("vinyl", levels[k], (0, 0, away))
    for k in (3, n - 4):
        f.tube("piping", [level[k] + V((0.001, 0, 0)) for level in levels[2:-2]], 0.0042, 6)
    for v in (0.28, 0.42, 0.56, 0.70):
        seam([p + V((0.0008, 0, 0)) for p in ring(v)[3:n - 3]])


def seats():
    bucket(HELM_Y)
    bucket(-HELM_Y)


def console_shape():
    return [(p.x, p.y) for p in rounded([(0.98, SOLE - 0.01, 0), (0.98, BRIDGE, 0.035), (0.44, BRIDGE + 0.025, 0.05), (0.235, 0.805, 0.05), (0.225, 0.735, 0.03), (0.34, 0.66, 0.04), (0.56, 0.58, 0.05), (0.64, SOLE - 0.01, 0)], 6)]


def consoles():
    shape = console_shape()
    clean = [p for i, p in enumerate(shape) if math.dist(p, shape[i - 1]) > 1e-4]
    for s in SIDES:
        a, b = sorted((s * AISLE, s * 1.052))
        with f.wall((0, 0, 0), (1, 0, 0), (0, 0, 1)):
            before = len(f.parts.get("white", ([],))[0])
            f.prism("white", clean, -b, -a, 0.012, 3)
        for p in f.parts["white"][0][before:]:
            p.y = s * min(abs(p.y), max(breadth(p.x, p.z) - 0.02, AISLE))
        rows = [[V((x + n.x * 0.004, s * y, z + n.y * 0.004)) for y in (AISLE + 0.03, 1.03)] for (x, z), n in dash_run()]
        sheet("dash", rows, (0.7, 0, 0.6))


def dash_run():
    """the soft-topped part of the console's section, from the windshield round to under its aft edge, with the way each point faces"""
    line = [V(p) for p in console_shape()]
    line = [p for i, p in enumerate(line) if i == 0 or (p - line[i - 1]).length > 1e-4]
    keep = [i for i, p in enumerate(line) if 0 < i < len(line) - 1 and p.y > 0.70 and p.x < 0.90]
    out = []
    for i in keep:
        d = (line[i + 1] - line[i - 1]).normalized()
        out.append((line[i], V((d.y, -d.x)) * (1 if V((d.y, -d.x)).dot(line[i] - V((0.65, 0.55))) > 0 else -1)))
    return out


def helm():
    """gauges, screen, switches, wheel and throttle to starboard"""
    up = FACE.cross(V((0, -1, 0)))
    for centre, wide, tall in ((GAUGES, 0.40, 0.165), (SCREEN, 0.225, 0.150)):
        with f.wall(centre, (0, -1, 0), up):
            f.box("dash", (0, -0.018, -0.075), (wide + 0.030, tall + 0.055, 0.150), 0.026, 4)
            f.surround("plastic", (0, 0, 0), wide, tall, 0.022, [(-0.004, -0.002), (0.0, 0.004), (0.010, 0.006), (0.016, 0.0), (0.017, -0.012)], 6)
    with f.wall(GAUGES, (0, -1, 0), up):
        f.box("wood", (0, 0, -0.001), (0.396, 0.161, 0.006), 0.002, 1)
        for x, y, r in ((-0.103, 0.010, 0.058), (0.103, 0.010, 0.058), (0.0, 0.040, 0.030), (0.0, -0.036, 0.030), (-0.176, -0.052, 0.018), (0.176, -0.052, 0.018)):
            f.lathe("steel", (x, y, 0.0), (x, y, 0.012), [(r + 0.008, 0), (r + 0.008, 0.55), (r + 0.004, 1), (r, 0.9), (r - 0.001, 0.3)], 44)
            f.lathe("black", (x, y, 0.0), (x, y, 0.0048), [(r - 0.0005, 0), (r - 0.0005, 1)], 44)
    slope = V((-0.585, 0, 0.81)).normalized()
    over = slope.cross(V((0, -1, 0)))
    for s, y0, count in ((-1, 0.915, 6), (1, 0.44, 3)):
        with f.wall((0.318, s * y0, 0.873), (0, -1, 0), over):
            f.box("black", (0, 0, 0.003), (0.034 * count + 0.02, 0.058, 0.010), 0.004, 2)
            for k in range(count):
                x = 0.034 * (k - (count - 1) / 2)
                with f.turned((x, 0, 0.010), "X", 7 if k % 2 else -7):
                    f.box("plastic", (0, 0, 0.002), (0.024, 0.040, 0.010), 0.003, 2)
                f.quad("lit", (x, 0.013, 0.0136), 0.010, 0.0035)
    with f.wall((0.305, HELM_Y - 0.185, 0.862), (0, -1, 0), over):
        f.lathe("steel", (0, 0, 0), (0, 0, 0.010), [(0.019, 0), (0.019, 0.6), (0.013, 1)], 24)
        f.box("steel", (0, 0, 0.026), (0.022, 0.0025, 0.030), 0.001, 1)
        f.torus("red", (0, -0.012, 0.046), (1, 0, 0), 0.013, 0.0032, 20, 6)
        f.coil("red", [V((0, -0.020, 0.055)), V((0.01, -0.07, 0.05)), V((0.02, -0.11, 0.01)), V((0.03, -0.12, -0.03))], 0.0022, 0.007, 20)
    column = WHEEL - WHEEL_AXIS * 0.20
    f.lathe("plastic", column, WHEEL - WHEEL_AXIS * 0.045, [(0.072, 0), (0.060, 0.35), (0.040, 0.6), (0.036, 1)], 28)
    side = V((0, -1, 0))
    ahead = WHEEL_AXIS.cross(side)
    around = lambda a, r, d=0.0: WHEEL + (side * math.cos(a) + ahead * math.sin(a)) * r + WHEEL_AXIS * d
    f.tube("wheelgrip", [around(a, 0.172) for a in np.linspace(0, math.tau, 65)[:-1]], 0.0145, 14, closed=True)
    for a in (math.pi / 2, math.pi * 7 / 6, math.pi * 11 / 6):
        for d in (-0.13, 0.13):
            f.tube("wheelsteel", f.curve([around(a + 2.2 * d, 0.036, -0.018), around(a + d, 0.095, -0.012), around(a + 0.55 * d, 0.170, 0.0)], 5), 0.0062, 10)
    for k in range(48):
        a = math.tau * k / 48
        f.tube("wheelhub", [around(a, 0.1575, 0.0015), around(a + 0.05, 0.1575, -0.0015)], 0.0014, 5)
    f.lathe("wheelhub", WHEEL - WHEEL_AXIS * 0.05, WHEEL + WHEEL_AXIS * 0.012, [(0.030, 0), (0.046, 0.35), (0.048, 0.8), (0.036, 1)], 32)
    f.lathe("wheelsteel", WHEEL + WHEEL_AXIS * 0.010, WHEEL + WHEEL_AXIS * 0.0145, [(0.026, 0), (0.026, 0.6), (0.020, 1)], 28)
    with f.wall((LEVER.x, LEVER.y - 0.008, LEVER.z), (-1, 0, 0), UP):
        f.box("plastic", (0, 0, 0.0), (0.115, 0.150, 0.065), 0.022, 4)
    f.lathe("steel", LEVER + V((0, 0.018, 0)), LEVER + V((0, 0.032, 0)), [(0.038, 0), (0.038, 0.7), (0.030, 1)], 28)
    f.lathe("leversteel", LEVER + V((0, 0.030, 0)), LEVER + V((0, 0.046, 0)), [(0.026, 0), (0.026, 0.8), (0.018, 1)], 24)
    top = LEVER + V((0.0, 0.052, 0.170))
    f.tube("leversteel", f.curve([LEVER + V((0, 0.040, 0)), LEVER + V((0, 0.046, 0.08)), top], 6), 0.0095, 12)
    f.lathe("levergrip", top - V((0, 0.032, 0)), top + V((0, 0.072, 0)), [(0.014, 0), (0.021, 0.1), (0.023, 0.5), (0.021, 0.9), (0.013, 1)], 22)
    f.lathe("levergrip", top + V((0, 0.02, 0.0)), top + V((0, 0.02, 0.026)), [(0.010, 0), (0.010, 0.8), (0.006, 1)], 14)


def passenger():
    """glovebox, stereo and handhold to port"""
    with f.wall((0.222, 0.68, 0.776), (0, -1, 0), (0.12, 0, 1)):
        f.surround("black", (0, 0, 0.0035), 0.42, 0.075, 0.018, [(-0.002, -0.004), (0.0015, 0.0012), (0.005, -0.004)], 5)
        f.box("steel", (0, 0.022, 0.006), (0.05, 0.014, 0.010), 0.004, 2)
    f.tube("steel", f.curve([V((0.33, 0.47, 0.900)), V((0.285, 0.475, 0.945)), V((0.283, 0.56, 0.958)), V((0.283, 0.80, 0.958)), V((0.285, 0.885, 0.945)), V((0.33, 0.89, 0.900))], 6), 0.0125, 14)
    for y in (0.47, 0.89):
        f.lathe("steel", (0.345, y, 0.878), (0.322, y, 0.910), [(0.026, 0), (0.026, 0.3), (0.015, 0.8)], 20)
    with f.wall((0.50, 0.68, BRIDGE + 0.026), (0, -1, 0), (1, 0, 0.05)):
        for x in (-0.18, 0.18):
            cup(x, 0.10)
    for s in SIDES:
        for x in (-1.36, 1.50):
            with f.wall((x, s * ((rail_y(x) + well_y(x)) / 2 + 0.005), crown(x) + 0.002), (1, 0, 0), (0, 1, 0)):
                f.lathe("dash", (0, 0, 0.0), (0, 0, 0.008), [(0.056, 0), (0.056, 1)], 36)
                cup(0, 0, 0.008)


def cup(x, y, z=0.0):
    f.lathe("steel", (x, y, z), (x, y, z + 0.006), [(0.047, 0), (0.047, 0.6), (0.041, 1), (0.037, 0.5)], 36)
    f.lathe("void", (x, y, z), (x, y, z + 0.0036), [(0.0372, 0), (0.0372, 1)], 30)


def windshield():
    foot = [(-0.34, 1.112), (0.10, 1.098), (0.48, 1.050), (0.76, 0.925), (0.915, 0.70), (0.970, 0.36), (0.985, 0.0)]
    head = [(-0.34, 1.095, 0.060), (0.00, 1.055, 0.225), (0.27, 0.975, 0.335), (0.465, 0.835, 0.382), (0.585, 0.62, 0.397), (0.640, 0.32, 0.402), (0.655, 0.0, 0.403)]
    whole = lambda run: [V((*p, 0)) if len(p) < 3 else V(p) for p in run] + [V((p[0], -p[1], p[2] if len(p) > 2 else 0)) for p in run[-2::-1]]
    n = 9
    level = lambda x: lerp(crown(min(x, 0.5)), BRIDGE + 0.025 * clamp((0.98 - x) / 0.54), ease(0.34, 0.49, x)) + 0.013
    low = [V((p.x, p.y, level(p.x))) for p in f.curve(whole(foot), n)]
    high = [V((q.x, q.y, p.z + q.z)) for q, p in zip(f.curve(whole(head), n), low)]
    m, centre = len(low), 5 * n + 3
    swell = lambda i, t: V((0.03 * math.sin(math.pi * i / (m - 1)), 0.022 * math.cos(math.pi * i / (m - 1)), 0)) * math.sin(math.pi * t) * min(1, i / n, (m - 1 - i) / n)
    rows = [[p.lerp(q, t) + swell(i, t) for i, (p, q) in enumerate(zip(low, high))] for t in np.linspace(0, 1, 7)]
    sheet("tint", rows, (0.0, 0, 0.9))
    sheet("tint", [[p.lerp(V((0.0, 0, p.z)), 0.006) for p in row] for row in rows], (0.0, 0, 0.9), flip=True)
    f.tube("alloy", [p + V((0, 0, 0.004)) for p in high], 0.0125, 10)
    f.tube("alloy", low, 0.0135, 10)
    f.tube("rubber", [p - V((0, 0, 0.012)) for p in low], 0.0125, 8)
    for s in SIDES:
        for flip in (False, True):
            sheet("white", [[V((p.x, p.y, p.z - drop)) for p in low if s * p.y > AISLE + 0.02] for drop in (0.004, 0.075)], (0.2, 0, 0.8), flip=flip)
    for s in SIDES:
        at = lambda i: i if s > 0 else m - 1 - i
        for i in (2 * n, 4 * n - 3, centre):
            f.tube("alloy", [row[at(i)] for row in rows], 0.0115 if i != centre else 0.014, 10)
        f.tube("alloy", [low[at(0)], high[at(0)]], 0.0125, 10)
        i = at(4 * n - 3)
        f.tube("alloy", [high[i].lerp(low[i], 0.25), V((0.46, s * 0.86, BRIDGE + 0.028))], 0.008, 10)
        f.lathe("steel", (0.46, s * 0.86, BRIDGE + 0.018), (0.46, s * 0.86, BRIDGE + 0.034), [(0.022, 0), (0.022, 0.4), (0.012, 1)], 16)
    y = low[centre].y
    f.box("alloy", (0.978, 0, BRIDGE + 0.004), (0.040, 2 * y + 0.03, 0.022), 0.006, 2)
    for z in (0.10, 0.30):
        p = low[centre].lerp(high[centre], z / 0.4)
        f.box("steel", (p.x + 0.010, -p.y, p.z + 0.01), (0.022, 0.036, 0.040), 0.005, 2)
    p = low[centre].lerp(high[centre], 0.5)
    f.box("plastic", (p.x - 0.012, p.y - 0.01, p.z), (0.026, 0.030, 0.055), 0.006, 2)
    f.lathe("plastic", (0.70, HELM_Y, 0.913), (0.70, HELM_Y, 0.935), [(0.055, 0), (0.052, 0.6), (0.045, 1)], 30)
    f.lathe("black", (0.70, HELM_Y, 0.934), (0.70, HELM_Y, 0.985), [(0.044, 0), (0.042, 0.4), (0.030, 0.8), (0.010, 1)], 30)


def deck_fittings():
    for s in SIDES:
        for x in (-2.72, -0.10, 2.36):
            y = rail_y(x) - (0.105 if x < 2 else 0.11)
            cleat(V((x, s * y, crown(x) + (0.0 if x < 2 else 0.006))), V((1, 0, 0)) if x < 2 else V((0.72, -s * 0.69, 0)))
        xs = np.linspace(1.12, 2.55, 14)
        lift = lambda x: 0.105 * min(1, math.sqrt(clamp((x - 1.10) / 0.10)), math.sqrt(clamp((2.57 - x) / 0.10)))
        y = lambda x: rail_y(x) - 0.045
        run = [V((1.10, s * y(1.10), crown(1.10) - 0.01))] + [V((x, s * y(x), crown(x) + lift(x))) for x in xs] + [V((2.57, s * y(2.57), crown(2.57) - 0.01))]
        f.tube("steel", f.curve(run, 5), 0.0125, 14)
        for x in (1.10, 1.60, 2.10, 2.57):
            foot = V((x, s * y(x), crown(x) - 0.004))
            f.lathe("steel", foot, foot + UP * 0.010, [(0.028, 0), (0.028, 0.5), (0.016, 1)], 20)
            if 1.2 < x < 2.5:
                f.rod("steel", foot, foot + UP * 0.112, 0.0095, 12)
        x = -1.98
        side = V((x, s * (breadth(x, 0.52) + 0.004), 0.52))
        with f.wall(side, (s, 0, 0) if s < 0 else (-1, 0, 0), UP):
            f.box("black", (0, 0, 0.001), (0.36, 0.085, 0.012), 0.008, 4)
            for k in range(4):
                f.box("steel", (0, -0.026 + 0.0173 * k, 0.009), (0.33, 0.0065, 0.008), 0.003, 2)
    skin = BVHTree.FromPolygons(*f.parts["white"][:2])
    top = lambda x, y=0.0: skin.ray_cast(V((x, y, 3)), -UP)[0].z
    hatch = rounded([(2.68, -0.17, 0.03), (2.98, -0.085, 0.03), (2.98, 0.085, 0.03), (2.68, 0.17, 0.03)])
    f.tube("black", [V((p.x, p.y, top(p.x, p.y) + 0.001)) for p in hatch], 0.0035, 6, closed=True)
    f.box("steel", (2.715, 0, top(2.715) + 0.003), (0.03, 0.05, 0.012), 0.004, 2)
    tip = V((3.095, 0, top(3.095) - 0.004))
    f.box("steel", tip + V((0, 0, 0.004)), (0.115, 0.070, 0.016), 0.006, 4)
    for s, mat in ((1, "navRed"), (-1, "navGreen")):
        f.box(mat, tip + V((0.008, s * 0.0165, 0.028)), (0.075, 0.031, 0.034), 0.012, 4)
    f.box("steel", tip + V((-0.004, 0, 0.047)), (0.092, 0.060, 0.010), 0.004, 2)
    z = 0.36
    stem = next(x for x in np.linspace(STEM, 1.5, 900) if keel(x) <= z)
    f.lathe("steel", (stem - 0.02, 0, z), (stem + 0.012, 0, z - 0.004), [(0.026, 0), (0.026, 0.7), (0.016, 1)], 18)
    f.torus("steel", (stem + 0.032, 0, z - 0.008), (0, 1, 0), 0.024, 0.0075, 26, 10)
    pole = V((-2.80, -0.86, rail_z(-2.8) + 0.07))
    f.lathe("steel", pole, pole + UP * 0.02, [(0.030, 0), (0.030, 0.4), (0.016, 1)], 20)
    f.rod("alloy", pole, pole + UP * 0.92, 0.010, 14)
    f.lathe("black", pole + UP * 0.90, pole + UP * 0.94, [(0.016, 0), (0.024, 0.5), (0.024, 1)], 20)
    f.lathe("beacon", pole + UP * 0.94, pole + UP * 0.985, [(0.021, 0), (0.021, 0.7), (0.015, 1)], 20)
    f.lathe("black", pole + UP * 0.985, pole + UP * 0.998, [(0.024, 0), (0.024, 0.6), (0.010, 1)], 20)
    coil = V((-2.62, 0.97, crown(-2.62) + 0.010))
    f.tube("rope", [coil + V(((0.062 - 0.0009 * k / 6) * 1.35 * math.cos(k * math.tau / 24), (0.062 - 0.0009 * k / 6) * 0.80 * math.sin(k * math.tau / 24), 0.010 * k / 24)) for k in range(24 * 4 + 1)], 0.0062, 8)


def cleat(at, along):
    over = along.normalized()
    for d in (-0.028, 0.028):
        f.lathe("steel", at + over * d, at + over * d + UP * 0.030, [(0.013, 0), (0.009, 0.4), (0.009, 1)], 14)
    f.tube("steel", f.curve([at - over * 0.082 + UP * 0.041, at - over * 0.045 + UP * 0.035, at + over * 0.045 + UP * 0.035, at + over * 0.082 + UP * 0.041], 5), 0.0085, 12)


def ladder():
    """the boarding ladder, folded forward onto the platform about a hinge at its aft edge"""
    deck, port, half, hinge = 0.2185, 0.34, 0.145, V((-3.452, 0, 0.250))
    side = lambda s, x, z: V((x, port + s * half, z))
    for s in SIDES:
        f.box("steel", (hinge.x, port + s * half, deck + 0.002), (0.075, 0.062, 0.006), 0.0025, 2)
        for d in (-0.0185, 0.0185):
            f.box("steel", (hinge.x, port + s * half + d, deck + 0.022), (0.034, 0.005, 0.042), 0.002, 2)
        for x in (-0.025, 0.025):
            f.lathe("steel", (hinge.x + x, port + s * half, deck + 0.004), (hinge.x + x, port + s * half, deck + 0.0075), [(0.0055, 0), (0.0055, 0.4), (0.003, 1)], 12)
        f.rod("steel", side(s, hinge.x, hinge.z) - V((0, 0.025, 0)), side(s, hinge.x, hinge.z) + V((0, 0.025, 0)), 0.0065, 14)
        f.lathe("steel", side(s, hinge.x - 0.012, hinge.z), side(s, hinge.x + 0.020, hinge.z), [(0.014, 0), (0.015, 0.2), (0.015, 1)], 18)
        f.box("rubber", (-3.045, port + s * half, deck + 0.0085), (0.036, 0.030, 0.019), 0.004, 2)
    rail = lambda s: [side(s, hinge.x, hinge.z), side(s, -3.10, hinge.z - 0.004), side(s, -3.045, hinge.z - 0.004)]
    f.tube("steel", f.curve([*rail(1), side(0.80, -3.006, hinge.z - 0.004), side(0, -2.998, hinge.z - 0.004), side(-0.80, -3.006, hinge.z - 0.004), *rail(-1)[::-1]], 6), 0.0125, 14)
    for x in (-3.365, -3.235, -3.105):
        f.box("steel", (x, port, hinge.z - 0.002), (0.052, 2 * half - 0.010, 0.014), 0.005, 2)
        f.box("rubber", (x, port, hinge.z + 0.0062), (0.036, 2 * half - 0.050, 0.004), 0.0015, 1)
        for k in (-1, 0, 1):
            f.tube("rubber", [V((x + 0.011 * k, port - half + 0.032, hinge.z + 0.0082)), V((x + 0.011 * k, port + half - 0.032, hinge.z + 0.0082))], 0.0016, 5)


def platform():
    """the swimming platform with its ladder and tow eye"""
    outline = rounded([(STERN + 0.10, 1.02, 0), (-3.36, 1.00, 0.20), (-3.52, 0.62, 0.30), (-3.52, -0.62, 0.30), (-3.36, -1.00, 0.20), (STERN + 0.10, -1.02, 0)], 9)
    clean = [(p.x, p.y) for i, p in enumerate(outline) if (p - outline[i - 1]).length > 1e-4]
    f.prism("white", clean, 0.135, 0.215, 0.022, 4)
    bare = [V(p) for p in clean]
    inner = [p - m * 0.075 for p, m in zip(bare, outward(bare))]
    flat("teak", inner, 0.2185)
    f.tube("caulk", [V((p.x, p.y, 0.2175)) for p in inner], 0.0045, 6, closed=True)
    for y in np.arange(-0.84, 0.85, 0.07):
        edge = max(-3.445 + 0.0 * y, -3.445 + 0.55 * max(abs(y) - 0.62, 0))
        f.tube("caulk", [V((edge + 0.01, y, 0.2175)), V((STERN + 0.01, y, 0.2175))], 0.0032, 4)
    for s in SIDES:
        f.tube("white", [V((STERN + 0.01, s * 0.70, -0.02)), V((-3.22, s * 0.70, 0.135))], 0.022, 12)
    ladder()
    f.lathe("steel", (STERN + 0.002, 0, 0.42), (STERN - 0.014, 0, 0.42), [(0.042, 0), (0.042, 0.6), (0.030, 1)], 28)
    f.lathe("steel", (STERN - 0.012, 0, 0.42), (STERN - 0.085, 0, 0.42), [(0.014, 0), (0.014, 0.7), (0.026, 0.8), (0.026, 1)], 22)
    for s in SIDES:
        f.torus("steel", (STERN - 0.026, s * 0.88, 0.40), (0, 1, 0), 0.025, 0.0075, 26, 10)
        f.lathe("steel", (STERN + 0.002, s * 0.88, 0.40), (STERN - 0.010, s * 0.88, 0.40), [(0.032, 0), (0.032, 0.6), (0.020, 1)], 20)
        f.lathe("black", (STERN + 0.01, s * 0.42, 0.02), (STERN - 0.045, s * 0.42, 0.015), [(0.056, 0), (0.054, 0.6), (0.050, 1), (0.042, 1), (0.042, 0.3)], 28)
        f.box("steel", (STERN - 0.13, s * 0.68, -0.135), (0.27, 0.34, 0.006), 0.002, 1)
        f.tube("black", [V((STERN + 0.005, s * 0.68, 0.045)), V((STERN - 0.17, s * 0.68, -0.125))], 0.0125, 12)
        f.lathe("black", (STERN + 0.002, s * 0.68, 0.045), (STERN - 0.02, s * 0.68, 0.038), [(0.030, 0), (0.030, 0.7), (0.018, 1)], 16)
    f.lathe("steel", (STERN + 0.002, 0.95, 0.10), (STERN - 0.008, 0.95, 0.10), [(0.018, 0), (0.018, 0.5), (0.012, 1)], 16)


def blade_section(profile, y):
    return [V((x, y * w, z)) for x, w, z in profile]


def sterndrive():
    f.box("black", (STERN - 0.018, 0, -0.105), (0.05, 0.36, 0.40), 0.030, 4)
    f.lathe("rubber", (STERN - 0.02, 0, -0.10), DRIVE + V((-0.02, 0, 0.12)), [(0.120, 0)] + [(0.118 - 0.012 * (k % 2) - 0.0025 * k, 0.1 + 0.8 * k / 9) for k in range(10)] + [(0.09, 1)], 28)

    def leg(z):
        """fore and aft reach and half width of the drive's casing at a height below its pivot"""
        table_ = ((0.10, -0.03, -0.33, 0.085), (0.04, 0.01, -0.37, 0.095), (-0.06, 0.00, -0.35, 0.085), (-0.14, -0.04, -0.30, 0.055), (-0.21, -0.06, -0.29, 0.042), (-0.30, -0.07, -0.30, 0.036), (-0.36, -0.06, -0.32, 0.040))
        zs = [t[0] for t in table_][::-1]
        return [float(np.interp(z, zs, [t[k] for t in table_][::-1])) for k in (1, 2, 3)]
    rows = []
    for z in (*np.linspace(0.13, 0.10, 4), *np.linspace(0.06, -0.38, 16)):
        a, b, w = leg(z)
        shrink = math.sqrt(max(1 - clamp((z - 0.09) / 0.045) ** 2, 0.02))
        mid, half = (a + b) / 2, (a - b) / 2 * lerp(0.6, 1, shrink)
        rows.append([DRIVE + V((mid + half * math.cos(t), w * shrink * math.copysign(abs(math.sin(t)) ** 0.8, math.sin(t)), z)) for t in np.linspace(0, math.tau, 29)[:-1]])
    sheet("driveleg", rows, DRIVE + V((-0.18, 0, -0.12)), closed=True)
    panel("driveleg", rows[0], (0, 0, 1))
    plate_ = rounded([(-3.03, 0.06, 0.03), (-3.20, 0.105, 0.05), (-3.52, 0.115, 0.05), (-3.56, 0.0, 0.05), (-3.52, -0.115, 0.05), (-3.20, -0.105, 0.05), (-3.03, -0.06, 0.03)])
    f.prism("driveleg", [(p.x, p.y) for i, p in enumerate(plate_) if (p - plate_[i - 1]).length > 1e-4], -0.402, -0.388, 0.004, 2)
    f.lathe("driveleg", PROP + V((0.36, 0, 0)), PROP + V((-0.02, 0, 0)), [(0.004, 0), (0.026, 0.05), (0.045, 0.16), (0.056, 0.34), (0.058, 0.7), (0.054, 1)], 28)
    fin = [(PROP.x + 0.22, -0.63), (PROP.x + 0.14, -0.80), (PROP.x + 0.05, -0.835), (PROP.x + 0.01, -0.80), (PROP.x + 0.02, -0.63)]
    with f.wall((0, 0, 0), (1, 0, 0), (0, 0, 1)):
        f.prism("driveleg", fin, -0.008, 0.008, 0.006, 2)
    for s in SIDES:
        f.tube("drivesteel", [DRIVE + V((0.03, s * 0.115, 0.02)), DRIVE + V((-0.22, s * 0.105, -0.055))], 0.019, 14)
        f.tube("drivesteel", [DRIVE + V((-0.20, s * 0.105, -0.049)), DRIVE + V((-0.29, s * 0.098, -0.076))], 0.010, 12)
        f.lathe("drivesteel", DRIVE + V((-0.29, s * 0.085, -0.076)), DRIVE + V((-0.29, s * 0.112, -0.076)), [(0.017, 0), (0.017, 0.8), (0.010, 1)], 14)
    f.lathe("propsteel", PROP + V((-0.022, 0, 0)), PROP + V((-0.185, 0, 0)), [(0.054, 0), (0.056, 0.3), (0.053, 0.85), (0.058, 1), (0.048, 1), (0.046, 0.6)], 30)
    f.lathe("propsteel", PROP + V((-0.13, 0, 0)), PROP + V((-0.175, 0, 0)), [(0.022, 0), (0.022, 0.5), (0.013, 1)], 6)
    for k in range(3):
        turn = Matrix.Rotation(math.tau * k / 3, 4, "X")
        front, rear = [], []
        for r in np.linspace(0.05, 0.188, 12):
            t = (r - 0.05) / 0.138
            chord = 0.165 * math.sqrt(max(1 - (2 * abs(t - 0.42) / 1.18) ** 3.2, 0.0)) * (1 - 0.86 * ease(0.82, 1.0, t)) + 0.008
            pitch = math.atan2(0.53, math.tau * r)
            middle = 0.35 * t * t
            row = [(math.cos(pitch) * c * chord / r + middle, -0.095 - 0.03 * t - math.sin(pitch) * c * chord, 1 - (2 * c) ** 2) for c in np.linspace(-0.5, 0.5, 9)]
            for side, d in ((front, 1), (rear, -1)):
                side.append([PROP + (turn @ V((x + d * 0.0045 * bulge * (1.1 - t), r * math.sin(a), r * math.cos(a)))) for a, x, bulge in row])
        middle = PROP + (turn @ V((-0.11, 0, 0.12)))
        sheet("propsteel", front, middle + V((-0.5, 0, 0)))
        sheet("propsteel", rear, middle + V((0.5, 0, 0)))


def graphics():
    """the blue sheer band with its red pinstripe, the maker's badge and the registration, and the name across the stern"""
    for s in SIDES:
        at = lambda x, t, out=0.0026: V((x, s * (breadth(x, lerp(chine_z(x), rail_z(x), t)) + out), lerp(chine_z(x), rail_z(x), t)))
        xs = np.linspace(STERN + 0.004, 2.86, 90)
        low = lambda x: lerp(0.40, 0.60, ease(-2.9, 0.4, x)) + 0.30 * ease(1.0, 2.86, x)
        high = lambda x: 0.915
        sheet("blue", [[at(x, lerp(low(x), high(x), r)) for x in xs] for r in np.linspace(0, 1, 7)], (0, 0, 0.2))
        xs = np.linspace(STERN + 0.004, 2.66, 80)
        sheet("red", [[at(x, low(x) - 0.055 + 0.022 * r * (1 - 0.6 * ease(1.5, 2.66, x))) for x in xs] for r in (0, 1)], (0, 0, 0.2))
        written(s, "WN 4417 JK", 1.72, 0.40, 0.115, "ink", "Arial Black.ttf")
        written(s, "CASCADE 210", -1.05, 0.755, 0.095, "white", "Arial Bold Italic.ttf")
    with f.wall((STERN - 0.0025, 0, 0.545), (0, -1, 0), UP):
        lettering("SEAS THE DAY", 0.17, 0.001, "letters", "Brush Script.ttf", painted=True)
    with f.wall((STERN - 0.0025, 0.58, 0.345), (0, -1, 0), UP):
        lettering("SEATTLE, WA", 0.062, 0.001, "letters", "Georgia.ttf", painted=True)


def written(s, words, x, t, high, mat, face):
    """letters laid onto the topsides"""
    z = lerp(chine_z(x), rail_z(x), t)
    place = lambda x, z: V((x, s * breadth(x, z), z))
    fore, up = (place(x + 0.2, z) - place(x - 0.2, z)).normalized(), (place(x, z + 0.04) - place(x, z - 0.04)).normalized()
    before = len(f.parts.get(mat, ([],))[0])
    with f.wall(place(x, z), -fore if s > 0 else fore, up):
        lettering(words, high, 0.001, mat, face, painted=True)
    for p in f.parts[mat][0][before:]:
        p.y = s * (breadth(p.x, p.z) + 0.0045)


VIEWS = {
    "whole": ((7.0, 5.6, 2.6), (0, 0, 0.45), 48), "quarter": ((-6.8, 5.4, 2.8), (-0.3, 0, 0.45), 48), "side": ((0, 10.5, 1.2), (0, 0, 0.45), 52), "bow": ((5.4, -2.6, 1.9), (1.9, 0, 0.62), 48), "astern": ((-6.4, -1.4, 1.2), (-2.9, 0, 0.15), 50),
    "helm": ((-0.50, HELM_Y, 1.42), (0.9, HELM_Y - 0.05, 0.95), 24), "dash": ((-0.35, HELM_Y, 1.35), (0.33, -0.66, 0.92), 34), "cockpit": ((-1.9, 1.5, 2.4), (-0.35, -0.2, 0.5), 32), "top": ((0.0, 0.3, 7.6), (0, 0, 0.2), 42), "lounge": ((0.4, 0.3, 2.2), (1.9, 0, 0.5), 28), "behind": ((-2.35, 0.75, 1.75), (-1.62, 0.1, 0.65), 32), "track": ((0.1, 1.9, 1.7), (0.6, 0.75, 0.93), 38), "ladder": ((-4.35, 0.95, 0.95), (-3.24, 0.34, 0.22), 42), "ladderaft": ((-4.6, 0.10, 0.50), (-3.3, 0.36, 0.20), 50), "under": ((-5.2, 3.4, -1.7), (-1.6, 0, -0.1), 42),
}
PARTS = (hull, deck, sole, sunpad, bolsters, bow_lounge, seats, consoles, helm, passenger, windshield, deck_fittings, platform, sterndrive, graphics)


def picture_it(chosen):
    assemble("speedboat", PARTS, COLOURS, {})
    use_gpu(32)
    glass = bpy.data.materials["tint"].node_tree.nodes["Principled BSDF"]
    glass.inputs["Alpha"].default_value = 0.35
    scene = bpy.context.scene
    scene.view_settings.view_transform = "AgX"
    scene.world = bpy.data.worlds.new("sky")
    scene.world.use_nodes = True
    scene.world.node_tree.nodes["Background"].inputs[0].default_value = (0.55, 0.70, 0.88, 1)
    scene.world.node_tree.nodes["Background"].inputs[1].default_value = 0.8
    sun = bpy.data.objects.new("sun", bpy.data.lights.new("sun", "SUN"))
    sun.data.energy, sun.data.angle, sun.rotation_euler = 4.0, 0.01, (-0.75, 0.45, 0.25)
    scene.collection.objects.link(sun)
    for name in chosen:
        eye, to, lens = VIEWS[name]
        look(f"sb-{name}", eye, to, lens, (1300, 900), 0.0)


if __name__ == "__main__":
    mode = sys.argv[sys.argv.index("--") + 1]
    if mode == "look":
        picture_it(sys.argv[sys.argv.index("--") + 2:] or list(VIEWS))
    else:
        room.walls = {}
        bake("speedboat", PARTS, mode, {}, [], COLOURS, {}, clear=("tint",))
