"""Builds the inside of the dreadnought's bridge, behind the red visor, and writes /tmp/lv1/dreadnought-bridge-raw.glb and its light.
Run: blender -b --factory-startup --python dreadnought_bridge.py -- look|draft|final [views]"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from dreadnought import *

FLOOR, CEILING, IN = BALCONY + 0.05, CAB_TOP - 0.2, CAB - 0.22
TALL, LOW, HIGH = CEILING - FLOOR, SILL - FLOOR, HEAD - FLOOR
FLAT, REACH, BEAM = IN * math.cos(math.pi / 8), 1.27, IN * math.sin(math.pi / 8)
WHEEL = V((TOWER.x + 2.85, 0, FLOOR + 1.12))
STATION, BAYS = 0.78, (-0.82, 0.0, 0.82)
DAIS, STEP = (-2.45, -0.22), 0.15
STEEL, BLACK, LEATHER = (0.30, 0.30, 0.29), (0.022, 0.023, 0.022), (0.018, 0.017, 0.016)
COLOURS.update({
    "slab": ((0.200, 0.202, 0.186), 0.5), "steel": ((0.062, 0.068, 0.052), 0.5), "ribs": (BLACK, 0.4), "overhead": ((0.045, 0.047, 0.043), 0.6), "floor": ((0.012, 0.012, 0.013), 0.15), "runner": ((0.115, 0.012, 0.010), 0.6), "inlay": (STEEL, 0.3),
    "gun": ((0.055, 0.057, 0.058), 0.35), "worn": (STEEL, 0.3), "wheel": (BLACK, 0.35), "wheelworn": (STEEL, 0.3), "bezel": (STEEL, 0.35), "facing": ((0.03, 0.03, 0.03), 0.4), "leather": (LEATHER, 0.5), "standard": ((0.16, 0.012, 0.010), 0.9),
    "pilot": ((0.6, 0.65, 0.7), 0.3), "amber": ((0.6, 0.25, 0.03), 0.3), "warning": ((0.30, 0.02, 0.012), 0.45), "plaque": ((0.35, 0.35, 0.33), 0.4), "rubbers": ((0.012, 0.012, 0.012), 0.8),
})
CELLS = {"boiler": (0, 1), "knots": (1, 1), "rudder": (2, 1), "compass": (0, 0), "orders": (1, 0), "revs": (2, 0)}
z = lambda h: FLOOR + h
eight = lambda r: ring_of(TOWER, r)


@contextmanager
def at_side(k, back=0.0):
    """a frame on the inside of one of the eight walls, looking inward"""
    a = math.radians(45 * k)
    way = V((math.cos(a), math.sin(a), 0))
    with f.wall(V((*TOWER, FLOOR)) + way * (FLAT - back), UP.cross(-way), UP):
        yield


@contextmanager
def leaning(u, low, high):
    """a frame in the middle of a sloping face given by its lower and upper (depth, height)"""
    (w0, h0), (w1, h1) = low, high
    with f.wall((u, (h0 + h1) / 2, (w0 + w1) / 2), (1, 0, 0), V((0, h1 - h0, w1 - w0))):
        yield


def profile(mat, section, u0, u1, bevel=0.012, segments=2):
    """a (depth, height) section carried along the wall"""
    with f.wall((u1, 0, 0), (0, 0, 1), (0, 1, 0)):
        f.prism(mat, section, 0, u1 - u0, bevel, segments)


def block(mat, u0, u1, h0, h1, w0, w1, r=0.012, segments=2):
    f.box(mat, ((u0 + u1) / 2, (h0 + h1) / 2, (w0 + w1) / 2), (u1 - u0, h1 - h0, w1 - w0), r, segments)


def heads(points, r=0.016, mat="slab", out=(0, 0, 1)):
    for p in points:
        f.lathe(mat, V(p) - V(out) * 0.004, V(p) + V(out) * r * 0.62, [(r, 0), (r * 0.94, 0.4), (r * 0.62, 0.8), (r * 0.12, 1)], 8)


def screws(points, r=0.007, mat="worn"):
    for x, y, h in points:
        f.lathe(mat, (x, y, h - 0.002), (x, y, h + r * 0.7), [(r, 0), (r, 0.6), (r * 0.6, 1)], 6)


def crest(mat, r, deep, ground=None):
    """the ship's mark: a bar over nested chevrons in an eight-sided frame"""
    corner = lambda s, k: (s * r * math.cos(math.radians(22.5 + 45 * k)), s * r * math.sin(math.radians(22.5 + 45 * k)))
    bevel = min(0.05 * r, deep * 0.3)
    if ground:
        f.prism(ground, [corner(0.98, k) for k in range(8)], 0, deep * 0.35, bevel, 1)
    for k in range(8):
        f.prism(mat, [corner(0.86, k), corner(1.0, k), corner(1.0, k + 1), corner(0.86, k + 1)], 0, deep, 0, 1)
    f.prism(mat, [(-0.56 * r, 0.30 * r), (0.56 * r, 0.30 * r), (0.56 * r, 0.47 * r), (-0.56 * r, 0.47 * r)], 0, deep, bevel, 1)
    for wide, apex, thick in ((0.56, -0.62, 0.21), (0.27, -0.16, 0.0)):
        ring = [(-wide, 0.17), (0, apex), (wide, 0.17)]
        if thick:
            ring += [(wide - thick * 0.92, 0.17), (0, apex + thick * 1.55), (thick * 0.92 - wide, 0.17)]
        f.prism(mat, [(x * r, y * r) for x, y in ring], 0, deep, bevel, 1)


def disc(cell, r, height, n=48):
    """a printed dial lying in the present frame"""
    across, up = CELLS[cell]
    ring = [(math.cos(a), math.sin(a)) for a in np.linspace(0, math.tau, n, endpoint=False)]
    f.add("facing", [V((r * x, r * y, height)) for x, y in ring], [list(range(n))], [[((across + 0.5 + 0.475 * x) / 3, (up + 0.5 + 0.475 * y) / 2) for x, y in ring]])


