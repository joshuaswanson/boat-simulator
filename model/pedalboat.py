"""Builds the two-seat swan pedal boat and writes /tmp/lv1/pedalboat-raw.glb and /tmp/lv1/pedalboat_light.npy.
Run: blender -b --factory-startup --python pedalboat.py -- look|draft|final [views]"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from motoryacht_kit import *
from pedalboat_lines import AXLE, CRANK, REACH, RUB, SHELF, SLOT, STEM, STERN, TAIL, THROW, WELL, breadth, clamp, deck_height, ease, keel, lerp, rub, sheer, wide
from room_bake import assemble, bake, look

CHERRY, WHITE, ORANGE = (0.52, 0.018, 0.014), (0.80, 0.80, 0.78), (0.85, 0.27, 0.02)
COLOURS = {
    "white": (WHITE, 0.22), "plume": (WHITE, 0.3), "beak": (ORANGE, 0.25), "face": ((0.012, 0.012, 0.013), 0.25), "eye": ((0.006, 0.006, 0.007), 0.04), "cherry": (CHERRY, 0.2), "seat": (CHERRY, 0.3), "rubber": ((0.02, 0.02, 0.02), 0.75), "mat": ((0.035, 0.035, 0.037), 0.9), "chrome": ((0.78, 0.78, 0.78), 0.12, 1.0), "steel": ((0.55, 0.55, 0.54), 0.3, 1.0),
    "letters": (CHERRY, 0.35), "drain": ((0.01, 0.01, 0.01), 0.9),
    "wheelpaint": (CHERRY, 0.3), "wheelsteel": ((0.55, 0.55, 0.54), 0.3, 1.0), "cranksteel": ((0.6, 0.6, 0.6), 0.25, 1.0), "treadablock": ((0.02, 0.02, 0.02), 0.7), "treadbblock": ((0.02, 0.02, 0.02), 0.7),
    "stickchrome": ((0.78, 0.78, 0.78), 0.12, 1.0), "stickball": (CHERRY, 0.15), "rudderport": (CHERRY, 0.25), "rudderstar": (CHERRY, 0.25), "tiebar": ((0.55, 0.55, 0.54), 0.3, 1.0),
}
SIDES = (1, -1)
UP, FORE, PORT = V((0, 0, 1)), V((1, 0, 0)), V((0, 1, 0))
HUB = V((AXLE[0], 0, AXLE[1]))
ROUNDS = 1.05
STATIONS = [*np.linspace(STERN, ROUNDS, 44)] + [0.35 + (STEM - 0.35) * (1 - (k * wide(ROUNDS) / wide(0)) ** (1 / 0.62)) ** (1 / 2.7) for k in np.linspace(1, 0, 30)[1:]]


def underside(x):
    """half the section below the rub rail, from the tunnel's crown out round one float"""
    full, low, crown = wide(x), keel(x), max(-0.02, keel(x) + 0.004)
    points = [(0, crown), (0.20, crown), (0.45, crown), (0.555, crown - 0.004), (0.585, lerp(crown, low, 0.35)), (0.625, lerp(crown, low, 0.86)), (0.68, low), (0.74, low - 0.004), (0.79, low)]
    outside = [(breadth(x, lerp(low, rub(x), t)) / max(full, 1e-4), lerp(low, rub(x), t)) for t in (0.04, 0.12, 0.25, 0.4, 0.6, 0.8, 1.0)]
    return [V((x, s * full, z)) for s, z in points + outside]


def flip(p, s):
    return V((p.x, p.y * s, p.z))


