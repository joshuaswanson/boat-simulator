"""Builds the sea kayak and writes /tmp/lv1/kayak-raw.glb and /tmp/lv1/kayak_light.npy.
Run: blender -b --factory-startup --python kayak.py -- look|draft|final [views]"""
import sys
from pathlib import Path

from mathutils.bvhtree import BVHTree

sys.path.insert(0, str(Path(__file__).parent))
from kayak_lines import AFT_BULKHEAD, COCKPIT, COMPASS, FORE_BULKHEAD, HATCHES, RIM, SEAT, STEM, STERN, breadth, clamp, deck, ease, fullness, keel, lerp, opening, rim, sheer, wide
from motoryacht_kit import *
from room_bake import assemble, bake, look

SIGNAL = ((0.78, 0.045, 0.012), 0.35)
MANGO, WHITE, BLACK, STEEL = ((0.80, 0.30, 0.015), 0.2), ((0.76, 0.75, 0.71), 0.2), ((0.018, 0.018, 0.019), 0.6), ((0.6, 0.6, 0.6), 0.25, 1.0)
LOOSE = {"pump": {"tube": ((0.72, 0.50, 0.02), 0.35), "foam": ((0.60, 0.035, 0.02), 0.8), "grip": BLACK}, "bottle": {"clear": ((0.10, 0.28, 0.45), 0.1), "cap": BLACK}, "chart": {"sheet": ((0.6, 0.66, 0.66), 0.5), "edge": BLACK}, "sponge": {"foam": ((0.75, 0.55, 0.10), 0.95)}, "sparea": {"shaft": BLACK, "blade": SIGNAL}, "spareb": {"shaft": BLACK, "blade": SIGNAL}}
COLOURS = {
    "deck": MANGO, "hull": WHITE, "seam": BLACK, "keelstrip": BLACK, "coaming": BLACK, "inner": ((0.42, 0.42, 0.40), 0.6), "bulkhead": ((0.42, 0.42, 0.40), 0.6), "hatch": BLACK, "ladenfore": BLACK, "ladenaft": BLACK, "barefore": BLACK, "bareaft": BLACK, "line": ((0.62, 0.62, 0.58), 0.8), "fitting": BLACK, "steel": STEEL,
    "seat": ((0.022, 0.022, 0.023), 0.5), "foam": ((0.03, 0.03, 0.032), 0.9), "web": ((0.02, 0.02, 0.02), 0.9), "rail": ((0.5, 0.5, 0.5), 0.35, 1.0), "letters": BLACK, "base": BLACK, "dome": ((0.8, 0.8, 0.8), 0.05),
    "cardface": BLACK, "cardmarks": WHITE, "cardnorth": ((0.7, 0.03, 0.02), 0.4), "rudderblade": BLACK, "ruddersteel": STEEL, "pegport": BLACK, "pegstar": BLACK, "paddleshaft": BLACK, "paddleblade": SIGNAL, "paddlering": BLACK,
    **{f"loose_{thing}_{look_}": colour for thing, looks in LOOSE.items() for look_, colour in looks.items()},
}
SIDES = (1, -1)
UP, FORE, PORT = V((0, 0, 1)), V((1, 0, 0)), V((0, 1, 0))
STATIONS = [*(STEM + (STERN - STEM) * (0.5 - 0.5 * math.cos(math.pi * k / 90)) for k in range(91))][::-1]
SKIN = 0.005
MOUTH = [COCKPIT["middle"] - (COCKPIT["middle"] - COCKPIT["aft"]) * math.cos(a) for a in np.linspace(0, math.pi / 2, 22)] + [COCKPIT["middle"] + (COCKPIT["fore"] - COCKPIT["middle"]) * math.sin(a) for a in np.linspace(0, math.pi / 2, 34)[1:]]


def weld(mat):
    """joins the corners that neighbouring sheets share, so that light runs smoothly over the joint"""
    points, faces, _ = f.parts[mat]
    seen, kept, to = {}, [], []
    for p in points:
        key = tuple(round(c * 20000) for c in p)
        if key not in seen:
            seen[key] = len(kept)
            kept.append(p)
        to.append(seen[key])
    clean = []
    for face in faces:
        ring = [to[v] for v in face]
        ring = [v for k, v in enumerate(ring) if v != ring[k - 1]]
        if len(ring) > 2:
            clean.append(ring)
    f.parts[mat] = (kept, clean, [None] * len(clean))


def side_point(x, t, s, inset=0.0):
    return V((x, s * max(wide(x) * fullness(x, t) - inset, 0), lerp(keel(x), sheer(x), t) + inset * max(1 - 2.2 * t, 0)))


