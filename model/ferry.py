"""Builds the double-ended car ferry and writes /tmp/lv1/ferry-raw.glb and /tmp/lv1/ferry_light.npy.
Run: blender -b --factory-startup --python ferry.py -- look|draft|final [views]"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from ferry_lines import CABIN_DECK, CAR_DECK, CASING, CASING_END, DRAUGHT, END, FUNNEL_TOP, HALF, HOUSE_DECK, HOUSE_TOP, PLATFORM, RAMP, RUB, SUN_DECK, UPPER_DECK, WING_END, breadth, clamp, deck_edge, ease, lerp, side_top
from freighter import beam, door, guard, ladder, lettering_on, stations, wedge
from motoryacht_kit import *
from room_bake import assemble, bake, look

COLOURS = {
    "side": ((0.80, 0.80, 0.77), 0.42), "band": ((0.004, 0.135, 0.072), 0.4), "bottom": ((0.012, 0.013, 0.014), 0.6), "rub": ((0.015, 0.014, 0.013), 0.8), "white": ((0.80, 0.80, 0.77), 0.45), "inner": ((0.66, 0.66, 0.62), 0.5), "green": ((0.004, 0.135, 0.072), 0.42), "rail": ((0.004, 0.135, 0.072), 0.42),
    "cardeck": ((0.040, 0.042, 0.045), 0.6), "sundeck": ((0.36, 0.37, 0.37), 0.75), "greendeck": ((0.012, 0.13, 0.075), 0.7), "yellow": ((0.72, 0.46, 0.02), 0.45), "hazard": ((0.72, 0.46, 0.02), 0.5), "grey": ((0.23, 0.24, 0.25), 0.55), "steel": ((0.45, 0.46, 0.46), 0.45), "iron": ((0.025, 0.026, 0.028), 0.5),
    "glass": ((0.02, 0.025, 0.03), 0.05), "litglass": ((0.30, 0.22, 0.12), 0.1), "windscreen": ((0.6, 0.65, 0.65), 0.02), "clear": ((0.5, 0.6, 0.58), 0.03), "solar": ((0.008, 0.012, 0.030), 0.12), "soot": ((0.012, 0.012, 0.012), 0.7), "wood": ((0.20, 0.075, 0.028), 0.3), "orange": ((0.75, 0.13, 0.01), 0.4), "red": ((0.55, 0.02, 0.015), 0.4), "bronze": ((0.42, 0.24, 0.07), 0.3, 1.0),
    "sign": ((0.004, 0.135, 0.072), 0.5), "letters": ((0.80, 0.80, 0.77), 0.45), "gilt": ((0.75, 0.55, 0.16), 0.4), "tee": ((0.004, 0.135, 0.072), 0.4), "lamp": ((1.0, 0.86, 0.62), 0.5), "navRed": ((0.6, 0.02, 0.01), 0.3), "navGreen": ((0.02, 0.45, 0.1), 0.3), "rope": ((0.40, 0.36, 0.24), 0.9), "canvas": ((0.02, 0.02, 0.022), 0.8),
}
SIDES, UP = (1, -1), V((0, 0, 1))
LOW_ROW, HIGH_ROW, CABIN_ROW = (3.02, 4.58), (5.98, 7.42), (9.42, 10.92)
SKIN = 0.16
RECESS = (39.6, 45.6, 3.10, 5.55)
SILL, HEAD, LEAN = HOUSE_DECK + 1.02, HOUSE_DECK + 2.32, 0.30
DOOR_POST = 45.6
FRONT = [(44.2, 4.9), (49.3, 4.9), (51.0, 2.7), (51.0, 0.0)]


def ends(part):
    """builds a thing at one end and, turned about, at the other"""
    def both():
        part()
        with f.turned((0, 0, 0), "Z", 180):
            part()
    both.__name__ = part.__name__
    return both


def outline(out=0.0, reach=END, quarter=26):
    """the car deck's edge as a closed ring, optionally stopped short of the ends"""
    side = []
    for k in range(quarter + 1):
        a = math.pi / 2 * k / quarter
        x = min(30 + (END - 29.2) * math.sin(a) ** (1 / 1.3), reach)
        side.append(V((x, deck_edge(x))))
    port = [V((x, HALF)) for x in np.linspace(0, 27, 4)] + side
    port = [p for k, p in enumerate(port) if not k or (p - port[k - 1]).length > 1e-3]
    ring = port + [V((p.x, -p.y)) for p in port[::-1][:-1]]
    ring = [V((p.x, p.y)) for p in ring] + [V((-p.x, -p.y)) for p in port[1:]] + [V((-p.x, p.y)) for p in port[::-1][:-1]]
    ring = [p for k, p in enumerate(ring) if (p - ring[k - 1]).length > 1e-3]
    return [p + m * out for p, m in zip(ring, outward(ring))]


def band_top(x):
    """the upper edge of the green band, lifting towards each end"""
    return min(4.98 + 1.15 * ease(abs(x), 47, 62), side_top(x))


def openings(row):
    """the ports along one side, from midships outwards, as (from, to) in metres"""
    if row == "low":
        spots = [(0.45 + 5.4 * k + d, 0.45 + 5.4 * k + d + 2.05) for k in range(7) for d in (0, 2.4)]
    elif row == "high":
        spots = [(0.45 + 5.4 * k + d, 0.45 + 5.4 * k + d + 2.05) for k in range(10) for d in (0, 2.4)]
    else:
        spots = [(0.35 + 2.36 * k, 0.35 + 2.36 * k + 1.72) for k in range(19)]
    return spots


def holes(row):
    return [span for a, b in openings(row) for span in ((a, b), (-b, -a))]


def plate(mat, side, spans, rows, gaps, inset=0.0, flip=False):
    """a panel of side plating; `rows` are heights, or functions of x, and `gaps` are (x0, x1, z0, z1) ports left open"""
    x0, x1 = spans
    cuts = sorted({round(v, 4) for g in gaps for v in g[:2] if x0 < v < x1} | {x0, x1} | {v for s in SIDES for v in (s * 46, s * 50, s * 54, s * 58, s * 60, s * PLATFORM, *(s * (PLATFORM + 0.46 * k) for k in range(1, 15))) if x0 < v < x1})
    fine = []
    for a, b in zip(cuts, cuts[1:]):
        n = max(math.ceil((b - a) / (6 if max(abs(a), abs(b)) < 30 else 1.2)), 1)
        fine += [a + (b - a) * k / n for k in range(n)]
    fine.append(cuts[-1])
    high = lambda row, x: row(x) if callable(row) else min(max(row, rows[0](x) if callable(rows[0]) else rows[0]), rows[-1](x) if callable(rows[-1]) else rows[-1])
    at = lambda x, row: V((x, side * max(deck_edge(x) - inset, 0.05), high(row, x)))
    verts, faces = [], []
    for i in range(len(rows) - 1):
        for a, b in zip(fine, fine[1:]):
            m, low, top = (a + b) / 2, high(rows[i], (a + b) / 2), high(rows[i + 1], (a + b) / 2)
            if any(g[0] < m < g[1] and g[2] < (low + top) / 2 < g[3] for g in gaps):
                continue
            q = [at(a, rows[i]), at(b, rows[i]), at(b, rows[i + 1]), at(a, rows[i + 1])]
            q = [p for k, p in enumerate(q) if (p - q[k - 1]).length > 1e-4]
            if len(q) < 3:
                continue
            faces.append(range(len(verts), len(verts) + len(q)))
            verts += q
    seaward = (side > 0) == flip
    f.add(mat, verts, [list(q) if seaward else list(q)[::-1] for q in faces])


