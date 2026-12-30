"""Builds the Coast Guard's 47-foot motor lifeboat and writes /tmp/lv1/motorlifeboat-raw.glb and /tmp/lv1/motorlifeboat_light.npy.
Run: blender -b --factory-startup --python motorlifeboat.py -- look|draft|final [views]"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from motorlifeboat_kit import *
from motorlifeboat_bridge import cabin, consoles, mast, open_bridge
from room_bake import assemble, bake, look

ALLOY, BLACK = (0.52, 0.525, 0.52), (0.018, 0.018, 0.019)
COLOURS = {
    **{name: (ALLOY, 0.42, 0.85) for name in ("hull", "plate", "alloy", "deck", "frame", "weld", "well")}, "polish": ((0.70, 0.70, 0.69), 0.22, 1.0), "tube": ((0.62, 0.62, 0.61), 0.32, 1.0), "steel": ((0.58, 0.58, 0.57), 0.28, 1.0),
    **{name: (BLACK, 0.6) for name in ("rubber", "black", "seal", "console", "vinyl", "cable", "wire")}, "grip": ((0.035, 0.036, 0.038), 0.95), "lining": ((0.34, 0.35, 0.34), 0.7), "glass": ((0.05, 0.06, 0.06), 0.04), "lexan": ((0.5, 0.55, 0.55), 0.04),
    "white": ((0.74, 0.74, 0.72), 0.35), "radar": ((0.74, 0.74, 0.72), 0.3), "orange": ((0.80, 0.12, 0.012), 0.6), "red": ((0.55, 0.02, 0.015), 0.3), "green": ((0.02, 0.22, 0.05), 0.4), "blue": ((0.012, 0.05, 0.20), 0.3), "rope": ((0.55, 0.53, 0.46), 0.9), "towline": ((0.62, 0.61, 0.56), 0.9),
    "letters": (BLACK, 0.5), "sealwhite": ((0.75, 0.75, 0.73), 0.4), "sealblue": ((0.012, 0.04, 0.16), 0.4), "sealred": ((0.60, 0.03, 0.02), 0.4), "display": ((0.02, 0.05, 0.06), 0.2), "dial": ((0.7, 0.7, 0.67), 0.4), "needle": ((0.5, 0.03, 0.02), 0.4),
    "bronze": ((0.42, 0.27, 0.11), 0.36, 1.0), "propport": ((0.42, 0.27, 0.11), 0.36, 1.0), "propstar": ((0.42, 0.27, 0.11), 0.36, 1.0), "rudderport": (ALLOY, 0.45, 0.8), "rudderstar": (ALLOY, 0.45, 0.8), "wheel": ((0.70, 0.70, 0.69), 0.18, 1.0),
    "throttleport": ((0.55, 0.02, 0.015), 0.25), "throttlestar": ((0.55, 0.02, 0.015), 0.25), "lamp": ((0.9, 0.88, 0.8), 0.2), "bluelamp": ((0.02, 0.09, 0.6), 0.1), "navRed": ((0.5, 0.02, 0.01), 0.2), "navGreen": ((0.02, 0.36, 0.09), 0.2), "amber": ((0.7, 0.3, 0.02), 0.2),
}
FLARE = lambda x: 0.71 * clamp((x - 1.0) / 5.64) ** 2
STATIONS = sorted({*np.linspace(STERN, STERN + QUARTER, 12), *np.linspace(-6.75, 1.0, 34), *(1.0 + 5.64 * (1 - (1 - k) ** 1.7) for k in np.linspace(0, 1, 64)), *RECESS["aft"], *RECESS["fore"]})


def side_point(x, v):
    """a point on the port side at station x, v running from the chine to the gunwale"""
    top = x + FLARE(x)
    (wide, low), high = chine(x), sheer(top)
    at, z = lerp(x, top, v), lerp(low, high, v)
    knee = (knuckle(top) - low) / (high - low)
    return V((at, lerp(wide, edge(top), clamp(v / knee)), z))


def share_at(x, z):
    return (z - chine(x)[1]) / (sheer(x + FLARE(x)) - chine(x)[1])


def hull():
    floor = RECESS["floor"]
    for s in SIDES:
        out = lambda p: V((p.x, s * p.y, p.z))
        ref = (0, 0, 0.6)
        bottom = [[out(V((x, chine(x)[0] * t, lerp(keel(x), chine(x)[1], t)))) for x in STATIONS] for t in (0, 0.25, 0.5, 0.75, 0.94, 1.0)]
        sheet("hull", bottom, ref)
        cuts = lambda x: sorted({*np.linspace(0, share_at(x, floor), 6), *np.linspace(share_at(x, floor), 1, 9)})
        spans = [x for x in STATIONS if x <= RECESS["aft"][1]], [x for x in STATIONS if RECESS["aft"][1] <= x <= RECESS["fore"][1]], [x for x in STATIONS if x >= RECESS["fore"][1]]
        sheet("hull", [[out(side_point(x, cuts(x)[i])) for x in spans[0]] for i in range(14)], ref)
        fore = [x for x in spans[2]]
        rows = lambda x: [*np.linspace(0, min(share_at(x, floor), 0.45), 9), *np.linspace(min(share_at(x, floor), 0.45), 1, 17)[1:]]
        sheet("hull", [[out(side_point(x, rows(x)[i])) for x in fore] for i in range(25)], ref)
        sheet("hull", [[out(side_point(x, share_at(x, floor) * k / 5)) for x in spans[1]] for k in range(6)], ref)
        for (low, high), way in ((RECESS["aft"], 1), (RECESS["fore"], -1)):
            strip_ = []
            for t in np.linspace(0, 1, 8):
                z = lerp(floor, sheer(high), t)
                strip_.append([out(side_point(x, share_at(x, z))) for x in np.linspace(high, lerp(low, high, t), 5)])
            sheet("hull", strip_, ref)
        keel_line = [V((x, 0, keel(x))) for x in STATIONS] + [V((x, 0, keel(x) if x > 6.64 else 0.55)) for x in np.linspace(6.66, STEM - 0.05, 8)]
        if s > 0:
            f.tube("hull", keel_line, 0.017, 8)
        for t in (0.42, 0.72):
            rail_ = [x for x in np.linspace(-6.9, 5.6, 50)]
            line = [out(V((x, chine(x)[0] * t, lerp(keel(x), chine(x)[1], t) - 0.004))) for x in rail_]
            f.tube("hull", line, 0.020, 6)
        spray = [out(side_point(x, 0.0) + V((0, 0.010, 0.004))) for x in STATIONS if 1.8 < x < 6.45]
        f.tube("hull", spray, 0.026, 8)
    ends = [side_point(STERN, v) for v in np.linspace(0, 1, 8)]
    sheet("hull", [[V((STERN, y * p.y, p.z)) for y in np.linspace(-1, 1, 7)] for p in ends], (0, 0, 0.6))
    wide, low = chine(STERN)
    poly("hull", [(STERN, 0, keel(STERN)), (STERN, wide, low), (STERN, -wide, low)], (0, 0, 0))


def rub_rails():
    """black foam fenders of D section round the gunwale and under the recesses"""
    dee_ = [(0.0, 0.088), (0.050, 0.086), (0.095, 0.070), (0.122, 0.040), (0.130, 0.0), (0.122, -0.040), (0.095, -0.070), (0.050, -0.086), (0.0, -0.088)]

    def run(points, ends):
        rows = []
        for i, p in enumerate(points):
            way = (points[min(i + 1, len(points) - 1)] - points[max(i - 1, 0)])
            across = V((way.y, -way.x, 0)).normalized()
            across = across if across.dot(V((p.x * 0.02, p.y, 0))) > 0 else -across
            far = min(i, len(points) - 1 - i)
            pinch = 1.0 if not ends or far > 3 else (0.35, 0.72, 0.90, 0.98)[far]
            rows.append([p + across * u * pinch + UP * w * pinch for u, w in dee_])
        sheet("rubber", rows, sum(points, V((0, 0, 0))) / len(points))
    top = lambda x, s: V((x, s * edge(x), sheer(x) - 0.105))
    dense = [x for x in np.linspace(RECESS["fore"][1] + 0.05, 5.0, 40)] + [STEM - (STEM - 5.0) * (1 - k) ** 2.2 for k in np.linspace(0, 1, 34)[1:]]
    run([top(x, 1) for x in dense] + [top(x, -1) for x in dense[::-1][1:]], True)
    stern = [STERN + QUARTER * (1 - math.cos(a)) for a in np.linspace(0, math.pi / 2, 12)] + list(np.linspace(-6.75, RECESS["aft"][1] - 0.06, 18))
    run([top(x, 1) for x in stern[::-1]] + [V((STERN, y, sheer(STERN) - 0.105)) for y in np.linspace(edge(STERN), -edge(STERN), 9)[1:-1]] + [top(x, -1) for x in stern], True)
    for s in SIDES:
        run([V((x, s * (shell(x, 0.54) - 0.004), 0.54)) for x in np.linspace(-4.54, 0.37, 30)], True)


def decks():
    out = lambda x, y: V((x, y, sheer(x) + 0.030 * (1 - (y / max(edge(x), 0.05)) ** 2) * ease(2.0, 3.0, x) * ease(0.0, 0.35, edge(x))))
    ahead = [*np.linspace(HOUSE_FORE - 0.05, 5.0, 14)] + [STEM - (STEM - 5.0) * (1 - k) ** 2.2 for k in np.linspace(0, 1, 34)[1:]]
    sheet("deck", [[out(x, y * (edge(x) + 0.04 * ease(5.4, 6.6, x))) for y in np.linspace(-1, 1, 15)] for x in ahead] + [[V((STEM + 0.03, 0.03 * y, sheer(STEM))) for y in np.linspace(-1, 1, 15)]], (3, 0, -20))
    aft = [STERN + QUARTER * (1 - math.cos(a)) for a in np.linspace(0, math.pi / 2, 10)] + list(np.linspace(-6.75, HOUSE_AFT + 0.02, 8))
    sheet("deck", [[out(x, y * edge(x)) for y in np.linspace(-1, 1, 5)] for x in aft], (-5, 0, -20))
    beside = lambda x: above(max(x, HOUSE_AFT + 0.01), 1.40) - 0.03 if x < 1.55 else lerp(1.33, 0.60, (x - 1.55) / 0.83)
    for s in SIDES:
        for run in (np.linspace(HOUSE_AFT, RECESS["aft"][1], 4), np.linspace(RECESS["fore"][1], HOUSE_FORE, 26)):
            sheet("deck", [[V((x, s * lerp(beside(x), edge(x), t), sheer(x))) for t in np.linspace(0, 1, 4)] for x in run], (0, 0, -20))
        low, inner = RECESS["floor"], RECESS["inner"]
        sheet("well", [[V((x, s * lerp(inner, side_point(x, share_at(x, low)).y, t), low)) for t in (0, 0.5, 1)] for x in np.linspace(RECESS["aft"][0], RECESS["fore"][0], 8)], (-2, 0, -20))
        sheet("well", [[V((x, s * inner, z)) for x in np.linspace(RECESS["aft"][1], RECESS["fore"][1], 6)] for z in (low, 1.0, 1.36)], (-2, 0, 1))
        for (a, b), way in ((RECESS["aft"], -1), (RECESS["fore"], 1)):
            rows = []
            for t in np.linspace(0, 1, 6):
                x, z = lerp(a, b, t), lerp(low, sheer(b), t)
                rows.append([V((x, s * lerp(inner, side_point(x, share_at(x, z)).y, k), z)) for k in (0, 0.5, 1)])
            sheet("well", rows, (-2 + way * 9, s * 1.7, -8))
        rim = [side_point(lerp(*RECESS["aft"], t), share_at(lerp(*RECESS["aft"], t), lerp(low, sheer(-3), t))) for t in np.linspace(1, 0, 8)]
        rim += [side_point(x, share_at(x, low)) for x in np.linspace(RECESS["aft"][0], RECESS["fore"][0], 8)[1:-1]]
        rim += [side_point(lerp(*RECESS["fore"], t), share_at(lerp(*RECESS["fore"], t), lerp(low, sheer(-1), t))) for t in np.linspace(0, 1, 8)]
        f.tube("tube", [V((p.x, s * p.y, p.z)) for p in rim], 0.024, 12)
        f.box("black", (-2.07, s * 1.426, 0.76), (0.22, 0.016, 0.075), 0.006, 2)
        for x in (-2.12, -2.02):
            f.box("lamp", (x, s * 1.434, 0.76), (0.075, 0.006, 0.045), 0.003, 1)


def grip_panels():
    """black non-skid laid in panels, with bare metal left along the seams"""
    def tile(corners, z=None):
        ring = [V((x, y)) for x, y in corners]
        middle = sum(ring, V((0, 0))) / 4
        ring = tidy(rounded([(p.x, p.y, 0.05) for p in ring], 4))
        ring = [a.lerp(b, k / n) for a, b in zip(ring, ring[1:] + ring[:1]) for n in [max(math.ceil((b - a).length / 0.13), 1)] for k in range(n)]
        area = sum(ring[i - 1].x * ring[i].y - ring[i].x * ring[i - 1].y for i in range(len(ring)))
        height = lambda p: (z if z is not None else sheer(p.x) + 0.030 * (1 - (p.y / max(edge(p.x), 0.05)) ** 2) * ease(2.0, 3.0, p.x)) + 0.007
        n, rings = len(ring), []
        for k in np.linspace(1, 0, 7)[:-1]:
            rings.append([V((*(middle + (p - middle) * k), height(middle + (p - middle) * k))) for p in (ring if area > 0 else ring[::-1])])
        verts = [p for r in rings for p in r] + [V((*middle, height(middle)))]
        faces = [[a * n + i, a * n + (i + 1) % n, (a + 1) * n + (i + 1) % n, (a + 1) * n + i] for a in range(5) for i in range(n)] + [[5 * n + i, 5 * n + (i + 1) % n, 6 * n] for i in range(n)]
        f.add("grip", verts, faces)
    gap = 0.035
    rows = [2.50, 3.55, 4.62, 5.58, 6.42]
    for a, b in zip(rows, rows[1:]):
        inner = lambda x: 0.56 * edge(x)
        for s in SIDES:
            tile([(a + gap, s * gap), (b - gap, s * gap), (b - gap, s * (inner(b) - gap)), (a + gap, s * (inner(a) - gap))])
            tile([(a + gap, s * (inner(a) + gap)), (b - gap, s * (inner(b) + gap)), (b - gap, s * (edge(b) - 0.09)), (a + gap, s * (edge(a) - 0.09))])
    for s in SIDES:
        for a, b in ((0.10, 0.80), (0.87, 1.52), (-0.80, 0.03)):
            tile([(a, s * 1.48), (b, s * 1.48), (b, s * (edge(b) - 0.09)), (a, s * (edge(a) - 0.09))])
        tile([(-2.80, s * 1.47), (-2.10, s * 1.47), (-2.10, s * 1.90), (-2.80, s * 1.90)], RECESS["floor"])
        tile([(-2.03, s * 1.47), (-1.34, s * 1.47), (-1.34, s * 1.90), (-2.03, s * 1.90)], RECESS["floor"])
        for a, b in ((-6.02, -5.10), (-5.03, -4.24)):
            tile([(a, s * 0.24), (b, s * 0.24), (b, s * 1.02), (a, s * 1.02)])
            tile([(a, s * 1.09), (b, s * 1.09), (b, s * (edge(b) - 0.12)), (a, s * (edge(a) - 0.12))])


def house():
    """the survivors' compartment and the sloping nose under the windscreen"""
    ref = (-0.8, 0, 1.6)
    for s in SIDES:
        low = lambda x, y: V((x, s * y, sheer(x) - 0.01))
        a0, a1, a2, a3 = low(HOUSE_AFT, 1.42), low(0.25, 1.42), low(1.79, 1.36), low(HOUSE_FORE, 0.78)
        b0, b1, b2, b3 = (V((x, s * y, z)) for x, y, z in ((HOUSE_AFT, 1.32, HOUSE_TOP), (0.50, 1.30, HOUSE_TOP), (1.53, 1.24, 2.34), (2.17, 0.74, 2.52)))
        s2, s3, c3, d3 = V((1.04, s * 0.80, 2.72)), V((1.20, 0, 2.79)), V((2.17, 0, 2.52)), low(HOUSE_FORE, 0)

        def port(x):
            return lambda: window([(s * -(x - HOUSE_AFT) - 0.33, 0.21), (s * -(x - HOUSE_AFT) + 0.33, 0.21), (s * -(x - HOUSE_AFT) + 0.33, 0.57), (s * -(x - HOUSE_AFT) - 0.33, 0.57)], 0.09, 0.075)
        corners = (a1, a0, b0, b1) if s > 0 else (a0, a1, b1, b0)
        if s > 0:
            shift = 0.25 - HOUSE_AFT
            holes = [lambda x=x: window([(shift - (x - HOUSE_AFT) - 0.33, 0.21), (shift - (x - HOUSE_AFT) + 0.33, 0.21), (shift - (x - HOUSE_AFT) + 0.33, 0.57), (shift - (x - HOUSE_AFT) - 0.33, 0.57)], 0.09, 0.075) for x in (-3.0, -1.84)]
        else:
            holes = [port(x) for x in (-3.0, -1.84)]
        quad_wall(*corners, holes)
        steps = [k / 6 for k in range(7)]
        foot = [low(lerp(0.25, 1.79, t), lerp(1.42, 1.36, t)) for t in steps]
        head = [b1.lerp(b2, t) for t in steps]
        sheet("plate", [foot, head], ref)
        sheet("plate", [[a2.lerp(a3, t) for t in steps], [b2.lerp(b3, t) for t in steps]], ref)
        poly("plate", [a3, d3, c3, b3], ref)
        for tri in ((b1, b2, s2), (s2, b2, b3), (s2, b3, c3), (s2, c3, s3)):
            poly("plate", tri, (0.8, 0, 0))
        bead(b1, b2, b3, a3)
        bead(b2, a2)
        bead(a1, b1, r=0.009)
        bead(a0, a1, *foot[1:], a3)
        bead(b3, c3)
        bead(a0, b0)
        with f.wall((0.72, s * 1.329, 2.13), (-s, 0.046, 0), (0, -0.0975 * s, 1)):
            dogged_hatch(0.40, 0.46, 0.05, False)
            for k in range(6):
                f.box("black", (-0.10 + 0.04 * k, 0, 0.042), (0.016, 0.30, 0.006), 0.002, 1)
            f.surround("alloy", (0, 0, 0.038), 0.29, 0.37, 0.03, [(-0.012, 0), (-0.012, 0.007), (0.012, 0.007), (0.012, 0)])
        u = (s2 - b2).normalized()
        n = (b3 - b2).cross(s2 - b2) * -s
        n = (n if n.z > 0 else -n).normalized()
        middle = (s2 + b2 * 1.2 + b3 * 0.9) / 3.1
        v = n.cross(u)
        with f.wall(middle, u, v):
            dogged_hatch(0.30, 0.50, 0.10)
        with f.wall((0.10, s * 1.4035, 1.545), (-s, 0, 0), (0, -0.082 * s, 1)):
            f.box("black", (0, 0, 0.012), (0.22, 0.10, 0.03), 0.01, 2)
            for x in (-0.05, 0.05):
                f.box("lamp", (x, 0, 0.028), (0.075, 0.055, 0.008), 0.003, 1)
    back = HOUSE_AFT
    poly("plate", [(back, 1.42, 1.33), (back, -1.42, 1.33), (back, -1.32, HOUSE_TOP), (back, 1.32, HOUSE_TOP)], (0, 0, 2))
    with f.wall((back, -0.86, 1.98), (0, -1, 0), UP):
        dogged_hatch(0.62, 1.10, 0.10, False)
        f.torus("polish", (0, -0.05, 0.085), (0, 0, 1), 0.12, 0.010, 32, 10)
        f.rod("steel", (0, -0.05, 0.03), (0, -0.05, 0.085), 0.013, 12)
        for k in range(3):
            a = math.tau * k / 3
            f.rod("steel", (0, -0.05, 0.085), (0.12 * math.cos(a), -0.05 + 0.12 * math.sin(a), 0.085), 0.007, 8)
        f.lathe("seal", (0, 0.32, 0.036), (0, 0.32, 0.046), [(0.10, 0), (0.10, 1)], 28)
        f.lathe("glass", (0, 0.32, 0.044), (0, 0.32, 0.049), [(0.085, 0), (0.085, 1)], 28)