def hull():
    heights = [t ** 2 for t in np.linspace(0, 1, 26)]
    for s in SIDES:
        sheet("hull", [[side_point(x, t, s) for x in STATIONS] for t in heights], (0, 0, 0.1))
    weld("hull")
    for s in SIDES:
        out = lambda x, dz: wide(x) + 0.0022 - 0.4 * dz if dz > 0 else breadth(x, sheer(x) + dz)
        profile = [(-0.001, -0.011), (0.0022, -0.009), (0.0022, 0), (0, 0.004), (-0.0022, 0.0065)]
        sheet("seam", [[V((x, s * max(out(x, dz) + proud, 0), sheer(x) + dz)) for x in STATIONS] for proud, dz in profile], (0, 0, 0.1))
    strip = [x for x in STATIONS if x < -1.35 or x > 1.35]
    for run in ([x for x in strip if x < 0], [x for x in strip if x > 0]):
        sheet("keelstrip", [[V((x, w * min(0.011, breadth(x, keel(x) + 0.006) + 0.002), keel(x) + z)) for x in run] for w, z in ((-1, 0.004), (-0.8, -0.0016), (0, -0.0026), (0.8, -0.0016), (1, 0.004))], (0, 0, 1))


def topside():
    """the deck, left open where the cockpit is"""
    stations = sorted({*(round(float(x), 5) for x in STATIONS if not COCKPIT["aft"] <= x <= COCKPIT["fore"]), *(round(float(x), 5) for x in MOUTH), *(round(at + long * k, 5) for at, _, long, _ in HATCHES.values() for k in np.linspace(-1.6, 1.6, 33))})
    inner = lambda x: opening(x) + RIM * 0.3 if COCKPIT["aft"] < x < COCKPIT["fore"] else 0.0
    across = np.linspace(0, 1, 30)
    for s in SIDES:
        sheet("deck", [[V((x, s * lerp(inner(x), wide(x), k), deck(x, lerp(inner(x), wide(x), k)))) for x in stations] for k in across], (0, 0, -3))
    weld("deck")
    inboard = [x for x in stations if AFT_BULKHEAD <= x <= FORE_BULKHEAD]
    for s in SIDES:
        sheet("inner", [[V((x, s * lerp(inner(x), wide(x) - SKIN, k), deck(x, lerp(inner(x), wide(x), k)) - SKIN)) for x in inboard] for k in np.linspace(0, 1, 12)], (0, 0, 3))
        sheet("inner", [[side_point(x, t, s, SKIN) for x in inboard] for t in [t ** 2 for t in np.linspace(0, 1, 16)]], (0, 0, 0.12), flip=True)
    weld("inner")
    for x, way in ((AFT_BULKHEAD, 1), (FORE_BULKHEAD, -1)):
        ring = [side_point(x, t, 1, SKIN) for t in np.linspace(0, 1, 18)] + [V((x, y, deck(x, y) - SKIN)) for y in np.linspace(wide(x) - SKIN, 0, 12)[1:]]
        ring += [V((p.x, -p.y, p.z)) for p in ring[::-1][1:-1]]
        f.add("bulkhead", ring, [list(range(len(ring))) if way > 0 else list(range(len(ring)))[::-1]])


def mouth_loop(grow, step=1):
    ring = [(x, opening(x)) for x in MOUTH[::step]]
    whole = [V((x, y)) for x, y in ring] + [V((x, -y)) for x, y in ring[::-1][1:-1]]
    return [p + m * grow for p, m in zip(whole, outward(whole))], whole


def coaming():
    profile = [(0.006, -1), (0.004, -0.030), (0.004, -0.010), (0.010, -0.0035), (RIM - 0.003, -0.0035), (RIM, 0.001), (RIM - 0.003, 0.0050), (0.006, 0.0050), (-0.001, 0.002), (-0.003, -0.006), (-0.003, -2), (0.001, -2.002)]
    rows = []
    for out, z in profile:
        ring, base = mouth_loop(out)
        rows.append([V((p.x, p.y, deck(q.x, abs(q.y)) - 0.006 if z == -1 else deck(q.x, abs(q.y)) - 0.012 + z + 2 if z < -1 else rim(clamp(q.x, COCKPIT["aft"], COCKPIT["fore"])) + z)) for p, q in zip(ring, base)])
    middle = (COCKPIT["middle"], 0, 0.27)
    rows = [list(row) for row in zip(*rows)]
    rows.append(rows[0])
    sheet("coaming", rows, middle)
    weld("coaming")
    points, faces, _ = f.parts["coaming"]
    top = [face for face in faces if all(points[v].z > rim(clamp(points[v].x, COCKPIT["aft"], COCKPIT["fore"])) + 0.0035 for v in face)]
    normal = lambda face: (points[face[1]] - points[face[0]]).cross(points[face[2]] - points[face[0]]).z
    if sum(normal(face) for face in top) < 0:
        f.parts["coaming"] = (points, [face[::-1] for face in faces], [None] * len(faces))


