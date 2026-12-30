"""Builds the Type VIIC U-boat's outside with her periscopes raised and writes /tmp/lv1/uboat-raw.glb and /tmp/lv1/uboat_light.npy.
Run: blender -b --factory-startup --python uboat.py -- look|draft|final [views]"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from motoryacht_kit import *
from room_bake import assemble, bake, look
from yellowsub import hoop
from uboat_lines import BOW, BRIDGE, KEEL, KEEL_ENDS, RAMPART, STERN, TANKS, belly, blister, clamp, deck, ease, fair, girth, keel_depth, keel_half, lerp, section, tank, tower, tower_half, waist, walkway

GREY, DARK = ((0.27, 0.29, 0.29), 0.6), ((0.075, 0.082, 0.085), 0.6)
COLOURS = {
    "hull": GREY, "tank": GREY, "keel": DARK, "slats": ((0.055, 0.050, 0.045), 0.85), "gap": ((0.004, 0.004, 0.004), 0.9), "fitting": GREY, "dark": DARK, "tower": GREY, "lining": ((0.16, 0.12, 0.08), 0.7), "grid": ((0.05, 0.052, 0.054), 0.7), "gun": GREY, "bore": ((0.08, 0.082, 0.085), 0.35, 1.0),
    "steel": ((0.45, 0.45, 0.44), 0.35, 1.0), "brass": ((0.45, 0.31, 0.12), 0.35, 1.0), "wire": ((0.06, 0.06, 0.06), 0.5), "ceramic": ((0.32, 0.20, 0.13), 0.3), "leather": ((0.05, 0.03, 0.02), 0.6), "rubber": ((0.02, 0.02, 0.02), 0.8), "red": ((0.42, 0.03, 0.02), 0.45), "white": ((0.62, 0.62, 0.58), 0.6), "black": ((0.02, 0.02, 0.02), 0.5),
    "lens": ((0.01, 0.012, 0.02), 0.05), "dial": ((0.5, 0.5, 0.46), 0.3), "lamp": ((1.0, 0.86, 0.62), 0.5), "navRed": ((0.6, 0.02, 0.01), 0.3), "navGreen": ((0.02, 0.45, 0.1), 0.3),
    "screwport": ((0.40, 0.27, 0.11), 0.35, 1.0), "screwstar": ((0.40, 0.27, 0.11), 0.35, 1.0), "rudderport": DARK, "rudderstar": DARK, "planes": DARK, "bowplanes": DARK, "attack": ((0.30, 0.31, 0.31), 0.45), "attacklens": ((0.01, 0.012, 0.02), 0.05), "sky": ((0.30, 0.31, 0.31), 0.45), "skylens": ((0.01, 0.012, 0.02), 0.05), "loop": GREY, "lid": GREY,
}
SIDES, UP, FORE, PORT = (1, -1), V((0, 0, 1)), V((1, 0, 0)), V((0, 1, 0))
HATCH, HATCH_BORE = V((2.70, 0, BRIDGE)), 0.33
ATTACK, SKY, UZO, LOOP = V((1.62, 0, 0)), V((4.28, 0.0, 0)), V((3.72, 0.0, 0)), V((3.62, -0.78, 0))
FLAK, FLOOR_R, RAIL_R = V((-0.72, 0, BRIDGE)), 1.22, 1.71
GUN = V((8.20, 0, 0))
SCREWS, SCREW_R = [V((-27.75, s * 1.16, -2.46)) for s in SIDES], 0.63
RUDDERS = [V((-30.35, s * 1.05, 0)) for s in SIDES]
PLANES, BOW_PLANES = V((-28.95, 0, -2.46)), V((25.0, 0, -2.62))


def stations():
    ends = [0, 0.05, 0.14, 0.28, 0.5, 0.75, 1.05, 1.4, 1.8, 2.3, 2.9, 3.6]
    return [BOW - d for d in ends] + list(np.linspace(BOW - 4.3, STERN + 4.3, 116)) + [STERN + d for d in ends[::-1]]


def hull():
    """casing sides and round hull in one skin, left open where the slats lie"""
    xs = stations()
    for s in SIDES:
        rows = [[V((x, s * y, z)) for y, z in section(x)] for x in xs]
        sheet("hull", rows, (0, 0, -1.6))
        rim = [[V((x, s * (walkway(x) - d), deck(x) + h)) for d, h in ((0, 0), (0.004, 0.012), (min(0.07, walkway(x) * 0.6), 0.012), (min(0.07, walkway(x) * 0.6), -0.05))] for x in xs]
        sheet("hull", rim, (0, 0, -1.6))
    sheet("gap", [[V((x, y * walkway(x), deck(x) - 0.045)) for y in (-1, 1)] for x in xs], (0, 0, -5))


def slats():
    """lengthwise planks with the sea able to drain between them, steel plate at both ends"""
    pitch, wide, xs = 0.108, 0.086, stations()
    def plated(x):
        return x > 27.6 or x < -30.6
    solid = [x for x in xs if x > 27.6]
    for part in (solid, [x for x in xs if x < -30.6]):
        sheet("fitting", [[V((x, y * max(walkway(x) - 0.05, 0.005), deck(x) + 0.008)) for y in np.linspace(-1, 1, 5)] for x in part], (0, 0, -5))
    for k in range(-18, 19):
        y = k * pitch
        run = []
        def lay(run):
            if len(run) < 2:
                return
            rows = [[V((x, y + e, deck(x) + h)) for e, h in ((-wide / 2, -0.03), (-wide / 2, 0.006), (-wide / 2 + 0.005, 0.010), (wide / 2 - 0.005, 0.010), (wide / 2, 0.006), (wide / 2, -0.03))] for x in run]
            sheet("slats", rows, (sum(run) / len(run), y, 0.0))
            f.add("slats", rows[0], [[0, 1, 2, 3, 4, 5]])
            f.add("slats", rows[-1], [[5, 4, 3, 2, 1, 0]])
        def lies(x):
            return -30.6 <= x <= 27.6 and abs(y) + wide / 2 < walkway(x) - 0.066 and tower_half(x) - 0.12 < abs(y) and (V((x, y)) - GUN.xy).length > 0.36
        def end(inside, outside):
            for _ in range(12):
                middle = (inside + outside) / 2
                inside, outside = (middle, outside) if lies(middle) else (inside, middle)
            return inside
        xs_ = np.arange(-30.9, 27.95, 0.35)
        for a, b in zip(xs_, xs_[1:]):
            if not lies(a) and lies(b):
                run = [end(b, a), b]
            elif lies(a) and lies(b):
                run.append(b)
            elif lies(a):
                lay([*run, end(a, b)])
                run = []
    for x in np.arange(-29.6, 27.0, 1.65):
        wide_ = walkway(x) - 0.07
        for y in np.arange(-18, 19) * pitch:
            if abs(y) + wide / 2 < wide_ and tower_half(x) - 0.12 < abs(y):
                for e in (-0.02, 0.02):
                    f.lathe("steel", (x, y + e, deck(x) + 0.0098), (x, y + e, deck(x) + 0.0118), [(0.006, 0), (0.005, 1)], 6)


def saddle_tanks():
    a, b = TANKS
    ts = [(1 - math.cos(math.pi * k / 90)) / 2 for k in range(91)]
    for s in SIDES:
        sheet("tank", [[V((x, s * y, z)) for y, z in blister(x, 26)] for x in (lerp(a + 0.002, b - 0.002, t) for t in ts)], (0.5, 0, -1.2))
        for x in np.arange(-13, 13.4, 1.32):
            ring = blister(x, 40)
            for k in (33,):
                (y0, z0), (y1, z1) = ring[k - 1], ring[k + 1]
                n = V((0, z0 - z1, y1 - y0)).normalized()
                n = V((0, abs(n.y) * s, -abs(n.z)))
                with f.wall((x, s * ring[k][0], ring[k][1]), (-s, 0, 0), n.cross(V((-s, 0, 0)))):
                    f.box("gap", (0, 0, 0), (0.42, 0.13, 0.016), 0.05, 2)
        for x in (-9.6, -4.1, 3.4, 9.8):
            ring = blister(x, 40)
            y, z = ring[7]
            with f.wall((x, s * y, z), FORE, V((0, 1, 0))):
                f.box("fitting", (0, 0, 0.012), (0.34, 0.24, 0.03), 0.01, 2)


def flank(x, t):
    """a point a share `t` of the way down the casing's side, and the way it faces, to port"""
    down = section(x, 40)[:41]
    k = clamp(t) * 38
    i = int(k)
    (y0, z0), (y1, z1) = down[i], down[i + 1]
    e = 0.2
    ahead, back = section(x + e, 40)[i], section(x - e, 40)[i]
    n = V((0, z0 - z1, y1 - y0)).normalized()
    n = V(((back[0] - ahead[0]) / (2 * e) * n.y, n.y, n.z)).normalized()
    return V((x, lerp(y0, y1, k - i), lerp(z0, z1, k - i))), n