def port(side, x0, x1, z0, z1, mat, r=0.32, deep=SKIN):
    """rounds off the corners of an opening and gives it the thickness of the framing"""
    on = lambda x, z, inset: V((x, side * (deck_edge(x) - inset), z))
    c = V(((x0 + x1) / 2, (z0 + z1) / 2))
    loop = rounded([(x0, z0, r), (x1, z0, r), (x1, z1, r), (x0, z1, r)], 4)
    square = []
    for p in loop:
        x = x0 if p.x < x0 + r * 0.999 and abs(p.x - x0) <= min(abs(p.y - z0), abs(p.y - z1)) else x1 if p.x > x1 - r * 0.999 and abs(p.x - x1) <= min(abs(p.y - z0), abs(p.y - z1)) else p.x
        y = p.y if x in (x0, x1) and p.x != x else z0 if p.y < c.y else z1
        square.append(V((x, y if x == p.x and abs(p.x - x0) > 1e-6 and abs(p.x - x1) > 1e-6 else p.y)))
    middle = on(c.x, c.y, deep / 2)
    for inset, way in ((0.0, 1), (deep, -1)):
        for k in range(4):
            corner = V(((x0, x1, x1, x0)[k], (z0, z0, z1, z1)[k]))
            arc = loop[k * 5:k * 5 + 5]
            pts = [on(corner.x, corner.y, inset)] + [on(p.x, p.y, inset) for p in arc]
            n = (pts[2] - pts[1]).cross(pts[0] - pts[1]).y * side * way
            f.add(mat, pts, [[0, j, j + 1] if n > 0 else [0, j + 1, j] for j in range(1, 5)])
    ring = lambda inset, out=0.0: [on(p.x + (p.x - c.x) / abs(x1 - x0) * out, p.y + (p.y - c.y) / abs(z1 - z0) * out, inset) for p in loop]
    sheet(mat, [ring(0.0), ring(deep)], middle, flip=True, closed=True)
    f.tube(mat, ring(-0.015), 0.035, 5, closed=True)


def hull():
    """the fine-ended underbody, the flare up to the guard and the guard itself"""
    spread = [math.sin(math.pi * (k / 150 - 0.5)) * 0.35 + (2 * k / 150 - 1) * 0.65 for k in range(151)]
    for side in SIDES:
        for mat, low, high, count in (("bottom", -DRAUGHT, 0.35, 18), ("bottom", 0.35, RUB, 7)):
            rows = []
            for r in range(count + 1):
                z = lerp(low, high, r / count)
                deep = clamp(-z / DRAUGHT)
                reach = min(lerp(66.5, 55.0, deep ** 0.9) + 2.6 * clamp(z / RUB) ** 2, END) if z < RUB - 1e-6 else END
                rows.append([V((t * reach, side * (breadth(t * reach * 0.99999, z)), z)) for t in spread])
            sheet(mat, rows, (0, 0, -1))
        for end in SIDES:
            cap = [(z, min(66.5 + 2.6 * clamp(z / RUB) ** 2, END)) for z in np.linspace(0.35, RUB - 0.01, 8)]
            sheet("bottom", [[V((end * x, y * breadth(x * 0.99999, z), z)) for y in np.linspace(0, side, 5)] for z, x in cap], (0, 0, 0))
    flat("bottom", outline(-0.02), RUB - 0.10, up=False)
    keel = stations(-54.5, 54.5, 3)
    sheet("bottom", [[V((x, y * max(breadth(x, -DRAUGHT + 0.01), 0.02), -DRAUGHT + 0.01)) for x in keel] for y in (-1, 1)], (0, 0, 0))
    swept("rub", outline(), [(0.0, RUB - 0.12), (0.20, RUB - 0.02), (0.26, RUB + 0.08), (0.26, RUB + 0.36), (0.20, RUB + 0.46), (0.0, RUB + 0.56)], (0, 0, RUB), closed=True)
    flat("cardeck", outline(-0.02), CAR_DECK)
    for x in (-1, 1):
        f.box("grey", (x * (END - 0.9), 0, CAR_DECK + 0.012), (1.7, 6.0, 0.024), 0.008, 1)


def plating():
    """the ship's sides with their rows of open ports, painted green below and white above"""
    low = [(*s, *LOW_ROW) for s in holes("low")]
    high = [(*s, *HIGH_ROW) for s in holes("high")]
    for side in SIDES:
        berth = (min(side * RECESS[0], side * RECESS[1]), max(side * RECESS[0], side * RECESS[1]), RECESS[2], RECESS[3])
        lower = [g for g in low if not (g[0] < berth[1] and g[1] > berth[0])] + [(*berth[:2], berth[2], 9)]
        upper = [g for g in high if not (g[0] < berth[1] and g[1] > berth[0])] + [(berth[0], berth[1], 4, berth[3])]
        for inset, flip, paint in ((0.0, False, ("band", "side")), (SKIN, True, ("inner", "inner"))):
            plate(paint[0], side, (-68.2, 68.2), (RUB + 0.4, *LOW_ROW, band_top), [g for g in lower if g[2] != RECESS[2]] + [(berth[0], berth[1], RECESS[2] - 0.08, 9)], inset, flip)
            plate(paint[1], side, (-66.2, 66.2), (band_top, berth[3], *HIGH_ROW, side_top), upper, inset, flip)
        for g in lower[:-1]:
            port(side, *g, "band")
        for g in upper[:-1]:
            port(side, *g, "side")
        for s in SIDES:
            edge = [V((s * x, side * (deck_edge(x) - SKIN / 2), side_top(x) + 0.01)) for x in (PLATFORM + 0.02, *np.linspace(PLATFORM + 0.3, 68.2, 26))]
            strip("side", edge, SKIN + 0.10, 0.05, UP, 0.02)
        rescue_berth(side, berth)


def rescue_berth(side, berth):
    x0, x1, z0, z1 = berth
    z0 -= 0.08
    deep = 2.5
    y0, y1 = deck_edge(max(abs(x0), abs(x1))) - deep, lambda x: deck_edge(x)
    c, ref = (x0 + x1) / 2, ((x0 + x1) / 2, side * (y0 + 1.2), (z0 + z1) / 2)
    face = lambda *q: f.add("inner", [V(p) for p in q], [[0, 1, 2, 3] if (V(q[1]) - V(q[0])).cross(V(q[3]) - V(q[0])).dot(V(ref) - V(q[0])) > 0 else [3, 2, 1, 0]])
    face((x0, side * y0, z0), (x1, side * y0, z0), (x1, side * y0, z1), (x0, side * y0, z1))
    for z in (z0, z1):
        face((x0, side * y0, z), (x1, side * y0, z), (x1, side * y1(x1), z), (x0, side * y1(x0), z))
    for x in (x0, x1):
        face((x, side * y0, z0), (x, side * y1(x), z0), (x, side * y1(x), z1), (x, side * y0, z1))
    back, ends_ = side * (y0 - 0.06), (x0 - 0.06, x1 + 0.06)
    wall_ = [V((ends_[0], side * (y1(ends_[0]) - SKIN), 0)), V((ends_[0], back, 0)), V((ends_[1], back, 0)), V((ends_[1], side * (y1(ends_[1]) - SKIN), 0))]
    sheet("inner", [[p + UP * h for p in wall_] for h in (CAR_DECK - 0.01, z1 + 0.06)], (c, side * (y0 + 1.6), 4))
    sheet("inner", [[p + UP * (z1 + 0.06) for p in (wall_[1], wall_[2])], [p + UP * (z1 + 0.06) for p in (wall_[0], wall_[3])]], (c, 0, -50))
    ring = [V((x, side * (y1(x) + 0.01), z)) for x, z in ((x0, z0), (x1, z0), (x1, z1), (x0, z1))]
    f.tube("band", ring, 0.06, 6, closed=True)
    y = side * (y0 + 1.25)
    rows = []
    for t in np.linspace(-1, 1, 17):
        wide, lift = 0.92 * (1 - max(t, 0) ** 2.6 * 0.86), 0.42 * max(t, 0) ** 2
        rows.append([V((c + 2.25 * t, y + wide * u, z0 + 0.55 + lift + h)) for u, h in ((-1, 0.44), (-0.92, 0.18), (-0.55, 0.02), (0, -0.10), (0.55, 0.02), (0.92, 0.18), (1, 0.44))])
    sheet("orange", rows, (c, y, z0 + 0.9))
    sheet("grey", [[p + UP * 0.03 - V((0, (p.y - y) * 0.12, 0)) for p in row] for row in rows], (c, y, z0 + 0.9), flip=True)
    for s in SIDES:
        f.tube("orange", [V((c + 2.25 * t, y + s * 0.94 * (1 - max(t, 0) ** 2.6 * 0.80), z0 + 1.02 + 0.42 * max(t, 0) ** 2)) for t in np.linspace(-1, 1, 15)], 0.17, 10)
    f.box("white", (c - 0.5, y, z0 + 0.98), (0.62, 0.50, 1.04), 0.06, 2)
    f.tube("steel", [V((c - 0.25, y - 0.2, z0 + 1.45)), V((c - 0.12, y - 0.2, z0 + 1.65)), V((c - 0.12, y + 0.2, z0 + 1.65)), V((c - 0.25, y + 0.2, z0 + 1.45))], 0.02, 6)
    f.box("canvas", (c - 2.35, y, z0 + 0.98), (0.42, 0.44, 0.72), 0.10, 2)
    for u in (-1.35, 1.2):
        f.box("steel", (c + u, y, z0 + 0.24), (0.14, 1.3, 0.48), 0.02, 1)
    for u in (-1.4, 1.3):
        f.tube("steel", [V((c + u, y, z0 + 0.9)), V((c, y, z1 - 0.15))], 0.014, 5)
    f.box("yellow", (c, y, z1 - 0.14), (0.34, deep * 0.9, 0.22), 0.03, 1)