def on_deck(x, y, lift=0.0):
    return V((x, y, deck(x, y) + lift))


def hatches():
    for name, (at, aside, long, across) in HATCHES.items():
        base = hatch_base(at, aside, long, across)
        turns = np.linspace(0, math.tau, 56, endpoint=False)
        profile = [(1.10, -0.006), (1.07, 0.004), (1.03, 0.006), (1.02, 0.004), (1.015, 0.017), (1.0, 0.0215), (0.965, 0.0225), (0.925, 0.019), (0.90, 0.0125), (0.80, 0.0125), (0.60, 0.0165), (0.30, 0.0190), (0.001, 0.0195)]
        rows = [[V((at + long * k * math.cos(a), aside + across * k * math.sin(a), base(at + long * k * math.cos(a)) + z)) for a in turns] for k, z in profile]
        sheet("hatch", rows, (at, aside, base(at) - 0.4), closed=True)
        for k in (0.42, 0.56, 0.70):
            f.tube("hatch", [V((at + long * k * math.cos(a), aside + across * k * math.sin(a), base(at + long * k * math.cos(a)) + 0.0145 + 0.0035 * (0.8 - k))) for a in turns], 0.0022, 6, closed=True)
        tab = V((at - long * 1.0, aside, base(at - long) + 0.018))
        f.box("hatch", tab + V((-0.012, 0, 0.0)), (0.036, 0.030, 0.006), 0.0025, 2)


def fitting(x, y):
    """a moulded eye that the deck lines run through"""
    p, e = on_deck(x, y), 0.02
    out = V((-(deck(x + e, y) - deck(x - e, y)) / (2 * e), -(deck(x, y + e) - deck(x, y - e)) / (2 * e), 1)).normalized()
    f.lathe("fitting", p - out * 0.003, p + out * 0.007, [(0.0165, 0), (0.0165, 0.45), (0.013, 0.85), (0.009, 1)], 18)
    along = (FORE - out * FORE.dot(out)).normalized()
    f.tube("fitting", [p + along * 0.010 * math.cos(a) + out * (0.004 + 0.0125 * math.sin(a)) for a in np.linspace(0, math.pi, 10)], 0.0030, 8)
    return p + out * 0.0118


def lid(x, y):
    """the top of whatever is built onto the deck here"""
    height = deck(x, y)
    for at, aside, long, across in HATCHES.values():
        if math.hypot((x - at) / long, (y - aside) / across) < 1.06:
            height = max(height, hatch_base(at, aside, long, across)(x) + 0.0235)
    return height


def hatch_base(at, aside, long, across):
    slope = (deck(at + 0.4 * long, aside) - deck(at - 0.4 * long, aside)) / (0.8 * long)
    return lambda x: deck(at, aside + 0.3 * across) + slope * (x - at)


def laid(a, b, r, over=lid, steps=110):
    """a line pulled tight from one eye to another, bent only over what stands in its way"""
    spots = [a.lerp(b, t) for t in np.linspace(0, 1, steps)]
    spots = [spots[0], *(V((p.x, p.y, over(p.x, p.y) + r + 0.0008)) for p in spots[1:-1]), spots[-1]]
    taut = []
    for k, p in enumerate(spots):
        while len(taut) > 1 and (taut[-1][1].z - taut[-2][1].z) * (k - taut[-2][0]) <= (p.z - taut[-2][1].z) * (taut[-1][0] - taut[-2][0]):
            taut.pop()
        taut.append((k, p))
    at = [k for k, _ in taut]
    return [V((p.x, p.y, float(np.interp(k, at, [q.z for _, q in taut])))) for k, p in enumerate(spots)]


FORE_EYES, AFT_EYES = [0.46, 0.74, 1.02], [-1.14, -1.78]


