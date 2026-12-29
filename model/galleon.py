"""Builds the pirate ship and writes /tmp/lv1/galleon-raw.glb and /tmp/lv1/galleon_light.npy.
Run: blender -b --factory-startup --python galleon.py -- look|draft|final [views]"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from dreadnought import chain, muzzle, stack
from galleon_lines import *
from motoryacht_kit import *
from room_bake import assemble, bake, look
from titanic_bridge import steering_wheel

COLOURS = {
    "strake": ((0.085, 0.050, 0.028), 0.6), "wale": ((0.022, 0.018, 0.015), 0.6), "under": ((0.10, 0.085, 0.060), 0.8), "oak": ((0.16, 0.090, 0.045), 0.6), "dark": ((0.050, 0.030, 0.018), 0.6), "plank": ((0.34, 0.25, 0.16), 0.75),
    "gilt": ((0.70, 0.42, 0.10), 0.35, 1.0), "blood": ((0.22, 0.018, 0.012), 0.6), "mast": ((0.30, 0.17, 0.075), 0.5), "rope": ((0.40, 0.32, 0.20), 0.9), "tarred": ((0.030, 0.024, 0.018), 0.8), "iron": ((0.050, 0.048, 0.046), 0.45, 0.6),
    "bronze": ((0.42, 0.24, 0.07), 0.35, 1.0), "glass": ((0.75, 0.45, 0.16), 0.2), "bone": ((0.62, 0.56, 0.42), 0.6), "lamp": ((1.0, 0.72, 0.38), 0.5), "bore": ((0.004, 0.004, 0.004), 0.9), "canvas": ((0.45, 0.40, 0.31), 0.9),
    "wheel": ((0.14, 0.05, 0.02), 0.3), "wheelbrass": ((0.70, 0.46, 0.16), 0.25, 1.0), "wheelrope": ((0.35, 0.27, 0.16), 0.9), "facing": ((0.7, 0.68, 0.6), 0.4),
}
SIDES, UP = (1, -1), V((0, 0, 1))
MASTS = {"fore": (10.6, 13.4, 22.6, 29.4), "main": (0.0, 14.6, 24.6, 32.4), "mizzen": (-12.9, 14.2, 21.6, 21.6)}
WHEEL = V((-8.9, 0, deck(-8.9) + 1.12))
PORTS = [11.4, 8.2, 5.0, 1.8, -1.4, -4.6, -7.8, -11.0]
STAIRS = [(QUARTER_BREAK, WAIST, 1, 2.55, 2.0), (POOP_BREAK, QUARTER, 1, 2.35, 2.0), (FORE_BREAK, WAIST, -1, 2.45, 1.9)]
rail_at = lambda x: deck(x) + 1.05


def side_point(x, z, side=1, proud=0.0):
    return V((x, side * (half(x, z) + proud), z))


@contextmanager
def on_side(x, z, side=1, proud=0.0):
    """a frame on the planking: up the side, out to sea"""
    e = 0.06
    along = side_point(x + e, z + spring(x + e) - spring(x), side) - side_point(x - e, z + spring(x - e) - spring(x), side)
    up = side_point(x, z + e, side) - side_point(x, z - e, side)
    out = along.cross(up) if side < 0 else up.cross(along)
    out = out.normalized() if out.y * side > 0 else -out.normalized()
    right = up.cross(out).normalized()
    with f.wall(side_point(x, z, side) + out * proud, right, out.cross(right)):
        yield


def stations(a, b, n):
    return [a + (b - a) * k / n for k in range(n + 1)]


def band(mat, xs, low, high, proud=0.0, thick=0.0, ref=(0, 0, 2)):
    """a run of planking between two heights, given as functions of x"""
    for s in SIDES:
        if thick:
            profile = [(0.0, -0.02), (0.0, thick), (1.0, thick), (1.0, -0.02)]
            rows = [[side_point(x, lerp(low(x), high(x), t), s, o) for x in xs] for t, o in profile]
            sheet(mat, rows, ref)
        else:
            rows = [[side_point(x, lerp(low(x), high(x), t), s, proud) for x in xs] for t in np.linspace(0, 1, max(int((high(0) - low(0)) / 0.45), 2) + 1)]
            sheet(mat, rows, ref)


def hull():
    n = 84
    share = [0.5 - 0.5 * math.cos(math.pi * k / n) for k in range(n + 1)]
    levels = [-DRAUGHT * (1 - (k / 12) ** 1.6) for k in range(12)] + [0.35 * k for k in range(1, 12)] + [WAIST + 1.05]
    level = lambda x, z: z + spring(x) * clamp((z + 0.6) / 3.0)
    for s in SIDES:
        rows = []
        for z in [-DRAUGHT + 0.001] + levels[1:]:
            row = []
            for t in share:
                guess = lerp(post(z), stem(z), t)
                x = lerp(post(level(guess, z)), stem(level(guess, z)), t)
                row.append(side_point(clamp(x, post(level(x, z)), stem(level(x, z)) - 1e-4), level(x, z), s))
            rows.append(row)
        sheet(lambda i: "under" if i < 11 else "strake", rows, (0, 0, 1))
    for a, b, foot in ((FORE_BREAK, 20.0, FORECASTLE), (POOP_BREAK, QUARTER_BREAK, QUARTER), (-18.6, POOP_BREAK, POOP)):
        for s in SIDES:
            rows = []
            for t in np.linspace(0, 1, 10):
                rows.append([])
                for u in np.linspace(0, 1, 26):
                    x = lerp(a, b, u)
                    for _ in range(3):
                        z = lerp(WAIST + 1.05, foot + 1.05, t) + spring(x)
                        x = lerp(max(a, post(z)), min(b, stem(z) - 1e-4), u)
                    rows[-1].append(side_point(x, z, s))
            sheet("strake", rows, (0, 0, 3))
    for low, tall in ((0.62, 0.30), (1.08, 0.24), (2.86, 0.26), (3.98, 0.14)):
        band("wale", stations(post(low) + 0.02, stem(low + spring(16)) - 0.02, 80), lambda x: low + spring(x), lambda x: low + tall + spring(x), thick=0.10)
    for base, a, b in ((FORECASTLE, FORE_BREAK, 17.72), (QUARTER, -15.8, QUARTER_BREAK), (POOP, -17.6, POOP_BREAK)):
        band("blood", stations(a, b, 40), lambda x: base - 0.16 + spring(x), lambda x: base + 0.16 + spring(x), thick=0.07)
        band("gilt", stations(a, b, 40), lambda x: base + 0.20 + spring(x), lambda x: base + 0.27 + spring(x), thick=0.10)


def inner_edge(x, base, inset=0.20):
    z = base + spring(x)
    return max(half(max(x, post(z) + 0.02), z) - inset, 0.02)


def aboard(x, z, s):
    """a point on the inner face of the side, stopping at the transom"""
    x = max(x, post(z) + 0.05)
    return V((x, s * max(half(x, z) - 0.20, 0.0), z))


def bulwarks():
    """the inside of the sides, their capping rails and the pins along them"""
    for a, b, base in ((QUARTER_BREAK, FORE_BREAK, WAIST), (FORE_BREAK, 17.62, FORECASTLE), (POOP_BREAK, QUARTER_BREAK, QUARTER), (-18.2, POOP_BREAK, POOP)):
        xs = stations(a, b, 44)
        for s in SIDES:
            tuck = lambda x, h: aboard(x, base + h + spring(x), s)
            sheet("blood" if base in (WAIST, QUARTER) else "dark", [[tuck(x, h) for x in xs] for h in (-0.05, 0.35, 0.70, 1.06)], (0, s * 40, base))
            path = [V((x, s * (half(x, base + 1.05 + spring(x)) - 0.10), base + 1.05 + spring(x))) for x in xs if half(x, base + 1.05 + spring(x)) > 0.12]
            sweep_rail("oak", path, 0.24, 0.10)
            for x in stations(a + 0.35, b - 0.5, max(int((b - a) / 0.95), 1)):
                if half(x, base + 0.5 + spring(x)) > 0.6:
                    f.box("dark", (x, s * (half(x, base + 0.5 + spring(x)) - 0.25), base + 0.5 + spring(x)), (0.16, 0.12, 1.0), 0.02, 1)
    for x, z0, z1 in ((FORE_BREAK, WAIST, FORECASTLE), (QUARTER_BREAK, WAIST, QUARTER), (POOP_BREAK, QUARTER, POOP)):
        for s in SIDES:
            y = half(x, z1 + spring(x)) - 0.10
            f.box("oak", (x, s * y, (z0 + z1) / 2 + 1.05 + spring(x)), (0.26, 0.28, z1 - z0 + 0.14), 0.05, 2)
            f.lathe("gilt", (x, s * y, z1 + 1.12 + spring(x)), (x, s * y, z1 + 1.50 + spring(x)), [(0.10, 0), (0.13, 0.1), (0.07, 0.25), (0.13, 0.55), (0.11, 0.8), (0.01, 1)], 16)


def sweep_rail(mat, path, wide, tall):
    """a moulded rail with a rounded top laid along a line"""
    profile = [(-0.5, 0), (-0.5, 0.55), (-0.36, 0.9), (0, 1), (0.36, 0.9), (0.5, 0.55), (0.5, 0)]
    rows = []
    for i, p in enumerate(path):
        way = (path[min(i + 1, len(path) - 1)] - path[max(i - 1, 0)]).normalized()
        across = UP.cross(way).normalized()
        rows.append([p + across * (u * wide) + UP * (v * tall) for u, v in profile])
    sheet(mat, rows, sum(path, V((0, 0, 0))) / len(path) - UP * 0.4 if len(path) < 3 else path[len(path) // 2] - UP * 60, closed=True)
    for row, ref in ((rows[0], path[1]), (rows[-1], path[-2])):
        n = (row[1] - row[0]).cross(row[3] - row[0])
        f.add(mat, row, [list(range(7)) if n.dot(row[3] - ref) > 0 else list(range(7))[::-1]])


def decks():
    for a, b, base in ((QUARTER_BREAK - 0.1, FORE_BREAK + 0.1, WAIST), (FORE_BREAK, 17.4, FORECASTLE), (POOP_BREAK - 0.1, QUARTER_BREAK, QUARTER), (-17.93, POOP_BREAK, POOP)):
        xs = stations(a, b, 30)
        sheet("plank", [[V((x, u * inner_edge(x, base, 0.18), base + spring(x) + 0.05 * (1 - u * u))) for u in np.linspace(-1, 1, 9)] for x in xs], (0, 0, -90))
        for s in SIDES:
            f.tube("dark", [V((x, s * (inner_edge(x, base) - 0.03), base + spring(x) + 0.05)) for x in xs if inner_edge(x, base) > 0.2], 0.07, 6)
    for x, low, high, face in ((FORE_BREAK, WAIST, FORECASTLE, -1), (QUARTER_BREAK, WAIST, QUARTER, 1), (POOP_BREAK, QUARTER, POOP, 1)):
        up = spring(x)
        reach = lambda z: half(x, z + up) - 0.16
        rows = [[V((x, u * reach(z), z + up)) for u in np.linspace(-1, 1, 15)] for z in np.linspace(low, high, 6)]
        sheet("dark", rows, (x - face * 20, 0, (low + high) / 2))
        f.box("oak", (x + face * 0.06, 0, high + up - 0.08), (0.16, 2 * reach(high), 0.22), 0.03, 2)
        f.box("gilt", (x + face * 0.15, 0, high + up - 0.17), (0.05, 2 * reach(high) - 0.2, 0.05), 0.015, 2)
        with f.wall((x + face * 0.01, 0, low + up + 0.05), (0, face, 0), UP):
            if low == QUARTER:
                cabin_front()
            else:
                for u in (-0.62, 0.62) if low == WAIST and face > 0 else (0.0,):
                    plank_door(u)
                for u in (-3.35, 3.35):
                    if abs(u) < reach(low + 1.2) - 0.4:
                        lantern_at((u, 1.55, 0.0))


def plank_door(u, wide=0.95, tall=1.80):
    f.surround("oak", (u, tall / 2, 0), wide, tall, 0.10, [(0.0, 0.0), (0.0, 0.09), (0.14, 0.09), (0.14, 0.0)], 4)
    for k in range(4):
        f.box("dark", (u + wide * (k - 1.5) / 4, tall / 2, 0.03), (wide / 4 - 0.008, tall - 0.02, 0.05), 0.008, 1)
    for v in (0.35, 1.45):
        f.box("iron", (u - 0.10, v, 0.065), (0.66, 0.075, 0.018), 0.006, 1)
        for d in (-0.35, -0.15, 0.05, 0.18):
            f.lathe("iron", (u + d, v, 0.07), (u + d, v, 0.092), [(0.020, 0), (0.016, 0.6), (0.004, 1)], 8)
    f.torus("iron", (u + 0.33, 0.92, 0.09), (0, 0, 1), 0.055, 0.011, 24, 8)


def leaded(u, v, w, h, arched=True):
    """a leaded window with warm light behind it"""
    f.quad("glass", (u, v, 0.012), w, h)
    f.surround("gilt", (u, v, 0), w, h, 0.05, [(0.0, 0.0), (0.0, 0.05), (0.035, 0.075), (0.075, 0.05), (0.075, 0.0)], 4)
    cols, rows = max(round(w / 0.17), 2), max(round(h / 0.20), 2)
    for k in range(1, cols):
        f.box("dark", (u - w / 2 + w * k / cols, v, 0.022), (0.018, h, 0.022), 0.003, 1)
    for k in range(1, rows):
        f.box("dark", (u, v - h / 2 + h * k / rows, 0.022), (w, 0.018, 0.022), 0.003, 1)
    if arched:
        f.tube("gilt", [V((u + (w / 2 + 0.06) * math.cos(a), v + h / 2 + 0.05 + 0.17 * math.sin(a), 0.03)) for a in np.linspace(0, math.pi, 13)], 0.032, 8)


def cabin_front():
    for u in (-0.55, 0.55):
        plank_door(u, 0.92, 1.72)
    for u in (-1.62, 1.62):
        leaded(u, 1.18, 0.62, 0.72, False)
    for u in (-1.12, 1.12):
        f.lathe("gilt", (u, 0.05, 0.06), (u, 1.98, 0.06), [(0.09, 0), (0.09, 0.05), (0.06, 0.08), (0.075, 0.45), (0.055, 0.86), (0.10, 0.92), (0.10, 1)], 14)


def lantern_at(p, big=1.0):
    """an iron and horn lantern standing out from the present frame"""
    x, y, z = p
    c = V((x, y, z + 0.26 * big))
    f.tube("iron", [V((x, y + 0.30 * big, z - 0.02)), V((x, y + 0.36 * big, z + 0.13 * big)), V((x, y + 0.30 * big, z + 0.26 * big))], 0.016 * big, 7)
    lantern(c, V((0, 1, 0)), big)


def lantern(c, up, big=1.0, mat="iron"):
    along = lambda h: c + up * (h * big)
    f.lathe(mat, along(-0.22), along(-0.14), [(0.02, 0), (0.10 * big, 0.4), (0.12 * big, 1)], 6)
    f.lathe("lamp", along(-0.14), along(0.14), [(0.085 * big, 0), (0.105 * big, 0.6), (0.105 * big, 1)], 6)
    f.lathe(mat, along(0.13), along(0.32), [(0.14 * big, 0), (0.13 * big, 0.12), (0.05 * big, 0.6), (0.055 * big, 0.7), (0.01, 1)], 6)
    side = up.orthogonal().normalized()
    over = up.cross(side)
    for k in range(6):
        a = math.tau * k / 6
        d = side * math.cos(a) + over * math.sin(a)
        f.rod(mat, along(-0.15) + d * 0.092 * big, along(0.15) + d * 0.112 * big, 0.009 * big, 6)


def baluster(p, tall, r=0.05, mat="oak"):
    f.lathe(mat, p, p + UP * tall, [(r, 0), (r, 0.08), (r * 0.55, 0.13), (r * 0.95, 0.32), (r * 0.8, 0.45), (r * 0.42, 0.72), (r * 0.6, 0.82), (r, 0.88), (r, 1)], 10)


def balustrades():
    """rails across the breaks of the raised decks, open at the stair heads"""
    for x, base, y, inside in ((QUARTER_BREAK, QUARTER, 2.55, -1), (POOP_BREAK, POOP, 2.35, -1), (FORE_BREAK, FORECASTLE, 2.45, 1)):
        x += inside * 0.12
        z = base + spring(x) + 0.03
        edge = inner_edge(x, base) + 0.05
        for a, b in ((-edge, -y - 0.42), (-y + 0.42, y - 0.42), (y + 0.42, edge)):
            sweep_rail("oak", [V((x, a, z + 0.92)), V((x, (a + b) / 2, z + 0.92)), V((x, b, z + 0.92))], 0.17, 0.10)
            f.box("oak", (x, (a + b) / 2, z + 0.07), (0.13, b - a, 0.08), 0.02, 1)
            n = max(round((b - a) / 0.26), 2)
            for k in range(1, n):
                baluster(V((x, a + (b - a) * k / n, z + 0.10)), 0.83)
            for end in (a, b):
                if abs(end) < edge - 0.01:
                    f.box("oak", (x, end, z + 0.52), (0.15, 0.15, 1.04), 0.02, 2)
                    f.lathe("gilt", (x, end, z + 1.04), (x, end, z + 1.26), [(0.05, 0), (0.09, 0.35), (0.09, 0.6), (0.01, 1)], 14)


def stairs():
    for x, low, face, y, run in STAIRS:
        up = spring(x)
        rise = (QUARTER if low == WAIST and face > 0 else FORECASTLE if face < 0 else POOP) - low
        foot_z = low + spring(x + face * run) + 0.04
        top_z = low + rise + up + 0.03
        n = 9
        for s in SIDES:
            for k in range(1, n):
                h = foot_z + (top_z - foot_z) * k / n
                f.box("plank", (x + face * (run * (1 - k / n) + 0.06), s * y, h - 0.02), (0.27, 0.72, 0.045), 0.01, 1)
            for d in (-0.39, 0.39):
                a, b = V((x + face * (run + 0.12), s * y + d, foot_z - 0.02)), V((x + face * 0.02, s * y + d, top_z - 0.03))
                f.add("dark", *beam(a, b, 0.05, 0.26))
                p, q = a + UP * 0.92 + V((-face * 0.10, 0, 0)), V((x, s * y + d, top_z + 0.90))
                sweep_rail("oak", [p, p.lerp(q, 0.5), q], 0.09, 0.07)
                for t in (0.03, 0.36, 0.68):
                    baluster(a.lerp(b, t) + UP * 0.10, 0.84 - 0.02 * t, 0.038)


def beam(a, b, wide, tall):
    side = V((0, 1, 0))
    verts = [p + side * (u * wide / 2) + UP * (v * tall / 2) for p in (a, b) for u, v in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
    faces = [[0, 1, 2, 3], [7, 6, 5, 4], [0, 4, 5, 1], [1, 5, 6, 2], [2, 6, 7, 3], [3, 7, 4, 0]]
    normal = (verts[1] - verts[0]).cross(verts[2] - verts[0])
    return verts, faces if normal.dot(a - b) > 0 else [q[::-1] for q in faces]


def stem_and_stern():
    keel = [V((stem(z) + 0.03, 0, z)) for z in np.linspace(-DRAUGHT + 0.02, 6.5, 26)]
    front = [[V((p.x + dx, dy, p.z)) for dx, dy in ((-0.30, 0.17), (0.18, 0.13), (0.24, 0.0), (0.18, -0.13), (-0.30, -0.17))] for p in keel]
    sheet("dark", front, (0, 0, 1))
    f.box("dark", (17.42, 0, 6.65), (0.46, 0.60, 1.40), 0.04, 2)
    f.box("dark", (-1.8, 0, -DRAUGHT - 0.12), (28.4, 0.34, 0.42), 0.04, 2)
    back = [[V((post(z) + dx, dy, z)) for dx, dy in ((0.3, 0.16), (-0.12, 0.16), (-0.12, -0.16), (0.3, -0.16))] for z in np.linspace(-DRAUGHT - 0.1, 2.2, 10)]
    sheet("dark", back, (0, 0, 0))
    with f.wall((0, 0.09, 0), (1, 0, 0), UP):
        f.prism("dark", [(-15.86, -4.2), (-15.95, 2.3), (-16.45, 2.3), (-17.0, -0.6), (-17.25, -4.1)], 0, 0.18, 0.04, 2)
    for z in (-3.2, -1.6, 0.1, 1.6):
        f.box("iron", (-16.1, 0, z), (0.9, 0.36, 0.10), 0.02, 1)


def beakhead():
    """the knee of the head, its curved rails and the winged skull it carries"""
    knee = [(15.0, 0.4), (16.6, 0.2), (17.6, 1.6), (18.8, 3.6), (20.0, 5.2), (20.15, 5.75), (19.6, 5.85), (18.6, 5.0), (17.7, 4.4), (17.0, 4.3), (16.6, 4.4)]
    with f.wall((0, 0.13, 0), (1, 0, 0), UP):
        f.prism("dark", knee, 0, 0.26, 0.05, 2)
    for s in SIDES:
        for z0, y0, lift, r in ((5.35, 1.55, 0.0, 0.085), (4.35, 1.75, -0.25, 0.075), (3.45, 1.35, -0.55, 0.065)):
            x0 = 14.9
            y0 = half(x0, z0)
            line = f.curve([V((x0, s * y0, z0 + 0.45)), V((16.4, s * (y0 * 0.72), z0 - 0.22)), V((18.0, s * (y0 * 0.36), z0 - 0.12 + lift * 0.3)), V((19.75, s * 0.17, 5.45 + lift))], 10)
            f.tube("gilt" if r > 0.08 else "oak", line, r, 10)
        for t, z in ((0.25, 4.6), (0.5, 4.4), (0.75, 4.55)):
            x = lerp(15.4, 19.2, t)
            y = lerp(half(15.4, 5.0), 0.25, t ** 0.8)
            f.tube("oak", f.curve([V((x, s * y, 5.05 + 0.1 * t)), V((x + 0.05, s * y * 0.85, 4.2)), V((x + 0.05, s * 0.15, 3.3 + t * 0.9))], 6), 0.055, 8)
    for k in range(9):
        x = 16.5 + 0.34 * k
        wide = 2 * lerp(1.25, 0.2, ((x - 16.4) / 3.2) ** 0.9)
        f.box("plank", (x, 0, 4.92 + 0.055 * k), (0.10, wide, 0.06), 0.012, 1)
    skull(V((20.0, 0, 6.62)), 0.56)
    for s in SIDES:
        for row, (count, length, high) in enumerate(((8, 2.5, 6.45), (6, 1.55, 6.40))):
            for k in range(count):
                a = math.radians(150 + 8.0 * k)
                root = V((19.62 - 0.03 * k, s * (0.24 + 0.05 * row), high - 0.085 * k))
                long = length * (1 - 0.055 * k)
                tip = root + V((math.cos(a) * long, s * (0.55 + 0.06 * k), math.sin(a) * long * 0.8))
                feather(root, root.lerp(tip, 0.5) + V((0, s * (0.16 + 0.05 * row), 0.14)), tip, 0.15 - 0.03 * row)
    skull_line = f.curve([V((19.75, 0, 6.35)), V((19.75, 0, 5.8)), V((19.35, 0, 5.0))], 5)
    f.tube("gilt", skull_line, 0.21, 12)


def feather(a, b, c, wide):
    spine = f.curve([a, b, c], 6)
    n = len(spine)
    rows = []
    for i, p in enumerate(spine):
        way = (spine[min(i + 1, n - 1)] - spine[max(i - 1, 0)]).normalized()
        across = way.cross(V((0, 1, 0))).normalized()
        thick = way.cross(across).normalized()
        w = wide * (0.55 + 0.9 * math.sin(math.pi * min((i + 1) / n * 0.75 + 0.15, 1)))
        w *= 0.15 if i == n - 1 else 1
        rows.append([p + across * (w * math.cos(t)) + thick * (0.035 * math.sin(t)) for t in np.linspace(0, math.tau, 10, endpoint=False)])
    sheet("gilt", rows, spine[n // 2], closed=True)


def carved_skull(p):
    """distance to a skull about one unit in radius that looks along x"""
    x, y, z = p.x, abs(p.y), p.z
    ball = lambda cx, cy, cz, rx, ry, rz: (math.sqrt(((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 + ((z - cz) / rz) ** 2) - 1) * min(rx, ry, rz)

    def join(a, b, k):
        h = clamp(0.5 + 0.5 * (b - a) / k)
        return lerp(b, a, h) - k * h * (1 - h)

    d = ball(-0.18, 0, 0.30, 0.98, 0.76, 0.78)
    d = join(d, ball(0.52, 0.30, 0.16, 0.30, 0.36, 0.17), 0.16)
    d = join(d, ball(0.50, 0.47, -0.28, 0.27, 0.20, 0.17), 0.14)
    d = join(d, ball(0.50, 0, -0.52, 0.40, 0.33, 0.34), 0.18)
    d = join(d, ball(0.42, 0, -0.98, 0.42, 0.35, 0.19), 0.09)
    d = join(d, ball(0.06, 0.44, -0.66, 0.20, 0.10, 0.42), 0.14)
    cut = lambda a, b, k: -join(-a, b, k)
    d = cut(d, ball(0.86, 0.315, -0.06, 0.36, 0.225, 0.215), 0.07)
    d = cut(d, ball(0.88, 0.05, -0.36, 0.22, 0.085, 0.155), 0.04)
    d = cut(d, ball(0.55, 0.60, -0.52, 0.22, 0.14, 0.20), 0.10)
    d = cut(d, ball(-0.35, 0.86, -0.02, 0.45, 0.14, 0.30), 0.12)
    mouth = 0.024 - abs(z + 0.755) if x > 0.42 else -1
    if mouth > -0.02:
        d = max(d, min(mouth * 1.6, 0.05))
    if x > 0.40 and -0.96 < z < -0.60:
        around = math.atan2(y, x - 0.42) / 0.235
        d += 0.034 * max(0, 1 - abs(abs(around - round(around - 0.5) - 0.5) - 0.5) / 0.13) * clamp((0.17 - abs(z + 0.775)) / 0.05)
    return d


def skull(c, r, rings=84, sides=112, turn=0.0, front_only=False):
    """a death's head carved from one block"""
    heart = V((0.12, 0, -0.18))
    verts, faces = [], []
    ahead = V((math.cos(turn), math.sin(turn), 0))
    across = UP.cross(ahead)
    for i in range(rings + 1):
        for k in range(sides):
            a, b = math.pi * i / rings, math.tau * k / sides
            way = V((math.sin(a) * math.cos(b), math.sin(a) * math.sin(b), math.cos(a)))
            t = 1.9
            for _ in range(60):
                gap = carved_skull(heart + way * t)
                t -= gap * 0.75
                if gap < 0.003 or t < 0.05:
                    break
            p = heart + way * max(t, 0.05)
            verts.append(c + (ahead * p.x + across * p.y + UP * p.z) * r)
    for i in range(rings):
        for k in range(sides):
            q = [i * sides + k, (i + 1) * sides + k, (i + 1) * sides + (k + 1) % sides, i * sides + (k + 1) % sides]
            q = q[1:] if i == 0 else [q[0], q[1], q[3]] if i == rings - 1 else q
            if not front_only or any((verts[v] - c).dot(ahead) > -0.02 for v in q):
                faces.append(q)
    f.add("bone", verts, faces)