def shelter_deck():
    """the cabin deck overhead: its plate, the frames under it and the horns that reach over the car deck's mouth"""
    for s in SIDES:
        horn = [V((55.6, 0)), V((55.6, 4.1)), V((57.4, 5.3)), V((60.2, 6.7)), V((62.9, 7.75)), V((63.2, 8.35)), V((63.2, deck_edge(63.2) - 0.02))]
        rim = horn + [V((x, deck_edge(x) - 0.02)) for x in (61.6, 58, 54, 50, 46, 42, 38, 34, 30, 0)]
        for mat, z, below in (("sundeck", CABIN_DECK, 1), ("inner", CABIN_DECK - 0.24, -1)):
            ref = (s * 40, 0, z - 60 * below)
            xs = [p.x for p in rim[::-1] if p.x <= 55.6 and p.y > 5] + [55.6]
            sheet(mat, [[V((s * x, y * (deck_edge(x) - 0.02), z)) for x in xs] for y in (-1, 1)], ref)
            for side in SIDES:
                reach = [55.6, 57.4, 60.2, 62.9, 63.2]
                sheet(mat, [[V((s * x, side * y, z)) for x, y in zip(reach, (4.1, 5.3, 6.7, 7.75, 8.35))], [V((s * x, side * (deck_edge(x) - 0.02), z)) for x in reach]], ref)
        lip = [V((s * p.x, y * p.y)) for y in (-1, 1) for p in (horn[::-1] if y < 0 else horn[1:])]
        lip = [p for k, p in enumerate(lip) if not k or (p - lip[k - 1]).length > 1e-3]
        away = lambda p: CABIN_DECK - 0.26 - 0.55 * clamp((abs(p.y) - 1.0) / 6.0) ** 2
        ref = (s * 40, 0, CABIN_DECK)
        sheet("side", [[V((*p, away(p))) for p in lip], [V((*p, CABIN_DECK + 0.10)) for p in lip]], ref)
        sheet("inner", [[V((*(p - V((s * 0.12, 0))), away(p))) for p in lip], [V((*(p - V((s * 0.12, 0))), CABIN_DECK - 0.24)) for p in lip]], ref, flip=True)
        strip("green", [V((*(p + V((s * 0.02, 0))), CABIN_DECK + 0.10)) for p in lip], 0.16, 0.05, UP, 0.02)
        guard([V((*(p - V((s * 0.10, 0))), CABIN_DECK)) for p in lip], 1.10, 4, 1.35)
        for side in SIDES:
            guard([V((s * x, side * (deck_edge(x) - 0.10), CABIN_DECK)) for x in (63.1, 61, 58, 55, 52.3, 50.2)], 1.10, 4, 1.35)
            ring_buoy((s * 58.8, side * (lerp(5.3, 6.7, 0.5) + 0.12), CABIN_DECK + 0.66), (s, -side * 1.7, 0))
    for x in stations(-60.6, 60.6, 2.42):
        half = deck_edge(x) - SKIN
        lanes = (((-half, half),) if abs(x) < 55.4 else tuple((side * 6.9, side * half) if side > 0 else (-half, -6.9) for side in SIDES))
        for a, b in lanes:
            f.box("inner", (x, (a + b) / 2, CABIN_DECK - 0.42), (0.14, b - a, 0.40), 0.02, 1)
    for y in (-4.4, 0.0, 4.4):
        f.box("inner", (0, y, CABIN_DECK - 0.36), (110.4, 0.12, 0.28), 0.02, 1)
    for x in stations(-50.6, 50.6, 4.84):
        for y in (-3.0, 3.0):
            lamp(x, y, CABIN_DECK - 0.60, 1.5, CABIN_DECK - 0.22)
        for side in SIDES:
            if abs(x) < 47:
                lamp(x, side * 10.6, CABIN_DECK - 0.60, 1.3, CABIN_DECK - 0.22)
    for x in stations(-41.1, 41.1, 4.84):
        for side in SIDES:
            lamp(x, side * 11.6, UPPER_DECK - 0.30, 1.3, UPPER_DECK - 0.03)


def ring_buoy(at, out):
    with f.wall(at, UP.cross(V(out)), UP):
        f.torus("orange", (0, 0, 0.07), (0, 0, 1), 0.30, 0.065, 26, 8)
        for k in range(4):
            a = math.pi / 4 + k * math.pi / 2
            with f.turned((0.30 * math.cos(a), 0.30 * math.sin(a), 0.07), "Z", math.degrees(a)):
                f.box("white", (0, 0, 0), (0.15, 0.09, 0.145), 0.02, 1)


def lamp(x, y, z, long, roof):
    for at in (-0.36, 0.36):
        f.box("steel", (x, y + at * long, (z + 0.07 + roof) / 2), (0.05, 0.05, roof - z - 0.07), 0.008, 1)
    f.box("steel", (x, y, z + 0.045), (0.24, long, 0.07), 0.02, 1)
    f.box("lamp", (x, y, z), (0.17, long - 0.08, 0.05), 0.02, 1)


def casings():
    """the two trunks that carry the stairs and split the car deck into its lanes"""
    a, b = CASING
    top = CABIN_DECK - 0.24
    for side in SIDES:
        y = side * (a + b) / 2
        path = rounded([(CASING_END, y + 0.8, 0.25), (-CASING_END, y + 0.8, 0.25), (-CASING_END, y - 0.8, 0.25), (CASING_END, y - 0.8, 0.25)], 4)
        sheet("inner", [[V((*p, z)) for p in path] for z in (CAR_DECK + 1.1, top)], (0, y, 5), closed=True)
        sheet("grey", [[V((*p, z)) for p in path] for z in (CAR_DECK, CAR_DECK + 1.1)], (0, y, 5), closed=True)
        swept("yellow", path, [(0.0, CAR_DECK + 0.20), (0.16, CAR_DECK + 0.20), (0.16, CAR_DECK), (0.0, CAR_DECK)], (0, y, CAR_DECK + 0.1))
        for x in stations(-43.6, 43.6, 2.42):
            for face in SIDES:
                f.box("inner", (x, y + face * 0.86, (CAR_DECK + 1.1 + top) / 2), (0.09, 0.14, top - CAR_DECK - 1.1), 0.01, 1)
        inboard = V((0, -side, 0))
        for x in (-32.71, -10.93, 10.85, 32.63):
            door("green", (x, side * a, CAR_DECK - 0.02), inboard, 1.0, 2.05)
            with f.wall((x, side * (a - 0.03), CAR_DECK + 2.72), UP.cross(inboard), UP):
                f.box("sign", (0, 0, 0.02), (1.7, 0.42, 0.05), 0.01, 1)
            lettering_on("letters", "Passenger Deck", (x, side * (a - 0.075), CAR_DECK + 2.72), UP.cross(inboard), UP, 0.20, 0.004, "Arial Bold.ttf")
            f.box("red", (x - 1.85, side * (a - 0.10), CAR_DECK + 1.55), (0.62, 0.24, 0.80), 0.03, 1)
        for s in SIDES:
            with f.wall((s * CASING_END, y, CAR_DECK + 1.75), (0, s, 0), UP):
                f.surround("grey", (0, 0, 0), 1.15, 1.9, 0.05, [(0, 0), (0, 0.07), (0.06, 0.07), (0.06, 0)], 2)
                f.box("iron", (0, 0, 0.0), (1.15, 1.9, 0.02), 0.005, 1)
                for h in np.linspace(-0.86, 0.86, 13):
                    f.box("grey", (0, h, 0.03), (1.12, 0.05, 0.07), 0.01, 1)
        for x in stations(-55.0, 55.0, 2.42):
            clear = not any(p0 - 0.10 < x < p1 + 0.10 for p0, p1 in holes("low") + holes("high")) and not RECESS[0] - 0.2 < side * x < RECESS[1] + 0.2
            if clear:
                f.box("inner", (x, side * (deck_edge(x) - SKIN - 0.10), (CAR_DECK + top) / 2), (0.12, 0.26, top - CAR_DECK), 0.01, 1)


