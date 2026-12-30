"""Builds the Venetian gondola and writes /tmp/lv1/gondola-raw.glb and /tmp/lv1/gondola_light.npy.
Run: blender -b --factory-startup --python gondola.py -- look|draft|final [views]"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from motoryacht_kit import *
from gondola_lines import STEM, STERN, WELL, bottom, breadth, clamp, ease, keel, lerp, middle, sheer, sole, wide
from room_bake import assemble, bake, look

BLACK, RED, GOLD = (0.010, 0.010, 0.012), (0.30, 0.012, 0.016), (0.72, 0.42, 0.10)
COLOURS = {
    "lacquer": (BLACK, 0.12), "carved": (BLACK, 0.28), "inner": ((0.022, 0.020, 0.020), 0.45), "tar": ((0.028, 0.030, 0.030), 0.7), "sole": ((0.085, 0.045, 0.024), 0.6), "steel": ((0.62, 0.62, 0.60), 0.25, 1.0), "brass": (GOLD, 0.25, 1.0), "gilt": (GOLD, 0.35, 1.0),
    "velvet": (RED, 0.9), "carpet": ((0.26, 0.014, 0.018), 0.95), "walnut": ((0.17, 0.075, 0.032), 0.4), "glow": ((0.9, 0.8, 0.6), 0.3), "cord": ((0.55, 0.32, 0.07), 0.7), "oarwood": ((0.42, 0.25, 0.11), 0.45), "oartip": (BLACK, 0.4),
}
SIDES = (1, -1)
UP = V((0, 0, 1))
LOCK = V((-2.62, -0.70, 1.02))
REACH, REST_DIP = (1.35, 2.95), 0.42
STATIONS = [STERN + (STEM - STERN) * (0.5 - 0.5 * math.cos(math.pi * t)) for t in np.linspace(0, 1, 90)]


def at(x, y, z):
    """a point `y` to port of the crooked centreline"""
    return V((x, middle(x) + y, z))


def side(x, t, s, inset=0.0):
    z = lerp(keel(x), sheer(x), t)
    return at(x, s * max(breadth(x, z) - inset, 0.004), z)


def ribbon(mat, path, radii, sides=12):
    """a rod whose thickness follows `radii` along the path"""
    path = [V(p) for p in path]
    rings, u = [], None
    for i, (p, r) in enumerate(zip(path, radii)):
        way = (path[min(i + 1, len(path) - 1)] - path[max(i - 1, 0)]).normalized()
        u = u or way.orthogonal()
        u = (u - way * u.dot(way)).normalized()
        v = way.cross(u)
        rings.append([p + (u * math.cos(a) + v * math.sin(a)) * r for a in np.linspace(0, math.tau, sides, endpoint=False)])
    faces = [[k * sides + i, k * sides + (i + 1) % sides, (k + 1) * sides + (i + 1) % sides, (k + 1) * sides + i] for k in range(len(rings) - 1) for i in range(sides)]
    faces += [list(range(sides))[::-1], [(len(rings) - 1) * sides + i for i in range(sides)]]
    f.add(mat, [p for ring in rings for p in ring], faces)


def hull():
    floor_, up = (0, 0, 0.25), np.linspace(0, 1, 9)
    sheet("tar", [[at(x, bottom(x) * k, keel(x)) for x in STATIONS] for k in np.linspace(-1, 1, 7)], (0, 0, 3))
    for s in SIDES:
        sheet("lacquer", [[side(x, t, s) for x in STATIONS] for t in up], floor_)
        inside = [x for x in STATIONS if WELL[0] - 0.25 < x < WELL[1] + 0.25]
        sheet("inner", [[side(x, t, s, 0.028) for x in inside] for t in np.linspace(0.02, 1, 7)], floor_, True)
        f.tube("lacquer", [side(x, 1.0, s) + V((0, 0, 0.012)) for x in STATIONS], 0.024, 10)
        f.tube("lacquer", [side(x, 0.80, s) + V((0, s * 0.004, 0)) for x in STATIONS[2:-2]], 0.013, 8)
        run = [x for x in STATIONS if WELL[0] <= x <= WELL[1]]
        rail_ = [side(x, 1.0, s) for x in run]
        for outline, ref in ((((0.02, 0.012), (0.015, 0.034), (-0.075, 0.034)), (0, 0, -50)), (((-0.075, 0.034), (-0.08, 0.026), (-0.08, -0.03)), (0, s * 50, 0)), (((-0.08, -0.03), (-0.024, -0.034)), (0, 0, 50))):
            sheet("lacquer", [[p + V((0, s * o, z)) for p in rail_] for o, z in outline], ref)
        for x in np.arange(WELL[0] + 0.12, WELL[1], 0.34):
            path = [side(x, t, s, 0.045) for t in np.linspace(0.10, 0.97, 7)]
            f.tube("inner", path, 0.020, 8)
    for x, way in ((STERN, -1), (STEM, 1)):
        f.tube("lacquer", [at(x, 0, z) for z in np.linspace(keel(x) - 0.01, sheer(x) + 0.03, 6)], 0.026, 12)


def sole_boards():
    run = np.linspace(WELL[0] - 0.02, WELL[1] + 0.02, 26)
    half = lambda x: breadth(x, sole(x)) - 0.03
    sheet("inner", [[at(x, half(x) * k, sole(x) - 0.012) for x in run] for k in (-1, 0, 1)], (0, 0, -3))
    planks = 7
    for k in range(planks):
        a, b = -1 + 2 * k / planks, -1 + 2 * (k + 1) / planks
        sheet("sole", [[at(x, half(x) * u + d, sole(x) + h) for x in run] for u, d, h in ((a, 0.004, -0.01), (a, 0.006, 0.004), (b, -0.006, 0.004), (b, -0.004, -0.01))], (0, 0, -3))
    carpet = np.linspace(-0.55, 1.75, 14)
    sheet("carpet", [[at(x, y, sole(x) + h) for x in carpet] for y, h in ((-0.30, 0.004), (-0.295, 0.014), (0.295, 0.014), (0.30, 0.004))], (0, 0, -3))
    for y in (-0.275, 0.275):
        sheet("gilt", [[at(x, y + d, sole(x) + 0.0155) for x in carpet] for d in (-0.008, 0.008)], (0, 0, -3))


def crowned(x, share, lift=0.0):
    half = wide(x)
    return at(x, half * share, sheer(x) + 0.016 + 0.13 * half * (1 - abs(share) ** 2) + lift)


def decks():
    for start, end in ((STERN, WELL[0]), (WELL[1], STEM)):
        run = [x for x in STATIONS if start < x < end]
        run = [start, *run, end]
        sheet("lacquer", [[crowned(x, k) for x in run] for k in np.linspace(-0.98, 0.98, 15)], (0, 0, -3))
        edge = start if start > 0 else end
        across = [crowned(edge, k) for k in np.linspace(-0.98, 0.98, 15)]
        low = [at(edge, clamp(wide(edge) * k, -breadth(edge, sole(edge)), breadth(edge, sole(edge))), sole(edge)) for k in np.linspace(-0.98, 0.98, 15)]
        sheet("inner", [low, across], (edge + (1 if edge > 0 else -1), 0, 0))
        f.tube("lacquer", [p + V((0, 0, 0.008)) for p in across], 0.022, 10)
        f.tube("gilt", [p + V((0.0, 0, -0.045)) + V((-0.012 if edge > 0 else 0.012, 0, 0)) for p in across[1:-1]], 0.008, 8)
    ridge = [x for x in np.linspace(WELL[1] + 0.12, STEM - 0.22, 40)]
    f.tube("carved", [crowned(x, 0, 0.002) for x in ridge], 0.017, 10)
    for s in SIDES:
        border = [crowned(x, s * 0.80, 0.0) for x in np.linspace(WELL[1] + 0.14, STEM - 0.75, 34)]
        f.tube("carved", border, 0.012, 8)
        vine(s)
        f.tube("carved", [crowned(x, s * 0.80) for x in np.linspace(STERN + 0.8, WELL[0] - 0.14, 30)], 0.012, 8)
    stand = np.linspace(-3.55, -2.75, 8)
    sheet("carpet", [[crowned(x, k, h) for x in stand] for k, h in ((-0.62, 0.0), (-0.61, 0.010), (0, 0.010), (0.30, 0.010), (0.31, 0.0))], (0, 0, -3))
    with f.wall(crowned(-3.42, 0.22, 0.0), (0, 1, 0), (1, 0, 0)):
        f.prism("walnut", [(-0.16, -0.05), (0.16, -0.05), (0.16, 0.05), (-0.16, 0.05)], -0.02, 0.055, 0.015, 3)


def vine(s):
    """acanthus scrollwork running up one side of the foredeck: a waving stem with a volute and leaves curling out of every bend"""
    start, end, waves = WELL[1] + 0.26, STEM - 1.0, 5
    share = lambda x, across: s * clamp(0.42 + across / wide(x), 0.09, 0.76)
    on = lambda x, across, lift=0.004: crowned(x, share(x, across), lift)
    tall = lambda x: 0.21 * wide(x)
    where = lambda t: start + (end - start) * (1 - (1 - t) ** 1.25)
    stem = lambda t: (where(t), tall(where(t)) * math.sin(math.pi * waves * t))
    run = np.linspace(0, 1, 130)
    ribbon("carved", [on(*stem(t)) for t in run], [0.013 * (1 - 0.45 * t) for t in run], 10)
    for k in range(waves):
        way, mid = (1 if k % 2 == 0 else -1), (k + 0.62) / waves
        x0, y0 = stem((k + 0.12) / waves)
        cx, cy = where(mid), -0.30 * way * tall(where(mid))
        size = 1.05 * tall(where(mid))
        begins = math.atan2(y0 - cy, x0 - cx)
        away = math.hypot(x0 - cx, y0 - cy)
        curl = []
        for t in np.linspace(0, 1, 60):
            r = lerp(away, size, min(t * 5, 1)) * (1 - t) ** 0.75 + 0.012
            angle = begins - way * 10.5 * t
            curl.append(on(cx + r * math.cos(angle), cy + r * math.sin(angle), 0.005))
        ribbon("carved", curl, [0.006 + 0.007 * math.sin(math.pi * min(t * 1.25 + 0.1, 1)) for t in np.linspace(0, 1, 60)], 10)
        boss = on(cx, cy, 0.0)
        f.lathe("gilt", boss, boss + UP * 0.020, [(0.024, 0), (0.023, 0.35), (0.018, 0.7), (0.010, 0.92), (0.001, 1)], 20)
        for j in range(4):
            angle = begins - way * (1.2 + 0.85 * j)
            foot, long_ = size * 0.92, size * (0.95 - 0.12 * j)
            leaf = [(foot + long_ * u, angle - way * 0.75 * u ** 1.5) for u in np.linspace(0, 1, 12)]
            ribbon("carved", [on(cx + r * math.cos(a), cy + r * math.sin(a), 0.002) for r, a in leaf], [0.0025 + 0.0125 * math.sin(math.pi * u ** 0.75) for u in np.linspace(0, 1, 12)], 8)


def bow_iron():
    """the ferro: the doge's cap over six teeth for the six districts, with Giudecca pointing aft"""
    foot, low = at(STEM, 0, sheer(STEM)), keel(STEM) - sheer(STEM)
    with f.wall(foot, (1, 0, 0), UP):
        outline = [(-0.030, low - 0.012), (0.036, low + 0.004), (0.046, low * 0.5)]
        for k in range(6):
            z = 0.02 + 0.092 * k
            outline += [(0.060, z), (0.238 + 0.004 * k, z + 0.002), (0.248 + 0.004 * k, z + 0.010), (0.252 + 0.004 * k, z + 0.050), (0.243 + 0.004 * k, z + 0.058), (0.060, z + 0.060)]
        cap = [(0.066, 0.575), (0.105, 0.600), (0.185, 0.618), (0.265, 0.655), (0.325, 0.715), (0.352, 0.795), (0.335, 0.880), (0.275, 0.945), (0.185, 0.972), (0.090, 0.950), (0.020, 0.888), (0.062, 0.845), (0.082, 0.780), (0.072, 0.705), (0.038, 0.640), (0.004, 0.575)]
        outline += [(p.x, p.y) for p in f.curve([V((u, v, 0)) for u, v in cap], 5)]
        outline += [(-0.018, 0.345), (-0.190, 0.336), (-0.202, 0.326), (-0.204, 0.292), (-0.194, 0.282), (-0.020, 0.275), (-0.026, 0.0)]
        f.prism("steel", outline, -0.0075, 0.0075, 0.003, 2)
    band = [x for x in np.linspace(3.5, STEM, 30)]
    for s in SIDES:
        f.tube("steel", [at(x, s * (bottom(x) * 0.6), keel(x) - 0.004) for x in band], 0.010, 6)
    path = [at(x, 0, keel(x) - 0.012) for x in band] + [at(STEM, 0, z) + V((0.026, 0, 0)) for z in np.linspace(keel(STEM) + 0.05, sheer(STEM), 6)]
    ribbon("steel", path, [0.012 + 0.012 * t for t in np.linspace(0, 1, len(path))], 8)


