"""Builds the U-boat's conning-tower compartment and control room and writes /tmp/lv1/uboat-room-raw.glb and /tmp/lv1/uboat-room_light.npy, which light_smooth.py then clears of noise.
Run: blender -b --factory-startup --python uboat_room.py -- look|draft|final [views]"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from motoryacht_kit import *
from room_bake import assemble, bake, look
from uboat import ATTACK, FORE, HATCH, HATCH_BORE, SIDES, SKY, UP
from uboat_lines import BRIDGE, clamp, ease, lerp, tower
from uboat_fittings import bolt_ring, book, bottle, cabinet, clip, coat, extinguisher, flange, gland, handled_wheel, hexhead, machine, nameplate, nut, panel, run, salami, swelling, telephone, union, valve, wheel
from yellowsub import hoop

AFT, AHEAD, FLOOR, AXIS, BORE = -1.2, 6.0, -2.23, -1.87, 2.28
LOW, HIGH, STERNMOST, COLLAR = 0.62, 2.70, 0.92, 0.25
over = lambda y, r=BORE: AXIS + math.sqrt(max(r * r - y * y, 0))
z = lambda h: FLOOR + h
WHITE = (0.60, 0.58, 0.50)
COLOURS = {
    "machine": ((0.16, 0.20, 0.175), 0.45), "paper": ((0.62, 0.55, 0.40), 0.8), "gilt": ((0.62, 0.45, 0.16), 0.35, 1.0), "bookred": ((0.26, 0.055, 0.035), 0.6), "bookgreen": ((0.06, 0.12, 0.075), 0.6), "bookblue": ((0.05, 0.08, 0.15), 0.6), "salami": ((0.25, 0.075, 0.045), 0.5), "string": ((0.55, 0.45, 0.28), 0.9), "bread": ((0.42, 0.21, 0.07), 0.8),
    "wall": (WHITE, 0.5), "bore": (WHITE, 0.5), "innerlid": ((0.3, 0.32, 0.32), 0.45), "rib": (WHITE, 0.5), "pipe": ((0.55, 0.54, 0.47), 0.45), "grey": ((0.24, 0.26, 0.26), 0.45), "dark": ((0.035, 0.036, 0.038), 0.45), "plates": ((0.10, 0.10, 0.10), 0.5), "steel": ((0.5, 0.5, 0.49), 0.35, 1.0), "brass": ((0.55, 0.38, 0.14), 0.3, 1.0), "copper": ((0.5, 0.22, 0.12), 0.35, 1.0),
    "red": ((0.50, 0.035, 0.02), 0.4), "blue": ((0.03, 0.09, 0.30), 0.4), "green": ((0.04, 0.20, 0.08), 0.4), "yellow": ((0.62, 0.42, 0.03), 0.4), "shade": ((0.03, 0.15, 0.07), 0.25), "wood": ((0.30, 0.15, 0.06), 0.4), "leather": ((0.13, 0.055, 0.025), 0.5), "rubber": ((0.02, 0.02, 0.02), 0.7), "cable": ((0.05, 0.05, 0.05), 0.6), "bone": ((0.6, 0.57, 0.46), 0.5), "oilskin": ((0.07, 0.075, 0.07), 0.35),
    "facing": ((0.6, 0.58, 0.5), 0.2), "chart": ((0.66, 0.62, 0.50), 0.8), "lamp": ((1.0, 0.86, 0.62), 0.4), "litGreen": ((0.05, 0.5, 0.15), 0.4), "litRed": ((0.6, 0.05, 0.02), 0.4), "water": ((0.10, 0.30, 0.12), 0.1),
    "attackhead": ((0.22, 0.24, 0.24), 0.4), "attackgrip": ((0.02, 0.02, 0.02), 0.6), "attackbright": ((0.6, 0.6, 0.58), 0.2, 1.0), "skyhead": ((0.22, 0.24, 0.24), 0.4), "skygrip": ((0.02, 0.02, 0.02), 0.6), "skybright": ((0.6, 0.6, 0.58), 0.2, 1.0),
}
CELLS = ("depth", "shallow", "heading", "telegraph", "speed", "rudder", "clock", "trim")
STAR_WALL, PORT_WALL = V((-1, 0, 0)), V((1, 0, 0))
FORE_WALL, AFT_WALL = V((0, -1, 0)), V((0, 1, 0))
ON_STARBOARD = lambda x, y, h: f.wall((x, y, z(h)), STAR_WALL, UP)
ON_PORT = lambda x, y, h: f.wall((x, y, z(h)), PORT_WALL, UP)


def dial(cell, u, v, r, proud=0.0, mat="dark", rim=0.018):
    """a round instrument whose face is drawn while the game runs"""
    k = CELLS.index(cell)
    cu, cv = (k % 4 + 0.5) / 4, 1 - (k // 4 + 0.5) / 2
    f.lathe(mat, (u, v, proud - 0.02), (u, v, proud + 0.06), [(r + rim, 0), (r + rim, 0.80), (r + rim * 0.55, 1), (r, 0.95), (r, 0.72)], 64)
    around = [(math.cos(t), math.sin(t)) for t in np.linspace(0, math.tau, 52, endpoint=False)]
    f.add("facing", [V((u + (r + 0.001) * p, v + (r + 0.001) * q, proud + 0.040)) for p, q in around], [list(range(52))], [[(cu + 0.1225 * p, cv + 0.245 * q) for p, q in around]])
    for k in range(6):
        a = math.tau * (k + 0.5) / 6
        f.lathe("brass", (u + (r + rim * 0.75) * math.cos(a), v + (r + rim * 0.75) * math.sin(a), proud + 0.045), (u + (r + rim * 0.75) * math.cos(a), v + (r + rim * 0.75) * math.sin(a), proud + 0.056), [(rim * 0.24, 0), (rim * 0.2, 1), (0.0002, 1)], 8)


def gauge(u, v, r, hand, proud=0.0, mat="brass", red=None):
    """a small fixed pressure gauge"""
    f.lathe(mat, (u, v, proud - 0.01), (u, v, proud + 0.035), [(r, 0), (r + 0.008, 0.5), (r + 0.008, 0.9), (r, 1), (r - 0.006, 0.55)], 36)
    f.lathe("bone", (u, v, proud + 0.018), (u, v, proud + 0.020), [(r, 0), (r, 1), (0.0002, 1)], 36)
    top = proud + 0.0205
    for k in range(11):
        a = math.radians(225 - 27 * k)
        f.rod("dark", (u + r * 0.74 * math.cos(a), v + r * 0.74 * math.sin(a), top), (u + r * 0.90 * math.cos(a), v + r * 0.90 * math.sin(a), top), r * 0.022, 4)
    a = math.radians(225 - 270 * hand)
    f.rod("dark", (u - r * 0.2 * math.cos(a), v - r * 0.2 * math.sin(a), top + 0.003), (u + r * 0.72 * math.cos(a), v + r * 0.72 * math.sin(a), top + 0.003), r * 0.035, 6)
    if red:
        a = math.radians(225 - 270 * red)
        f.rod("red", (u + r * 0.60 * math.cos(a), v + r * 0.60 * math.sin(a), top + 0.001), (u + r * 0.93 * math.cos(a), v + r * 0.93 * math.sin(a), top + 0.001), r * 0.04, 6)
    f.lathe("brass", (u, v, top), (u, v, top + 0.006), [(r * 0.09, 0), (r * 0.08, 1), (0.0002, 1)], 10)


def bulkhead_lamp(at, way, up=UP):
    """an oval glass in a brass cage on a cast base, its cable coming in from above"""
    way = V(way).normalized()
    right = V(up).cross(way).normalized()
    with f.wall(at, right, way.cross(right)):
        f.surround("grey", (0, 0, 0), 0.25, 0.14, 0.069, [(-0.120, 0.004), (0.0, 0.004), (0.0, 0.034), (0.003, 0.040), (0.010, 0.040), (0.016, 0.034), (0.022, 0.014), (0.034, 0.012), (0.036, 0.0)], 10)
        f.surround("rubber", (0, 0, 0), 0.236, 0.126, 0.062, [(0, 0.030), (0, 0.042), (0.006, 0.042)], 10)
        f.box("lamp", (0, 0, 0.034), (0.218, 0.108, 0.058), 0.053, 4)
        for u in (-0.072, -0.024, 0.024, 0.072):
            f.tube("brass", f.curve([(u, -0.069, 0.038), (u, -0.058, 0.063), (u, 0, 0.074), (u, 0.058, 0.063), (u, 0.069, 0.038)], 4), 0.0034, 8)
        for v in (-0.024, 0.024):
            f.tube("brass", f.curve([(-0.124, v * 0.9, 0.038), (-0.098, v, 0.063), (0, v, 0.0755), (0.098, v, 0.063), (0.124, v * 0.9, 0.038)], 4), 0.0034, 8)
        for u in (-1, 1):
            for v in (-1, 1):
                f.lathe("grey", (u * 0.122, v * 0.068, 0.0), (u * 0.122, v * 0.068, 0.016), [(0.017, 0), (0.017, 0.8), (0.014, 1)], 16)
                hexhead((u * 0.122, v * 0.068, 0.016), (0, 0, 1), 0.0060)
        gland((0, 0.086, 0.018), (0, 1, 0), 0.0065)


def shell():
    """the round pressure hull seen from within, its frames, floor plates and dished ends"""
    foot = math.acos((FLOOR - 0.05 - AXIS) / BORE)
    turns = np.linspace(-foot, foot, 72)
    ring = lambda x, r: [V((x, r * math.sin(a), AXIS + r * math.cos(a))) for a in turns]
    xs = np.linspace(AFT, AHEAD, 60)
    grid = [ring(x, BORE) for x in xs]
    way_up = lambda p: p.z > 0 and (p.xy - HATCH.xy).length < HATCH_BORE + 0.075
    kept = [(i, k) for i in range(len(xs) - 1) for k in range(len(turns) - 1) if not any(way_up(p) for p in (grid[i][k], grid[i + 1][k], grid[i][k + 1], grid[i + 1][k + 1]))]
    f.add("wall", [p for row in grid for p in row], [[i * 72 + k, (i + 1) * 72 + k, (i + 1) * 72 + k + 1, i * 72 + k + 1][::-1] for i, k in kept])
    hoop("wall", V((HATCH.x, 0, over(0) - 0.045)), V((HATCH.x, 0, over(0) + 0.955)), [(HATCH_BORE, 0.02), (HATCH_BORE, 0), (HATCH_BORE + 0.20, 0), (HATCH_BORE + 0.21, 0.008), (HATCH_BORE + 0.21, 0.08)], 56)
    for x in np.arange(AFT + 0.55, AHEAD, 0.60):
        for k, (r0, r1, w) in enumerate(((BORE - 0.075, BORE + 0.01, 0.007), (BORE - 0.087, BORE - 0.073, 0.032))):
            if abs(x - HATCH.x) < HATCH_BORE + 0.10:
                spans = (np.linspace(-foot, -0.21, 30), np.linspace(0.21, foot, 30))
            elif abs(x - SKY.x) < COLLAR - 0.04:
                butts = math.asin((math.sqrt(COLLAR ** 2 - (abs(x - SKY.x) + 0.032) ** 2) - 0.012) / BORE)
                spans = (np.linspace(-foot, -butts, 32), np.linspace(butts, foot, 32))
            else:
                spans = (np.linspace(-foot, foot, 64),)
            for span in spans:
                corner = lambda a, r, dx: V((x + dx, r * math.sin(a), AXIS + r * math.cos(a)))
                rows = [[corner(a, r1, -w), corner(a, r0, -w), corner(a, r0, w), corner(a, r1, w)] for a in span]
                for i in range(3):
                    sheet("rib", [[row[i], row[i + 1]] for row in rows], (x, 0, AXIS), flip=(i == 1))
                f.add("rib", rows[0], [[0, 1, 2, 3]])
                f.add("rib", rows[-1], [[3, 2, 1, 0]])
    side = lambda y: V((0, y, FLOOR))
    half = math.sqrt(BORE ** 2 - (FLOOR - AXIS) ** 2) - 0.02
    f.box("plates", ((AFT + AHEAD) / 2, 0, FLOOR - 0.02), (AHEAD - AFT + 0.6, 2 * half, 0.04), 0.002, 1)
    for x in np.arange(AFT + 0.45, AHEAD - 0.1, 0.9):
        for y in (-1.35, -0.45, 0.45, 1.35):
            if (V((x + 0.0, y)) - V((SKY.x, 0))).length < 0.55 and abs(y) < 0.5:
                continue
            f.box("plates", (x, y, FLOOR + 0.004), (0.875, 0.875, 0.012), 0.004, 1)
            for u in SIDES:
                for v in SIDES:
                    f.lathe("steel", (x + u * 0.39, y + v * 0.39, FLOOR + 0.010), (x + u * 0.39, y + v * 0.39, FLOOR + 0.013), [(0.014, 0), (0.012, 1), (0.0002, 1)], 8)
    for at in (SKY,):
        f.lathe("steel", (at.x, 0, FLOOR), (at.x, 0, FLOOR + 0.035), [(0.33, 0), (0.33, 0.7), (0.31, 1), (0.255, 1), (0.25, 0), (0.25, -30)], 44)
        f.lathe("dark", (at.x, 0, FLOOR - 0.9), (at.x, 0, FLOOR - 0.88), [(0.25, 0), (0.0002, 0)], 30)


def dished(x, inward, hole):
    """a bulkhead bulging away from the room, with a round way through closed by its domed door"""
    hz, r0 = z(0.98), 0.43
    turns = np.linspace(0, math.tau, 112, endpoint=False)
    def far(a):
        low, high = 0.0, 5.0
        for _ in range(26):
            m = (low + high) / 2
            y, h = m * math.cos(a), hz + m * math.sin(a)
            low, high = (m, high) if h > FLOOR - 0.03 and y * y + (h - AXIS) ** 2 < BORE ** 2 else (low, m)
        return low
    reach = [far(a) for a in turns]
    rows = []
    for t in np.linspace(0, 1, 10):
        row = []
        for a, r in zip(turns, reach):
            m = lerp(r0 + 0.04, r, t)
            y, h = m * math.cos(a), hz + m * math.sin(a)
            deep = 0.26 * (1 - (y * y + (h - AXIS) ** 2) / BORE ** 2)
            row.append(V((x - inward * deep, y, h)))
        rows.append(row)
    sheet("wall", rows, (x - inward * 4, 0, hz), closed=True)
    back = x - inward * 0.215
    way = FORE * inward
    centre = V((back, 0, hz))
    f.lathe("grey", centre, centre + way * 0.11, [(r0 + 0.150, 0), (r0 + 0.150, 0.28), (r0 + 0.146, 0.33), (r0 + 0.085, 0.42), (r0 + 0.060, 0.62), (r0 + 0.054, 0.96), (r0 + 0.050, 1), (r0 + 0.010, 1), (r0 + 0.004, 0.95), (r0, 0.5), (r0, 0)], 96)
    f.torus("rubber", centre + way * 0.105, FORE, r0 + 0.018, 0.012, 88, 10)
    bolt_ring(centre + way * 0.032, way, r0 + 0.118, 32, 0.0105)
    f.lathe("wall", centre + way * 0.090, centre + way * 0.215, [(r0 + 0.040, 0), (r0 + 0.042, 0.04), (r0 + 0.042, 0.24), (r0 + 0.036, 0.30), (r0 - 0.008, 0.32)] + [((r0 - 0.012) * math.cos(t), 0.34 + 0.66 * math.sin(t)) for t in np.linspace(0.04, math.pi / 2 - 0.001, 16)], 96)
    for k in range(8):
        a = math.tau * (k + 0.5) / 8
        out = V((0, math.cos(a), math.sin(a)))
        side = way.cross(out)
        lug = centre + out * (r0 + 0.066) + way * 0.100
        with f.wall(lug, out, side):
            f.box("steel", (0, 0, 0.012), (0.070, 0.062, 0.040), 0.010, 4)
        for q in SIDES:
            with f.wall(lug + side * q * 0.021 + way * 0.036, out, side):
                f.box("steel", (-0.004, 0, 0), (0.048, 0.013, 0.050), 0.006, 2)
        f.rod("steel", lug + way * 0.046 - side * 0.034, lug + way * 0.046 + side * 0.034, 0.0078, 12)
        swelling("steel", [lug + way * 0.046 + out * 0.012, lug + way * 0.056 - out * 0.040, lug + way * 0.062 - out * 0.105, lug + way * 0.078 - out * 0.180, centre + way * 0.232 + out * 0.150, centre + way * 0.236 + out * 0.075], [0.013, 0.017, 0.0115, 0.0100, 0.0095, 0.0125], 14)
        f.lathe("grey", centre + way * 0.196 + out * 0.235, centre + way * 0.238 + out * 0.235, [(0.026, 0), (0.021, 0.3), (0.018, 1)], 18)
    f.lathe("grey", centre + way * 0.205, centre + way * 0.262, [(0.108, 0), (0.106, 0.30), (0.092, 0.42), (0.090, 0.86), (0.080, 1)], 48)
    bolt_ring(centre + way * 0.262, way, 0.066, 6, 0.0075)
    handled_wheel("steel", centre + way * 0.258, way, 0.155, 0.075, 5, "grey")
    hinge = centre + V((0, (r0 + 0.175), 0)) + way * 0.10
    for dz in (-0.15, 0.15):
        for q in SIDES:
            f.lathe("steel", hinge + UP * (dz + q * 0.034 - 0.020), hinge + UP * (dz + q * 0.034 + 0.020), [(0.024, 0), (0.028, 0.08), (0.028, 0.92), (0.024, 1)], 24)
        with f.wall(hinge + UP * dz - way * 0.048, V((0, 1, 0)), UP):
            f.box("steel", (0, 0, 0), (0.060, 0.120, 0.070), 0.010, 4)
        swelling("steel", [hinge + UP * dz, hinge + UP * dz + V((0, -0.08, 0)) + way * 0.030, hinge + UP * dz + V((0, -0.17, 0)) + way * 0.050, hinge + UP * dz * 0.95 + V((0, -0.27, 0)) + way * 0.066], [0.026, 0.021, 0.020, 0.015], 16)
    f.rod("steel", hinge - UP * 0.235, hinge + UP * 0.235, 0.012, 16)


def on_bulkhead(end, y, zz, gap=0.0):
    """a frame lying on the bulkhead at `end`, facing into the room"""
    x, inward = (AHEAD, -1) if end == "fore" else (AFT, 1)
    deep = 0.26 * (1 - (y * y + (zz - AXIS) ** 2) / BORE ** 2)
    return f.wall((x - inward * deep + inward * gap, y, zz), FORE_WALL if end == "fore" else AFT_WALL, UP)


def through_bulkhead(end, mat, points, r, steps):
    """a cable or pipe that runs into the bulkhead at `end` through a stuffing box fitted square to the plate"""
    path = [f.at @ V(p) for p in f.curve(points, steps)]
    x, inward = (AHEAD, -1) if end == "fore" else (AFT, 1)
    clear = [(p.x - x) * inward + 0.26 * (1 - (p.y ** 2 + (p.z - AXIS) ** 2) / BORE ** 2) for p in path]
    k = next(i for i, gap in enumerate(clear) if gap < 0)
    spot = path[k - 1].lerp(path[k], clear[k - 1] / (clear[k - 1] - clear[k]))
    with f.frame(f.at.inverted()):
        f.tube(mat, path, r, 12)
        with on_bulkhead(end, spot.y, spot.z):
            wide = r * 1.5 + 0.004
            f.lathe("brass", (0, 0, -0.012), (0, 0, 0.034), [(wide * 1.75, 0), (wide * 1.75, 0.40), (wide * 1.62, 0.46), (wide * 1.05, 0.50), (wide * 1.05, 0.60)], 28)
            f.lathe("brass", (0, 0, 0.012), (0, 0, 0.034), [(wide * 1.30, 0), (wide * 1.30, 0.72), (wide * 1.15, 0.86), (r * 1.15, 1)], 6)
            bolt_ring((0, 0, 0.0062), (0, 0, 1), wide * 1.50, 4, 0.0036, "steel", 0.4)


def on_hull(x, s, a, gap=0.0):
    """a frame lying on the curved side of the hull, `a` radians round from its top"""
    inward, up = V((0, -s * math.sin(a), -math.cos(a))), V((0, -s * math.cos(a), math.sin(a)))
    return f.wall(V((x, 0, AXIS)) - inward * (BORE - gap), up.cross(inward), up)


def ends():
    dished(AHEAD, -1, True)
    dished(AFT, 1, True)
    rising = lambda y, h, r, mat, bore: run([V((AFT + 0.10, y, FLOOR - 0.02)), V((AFT + 0.10, y, z(h))), V((AFT - 0.30, y, z(h)))], r, mat, "flange" if bore else "union", ends=False)
    for y, h, r, mat in ((0.86, 1.34, 0.050, "pipe"), (1.02, 1.12, 0.036, "pipe"), (1.14, 1.50, 0.022, "copper"), (-0.80, 1.22, 0.040, "pipe"), (-0.93, 1.46, 0.022, "copper")):
        rising(y, h, r, mat, r > 0.03)
        clip((AFT + 0.10, y, z(0.52)), UP, V((-1, 0, 0)), r)
        f.box("grey", (AFT + 0.02, y, z(0.52)), (0.16 - 2 * r + 0.02, 0.05, 0.05), 0.006, 2) if r < 0.03 else None
    valve((AFT + 0.10, 0.86, z(0.76)), UP, V((1, 0, 0)), 0.050, 0.095, "red", "pipe", turn=0.4)
    valve((AFT + 0.10, -0.80, z(0.84)), UP, V((1, 0, 0)), 0.040, 0.080, "blue", "brass", turn=0.2)
    with on_bulkhead("aft", -1.24, z(1.38)):
        cabinet(0, 0, 0.36, 0.46, 0.13, louvres=5)
        for u in (-0.10, 0.0, 0.10):
            gland((u, 0.232, 0.055), (0, 1, 0), 0.0085)
            through_bulkhead("aft", "cable", [(u, 0.25, 0.055), (u, 0.36, 0.055), (u * 1.4 + 0.02, 0.50, 0.03), (u * 1.6 + 0.02, 0.62, -0.10)], 0.0085, 6)
    with on_bulkhead("aft", 0.0, z(1.93)):
        panel(0, 0, 0.62, 0.24, 0.0, 0.045)
        for k in range(4):
            gauge(-0.225 + 0.15 * k, 0.012, 0.056, (0.42, 0.66, 0.51, 0.30)[k], 0.046)
            nameplate(-0.225 + 0.15 * k, -0.086, 0.070, 0.015, 0.045)
            through_bulkhead("aft", "copper", [(-0.225 + 0.15 * k, 0.115, 0.018), (-0.225 + 0.15 * k, 0.20, 0.018), (-0.225 + 0.15 * k + 0.03, 0.27, 0.010), (-0.225 + 0.15 * k + 0.03, 0.40, -0.12)], 0.0055, 6)
    with on_bulkhead("aft", 0.86, z(1.78)):
        f.box("bone", (0, 0, 0.050), (0.30, 0.24, 0.11), 0.012, 4)
        for w, h in ((0.105, 0.030), (0.030, 0.105)):
            f.box("red", (0, 0.0, 0.1052), (w, h, 0.0016), 0.0004, 1)
        for u in (-0.09, 0.09):
            f.box("steel", (u, 0.122, 0.085), (0.024, 0.016, 0.040), 0.003, 2)
    for y, r, high in ((0.60, 0.030, 2.10), (-0.60, 0.024, 2.12)):
        with on_bulkhead("fore", y, z(high)):
            f.lathe("grey", (0, 0, -0.01), (0, 0, 0.022), [(r + 0.040, 0), (r + 0.040, 0.7), (r + 0.036, 1), (r, 1)], 30)
            bolt_ring((0, 0, 0.022), (0, 0, 1), r + 0.024, 6, 0.0062)
    for s in SIDES:
        with on_bulkhead("fore", s * 0.30, z(1.86)):
            f.lathe("litRed" if s < 0 else "litGreen", (0, 0, 0.020), (0, 0, 0.050), [(0.024, 0), (0.024, 0.4), (0.018, 0.85), (0.0002, 1)], 24)
            f.lathe("grey", (0, 0, 0.0), (0, 0, 0.026), [(0.044, 0), (0.044, 0.7), (0.036, 1), (0.024, 1)], 30)
    with on_bulkhead("fore", 0.0, z(1.90)):
        f.box("grey", (0, 0, 0.0), (0.32, 0.13, 0.05), 0.010, 4)
        nameplate(0, 0.0, 0.24, 0.074, 0.025, "bone")


def riser(u, v, w, r=0.010, down=0.0, top=0.80):
    """a cable leaving a board's upper edge and climbing behind the pipes to the overhead run"""
    start, up, out = f.at @ V((u, v, w)), (f.at.to_3x3() @ V((0, 1, 0))).normalized(), None
    gland((u, v, w), (0, 1, 0), r)
    start += up * 0.022
    side, near = 1 if start.y > 0 else -1, BORE - 0.012 - r
    low = math.atan2(abs(start.y), start.z - AXIS) - 0.115 - down
    rib = AFT + 0.55 + 0.6 * round((start.x - AFT - 0.55) / 0.6)
    x = start.x if abs(start.x - rib) > 0.058 else rib + math.copysign(0.058, start.x - rib)
    path = [start, start + up * 0.045] + [V((x, side * near * math.sin(a), AXIS + near * math.cos(a))) for a in np.linspace(low, top, 6)]
    path.append(V((x + 0.004, side * (BORE - 0.10) * math.sin(top - 0.04), AXIS + (BORE - 0.10) * math.cos(top - 0.04))))
    with f.frame(f.at.inverted()):
        f.tube("cable", f.curve(path, 5), r, 9)