def hull():
    inside = (0, 0, 0.2)
    for s in SIDES:
        rows = list(zip(*[[flip(p, s) for p in underside(x)] for x in STATIONS]))
        sheet("white", rows, inside)
        sheet("white", [[V((x, s * breadth(x, lerp(rub(x), sheer(x), t)), lerp(rub(x), sheer(x), t))) for x in STATIONS] for t in np.linspace(0, 1, 7)], inside)
    transom = [flip(p, 1) for p in underside(STERN) if p.y <= SLOT + 0.03]
    sheet("white", [[flip(p, k) for p in transom[::-1]] + [flip(p, -k) for p in transom] if k > 0 else [V((STERN, y, sheer(STERN) + 0.012)) for y in [p.y for p in transom[::-1]] + [-p.y for p in transom]] for k in (1, 0)], (0, 0, 0.1))


def moulding():
    across = np.linspace(-1, 1, 124)
    along = np.concatenate([np.linspace(STERN - 0.035, STEM - 0.05, 172), STEM - 0.05 * np.linspace(1, 0.004, 14)[1:] ** 2])
    edge = lambda x: breadth(x, sheer(x))
    sheet("white", [[V((x, edge(x) * k, deck_height(x, edge(x) * k))) for x in along] for k in across], (0, 0, -4))
    for s in SIDES:
        rim = [V((x, s * (edge(STERN) - 0.004), z)) for x, z in ((-1.44, 0.325), (-1.38, 0.349), (-1.2, 0.352), (-1.0, 0.352))]
        f.tube("white", rim + [V((x, s * (edge(x) - 0.004), sheer(x) + 0.002)) for x in STATIONS], 0.016, 10)


def tails():
    """the hull runs on past the transom as two floats with the paddle wheel between them"""
    run = [STERN, -1.0, -1.15, -1.3, -1.38] + [-1.38 - (abs(TAIL) - 1.38) * math.sin(t) for t in np.linspace(0, math.pi / 2, 14)[1:]]
    for s in SIDES:
        rings = []
        for x in run:
            pinch = 1 - 0.62 * (1 - math.sqrt(max(1 - clamp((-1.38 - x) / 0.24) ** 2, 0)))
            outer = [(breadth(STERN, z), z) for z in (-0.19, -0.12, -0.04, 0.05, RUB, 0.22, 0.29, 0.335)]
            ring = [(0.517, -0.20), (0.562, -0.204), (0.600, -0.20)] + outer + [(0.71, 0.354), (0.66, 0.359), (0.50, 0.359), (0.445, 0.355), (SLOT, 0.34), (SLOT, 0.24), (SLOT, 0.10), (0.422, -0.024), (0.445, -0.085), (0.475, -0.175)]
            rings.append([V((x, s * (0.59 + (y - 0.59) * pinch), 0.09 + (z - 0.09) * pinch)) for y, z in ring])
        n = len(rings[0])
        for k in range(n):
            pair = [[ring[k] for ring in rings], [ring[(k + 1) % n] for ring in rings]]
            sheet("white", pair, (-1.2, s * 0.59, 0.09))
        face = list(range(n))
        normal = sum(((rings[-1][k] - rings[-1][0]).cross(rings[-1][k + 1] - rings[-1][0]) for k in range(1, n - 1)), V((0, 0, 0)))
        f.add("white", rings[-1], [face if normal.x < 0 else face[::-1]])


def rub_rail():
    path = []
    for s in SIDES:
        side = [V((x, s * (breadth(x, rub(x)) + 0.006), rub(x))) for x in STATIONS[:-1]]
        side = [V((x, s * (breadth(STERN, RUB) + 0.006), RUB)) for x in (-1.40, -1.3, -1.2, -1.05)] + side
        path += side if s > 0 else [V((STEM + 0.010, 0, rub(STEM)))] + side[::-1]
    f.tube("cherry", path, 0.019, 10)
    f.lathe("chrome", (STEM - 0.004, 0, 0.33), (STEM + 0.014, 0, 0.33), [(0.028, 0), (0.028, 0.6), (0.020, 1)], 20)
    f.torus("chrome", (STEM + 0.030, 0, 0.33), PORT, 0.022, 0.0055, 28, 10)