def gauge(cell, r, rim=0.030):
    """a black-faced dial in a bolted steel case, lying in the present frame"""
    f.lathe("gun", (0, 0, -0.05), (0, 0, 0.030), [(r + rim, 0), (r + rim, 0.80), (r + rim * 0.7, 1)], 56)
    f.torus("bezel", (0, 0, 0.031), (0, 0, 1), r + 0.007, 0.0085, 64, 10)
    disc(cell, r, 0.0315, 56)
    if rim > 0.02:
        screws([((r + rim * 0.74) * math.cos(a), (r + rim * 0.74) * math.sin(a), 0.028) for a in np.linspace(math.pi / 8, math.tau + math.pi / 8, 8, endpoint=False)], 0.006)


def lampline(mats, at, r=0.011):
    for (u, v), mat in zip(at, mats):
        f.lathe("bezel", (u, v, -0.002), (u, v, 0.009), [(r * 1.45, 0), (r * 1.45, 0.5), (r * 1.12, 1)], 18)
        f.lathe(mat, (u, v, 0.006), (u, v, 0.018), [(r, 0), (r * 0.9, 0.5), (r * 0.5, 0.88), (0.001, 1)], 16)


def toggle(u, v, up):
    f.lathe("worn", (u, v, -0.002), (u, v, 0.012), [(0.013, 0), (0.013, 0.6), (0.009, 1)], 6)
    f.lathe("worn", (u, v, 0.008), (u, v + (0.016 if up else -0.016), 0.050), [(0.0042, 0), (0.0052, 0.6), (0.0078, 0.88), (0.003, 1)], 12)


def knob(u, v, r, turn=0.0):
    f.lathe("bezel", (u, v, -0.001), (u, v, 0.004), [(r * 1.5, 0), (r * 1.5, 1)], 32)
    f.lathe("rubbers", (u, v, 0.002), (u, v, 0.026), [(r * 1.1, 0), (r * 1.05, 0.25), (r * 0.9, 0.35), (r * 0.86, 0.9), (r * 0.7, 1)], 24)
    with f.turned((u, v, 0.027), "Z", turn):
        f.box("plaque", (0, r * 0.45, 0.0005), (r * 0.14, r * 0.7, 0.002), 0.0005, 1)


def pilaster(k):
    """a stepped square pier in one corner, footed and capped"""
    with f.turned((*TOWER, FLOOR), "Z", 22.5 + 45 * k):
        for wide, front, back, r in ((0.62, 0.27, 0.10, 0.014), (0.42, 0.37, 0.20, 0.014), (0.20, 0.44, 0.30, 0.012)):
            f.box("slab", (IN - (front + back) / 2, 0, TALL / 2), (front - back, wide, TALL), r, 2)
        for wide, front, low, high in ((0.72, 0.42, 0.0, 0.16), (0.68, 0.46, 0.10, 0.30), (0.70, 0.46, TALL - 0.44, TALL - 0.30), (0.76, 0.52, TALL - 0.32, TALL)):
            f.box("ribs" if low < 1 else "slab", (IN - (front + 0.13) / 2, 0, (low + high) / 2), (front - 0.13, wide, high - low), 0.016, 2)
        for s in SIDES:
            heads([(IN - 0.27, s * 0.26, h) for h in np.arange(0.42, TALL - 0.5, 0.155)], 0.015, out=(-1, 0, 0))
        f.box("ribs", (IN - 0.4415, 0, TALL / 2 - 0.07), (0.005, 0.030, TALL - 0.82), 0.001, 1)


def glazed_wall(openings, low, high, fins):
    """thick armour across a window, cut by square-edged slits between upright fins"""
    edges = [-1.45, *(e for o in openings for e in o), 1.45]
    block("steel", -1.45, 1.45, LOW - 0.02, low, -0.12, 0.13)
    block("steel", -1.45, 1.45, high, HIGH + 0.03, -0.12, 0.13)
    for a, b in zip(edges[::2], edges[1::2]):
        block("steel", a, b, low - 0.005, high + 0.005, -0.118, 0.128)
    for a, b in openings:
        for u0, u1, h0, h1 in ((a - 0.055, b + 0.055, high, high + 0.055), (a - 0.055, b + 0.055, low - 0.055, low), (a - 0.055, a, low, high), (b, b + 0.055, low, high)):
            block("ribs", u0, u1, h0, h1, -0.11, 0.165, 0.007)
        long = b - a
        screws([(a + long * t, h, 0.165) for t in np.linspace(0.02, 0.98, max(int(long / 0.11), 3)) for h in (low - 0.028, high + 0.028)] + [(u, lerp(low, high, t), 0.165) for t in np.linspace(0.12, 0.88, max(int((high - low) / 0.13), 3)) for u in (a - 0.028, b + 0.028)], 0.009, "gun")
    for u in fins:
        block("slab", u - 0.075, u + 0.075, LOW - 0.03, TALL, 0.0, 0.225, 0.012)
        block("slab", u - 0.045, u + 0.045, LOW - 0.03, TALL, 0.1, 0.275, 0.010)


def plated(edges, h0, h1):
    """riveted plates over the upper wall, one to a bay"""
    for a, b in zip(edges, edges[1:]):
        block("steel", a + 0.02, b - 0.02, h0, h1, -0.02, 0.150, 0.008)
        heads([(u, h, 0.150) for u in np.linspace(a + 0.06, b - 0.06, max(int((b - a) / 0.10), 2)) for h in (h0 + 0.04, h1 - 0.14)], 0.010, "steel")
        heads([(u, h, 0.150) for h in np.linspace(h0 + 0.04, h1 - 0.14, max(int((h1 - h0) / 0.10), 2))[1:-1] for u in (a + 0.06, b - 0.06)], 0.010, "steel")