def bays():
    """what fills the hull between its frames: junction boxes, telephone, extinguisher, orders and the first of the tools"""
    with on_hull(4.45, 1, 1.40):
        cabinet(0, 0.02, 0.38, 0.50, 0.12, louvres=6)
        for u in (-0.09, 0.05):
            riser(u, 0.266, 0.05, 0.009)
    with on_hull(5.05, 1, 1.32, 0.012):
        f.box("wood", (0, 0.0, 0.0), (0.24, 0.32, 0.028), 0.006, 2)
        telephone(0, 0.02)
    with on_hull(3.85, 1, 1.36, 0.012):
        f.box("wood", (0, 0, 0.0), (0.26, 0.34, 0.018), 0.004, 2)
        for k in range(3):
            f.box("paper", (0.003 * k - 0.004, -0.008 - 0.002 * k, 0.010 + 0.0012 * k), (0.21, 0.28, 0.0010), 0.0003, 1)
        for k in range(12):
            f.box("dark", (-0.012 * (k % 3), 0.100 - 0.018 * k, 0.0133), (0.16 - 0.024 * (k % 3), 0.0030, 0.0003), 0.0001, 1)
        f.box("steel", (0, 0.150, 0.018), (0.10, 0.030, 0.012), 0.004, 2)
    for u, a in ((5.65, 1.42), (5.65, 1.20)):
        with on_hull(u, 1, a):
            f.box("grey", (0, 0, 0.040), (0.24, 0.17, 0.085), 0.014, 4)
            for p in SIDES:
                for q in SIDES:
                    hexhead((p * 0.095, q * 0.062, 0.082), (0, 0, 1), 0.0060)
            nameplate(0, 0.0, 0.11, 0.034, 0.0825)
            for p in (-0.06, 0.06):
                gland((p, -0.085, 0.040), (0, -1, 0), 0.0080)
    for u in (-0.06, 0.06):
        f.tube("cable", [V((5.65 - u, (BORE - 0.040) * math.sin(a), AXIS + (BORE - 0.040) * math.cos(a))) for a in np.linspace(1.245, 1.375, 8)], 0.0080, 10)
    extinguisher((3.86, 1.88, z(0.12)), (0, -1, 0))
    with on_hull(-0.35, 1, 1.36):
        cabinet(0, 0, 0.36, 0.40, 0.10, "grey", 0)
        riser(-0.08, 0.196, 0.05, 0.008)
        riser(0.06, 0.196, 0.05, 0.008)
    for x, a in ((5.65, 1.30), (0.25, 1.30)):
        with on_hull(x, -1, a):
            f.box("grey", (0, 0, 0.045), (0.26, 0.30, 0.095), 0.014, 4)
            f.lathe("dark", (0, -0.03, 0.092), (0, -0.03, 0.104), [(0.088, 0), (0.088, 0.6), (0.080, 1)], 40)
            for k in range(7):
                f.torus("steel", (0, -0.03, 0.1045), (0, 0, 1), 0.010 + 0.0108 * k, 0.0030, 34, 6)
            nameplate(0, 0.112, 0.13, 0.022, 0.092)
            for p in SIDES:
                for q in SIDES:
                    hexhead((p * 0.108, q * 0.125, 0.092), (0, 0, 1), 0.0055)
    for s in SIDES:
        for x in np.arange(AFT + 0.85, AHEAD, 0.60):
            if s > 0 and 2.2 < x < 3.8 or s < 0 and x > 0.4:
                continue
            for a in (1.72,):
                with on_hull(x, s, a):
                    f.box("grey", (0, 0, 0.012), (0.30, 0.22, 0.020), 0.006, 2)
                    for p in SIDES:
                        for q in SIDES:
                            hexhead((p * 0.130, q * 0.092, 0.021), (0, 0, 1), 0.0062)


