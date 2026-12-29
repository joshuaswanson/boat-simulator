"""Builds the dreadnought of the concept drawing and writes /tmp/lv1/dreadnought-raw.glb and /tmp/lv1/dreadnought_light.npy.
Run: blender -b --factory-startup --python dreadnought.py -- look|draft|final [views]"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from dreadnought_lines import AFTER_DECK, DECK, DRAUGHT, PLATFORM, RIM, SKIRT, TAFFRAIL, along, breadth, clamp, lerp, platform, spot
from motoryacht_kit import *
from room_bake import assemble, bake, look

COLOURS = {
    "light": ((0.225, 0.225, 0.205), 0.5), "mid": ((0.095, 0.095, 0.095), 0.5), "dark": ((0.030, 0.033, 0.024), 0.55), "plate": ((0.150, 0.150, 0.145), 0.5), "hullLight": ((0.225, 0.225, 0.205), 0.5), "hullMid": ((0.095, 0.095, 0.095), 0.5), "hullDark": ((0.030, 0.033, 0.024), 0.55), "barrel": ((0.36, 0.36, 0.355), 0.4), "bore": ((0.004, 0.004, 0.004), 0.8),
    "deck": ((0.22, 0.085, 0.035), 0.7), "iron": ((0.09, 0.09, 0.09), 0.5), "pipe": ((0.24, 0.24, 0.235), 0.4), "visor": ((0.45, 0.02, 0.01), 0.1), "redpaint": ((0.42, 0.03, 0.015), 0.5), "whitepaint": ((0.7, 0.7, 0.67), 0.5),
    "banner": ((0.42, 0.03, 0.02), 0.9), "rope": ((0.30, 0.27, 0.22), 0.9), "chain": ((0.16, 0.16, 0.155), 0.45), "brass": ((0.70, 0.46, 0.16), 0.25, 1.0), "bronze": ((0.42, 0.24, 0.07), 0.3, 1.0), "bottom": ((0.12, 0.022, 0.014), 0.6),
    "lamp": ((1.0, 0.80, 0.52), 0.5), "navRed": ((0.6, 0.02, 0.01), 0.3), "navGreen": ((0.02, 0.45, 0.1), 0.3),
}
SIDES = (1, -1)
FORWARD, MIDDLE, FLANKING = math.radians(28), math.radians(35), math.radians(42)
UP = V((0, 0, 1))
UPPER, BALCONY = 23.6, 27.6
TOWER, SPONSON, SKIRTED, TUB, LEDGE = V((-3.2, 0)), V((2.3, 13.3)), V((2.2, 13.4)), 19.2, 15.5
HOUSE = (-16.0, -0.4, 5.3)
HATCHES = (17.2, 11.3)


def hull_point(t, z, side=1):
    return V(spot(t, z, side))


@contextmanager
def on_hull(t, z, side=1, proud=0.0):
    """a frame lying on the plating: right along the ship, up the slope, out to sea"""
    e = 0.004
    right = (hull_point(max(t - e, 0) if t > e else t, z, side) - hull_point(t + e, z, side)) * -side
    up = hull_point(t, z + 0.1, side) - hull_point(t, z - 0.1, side)
    if t <= e:
        right = V((0, 1, 0))
    out = right.cross(up).normalized()
    if out.dot(V((*hull_point(t, z, side).xy, 0)) - V((clamp(hull_point(t, z).x, -14, 14), 0, 0))) < 0:
        right, out = -right, -out
    with f.wall(hull_point(t, z, side) + out * proud, right, out.cross(right)):
        yield


def outline(z, inset=0.0, n=34):
    """the ship's outline at a height, closed, counting from the stem round by port"""
    ts = [0.25 * k / n for k in range(n)] + [0.25 + 0.5 * k / 22 for k in range(22)] + [0.75 + 0.25 * k / n for k in range(n + 1)]
    port = [V(spot(t, z)[:2]) for t in ts]
    ring = port + [V((p.x, -p.y)) for p in port[-2:0:-1]]
    return [p - m * inset for p, m in zip(ring, outward(ring))] if inset else ring


def ring_of(centre, r, n=8, turn=22.5):
    return [centre + V((r * math.cos(math.radians(turn + 360 * k / n)), r * math.sin(math.radians(turn + 360 * k / n)))) for k in range(n)]


def stack(path_at, bands, ref):
    """walls carried up through (material, z, size) steps, each band taking the material of its lower edge"""
    rows = [[V((*p, z)) for p in path_at(r)] for _, z, r in bands]
    sheet(lambda i: bands[i][0], rows, ref, closed=True)


def rivets(points, out, r=0.055, mat="plate"):
    for p in points:
        f.lathe(mat, p - out * 0.01, p + out * r * 0.62, [(r, 0), (r * 0.92, 0.45), (r * 0.55, 0.85), (r * 0.1, 1)], 7)


def bolts(mat, w, h, n, z=0.0, r=0.05):
    """bolts along the four sides of a square in the present frame, its rounded corners left clear"""
    for k in range(1, n):
        for a, b in ((-w + 2 * w * k / n, -h), (w, -h + 2 * h * k / n), (w - 2 * w * k / n, h), (-w, h - 2 * h * k / n)):
            f.lathe(mat, (a, b, z), (a, b, z + r * 0.7), [(r, 0), (r, 0.6), (r * 0.6, 1)], 6)


def hull():
    ts = [0.25 * k / 36 for k in range(36)] + [0.25 + 0.5 * k / 40 for k in range(40)] + [0.75 + 0.25 * k / 36 for k in range(37)]
    bands = [("bottom", [-DRAUGHT * math.sin(math.pi / 2 * (1 - k / 14)) for k in range(14)]), ("hullDark", [-0.6 + 0.7 * k for k in range(6)]), ("hullLight", [3.6 + 0.8 * k for k in range(5)]), ("hullDark", [7.6 + 0.52 * k for k in range(5)]), ("hullMid", [SKIRT, 10.8, 11.5, 12.2]), ("hullLight", [12.7, 13.6, 14.4, RIM - 0.25])]
    levels = [(m, z) for m, zs in bands for z in zs if not (m == "bottom" and z > -0.75)]
    darker = {"hullMid": "hullDark"}
    abaft = [darker.get(m, "hullMid" if z > SKIRT else m) for m, z in levels]
    middle = min(range(len(ts)), key=lambda k: abs(hull_point(ts[k], 12).x - SKIRTED.x))
    for side in SIDES:
        rows = [[hull_point(t, z, side) for t in ts] for _, z in levels]
        sheet(lambda i: levels[i][0], [row[:middle + 1] for row in rows], (0, 0, 3))
        sheet(lambda i: abaft[i], [row[middle:] for row in rows], (0, 0, 3))
    flat("bottom", outline(-DRAUGHT + 0.001), -DRAUGHT + 0.001, up=False)
    swept("light", outline(RIM - 0.25), [(0.0, RIM - 0.25), (0.10, RIM - 0.22), (0.16, RIM - 0.10), (0.16, RIM + 0.02), (0.08, RIM + 0.12), (-0.45, RIM + 0.12), (-0.60, RIM + 0.05), (-0.62, RIM - 0.10), (-0.62, DECK - 0.1)], (0, 0, DECK), flip=True)
    swept("plate", outline(12.6), [(-0.02, 12.45), (0.07, 12.48), (0.07, 12.72), (-0.02, 12.75)], (0, 0, 12.6))
    flat("deck", outline(DECK, 0.55), DECK)
    for side in SIDES:
        for t in (0.0, 0.10, 0.23, 0.36, 0.60, 0.72, 0.84, 0.94):
            if t == 0.0 and side < 0:
                continue
            seam = [hull_point(t, z, side) for z in np.linspace(0.2, SKIRT - 0.2, 20)]
            out = V((*(hull_point(t, 4, side).xy - V((clamp(hull_point(t, 4).x, -14, 14), 0))), 6)).normalized()
            for d in (-0.005, 0.005):
                rivets([hull_point(abs(clamp(t + d, -1)), z, side if t + d >= 0 else -side) for z in np.linspace(0.6, SKIRT - 0.6, 15)], out)
            f.tube("dark", seam, 0.05, 6, ends=False)
        for z in (3.6, 7.6):
            rivets([hull_point(t, z + 0.16, side) for t in np.linspace(0.01, 0.99, 84)], V((0, side * 0.75, 0.65)), 0.045)


def after_platform():
    """the round platform standing off the stern with a deck of its own"""
    bands = [("hullDark", 2.6), ("hullDark", 3.6), ("hullDark", 4.8), ("hullDark", 6.2), ("hullDark", 7.4), ("hullMid", 7.42), ("hullMid", 9.4), ("hullMid", TAFFRAIL - 0.2)]
    sheet(lambda i: bands[i][0], [[V((*p, z)) for p in platform(z)] for _, z in bands], (PLATFORM[0], 0, 6))
    lip = [(0.0, -0.22), (-0.12, -0.18), (-0.16, -0.06), (-0.12, 0.08), (0.0, 0.12), (0.36, 0.12), (0.48, 0.04), (0.50, -0.1), (0.50, AFTER_DECK - TAFFRAIL - 0.1)]
    sheet("light", [[V((*p, TAFFRAIL + z)) for p in platform(TAFFRAIL, inset)] for inset, z in lip], (PLATFORM[0], 0, AFTER_DECK), flip=True)
    flat("deck", [V(p) for p in platform(TAFFRAIL, 0.45)], AFTER_DECK)
    rail_line = [V((*p, TAFFRAIL + 0.12)) for p in platform(TAFFRAIL, 0.2) if p[0] < -25.9]
    for s in SIDES:
        piperail([p for p in rail_line if p.y * s > 1.7][::s], 0.95, 0.13, 2.4, mid=False)
        y = s * 4.6
        x = max(x for x in np.linspace(-26, -20, 200) if breadth(x, 12) < abs(y) + 0.02) if breadth(-25.3, 12) < abs(y) else -25.3
        ladder((x - 0.42, y, AFTER_DECK), RIM + 0.12, (-1, 0, 0))
        for k in range(3):
            f.box("iron", (x + 0.95 + 0.28 * k, y, DECK + 0.16 + 0.28 * (2 - k)), (0.30, 0.9, 0.05), 0.012, 2)
        for d in (-0.43, 0.43):
            f.tube("iron", [V((x + 0.80, y + d, DECK + 0.80)), V((x + 1.70, y + d, DECK))], 0.035, 6)


