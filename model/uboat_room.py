"""Builds the U-boat's conning-tower compartment and control room and writes /tmp/lv1/uboat-room-raw.glb and /tmp/lv1/uboat-room_light.npy, which light_smooth.py then clears of noise.
Run: blender -b --factory-startup --python uboat_room.py -- look|draft|final [views]"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from motoryacht_kit import *
from room_bake import assemble, bake, look
from uboat import ATTACK, FORE, HATCH, HATCH_BORE, SIDES, SKY, UP
from uboat_lines import BRIDGE, clamp, ease, lerp, tower
from yellowsub import hoop
from yellowsub_room import pipe

AFT, AHEAD, FLOOR, AXIS, BORE = -1.2, 6.0, -2.23, -1.87, 2.28
LOW, HIGH, STERNMOST, COLLAR = 0.62, 2.70, 0.92, 0.25
over = lambda y, r=BORE: AXIS + math.sqrt(max(r * r - y * y, 0))
z = lambda h: FLOOR + h
WHITE = (0.60, 0.58, 0.50)
COLOURS = {
    "wall": (WHITE, 0.5), "bore": (WHITE, 0.5), "innerlid": ((0.3, 0.32, 0.32), 0.45), "rib": (WHITE, 0.5), "pipe": ((0.55, 0.54, 0.47), 0.45), "grey": ((0.24, 0.26, 0.26), 0.45), "dark": ((0.035, 0.036, 0.038), 0.45), "plates": ((0.10, 0.10, 0.10), 0.5), "steel": ((0.5, 0.5, 0.49), 0.35, 1.0), "brass": ((0.55, 0.38, 0.14), 0.3, 1.0), "copper": ((0.5, 0.22, 0.12), 0.35, 1.0),
    "red": ((0.50, 0.035, 0.02), 0.4), "blue": ((0.03, 0.09, 0.30), 0.4), "green": ((0.04, 0.20, 0.08), 0.4), "yellow": ((0.62, 0.42, 0.03), 0.4), "wood": ((0.30, 0.15, 0.06), 0.4), "leather": ((0.13, 0.055, 0.025), 0.5), "rubber": ((0.02, 0.02, 0.02), 0.7), "cable": ((0.05, 0.05, 0.05), 0.6), "bone": ((0.6, 0.57, 0.46), 0.5), "oilskin": ((0.07, 0.075, 0.07), 0.35),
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
    f.lathe(mat, (u, v, proud - 0.02), (u, v, proud + 0.06), [(r + rim, 0), (r + rim, 0.80), (r + rim * 0.55, 1), (r, 0.95), (r, 0.72)], 44)
    around = [(math.cos(t), math.sin(t)) for t in np.linspace(0, math.tau, 52, endpoint=False)]
    f.add("facing", [V((u + (r + 0.001) * p, v + (r + 0.001) * q, proud + 0.040)) for p, q in around], [list(range(52))], [[(cu + 0.1225 * p, cv + 0.245 * q) for p, q in around]])
    for k in range(6):
        a = math.tau * (k + 0.5) / 6
        f.lathe("brass", (u + (r + rim * 0.75) * math.cos(a), v + (r + rim * 0.75) * math.sin(a), proud + 0.045), (u + (r + rim * 0.75) * math.cos(a), v + (r + rim * 0.75) * math.sin(a), proud + 0.056), [(rim * 0.24, 0), (rim * 0.2, 1), (0.0002, 1)], 8)


def gauge(u, v, r, hand, proud=0.0, mat="brass", red=None):
    """a small fixed pressure gauge"""
    f.lathe(mat, (u, v, proud - 0.01), (u, v, proud + 0.035), [(r, 0), (r + 0.008, 0.5), (r + 0.008, 0.9), (r, 1), (r - 0.006, 0.55)], 26)
    f.lathe("bone", (u, v, proud + 0.018), (u, v, proud + 0.020), [(r, 0), (r, 1), (0.0002, 1)], 26)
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


def handwheel(mat, at, way, r=0.09, stem=0.12, spokes=5, foot="pipe"):
    at, way = V(at), V(way).normalized()
    hub = at + way * stem
    f.lathe(foot, at - way * 0.02, at + way * stem * 0.62, [(r * 0.42, 0), (r * 0.42, 0.25), (r * 0.26, 0.4), (r * 0.26, 0.8), (r * 0.18, 1)], 16)
    f.rod("steel", at + way * stem * 0.5, hub + way * 0.012, r * 0.09, 10)
    f.torus(mat, hub, way, r, r * 0.115, 30, 9)
    a, b = way.orthogonal().normalized(), None
    b = way.cross(a)
    for k in range(spokes):
        t = math.tau * k / spokes + r * 31
        f.rod(mat, hub, hub + (a * math.cos(t) + b * math.sin(t)) * r, r * 0.075, 7)
    f.lathe(mat, hub - way * r * 0.12, hub + way * r * 0.14, [(r * 0.24, 0), (r * 0.24, 0.7), (r * 0.12, 1), (0.0002, 1)], 14)


def bulkhead_lamp(at, way, up=UP):
    """an oval glass in a brass cage"""
    way = V(way).normalized()
    right = V(up).cross(way).normalized()
    with f.wall(at, right, way.cross(right)):
        f.surround("grey", (0, 0, 0), 0.24, 0.13, 0.064, [(0.0, 0.0), (0.0, 0.036), (0.014, 0.03), (0.014, 0.0)], 8)
        f.box("lamp", (0, 0, 0.034), (0.21, 0.105, 0.056), 0.05, 4)
        for u in (-0.055, 0.0, 0.055):
            f.tube("brass", [(u, -0.066, 0.03), (u, -0.056, 0.062), (u, 0, 0.074), (u, 0.056, 0.062), (u, 0.066, 0.03)], 0.0042, 6)
        f.tube("brass", [(-0.12, 0, 0.03), (-0.09, 0, 0.064), (0, 0, 0.076), (0.09, 0, 0.064), (0.12, 0, 0.03)], 0.0042, 6)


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
    f.lathe("grey", centre, centre + way * 0.11, [(r0 + 0.12, 0), (r0 + 0.12, 0.35), (r0 + 0.085, 0.6), (r0 + 0.05, 1), (r0 + 0.01, 1), (r0, 0.5), (r0, 0)], 64)
    f.torus("rubber", centre + way * 0.105, FORE, r0 + 0.018, 0.012, 60, 8)
    f.lathe("wall", centre + way * 0.09, centre + way * 0.20, [(r0 + 0.035, 0), (r0 + 0.035, 0.30), (r0 - 0.01, 0.42), (r0 * 0.75, 0.70), (r0 * 0.4, 0.92), (0.0002, 1)], 64)
    for k in range(8):
        a = math.tau * (k + 0.5) / 8
        out = V((0, math.cos(a), math.sin(a)))
        with f.wall(centre + way * 0.13 + out * (r0 + 0.02), out, way):
            f.box("steel", (0.0, 0.0, 0), (0.12, 0.030, 0.035), 0.008, 2)
        f.rod("steel", centre + way * 0.17 + out * 0.10, centre + way * 0.150 + out * (r0 - 0.03), 0.010, 8)
    handwheel("steel", centre + way * 0.17, way, 0.13, 0.07, 4, "grey")
    hinge = centre + V((0, (r0 + 0.11), 0)) + way * 0.10
    for dz in (-0.14, 0.14):
        f.lathe("steel", hinge + UP * (dz - 0.045), hinge + UP * (dz + 0.045), [(0.024, 0), (0.024, 1), (0.0002, 1)], 14)
        f.box("steel", hinge + V((0, -0.09, dz)) + way * 0.02, (0.03, 0.20, 0.05), 0.008, 2)
    f.rod("steel", hinge - UP * 0.21, hinge + UP * 0.21, 0.012, 10)
    for k in range(20):
        a = math.tau * k / 20
        p = centre + V((0, (r0 + 0.10) * math.cos(a), (r0 + 0.10) * math.sin(a))) + way * 0.040
        f.lathe("steel", p, p + way * 0.016, [(0.012, 0), (0.011, 1), (0.0002, 1)], 6)


def ends():
    dished(AHEAD, -1, True)
    dished(AFT, 1, True)


def ladder(x, foot, head, half=0.17):
    for s in SIDES:
        f.tube("steel", [(x, s * half, foot), (x, s * half, head)], 0.017, 12)
    for h in np.arange(foot + 0.24, head - 0.05, 0.27):
        f.rod("steel", (x, -half, h), (x, half, h), 0.013, 12)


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
    handwheel("innerlid", c - UP * 0.09, -UP, 0.13, 0.09, 4, "innerlid")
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
    f.lathe(bright, c + UP * 0.20, V((at.x, 0, top)), [(0.088, 0), (0.088, 1)], 40)
    f.lathe(head, c - UP * 0.46, c + UP * 0.24, [(0.05, 0), (0.095, 0.05), (0.115, 0.14), (0.125, 0.22), (0.125, 0.86), (0.112, 0.94), (0.100, 1), (0.086, 1)], 44)
    with f.wall(c - FORE * 0.09, V((0, -1, 0)), UP):
        f.box(head, (0, -0.02, 0.020), (0.19, 0.24, 0.10), 0.025, 4)
        f.lathe(head, (0, 0, 0.05), (0, 0, 0.115), [(0.088, 0), (0.088, 0.5), (0.080, 0.7), (0.080, 1), (0.070, 1), (0.070, 0.5)], 44)
        f.lathe(grip, (0, 0, 0.10), (0, 0, 0.150), [(0.080, 0), (0.086, 0.4), (0.088, 0.85), (0.080, 1), (0.071, 0.9), (0.069, 0)], 44)
        f.lathe(bright, (0.055, -0.115, 0.06), (0.055, -0.115, 0.095), [(0.018, 0), (0.018, 0.6), (0.012, 1), (0.0002, 1)], 18)
        f.lathe(bright, (-0.055, -0.115, 0.06), (-0.055, -0.115, 0.095), [(0.018, 0), (0.018, 0.6), (0.012, 1), (0.0002, 1)], 18)
    for s in SIDES:
        root = c + V((-0.02, s * 0.11, -0.22))
        f.lathe(head, root, root + V((0, s * 0.055, 0)), [(0.042, 0), (0.042, 0.6), (0.030, 1), (0.0002, 1)], 20)
        out = root + V((-0.03, s * 0.40, -0.01))
        f.tube(bright, [root + V((0, s * 0.04, 0)), root + V((-0.02, s * 0.16, 0)), out], 0.013, 12)
        f.lathe(grip, root + V((-0.024, s * 0.22, -0.004)), out, [(0.016, 0), (0.021, 0.08), (0.019, 0.5), (0.022, 0.92), (0.016, 1), (0.0002, 1)], 18)
    ring = c - UP * 0.36
    f.torus(bright, ring, UP, 0.128, 0.007, 44, 8)
    f.box(head, c + V((0.115, 0, -0.05)), (0.07, 0.10, 0.18), 0.012, 2)


def scopes():
    periscope("attack", ATTACK, LOW + 1.66, 3.7)
    periscope("sky", SKY, z(1.70), 3.7)
    for x, r in ((ATTACK.x, 0.185),):
        f.lathe("wall", (x, 0, FLOOR), (x, 0, over(0) + 0.02), [(r + 0.05, 0), (r + 0.05, 0.015), (r, 0.03), (r, 0.95), (r + 0.05, 0.965), (r + 0.05, 1)], 48)
        for h in (0.9, 1.8):
            f.lathe("rib", (x, 0, z(h)), (x, 0, z(h + 0.05)), [(r, 0), (r + 0.022, 0.1), (r + 0.022, 0.9), (r, 1)], 48)
    f.lathe("grey", (SKY.x, 0, over(0) + 0.01), (SKY.x, 0, over(0) - 0.25), [(COLLAR - 0.01, 0), (COLLAR - 0.01, 0.38), (COLLAR, 0.40), (COLLAR, 0.50), (COLLAR - 0.006, 0.52), (0.165, 0.525), (0.150, 0.56), (0.140, 0.92), (0.128, 0.97), (0.092, 1), (0.092, 0.6)], 56)
    for a in np.linspace(0.2, math.tau + 0.2, 10, endpoint=False):
        p = V((SKY.x + 0.208 * math.cos(a), 0.208 * math.sin(a), over(0) - 0.124))
        f.lathe("steel", p, p - UP * 0.016, [(0.017, 0), (0.017, 0.4), (0.012, 0.45), (0.012, 0.9), (0.009, 1)], 6)
    for s in SIDES:
        f.tube("steel", [(SKY.x, s * 0.17, over(0) - 0.05), (SKY.x, s * 0.17, z(0.03))], 0.008, 8)


def saddle():
    """the attack periscope's bicycle seat on its arm"""
    c = V((ATTACK.x - 0.56, 0, LOW + 0.92))
    f.tube("grey", [V((ATTACK.x - 0.24, 0, LOW + 0.02)), V((ATTACK.x - 0.50, 0, LOW + 0.05)), V((c.x, 0, LOW + 0.20)), c - UP * 0.03], 0.024, 12)
    f.box("grey", (ATTACK.x - 0.25, 0, LOW + 0.018), (0.12, 0.12, 0.03), 0.008, 2)
    seat = [(0.17, 0.0, 0.03), (-0.10, 0.12, 0.05), (-0.14, 0.0, 0.03), (-0.10, -0.12, 0.05)]
    with f.turned(c, "Z", 0):
        f.prism("leather", rounded(seat, 5), -0.025, 0.030, 0.018, 3)