def stern_iron():
    top = at(STERN, 0, sheer(STERN))
    curl = [top + V((-0.03 - 0.16 * math.sin(a) * (1 - 0.13 * a), 0, 0.10 + 0.13 * a * 0.6 - 0.11 * math.cos(a))) for a in np.linspace(0, 4.4, 28)]
    ribbon("steel", [at(x, 0, keel(x) - 0.012) for x in np.linspace(-3.8, STERN, 20)] + [at(STERN, 0, z) - V((0.026, 0, 0)) for z in np.linspace(keel(STERN) + 0.05, sheer(STERN) - 0.02, 5)] + curl, [0.013] * 25 + [0.021 * (1 - 0.6 * t) for t in np.linspace(0, 1, 28)], 10)


def oarlock():
    """the forcola, one twisted block of walnut whose notches give the oar its gears"""
    base = V((LOCK.x, middle(LOCK.x) - wide(LOCK.x) + 0.075, sheer(LOCK.x)))
    f.box("lacquer", base + V((0, 0.012, 0.012)), (0.26, 0.10, 0.075), 0.02, 2)
    outline = [(-0.050, -0.06), (0.055, -0.06), (0.075, 0.06), (0.120, 0.15), (0.165, 0.20), (0.168, 0.235), (0.118, 0.245), (0.082, 0.285), (0.074, 0.345), (0.095, 0.405), (0.082, 0.445), (0.035, 0.440), (0.008, 0.398), (-0.022, 0.392), (-0.052, 0.425), (-0.090, 0.428), (-0.108, 0.392), (-0.092, 0.320), (-0.062, 0.250), (-0.058, 0.150), (-0.066, 0.05)]
    tall = (LOCK.z - base.z) / 0.40
    lean = V((0, (LOCK.y - base.y), LOCK.z - base.z)).normalized()
    with f.wall(base, (1, 0, 0), lean):
        smooth = [V((p.x, p.y)) for p in f.curve([V((u, v * tall, 0)) for u, v in outline + outline[:1]], 4)][:-1]
        f.prism("walnut", smooth, -0.034, 0.034, 0.018, 4)