def fender():
    """the mudguard over the paddle wheel, carried by both floats"""
    x0, z0 = AXLE
    radius, begins, ends = REACH + 0.065, math.radians(176), math.radians(28)
    angles = np.linspace(begins, ends, 40)
    skin = [(-0.462, -0.10), (-0.462, -0.03), (-0.452, -0.008), (-0.43, 0.0), (-0.40, 0.004), (-0.2, 0.010), (0, 0.012), (0.2, 0.010), (0.40, 0.004), (0.43, 0.0), (0.452, -0.008), (0.462, -0.03), (0.462, -0.10)]
    at = lambda a, y, r: V((x0 + r * math.cos(a), y, z0 + r * math.sin(a)))
    ring = lambda a: [at(a, y, radius + d) for y, d in skin] + [at(a, y * 0.965, radius + d - 0.016) for y, d in skin[::-1]]
    rows = [ring(math.pi - a) for a in angles]
    sheet("white", rows, HUB, closed=True)
    for row, way in ((rows[0], 1), (rows[-1], -1)):
        n = len(skin)
        faces = [[k, k + 1, 2 * n - 2 - k, 2 * n - 1 - k] for k in range(n - 1)]
        a, b, c = (row[i] for i in faces[0][:3])
        tangent = rows[1][0] - rows[0][0] if way > 0 else rows[-2][0] - rows[-1][0]
        f.add("white", row, faces if (b - a).cross(c - b).dot(tangent) < 0 else [q[::-1] for q in faces])
    for s in SIDES:
        outline = [(x0 + (radius - 0.02) * math.cos(a), z0 + (radius - 0.02) * math.sin(a)) for a in np.linspace(math.radians(29), math.radians(158), 36)]
        with f.wall((0, s * 0.452, 0), (1, 0, 0), (0, 0, 1)):
            f.prism("white", [(u, v) for u, v in outline] + [(outline[-1][0], 0.345), (outline[0][0], 0.345)], -0.009, 0.009, 0.003, 2)
        for a in (55, 90, 125):
            p = V((x0 + (radius - 0.045) * math.cos(math.radians(a)), s * 0.461, z0 + (radius - 0.045) * math.sin(math.radians(a))))
            f.lathe("chrome", p, p + PORT * s * 0.006, [(0.010, 0), (0.009, 0.6), (0.004, 1)], 12)


def paddle_wheel():
    blades = 8
    f.rod("wheelsteel", HUB - PORT * 0.425, HUB + PORT * 0.425, 0.014, 16)
    for s in SIDES:
        y = PORT * s * 0.30
        f.lathe("wheelsteel", HUB + y - PORT * 0.022, HUB + y + PORT * 0.022, [(0.052, 0), (0.055, 0.1), (0.055, 0.9), (0.052, 1)], 24)
        f.torus("wheelsteel", HUB + y, PORT, REACH - 0.10, 0.0085, 56, 10)
        f.lathe("steel", HUB + PORT * s * 0.405, HUB + PORT * s * 0.432, [(0.045, 0), (0.045, 0.7), (0.036, 1)], 20)
    for k in range(blades):
        a = math.tau * k / blades
        out, round_ = V((math.cos(a), 0, math.sin(a))), V((-math.sin(a), 0, math.cos(a)))
        for s in SIDES:
            f.rod("wheelsteel", HUB + PORT * s * 0.30 + out * 0.05, HUB + PORT * s * 0.30 + out * (REACH - 0.02), 0.0085, 10)
        rows = []
        for r in np.linspace(REACH - 0.17, REACH, 7):
            bow = 0.020 * math.sin(math.pi * (r - REACH + 0.17) / 0.17)
            rows.append([HUB + out * r + round_ * (0.012 + bow) + PORT * y for y in (-0.385, -0.37, 0.37, 0.385)])
        back = [[p + round_ * 0.012 for p in row] for row in rows]
        sheet("wheelpaint", rows + back[::-1], HUB + out * (REACH - 0.085) + round_ * 0.026, closed=False)
        for n in (0, 3):
            ring = [row[n] for row in rows] + [row[n] for row in back[::-1]]
            normal = (ring[1] - ring[0]).cross(ring[-1] - ring[0]).y
            f.add("wheelpaint", ring, [list(range(len(ring))) if (normal > 0) == (n == 3) else list(range(len(ring)))[::-1]])
        a, b, c, d = rows[0][0], rows[0][-1], back[0][-1], back[0][0]
        f.add("wheelpaint", [a, b, c, d], [[0, 1, 2, 3] if (b - a).cross(c - b).dot(out) < 0 else [3, 2, 1, 0]])
        for s in SIDES:
            for r in (REACH - 0.13, REACH - 0.05):
                p = HUB + out * r + PORT * s * 0.30 + round_ * 0.022
                f.lathe("wheelsteel", p, p + round_ * 0.022, [(0.011, 0), (0.011, 0.8), (0.007, 1)], 8)


