"""Builds the yellow submarine's cabin and writes /tmp/lv1/yellowsub-room-raw.glb and its light.
Run: blender -b --factory-startup --python yellowsub_room.py -- look|draft|final [views]"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
import yellowsub as shell
from yellowsub import FORE, NOSE, SIDES, TOWER_X, UP, dome, hoop, pierced, rivet, seated
from yellowsub_lines import PORTS, PORT_R, WINDOW_R, WINDOW_X, axis, clamp, ease, girth, lerp, port_turn, skin
from motoryacht_kit import *
from room_bake import assemble, bake, look

COLOURS = {
    "liner": ((0.66, 0.58, 0.42), 0.4), "rib": ((0.80, 0.46, 0.03), 0.3), "tiles": ((0.40, 0.46, 0.42), 0.35), "bulkhead": ((0.66, 0.60, 0.46), 0.4), "walnut": ((0.22, 0.10, 0.042), 0.3), "leather": ((0.42, 0.030, 0.018), 0.4), "brass": ((0.66, 0.42, 0.13), 0.25, 0.4), "steel": ((0.42, 0.42, 0.41), 0.35, 0.4),
    "red": ((0.60, 0.030, 0.014), 0.25), "yellow": ((0.82, 0.48, 0.02), 0.25), "blue": ((0.025, 0.13, 0.42), 0.28), "green": ((0.05, 0.32, 0.12), 0.28), "orange": ((0.80, 0.20, 0.014), 0.25), "white": ((0.78, 0.74, 0.64), 0.3), "dark": ((0.03, 0.03, 0.033), 0.5), "rubber": ((0.02, 0.02, 0.02), 0.7), "cushion": ((0.55, 0.50, 0.42), 0.9),
    "facing": ((0.7, 0.66, 0.54), 0.3), "wheel": ((0.45, 0.20, 0.08), 0.3), "throttle": ((0.60, 0.03, 0.014), 0.25), "ballast": ((0.82, 0.48, 0.02), 0.25), "lamp": ((1.0, 0.80, 0.52), 0.4), "globe": ((0.95, 0.9, 0.8), 0.05), "record": ((0.012, 0.012, 0.013), 0.25), "leaf": ((0.06, 0.22, 0.04), 0.6), "petal": ((0.85, 0.83, 0.76), 0.6), "soil": ((0.04, 0.025, 0.015), 1.0),
    "litGreen": ((0.05, 0.6, 0.15), 0.4), "litRed": ((0.7, 0.05, 0.02), 0.4), "litAmber": ((0.8, 0.4, 0.05), 0.4), "litBlue": ((0.05, 0.25, 0.8), 0.4),
}
LINING, FLOOR, AFT = -0.17, -0.66, -4.7
WHEEL, LEVERS = V((5.86, 0, 0.16)), {"throttle": V((6.22, -0.98, -0.02)), "ballast": V((6.22, 0.98, -0.02))}
WHEEL_WAY = V((-0.86, 0, 0.51)).normalized()
CELLS = {"depth": (0, 0.5, 0.5, 1), "heading": (0.5, 0.5, 1, 1), "speed": (0, 0, 0.5, 0.5), "clock": (0.5, 0, 1, 0.5)}
half_at = lambda x, z, off=LINING: math.sqrt(max((girth(x) + off) ** 2 - (z - axis(x)) ** 2, 0))


def lining():
    turns = np.linspace(-math.pi, math.pi, 240, endpoint=False)
    xs = np.linspace(WINDOW_X - 0.10, AFT, 180)
    pierced("liner", LINING, xs, turns, shell.openings(LINING, PORT_R + 0.04), inward=True)
    for x in PORTS:
        for s in SIDES:
            with seated(x, s * port_turn(x), LINING):
                r = PORT_R
                hoop("brass", (0, 0, 0), (0, 0, 1), [(r - 0.02, 0.20), (r - 0.02, -0.03), (r + 0.01, -0.075), (r + 0.06, -0.085), (r + 0.12, -0.06), (r + 0.14, -0.02), (r + 0.14, 0.06)], 72)
                for k in range(12):
                    a = math.tau * k / 12
                    with f.wall(((r + 0.075) * math.cos(a), (r + 0.075) * math.sin(a), -0.078), (1, 0, 0), (0, -1, 0)):
                        f.lathe("brass", (0, 0, -0.01), (0, 0, 0.020), [(0.020, 0), (0.020, 0.7), (0.014, 1)], 6)


def ribs():
    turns = [t for t in np.linspace(-2.5, 2.5, 120)]
    for x in (6.55, 3.6, 0.8, -2.0, -4.6):
        rows = []
        for dx, off in ((-0.075, 0.02), (-0.075, -0.05), (-0.055, -0.085), (0.055, -0.085), (0.075, -0.05), (0.075, 0.02)):
            rows.append([V((x + dx, (girth(x) + LINING + off) * math.sin(t), axis(x) + (girth(x) + LINING + off) * math.cos(t))) for t in turns])
        sheet("rib", rows, (x, 0, axis(x)), flip=True)
        for t in turns[4:-4:5]:
            p = V((x, (girth(x) + LINING - 0.085) * math.sin(t), axis(x) + (girth(x) + LINING - 0.085) * math.cos(t)))
            n = V((0, -math.sin(t), -math.cos(t)))
            with f.wall(p, FORE, n.cross(FORE)):
                dome("brass", 0.021, 0.014, 5, 12)


def facing(mat, outline, way):
    """a flat plate seen from the side `way` points to"""
    middle = sum(outline, V((0, 0, 0))) / len(outline)
    turns = sum(((p - middle).cross(q - middle) for p, q in zip(outline, outline[1:] + outline[:1])), V((0, 0, 0)))
    f.add(mat, outline if turns.dot(way) > 0 else outline[::-1], [list(range(len(outline)))])


def floor():
    xs = np.linspace(7.0, AFT, 60)
    side = [V((x, max(half_at(x, FLOOR), 0.05))) for x in xs]
    flat("tiles", side + [V((p.x, -p.y)) for p in side[::-1]], FLOOR)
    for s in SIDES:
        f.tube("brass", [V((x, s * (half_at(x, FLOOR + 0.03) - 0.02), FLOOR + 0.03)) for x in np.linspace(6.6, AFT + 0.02, 50)], 0.034, 12)
    r, c = girth(7.0) + LINING - 0.01, axis(7.0)
    low = math.acos((FLOOR - c) / r)
    apron = [V((7.0, r * math.sin(t), c + r * math.cos(t))) for t in np.linspace(low, math.tau - low, 60)]
    facing("rib", apron, FORE)
    f.box("brass", (0.95, 0.0, FLOOR + 0.004), (0.70, 0.70, 0.012), 0.004, 1)
    f.box("tiles", (0.95, 0.0, FLOOR + 0.007), (0.64, 0.64, 0.012), 0.004, 1)
    f.torus("brass", (1.15, 0, FLOOR + 0.016), UP, 0.05, 0.008, 24, 8)


def bow():
    turns = np.linspace(-math.pi, math.pi, 160)
    sheet("red", [[V(skin(x, t, LINING + off)) for t in turns] for x, off in ((7.50, 0.03), (7.50, -0.03), (6.98, -0.03), (6.98, 0.03))], (7.2, 0, axis(7.2)), flip=True)
    for t in np.linspace(-math.pi, math.pi, 36, endpoint=False):
        a, b = V(skin(7.44, t, LINING - 0.034)), V(skin(7.04, t, LINING - 0.034))
        n = (V((7.24, 0, axis(7.24))) - (a + b) / 2)
        n = (n - (a - b).normalized() * n.dot((a - b).normalized())).normalized()
        for p in (a, b):
            with f.wall(p, (a - b).normalized(), n.cross((a - b).normalized())):
                dome("brass", 0.020, 0.013, 5, 12)
    n = V((1, 0, 0.10)).normalized()
    with f.wall(NOSE - n * 0.12, (0, 1, 0), n.cross(V((0, 1, 0)))):
        r = WINDOW_R
        hoop("brass", (0, 0, 0), (0, 0, 1), [(r - 0.05, 0.16), (r - 0.05, -0.04), (r - 0.02, -0.10), (r + 0.06, -0.12), (r + 0.17, -0.09), (r + 0.24, -0.02), (r + 0.33, 0.12)], 128)
        for k in range(28):
            a = math.tau * k / 28
            with f.wall(((r + 0.085) * math.cos(a), (r + 0.085) * math.sin(a), -0.110), (1, 0, 0), (0, -1, 0)):
                f.lathe("brass", (0, 0, -0.01), (0, 0, 0.008), [(0.044, 0), (0.040, 1)], 18)
                f.lathe("brass", (0, 0, 0.0), (0, 0, 0.034), [(0.030, 0), (0.030, 0.75), (0.022, 1)], 6)


edge = lambda y: 6.32 - 0.62 * (y / 1.75) ** 2
DESK = [(0.12, FLOOR), (0.12, -0.30), (0.02, -0.22), (-0.02, -0.17), (-0.02, -0.12), (0.02, -0.09), (0.55, 0.05), (0.60, 0.055), (0.64, 0.03), (0.66, -0.02), (0.66, FLOOR)]


def console():
    ys = np.linspace(-1.82, 1.82, 60)
    sheet("walnut", [[V((edge(y) + dx, y, z)) for y in ys] for dx, z in DESK], (8.5, 0, -3), flip=False)
    for end in (ys[0], ys[-1]):
        face = [V((edge(end) + dx, end, z)) for dx, z in DESK]
        facing("walnut", face, V((0, end, 0)))
    f.tube("brass", [V((edge(y) - 0.022, y, -0.145)) for y in ys], 0.030, 14)
    f.tube("brass", [V((edge(y) + 0.60, y, 0.058)) for y in ys], 0.014, 10)
    f.tube("red", [V((edge(y) + 0.10, y, FLOOR + 0.05)) for y in ys], 0.055, 14)
    for y in np.linspace(-1.35, 1.35, 7):
        turn = math.degrees(math.atan(1.24 * y / 1.75 ** 2))
        with f.turned((edge(y) + 0.118, y, -0.47), "Z", turn):
            with f.wall((0, 0, 0), (0, -1, 0), UP):
                f.surround("brass", (0, 0, 0), 0.30, 0.17, 0.05, [(0, -0.01), (0, 0.012), (0.012, 0.018), (0.024, 0.010), (0.024, -0.01)], 6)
                f.box("walnut", (0, 0, 0.0), (0.29, 0.16, 0.02), 0.008, 2)
                f.lathe("brass", (0, 0, 0.01), (0, 0, 0.05), [(0.012, 0), (0.010, 0.4), (0.022, 0.7), (0.012, 1)], 16)


def on_desk(y, back):
    """a frame lying on the console's slope: local y climbs it, local z stands off it"""
    slope = V((0.53, 0, 0.14)).normalized()
    return f.wall((edge(y) + 0.02 + slope.x * back, y, -0.09 + slope.z * back), (0, -1, 0), slope)