def shell():
    ref = (*TOWER, z(1.2))
    f.add("floor", [V((*p, FLOOR)) for p in eight(IN)], [list(range(8))])
    sheet("steel", [[V((*p, h)) for p in eight(IN)] for h in (FLOOR, SILL)], ref, flip=True, closed=True)
    sheet("ribs", [[V((*p, h)) for p in eight(r)] for h, r in ((SILL, IN), (SILL, CAB - 0.02))], (*TOWER, 0), closed=True)
    sheet("ribs", [[V((*p, h)) for p in eight(r)] for h, r in ((HEAD, CAB - 0.02), (HEAD, IN))], (*TOWER, 60), closed=True)
    sheet("steel", [[V((*p, h)) for p in eight(IN)] for h in (HEAD, CEILING)], ref, flip=True, closed=True)
    f.add("overhead", [V((*p, CEILING)) for p in eight(IN)], [list(range(8))[::-1]])
    for k in range(8):
        pilaster(k)
    with at_side(0):
        glazed_wall([(-1.22, -0.80), (-0.64, 0.64), (0.80, 1.22)], LOW + 0.03, 2.47, (-0.72, 0.72))
    for k in (1, 2, 6, 7):
        with at_side(k):
            glazed_wall([(u - 0.30, u + 0.30) for u in BAYS], LOW + 0.12, 2.14, (-0.41, 0.41))
            plated((-1.21, -0.47, 0.47, 1.21), 2.28, TALL + 0.02)
    for k in (3, 5):
        with at_side(k):
            block("steel", -1.45, 1.45, LOW - 0.02, TALL + 0.01, -0.10, 0.02)
            block("ribs", -1.40, 1.40, 0.0, 0.18, 0.0, 0.12)
    strip = lambda mat, y, wide, tall, x0, x1: f.box(mat, (TOWER.x + (x0 + x1) / 2, y, FLOOR + tall / 2 - 0.004), (x1 - x0, wide, tall + 0.008), 0.0015, 1)
    for x0, x1 in ((-3.70, DAIS[0]), (DAIS[1], 3.05)):
        strip("runner", 0, 0.92, 0.003, x0, x1)
        for y in (-0.53, 0.53):
            strip("inlay", y, 0.030, 0.004, x0, x1)


def ceiling():
    """a square grid of deep beams landing on the piers, with strip lamps sunk between them"""
    for u in (-BEAM, BEAM):
        for wide, deep in ((0.44, 0.17), (0.28, 0.31)):
            f.box("slab", (TOWER.x, u, CEILING - deep / 2 + 0.01), (2 * FLAT - 0.10, wide, deep + 0.02), 0.014, 2)
            f.box("slab", (TOWER.x + u, 0, CEILING - deep / 2 + 0.008), (wide - 0.004, 2 * FLAT - 0.10, deep + 0.02), 0.014, 2)
        for s in SIDES:
            heads([(TOWER.x + t, u + s * 0.185, CEILING - 0.17) for t in np.arange(-1.26, 1.3, 0.14)] + [(TOWER.x + u + s * 0.185, t, CEILING - 0.17) for t in np.arange(-1.26, 1.3, 0.14)], 0.013, out=(0, 0, -1))
    bays = ((-3.42, -1.86), (-1.30, 1.30), (1.86, 3.30))
    for x0, x1 in bays:
        for y in (-0.62, 0.62):
            striplamp(V((TOWER.x + (x0 + x1) / 2, y, CEILING)), x1 - x0, 0)
        for x in np.linspace(x0 + 0.12, x1 - 0.12, max(int((x1 - x0) / 0.36), 2)):
            f.box("overhead", (TOWER.x + x, 0, CEILING - 0.045), (0.07, 0.94, 0.09), 0.008, 1)
            for s in SIDES:
                f.box("overhead", (TOWER.x + x, s * 1.06, CEILING - 0.045), (0.07, 0.58, 0.09), 0.008, 1)
    for s in SIDES:
        striplamp(V((TOWER.x, s * 2.52, CEILING)), 2.5, 0)
        for y, r in ((2.98, 0.032), (3.08, 0.022), (3.16, 0.022), (2.06, 0.022), (2.14, 0.022)):
            f.tube("gun", [V((TOWER.x - 1.40, s * y, CEILING - 0.075)), V((TOWER.x + 1.40, s * y, CEILING - 0.075))], r, 14)
        for x in np.arange(-1.05, 1.1, 0.7):
            for y, long in ((3.07, 0.32), (2.10, 0.20)):
                f.box("gun", (TOWER.x + x, s * y, CEILING - 0.03), (0.05, long, 0.055), 0.006, 1)
                f.box("gun", (TOWER.x + x, s * y, CEILING - 0.110), (0.05, long, 0.008), 0.003, 1)
                for e in SIDES:
                    f.rod("worn", (TOWER.x + x, s * y + e * (long / 2 - 0.015), CEILING - 0.122), (TOWER.x + x, s * y + e * (long / 2 - 0.015), CEILING - 0.02), 0.006, 8)


def striplamp(top, long, turn):
    """a steel trough with a frosted tube behind square bars"""
    with f.turned(top, "Z", turn):
        for s in SIDES:
            f.box("gun", (0, s * 0.085, -0.075), (long, 0.022, 0.15), 0.004, 1)
            f.box("gun", (s * (long / 2 - 0.011), 0, -0.075), (0.022, 0.19, 0.15), 0.004, 1)
        f.box("lamp", (0, 0, -0.095), (long - 0.06, 0.130, 0.050), 0.018, 2)
        for x in np.linspace(-long / 2 + 0.16, long / 2 - 0.16, max(int(long / 0.32), 2)):
            f.box("gun", (x, 0, -0.140), (0.014, 0.16, 0.018), 0.003, 1)


BODY = [(0.0, 0.0), (0.42, 0.0), (0.42, 0.10), (0.50, 0.115), (0.50, 0.775), (0.625, 0.83), (0.625, 0.885), (0.345, 0.965), (0.245, 1.40), (0.0, 1.40)]