def shaped(c, reach, rings=18, sides=30):
    verts, faces = [], []
    for i in range(rings + 1):
        for k in range(sides):
            a, b = math.pi * i / rings, math.tau * k / sides
            d = V((math.sin(a) * math.cos(b), math.sin(a) * math.sin(b), math.cos(a)))
            verts.append(c + reach(d))
    for i in range(rings):
        for k in range(sides):
            q = [i * sides + k, (i + 1) * sides + k, (i + 1) * sides + (k + 1) % sides, i * sides + (k + 1) % sides]
            faces.append(q[1:] if i == 0 else [q[0], q[1], q[3]] if i == rings - 1 else q)
    return verts, faces


def transom():
    """the great cabin's windows and carving across the stern"""
    zs = list(np.linspace(-4.0, 9.3, 54))
    wide = lambda z: half(post(z) + 0.002, z)
    f.tube("dark", [V((post(z) + 0.01, wide(z) - 0.02, z)) for z in np.linspace(-3.6, 3.6, 40)], 0.05, 8)
    f.tube("dark", [V((post(z) + 0.01, 0.02 - wide(z), z)) for z in np.linspace(-3.6, 3.6, 40)], 0.05, 8)
    rows = [[V((post(z) - 0.10 * (1 - u * u), u * wide(z), z)) for u in np.linspace(-1, 1, 21)] for z in zs]
    sheet(lambda i: "under" if zs[i] < 0.1 else "strake" if zs[i] < 3.2 else "dark", rows, (20, 0, 5))
    top = lambda u: 9.3 + 1.15 * (1 - abs(u) ** 2.4)
    crest = [[V((post(lerp(9.3, top(u), t)) - 0.10 * (1 - u * u), u * wide(9.3) * (1 - 0.08 * t), lerp(9.3, top(u), t))) for u in np.linspace(-1, 1, 21)] for t in (0, 0.5, 1)]
    sheet("dark", crest, (20, 0, 9))
    inner = lambda z: max(half(post(z) + 0.2, z) - 0.1, 0.1)
    sheet("dark", [[V((post(z) + 0.18 - 0.10 * (1 - u * u), u * inner(z), z)) for u in np.linspace(-1, 1, 21)] for z in (7.6, 8.4, 9.3)], (-90, 0, 9))
    sheet("dark", [[p + V((0.18, 0, 0)) for p in row] for row in crest], (-90, 0, 9))
    f.tube("gilt", [p + V((0.08, 0, 0.03)) for p in crest[-1]], 0.13, 10)
    f.tube("gilt", [p + V((-0.02, 0, -0.30)) for p in crest[-1][2:-2]], 0.05, 8)
    for s in SIDES:
        f.tube("gilt", [V((post(z) - 0.02, s * (wide(z) + 0.02), z)) for z in np.linspace(3.5, 9.35, 16)], 0.10, 10)
    lean = V((post(8) - post(3), 0, 5)).normalized()
    level = lambda z: f.wall((post(z) - 0.115, 0, z), (0, -1, 0), lean)
    for z, h, n in ((4.30, 0.98, 5), (6.35, 0.98, 5)):
        with level(z):
            for k in range(n):
                u = (k - (n - 1) / 2) * 1.06
                leaded(u, 0, 0.74, h)
            for k in range(n + 1):
                u = (k - n / 2) * 1.06
                f.lathe("gilt", (u, -0.72, 0.04), (u, 0.80, 0.04), [(0.10, 0), (0.10, 0.08), (0.05, 0.14), (0.085, 0.4), (0.055, 0.8), (0.11, 0.9), (0.11, 1)], 12)
    for z in (3.45, 5.32, 7.42):
        w = wide(z) + 0.10
        f.tube("gilt", [V((post(z) - 0.20 - 0.14 * (1 - (y / w) ** 2), y, z)) for y in np.linspace(-w, w, 25)], 0.10, 10)
        f.tube("oak", [V((post(z) - 0.16 - 0.14 * (1 - (y / w) ** 2), y, z - 0.17)) for y in np.linspace(-w, w, 25)], 0.09, 8)
    with level(2.90):
        plate = lettering("CRIMSON ROSE", 0.36, 0.03, "gilt")
    with level(9.05):
        skull_plate()
        for s in SIDES:
            scroll(s * 1.45, -0.10, s, 0.60)
            scroll(s * 2.30, -0.62, s, 0.46)
    for y, z in ((0, 10.75), (-2.05, 10.25), (2.05, 10.25)):
        x = post(9.9) - 0.35
        f.tube("iron", f.curve([V((x + 0.45, y, z - 0.75)), V((x + 0.05, y, z - 0.55)), V((x, y, z - 0.25))], 6), 0.045, 8)
        lantern(V((x, y, z + 0.18)), UP, 2.1, "gilt")