def cranks():
    c = V((CRANK[0], 0, CRANK[1]))
    for s in SIDES:
        path, corner = [(0.10, 0), (0.205, 0), (0.205, 1), (0.355, 1), (0.355, 0), (0.395, 0), (0.395, -1), (0.545, -1), (0.545, 0), (0.66, 0)], 0.018
        points = [c + PORT * s * y + UP * THROW * k for y, k in path]
        smooth_ = [points[0]]
        for a, b, d in zip(points, points[1:], points[2:]):
            into, away = (a - b).normalized(), (d - b).normalized()
            smooth_ += [b + into * corner * (1 - t) ** 2 + away * corner * t ** 2 for t in np.linspace(0, 1, 6)]
        f.tube("cranksteel", smooth_ + [points[-1]], 0.0095, 12)
        for y, way, name in ((0.28, 1, "treada"), (0.47, -1, "treadb")):
            p = c + PORT * s * y + UP * THROW * way
            f.box(f"{name}block", p + UP * 0.002, (0.095, 0.115, 0.030), 0.010, 4)
            for x in np.linspace(-0.036, 0.036, 5):
                f.box(f"{name}block", p + V((x, 0, 0.0185)), (0.007, 0.100, 0.006), 0.002, 1)
        for y in (0.128, 0.640):
            f.lathe("chrome", c + PORT * s * (y - 0.028), c + PORT * s * (y + 0.028), [(0.030, 0), (0.034, 0.15), (0.034, 0.85), (0.030, 1)], 24)


