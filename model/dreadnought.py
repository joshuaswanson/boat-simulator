"""Builds the dreadnought of the concept drawing and writes /tmp/lv1/dreadnought-raw.glb and /tmp/lv1/dreadnought_light.npy.
Run: blender -b --factory-startup --python dreadnought.py -- look|draft|final [views]"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from dreadnought_lines import DECK, DRAUGHT, RIM, SKIRT, STEM, STERN, along, breadth, clamp, lerp, shape, spot
from motoryacht_kit import *
from room_bake import assemble, bake, look

COLOURS = {
    "light": ((0.225, 0.225, 0.205), 0.5), "mid": ((0.095, 0.095, 0.095), 0.5), "dark": ((0.030, 0.033, 0.024), 0.55), "plate": ((0.150, 0.150, 0.145), 0.5), "hullLight": ((0.225, 0.225, 0.205), 0.5), "hullMid": ((0.095, 0.095, 0.095), 0.5), "hullDark": ((0.030, 0.033, 0.024), 0.55), "barrel": ((0.36, 0.36, 0.36), 0.35, 1.0), "bore": ((0.004, 0.004, 0.004), 0.8),
    "deck": ((0.22, 0.085, 0.035), 0.7), "iron": ((0.09, 0.09, 0.09), 0.5), "pipe": ((0.24, 0.24, 0.235), 0.4), "visor": ((0.45, 0.02, 0.01), 0.1), "redpaint": ((0.42, 0.03, 0.015), 0.5), "whitepaint": ((0.7, 0.7, 0.67), 0.5),
    "banner": ((0.42, 0.03, 0.02), 0.9), "rope": ((0.30, 0.27, 0.22), 0.9), "chain": ((0.16, 0.16, 0.155), 0.45), "brass": ((0.70, 0.46, 0.16), 0.25, 1.0), "bronze": ((0.42, 0.24, 0.07), 0.3, 1.0), "bottom": ((0.12, 0.022, 0.014), 0.6),
    "lamp": ((1.0, 0.80, 0.52), 0.5), "navRed": ((0.6, 0.02, 0.01), 0.3), "navGreen": ((0.02, 0.45, 0.1), 0.3),
}
SIDES = (1, -1)
UP = V((0, 0, 1))
UPPER, BALCONY = 22.6, 27.2
TOWER, SPONSON, TUB = V((-2.3, 0)), V((1.5, 11.2)), 17.6
HOUSE = (-17.5, -2.0, 6.2)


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
    """a square of bolts in the present frame"""
    for k in range(n):
        for a, b in ((-w + 2 * w * k / n, -h), (w, -h + 2 * h * k / n), (w - 2 * w * k / n, h), (-w, h - 2 * h * k / n)):
            f.lathe(mat, (a, b, z), (a, b, z + r * 0.7), [(r, 0), (r, 0.6), (r * 0.6, 1)], 6)


def hull():
    ts = [0.25 * k / 30 for k in range(30)] + [0.25 + 0.5 * k / 40 for k in range(40)] + [0.75 + 0.25 * k / 30 for k in range(31)]
    bands = [("bottom", [-DRAUGHT * math.sin(math.pi / 2 * (1 - k / 14)) for k in range(14)]), ("hullDark", [-0.6 + 0.9 * k for k in range(5)]), ("hullLight", [3.6 + 0.9 * k for k in range(5)]), ("hullDark", [7.7, 8.4, 9.1, 9.7]), ("hullMid", [SKIRT, 10.8, 11.6, 12.3]), ("hullLight", [12.9, 13.8, 14.8, RIM - 0.25])]
    levels = [(m, z) for m, zs in bands for z in zs if not (m == "bottom" and z > -0.75)]
    for side in SIDES:
        rows = [[hull_point(t, z, side) for t in ts] for _, z in levels]
        sheet(lambda i: levels[i][0], rows, (0, 0, 3))
    flat("bottom", outline(-DRAUGHT + 0.001), -DRAUGHT + 0.001, up=False)
    swept("light", outline(RIM - 0.25), [(0.0, RIM - 0.25), (0.10, RIM - 0.22), (0.16, RIM - 0.10), (0.16, RIM + 0.02), (0.08, RIM + 0.12), (-0.45, RIM + 0.12), (-0.60, RIM + 0.05), (-0.62, RIM - 0.10), (-0.62, DECK - 0.1)], (0, 0, DECK), flip=True)
    swept("plate", outline(SKIRT), [(-0.02, SKIRT - 0.20), (0.10, SKIRT - 0.16), (0.13, SKIRT), (0.10, SKIRT + 0.16), (-0.02, SKIRT + 0.20)], (0, 0, SKIRT))
    swept("plate", outline(12.6), [(-0.02, 12.45), (0.07, 12.48), (0.07, 12.72), (-0.02, 12.75)], (0, 0, 12.6))
    flat("deck", outline(DECK, 0.55), DECK)
    for side in SIDES:
        for t in (0.07, 0.165, 0.27, 0.40, 0.60, 0.72, 0.84, 0.94):
            seam = [hull_point(t, z, side) for z in np.linspace(0.2, SKIRT - 0.2, 16)]
            out = V((*(hull_point(t, 4, side).xy - V((clamp(hull_point(t, 4).x, -14, 14), 0))), 6)).normalized()
            for d in (-0.005, 0.005):
                rivets([hull_point(clamp(t + d), z, side) for z in np.linspace(0.6, SKIRT - 0.6, 15)], out)
            f.tube("mid", seam, 0.028, 5, ends=False)
        for z in (3.6, 7.7):
            rivets([hull_point(t, z + 0.16, side) for t in np.linspace(0.01, 0.99, 84)], V((0, side * 0.75, 0.65)), 0.045)


def ground_tackle():
    """the hawse on each bow with its horned anchor"""
    for side in SIDES:
        with on_hull(0.135, 5.7, side, 0.02):
            f.surround("light", (0, 0, 0), 3.3, 3.3, 1.64, [(-0.12, -0.3), (-0.10, 0.16), (0.0, 0.24), (0.34, 0.24), (0.42, 0.16), (0.42, 0.0)], 10)
            f.lathe("bore", (0, 0, 0.03), (0, 0, 0.05), [(1.62, 0), (1.62, 1)], 40)
            for k in range(14):
                a = math.tau * k / 14
                f.lathe("iron", (1.82 * math.cos(a), 1.82 * math.sin(a), 0.22), (1.82 * math.cos(a), 1.82 * math.sin(a), 0.32), [(0.10, 0), (0.10, 0.6), (0.06, 1)], 8)
            f.lathe("iron", (0, 0.55, 0.25), (0, -1.75, 0.85), [(0.20, 0), (0.30, 0.06), (0.30, 0.16), (0.24, 0.22), (0.30, 0.7), (0.42, 1)], 20)
            f.torus("chain", (0, 0.72, 0.34), (1, 0, 0), 0.36, 0.11, 28, 10, 1.3)
            f.torus("chain", (0, 1.28, 0.10), (0, 0.4, 1), 0.36, 0.11, 28, 10)
            crown = []
            for k in range(29):
                u = -1 + 2 * k / 28
                w = max(1 - abs(u) ** 2.4, 0.02)
                c = V((2.05 * u, -2.05 + 1.15 * u * u, 0.86 - 0.12 * u * u))
                crown.append([c + V((0.0, 0.46 * w * math.cos(a), 0.34 * w * math.sin(a))) for a in np.linspace(0, math.tau, 14, endpoint=False)])
            sheet("barrel", crown, (0, -1.9, 0.8), closed=True)
            for u in (-0.62, 0.0, 0.62):
                p = V((2.05 * u, -2.3 + 1.15 * u * u, 0.95))
                f.lathe("barrel", p, p + V((0.30 * u, -0.55, 0.55)), [(0.26, 0), (0.21, 0.3), (0.09, 0.75), (0.005, 1)], 16)


def spikes():
    """rope-bound rams about the forecastle"""
    for side, t in ((1, 0.0), (1, 0.085), (-1, 0.085), (1, 0.185), (-1, 0.185), (1, 0.262), (-1, 0.262)):
        with on_hull(t, 13.9, side):
            f.lathe("light", (0, 0, -0.1), (0, 0, 0.42), [(0.95, 0), (0.95, 0.3), (0.80, 0.55), (0.55, 0.9), (0.46, 1)], 30)
            f.lathe("barrel", (0, 0, 0.3), (0, 0, 2.95), [(0.42, 0), (0.40, 0.45), (0.46, 0.47), (0.46, 0.52), (0.30, 0.56), (0.34, 0.62), (0.26, 0.70), (0.15, 0.85), (0.006, 1)], 22)
            for k in range(5):
                f.torus("rope", (0, 0, 0.55 + 0.17 * k), (0.10 * (-1) ** k, 0.06, 1), 0.50 - 0.012 * k, 0.095, 30, 8)
            if t in (0.0, 0.085):
                f.cable("rope", [(0.45, -0.1, 0.85), (0.62, -0.9, 1.0), (0.40, -1.75, 1.05), (-0.05, -2.0, 1.05), (-0.45, -1.5, 1.05), (-0.42, -0.5, 1.0), (-0.40, -0.1, 0.9)], 0.085, 6, 8)


def ball_gun(at, way, ball, bore, long, mat="light", sleeve=0.42, back=None):
    """a stubby gun in a ribbed ball mount, `way` being where it points"""
    c, way = V(at), V(way).normalized()
    a, b = c - way * ball * 0.75, c + way * ball
    f.lathe("dark", a, b, [(ball * math.sqrt(max(1 - (-0.75 + 1.75 * k / 16) ** 2, 0.0)) if k < 16 else 0.02, k / 16) for k in range(17)], 48)
    side = way.cross(UP).normalized()
    over = side.cross(way)
    for turn in range(4):
        d = side * math.cos(math.pi * turn / 4) + over * math.sin(math.pi * turn / 4)
        f.tube("iron", [c + (way * math.sin(u) + d * math.cos(u)) * (ball * 1.006) for u in np.linspace(-0.5, math.pi + 0.5, 34)], ball * 0.014, 5)
    f.lathe("iron", c + way * ball * 0.80, c + way * ball * 1.06, [(bore * 1.9, 0), (bore * 1.9, 0.5), (bore * 1.62, 1)], 36)
    f.lathe("barrel", c + way * ball * 0.9, c + way * (ball + long * sleeve), [(bore * 1.55, 0), (bore * 1.55, 0.94), (bore * 1.47, 1)], 40)
    muzzle(c + way * (ball + long * sleeve * 0.97), c + way * (ball + long), bore * 1.38, bore)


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
        y = s * 3.45
        armour([(14.3, DECK), (20.7, DECK), (20.9, 16.6), (20.3, 18.7), (18.7, 20.3), (17.4, 20.7), (14.3, 20.7)], 3.02, y)
        f.box("mid", (17.4, y, DECK + 0.22), (6.6, 6.2, 0.5), 0.08, 2)
        ball_gun((20.1, y, 18.25), (1, 0, 0.13), 2.35, 0.72, 4.0)
        lugs([(17.0, y + d, 20.7) for d in (-1.9, 1.9)] + [(14.9, y + d, 20.7) for d in (-1.9, 1.9)])
        for x in (14.75, 16.2, 17.65):
            f.box("mid", (x, y, 20.71), (0.05, 5.6, 0.03), 0.01, 1)
        with f.wall((17.2, y + s * 3.02, 17.3), (-s, 0, 0), UP):
            f.box("iron", (0, 0, 0.03), (2.5, 1.9, 0.14), 0.05, 2)
            f.box("bore", (0, 0.12, 0.09), (1.8, 0.75, 0.05), 0.02, 1)
            bolts("plate", 1.12, 0.82, 4, 0.09, 0.055)


def triple_turret():
    armour([(7.3, DECK), (13.0, DECK), (13.0, 18.0), (7.3, 18.0)], 6.5, 0, "plate", 0.10, 2)
    for s in SIDES:
        with f.wall((10.4, s * 6.5, 16.3), (-s, 0, 0), UP):
            for u in (0.55, 2.1):
                f.box("mid", (s * -u, 0, 0.02), (1.42, 2.7, 0.10), 0.04, 2)
                f.tube("barrel", [(s * -u - 0.28, 0.2, 0.05), (s * -u - 0.28, 0.2, 0.24), (s * -u + 0.28, 0.2, 0.24), (s * -u + 0.28, 0.2, 0.05)], 0.055, 8)
        with f.wall((8.2, s * 6.5, DECK), (-s, 0, 0), UP):
            door()
    f.lathe("dark", (10.0, 0, 17.7), (10.0, 0, 19.0), [(2.6, 0), (2.7, 0.2), (2.7, 0.8), (2.6, 1)], 72)
    armour([(7.4, 18.6), (13.0, 18.6), (13.7, 19.4), (13.5, 21.2), (11.6, 24.0), (10.6, 24.6), (7.4, 24.6)], 7.6, 0, "light", 0.32, 4)
    for y in (-4.75, 0, 4.75):
        ball_gun((12.7, y, 21.75), (1, 0, 0.16), 2.2, 0.62, 3.9)
        f.box("iron", (10.3, y, 24.58), (0.9, 1.5, 0.26), 0.08, 2)
    for y in (-6.9, -6.5, -6.1, 6.1, 6.5, 6.9):
        f.lathe("iron", (8.1, y, 24.55), (8.1, y, 24.67), [(0.12, 0), (0.12, 0.6), (0.07, 1)], 10)
    for s in SIDES:
        with f.turned((9.9, s * 7.45, 21.7), "X", -8 * s):
            f.box("light", (0, s * 1.3, 0), (2.3, 2.8, 0.55), 0.24, 4)
            f.box("mid", (0, s * 1.1, 0), (2.34, 0.06, 0.59), 0.02, 1)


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
        c = V((SPONSON.x, s * SPONSON.y, 0))
        at = lambda r, z, a: c + V((r * math.cos(a), r * math.sin(a), z))
        bands = [("light", 2.6, 2.4), ("light", 4.4, 4.0), ("light", 6.4, 5.0), ("light", 7.4, 5.35), ("mid", 7.42, 5.36), ("mid", 9.2, 5.8), ("mid", 10.6, 6.0), ("plate", 10.62, 6.16), ("plate", 11.0, 6.26), ("plate", 12.0, 6.26), ("light", 12.02, 6.38), ("light", 12.25, 6.42), ("light", 12.42, 6.34), ("light", 12.46, 6.0), ("mid", 12.44, 5.5), ("mid", 12.40, 5.3)]
        stack(lambda r: [p.xy for p in (at(r, 0, a) for a in np.linspace(0, math.tau, 72, endpoint=False))], bands, (*c.xy, 9))
        for k in range(18):
            a = math.tau * k / 18
            with f.wall(at(6.24, 11.5, a), (-math.sin(a), math.cos(a), 0), UP):
                f.box("deck", (0, 0, 0.02), (0.95, 0.42, 0.06), 0.02, 1)
                f.surround("plate", (0, 0, 0.0), 0.95, 0.42, 0.10, [(0.0, 0.0), (0.0, 0.06), (0.10, 0.06), (0.10, 0.0)], 3)
        for a in (math.radians(s * 52), math.radians(s * 76)):
            with f.wall(at(5.34, 7.9, a), (-math.sin(a), math.cos(a), 0), UP):
                f.lathe("light", (0, 0, -0.35), (0, 0, 0.38), [(0.82, 0), (0.82, 0.7), (0.74, 1)], 34)
                f.torus("barrel", (0, 0, 0.38), (0, 0, 1), 0.62, 0.13, 36, 12)
                f.lathe("bore", (0, 0, 0.36), (0, 0, 0.40), [(0.56, 0), (0.56, 1)], 30)
        stack(lambda r: [p.xy for p in (at(r, 0, a) for a in np.linspace(0, math.tau, 72, endpoint=False))],
              [("mid", 12.35, 5.1), ("light", 13.0, 5.2), ("light", 13.7, 5.42), ("light", 14.8, 5.45), ("light", 15.8, 5.25), ("light", 16.7, 4.85), ("light", 17.3, 4.55), ("light", TUB + 0.10, 4.50), ("light", TUB + 0.16, 4.40), ("light", TUB + 0.10, 4.28), ("light", TUB - 0.02, 4.26)], (*c.xy, 15))
        f.add("deck", [at(4.30, TUB, a) for a in np.linspace(0, math.tau, 72, endpoint=False)], [list(range(72))])
        gate = math.radians(-22 * s)
        piperail([at(4.36, TUB + 0.1, gate + math.radians(9) + (math.tau - math.radians(18)) * k / 48) for k in range(49)], 0.95, 0.085, 2.1)
        ladder(at(5.75, DECK, gate), TUB + 0.1, (math.cos(gate), math.sin(gate), 0), lean=0.85)
        pod = math.radians(s * 82)
        with f.wall(at(4.7, 14.7, pod), (-math.sin(pod), math.cos(pod), 0), UP):
            f.box("light", (-1.5 * s, 0.1, 0.55), (2.5, 2.5, 1.7), 0.6, 4)
            f.box("dark", (0.55 * s, 0.0, 0.75), (4.0, 2.2, 1.7), 0.55, 4)
            for u in (-0.42 * s, 1.55 * s):
                f.lathe("barrel", (u, 0, 1.2), (u, -0.05, 2.7), [(0.80, 0), (0.80, 0.9), (0.72, 1)], 32)
                muzzle((u, -0.05, 2.6), (u, -0.12, 3.9), 0.66, 0.40, "barrel", 32)
        top = [("light", TUB, 2.75), ("light", TUB + 0.25, 2.62), ("light", 19.5, 2.55), ("dark", 19.52, 2.70), ("dark", 20.0, 3.0), ("dark", 21.4, 3.0), ("light", 21.5, 3.35), ("light", 21.72, 3.50), ("light", 22.25, 3.38), ("light", 23.0, 2.75), ("light", 23.55, 2.15), ("light", 23.85, 1.95), ("light", 23.95, 1.75), ("iron", 23.93, 1.35), ("iron", 24.5, 1.35)]
        stack(lambda r: [p.xy for p in (at(r, 0, a) for a in np.linspace(0, math.tau, 64, endpoint=False))], top, (*c.xy, 21))
        f.lathe("light", at(0, 24.4, 0), at(0, 25.05, 0), [(1.95, 0), (2.32, 0.20), (2.35, 0.40), (2.20, 0.62), (1.6, 0.86), (0.7, 0.98), (0.01, 1)], 56)
        lugs([(c.x - 0.6, c.y - 0.4, 24.90), (c.x + 0.7, c.y + 0.35, 24.90)])
        for k in range(8):
            a = math.tau * (k + 0.5) / 8
            f.rod("plate", at(1.8, 23.7, a), at(1.8, 24.5, a), 0.10, 8)
            way = V((math.cos(a), math.sin(a), -0.06))
            hub = at(2.7, 20.75, a)
            f.lathe("dark", hub, hub + way * 0.95, [(1.10, 0), (1.08, 0.35), (0.95, 0.8), (0.88, 1)], 28)
            f.lathe("iron", hub + way * 0.9, hub + way * 1.6, [(0.80, 0), (0.80, 0.9), (0.72, 1)], 28)
            muzzle(hub + way * 1.55, hub + way * 2.7, 0.66, 0.42, "barrel", 28)


def tower():
    """the octagon that carries the bridge"""
    eight = lambda r: ring_of(TOWER, r)
    ref = (*TOWER, 20)
    stack(eight, [("mid", DECK, 5.75), ("mid", 17.4, 5.75), ("plate", 17.42, 5.95), ("plate", 18.0, 5.95), ("mid", 18.02, 5.7), ("mid", 19.6, 5.6), ("light", 19.62, 5.78), ("light", 20.1, 5.78), ("dark", 20.12, 5.2), ("dark", 21.6, 5.1), ("mid", 21.62, 5.1), ("mid", 24.2, 5.0), ("dark", 24.22, 5.0), ("dark", 26.3, 4.95), ("light", 26.32, 5.5), ("light", 26.6, 6.15), ("light", BALCONY - 0.02, 6.2), ("light", BALCONY, 6.1)], ref)
    f.add("deck", [V((*p, BALCONY)) for p in eight(6.12)], [list(range(8))])
    for z, r in ((19.0, 5.82), (20.6, 5.36)):
        ring = [V((*p, z)) for p in eight(r)]
        f.tube("pipe", [a.lerp(b, t) for a, b in zip(ring, ring[1:] + ring[:1]) for t in (0.06, 0.94)], 0.16, 10, closed=True)
    for k in range(8):
        a = math.radians(45 * k)
        way = V((math.cos(a), math.sin(a), 0))
        if k in (0, 4):
            continue
        for u in (-1.3, 1.3):
            with f.wall(V((*TOWER, 25.6)) + way * 4.62, (-way.y, way.x, 0), UP):
                f.box("light", (u, 0.2, 0.22), (0.55, 1.1, 0.6), 0.08, 2)
        if k in (2, 6, 3, 5):
            with f.wall(V((*TOWER, 23.7)) + way * 4.62, (-way.y, way.x, 0), UP):
                f.lathe("light", (0, 0, 0), (0, 0, 0.18), [(0.72, 0), (0.72, 0.6), (0.60, 1)], 32)
                f.lathe("visor", (0, 0, 0.10), (0, 0, 0.26), [(0.50, 0), (0.46, 0.5), (0.2, 0.92), (0.01, 1)], 28)
    ring = eight(5.92)
    corner = lambda k: V((*ring[k % 8], BALCONY))
    behind = corner(3).lerp(corner(4), 0.5)
    gap = (corner(4) - corner(3)).normalized() * 0.42
    piperail([behind + gap, *(corner(k) for k in range(4, 12)), behind - gap], 1.05, 0.10, 2.0)
    ladder((-9.05, 0, UPPER), BALCONY, (-1, 0, 0))
    f.box("light", (-8.25, 0, BALCONY - 0.12), (1.05, 1.0, 0.22), 0.05, 2)
    for s in SIDES:
        piperail([V((-7.85, s * 0.42, BALCONY)), V((-8.72, s * 0.42, BALCONY))], 1.05, 0.05, 0.85)


CAB, SILL, HEAD, CAB_TOP = 4.35, 28.45, 29.9, 30.6


def bridge_shell():
    """the outside of the bridge: a red visor under an armoured helm"""
    eight = lambda r: ring_of(TOWER, r)
    ref = (*TOWER, 29)
    stack(eight, [("plate", BALCONY, CAB), ("plate", 27.5, CAB), ("light", 27.52, CAB + 0.08), ("light", SILL - 0.05, CAB + 0.08), ("light", SILL, CAB - 0.02)], ref)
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
    """flat faceted armour over the bridge, with strakes and fins swept back from it"""
    x, z = TOWER.x, CAB_TOP
    port = lambda pts: [V(p) for p in pts] + [V((p[0], -p[1], p[2])) for p in reversed(pts)]
    wedge("light", port([(x + 4.95, 1.9, z), (x + 4.3, 2.75, z), (x + 1.9, 4.75, z), (x - 2.6, 4.75, z), (x - 4.6, 3.0, z)])[::-1],
          port([(x + 4.75, 1.7, z + 0.42), (x + 4.05, 2.55, z + 0.45), (x + 1.6, 4.30, z + 0.60), (x - 2.6, 4.25, z + 1.0), (x - 4.6, 2.7, z + 1.1)])[::-1])
    wedge("light", port([(x + 4.60, 1.55, z + 0.35), (x + 1.2, 2.7, z + 0.45), (x - 3.4, 2.5, z + 0.7), (x - 4.9, 1.6, z + 0.8)])[::-1],
          port([(x + 4.15, 1.30, z + 0.72), (x + 1.6, 1.85, z + 2.05), (x - 2.0, 1.75, z + 2.55), (x - 4.9, 1.2, z + 1.9)])[::-1])
    for s in SIDES:
        fin = lambda low, high: wedge("light", [V((x + a, s * b, z + c)) for a, b, c in low], [V((x + a, s * b, z + c)) for a, b, c in high])
        fin([(3.7, 2.4, 0.30), (0.6, 4.25, 0.45), (-5.6, 5.7, 1.75), (-1.8, 2.3, 0.6)], [(3.3, 2.2, 0.68), (0.4, 3.85, 1.25), (-5.75, 5.6, 1.95), (-1.8, 2.1, 1.75)])
        fin([(1.7, 4.3, 0.05), (-2.6, 4.3, 0.05), (-4.6, 7.7, 0.30)], [(1.3, 4.1, 0.50), (-2.6, 4.1, 0.62), (-4.62, 7.6, 0.42)])
        fin([(-0.4, 1.9, 1.9), (-3.6, 1.8, 1.9), (-6.3, 3.4, 4.1)], [(-0.7, 1.55, 1.95), (-3.6, 1.45, 1.95), (-6.35, 3.25, 4.15)])
    f.lathe("light", (x - 1.0, 0, z + 2.3), (x - 1.0, 0, z + 2.75), [(0.62, 0), (0.62, 0.7), (0.5, 1)], 28)


def mask():
    """the scowling face of armour before the tower"""
    armour([(3.55, 19.0), (7.0, 19.0), (7.0, 23.4), (4.75, 27.75), (4.2, 28.1), (3.55, 28.1)], 2.75, 0, "mid", 0.12, 3)
    slope = V((4.75 - 7.0, 0, 27.75 - 23.4)).normalized()
    with f.wall((5.90, 0, 25.60), (0, 1, 0), slope):
        for s in SIDES:
            f.prism("bore", [(s * 0.50, 0.42), (s * 1.95, 1.05), (s * 1.95, 0.42), (s * 0.80, -0.06)][::s], -0.02, 0.05, 0.01, 1)
            f.prism("light", [(s * 0.72, 0.26), (s * 1.80, 0.86), (s * 1.80, 0.52), (s * 0.95, 0.08)][::s], 0.02, 0.10, 0.02, 1)
            f.prism("light", [(s * 0.30, 0.78), (s * 2.55, 1.86), (s * 2.55, 1.22), (s * 0.42, 0.36)][::s], -0.02, 0.24, 0.06, 2)
            f.prism("light", [(s * 1.30, -2.15), (s * 2.60, -2.15), (s * 2.60, 0.05), (s * 2.05, -0.25)][::s], -0.02, 0.22, 0.06, 2)
        for u in (-0.72, -0.24, 0.24, 0.72):
            f.box("bore", (u, -1.45, 0.0), (0.24, 1.3, 0.08), 0.10, 2)
    for s in SIDES:
        c = V((4.3, s * 5.0, 25.2))
        f.lathe("dark", c - V((0, 0, 1.35)), c + V((0, 0, 1.15)), [(0.95, 0), (1.5, 0.22), (1.62, 0.5), (1.5, 0.78), (0.95, 1)], 6)
        f.rod("iron", (0.6, s * 3.6, 24.3), (4.0, s * 4.6, 24.6), 0.55, 12)
        way = V((0.93, s * 0.18, 0.34)).normalized()
        f.lathe("iron", c + way * 0.9, c + way * 1.7, [(1.0, 0), (1.0, 0.6), (0.86, 1)], 30)
        f.lathe("barrel", c + way * 1.6, c + way * 2.7, [(0.74, 0), (0.74, 0.9), (0.68, 1)], 30)
        muzzle(c + way * 2.6, c + way * 4.0, 0.62, 0.38, "barrel", 30)


def upperworks():
    """the long house abaft the tower with its own deck and mortars"""
    x0, x1, half = HOUSE
    path = rounded([(x1, half, 0.3), (x0, half, 0.9), (x0, -half, 0.9), (x1, -half, 0.3)], 6)
    stack(lambda o: [p + m * o for p, m in zip(path, outward(path))], [("mid", DECK, 0.0), ("mid", 18.4, 0.0), ("plate", 18.42, 0.10), ("plate", 18.9, 0.10), ("light", 18.92, 0.0), ("light", 21.4, 0.0), ("light", 21.42, 0.16), ("light", 22.3, 0.30), ("light", UPPER + 0.06, 0.30), ("light", UPPER + 0.08, 0.0)], (-10, 0, 19))
    flat("deck", [p + m * 0.05 for p, m in zip(path, outward(path))], UPPER)
    edge = [V((p.x, p.y, UPPER + 0.06)) for p in (q + m * 0.14 for q, m in zip(path, outward(path)))]
    port = [p for p in edge if p.y > 0.9 and p.x < -6.6]
    for s in SIDES:
        side = sorted(({(round(p.x, 3), round(p.y, 3)): p for p in port}.values()), key=lambda p: (-p.x if p.y > half else 100 - p.y, 0))
        run = [V((p.x, s * p.y, p.z)) for p in [V((-6.6, half + 0.14, UPPER + 0.06))] + [q for q in side if q.x < -6.7]]
        cut = 5.35
        near = [p for p in run if abs(p.y) > cut or p.x > x0 + 1]
        near.append(V((x0 - 0.14, s * cut, UPPER + 0.06)))
        piperail(near, 1.05, 0.10, 2.2)
        piperail([V((x0 - 0.14, s * 4.55, UPPER + 0.06)), V((x0 - 0.14, s * 4.05, UPPER + 0.06))], 1.05, 0.08, 1)
        ladder((x0 - 0.42, s * 4.95, DECK), UPPER, (-1, 0, 0), caged=True)
        with f.wall((x0 - 0.0, s * 1.45, DECK), (0, -1, 0), UP):
            door()
        for z in (19.7, 20.6):
            f.tube("pipe", f.curve([V((-4.0, s * (half + 0.30), z)), V((-8, s * (half + 0.30), z)), V((-13, s * (half + 0.30), z)), V((-16.6, s * (half + 0.26), z)), V((x0 - 0.12, s * (half - 0.5), z)), V((x0 - 0.30, s * (half - 1.9), z - 0.05))], 7), 0.23, 14)
            for x in np.arange(-5.5, -16, -2.6):
                f.lathe("plate", (x - 0.12, s * (half + 0.30), z), (x + 0.12, s * (half + 0.30), z), [(0.24, 0), (0.31, 0.15), (0.31, 0.85), (0.24, 1)], 16)
        f.lathe("light", (-6.9, s * 5.5, UPPER + 0.86), (-11.6, s * 5.5, UPPER + 0.86), [(0.46, 0), (0.60, 0.02), (0.62, 0.05), (0.62, 0.34), (0.69, 0.35), (0.69, 0.42), (0.62, 0.43), (0.62, 0.70), (0.69, 0.71), (0.69, 0.78), (0.62, 0.79), (0.62, 0.95), (0.60, 0.98), (0.46, 1)], 40)
        for x in (-7.8, -10.6):
            f.box("iron", (x, s * 5.5, UPPER + 0.2), (0.35, 1.1, 0.42), 0.05, 2)
        hang = [V((-6.9, s * 6.62, UPPER + 1.0)), V((-8.6, s * 6.70, UPPER - 0.55)), V((-10.3, s * 6.62, UPPER + 1.0)), V((-12.1, s * 6.70, UPPER - 0.45)), V((-13.9, s * 6.62, UPPER + 1.0))]
        chain([p for a, m, b in ((hang[0], hang[1], hang[2]), (hang[2], hang[3], hang[4])) for p in [a.lerp(b, t) + (m - a.lerp(b, 0.5)) * (4 * t * (1 - t)) for t in np.linspace(0, 1, 15)[:-1]]] + [hang[4]], 0.30)
        for x in (-11.7, -15.0):
            mortar((x, s * 1.95, UPPER), (-0.12, s * 0.42, 0.90), 1.38, 0.74, 6.4)
    armour([(-16.8, UPPER), (-10.4, UPPER), (-10.4, 27.0), (-11.6, 28.3), (-16.0, 28.3), (-16.8, 27.4)], 0.85, 0, "light", 0.18, 3)
    f.lathe("light", (-12.6, 0, 28.2), (-12.6, 0, 28.75), [(0.72, 0), (0.72, 0.6), (0.60, 1)], 30)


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
    """a fat stepped mortar rising out of a dark bed"""
    foot, way = V(foot), V(way).normalized()
    hub = foot + UP * r * 0.72
    f.lathe("dark", foot, foot + UP * r * 0.9, [(r * 1.18, 0), (r * 1.18, 0.55), (r * 1.02, 1)], 40)
    f.lathe("dark", hub - way * r * 0.95, hub + way * r * 1.0, [(r * 0.35, 0), (r * 0.95, 0.24), (r * 1.10, 0.5), (r * 1.10, 0.94), (r * 1.0, 1)], 44)
    f.lathe("plate", hub + way * r * 0.95, hub + way * long * 0.52, [(r * 0.98, 0), (r * 1.0, 0.05), (r * 1.0, 0.94), (r * 0.93, 1)], 44)
    f.lathe("light", hub + way * long * 0.51, hub + way * long * 0.66, [(r * 0.90, 0), (r * 0.93, 0.12), (r * 0.93, 0.8), (r * 0.80, 1)], 44)
    f.lathe("dark", hub + way * long * 0.64, hub + way * long * 0.70, [(r * 0.78, 0), (r * 0.78, 1)], 40)
    muzzle(hub + way * long * 0.66, hub + way * long * 0.92, bore * 1.36, bore, "dark", 40)


def side_mortars():
    for s in SIDES:
        for x in (-12.2, -15.7, -19.2):
            mortar((x, s * 8.62, DECK), (-0.10, s * 0.46, 0.88), 1.26, 0.68, 5.6)


def exhausts():
    """boiler uptakes climbing the after end of the house"""
    for y, top, r, back in ((2.7, 31.0, 0.78, 2.6), (-2.7, 31.0, 0.78, 2.6), (0.0, 27.2, 0.62, 2.3)):
        x = HOUSE[0] - r - 0.35
        spine = f.curve([V((x, y, DECK + 3.3)), V((x, y, 19)), V((x, y, 24)), V((x, y, top - 1.6)), V((x - 0.35, y, top - 0.45)), V((x - 1.3, y, top)), V((x - back, y, top + 0.18))], 10)
        f.tube("pipe", spine, r, 26)
        f.lathe("plate", (x, y, DECK), (x, y, DECK + 3.4), [(r * 1.5, 0), (r * 1.5, 0.7), (r * 1.05, 1)], 34)
        for z in (19.2, 22.0, 24.8):
            if z < top - 2:
                f.lathe("plate", (x, y, z - 0.18), (x, y, z + 0.18), [(r * 1.03, 0), (r * 1.18, 0.15), (r * 1.18, 0.85), (r * 1.03, 1)], 34)
                f.box("iron", (x + r + 0.2, y, z), (0.6, 0.5, 0.2), 0.04, 2)
        end, way = V((x - back, y, top + 0.18)), V((-1, 0, 0.14)).normalized()
        f.lathe("plate", end - way * 0.5, end + way * 0.35, [(r * 1.04, 0), (r * 1.34, 0.15), (r * 1.34, 0.9), (r * 1.2, 1)], 34)
        muzzle(end + way * 0.2, end + way * 1.6, r * 1.12, r * 0.92, "iron", 34)


def after_turret():
    armour([(-26.6, DECK), (-21.4, DECK), (-21.4, 19.7), (-24.3, 20.1), (-25.6, 19.6), (-26.7, 18.0), (-26.9, 16.4)], 3.1, 0)
    f.box("mid", (-24.0, 0, DECK + 0.22), (5.6, 6.4, 0.5), 0.08, 2)
    ball_gun((-26.2, 0, 17.7), (-1, 0, 0.13), 2.05, 0.62, 3.9)
    lugs([(-22.4, y, 19.9) for y in (-2, 2)] + [(-24.4, y, 20.05) for y in (-2, 2)])


def flanks():
    """what bulges from the ship's sides abaft the sponsons: the round locker and the mine tube"""
    for s in SIDES:
        c = V((-7.6, s * 11.3, 0))
        circle = lambda r: [c.xy + V((r * math.cos(a), r * math.sin(a))) for a in np.linspace(0, math.tau, 56, endpoint=False)]
        stack(circle, [("light", 4.2, 1.2), ("dark", 6.6, 2.2), ("dark", 9.0, 2.72), ("mid", 9.02, 2.74), ("mid", 12.2, 2.95), ("light", 12.22, 3.12), ("light", 12.7, 3.18), ("light", 12.9, 3.02), ("light", 12.92, 2.75), ("plate", 14.6, 2.75), ("light", 14.62, 2.95), ("light", 15.3, 2.95), ("light", 15.7, 2.72), ("light", 15.85, 2.3), ("light", 15.9, 0.02)], (*c.xy, 10))
        f.box("light", (c.x, c.y, 16.0), (3.6, 0.62, 0.42), 0.18, 4)
        a, way = V((-17.2, s * 7.0, 7.6)), V((0, s, -0.05)).normalized()
        f.lathe("light", a, a + way * 6.6, [(3.95, 0), (3.95, 0.86), (4.15, 0.87), (4.22, 0.92), (4.15, 0.99), (3.98, 1)], 72)
        tip = a + way * 6.55
        dome = lambda k: (3.95 * math.cos(k), 3.5 * math.sin(k))
        f.lathe("light", tip, tip + way * 3.5, [(dome(k)[0] + 0.004, dome(k)[1] / 3.5) for k in np.linspace(0, math.pi / 2, 22)], 72)
        side = V((1, 0, 0))
        over = side.cross(way)
        on = lambda k, turn, out=0.03: tip + way * ((3.5 + out) * math.sin(k)) + (side * math.cos(turn) + over * math.sin(turn)) * ((3.95 + out) * math.cos(k))
        for turn in (0, math.pi / 2):
            f.tube("mid", [on(k, turn, 0.0) for k in np.linspace(0.02, math.pi - 0.02, 50)], 0.045, 6)
        face = on(1.02, 0.9)
        n = (face - tip).normalized()
        u = n.cross(UP).normalized()
        w = u.cross(n)

        def on_dome(p):
            d = p - tip
            ax, ra = d.dot(way), (d - way * d.dot(way))
            k = math.sqrt((ax / 3.53) ** 2 + (ra.length / 3.98) ** 2)
            return tip + d / k
        for r0, r1, start, sweep in ((0.95, 1.22, 0.3, 2.6), (0.95, 1.22, 3.3, 2.7), (0.38, 0.62, 0.0, 6.28)):
            arc = np.linspace(start, start + sweep, 30)
            sheet("redpaint", [[on_dome(face + (u * math.cos(t) + w * math.sin(t)) * r) for t in arc] for r in np.linspace(r0, r1, 4)], tip)