def on_flank(x, below, s):
    """a frame on the casing's side, `below` metres under the deck's edge"""
    down = section(x, 40)
    drop = max(down[0][1] - down[38][1], 0.05)
    p, n = flank(x, clamp(below / drop))
    p, n = V((p.x, s * p.y, p.z)), V((n.x, s * n.y, n.z))
    along = FORE * -s
    along = (along - n * along.dot(n)).normalized()
    return f.wall(p, along, n.cross(along))


def flooding_slots():
    """the rows of holes that let the casing fill when she dives"""
    for s in SIDES:
        for x in np.arange(-23.0, 24.4, 0.43):
            if any(abs(x - q) < 0.5 for q in (-15.6, -2.0, 7.0, 17.2)):
                continue
            with on_flank(x, 0.20, s):
                f.box("gap", (0, 0, 0), (0.255, 0.075, 0.010), 0.035, 2)
        for x in [*np.arange(15.2, 26.2, 0.62), *np.arange(-26.6, -16.4, 0.62)]:
            with on_flank(x, 0.46, s):
                f.box("gap", (0, 0, 0), (0.36, 0.15, 0.010), 0.06, 2)
        for x in np.arange(17.4, 24.9, 0.62):
            with on_flank(x, 0.76, s):
                f.box("gap", (0, 0, 0), (0.36, 0.15, 0.010), 0.06, 2)
        for x in np.arange(-31.4, -27, 0.7):
            with on_flank(x, 0.36, s):
                f.box("gap", (0, 0, 0), (0.30, 0.10, 0.010), 0.045, 2)


def ballast_keel():
    a, _, _, d = KEEL_ENDS
    xs = [x for x in np.linspace(a, d, 100)]
    rows = []
    for x in xs:
        high, low, half = belly(x) + 0.16, min(keel_depth(x), belly(x) - 0.004), keel_half(x)
        rows.append([V((x, y, z)) for y, z in ((-half * 0.92, high), (-half, low + 0.03), (-half + 0.03, low), (half - 0.03, low), (half, low + 0.03), (half * 0.92, high))])
    sheet("keel", rows, (0, 0, -4.3))
    f.add("keel", rows[0], [[0, 1, 2, 3, 4, 5]])
    f.add("keel", rows[-1], [[5, 4, 3, 2, 1, 0]])


def foil(t):
    t = clamp(t)
    return max(5 * (0.2969 * math.sqrt(t) - 0.1260 * t - 0.3516 * t ** 2 + 0.2843 * t ** 3 - 0.1036 * t ** 4) * 2, 0.02)


def vane(mat, outline, across, thick):
    """a streamlined plate from rows of (leading point, trailing point), capped at both ends"""
    grid, ts = [], [(1 - math.cos(math.pi * k / 12)) / 2 for k in range(13)]
    for lead, trail in outline:
        lead, trail = V(lead), V(trail)
        grid.append([lead.lerp(trail, t) + across * thick * foil(t) for t in ts] + [lead.lerp(trail, t) - across * thick * foil(t) for t in ts[::-1]])
    for end, at in ((0, 0), (-1, len(grid))):
        ring = grid[end if end == 0 else -1]
        middle = [(p + q) / 2 for p, q in zip(ring, ring[::-1])]
        cap = [m + (p - m) * 0.04 for p, m in zip(ring, middle)]
        grid.insert(0, cap) if end == 0 else grid.append(cap)
    sheet(mat, grid, sum((p for row in grid for p in row), V((0, 0, 0))) / (len(grid) * len(grid[0])), closed=True)


def screw(mat, hub, hand):
    f.lathe(mat, hub + FORE * 0.17, hub - FORE * 0.34, [(0.125, 0), (0.135, 0.3), (0.12, 0.6), (0.07, 0.88), (0.01, 1)], 28)
    for k in range(3):
        a0, grid = math.tau * k / 3, []
        for t in np.linspace(0.16, 1, 14):
            r = SCREW_R * t
            chord, pitch = 0.40 * max(math.sin(math.pi * (0.14 + 0.80 * t)), 0) ** 0.7 + 0.02, math.atan2(0.62, math.tau * t * 0.62)
            thick, ts = lerp(0.034, 0.006, t), [(1 - math.cos(math.pi * j / 9)) / 2 for j in range(10)]
            def spot(u, d):
                along, h = (u - 0.5) * chord, d * thick * foil(u)
                a = a0 + hand * ((along * math.cos(pitch) - h * math.sin(pitch)) / r + 0.22 * t * t)
                return hub + V((-along * math.sin(pitch) - h * math.cos(pitch) - 0.05 * t, r * math.sin(a), r * math.cos(a)))
            grid.append([spot(u, 1) for u in ts] + [spot(u, -1) for u in ts[::-1][1:-1]])
        end = sum(grid[-1], V((0, 0, 0))) / len(grid[-1])
        grid.append([p.lerp(end, 0.95) for p in grid[-1]])
        sheet(mat, grid, sum((p for row in grid for p in row), V((0, 0, 0))) / (len(grid) * len(grid[0])), closed=True)


def stern_gear():
    """skeg, shafts, screws, after planes in their guards and the twin rudders"""
    rows = []
    for x in np.linspace(-29.0, -22.4, 30):
        high = belly(x) + 0.2
        low = min(lerp(-1.6, -2.82, ease(x, -29.0, -28.2)), high - 0.05)
        half = 0.16 * ease(x, -29.05, -27.6) + 0.02
        rows.append([V((x, y, z)) for y, z in ((-half * 1.5, high), (-half, low + 0.03), (0, low), (half, low + 0.03), (half * 1.5, high))])
    sheet("dark", rows, (-26, 0, -2.0))
    for s, hub, mat in zip(SIDES, SCREWS, ("screwport", "screwstar")):
        root = V((-21.6, s * 1.02, -2.40))
        f.tube("steel", [hub + FORE * 0.15, root], 0.062, 14)
        f.lathe("dark", V((-24.6, s * 1.09, -2.43)), V((-21.0, s * 0.95, -2.40)), [(0.075, 0), (0.12, 0.04), (0.14, 0.2), (0.20, 0.6), (0.34, 1)], 20)
        f.lathe("dark", hub + FORE * 0.62, hub + FORE * 0.20, [(0.08, 0), (0.115, 0.2), (0.115, 0.85), (0.10, 1)], 20)
        strut = hub + FORE * 0.42
        for foot in (V((strut.x, s * 0.62, belly(strut.x) + 0.42)), V((strut.x + 0.05, s * 0.06, -2.55))):
            vane("dark", [(strut + FORE * 0.17 + (foot - strut) * 0.05, strut - FORE * 0.17 + (foot - strut) * 0.05), (foot + FORE * 0.20, foot - FORE * 0.20)], (foot - strut).cross(FORE).normalized(), 0.022)
        screw(mat, hub, s)
        inner, outer = 0.30, 2.02
        vane("planes", [(V((-28.30, s * inner, PLANES.z)), V((-29.70, s * inner, PLANES.z))), (V((-28.30, s * (outer - 0.1), PLANES.z)), V((-29.70, s * (outer - 0.1), PLANES.z))), (V((-28.40, s * outer, PLANES.z)), V((-29.60, s * outer, PLANES.z)))], UP, 0.075)
        guard = f.curve([V((-24.4, s * girth(-24.4) * 0.90, -1.95)), V((-26.4, s * 1.75, -2.35)), V((-27.2, s * 2.12, -2.45)), V((-28.4, s * 2.17, PLANES.z)), V((-28.95, s * 2.12, PLANES.z)), V((-28.98, s * 2.06, PLANES.z))], 8)
        f.tube("dark", guard, 0.050, 12)
        f.lathe("dark", V((PLANES.x, s * 2.00, PLANES.z)), V((PLANES.x, s * 2.17, PLANES.z)), [(0.05, 0), (0.05, 1)], 14)
        pivot = RUDDERS[SIDES.index(s)]
        top, side = belly(pivot.x) + 0.10, ("rudderport", "rudderstar")[SIDES.index(s)]
        vane(side, [(V((-29.72, pivot.y, -1.58)), V((-31.28, pivot.y, -1.55))), (V((-29.70, pivot.y, -1.68)), V((-31.30, pivot.y, -1.68))), (V((-29.94, pivot.y, -3.18)), V((-31.10, pivot.y, -3.18))), (V((-30.02, pivot.y, -3.27)), V((-31.02, pivot.y, -3.27)))], PORT, 0.07)
        f.lathe("dark", V((pivot.x, pivot.y, -1.72)), V((pivot.x, pivot.y * 0.72, top + 0.35)), [(0.085, 0), (0.10, 0.5), (0.13, 1)], 18)
    f.box("dark", (-28.95, 0, PLANES.z), (0.16, 0.64, 0.16), 0.03, 4)
    vane("dark", [(V((-28.55, 0, -1.35)), V((-29.35, 0, -1.35))), (V((-28.70, 0, PLANES.z)), V((-29.20, 0, PLANES.z)))], PORT, 0.05)
    f.tube("dark", f.curve([V((-24.6, 0, -2.78)), V((-27.6, 0, -3.90)), V((-28.4, 0, -3.92)), V((-30.0, 0, -3.34)), V((-30.35, 0, -3.30))], 8), 0.055, 12)
    f.box("dark", (-30.35, 0, -3.32), (0.20, 2.22, 0.075), 0.025, 2)
    vane("dark", [(V((-27.75, 0, -2.70)), V((-28.25, 0, -2.70))), (V((-27.80, 0, -3.90)), V((-28.22, 0, -3.90)))], PORT, 0.035)