def station(u, cell, seed=0):
    """one of a rank of alike control posts: a cabinet, a ledge with its lever and a tilted face"""
    half = STATION / 2
    with f.turned((u, 0, 0)):
        profile("ribs", BODY, -half + 0.02, half - 0.02, 0.010)
        with leaning(0, (0.345, 0.965), (0.245, 1.40)):
            f.box("steel", (0, 0, 0.003), (0.66, 0.405, 0.012), 0.004, 2)
            screws([(a * 0.315, b * 0.188, 0.009) for a in (-1, 0, 1) for b in SIDES])
            with f.turned((0, 0.040, 0.0)):
                gauge(cell, 0.112, 0.026)
            for s in SIDES:
                f.box("ribs", (s * 0.235, 0.055, 0.010), (0.130, 0.225, 0.006), 0.003, 1)
                spots = [(s * 0.235 + a, 0.055 + b) for b in (0.075, 0.025, -0.025, -0.075) for a in (-0.034, 0.034)]
                lit = ["pilot", "amber", "pilot", "gun", "amber", "gun", "pilot", "gun"]
                with f.turned((0, 0, 0.013)):
                    lampline(lit[seed % 3:] + lit[:seed % 3], spots, 0.0095)
            for n in range(8):
                with f.turned((0, 0, 0.009)):
                    toggle(-0.252 + 0.072 * n, -0.135, (n * 5 + seed) % 3 != 0)
                f.box("plaque", (-0.252 + 0.072 * n, -0.172, 0.0095), (0.040, 0.010, 0.0025), 0.001, 1)
        profile("ribs", [(0.24, 1.385), (0.40, 1.375), (0.40, 1.390), (0.30, 1.435), (0.10, 1.435), (0.10, 1.385)], -half + 0.03, half - 0.03, 0.005)
        f.box("lamp", (0, 1.379, 0.335), (0.46, 0.010, 0.030), 0.003, 1)
        with leaning(0, (0.625, 0.885), (0.345, 0.965)):
            f.box("steel", (0, 0.01, 0.002), (0.66, 0.235, 0.010), 0.004, 2)
            screws([(a * 0.312, 0.01 + b * 0.10, 0.007) for a in SIDES for b in SIDES])
            f.box("bore", (0, 0.01, 0.0072), (0.030, 0.17, 0.002), 0.0005, 1)
            for s in SIDES:
                f.box("worn", (s * 0.026, 0.01, 0.010), (0.010, 0.19, 0.008), 0.002, 1)
                knob(s * 0.155, 0.01, 0.026, 40 * s + 25 * seed)
                f.box("ribs", (s * 0.262, 0.01, 0.012), (0.075, 0.120, 0.016), 0.004, 2)
                for v in (-0.030, 0.0125, 0.055):
                    f.box("plaque" if v < 0.05 else "warning", (s * 0.262, v, 0.022), (0.050, 0.026, 0.010), 0.003, 2)
            tip = V((0, 0.045 if seed % 2 else 0.005, 0.135))
            f.lathe("worn", (0, 0.02, -0.01), tip, [(0.0085, 0), (0.0065, 1)], 14)
            f.lathe("rubbers", tip - V((0.034, 0, 0)), tip + V((0.034, 0, 0)), [(0.010, 0), (0.0155, 0.10), (0.0155, 0.9), (0.010, 1)], 18)
        f.box("steel", (0, 0.44, 0.502), (0.60, 0.50, 0.014), 0.006, 2)
        screws([(a * 0.275, 0.44 + b * 0.225, 0.509) for a in SIDES for b in (-1, 0, 1)])
        for n in range(6):
            f.box("ribs", (0, 0.27 + 0.034 * n, 0.511), (0.38, 0.016, 0.010), 0.004, 1)
        f.tube("worn", f.curve([(-0.075, 0.60, 0.505), (-0.075, 0.60, 0.545), (-0.055, 0.60, 0.555), (0.055, 0.60, 0.555), (0.075, 0.60, 0.545), (0.075, 0.60, 0.505)], 4), 0.0075, 10)


def rank(bays, outer):
    """stations side by side with steel cheeks between them and a rail along the front"""
    cheeks = sorted({round(u + s * STATION / 2 * 1.025, 2) for u in bays for s in SIDES})
    grown = [(0.0, 0.0), (0.46, 0.0), (0.54, 0.10), (0.54, 0.76), (0.655, 0.815), (0.655, 0.905), (0.40, 0.985), (0.33, 1.42), (0.0, 1.42)]
    for u in cheeks:
        profile("slab", grown, u - 0.024, u + 0.024, 0.008)
        f.box("gun", (u, 0.86, 0.68), (0.034, 0.05, 0.07), 0.008, 2)
    f.tube("worn", [(cheeks[0] - outer, 0.86, 0.715), (cheeks[-1] + outer, 0.86, 0.715)], 0.0185, 14)
    for u in cheeks:
        f.lathe("gun", (u - 0.022, 0.86, 0.715), (u + 0.022, 0.86, 0.715), [(0.024, 0), (0.027, 0.15), (0.027, 0.85), (0.024, 1)], 20)


def stations():
    for k in (1, 2, 6, 7):
        with at_side(k):
            for n, u in enumerate(BAYS):
                station(u, ("boiler", "revs", "boiler")[n], n + k)
            rank(BAYS, 0.0)
    with at_side(0):
        for s in SIDES:
            station(s * 0.86, "revs" if s > 0 else "boiler", 1)
            rank((s * 0.86,), 0.0)