def upper_decks():
    """the wings of parking above the side lanes, each with the ramp that climbs to it"""
    z, low = UPPER_DECK, UPPER_DECK - 0.22
    r0, r1 = RAMP["head"], RAMP["foot"]
    y0, y1 = RAMP["y"]
    for side in SIDES:
        e = lambda x: deck_edge(x) - SKIN - 0.01
        a, b = side * r0, side * r1
        lo, hi = min(a, b), max(a, b)
        inner, mid = CASING[1] + 0.02, y1 + 0.06
        boat = (min(side * RECESS[0], side * RECESS[1]) - 0.06, max(side * RECESS[0], side * RECESS[1]) + 0.06)
        slabs = [(-WING_END, lo, inner, mid), (hi, WING_END, inner, mid)]
        for x0, x1, p, q in slabs:
            f.box("cardeck", ((x0 + x1) / 2, side * (p + q) / 2, z - 0.05), (x1 - x0, q - p, 0.10), 0.01, 1)
            f.box("inner", ((x0 + x1) / 2, side * (p + q) / 2, low + 0.05), (x1 - x0 - 0.02, q - p - 0.02, 0.10), 0.01, 1)
        reach = [x for x in stations(-WING_END, WING_END, 2.0)]
        cut = lambda x: min(e(x), deck_edge(RECESS[1]) - 2.62) if boat[0] - 0.01 < x < boat[1] + 0.01 else e(x)
        spots = sorted({*reach, boat[0], boat[1], boat[0] + 0.011 * (1 if side < 0 else 1), boat[1] - 0.011} & {x for x in (*reach, *boat, boat[0] + 0.011, boat[1] - 0.011) if abs(x) <= WING_END})
        for mat, h, up in (("cardeck", z, True), ("inner", low, False)):
            sheet(mat, [[V((x, side * mid, h)) for x in spots], [V((x, side * cut(x), h)) for x in spots]], (0, 0, h - 40 if up else h + 40))
        for s in SIDES:
            x = s * WING_END
            f.box("hazard", (x + s * 0.02, side * (inner + e(WING_END)) / 2, z - 0.20), (0.10, e(WING_END) - inner - (2.4 if s == side else 0), 0.42), 0.01, 1) if s != side else f.box("hazard", (x + s * 0.02, side * (inner + cut(x)) / 2, z - 0.20), (0.10, cut(x) - inner, 0.42), 0.01, 1)
            guard([V((x - s * 0.08, side * (inner + 0.1), z)), V((x - s * 0.08, side * ((e(WING_END) if s != side else cut(x)) - 0.1), z))], 1.1, 3, 1.3, "yellow")
        for x0, x1 in ((lo, hi),):
            guard([V((x, side * (mid - 0.02), z)) for x in (x0, x1)], 1.1, 3, 1.5, "yellow")
            guard([V((hi if side > 0 else lo, side * (inner + 0.1), z)), V((hi if side > 0 else lo, side * mid, z))], 1.1, 3, 1.4, "yellow")
        top, foot = V((a, 0, z)), V((b, 0, CAR_DECK + 0.02))
        rows = [[V((p.x, side * w, p.z + d)) for w in (y0, y1)] for d in (0, -0.18) for p in (top, foot)]
        sheet("cardeck", rows[:2], (0, 0, -50))
        sheet("inner", [[p + UP * 0.0 for p in rows[2]], [V((foot.x - side * 1.4, p.y, CAR_DECK + 0.001)) for p in rows[3]]], (0, 0, 50))
        for w in (y0 + 0.06, y1 - 0.04):
            beam("yellow", top + V((0, side * w, 0.02)), foot + V((0, side * w, 0.02)), 0.12, 0.20, 0.02)
        for x in stations(-41, 41, 4.1):
            if not lo - 0.3 < x < hi + 0.3:
                f.box("inner", (x, side * (inner + mid) / 2, low - 0.12), (0.12, mid - inner, 0.24), 0.01, 1)
            if not boat[0] - 0.2 < x < boat[1] + 0.2:
                f.box("inner", (x, side * (mid + e(x)) / 2, low - 0.12), (0.12, e(x) - mid + 0.02, 0.24), 0.01, 1)


def cabin_line(out=0.0):
    """the cabin's faceted end wall in plan, from the port side to the starboard, for the end at +x"""
    port_ = [(46.4, deck_edge(46.4) + out), (49.2 + out, 9.4), (50.6 + out, 5.0), (50.9 + out, 0.0)]
    return [V(p) for p in port_] + [V((x, -y)) for x, y in port_[::-1][1:]]


def cabin():
    """the passenger cabin: a row of windows down either side and a glazed front facing each end"""
    windows_ = [(*s, *CABIN_ROW) for s in holes("cabin")]
    for side in SIDES:
        plate("side", side, (-46.4, 46.4), (CABIN_DECK - 0.01, *CABIN_ROW, SUN_DECK - 0.02), windows_)
        for x0, x1, z0, z1 in windows_:
            port(side, x0, x1, z0, z1, "side", 0.30, 0.10)
            lit = R.random() < 0.45
            loop = rounded([(x0, z0, 0.30), (x1, z0, 0.30), (x1, z1, 0.30), (x0, z1, 0.30)], 4)
            pts = [V((p.x, side * (deck_edge(p.x) - 0.08), p.y)) for p in loop]
            f.add("litglass" if lit else "glass", pts, [list(range(len(pts))) if (pts[7] - pts[0]).cross(pts[14] - pts[0]).y * side > 0 else list(range(len(pts)))[::-1]])
        strip("green", [V((x, side * (deck_edge(x) - 0.01), CABIN_DECK - 0.02)) for x in stations(-46.4, 46.4, 2)], 0.16, 0.06, (0, side, 0), 0.02)
    for s in SIDES:
        line = [V((s * p.x, p.y)) for p in cabin_line()]
        ref = (s * 40, 0, 10)
        sheet("side", [[V((*p, z)) for p in line] for z in (CABIN_DECK - 0.01, SUN_DECK - 0.02)], ref)
        for a, b in zip(line, line[1:]):
            way = (b - a).normalized()
            out = V((-way.y, way.x, 0))
            if out.x * s < 0:
                out = -out
            long = (b - a).length
            n = max(int(long / 1.75), 1)
            right = UP.cross(out)
            for k in range(n):
                c = a.lerp(b, (k + 0.5) / n)
                doorway = abs(c.y) > 5.4 and abs(c.y) < 9.3 and k == (0 if c.y > 0 else n - 1)
                if doorway:
                    door("white", (*(c + out.xy * 0.01), CABIN_DECK), out, 0.95, 2.05)
                    continue
                with f.wall((*(c + out.xy * 0.0), 10.17), right, UP):
                    w, h = long / n - 0.26, 1.50
                    lean = 0.18
                    loop = [(p.x + lean * p.y * (1 if c.y * s > 0 else -1) * (abs(c.y) > 1), p.y) for p, _ in f.rounded_path(w - 0.1, h, 0.16, 4)]
                    f.prism("litglass" if R.random() < 0.5 else "glass", loop, -0.02, 0.012, 0, 1)
                    f.tube("side", [V((x, y, 0.012)) for x, y in loop], 0.03, 5, closed=True)


def sun_line(out=0.0):
    return outline(out, 47.0)