def ladder(x, foot, head, half=0.17):
    for s in SIDES:
        f.tube("steel", [(x, s * half, foot), (x, s * half, head)], 0.017, 20)
        f.lathe("grey", (x, s * half, foot), (x, s * half, foot + 0.05), [(0.040, 0), (0.040, 0.16), (0.026, 0.26), (0.024, 0.9), (0.019, 1)], 24)
        for u in SIDES:
            hexhead((x + u * 0.028, s * half + 0.010 * s, foot + 0.007), UP, 0.0055)
    for h in np.arange(foot + 0.24, head - 0.05, 0.27):
        f.rod("steel", (x, -half, h), (x, half, h), 0.0125, 18)
        for s in SIDES:
            f.torus("steel", (x, s * (half - 0.0175), h), (0, 1, 0), 0.0130, 0.0032, 20, 6)


def ways_up():
    """both ladders, the lower hatch between the rooms and the bore of the bridge hatch"""
    c = V((HATCH.x, 0, 0))
    ladder(HATCH.x + 0.27, FLOOR, over(0) + 0.05)
    ladder(HATCH.x + 0.27, LOW + 0.02, HIGH - 0.03)
    ringed = lambda mat, h, profile: hoop(mat, c + UP * h, c + UP * (h + 1), profile, 56)
    ringed("bore", 0, [(HATCH_BORE + 0.003, LOW + 0.05), (HATCH_BORE + 0.003, over(0) - 0.035)])
    ringed("grey", LOW, [(HATCH_BORE, 0), (HATCH_BORE, 0.07), (HATCH_BORE + 0.02, 0.07), (HATCH_BORE + 0.09, 0.055), (HATCH_BORE + 0.10, 0)][::-1])
    ringed("grey", HIGH, [(HATCH_BORE + 0.13, 0), (HATCH_BORE + 0.12, -0.05), (HATCH_BORE + 0.03, -0.06), (HATCH_BORE, -0.06), (HATCH_BORE, 0)])
    ringed("bore", 0, [(HATCH_BORE + 0.004, BRIDGE + 0.080), (HATCH_BORE + 0.004, HIGH - 0.01)])


def closed_lid():
    """the underside of the bridge hatch, seen once it is shut"""
    c = V((HATCH.x, 0, BRIDGE + 0.09))
    f.lathe("innerlid", c, c - UP * 0.10, [(HATCH_BORE + 0.02, 0), (HATCH_BORE + 0.02, 0.1), (HATCH_BORE - 0.02, 0.2), (HATCH_BORE - 0.03, 0.75), (HATCH_BORE - 0.10, 1), (0.0002, 1)], 48)
    handled_wheel("innerlid", c - UP * 0.09, -UP, 0.13, 0.09, 4, "innerlid")
    for k in range(4):
        a = math.tau * k / 4 + 0.6
        way = V((math.cos(a), math.sin(a), 0))
        f.rod("innerlid", c - UP * 0.106 + way * 0.05, c - UP * 0.096 + way * 0.29, 0.011, 8)


def tower_wall(h, inset=0.12, n=34):
    """the inside of the tower at a height: from its forward end round the port side to its square after end"""
    rows = [(x - 0.10, max(y - inset, 0.0)) for x, y in tower(h) if x > STERNMOST + 0.14]
    nose = 3.98
    def half(x):
        best = float(np.interp(x, [p[0] for p in rows[::-1]], [p[1] for p in rows[::-1]]))
        return min(best, 0.92 * math.sqrt(max(1 - ((x - 3.0) / (nose - 3.0)) ** 2, 0)) if x > 3.0 else best)
    xs = [nose - (nose - STERNMOST) * (1 - math.cos(math.pi / 2 * k / n)) for k in range(n + 1)]
    return [(x, half(x)) for x in xs]


def tower_shell():
    heights = np.linspace(LOW, HIGH, 6)
    side = lambda h: [V((x, y, h)) for x, y in tower_wall(2.0)]
    ring = lambda h: side(h) + [V((p.x, -p.y, h)) for p in side(h)[::-1][:-1]]
    sheet("wall", [ring(h) for h in heights], (2.4, 0, 1.6), closed=True, flip=True)
    for h, way in ((LOW, 1), (HIGH, -1)):
        outline = ring(h)
        holes = [(HATCH.x, HATCH_BORE)] + ([(ATTACK.x, 0.20)] if way > 0 else [(ATTACK.x, 0.14)])
        strips(("plates" if way > 0 else "wall"), h, way, holes)
    for h in (LOW + 0.70, LOW + 1.40):
        inner = [V((x, y - 0.03 if y > 0.03 else 0, h)) for x, y in tower_wall(2.0)]
        for s in SIDES:
            f.tube("rib", [V((p.x - 0.02, s * max(p.y, 0.0), h)) for p in inner], 0.018, 8)
    f.lathe("steel", (ATTACK.x, 0, LOW), (ATTACK.x, 0, LOW + 0.03), [(0.27, 0), (0.27, 0.7), (0.25, 1), (0.20, 1), (0.20, 0), (0.20, -6)], 40)
    f.lathe("grey", (ATTACK.x, 0, HIGH), (ATTACK.x, 0, HIGH - 0.16), [(0.22, 0), (0.22, 0.2), (0.15, 0.35), (0.135, 0.9), (0.092, 1), (0.092, 0.6)], 40)
    for k in range(8):
        a = math.tau * k / 8
        p = V((ATTACK.x + 0.19 * math.cos(a), 0.19 * math.sin(a), HIGH - 0.03))
        f.lathe("steel", p, p - UP * 0.018, [(0.014, 0), (0.013, 1), (0.0002, 1)], 6)


def strips(mat, h, way, holes):
    """a flat floor or ceiling in the tower's shape with round openings"""
    half = lambda x: float(np.interp(x, [p[0] for p in wall[::-1]], [p[1] for p in wall[::-1]]))
    wall = tower_wall(2.0)
    xs = sorted({*np.linspace(STERNMOST, 3.98, 90), *(c + d * r for c, r in holes for d in (-1, 1))})
    def gap(x):
        for c, r in holes:
            if abs(x - c) < r:
                return math.sqrt(r * r - (x - c) ** 2)
        return 0.0
    for s in SIDES:
        rows = [[V((x, s * min(gap(x), half(x)), h)), V((x, s * half(x), h))] for x in xs]
        sheet(mat, rows, (2.4, 0, h - way))