def lintel():
    """the leaning brow over the forward windows with the ship's principal dials"""
    with at_side(0):
        profile("ribs", [(0.05, 2.60), (0.20, 2.545), (0.27, 2.545), (0.46, 2.99), (0.46, TALL + 0.01), (0.05, TALL + 0.01)], -1.24, 1.24, 0.014)
        with leaning(0, (0.27, 2.545), (0.46, 2.99)):
            f.box("steel", (0, 0, 0.002), (2.40, 0.40, 0.012), 0.005, 2)
            screws([(u, s * 0.182, 0.008) for u in np.linspace(-1.17, 1.17, 14) for s in SIDES], 0.008)
            for u, cell in ((-0.94, "boiler"), (-0.52, "rudder"), (0.52, "knots"), (0.94, "revs")):
                with f.turned((u, 0, 0)):
                    gauge(cell, 0.142, 0.030)
            with f.turned((0, 0, 0.006)):
                crest("worn", 0.165, 0.022, "ribs")
            for s in SIDES:
                with f.turned((s * 0.265, 0, 0.008)):
                    lampline(("pilot", "amber", "warning"), [(0, 0.09), (0, 0.0), (0, -0.09)], 0.014)


def helm():
    """a black slab of a pedestal carrying the wheel, the compass let into its top"""
    x = WHEEL.x
    for s in SIDES:
        with f.wall((x + 0.20, 0.31 if s > 0 else -0.25, FLOOR), (1, 0, 0), UP):
            f.prism("slab", [(0.0, 0.0), (0.72, 0.0), (0.72, 1.24), (0.46, 1.30), (0.02, 1.12), (0.0, 1.02)], 0, 0.06, 0.010, 2)
    with f.wall((x + 0.215, 0.26, FLOOR), (1, 0, 0), UP):
        f.prism("ribs", [(0.0, 0.0), (0.70, 0.0), (0.70, 1.21), (0.44, 1.27), (0.03, 1.10), (0.0, 1.00)], 0, 0.52, 0.010, 2)
    with f.wall((x + 0.42, 0, FLOOR + 1.191), (0, -1, 0), V((0.41, 0, 0.17))):
        f.box("steel", (0, 0, 0.0), (0.46, 0.40, 0.016), 0.005, 2)
        gauge("compass", 0.148, 0.030)
        screws([(a * 0.205, b * 0.175, 0.008) for a in SIDES for b in SIDES], 0.009)
    with f.wall((x + 0.214, 0, FLOOR + 0.40), (0, -1, 0), UP):
        f.box("steel", (0, 0, 0.0), (0.44, 0.58, 0.014), 0.006, 2)
        screws([(a * 0.195, b * 0.265, 0.007) for a in SIDES for b in (-1, 0, 1)], 0.009)
        with f.turned((0, 0.03, 0.007)):
            crest("worn", 0.150, 0.014, "ribs")
    f.lathe("gun", V((x + 0.03, 0, WHEEL.z)), V((x + 0.30, 0, WHEEL.z)), [(0.050, 0), (0.050, 0.35), (0.085, 0.40), (0.085, 0.60), (0.110, 0.64), (0.110, 1)], 40)
    spin = lambda a, r, d=0.0: WHEEL + V((d, r * math.cos(a), r * math.sin(a)))
    section = [(0.021 * math.cos(t), 0.027 * math.sin(t)) for t in np.linspace(0, math.tau, 18, endpoint=False)]
    sheet("wheel", [[spin(a, 0.40 + dr, d) for d, dr in section] for a in np.linspace(0, math.tau, 97)], WHEEL, closed=True)
    for r, d in ((0.378, -0.0125), (0.422, -0.0125)):
        f.torus("wheelworn", WHEEL + V((d, 0, 0)), (1, 0, 0), r, 0.0038, 96, 8)
    for k in range(4):
        a = math.tau * k / 4 + math.pi / 4
        with f.wall(WHEEL, V((0, math.cos(a), math.sin(a))), V((0, -math.sin(a), math.cos(a)))):
            f.prism("wheelworn", [(0.05, -0.040), (0.385, -0.024), (0.385, 0.024), (0.05, 0.040)], -0.008, 0.008, 0.004, 2)
            f.prism("wheel", [(0.115, -0.020), (0.340, -0.011), (0.340, 0.011), (0.115, 0.020)], -0.0105, 0.0105, 0.002, 1)
            for u in (0.092, 0.360):
                f.lathe("wheel", (u, 0, -0.012), (u, 0, 0.012), [(0.006, 0), (0.0075, 0.1), (0.0075, 0.9), (0.006, 1)], 6)
    f.lathe("wheel", WHEEL + V((-0.040, 0, 0)), WHEEL + V((0.035, 0, 0)), [(0.074, 0), (0.084, 0.12), (0.084, 1)], 8)
    with f.wall(WHEEL + V((-0.039, 0, 0)), (0, -1, 0), UP):
        crest("wheelworn", 0.060, 0.008)


def telegraph(y):
    """an engine order telegraph on a square column, its face turned to the helmsman"""
    x = WHEEL.x - 0.02
    f.box("ribs", (x, y, z(0.03)), (0.36, 0.36, 0.06), 0.012, 2)
    f.box("slab", (x, y, z(0.09)), (0.27, 0.27, 0.08), 0.012, 2)
    f.box("ribs", (x, y, z(0.52)), (0.17, 0.17, 0.80), 0.012, 2)
    f.box("inlay", (x - 0.0855, y, z(0.52)), (0.004, 0.030, 0.70), 0.001, 1)
    f.box("slab", (x, y, z(0.915)), (0.22, 0.22, 0.05), 0.010, 2)
    for a in SIDES:
        for b in SIDES:
            f.lathe("worn", (x + a * 0.145, y + b * 0.145, z(0.058)), (x + a * 0.145, y + b * 0.145, z(0.076)), [(0.015, 0), (0.015, 0.7), (0.009, 1)], 6)
    c = V((x, y, z(1.115)))
    f.lathe("gun", c + V((0.085, 0, 0)), c - V((0.085, 0, 0)), [(0.170, 0), (0.186, 0.08), (0.186, 0.20), (0.178, 0.24), (0.178, 0.76), (0.186, 0.80), (0.186, 0.92), (0.176, 1)], 64)
    with f.wall(c - V((0.084, 0, 0)), (0, -1, 0), UP):
        f.torus("bezel", (0, 0, 0.002), (0, 0, 1), 0.170, 0.011, 72, 10)
        disc("orders", 0.162, 0.003, 60)
        f.lathe("worn", (0, 0, 0.0), (0, 0, 0.050), [(0.026, 0), (0.024, 0.3), (0.024, 0.8), (0.016, 1)], 28)
        with f.turned((0, 0, 0.034), "Z", -72):
            f.box("worn", (0, 0.112, 0), (0.020, 0.225, 0.009), 0.003, 2)
            f.lathe("rubbers", (0, 0.205, 0.0), (0, 0.315, 0.0), [(0.011, 0), (0.0165, 0.10), (0.0165, 0.90), (0.010, 1)], 20)