def hatch_guns():
    """gun ports let into the sloping sides, one open and one shut"""
    for s in SIDES:
        for x, open_ in ((17.0, True), (12.2, False)):
            z = 7.4
            with on_hull(along(x, z) if x < shape(z)[0] - shape(z)[1] else math.acos(clamp((x - shape(z)[0] + shape(z)[1]) / shape(z)[1])) / math.tau, z, s, 0.0):
                f.surround("mid", (0, 0, 0), 2.9, 2.9, 0.42, [(0.0, -0.1), (0.0, 0.24), (0.04, 0.30), (0.34, 0.30), (0.42, 0.22), (0.42, -0.2)], 5)
                bolts("plate", 1.66, 1.66, 6, 0.28, 0.07)
                if open_:
                    f.box("bore", (0, 0, 0.0), (2.95, 2.95, 0.06), 0.01, 1)
                    f.lathe("dark", (0, -0.1, -0.6), (0, -0.1, 0.75), [(1.25, 0), (1.25, 0.45), (0.95, 0.85), (0.5, 1)], 34)
                    f.lathe("barrel", (0, -0.1, 0.5), (0.0, -0.45, 1.9), [(0.62, 0), (0.62, 0.92), (0.55, 1)], 30)
                    muzzle((0, -0.43, 1.8), (0, -0.85, 3.2), 0.50, 0.30, "barrel", 30)
                    with f.turned((0, 1.75, 0.30), "X", 62):
                        f.box("plate", (0, 1.45, 0), (3.1, 2.9, 0.34), 0.14, 2)
                else:
                    f.box("plate", (0, 0, 0.42), (3.1, 3.1, 0.40), 0.16, 2)
                    f.surround("iron", (0, -0.1, 0.62), 1.5, 0.42, 0.20, [(0.0, 0.0), (0.0, 0.10), (0.14, 0.10), (0.14, 0.0)], 5)
                for u in (-0.75, 0.75):
                    f.rod("iron", (u - 0.28, 1.72, 0.45), (u + 0.28, 1.72, 0.45), 0.17, 14)