def oar():
    swing = V((0, -math.cos(REST_DIP), -math.sin(REST_DIP)))
    lay = lambda t: LOCK + UP * 0.012 + swing * t
    inboard, outboard = REACH
    f.lathe("oarwood", lay(-inboard), lay(outboard - 1.35), [(0.012, 0), (0.021, 0.006), (0.021, 0.16), (0.026, 0.30), (0.031, 0.50), (0.029, 0.80), (0.024, 1)], 18)
    across, thick = V((1, 0, 0)), V((1, 0, 0)).cross(swing).normalized()
    rows, run = [], np.linspace(0, 1, 20)
    section = [(math.cos(a), math.sin(a)) for a in np.linspace(0, math.tau, 18, endpoint=False)]
    for t in run:
        half, deep = lerp(0.024, 0.078, ease(0, 0.42, t)) * (1 - 0.18 * ease(0.9, 1, t)), lerp(0.024, 0.0075, ease(0, 0.6, t))
        rows.append([lay(outboard - 1.36 + 1.36 * t) + across * half * c + thick * deep * s for c, s in section])
    tip = 17
    sheet("oarwood", rows[:tip + 1], lay(outboard - 0.7), closed=True)
    sheet("oartip", rows[tip:], lay(outboard - 0.1), closed=True)
    f.add("oartip", rows[-1], [list(range(18))])
    f.add("oartip", rows[-1], [list(range(18))[::-1]])