def reckoner():
    """the torpedo calculator on the tower's starboard side, the helmsman's instruments forward and odds and ends"""
    y = -0.90
    with f.wall((2.02, y + 0.10, LOW + 1.18), STAR_WALL, UP):
        f.box("grey", (0, 0, -0.03), (0.62, 0.72, 0.20), 0.03, 4)
        f.surround("steel", (0, 0, 0.070), 0.54, 0.64, 0.02, [(0, -0.004), (0, 0.004), (0.010, 0.004), (0.010, -0.004)], 4)
        for u, v, r, hand in ((-0.15, 0.20, 0.085, 0.3), (0.12, 0.20, 0.085, 0.62), (-0.15, 0.0, 0.070, 0.5), (0.12, 0.0, 0.070, 0.15)):
            gauge(u, v, r, hand, 0.07, "dark", 0.8)
        for k in range(4):
            f.lathe("dark", (-0.19 + 0.125 * k, -0.16, 0.07), (-0.19 + 0.125 * k, -0.16, 0.115), [(0.032, 0), (0.032, 0.3), (0.024, 0.4), (0.022, 1), (0.0002, 1)], 20)
        for k, mat in enumerate(("litRed", "litGreen", "bone", "bone", "bone")):
            f.lathe(mat, (-0.20 + 0.10 * k, -0.27, 0.07), (-0.20 + 0.10 * k, -0.27, 0.084), [(0.014, 0), (0.012, 0.7), (0.0002, 1)], 14)
    with f.wall((3.62, 0, LOW + 1.42), FORE_WALL, UP):
        f.box("grey", (0, 0, -0.06), (0.72, 0.46, 0.10), 0.02, 2)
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
    pipe([(STERNMOST - 0.02, 0.44, HIGH - 0.09), (2.6, 0.50, HIGH - 0.09), (3.3, 0.40, HIGH - 0.09), (3.34, 0.40, HIGH + 0.03)], 0.028, "copper")
    f.lathe("red", (3.10, -0.66, LOW + 0.02), (3.10, -0.66, LOW + 0.50), [(0.05, 0), (0.062, 0.03), (0.062, 0.86), (0.03, 0.95), (0.018, 1), (0.0002, 1)], 22)
    f.box("steel", (3.10, -0.655, LOW + 0.30), (0.03, 0.14, 0.03), 0.004, 1)
    for k, (y0, r) in enumerate(((0.80, 0.030), (0.72, 0.022), (0.655, 0.018))):
        x = 2.05 + 0.10 * k
        pipe([(x, y0, LOW - 0.05), (x, y0, HIGH - 0.25 - 0.07 * k), (x - 0.75, y0 - 0.06, HIGH - 0.25 - 0.07 * k), (x - 0.75, y0 - 0.06, HIGH + 0.02)], r, "pipe")
    handwheel("red", (2.05, 0.77, LOW + 1.05), (0, -1, 0), 0.075, 0.09)
    handwheel("blue", (2.15, 0.70, LOW + 1.32), (0, -1, 0), 0.060, 0.08)
    bulkhead_lamp((3.05, 0.76, HIGH - 0.36), (-0.1, -1, -0.15))
    bulkhead_lamp((1.35, -0.70, HIGH - 0.30), (0.1, 1, -0.2))
    pipe_ = V((3.32, 0.58, LOW))
    f.tube("brass", [pipe_ + UP * 2.10, pipe_ + UP * 1.72, pipe_ + V((-0.05, -0.05, 1.62))], 0.026, 14)
    f.lathe("brass", pipe_ + V((-0.05, -0.05, 1.62)), pipe_ + V((-0.13, -0.13, 1.54)), [(0.026, 0), (0.034, 0.4), (0.055, 1), (0.047, 1), (0.022, 0.3)], 22)