def periscope(mat, at, eye, top):
    """the lower end of a periscope: its barrel, the eyepiece box, folding grips and polished tube"""
    head, grip, bright = mat + "head", mat + "grip", mat + "bright"
    c = V((at.x, 0, eye))
    f.lathe(bright, c + UP * 0.20, V((at.x, 0, top)), [(0.088, 0), (0.088, 1)], 72)
    f.lathe(head, c - UP * 0.46, c + UP * 0.24, [(0.05, 0), (0.095, 0.05), (0.115, 0.14), (0.125, 0.22), (0.125, 0.86), (0.112, 0.94), (0.100, 1), (0.086, 1)], 72)
    with f.wall(c - FORE * 0.09, V((0, -1, 0)), UP):
        f.box(head, (0, -0.02, 0.020), (0.19, 0.24, 0.10), 0.025, 4)
        f.lathe(head, (0, 0, 0.05), (0, 0, 0.115), [(0.088, 0), (0.088, 0.5), (0.080, 0.7), (0.080, 1), (0.070, 1), (0.070, 0.5)], 72)
        f.lathe(grip, (0, 0, 0.10), (0, 0, 0.150), [(0.080, 0), (0.086, 0.4), (0.088, 0.85), (0.080, 1), (0.071, 0.9), (0.069, 0)], 72)
        f.lathe(bright, (0.055, -0.115, 0.06), (0.055, -0.115, 0.095), [(0.016, 0), (0.018, 0.08), (0.018, 0.55), (0.014, 0.60), (0.014, 0.92), (0.011, 1)], 28)
        f.lathe(bright, (-0.055, -0.115, 0.06), (-0.055, -0.115, 0.095), [(0.016, 0), (0.018, 0.08), (0.018, 0.55), (0.014, 0.60), (0.014, 0.92), (0.011, 1)], 28)
    for s in SIDES:
        root = c + V((-0.02, s * 0.11, -0.22))
        f.lathe(head, root, root + V((0, s * 0.055, 0)), [(0.044, 0), (0.044, 0.5), (0.040, 0.72), (0.028, 0.94), (0.020, 1)], 40)
        out = root + V((-0.03, s * 0.40, -0.01))
        f.tube(bright, [root + V((0, s * 0.04, 0)), root + V((-0.02, s * 0.16, 0)), out], 0.013, 22)
        f.lathe(grip, root + V((-0.024, s * 0.22, -0.004)), out, [(0.0135, 0), (0.0190, 0.03), (0.0215, 0.08)] + [(0.0200 + 0.0014 * (k % 2), 0.12 + 0.0355 * k) for k in range(22)] + [(0.0225, 0.92), (0.0205, 0.97), (0.0140, 1)], 26)
    ring = c - UP * 0.36
    f.torus(bright, ring, UP, 0.121, 0.007, 60, 12)
    f.box(head, c + V((0.115, 0, -0.05)), (0.07, 0.10, 0.18), 0.012, 2)


def scopes():
    periscope("attack", ATTACK, LOW + 1.66, 3.7)
    periscope("sky", SKY, z(1.70), 3.7)
    for x, r in ((ATTACK.x, 0.185),):
        f.lathe("wall", (x, 0, FLOOR), (x, 0, over(0) + 0.02), [(r + 0.05, 0), (r + 0.05, 0.015), (r, 0.03), (r, 0.95), (r + 0.05, 0.965), (r + 0.05, 1)], 64)
        bolt_ring((x, 0, FLOOR + 0.042), UP, r + 0.030, 16, 0.0085)
        for h in (0.9, 1.8):
            f.lathe("rib", (x, 0, z(h)), (x, 0, z(h + 0.05)), [(r, 0), (r + 0.020, 0.06), (r + 0.024, 0.2), (r + 0.024, 0.8), (r + 0.020, 0.94), (r, 1)], 64)
    f.lathe("grey", (SKY.x, 0, over(0) + 0.01), (SKY.x, 0, over(0) - 0.25), [(COLLAR - 0.01, 0), (COLLAR - 0.01, 0.38), (COLLAR, 0.40), (COLLAR, 0.50), (COLLAR - 0.006, 0.52), (0.165, 0.525), (0.150, 0.56), (0.140, 0.92), (0.128, 0.97), (0.092, 1), (0.092, 0.6)], 56)
    for a in np.linspace(0.2, math.tau + 0.2, 10, endpoint=False):
        p = V((SKY.x + 0.208 * math.cos(a), 0.208 * math.sin(a), over(0) - 0.124))
        f.lathe("steel", p, p - UP * 0.016, [(0.017, 0), (0.017, 0.4), (0.012, 0.45), (0.012, 0.9), (0.009, 1)], 6)
    for s in SIDES:
        f.tube("steel", [(SKY.x, s * 0.17, over(0) - 0.05), (SKY.x, s * 0.17, z(0.03))], 0.008, 8)


def saddle():
    """the attack periscope's sprung bicycle seat on its arm"""
    c = V((ATTACK.x - 0.56, 0, LOW + 0.92))
    f.tube("grey", f.curve([V((ATTACK.x - 0.24, 0, LOW + 0.035)), V((ATTACK.x - 0.42, 0, LOW + 0.045)), V((ATTACK.x - 0.51, 0, LOW + 0.14)), V((c.x, 0, LOW + 0.34)), V((c.x, 0, LOW + 0.60))], 9), 0.024, 24)
    f.lathe("grey", V((c.x, 0, LOW + 0.56)), V((c.x, 0, LOW + 0.68)), [(0.026, 0), (0.033, 0.06), (0.033, 0.94), (0.026, 1)], 28)
    f.rod("steel", V((c.x, 0, LOW + 0.60)), c - UP * 0.055, 0.017, 20)
    f.rod("steel", V((c.x, 0.03, LOW + 0.63)), V((c.x, 0.085, LOW + 0.63)), 0.007, 12)
    f.lathe("dark", V((c.x, 0.080, LOW + 0.63)), V((c.x, 0.112, LOW + 0.63)), [(0.010, 0), (0.020, 0.3), (0.020, 0.8), (0.012, 1)], 18)
    f.box("grey", (ATTACK.x - 0.25, 0, LOW + 0.018), (0.12, 0.12, 0.03), 0.008, 2)
    for u in SIDES:
        for v in SIDES:
            hexhead((ATTACK.x - 0.25 + u * 0.045, v * 0.045, LOW + 0.032), UP, 0.0065)
    def on_seat(a, out):
        """a point on the leather, `a` round from the nose and a share `out` of the way to its edge"""
        x = 0.162 * math.cos(a)
        t = 0.5 - 0.5 * math.cos(a)
        w = (0.030 + 0.108 * ease(t, 0.30, 0.86)) * abs(math.sin(a)) ** (0.75 - 0.15 * t)
        dish = 0.014 * (1 - out) ** 2 + 0.010 * math.cos(math.pi * clamp(out * math.cos(a), -1, 1)) * out
        return c + V((x * out, math.copysign(w, math.sin(a)) * out, 0.030 + 0.022 * ease(t, 0.55, 1.0) * out - dish - 0.044 * out ** 7))
    turns = np.linspace(0, math.tau, 72, endpoint=False)
    shares = (0.0, 0.2, 0.4, 0.58, 0.72, 0.82, 0.90, 0.95, 0.98, 1.0)
    rows = [[on_seat(a, max(q, 0.004)) for a in turns] for q in shares]
    sheet("leather", rows, c - UP * 0.4, closed=True)
    sheet("leather", [[p - UP * 0.010 for p in row] for row in rows], c + UP * 0.4, closed=True)
    f.tube("leather", [p - UP * 0.004 for p in rows[-1]], 0.0062, 10, closed=True)
    for a in np.linspace(math.pi - 0.95, math.pi + 0.95, 9):
        p = on_seat(a, 0.90)
        f.lathe("brass", p - UP * 0.003, p + UP * 0.0028, [(0.0062, 0), (0.0060, 0.45), (0.0042, 0.85), (0.0015, 1)], 14)
    f.lathe("steel", c - UP * 0.075, c - UP * 0.035, [(0.022, 0), (0.026, 0.1), (0.026, 0.9), (0.022, 1)], 24)
    for v in SIDES:
        f.tube("steel", f.curve([c + V((0.125, v * 0.008, -0.016)), c + V((0.06, v * 0.022, -0.050)), c + V((-0.02, v * 0.028, -0.052)), c + V((-0.105, v * 0.072, -0.072))], 8), 0.0050, 12)
        spring = c + V((-0.105, v * 0.072, 0))
        f.tube("steel", [spring + V((0.017 * math.cos(q), 0.017 * math.sin(q), -0.072 + 0.078 * q / (math.tau * 5))) for q in np.linspace(0, math.tau * 5, 80)], 0.0034, 8)


def tower_fittings():
    """the conning tower's frames, conduit, boxes and orders"""
    line = tower_wall(2.0)
    wide = lambda x: float(np.interp(x, [p[0] for p in line[::-1]], [p[1] for p in line[::-1]]))
    def at(x, s, h, gap=0.0):
        slope = (wide(x + 0.03) - wide(x - 0.03)) / 0.06
        inward = V((s * s * slope, -s, 0)).normalized()
        p = V((x, s * wide(x), h)) + inward * gap
        return f.wall(p, UP.cross(inward), UP)
    for s in SIDES:
        for x in (1.02, 1.62, 2.32, 2.92, 3.36):
            with at(x, s, (LOW + HIGH) / 2):
                f.box("rib", (0, 0, 0.022), (0.012, HIGH - LOW + 0.01, 0.060), 0.003, 1)
                f.box("rib", (0, 0, 0.052), (0.056, HIGH - LOW + 0.01, 0.011), 0.003, 1)
            for h in np.arange(LOW + 0.10, HIGH - 0.05, 0.16):
                for u in SIDES:
                    with at(x + u * 0.045, s, h):
                        f.lathe("wall", (0, 0, -0.004), (0, 0, 0.0065), [(0.0100, 0), (0.0100, 0.45), (0.0075, 0.85), (0.0030, 1)], 10)
    with at(2.62, 1, LOW + 1.34):
        cabinet(0, 0, 0.26, 0.34, 0.09)
        gland((0.0, 0.172, 0.045), (0, 1, 0), 0.0085)
        f.tube("cable", f.curve([(0, 0.19, 0.045), (0, 0.30, 0.040), (0.0, 0.50, 0.022), (0.0, 0.75, 0.022)], 5), 0.0085, 10)
        gland((-0.06, -0.172, 0.045), (0, -1, 0), 0.0085)
        f.tube("cable", f.curve([(-0.06, -0.19, 0.045), (-0.06, -0.32, 0.030), (-0.06, -0.60, 0.014), (-0.06, -1.36, 0.014)], 5), 0.0085, 10)
    with at(2.62, -1, LOW + 1.63, 0.004):
        f.box("wood", (0, 0, 0.0), (0.24, 0.32, 0.018), 0.004, 2)
        for k in range(3):
            f.box("paper", (0.003 * k - 0.004, -0.008 - 0.002 * k, 0.010 + 0.0012 * k), (0.20, 0.265, 0.0010), 0.0003, 1)
        for k in range(11):
            f.box("dark", (-0.012 * (k % 3), 0.092 - 0.018 * k, 0.0133), (0.15 - 0.022 * (k % 3), 0.0030, 0.0003), 0.0001, 1)
        f.box("steel", (0, 0.140, 0.018), (0.09, 0.028, 0.012), 0.004, 2)
    with at(2.62, -1, LOW + 0.94):
        f.box("dark", (0, 0, 0.030), (0.17, 0.24, 0.065), 0.014, 4)
        f.lathe("bone", (0, 0.035, 0.060), (0, 0.035, 0.066), [(0.050, 0), (0.046, 1)], 36)
        swelling("dark", [V((0, 0.035, 0.066)), V((0.020, 0.055, 0.082)), V((0.034, 0.069, 0.090))], [0.015, 0.010, 0.012], 16)
        nameplate(0, -0.070, 0.11, 0.030, 0.062)
        for u in (-0.04, 0.04):
            gland((u, -0.120, 0.030), (0, -1, 0), 0.0075)
            f.tube("cable", f.curve([(u, -0.138, 0.030), (u, -0.24, 0.022), (u, -0.50, 0.012), (u, -0.95, 0.012)], 5), 0.0075, 10)