def heart(w, h, n=44):
    """the outline of the sofa's back: shoulders swelling up to a crest in the middle"""
    out = [(-w * 0.86, 0), (w * 0.86, 0)]
    for t in np.linspace(0, 1, n):
        a = math.pi * t
        out.append((w * math.cos(a) * (1 - 0.08 * math.sin(a)), h * (0.42 + 0.40 * math.sin(a) ** 0.6 + 0.18 * math.exp(-((t - 0.5) / 0.09) ** 2) - 0.05 * math.exp(-((abs(t - 0.5) - 0.17) / 0.06) ** 2))))
    return out


SOFA, LEAN = V((-1.09, 0, sole(-1.0) + 0.26)), V((-0.20, 0, 0.98)).normalized()


def sofa():
    x, z = -1.12, sole(-1.0)
    f.box("lacquer", (x + 0.24, 0, z + 0.14), (0.50, 0.89, 0.27), 0.02, 2)
    f.box("gilt", (x + 0.494, 0, z + 0.24), (0.012, 0.85, 0.014), 0.004, 2)
    f.box("gilt", (x + 0.494, 0, z + 0.05), (0.012, 0.85, 0.014), 0.004, 2)
    for s in SIDES:
        f.box("velvet", (x + 0.27, s * 0.226, z + 0.330), (0.50, 0.445, 0.135), 0.05, 4)
        for u in (-0.12, 0.12):
            f.lathe("gilt", (x + 0.27 + u, s * 0.226, z + 0.392), (x + 0.27 + u, s * 0.226, z + 0.402), [(0.013, 0), (0.011, 0.6), (0.002, 1)], 12)
    with f.wall(SOFA, (0, 1, 0), LEAN):
        f.prism("lacquer", heart(0.545, 0.66), -0.035, 0.012, 0.012, 3)
        f.prism("velvet", [(u, v + 0.03) for u, v in heart(0.475, 0.555)], 0.008, 0.062, 0.026, 4)
        rim = [V((u, v, 0.012)) for u, v in heart(0.525, 0.64)[2:]]
        f.tube("gilt", rim, 0.012, 10)
        f.lathe("gilt", (0, 0.655, -0.012), (0, 0.735, -0.012), [(0.018, 0), (0.040, 0.3), (0.030, 0.6), (0.012, 0.8), (0.016, 0.9), (0.002, 1)], 18)
        for row, v in enumerate((0.17, 0.29, 0.40)):
            for u in np.linspace(-0.30, 0.30, 5 - row % 2):
                f.lathe("gilt", (u, v, 0.056), (u, v, 0.066), [(0.011, 0), (0.009, 0.6), (0.002, 1)], 10)
    for s in SIDES:
        arm = f.curve([V((x + 0.03, s * 0.50, z + 0.60)), V((x + 0.20, s * 0.515, z + 0.565)), V((x + 0.40, s * 0.52, z + 0.52)), V((x + 0.50, s * 0.525, z + 0.46)), V((x + 0.50, s * 0.525, z + 0.38)), V((x + 0.44, s * 0.52, z + 0.37))], 6)
        ribbon("lacquer", arm, [0.022] * len(arm), 12)
        f.rod("lacquer", (x + 0.40, s * 0.505, z + 0.24), (x + 0.40, s * 0.52, z + 0.52), 0.016, 12)