def rigging():
    edge = lambda x: 0.80 * wide(x)
    for run in ((0.46, 0.74, 1.02, 1.62, 2.12), (-0.74, -1.14, -1.82, -2.20)):
        for s in SIDES:
            eyes = [fitting(x, s * edge(x)) for x in run]
            far = 2.33 if run[0] > 0 else -2.33
            end = on_deck(far, 0, 0.012)
            for a, b in zip(eyes, [*eyes[1:], end]):
                f.tube("line", laid(a, b, 0.0024), 0.0024, 7)
        far = 2.33 if run[0] > 0 else -2.33
        fitting(far, 0)
    at = lambda x, s: on_deck(x, s * edge(x) * 0.80, 0.0118)
    for x in (*FORE_EYES, *AFT_EYES):
        for s in SIDES:
            fitting(x, s * edge(x) * 0.80)
    for where, xs in (("fore", FORE_EYES), ("aft", AFT_EYES)):
        r = 0.0034
        for state, cargo_ in (("laden", stowed()), ("bare", [])):
            for a, b in zip(xs, xs[1:]):
                under = laid(at(a, 1), at(b, -1), r, draped(cargo_, r))
                f.tube(f"{state}{where}", under, r, 8)
                f.tube(f"{state}{where}", laid(at(a, -1), at(b, 1), r, draped([*cargo_, tube_mesh(under, r)], r)), r, 8)
            for x in xs:
                f.tube(f"{state}{where}", laid(at(x, 1), at(x, -1), r, draped(cargo_, r)), r, 8)
    for x, s in ((2.44, 1), (-2.44, -1)):
        root = on_deck(x, 0, 0.002)
        f.lathe("fitting", root - UP * 0.004, root + UP * 0.010, [(0.012, 0), (0.012, 0.6), (0.007, 1)], 14)
        hang = V((x + s * 0.055, 0.052, root.z - 0.030))
        f.tube("line", f.curve([root + UP * 0.008, root + V((s * 0.020, 0.020, 0.012)), V((x + s * 0.045, 0.040, root.z - 0.002)), hang], 7), 0.0026, 7)
        f.lathe("fitting", hang - FORE * 0.048 - UP * 0.004, hang + FORE * 0.048 - UP * 0.004, [(0.007, 0), (0.0105, 0.08), (0.0095, 0.3), (0.0125, 0.5), (0.0095, 0.7), (0.0105, 0.92), (0.007, 1)], 14)


def seating():
    x0, z0 = SEAT["x"], SEAT["z"]
    rows = []
    for u in np.linspace(-1, 1, 23):
        x = x0 + 0.19 * u
        dish = z0 + 0.052 * ease(0.15, 1, -u) ** 1.2 + 0.034 * ease(0.1, 1, u)
        half = 0.188 - 0.012 * abs(u) ** 3
        rows.append([V((x, half * v, dish - 0.014 * (1 - abs(v) ** 2) + 0.060 * ease(0.62, 1, abs(v)) ** 1.3)) for v in np.linspace(-1, 1, 29)])
    sheet("seat", rows, (x0, 0, -4))
    sheet("seat", [[p - UP * 0.006 for p in row] for row in rows], (x0, 0, 4))
    rimmed = rows[0] + [r[-1] for r in rows[1:]] + rows[-1][::-1][1:] + [r[0] for r in rows[::-1][1:-1]]
    f.tube("seat", rimmed, 0.0055, 8, closed=True)
    for s in SIDES:
        for x in (x0 - 0.15, x0 + 0.15):
            top, low = V((x, s * 0.190, z0 + 0.066)), V((x, s * (breadth(x, 0.0) - SKIN), -0.002))
            f.rod("web", top, low, 0.011, 10)
        f.box("foam", (x0, s * 0.211, 0.093), (0.24, 0.030, 0.090), 0.012, 4)
    band = []
    for z in np.linspace(0.035, 0.185, 9):
        lean = -0.075 - 0.20 * (z - 0.035)
        band.append([V((x0 - 0.115 + lean + 0.075 * abs(v) ** 2.2, 0.172 * v, z + 0.018 * (1 - v * v) * (1 if z > 0.11 else -1) * abs(z - 0.11) / 0.075)) for v in np.linspace(-1, 1, 25)])
    back = [[p + V((-0.018, 0, 0)) for p in row] for row in band]
    sheet("foam", band, (-3, 0, 0.1))
    sheet("web", back, (3, 0, 0.1))
    edge = band[0] + [r[-1] for r in band[1:]] + band[-1][::-1][1:] + [r[0] for r in band[::-1][1:-1]]
    f.tube("web", [p + V((-0.009, 0, 0)) for p in edge], 0.0098, 8, closed=True)
    for s in SIDES:
        tail = band[4][-1 if s > 0 else 0] + V((-0.008, 0, 0))
        f.tube("web", f.curve([tail, V((x0 + 0.02, s * 0.193, 0.125)), V((x0 + 0.22, s * 0.206, 0.165))], 8), 0.0060, 6)
        f.box("fitting", (x0 + 0.215, s * 0.208, 0.164), (0.034, 0.014, 0.026), 0.004, 2)
        brace = []
        for x in np.linspace(-0.10, 0.17, 12):
            hw = opening(x)
            hang = 0.052 * math.sin(math.pi * (x + 0.12) / 0.32) + 0.012
            brace.append([V((x, s * (hw - 0.004 - d * hang), rim(x) - 0.045 - z)) for d, z in ((0.0, -0.012), (0.3, -0.004), (0.8, 0.004), (1, 0.014), (0.95, 0.022), (0.4, 0.016), (0.0, 0.006))])
        centre = sum((sum(r, V((0, 0, 0))) / len(r) for r in brace), V((0, 0, 0))) / len(brace)
        sheet("foam", brace, centre, closed=True)
        for ring in (brace[0], brace[-1]):
            way = (ring[2] - ring[0]).cross(ring[4] - ring[0]).dot(ring[0] - centre) > 0
            f.add("foam", ring, [list(range(len(ring))) if way else list(range(len(ring)))[::-1]])