def banners():
    for s in SIDES:
        rod = [V((x, s * (breadth(x, RIM - 0.4) + 0.62), 15.25)) for x in np.linspace(6.9, 17.6, 12)]
        f.tube("barrel", rod, 0.13, 12)
        for x in (7.4, 12.0, 17.1):
            y = s * (breadth(x, RIM - 0.4) + 0.62)
            f.torus("iron", (x, y, 15.25), (1, 0, 0), 0.20, 0.07, 20, 8)
            f.rod("iron", (x, y, 15.25), (x, s * (breadth(x, RIM - 0.4) - 0.05), 15.25), 0.09, 10)
        for x in (9.7, 14.6):
            wide, tall, n, m = 2.7, 5.0, 14, 22
            y = lambda u, v: s * (breadth(x, RIM - 0.4) + 0.62 + 0.16 * (1 if v < 0.02 else 0) + 0.10 * v * math.sin(7.5 * u + 1.3 * x) * (0.4 + v))
            verts = [V((x + s * wide * (u - 0.5), y(u, v), 15.12 - tall * v)) for v in np.linspace(0, 1, m) for u in np.linspace(0, 1, n)]
            spots = [(u, 1 - v) for v in np.linspace(0, 1, m) for u in np.linspace(0, 1, n)]
            faces = [[i * n + k, i * n + k + 1, (i + 1) * n + k + 1, (i + 1) * n + k] for i in range(m - 1) for k in range(n - 1)]
            f.add("banner", verts, [q[::-1] for q in faces], [[spots[v] for v in q[::-1]] for q in faces])
            for u in (-1.05, 0, 1.05):
                f.torus("redpaint", (x + u, s * (breadth(x, RIM - 0.4) + 0.62), 15.20), (1, 0, 0), 0.17, 0.055, 20, 8, 1.2)