def tow_gear():
    """two reels set into the port quarter of the house, and the bitt they feed"""
    for z, r, wide in ((1.76, 0.33, 0.86), (2.36, 0.20, 0.86)):
        x = HOUSE_AFT - 0.02 - r * 0.86
        a, b = V((x, 0.42, z)), V((x, 0.42 + wide, z))
        f.lathe("towline", a, b, [(r * 0.45, 0), (r * 0.80, 0.02), (r * 0.82, 0.5), (r * 0.80, 0.98), (r * 0.45, 1)], 36)
        for k in range(11 if r > 0.3 else 15):
            pitch = 1 / (11 if r > 0.3 else 15)
            f.torus("towline", a.lerp(b, (k + 0.5) * pitch), PORT, r * 0.80, wide * pitch * 0.50, 36, 8)
        for y in (0.42, 0.42 + wide):
            f.lathe("alloy", (x, y - 0.012, z), (x, y + 0.012, z), [(r * 1.08, 0), (r * 1.10, 0.2), (r * 1.10, 0.8), (r * 1.08, 1)], 40)
            f.rod("steel", (x, y - 0.03, z), (x, y + 0.03, z), 0.030, 18)
            f.box("alloy", ((x + HOUSE_AFT) / 2, y + (0.022 if y > 1 else -0.022), z), (HOUSE_AFT - x + 0.02, 0.014, 0.10), 0.004, 1)
    x, z = -5.55, sheer(-5.55)
    f.lathe("polish", (x, 0, z), (x, 0, z + 0.74), [(0.105, 0), (0.100, 0.02), (0.098, 0.97), (0.090, 1)], 40)
    f.lathe("weld", (x, 0, z), (x, 0, z + 0.03), [(0.130, 0), (0.118, 0.5), (0.098, 1)], 32)
    f.rod("polish", (x, -0.24, z + 0.56), (x, 0.24, z + 0.56), 0.038, 22)
    f.lathe("alloy", (x, 0, z + 0.735), (x, 0, z + 0.752), [(0.135, 0), (0.135, 0.8), (0.125, 1)], 36)
    for y in (-0.055, 0.055):
        f.rod("alloy", (x - 0.06, y, z + 0.52), (CHAMBER + 0.02, y * 5, z + 0.06), 0.028, 16)
    for s in SIDES:
        f.box("alloy", (-5.16, s * 0.62, z + 0.006), (1.60, 0.70, 0.012), 0.004, 1)