def ground_tackle():
    """the hawse on each bow with its horned anchor"""
    for side in SIDES:
        with on_hull(along(28.0, 6.7), 6.7, side, 0.02):
            f.lathe("light", (0, 0, -0.9), (0, 0, 0.42), [(2.62, 0), (2.62, 0.78), (2.72, 0.86), (2.72, 0.96), (2.62, 1), (1.86, 1), (1.76, 0.94), (1.76, 0.3)], 60)
            f.lathe("bore", (0, 0, 0.10), (0, 0, 0.12), [(1.80, 0), (1.80, 1), (0.01, 1)], 40)
            for k in range(14):
                a = math.tau * k / 14
                f.lathe("iron", (2.24 * math.cos(a), 2.24 * math.sin(a), 0.40), (2.24 * math.cos(a), 2.24 * math.sin(a), 0.52), [(0.14, 0), (0.14, 0.6), (0.08, 1)], 10)
            f.lathe("barrel", (0, 0.35, 0.5), (0, -2.55, 1.02), [(0.34, 0), (0.46, 0.05), (0.46, 0.13), (0.38, 0.18), (0.48, 0.65), (0.60, 1)], 24)
            f.torus("chain", (0, 0.62, 0.62), (1, 0, 0), 0.50, 0.16, 32, 12, 1.3)
            f.torus("chain", (0, 1.35, 0.30), (0, 0.4, 1), 0.50, 0.16, 32, 12)
            thick = lambda u: max(1 - abs(u) ** 3.2, 0.0) ** 0.55 * 0.90 + 0.10
            heart = lambda u: V((3.3 * u, -2.72 + 2.3 * u * u, 1.0 - 0.12 * u * u))
            face = lambda outline: [[heart(u) + V((0.0, y, z)) * thick(u) for y, z in outline] for u in np.sin(np.linspace(-math.pi / 2, math.pi / 2, 49))]
            brow, belly = [(0.92, -0.42), (0.90, -0.30), (0.60, 0.12), (0.26, 0.50), (0.17, 0.57), (0.10, 0.60)], [(0.10, 0.60), (0.02, 0.60), (-0.35, 0.56), (-0.70, 0.42), (-0.90, 0.18), (-0.96, -0.10), (-0.90, -0.42)]
            for mat, outline in (("barrel", brow), ("plate", belly), ("plate", [belly[-1], brow[0]])):
                sheet(mat, face(outline), (0, -1.4, 0.2) if outline[0] == belly[-1] else (0, -2.0, -3.0))
            for u in (-1, 1):
                sheet("plate", [[heart(u) + V((0, y, z)) * thick(u) * k for y, z in brow + belly[1:]] for k in (1, 0.02)], heart(0), closed=True)
            for way in SIDES:
                u = 0.56 * way
                root = heart(u) + V((0.0, -0.80, 0.30)) * thick(u)
                out = V((0.26 * way, -0.80, 0.56)).normalized()
                f.lathe("barrel", root - out * 0.34, root + out * 1.05, [(0.52, 0), (0.50, 0.25), (0.30, 0.62), (0.07, 0.96), (0.01, 1)], 24)


def spikes():
    """three rope-bound rams about the forecastle: one on the stem and one on either bow"""
    for side, t in ((1, 0.0), (1, along(24.1, 13.5)), (-1, along(24.1, 13.5))):
        with on_hull(t, 13.5, side):
            f.lathe("light", (0, 0, -0.15), (0, 0, 0.75), [(1.35, 0), (1.35, 0.3), (1.18, 0.55), (0.86, 0.9), (0.74, 1)], 36)
            f.lathe("barrel", (0, 0, 0.5), (0, 0, 5.3), [(0.62, 0), (0.60, 0.48), (0.68, 0.50), (0.68, 0.56), (0.48, 0.60), (0.52, 0.64), (0.40, 0.70), (0.24, 0.85), (0.008, 1)], 26)
            for k in range(8):
                f.torus("rope", (0, 0, 0.86 + 0.225 * k), (0.07, 0.04, 1), 0.80 - 0.010 * k, 0.15, 34, 10)
            for z in (2.95, 3.15):
                f.torus("rope", (0, 0, z), (0.05, 0.05, 1), 0.70, 0.11, 30, 8)
            if t == 0.0 or side < 0:
                f.cable("rope", f.curve([V((0.72, -0.1, 1.2)), V((0.95, -1.2, 1.35)), V((0.75, -2.5, 1.6)), V((0.1, -3.05, 2.0)), V((-0.35, -2.4, 2.45)), V((-0.55, -1.1, 2.8)), V((-0.60, -0.1, 3.0))], 5), 0.13, 6, 9)


def ball_gun(at, way, ball, r, reach):
    """a stubby gun of radius `r` in a ribbed ball mount, its mouth `reach` from the middle of the ball"""
    c, way = V(at), V(way).normalized()
    a, b = c - way * ball * 0.75, c + way * ball
    f.lathe("dark", a, b, [(ball * math.sqrt(max(1 - (-0.75 + 1.75 * k / 16) ** 2, 0.0)) if k < 16 else 0.02, k / 16) for k in range(17)], 48)
    side = way.cross(UP).normalized()
    over = side.cross(way)
    for turn in range(4):
        d = side * math.cos(math.pi * turn / 4) + over * math.sin(math.pi * turn / 4)
        f.tube("iron", [c + (way * math.sin(u) + d * math.cos(u)) * (ball * 1.006) for u in np.linspace(-0.5, math.pi + 0.5, 34)], ball * 0.014, 5)
    barrel(c, way, ball * 0.86, reach, r)


def barrel(c, way, start, end, r):
    """a short thick tube in two steps, the outer one the stouter"""
    step = start + (end - start) * 0.42
    f.lathe("barrel", c + way * start, c + way * (step + 0.05), [(r * 0.94, 0), (r * 0.94, 1)], 40)
    f.lathe("mid", c + way * (step - 0.03), c + way * (step + 0.06), [(r * 1.0, 0), (r * 1.0, 1)], 40)
    muzzle(c + way * (step + 0.04), c + way * end, r, r * 0.66)


def muzzle(a, b, r, bore, mat="barrel", sides=40):
    """the open end of a gun, seen down to the dark of the bore"""
    a, b = V(a), V(b)
    way, long = (b - a).normalized(), (b - a).length
    lip = min(r * 0.35, long * 0.2)
    ring = lambda radius, d: [b + way * d + (way.orthogonal().normalized() * math.cos(t) + way.cross(way.orthogonal().normalized()) * math.sin(t)) * radius for t in np.linspace(0, math.tau, sides, endpoint=False)]
    sheet(mat, [ring(r, -long), ring(r, -lip * 2.2), ring(r * 1.07, -lip * 2.0), ring(r * 1.07, -lip * 0.3), ring(r * 1.0, 0)], a.lerp(b, 0.5), closed=True)
    sheet(mat, [ring(r, 0), ring(bore * 1.04, 0), ring(bore, -lip * 0.25)], b - way * 40, closed=True)
    deep = min(long * 0.9, bore * 4)
    sheet("bore", [ring(bore, -lip * 0.25), ring(bore, -deep)], a.lerp(b, 0.5), flip=True, closed=True)
    f.add("bore", ring(bore, -deep), [list(range(sides))])


def armour(profile, half, y=0.0, mat="light", bevel=0.22, segments=3):
    """a gunhouse drawn in side view as (x, z) and carried across the ship"""
    with f.wall((0, y + half, 0), (1, 0, 0), (0, 0, 1)):
        f.prism(mat, profile, 0, 2 * half, bevel, segments)


def lugs(points, mat="plate"):
    for x, y, z in points:
        f.box(mat, (x, y, z + 0.06), (0.62, 0.42, 0.26), 0.10, 4)


def forward_guns():
    """the two single gunhouses in the eyes of the ship"""
    for s in SIDES:
        y = s * 3.86
        armour([(14.2, DECK), (20.6, DECK), (20.9, 16.2), (20.4, 18.6), (19.0, 20.2), (17.7, 20.6), (14.2, 20.6)], 3.05, y, bevel=0.42, segments=4)
        f.box("mid", (17.4, y, DECK + 0.22), (6.6, 6.2, 0.5), 0.08, 2)
        ball_gun((20.7, y, 17.35), (math.cos(FORWARD), 0, math.sin(FORWARD)), 2.4, 1.02, 4.7)
        lugs([(18.0, y + d, 20.6) for d in (-1.9, 1.9)] + [(14.9, y + d, 20.6) for d in (-1.9, 1.9)])
        with f.wall((17.0, y + s * 3.05, 16.5), (-s, 0, 0), UP):
            f.surround("mid", (0, 0, 0.0), 2.6, 2.2, 0.8, [(0.0, 0.0), (0.0, 0.06), (0.16, 0.06), (0.16, 0.0)], 8)
            f.prism("bore", [(q.x, q.y) for q, _ in f.rounded_path(2.6, 2.2, 0.8, 8)], 0.0, 0.03, 0.002, 1)