def skull_plate():
    with f.wall((0, 0.12, 0.02), (0, 0, 1), (1, 0, 0)):
        skull(V((0, 0, 0)), 0.50, 60, 80, front_only=True)
    for s in SIDES:
        f.rod("bone", (-s * 0.95, -0.55, 0.05), (s * 0.95, 0.62, 0.05), 0.065, 12)
        for x, y in ((-s * 0.95, -0.55), (s * 0.95, 0.62)):
            for d in (-0.07, 0.07):
                f.add("bone", *shaped(V((x + d, y - d * (1 if x * y > 0 else -1), 0.06)), lambda v: v * 0.10, 8, 12))


def scroll(u, v, s, r):
    pts = [V((u + s * r * math.exp(-0.20 * a) * math.cos(a), v + r * math.exp(-0.20 * a) * math.sin(a), 0.05)) for a in np.linspace(0, 9.0, 46)]
    f.tube("gilt", pts, 0.055 * r / 0.5, 8)


def quarter_galleries():
    """glazed balconies on the ship's quarters"""
    for s in SIDES:
        x0, x1 = -16.75, -13.6
        out = lambda x: 0.62 * max(math.sin(math.pi * clamp((x - x0) / (x1 - x0))), 0.0) ** 0.45
        xs = stations(x0, x1, 22)
        steps = [("dark", 3.0, 0.02), ("dark", 3.55, 0.70), ("gilt", 3.95, 1.0), ("gilt", 4.10, 1.0), ("dark", 4.12, 0.95), ("dark", 5.75, 0.95), ("gilt", 5.78, 1.08), ("gilt", 5.92, 1.08), ("wale", 5.95, 1.04), ("wale", 6.5, 0.72), ("gilt", 6.62, 0.62), ("gilt", 6.72, 0.60), ("wale", 6.74, 0.50), ("wale", 7.0, 0.22), ("wale", 7.12, -0.06)]
        z_at = lambda x, z: z + spring(x) - spring(-15)
        rows = [[V((x, s * (half(max(x, post(z_at(x, z)) + 0.01), z_at(x, z)) - 0.04 + out(x) * k), z_at(x, z))) for x in xs] for _, z, k in steps]
        sheet(lambda i: steps[i][0], rows, (-15, 0, 5))
        for x in (-16.05, -15.17, -14.3):
            p = lambda x_, z=4.95: V((x_, s * (half(x_, z) - 0.04 + out(x_) * 0.95), z))
            way = (p(x + 0.1) - p(x - 0.1)).normalized()
            up = (p(x, 5.4) - p(x, 4.5)).normalized()
            n = (way.cross(up) if way.cross(up).y * s > 0 else up.cross(way)).normalized()
            with f.wall(p(x) + n * 0.02, up.cross(n), up):
                leaded(0, 0, 0.60, 1.05)