def stools():
    for s in SIDES:
        x, y = 0.62, s * 0.26
        z = sole(x) + 0.014
        for u in (-1, 1):
            for v in (-1, 1):
                leg = f.curve([V((x + u * 0.145, y + v * 0.145, z)), V((x + u * 0.120, y + v * 0.120, z + 0.08)), V((x + u * 0.135, y + v * 0.135, z + 0.20))], 5)
                ribbon("lacquer", leg, np.linspace(0.011, 0.017, len(leg)), 10)
        f.box("lacquer", (x, y, z + 0.215), (0.34, 0.34, 0.045), 0.012, 2)
        f.box("gilt", (x, y, z + 0.215), (0.346, 0.346, 0.010), 0.003, 2)
        f.box("velvet", (x, y, z + 0.268), (0.32, 0.32, 0.075), 0.034, 4)


def seahorses():
    """a brass seahorse on either gunwale, the cord looping back from it to the sofa"""
    for s in SIDES:
        x = -0.28
        foot = side(x, 1.0, s) + V((0, -s * 0.03, 0.034))
        f.lathe("brass", foot, foot + UP * 0.045, [(0.046, 0), (0.047, 0.10), (0.046, 0.22), (0.041, 0.32), (0.033, 0.42), (0.029, 0.52), (0.030, 0.62), (0.035, 0.72), (0.036, 0.80), (0.031, 0.92), (0.020, 1)], 32)
        c = foot + UP * 0.04
        body = f.curve([c + V(p) for p in ((0.020, 0, 0.0), (0.055, 0, 0.030), (0.030, 0, 0.075), (-0.022, 0, 0.115), (-0.012, 0, 0.175), (0.030, 0, 0.215), (0.028, 0, 0.262), (0.045, 0, 0.292))], 6)
        t = np.linspace(0, 1, len(body))
        ribbon("brass", body, [0.010 + 0.022 * math.exp(-((u - 0.60) / 0.20) ** 2) + 0.006 * u for u in t], 14)
        head = body[-1]
        ribbon("brass", [head + V((-0.012, 0, 0.004)), head + V((0.018, 0, 0.002)), head + V((0.050, 0, -0.022)), head + V((0.070, 0, -0.036))], [0.017, 0.019, 0.011, 0.009], 12)
        for d in SIDES:
            ribbon("brass", [head + V((-0.004, d * 0.010, 0.012)), head + V((-0.012, d * 0.016, 0.040))], [0.006, 0.001], 8)
        for u in np.linspace(0.45, 0.97, 8):
            i = int(u * (len(body) - 1))
            way = (body[min(i + 1, len(body) - 1)] - body[i - 1]).normalized()
            back = V((-way.z, 0, way.x))
            ribbon("brass", [body[i] + back * 0.018, body[i] + back * 0.050 - way * 0.012], [0.009, 0.002], 6)
        wing = c + V((-0.010, s * 0.026, 0.165))
        for k in range(4):
            ribbon("brass", [wing, wing + V((-0.045 - 0.008 * k, s * 0.012, 0.045 - 0.026 * k))], [0.007, 0.0015], 6)
        shoulder = SOFA + V((0, s * 0.470, 0)) + LEAN * 0.425 + V((0.03, 0, 0.0))
        f.lathe("brass", shoulder - V((0.03, 0, 0)), shoulder + V((0.012, 0, 0)), [(0.022, 0), (0.022, 0.6), (0.015, 0.85), (0.003, 1)], 18)
        a, b = c + V((-0.015, 0, 0.11)), shoulder
        hang = [a.lerp(b, t) - UP * 0.13 * 4 * t * (1 - t) for t in np.linspace(0, 1, 26)]
        f.tube("cord", hang, 0.0095, 8)
        for k in (0, 9, 17):
            p = hang[k + 1 if k == 0 else k]
            f.lathe("velvet", p + UP * 0.005, p - UP * 0.055, [(0.004, 0), (0.014, 0.08), (0.022, 0.22), (0.026, 0.40), (0.026, 0.58), (0.021, 0.78), (0.013, 0.92), (0.002, 1)], 20)