def dial_pod(cell, y, r=0.165, high=0.21):
    x = edge(y) + 0.42
    with on_desk(y, 0.42):
        f.lathe("brass", (0, 0, 0), (0, 0, 0.03), [(0.12, 0), (0.115, 0.6), (0.07, 1)], 32)
    way = (V((4.9, 0.0, 1.15)) - V((x, y, 0.02 + high))).normalized()
    right = way.cross(UP).normalized() * -1
    f.rod("brass", (x, y, -0.02), V((x, y, 0.02 + high)) - way * 0.06, 0.036, 20)
    with f.wall((x, y, 0.02 + high), right, way.cross(right)):
        hoop("yellow", (0, 0, 0), (0, 0, 1), [(0.0002, -0.125), (0.04, -0.12), (0.12, -0.10), (r + 0.015, -0.03), (r + 0.030, 0.0), (r + 0.030, 0.02)], 48)
        hoop("brass", (0, 0, 0), (0, 0, 1), [(r + 0.032, 0.005), (r + 0.040, 0.03), (r + 0.022, 0.052), (r + 0.002, 0.045), (r - 0.004, 0.012)], 56)
        a, b, c, d = CELLS[cell]
        around = [(math.cos(t), math.sin(t)) for t in np.linspace(0, math.tau, 56, endpoint=False)]
        f.add("facing", [V((r * p, r * q, 0.014)) for p, q in around], [list(range(56))], [[((a + c) / 2 + 0.247 * p, (b + d) / 2 + 0.247 * q) for p, q in around]])