def masts():
    """a tall aerial, two pennant staffs and the stays between them"""
    fore, aft = V((1.9, -4.3, BALCONY)), V((-17.0, 0, 28.0))
    f.lathe("barrel", V((1.9, -4.3, 24.4)), fore + UP * 13.0, [(0.20, 0), (0.20, 0.5), (0.13, 0.95), (0.10, 1)], 14)
    f.rod("iron", (0.6, -3.6, 25.0), (1.9, -4.3, 25.0), 0.12, 8)
    for h in (3.0, 6.0, 9.0, 11.8, 12.6):
        f.lathe("plate", fore + UP * (h - 0.12), fore + UP * (h + 0.12), [(0.17, 0), (0.26, 0.2), (0.26, 0.8), (0.17, 1)], 14)
    f.lathe("barrel", fore + UP * 13.0, fore + UP * 14.2, [(0.16, 0), (0.28, 0.12), (0.28, 0.28), (0.12, 0.45), (0.005, 1)], 14)
    f.lathe("barrel", aft - UP * 0.8, aft + UP * 10.0, [(0.40, 0), (0.36, 0.1), (0.26, 1)], 20)
    f.lathe("plate", aft + UP * 9.9, aft + UP * 11.2, [(0.30, 0), (0.44, 0.1), (0.44, 0.22), (0.28, 0.3), (0.40, 0.42), (0.40, 0.56), (0.26, 0.64), (0.34, 0.76), (0.26, 0.92), (0.02, 1)], 20)
    mid = V((-6.9, 0, 32.4))
    f.lathe("iron", mid - UP * 0.4, mid + UP * 3.6, [(0.55, 0), (0.52, 0.5), (0.40, 1)], 18)
    for k in range(9):
        for s in SIDES:
            f.torus("rope", mid + UP * (0.35 * k + 0.2), (0.45 * s, 0.2, 1), 0.52 - 0.012 * k, 0.07, 26, 6)
    f.lathe("barrel", mid + UP * 3.4, mid + UP * 9.6, [(0.26, 0), (0.22, 0.9), (0.18, 1)], 16)
    f.lathe("plate", mid + UP * 9.5, mid + UP * 9.9, [(0.2, 0), (0.34, 0.3), (0.34, 0.7), (0.1, 1)], 16)
    for a in (0.5, 2.6, 4.7):
        f.lathe("barrel", mid + UP * 9.7, mid + V((1.0 * math.cos(a), 1.0 * math.sin(a), 10.7)), [(0.10, 0), (0.16, 0.35), (0.13, 0.7), (0.01, 1)], 10)
    yard = mid + UP * 6.4
    f.lathe("barrel", yard + V((0, -2.9, 0.25)), yard + V((0, 2.9, -0.25)), [(0.09, 0), (0.17, 0.12), (0.19, 0.5), (0.15, 0.85), (0.02, 1)], 12)
    f.lathe("iron", yard + V((0, -2.95, 0.25)), yard + V((0, -2.45, 0.20)), [(0.18, 0), (0.24, 0.3), (0.24, 0.7), (0.15, 1)], 12)
    for a, b, sag in ((fore + UP * 11.5, V((-3.6, -4.4, 31.65)), 0.9), (yard + V((0, -2.7, 0.2)), V((-8.6, -2.9, UPPER + 0.25)), 0.6), (aft + UP * 8.8, V((-11.9, 0.4, 28.4)), 0.8), (aft + UP * 8.8, V((-19.6, 2.7, 31.1)), 0.5), (aft + UP * 8.8, V((-19.6, -2.7, 31.1)), 0.5), (mid + UP * 9.3, aft + UP * 9.4, 0.5)):
        f.tube("rope", [a.lerp(b, t) - UP * (4 * sag * t * (1 - t)) for t in np.linspace(0, 1, 18)], 0.055, 7)


