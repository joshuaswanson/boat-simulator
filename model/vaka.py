"""Builds the double-hulled voyaging canoe, bakes its light and writes /tmp/lv1/vaka-raw.glb.
Run: blender -b --factory-startup --python vaka.py -- [look|draft|final] [view…]"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from longship import along, board, skin_of, taper
from motoryacht_kit import *
from room_bake import assemble, bake, look
from vaka_lines import AFT, APART, BEAMS, BEAM_R, BEAM_Z, DECK, FORE, HALF, HUT, MASTS, SIDE, STEER, breadth, clamp, keel, lerp, sheer

SHEET = 32
KOA, PALE, CORD, STRAW = ((0.16, 0.075, 0.034), 0.55), ((0.33, 0.21, 0.115), 0.7), ((0.30, 0.20, 0.10), 0.95), ((0.40, 0.29, 0.14), 1.0)
LOOSE_LOOKS = {"husk": ((0.22, 0.12, 0.05), 0.95), "green": ((0.13, 0.22, 0.04), 0.5), "gourd": ((0.36, 0.18, 0.05), 0.4), "cord": CORD, "basket": ((0.36, 0.25, 0.12), 0.95), "mat": ((0.42, 0.31, 0.16), 0.95), "taro": ((0.17, 0.10, 0.06), 0.95), "banana": ((0.55, 0.40, 0.03), 0.5)}
COLOURS = {
    "hull": KOA, "strake": KOA, "cap": KOA, "cover": PALE, "manu": KOA, "beam": PALE, "deck": PALE, "pole": PALE, "mast": PALE, "carved": KOA, "cord": CORD, "thatch": STRAW, "eaves": STRAW, "woven": ((0.38, 0.27, 0.13), 0.95), "floormat": ((0.42, 0.31, 0.16), 0.95),
    "steer": PALE, "steercord": CORD, "drum": KOA, "drumskin": ((0.50, 0.40, 0.27), 0.7), "stone": ((0.11, 0.11, 0.11), 0.9), "shell": ((0.75, 0.58, 0.42), 0.3), "paddle": ((0.28, 0.14, 0.06), 0.5), "feather": ((0.42, 0.02, 0.012), 0.95),
    "cockbody": ((0.30, 0.11, 0.02), 0.7), "cocktail": ((0.01, 0.045, 0.035), 0.4), "cockwing": ((0.12, 0.035, 0.01), 0.6), "cocklegs": ((0.60, 0.40, 0.05), 0.6), "cockhead": ((0.50, 0.22, 0.03), 0.7), "cockcomb": ((0.60, 0.015, 0.01), 0.5), "cockbeak": ((0.60, 0.42, 0.08), 0.5), "cockeye": ((0.02, 0.01, 0.005), 0.1),
    **{f"loose{n}{look}": colour for n in range(16) for look, colour in LOOSE_LOOKS.items()},
}
SIDES = (-1, 1)
STRAKE = 0.36


def shell(x, side, outer, z, proud=0.0):
    """a point on the skin of the hull on this side, on its outer or inner face"""
    return V((x, side * (APART + outer * (breadth(x, z) + proud)), z))


def sheet(mat, rows, spots, flip):
    """a grid whose uv is metres along the canoe and metres down from the gunwale"""
    n, m = len(rows), len(rows[0])
    quads = [[i * m + k, i * m + k + 1, (i + 1) * m + k + 1, (i + 1) * m + k] for i in range(n - 1) for k in range(m - 1)]
    uvs = [[(spots[a][b][0] / SHEET + 0.5, spots[a][b][1] / SHEET) for a, b in ((i, k), (i, k + 1), (i + 1, k + 1), (i + 1, k))] for i in range(n - 1) for k in range(m - 1)]
    if flip:
        quads, uvs = [q[::-1] for q in quads], [q[::-1] for q in uvs]
    f.add(mat, [p for row in rows for p in row], quads, uvs)


def stations(n):
    return [HALF * math.copysign(1 - (1 - abs(t)) ** 1.35, t) for t in np.linspace(-0.9999, 0.9999, n)]


def hulls():
    xs = stations(150)
    for side in SIDES:
        for outer in SIDES:
            rows, spots, lifted, marks = [], [], [], []
            for x in xs:
                low, high = keel(x), sheer(x)
                rows.append([shell(x, side, outer, lerp(low, high, t ** 1.6)) for t in np.linspace(0, 1, 26)])
                spots.append([(x, high - p.z + 1) for p in rows[-1]])
                deep = min(STRAKE, (high - low) * 0.55)
                heights = [high - deep - 0.012, high - deep, *(high - deep * (1 - t) for t in np.linspace(0.06, 1, 8))]
                ring = [shell(x, side, outer, z, proud) for z, proud in zip(heights, (0.0, 0.026, *[0.034] * 8))]
                lifted.append(ring)
                marks.append([(x, (high - p.z) * STRAKE / deep) for p in ring])
            sheet("hull", rows, spots, side * outer < 0)
            sheet("strake", lifted, marks, side * outer < 0)
        for outer in SIDES:
            rows = [[shell(x, side, outer, sheer(x), 0.020) + V((0, a, b)) for a, b in ((-0.050, -0.012), (-0.050, 0.030), (-0.028, 0.048), (0.028, 0.048), (0.050, 0.030), (0.050, -0.012))] for x in xs[1:-1]]
            skin_of("cap", rows, lambda c: V((c.x, side * (APART + outer * breadth(c.x, sheer(c.x))), sheer(c.x) + 0.01)), closed=True)


def covers():
    for side in SIDES:
        xs = stations(110)[2:-2]
        rows, spots = [], []
        for x in xs:
            crown = 0.05 + 0.07 * clamp((abs(x) - 6.5) / 3)
            row = [V((x, side * APART + t * breadth(x, sheer(x)), sheer(x) - 0.02 + crown * (1 - t * t))) for t in np.linspace(-1, 1, 11)]
            rows.append(row)
            spots.append([(x, p.y - side * APART + 2) for p in row])
        sheet("cover", rows, spots, True)
        for a, b in zip(BEAMS, BEAMS[1:]):
            for t in (0.3, 0.7):
                x = lerp(a, b, t)
                wide, z = breadth(x, sheer(x)) - 0.03, sheer(x) + 0.035
                board("carved", (x, side * APART - wide, z + 0.012), (x, side * APART + wide, z + 0.012), 0.075, 0.032, edge_=0.01)


def stitches():
    """the cord that sews each wash strake to the dugout under it"""
    for side in SIDES:
        for outer in SIDES:
            for x in np.arange(-8.4, 8.41, 0.42):
                z = sheer(x) - min(STRAKE, (sheer(x) - keel(x)) * 0.55)
                for lean in (-1, 1):
                    a, b, c = (shell(x + dx * lean, side, outer, z + dz, proud) for dx, dz, proud in ((-0.055, -0.075, 0.006), (0.0, 0.002, 0.046), (0.055, 0.075, 0.040)))
                    f.tube("cord", f.curve([shell(a.x, side, outer, a.z, -0.02), a, b, c, shell(c.x, side, outer, c.z, 0.0)], 2), 0.0095, 5)


def prows():
    for side in SIDES:
        for sign, path in ((1, [(8.9, 1.70, 0.16), (9.8, 2.10, 0.20), (10.5, 2.64, 0.19), (11.0, 3.20, 0.17), (11.34, 3.74, 0.15), (11.55, 4.22, 0.132), (11.65, 4.56, 0.118), (11.665, 4.63, 0.09), (11.67, 4.66, 0.02)]),
                           (-1, [(8.9, 1.80, 0.16), (9.8, 2.28, 0.20), (10.4, 2.84, 0.19), (10.82, 3.46, 0.17), (11.10, 4.12, 0.15), (11.26, 4.74, 0.132), (11.32, 5.18, 0.118), (11.325, 5.25, 0.09), (11.327, 5.28, 0.02)])):
            spine, girth = along([(sign * x, side * APART, z, r) for x, z, r in path], 9)
            taper("manu", spine, girth, 14, 0.62)
            for x, z in ((10.15, 2.36), (10.32, 2.52)) if sign > 0 else ((10.10, 2.56), (10.26, 2.73)):
                for k in range(3):
                    f.torus("cord", (sign * (x + 0.035 * k), side * APART, z + 0.032 * k), (0.72 * sign, 0, 0.7), 0.20, 0.012, 22, 5, 0.72)
            tip = V((sign * path[-4][0], side * APART, path[-4][1]))
            for k in range(26):
                a = 2.4 * k
                sway = V((0.05 * math.sin(k * 1.9), 0.09 * math.cos(a), 0))
                f.tube("feather", f.curve([tip + V((sign * 0.10, 0.02 * math.cos(a), 0)), tip + V((sign * 0.20, 0, -0.10)) + sway, tip + V((sign * 0.19, 0, -0.34 - 0.012 * (k % 9))) + sway * 1.5], 3), 0.009, 4)


def lash_over(x, y, low, turns=5, r=BEAM_R):
    """cord passed over a beam and down both of its sides to the strake"""
    for k in range(turns):
        at = y + (k - (turns - 1) / 2) * 0.0225
        arc = [V((x + (r + 0.012) * math.cos(a), at, BEAM_Z + (r + 0.012) * math.sin(a))) for a in np.linspace(math.pi, 0, 8)]
        f.tube("cord", [V((x - 0.075, y, low)), *arc, V((x + 0.075, y, low))], 0.0105, 5)
    for z in (0.35, 0.5, 0.65):
        f.tube("cord", [V((x + 0.090 * math.cos(a), y + 0.066 * math.sin(a), lerp(low, BEAM_Z - r, z))) for a in np.linspace(0, math.tau, 14, endpoint=False)], 0.0105, 5, closed=True)


def beams():
    for x in BEAMS:
        path = [V((x, y, BEAM_Z + 0.035 * (abs(y) / 3.3) ** 2)) for y in np.linspace(-3.34, 3.34, 26)]
        girths = [BEAM_R * (1 - 0.18 * (abs(p.y) / 3.34) ** 3) for p in path]
        taper("beam", [path[0], *path, path[-1]], [0.001, *girths, 0.001], 14)
        for side in SIDES:
            for outer in SIDES:
                y = side * (APART + outer * (breadth(x, sheer(x)) + 0.058))
                gap = BEAM_Z - BEAM_R - sheer(x)
                if gap > 0.045:
                    f.box("carved", (x, side * (APART + outer * breadth(x, sheer(x))), sheer(x) + gap / 2 + 0.02), (0.16, 0.13, gap + 0.02), 0.012)
                lash_over(x, y, sheer(x) - 0.21)
    for y in (-1.30, -0.42, 0.42, 1.30):
        path = [V((x, y, BEAM_Z + BEAM_R - 0.012)) for x in np.linspace(AFT + 0.12, FORE - 0.12, 14)]
        taper("beam", path, [0.030] * 14, 9)


def decking():
    n = 21
    pitch = 2 * SIDE / n
    for k in range(n):
        y = -SIDE + (k + 0.5) * pitch
        cuts = [AFT, *(BEAMS[i] for i in ((3, 6) if k % 3 == 0 else (2, 5) if k % 3 == 1 else (4, 7))), FORE]
        cuts[0] += R.uniform(-0.05, 0.04)
        cuts[-1] += R.uniform(-0.05, 0.05)
        for a, b in zip(cuts, cuts[1:]):
            lift = R.uniform(-0.003, 0.004)
            board("deck", (a + 0.006, y, DECK - 0.019 + lift), (b - 0.006, y, DECK - 0.019 + lift), pitch - R.uniform(0.012, 0.024), 0.038, shade=k, edge_=0.007)
    for x in BEAMS:
        for y in np.linspace(-1.83, 1.83, 9):
            for d in (-0.018, 0.018):
                f.tube("cord", [V((x + d - 0.07, y, DECK - 0.012)), V((x + d - 0.05, y, DECK + 0.007)), V((x + d + 0.05, y, DECK + 0.007)), V((x + d + 0.07, y, DECK - 0.012))], 0.0075, 5)


def pole(mat, a, b, r, r1=None, sides=10, sag=0.0):
    a, b = V(a), V(b)
    way = (b - a).orthogonal().normalized()
    ends = np.linspace(0, 1, 9)
    path = [a.lerp(b, t) + way * (0.012 * math.sin(7.0 * t + a.x) if r < 0.06 else 0) - V((0, 0, sag * math.sin(math.pi * t))) for t in ends]
    taper(mat, [path[0], *path, path[-1]], [0.001, *(lerp(r, r1 or r, t) for t in ends), 0.001], sides)


def wrapped(at, axis, r, turns=4, pitch=0.017, cord=0.0085, mat="cord"):
    axis = V(axis).normalized()
    for k in range(turns):
        f.torus(mat, V(at) + axis * pitch * (k - (turns - 1) / 2), axis, r + cord * 0.6, cord, 14, 5)


def rails():
    for side in SIDES:
        y = side * (SIDE + 0.045)
        posts = [*np.arange(-7.15, -3.9, 1.05), *np.arange(-2.95, 6.9, 1.09)]
        for x in posts:
            pole("pole", (x, y, DECK - 0.16), (x, y + side * 0.02, DECK + 0.80), 0.030, 0.026)
            for z in (0.40, 0.735):
                wrapped((x, y + side * 0.012, DECK + z), (0.7, 0, 0.7), 0.043, 3)
                wrapped((x, y + side * 0.012, DECK + z), (-0.7, 0, 0.7), 0.043, 3)
        for z, r in ((0.735, 0.027), (0.40, 0.022)):
            pole("pole", (posts[0] - 0.22, y - side * 0.045, DECK + z), (posts[-1] + 0.22, y - side * 0.045, DECK + z), r, r * 0.86)
    for y in np.linspace(-1.62, 1.62, 4):
        pole("pole", (FORE - 0.10, y, DECK - 0.05), (FORE - 0.06, y, DECK + 0.46), 0.028, 0.024)
        wrapped((FORE - 0.07, y, DECK + 0.41), (0, 0.7, 0.7), 0.040, 3)
    pole("pole", (FORE - 0.03, -1.95, DECK + 0.41), (FORE - 0.03, 1.95, DECK + 0.41), 0.026)


def arch(t):
    """the hut's roof from one eave (-1) over the ridge (0) to the other (1)"""
    a, past = clamp(1 - abs(t)) * math.pi / 2, max(abs(t) - 1, 0)
    return V((0, math.copysign((HUT["half"] + 0.26) * math.cos(a) ** 0.92 + 0.3 * past, t), 0.56 + (HUT["ridge"] - 0.56) * math.sin(a) ** 0.95 - 1.4 * past))