def controls():
    for cell, y, r in (("speed", -0.52, 0.150), ("heading", 0.0, 0.175), ("depth", 0.52, 0.150), ("clock", 1.32, 0.105)):
        dial_pod(cell, y, r)
    for name, at in LEVERS.items():
        s = 1 if at.y > 0 else -1
        for t in (-0.055, 0.055):
            with f.wall(at + V((0, t, 0)), FORE, UP):
                outline = rounded([(0.21, -0.05, 0.02), (0.21, 0.02, 0.02), (0.13, 0.145, 0.06), (-0.13, 0.145, 0.06), (-0.21, 0.02, 0.02), (-0.21, -0.05, 0.02)], 5)
                f.prism("brass", [(p.x, p.y) for p in outline], -0.012, 0.012, 0.004, 2)
        f.box("brass", at + V((0, 0, -0.03)), (0.46, 0.20, 0.02), 0.008, 2)
        f.rod(name, at, at + UP * 0.36, 0.016, 16)
        with f.turned(at + UP * 0.41):
            f.lathe(name, (0, 0, 0), (0, 0, 1), [(0.068 * math.sin(a), -0.068 * math.cos(a)) for a in np.linspace(0.03, math.pi - 0.03, 22)], 32)
        f.rod("steel", at - V((0, 0.08, 0)), at + V((0, 0.08, 0)), 0.018, 16)
    for y, back, mat in ((-1.34, 0.18, "litGreen"), (-1.34, 0.30, "litAmber"), (-1.34, 0.42, "litRed"), (-1.48, 0.18, "litBlue"), (-1.48, 0.30, "litGreen"), (-1.48, 0.42, "litAmber")):
        with on_desk(y, back):
            f.lathe("brass", (0, 0, -0.005), (0, 0, 0.018), [(0.040, 0), (0.038, 0.6), (0.030, 1), (0.026, 0.8)], 24)
            with f.turned((0, 0, 0.008)):
                dome(mat, 0.026, 0.026, 8, 20)
    for k in range(7):
        y = -0.36 + 0.12 * k
        with on_desk(y, 0.10):
            f.lathe("brass", (0, 0, -0.005), (0, 0, 0.014), [(0.030, 0), (0.026, 1)], 20)
            f.lathe(("red", "yellow", "blue", "green", "orange", "white", "red")[k], (0, 0, 0.010), (0, 0, 0.055), [(0.013, 0), (0.013, 0.3), (0.026, 0.5), (0.027, 0.8), (0.015, 1)], 20)
    with on_desk(0.82, 0.17):
        f.lathe("yellow", (0, 0, -0.01), (0, 0, 0.022), [(0.105, 0), (0.100, 0.7), (0.080, 1)], 40)
        f.lathe("red", (0, 0, 0.0), (0, 0, 0.095), [(0.040, 0), (0.040, 0.45), (0.078, 0.52), (0.080, 0.70), (0.062, 0.90), (0.03, 0.98), (0.0002, 1)], 40)
    for y in (-0.80, -0.70, -0.60):
        with on_desk(y, 0.14):
            f.lathe("brass", (0, 0, -0.005), (0, 0, 0.018), [(0.024, 0), (0.022, 0.5), (0.012, 1)], 18)
            f.rod("brass", (0, 0, 0.012), (0, 0.022, 0.075), 0.006, 12)
            with f.turned((0, 0.024, 0.080)):
                dome("white", 0.012, 0.012, 6, 14, 0.0)
    for y in (1.56,):
        base = V((edge(y) + 0.40, y, 0.02))
        path = f.curve([base, base + V((0, 0.0, 0.26)), base + V((-0.06, -0.01, 0.46)), base + V((-0.22, -0.05, 0.55))], 10)
        f.tube("brass", path, 0.030, 18)
        way = (path[-1] - path[-2]).normalized()
        f.lathe("brass", path[-1] - way * 0.01, path[-1] + way * 0.15, [(0.030, 0), (0.036, 0.3), (0.062, 0.7), (0.105, 1.0), (0.098, 0.98), (0.055, 0.66), (0.024, 0.2)], 36)
        f.lathe("brass", base - UP * 0.02, base + UP * 0.04, [(0.075, 0), (0.07, 0.5), (0.035, 1)], 28)