def shell(centre):
    """a bucket seat pressed from one sheet, its edges curling up round whoever sits in it"""
    profile = f.curve([V((0.215, 0, 0.005)), V((0.205, 0, 0.040)), V((0.13, 0, 0.055)), V((-0.02, 0, 0.032)), V((-0.13, 0, 0.040)), V((-0.205, 0, 0.115)), V((-0.245, 0, 0.26)), V((-0.285, 0, 0.42)), V((-0.312, 0, 0.53)), V((-0.330, 0, 0.565)), V((-0.355, 0, 0.560))], 10)
    n, rings = len(profile), []
    long = np.cumsum([0] + [(b - a).length for a, b in zip(profile, profile[1:])]) / sum((b - a).length for a, b in zip(profile, profile[1:]))
    across = np.linspace(-1, 1, 25)
    for i, (p, t) in enumerate(zip(profile, long)):
        way = (profile[min(i + 1, n - 1)] - profile[max(i - 1, 0)]).normalized()
        normal = PORT.cross(way) * (1 if PORT.cross(way).dot(V((0.5, 0, 0.8))) > 0 else -1)
        half = 0.215 * (1 - 0.16 * ease(0.45, 1, t)) * (1 - 0.50 * (1 - math.sqrt(1 - clamp((t - 0.80) / 0.20) ** 2.4))) * (1 - 0.10 * clamp((0.12 - t) / 0.12) ** 2)
        curl = 0.055 * ease(0.03, 0.22, t) * (1 - ease(0.78, 0.98, t)) + 0.012
        top = [centre + p + PORT * (half * math.sin(k * 1.42) / math.sin(1.42)) + normal * curl * abs(k) ** 2.6 for k in across]
        rings.append(top + [q - normal * 0.013 - PORT * (0.004 * k) for q, k in zip(top[::-1], across[::-1])])
    sheet("seat", rings, centre + V((-0.03, 0, -0.10)), closed=True, flip=False)
    m = len(across)
    for ring, way in ((rings[0], rings[1][0] - rings[0][0]), (rings[-1], rings[-2][0] - rings[-1][0])):
        faces = [[k, k + 1, 2 * m - 2 - k, 2 * m - 1 - k] for k in range(m - 1)]
        a, b, c = (ring[j] for j in faces[m // 2][:3])
        f.add("seat", ring, faces if (b - a).cross(c - b).dot(way) < 0 else [q[::-1] for q in faces])
    for y in (-0.10, 0.10):
        for x in (-0.09, 0.09):
            p = centre + V((x, y, 0.046 if x < 0 else 0.058))
            f.lathe("chrome", p - UP * 0.012, p + UP * 0.004, [(0.012, 0), (0.012, 0.7), (0.006, 1)], 14)


def seats():
    for s in SIDES:
        base = V((-0.36, s * 0.345, SHELF))
        f.box("rubber", base + V((-0.01, 0, 0.055)), (0.30, 0.27, 0.125), 0.022, 4)
        shell(base + V((0, 0, 0.095)))


def steering():
    foot = V((0.0, 0, deck_height(0.0, 0) - 0.004))
    f.lathe("rubber", foot, foot + UP * 0.060, [(0.062, 0), (0.060, 0.12), (0.046, 0.3), (0.048, 0.42), (0.034, 0.58), (0.036, 0.70), (0.022, 0.88), (0.014, 1)], 28)
    grip = foot + V((-0.075, 0, 0.36))
    f.tube("stickchrome", f.curve([foot + UP * 0.03, foot + V((-0.004, 0, 0.13)), foot + V((-0.045, 0, 0.26)), grip], 8), 0.0105, 14)
    f.lathe("stickball", grip - V((-0.012, 0, 0.034)), grip + V((-0.016, 0, 0.044)), [(0.010, 0), (0.021, 0.10), (0.030, 0.28), (0.034, 0.5), (0.030, 0.74), (0.019, 0.92), (0.002, 1)], 28)


def rudders():
    for s, name in ((1, "rudderport"), (-1, "rudderstar")):
        stock = V((TAIL - 0.045, s * 0.59, 0))
        for z in (0.03, 0.17):
            f.box("chrome", stock + V((0.028, 0, z)), (0.050, 0.030, 0.022), 0.005, 2)
        f.rod(name, stock + UP * -0.20, stock + UP * 0.285, 0.0125, 14)
        with f.wall(stock, FORE, UP):
            blade = [V((p.x, p.y)) for p in rounded([(0.012, -0.29, 0.02), (0.012, -0.03, 0.01), (-0.17, -0.02, 0.05), (-0.20, -0.29, 0.07)], 6)]
            f.prism(name, [(p.x, p.y) for p in blade], -0.0085, 0.0085, 0.005, 3)
        f.box(name, stock + V((-0.055, 0, 0.272)), (0.14, 0.026, 0.013), 0.004, 2)
        f.lathe("tiebar", stock + V((-0.11, 0, 0.268)), stock + V((-0.11, 0, 0.302)), [(0.011, 0), (0.011, 0.8), (0.007, 1)], 12)
    f.rod("tiebar", V((TAIL - 0.155, -0.60, 0.290)), V((TAIL - 0.155, 0.60, 0.290)), 0.0075, 12)


def fittings():
    for s in SIDES:
        middle = (WELL["inner"] + WELL["outer"]) / 2
        f.box("mat", (0.44, s * middle, WELL["sole"] + 0.004), (0.50, 0.38, 0.010), 0.004, 2)
        for y in np.linspace(-0.165, 0.165, 12):
            f.box("mat", (0.44, s * middle + y, WELL["sole"] + 0.0105), (0.47, 0.012, 0.006), 0.002, 1)
        p = V((0.155, s * middle, WELL["sole"]))
        f.lathe("chrome", p, p + UP * 0.005, [(0.022, 0), (0.022, 0.6), (0.018, 1)], 20)
        f.lathe("drain", p + UP * 0.004, p + UP * 0.0056, [(0.013, 0), (0.013, 1)], 16)


def numbers():
    for s in SIDES:
        start = len(f.parts["letters"][0]) if "letters" in f.parts else 0
        with f.wall((-0.60, s, 0.232), (-s, 0, 0), UP):
            lettering("7", 0.155, 0.001, "letters", "Arial Rounded Bold.ttf", painted=True)
        marks = f.parts["letters"][0]
        marks[start:] = [V((p.x, s * (breadth(p.x, p.z) + 0.003), p.z)) for p in marks[start:]]


def loft(mat, path, girths, over=None, sides=24):
    """an oval limb along a path, each girth given as (half breadth, half depth)"""
    path, rings = [V(p) for p in path], []
    for i, (p, (wide_, deep)) in enumerate(zip(path, girths)):
        way = (path[min(i + 1, len(path) - 1)] - path[max(i - 1, 0)]).normalized()
        u = (over or PORT).normalized()
        u = (u - way * u.dot(way)).normalized()
        v = way.cross(u)
        rings.append([p + u * math.cos(a) * wide_ + v * math.sin(a) * deep for a in np.linspace(0, math.tau, sides, endpoint=False)])
    faces = [[k * sides + i, k * sides + (i + 1) % sides, (k + 1) * sides + (i + 1) % sides, (k + 1) * sides + i] for k in range(len(rings) - 1) for i in range(sides)]
    faces += [list(range(sides))[::-1], [(len(rings) - 1) * sides + i for i in range(sides)]]
    f.add(mat, [p for ring in rings for p in ring], faces)


def through(keys, t):
    """reads evenly spaced keys as one smooth line"""
    at = clamp(t) * (len(keys) - 1)
    i = min(int(at), len(keys) - 2)
    a, b, c, d = (V(keys[clamp(k, 0, len(keys) - 1)]) for k in (i - 1, i, i + 1, i + 2))
    t = at - i
    return 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3)


def neck():
    spine = [(1.115, 0.31), (1.12, 0.42), (1.165, 0.55), (1.205, 0.70), (1.19, 0.87), (1.11, 1.03), (1.02, 1.19), (0.985, 1.36), (1.04, 1.51), (1.155, 1.585), (1.265, 1.572), (1.342, 1.544)]
    girth = [(0.225, 0.20), (0.195, 0.175), (0.160, 0.155), (0.138, 0.140), (0.116, 0.120), (0.101, 0.104), (0.090, 0.092), (0.084, 0.086), (0.086, 0.090), (0.098, 0.104), (0.088, 0.087), (0.060, 0.056)]
    ts = np.linspace(0, 1, 90)
    path = [through([(x, 0, z) for x, z in spine], t) for t in ts]
    girths = [tuple(through([(a, b, 0) for a, b in girth], t))[:2] for t in ts]
    loft("white", path, girths, sides=36)
    front, way = V((1.27, 0, 1.575)), V((0.92, 0, -0.40)).normalized()
    shape = lambda keys, long, back=0.0: ([front + way * (back + long * t) for t in np.linspace(0, 1, 30)], [tuple(through([(a, b, 0) for a, b in keys], t))[:2] for t in np.linspace(0, 1, 30)])
    loft("face", *shape([(0.050, 0.046), (0.064, 0.060), (0.057, 0.053), (0.044, 0.038)], 0.075, 0.020), sides=32)
    loft("beak", *shape([(0.045, 0.040), (0.046, 0.038), (0.044, 0.030), (0.045, 0.024), (0.042, 0.018), (0.026, 0.011), (0.004, 0.003)], 0.215, 0.080), sides=32)
    lip = V((-way.z, 0, way.x)).normalized()
    knob = front + way * 0.085 + lip * 0.040
    loft("face", [knob + way * (0.036 * math.cos(a)) for a in np.linspace(math.pi, 0, 14)], [(max(0.027 * math.sin(a), 0.001), max(0.025 * math.sin(a), 0.001)) for a in np.linspace(math.pi, 0, 14)], sides=20)
    tip = front + way * 0.288
    loft("face", [tip + way * (0.016 * math.cos(a)) for a in np.linspace(math.pi, 0, 10)], [(max(0.015 * math.sin(a), 0.001), max(0.0085 * math.sin(a), 0.001)) for a in np.linspace(math.pi, 0, 10)], sides=16)
    for s in SIDES:
        eye = V((1.225, s * 0.083, 1.605))
        f.torus("face", eye + V((0, s * 0.0045, 0)), (0.12, s, 0.10), 0.019, 0.0045, 28, 8)
        loft("eye", [eye + V((0, s * 0.020 * math.cos(a), 0)) for a in np.linspace(math.pi, 0, 14)], [(max(0.018 * math.sin(a), 0.001),) * 2 for a in np.linspace(math.pi, 0, 14)], over=FORE, sides=20)
        nostril = front + way * 0.150 + lip * 0.018 + PORT * s * 0.034
        loft("face", [nostril + way * d for d in np.linspace(-0.014, 0.014, 9)], [(max(0.006 * math.sqrt(1 - (d / 0.0141) ** 2), 0.0005), max(0.004 * math.sqrt(1 - (d / 0.0141) ** 2), 0.0005)) for d in np.linspace(-0.014, 0.014, 9)], sides=10)


def feather(root, way, over, long, wide_, thick=0.011, lifts=0.0):
    """one moulded feather, broad and round at its tip and bowed upwards by `lifts`"""
    way = way.normalized()
    side = way.cross(over).normalized()
    up_ = side if side.z > 0 else -side
    ts = np.linspace(0, 1, 26) ** 0.8
    ts = 1 - (1 - ts) ** 1.35
    half = lambda t: max(wide_ * (0.55 + 0.45 * ease(0, 0.45, t)) * math.sqrt(clamp(t / 0.10)) * math.sqrt(max(1 - clamp((t - 0.72) / 0.28) ** 2.1, 0)), 0.0008)
    loft("plume", [root + way * long * t + up_ * lifts * t * t for t in ts], [(half(t), max(thick * (1 - 0.45 * t) * min(half(t) / wide_ * 2.2, 1), 0.0006)) for t in ts], over=side, sides=16)


def wings():
    for s in SIDES:
        at = lambda x, h, out=0.0: V((x, s * (0.700 + 0.20 * h + out), 0.35 + h))
        out = V((0, s, -0.20)).normalized()
        run = np.linspace(0, 1, 40)
        rows = []
        for t in run:
            x = lerp(0.40, -1.10, t)
            high = 0.36 * math.sqrt(max(1 - (1 - clamp(t / 0.62)) ** 2.0, 0)) * (1 - 0.25 * ease(0.7, 1, t))
            fat = 0.050 * math.sqrt(max(math.sin(math.pi * clamp(0.02 + 0.80 * t)), 0)) * (1 - 0.55 * ease(0.5, 1, t))
            middle, half = (high - 0.05) / 2, (high + 0.05) / 2
            rows.append([at(x, middle + half * math.sin(a)) + out * fat * (1 if math.cos(a) >= 0 else 0.55) * math.copysign(abs(math.cos(a)) ** 0.75, math.cos(a)) for a in np.linspace(0, math.tau, 32, endpoint=False)])
        sheet("white", rows, at(-0.3, 0.15), closed=True)
        for name in (0, -1):
            ring = rows[name]
            normal = (ring[8] - ring[0]).cross(ring[16] - ring[0]).x
            face = list(range(32))
            f.add("white", ring, [face if (normal > 0) == (name == 0) else face[::-1]])
        fan = lambda n, x0, x1, h0, h1, e0, e1, l0, l1, wide_, off, lifts: [feather(at(lerp(x0, x1, t) + 0.09 * math.sin(math.pi * t), lerp(h0, h1, t)) + out * (off + 0.004 * (k % 2)), V((-math.cos(math.radians(lerp(e0, e1, t))), s * 0.13, math.sin(math.radians(lerp(e0, e1, t))))), out, lerp(l0, l1, t), wide_, lifts=lifts) for k, t in enumerate(np.linspace(0, 1, n))]
        fan(8, -0.62, -0.52, 0.02, 0.30, 1, 27, 0.78, 1.02, 0.062, -0.004, 0.13)
        fan(8, -0.34, -0.26, 0.01, 0.31, 0, 20, 0.52, 0.66, 0.058, 0.010, 0.05)
        fan(7, -0.08, -0.04, 0.02, 0.28, -1, 13, 0.40, 0.46, 0.052, 0.022, 0.02)


def tail():
    x0, z0 = AXLE
    for k, a in ((0, -36), (4, 36), (1, -18), (3, 18), (2, 0)):
        spread_ = math.radians(a)
        y = 0.0056 * a
        root = V((x0 - 0.20, y, z0 + 0.375 - 0.0004 * abs(a)))
        way = V((-0.80 * math.cos(spread_), 0.62 * math.sin(spread_), 0.52))
        feather(root, way, V((0.55, 0, 0.83)), 0.62 - 0.0022 * abs(a), 0.095, 0.017, 0.16)


VIEWS = {
    "head": ((2.3, 1.2, 1.7), (1.2, 0, 1.45), 60), "whole": ((3.9, 3.5, 1.9), (-0.1, 0, 0.6), 45), "aft": ((-4.4, 2.9, 1.9), (-0.4, 0, 0.55), 45), "top": ((0.02, 0, 5.6), (-0.1, 0, 0), 50), "side": ((-0.1, 6.2, 0.75), (-0.1, 0, 0.65), 50),
    "wheel": ((-2.7, 0.5, 0.55), (-1.2, 0, 0.2), 40), "well": ((-0.45, 0.15, 1.35), (0.55, 0.12, 0.1), 28), "seat": ((0.9, 1.1, 1.0), (-0.4, 0.1, 0.4), 45), "under": ((2.6, 1.8, -1.6), (-0.1, 0, 0), 40), "bow": ((2.6, -0.8, 0.9), (1.0, 0, 0.3), 50),
}
PARTS = (hull, moulding, tails, rub_rail, fender, paddle_wheel, cranks, seats, steering, rudders, fittings, numbers, neck, wings, tail)


def picture_it(chosen):
    assemble("pedalboat", PARTS, COLOURS, {})
    for m in bpy.data.materials:
        m.use_backface_culling = True
    use_gpu(32)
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
        look(f"pb-{name}", eye, to, lens, (1300, 900), 0.2)


if __name__ == "__main__":
    mode = sys.argv[sys.argv.index("--") + 1]
    if mode == "look":
        picture_it(sys.argv[sys.argv.index("--") + 2:] or list(VIEWS))
    else:
        room.walls = {}
        bake("pedalboat", PARTS, mode, {}, [], COLOURS, {})