def hydroplanes():
    """the planesmen's bench on the starboard side: two wheels, the great depth gauge and the fine one"""
    y, x = -1.72, 4.55
    with ON_STARBOARD(x, y, 0):
        f.box("grey", (0, 1.18, -0.06), (1.62, 1.10, 0.12), 0.02, 2)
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
            f.box("dark", (u, 0.86, 0.06), (0.38, 0.05, 0.20), 0.012, 2)
            gauge(u, 0.985, 0.075, 0.5, 0.0, "dark")
            for d, mat in ((-0.09, "red"), (0.09, "green")):
                f.lathe("steel", (u + d, 0.884, 0.085), (u + d, 0.905, 0.085), [(0.050, 0), (0.050, 0.6), (0.042, 1), (0.0002, 1)], 24)
                f.lathe(mat, (u + d, 0.900, 0.085), (u + d, 0.932, 0.085), [(0.036, 0), (0.036, 0.6), (0.028, 1), (0.0002, 1)], 24)
        for u in (-0.42, 0.42):
            c = V((x - u, y + 0.15, z(0.52)))
            handwheel("steel", c, (0, 1, 0), 0.22, 0.10, 5, "grey")
    for u in (-0.42, 0.42):
        foot = V((x - u, y + 0.80, FLOOR))
        f.lathe("grey", foot, foot + UP * 0.47, [(0.13, 0), (0.13, 0.03), (0.035, 0.07), (0.035, 0.9), (0.09, 1)], 24)
        f.lathe("leather", foot + UP * 0.47, foot + UP * 0.545, [(0.155, 0), (0.172, 0.35), (0.165, 0.75), (0.12, 1), (0.0002, 1.05)], 30)