def helm():
    n = WHEEL_WAY
    right = V((0, -1, 0))
    f.rod("brass", WHEEL - n * 0.42, WHEEL - n * 0.02, 0.055, 24)
    f.lathe("walnut", (WHEEL.x + 0.42, 0, FLOOR), (WHEEL.x + 0.42, 0, WHEEL.z - 0.20), [(0.17, 0), (0.17, 0.05), (0.11, 0.10), (0.085, 0.4), (0.12, 0.85), (0.14, 1)], 40)
    with f.wall(WHEEL, right, n.cross(right)):
        f.torus("wheel", (0, 0, 0), (0, 0, 1), 0.335, 0.034, 72, 20)
        f.torus("wheel", (0, 0, 0.026), (0, 0, 1), 0.335, 0.017, 72, 12)
        f.lathe("wheel", (0, 0, -0.045), (0, 0, 0.06), [(0.085, 0), (0.095, 0.2), (0.095, 0.6), (0.07, 0.85), (0.03, 1), (0.0002, 1.02)], 36)
        for k in range(8):
            a = math.tau * k / 8
            at = lambda r, z=0.0: V((r * math.cos(a), r * math.sin(a), z))
            f.lathe("wheel", at(0.08), at(0.52), [(0.020, 0), (0.028, 0.12), (0.018, 0.3), (0.024, 0.5), (0.019, 0.66), (0.017, 0.69), (0.026, 0.78), (0.029, 0.88), (0.020, 0.97), (0.0002, 1)], 18)