def triple_turret():
    armour([(7.3, DECK), (13.4, DECK), (13.4, 19.6), (7.3, 19.6)], 6.5, 0, "mid", 0.10, 2)
    for s in SIDES:
        with f.wall((10.6, s * 6.5, 17.1), (-s, 0, 0), UP):
            for u in (0.0, 2.7):
                f.box("mid", (s * (1.35 - u), 0, 0.03), (2.5, 3.2, 0.14), 0.06, 2)
                f.tube("barrel", [(s * (1.35 - u) - 0.65, 0.3, 0.08), (s * (1.35 - u) - 0.65, 0.3, 0.36), (s * (1.35 - u) + 0.65, 0.3, 0.36), (s * (1.35 - u) + 0.65, 0.3, 0.08)], 0.13, 12)
    f.box("dark", (10.7, 0, 20.1), (6.6, 13.6, 1.3), 0.25, 4)
    armour([(11.6, 20.6), (16.0, 20.6), (16.7, 21.4), (15.6, 23.5), (14.4, 24.6), (11.6, 24.82)], 7.6, 0, "light", 0.30, 4)
    for s in SIDES:
        armour([(8.2, 20.6), (12.0, 20.6), (12.0, 24.80), (8.2, 24.95)], 2.2, s * 5.4, "light", 0.16, 3)
        with f.wall((12.0, s * 7.6, 22.4), (-s, 0, 0), UP):
            f.box("mid", (0, 0, 0.02), (6.2, 2.4, 0.06), 0.02, 1)
    f.box("light", (10.0, 0, 21.6), (3.7, 6.6, 2.2), 0.10, 2)
    for y in (-4.75, 0, 4.75):
        ball_gun((14.75, y, 23.0), (math.cos(MIDDLE), 0, math.sin(MIDDLE)), 1.95, 0.84, 4.6)
    for y in (-3.6, 1.2, 5.9):
        f.prism("mid", [(12.0, y - 0.6), (13.3, y - 0.6), (13.6, y + 0.6), (12.3, y + 0.6)], 24.66, 24.90, 0.06, 2)
    for y in (-6.9, -6.0, -5.1, 5.1, 6.0, 6.9):
        f.lathe("iron", (8.7, y, 24.9), (8.7, y, 25.04), [(0.16, 0), (0.16, 0.6), (0.10, 1)], 12)
    for s in SIDES:
        blade(V((11.9, s * 7.35, 22.55)), s)


def blade(root, s):
    """a stubby swept wing, broad and thick where it leaves the armour and thin at its rounded tip"""
    span, droop = 4.1, -0.10
    section = [(0.0, 0.0), (0.03, 0.55), (0.12, 0.92), (0.32, 1.0), (0.60, 0.78), (0.85, 0.40), (1.0, 0.10), (1.0, -0.10), (0.85, -0.34), (0.60, -0.62), (0.32, -0.80), (0.12, -0.72), (0.03, -0.42)]
    def rib(t):
        tip = max(t - 0.72, 0) / 0.28
        fore, aft = 2.15 - 1.35 * t - 0.60 * tip ** 3.2, -1.75 - 0.10 * t + 0.50 * tip ** 3.2
        thick = lerp(0.46, 0.20, t) * (1 - 0.60 * tip ** 5)
        return [root + V((fore + (aft - fore) * u, s * span * t, droop * span * t + thick * h)) for u, h in section]
    ribs = [rib(t) for t in [*np.linspace(0, 0.72, 10), *np.linspace(0.76, 1.0, 12)]]
    sheet("light", ribs, root + V((0, s * span * 0.45, droop * span * 0.45)), closed=True)
    f.add("light", ribs[-1], [list(range(len(section))), list(range(len(section)))[::-1]])
    seam = [p + (p - (root + V((0.2, s * span * 0.42, droop * span * 0.42)))).normalized() * 0.004 for p in rib(0.42)]
    f.tube("mid", seam, 0.035, 6, closed=True)
    with f.wall(root + V((0.2, s * 0.27, 0)), (-s, 0, 0), UP):
        f.surround("mid", (0, 0, 0), 4.3, 1.05, 0.5, [(0.0, -0.1), (0.0, 0.05), (0.12, 0.05), (0.18, -0.1)], 8)


def door():
    """a weathertight door standing on the present frame's origin"""
    f.box("iron", (0, 1.05, 0.02), (1.02, 2.06, 0.10), 0.05, 2)
    f.box("mid", (0, 1.05, 0.08), (0.82, 1.84, 0.08), 0.06, 2)
    for v in (0.32, 1.78):
        f.box("iron", (-0.42, v, 0.10), (0.22, 0.10, 0.08), 0.02, 2)
    f.torus("barrel", (0.08, 1.08, 0.24), (0, 0, 1), 0.17, 0.020, 28, 8)
    f.rod("barrel", (0.08, 1.08, 0.08), (0.08, 1.08, 0.26), 0.028, 10)
    for a in range(3):
        t = math.pi * a / 3
        f.rod("barrel", (0.08 - 0.16 * math.cos(t), 1.08 - 0.16 * math.sin(t), 0.24), (0.08 + 0.16 * math.cos(t), 1.08 + 0.16 * math.sin(t), 0.24), 0.011, 6)
    f.box("iron", (0, 0.02, 0.14), (1.1, 0.06, 0.30), 0.02, 2)


def piperail(path, tall=1.05, r=0.095, every=1.7, closed=False, mid=True):
    """a heavy pipe rail with collared posts"""
    pts = [V(p) for p in path]
    run = pts + pts[:1] if closed else pts
    long = np.concatenate([[0], np.cumsum([(b - a).length for a, b in zip(run, run[1:])])])
    n = max(round(long[-1] / every), 1)
    f.tube("pipe", [p + UP * tall for p in pts], r, 12, closed=closed)
    if mid:
        f.tube("pipe", [p + UP * tall * 0.52 for p in pts], r * 0.42, 8, closed=closed)
    for k in range(n if closed else n + 1):
        s = long[-1] * k / n
        i = min(max(int(np.searchsorted(long, s, "right")) - 1, 0), len(run) - 2)
        t = (s - long[i]) / max(long[i + 1] - long[i], 1e-9)
        p, way = run[i].lerp(run[i + 1], t), (run[i + 1] - run[i]).normalized()
        f.lathe("pipe", p, p + UP * tall, [(r * 1.5, 0), (r * 1.5, 0.05), (r * 0.8, 0.10), (r * 0.8, 1)], 12)
        f.lathe("plate", p + UP * tall - way * r * 1.1, p + UP * tall + way * r * 1.1, [(r * 1.1, 0), (r * 1.38, 0.12), (r * 1.38, 0.88), (r * 1.1, 1)], 14)


def ladder(foot, top, facing, caged=False, lean=0.0):
    """rungs up a wall; `facing` points from the wall towards the climber"""
    foot, out = V(foot), V(facing).normalized()
    side, tall = UP.cross(out), top - foot.z
    rise = UP - out * (lean / tall)
    for s in SIDES:
        a = foot + side * (0.23 * s)
        b = a + rise * tall
        f.tube("pipe", [a, b + UP * 0.85, b + UP * 1.05 - out * 0.18, b + UP * 1.05 - out * 0.62, b - out * 0.70], 0.034, 9)
        for h in np.arange(0.5, tall, 2.0):
            f.rod("pipe", a + rise * h, a + rise * h - out * 0.24, 0.022, 7)
    for h in np.arange(0.28, tall + 0.05, 0.29):
        f.rod("pipe", foot - side * 0.23 + rise * h, foot + side * 0.23 + rise * h, 0.017, 8)
    if caged:
        hoop = lambda a: side * (0.23 + 0.15 * math.sin(a)) * math.cos(a) * 1.5 + out * 0.78 * math.sin(a)
        for h in np.arange(2.3, tall + 0.9, 0.95):
            f.tube("pipe", [foot + UP * h + hoop(a) for a in np.linspace(0, math.pi, 15)], 0.018, 6)
        for a in np.linspace(0.5, math.pi - 0.5, 4):
            f.tube("pipe", [foot + UP * 2.3 + hoop(a), foot + UP * (2.3 + 0.95 * int((tall - 1.4) / 0.95)) + hoop(a)], 0.014, 6)