def footrests():
    for s, name in ((1, "pegport"), (-1, "pegstar")):
        wall = lambda x: s * (breadth(x, 0.035) - SKIN - 0.006)
        f.tube("rail", [V((x, wall(x), 0.035)) for x in np.linspace(0.46, 0.90, 12)], 0.0072, 8)
        for x in (0.46, 0.90):
            f.lathe("steel", (x, wall(x) - s * 0.004, 0.035), (x, wall(x) - s * 0.012, 0.035), [(0.012, 0), (0.012, 0.8), (0.007, 1)], 12)
        at = V((0.68, wall(0.68) - s * 0.062, 0.040))
        f.box(name, at, (0.020, 0.080, 0.088), 0.006, 4)
        for z in (-0.024, 0, 0.024):
            f.box(name, at + V((-0.0115, 0, z)), (0.005, 0.070, 0.007), 0.002, 1)
        f.box(name, at + V((0.0, s * 0.043, 0.004)), (0.060, 0.016, 0.026), 0.005, 2)


def rudder():
    x, z = STERN - 0.035, sheer(STERN)
    f.box("ruddersteel", (STERN + 0.010, 0, z + 0.004), (0.090, 0.020, 0.012), 0.004, 2)
    f.lathe("ruddersteel", (x, 0, z - 0.055), (x, 0, z + 0.040), [(0.0085, 0), (0.0085, 0.94), (0.005, 1)], 14)
    f.box("rudderblade", (x - 0.012, 0, z - 0.012), (0.066, 0.022, 0.046), 0.006, 4)
    f.box("rudderblade", (x, 0, z + 0.024), (0.026, 0.115, 0.010), 0.004, 2)
    outline = rounded([(-0.030, -0.005, 0.01), (0.012, -0.010, 0.01), (-0.030, -0.440, 0.03), (-0.110, -0.430, 0.045), (-0.085, -0.10, 0.10)], 7)
    with f.wall((x - 0.012, 0, z), FORE, UP):
        f.prism("rudderblade", [(p.x, p.y) for p in outline], -0.0042, 0.0042, 0.0034, 3)
    for s in SIDES:
        eye = on_deck(-2.20, s * 0.45 * wide(-2.20), 0.0118)
        f.lathe("fitting", on_deck(-2.20, s * 0.45 * wide(-2.20), -0.003), eye + UP * 0.002, [(0.013, 0), (0.012, 0.6), (0.006, 1)], 14)


def compass():
    p = on_deck(COMPASS, 0, 0.0)
    base = p - UP * 0.012
    f.lathe("base", base, base + UP * 0.040, [(0.066, 0), (0.064, 0.4), (0.056, 0.80), (0.050, 1.0), (0.0455, 1.0), (0.0455, 0.70)], 40)
    f.lathe("dome", base + UP * 0.038, base + UP * 0.066, [(0.0460 * math.cos(a), math.sin(a)) for a in np.linspace(0, math.pi / 2 - 0.02, 14)], 36)
    level = base + UP * 0.0405
    f.lathe("cardface", level - UP * 0.004, level, [(0.0385, 0), (0.0400, 0.8), (0.0392, 1)], 40)
    for k in range(24):
        a = math.tau * k / 24
        with f.frame(Matrix.Translation(level + UP * 0.0006) @ Matrix.Rotation(a, 4, "Z")):
            f.box("cardmarks", (0.0345, 0, 0), (0.006 if k % 6 else 0.003, 0.0011, 0.0008), 0.0002, 1)
    for name, a in (("N", 0), ("E", -90), ("S", 180), ("W", 90)):
        with f.frame(Matrix.Translation(level + UP * 0.0010) @ Matrix.Rotation(math.radians(a), 4, "Z") @ Matrix.Translation(V((0.0245, 0, 0))) @ Matrix.Rotation(-math.pi / 2, 4, "Z")):
            lettering(name, 0.017, 0.001, "cardnorth" if name == "N" else "cardmarks", "Arial Bold.ttf", painted=True)
    f.box("letters", base + V((-0.052, 0, 0.0405)), (0.010, 0.0022, 0.002), 0.0005, 1)