def overhead():
    for turn, r, mat in ((0.30, 0.055, "red"), (0.42, 0.040, "yellow"), (0.53, 0.060, "blue"), (-0.30, 0.045, "green"), (-0.41, 0.060, "orange"), (-0.54, 0.040, "white")):
        at = lambda x: V((x, (girth(x) + LINING - 0.10 - r) * math.sin(turn), axis(x) + (girth(x) + LINING - 0.10 - r) * math.cos(turn)))
        line = [at(x) for x in np.linspace(6.32, AFT, 60)]
        outward_ = V((0, math.sin(turn), math.cos(turn)))
        bend = [line[0] + FORE * (0.13 * math.sin(a)) + outward_ * (0.13 - 0.13 * math.cos(a)) for a in np.linspace(math.pi / 2, 0.15, 9)]
        f.tube(mat, [bend[0] + outward_ * 0.02] + bend + line, r, 22)
        f.lathe("brass", bend[0] - outward_ * 0.07, bend[0] + outward_ * 0.02, [(r + 0.004, 0), (r + 0.030, 0.1), (r + 0.045, 0.5), (r + 0.045, 1)], 28)
        for x in np.arange(-4.1, 6.4, 1.4):
            p, q = at(x - 0.04), at(x + 0.04)
            f.lathe("brass", p, q, [(r, 0), (r + 0.030, 0.02), (r + 0.030, 0.42), (r + 0.012, 0.44), (r + 0.012, 0.56), (r + 0.030, 0.58), (r + 0.030, 0.98), (r, 1)], 28)
        for x in (4.6, 1.7, -3.1) if r > 0.05 else (2.9, -1.2):
            p, down = at(x), V((0, -math.sin(turn), -math.cos(turn)))
            f.lathe("brass", p, p + down * 0.22, [(r * 1.25, 0), (r * 1.2, 0.35), (0.032, 0.5), (0.028, 0.75), (0.012, 0.78), (0.012, 1)], 24)
            hub = p + down * 0.21
            other = {"red": "yellow", "blue": "red", "orange": "blue"}.get(mat, "red")
            f.torus(other, hub, down, 0.095, 0.015, 36, 12)
            for k in range(3):
                v = FORE * math.cos(k * math.tau / 3) + down.cross(FORE) * math.sin(k * math.tau / 3)
                f.rod(other, hub, hub + v * 0.095, 0.009, 10)
    for x in (4.35, 1.75, -3.2):
        z = axis(x) + girth(x) + LINING
        f.lathe("brass", (x, 0, z + 0.01), (x, 0, z - 0.06), [(0.14, 0), (0.13, 0.5), (0.05, 1)], 36)
        f.rod("brass", (x, 0, z - 0.04), (x, 0, z - 0.22), 0.016, 14)
        f.lathe("brass", (x, 0, z - 0.20), (x, 0, z - 0.28), [(0.03, 0), (0.085, 0.5), (0.095, 1), (0.08, 1)], 36)
        with f.turned((x, 0, z - 0.41)):
            f.lathe("lamp", (0, 0, 0), (0, 0, 1), [(0.150 * math.sin(a), -0.150 * math.cos(a)) for a in np.linspace(0.03, math.pi - 0.45, 26)], 44)
            for k in range(3):
                a = math.pi * k / 3
                f.tube("brass", [V((0.160 * math.sin(b) * math.cos(a), 0.160 * math.sin(b) * math.sin(a), -0.160 * math.cos(b))) for b in np.linspace(-math.pi + 0.45, math.pi - 0.45, 40)], 0.006, 8)