ROOF = np.linspace(1, 0.001, 60)


def under_roof(y):
    """how high the roof stands above the deck at a distance from the middle of the hut"""
    return float(np.interp(-abs(y), [-abs(arch(t).y) for t in ROOF], [arch(t).z for t in ROOF]))


def hut():
    aft, fore, half, wall = HUT["aft"], HUT["fore"], HUT["half"], HUT["wall"]
    floor = V((0, 0, DECK))
    for x in np.linspace(aft, fore, 4):
        for side in SIDES:
            pole("pole", (x, side * half, DECK), (x, side * half, DECK + wall + 0.02), 0.038, 0.034)
            wrapped((x, side * half, DECK + wall - 0.05), (0, 0.5, 0.8), 0.050, 5)
        f.tube("pole", [V((x, 0, 0)) + floor + arch(t) * 0.955 for t in np.linspace(-0.97, 0.97, 25)], 0.026, 8)
    for t in (-0.93, -0.62, -0.31, 0, 0.31, 0.62, 0.93):
        p = floor + arch(t) * 0.935
        pole("pole", (aft - 0.16, p.y, p.z), (fore + 0.16, p.y, p.z), 0.020)
    weave = lambda rows, spots: (sheet("woven", rows, spots, False), sheet("woven", [[p + V((0.004, 0.004, 0)) for p in r] for r in rows], spots, True))
    for side in SIDES:
        rows = [[V((x, side * (half - 0.03 + 0.012 * math.sin(x * 5 + z * 3)), DECK + 0.02 + z)) for z in np.linspace(0, wall, 5)] for x in np.linspace(aft, fore, 24)]
        weave(rows, [[(p.x, p.z) for p in row] for row in rows])
    rows = [[V((aft + 0.02 + 0.01 * math.sin(y * 6), y, DECK + 0.02 + z * (under_roof(y) - 0.01))) for z in np.linspace(0, 1, 7)] for y in np.linspace(-half, half, 20)]
    weave(rows, [[(p.y, p.z) for p in row] for row in rows])
    for side in SIDES:
        rows = [[V((fore - 0.02, side * lerp(0.62, half, t), DECK + 0.02 + z * wall)) for z in np.linspace(0, 1, 5)] for t in np.linspace(0, 1, 8)]
        weave(rows, [[(p.y, p.z) for p in row] for row in rows])
        pole("pole", (fore, side * 0.62, DECK), (fore, side * 0.62, DECK + 1.28), 0.030)
    taper("woven", *along([(fore + 0.03, -0.60, DECK + 1.20, 0.062), (fore + 0.03, 0, DECK + 1.19, 0.070), (fore + 0.03, 0.60, DECK + 1.20, 0.062)], 6), 12)
    f.box("floormat", ((aft + fore) / 2, 0, DECK + 0.014), (fore - aft - 0.1, 2 * half - 0.12, 0.018), 0.004)
    courses = 7
    for side in SIDES:
        for c in range(courses):
            low, high = 1.02 - c / courses * 0.98, max(1.02 - (c + 1.9) / courses * 0.98, 0.0)
            rows, spots = [], []
            for i, x in enumerate(np.linspace(aft - 0.34, fore + 0.34, 150)):
                ragged = R.uniform(-0.055, 0.05)
                row = []
                for j, u in enumerate((0, 0.12, 0.35, 0.7, 1)):
                    t = lerp(low + (ragged if j == 0 else ragged * 0.4 if j == 1 else 0), high, u)
                    p = arch(side * max(t, 0.0001))
                    out = V((0, side * math.cos((1 - t) * math.pi / 2), math.sin((1 - t) * math.pi / 2)))
                    lump = 0.014 * math.sin(x * 9 + c * 2.1) + 0.010 * math.sin(x * 23 + c) + R.uniform(-0.006, 0.006)
                    row.append(V((x + R.uniform(-0.006, 0.006), 0, 0)) + floor + p + out * (lerp(0.085, 0.022, u) + lump))
                rows.append(row)
                spots.append([(x + 3 * c, 3 * c + 1.2 * lerp(low, high, u)) for u in (0, 0.12, 0.35, 0.7, 1)])
            sheet("thatch", rows, spots, side < 0)
            sheet("thatch", [[p - V((0, side * 0.006, 0.006)) for p in r[:3]] for r in rows], [s[:3] for s in spots], side > 0)
        for k in range(620):
            c = R.choice((0, 0, 0, 1, 2, 3, 4))
            x, t = R.uniform(aft - 0.34, fore + 0.34), 1.02 - c / courses * 0.98 + R.uniform(-0.04, 0.03)
            p = floor + V((x, 0, 0)) + arch(side * t)
            out = V((0, side * math.cos((1 - t) * math.pi / 2), math.sin((1 - t) * math.pi / 2)))
            down = V((R.uniform(-0.25, 0.25), side * (1 - t) + side * 0.12, -max(t, 0.35))).normalized()
            a = p + out * R.uniform(0.05, 0.10)
            w = V((R.uniform(0.004, 0.009), 0, 0))
            b = a + down * R.uniform(0.05, 0.15) + out * R.uniform(-0.01, 0.03)
            f.add("eaves", [a - w, a + w, b, a - w, a + w, b], [[0, 1, 2], [5, 4, 3]])
    ridge = [floor + V((x, 0, HUT["ridge"] + 0.055 + 0.01 * math.sin(x * 7))) for x in np.linspace(aft - 0.36, fore + 0.36, 24)]
    taper("thatch", ridge, [0.080 + 0.008 * math.sin(k * 1.7) for k in range(24)], 12)
    for x in np.linspace(aft - 0.2, fore + 0.2, 9):
        wrapped((x, 0, DECK + HUT["ridge"] + 0.055), (1, 0, 0), 0.088, 3)
        for side in SIDES:
            f.tube("cord", [V((x, 0, 0)) + floor + arch(side * t) + V((0, side * 0.02, 0.105 - 0.03 * t)) for t in np.linspace(0.02, 0.97, 14)], 0.008, 5)
    for sign, x in ((-1, aft - 0.36), (1, fore + 0.36)):
        for side in SIDES:
            tip = floor + V((x, 0, HUT["ridge"] + 0.02))
            pole("carved", tip + V((0, side * 0.10, -0.10)), tip + V((sign * 0.02, -side * 0.24, 0.34)), 0.024, 0.014)