def after_chamber():
    """the buoyancy box across the stern, with three dogged hatches facing forward"""
    ring = lambda k: [V((x, 0)) + V((0, edge(x))) for x in [CHAMBER, *np.linspace(-6.4, STERN + QUARTER, 3), *[STERN + QUARTER * (1 - math.sin(a)) for a in np.linspace(0, math.pi / 2, 12)[1:]]]]
    half = ring(0)
    loop = half + [V((p.x, -p.y)) for p in half[::-1]]
    rows = []
    for t, z in ((0, sheer(-7) - 0.02), (0.33, 1.6), (0.66, 1.88), (0.94, 2.06), (1.0, 2.095)):
        come = lambda p: V((p.x + 0.17 * t * clamp((CHAMBER - p.x) / 1.15), p.y * (1 - 0.035 * t)))
        rows.append([V((*come(p), z + 0.06 * t * clamp((CHAMBER - p.x) / 1.15))) for p in loop])
    sheet("plate", rows, (-6.6, 0, 1.7))
    top = rows[-1]
    n = len(half)
    sheet("deck", [[top[k].lerp(top[2 * n - 1 - k], t) for t in np.linspace(0, 1, 7)] for k in range(n)], (-6.6, 0, -9))
    a, b = rows[0][0], rows[-1][0]
    poly("plate", [a, b, V((b.x, -b.y, b.z)), V((a.x, -a.y, a.z))], (-7, 0, 1.7))
    f.tube("polish", [p + UP * 0.012 for p in top], 0.026, 12)
    for y, w in ((-1.22, 0.78), (0, 1.12), (1.22, 0.78)):
        with f.wall((CHAMBER, y, 1.70), (0, 1, 0), UP):
            dogged_hatch(w, 0.50, 0.08)
    for y in (-0.74, -1.72):
        f.rod("steel", (CHAMBER + 0.05, y, 1.335), (CHAMBER + 0.05, y, 1.62), 0.030, 18)
        f.lathe("steel", (CHAMBER + 0.05, y, 1.62), (CHAMBER + 0.05, y, 1.68), [(0.042, 0), (0.042, 0.8), (0.034, 1)], 20)