def aft():
    turns = np.linspace(-math.pi, math.pi, 120, endpoint=False)
    r = girth(AFT) + LINING + 0.02
    c = V((AFT, 0, axis(AFT)))
    f.add("bulkhead", [c + V((0, r * math.sin(t), r * math.cos(t))) for t in turns], [list(range(120))])
    f.parts["bulkhead"][1][-1] = f.parts["bulkhead"][1][-1][::-1] if (V((0, math.sin(turns[1]), math.cos(turns[1]))) - V((0, math.sin(turns[0]), math.cos(turns[0])))).cross(V((0, math.sin(turns[2]), math.cos(turns[2]))) - V((0, math.sin(turns[1]), math.cos(turns[1])))).x < 0 else f.parts["bulkhead"][1][-1]
    door = V((AFT + 0.02, 0, 0.42))
    with f.wall(door, (0, 1, 0), UP):
        f.lathe("brass", (0, 0, 0), (0, 0, 1), [(1.10, -0.02), (1.10, 0.05), (1.05, 0.08), (0.99, 0.07), (0.97, 0.0)], 96)
        f.lathe("red", (0, 0, 0), (0, 0, 1), [(0.965, -0.01), (0.965, 0.045), (0.93, 0.07), (0.80, 0.075), (0.76, 0.055), (0.45, 0.06), (0.01, 0.06)], 96)
        for k in range(20):
            a = math.tau * k / 20
            with f.turned((0.865 * math.cos(a), 0.865 * math.sin(a), 0.072)):
                rivet("brass", 0.028)
        f.torus("brass", (0, -0.12, 0.20), (0, 0, 1), 0.27, 0.026, 56, 14)
        f.rod("brass", (0, -0.12, 0.04), (0, -0.12, 0.23), 0.042, 24)
        for k in range(5):
            a = math.tau * k / 5 + 0.3
            f.rod("brass", (0, -0.12, 0.20), (0.27 * math.cos(a), -0.12 + 0.27 * math.sin(a), 0.20), 0.016, 14)
        hoop("brass", (0, 0.48, 0), (0, 0.48, 1), [(0.22, 0.05), (0.22, 0.09), (0.19, 0.105), (0.165, 0.085)], 44)
        f.lathe("dark", (0, 0.48, 0.07), (0, 0.48, 0.078), [(0.168, 0), (0.0002, 1)], 40)
        for v in (-0.42, 0.42):
            f.box("brass", (-1.02, v, 0.06), (0.34, 0.11, 0.05), 0.02, 2)
            f.rod("brass", (-1.10, v - 0.09, 0.08), (-1.10, v + 0.09, 0.08), 0.034, 18)
    with f.wall((AFT + 0.06, -1.62, 0.95), (0, 1, 0), UP):
        f.torus("white", (0, 0, 0.05), (0, 0, 1), 0.27, 0.075, 72, 20)
        for k in range(4):
            a = math.tau * (k + 0.5) / 4
            arc = [V((0.27 * math.cos(b), 0.27 * math.sin(b), 0.05)) for b in np.linspace(a - 0.2, a + 0.2, 8)]
            f.tube("red", arc, 0.078, 24)


def seating():
    x0, x1 = -4.45, -1.35
    y = half_at(-3, -0.2) - 0.55
    f.box("walnut", ((x0 + x1) / 2, y + 0.08, (FLOOR - 0.24) / 2), (x1 - x0, 0.72, abs(FLOOR + 0.24)), 0.03, 4)
    for k in range(3):
        c = lerp(x0, x1, (k + 0.5) / 3)
        f.box("cushion", (c, y + 0.08, -0.155), ((x1 - x0) / 3 - 0.02, 0.76, 0.17), 0.07, 4)
        with f.wall((c, y - 0.284, -0.45), (1, 0, 0), UP):
            f.surround("brass", (0, 0, 0), 0.72, 0.22, 0.05, [(0, -0.01), (0, 0.010), (0.010, 0.016), (0.020, 0.008), (0.020, -0.01)], 6)
            f.lathe("brass", (0, 0, 0.0), (0, 0, 0.05), [(0.014, 0), (0.012, 0.4), (0.028, 0.7), (0.014, 1)], 18)
    for x, mat in ((-4.1, "red"), (-1.72, "yellow")):
        with f.turned((x, y + 0.20, 0.07), "Y", 14 if x < -3 else -14):
            f.box(mat, (0, 0, 0), (0.17, 0.46, 0.40), 0.075, 4)
    for x, y in ((4.62, 1.15), (4.62, -1.15)):
        f.lathe("brass", (x, y, FLOOR), (x, y, -0.16), [(0.20, 0), (0.195, 0.05), (0.07, 0.14), (0.045, 0.3), (0.045, 0.9), (0.12, 1)], 36)
        f.lathe("leather", (x, y, -0.17), (x, y, 0.0), [(0.19, 0), (0.235, 0.18), (0.25, 0.45), (0.235, 0.75), (0.18, 0.93), (0.06, 0.90), (0.02, 0.86)], 48)
        f.torus("brass", (x, y, -0.105), UP, 0.243, 0.012, 48, 10)
        dome_at = V((x, y, -0.02))
        f.lathe("brass", dome_at, dome_at + UP * 0.016, [(0.022, 0), (0.016, 0.8), (0.0002, 1)], 18)