def bow_gear():
    """forward planes in their guards, the four tube doors and the anchor in its pocket"""
    for s in SIDES:
        root = girth(24.6) * 0.90
        vane("bowplanes", [(V((25.72, s * (root - 0.15), BOW_PLANES.z)), V((23.35, s * (root - 0.15), BOW_PLANES.z))), (V((25.72, s * 1.75, BOW_PLANES.z)), V((23.35, s * 2.22, BOW_PLANES.z))), (V((25.35, s * 2.28, BOW_PLANES.z)), V((23.45, s * 2.32, BOW_PLANES.z))), (V((24.95, s * 2.38, BOW_PLANES.z)), V((23.75, s * 2.36, BOW_PLANES.z)))], UP, 0.075)
        guard = f.curve([V((20.0, s * girth(20.0) * 0.86, -2.72)), V((22.4, s * 2.12, -2.66)), V((25.0, s * 2.47, BOW_PLANES.z)), V((25.7, s * 2.36, BOW_PLANES.z)), V((26.7, s * 1.42, -2.55)), V((27.1, s * girth(27.1) * 0.8, -2.50))], 9)
        f.tube("dark", guard, 0.055, 12)
        f.lathe("dark", V((25.0, s * 0.9, BOW_PLANES.z)), V((25.0, s * 2.44, BOW_PLANES.z)), [(0.085, 0), (0.07, 0.6), (0.05, 1)], 16)
        for zc in (-0.92, -1.72):
            path = []
            for a in np.linspace(0, math.tau, 36, endpoint=False):
                x, z = 29.35 + 1.45 * math.cos(a) * (1 - 0.12 * math.sin(a)), zc + 0.33 * math.sin(a)
                points = [(y, h) for y, h in section(x, 12, 60)]
                best = 0
                for (y0, z0), (y1, z1) in zip(points, points[1:]):
                    if min(z0, z1) <= z <= max(z0, z1) and z0 != z1:
                        best = max(best, lerp(y0, y1, (z - z0) / (z1 - z0)))
                path.append(V((x, s * (best + 0.002), z)))
            f.tube("gap", path, 0.013, 6, closed=True)
    x, s = 27.4, -1
    with on_flank(x, 0.62, s):
        f.box("gap", (0, -0.02, -0.004), (0.92, 0.86, 0.02), 0.12, 4)
        f.rod("dark", (0, 0.36, 0.02), (0, -0.22, 0.05), 0.042, 14)
        f.lathe("dark", (0, -0.30, 0.0), (0, -0.30, 0.10), [(0.13, 0), (0.12, 0.7), (0.06, 1)], 20)
        for k in SIDES:
            f.prism("dark", [(k * 0.02, -0.24), (k * 0.34, -0.10), (k * 0.36, 0.12), (k * 0.24, 0.14), (k * 0.14, -0.02), (k * 0.02, -0.10)][::k], 0.02, 0.075, 0.02, 2)
    f.torus("fitting", V((33.05, 0, deck(33.05) + 0.10)), PORT, 0.10, 0.030, 28, 10)
    for s in SIDES:
        f.tube("fitting", [V((32.7, s * 0.16, deck(32.7))), V((32.7, s * 0.15, deck(32.7) + 0.13)), V((32.2, s * 0.21, deck(32.2) + 0.13)), V((32.2, s * 0.22, deck(32.2)))], 0.030, 10)


def bollards(x, y):
    base = deck(x) + 0.010
    f.box("fitting", (x, y, base), (0.62, 0.22, 0.03), 0.01, 2)
    for s in SIDES:
        f.lathe("fitting", (x + s * 0.19, y, base), (x + s * 0.19, y, base + 0.27), [(0.075, 0), (0.068, 0.12), (0.062, 0.72), (0.088, 0.82), (0.088, 0.94), (0.070, 1), (0.001, 1)], 22)


def plate_on_deck(x, y, long, wide_, bolts=True, mat="fitting"):
    h = deck(x) + 0.013
    f.box("gap", (x, y, h - 0.004), (long + 0.03, wide_ + 0.03, 0.010), 0.003, 1)
    f.box(mat, (x, y, h + 0.001), (long, wide_, 0.014), 0.004, 1)
    if bolts:
        for a in SIDES:
            for b in SIDES:
                f.lathe("steel", (x + a * (long / 2 - 0.05), y + b * (wide_ / 2 - 0.05), h + 0.007), (x + a * (long / 2 - 0.05), y + b * (wide_ / 2 - 0.05), h + 0.011), [(0.014, 0), (0.012, 1)], 8)


def round_hatch(x, y, r=0.36):
    h = deck(x) + 0.008
    f.lathe("gap", (x, y, h), (x, y, h + 0.006), [(r + 0.05, 0), (r + 0.05, 1), (0.01, 1)], 40)
    f.lathe("fitting", (x, y, h + 0.002), (x, y, h + 0.055), [(r, 0), (r, 0.6), (r - 0.02, 0.85), (r * 0.6, 1.0), (0.001, 1.05)], 40)
    f.box("fitting", (x - r - 0.03, y, h + 0.025), (0.14, 0.24, 0.035), 0.01, 2)
    f.tube("steel", [(x + r * 0.5, y - 0.08, h + 0.05), (x + r * 0.5, y - 0.08, h + 0.10), (x + r * 0.5, y + 0.08, h + 0.10), (x + r * 0.5, y + 0.08, h + 0.05)], 0.010, 8)