def deck_rails():
    for s in SIDES:
        y = 0.80
        z = lambda x: sheer(x) + 0.028
        handrail([(2.56, s * y, z(2.56)), (2.60, s * y, 2.84), (5.90, s * y * 0.94, 2.98), (6.00, s * y * 0.94, z(6.0))], 0.021, [(2.56, s * y, z(2.56)), (6.00, s * y * 0.94, z(6.0))], bend=0.22)
        for x in (3.70, 4.88):
            t = (x - 2.60) / 3.30
            post((x, s * y * lerp(1, 0.94, t), z(x)), (x, s * y * lerp(1, 0.94, t), lerp(2.84, 2.98, t)), 0.018)
            dee((x - 0.42, s * y * lerp(1, 0.94, t), lerp(2.84, 2.98, t) - 0.024))
        wall_ = lambda x, h: 1.42 - 0.075 * (h - 1.34) + 0.068
        path = [(-4.08, 1.42), (-4.08, 1.83), (-3.50, 2.38), (-1.20, 2.38), (0.30, 2.50), (0.98, 2.62), (1.42, 2.52), (1.47, 2.28)]
        handrail([(x, s * wall_(x, h), h) for x, h in path], 0.017, bend=0.12)
        for x, h in ((-4.08, 1.62), (-3.1, 2.38), (-2.1, 2.38), (-1.2, 2.38), (-0.2, 2.46), (0.6, 2.555)):
            f.rod("tube", (x, s * (wall_(x, h) - 0.075), h - 0.01), (x, s * wall_(x, h), h), 0.010, 10)
        for x in (-2.6, -1.6, -0.7):
            dee((x, s * wall_(x, 2.38), 2.38 + (0.04 if x > -1 else 0) - 0.018))
        e = lambda x: s * (edge(x) - 0.06)
        zd = sheer(-5)
        handrail([(CHAMBER + 0.01, e(-6.1), 1.98), (-5.62, e(-5.6), 1.98), (-5.35, e(-5.3), 2.17), (-4.22, e(-4.2), 2.17), (-4.22, e(-4.2), zd)], 0.021, [(-4.22, e(-4.2), zd)], "polish", 0.12)
        f.rod("tube", (CHAMBER + 0.01, e(-6.1), 1.66), (-4.22, e(-4.2), 1.66), 0.016, 12)
        post((-5.02, e(-5.0), zd), (-5.02, e(-5.0), 2.17), 0.017)
        for x in (-5.24, -4.45):
            dee((x, e(x), 2.15))
        for x, y_ in ((5.98, 0.62), (2.58, 1.60), (-0.38, 1.78), (-4.95, 1.74)):
            bitts(x, s * y_, sheer(x) + (0.012 if x > 2 else 0), 0 if x < 5 else -s * 14)
        for x, turn in ((4.10, -14), (0.60, 0), (-3.95, 0), (-5.68, 0)):
            chock(x, s * (edge(x) - 0.07), sheer(x) - 0.004, s * turn)
        grate(s)
        for k in range(3):
            a, b = -2.86 + 0.71 * k, -2.86 + 0.71 * (k + 1)
            z0, y0 = 0.41, lambda x, h: s * (shell(x, h) + 0.022)
            f.cable("rope", [(lerp(a, b, t), y0(lerp(a, b, t), z0 - 0.34 * math.sin(math.pi * t)), z0 - 0.34 * math.sin(math.pi * t)) for t in np.linspace(0, 1, 9)], 0.012, 4, 8)
        for k in range(4):
            x = -2.86 + 0.71 * k
            f.lathe("alloy", (x, s * (shell(x, 0.41) - 0.01), 0.41), (x, s * (shell(x, 0.41) + 0.045), 0.41), [(0.026, 0), (0.026, 0.5), (0.018, 0.6), (0.018, 1)], 14)
    handrail([(2.02, -0.52, 2.55), (2.00, -0.52, 2.67), (2.00, 0.52, 2.67), (2.02, 0.52, 2.55)], 0.016)