def cabinet():
    y = -(half_at(-3, -0.2) - 0.50)
    f.box("walnut", (-3.3, y, (FLOOR + 0.02) / 2), (1.55, 0.70, 0.02 - FLOOR), 0.025, 4)
    f.box("walnut", (-3.3, y, 0.035), (1.63, 0.76, 0.035), 0.014, 4)
    with f.wall((-3.3, y + 0.352, -0.31), (-1, 0, 0), UP):
        for u in (-0.375, 0.375):
            f.surround("brass", (u, 0, 0), 0.60, 0.50, 0.06, [(0, -0.01), (0, 0.010), (0.010, 0.016), (0.020, 0.008), (0.020, -0.01)], 6)
            f.lathe("brass", (u - math.copysign(0.24, u), 0, 0), (u - math.copysign(0.24, u), 0, 0.05), [(0.014, 0), (0.012, 0.4), (0.028, 0.7), (0.014, 1)], 18)
    top = 0.052
    g = V((-3.62, y, top))
    f.box("walnut", g + UP * 0.075, (0.44, 0.44, 0.15), 0.02, 4)
    f.box("brass", g + UP * 0.012, (0.46, 0.46, 0.02), 0.008, 2)
    f.lathe("record", g + UP * 0.150, g + UP * 0.166, [(0.175, 0), (0.175, 0.4), (0.170, 0.6), (0.06, 0.6), (0.05, 0.5)], 64)
    f.lathe("red", g + UP * 0.158, g + UP * 0.167, [(0.058, 0), (0.058, 0.8), (0.004, 1)], 40)
    arm = g + V((-0.17, -0.16, 0.15))
    f.lathe("brass", arm, arm + UP * 0.12, [(0.034, 0), (0.030, 0.3), (0.022, 1)], 20)
    f.tube("brass", f.curve([arm + UP * 0.12, arm + V((0.02, 0.02, 0.16)), arm + V((0.09, 0.10, 0.12)), g + V((-0.03, 0.03, 0.18))], 8), 0.012, 12)
    horn = f.curve([arm + UP * 0.10, arm + V((-0.03, -0.01, 0.24)), arm + V((0.02, 0.02, 0.38)), arm + V((0.14, 0.11, 0.48)), arm + V((0.30, 0.24, 0.54))], 10)
    for k in range(len(horn) - 1):
        a, b = k / (len(horn) - 1), (k + 1) / (len(horn) - 1)
        f.lathe("brass", horn[k], horn[k + 1], [(0.022 + 0.05 * a ** 2, 0), (0.022 + 0.05 * b ** 2, 1)], 32)
    way = (horn[-1] - horn[-2]).normalized()
    f.lathe("brass", horn[-1], horn[-1] + way * 0.30, [(0.072, 0), (0.095, 0.3), (0.145, 0.6), (0.225, 0.86), (0.285, 1.0), (0.290, 1.01), (0.278, 0.99), (0.215, 0.84), (0.135, 0.58), (0.085, 0.28), (0.062, 0.0)], 56)
    crank = g + V((0.22, 0, 0.08))
    f.rod("brass", crank, crank + FORE * 0.07, 0.010, 12)
    f.rod("brass", crank + FORE * 0.07, crank + V((0.07, 0, 0.09)), 0.009, 12)
    f.rod("walnut", crank + V((0.06, 0, 0.09)), crank + V((0.14, 0, 0.09)), 0.016, 14)
    pot = V((-2.86, y - 0.05, top))
    f.lathe("red", pot, pot + UP * 0.17, [(0.075, 0), (0.105, 0.72), (0.125, 0.74), (0.125, 0.98), (0.112, 1), (0.10, 0.88)], 40)
    f.lathe("soil", pot + UP * 0.14, pot + UP * 0.150, [(0.106, 0), (0.0002, 1)], 32)
    for k, (dx, dy, h) in enumerate(((0.0, 0.0, 0.30), (0.05, 0.03, 0.22), (-0.05, 0.02, 0.24), (0.01, -0.05, 0.20))):
        base, tip = pot + UP * 0.145, pot + V((dx * 1.9, dy * 1.9, 0.145 + h))
        f.tube("leaf", f.curve([base + V((dx * 0.3, dy * 0.3, 0)), base + V((dx * 0.7, dy * 0.7, h * 0.5)), tip], 7), 0.0055, 8)
        lean = V((dx * 3 + 0.35, dy * 3 + 0.25, 1)).normalized()
        with f.wall(tip, lean.orthogonal(), lean.cross(lean.orthogonal())):
            dome("yellow", 0.023, 0.014, 6, 16)
            for j in range(11):
                a = math.tau * j / 11
                f.lathe("petal", (0.018 * math.cos(a), 0.018 * math.sin(a), 0.002), (0.075 * math.cos(a), 0.075 * math.sin(a), 0.010 + 0.004 * (j % 2)), [(0.004, 0), (0.0105, 0.4), (0.0115, 0.75), (0.003, 1)], 8)
        for t in (0.35, 0.6):
            p = base.lerp(tip, t)
            a = k * 1.7 + t * 9
            f.lathe("leaf", p, p + V((0.10 * math.cos(a), 0.10 * math.sin(a), 0.05)), [(0.003, 0), (0.016, 0.45), (0.011, 0.75), (0.001, 1)], 8)