def guns():
    """the broadside, run out through open ports"""
    for s in SIDES:
        for x in PORTS:
            z = 1.98 + spring(x)
            with on_side(x, z, s, 0.0):
                f.surround("oak", (0, 0, 0), 0.92, 0.84, 0.03, [(0.0, -0.05), (0.0, 0.10), (0.10, 0.10), (0.10, -0.02)], 3)
                f.box("bore", (0, 0, 0.0), (0.94, 0.86, 0.05), 0.01, 1)
                cannon((0, -0.02, 0.0), (0, 0.02, 1), 1.0)
                with f.turned((0, 0.50, 0.11), "X", 74):
                    f.box("strake", (0, 0.44, 0.035), (0.94, 0.88, 0.07), 0.015, 2)
                    f.box("blood", (0, 0.44, -0.012), (0.88, 0.82, 0.03), 0.01, 1)
                    for u in (-0.28, 0.28):
                        f.box("iron", (u, 0.34, 0.078), (0.07, 0.66, 0.018), 0.005, 1)
                for u in (-0.36, 0.36):
                    f.tube("rope", [V((u * 0.8, 0.77, 0.86)), V((u * 0.9, 1.25, 0.04))], 0.014, 6)
        for x in (6.3, 3.6, -2.6):
            deck_gun(x, s)
        for x in (-6.4, -10.3, 12.8):
            z = rail_at(x) + 0.10
            y = s * (half(x, z) - 0.10)
            f.lathe("iron", (x, y, z), (x, y, z + 0.30), [(0.05, 0), (0.035, 0.4), (0.055, 0.8), (0.03, 1)], 10)
            f.lathe("bronze", (x, y - s * 0.42, z + 0.30), (x, y + s * 0.52, z + 0.36), [(0.03, 0), (0.055, 0.05), (0.075, 0.12), (0.075, 0.4), (0.055, 0.45), (0.045, 0.92), (0.062, 0.95), (0.058, 1)], 16)