def grate(s):
    """the folding walkway of the recess, hinged up against the house"""
    x0, x1, z0, z1 = -3.42, -0.98, 1.40, 2.10
    y = lambda z: s * (1.42 - 0.07 * (z - 1.34) + 0.05)
    frame_ = [V((x0, y(z0), z0)), V((x1, y(z0), z0)), V((x1 - 0.30, y(z1), z1)), V((x0 + 0.0, y(z1), z1))]
    f.tube("tube", [p for a, b in zip(frame_, frame_[1:] + frame_[:1]) for p in (a, a.lerp(b, 0.5))], 0.016, 10, closed=True)
    for k in range(1, 9):
        z = lerp(z0, z1, k / 9)
        f.box("alloy", ((x0 + x1 - 0.30 * k / 9) / 2, y(z), z), (x1 - x0 - 0.30 * k / 9, 0.024, 0.005), 0.001, 1)
    for k in range(1, 30):
        x = lerp(x0, x1, k / 30)
        high = z1 if x < x1 - 0.30 else lerp(z0, z1, (x1 - x) / 0.30)
        f.rod("alloy", (x, y(z0), z0), (x, y(high), high), 0.0035, 5)
    for x in (x0 + 0.25, x1 - 0.35):
        f.rod("steel", (x - 0.06, y(z0), z0 - 0.02), (x + 0.06, y(z0), z0 - 0.02), 0.014, 12)
        f.box("alloy", (x, y(z0) - s * 0.028, z0 - 0.02), (0.10, 0.045, 0.05), 0.004, 1)