def sponsons():
    """the round towers bulging from each side with their many-mouthed turrets"""
    for s in SIDES:
        c, low = V((SPONSON.x, s * SPONSON.y, 0)), V((SKIRTED.x, s * SKIRTED.y, 0))
        about = lambda o, r, z, a: o + V((r * math.cos(a), r * math.sin(a), z))
        at = lambda r, z, a: about(c, r, z, a)
        ring = lambda o, r, n=72: [about(o, r, 0, a).xy for a in np.linspace(0, math.tau, n, endpoint=False)]
        skirt = [("light", 3.0, 1.2), ("light", 3.3, 2.3), ("light", 4.2, 3.5), ("light", 5.8, 4.55), ("light", 7.8, 5.3), ("light", 9.8, 5.75), ("mid", 9.82, 5.76), ("mid", 11.8, 6.05), ("mid", 13.4, 6.2), ("plate", 13.42, 6.36), ("plate", 14.0, 6.44), ("plate", 14.9, 6.44), ("light", 14.92, 6.58), ("light", LEDGE + 0.2, 6.62), ("light", LEDGE + 0.36, 6.52), ("light", LEDGE + 0.38, 6.2), ("light", LEDGE + 0.2, 6.02), ("mid", LEDGE, 5.96)]
        stack(lambda r: ring(low, r), skirt, (*low.xy, 11))
        f.add("mid", [about(low, 5.98, LEDGE, a) for a in np.linspace(0, math.tau, 72, endpoint=False)], [list(range(72))])
        for k in range(18):
            a = math.tau * k / 18
            with f.wall(about(low, 6.42, 14.45, a), (-math.sin(a), math.cos(a), 0), UP):
                f.box("deck", (0, 0, 0.02), (1.15, 0.46, 0.06), 0.02, 1)
                f.surround("plate", (0, 0, 0.0), 1.15, 0.46, 0.10, [(0.0, 0.0), (0.0, 0.06), (0.12, 0.06), (0.12, 0.0)], 3)
        for a in (math.radians(s * 41), math.radians(s * 71)):
            with f.wall(about(low, 5.72, 10.4, a), (-math.sin(a), math.cos(a), 0), UP):
                f.lathe("light", (0, 0, -0.35), (0, 0, 0.40), [(1.02, 0), (1.02, 0.7), (0.94, 1)], 38)
                f.torus("light", (0, 0, 0.40), (0, 0, 1), 0.80, 0.15, 40, 12)
                f.lathe("bore", (0, 0, 0.36), (0, 0, 0.42), [(0.74, 0), (0.74, 1), (0.01, 1)], 34)
        body = [("mid", LEDGE - 0.05, 4.75), ("light", LEDGE + 0.35, 4.85), ("light", LEDGE + 1.0, 5.02), ("light", 17.4, 5.05), ("light", 18.3, 4.90), ("light", TUB - 0.1, 4.60), ("light", TUB + 0.10, 4.50), ("light", TUB + 0.16, 4.40), ("light", TUB + 0.10, 4.28), ("light", TUB - 0.02, 4.26)]
        stack(lambda r: ring(c, r), body, (*c.xy, 17))
        f.add("deck", [at(4.30, TUB, a) for a in np.linspace(0, math.tau, 72, endpoint=False)], [list(range(72))])
        gate = math.radians(-74 * s)
        piperail([at(4.36, TUB + 0.1, gate + math.radians(8) + (math.tau - math.radians(16)) * k / 48) for k in range(49)], 0.95, 0.13, 2.9, mid=False)
        ladder(at(6.05, DECK, gate), TUB + 0.1, (math.cos(gate), math.sin(gate), 0), lean=1.10)
        twin_guns(c, s)
        top = [("light", TUB, 2.95), ("light", TUB + 0.25, 2.85), ("light", TUB + 1.7, 2.75), ("dark", TUB + 1.72, 2.80), ("dark", TUB + 2.4, 3.0), ("dark", TUB + 3.9, 3.0), ("light", TUB + 3.95, 3.35), ("light", TUB + 4.2, 3.46), ("light", TUB + 4.7, 3.36), ("light", TUB + 5.5, 2.75), ("light", TUB + 6.05, 2.15), ("light", TUB + 6.35, 1.95), ("light", TUB + 6.45, 1.75), ("iron", TUB + 6.43, 1.35), ("iron", TUB + 7.0, 1.35)]
        stack(lambda r: ring(c, r, 64), top, (*c.xy, TUB + 3.4))
        f.lathe("light", at(0, TUB + 6.9, 0), at(0, TUB + 7.6, 0), [(1.95, 0), (2.32, 0.20), (2.35, 0.40), (2.20, 0.62), (1.6, 0.86), (0.7, 0.98), (0.01, 1)], 56)
        lugs([(c.x - 0.6, c.y - 0.4, TUB + 7.42), (c.x + 0.7, c.y + 0.35, TUB + 7.42)])
        for k in range(8):
            a = math.tau * k / 8
            f.rod("plate", at(1.8, TUB + 6.2, a), at(1.8, TUB + 7.0, a), 0.10, 8)
            way = V((math.cos(a), math.sin(a), -0.06))
            hub = at(2.7, TUB + 2.78, a)
            f.lathe("dark", hub, hub + way * 0.95, [(0.96, 0), (0.95, 0.35), (0.86, 0.8), (0.80, 1)], 28)
            f.lathe("dark", hub + way * 0.9, hub + way * 1.8, [(0.76, 0), (0.76, 0.9), (0.70, 1)], 28)
            muzzle(hub + way * 1.75, hub + way * 2.8, 0.68, 0.44, "dark", 28)


def twin_guns(c, s):
    """the pair laid abeam from one long casemate that swells out of the drum, its outer face plated"""
    with f.wall((c.x, s * (SPONSON.y + 4.2), TUB - 2.10), (-s, 0, 0), UP):
        f.box("light", (-0.45 * s, 0.22, -0.6), (6.3, 2.85, 4.0), 0.72, 4)
        f.prism("dark", [(q.x - 0.45 * s, q.y + 0.22) for q, _ in f.rounded_path(5.7, 2.36, 1.05, 10)], 1.30, 1.58, 0.09, 3)
        for u in (-1.35 * s, 1.05 * s):
            f.lathe("plate", (u, 0.2, 1.5), (u, 0.2, 2.02), [(0.98, 0), (0.98, 0.72), (0.86, 1)], 36)
            barrel(V((u, 0.26, 0)), V((0, -0.03, 1)).normalized(), 1.9, 4.5, 0.80)


CLIMB = 6


def tower():
    """the octagon that carries the bridge"""
    eight = lambda r: ring_of(TOWER, r)
    ref = (*TOWER, 20)
    stack(eight, [("mid", DECK, 5.75), ("mid", 17.4, 5.75), ("plate", 17.42, 5.95), ("plate", 18.0, 5.95), ("mid", 18.02, 5.7), ("mid", 19.6, 5.6), ("light", 19.62, 5.78), ("light", 20.1, 5.78), ("dark", 20.12, 5.2), ("dark", 21.6, 5.1), ("mid", 21.62, 5.1), ("mid", 25.0, 5.0), ("dark", 25.02, 5.0), ("dark", 26.6, 4.95), ("light", 26.62, 5.3), ("light", 26.9, 5.55), ("light", BALCONY - 0.02, 5.6), ("light", BALCONY, 5.5)], ref)
    f.add("deck", [V((*p, BALCONY)) for p in eight(5.52)], [list(range(8))])
    for z, r in ((19.0, 5.82), (20.6, 5.36)):
        ring = [V((*p, z)) for p in eight(r)]
        f.tube("pipe", [a.lerp(b, t) for a, b in zip(ring, ring[1:] + ring[:1]) for t in (0.06, 0.94)], 0.16, 10, closed=True)
    for k in range(8):
        a = math.radians(45 * k)
        way = V((math.cos(a), math.sin(a), 0))
        if k in (0, 4):
            continue
        for u in (-1.3, 1.3):
            with f.wall(V((*TOWER, 25.9)) + way * 4.62, (-way.y, way.x, 0), UP):
                f.box("light", (u, 0.2, 0.22), (0.75, 1.1, 0.6), 0.08, 2)
        if k in (2, 6):
            with f.wall(V((*TOWER, 24.75)) + way * 4.62, (-way.y, way.x, 0), UP):
                f.lathe("light", (0, 0, 0), (0, 0, 0.18), [(0.72, 0), (0.72, 0.6), (0.60, 1)], 32)
                f.lathe("visor", (0, 0, 0.10), (0, 0, 0.26), [(0.50, 0), (0.46, 0.5), (0.2, 0.92), (0.01, 1)], 28)
    ring = eight(5.36)
    corner = lambda k: V((*ring[k % 8], BALCONY))
    behind = corner(3).lerp(corner(4), 0.5)
    gap = (corner(4) - corner(3)).normalized() * 0.42
    climb = corner(CLIMB).lerp(corner(CLIMB + 1), 0.5)
    parting = (corner(CLIMB + 1) - corner(CLIMB)).normalized() * 0.42
    piperail([behind + gap, *(corner(k) for k in range(4, CLIMB + 1)), climb - parting], 1.05, 0.16, 2.0, mid=False)
    piperail([climb + parting, *(corner(k) for k in range(CLIMB + 1, 12)), behind - gap], 1.05, 0.16, 2.0, mid=False)
    aft = TOWER.x - 5.6 * math.cos(math.pi / 8)
    ladder((aft - 1.02, 0, UPPER), BALCONY, (-1, 0, 0))
    f.box("light", (aft - 0.22, 0, BALCONY - 0.12), (1.05, 1.0, 0.22), 0.05, 2)
    out = V((climb.x - TOWER.x, climb.y, 0)).normalized()
    brink = V((*TOWER, BALCONY)) + out * 5.6 * math.cos(math.pi / 8)
    ladder((*(brink + out * 0.78).xy, DECK), BALCONY, out)
    with f.wall(brink + out * 0.14 - UP * 0.12, parting.normalized(), out):
        f.box("light", (0, 0, 0), (1.0, 0.85, 0.22), 0.05, 2)
    for way in (parting, -parting):
        piperail([brink - out * 0.18 + way, brink + out * 0.45 + way], 1.05, 0.05, 0.85)


CAB, SILL, HEAD, CAB_TOP = 4.35, 29.1, 30.4, 31.1


def bridge_shell():
    """the outside of the bridge: a red visor under an armoured helm"""
    eight = lambda r: ring_of(TOWER, r)
    ref = (*TOWER, 29.7)
    stack(eight, [("plate", BALCONY, CAB), ("plate", BALCONY + 0.3, CAB), ("light", BALCONY + 0.32, CAB + 0.08), ("light", SILL - 0.05, CAB + 0.08), ("light", SILL, CAB - 0.02)], ref)
    stack(eight, [("light", HEAD, CAB - 0.02), ("light", HEAD + 0.03, CAB + 0.10), ("mid", HEAD + 0.05, CAB + 0.10), ("mid", CAB_TOP - 0.4, CAB + 0.16), ("light", CAB_TOP - 0.38, CAB + 0.42), ("light", CAB_TOP, CAB + 0.46)], ref)
    sill, head = ([V((*p, z)) for p in eight(CAB - 0.05)] for z in (SILL, HEAD))
    for k in range(8):
        a, b, c, d = sill[k], sill[(k + 1) % 8], head[(k + 1) % 8], head[k]
        if k == 3:
            out = V((-1, 0, 0))
            f.add("plate", [a, b, c, d], [[0, 1, 2, 3]])
            with f.wall(V((*TOWER, BALCONY)) + out * (CAB * math.cos(math.pi / 8) + 0.02), (0, -1, 0), UP):
                door()
        else:
            f.add("visor", [a, b, c, d], [[0, 1, 2, 3]])
        f.tube("iron", [a, d], 0.075, 8)
    helmet()