def mast_steps():
    for mast in MASTS.values():
        x = mast["x"]
        f.lathe("carved", (x, 0, DECK - 0.02), (x, 0, DECK + 0.24), [(0.33, 0), (0.33, 0.3), (0.27, 0.45), (0.21, 0.9), (0.19, 1)], 26)
        board("carved", (x - 0.75, 0, DECK + 0.035), (x + 0.75, 0, DECK + 0.035), 0.34, 0.09, edge_=0.02)
        for turn in (-0.42, 0.42):
            wrapped((x + turn, 0, DECK + 0.03), (1, 0, 0), 0.06, 1)


def steering():
    hinge = V(STEER)
    loom, foot = hinge + V((0.95, 0, 0.576)), hinge + V((-2.55, 0, -1.55))
    way = (foot - loom).normalized()
    path = [loom, loom + way * 0.10, *(loom.lerp(foot, t) for t in np.linspace(0.08, 1, 12))]
    taper("steer", path, [0.030, 0.040, *([0.036] * 3), *np.linspace(0.042, 0.050, 9)], 14)
    f.rod("steer", loom + V((0, -0.17, 0)), loom + V((0, 0.17, 0)), 0.026, 12)
    over = V((0, 1, 0)).cross(way).normalized()
    rows = []
    for d, wide, thick in ((-0.25, 0.05, 0.05), (0.0, 0.10, 0.048), (0.25, 0.19, 0.036), (0.7, 0.255, 0.028), (1.2, 0.27, 0.022), (1.6, 0.235, 0.018), (1.85, 0.15, 0.014), (1.97, 0.03, 0.008)):
        c = foot + way * d
        rows.append([c + over * wide * math.cos(a) + V((0, thick * math.sin(a), 0)) for a in np.linspace(0, math.tau, 20, endpoint=False)])
    skin_of("steer", rows, lambda c: foot + way * (c - foot).dot(way), closed=True)
    for k in range(6):
        f.torus("steercord", hinge + way * (0.022 * k - 0.055), way, 0.056, 0.010, 16, 5)
    for y in (-0.17, 0.17):
        pole("carved", (hinge.x, y, DECK - 0.02), (hinge.x, y * 0.62, hinge.z + 0.24), 0.042, 0.034)
    for z in (-0.13, 0.10):
        f.rod("carved", hinge + V((0, -0.20, z)), hinge + V((0, 0.20, z)), 0.028, 10)
        for y in (-0.13, 0.13):
            wrapped(hinge + V((0, y, z)), (0, 0.7, 0.7), 0.042, 4)