def foredeck():
    z = lambda x: sheer(x) + 0.030
    with f.turned((4.52, -0.30, z(4.5))):
        f.lathe("alloy", (0, 0, 0), (0, 0, 0.085), [(0.345, 0), (0.345, 0.7), (0.330, 0.9), (0.30, 1)], 48)
        f.lathe("plate", (0, 0, 0.085), (0, 0, 0.105), [(0.30, 0), (0.28, 0.6), (0.10, 1)], 48)
        f.rod("steel", (0, 0, 0.10), (0, 0, 0.135), 0.030, 16)
        for a in (0, 2.09, 4.19):
            f.box("alloy", (0.29 * math.cos(a), 0.29 * math.sin(a), 0.085), (0.09, 0.05, 0.03), 0.008, 2)
    with f.turned((4.25, 0.42, z(4.25))):
        f.box("alloy", (0, 0, 0.045), (0.36, 0.26, 0.09), 0.02, 4)
        f.tube("alloy", f.curve([V((-0.02, 0, 0.07)), V((-0.02, 0, 0.17)), V((0.0, 0, 0.23)), V((0.07, 0, 0.255))], 6), 0.045, 18)
    for x, y in ((5.12, 0.25), (5.12, -0.36)):
        f.lathe("alloy", (x, y, z(x) - 0.01), (x, y, z(x) + 0.20), [(0.026, 0), (0.026, 0.62), (0.050, 0.66), (0.052, 0.92), (0.044, 1)], 24)
    f.lathe("polish", (6.42, 0, z(6.42) - 0.01), (6.42, 0, z(6.42) + 0.32), [(0.066, 0), (0.062, 0.03), (0.062, 0.97), (0.055, 1)], 32)
    f.rod("polish", (6.42, -0.15, z(6.42) + 0.20), (6.42, 0.15, z(6.42) + 0.20), 0.020, 16)
    f.lathe("weld", (6.42, 0, z(6.42) - 0.004), (6.42, 0, z(6.42) + 0.02), [(0.086, 0), (0.078, 0.5), (0.062, 1)], 28)
    nose = V((7.16, 0, z(7.16)))
    f.box("alloy", nose + UP * 0.004, (0.24, 0.30, 0.016), 0.005, 1)
    for s in SIDES:
        f.box("polish", nose + V((0, s * 0.115, 0.115)), (0.10, 0.035, 0.22), 0.012, 4)
        f.rod("polish", nose + V((0.03, s * 0.095, 0.01)), nose + V((0.03, s * 0.095, 0.21)), 0.022, 16)
    f.box("polish", nose + V((0, 0, 0.232)), (0.11, 0.28, 0.034), 0.014, 4)
    f.rod("steel", nose + V((-0.035, 0.115, 0.20)), nose + V((-0.035, 0.115, 0.27)), 0.008, 10)
    for s in SIDES:
        for x in (3.1, 4.4, 5.6):
            p = V((x, s * (edge(x) - 0.20), sheer(x) + 0.010))
            f.torus("steel", p + UP * 0.012, (0.2 * s, 1, 0.5), 0.032, 0.006, 20, 8)