def sun_deck():
    """the open deck over the cabin, its rail, benches, rafts and boats' gear"""
    front = [(47.5, deck_edge(47.5) + 0.10, 1.5), (52.6, 8.4, 2.0), (53.4, 0.0, 6.0)]
    side_ = [(x, deck_edge(x) + 0.10, 0.0) for x in (0, 28, 32, 36, 40, 44)]
    quarter = side_ + front
    ring = quarter + [(x, -y, r) for x, y, r in quarter[::-1][1:]]
    ring = ring + [(-x, y, r) for x, y, r in ring[1:-1][::-1]]
    path = rounded(ring, 4)
    path = [p for k, p in enumerate(path) if (p - path[k - 1]).length > 1e-3]
    flat("sundeck", path, SUN_DECK)
    flat("inner", path, SUN_DECK - 0.26, up=False)
    swept("side", path, [(0.0, SUN_DECK - 0.27), (0.05, SUN_DECK - 0.24), (0.05, SUN_DECK + 0.06), (0.0, SUN_DECK + 0.10), (-0.10, SUN_DECK + 0.10), (-0.10, SUN_DECK - 0.01)], (0, 0, SUN_DECK))
    edge = [p - m * 0.05 for p, m in zip(path, outward(path))]
    guard([V((*p, SUN_DECK + 0.08)) for p in edge + edge[:1]], 1.06, 4, 1.7)
    for side in SIDES:
        for x in (-33.0, -20.5, -8.0, 8.0, 20.5, 33.0):
            y = side * (deck_edge(x) - 1.05)
            bench(x, y, SUN_DECK, 3.4, side)
        for x in (-14.8, 14.8, -27.0, 27.0):
            rafts(x, side)
        for x in (-41.5, -1.0, 41.5):
            ring_buoy((x, side * (deck_edge(x) - 0.02), SUN_DECK + 0.70), (0, -side, 0))


def bench(x, y, z, long, side):
    for u in (-long / 2 + 0.3, long / 2 - 0.3):
        f.box("iron", (x + u, y, z + 0.21), (0.07, 0.44, 0.42), 0.01, 1)
        beam("iron", (x + u, y + side * 0.20, z + 0.40), (x + u, y + side * 0.30, z + 0.92), 0.05, 0.05, 0.01)
    for d in (-0.18, -0.03, 0.12):
        f.box("green", (x, y + side * d, z + 0.44), (long, 0.12, 0.045), 0.01, 1)
    for h in (0.62, 0.80):
        f.box("green", (x, y + side * (0.16 + 0.19 * h), z + h), (long, 0.045, 0.12), 0.01, 1)


def rafts(x, side):
    """a tilted cradle of liferaft canisters just inside the rail"""
    y = side * (deck_edge(x) - 0.62)
    for k in range(3):
        c = V((x + 1.75 * (k - 1), y, SUN_DECK + 0.72))
        f.lathe("white", c - V((0.75, 0, 0)), c + V((0.75, 0, 0)), [(0.02, 0), (0.28, 0.03), (0.35, 0.10), (0.35, 0.47), (0.375, 0.475), (0.375, 0.525), (0.35, 0.53), (0.35, 0.90), (0.28, 0.97), (0.02, 1)], 18)
        for u in (-0.42, 0.42):
            f.box("steel", (c.x + u, y, SUN_DECK + 0.20), (0.07, 0.52, 0.40), 0.01, 1)
            f.torus("iron", c + V((u, 0, 0)), (1, 0, 0), 0.355, 0.014, 20, 5)


def lounge():
    """the glass-sided shelter under its roof of solar panels, at the +x end"""
    x0, x1, half, z0, z1 = 21.6, 36.6, 9.2, SUN_DECK, SUN_DECK + 2.62
    top = lambda y: z1 + 0.42 * (1 - abs(y) / (half + 0.4))
    posts = [(x, side * half) for side in SIDES for x in np.linspace(x0, x1, 8)] + [(x, y) for x in (x0, x1) for y in np.linspace(-half, half, 9)[1:-1]]
    for x, y in posts:
        f.box("white", (x, y, (z0 + top(y)) / 2 - 0.04), (0.11, 0.11, top(y) - z0 - 0.08), 0.01, 1)
    for side in SIDES:
        xs = np.linspace(x0, x1, 8)
        for a, b in zip(xs, xs[1:]):
            f.box("clear", ((a + b) / 2, side * half, z0 + 1.36), (b - a - 0.12, 0.02, 2.05), 0.004, 1)
        for h in (z0 + 0.30, z0 + 2.42):
            f.box("white", ((x0 + x1) / 2, side * half, h), (x1 - x0, 0.09, 0.10), 0.01, 1)
        f.box("white", ((x0 + x1) / 2, side * half, z0 + 0.13), (x1 - x0, 0.05, 0.26), 0.01, 1)
    ys = np.linspace(-half, half, 9)
    for x in (x0, x1):
        for a, b in zip(ys, ys[1:]):
            if abs(a + b) < 0.1 or abs(abs(a + b) / 2 - 1.15) < 0.1:
                continue
            f.box("clear", (x, (a + b) / 2, z0 + 1.36), (0.02, b - a - 0.12, 2.05), 0.004, 1)
            f.box("white", (x, (a + b) / 2, z0 + 0.13), (0.05, b - a, 0.26), 0.01, 1)
            f.box("white", (x, (a + b) / 2, z0 + 0.30), (0.09, b - a, 0.10), 0.01, 1)
        f.box("white", (x, 0, z0 + 2.42), (0.09, 2 * half, 0.10), 0.01, 1)
    slope = math.atan2(0.42, half + 0.4)
    for side in SIDES:
        with f.wall(((x0 + x1) / 2, side * (half + 0.4) / 2, z1 + 0.21), (1, 0, 0), V((0, 1, -side * math.tan(slope)))):
            wide = (half + 0.4) / math.cos(slope)
            for u in np.linspace(-(x1 - x0) / 2 - 0.2, (x1 - x0) / 2 + 0.2, 9):
                f.box("white", (u, 0, 0.0), (0.08, wide, 0.12), 0.01, 1)
            for v in np.linspace(-wide / 2 + 0.04, wide / 2 - 0.04, 6):
                f.box("white", (0, v, 0.0), (x1 - x0 + 0.5, 0.08, 0.10), 0.01, 1)
            for i in range(8):
                for j in range(5):
                    u, v = -(x1 - x0) / 2 - 0.2 + (i + 0.5) * (x1 - x0 + 0.4) / 8, -wide / 2 + (j + 0.5) * wide / 5
                    f.box("solar", (u, v, 0.085), ((x1 - x0 + 0.4) / 8 - 0.16, wide / 5 - 0.16, 0.035), 0.006, 1)
                    f.surround("steel", (u, v, 0.07), (x1 - x0 + 0.4) / 8 - 0.16, wide / 5 - 0.16, 0.01, [(0, 0), (0, 0.042), (0.02, 0.042), (0.02, -0.02)], 1)
    for x in (24.6, 28.2, 31.8, 34.8):
        for side in SIDES:
            bench(x, side * 4.6, z0, 2.4, side)


HOUSE = [(53.2, 4.6), (52.0, 6.7), (48.0, 7.0), (45.6, 13.2), (42.9, 13.2), (41.4, 7.0), (37.0, 7.0)]


def bridge_deck():
    """the house under the wheelhouse and the deck on it, whose wings run out to the ship's side"""
    block_ = [V(p) for p in ((51.4, 3.6), (50.0, 6.0), (38.4, 6.0), (38.4, -6.0), (50.0, -6.0), (51.4, -3.6))]
    sheet("white", [[V((*p, z)) for p in block_] for z in (SUN_DECK - 0.01, HOUSE_DECK - 0.2)], (45, 0, 13), closed=True)
    for a, b in zip(block_, block_[1:] + block_[:1]):
        way = (a - b).normalized()
        out = V((way.y, -way.x, 0))
        out = out if out.dot(V((*(a + b) / 2, 0)) - V((45, 0, 0))) > 0 else -out
        long = (b - a).length
        n = max(int(long / 2.2), 1)
        for k in range(n):
            c = a.lerp(b, (k + 0.5) / n)
            if long > 11 and k == n // 2 and abs(out.x) < 0.5 or out.x < -0.5 and k in (1, n - 2):
                door("green", (*c, SUN_DECK), out, 0.95, 2.05)
                continue
            with f.wall((*c, SUN_DECK + 1.62), UP.cross(out), UP):
                f.surround("white", (0, 0, 0), 1.25, 0.95, 0.12, [(0.0, 0.0), (0.0, 0.05), (0.07, 0.05), (0.09, 0.0)], 4)
                f.prism("litglass" if R.random() < 0.5 else "glass", [(p.x, p.y) for p, _ in f.rounded_path(1.25, 0.95, 0.12, 4)], -0.02, 0.014, 0, 1)
    path = [V(p) for p in HOUSE] + [V((x, -y)) for x, y in HOUSE[::-1]]
    flat("greendeck", path, HOUSE_DECK)
    flat("white", path, HOUSE_DECK - 0.22, up=False)
    swept("white", path, [(0, HOUSE_DECK - 0.23), (0.04, HOUSE_DECK - 0.20), (0.04, HOUSE_DECK + 0.06), (0, HOUSE_DECK + 0.10), (-0.08, HOUSE_DECK + 0.10), (-0.08, HOUSE_DECK - 0.01)], (45, 0, HOUSE_DECK))
    edge = [p - m * 0.04 for p, m in zip(path, outward(path))]
    guard([V((*p, HOUSE_DECK + 0.08)) for p in edge], 1.06, 4, 1.3)
    for side in SIDES:
        guard([V((edge[0].x, side * y, HOUSE_DECK + 0.08)) for y in (edge[0].y, 0.30)], 1.06, 4, 1.3)
    for side in SIDES:
        for x in (43.3, 45.2):
            f.box("white", (x, side * 12.7, (SUN_DECK + HOUSE_DECK) / 2 - 0.1), (0.16, 0.16, HOUSE_DECK - SUN_DECK - 0.2), 0.02, 1)
        beam("white", (44.25, side * 6.0, HOUSE_DECK - 0.36), (44.25, side * 13.0, HOUSE_DECK - 0.36), 0.16, 0.28, 0.02)
        f.lathe("iron", (44.6, side * 12.3, HOUSE_DECK), (44.6, side * 12.3, HOUSE_DECK + 1.42), [(0.16, 0), (0.05, 0.05), (0.05, 0.62), (0.22, 0.66), (0.25, 0.90), (0.14, 1)], 18)
        f.box("navGreen" if side < 0 else "navRed", (47.0, side * (lerp(7.0, 13.2, (48.0 - 47.0) / 2.4) + 0.14), HOUSE_DECK + 0.62), (0.36, 0.22, 0.32), 0.04, 2)
        ring_buoy((43.6, side * 13.02, HOUSE_DECK + 0.72), (0, -side, 0))