def voicepipes():
    """pairs of speaking tubes and a telephone on the piers beside the helm and abeam"""
    for k in (0, 7):
        with f.turned((*TOWER, FLOOR), "Z", 22.5 + 45 * k):
            for y in (-0.055, 0.055):
                x = IN - 0.50
                f.tube("gun", f.curve([V((x, y, TALL - 0.33)), V((x, y, 2.2)), V((x, y, 1.72)), V((x, y, 1.62)), V((x - 0.035, y, 1.545)), V((x - 0.085, y, 1.515))], 6), 0.0185, 16)
                a, b = V((x - 0.075, y, 1.520)), V((x - 0.170, y, 1.487))
                f.lathe("worn", a, b, [(0.022, 0), (0.023, 0.25), (0.030, 0.55), (0.046, 0.92), (0.049, 1), (0.044, 0.985), (0.024, 0.6), (0.004, 0.55)], 28)
            for h in (1.76, 2.20, 2.64):
                f.box("gun", (IN - 0.468, 0, h), (0.075, 0.175, 0.040), 0.006, 2)
                heads([(IN - 0.506, 0, h)], 0.009, "worn", (-1, 0, 0))
    for k in (1, 6):
        with f.turned((*TOWER, FLOOR), "Z", 22.5 + 45 * k):
            with f.wall((IN - 0.44, 0, 1.46), (0, -1, 0), UP):
                f.box("ribs", (0, 0, 0.035), (0.185, 0.30, 0.075), 0.010, 2)
                screws([(a * 0.075, b * 0.132, 0.072) for a in SIDES for b in SIDES])
                for v in (-0.075, 0.075):
                    f.box("gun", (0, v, 0.082), (0.055, 0.024, 0.030), 0.005, 2)
                f.tube("rubbers", f.curve([(0, -0.10, 0.108), (0, -0.05, 0.124), (0, 0, 0.128), (0, 0.05, 0.124), (0, 0.10, 0.108)], 6), 0.0135, 14)
                for s in SIDES:
                    f.lathe("rubbers", (0, s * 0.098, 0.122), (0, s * 0.106, 0.076), [(0.012, 0), (0.026, 0.3), (0.029, 0.9), (0.024, 1)], 22)
                f.coil("rubbers", [(0.0, -0.13, 0.095), (0.03, -0.24, 0.085), (0.075, -0.22, 0.06), (0.078, -0.14, 0.045)], 0.0034, 0.011, 26)
                f.box("gun", (0, 0.36, 0.03), (0.16, 0.20, 0.065), 0.008, 2)
                with f.turned((0, 0.36, 0.063)):
                    lampline(("amber", "pilot"), [(-0.035, 0.045), (0.035, 0.045)], 0.011)
                    knob(0, -0.035, 0.024, 30)


def hanging(u, top, wide, long, off=0.10):
    """a banner from a square steel bar, falling in shallow folds"""
    n, m = 26, 30
    drape = lambda a, v: V((u + wide * (a - 0.5), top - long * v, off + (0.010 + 0.012 * v) * math.sin(a * 13 + 1.3 * v + 7 * u) + 0.004 * math.sin(a * 31 - 3 * v)))
    spots = [(a, v) for v in np.linspace(0, 1, m) for a in np.linspace(0, 1, n)]
    faces = [[(i + 1) * n + k, (i + 1) * n + k + 1, i * n + k + 1, i * n + k] for i in range(m - 1) for k in range(n - 1)]
    f.add("standard", [drape(a, v) for a, v in spots], faces, [[(spots[v][0], 1 - spots[v][1]) for v in q] for q in faces])
    for h, over in ((top, 0.035), (top - long, 0.012)):
        f.box("gun", (u, h, off), (wide + 2 * over, 0.034, 0.050), 0.006, 2)
    for s in SIDES:
        f.box("worn", (u + s * (wide / 2 + 0.024), top, off), (0.022, 0.050, 0.066), 0.005, 2)
        f.box("gun", (u + s * wide * 0.32, top + 0.004, off / 2 - 0.02), (0.030, 0.026, off + 0.04), 0.004, 1)
        f.box("gun", (u + s * wide * 0.32, top - long, off / 2 - 0.02), (0.022, 0.018, off + 0.04), 0.004, 1)