def cannon(p, way, big=1.0):
    p, way = V(p), V(way).normalized()
    f.lathe("iron", p - way * 0.3, p + way * 0.98 * big, [(0.20 * big, 0), (0.185 * big, 0.45), (0.20 * big, 0.47), (0.20 * big, 0.51), (0.172 * big, 0.54), (0.150 * big, 0.88), (0.165 * big, 0.9), (0.15 * big, 1)], 26)
    muzzle(p + way * 0.96 * big, p + way * 1.16 * big, 0.185 * big, 0.092 * big, "iron", 26)


def deck_gun(x, s):
    """a gun on its truck carriage in the waist"""
    z = WAIST + spring(x) + 0.04
    out = half(x, z + 0.6)
    y = s * (out - 0.78)
    with f.wall((x, y, z), (s, 0, 0), UP):
        for u in (-0.24, 0.24):
            f.box("blood", (u, 0.36, -0.15), (0.09, 0.34, 1.15), 0.02, 2)
            f.box("blood", (u, 0.52, 0.12), (0.09, 0.24, 0.55), 0.02, 2)
            for d in (-0.50, 0.28):
                f.lathe("dark", (u * 1.42, 0.15, d), (u * 1.42 + 0.09 * (1 if u > 0 else -1), 0.15, d), [(0.15, 0), (0.15, 0.9), (0.13, 1)], 18)
        for d in (-0.50, 0.28):
            f.box("blood", (0, 0.17, d), (0.62, 0.10, 0.12), 0.02, 1)
        f.lathe("iron", (0, 0.66, -0.95), (0, 0.68, 1.02), [(0.03, 0), (0.07, 0.02), (0.045, 0.05), (0.17, 0.09), (0.19, 0.12), (0.18, 0.40), (0.195, 0.42), (0.17, 0.46), (0.14, 0.92), (0.165, 0.96), (0.15, 1)], 24)
        muzzle((0, 0.68, 1.0), (0, 0.685, 1.18), 0.165, 0.08, "iron", 24)
        f.rod("iron", (-0.33, 0.66, 0.05), (0.33, 0.66, 0.05), 0.055, 12)
        for u in (-1, 1):
            f.cable("rope", [(u * 0.10, 0.62, -0.90), (u * 0.55, 0.30, -0.55), (u * 0.62, 0.55, 0.30), (u * 0.70, 0.62, 0.55)], 0.022, 6, 7)
        for k in range(3):
            f.add("iron", *shaped(V((0.78 + 0.0, 0.07, -0.2 + 0.19 * k)), lambda v: v * 0.088, 8, 14))