def seams():
    """the pillars of the wheelhouse at sill height, round the front from port to starboard"""
    out = []
    for (x0, y0), (x1, y1), n in zip(FRONT, FRONT[1:], (4, 2, 2)):
        out += [V((lerp(x0, x1, k / n), lerp(y0, y1, k / n))) for k in range(n)]
    out.append(V(FRONT[-1]))
    return out + [V((p.x, -p.y)) for p in out[::-1][1:]]


def leaning(p, h, inset=0.0):
    """where the wheelhouse wall stands at a height, its windows leaning out"""
    out = V((clamp((p.x - 49.0) / 2.0), 0)) if abs(p.y) < 2.71 else V((0, math.copysign(1, p.y))) if p.x < 49.29 else V((0.79, math.copysign(0.61, p.y)))
    k = LEAN * clamp((h - SILL) / (HEAD - SILL)) * (0.0 if p.x < DOOR_POST else 1.0)
    out = out.normalized() if out.length else out
    return V((*(p + out * (k - inset)), h))


def wheelhouse():
    line, ref = seams(), (47, 0, HOUSE_DECK + 1.4)
    roof = HOUSE_TOP
    for low, high in ((HOUSE_DECK - 0.01, SILL), (HEAD, roof)):
        sheet("white", [[leaning(p, h) for p in line] for h in (low, high)], ref)
    sheet("white", [[V((44.2, y, h)) for y in (-4.9, 4.9)] for h in (HOUSE_DECK - 0.01, roof)], ref)
    for p in line:
        beam("white", leaning(p, SILL - 0.05), leaning(p, HEAD + 0.05), 0.12, 0.12, 0.02)
    for a, b in zip(line, line[1:]):
        q = [leaning(p, h, 0.03) for p, h in ((a, SILL), (b, SILL), (b, HEAD), (a, HEAD))]
        n = (q[1] - q[0]).cross(q[3] - q[0])
        by_door = max(a.x, b.x) < DOOR_POST
        f.add("white" if by_door else "windscreen", q, [[0, 1, 2, 3] if n.dot(q[0] - V(ref)) > 0 else [3, 2, 1, 0]])
    brow = lambda out, h: [V((*p, h)) for p in rounded([(43.2 - out, 5.7 + out, 0.3), (50.0 + out * 0.6, 5.7 + out, 0.6), (52.2 + out, 3.0, 0.8), (52.2 + out, -3.0, 0.8), (50.0 + out * 0.6, -5.7 - out, 0.6), (43.2 - out, -5.7 - out, 0.3)], 4)]
    rows = [brow(0.05, roof - 0.16), brow(0.05, roof - 0.10), brow(-0.30, roof + 0.42), brow(-0.38, roof + 0.46)]
    sheet("green", rows, ref, closed=True)
    flat("greendeck", [p.xy for p in rows[-1]], roof + 0.46)
    flat("white", [p.xy for p in rows[0]], roof - 0.16, up=False)
    for side in SIDES:
        door("white", (45.0, side * 4.9, HOUSE_DECK), (0, side, 0), 0.9, 2.05)
        for x in (46.4, 48.2):
            f.box("steel", (x, side * 4.98, SILL - 0.22), (0.06, 0.16, 0.06), 0.01, 1)
        f.lathe("steel", (49.7, side * 3.6, roof + 0.44), (49.7, side * 3.6, roof + 0.86), [(0.10, 0), (0.05, 0.2), (0.05, 1)], 12)
        f.lathe("iron", (49.45, side * 3.6, roof + 1.06), (49.95, side * 3.6, roof + 1.10), [(0.10, 0), (0.20, 0.2), (0.24, 1)], 18)
        f.lathe("lamp", (49.94, side * 3.6, roof + 1.10), (49.97, side * 3.6, roof + 1.10), [(0.21, 0), (0.18, 1)], 18)
    f.box("wood", (51.05, 0, SILL - 0.46), (0.06, 4.7, 0.56), 0.02, 2)
    lettering_on("gilt", "WENATCHEE", (51.09, 0, SILL - 0.46), (0, 1, 0), UP, 0.46, 0.012, "Times New Roman Bold.ttf", 1.12)
    f.tube("white", [V((51.0, 0, HOUSE_DECK + 0.34)), V((53.2, 0, HOUSE_DECK + 0.55)), V((60.5, 0, HOUSE_DECK + 1.25))], 0.045, 8)
    f.tube("white", [V((53.2, 0, HOUSE_DECK + 0.55)), V((53.2, 0, HOUSE_DECK + 0.02))], 0.04, 6)
    f.lathe("lamp", (60.5, 0, HOUSE_DECK + 1.24), (60.5, 0, HOUSE_DECK + 1.44), [(0.05, 0), (0.07, 0.5), (0.03, 1)], 10)
    bell = V((52.2, 3.4, HOUSE_DECK + 0.75))
    f.lathe("bronze", bell, bell + UP * 0.34, [(0.17, 0), (0.16, 0.04), (0.12, 0.35), (0.10, 0.75), (0.05, 0.98), (0.01, 1)], 22)
    f.tube("steel", [V((52.2, 3.16, HOUSE_DECK)), V((52.2, 3.16, HOUSE_DECK + 1.16)), V((52.2, 3.64, HOUSE_DECK + 1.16)), V((52.2, 3.64, HOUSE_DECK))], 0.022, 6)
    f.tube("steel", [bell + UP * 0.33, bell + UP * 0.42], 0.02, 6)