def deck_gear():
    for x, y, z in ((-3.6, -4.4, 31.55), (-8.6, -2.9, UPPER), (-11.9, 0.4, 28.25)):
        f.lathe("iron", (x, y, z), (x, y, z + 0.12), [(0.2, 0), (0.2, 0.6), (0.1, 1)], 14)
        f.torus("iron", (x, y, z + 0.22), (1, 0, 0), 0.11, 0.03, 20, 8)
    for s in SIDES:
        for t in (0.02, 0.065, 0.115, 0.165, 0.215, 0.265, 0.315, 0.79, 0.86, 0.94):
            p = hull_point(t, RIM, s)
            n = V((*(p.xy - V((clamp(p.x, -23, 16.5), 0))), 0)).normalized()
            c = p - n * 0.22 + UP * 0.10
            f.lathe("light", c, c + UP * 0.55, [(0.20, 0), (0.15, 0.2), (0.15, 0.45), (0.44, 0.58), (0.50, 0.72), (0.40, 0.9), (0.02, 1)], 22)
        c = V((-22.6, s * 11.0, RIM))
        f.tube("iron", f.curve([c + V((0, -s * 0.4, -0.2)), c + V((0, -s * 0.35, 0.9)), c + V((0, s * 0.25, 1.35)), c + V((0, s * 1.0, 1.15))], 6), 0.12, 10)
        f.cable("rope", [c + V((0, s * 1.0, 1.1)), c + V((0.02, s * 1.0, 0.2)), c + V((0, s * 1.0, -0.62))], 0.05, 6, 7)
        hub = c + V((0, s * 1.0, -1.45))
        for k in range(8):
            a0 = math.tau * k / 8
            path = [hub + V((0.80 * math.cos(a), 0, 0.80 * math.sin(a))) for a in np.linspace(a0, a0 + math.tau / 8, 7)]
            f.tube("redpaint" if k % 2 else "whitepaint", path, 0.23, 16)
        f.torus("rope", hub, (0, 1, 0), 1.05, 0.03, 40, 6)
        for x in (18.5, 21.0):
            for d in (-0.35, 0.35):
                q = V((x + d, s * (breadth(x, DECK) - 1.75), DECK))
                f.lathe("iron", q, q + UP * 0.75, [(0.20, 0), (0.15, 0.1), (0.15, 0.75), (0.21, 0.86), (0.17, 1)], 16)
            f.box("iron", (x, s * (breadth(x, DECK) - 1.75), DECK + 0.03), (1.2, 0.5, 0.06), 0.02, 1)
    back = V((-29.6, 0, RIM + 0.12))
    piperail([V((*p, RIM + 0.12)) for p in outline(RIM, 0.3) if p.x < -22.9 and p.y > 0][:] + [V((*p, RIM + 0.12)) for p in outline(RIM, 0.3) if p.x < -22.9 and p.y <= 0], 0.8, 0.085, 2.0, mid=False)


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
        for x, y, z in ((8.2, 6.5, DECK + 2.6), (-8.4, 6.2, DECK + 2.9), (-14, 6.2, DECK + 2.9)):
            bulkhead_lamp((x, s * y, z), (0, s, 0))
        bulkhead_lamp((HOUSE[0], s * 1.45, DECK + 2.6), (-1, 0, 0))
        f.box("navGreen" if s < 0 else "navRed", (-1.2, s * 5.95, BALCONY - 0.35), (0.55, 0.30, 0.42), 0.08, 2)