def name():
    for s in SIDES:
        start = len(f.parts["letters"][0])
        with f.wall((1.78, s, 0.135), (-s, 0, 0), UP):
            lettering("SELKIE", 0.070, 0.001, "letters", "Futura.ttc", painted=True)
        marks = f.parts["letters"][0]
        marks[start:] = [V((p.x, s * (breadth(p.x, p.z + 0.02 * (p.x - 1.78)) + 0.0012), p.z + 0.02 * (p.x - 1.78))) for p in marks[start:]]


def scoop_blade(mat, root, way, long=0.46, high=0.175, across=UP, face=None):
    """a spooned blade in the plane of the shaft, its lower edge shorter than its upper"""
    ts = np.linspace(0, 1, 26)
    rows, backs = [], []
    face = face or way.cross(across).normalized()
    for t in ts:
        grown, middle_ = 0.5 * high * (0.15 + 0.85 * ease(0, 0.42, t) ** 0.8) + 0.004, 0.022 * ease(0.5, 1, t)
        close = lambda begins, power: math.sqrt(max(1 - clamp((t - begins) / (1 - begins)) ** power, 0.0004))
        up_, low = middle_ + (grown - middle_) * close(0.80, 2.4), middle_ - (grown + middle_) * close(0.62, 2.2)
        spoon = 0.022 * (t - 0.25) ** 2 * 1.6
        row, back = [], []
        for v in np.linspace(0, 1, 15):
            h = lerp(low, up_, v)
            p = root + way * long * t + across * h + face * (spoon + 0.010 * (h / (0.5 * high)) ** 2)
            spine = 0.011 * (1 - ease(0.1, 0.75, t)) * math.exp(-(h / 0.014) ** 2)
            row.append(p + face * (0.0018 + spine * 0.4))
            back.append(p - face * (0.0018 + spine))
        rows.append(row)
        backs.append(back)
    middle = root + way * long * 0.5
    sheet(mat, rows, middle - face * 5)
    sheet(mat, backs, middle + face * 5)
    edge = lambda grid: grid[0] + [r[-1] for r in grid[1:]] + grid[-1][::-1][1:] + [r[0] for r in grid[::-1][1:-1]]
    sheet(mat, [edge(rows), edge(backs)], middle, closed=True)


def paddle():
    """lies along y far overhead, its power faces looking aft"""
    c = V((0, 0, 9))
    f.tube("paddleshaft", [c + PORT * y for y in np.linspace(-0.66, 0.66, 25)], 0.0145, 18)
    for s in SIDES:
        f.lathe("paddleshaft", c + PORT * s * 0.655, c + PORT * s * 0.80, [(0.0145, 0), (0.0135, 0.4), (0.0085, 0.8), (0.003, 1)], 16)
        scoop_blade("paddleblade", c + PORT * s * 0.655, PORT * s, face=-FORE)
        f.lathe("paddlering", c + PORT * s * 0.560, c + PORT * s * 0.582, [(0.0145, 0), (0.030, 0.35), (0.031, 0.5), (0.0145, 1)], 22)
    f.lathe("paddlering", c - PORT * 0.034, c + PORT * 0.034, [(0.0155, 0), (0.0165, 0.1), (0.0165, 0.9), (0.0155, 1)], 18)


PUMP = (V((0.52, 0.105, deck(0.52, 0.105) + 0.0368)), V((0.98, 0.088, deck(0.98, 0.088) + 0.0368)))
CHART = {"x": 0.70, "y": -0.056, "half": (0.140, 0.083)}


SPARE_BLADE = {"long": 0.42, "high": 0.150}


def resting(a, b, r, over):
    """raises a half paddle, whose blade carries on past `a`, until it only touches what it lies on"""
    a, b = V((*a, over(*a) + r)), V((*b, over(*b) + r))
    past = -SPARE_BLADE["long"] / (a - b).length
    lift = max(over(p.x, p.y) + r - p.z for p in (a.lerp(b, t) for t in np.linspace(past, 1, 90)))
    return a + UP * lift, b + UP * lift