def mast():
    """the tapering mast behind the wheelhouse with its radars, lights and flag halyards"""
    foot, tall = V((41.0, 0, HOUSE_DECK - 0.05)), 12.2
    at = lambda h: V((-0.10 * h, 0, h))
    size = lambda h: (lerp(0.78, 0.26, h / tall), lerp(0.62, 0.22, h / tall))
    ring = lambda h: [foot + at(h) + V((dx * size(h)[0], dy * size(h)[1], 0)) for dx, dy in ((1, .55), (.55, 1), (-.55, 1), (-1, .55), (-1, -.55), (-.55, -1), (.55, -1), (1, -.55))]
    sheet("white", [ring(h) for h in (0, 5, tall)], foot + UP * 5, closed=True)
    f.add("white", ring(tall), [list(range(8)) if (ring(tall)[1] - ring(tall)[0]).cross(ring(tall)[2] - ring(tall)[0]).z > 0 else list(range(8))[::-1]])
    for h, out, long, wide in ((5.6, 1.35, 3.3, 1.7), (7.9, 1.05, 2.4, 1.3)):
        c = foot + at(h)
        f.box("white", c + V((out * 0.62, 0, 0)), (out * 1.7, wide, 0.09), 0.02, 1)
        for y in SIDES:
            f.tube("white", [c + V((0.0, y * 0.2, -0.85)), c + V((out * 1.25, y * wide * 0.4, -0.03))], 0.045, 6)
        guard([c + V((out * 1.42, y * wide * 0.48, 0.04)) for y in SIDES], 0.55, 2, 1.0, "white")
        p = c + V((out * 0.86, 0, 0.04))
        f.lathe("steel", p, p + UP * 0.46, [(0.22, 0), (0.20, 0.7), (0.10, 0.8), (0.10, 1)], 16)
        with f.turned(p + UP * 0.56, "Z", 28 if h < 6 else -40):
            f.box("white", (0, 0, 0), (0.24, long, 0.20), 0.06, 2)
    f.tube("white", [foot + at(9.7) + V((0, y, 0)) for y in (-2.3, 2.3)], 0.055, 8)
    for y in (-2.2, -1.2, 1.2, 2.2):
        p = foot + at(9.7) + V((0, y, 0))
        f.tube("steel", [p, p + UP * (1.8 if abs(y) > 2 else 1.1)], 0.016, 5)
        f.tube("rope", [p, foot + V((-0.6, y * 0.42, 0.95))], 0.007, 3)
    f.lathe("white", foot + at(tall) - UP * 0.05, foot + at(tall) + V((0, 0, 2.3)), [(0.07, 0), (0.025, 1)], 8)
    for h in (7.0, 9.1, 11.4):
        c = foot + at(h) + V((size(h)[0] + 0.16, 0, 0))
        f.box("white", c - UP * 0.10 - V((0.10, 0, 0)), (0.36, 0.22, 0.04), 0.01, 1)
        f.lathe("lamp", c - UP * 0.09, c + UP * 0.12, [(0.08, 0), (0.09, 0.5), (0.05, 1)], 12)
    ladder(foot + V((-0.86, 0, 0.0)), foot.z + 4.6, (-1, 0, 0), "white")


def midship():
    """the long deckhouse amidships with its sloping glazed ends, and the fan room on top of it"""
    half, z0, z1, long, foot = 7.8, SUN_DECK, SUN_DECK + 2.85, 13.6, 16.2
    for side in SIDES:
        wall_ = [(-foot, z0), (foot, z0), (long, z1), (-long, z1)]
        f.add("white", [V((x, side * half, z)) for x, z in wall_], [[0, 1, 2, 3] if side < 0 else [3, 2, 1, 0]])
        for x in np.arange(-11.6, 11.7, 2.32):
            if abs(abs(x) - 4.64) < 0.1:
                door("green", (x, side * half, z0), (0, side, 0), 0.95, 2.05)
                continue
            with f.wall((x, side * half, z0 + 1.62), (-side, 0, 0), UP):
                f.surround("white", (0, 0, 0), 1.30, 0.95, 0.12, [(0.0, 0.0), (0.0, 0.05), (0.07, 0.05), (0.09, 0.0)], 4)
                f.prism("litglass" if R.random() < 0.5 else "glass", [(p.x, p.y) for p, _ in f.rounded_path(1.30, 0.95, 0.12, 4)], -0.02, 0.014, 0, 1)
    for s in SIDES:
        a, b = V((s * foot, 0, z0)), V((s * long, 0, z1))
        slope = (b - a).normalized()
        with f.wall(a, (0, s, 0), slope):
            tall = (b - a).length
            f.add("white", [V((-half, 0, 0)), V((half, 0, 0)), V((half, tall, 0)), V((-half, tall, 0))], [[0, 1, 2, 3]])
            for k in range(7):
                u = (k - 3) * 2.14
                f.box("glass", (u, tall / 2 + 0.05, 0.012), (1.88, tall - 0.75, 0.03), 0.01, 1)
                f.surround("white", (u, tall / 2 + 0.05, 0.0), 1.88, tall - 0.75, 0.03, [(0, 0), (0, 0.06), (0.10, 0.06), (0.10, 0)], 2)
    top = [V(p) for p in ((long + 0.25, half + 0.3), (-long - 0.25, half + 0.3), (-long - 0.25, -half - 0.3), (long + 0.25, -half - 0.3))]
    flat("sundeck", top, z1 + 0.12)
    flat("white", top, z1 - 0.06, up=False)
    swept("white", top, [(0, z1 - 0.06), (0, z1 + 0.18), (-0.10, z1 + 0.18), (-0.10, z1 + 0.11)], (0, 0, z1))
    guard([V((x, y, z1 + 0.12)) for x, y in ((13.7, 7.95), (-13.7, 7.95), (-13.7, -7.95), (13.7, -7.95), (13.7, 7.95))], 1.05, 3, 1.7)
    f.box("white", (0, 0, z1 + 0.12 + 0.72), (18.8, 11.0, 1.46), 0.08, 2)
    f.box("sundeck", (0, 0, z1 + 1.56), (18.4, 10.6, 0.05), 0.02, 1)
    for side in SIDES:
        for x in (-7.4, -4.4, 4.4, 7.4):
            with f.wall((x, side * 5.5, z1 + 0.86), (-side, 0, 0), UP):
                f.surround("white", (0, 0, 0), 2.3, 0.86, 0.04, [(0, 0), (0, 0.07), (0.06, 0.07), (0.06, 0)], 2)
                f.box("iron", (0, 0, 0.002), (2.3, 0.86, 0.02), 0.005, 1)
                for h in np.linspace(-0.36, 0.36, 7):
                    f.box("grey", (0, h, 0.03), (2.26, 0.045, 0.06), 0.01, 1)
        for x in (-7.6, 7.6):
            f.lathe("white", (x, side * 3.6, z1 + 1.56), (x, side * 3.6, z1 + 2.55), [(0.30, 0), (0.30, 0.55), (0.52, 0.60), (0.52, 0.86), (0.20, 1)], 20)


def funnel():
    """the single broad stack, black-topped, with the state system's badge on either side"""
    z0, z1 = SUN_DECK + 2.85 + 1.56, FUNNEL_TOP
    long, wide = (lambda t: lerp(5.9, 4.7, t)), (lambda t: lerp(2.95, 2.45, t))
    ring = lambda t, k=1.0, out=0.0: [V((*p, lerp(z0, z1, t))) for p in rounded([(long(t) * k + out, wide(t) * k + out, 0.55), (-long(t) * k - out, wide(t) * k + out, 0.55), (-long(t) * k - out, -wide(t) * k - out, 0.55), (long(t) * k + out, -wide(t) * k - out, 0.55)], 5)]
    steps = [("green", 0.0, 0), ("green", 0.17, 0), ("white", 0.17, 0), ("white", 0.76, 0), ("soot", 0.76, 0.10), ("soot", 0.80, 0.14), ("soot", 0.97, 0.14), ("soot", 1.0, 0.06)]
    sheet(lambda i: steps[i][0], [ring(t, 1.0, out) for _, t, out in steps], (0, 0, z0 + 3), closed=True)
    flat("soot", [p.xy for p in ring(1.0, 0.985)], z1 - 0.02)
    for x, y, r, h in ((-3.0, 0.9, 0.36, 1.0), (-3.0, -0.9, 0.36, 1.0), (-0.9, 0.9, 0.36, 1.0), (-0.9, -0.9, 0.36, 1.0), (1.4, 0.8, 0.20, 0.8), (1.4, -0.8, 0.20, 0.8), (3.0, 0.0, 0.42, 0.7)):
        f.lathe("soot", (x, y, z1 - 0.1), (x, y, z1 + h), [(r, 0), (r, 1), (r * 0.86, 1), (r * 0.86, 0.6), (0.01, 0.6)], 22)
    for side in SIDES:
        t = 0.46
        lean = V((0, -side * (wide(0) - wide(1)), z1 - z0)).normalized()
        with f.wall((0, side * (wide(t) + 0.0), lerp(z0, z1, t)), (-side, 0, 0), lean):
            f.lathe("tee", (0, 0, -0.02), (0, 0, 0.03), [(1.62, 0), (1.62, 1)], 56)
            f.lathe("white", (0, 0, 0.0), (0, 0, 0.040), [(1.38, 0), (1.38, 1)], 56)
            f.prism("tee", [(-0.98, 0.78), (-0.98, 0.34), (-0.24, 0.34), (-0.24, -0.98), (0.24, -0.98), (0.24, 0.34), (0.98, 0.34), (0.98, 0.78)], 0.0, 0.055, 0, 1)
            for u in (-3.9, 3.9):
                f.surround("soot", (u, 1.05, 0), 1.5, 1.7, 0.05, [(0, 0), (0, 0.06), (0.06, 0.06), (0.06, 0)], 2)
                f.box("iron", (u, 1.05, 0.0), (1.5, 1.7, 0.02), 0.005, 1)
                for h in np.linspace(-0.76, 0.76, 11):
                    f.box("grey", (u, 1.05 + h, 0.025), (1.46, 0.05, 0.05), 0.01, 1)