def deck_gear():
    for x, y in ((14.0, 0.86), (13.95, -0.86), (26.6, 0.40), (26.6, -0.40), (-20.6, 0.86), (-20.6, -0.86), (-29.0, 0.55), (-29.0, -0.55)):
        bollards(x, y)
    for x, y, long, wide_ in ((12.1, -0.36, 2.9, 0.62), (17.0, -0.36, 4.7, 0.62), (16.7, 0.44, 3.8, 0.52), (-21.2, 0, 5.9, 0.66), (-14.0, 0, 2.3, 0.66), (-10.9, 0, 0.72, 0.98), (-15.2, 0.80, 0.42, 0.42), (-15.2, -0.80, 0.42, 0.42), (6.1, 1.10, 1.7, 0.50), (5.9, -1.26, 0.95, 0.48), (-7.2, -0.92, 0.36, 0.36), (-8.2, -0.92, 0.36, 0.36), (22.6, 0.42, 0.38, 0.36), (22.0, -0.42, 0.38, 0.36), (27.0, 0.0, 0.5, 0.24)):
        plate_on_deck(x, y, long, wide_)
    round_hatch(-6.6, 0)
    round_hatch(-26.2, 0, 0.30)
    x, y = 10.9, 0.80
    h = deck(x)
    f.lathe("fitting", (x, y, h), (x, y, h + 0.17), [(0.40, 0), (0.40, 0.55), (0.34, 0.75), (0.17, 0.92), (0.001, 1)], 40)
    f.lathe("lamp", (x, y, h + 0.17), (x, y, h + 0.25), [(0.055, 0), (0.05, 0.6), (0.001, 1)], 16)
    for a in np.linspace(0, math.tau, 8, endpoint=False):
        f.box("steel", (x + 0.37 * math.cos(a), y + 0.37 * math.sin(a), h + 0.10), (0.04, 0.04, 0.03), 0.008, 1)
    x = 21.0
    h = deck(x)
    f.lathe("fitting", (x, 0.30, h), (x, 0.30, h + 0.46), [(0.24, 0), (0.24, 0.07), (0.17, 0.14), (0.125, 0.40), (0.125, 0.62), (0.20, 0.86), (0.20, 0.97), (0.001, 1)], 32)
    for a in np.linspace(0, math.tau, 8, endpoint=False):
        out = V((math.cos(a), math.sin(a), 0))
        f.tube("fitting", [V((x, 0.30, h + 0.08)) + out * 0.165, V((x, 0.30, h + 0.20)) + out * 0.128, V((x, 0.30, h + 0.34)) + out * 0.145], 0.011, 6)
    for s in SIDES:
        for x in (19.9, 23.4, -11.9, -24.8):
            y = s * (walkway(x) - 0.16)
            h = deck(x) + 0.01
            f.tube("fitting", [(x - 0.13, y, h), (x - 0.12, y, h + 0.07), (x + 0.12, y, h + 0.07), (x + 0.13, y, h)], 0.013, 8)


def gun_rails():
    """knee-high rails that keep the gun's crew aboard"""
    for s in SIDES:
        xs = [5.75, 6.7, 7.7, 8.7, 9.7]
        at = lambda x, h: V((x, s * (walkway(x) - 0.10), deck(x) + h))
        for h in (0.24, 0.47):
            f.tube("fitting", [at(x, h) for x in np.linspace(5.55, 9.7, 18)] + ([at(10.15, 0.42), at(10.55, 0.28), at(10.80, 0.0)] if h > 0.4 else [at(10.4, 0.22)]), 0.015, 10)
        for x in xs:
            f.rod("fitting", at(x, 0), at(x, 0.47), 0.014, 10)
            f.box("fitting", at(x, 0.008), (0.09, 0.07, 0.014), 0.004, 1)


def deck_gun():
    """the 88 millimetre on its pedestal, trained dead ahead"""
    foot, axis = V((GUN.x, 0, deck(GUN.x))), V((GUN.x, 0, 2.02))
    f.lathe("fitting", foot + UP * 0.004, foot + UP * 0.022, [(0.50, 0), (0.50, 0.6), (0.48, 1), (0.3, 1)], 48)
    f.lathe("gun", foot - UP * 0.05, foot + UP * 0.62, [(0.42, 0), (0.42, 0.10), (0.36, 0.13), (0.26, 0.40), (0.20, 0.85), (0.24, 0.90), (0.24, 1), (0.001, 1)], 40)
    for a in np.linspace(0, math.tau, 12, endpoint=False):
        f.lathe("steel", foot + V((0.385 * math.cos(a), 0.385 * math.sin(a), 0.012)), foot + V((0.385 * math.cos(a), 0.385 * math.sin(a), 0.045)), [(0.022, 0), (0.020, 1), (0.001, 1)], 6)
    ring = foot + UP * 0.62
    f.lathe("gun", ring, ring + UP * 0.10, [(0.27, 0), (0.29, 0.3), (0.29, 0.8), (0.25, 1), (0.001, 1)], 36)
    for s in SIDES:
        with f.wall((axis.x, s * 0.17, axis.z), FORE, UP):
            f.prism("gun", rounded([(-0.20, -0.30, 0.03), (0.24, -0.30, 0.03), (0.16, 0.06, 0.06), (0.05, 0.13, 0.06), (-0.08, 0.13, 0.06), (-0.16, 0.02, 0.05)], 5), -0.028, 0.028, 0.01, 2)
        f.lathe("steel", axis + PORT * s * 0.19, axis + PORT * s * 0.245, [(0.075, 0), (0.075, 0.6), (0.05, 1), (0.001, 1)], 24)
    f.box("gun", axis + V((-0.10, 0, -0.015)), (1.25, 0.23, 0.22), 0.035, 4)
    f.lathe("gun", axis + FORE * 0.35, axis + FORE * 2.62, [(0.105, 0), (0.105, 0.16), (0.092, 0.17), (0.086, 0.45), (0.079, 0.46), (0.063, 0.95), (0.075, 0.965), (0.075, 1.0), (0.046, 1.0), (0.044, 0.95), (0.001, 0.94)], 32)
    f.lathe("gap", axis + FORE * 2.50, axis + FORE * 2.51, [(0.0435, 0), (0.0435, 1), (0.001, 1)], 24)
    f.box("bore", axis + V((-0.86, 0, 0)), (0.34, 0.235, 0.25), 0.02, 4)
    f.box("steel", axis + V((-0.89, 0, 0.02)), (0.15, 0.13, 0.27), 0.010, 2)
    f.tube("steel", [axis + V((-0.86, -0.12, 0.08)), axis + V((-0.86, -0.18, 0.09)), axis + V((-0.98, -0.20, 0.17))], 0.014, 8)
    f.lathe("steel", axis + V((-0.98, -0.20, 0.17)), axis + V((-1.02, -0.205, 0.195)), [(0.012, 0), (0.024, 0.5), (0.012, 1)], 12)
    for y, z, r, x0, x1 in ((0, 0.165, 0.052, -0.55, 0.92), (0.075, 0.150, 0.030, -0.45, 0.70), (-0.075, 0.150, 0.030, -0.45, 0.70)):
        f.lathe("gun", axis + V((x0, y, z)), axis + V((x1, y, z)), [(r * 0.4, 0), (r, 0.02), (r, 0.97), (r * 0.4, 1), (0.001, 1)], 18)
    for x in (-0.38, 0.12, 0.48):
        f.box("gun", axis + V((x, 0, 0.13)), (0.05, 0.24, 0.09), 0.012, 2)
    for s in SIDES:
        arm = [axis + V((-0.25, s * 0.13, -0.05)), axis + V((-0.35, s * 0.40, -0.02)), axis + V((-0.62, s * 0.52, 0.02))]
        f.tube("gun", f.curve(arm, 6), 0.019, 10)
        cup = axis + V((-0.62, s * 0.60, 0.03))
        f.tube("leather", [cup + V((0.13 * math.sin(a) - 0.04, 0.15 * math.cos(a), -0.02 * math.cos(a))) for a in np.linspace(-0.2, math.pi + 0.2, 16)], 0.030, 12)
        f.tube("gun", [axis + V((-0.30, s * 0.30, -0.03)), axis + V((-0.34, s * 0.33, -0.26)), axis + V((-0.44, s * 0.33, -0.28))], 0.013, 8)
        f.lathe("rubber", axis + V((-0.44, s * 0.33, -0.28)), axis + V((-0.56, s * 0.33, -0.29)), [(0.016, 0), (0.019, 0.3), (0.017, 1), (0.001, 1)], 12)
        wheel = axis + V((0.06, s * 0.36, -0.13))
        f.rod("gun", axis + V((0.06, s * 0.20, -0.13)), wheel, 0.020, 12)
        f.torus("gun", wheel, PORT, 0.115, 0.011, 32, 8)
        for k in range(4):
            a = math.tau * k / 4 + 0.4
            f.rod("gun", wheel, wheel + V((0.115 * math.cos(a), 0, 0.115 * math.sin(a))), 0.007, 6)
        f.lathe("steel", wheel + V((0.09, s * 0.01, 0.07)), wheel + V((0.09, s * 0.10, 0.07)), [(0.010, 0), (0.016, 0.4), (0.013, 1), (0.001, 1)], 12)
        f.lathe("gun", axis + V((-0.22, s * 0.265, 0.16)), axis + V((0.20, s * 0.265, 0.16)), [(0.030, 0), (0.030, 0.25), (0.024, 0.3), (0.024, 0.72), (0.036, 0.8), (0.036, 1), (0.030, 1), (0.028, 0.96), (0.001, 0.95)], 18)
        f.torus("rubber", axis + V((-0.225, s * 0.265, 0.16)), FORE, 0.028, 0.010, 20, 8)
        f.box("gun", axis + V((0, s * 0.235, 0.10)), (0.10, 0.09, 0.07), 0.01, 2)
        f.box("fitting", foot + V((-0.52, s * 0.42, 0.035)), (0.60, 0.34, 0.03), 0.008, 2)