def topped(half, x, y):
    """the top of a half paddle here, or far below the boat beside it"""
    a, b = half
    t = clamp(((x - a.x) * (b.x - a.x) + (y - a.y) * (b.y - a.y)) / ((b.x - a.x) ** 2 + (b.y - a.y) ** 2))
    p, way = a.lerp(b, t), (a - b).normalized()
    off = math.hypot(x - p.x, y - p.y)
    height = p.z + math.sqrt(0.0145 ** 2 - off * off) if off < 0.0145 else -1
    along, aside = (x - a.x) * way.x + (y - a.y) * way.y, (x - a.x) * way.y - (y - a.y) * way.x
    if 0 < along < SPARE_BLADE["long"] - 0.01 and abs(aside) < SPARE_BLADE["high"] / 2 * min(0.3 + along * 5, 1):
        height = max(height, a.z + way.z * along + 0.009)
    return height


LOWER = resting((-1.68, 0.028), (-0.80, 0.150), 0.0145, lid)
UPPER = resting((-1.63, -0.026), (-0.78, -0.140), 0.0145, lambda x, y: max(lid(x, y), topped(LOWER, x, y)))
SPARES = {"sparea": LOWER, "spareb": UPPER}


def chart_plane(x, y):
    slope_y, slope_x = (deck(0.70, 0.13) - deck(0.70, 0.04)) / 0.09, (deck(0.82, 0.085) - deck(0.58, 0.085)) / 0.24
    return deck(CHART["x"], CHART["y"]) + 0.013 + slope_x * (x - CHART["x"]) - slope_y * (y - CHART["y"])


def draped(meshes, r):
    """the height at which the underside of a cord of radius `r` clears the boat and everything in `meshes`"""
    ring = [(0, 0, 0), *((d * math.cos(a), d * math.sin(a), r - math.sqrt(max(r * r - d * d, 0))) for d in (0.5 * r, 0.8 * r, r) for a in np.linspace(0, math.tau, 12, endpoint=False))]

    def over(x, y):
        height = lid(x, y)
        for dx, dy, sunk in ring:
            for mesh in meshes:
                hit = mesh.ray_cast(V((x + dx, y + dy, 1)), -UP)[0]
                if hit:
                    height = max(height, hit.z - sunk)
        return height
    return over


def stowed():
    """the meshes of the cargo already built"""
    return [BVHTree.FromPolygons([tuple(p) for p in points], faces) for mat, (points, faces, _) in f.parts.items() if mat.startswith("loose_")]


def tube_mesh(points, r):
    around = np.linspace(0, math.tau, 12, endpoint=False)
    aside = (points[-1] - points[0]).cross(UP).normalized()
    rows = [[tuple(p + aside * r * math.cos(a) + UP * r * math.sin(a)) for a in around] for p in points]
    n = len(around)
    return BVHTree.FromPolygons([p for row in rows for p in row], [(i * n + k, i * n + (k + 1) % n, (i + 1) * n + (k + 1) % n, (i + 1) * n + k) for i in range(len(rows) - 1) for k in range(n)])


def cargo():
    """what the bungees and the cockpit hold until the sea takes it"""
    a, b = PUMP
    way = (b - a).normalized()
    f.lathe("loose_pump_tube", a, a + way * 0.37, [(0.022, 0), (0.024, 0.02), (0.024, 0.98), (0.021, 1)], 24)
    f.lathe("loose_pump_foam", a + way * 0.08, a + way * 0.30, [(0.026, 0), (0.034, 0.06), (0.034, 0.94), (0.026, 1)], 24)
    f.rod("loose_pump_grip", a + way * 0.365, a + way * 0.43, 0.007, 12)
    f.box("loose_pump_grip", a + way * 0.435, (0.022, 0.075, 0.022), 0.009, 4)
    middle = V((CHART["x"], CHART["y"], chart_plane(CHART["x"], CHART["y"])))
    right, ahead = V((0, -0.1, chart_plane(CHART["x"], CHART["y"] - 0.1) - middle.z)).normalized(), V((0.1, 0, chart_plane(CHART["x"] + 0.1, CHART["y"]) - middle.z)).normalized()
    long, half = CHART["half"]
    with f.wall(middle, right, ahead):
        f.box("loose_chart_sheet", (0, 0, 0), (2 * half - 0.012, 2 * long - 0.018, 0.0045), 0.002, 2)
        f.tube("loose_chart_edge", [V((p.x, p.y, 0)) for p in rounded([(-half, -long, 0.012), (half, -long, 0.012), (half, long - 0.01, 0.012), (-half, long - 0.01, 0.012)], 5)], 0.0045, 8, closed=True)
        f.rod("loose_chart_edge", (-half, long, 0), (half, long, 0), 0.0075, 10)
    low = V((0.12, 0.120, keel(0.12) + 0.088))
    f.lathe("loose_bottle_clear", low, low + V((0.205, 0, 0)), [(0.028, 0), (0.034, 0.03), (0.034, 0.36), (0.031, 0.42), (0.034, 0.48), (0.034, 0.80), (0.022, 0.95), (0.020, 1)], 26)
    f.lathe("loose_bottle_cap", low + V((0.200, 0, 0)), low + V((0.250, 0, 0)), [(0.022, 0), (0.023, 0.1), (0.023, 0.6), (0.010, 0.7), (0.009, 1)], 20)
    f.box("loose_sponge_foam", (0.06, -0.075, keel(0.06) + 0.058), (0.120, 0.075, 0.045), 0.012, 4)
    for name_, (a, b) in SPARES.items():
        way = (a - b).normalized()
        f.tube(f"loose_{name_}_shaft", [b.lerp(a, t) for t in np.linspace(0, 1, 9)], 0.0145, 16)
        f.lathe(f"loose_{name_}_shaft", a, a + way * 0.13, [(0.0145, 0), (0.0125, 0.4), (0.008, 0.8), (0.003, 1)], 16)
        scoop_blade(f"loose_{name_}_blade", a, way, SPARE_BLADE["long"], SPARE_BLADE["high"], V((way.y, -way.x, 0)).normalized())