def mines():
    """striped mines chocked down on the after deck"""
    for s in SIDES:
        a, way = V((-23.4, s * 8.35, DECK + 0.98)), V((-0.96, -s * 0.28, 0)).normalized()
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
    "concept": ((93, 93, 78), (-1.5, 0, 14.5), 62), "bow": ((74, 26, 20), (4, 0, 14), 40), "side": ((0, 118, 22), (0, 0, 15), 44), "quarter": ((-72, 48, 34), (-4, 0, 13), 42), "top": ((26, 24, 46), (3, 1, 20), 36),
    "tower": ((24, 17, 36), (0, 0, 27), 34), "aft": ((-40, 18, 33), (-16, 0, 20), 34), "fore": ((38, 14, 22), (18, 0, 15), 34), "flank": ((-8, 40, 18), (-7, 8, 12), 34),
}
PARTS = (hull, ground_tackle, spikes, forward_guns, triple_turret, sponsons, tower, bridge_shell, mask, upperworks, side_mortars, exhausts, after_turret, flanks, hatch_guns, banners, masts, deck_gear, running_gear, lamps, mines)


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
        eye, to, lens = VIEWS[name]
        look(f"dn-{name}", eye, to, lens, (1300, 900), 0.5)


if __name__ == "__main__":
    mode = sys.argv[sys.argv.index("--") + 1]
    if mode == "look":
        picture_it(sys.argv[sys.argv.index("--") + 2:] or list(VIEWS))
    else:
        room.walls = {}
        bake("dreadnought", PARTS, mode, {}, [], COLOURS, {})