def masts():
    for name, (x, top, second, third) in MASTS.items():
        foot = deck(x)
        r = 0.30 if name != "mizzen" else 0.22
        f.lathe("mast", (x, 0, foot - 0.05), (x, 0, top + 1.9), [(r * 1.05, 0), (r * 1.08, 0.3), (r * 0.92, 0.8), (r * 0.72, 0.86), (r * 0.70, 1)], 26)
        f.lathe("dark", (x, 0, foot), (x, 0, foot + 0.30), [(r * 1.65, 0), (r * 1.6, 0.5), (r * 1.12, 1)], 26)
        for h in np.arange(foot + 1.4, top - 0.5, 1.15):
            f.lathe("rope", (x, 0, h), (x, 0, h + 0.16), [(r * 1.04, 0), (r * 1.18, 0.12), (r * 1.18, 0.88), (r * 1.04, 1)], 24)
        f.lathe("dark", (x, 0, top - 0.10), (x, 0, top + 0.06), [(1.12, 0), (1.22, 0.3), (1.22, 1)], 30)
        for k in range(12):
            a = math.tau * k / 12
            f.box("dark", (x + 0.62 * math.cos(a), 0.62 * math.sin(a), top - 0.14), (0.10, 0.10, 0.10), 0.02, 1)
        for k in range(16):
            a = math.tau * k / 16
            baluster(V((x + 1.14 * math.cos(a), 1.14 * math.sin(a), top + 0.05)), 0.72, 0.032, "dark")
        f.torus("dark", (x, 0, top + 0.80), (0, 0, 1), 1.14, 0.045, 48, 8)
        for s in SIDES:
            f.box("dark", (x + 0.12, s * 0.20, top - 0.26), (1.5, 0.12, 0.26), 0.03, 1)
        ahead = x + r * 1.5 + 0.06
        f.lathe("mast", (ahead, 0, top - 0.55), (ahead, 0, second + 1.2), [(r * 0.70, 0), (r * 0.70, 0.25), (r * 0.50, 0.93), (r * 0.42, 1)], 20)
        f.box("dark", (x + r * 0.75, 0, top + 1.75), (r * 3.6, r * 2.1, 0.22), 0.04, 2)
        if third > second:
            f.box("dark", (ahead + 0.05, 0, second), (0.62, 0.10, 0.10), 0.02, 1)
            for d in (-0.16, 0.24):
                f.box("dark", (ahead + d, 0, second + 0.06), (0.08, 1.5, 0.07), 0.02, 1)
            f.lathe("mast", (ahead + r * 0.95, 0, second - 0.35), (ahead + r * 0.95, 0, third), [(r * 0.42, 0), (r * 0.40, 0.4), (r * 0.24, 1)], 16)
            f.box("dark", (ahead + r * 0.45, 0, second + 1.05), (r * 2.5, r * 1.3, 0.16), 0.03, 1)
            tip = V((ahead + r * 0.95, 0, third))
        else:
            tip = V((ahead, 0, second + 1.2))
        f.lathe("gilt", tip, tip + UP * 0.22, [(0.10, 0), (0.14, 0.4), (0.12, 0.8), (0.01, 1)], 16)
    a, b = V((13.2, 0, 5.75)), V((25.6, 0, 10.6))
    f.lathe("mast", a, b, [(0.30, 0), (0.29, 0.4), (0.20, 0.72), (0.12, 1)], 24)
    for t in (0.22, 0.27, 0.60, 0.64):
        way = (b - a).normalized()
        f.lathe("rope", a.lerp(b, t), a.lerp(b, t) + way * 0.16, [(0.27, 0), (0.33, 0.1), (0.33, 0.9), (0.27, 1)], 22)


def shroud_gang(low, high, lift, r=0.026, rungs=0.40, deadeyes=True):
    """a fan of shrouds with ratlines, `low` and `high` being matching ends"""
    for a, b in zip(low, high):
        f.tube("tarred", [a, b], r, 6)
        if deadeyes:
            way = (b - a).normalized()
            for d in (0.05, 0.62):
                p = a + way * d
                n = way.cross(V((1, 0, 0))).normalized()
                f.lathe("dark", p - n * 0.045, p + n * 0.045, [(0.075, 0), (0.10, 0.3), (0.10, 0.7), (0.075, 1)], 14)
            for d in (-0.04, 0, 0.04):
                f.tube("rope", [a + way * 0.05 + V((d, 0, 0)), a + way * 0.62 + V((d, 0, 0))], 0.009, 5)
    tall = high[0].z - low[0].z
    n = int((tall - 1.0) / rungs)
    for k in range(n):
        t = (0.85 + rungs * k) / tall
        line = [a.lerp(b, t) for a, b in zip(low, high)]
        dip = [p.lerp(q, 0.5) - UP * 0.025 for p, q in zip(line, line[1:])]
        f.tube("tarred", [p for pair in zip(line, dip) for p in pair] + line[-1:], 0.011, 4)


def standing_rigging():
    for name, (x, top, second, third) in MASTS.items():
        count = {"fore": 6, "main": 7, "mizzen": 4}[name]
        for s in SIDES:
            xs = [x - 0.15 - 0.62 * k for k in range(count)]
            z = min(rail_at(q) for q in xs) - 0.45
            ledge = [V((q, s * (half(q, z) + 0.36), z)) for q in xs]
            plank_along(ledge, s)
            for p in ledge:
                q = V((p.x, s * (half(p.x, z - 1.15) + 0.10), z - 1.15))
                f.tube("iron", [p, q], 0.022, 6)
            low = [p + V((0, s * -0.02, 0.06)) for p in ledge]
            high = [V((x - 0.10 + 0.05 * (count / 2 - k), s * 0.24, top - 0.22)) for k in range(count)]
            shroud_gang(low, high, 0)
            low2 = [V((x + 0.55 - 0.42 * k, s * 1.12, top + 0.05)) for k in range(4 if count > 4 else 3)]
            ahead = x + (0.45 if name != "mizzen" else 0.33) + 0.06
            shroud_gang(low2, [V((ahead, s * 0.10, second - 0.12)) for _ in low2], 0, 0.018, 0.40, False)
            if third > second:
                f.tube("tarred", [V((ahead + 0.24, s * 0.74, second + 0.10)), V((ahead + 0.28, s * 0.04, third - 0.5))], 0.013, 5)
                back = V((x - 4.6 if name == "main" else x - 4.2, 0, 0))
                z2 = rail_at(back.x) - 0.1
                f.tube("tarred", [V((ahead, s * 0.08, second)), V((back.x, s * (half(back.x, z2) + 0.05), z2))], 0.016, 5)
                f.tube("tarred", [V((ahead + 0.28, s * 0.05, third - 0.4)), V((back.x - 0.5, s * (half(back.x - 0.5, z2) + 0.05), z2))], 0.013, 5)
    slack = lambda a, b, r: f.tube("tarred", [a.lerp(b, t) - UP * (4 * 0.012 * (b - a).length * t * (1 - t)) for t in np.linspace(0, 1, 14)], r, 6)
    for a, b, r in (((10.9, 0, 13.5), (17.8, 0, 7.55), 0.040), ((10.95, 0, 22.4), (22.0, 0, 9.2), 0.026), ((11.2, 0, 29.0), (25.3, 0, 10.5), 0.018), ((0.3, 0, 14.7), (10.34, 0, 8.5), 0.042), ((0.5, 0, 24.4), (10.4, 0, 14.6), 0.026), ((0.8, 0, 32.0), (10.9, 0, 23.0), 0.018), ((-12.6, 0, 14.2), (-0.3, 0, 6.3), 0.032), ((-12.5, 0, 21.4), (-0.2, 0, 15.6), 0.020)):
        slack(V(a), V(b), r)
    slack(V((24.8, 0, 10.2)), V((17.9, 0, 2.2)), 0.034)