def switchgear(u):
    """a tall steel cabinet of breakers and meters"""
    wide = 0.52
    f.box("ribs", (u, 1.15, 0.13), (wide, 2.18, 0.26), 0.012, 2)
    f.box("slab", (u, 2.27, 0.14), (wide + 0.05, 0.08, 0.31), 0.010, 2)
    f.box("steel", (u, 1.78, 0.262), (wide - 0.05, 0.80, 0.014), 0.005, 2)
    screws([(u + a * 0.215, 1.78 + b * 0.375, 0.269) for a in SIDES for b in (-1, -0.33, 0.33, 1)], 0.008)
    for h, cell in ((1.98, "boiler"), (1.65, "revs")):
        with f.turned((u, h, 0.262)):
            gauge(cell, 0.118, 0.028)
    with f.turned((u, 1.455, 0.269)):
        lampline(("pilot", "amber", "pilot", "warning", "amber"), [(-0.16 + 0.08 * n, 0) for n in range(5)], 0.012)
    f.box("steel", (u, 0.80, 0.262), (wide - 0.05, 1.06, 0.014), 0.005, 2)
    screws([(u + a * 0.215, 0.80 + b * 0.505, 0.269) for a in SIDES for b in (-1, 0, 1)], 0.008)
    for row in range(3):
        for n in range(3):
            a, h = u - 0.14 + 0.14 * n, 0.42 + 0.33 * row
            f.box("ribs", (a, h, 0.280), (0.105, 0.245, 0.030), 0.006, 2)
            f.box("bore", (a, h, 0.2955), (0.030, 0.165, 0.002), 0.0005, 1)
            on = (n + 2 * row) % 4 != 1
            tip = V((a, h + (0.065 if on else -0.065), 0.360))
            f.tube("worn", [V((a, h, 0.285)), tip], 0.0075, 10)
            f.lathe("rubbers", tip - V((0.030, 0, 0)), tip + V((0.030, 0, 0)), [(0.009, 0), (0.0135, 0.1), (0.0135, 0.9), (0.009, 1)], 16)
            f.box("plaque", (a, h + 0.106, 0.2955), (0.060, 0.016, 0.003), 0.001, 1)
    for d in (-0.15, -0.09, 0.09, 0.15):
        f.tube("gun", [V((u + d, 2.30, 0.10)), V((u + d, TALL + 0.01, 0.10))], 0.017, 12)
        f.lathe("gun", (u + d, 2.305, 0.10), (u + d, 2.345, 0.10), [(0.028, 0), (0.028, 0.6), (0.021, 1)], 6)


def after_walls():
    """the door in its stepped portal under the ship's mark, with banners either side, and banners between switchgear on the quarters"""
    with at_side(4):
        block("steel", -1.45, 1.45, LOW - 0.02, TALL + 0.01, -0.10, 0.02)
        door()
        for s in SIDES:
            for a, b, w in ((0.57, 0.80, 0.16), (0.57, 0.71, 0.25)):
                block("slab", *sorted((s * a, s * b)), 0.0, 2.36, 0.0, w)
            hanging(s * 1.045, 2.98, 0.40, 2.46)
        block("slab", -0.80, 0.80, 2.14, 2.36, 0.0, 0.17)
        block("slab", -0.86, 0.86, 2.30, 2.42, 0.0, 0.30)
        block("ribs", -0.50, 0.50, 2.40, 3.22, 0.0, 0.08)
        with f.turned((0, 2.81, 0.08)):
            crest("worn", 0.36, 0.055, "steel")
        heads([(u, 2.36, 0.30) for u in np.linspace(-0.78, 0.78, 12)], 0.012)
    for k in (3, 5):
        with at_side(k):
            hanging(0, 3.02, 0.86, 2.72)
            for s in SIDES:
                block("slab", *sorted((s * 0.50, s * 0.60)), 0.0, TALL, 0.0, 0.16)
                switchgear(s * 0.90)


def dais():
    """two black steps edged in steel, with the commander's chair and lectern"""
    x0, x1 = DAIS
    for n, wide in enumerate((2.10, 1.62)):
        a, b = x0, x1 - 0.26 * n
        low = STEP * n
        f.box("floor", (TOWER.x + (a + b) / 2, 0, z(low + STEP / 2)), (b - a, wide, STEP), 0.006, 2)
        for s in SIDES:
            f.box("inlay", (TOWER.x + (a + b) / 2, s * (wide / 2 - 0.016), z(low + STEP)), (b - a - 0.02, 0.036, 0.006), 0.002, 1)
        f.box("inlay", (TOWER.x + b - 0.016, 0, z(low + STEP)), (0.036, wide - 0.02, 0.006), 0.002, 1)
    f.box("runner", (TOWER.x + (x0 + x1 - 0.30) / 2, 0, z(2 * STEP)), (x1 - x0 - 0.36, 0.92, 0.006), 0.002, 1)
    with f.turned((TOWER.x - 1.55, 0, z(2 * STEP))):
        chair_of_command()
    with f.turned((TOWER.x - 0.72, 0, z(2 * STEP))):
        lectern()


def chair_of_command():
    """an upright black chair between steel slabs, facing forward"""
    f.box("ribs", (0, 0, 0.03), (0.72, 0.66, 0.06), 0.010, 2)
    f.box("gun", (0, 0, 0.20), (0.44, 0.40, 0.30), 0.012, 2)
    f.box("ribs", (0.02, 0, 0.375), (0.62, 0.60, 0.07), 0.012, 2)
    for n in range(4):
        f.box("leather", (0.045, -0.2025 + 0.135 * n, 0.455), (0.56, 0.133, 0.115), 0.030, 4)
    with f.turned((-0.265, 0, 0.36), "Y", -6):
        f.box("ribs", (-0.075, 0, 0.62), (0.045, 0.64, 1.30), 0.010, 2)
        for s in SIDES:
            f.box("slab", (-0.045, s * 0.335, 0.60), (0.125, 0.045, 1.26), 0.008, 2)
            heads([(-0.045, s * 0.3575, h) for h in np.arange(0.10, 1.2, 0.18)], 0.010, "worn", (0, s, 0))
        f.box("slab", (-0.045, 0, 1.255), (0.135, 0.715, 0.055), 0.008, 2)
        for n in range(4):
            f.box("leather", (-0.018, -0.231 + 0.154 * n, 0.50), (0.085, 0.152, 0.80), 0.030, 4)
        f.box("leather", (-0.008, 0, 1.065), (0.110, 0.610, 0.275), 0.034, 4)
        with f.wall((-0.098, 0, 0.92), (0, -1, 0), UP):
            crest("worn", 0.170, 0.014)
            for h in (-0.66, -0.52, -0.38, 0.27):
                f.box("steel", (0, h, 0.002), (0.50, 0.10, 0.010), 0.004, 1)
    for s in SIDES:
        f.box("slab", (0.035, s * 0.345, 0.40), (0.60, 0.050, 0.62), 0.010, 2)
        f.box("ribs", (0.055, s * 0.352, 0.715), (0.60, 0.115, 0.035), 0.008, 2)
        f.box("leather", (-0.045, s * 0.352, 0.745), (0.35, 0.100, 0.045), 0.018, 4)
        with f.wall((0.245, s * 0.352, 0.7325), (0, -1, 0), (1, 0, 0)):
            lampline(("pilot", "amber", "warning"), [(-0.028, 0.062), (0.0, 0.062), (0.028, 0.062)], 0.007)
            knob(0, -0.005, 0.017, 20)