def names():
    """her name and port in white on the green at each quarter, with the mooring ports beside them"""
    for side in SIDES:
        for s in SIDES:
            text, x, z, pitch = "WENATCHEE", s * 56.2, 4.62, 0.76
            for line, high, gap, level in ((text, 0.86, pitch, z), ("SEATTLE, WA.", 0.40, 0.33, z - 0.92)):
                for k, letter in enumerate(line):
                    if letter == " ":
                        continue
                    at = x - side * (k - (len(line) - 1) / 2) * gap
                    p = lambda a: V((a, side * deck_edge(a), level))
                    right = (p(at - side * 0.3) - p(at + side * 0.3)).normalized()
                    out = right.cross(UP).normalized()
                    lettering_on("letters", letter, p(at) + out * 0.02, right, UP, high, 0.008, "Arial Bold.ttf")
            for x in (50.4, 62.6):
                p, q = V((s * x, side * deck_edge(x), 3.45)), V((s * (x + 0.2), side * deck_edge(x + 0.2), 3.45))
                right = (q - p).normalized() * (-s * side)
                with f.wall(p, right, UP):
                    f.torus("band", (0, 0, 0.02), (0, 0, 1), 0.34, 0.085, 28, 8)
                    f.lathe("iron", (0, 0, 0.0), (0, 0, 0.012), [(0.32, 0), (0.32, 1)], 28)


def mooring():
    """what stands on the open ends of the car deck: capstan, bollards, transfer-span gear, and the bulwark's knees"""
    for side in SIDES:
        for x, inboard in ((62.6, 0.95), (59.0, 0.95)):
            y = side * (deck_edge(x) - inboard)
            f.box("iron", (x, y, CAR_DECK + 0.04), (1.35, 0.5, 0.08), 0.02, 1)
            for u in (-0.42, 0.42):
                f.lathe("iron", (x + u, y, CAR_DECK + 0.06), (x + u, y, CAR_DECK + 0.78), [(0.17, 0), (0.16, 0.8), (0.22, 0.86), (0.22, 0.96), (0.15, 1)], 16)
        for x in (57.0, 60.8, 64.2, 66.0):
            foot, top = deck_edge(x) - SKIN + 0.01, min(side_top(x), 5.2)
            wedge("inner", [V((x + d, side * y, z)) for d in (-0.03, 0.03) for y, z in ((foot, CAR_DECK), (foot - 0.42, CAR_DECK), (foot, top))])
    y = 6.95
    for side in SIDES:
        f.lathe("yellow", (52.6, side * y, CAR_DECK), (52.6, side * y, CAR_DECK + 1.0), [(0.11, 0), (0.11, 0.94), (0.06, 1)], 14)
        f.lathe("yellow", (48.6, side * y, CAR_DECK), (48.6, side * y, CAR_DECK + 1.0), [(0.11, 0), (0.11, 0.94), (0.06, 1)], 14)


def running_gear():
    """at each end one screw ahead of one deep rudder"""
    hub, r = V((59.9, 0, -3.25)), 1.95
    f.lathe("bottom", (55.2, 0, -3.25), (59.7, 0, -3.25), [(0.62, 0), (0.42, 1)], 24)
    f.lathe("bronze", hub - V((0.35, 0, 0)), hub + V((0.95, 0, 0)), [(0.40, 0), (0.42, 0.35), (0.30, 0.75), (0.02, 1)], 24)
    for k in range(4):
        a = k * math.pi / 2 + 0.4
        out, round_ = V((0, math.cos(a), math.sin(a))), V((0, -math.sin(a), math.cos(a)))
        rows = []
        for t in np.linspace(0.12, 1, 10):
            wide, pitch = 1.15 * math.sin(math.pi * min(t * 0.86 + 0.10, 1)) ** 0.7, math.radians(lerp(62, 24, t))
            rows.append([hub + V((0.15, 0, 0)) + out * (r * t) + (round_ * math.cos(pitch) + V((1, 0, 0)) * math.sin(pitch)) * (u * wide / 2) for u in np.linspace(-1, 1, 7)])
        for flip in (False, True):
            sheet("bronze", rows, hub + V((9, 0, 0)), flip=flip)
    path = [V((61.6 + 3.4 * t, 0.30 * math.sin(math.pi * t ** 0.6) ** 0.9 * s)) for s, ts in ((1, np.linspace(0, 1, 12)), (-1, np.linspace(1, 0, 12)[1:-1])) for t in ts]
    rows = [[V((p.x, p.y, z)) for p in path] for z in (-5.35, -1.35)]
    sheet("bottom", rows, (63.2, 0, -3.3), closed=True)
    for z, up in ((-5.35, False), (-1.35, True)):
        flat("bottom", path, z, up)
    f.lathe("bottom", (62.7, 0, -1.6), (62.7, 0, 1.0), [(0.26, 0), (0.26, 1)], 18)


VIEWS = {
    "whole": ((150, 105, 42), (4, 0, 7), 44), "side": ((0, 260, 14), (0, 0, 9), 62), "end": ((128, 14, 16), (40, 0, 8), 45), "mouth": ((84, 5, 6), (30, 0, 5.4), 30), "lanes": ((64, 0, 4.4), (0, 0, 4.6), 24), "wing": ((52, 11, 7.2), (20, 9.6, 5.6), 24), "house": ((72, 26, 27), (44, 0, 16), 42), "bridge": ((64, 11, 19.5), (47, 0, 16.6), 42),
    "top": ((-30, 46, 52), (4, 0, 12), 36), "funnel": ((-22, 28, 23), (0, 0, 18), 40), "ports": ((20, 44, 9), (8, 13, 6.5), 40), "berth": ((50, 34, 6.5), (43, 12, 4.6), 50), "name": ((72, 34, 7), (57, 9, 5.5), 40), "over": ((0, 1, 210), (0, 0, 0), 48), "screw": ((92, 34, -8), (60, 0, -1), 45), "low": ((110, 60, 3), (30, 0, 8), 40),
}
PARTS = (hull, plating, shelter_deck, casings, upper_decks, cabin, sun_deck, ends(lounge), ends(bridge_deck), ends(wheelhouse), ends(mast), midship, funnel, names, ends(mooring), ends(running_gear))


def picture_it(names_):
    assemble("ferry", PARTS, COLOURS, {})
    use_gpu(24)
    scene = bpy.context.scene
    scene.view_settings.view_transform = "AgX"
    scene.world = bpy.data.worlds.new("sky")
    scene.world.use_nodes = True
    scene.world.node_tree.nodes["Background"].inputs[0].default_value = (0.55, 0.70, 0.88, 1)
    scene.world.node_tree.nodes["Background"].inputs[1].default_value = 0.8
    bpy.data.materials["lamp"].node_tree.nodes["Principled BSDF"].inputs["Emission Strength"].default_value = 18
    for pane in ("clear", "windscreen"):
        bpy.data.materials[pane].node_tree.nodes["Principled BSDF"].inputs["Alpha"].default_value = 0.25
    sun = bpy.data.objects.new("sun", bpy.data.lights.new("sun", "SUN"))
    sun.data.energy, sun.data.angle, sun.rotation_euler = 4.5, 0.01, (-0.75, 0.45, 0.25)
    scene.collection.objects.link(sun)
    if "screw" not in names_:
        bpy.ops.mesh.primitive_plane_add(size=3000)
        bpy.context.object.data.materials.append(material("sea", (0.004, 0.022, 0.034), 0.15))
    for name in names_:
        look(f"fe-{name}", *VIEWS[name], (1200, 800), 0.2)


if __name__ == "__main__":
    mode = sys.argv[sys.argv.index("--") + 1]
    if mode == "look":
        picture_it(sys.argv[sys.argv.index("--") + 2:] or list(VIEWS))
    else:
        room.walls = {}
        bake("ferry", PARTS, mode, {}, [], COLOURS, {}, clear=("clear", "windscreen"))