def tower_ring(high, grow=0.0):
    side = [V((x, y)) for x, y in tower(high)]
    ring = side + [V((p.x, -p.y)) for p in side[1:-1][::-1]]
    if grow:
        ring = [p + m * grow for p, m in zip(ring, outward(ring))]
    return ring


OPEN_AT = 1.02


def conning_tower():
    """the streamlined casing, its spray lip at bridge level and the bulwark sheltering the watch"""
    low = tower_ring(1.0)
    heights = np.linspace(1.0, BRIDGE, 8)
    sheet("tower", [[V((*p, h)) for p in tower_ring(h)] for h in heights], (2, 0, 2.0), closed=True)
    foot = [[V((*p, h)) for p in tower_ring(1.07, g)] for g, h in ((0.10, 1.075), (0.10, 1.10), (0.03, 1.115), (0.0, 1.17))]
    sheet("tower", foot, (2, 0, 1.0), closed=True)

    def bulwark(h, grow=0.0):
        """the bulwark's plan from its port end round the bow to its starboard end"""
        ring = [(x, y) for x, y in tower(h) if x > OPEN_AT + 0.02]
        rows = tower(h)
        for (x0, y0), (x1, y1) in zip(rows, rows[1:]):
            if x1 <= OPEN_AT + 0.02 <= x0:
                ring.append((OPEN_AT, lerp(y0, y1, (x0 - OPEN_AT) / (x0 - x1))))
                break
        path = [V((x, y)) for x, y in ring[::-1]] + [V((x, -y)) for x, y in ring[1:]]
        out = []
        for i, p in enumerate(path):
            d = (path[min(i + 1, len(path) - 1)] - path[max(i - 1, 0)]).normalized()
            m = V((-d.y, d.x))
            if m.dot(p - V((2.4, 0))) < 0:
                m = -m
            out.append(p + m * grow)
        return out
    crest = lambda p: lerp(3.62, RAMPART, ease(p.x, OPEN_AT, 1.75))
    skin_ = lambda grow, up: [V((*p, lerp(BRIDGE, crest(p), up))) for p in bulwark(lerp(BRIDGE, RAMPART, up), grow)]
    sheet("tower", [skin_(0, u) for u in np.linspace(0, 1, 9)], (2.6, 0, 3.4))
    sheet("tower", [skin_(-0.035, u) for u in np.linspace(-0.02, 1, 9)], (2.6, 0, 3.4), flip=True)
    for end in (0, -1):
        sheet("tower", [[skin_(g, u)[end] for u in np.linspace(0, 1, 9)] for g in (0, -0.035)], (60, 0, 3.4))
    top = [bulwark(RAMPART, g) for g in (-0.035, 0.0)]
    sheet("tower", [[V((*p, crest(p))) for p in row] for row in top], (2.6, 0, 0))
    for h_top, reach_, name in ((RAMPART - 0.03, 0.17, "wind"), (BRIDGE + 0.02, 0.20, "spray")):
        def lip(grow, dz, start=1.7 if name == "wind" else 1.1):
            points = bulwark(h_top, grow * 1.0)
            base = bulwark(h_top, 0)
            fade = [ease(p.x, start, start + 1.1) for p in base]
            return [V((*b.lerp(p, q), (min(crest(b), h_top + 0.02) if name == "wind" else h_top) + dz * q)) for p, b, q in zip(points, base, fade)]
        profile = [(0.0, -0.17), (reach_ * 0.45, -0.10), (reach_, 0.035), (reach_ + 0.006, 0.05), (reach_ - 0.012, 0.052), (reach_ * 0.42, -0.07), (0.0, -0.13)]
        sheet("tower", [lip(g, d) for g, d in profile[:4]], (2.6, 0, h_top + 60))
        sheet("tower", [lip(g, d) for g, d in profile[3:]], (2.6, 0, h_top - 60))
    for s in SIDES:
        ends = [V((*bulwark(lerp(BRIDGE, RAMPART, u))[0 if s > 0 else -1], lerp(BRIDGE, crest(V((OPEN_AT, 0))), u))) for u in (0, 0.5, 1)]
        f.tube("tower", ends, 0.022, 10)
    lining = lambda up: [V((*p, lerp(BRIDGE + 0.05, min(3.80, crest(p) - 0.05), up))) for p in bulwark(lerp(BRIDGE, RAMPART, up * 0.6), -0.030)]
    n = len(lining(0))
    rows = [lining(0), lining(1)]
    along = [0]
    for a, b in zip(rows[0], rows[0][1:]):
        along.append(along[-1] + (b - a).length)
    at = lambda row, d: V([float(np.interp(d, along, [p[k] for p in row])) for k in range(3)])
    d, board = 0.02, 0.092
    while d + board < along[-1]:
        a0, a1, b0, b1 = at(rows[0], d), at(rows[0], d + board - 0.007), at(rows[1], d), at(rows[1], d + board - 0.007)
        n_ = (a1 - a0).cross(b0 - a0).normalized()
        if n_.dot(V((2.7, 0, a0.z)) - a0) < 0:
            n_ = -n_
        front = [a0 + n_ * 0.022, a1 + n_ * 0.022, b1 + n_ * 0.022, b0 + n_ * 0.022]
        back = [a0, a1, b1, b0]
        middle = sum(front + back, V((0, 0, 0))) / 8
        sheet("lining", [back, front], middle, closed=True)
        f.add("lining", front, [[0, 1, 2, 3] if (front[1] - front[0]).cross(front[3] - front[0]).dot(n_) > 0 else [3, 2, 1, 0]])
        d += board
    for h, grow in ((3.92, -0.085),):
        rail = [V((*p, h)) for p in bulwark(4.0, grow)][1:-1]
        f.tube("steel", rail, 0.014, 10)
        for p, q in list(zip(rail, [V((*p, h)) for p in bulwark(4.0, -0.03)][1:-1]))[1::4]:
            f.rod("steel", p, q, 0.010, 8)
    edge = lambda h, grow: [V((*p, h)) for p in tower_ring(BRIDGE, grow)]
    sheet("tower", [edge(BRIDGE, 0), edge(BRIDGE, -0.022)], (2, 0, -60), closed=True)
    sheet("tower", [edge(BRIDGE, -0.022), edge(BRIDGE - 0.035, -0.022)], (2, 0, BRIDGE), closed=True, flip=True)
    xs = sorted({x for x, _ in tower(BRIDGE)} | {HATCH.x + HATCH_BORE * math.cos(a) for a in np.linspace(0, math.pi, 25)})
    hole = lambda x: math.sqrt(max(HATCH_BORE ** 2 - (x - HATCH.x) ** 2, 0))
    for s in SIDES:
        sheet("gap", [[V((x, s * hole(x), BRIDGE - 0.03)), V((x, s * max(tower_half(x), hole(x)), BRIDGE - 0.03))] for x in xs], (2, 0, 0))
    for k in range(-13, 14):
        y = k * 0.083
        xs = [x for x in np.arange(-1.9, 4.9, 0.04) if tower_half(x) > abs(y) + 0.075 and (V((x, y)) - HATCH.xy).length > HATCH_BORE + 0.13 and (V((x, y)) - FLAK.xy).length > FLOOR_R]
        for a, b in runs(xs, 0.04):
            if b - a > 0.08:
                f.box("lining", ((a + b) / 2, y, BRIDGE - 0.010), (b - a, 0.062, 0.030), 0.004, 1)
    for s in SIDES:
        for z, x0, x1, step in ((1.62, 3.6, 0.4, 0), (2.2, 3.3, 0.2, 0)):
            for x in np.linspace(x0, x1, 3):
                foothold(x, z, s)
        for x in np.arange(-1.2, 4.2, 0.42):
            on_tower(x, 1.30, s, lambda: f.box("gap", (0, 0, 0), (0.24, 0.08, 0.012), 0.035, 2))
        on_tower(-0.5, 2.1, s, lambda: louvre(0.62, 0.40))
        on_tower(3.9, 2.18, s, lambda: nav_lamp("navGreen" if s < 0 else "navRed"))