def reckoner():
    """the torpedo calculator on the tower's starboard side, the helmsman's instruments forward and odds and ends"""
    y = -0.90
    with f.wall((2.02, y + 0.10, LOW + 1.18), STAR_WALL, UP):
        f.box("grey", (0, 0, -0.03), (0.62, 0.72, 0.20), 0.03, 4)
        for u in (-0.20, -0.06, 0.08, 0.22):
            gland((u, 0.356, -0.03), (0, 1, 0), 0.0095)
            f.tube("cable", f.curve([(u, 0.375, -0.03), (u, 0.47, -0.03), (u + 0.01, 0.62, -0.055), (u + 0.01, 0.92, -0.060)], 5), 0.0095, 10)
        for u in (-0.15, 0.12):
            nameplate(u, 0.092, 0.08, 0.014, 0.070)
        for u in SIDES:
            for v in SIDES:
                hexhead((u * 0.288, v * 0.338, 0.069), (0, 0, 1), 0.0065)
        f.surround("steel", (0, 0, 0.070), 0.54, 0.64, 0.02, [(0, -0.004), (0, 0.004), (0.010, 0.004), (0.010, -0.004)], 4)
        for u, v, r, hand in ((-0.15, 0.20, 0.085, 0.3), (0.12, 0.20, 0.085, 0.62), (-0.15, 0.0, 0.070, 0.5), (0.12, 0.0, 0.070, 0.15)):
            gauge(u, v, r, hand, 0.07, "dark", 0.8)
        for k in range(4):
            f.lathe("dark", (-0.19 + 0.125 * k, -0.16, 0.07), (-0.19 + 0.125 * k, -0.16, 0.115), [(0.034, 0), (0.034, 0.26), (0.027, 0.32), (0.0262, 0.45), (0.0245, 0.94), (0.021, 1)], 34)
        for k, mat in enumerate(("litRed", "litGreen", "bone", "bone", "bone")):
            f.lathe(mat, (-0.20 + 0.10 * k, -0.27, 0.07), (-0.20 + 0.10 * k, -0.27, 0.084), [(0.014, 0), (0.012, 0.7), (0.0002, 1)], 14)
    with f.wall((3.62, 0, LOW + 1.42), FORE_WALL, UP):
        panel(0, 0, 0.72, 0.46, -0.11, -0.010)
        dial("heading", -0.17, 0.03, 0.135, -0.01)
        dial("depth", 0.17, 0.08, 0.090, -0.01)
        dial("rudder", 0.12, -0.13, 0.062, -0.01)
        for u in (-0.26, -0.06):
            f.lathe("red" if u < -0.1 else "green", (u, -0.17, -0.01), (u, -0.17, 0.028), [(0.026, 0), (0.026, 0.6), (0.020, 1), (0.0002, 1)], 18)
    with f.wall((1.42, 0.68, LOW + 1.30), V((1, 0.16, 0)), UP):
        f.box("dark", (0, 0, 0.0), (0.34, 0.46, 0.12), 0.02, 4)
        gauge(-0.08, 0.13, 0.055, 0.6, 0.06)
        gauge(0.08, 0.13, 0.055, 0.35, 0.06)
        for k in range(6):
            f.lathe("steel", (-0.10 + 0.10 * (k % 3), -0.01 - 0.10 * (k // 3), 0.06), (-0.10 + 0.10 * (k % 3), -0.01 - 0.10 * (k // 3), 0.074), [(0.018, 0), (0.016, 1), (0.0002, 1)], 14)
            f.rod("steel", (-0.10 + 0.10 * (k % 3), -0.01 - 0.10 * (k // 3), 0.07), (-0.10 + 0.10 * (k % 3), 0.012 - 0.10 * (k // 3), 0.10), 0.0045, 8)
        for u in (-0.09, 0.0, 0.09):
            f.lathe("dark", (u, 0.22, 0.0), (u, 0.28, 0.0), [(0.018, 0), (0.018, 0.6), (0.012, 1)], 14)
            f.tube("cable", [(u, 0.27, 0.0), (u, 1.45, 0.0)], 0.009, 6)
    for k in range(5):
        y0 = -0.36 - 0.030 * k
        f.tube("cable", [V((x, y0, HIGH - 0.03)) for x in (STERNMOST - 0.02, 1.9, 2.7, 3.3)] + [V((3.52, y0 * 0.8, HIGH - 0.07)), V((3.56, y0 * 0.62, LOW + 1.62))], 0.010, 6)
    for x in np.arange(1.1, 3.4, 0.42):
        f.box("steel", (x, -0.42, HIGH - 0.0405), (0.022, 0.19, 0.006), 0.002, 1)
    run([(STERNMOST - 0.02, 0.44, HIGH - 0.09), (2.6, 0.50, HIGH - 0.09), (3.3, 0.40, HIGH - 0.09), (3.34, 0.40, HIGH + 0.03)], 0.028, "copper", "union", ends=False)
    extinguisher((3.14, -0.70, LOW + 0.02), (0, 1, 0), 0.42)
    for k, (y0, r) in enumerate(((0.80, 0.030), (0.72, 0.022), (0.655, 0.018))):
        x = 2.05 + 0.10 * k
        run([(x, y0, LOW - 0.05), (x, y0, HIGH - 0.25 - 0.07 * k), (x - 0.75, y0 - 0.06, HIGH - 0.25 - 0.07 * k), (x - 0.75, y0 - 0.06, HIGH + 0.02)], r, "pipe", "flange" if r > 0.025 else "union", ends=False)
    valve((2.05, 0.80, LOW + 1.05), UP, (0, -1, 0), 0.030, 0.070, "red", "pipe")
    valve((2.15, 0.72, LOW + 1.32), UP, (0, -1, 0), 0.022, 0.055, "blue")
    bulkhead_lamp((3.05, 0.76, HIGH - 0.36), (-0.1, -1, -0.15))
    bulkhead_lamp((1.35, -0.70, HIGH - 0.30), (0.1, 1, -0.2))
    mouth = V((3.20, 0.48, LOW + 1.55))
    f.tube("brass", f.curve([V((3.30, 0.58, HIGH + 0.02)), V((3.30, 0.58, LOW + 1.90)), V((3.29, 0.57, LOW + 1.70)), mouth], 8), 0.021, 26)
    way = V((-0.62, -0.62, -0.45)).normalized()
    f.lathe("brass", mouth - way * 0.012, mouth + way * 0.085, [(0.0215, 0), (0.0255, 0.03), (0.0255, 0.14), (0.0220, 0.18), (0.0265, 0.45), (0.0370, 0.72), (0.0520, 0.96), (0.0545, 0.98), (0.0540, 1), (0.0490, 0.97), (0.0340, 0.70), (0.0180, 0.40)], 40)
    union((3.30, 0.58, LOW + 1.92), UP, 0.021)


def hydroplanes():
    """the planesmen's bench on the starboard side: two wheels, the great depth gauge and the fine one"""
    y, x = -1.72, 4.55
    with ON_STARBOARD(x, y, 0):
        panel(0, 1.18, 1.62, 1.10, -0.12, 0.0)
        for u, v, w in ((0.0, 1.085, 0.20), (-0.46, 1.195, 0.14), (0.45, 1.280, 0.12)):
            nameplate(u, v, w, 0.024, 0.0)
        for k in range(5):
            u = -0.62 + 0.31 * k
            riser(u, 1.728, -0.06, 0.010)
        dial("depth", 0.0, 1.36, 0.215, 0.0, rim=0.026)
        dial("shallow", -0.46, 1.38, 0.150, 0.0)
        dial("trim", 0.45, 1.44, 0.125, 0.0)
        gauge(0.36, 1.18, 0.052, 0.45, 0.0)
        gauge(0.50, 1.18, 0.052, 0.72, 0.0)
        gauge(0.64, 1.18, 0.052, 0.2, 0.0)
        f.box("brass", (0.72, 1.44, 0.012), (0.075, 0.46, 0.024), 0.008, 2)
        f.box("water", (0.72, 1.38, 0.026), (0.022, 0.30, 0.008), 0.003, 1)
        f.box("bone", (0.72, 1.555, 0.026), (0.022, 0.05, 0.007), 0.003, 1)
        for k in range(12):
            f.box("dark", (0.745, 1.26 + 0.03 * k, 0.0245), (0.012, 0.003, 0.002), 0.0005, 1)
        for u in (-0.42, 0.42):
            f.box("grey", (u, 0.42, 0.0), (0.44, 0.84, 0.30), 0.03, 4)
            f.box("grey", (u, 0.24, 0.148), (0.36, 0.34, 0.014), 0.006, 4)
            f.box("grey", (u, 0.035, 0.02), (0.48, 0.07, 0.32), 0.010, 2)
            nameplate(u, 0.75, 0.16, 0.030, 0.150)
            for k in range(6):
                f.lathe("grey", (u - 0.10, 0.15 + 0.030 * k, 0.153), (u + 0.10, 0.15 + 0.030 * k, 0.153), [(0.001, 0), (0.008, 0.03), (0.008, 0.97), (0.001, 1)], 10)
                f.box("dark", (u, 0.140 + 0.030 * k, 0.1555), (0.19, 0.0036, 0.0012), 0.0004, 1)
            for p in SIDES:
                for q in SIDES:
                    hexhead((u + p * 0.160, 0.24 + q * 0.150, 0.155), (0, 0, 1), 0.0062)
            f.box("dark", (u, 0.86, 0.06), (0.38, 0.05, 0.20), 0.012, 2)
            gauge(u, 0.985, 0.075, 0.5, 0.0, "dark")
            for d, mat in ((-0.09, "red"), (0.09, "green")):
                f.lathe("steel", (u + d, 0.884, 0.085), (u + d, 0.905, 0.085), [(0.050, 0), (0.050, 0.6), (0.042, 1), (0.0002, 1)], 24)
                f.lathe(mat, (u + d, 0.900, 0.085), (u + d, 0.932, 0.085), [(0.036, 0), (0.036, 0.6), (0.028, 1), (0.0002, 1)], 24)
        for u in (-0.42, 0.42):
            c = V((x - u, y + 0.15, z(0.52)))
            handled_wheel("steel", c, (0, 1, 0), 0.22, 0.10, 5, "grey")
    for u in (-0.42, 0.42):
        foot = V((x - u, y + 0.80, FLOOR))
        f.lathe("grey", foot, foot + UP * 0.47, [(0.142, 0), (0.142, 0.022), (0.136, 0.032), (0.070, 0.055), (0.040, 0.095), (0.036, 0.14), (0.036, 0.52), (0.044, 0.53), (0.044, 0.60), (0.028, 0.61), (0.028, 0.90), (0.060, 0.95), (0.115, 0.985), (0.115, 1)], 40)
        bolt_ring(foot + UP * 0.013, UP, 0.115, 6, 0.0085)
        f.rod("steel", foot + UP * 0.262 + V((0.03, 0, 0)), foot + UP * 0.262 + V((0.085, 0, 0)), 0.0060, 10)
        f.lathe("dark", foot + UP * 0.262 + V((0.080, 0, 0)), foot + UP * 0.262 + V((0.105, 0, 0)), [(0.008, 0), (0.014, 0.4), (0.010, 1)], 14)
        f.lathe("wood", foot + UP * 0.470, foot + UP * 0.486, [(0.160, 0), (0.166, 0.3), (0.166, 1)], 44)
        f.lathe("leather", foot + UP * 0.486, foot + UP * 0.548, [(0.166, 0), (0.176, 0.22), (0.177, 0.48), (0.168, 0.76), (0.144, 0.93), (0.080, 0.98), (0.020, 0.90), (0.0002, 0.88)], 44)
        f.torus("leather", foot + UP * 0.497, UP, 0.171, 0.0045, 52, 8)
        f.lathe("brass", foot + UP * 0.538, foot + UP * 0.545, [(0.012, 0), (0.010, 0.7), (0.0002, 1)], 14)


def steering():
    """the helmsman's place against the forward bulkhead, right of the door"""
    with f.wall((AHEAD - 0.32, -1.02, FLOOR), FORE_WALL, UP):
        panel(0, 1.30, 0.66, 0.74, -0.11, 0.01)
        for u in (-0.20, -0.07, 0.07, 0.20):
            gland((u, 1.670, -0.05), (0, 1, 0), 0.010)
            through_bulkhead("fore", "cable", [(u, 1.690, -0.05), (u, 1.790, -0.05), (u + 0.02, 1.930, -0.10), (u + 0.02, 2.070, -0.44)], 0.010, 7)
        f.box("grey", (0, 0.45, -0.06), (0.50, 0.90, 0.16), 0.02, 2)
        dial("heading", 0.0, 1.45, 0.150, 0.01)
        dial("rudder", -0.19, 1.13, 0.085, 0.01)
        dial("telegraph", 0.16, 1.13, 0.100, 0.01)
        f.box("dark", (0, 0.90, 0.06), (0.40, 0.05, 0.16), 0.012, 2)
        for u in (-0.09, 0.09):
            f.lathe("steel", (u, 0.92, 0.075), (u, 0.945, 0.075), [(0.048, 0), (0.048, 0.6), (0.036, 1), (0.0002, 1)], 22)
    with f.wall((AHEAD - 0.32, 1.02, FLOOR), FORE_WALL, UP):
        panel(0, 1.28, 0.62, 0.70, -0.11, 0.01)
        for u in (-0.20, -0.07, 0.07, 0.20):
            gland((u, 1.630, -0.05), (0, 1, 0), 0.010)
            through_bulkhead("fore", "cable", [(u, 1.650, -0.05), (u, 1.750, -0.05), (u + 0.02, 1.890, -0.10), (u + 0.02, 2.030, -0.44)], 0.010, 7)
        dial("speed", -0.14, 1.42, 0.115, 0.01)
        dial("clock", 0.15, 1.42, 0.105, 0.01)
        for k in range(3):
            gauge(-0.19 + 0.19 * k, 1.13, 0.068, (0.35, 0.8, 0.55)[k], 0.01)
        f.box("dark", (0, 0.72, -0.02), (0.46, 0.30, 0.16), 0.018, 4)
        for u in (-0.13, 0.13):
            nameplate(u, 0.588, 0.12, 0.020, 0.06)
        for u in (-0.15, 0.0, 0.15):
            gland((u, 0.570, -0.02), (0, -1, 0), 0.010)
            f.tube("cable", f.curve([(u, 0.55, -0.02), (u, 0.42, -0.02), (u * 0.9, 0.22, -0.06), (u * 0.9, -0.02, -0.08)], 6), 0.010, 10)
        for k in range(8):
            f.lathe("steel", (-0.17 + 0.113 * (k % 4), 0.78 - 0.11 * (k // 4), 0.06), (-0.17 + 0.113 * (k % 4), 0.78 - 0.11 * (k // 4), 0.075), [(0.016, 0), (0.014, 1), (0.0002, 1)], 14)
            f.rod("steel", (-0.17 + 0.113 * (k % 4), 0.78 - 0.11 * (k // 4), 0.07), (-0.17 + 0.113 * (k % 4), 0.795 - 0.11 * (k // 4), 0.10), 0.004, 8)
    mouth = V((AHEAD - 0.56, 0.60, z(1.43)))
    f.tube("brass", f.curve([V((AHEAD - 0.27, 0.60, over(0.6) + 0.02)), V((AHEAD - 0.27, 0.60, z(1.95))), V((AHEAD - 0.27, 0.60, z(1.70))), V((AHEAD - 0.31, 0.60, z(1.56))), V((AHEAD - 0.42, 0.60, z(1.475))), mouth], 8), 0.021, 26)
    way = V((-0.93, 0, -0.32)).normalized()
    f.lathe("brass", mouth - way * 0.012, mouth + way * 0.085, [(0.0215, 0), (0.0255, 0.03), (0.0255, 0.14), (0.0220, 0.18), (0.0265, 0.45), (0.0370, 0.72), (0.0520, 0.96), (0.0545, 0.98), (0.0540, 1), (0.0490, 0.97), (0.0340, 0.70), (0.0180, 0.40)], 40)
    for h in (1.66, 2.0):
        union((AHEAD - 0.27, 0.60, z(h)), UP, 0.021)
        clip((AHEAD - 0.27, 0.60, z(h + 0.10)), UP, FORE, 0.021, "brass")
        wall = AHEAD + 0.26 * (1 - (0.60 ** 2 + (z(h + 0.10) - AXIS) ** 2) / BORE ** 2)
        f.rod("brass", (AHEAD - 0.25, 0.60, z(h + 0.10)), (wall + 0.01, 0.60, z(h + 0.10)), 0.009, 14)
        with on_bulkhead("fore", 0.60, z(h + 0.10)):
            f.lathe("brass", (0, 0, -0.008), (0, 0, 0.020), [(0.034, 0), (0.034, 0.45), (0.031, 0.55), (0.0135, 0.62), (0.0125, 0.95), (0.0095, 1)], 30)
            bolt_ring((0, 0, 0.0055), (0, 0, 1), 0.0235, 3, 0.0046, "steel")
    chain = f.curve([mouth + way * 0.02 + V((0, 0.025, 0)), mouth + V((-0.03, 0.045, -0.07)), mouth + V((-0.05, 0.030, -0.13))], 8)
    f.tube("brass", chain, 0.0016, 6)
    f.lathe("brass", chain[-1] + UP * 0.004, chain[-1] - UP * 0.045, [(0.004, 0), (0.0115, 0.15), (0.0115, 0.55), (0.019, 0.62), (0.019, 0.95), (0.016, 1)], 24)


def blowing():
    """the air manifold and flooding valves aft of the planesmen"""
    y, x0, x1 = -1.62, 0.55, 3.10
    away = V((0, 1, 0))
    for row, (h, count, r, bore, mats) in enumerate(((1.36, 7, 0.064, 0.034, ("red", "red", "blue", "red", "red", "blue", "yellow")), (1.04, 7, 0.074, 0.038, ("blue", "blue", "green", "blue", "blue", "green", "red")), (0.64, 5, 0.110, 0.050, ("steel", "red", "steel", "steel", "red")))):
        mat = "copper" if row == 0 else "pipe"
        f.tube(mat, [(x0 - 0.16, y, z(h)), (x1 + 0.16, y, z(h))], bore, 32)
        for end, way in ((x0 - 0.16, -1), (x1 + 0.16, 1)):
            f.lathe(mat, (end, y, z(h)), (end + way * 0.028, y, z(h)), [(bore, 0), (bore * 1.6, 0.05), (bore * 1.6, 0.55), (bore * 1.1, 0.70), (0.0002, 1)], 32)
            bolt_ring((end + way * 0.015, y, z(h)), (way, 0, 0), born(bore), 6, 0.0060)
        for k in range(count):
            x = lerp(x0 + 0.08, x1 - 0.08, k / (count - 1))
            valve((x, y, z(h)), (1, 0, 0), away, bore, r, mats[k], "brass" if row < 2 else "grey", turn=0.37 * k + row, joined=row == 2)
            if row < 2:
                top = V((x, y, z(h) + bore * 1.4))
                run([top, top + UP * 0.105, top + V((0, -0.56, 0.105))], 0.0125, "copper", "union", ends=False)
                nut(top, UP, 0.021, "brass")
                f.lathe("brass", top - UP * 0.02, top + UP * 0.026, [(0.024, 0), (0.024, 0.5), (0.016, 0.6), (0.016, 1)], 18)
        for x in (0.42, 1.27, 2.07, 3.23):
            with f.wall((x, y - bore - 0.035, z(h)), (-1, 0, 0), UP):
                f.box("grey", (0, 0, -0.12), (0.052, 0.090, 0.30), 0.008, 2)
            clip((x, y, z(h)), (1, 0, 0), (0, -1, 0), bore)
    with ON_STARBOARD(1.82, y - 0.05, 0):
        panel(0, 1.66, 1.96, 0.20, -0.045, 0.006)
        for k in range(9):
            u = -0.84 + 0.21 * k
            gauge(u, 1.672, 0.062, (0.82, 0.8, 0.79, 0.4, 0.83, 0.62, 0.81, 0.3, 0.78)[k], 0.007, "brass", 0.88)
            nameplate(u, 1.580, 0.075, 0.014, 0.006)
            f.tube("copper", f.curve([(u, 1.755, -0.020), (u, 1.80, -0.020), (u + 0.02, 1.86, -0.04), (u + 0.02, 1.93, -0.12)], 6), 0.0052, 9)
    for x in (0.7, 1.35, 2.0, 2.65):
        run([(x, y, z(0.60)), (x, y, z(0.11)), (x, y - 0.40, z(0.11))], 0.044, "pipe", ends=False)


def born(bore):
    return bore * 1.38


def vents():
    """the row of flooding levers under the deckhead, each in its notched quadrant"""
    for s, y in ((-1, -0.92), (1, 0.92)):
        x0 = 0.35
        top = over(y) - 0.12
        f.rod("steel", (x0 - 0.15, y, top), (x0 + 1.15, y, top), 0.016, 20)
        for k in range(5):
            x = x0 + 0.25 * k
            pivot = V((x, y, top))
            f.lathe("grey", (x - 0.034, y, top), (x + 0.034, y, top), [(0.030, 0), (0.038, 0.06), (0.040, 0.2), (0.040, 0.8), (0.038, 0.94), (0.030, 1)], 30)
            hexhead(pivot + V((0, 0, 0.038)), UP, 0.0070)
            tip = V((x, y - s * 0.10, top - 0.27))
            way = (tip - pivot).normalized()
            swelling("steel", [pivot, pivot.lerp(tip, 0.3), pivot.lerp(tip, 0.7), tip], [0.0150, 0.0110, 0.0088, 0.0088], 14)
            f.lathe("steel", tip - way * 0.006, tip + way * 0.004, [(0.014, 0), (0.016, 0.3), (0.016, 0.8), (0.013, 1)], 20)
            f.lathe("red" if k % 2 else "bone", tip + way * 0.004, tip + way * 0.118, [(0.0115, 0), (0.0150, 0.06), (0.0178, 0.24), (0.0168, 0.52), (0.0186, 0.80), (0.0165, 0.93), (0.0090, 0.99), (0.0002, 1)], 22)
            arc = [(0.150 * math.cos(t), 0.150 * math.sin(t)) for t in np.linspace(-2.45, -0.95, 18)] + [(0.112 * math.cos(t), 0.112 * math.sin(t)) for t in np.linspace(-0.95, -2.45, 18)]
            with f.wall(pivot + V((0.052, 0, 0)), V((0, 1, 0)), UP):
                f.prism("brass", arc, 0, 0.005, 0.001, 1)
                for t in (-2.40, -1.0):
                    f.rod("grey", (0.030 * math.cos(t), 0.030 * math.sin(t), 0.002), (0.128 * math.cos(t), 0.128 * math.sin(t), 0.002), 0.0055, 10)
                f.lathe("grey", (0, 0, -0.006), (0, 0, 0.008), [(0.030, 0), (0.030, 1)], 24)
        for x in (x0 - 0.12, x0 + 0.62, x0 + 1.12):
            f.rod("grey", (x, y, top), (x, y * 1.02, top + 0.14), 0.013, 14)
            f.lathe("grey", (x - 0.018, y, top), (x + 0.018, y, top), [(0.027, 0), (0.029, 0.15), (0.029, 0.85), (0.027, 1)], 24)


def chart_table():
    """the navigator's corner to port: a chart under its lamp, drawers and a row of books"""
    x, y = 3.00, 1.52
    f.box("wood", (x, y, z(0.99)), (1.36, 0.88, 0.045), 0.010, 2)
    f.box("wood", (x, y - 0.42, z(1.015)), (1.36, 0.024, 0.03), 0.006, 1)
    f.quad("chart", (x, y - 0.02, z(1.0135)), 1.10, 0.74)
    for k in range(3):
        f.box("wood", (x, y - 0.405, z(0.85 - 0.17 * k)), (1.26, 0.025, 0.15), 0.006, 1)
        for u in (-0.32, 0.32):
            f.tube("brass", [(x + u - 0.05, y - 0.418, z(0.85 - 0.17 * k)), (x + u - 0.045, y - 0.445, z(0.85 - 0.17 * k)), (x + u + 0.045, y - 0.445, z(0.85 - 0.17 * k)), (x + u + 0.05, y - 0.418, z(0.85 - 0.17 * k))], 0.006, 8)
    f.box("wood", (x, y + 0.02, z(0.48)), (1.32, 0.82, 0.98), 0.010, 1)
    with f.turned((x + 0.30, y + 0.06, z(1.0145)), "Z", 24):
        for v in (0.0, 0.083):
            f.box("gilt", (0.02 if v else 0.0, v, 0.0025), (0.46, 0.036, 0.0050), 0.0016, 2)
            for k in range(23):
                f.box("dark", (-0.21 + 0.0195 * k + (0.02 if v else 0), v - 0.0125, 0.0051), (0.0011, 0.009 if k % 5 else 0.014, 0.0003), 0.0001, 1)
        for u in (-0.13, 0.16):
            f.box("gilt", (u + 0.020, 0.0415, 0.0062), (0.014, 0.112, 0.0030), 0.0012, 1)
            for v, d in ((0.0, 0.0), (0.083, 0.0)):
                f.lathe("steel", (u + 0.020, v, 0.0068), (u + 0.020, v, 0.0100), [(0.0062, 0), (0.0052, 0.7), (0.0002, 1)], 14)
    lead, point = V((x - 0.30, y - 0.16, z(1.0185))), V((x - 0.14, y - 0.21, z(1.0185)))
    way = (point - lead).normalized()
    f.lathe("yellow", lead, point - way * 0.016, [(0.0036, 0), (0.0040, 0.01), (0.0040, 1)], 6)
    f.lathe("bone", point - way * 0.016, point - way * 0.0035, [(0.0040, 0), (0.0013, 1)], 10)
    f.lathe("dark", point - way * 0.0035, point, [(0.0013, 0), (0.0002, 1)], 8)
    f.lathe("steel", lead - way * 0.006, lead + way * 0.003, [(0.0042, 0), (0.0042, 1)], 12)
    crown = V((x + 0.045, y - 0.075, z(1.030)))
    for foot_ in (V((x - 0.02, y - 0.20, z(1.0145))), V((x + 0.10, y - 0.21, z(1.0145)))):
        f.lathe("gilt", crown, crown.lerp(foot_, 0.62), [(0.0050, 0), (0.0042, 0.4), (0.0036, 1)], 12)
        f.lathe("steel", crown.lerp(foot_, 0.60), foot_, [(0.0030, 0), (0.0022, 0.6), (0.0004, 1)], 10)
    f.lathe("gilt", crown - UP * 0.006, crown + UP * 0.007, [(0.0100, 0), (0.0108, 0.2), (0.0108, 0.8), (0.0092, 1)], 24)
    f.lathe("gilt", crown + UP * 0.006, crown + UP * 0.026, [(0.0035, 0), (0.0028, 0.3), (0.0044, 0.7), (0.0030, 1)], 14)
    with f.turned((x - 0.47, y + 0.19, z(1.0145)), "Z", -9):
        f.box("bookblue", (0, 0, 0.0105), (0.155, 0.215, 0.0210), 0.0028, 2)
        f.box("paper", (0.003, 0, 0.0105), (0.153, 0.209, 0.0150), 0.0012, 1)
        f.box("paper", (0, 0.03, 0.0214), (0.080, 0.040, 0.0006), 0.0002, 1)
    f.box("rubber", (x - 0.20, y + 0.10, z(1.0205)), (0.040, 0.020, 0.012), 0.004, 2)
    shelf = z(1.44)
    f.box("wood", (x - 0.12, 1.605, shelf), (1.0, 0.20, 0.020), 0.005, 2)
    for u in (-0.50, 0.26):
        with f.wall((x + u, 1.605, shelf - 0.010), (0, 1, 0), UP):
            f.prism("wood", [(-0.085, 0), (0.095, 0), (0.095, -0.13), (0.070, -0.125), (0.020, -0.060), (-0.075, -0.020)], -0.009, 0.009, 0.003, 2)
    f.tube("brass", f.curve([(x - 0.60, 1.530, shelf + 0.07), (x - 0.60, 1.530, shelf + 0.07), (x - 0.585, 1.515, shelf + 0.07), (x - 0.12, 1.515, shelf + 0.07), (x + 0.345, 1.515, shelf + 0.07), (x + 0.36, 1.530, shelf + 0.07), (x + 0.36, 1.530, shelf + 0.07)], 5), 0.0055, 14)
    for post in (x - 0.57, x - 0.12, x + 0.33):
        f.lathe("brass", (post, 1.515, shelf + 0.008), (post, 1.515, shelf + 0.066), [(0.013, 0), (0.013, 0.08), (0.0052, 0.16), (0.0045, 0.5), (0.0052, 0.85), (0.0085, 1)], 18)
    at = x - 0.585
    bindings = ("bookred", "leather", "bookgreen", "bookblue", "leather", "bookred", "oilskin", "bookgreen", "leather", "bookblue", "bookgreen", "leather", "bookred", "leather")
    for k, mat in enumerate(bindings):
        wide, tall, deep = 0.024 + 0.022 * ((k * 7) % 5) / 4, 0.168 + 0.055 * ((k * 5) % 7) / 6, 0.128 + 0.018 * ((k * 3) % 4) / 3
        lean = math.radians((0.4 * math.sin(3 * k)) if k < 11 else (-9, -13, -17)[k - 11])
        rise = abs(math.sin(lean)) * wide / 2
        book(mat, (at + wide / 2 + (0.0 if k < 11 else -math.sin(lean) * 0.004), 1.535 + deep / 2, shelf + 0.0105 + rise), wide, deep, tall, lean)
        at += wide * (1.0 if k < 10 else 1.10) + 0.0012
        if k == 10:
            at += 0.040
    for k, (y0, up) in enumerate(((1.572, 0.031), (1.622, 0.031), (1.597, 0.069))):
        a, b = V((x + 0.150 + 0.01 * k, y0, shelf + up)), V((x + 0.355 - 0.01 * k, y0 + 0.004, shelf + up))
        f.lathe("paper", a, b, [(0.013, 0.02), (0.017, 0.02), (0.018, 0), (0.0215, 0), (0.0215, 1), (0.018, 1), (0.017, 0.98), (0.013, 0.98)], 26)
        f.torus("string", a.lerp(b, 0.5), b - a, 0.0222, 0.0012, 26, 5)
    for u in (-0.50, 0.26):
        f.rod("steel", (x + u, 1.66, shelf - 0.002), (x + u, 2.02, shelf + 0.040), 0.0095, 14)
    root = V((x + 0.54, y + 0.27, z(1.0125)))
    f.lathe("brass", root, root + UP * 0.050, [(0.072, 0), (0.074, 0.08), (0.072, 0.20), (0.050, 0.34), (0.022, 0.52), (0.014, 0.8), (0.011, 1)], 44)
    tip = V((x + 0.36, y - 0.10, z(1.500)))
    f.tube("brass", f.curve([root + UP * 0.045, root + UP * 0.20, root + V((-0.005, -0.01, 0.40)), root + V((-0.035, -0.07, 0.545)), root + V((-0.095, -0.20, 0.590)), root + V((-0.160, -0.325, 0.550)), tip], 10), 0.0080, 16)
    shade = [(0.017, 0.0), (0.022, 0.08), (0.028, 0.16), (0.040, 0.24), (0.058, 0.34), (0.074, 0.48), (0.086, 0.66), (0.094, 0.84), (0.099, 0.96), (0.1015, 1.0)]
    f.lathe("brass", tip + UP * 0.012, tip - UP * 0.030, [(0.010, 0), (0.015, 0.15), (0.019, 0.3), (0.019, 0.8), (0.022, 0.9), (0.022, 1)], 28)
    for mat, gap in (("shade", 0.0), ("bone", -0.0022)):
        rows = [[V((tip.x + (r + gap) * math.cos(a), tip.y + (r + gap) * math.sin(a), tip.z - 0.024 - 0.088 * t)) for a in np.linspace(0, math.tau, 56, endpoint=False)] for r, t in shade]
        sheet(mat, rows, tip - UP * 0.075, closed=True, flip=gap < 0)
    f.torus("brass", tip - UP * 0.112, UP, 0.1005, 0.0022, 56, 8)
    f.lathe("lamp", tip - UP * 0.028, tip - UP * 0.090, [(0.013, 0), (0.014, 0.18), (0.024, 0.45), (0.0285, 0.68), (0.024, 0.88), (0.012, 0.98), (0.0002, 1)], 24)


def pumps():
    """the trim and bilge pumps to port, with their pipes and the board that starts them"""
    y = 1.46
    for x, long in ((0.02, 0.80), (1.36, 0.92)):
        f.box("grey", (x + 0.05, y, z(0.06)), (long + 0.16, 0.56, 0.12), 0.010, 2)
        f.box("grey", (x + 0.05, y, z(0.132)), (long + 0.22, 0.62, 0.028), 0.007, 2)
        for u in (-1, -0.33, 0.33, 1):
            hexhead((x + 0.05 + u * (long / 2 + 0.07), y - 0.285, z(0.146)), UP, 0.0085)
        out = machine(x, y, z(0.38), long)
        run([out, V((out.x, y, z(1.10))), V((out.x, y + 0.60, z(1.10)))], 0.062, "pipe", ends=False)
        flange(out, UP, 0.062)
        valve((out.x, y, z(0.86)), UP, (0, -1, 0), 0.062, 0.115, "steel", "pipe", turn=0.3)
        lead = x - long * 0.21
        gland((lead, y + 0.066, z(0.60)), (0, 1, 0), 0.012)
        f.tube("cable", f.curve([(lead, y + 0.08, z(0.60)), (lead, y + 0.17, z(0.62)), (lead + 0.02, y + 0.26, z(0.74)), (lead + 0.02, y + 0.29, z(1.12))], 7), 0.012, 12)
    with ON_PORT(0.55, 1.66, 0):
        panel(0, 1.42, 1.70, 0.56, -0.13, 0.010)
        for k in range(4):
            u = -0.62 + 0.41 * k
            f.box("dark", (u, 1.42, 0.022), (0.30, 0.42, 0.040), 0.012, 4)
            f.surround("steel", (u, 1.42, 0.0418), 0.282, 0.402, 0.010, [(0.003, 0), (0.002, 0.002), (-0.002, 0.002), (-0.003, 0)], 5)
            gauge(u, 1.525, 0.058, (0.4, 0.55, 0.3, 0.7)[k], 0.045, "dark")
            for d in SIDES:
                f.lathe("bone", (u + d * 0.105, 1.480, 0.040), (u + d * 0.105, 1.480, 0.078), [(0.017, 0), (0.017, 0.3), (0.013, 0.36), (0.013, 0.86), (0.009, 1)], 18)
                f.lathe("bone", (u + d * 0.105, 1.560, 0.040), (u + d * 0.105, 1.560, 0.078), [(0.017, 0), (0.017, 0.3), (0.013, 0.36), (0.013, 0.86), (0.009, 1)], 18)
            f.lathe("steel", (u, 1.330, 0.041), (u, 1.330, 0.064), [(0.052, 0), (0.052, 0.3), (0.046, 0.45), (0.034, 0.5), (0.034, 1)], 34)
            for t in np.linspace(0.5, 2.64, 6):
                f.lathe("brass", (u + 0.070 * math.cos(t), 1.330 + 0.070 * math.sin(t), 0.040), (u + 0.070 * math.cos(t), 1.330 + 0.070 * math.sin(t), 0.050), [(0.0075, 0), (0.0068, 0.7), (0.004, 1)], 12)
            swelling("steel", [V((u, 1.330, 0.066)), V((u + 0.022, 1.317, 0.074)), V((u + 0.048, 1.301, 0.082))], [0.012, 0.0085, 0.0080], 14)
            f.lathe("dark", (u + 0.048, 1.301, 0.076), (u + 0.048, 1.301, 0.128), [(0.009, 0), (0.013, 0.2), (0.017, 0.6), (0.013, 0.92), (0.0002, 1)], 20)
            nameplate(u, 1.247, 0.13, 0.024, 0.042)
            for p in (-0.085, 0.085):
                riser(u + p, 1.698, -0.06, 0.010)


def overhead():
    """pipes, cable runs and lamps under the curve of the hull"""
    for s in SIDES:
        for k, (a, r, mat) in enumerate(((0.36, 0.036, "pipe"), (0.44, 0.024, "copper"), (0.50, 0.030, "pipe"), (0.98, 0.042, "pipe"), (1.06, 0.026, "red" if s > 0 else "blue"), (1.13, 0.020, "copper"))):
            rad = BORE - 0.095 - r
            p = lambda x: V((x, s * rad * math.sin(a), AXIS + rad * math.cos(a)))
            outward = V((0, s * math.sin(a), math.cos(a)))
            f.tube(mat, [p(AFT - 0.1), p(AHEAD + 0.1)], r, 32 if r > 0.03 else 24)
            for n, x in enumerate(np.arange(AFT + 0.55, AHEAD, 0.6)):
                clip(p(x), FORE, outward, r)
            for x in np.arange(AFT + 1.15 + 0.13 * k, AHEAD - 0.2, 1.8):
                (flange if r > 0.028 else union)(p(x), FORE, r, *((mat,) if r > 0.028 else ()))
            for end, way in ((AHEAD - 0.012, -1), (AFT + 0.012, 1)):
                f.lathe("grey", p(end + way * -0.03), p(end + way * 0.022), [(r + 0.030, 0), (r + 0.030, 0.88), (r + 0.026, 1), (r, 1)], 28)
                bolt_ring(p(end + way * 0.022), FORE * way, r + 0.018, 6, 0.0055)
        for x, k in ((-0.35, 0), (3.95, 1), (5.05, 0)):
            a, r = (0.36, 0.036) if k == 0 else (0.50, 0.030)
            rad = BORE - 0.095 - r
            valve(V((x, s * rad * math.sin(a), AXIS + rad * math.cos(a))), FORE, V((0, -s * 0.45, -1)), r, 0.058, "red" if k else "blue", "brass", joined=False)
        for k in range(9):
            a = 0.60 + 0.021 * k
            rad = BORE - 0.10 - 0.010 * (k % 2)
            thick = (0.0110, 0.0085, 0.0125, 0.0095, 0.0110, 0.0125, 0.0080, 0.0115, 0.0100)[k]
            f.tube("cable", [V((x, s * rad * math.sin(a + 0.0025 * math.sin(3.1 * x + 1.7 * k)), AXIS + rad * math.cos(a + 0.0025 * math.sin(3.1 * x + 1.7 * k)) - 0.007 * math.sin((x - AFT - 0.55) * math.pi / 0.6 + 0.25 * k) ** 2)) for x in np.arange(AFT - 0.05, AHEAD + 0.1, 0.15)], thick, 8)
        for x in np.arange(AFT + 0.55, AHEAD, 0.6):
            for w, gap in ((-0.012, 0), (0.012, 0)):
                f.tube("steel", [V((x + w, s * (BORE - 0.121) * math.sin(a), AXIS + (BORE - 0.121) * math.cos(a))) for a in np.linspace(0.580, 0.790, 5)], 0.0028, 6)
            for a in (0.576, 0.794):
                with on_hull(x, s, a, 0.092):
                    f.box("steel", (0, 0, 0.014), (0.040, 0.016, 0.034), 0.004, 2)
                    hexhead((0, 0, 0.030), (0, 0, 1), 0.0060)
        for x in (-0.35, 1.45, 3.25, 5.05):
            a = 0.86
            n = V((0, -s * math.sin(a), -math.cos(a)))
            p = V((x, 0, AXIS)) - n * (BORE - 0.05)
            f.lathe("grey", p - n * 0.06, p + n * 0.055, [(0.060, 0), (0.060, 0.5), (0.044, 0.62), (0.040, 1)], 28)
            bulkhead_lamp(p + n * 0.050, n, FORE.cross(n) * s)
            aloft = V((0, -s * math.cos(a), math.sin(a)))
            f.tube("cable", f.curve([p + n * 0.068 + aloft * 0.100, p + n * 0.066 + aloft * 0.140, p + n * 0.040 + aloft * 0.185, p + n * 0.044 + aloft * 0.235], 6), 0.0065, 9)


def odds():
    """what the watch left about: oilskins on their hooks, a coffee mug, bottles in their rack, sausages and bread in a net"""
    coat((-0.80, -1.70, z(1.70)), (0.10, 1, 0), 0.4)
    coat((-0.30, -1.72, z(1.66)), (-0.06, 1, 0), 2.1)
    mug = V((3.52, 1.22, z(1.0135)))
    f.lathe("bone", mug, mug + UP * 0.088, [(0.030, 0), (0.0345, 0.02), (0.0370, 0.08), (0.0385, 0.30), (0.0385, 0.94), (0.0392, 0.98), (0.0382, 1.0), (0.0362, 0.985), (0.0355, 0.94), (0.0350, 0.10), (0.0002, 0.08)], 44)
    f.tube("bone", f.curve([mug + V((-0.036, 0, 0.070)), mug + V((-0.056, 0, 0.073)), mug + V((-0.067, 0, 0.055)), mug + V((-0.060, 0, 0.030)), mug + V((-0.037, 0, 0.020))], 7), 0.0050, 14)
    f.lathe("dark", mug + UP * 0.060, mug + UP * 0.0625, [(0.0352, 0), (0.0352, 1), (0.0002, 1)], 36)
    f.torus("dark", mug - UP * 0.0002, UP, 0.0305, 0.0006, 40, 4)
    for k, (x, y, long, r) in enumerate(((-0.42, 0.30, 0.40, 0.030), (-0.27, 0.20, 0.33, 0.026), (-0.10, 0.27, 0.44, 0.032), (0.06, 0.18, 0.30, 0.027))):
        top = V((x, y, over(y) - 0.20))
        f.tube("string", [V((x, y, over(y) + 0.01)), top + UP * 0.014], 0.0016, 6)
        salami(top, long, r, sway=0.012 * (-1) ** k)
    rail = z(1.98)
    nose, tail = V((4.55, 0.92, rail)), V((5.55, 0.95, rail))
    def sag(t, a):
        deep = 0.245 * math.sin(math.pi * t) ** 0.6
        c = nose.lerp(tail, t)
        return c + V((0, deep * 0.62 * math.sin(a), 0.02 - deep * (0.42 + 0.58 * math.cos(a))))
    for k in range(17):
        a = lerp(-1.75, 1.75, k / 16)
        for lay in (-1, 1):
            f.tube("string", [sag(t, clamp(a + lay * 1.1 * (t - 0.5), -1.75, 1.75)) for t in 0.5 - 0.5 * np.cos(np.linspace(0, math.pi, 36))], 0.0013, 5)
    for end, far in ((nose, V((4.35, 0.93, over(0.93) - 0.02))), (tail, V((5.75, 0.95, over(0.95) - 0.02)))):
        f.tube("string", [end + V((0, 0, 0.020)), far], 0.0040, 8)
        way = (far - end).normalized()
        for k in range(6):
            f.torus("string", end + UP * 0.020 + way * (0.0044 * k - 0.004), way, 0.0074, 0.0024, 20, 6)
        f.torus("steel", far - UP * 0.004, FORE, 0.014, 0.0030, 20, 8)
    for x, y, down, r, half, turn in ((4.90, 0.932, 0.146, 0.050, 0.098, 0.12), (5.17, 0.938, 0.151, 0.053, 0.105, -0.10)):
        c = V((x, y, rail - down))
        way = V((math.cos(turn), 0.4 * math.sin(turn), 0))
        path = [c + way * (half * t) for t in np.linspace(-1, 1, 19)]
        swelling("bread", path, [r * max(1 - t ** 4, 0) ** 0.42 * (1 + 0.03 * math.sin(17 * t)) for t in np.linspace(-1, 1, 19)], 24, lambda out, t, a: V((out.x, out.y * 1.12, out.z * 0.88)))
    for k in range(4):
        x = 5.02 + 0.142 * k
        bottle("blue" if k % 2 else "grey", (x, 1.76, z(0.075)), 0.80, 0.062, band="bone" if k % 2 else "yellow")
    for h in (0.075, 0.30, 0.62):
        f.box("wood", (5.233, 1.850, z(h) + 0.02), (0.64, 0.12, 0.055), 0.008, 2)
    f.box("wood", (5.233, 1.77, z(0.040)), (0.66, 0.24, 0.070), 0.010, 2)
    for h in (0.33, 0.65):
        for k in range(4):
            arc = [V((5.02 + 0.142 * k + 0.0645 * math.cos(t), 1.76 + 0.0645 * math.sin(t), z(h))) for t in np.linspace(math.pi, math.tau, 17)]
            for dz in (-0.010, 0.0, 0.010):
                f.tube("steel", [p + UP * dz for p in arc], 0.0030, 6)
        for k in range(5):
            f.box("steel", (4.949 + 0.142 * k, 1.785, z(h)), (0.022, 0.055, 0.032), 0.003, 1)
            hexhead((4.949 + 0.142 * k, 1.758, z(h)), (0, -1, 0), 0.0055)


PARTS = (shell, ends, ways_up, closed_lid, tower_shell, scopes, saddle, tower_fittings, reckoner, hydroplanes, steering, blowing, vents, chart_table, pumps, overhead, bays, odds)
VIEWS = {
    "gland": ((3.55, 0.45, z(1.6)), (4.28, 0, over(0) - 0.08), 26),
    "conn": ((3.30, 0.62, z(1.70)), (6.0, -0.4, z(1.35)), 17), "star": ((3.3, 0.8, z(1.7)), (3.9, -1.7, z(1.1)), 17), "port": ((2.9, -0.7, z(1.7)), (2.5, 1.7, z(1.0)), 17), "aft": ((4.9, 0.75, z(1.7)), (-1.0, -0.2, z(1.2)), 17), "seat": ((0.98, -0.62, LOW + 1.25), (1.06, 0, LOW + 0.9), 40), "table": ((2.75, 0.75, z(1.62)), (3.05, 1.6, z(1.12)), 26), "valves": ((1.9, -0.55, z(1.45)), (1.6, -1.6, z(1.1)), 24), "coats": ((0.2, -0.5, z(1.6)), (-0.6, -1.7, z(1.2)), 26), "net": ((3.9, 0.35, z(1.62)), (5.0, 0.93, z(1.90)), 40), "leads": ((4.6, 0.1, z(1.75)), (6.2, 0.95, z(1.85)), 34), "larder": ((4.5, 0.1, z(1.5)), (5.2, 1.5, z(1.2)), 20),"tower": ((1.17, 0, LOW + 1.66), (3.6, -0.1, LOW + 1.40), 17), "side": ((2.5, 0.5, LOW + 1.62), (1.8, -0.8, LOW + 1.1), 17), "scope": ((3.6, 0.55, z(1.75)), (4.28, 0, z(1.6)), 20), "up": ((2.62, 0, z(1.4)), (2.72, 0, 3), 17), "drop": ((2.55, 0, 2.5), (2.75, 0, 0), 17),
}


def picture_it(names):
    assemble("uboat-room", PARTS, COLOURS, {})
    from room_bake import use_gpu
    use_gpu(48)
    scene = bpy.context.scene
    scene.view_settings.view_transform = "AgX"
    scene.world = bpy.data.worlds.new("sky")
    bpy.data.materials["lamp"].node_tree.nodes["Principled BSDF"].inputs["Emission Strength"].default_value = 26
    for name in names:
        look(f"ur-{name}", *VIEWS[name], (1000, 660), 0.3)


if __name__ == "__main__":
    mode = sys.argv[sys.argv.index("--") + 1]
    if mode == "look":
        picture_it(sys.argv[sys.argv.index("--") + 2:] or list(VIEWS))
    else:
        room.walls = {}
        bake("uboat-room", PARTS, mode, {}, [], COLOURS, {}, samples=700, outdoors=tuple(COLOURS), daylit=False, packed_tight=True)