VIEWS = {
    "whole": ((3.9, 3.0, 1.9), (0, 0, 0.05), 40), "side": ((0, 6.4, 0.7), (0, 0, 0.1), 42), "top": ((0.01, 0, 6.2), (0, 0, 0), 42), "cockpit": ((-1.25, 0.35, 1.05), (0.0, 0, 0.08), 38), "helm": ((-0.36, 0, 0.80), (1.6, 0, 0.12), 22), "down": ((-0.55, 0, 0.9), (0.12, 0, 0.0), 24),
    "fore": ((0.05, -0.75, 0.95), (0.95, 0, 0.2), 38), "aft": ((-0.75, 0.95, 0.95), (-1.6, 0, 0.15), 38), "stern": ((-3.35, 0.8, 0.65), (-2.4, 0, 0.12), 45), "bow": ((3.3, 1.3, 0.55), (1.95, 0, 0.12), 45), "compass": ((0.82, 0.0, 0.62), (1.16, 0, 0.22), 60), "spares": ((-1.25, 0.55, 0.95), (-1.85, 0, 0.2), 38), "under": ((2.6, 2.4, -1.5), (0, 0, 0), 38), "blade": ((-1.3, 1.6, 9.5), (0, 0.6, 9.0), 45), "seat": ((0.45, 0.2, 0.75), (-0.35, 0, 0.02), 32),
}
PARTS = (hull, topside, coaming, hatches, cargo, rigging, seating, footrests, rudder, compass, name, paddle)


def picture_it(chosen):
    assemble("kayak", PARTS, COLOURS, {})
    for m in bpy.data.materials:
        m.use_backface_culling = True
    bpy.data.materials["dome"].node_tree.nodes["Principled BSDF"].inputs["Alpha"].default_value = 0.15
    for bare in ("barefore", "bareaft"):
        bpy.data.materials[bare].node_tree.nodes["Principled BSDF"].inputs["Alpha"].default_value = 0
    use_gpu(24)
    scene = bpy.context.scene
    scene.view_settings.view_transform = "AgX"
    scene.world = bpy.data.worlds.new("sky")
    scene.world.use_nodes = True
    scene.world.node_tree.nodes["Background"].inputs[0].default_value = (0.55, 0.70, 0.88, 1)
    scene.world.node_tree.nodes["Background"].inputs[1].default_value = 0.8
    sun = bpy.data.objects.new("sun", bpy.data.lights.new("sun", "SUN"))
    sun.data.energy, sun.data.angle, sun.rotation_euler = 4.0, 0.01, (-0.6, 0.45, 0.25)
    scene.collection.objects.link(sun)
    for view in chosen:
        eye, to, lens = VIEWS[view]
        look(f"ky-{view}", eye, to, lens, (1100, 720), 0.2)


if __name__ == "__main__":
    mode = sys.argv[sys.argv.index("--") + 1]
    if mode == "look":
        picture_it(sys.argv[sys.argv.index("--") + 2:] or list(VIEWS))
    else:
        room.walls = {}
        bake("kayak", PARTS, mode, {}, [], COLOURS, {}, clear=("dome",))