def runs(xs, step):
    out, start, last = [], None, None
    for x in xs:
        if start is None or x - last > step * 1.5:
            if start is not None:
                out.append((start, last))
            start = x
        last = x
    if start is not None:
        out.append((start, last))
    return out


def on_tower(x, z, s, make):
    rows = tower(z)
    for (x0, y0), (x1, y1) in zip(rows, rows[1:]):
        if x1 <= x <= x0:
            y = lerp(y0, y1, (x0 - x) / (x0 - x1))
            slope = (y1 - y0) / (x1 - x0)
            n = V((-slope, 1, 0)).normalized()
            n = V((n.x, n.y * s, 0))
            right = UP.cross(n).normalized()
            with f.wall((x, y * s, z), right, UP):
                make()
            return


def foothold(x, z, s):
    on_tower(x, z, s, lambda: f.tube("fitting", [(-0.14, 0.0, 0), (-0.13, 0, 0.075), (0.13, 0, 0.075), (0.14, 0, 0)], 0.012, 8))


def louvre(w, h):
    f.box("gap", (0, 0, 0), (w, h, 0.012), 0.01, 1)
    for v in np.linspace(-h / 2 + 0.04, h / 2 - 0.04, 6):
        f.box("tower", (0, v, 0.012), (w - 0.02, 0.034, 0.012), 0.004, 1)
    f.surround("tower", (0, 0, 0), w, h, 0.02, [(-0.005, 0), (0, 0.022), (0.03, 0.022), (0.036, 0)], 3)


def nav_lamp(mat):
    f.box("fitting", (0, 0, 0.05), (0.20, 0.16, 0.10), 0.02, 4)
    f.lathe(mat, (0.03, 0, 0.09), (0.03, 0, 0.145), [(0.055, 0), (0.05, 0.6), (0.001, 1)], 18)


def emblem():
    """the boat's own mark: a grinning sawfish on either side of the tower"""
    outline = [(-0.62, 0.02), (-0.44, 0.05), (-0.36, 0.13), (-0.20, 0.20), (0.02, 0.22), (0.10, 0.34), (0.17, 0.21), (0.34, 0.13), (0.46, 0.05), (0.60, 0.20), (0.64, 0.16), (0.55, 0.0), (0.64, -0.17), (0.59, -0.21), (0.45, -0.06), (0.30, -0.10), (0.16, -0.14), (0.10, -0.26), (0.02, -0.16), (-0.20, -0.14), (-0.34, -0.06), (-0.44, -0.02)]
    for s in SIDES:
        for (x, y), mat, grow, proud in [((0, 0), "white", 1.0, 0.004)]:
            rows = [V((-a * s, b)) for a, b in outline]
            rows = rows if s < 0 else rows
            def lay():
                verts = [V((p.x * grow * 0.72, p.y * grow * 0.72, proud)) for p in rows]
                bm = bmesh.new()
                ring = [bm.verts.new(v) for v in verts]
                bm.faces.new(ring)
                bmesh.ops.triangulate(bm, faces=bm.faces[:])
                bm.normal_update()
                for face in bm.faces:
                    if face.normal.z < 0:
                        face.normal_flip()
                f.take(mat, bm)
                w = -s * 0.72
                for k in range(5):
                    for up in SIDES:
                        f.box(mat, (w * (-0.49 - 0.026 * k), 0.72 * (0.02 + up * (0.034 - 0.002 * k)), proud), (0.008, 0.018, 0.002), 0.0005, 1)
                f.lathe("black", (w * -0.24, 0.72 * 0.09, proud), (w * -0.24, 0.72 * 0.09, proud + 0.003), [(0.019, 0), (0.018, 1), (0.001, 1)], 16)
                f.tube("black", [(w * u, 0.72 * v, proud + 0.001) for u, v in ((-0.36, 0.045), (-0.30, -0.02), (-0.20, -0.055), (-0.09, -0.03), (-0.06, 0.02))], 0.0045, 6)
                f.tube("black", [(w * u, 0.72 * v, proud + 0.001) for u, v in ((-0.02, 0.10), (0.01, 0.03), (-0.01, -0.05))], 0.0035, 6)
            on_tower(2.55, 2.10, s, lay)


def flak_platform():
    """the round winter garden behind the bridge, its rails and the 20 millimetre gun"""
    c = FLAK
    f.lathe("tower", c - UP * 0.045, c, [(0.01, 0), (FLOOR_R - 0.02, 0), (FLOOR_R + 0.02, 0.4), (FLOOR_R + 0.02, 1.0), (FLOOR_R - 0.01, 1.35), (FLOOR_R - 0.03, 1.0), (0.01, 1.0)], 72)
    for r in np.arange(0.30, FLOOR_R - 0.05, 0.102):
        count = max(int(math.tau * r / 0.105), 6)
        for k in range(count):
            a = math.tau * k / count + r * 7
            if abs((a % (math.pi / 3)) - math.pi / 6) * r < 0.045:
                continue
            p = c + V((r * math.cos(a), r * math.sin(a), 0))
            f.lathe("gap", p, p + UP * 0.0025, [(0.027, 0), (0.026, 1), (0.001, 1)], 10)
    for k in range(6):
        a = math.tau * k / 6 + math.pi / 6
        way = V((math.cos(a), math.sin(a), 0))
        f.tube("tower", [c + way * 0.2 + UP * 0.002, c + way * (FLOOR_R - 0.02) + UP * 0.002], 0.008, 6)
        under = c + way * (FLOOR_R - 0.1) - UP * 0.04
        if way.x < 0.6:
            inner = c + V((way.x * 0.35, way.y * 0.28, -0.75))
            f.tube("tower", f.curve([under, c + way * 0.75 - UP * 0.20, inner], 7), 0.028, 10)
    a0 = 0.62
    angles = np.linspace(a0, math.tau - a0, 49)
    ring = lambda r, h: [c + V((r * math.cos(a), r * math.sin(a), h)) for a in angles]
    for r, h, wide_ in ((RAIL_R, 1.10, 0.021), (lerp(FLOOR_R, RAIL_R, 0.55), 0.62, 0.015), (FLOOR_R + 0.03, 0.03, 0.018)):
        f.tube("fitting", ring(r, h), wide_, 12)
    for a in np.linspace(a0, math.tau - a0, 11):
        way = V((math.cos(a), math.sin(a), 0))
        f.tube("fitting", [c + way * (FLOOR_R + 0.03), c + way * lerp(FLOOR_R, RAIL_R, 0.55) + UP * 0.62, c + way * RAIL_R + UP * 1.10], 0.016, 10)
    for s in SIDES:
        end = c + V((RAIL_R * math.cos(a0), s * RAIL_R * math.sin(a0), 1.10))
        f.tube("fitting", f.curve([end, V((OPEN_AT - 0.05, s * 0.95, 3.88)), V((OPEN_AT + 0.02, s * 0.955, 3.62))], 6), 0.018, 10)
    for y in (-0.17, 0.17):
        f.tube("fitting", [V((-2.05, y, 1.09)), V((-2.03, y, 2.86)), V((-2.28, y, 3.35))], 0.016, 10)
    for h in np.arange(1.35, 2.9, 0.29):
        f.rod("fitting", (-2.045, -0.17, h), (-2.045, 0.17, h), 0.012, 10)

    foot, axis = c, c + UP * 1.36
    f.lathe("gun", foot, foot + UP * 0.80, [(0.30, 0), (0.30, 0.05), (0.21, 0.10), (0.16, 0.45), (0.115, 0.80), (0.14, 0.88), (0.14, 1), (0.001, 1)], 36)
    for a in np.linspace(0, math.tau, 8, endpoint=False):
        f.lathe("steel", foot + V((0.265 * math.cos(a), 0.265 * math.sin(a), 0.03)), foot + V((0.265 * math.cos(a), 0.265 * math.sin(a), 0.065)), [(0.018, 0), (0.017, 1), (0.001, 1)], 6)
    f.lathe("gun", foot + UP * 0.80, foot + UP * 0.98, [(0.10, 0), (0.12, 0.2), (0.12, 0.8), (0.08, 1), (0.001, 1)], 28)
    for s in SIDES:
        f.tube("gun", f.curve([foot + V((0, s * 0.08, 0.92)), foot + V((0.03, s * 0.17, 1.08)), axis + PORT * s * 0.13], 6), 0.030, 12)
        f.lathe("steel", axis + PORT * s * 0.08, axis + PORT * s * 0.17, [(0.040, 0), (0.040, 0.8), (0.025, 1), (0.001, 1)], 18)
    aft = -FORE
    f.box("bore", axis + FORE * 0.10, (0.88, 0.125, 0.155), 0.018, 4)
    f.box("gun", axis + V((-0.05, 0, -0.10)), (0.62, 0.10, 0.07), 0.012, 2)
    f.lathe("bore", axis + aft * 0.33, axis + aft * 1.62, [(0.046, 0), (0.046, 0.10), (0.030, 0.12), (0.024, 0.86), (0.036, 0.865), (0.042, 0.99), (0.024, 1.0), (0.012, 1.0), (0.012, 0.9), (0.001, 0.9)], 24)
    drum = axis + V((0.05, 0, 0.12))
    f.box("black", drum + UP * 0.05, (0.20, 0.10, 0.26), 0.025, 4)
    f.tube("gun", f.curve([axis + V((0.52, 0, -0.04)), axis + V((0.80, 0, -0.10)), axis + V((0.985, 0, 0.01))], 6), 0.022, 10)
    f.tube("leather", [axis + V((0.95 + 0.04 * math.cos(a), 0.19 * math.sin(a), 0.02)) for a in np.linspace(-1.5, 1.5, 11)], 0.030, 12)
    for s in SIDES:
        f.tube("gun", [axis + V((0.48, s * 0.05, -0.08)), axis + V((0.58, s * 0.17, -0.13)), axis + V((0.68, s * 0.17, -0.13))], 0.013, 8)
        f.lathe("rubber", axis + V((0.66, s * 0.17, -0.13)), axis + V((0.80, s * 0.17, -0.13)), [(0.017, 0), (0.021, 0.3), (0.018, 1), (0.001, 1)], 12)
    sight = axis + V((-0.10, 0.02, 0.36))
    f.tube("gun", [axis + V((-0.10, 0.02, 0.07)), sight - UP * 0.11], 0.010, 8)
    for r in (0.11, 0.06):
        f.torus("steel", sight, FORE, r, 0.0045, 36, 6)
    for a in (0, math.pi / 2):
        f.rod("steel", sight + V((0, 0.11 * math.cos(a), 0.11 * math.sin(a))), sight - V((0, 0.11 * math.cos(a), 0.11 * math.sin(a))), 0.0025, 6)