def wedge(mat, low, high):
    """a solid between two outlines with as many corners"""
    n = len(low)
    bm = bmesh.new()
    a, b = [bm.verts.new(p) for p in low], [bm.verts.new(p) for p in high]
    for k in range(n):
        bm.faces.new((a[k], a[(k + 1) % n], b[(k + 1) % n], b[k]))
    bm.faces.new(a[::-1])
    bm.faces.new(b)
    bmesh.ops.triangulate(bm, faces=[g for g in bm.faces if len(g.verts) > 4])
    bmesh.ops.bevel(bm, geom=[e for e in bm.edges if e.calc_face_angle(0) > 0.12], offset=0.055, segments=2, affect="EDGES", clamp_overlap=True)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    if bm.calc_volume(signed=True) < 0:
        bmesh.ops.reverse_faces(bm, faces=bm.faces)
    f.take(mat, bm)


def helmet():
    """faceted armour over the bridge: a brow above the visor, a smooth crown, and two blades swept back along each side"""
    x, z = TOWER.x, CAB_TOP
    port = lambda pts: [V(p) for p in pts] + [V((p[0], -p[1], p[2])) for p in reversed(pts)]
    wedge("light", port([(x + 4.75, 1.95, z - 0.02), (x + 3.4, 3.75, z - 0.02), (x - 2.4, 4.1, z - 0.02), (x - 4.2, 2.6, z - 0.02)])[::-1],
          port([(x + 4.45, 1.80, z + 0.62), (x + 3.1, 3.45, z + 0.66), (x - 2.4, 3.7, z + 0.9), (x - 4.2, 2.3, z + 0.9)])[::-1])
    ridge = [(4.55, 1.70, 0.50, 0.60), (3.9, 1.72, 0.50, 1.10), (2.4, 1.62, 0.50, 1.95), (0.4, 1.50, 0.55, 2.45), (-1.8, 1.40, 0.6, 2.60), (-2.7, 1.30, 0.6, 2.15)]
    foot = (1.85, 2.55, 2.75, 2.70, 2.35, 2.05)
    wedge_rows = [[V((x + a, w, z + low)), V((x + a, half, z + lerp(low, top, 0.92))), V((x + a, half * 0.55, z + top)), V((x + a, -half * 0.55, z + top)), V((x + a, -half, z + lerp(low, top, 0.92))), V((x + a, -w, z + low))] for (a, half, low, top), w in zip(ridge, foot)]
    for k in range(5):
        for strip in ([row[k:k + 2] for row in wedge_rows],):
            sheet("light", strip, (x + 0.5, 0, z))
    f.add("light", wedge_rows[-1], [list(range(6))[::-1]])
    f.add("light", wedge_rows[0], [list(range(6))])
    f.add("light", [V((*p, z)) for p in ring_of(TOWER, CAB + 0.46)], [list(range(8))])
    for side in (1, 4):
        f.tube("plate", [row[side] for row in wedge_rows], 0.05, 6)
    for s in SIDES:
        fin = lambda low, high: wedge("light", [V((x + a, s * b, z + c)) for a, b, c in low], [V((x + a, s * b, z + c)) for a, b, c in high])
        fin([(4.1, 2.0, 0.50), (2.7, 3.75, 0.45), (-3.5, 3.75, 1.10), (-1.6, 1.9, 0.6)], [(3.8, 1.9, 0.86), (2.5, 3.1, 1.30), (-3.7, 3.55, 1.50), (-1.6, 1.8, 1.75)])
        fin([(2.6, 3.7, 0.12), (-0.9, 3.7, 0.12), (-0.8, 6.95, 0.72)], [(2.1, 3.5, 0.98), (-0.9, 3.5, 0.98), (-0.86, 6.85, 0.90)])


def mask():
    """the scowling plate of armour before the tower, its features painted flat on the face"""
    toe, brow, half = V((9.6, 0, 22.7)), V((6.7, 0, 27.4)), 2.55
    armour([(2.0, 19.0), (7.1, 19.0), (7.1, 27.0), (2.0, 27.0)], half - 0.02, 0, "mid", 0.04, 1)
    armour([(6.0, 22.7), (9.6, 22.7), (6.7, 27.4), (6.2, 27.65), (2.0, 27.40), (2.0, 26.0), (6.0, 26.0)], half, 0, "mid", 0.10, 3)
    armour([(2.1, 27.38), (6.05, 27.60), (6.05, 27.80), (2.1, 27.58)], half - 0.06, 0, "light", 0.05, 2)
    face = lambda mat, points: [f.add(mat, [V((u * s, v, 0.025)) for u, v in points], [list(range(len(points)))[::s]]) for s in SIDES]
    with f.wall(toe.lerp(brow, 0.5), (0, 1, 0), (brow - toe).normalized()):
        face("light", [(0.42, 0.02), (2.10, 0.55), (2.18, 1.12), (0.48, 0.92)][::1])
        face("light", [(1.12, -2.55), (1.72, -2.50), (2.42, -1.05), (2.42, -0.20), (1.30, -1.02)])
        face("bore", [(0.52, -2.45), (0.76, -2.45), (0.80, -1.55), (0.64, -1.40), (0.48, -1.55)])
        f.add("bore", [V((u, v, 0.025)) for u, v in ((-0.13, -2.60), (0.13, -2.60), (0.16, -1.70), (0, -1.55), (-0.16, -1.70))], [list(range(5))])
        face("light", [(0.0, 2.22), (2.42, 2.22), (2.42, 2.52), (0.0, 2.52)])
    for s in SIDES:
        c = V((5.9, s * 4.95, 25.0))
        f.lathe("dark", c - V((0, 0, 1.9)), c + V((0, 0, 1.35)), [(1.0, 0), (1.80, 0.26), (2.0, 0.5), (1.86, 0.8), (1.2, 1)], 6)
        f.rod("iron", (1.0, s * 3.0, 24.2), (5.2, s * 4.6, 24.6), 0.60, 14)
        f.box("iron", (5.9, s * 6.55, 24.7), (1.0, 0.3, 0.8), 0.10, 2)
        way = V((math.cos(FLANKING), -s * 0.05, math.sin(FLANKING))).normalized()
        f.lathe("iron", c + way * 1.0, c + way * 1.75, [(1.32, 0), (1.32, 0.6), (1.14, 1)], 32)
        barrel(c, way, 1.5, 4.1, 0.86)


def upperworks():
    """the long house abaft the tower with its own deck and mortars"""
    x0, x1, half = HOUSE
    path = rounded([(x1, half, 0.3), (x0, half, 0.9), (x0, -half, 0.9), (x1, -half, 0.3)], 6)
    stack(lambda o: [p + m * o for p, m in zip(path, outward(path))], [("mid", DECK, 0.0), ("mid", 18.4, 0.0), ("plate", 18.42, 0.10), ("plate", 18.9, 0.10), ("light", 18.92, 0.0), ("light", 22.3, 0.0), ("light", 22.32, 0.16), ("light", 23.2, 0.30), ("light", UPPER + 0.06, 0.30), ("light", UPPER + 0.08, 0.0)], (-10, 0, 19))
    flat("deck", [p + m * 0.05 for p, m in zip(path, outward(path))], UPPER)
    edge = [V((p.x, p.y, UPPER + 0.06)) for p in (q + m * 0.14 for q, m in zip(path, outward(path)))]
    port = [p for p in edge if p.y > 0.9 and p.x < -3.4]
    for s in SIDES:
        side = sorted(({(round(p.x, 3), round(p.y, 3)): p for p in port}.values()), key=lambda p: (-p.x if p.y > half else 100 - p.y, 0))
        run = [V((p.x, s * p.y, p.z)) for p in [V((-3.4, half + 0.14, UPPER + 0.06))] + [q for q in side if q.x < -3.5]]
        cut = 4.55
        near = [p for p in run if abs(p.y) > cut or p.x > x0 + 1]
        near.append(V((x0 - 0.14, s * cut, UPPER + 0.06)))
        piperail(near, 1.05, 0.15, 2.4, mid=False)
        ladder((x0 - 0.42, s * 4.15, DECK), UPPER, (-1, 0, 0), caged=True)
        with f.wall((x0 - 0.0, s * 1.45, DECK), (0, -1, 0), UP):
            door()
        for z in (20.3, 21.4):
            f.tube("pipe", f.curve([V((-2.0, s * (half + 0.40), z)), V((-6.5, s * (half + 0.40), z)), V((-12, s * (half + 0.40), z)), V((-15.2, s * (half + 0.36), z)), V((x0 - 0.12, s * (half - 0.5), z)), V((x0 - 0.30, s * (half - 1.9), z - 0.05))], 7), 0.36, 16)
            for x in np.arange(-3.2, -15, -2.9):
                f.lathe("plate", (x - 0.12, s * (half + 0.40), z), (x + 0.12, s * (half + 0.40), z), [(0.37, 0), (0.45, 0.15), (0.45, 0.85), (0.37, 1)], 16)
        f.lathe("light", (-6.9, s * 4.45, UPPER + 0.98), (-13.2, s * 4.45, UPPER + 0.98), [(0.55, 0), (0.70, 0.02), (0.72, 0.05), (0.72, 0.34), (0.80, 0.35), (0.80, 0.44), (0.72, 0.45), (0.72, 0.70), (0.80, 0.71), (0.80, 0.80), (0.72, 0.81), (0.72, 0.95), (0.70, 0.98), (0.55, 1)], 40)
        for x in (-7.9, -12.1):
            f.box("iron", (x, s * 4.45, UPPER + 0.2), (0.35, 1.2, 0.42), 0.05, 2)
        hang = [V((-4.9, s * 5.76, UPPER + 1.0)), V((-7.4, s * 5.90, UPPER - 1.25)), V((-9.9, s * 5.76, UPPER + 1.0)), V((-12.4, s * 5.90, UPPER - 1.15)), V((-14.9, s * 5.76, UPPER + 1.0))]
        chain([p for a, m, b in ((hang[0], hang[1], hang[2]), (hang[2], hang[3], hang[4])) for p in [a.lerp(b, t) + (m - a.lerp(b, 0.5)) * (4 * t * (1 - t)) for t in np.linspace(0, 1, 15)[:-1]]] + [hang[4]], 0.42, 0.065)
        for x in (-9.9, -13.9):
            mortar((x, s * 2.35, UPPER), (-0.02, s * 0.38, 0.92), 1.42, 0.90, 7.4)
    armour([(-15.3, UPPER), (-10.4, UPPER), (-10.4, 29.6), (-10.9, 30.5), (-14.4, 30.5), (-15.3, 29.4)], 0.86, 0, "light", 0.18, 3)
    f.lathe("light", (-11.9, 0, 30.4), (-11.9, 0, 30.85), [(0.80, 0), (0.80, 0.6), (0.68, 1)], 30)