def running_gear():
    for s, name in ((1, "port"), (-1, "star")):
        y, hub = s * 0.80, V((-6.02, s * 0.80, -0.93))
        skin_ = lambda x: lerp(keel(x), chine(x)[1], abs(y) / chine(x)[0])
        inboard = V((-3.60, y, skin_(-3.6) + 0.06))
        way = (inboard - hub).normalized()
        f.rod("steel", hub + way * 0.10, inboard, 0.032, 20)
        f.lathe("alloy", inboard - way * 0.55, inboard + way * 0.02, [(0.045, 0), (0.060, 0.08), (0.066, 1)], 20)
        for lean in (0.16, -0.16):
            foot, head = hub + way * 0.26, V((-5.70, y + lean * 1.5, 0))
            head.z = lerp(keel(-5.7), chine(-5.7)[1], abs(head.y) / chine(-5.7)[0]) + 0.02
            strip("alloy", [foot, head], 0.17, 0.030, (0, 1, 0), 0.008)
        f.lathe("alloy", hub + way * 0.12, hub + way * 0.40, [(0.050, 0), (0.062, 0.10), (0.062, 0.90), (0.050, 1)], 24)
        with f.frame(Matrix.Translation(hub)):
            f.lathe(f"prop{name}", way * 0.10, way * -0.16, [(0.055, 0), (0.062, 0.25), (0.055, 0.65), (0.030, 0.90), (0.004, 1)], 28)
            for k in range(4):
                a = math.tau * k / 4
                rows = []
                for r in np.linspace(0.045, 0.356, 12):
                    t = (r - 0.045) / 0.311
                    chord = 0.115 * (0.62 + 1.25 * t - 0.25 * t * t) * math.sqrt(max(1 - clamp((t - 0.55) / 0.46) ** 2.4, 0.0)) + 0.002
                    twist = math.atan2(0.914 / math.tau, r)
                    rake = 0.10 * t * t
                    row = []
                    for c in np.linspace(-1, 1, 9):
                        around = a + s * ((chord * c * math.cos(twist) + 0.05 * t * t) / max(r, 0.05))
                        ahead = chord * c * math.sin(twist) - rake * 0.2
                        row.append(way * ahead + V((0, math.cos(around), math.sin(around))) * r)
                    rows.append(row)
                thick = lambda t: 0.010 * (1 - 0.7 * t)
                sheet(f"prop{name}", [[p + way * thick(i / 11) for p in row] for i, row in enumerate(rows)], (-9, 0, 0))
                sheet(f"prop{name}", [[p - way * thick(i / 11) for p in row] for i, row in enumerate(rows)], (9, 0, 0))
                f.tube(f"prop{name}", [row[0] for row in rows] + [row[-1] for row in rows[::-1]], 0.0062, 6)
        stock = V((-6.72, y, 0))
        top = lerp(keel(-6.7), chine(-6.7)[1], abs(y) / chine(-6.7)[0])
        f.rod("steel", stock + UP * (top - 0.02), stock + UP * (top + 0.06), 0.05, 20)
        with f.wall(stock, FORE, UP):
            shape = tidy([V((p.x, p.y)) for p in rounded([(0.15, -1.24, 0.05), (0.17, top - 0.045, 0.03), (-0.36, top - 0.045, 0.03), (-0.30, -1.24, 0.08)], 5)])
            f.prism(f"rudder{name}", [(p.x, p.y) for p in shape], -0.022, 0.022, 0.016, 3)
        f.rod(f"rudder{name}", stock + UP * -1.1, stock + UP * (top + 0.02), 0.030, 16)
    for s in SIDES:
        x = -5.87
        y = shell(x, 0.40)
        f.lathe("alloy", (x, s * (y - 0.05), 0.40), (x, s * (y + 0.030), 0.40), [(0.118, 0), (0.118, 0.9), (0.104, 1)], 32)
        f.lathe("black", (x, s * (y - 0.02), 0.40), (x, s * (y + 0.031), 0.40), [(0.098, 0), (0.098, 1)], 32)