def steering():
    """the helmsman's place against the forward bulkhead, right of the door"""
    with f.wall((AHEAD - 0.32, -1.02, FLOOR), FORE_WALL, UP):
        f.box("grey", (0, 1.30, -0.05), (0.66, 0.74, 0.12), 0.02, 2)
        f.box("grey", (0, 0.45, -0.06), (0.50, 0.90, 0.16), 0.02, 2)
        dial("heading", 0.0, 1.45, 0.150, 0.01)
        dial("rudder", -0.19, 1.13, 0.085, 0.01)
        dial("telegraph", 0.16, 1.13, 0.100, 0.01)
        f.box("dark", (0, 0.90, 0.06), (0.40, 0.05, 0.16), 0.012, 2)
        for u in (-0.09, 0.09):
            f.lathe("steel", (u, 0.92, 0.075), (u, 0.945, 0.075), [(0.048, 0), (0.048, 0.6), (0.036, 1), (0.0002, 1)], 22)
    with f.wall((AHEAD - 0.32, 1.02, FLOOR), FORE_WALL, UP):
        f.box("grey", (0, 1.28, -0.05), (0.62, 0.70, 0.12), 0.02, 2)
        dial("speed", -0.14, 1.42, 0.115, 0.01)
        dial("clock", 0.15, 1.42, 0.105, 0.01)
        for k in range(3):
            gauge(-0.19 + 0.19 * k, 1.13, 0.068, (0.35, 0.8, 0.55)[k], 0.01)
        f.box("dark", (0, 0.72, -0.02), (0.46, 0.30, 0.16), 0.02, 2)
        for k in range(8):
            f.lathe("steel", (-0.17 + 0.113 * (k % 4), 0.78 - 0.11 * (k // 4), 0.06), (-0.17 + 0.113 * (k % 4), 0.78 - 0.11 * (k // 4), 0.075), [(0.016, 0), (0.014, 1), (0.0002, 1)], 14)
            f.rod("steel", (-0.17 + 0.113 * (k % 4), 0.78 - 0.11 * (k // 4), 0.07), (-0.17 + 0.113 * (k % 4), 0.795 - 0.11 * (k // 4), 0.10), 0.004, 8)
    p = V((AHEAD - 0.62, 0.62, z(1.42)))
    f.tube("brass", [V((AHEAD - 0.30, 0.60, over(0.6) - 0.02)), V((AHEAD - 0.36, 0.60, z(1.62))), p], 0.024, 14)
    f.lathe("brass", p, p + V((-0.09, 0, -0.06)), [(0.024, 0), (0.034, 0.4), (0.052, 1), (0.045, 1), (0.02, 0.3)], 22)


def blowing():
    """the air manifold and flooding valves aft of the planesmen"""
    y = -1.72
    for row, (h, count, r, mats) in enumerate(((1.36, 7, 0.066, ("red", "red", "blue", "red", "red", "blue", "yellow")), (1.04, 7, 0.078, ("blue", "blue", "green", "blue", "blue", "green", "red")), (0.64, 5, 0.115, ("steel", "red", "steel", "steel", "red")))):
        x0, x1 = 0.55, 3.10
        f.lathe("copper" if row == 0 else "pipe", (x0 - 0.10, y - 0.02, z(h)), (x1 + 0.10, y - 0.02, z(h)), [(0.03, 0), (0.05, 0.01), (0.05, 0.99), (0.03, 1), (0.0002, 1)], 20)
        for k in range(count):
            x = lerp(x0 + 0.08, x1 - 0.08, k / (count - 1))
            f.lathe("brass" if row < 2 else "grey", (x, y - 0.02, z(h) - 0.062), (x, y - 0.02, z(h) + 0.062), [(0.060, 0), (0.066, 0.1), (0.066, 0.9), (0.060, 1)], 18)
            handwheel(mats[k], (x, y + 0.03, z(h)), (0, 1, 0), r, 0.13, 5, "brass" if row < 2 else "grey")
            if row < 2:
                pipe([(x, y - 0.02, z(h) + 0.05), (x, y - 0.02, z(h + 0.17)), (x, y - 0.16, z(h + 0.17))], 0.014, "copper", False)
    with ON_STARBOARD(1.82, y + 0.03, 0):
        f.box("grey", (0, 1.66, -0.02), (1.9, 0.18, 0.05), 0.012, 2)
        for k in range(9):
            gauge(-0.82 + 0.205 * k, 1.66, 0.064, (0.82, 0.8, 0.79, 0.4, 0.83, 0.62, 0.81, 0.3, 0.78)[k], 0.005, "brass", 0.88)
    for x in (0.7, 1.35, 2.0, 2.65):
        pipe([(x, y, z(0.64)), (x, y, z(0.10)), (x, y - 0.25, z(0.10))], 0.045, "pipe")


def vents():
    """the row of flooding levers under the deckhead, each on its rod"""
    for s, y in ((-1, -0.92), (1, 0.92)):
        x0 = 0.35
        top = over(y) - 0.12
        f.rod("steel", (x0 - 0.15, y, top), (x0 + 1.15, y, top), 0.017, 12)
        for k in range(5):
            x = x0 + 0.25 * k
            f.lathe("grey", (x - 0.03, y, top), (x + 0.03, y, top), [(0.036, 0), (0.040, 0.2), (0.040, 0.8), (0.036, 1), (0.0002, 1)], 18)
            tip = V((x, y - s * 0.10, top - 0.27))
            f.rod("steel", (x, y, top), tip, 0.011, 10)
            f.lathe("red" if k % 2 else "bone", tip, tip + (tip - V((x, y, top))).normalized() * 0.11, [(0.014, 0), (0.019, 0.15), (0.017, 0.6), (0.020, 0.9), (0.0002, 1)], 14)
        for x in (x0 - 0.12, x0 + 0.62, x0 + 1.12):
            f.rod("grey", (x, y, top), (x, y * 1.02, top + 0.14), 0.014, 8)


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
    with f.turned((x + 0.30, y + 0.06, z(1.022)), "Z", 24):
        f.prism("brass", [(-0.23, -0.018), (0.23, -0.018), (0.23, 0.018), (-0.23, 0.018)], 0, 0.004, 0.001, 1)
        f.prism("brass", [(-0.19, 0.065), (0.27, 0.065), (0.27, 0.101), (-0.19, 0.101)], 0, 0.004, 0.001, 1)
        for u in (-0.13, 0.16):
            f.rod("brass", (u, 0, 0.006), (u + 0.04, 0.083, 0.006), 0.004, 6)
    f.rod("yellow", (x - 0.30, y - 0.16, z(1.021)), (x - 0.14, y - 0.21, z(1.021)), 0.0042, 6)
    a, b = V((x - 0.02, y - 0.20, z(1.018))), V((x + 0.05, y - 0.08, z(1.03)))
    f.rod("steel", a, b, 0.0032, 6)
    f.rod("steel", V((x + 0.10, y - 0.21, z(1.018))), b, 0.0032, 6)
    shelf = z(1.44)
    f.box("wood", (x - 0.12, 1.70, shelf), (1.0, 0.20, 0.02), 0.004, 1)
    f.tube("brass", [(x - 0.60, 1.61, shelf + 0.07), (x + 0.36, 1.61, shelf + 0.07)], 0.006, 8)
    for post in (x - 0.59, x - 0.12, x + 0.35):
        f.rod("brass", (post, 1.61, shelf + 0.005), (post, 1.61, shelf + 0.07), 0.005, 8)
    at = x - 0.58
    for k in range(17):
        wide, tall = 0.026 + 0.018 * ((k * 7) % 5) / 4, 0.17 + 0.05 * ((k * 5) % 4) / 3
        f.box(("leather", "green", "blue", "red", "dark", "bone")[(k * 5) % 6], (at + wide / 2, 1.705, shelf + 0.011 + tall / 2), (wide * 0.94, 0.14, tall), 0.004, 1)
        at += wide
    arm = [V((x + 0.52, 1.78, z(1.42))), V((x + 0.52, 1.62, z(1.56))), V((x + 0.34, 1.42, z(1.52)))]
    f.tube("brass", f.curve(arm, 6), 0.009, 10)
    f.lathe("green", arm[-1] + UP * 0.02, arm[-1] - UP * 0.075, [(0.02, 0), (0.05, 0.2), (0.088, 0.9), (0.090, 1), (0.084, 1), (0.046, 0.3)], 30)
    f.lathe("lamp", arm[-1] - UP * 0.01, arm[-1] - UP * 0.062, [(0.018, 0), (0.030, 0.6), (0.020, 0.95), (0.0002, 1)], 18)


def pumps():
    """the trim and bilge pumps to port, with their pipes and the periscope's hoisting motor"""
    y = 1.50
    for x, long in ((0.02, 0.80), (1.36, 0.92)):
        f.box("grey", (x + 0.05, y, z(0.09)), (long + 0.2, 0.62, 0.18), 0.02, 2)
        f.lathe("grey", (x - long / 2, y, z(0.44)), (x + long * 0.1, y, z(0.44)), [(0.05, 0), (0.20, 0.02), (0.235, 0.08), (0.235, 0.9), (0.20, 0.98), (0.05, 1)], 36)
        for k in range(18):
            a = math.tau * k / 18
            f.box("grey", (x - long * 0.2, y + 0.236 * math.cos(a), z(0.44) + 0.236 * math.sin(a)), (long * 0.44, 0.016, 0.016), 0.004, 1)
        f.rod("steel", (x + long * 0.08, y, z(0.44)), (x + long * 0.24, y, z(0.44)), 0.035, 16)
        f.lathe("pipe", (x + long * 0.20, y, z(0.44)), (x + long * 0.52, y, z(0.44)), [(0.08, 0), (0.22, 0.1), (0.26, 0.3), (0.26, 0.7), (0.20, 0.92), (0.07, 1), (0.0002, 1)], 36)
        for k in range(10):
            a = math.tau * k / 10
            f.lathe("steel", (x + long * 0.505, y + 0.17 * math.cos(a), z(0.44) + 0.17 * math.sin(a)), (x + long * 0.525, y + 0.17 * math.cos(a), z(0.44) + 0.17 * math.sin(a)), [(0.014, 0), (0.013, 1), (0.0002, 1)], 6)
        up = x + long * 0.36
        pipe([(up, y, z(0.66)), (up, y + 0.04, z(1.10)), (up, y + 0.46, z(1.10))], 0.060, "pipe")
        handwheel("steel", (up, y - 0.06, z(0.90)), (0, -1, 0), 0.12, 0.13)
    with ON_PORT(0.55, 1.70, 0):
        f.box("grey", (0, 1.42, -0.06), (1.70, 0.56, 0.14), 0.02, 2)
        for k in range(4):
            f.box("dark", (-0.62 + 0.41 * k, 1.42, 0.02), (0.30, 0.42, 0.05), 0.015, 2)
            gauge(-0.62 + 0.41 * k, 1.53, 0.055, (0.4, 0.55, 0.3, 0.7)[k], 0.045, "dark")
            f.lathe("steel", (-0.62 + 0.41 * k, 1.33, 0.045), (-0.62 + 0.41 * k, 1.33, 0.062), [(0.035, 0), (0.035, 1), (0.0002, 1)], 20)
            f.rod("steel", (-0.62 + 0.41 * k, 1.33, 0.055), (-0.62 + 0.41 * k + 0.05, 1.30, 0.125), 0.009, 10)
            f.lathe("dark", (-0.62 + 0.41 * k + 0.045, 1.303, 0.115), (-0.62 + 0.41 * k + 0.062, 1.293, 0.155), [(0.012, 0), (0.021, 0.6), (0.0002, 1)], 14)


def overhead():
    """pipes, cable runs and lamps under the curve of the hull"""
    for s in SIDES:
        for k, (a, r, mat) in enumerate(((0.36, 0.036, "pipe"), (0.44, 0.024, "copper"), (0.50, 0.030, "pipe"), (0.98, 0.042, "pipe"), (1.06, 0.026, "red" if s > 0 else "blue"), (1.13, 0.020, "copper"))):
            rad = BORE - 0.095 - r
            p = lambda x: V((x, s * rad * math.sin(a), AXIS + rad * math.cos(a)))
            f.tube(mat, [p(AFT - 0.1), p(AHEAD + 0.1)], r, 16)
            for x in np.arange(AFT + 0.55, AHEAD, 1.2):
                f.lathe(mat, p(x - 0.03), p(x + 0.03), [(r, 0), (r * 1.5, 0.05), (r * 1.5, 0.95), (r, 1)], 18)
        for k in range(9):
            a = 0.60 + 0.021 * k
            rad = BORE - 0.10 - 0.010 * (k % 2)
            f.tube("cable", [V((x, s * rad * math.sin(a), AXIS + rad * math.cos(a) - 0.006 * math.sin(x * 5.2 + k) ** 2)) for x in np.arange(AFT - 0.05, AHEAD + 0.1, 0.30)], 0.011, 6)
        for x in np.arange(AFT + 0.55, AHEAD, 0.6):
            f.tube("steel", [V((x, s * (BORE - 0.118) * math.sin(a), AXIS + (BORE - 0.118) * math.cos(a))) for a in (0.585, 0.64, 0.70, 0.785)], 0.006, 6)
        for x in (-0.55, 1.05, 3.55, 5.20):
            a = 0.86
            n = V((0, -s * math.sin(a), -math.cos(a)))
            p = V((x, 0, AXIS)) - n * (BORE - 0.05)
            f.rod("grey", p, p + n * 0.09, 0.03, 12)
            bulkhead_lamp(p + n * 0.09, n, FORE.cross(n) * 1.0)


def odds():
    """what the watch left about: oilskins on their hooks, a coffee mug, an escape lung, hanging sausages and bread"""
    for k, (x, y) in enumerate(((-0.78, -1.62), (-0.52, -1.66))):
        hook = V((x, y, z(1.72)))
        f.tube("brass", [hook + V((0, -0.10, 0.03)), hook, hook + V((0, 0.02, 0.03))], 0.006, 8)
        rows = []
        for t in np.linspace(0, 1, 16):
            wide, deep = lerp(0.05, 0.17, ease(t, 0, 0.2)) * (1 + 0.18 * t), lerp(0.03, 0.075, ease(t, 0, 0.3))
            row = []
            for a in np.linspace(0, math.tau, 30, endpoint=False):
                fold = 1 + 0.13 * t * math.sin(a * 6 + k * 2 + 2 * t) + 0.05 * t * math.sin(a * 11 + 5 * k)
                row.append(hook + V((wide * math.cos(a) * fold, deep * math.sin(a) * fold + 0.0, -1.02 * t - 0.01)))
            rows.append(row)
        sheet("oilskin", rows, hook - UP * 0.5, closed=True)
        f.lathe("oilskin", hook + UP * 0.005, hook - UP * 0.02, [(0.0002, 0), (0.05, 1)], 20)
    mug = V((3.52, 1.22, z(1.0135)))
    f.lathe("bone", mug, mug + UP * 0.085, [(0.036, 0), (0.038, 0.1), (0.038, 1), (0.035, 1), (0.034, 0.75), (0.0002, 0.74)], 26)
    f.tube("bone", [mug + V((-0.036, 0, 0.068)), mug + V((-0.062, 0, 0.062)), mug + V((-0.064, 0, 0.032)), mug + V((-0.037, 0, 0.020))], 0.005, 8)
    f.lathe("leather", mug + UP * 0.060, mug + UP * 0.0625, [(0.0345, 0), (0.0345, 1), (0.0002, 1)], 22)
    rad = BORE - 0.11
    for k, x in enumerate((-0.30, -0.12, 0.10)):
        top = V((x, 0.30 - 0.1 * k, 0))
        top.z = over(top.y) - 0.16
        f.rod("bone", top + UP * 0.10, top, 0.003, 5)
        path = [top + V((0.012 * math.sin(3 * t + k), 0.010 * math.sin(4 * t), -0.34 * t)) for t in np.linspace(0, 1, 12)]
        f.lathe("leather", path[0] + UP * 0.012, path[0], [(0.004, 0), (0.018, 1)], 12)
        f.tube("leather", path, 0.027, 14)
    for k in range(4):
        f.lathe("red" if k % 2 else "green", (5.0 + 0.13 * k, 1.80, z(0.30)), (5.0 + 0.13 * k, 1.80, z(0.86)), [(0.05, 0), (0.058, 0.03), (0.058, 0.86), (0.03, 0.95), (0.018, 1), (0.0002, 1)], 20)
        f.box("steel", (5.0 + 0.13 * k, 1.735, z(0.55)), (0.125, 0.008, 0.03), 0.002, 1)
    f.box("grey", (5.2, 1.84, z(0.15)), (0.64, 0.34, 0.30), 0.02, 2)


PARTS = (shell, ends, ways_up, closed_lid, tower_shell, scopes, saddle, reckoner, hydroplanes, steering, blowing, vents, chart_table, pumps, overhead, odds)
VIEWS = {
    "gland": ((3.55, 0.45, z(1.6)), (4.28, 0, over(0) - 0.08), 26),
    "conn": ((3.30, 0.62, z(1.70)), (6.0, -0.4, z(1.35)), 17), "star": ((3.3, 0.8, z(1.7)), (3.9, -1.7, z(1.1)), 17), "port": ((2.9, -0.7, z(1.7)), (2.5, 1.7, z(1.0)), 17), "aft": ((4.9, 0.75, z(1.7)), (-1.0, -0.2, z(1.2)), 17), "tower": ((1.17, 0, LOW + 1.66), (3.6, -0.1, LOW + 1.40), 17), "side": ((2.5, 0.5, LOW + 1.62), (1.8, -0.8, LOW + 1.1), 17), "scope": ((3.6, 0.55, z(1.75)), (4.28, 0, z(1.6)), 20), "up": ((2.62, 0, z(1.4)), (2.72, 0, 3), 17), "drop": ((2.55, 0, 2.5), (2.75, 0, 0), 17),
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