def chain(path, long=0.3, r=0.045):
    """links lying alternately flat and on edge along a line"""
    spine = f.curve(path, 6)
    run = np.cumsum([0] + [(b - a).length for a, b in zip(spine, spine[1:])])
    pitch = long * 0.66
    for k in range(int(run[-1] / pitch)):
        d = pitch * (k + 0.5)
        i = min(int(np.searchsorted(run, d, "right")) - 1, len(spine) - 2)
        p, t = spine[i].lerp(spine[i + 1], (d - run[i]) / max(run[i + 1] - run[i], 1e-6)), (spine[i + 1] - spine[i]).normalized()
        side = t.cross(UP).normalized() if abs(t.z) < 0.95 else V((1, 0, 0))
        side = side if k % 2 else t.cross(side).normalized()
        f.tube("chain", [p + t * (long * 0.5 * math.cos(a)) + side * (long * 0.30 * math.sin(a)) for a in np.linspace(0, math.tau, 14, endpoint=False)], r, 6, closed=True)


def mortar(foot, way, r, bore, long):
    """a fat stepped mortar swelling out of a dark bed"""
    foot, way = V(foot), V(way).normalized()
    hub = foot + UP * r * 0.72
    f.lathe("dark", foot, foot + UP * r * 0.9, [(r, 0), (r, 1)], 40)
    f.lathe("dark", hub - way * r * 0.95, hub + way * long * 0.30, [(r * 0.35, 0), (r * 0.95, 0.22), (r * 1.12, 0.5), (r * 1.26, 0.96), (r * 1.18, 1)], 44)
    f.lathe("mid", hub + way * long * 0.29, hub + way * long * 0.40, [(r * 1.16, 0), (r * 1.18, 0.1), (r * 1.18, 0.9), (r * 1.12, 1)], 44)
    f.lathe("plate", hub + way * long * 0.39, hub + way * long * 0.47, [(r * 1.14, 0), (r * 1.18, 0.2), (r * 1.18, 0.8), (r * 1.08, 1)], 44)
    f.lathe("mid", hub + way * long * 0.46, hub + way * long * 0.64, [(r * 1.10, 0), (r * 1.10, 0.9), (r * 1.02, 1)], 44)
    f.lathe("light", hub + way * long * 0.63, hub + way * long * 0.70, [(r * 1.0, 0), (r * 1.06, 0.2), (r * 1.06, 0.6), (r * 0.86, 1)], 44)
    muzzle(hub + way * long * 0.68, hub + way * long * 0.90, bore * 1.28, bore, "dark", 40)


def side_mortars():
    for s in SIDES:
        for x in (-8.2, -12.0, -15.8):
            mortar((x, s * 7.5, DECK), (-0.03, s * 0.36, 0.93), 1.40, 0.88, 7.8)


def exhausts():
    """boiler uptakes climbing the after end of the house, each side's pair crossing to a lower pipe outboard"""
    collars = lambda x, y, r, zs: [f.lathe("plate", (x, y, z - 0.18), (x, y, z + 0.18), [(r * 1.03, 0), (r * 1.18, 0.15), (r * 1.18, 0.85), (r * 1.03, 1)], 34) for z in zs]
    foot = lambda x, y, r: f.lathe("plate", (x, y, DECK), (x, y, DECK + 3.4), [(r * 1.5, 0), (r * 1.5, 0.7), (r * 1.05, 1)], 34)

    def spout(end, way, r):
        f.lathe("plate", end - way * 0.7, end + way * 0.9, [(r * 1.04, 0), (r * 1.36, 0.12), (r * 1.36, 0.92), (r * 1.2, 1)], 34)
        muzzle(end + way * 0.7, end + way * 2.6, r * 1.12, r * 0.9, "pipe", 34)
    for s in SIDES:
        r, x, y = 0.92, HOUSE[0] - 1.35, 2.6 * s
        f.tube("pipe", f.curve([V((x, y, DECK + 3.3)), V((x, y, 20)), V((x, y, 25)), V((x, y, 28.9)), V((x - 0.35, y, 30.0)), V((x - 1.3, y, 30.5)), V((x - 2.3, y, 30.7))], 10), r, 26)
        foot(x, y, r)
        collars(x, y, r, (19.2, 23.0, 27.4))
        for z in (19.2, 23.0):
            f.box("iron", (x + r + 0.25, y, z), (0.7, 0.5, 0.2), 0.04, 2)
        spout(V((x - 2.3, y, 30.7)), V((-1, 0, 0.14)).normalized(), r)
        q, out = 0.72, y + 1.95 * s
        far = x - 1.2
        f.tube("pipe", f.curve([V((x - 0.2, y + 0.3 * s, 26.3)), V((x - 0.6, y + 0.9 * s, 26.9)), V((far, out - 0.30 * s, 26.6)), V((far, out, 25.2)), V((far, out, 21)), V((far, out, DECK + 3.3))], 9), q, 22)
        foot(far, out, q)
        collars(far, out, q, (18.6, 20.4, 22.0, 23.4, 24.7))
        f.tube("pipe", f.curve([V((far - 0.2, out, 20.4)), V((far - 0.9, out, 20.8)), V((far - 1.2, out, 21.8)), V((far - 1.5, out, 22.8)), V((far - 2.3, out, 23.1))], 9), 0.6, 20)
        spout(V((far - 2.1, out, 23.07)), V((-1, 0, 0.1)).normalized(), 0.6)


def after_turret():
    armour([(-31.6, AFTER_DECK), (-26.7, AFTER_DECK), (-26.7, 14.3), (-29.2, 14.7), (-30.8, 14.2), (-31.9, 12.7), (-32.0, 11.2)], 3.1, 0, bevel=0.42, segments=4)
    f.box("mid", (-29.2, 0, AFTER_DECK + 0.22), (5.3, 6.4, 0.5), 0.08, 2)
    ball_gun((-31.4, 0, 12.5), (-1, 0, 0.12), 1.95, 0.95, 5.0)
    for x, y, z in ((-28.0, -1.9, 14.48), (-28.0, 1.9, 14.48), (-30.6, -1.9, 14.24), (-30.6, 1.9, 14.24)):
        f.lathe("iron", (x, y, z - 0.05), (x, y, z + 0.12), [(0.34, 0), (0.34, 0.6), (0.24, 1)], 18)


def flanks():
    """what bulges from the ship's sides abaft the sponsons: the round locker and the mine tube"""
    for s in SIDES:
        c = V((-6.4, s * 11.9, 0))
        circle = lambda r: [c.xy + V((r * math.cos(a), r * math.sin(a))) for a in np.linspace(0, math.tau, 56, endpoint=False)]
        stack(circle, [("light", 4.6, 0.8), ("dark", 7.4, 1.9), ("dark", 11.4, 2.62), ("mid", 11.42, 2.64), ("mid", 15.3, 2.92), ("light", 15.32, 3.08), ("light", 15.8, 3.14), ("light", 16.0, 2.98), ("light", 16.02, 2.68), ("plate", 17.6, 2.68), ("light", 17.62, 2.92), ("light", 18.3, 2.92), ("light", 18.7, 2.70), ("light", 18.88, 2.28), ("light", 18.95, 0.02)], (*c.xy, 12))
        f.box("light", (c.x, c.y, 19.05), (3.7, 0.70, 0.46), 0.20, 4)
        hub, out = V((-15.9, s * 6.4, 7.7)), V((0, s, 0))
        radius, deep = 3.80, 3.05
        f.lathe("light", hub, hub + out * 6.9, [(5.0, 0), (4.75, 0.5), (3.98, 0.84), (radius, 0.87), (radius + 0.24, 0.875), (radius + 0.30, 0.92), (radius + 0.24, 0.99), (radius + 0.03, 1)], 72)
        tip = hub + out * 6.85
        f.lathe("light", tip, tip + out * deep, [(radius * math.cos(k) + 0.004, math.sin(k)) for k in np.linspace(0, math.pi / 2, 22)], 72)
        on = lambda k, turn: tip + out * (deep * math.sin(k)) + (V((1, 0, 0)) * math.cos(turn) + UP * math.sin(turn)) * (radius * math.cos(k))
        for turn in (0, math.pi / 2):
            f.tube("mid", [on(k, turn) for k in np.linspace(0.02, math.pi - 0.02, 50)], 0.045, 6)

        def painted(r, t):
            """a spot on the dome, `r` out from its crossing seams"""
            return tip + (V((1, 0, 0)) * math.cos(t) + UP * math.sin(t)) * r + out * ((deep + 0.03) * math.sqrt(1 - (r / (radius + 0.03)) ** 2))
        for r0, r1, start, sweep in ((1.55, 1.90, -65, 245), (0.72, 1.02, -45, 280)):
            arc = np.radians(np.linspace(start, start + sweep, 44))
            sheet("redpaint", [[painted(r, t) for t in arc] for r in np.linspace(r0, r1, 4)], hub)