def lantern():
    c = crowned(4.05, 0, 0.012)
    f.lathe("brass", c, c + UP * 0.12, [(0.050, 0), (0.050, 0.10), (0.020, 0.25), (0.014, 0.55), (0.026, 0.72), (0.048, 0.90), (0.048, 1)], 28)
    f.lathe("glow", c + UP * 0.12, c + UP * 0.235, [(0.036, 0), (0.040, 0.5), (0.034, 1)], 24)
    for k in range(6):
        a = math.tau * k / 6
        out = V((math.cos(a), math.sin(a), 0))
        f.tube("brass", [c + out * 0.045 + UP * 0.115, c + out * 0.050 + UP * 0.18, c + out * 0.043 + UP * 0.24], 0.0035, 6)
    f.lathe("brass", c + UP * 0.232, c + UP * 0.345, [(0.054, 0), (0.054, 0.08), (0.040, 0.30), (0.020, 0.48), (0.010, 0.60), (0.014, 0.75), (0.002, 1)], 28)


def thwarts():
    for x in (1.75, -1.55):
        half = breadth(x, sheer(x) - 0.12) - 0.03
        f.box("lacquer", at(x, 0, sheer(x) - 0.12), (0.20, 2 * half, 0.034), 0.010, 2)
        for d in (-0.085, 0.085):
            f.box("gilt", at(x + d, 0, sheer(x) - 0.1025), (0.006, 2 * half - 0.08, 0.004), 0.0015, 1)
    x = -1.80
    f.box("lacquer", at(x, 0, sole(x) + 0.10), (0.26, 0.62, 0.19), 0.014, 2)