def lectern():
    """a black slab with steel edges, sloped towards the chair"""
    f.box("ribs", (0, 0, 0.035), (0.40, 0.70, 0.07), 0.010, 2)
    with f.wall((0, 0.26, 0), (1, 0, 0), UP):
        f.prism("ribs", [(-0.10, 0.05), (0.12, 0.05), (0.17, 1.10), (-0.13, 0.99)], 0, 0.52, 0.010, 2)
    for s in SIDES:
        with f.wall((0, s * 0.285 + 0.025, 0), (1, 0, 0), UP):
            f.prism("slab", [(-0.12, 0.05), (0.145, 0.05), (0.195, 1.125), (-0.155, 0.995)], 0, 0.05, 0.008, 2)
        heads([(lerp(0.125, 0.170, t), s * 0.311, lerp(0.14, 1.03, t)) for t in np.linspace(0, 1, 7)], 0.010, "worn", (0, s, 0))
    with f.wall((0.151, 0, 0.62), (0, 1, 0), V((0.05, 0, 1.05))):
        with f.turned((0, 0.10, 0)):
            crest("worn", 0.200, 0.022, "steel")
        f.box("inlay", (0, -0.36, 0.0), (0.40, 0.018, 0.010), 0.002, 1)
        f.box("inlay", (0, -0.40, 0.0), (0.40, 0.018, 0.010), 0.002, 1)
    with f.wall((0.012, 0, 1.074), (0, -1, 0), V((0.30, 0, 0.113))):
        f.box("ribs", (0, 0, 0), (0.70, 0.42, 0.030), 0.008, 2)
        f.box("leather", (0, 0.01, 0.014), (0.54, 0.34, 0.012), 0.005, 2)
        f.box("worn", (0, -0.196, 0.022), (0.66, 0.014, 0.030), 0.004, 2)
        for s in SIDES:
            f.box("steel", (s * 0.310, 0.01, 0.014), (0.056, 0.34, 0.010), 0.004, 1)
            with f.turned((s * 0.310, 0.01, 0.019)):
                lampline(("pilot", "amber", "gun", "warning"), [(0, 0.12), (0, 0.075), (0, 0.03), (0, -0.015)], 0.009)
                knob(0, -0.09, 0.015, -30 * s)
        for s in SIDES:
            stem = f.curve([(s * 0.13, 0.195, 0.01), (s * 0.13, 0.225, 0.08), (s * 0.125, 0.215, 0.17), (s * 0.11, 0.165, 0.235)], 8)
            f.tube("gun", stem, 0.0065, 12)
            f.lathe("rubbers", stem[-1], stem[-1] + (stem[-1] - stem[-2]).normalized() * 0.075, [(0.010, 0), (0.0165, 0.08), (0.0165, 0.75), (0.012, 0.95), (0.004, 1)], 20)


def telegraphs():
    for y in (0.80, -0.80):
        telegraph(y)


BRIDGE = (shell, ceiling, stations, lintel, helm, telegraphs, voicepipes, after_walls, dais)
INSIDE_VIEWS = {"helm": ((-2.05, 0, z(1.74)), (3.1, 0, z(1.55)), 19), "aft": ((-0.4, 0.5, z(1.75)), (-6.4, -0.1, z(1.35)), 19), "side": ((-4.0, -1.3, z(1.75)), (-1.2, 1.8, z(1.25)), 21), "above": ((-2.05, 0, z(1.74)), (2.0, 2.2, z(3.0)), 19), "station": ((-3.0, 1.9, z(1.65)), (-3.2, 3.6, z(1.12)), 24), "chair": ((-2.6, 1.15, z(1.75)), (-4.75, -0.1, z(0.95)), 26), "pier": ((-0.6, 0.55, z(1.75)), (0.5, 1.6, z(1.8)), 24), "door": ((-5.55, 0.9, z(1.7)), (-7.0, 1.0, z(1.6)), 15), "whole": ((-6.2, 0.95, z(2.25)), (0.6, -0.1, z(1.25)), 17)}


if __name__ == "__main__":
    mode = sys.argv[sys.argv.index("--") + 1]
    if mode == "look":
        assemble("dreadnought-bridge", BRIDGE, COLOURS, {})
        use_gpu(48)
        scene = bpy.context.scene
        scene.view_settings.view_transform = "AgX"
        scene.world = bpy.data.worlds.new("sky")
        scene.world.use_nodes = True
        scene.world.node_tree.nodes["Background"].inputs[0].default_value = (0.62, 0.74, 0.88, 1)
        scene.world.node_tree.nodes["Background"].inputs[1].default_value = 1
        for name, strength in (("lamp", 14), ("pilot", 3), ("amber", 3)):
            bpy.data.materials[name].node_tree.nodes["Principled BSDF"].inputs["Emission Strength"].default_value = strength
        bpy.data.materials["lamp"].node_tree.nodes["Principled BSDF"].inputs["Emission Color"].default_value = (0.86, 0.94, 1.0, 1)
        for name in sys.argv[sys.argv.index("--") + 2:] or list(INSIDE_VIEWS):
            look(f"dnb-{name}", *INSIDE_VIEWS[name], (1300, 900), 0.8)
    else:
        room.walls = {}
        bake("dreadnought-bridge", BRIDGE, mode, {}, [], COLOURS, {}, samples=200)