def hatch_guns():
    """gun ports let into the sloping sides beneath the banners, the forward one open and the after one shut"""
    for s in SIDES:
        for x, open_ in ((HATCHES[0], True), (HATCHES[1], False)):
            z = 7.3
            with on_hull(along(x, z), z, s, 0.0):
                f.surround("mid", (0, 0, 0), 3.0, 3.0, 0.45, [(0.0, -0.1), (0.0, 0.24), (0.04, 0.30), (0.44, 0.30), (0.52, 0.22), (0.56, -1.6)], 5)
                bolts("plate", 1.76, 1.76, 6, 0.28, 0.07)
                if open_:
                    f.box("bore", (0, 0, 0.0), (3.05, 3.05, 0.06), 0.01, 1)
                    f.lathe("dark", (0, -0.2, -0.6), (0, -0.2, 0.95), [(1.36, 0), (1.36, 0.45), (1.02, 0.85), (0.5, 1)], 34)
                    f.lathe("barrel", (0, -0.2, 0.6), (0.0, -0.2, 2.2), [(0.78, 0), (0.78, 0.92), (0.70, 1)], 32)
                    muzzle((0, -0.2, 2.1), (0, -0.2, 3.7), 0.64, 0.40, "barrel", 32)
                    with f.turned((0, 1.62, 0.16), "X", 66):
                        f.box("plate", (0, 1.05, -0.12), (3.9, 2.5, 0.62), 0.20, 4)
                    for u in (-1.72, 1.72):
                        with f.wall((u - 0.09, 0, 0), (0, 1, 0), (0, 0, 1)):
                            f.prism("mid", [(0.2, 0.1), (1.9, 0.1), (2.45, 1.75), (2.25, 1.85)], 0, 0.18, 0.03, 2)
                else:
                    f.box("plate", (0, 0, 0.36), (3.2, 3.2, 0.86), 0.20, 4)
                    f.surround("iron", (0, -0.1, 0.78), 1.8, 0.55, 0.26, [(0.0, 0.0), (0.0, 0.12), (0.16, 0.12), (0.16, 0.0)], 5)
                for u in (-0.75, 0.75):
                    f.rod("iron", (u - 0.34, 1.78, 0.50), (u + 0.34, 1.78, 0.50), 0.22, 14)


def banners():
    """two banners a side, each hanging from the rod directly above one of the gun ports"""
    for s in SIDES:
        y0, z0 = breadth(12, RIM) + 1.15, RIM + 0.45
        f.tube("barrel", [V((x, s * y0, z0)) for x in np.linspace(9.1, 22.0, 14)], 0.19, 12)
        for x in (9.9, 15.0, 21.2):
            f.torus("iron", (x, s * y0, z0), (1, 0, 0), 0.28, 0.10, 20, 8)
            f.tube("iron", [V((x, s * y0, z0)), V((x, s * (breadth(x, RIM) - 0.2), RIM - 0.05))], 0.12, 10)
        for x in HATCHES:
            wide, tall, n, m = 3.2, 5.0, 14, 22
            y = lambda u, v: s * (y0 + 0.20 * (1 if v < 0.02 else 0) + 0.10 * v * math.sin(7.5 * u + 1.3 * x) * (0.4 + v))
            verts = [V((x + 0.5 + s * wide * (u - 0.5), y(u, v), z0 - 0.13 - tall * v)) for v in np.linspace(0, 1, m) for u in np.linspace(0, 1, n)]
            spots = [(u, 1 - v) for v in np.linspace(0, 1, m) for u in np.linspace(0, 1, n)]
            faces = [[i * n + k, i * n + k + 1, (i + 1) * n + k + 1, (i + 1) * n + k] for i in range(m - 1) for k in range(n - 1)]
            f.add("banner", verts, [q[::-1] for q in faces], [[spots[v] for v in q[::-1]] for q in faces])
            for u in (-1.25, 0, 1.25):
                f.torus("redpaint", (x + 0.5 + u, s * y0, z0 - 0.04), (1, 0, 0), 0.25, 0.07, 20, 8, 1.6)


def masts():
    """a tall aerial, two pennant staffs and the stays between them"""
    fore, aft, mid = V((2.15, -4.3, BALCONY)), V((-15.9, 0, UPPER)), V((-6.7, 0, CAB_TOP))
    f.lathe("barrel", V((2.15, -4.3, 24.4)), fore + UP * 10.1, [(0.26, 0), (0.26, 0.5), (0.18, 0.95), (0.14, 1)], 14)
    f.rod("iron", (0.4, -3.3, 25.0), (2.15, -4.3, 25.0), 0.14, 8)
    for h in (3.0, 5.6, 8.0, 9.4):
        f.lathe("plate", fore + UP * (h - 0.14), fore + UP * (h + 0.14), [(0.22, 0), (0.36, 0.2), (0.36, 0.8), (0.22, 1)], 14)
    f.lathe("barrel", fore + UP * 10.1, fore + UP * 11.7, [(0.20, 0), (0.42, 0.10), (0.42, 0.34), (0.14, 0.50), (0.005, 1)], 14)
    f.lathe("barrel", aft, aft + UP * 12.4, [(0.42, 0), (0.42, 0.5), (0.36, 1)], 20)
    f.lathe("plate", aft + UP * 12.3, aft + UP * 13.9, [(0.40, 0), (0.54, 0.1), (0.54, 0.22), (0.38, 0.3), (0.58, 0.42), (0.58, 0.60), (0.36, 0.68), (0.46, 0.80), (0.30, 0.94), (0.02, 1)], 20)
    f.lathe("iron", mid - UP * 0.1, mid + UP * 4.3, [(0.62, 0), (0.60, 0.5), (0.48, 1)], 18)
    for k in range(10):
        for s in SIDES:
            f.torus("rope", mid + UP * (0.40 * k + 0.25), (0.45 * s, 0.2, 1), 0.62 - 0.014 * k, 0.10, 26, 7)
    f.lathe("barrel", mid + UP * 4.1, mid + UP * 8.5, [(0.36, 0), (0.32, 0.9), (0.26, 1)], 16)
    f.lathe("plate", mid + UP * 8.4, mid + UP * 8.9, [(0.26, 0), (0.44, 0.3), (0.44, 0.7), (0.1, 1)], 16)
    for a in (0.79 + math.pi / 2, 0.79 - math.pi / 2):
        f.lathe("barrel", mid + UP * 8.6, mid + V((1.35 * math.cos(a), 1.35 * math.sin(a), 9.7)), [(0.14, 0), (0.24, 0.4), (0.18, 0.75), (0.01, 1)], 10)
    f.lathe("barrel", mid + UP * 8.7, mid + UP * 9.35, [(0.28, 0), (0.28, 0.5), (0.02, 1)], 12)
    yard = mid + UP * 5.5
    f.lathe("barrel", yard + V((0, -3.4, 0)), yard + V((0, 3.4, 0)), [(0.14, 0), (0.22, 0.12), (0.24, 0.5), (0.18, 0.9), (0.02, 1)], 12)
    f.lathe("iron", yard + V((0, -3.7, 0)), yard + V((0, -2.9, 0)), [(0.22, 0), (0.32, 0.3), (0.32, 0.7), (0.2, 1)], 12)
    for a, b, sag in stays(fore, aft, yard):
        f.cable("rope", [a.lerp(b, t) - UP * (4 * sag * t * (1 - t)) for t in np.linspace(0, 1, 12)], 0.085, 3, 7)


def stays(fore, aft, yard):
    x, z = TOWER.x, CAB_TOP
    return ((fore + UP * 9.4, V((x + 0.4, -3.9, z + 0.95)), 0.9), (yard + V((0, -3.2, 0)), V((x - 3.2, -3.5, z + 1.35)), 0.3), (aft + UP * 11.8, V((-13.6, 0.4, 30.65)), 0.3), (aft + UP * 10.6, V((-18.0, 2.6, 31.0)), 0.6))


def deck_gear():
    for x, y, z in ((TOWER.x + 0.4, -3.9, CAB_TOP + 0.80), (-13.6, 0.4, 30.45)):
        f.lathe("iron", (x, y, z), (x, y, z + 0.12), [(0.2, 0), (0.2, 0.6), (0.1, 1)], 14)
        f.torus("iron", (x, y, z + 0.22), (1, 0, 0), 0.11, 0.03, 20, 8)
    for s in SIDES:
        for t in (0.0, *(along(x, RIM) for x in (25.6, 23.4, 20.2, 15.9, 11.7, -20.2, -24.0))):
            if t == 0.0 and s < 0:
                continue
            p = hull_point(t, RIM, s)
            n = V((*(p.xy - V((clamp(p.x, -20, 18.5), 0))), 0)).normalized()
            c = p - n * 0.22 + UP * 0.10
            f.lathe("light", c, c + UP * 0.72, [(0.28, 0), (0.20, 0.2), (0.20, 0.45), (0.66, 0.58), (0.76, 0.72), (0.60, 0.9), (0.02, 1)], 24)
        lifebuoy(s)
        for x in (18.5, 21.0):
            for d in (-0.35, 0.35):
                q = V((x + d, s * (breadth(x, DECK) - 1.75), DECK))
                f.lathe("iron", q, q + UP * 0.75, [(0.20, 0), (0.15, 0.1), (0.15, 0.75), (0.21, 0.86), (0.17, 1)], 16)
            f.box("iron", (x, s * (breadth(x, DECK) - 1.75), DECK + 0.03), (1.2, 0.5, 0.06), 0.02, 1)