def bridge_fittings():
    """the attack periscope's tall standard, the sighting column, the sky periscope's sleeve and the voice pipe"""
    base = V((ATTACK.x, 0, BRIDGE))
    f.lathe("fitting", base, base + UP * 1.42, [(0.36, 0), (0.36, 0.03), (0.30, 0.06), (0.235, 0.45), (0.185, 0.80), (0.205, 0.83), (0.205, 0.90), (0.165, 0.93), (0.150, 1.0), (0.105, 1.0), (0.105, 0.94)], 44)
    for a in np.linspace(0, math.tau, 12, endpoint=False):
        f.lathe("steel", base + V((0.33 * math.cos(a), 0.33 * math.sin(a), 0.035)), base + V((0.33 * math.cos(a), 0.33 * math.sin(a), 0.07)), [(0.018, 0), (0.017, 1), (0.001, 1)], 6)
    for a in np.linspace(0, math.tau, 6, endpoint=False):
        out = V((math.cos(a), math.sin(a), 0))
        with f.wall(base + out * 0.24 + UP * 0.35, out, UP):
            f.prism("fitting", [(-0.02, -0.30), (0.09, -0.30), (0.035, 0.02), (-0.01, 0.28), (-0.045, 0.28)], -0.010, 0.010, 0.004, 1)
    column = V((UZO.x, 0, BRIDGE))
    f.lathe("fitting", column, column + UP * 1.12, [(0.17, 0), (0.17, 0.03), (0.085, 0.07), (0.062, 0.5), (0.070, 0.82), (0.105, 0.86), (0.115, 0.95), (0.105, 1), (0.001, 1)], 30)
    f.lathe("brass", column + UP * 1.12, column + UP * 1.135, [(0.100, 0), (0.095, 1), (0.001, 1)], 30)
    top = column + UP * 1.135
    for s in SIDES:
        f.box("fitting", top + V((0, s * 0.055, 0.045)), (0.05, 0.022, 0.09), 0.006, 2)
        eye, front = top + V((-0.13, s * 0.043, 0.135)), top + V((0.16, s * 0.058, 0.135))
        f.lathe("black", eye, front, [(0.020, 0), (0.024, 0.08), (0.027, 0.3), (0.034, 0.5), (0.044, 0.7), (0.050, 0.85), (0.050, 1.0), (0.044, 1.0), (0.043, 0.95), (0.001, 0.94)], 26)
        f.lathe("lens", front - FORE * 0.018, front - FORE * 0.012, [(0.043, 0), (0.038, 0.8), (0.001, 1)], 24)
        f.torus("rubber", eye, FORE, 0.021, 0.008, 20, 8)
    f.box("black", top + V((0.02, 0, 0.135)), (0.10, 0.09, 0.045), 0.012, 2)
    sleeve = V((SKY.x, 0, BRIDGE))
    f.lathe("fitting", sleeve, sleeve + UP * 1.18, [(0.20, 0), (0.20, 0.04), (0.145, 0.08), (0.130, 0.85), (0.150, 0.88), (0.150, 0.97), (0.135, 1), (0.090, 1), (0.090, 0.94)], 34)
    pipe = V((3.35, 0.72, BRIDGE))
    f.tube("brass", [pipe, pipe + UP * 0.85, pipe + V((-0.03, -0.03, 0.95))], 0.026, 14)
    f.lathe("brass", pipe + V((-0.03, -0.03, 0.95)), pipe + V((-0.09, -0.09, 1.07)), [(0.026, 0), (0.034, 0.4), (0.058, 1), (0.050, 1), (0.022, 0.3)], 24)
    f.lathe("gap", pipe + V((-0.046, -0.046, 0.982)), pipe + V((-0.047, -0.047, 0.984)), [(0.0225, 0), (0.0225, 1)], 24)
    box_ = V((4.30, 0.56, 3.72))
    f.box("fitting", box_, (0.16, 0.22, 0.24), 0.02, 4)
    compass = V((4.02, -0.38, BRIDGE))
    f.lathe("fitting", compass, compass + UP * 1.06, [(0.10, 0), (0.10, 0.03), (0.045, 0.06), (0.045, 0.82), (0.135, 0.88), (0.140, 0.98), (0.125, 1.0), (0.118, 0.985)], 30)
    around = [(math.cos(a), math.sin(a)) for a in np.linspace(0, math.tau, 48, endpoint=False)]
    f.add("dial", [compass + V((-0.119 * q, 0.119 * p, 1.046)) for p, q in around], [list(range(48))], [[(0.5 - 0.485 * p, 0.5 - 0.485 * q) for p, q in around]])
    f.torus("brass", compass + UP * 1.06, UP, 0.128, 0.011, 36, 8)
    slot = V((LOOP.x, LOOP.y, BRIDGE))
    f.lathe("fitting", slot, slot + UP * 0.94, [(0.07, 0), (0.055, 0.05), (0.055, 0.96), (0.065, 1), (0.034, 1), (0.034, 0.95)], 22)
    rim = HATCH
    hoop("fitting", rim, rim + UP, [(HATCH_BORE + 0.10, -0.04), (HATCH_BORE + 0.10, 0.03), (HATCH_BORE + 0.04, 0.05), (HATCH_BORE + 0.035, 0.085), (HATCH_BORE, 0.085), (HATCH_BORE, -0.04)], 52)