def deck_gear():
    x, y = 1.15, -1.25
    f.lathe("drum", (x, y, DECK), (x, y, DECK + 0.72), [(0.20, 0), (0.205, 0.10), (0.165, 0.16), (0.150, 0.30), (0.175, 0.38), (0.215, 0.60), (0.235, 0.98), (0.225, 1)], 30)
    f.lathe("drumskin", (x, y, DECK + 0.70), (x, y, DECK + 0.735), [(0.243, 0), (0.243, 0.6), (0.225, 0.95), (0.02, 1)], 30)
    f.torus("cord", (x, y, DECK + 0.62), (0, 0, 1), 0.236, 0.010, 30, 6)
    f.torus("cord", (x, y, DECK + 0.27), (0, 0, 1), 0.166, 0.010, 30, 6)
    for k in range(18):
        a, b = math.tau * k / 18, math.tau * (k + 0.5) / 18
        for c in (a, b):
            other = a + b - c + (0 if c == a else 0)
            f.tube("cord", [V((x + 0.241 * math.cos(c), y + 0.241 * math.sin(c), DECK + 0.70)), V((x + 0.205 * math.cos((c + other) / 2), y + 0.205 * math.sin((c + other) / 2), DECK + 0.46)), V((x + 0.166 * math.cos(other), y + 0.166 * math.sin(other), DECK + 0.27))], 0.0055, 4)
    for k, (cx, cy) in enumerate(((5.75, -0.75), (5.75, 0.85))):
        for turn in range(26):
            a = turn / 26
            f.torus("cord", (cx, cy, DECK + 0.018 + 0.030 * (turn // 7)), (0, 0, 1), 0.30 - 0.036 * (turn % 7) - 0.006 * (turn // 7), 0.0165, 30, 6)
    rows = []
    for h, r in ((0, 0.16), (0.05, 0.215), (0.14, 0.235), (0.23, 0.20), (0.29, 0.11), (0.30, 0.01)):
        rows.append([V((6.35 + r * 1.35 * math.cos(a) * (1 + 0.08 * math.sin(3 * a)), 0.05 + r * math.sin(a) * (1 + 0.06 * math.cos(2 * a)), DECK + h)) for a in np.linspace(0, math.tau, 20, endpoint=False)])
    skin_of("stone", rows, V((6.35, 0.05, DECK + 0.12)), closed=True)
    for t in (-0.10, 0.10):
        f.tube("cord", [V((6.35 + t + 0.012 * math.cos(a), 0.05 + 0.238 * math.cos(a), DECK + 0.15 + 0.158 * math.sin(a))) for a in np.linspace(0, math.tau, 24, endpoint=False)], 0.014, 6, closed=True)
    for side in SIDES:
        for k in range(3):
            long, x0, z = 1.55, -2.7 + 2.9 * k if side > 0 else -2.2 + 2.9 * k, DECK + 0.57
            y = side * (SIDE + 0.125)
            pole("paddle", (x0, y, z), (x0 + long * 0.66, y, z + 0.03), 0.017, 0.019)
            rows = []
            for d, wide, thick in ((0, 0.02, 0.018), (0.1, 0.055, 0.017), (0.24, 0.10, 0.013), (0.40, 0.105, 0.011), (0.52, 0.07, 0.009), (0.58, 0.01, 0.006)):
                c = V((x0 + long * 0.64 + d, y, z + 0.03))
                rows.append([c + V((0, thick * math.sin(a), wide * math.cos(a))) for a in np.linspace(0, math.tau, 14, endpoint=False)])
            skin_of("paddle", rows, lambda c: V((c.x, y, z + 0.03)), closed=True)
            f.rod("paddle", (x0, y, z - 0.06), (x0, y, z + 0.06), 0.015, 8)
            for d in (0.3, 0.85):
                wrapped((x0 + d, y - side * 0.03, z + 0.015), (1, 0, 0), 0.045, 3)
    spiral = [V((HUT["fore"] + 0.32, 0.86, DECK + 0.07)) + V((0.012 * k * 0.9 - 0.06, 0.052 * math.exp(-0.085 * k) * math.cos(k * 0.62), 0.052 * math.exp(-0.085 * k) * math.sin(k * 0.62))) for k in range(30)]
    taper("shell", spiral, [0.062 * math.exp(-0.085 * k) for k in range(30)], 12)


def basket(n, at, r, high, fill, look):
    x, y = at
    base = V((x, y, DECK + 0.01))
    mat = f"loose{n}basket"
    f.lathe(mat, base, base + V((0, 0, high)), [(r * 0.72, 0), (r * 0.90, 0.25), (r, 0.6), (r * 0.98, 0.96), (r * 0.90, 0.97), (r * 0.88, 0.62), (r * 0.6, 0.6)], 26)
    f.torus(mat, base + V((0, 0, high)), (0, 0, 1), r * 0.97, 0.016, 28, 6)
    for k in range(fill):
        a, d = 2.4 * k, r * 0.62 * math.sqrt((k + 0.3) / fill)
        nut(f"loose{n}{look}", base + V((d * math.cos(a), d * math.sin(a), high * 0.92 + 0.05 * (1 - d / r))), 0.095 if look != "taro" else 0.078, 1.2 if look == "taro" else 1.12)


def nut(mat, at, r, long=1.15):
    axis = V((R.uniform(-1, 1), R.uniform(-1, 1), R.uniform(-0.6, 0.6))).normalized()
    f.lathe(mat, V(at) - axis * r * long, V(at) + axis * r * long, [(0.004, 0), (r * 0.52, 0.10), (r * 0.86, 0.28), (r, 0.5), (r * 0.88, 0.72), (r * 0.52, 0.91), (0.004, 1)], 14)


def gourd(n, at, r):
    x, y = at
    base = V((x, y, DECK + 0.004))
    high = r * 2.5
    profile = [(r * 0.45, 0), (r * 0.86, 0.12), (r, 0.30), (r * 0.90, 0.48), (r * 0.50, 0.64), (r * 0.27, 0.76), (r * 0.24, 0.92), (r * 0.28, 1)]
    f.lathe(f"loose{n}gourd", base, base + V((0, 0, high)), profile, 22)
    radius = lambda t: float(np.interp(t, [p[1] for p in profile], [p[0] for p in profile])) + 0.005
    for way in (-1, 1):
        for k in range(8):
            f.tube(f"loose{n}cord", [base + V((radius(t) * math.cos(a), radius(t) * math.sin(a), high * t)) for t in np.linspace(0.05, 0.74, 9) for a in [math.tau * k / 8 + way * t * 2.1]], 0.0045, 4)
    f.torus(f"loose{n}cord", base + V((0, 0, high * 0.75)), (0, 0, 1), radius(0.75), 0.009, 16, 5)


def cargo():
    basket(0, (1.55, 1.30), 0.29, 0.34, 9, "husk")
    basket(1, (2.25, 1.42), 0.26, 0.30, 8, "green")
    basket(2, (4.35, -1.45), 0.29, 0.32, 13, "taro")
    basket(3, (4.35, 1.45), 0.27, 0.32, 8, "husk")
    basket(4, (-4.85, -1.50), 0.27, 0.30, 8, "green")
    for n, at, r in ((5, (0.55, 1.46), 0.17), (6, (0.92, 1.58), 0.13), (7, (-4.72, 1.50), 0.17), (8, (-5.15, 1.62), 0.14), (9, (2.45, -1.55), 0.16)):
        gourd(n, at, r)
    for n, x, y in ((10, 4.95, -1.55), (11, 5.05, 1.62)):
        for k in range(4):
            nut(f"loose{n}husk", (x + 0.17 * (k % 2), y - 0.17 * (k // 2) * (1 if y > 0 else -1), DECK + 0.092), 0.09)
        nut(f"loose{n}green", (x + 0.085, y - 0.085 * (1 if y > 0 else -1), DECK + 0.225), 0.09)
    for k in range(3):
        c = V((-5.55 - 0.21 * (k % 2) + (0.105 if k == 2 else 0) - (0 if k < 2 else 0), -1.05, DECK + 0.095 + 0.165 * (k // 2)))
        c.x = -5.55 - 0.21 * k if k < 2 else -5.655
        f.rod("loose12mat", c + V((0, -0.75, 0)), c + V((0, 0.42, 0)), 0.098, 16)
        for y in (-0.5, 0.2):
            f.torus("loose12cord", c + V((0, y, 0)), (0, 1, 0), 0.103, 0.008, 18, 5)
    stalk = V((3.05, -1.62, DECK + 0.13))
    f.rod("loose13green", stalk - V((0.42, 0, 0)), stalk + V((0.55, 0, 0.02)), 0.024, 8)
    for hand in range(5):
        for k in range(8):
            a = math.pi * (0.04 + 0.92 * k / 7) + R.uniform(-0.05, 0.05)
            c, way = stalk + V((-0.30 + 0.15 * hand + 0.03 * (k % 2), 0, 0)), V((0, math.cos(a), math.sin(a)))
            spine, girth = along([(*(c + way * 0.02), 0.009), (*(c + way * 0.085 - V((0.035, 0, 0))), 0.021), (*(c + way * 0.155 - V((0.030, 0, 0))), 0.025), (*(c + way * 0.205 + V((0.020, 0, 0))), 0.022), (*(c + way * 0.225 + V((0.070, 0, 0))), 0.006)], 4)
            taper("loose13banana", spine, girth, 7)


COCK = V((2.55, 0.35, DECK))


def rooster():
    at = lambda x, z, r, y=0.0: (COCK.x + x, COCK.y + y, COCK.z + z, r)
    spine, girth = along([at(-0.17, 0.335, 0.020), at(-0.12, 0.300, 0.060), at(-0.04, 0.262, 0.086), at(0.04, 0.262, 0.088), at(0.10, 0.300, 0.068), at(0.125, 0.345, 0.048), at(0.130, 0.375, 0.034)], 5)
    taper("cockbody", spine, girth, 16, 0.86)
    neck, girth = along([at(0.105, 0.300, 0.058), at(0.128, 0.360, 0.044), at(0.142, 0.415, 0.030), at(0.158, 0.452, 0.028), at(0.182, 0.468, 0.024), at(0.200, 0.466, 0.010)], 5)
    taper("cockhead", neck, girth, 14, 0.88)
    beak, girth = along([at(0.196, 0.468, 0.013), at(0.216, 0.464, 0.009), at(0.232, 0.452, 0.002)], 3)
    taper("cockbeak", beak, girth, 8)
    outline = [(0.150, 0.478), (0.140, 0.505), (0.152, 0.514), (0.160, 0.500), (0.166, 0.524), (0.176, 0.526), (0.182, 0.506), (0.190, 0.518), (0.200, 0.512), (0.206, 0.478)]
    verts = [COCK + V((x, y, z)) for y in (-0.004, 0.004) for x, z in outline]
    m = len(outline)
    f.add("cockcomb", verts, [list(range(m)), list(range(m, 2 * m))[::-1], *([k, m + k, m + (k + 1) % m, (k + 1) % m] for k in range(m))])
    for side in SIDES:
        wattle, girth = along([at(0.195, 0.456, 0.006, side * 0.007), at(0.196, 0.436, 0.011, side * 0.009), at(0.193, 0.418, 0.003, side * 0.008)], 3)
        taper("cockcomb", wattle, girth, 7, 0.6)
        f.lathe("cockeye", COCK + V((0.180, side * 0.0195, 0.474)), COCK + V((0.180, side * 0.0245, 0.475)), [(0.0062, 0), (0.0055, 0.6), (0.001, 1)], 10)
        wing, girth = along([at(0.085, 0.300, 0.020, side * 0.066), at(0.03, 0.288, 0.048, side * 0.078), at(-0.05, 0.278, 0.046, side * 0.074), at(-0.13, 0.282, 0.024, side * 0.052), at(-0.185, 0.290, 0.004, side * 0.034)], 4)
        taper("cockwing", wing, girth, 10, 0.32)
        leg, girth = along([at(0.0, 0.215, 0.040, side * 0.040), at(0.004, 0.160, 0.022, side * 0.042), at(-0.006, 0.115, 0.0085, side * 0.042), at(0.0, 0.012, 0.0075, side * 0.042)], 4)
        taper("cocklegs", leg, girth, 8)
        for a in (-0.42, 0, 0.42, math.pi):
            tip = 0.060 if a != math.pi else 0.030
            f.rod("cocklegs", COCK + V((0, side * 0.042, 0.009)), COCK + V((tip * math.cos(a), side * 0.042 + tip * math.sin(a), 0.005)), 0.0062, 6, r1=0.003)
    for k in range(13):
        fan, up = (k % 5 - 2) * 0.016, k / 12
        plume, girth = along([at(-0.135, 0.315, 0.010, fan * 0.4), at(-0.20 - 0.03 * up, 0.40 + 0.06 * up, 0.017, fan), at(-0.29 - 0.04 * up, 0.43 + 0.075 * up, 0.017, fan * 1.6), at(-0.37 - 0.03 * up, 0.36 + 0.09 * up, 0.013, fan * 2.0), at(-0.40 - 0.02 * up, 0.27 + 0.10 * up, 0.002, fan * 2.2)], 4)
        taper("cocktail", plume, girth, 6, 0.4)


PARTS = [hulls, covers, stitches, prows, beams, decking, rails, hut, mast_steps, steering, deck_gear, cargo, rooster]
VIEWS = {
    "whole": ((17, -19, 7.5), (0, 0, 1.6), 34), "side": ((0, -30, 4), (0, 0, 1.6), 40), "bow": ((17.5, -5.5, 3.4), (8.5, 0, 2.2), 32), "prow": ((14.2, -6.2, 4.4), (11.0, -2.35, 3.6), 42), "stern": ((-17, -7, 5), (-7.5, 0, 1.8), 34), "above": ((0.5, -6.5, 15), (0, 0, 1.2), 24),
    "lash": ((3.0, -5.4, 2.6), (1.5, -2.9, 1.0), 34), "hut": ((3.6, -3.4, 3.4), (-1.4, 0, 1.9), 28), "roof": ((-5.6, -3.0, 3.9), (-2.0, -0.4, 2.2), 30), "deck": ((6.6, 0.4, 3.4), (1.8, 0, 1.4), 26), "helm": ((-7.0, 0.45, 3.0), (4, 0, 2.0), 22), "cock": ((3.6, -0.45, 1.95), (2.5, 0.35, 1.66), 50), "steer": ((-10.8, -3.4, 2.4), (-7.9, 0, 1.2), 32), "cargo": ((3.2, 0.2, 2.5), (1.6, 1.4, 1.5), 34),
}
LAID = {k: 1 / 128 * SHEET for k in COLOURS}


def picture_it(names):
    assemble("vaka", PARTS, COLOURS, LAID)
    world = bpy.data.worlds.new("sky")
    bpy.context.scene.world = world
    world.use_nodes = True
    world.node_tree.nodes["Background"].inputs[0].default_value = (0.62, 0.74, 0.86, 1)
    world.node_tree.nodes["Background"].inputs[1].default_value = 1.1
    sun = bpy.data.objects.new("sun", bpy.data.lights.new("sun", "SUN"))
    sun.data.energy, sun.data.angle, sun.rotation_euler = 5, 0.01, (0.85, 0.25, 0.5)
    bpy.context.scene.collection.objects.link(sun)
    use_gpu(24)
    bpy.context.scene.view_settings.view_transform = "AgX"
    for name in names:
        eye, to, lens = VIEWS[name]
        look(f"vk-{name}", eye, to, lens, (1000, 640), 0.6)


if __name__ == "__main__":
    mode = sys.argv[sys.argv.index("--") + 1]
    if mode == "look":
        picture_it(sys.argv[sys.argv.index("--") + 2:] or list(VIEWS))
    else:
        room.walls = {}
        bake("vaka", PARTS, mode, {}, [], COLOURS, LAID)