def periscope():
    x, y = TOWER_X + 0.62, -0.34
    top = axis(x) + girth(x) + LINING
    f.rod("brass", (x, y, 0.35), (x, y, top + 0.05), 0.095, 40)
    f.lathe("brass", (x, y, top), (x, y, top - 0.10), [(0.20, 0), (0.19, 0.5), (0.10, 1)], 40)
    f.lathe("yellow", (x, y, 0.62), (x, y, 1.02), [(0.097, 0), (0.15, 0.08), (0.155, 0.5), (0.15, 0.92), (0.097, 1)], 44)
    f.lathe("brass", (x, y, 0.35), (x, y, 0.26), [(0.10, 0), (0.09, 0.5), (0.02, 1)], 36)
    with f.wall((x - 0.12, y, 0.82), (0, -1, 0), UP):
        f.lathe("brass", (0, 0, 0), (0, 0, 0.12), [(0.075, 0), (0.07, 0.5), (0.055, 1)], 30)
        f.lathe("rubber", (0, 0, 0.11), (0, 0, 0.18), [(0.055, 0), (0.075, 0.6), (0.072, 1), (0.04, 0.8), (0.035, 0.4)], 30)
    for s in SIDES:
        f.rod("brass", (x, y + s * 0.13, 0.74), (x, y + s * 0.25, 0.74), 0.022, 18)
        f.lathe("red", (x, y + s * 0.23, 0.74), (x, y + s * 0.42, 0.74), [(0.020, 0), (0.032, 0.12), (0.028, 0.5), (0.034, 0.88), (0.015, 1)], 22)
    z = top
    for s in SIDES:
        f.tube("brass", [V((-1.0, 0.62 + s * 0.19, FLOOR + 0.02)), V((-1.0, 0.62 + s * 0.19, z - 0.05))], 0.024, 16)
        f.lathe("brass", (-1.0, 0.62 + s * 0.19, FLOOR), (-1.0, 0.62 + s * 0.19, FLOOR + 0.05), [(0.06, 0), (0.055, 0.5), (0.026, 1)], 22)
    for k in range(10):
        f.rod("brass", (-1.0, 0.43, FLOOR + 0.27 * (k + 1)), (-1.0, 0.81, FLOOR + 0.27 * (k + 1)), 0.017, 14)


HELM = V((4.9, 0, 1.15))
VIEWS = {"front": ((13.5, 1.6, 0.9), (6.5, 0, 0.1), 40), "helm": (HELM, HELM + V((1, 0, -0.10)), 18), "down": (HELM, HELM + V((1, 0, -0.62)), 22), "port": (HELM, HELM + V((0.35, 1, -0.10)), 18), "starboard": (HELM, HELM + V((0.35, -1, -0.10)), 18), "aft": (HELM, HELM + V((-1, 0.0, -0.10)), 18), "aftport": (HELM, HELM + V((-1, 0.6, -0.20)), 22), "aftstar": ((-1.0, 0.2, 1.0), (-3.4, -1.6, 0.1), 24)}
PARTS = (lining, ribs, floor, bow, console, controls, helm, overhead, aft, seating, cabinet, periscope)


def picture_it(names):
    assemble("yellowsub-room", PARTS, COLOURS, {})
    use_gpu(40)
    scene = bpy.context.scene
    scene.view_settings.view_transform = "AgX"
    scene.world = bpy.data.worlds.new("sky")
    scene.world.use_nodes = True
    scene.world.node_tree.nodes["Background"].inputs[0].default_value = (0.45, 0.62, 0.75, 1)
    scene.world.node_tree.nodes["Background"].inputs[1].default_value = 2.2
    lamp = bpy.data.materials["lamp"].node_tree.nodes["Principled BSDF"]
    lamp.inputs["Emission Color"].default_value, lamp.inputs["Emission Strength"].default_value = (1, 0.80, 0.55, 1), 14
    for name in names:
        look(f"yr-{name}", *VIEWS[name], (1200, 760), 0.2)


if __name__ == "__main__":
    mode = sys.argv[sys.argv.index("--") + 1]
    if mode == "look":
        picture_it(sys.argv[sys.argv.index("--") + 2:] or list(VIEWS))
    else:
        room.walls = {}
        bake("yellowsub-room", PARTS, mode, {}, [], COLOURS, {})