LID, LID_OPEN = V((HATCH.x - 0.43, 0, BRIDGE + 0.10)), 98


def lid():
    """the bridge hatch thrown open on its hinge"""
    with f.turned(LID, "Y", -LID_OPEN):
        c = V((0.43, 0, 0))
        f.lathe("lid", c - UP * 0.012, c + UP * 0.075, [(HATCH_BORE + 0.045, 0), (HATCH_BORE + 0.050, 0.15), (HATCH_BORE + 0.045, 0.45), (HATCH_BORE - 0.03, 0.72), (HATCH_BORE * 0.55, 0.96), (0.001, 1)], 48)
        f.box("lid", (0.05, 0, 0.018), (0.16, 0.20, 0.030), 0.008, 2)
        f.lathe("lid", V((0, -0.13, 0)), V((0, 0.13, 0)), [(0.024, 0), (0.024, 1), (0.001, 1)], 16)
        f.lathe("lid", c - UP * 0.012, c - UP * 0.065, [(0.27, 0), (0.25, 0.8), (0.23, 1), (0.001, 1)], 40)
        f.lathe("lid", c - UP * 0.06, c - UP * 0.12, [(0.030, 0), (0.022, 1), (0.001, 1)], 16)
        f.torus("lid", c - UP * 0.115, UP, 0.12, 0.012, 32, 8)
        for k in range(4):
            a = math.tau * k / 4
            f.rod("lid", c - UP * 0.115, c - UP * 0.115 + V((0.12 * math.cos(a), 0.12 * math.sin(a), 0)), 0.009, 8)
    for s in SIDES:
        f.box("fitting", LID + V((0, s * 0.155, -0.055)), (0.06, 0.03, 0.14), 0.008, 2)


def masts():
    """periscopes and the direction finder at full height, each free to slide"""
    for mat, at, tall, r in (("attack", ATTACK, 9.50, 0.088), ("sky", SKY, 6.90, 0.078)):
        p = V((at.x, 0, 0))
        thin = 0.032 if mat == "attack" else 0.062
        f.lathe(mat, p + UP * 3.3, p + UP * tall, [(r, 0), (r, 0.77), (r * 0.92, 0.78), (thin * 1.15, 0.86), (thin, 0.88), (thin, 0.955), (thin * 1.35, 0.965), (thin * 1.35, 0.995), (thin * 0.9, 1.0), (0.001, 1.0)], 30)
        eye = p + UP * (tall - 0.085) + FORE * thin * 1.22
        f.lathe(mat + "lens", eye, eye + FORE * 0.014, [(thin * 0.86, 0), (thin * 0.7, 0.8), (0.001, 1)], 20)
        f.box(mat, p + UP * (tall - 0.012) + FORE * thin * 0.9, (thin * 1.6, thin * 2.2, 0.014), 0.004, 1)
    stem = V((LOOP.x, LOOP.y, 0))
    f.rod("loop", stem + UP * 3.0, stem + UP * 4.86, 0.030, 16)
    f.box("loop", stem + UP * 4.88, (0.10, 0.09, 0.12), 0.02, 4)
    f.torus("loop", stem + UP * 5.33, PORT, 0.41, 0.028, 56, 12)


def jumping_wires():
    """the wires from bow to bridge and bridge to stern that carry the aerials, with their insulators"""
    def strand(a, b, sag, eggs, r=0.011):
        line = lambda t: a.lerp(b, t) - UP * sag * 4 * t * (1 - t)
        f.tube("wire", [line(t) for t in np.linspace(0, 1, 40)], r, 6)
        way = (b - a).normalized()
        for t in eggs:
            p = line(t)
            f.lathe("ceramic", p - way * 0.075, p + way * 0.075, [(0.012, 0), (0.036, 0.18), (0.024, 0.32), (0.040, 0.5), (0.024, 0.68), (0.036, 0.82), (0.012, 1)], 14)
    far = (b := V((32.0, 0, deck(32.0) + 0.05)))
    f.box("fitting", b - UP * 0.02, (0.20, 0.05, 0.08), 0.012, 2)
    long = (b - V((4.95, 0, 4.36))).length
    strand(V((4.98, 0, 4.36)), far, 0.20, [d / long for d in (0.9, 1.25, 1.6, 2.6)] + [1 - d / long for d in (1.0, 1.35, 1.7)])
    for s in SIDES:
        a, b = V((1.05, s * 0.985, 3.60)), V((-29.6, s * 0.34, deck(-29.6) + 0.10))
        long = (b - a).length
        via = V((-21.4, s * 0.58, deck(-21.4) + 0.92))
        strand(a, via, 0.16, [d / (via - a).length for d in (3.6, 3.95, 4.3)] + [1 - d / (via - a).length for d in (1.0, 1.35, 1.7)])
        strand(via, b, 0.01, [])
        f.box("fitting", b - UP * 0.05, (0.16, 0.05, 0.10), 0.012, 2)
        for d in (-0.42, 0.42):
            f.tube("fitting", [V((via.x + d, s * 0.66, deck(via.x))), via], 0.020, 10)


def stern_light():
    p = V((-31.6, 0, deck(-31.6)))
    f.lathe("fitting", p, p + UP * 0.16, [(0.07, 0), (0.06, 0.8), (0.05, 1)], 18)
    f.lathe("lamp", p + UP * 0.16, p + UP * 0.25, [(0.05, 0), (0.05, 0.6), (0.001, 1)], 16)


PARTS = (hull, slats, saddle_tanks, flooding_slots, ballast_keel, stern_gear, bow_gear, deck_gear, gun_rails, deck_gun, conning_tower, emblem, flak_platform, bridge_fittings, lid, masts, jumping_wires, stern_light)
VIEWS = {
    "whole": ((38, 34, 15), (0, 0, 0), 40), "side": ((0, 60, 2), (0, 0, 0.5), 32), "bow": ((41, 12, 3.4), (26, 0, -0.6), 36), "stern": ((-38, 9.5, 0.6), (-28, 0, -1.4), 34), "under": ((-34, 7, -6), (-27, 0, -2), 34), "tower": ((-6.5, 9.5, 6.6), (1.6, 0, 2.9), 36), "front": ((13.5, 6.0, 5.2), (3.4, 0, 2.6), 32),
    "gun": ((11.6, 3.6, 3.3), (8.2, 0, 1.6), 36), "flak": ((-4.4, 2.6, 5.6), (0, 0, 3.4), 30), "bridge": ((1.3, -0.4, 5.6), (3.4, 0, 3.3), 20), "deck": ((-14, 3.5, 5), (-4, 0, 1), 28), "belly": ((8, 13, -7), (0, 0, -2), 30), "helm": ((3.05, 0, 4.62), (20, 0, 1.6), 20), "aftwards": ((3.1, 0, 4.62), (-20, 0, 1.4), 20),
}


def picture_it(chosen):
    assemble("uboat", PARTS, COLOURS, {})
    scene = bpy.context.scene
    scene.view_settings.view_transform = "AgX"
    scene.world = bpy.data.worlds.new("sky")
    scene.world.use_nodes = True
    scene.world.node_tree.nodes["Background"].inputs[0].default_value = (0.60, 0.72, 0.88, 1)
    scene.world.node_tree.nodes["Background"].inputs[1].default_value = 1.1
    sun = bpy.data.objects.new("sun", bpy.data.lights.new("sun", "SUN"))
    sun.data.energy, sun.data.angle, sun.rotation_euler = 4, 0.02, (-0.75, 0.45, 0.25)
    scene.collection.objects.link(sun)
    for name in chosen:
        look(f"ub-{name}", *VIEWS[name], (1200, 760), 0.0)


if __name__ == "__main__":
    mode = sys.argv[sys.argv.index("--") + 1]
    if mode == "look":
        picture_it(sys.argv[sys.argv.index("--") + 2:] or list(VIEWS))
    else:
        room.walls = {}
        bake("uboat", PARTS, mode, {}, [], COLOURS, {})