def lifebuoy(s):
    """a big lifebuoy slung over the side from a davit and a cleat on the rail"""
    x, y = -19.0, s * (breadth(-19.0, RIM) + 1.0)
    inboard = y - s * 2.0
    f.lathe("iron", (x, inboard, DECK), (x, inboard, DECK + 0.4), [(0.42, 0), (0.42, 0.5), (0.26, 1)], 20)
    f.tube("pipe", f.curve([V((x, inboard, DECK + 0.3)), V((x, inboard, 16.8)), V((x, inboard + s * 0.2, 18.0)), V((x, inboard + s * 1.0, 18.5)), V((x, y - s * 0.15, 18.1)), V((x, y, 17.3))], 8), 0.22, 14)
    f.lathe("plate", (x, y, 17.4), (x, y, 16.8), [(0.28, 0), (0.34, 0.3), (0.30, 0.8), (0.1, 1)], 16)
    hub, r = V((x, y, 13.4)), 1.12
    for k in range(8):
        a0 = math.tau * k / 8
        f.tube("redpaint" if k % 2 else "whitepaint", [hub + V((r * math.cos(a), 0, r * math.sin(a))) for a in np.linspace(a0, a0 + math.tau / 8, 7)], 0.34, 16)
    for t in (0.4, 2.0, 3.6, 5.2):
        f.torus("rope", hub + V((r * math.cos(t), 0, r * math.sin(t))), (-math.sin(t), 0, math.cos(t)), 0.36, 0.05, 20, 6)
    f.cable("rope", [V((x, y, 16.9)), V((x, y, 15.6)), V((x, y, hub.z + r + 0.3))], 0.075, 6, 7)
    cleat = V((x + 2.4, s * (breadth(x, RIM) - 0.2), RIM + 0.35))
    f.lathe("plate", cleat - V((0.5, 0, 0)), cleat + V((0.5, 0, 0)), [(0.10, 0), (0.18, 0.2), (0.18, 0.8), (0.10, 1)], 12)
    f.lathe("plate", cleat - UP * 0.3, cleat, [(0.18, 0), (0.14, 1)], 12)
    f.cable("rope", [cleat, V((x + 1.5, y, RIM - 0.2)), V((x + 0.7, y, hub.z + r * 0.85 + 0.25))], 0.075, 6, 7)


def running_gear():
    for s in SIDES:
        hub = V((-26.4, s * 5.2, -4.3))
        f.lathe("bottom", hub + V((9, 0, 0.2)), hub, [(0.4, 0), (0.42, 0.9), (0.5, 1)], 20)
        f.lathe("bronze", hub, hub - V((1.0, 0, 0)), [(0.5, 0), (0.48, 0.5), (0.02, 1)], 22)
        for k in range(4):
            a = math.tau * k / 4 + 0.3
            out, turn = V((0, math.cos(a), math.sin(a))), V((0, -math.sin(a), math.cos(a)))
            rows = [[hub + out * r + turn * (w * u) + V((-0.3 + 0.5 * u * s * (1 - 0.35 * r), 0, 0)) for u in np.linspace(-1, 1, 7)] for r, w in ((0.35, 0.28), (0.8, 0.62), (1.3, 0.78), (1.75, 0.66), (2.05, 0.2))]
            for flip in (False, True):
                sheet("bronze", rows, hub + V((40, 0, 0)), flip=flip)
        with f.wall((0, s * 5.2 + 0.18, 0), (1, 0, 0), UP):
            f.prism("bottom", [(-29.6, -5.6), (-27.9, -5.6), (-27.7, 0.4), (-29.2, 0.4)], 0, 0.36, 0.12, 3)


def bulkhead_lamp(at, out):
    with f.wall(at, UP.cross(V(out)), UP):
        f.lathe("iron", (0, 0, -0.02), (0, 0, 0.09), [(0.21, 0), (0.21, 0.6), (0.18, 1)], 20)
        f.lathe("lamp", (0, 0, 0.07), (0, 0, 0.23), [(0.15, 0), (0.15, 0.4), (0.10, 0.85), (0.01, 1)], 18)
        for turn in (0, 1, 2):
            a = math.pi * turn / 3
            f.tube("iron", [V((0.18 * math.cos(t) * math.cos(a), 0.18 * math.cos(t) * math.sin(a), 0.07 + 0.20 * math.sin(t))) for t in np.linspace(0, math.pi, 13)], 0.012, 6)


def lamps():
    for s in SIDES:
        for x, y, z in ((8.0, 6.5, DECK + 4.4), (-10.2, 5.3, DECK + 2.9), (-14, 5.3, DECK + 2.9)):
            bulkhead_lamp((x, s * y, z), (0, s, 0))
        bulkhead_lamp((HOUSE[0], s * 1.45, DECK + 2.6), (-1, 0, 0))
        f.box("navGreen" if s < 0 else "navRed", (-3.2, s * 5.24, BALCONY - 0.35), (0.55, 0.30, 0.42), 0.08, 2)


def mines():
    """striped mines chocked down on the after deck"""
    for s in SIDES:
        a, way = V((-21.8, s * 6.2, DECK + 0.98)), V((-0.96, -s * 0.28, 0)).normalized()
        rows = [("redpaint", -1.45, 0.02), ("redpaint", -1.44, 0.34), ("redpaint", -1.22, 0.36), ("redpaint", -1.20, 0.52), ("redpaint", -0.95, 0.72), ("whitepaint", -0.45, 0.88), ("whitepaint", -0.44, 0.885), ("redpaint", -0.10, 0.90), ("redpaint", 0.10, 0.90), ("whitepaint", 0.40, 0.85), ("whitepaint", 0.41, 0.85), ("redpaint", 0.78, 0.72), ("redpaint", 1.02, 0.55), ("redpaint", 1.05, 0.02)]
        side = way.cross(UP).normalized()
        sheet(lambda i: rows[i][0], [[a + way * d + (side * math.cos(t) + UP * math.sin(t)) * r for t in np.linspace(0, math.tau, 40, endpoint=False)] for _, d, r in rows], a, closed=True)
        for k in range(6):
            t = math.tau * k / 6
            out = side * math.cos(t) + UP * math.sin(t)
            f.rod("redpaint", a + way * 0.9 + out * 0.60, a + way * 1.62 + out * 0.60, 0.05, 8)
            f.rod("redpaint", a + way * 1.62, a + way * 1.62 + out * 0.6, 0.045, 8)
        f.torus("redpaint", a + way * 1.62, way, 0.62, 0.085, 36, 10)
        f.lathe("iron", a + way * 1.5, a + way * 1.74, [(0.16, 0), (0.16, 0.7), (0.10, 1)], 14)
        for d in (-0.75, 0.55):
            with f.wall(a + way * d - UP * 0.72, side, UP):
                f.box("deck", (0, 0, 0), (1.5, 0.52, 0.22), 0.03, 2)
            f.tube("rope", [a + way * d + (side * math.cos(t) + UP * math.sin(t)) * 0.88 for t in np.linspace(-0.4, math.pi + 0.4, 24)], 0.035, 6)


VIEWS = {
    "anchorage": ((50.0, 21.0, 9.0), (31.0, 9.0, 5.6), 85), "anchorside": ((33.0, 34.0, 7.0), (30.5, 9.6, 5.6), 75),
    "climb": ((12.0, -15.0, 34.0), (0.8, -4.4, 24.0), 30),
    "blade": ((36, 24, 33), (12.5, 6, 22), 26), "gunside": ((16, 46, 28), (4, 14, 19), 26), "drumside": ((3, 50, 19), (3, 12, 19.5), 24),
    "concept": ((93, 93, 78), (-1.5, 0, 14.5), 62), "bow": ((74, 26, 20), (4, 0, 14), 40), "side": ((0, 118, 22), (0, 0, 15), 44), "quarter": ((-72, 48, 34), (-4, 0, 13), 42), "drawn": None, "top": ((26, 24, 46), (3, 1, 20), 36),
    "tower": ((24, 17, 36), (0, 0, 27), 34), "aft": ((-40, 18, 33), (-16, 0, 20), 34), "fore": ((38, 14, 22), (18, 0, 15), 34), "ports": ((20, 32, 11), (14.5, 11, 8.5), 46), "astern": ((-62, 30, 26), (-26, 0, 13), 48), "alone": ((-46, -26, 24), (-24, 0, 13), 40), "flank": ((-8, 40, 18), (-7, 8, 12), 34),
}
PARTS = (hull, after_platform, ground_tackle, spikes, forward_guns, triple_turret, sponsons, tower, bridge_shell, mask, upperworks, side_mortars, exhausts, after_turret, flanks, hatch_guns, banners, masts, deck_gear, running_gear, lamps, mines)


def as_drawn():
    """the ship seen from where the concept drawing stands"""
    turn, up, away, scale, across, down = math.radians(45.4578), math.radians(30.6403), 365.534, 23.4686, 1002.688, 961.062
    back = V((math.cos(up) * math.cos(turn), math.cos(up) * math.sin(turn), math.sin(up)))
    size, wide = (1768, 1392), 1768
    look("dn-drawn", back * away, V((0, 0, 0)), 36 * scale * away / wide, size, 0.5, shift=((wide / 2 - across) / wide, (down - size[1] / 2) / wide))


def picture_it(names):
    assemble("dreadnought", PARTS, COLOURS, {})
    use_gpu(24)
    scene = bpy.context.scene
    scene.view_settings.view_transform = "AgX"
    scene.world = bpy.data.worlds.new("sky")
    scene.world.use_nodes = True
    scene.world.node_tree.nodes["Background"].inputs[0].default_value = (0.55, 0.70, 0.88, 1)
    scene.world.node_tree.nodes["Background"].inputs[1].default_value = 0.8
    sun = bpy.data.objects.new("sun", bpy.data.lights.new("sun", "SUN"))
    sun.data.energy, sun.data.angle, sun.rotation_euler = 4.5, 0.01, (-0.75, 0.45, 0.25)
    scene.collection.objects.link(sun)
    bpy.ops.mesh.primitive_plane_add(size=900)
    bpy.context.object.data.materials.append(material("sea", (0.004, 0.022, 0.034), 0.15))
    for name in names:
        if name == "drawn":
            as_drawn()
            continue
        eye, to, lens = VIEWS[name]
        look(f"dn-{name}", eye, to, lens, (1300, 900), 0.5)


if __name__ == "__main__":
    mode = sys.argv[sys.argv.index("--") + 1]
    if mode == "look":
        picture_it(sys.argv[sys.argv.index("--") + 2:] or list(VIEWS))
    else:
        room.walls = {}
        bake("dreadnought", PARTS, mode, {}, [], COLOURS, {})