VIEWS = {
    "whole": ((8.2, 6.4, 3.4), (0.2, 0, 0.35), 44), "side": ((0, -14.5, 1.3), (0, 0, 0.55), 50), "top": ((0.0, 0.2, 13.5), (0, 0, 0.2), 45), "bow": ((8.0, -3.0, 1.9), (5.1, -0.1, 1.35), 50), "stern": ((-7.6, 3.0, 2.0), (-4.2, 0, 0.8), 45),
    "sofa": ((1.15, 0.62, 1.25), (-0.85, 0, 0.25), 32), "lock": ((-3.7, -2.0, 1.75), (-2.55, -0.72, 0.85), 45), "horse": ((0.5, 1.6, 0.95), (-0.35, 0.68, 0.6), 55), "poling": ((-3.3, 0.1, 2.35), (1.5, 0, 0.35), 24), "deck": ((2.2, -1.3, 2.0), (3.6, 0, 0.6), 38),
}
PARTS = (hull, sole_boards, decks, bow_iron, stern_iron, oarlock, oar, sofa, stools, seahorses, lantern, thwarts)


def picture_it(chosen):
    assemble("gondola", PARTS, COLOURS, {})
    use_gpu(32)
    scene = bpy.context.scene
    scene.view_settings.view_transform = "AgX"
    scene.world = bpy.data.worlds.new("sky")
    scene.world.use_nodes = True
    scene.world.node_tree.nodes["Background"].inputs[0].default_value = (0.55, 0.70, 0.88, 1)
    scene.world.node_tree.nodes["Background"].inputs[1].default_value = 0.8
    sun = bpy.data.objects.new("sun", bpy.data.lights.new("sun", "SUN"))
    sun.data.energy, sun.data.angle, sun.rotation_euler = 4.5, 0.01, (-0.75, 0.45, 0.25)
    scene.collection.objects.link(sun)
    for name in chosen:
        eye, to, lens = VIEWS[name]
        look(f"go-{name}", eye, to, lens, (1300, 900), 0.2)


if __name__ == "__main__":
    mode = sys.argv[sys.argv.index("--") + 1]
    if mode == "look":
        picture_it(sys.argv[sys.argv.index("--") + 2:] or list(VIEWS))
    else:
        room.walls = {}
        bake("gondola", PARTS, mode, {}, [], COLOURS, {})