def markings():
    """black lettering and the service's emblem, laid on the curve of the hull"""
    def laid(name, begin, s, lift=0.003):
        marks = f.parts[name][0]
        for i in range(begin, len(marks)):
            p = marks[i]
            marks[i] = V((p.x, s * (surface(p.x, p.z) + lift), p.z))

    def surface(x, z):
        low, high = STERN, 6.64
        for _ in range(40):
            base = (low + high) / 2
            v = (z - chine(base)[1]) / (sheer(base + FLARE(base)) - chine(base)[1])
            low, high = (base, high) if base + FLARE(base) * v < x else (low, base)
        return side_point(base, (z - chine(base)[1]) / (sheer(base + FLARE(base)) - chine(base)[1])).y
    count = lambda name: len(f.parts[name][0]) if name in f.parts else 0
    for s in SIDES:
        for text, x, z, high in (("U.S. COAST GUARD", 1.62, 0.90, 0.215), ("47304", 5.35, 1.36, 0.30)):
            begin = count("letters")
            with f.wall((x, s, z), (-s, 0, 0), UP):
                lettering(text, high, 0.001, "letters", "Arial Bold.ttf", painted=True)
            f.parts["letters"][0][begin:] = [p for p in f.parts["letters"][0][begin:]]
            laid("letters", begin, s, 0.005)
        centre = V((3.86, s, 1.02))
        disc = lambda name, r0, r1, lift, a0=0.0, a1=math.tau, n=48: ring_(name, centre, r0, r1, lift, a0, a1, n, s)

        def ring_(name, c, r0, r1, lift, a0, a1, n, s):
            begin = count(name)
            angles = np.linspace(a0, a1, n + 1)
            pts = [V((c.x + r * math.cos(a), s, c.z + r * math.sin(a))) for r in (r0, (r0 + r1) / 2, r1) for a in angles]
            m = n + 1
            faces = [[i * m + k, i * m + k + 1, (i + 1) * m + k + 1, (i + 1) * m + k] for i in range(2) for k in range(n)]
            f.add(name, pts, faces if s > 0 else [q[::-1] for q in faces])
            laid(name, begin, s, lift)
        disc("sealwhite", 0.001, 0.215, 0.004)
        disc("sealblue", 0.118, 0.205, 0.006)
        disc("sealwhite", 0.118, 0.124, 0.007)
        for k in range(20):
            a = math.tau * (k + 0.5) / 20
            disc("sealwhite", 0.146, 0.178, 0.008, a - 0.075, a + 0.075, 2)

        def stroke(name, points, wide, lift):
            begin = count(name)
            for p, q in zip(points, points[1:]):
                p, q = V((*p, 0)), V((*q, 0))
                n = V((-(q - p).y, (q - p).x, 0)).normalized() * wide / 2
                quad = [V((centre.x - s * c.x, s, centre.z + c.y)) for c in (p - n, q - n, q + n, p + n)]
                normal = (quad[1] - quad[0]).cross(quad[2] - quad[1]).y
                f.add(name, quad, [[0, 1, 2, 3] if normal * s > 0 else [3, 2, 1, 0]])
            laid(name, begin, s, lift)
        for way in SIDES:
            stroke("sealblue", [(-0.080 * way, 0.080), (0.075 * way, -0.070)], 0.016, 0.006)
            stroke("sealblue", [(0.075 * way + 0.026 * math.cos(a) - 0.0, -0.070 + 0.026 * math.sin(a)) for a in np.linspace(-2.6, 0.9, 7)], 0.012, 0.0062)
            stroke("sealblue", [(-0.092 * way + 0.012, 0.062), (-0.060 * way - 0.0, 0.094)], 0.010, 0.0062)
        shield = [(-0.040, 0.045), (0.040, 0.045), (0.040, -0.010), (0.024, -0.036), (0.0, -0.050), (-0.024, -0.036), (-0.040, -0.010)]
        for k, x in enumerate(np.linspace(-0.033, 0.033, 7)):
            stroke("sealred" if k % 2 == 0 else "sealwhite", [(x, -0.036 + 0.35 * abs(x)), (x, 0.022)], 0.0105, 0.0085)
        stroke("sealblue", [(0, 0.022), (0, 0.047)], 0.078, 0.0085)
    for text, z, high in (("47304", 0.98, 0.26), ("STA CAPE DISAPPOINTMENT", 0.70, 0.115)):
        with f.wall((STERN - 0.003, 0, z), (0, -1, 0), UP):
            lettering(text, high, 0.001, "letters", "Arial Bold.ttf", painted=True)


VIEWS = {
    "grab": ((-2.75, -0.30, 4.25), (-1.45, -1.12, 3.65), 34), "grabout": ((-2.6, -2.4, 4.0), (-1.5, -1.12, 3.65), 45), "grabport": ((-2.75, 0.30, 4.25), (-1.45, 1.12, 3.65), 34),
    "marker": ((-0.9, 3.4, 3.35), (-2.25, 1.35, 3.08), 60),
    "whole": ((13.5, 9.5, 4.2), (-0.2, 0, 1.6), 42), "photo": ((10.5, 9.0, 1.7), (0.2, 0, 2.2), 38), "side": ((0, 24, 2.2), (0, 0, 2.6), 46), "aft": ((-13.5, 8.5, 5.2), (-1.2, 0, 1.9), 42), "top": ((-1, 0.02, 26), (0, 0, 0), 60),
    "below": ((-11, 5.5, -3.2), (-4.2, 0, -0.3), 45), "bow": ((12.5, -4.5, 3.4), (3.5, 0, 1.6), 45), "wells": ((-3.2, 6.0, 2.6), (-2.0, 1.0, 1.4), 40), "stern": ((-9.6, 2.6, 4.2), (-4.6, 0, 1.8), 32), "nose": ((5.6, 3.4, 4.3), (1.0, 0, 2.7), 40),
    "bridge": ((-4.6, 0.0, 4.45), (-1.4, 0.0, 3.3), 30), "helm": ((-2.50, -0.80, 4.24), (2.5, -0.55, 3.2), 18), "panel": ((-2.35, -0.72, 4.25), (-1.55, -0.70, 3.60), 26), "mast": ((-0.2, 3.4, 6.2), (-3.7, 0, 5.4), 42), "over": ((-7.6, -3.2, 6.6), (-2.8, 0, 3.3), 38), "windows": ((3.8, 2.6, 3.35), (0.4, 0.3, 3.0), 60), "number": ((7.4, 5.0, 1.5), (5.3, 1.4, 1.3), 50), "stem": ((8.6, 0.5, 3.2), (7.2, 0, 2.0), 50), "emblem": ((4.3, 5.0, 1.1), (3.7, 1.5, 1.0), 60), "cabin": ((-1.1, 0.0, 3.05), (0.9, 0, 2.7), 18),
}
PARTS = (hull, rub_rails, decks, grip_panels, house, tow_gear, after_chamber, deck_rails, foredeck, running_gear, markings, cabin, consoles, open_bridge, mast)


def picture_it(chosen):
    assemble("motorlifeboat", PARTS, COLOURS, {})
    for m in bpy.data.materials:
        m.use_backface_culling = True
    for name, clear in (("glass", 0.35), ("lexan", 0.2)):
        bpy.data.materials[name].node_tree.nodes["Principled BSDF"].inputs["Alpha"].default_value = clear
    use_gpu(24)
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
        look(f"ml-{name}", eye, to, lens, (1300, 860), 0.3)


if __name__ == "__main__":
    mode = sys.argv[sys.argv.index("--") + 1]
    if mode == "look":
        picture_it(sys.argv[sys.argv.index("--") + 2:] or list(VIEWS))
    else:
        room.walls = {}
        bake("motorlifeboat", PARTS, mode, {}, [], {name: look_[:2] for name, look_ in COLOURS.items()}, {}, clear=("glass", "lexan"))