def plank_along(points, s):
    """a shelf standing out from the side as far as the given points"""
    ends = [points[0] + V((0.35, 0, 0))] + points + [points[-1] - V((0.35, 0, 0))]
    rows = []
    for p in ends:
        inner = V((p.x, s * (half(p.x, p.z) - 0.02), p.z))
        rows.append([inner + UP * 0.05, p + V((0, s * 0.06, 0.05)), p + V((0, s * 0.06, -0.05)), inner - UP * 0.05])
    middle = sum((p for row in rows for p in row), V((0, 0, 0))) / (4 * len(rows))
    sheet("dark", rows, middle, closed=True)
    for row in (rows[0], rows[-1]):
        normal = (row[1] - row[0]).cross(row[2] - row[0])
        f.add("dark", row, [[0, 1, 2, 3] if normal.dot(row[0] - middle) > 0 else [3, 2, 1, 0]])


def grating(x, y, z, long, wide):
    for s in SIDES:
        f.box("oak", (x, y + s * (wide / 2 + 0.06), z + 0.12), (long + 0.24, 0.14, 0.26), 0.02, 2)
        f.box("oak", (x + s * (long / 2 + 0.06), y, z + 0.12), (0.14, wide + 0.24, 0.26), 0.02, 2)
    f.box("bore", (x, y, z + 0.10), (long, wide, 0.02), 0.002, 1)
    for k in range(1, round(long / 0.14)):
        f.box("plank", (x - long / 2 + 0.14 * k, y, z + 0.19), (0.05, wide, 0.05), 0.005, 1)
    for k in range(1, round(wide / 0.14)):
        f.box("plank", (x, y - wide / 2 + 0.14 * k, z + 0.195), (long, 0.05, 0.05), 0.005, 1)


def deck_furniture():
    for x, long, wide in ((6.2, 1.9, 1.7), (3.4, 2.2, 1.9), (-2.4, 1.2, 1.7)):
        grating(x, 0, deck(x) + 0.05, long, wide)
    x = 13.0
    z = deck(x) + 0.05
    f.lathe("oak", (x, 0, z), (x, 0, z + 1.12), [(0.52, 0), (0.52, 0.06), (0.26, 0.12), (0.22, 0.55), (0.30, 0.72), (0.40, 0.74), (0.40, 0.95), (0.30, 1)], 26)
    for k in range(8):
        a = math.tau * k / 8 + 0.2
        d = V((math.cos(a), math.sin(a), 0))
        f.box("dark", V((x, 0, z + 0.45)) + d * 0.26, (0.10, 0.10, 0.70), 0.02, 1)
        f.rod("mast", V((x, 0, z + 0.94)) + d * 0.3, V((x, 0, z + 0.94)) + d * 1.35, 0.038, 10)
    x = 8.95
    z = deck(x) + 0.05
    for s in SIDES:
        f.lathe("oak", (x, s * 0.42, z), (x, s * 0.42, z + 1.75), [(0.09, 0), (0.09, 0.1), (0.055, 0.2), (0.075, 0.6), (0.06, 0.92), (0.09, 1)], 14)
    f.box("oak", (x, 0, z + 1.80), (0.24, 1.15, 0.12), 0.03, 2)
    f.lathe("bronze", (x, 0, z + 1.70), (x, 0, z + 1.30), [(0.03, 0), (0.12, 0.08), (0.15, 0.3), (0.17, 0.7), (0.235, 0.95), (0.23, 1)], 30)
    f.cable("rope", [(x, 0, z + 1.34), (x, 0, z + 1.12), (x + 0.01, 0, z + 0.92)], 0.014, 5, 6)
    for x, y, r in ((7.55, 3.0, 0.27), (7.55, -3.05, 0.27), (7.0, 3.35, 0.27), (-4.05, 3.75, 0.27), (-4.05, -3.72, 0.27), (-3.45, -3.95, 0.25)):
        barrel(V((x, y, deck(x) + 0.05)), r)
    chest(V((-10.3, -2.1, deck(-10.3) + 0.05)))
    chest(V((-10.4, 2.15, deck(-10.4) + 0.05)), 20)
    for x, y in ((8.0, 1.25), (-1.2, 2.6), (-1.0, -2.7), (11.7, 1.6), (11.6, -1.7), (-6.6, 1.9), (-6.7, -2.0), (-14.6, 1.6), (-14.7, -1.5)):
        coil(V((x, y, deck(x) + 0.06)))
    for name, (x, *_rest) in MASTS.items():
        z = deck(x) + 0.05
        for s in SIDES:
            f.box("oak", (x + 0.62, s * 0.62, z + 0.55), (0.13, 0.13, 1.1), 0.02, 2)
        f.box("oak", (x + 0.62, 0, z + 0.92), (0.16, 1.7, 0.12), 0.02, 2)
        for k in range(8):
            pin(V((x + 0.62, -0.72 + 0.206 * k, z + 0.92)))
        for k in (0, 2, 3, 5, 7):
            hank(V((x + 0.74, -0.72 + 0.206 * k, z + 0.86)))
        for s in SIDES:
            for k in range(6):
                q = x - 0.7 - 0.55 * k
                if any(abs(q - g) < 0.55 for g in (6.3, 3.6, -2.6)) and name == "main":
                    continue
                y = half(q, rail_at(q)) - 0.34
                f.box("oak", (q, s * y, rail_at(q) - 0.18), (0.56, 0.12, 0.07), 0.01, 1)
                pin(V((q, s * y, rail_at(q) - 0.18)))
                hank(V((q, s * (y - 0.07), rail_at(q) - 0.26)))


def pin(p):
    f.lathe("mast", p - UP * 0.17, p + UP * 0.18, [(0.012, 0), (0.016, 0.5), (0.026, 0.55), (0.024, 0.85), (0.008, 1)], 9)


def hank(p):
    for k in range(3):
        f.torus("rope", p + V((0.012 * k, 0.01 * (k - 1), -0.20 - 0.015 * k)), (1, 0.12 * (k - 1), 0), 0.085 + 0.010 * k, 0.016, 18, 6, 2.3)


def coil(p):
    pts = []
    for k in range(5):
        for a in np.linspace(0, math.tau, 26, endpoint=False):
            r = 0.30 - 0.018 * k
            pts.append(p + V((r * math.cos(a), r * math.sin(a), 0.028 + 0.050 * (k + a / math.tau))))
    f.tube("rope", pts, 0.028, 7)


def barrel(p, r):
    f.lathe("oak", p, p + UP * r * 2.9, [(r * 0.80, 0), (r * 0.94, 0.2), (r, 0.5), (r * 0.94, 0.8), (r * 0.80, 1)], 26)
    for t in (0.05, 0.27, 0.73, 0.95):
        k = r * (0.80 + 0.20 * math.sin(math.pi * t)) + 0.006
        f.lathe("iron", p + UP * r * 2.9 * (t - 0.02), p + UP * r * 2.9 * (t + 0.02), [(k, 0), (k + 0.004, 0.5), (k, 1)], 26)


def chest(p, turn=-15):
    with f.turned(p, "Z", turn):
        f.box("dark", (0, 0, 0.24), (0.56, 0.95, 0.44), 0.02, 2)
        lid = [[V((0.28 * math.cos(a), y, 0.47 + 0.20 * math.sin(a))) for a in np.linspace(0, math.pi, 12)] for y in (-0.475, 0.475)]
        sheet("dark", lid, (0, 0, 0.3))
        for y in (-0.475, 0.475):
            ring = [V((0.28 * math.cos(a), y, 0.47 + 0.20 * math.sin(a))) for a in np.linspace(0, math.pi, 12)]
            f.add("dark", ring, [list(range(12)) if y < 0 else list(range(12))[::-1]])
        for y in (-0.33, 0, 0.33):
            f.tube("iron", [V((0.29, y, 0.03)), V((0.292, y, 0.46))] + [V((0.292 * math.cos(a), y, 0.47 + 0.212 * math.sin(a))) for a in np.linspace(0.1, math.pi - 0.1, 12)] + [V((-0.292, y, 0.46)), V((-0.29, y, 0.03))], 0.016, 6)
        f.box("gilt", (0.30, 0, 0.42), (0.03, 0.13, 0.17), 0.012, 2)


def helm():
    steering_wheel(WHEEL)
    x = WHEEL.x
    z = deck(x) + 0.04
    for d in (0.16, 0.95):
        f.box("oak", (x + d, 0, z + 0.60), (0.14, 0.26, 1.24), 0.03, 2)
        f.box("oak", (x + d, 0, z + 0.05), (0.22, 0.70, 0.12), 0.03, 2)
    f.lathe("oak", (x + 0.10, 0, WHEEL.z), (x + 1.02, 0, WHEEL.z), [(0.06, 0), (0.06, 0.12), (0.17, 0.14), (0.17, 0.84), (0.06, 0.86), (0.06, 1)], 24)
    for k in range(7):
        f.torus("rope", (x + 0.30 + 0.075 * k, 0, WHEEL.z), (1, 0, 0), 0.185, 0.026, 30, 7)
    x = -7.35
    z = deck(x) + 0.04
    f.box("oak", (x, 0, z + 0.55), (0.52, 1.05, 1.10), 0.04, 2)
    f.box("dark", (x, 0, z + 1.14), (0.62, 1.15, 0.09), 0.03, 2)
    with f.wall((x - 0.262, 0, z + 0.72), (0, -1, 0), UP):
        for u in (-0.30, 0.30):
            f.surround("gilt", (u, 0, 0), 0.34, 0.38, 0.03, [(0.0, 0.0), (0.0, 0.02), (0.03, 0.02), (0.03, 0.0)], 3)
            f.box("bore", (u, 0, 0.004), (0.34, 0.38, 0.01), 0.002, 1)
        f.box("lamp", (0, 0, 0.004), (0.14, 0.30, 0.02), 0.01, 1)
        for u in (-0.30, 0.30):
            f.lathe("bronze", (u, -0.13, -0.03), (u, 0.02, 0.02), [(0.13, 0), (0.14, 0.6), (0.14, 1)], 26)
            f.torus("bronze", (u, 0.0, 0.02), (0, 0.9, 0.4), 0.13, 0.012, 34, 8)


def anchors():
    for s in SIDES:
        against = lambda x, z, off: V((x, s * (half(x, z) + off), z))
        top, foot = against(14.3, 5.55, 0.24), against(13.75, 3.35, 0.30)
        f.lathe("iron", top, foot, [(0.07, 0), (0.09, 0.3), (0.12, 0.95), (0.13, 1)], 12)
        way = (foot - top).normalized()
        side = (against(14.4, 3.6, 0) - against(13.1, 3.6, 0)).normalized()
        arms = [foot - way * (1.05 * (1 - math.cos(a))) + side * (1.15 * math.sin(a)) for a in np.linspace(-1.15, 1.15, 17)]
        f.tube("iron", arms, 0.10, 10)
        for end, before in ((arms[0], arms[2]), (arms[-1], arms[-3])):
            d = (end - before).normalized()
            f.lathe("iron", end - d * 0.42, end + d * 0.14, [(0.05, 0), (0.24, 0.45), (0.20, 0.6), (0.01, 1)], 4)
        f.lathe("dark", top - way * -0.12 + V((0, -s * 0.0, 0)) + side * 1.05, top + way * 0.12 - side * 1.05, [(0.07, 0), (0.13, 0.45), (0.13, 0.55), (0.07, 1)], 8)
        f.torus("iron", top - way * 0.17, side, 0.16, 0.035, 24, 8)
        head = V((14.6, s * (half(14.6, 5.8) + 0.75), 6.35))
        f.add("dark", *beam(V((13.7, s * (half(13.9, 6.0) - 0.6), 6.05)), head, 0.24, 0.26))
        f.tube("rope", [head - UP * 0.1, top - way * 0.25], 0.03, 7)


VIEWS = {
    "bow": ((34, 24, 11), (4, 0, 8), 34), "side": ((0, 66, 14), (1, 0, 13), 34), "stern": ((-36, 14, 10), (-8, 0, 8), 40), "deck": ((-15.6, 3.0, 13.4), (4, -0.6, 5.0), 24),
    "anchor": ((19, 17, 6), (12.8, 3, 3.6), 45), "head": ((26, 8.5, 8), (17.5, 0, 6), 42), "waist": ((7.8, -1.6, 7.6), (-6, 1.0, 4.6), 22), "helm": ((-10.75, 0, 7.1), (-4, 0, 6.5), 20), "gallery": ((-25, 7, 7), (-16.5, 0, 6.4), 40),
}
PARTS = (hull, bulwarks, decks, balustrades, stairs, stem_and_stern, beakhead, transom, quarter_galleries, guns, masts, standing_rigging, deck_furniture, helm, anchors)


def picture_it(names):
    assemble("galleon", PARTS, COLOURS, {})
    use_gpu(24)
    scene = bpy.context.scene
    scene.view_settings.view_transform = "AgX"
    scene.world = bpy.data.worlds.new("sky")
    scene.world.use_nodes = True
    scene.world.node_tree.nodes["Background"].inputs[0].default_value = (0.55, 0.70, 0.88, 1)
    scene.world.node_tree.nodes["Background"].inputs[1].default_value = 1.0
    sun = bpy.data.objects.new("sun", bpy.data.lights.new("sun", "SUN"))
    sun.data.energy, sun.data.angle, sun.rotation_euler = 4.5, 0.01, (-0.75, 0.25, 0.25)
    scene.collection.objects.link(sun)
    bpy.ops.mesh.primitive_plane_add(size=900)
    bpy.context.object.data.materials.append(material("sea", (0.004, 0.022, 0.034), 0.15))
    for name in names:
        eye, to, lens = VIEWS[name]
        look(f"ga-{name}", eye, to, lens, (1300, 900), 0.7)


if __name__ == "__main__":
    mode = sys.argv[sys.argv.index("--") + 1]
    if mode == "look":
        picture_it(sys.argv[sys.argv.index("--") + 2:] or list(VIEWS))
    else:
        room.walls = {}
        bake("galleon", PARTS, mode, {}, [], COLOURS, {})
