"""Builds the submarine's control room and writes /tmp/lv1/submarine-room-raw.glb and its light.
Run: blender -b --factory-startup --python submarine_room.py -- look|draft|final [views]"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from freighter import beam
from motoryacht_kit import *
from room_bake import assemble, bake, look
from room_kit import COLOURS as ROOM_COLOURS, handset, mug, room

AFT, FORE, HALF, FLOOR, TALL = 28.8, 38.6, 4.15, -3.0, 2.42
DOOR = (-2.62, 0.74, 0.10, 2.02)
SIDES, UP, AHEAD = (1, -1), V((0, 0, 1)), V((1, 0, 0))
z = lambda h: FLOOR + h
COLOURS = {k: ROOM_COLOURS[k] for k in ("leather", "rubber", "plastic", "steel", "brass", "red", "yellow", "orange", "green", "grey", "dark", "white", "glass", "bone")}
COLOURS.update({
    "liner": ((0.60, 0.57, 0.48), 0.5), "frame": ((0.56, 0.55, 0.48), 0.5), "ceiling": ((0.30, 0.31, 0.30), 0.7), "floor": ((0.055, 0.075, 0.095), 0.5), "desk": ((0.34, 0.37, 0.37), 0.45), "bench": ((0.12, 0.13, 0.135), 0.5), "facing": ((0.02, 0.025, 0.03), 0.3), "keys": ((0.05, 0.052, 0.055), 0.5),
    "pipe": ((0.58, 0.58, 0.54), 0.45), "lagging": ((0.66, 0.65, 0.60), 0.85), "duct": ((0.50, 0.52, 0.52), 0.45), "blue": ((0.05, 0.13, 0.30), 0.45), "barrel": ((0.58, 0.58, 0.57), 0.2, 1.0), "timber": ((0.27, 0.15, 0.075), 0.4), "paper": ((0.75, 0.74, 0.68), 0.8), "cable": ((0.035, 0.035, 0.037), 0.55),
    "yokeport": ((0.028, 0.029, 0.031), 0.5), "yokestar": ((0.028, 0.029, 0.031), 0.5), "litGreen": ((0.05, 0.6, 0.15), 0.4), "litRed": ((0.7, 0.05, 0.02), 0.4), "litAmber": ((0.8, 0.4, 0.05), 0.4), "litWhite": ((0.7, 0.7, 0.62), 0.4), "lamp": ((1.0, 0.95, 0.86), 0.5),
})
CELLS = {name: (k % 4 / 4, 1 - (k // 4 + 1) / 4, k % 4 / 4 + 0.25, 1 - (k // 4) / 4) for k, name in enumerate(("scope", "pilot", "helm", "sonar", "chart", "ballast", "fire", "plant", "depth", "heading", "speed", "rudder", "trim", "clock", "labels", "paper"))}
CONN = 0.17


def printed(cell, centre, w, h):
    f.quad("facing", centre, w, h, CELLS[cell])


def tag(u, v, high=0.020, z0=0.003, n=None):
    """an engraved plate"""
    a, b, c, d = CELLS["labels"]
    n = R.randrange(64) if n is None else n
    w, h = (c - a) / 4, (d - b) / 16
    x0, y0 = a + w * (n % 4), d - h * (n // 4 + 1)
    f.quad("facing", (u, v, z0), high * 4.2, high, (x0 + 0.0005, y0 + 0.0005, x0 + w - 0.0005, y0 + h - 0.0005))


def screen(cell, u, v, w, h):
    f.surround("plastic", (u, v, 0), w, h, 0.012, [(0, 0.004), (0.004, 0.022), (0.012, 0.028), (0.034, 0.028), (0.042, 0.020), (0.044, -0.03)], 4)
    printed(cell, (u, v, 0.006), w + 0.004, h + 0.004)


def stud(mat, at, way, r):
    f.lathe(mat, at, tuple(a + 0.7 * r * w for a, w in zip(at, way)), [(r, 0), (r, 0.75), (r * 0.75, 1), (0.0002, 1)], 10)


def chair(x, y, turn=0):
    with f.turned((x, y, 0.025), "Z", turn):
        f.lathe("steel", (0, 0, 0), (0, 0, 0.62), [(0.27, 0), (0.27, 0.02), (0.24, 0.035), (0.075, 0.07), (0.060, 0.11), (0.060, 0.62), (0.095, 0.64), (0.095, 0.70), (0.080, 0.74), (0.080, 1)], 40)
        for k in range(8):
            t = math.tau * k / 8
            stud("steel", (0.245 * math.cos(t), 0.245 * math.sin(t), 0.020), (0, 0, 1), 0.010)
        f.torus("steel", (0, 0, 0.30), (0, 0, 1), 0.24, 0.014, 48, 12)
        for a in (45, 135, 225, 315):
            t = math.radians(a)
            f.rod("steel", (0.05 * math.cos(t), 0.05 * math.sin(t), 0.30), (0.235 * math.cos(t), 0.235 * math.sin(t), 0.30), 0.009, 12)
        for s in SIDES:
            f.box("dark", (0, s * 0.15, 0.632), (0.44, 0.035, 0.030), 0.006, 2)
        f.box("dark", (0, 0, 0.655), (0.48, 0.49, 0.022), 0.010, 2)
        f.tube("steel", [(0.10, 0.24, 0.635), (0.12, 0.31, 0.635), (0.18, 0.335, 0.640)], 0.007, 10)
        f.lathe("plastic", (0.17, 0.332, 0.640), (0.235, 0.350, 0.642), [(0.010, 0), (0.014, 0.4), (0.013, 1)], 14)
        f.box("leather", (0.02, 0, 0.725), (0.54, 0.37, 0.125), 0.052, 4)
        for s in SIDES:
            f.box("leather", (0.02, s * 0.225, 0.740), (0.52, 0.100, 0.140), 0.045, 4)
        with f.turned((-0.25, 0, 0.78), "Y", -11):
            f.box("leather", (-0.068, 0, 0.345), (0.070, 0.47, 0.68), 0.034, 4)
            f.box("leather", (-0.098, 0, 0.375), (0.030, 0.36, 0.52), 0.014, 4)
            for z in (0.255, 0.375, 0.495):
                f.rod("rubber", (-0.1135, -0.165, z), (-0.1135, 0.165, z), 0.0022, 6)
            f.box("dark", (-0.106, 0, 0.082), (0.012, 0.30, 0.080), 0.005, 2)
            for s in SIDES:
                stud("steel", (-0.112, s * 0.125, 0.082), (-1, 0, 0), 0.009)
                f.tube("steel", [(0.05, s * 0.195, -0.128), (-0.06, s * 0.195, -0.128), (-0.110, s * 0.195, -0.06), (-0.112, s * 0.195, 0.10), (-0.104, s * 0.195, 0.20)], 0.013, 12)
                f.rod("steel", (-0.045, s * 0.085, 0.66), (-0.010, s * 0.085, 0.80), 0.008, 10)
            for z, h in ((0.16, 0.235), (0.40, 0.235)):
                f.box("leather", (0, 0, z), (0.115, 0.34, h), 0.048, 4)
                for s in SIDES:
                    f.box("leather", (0.012, s * 0.215, z), (0.130, 0.095, h), 0.044, 4)
            f.box("leather", (0.000, 0, 0.790), (0.105, 0.29, 0.155), 0.048, 4)
        for s in SIDES:
            f.tube("steel", f.curve([(-0.20, s * 0.265, 0.665), (-0.20, s * 0.318, 0.70), (-0.17, s * 0.326, 0.86), (-0.06, s * 0.326, 0.968), (0.18, s * 0.326, 0.978)], 6), 0.014, 12)
            f.box("leather", (0.05, s * 0.326, 1.010), (0.40, 0.076, 0.054), 0.025, 4)
        f.box("steel", (0.36, 0, 0.28), (0.13, 0.36, 0.016), 0.005)
        for k in range(5):
            f.box("rubber", (0.315 + 0.0225 * k, 0, 0.290), (0.010, 0.33, 0.006), 0.002, 1)
        for s in SIDES:
            f.rod("steel", (0.32, s * 0.15, 0.28), (0.10, s * 0.11, 0.64), 0.010, 12)


def seat(x, y, turn=0):
    with f.turned((x, y, FLOOR)):
        chair(0, 0, turn)


def doors(u0, u1, v0, v1, count):
    """latched access doors across a console's front, louvred here and there"""
    w = (u1 - u0) / count
    for k in range(count):
        u, v = u0 + w * (k + 0.5), (v0 + v1) / 2
        f.box("desk", (u, v, 0.004), (w - 0.03, v1 - v0 - 0.03, 0.016), 0.006, 2)
        for t in SIDES:
            f.lathe("steel", (u + w * 0.40, v + t * (v1 - v0) * 0.36, 0.010), (u + w * 0.40, v + t * (v1 - v0) * 0.36, 0.020), [(0.014, 0), (0.012, 1)], 12)
            f.box("steel", (u - w * 0.5 + 0.018, v + t * (v1 - v0) * 0.30, 0.012), (0.012, 0.07, 0.012), 0.004, 1)
        if k % 2 == 0:
            for j in range(6):
                f.box("dark", (u, v - 0.07 + 0.028 * j, 0.0125), (w * 0.55, 0.009, 0.004), 0.001, 1)


def telephone_set(u, v):
    f.box("grey", (u, v, 0.03), (0.15, 0.25, 0.06), 0.012, 2)
    tag(u, v + 0.10, 0.018, 0.0612)
    with f.wall((u, v - 0.015, 0.062), (0, 1, 0), (-1, 0, 0)):
        for x in (-0.06, 0.06):
            f.box("steel", (x, 0, 0.012), (0.018, 0.075, 0.024), 0.003)
        with f.turned((0, 0, 0.018)):
            handset("plastic")
    f.coil("plastic", [(u - 0.005, v - 0.125, 0.09), (u - 0.03, v - 0.46, 0.06), (u + 0.07, v - 0.50, 0.05), (u + 0.09, v - 0.14, 0.04)], turns=44)


def standpipes(u0, count, low, high):
    """a run of small-bore pipes up a bulkhead with a stop valve and a gauge on each"""
    for k in range(count):
        u, mat = u0 + 0.11 * k, ("steel", "blue", "steel", "green", "pipe")[k % 5]
        f.tube(mat, [(u, low, 0.05), (u, high, 0.05)], 0.013, 10)
        for v in np.arange(low + 0.3, high, 0.55):
            f.box("steel", (u, v, 0.03), (0.05, 0.022, 0.05), 0.005, 1)
        v = low + 0.62 + 0.19 * (k % 2)
        f.lathe("brass", (u, v, 0.04), (u, v, 0.12), [(0.024, 0), (0.026, 0.4), (0.012, 0.7), (0.010, 1)], 14)
        f.torus(("red", "blue", "green")[k % 3], (u, v, 0.118), (0, 0, 1), 0.036, 0.006, 20, 6)
        f.box("steel", (u, v, 0.118), (0.066, 0.008, 0.006), 0.002, 1)


def gauge(cell, u, v, r=0.10, mat="plastic"):
    f.lathe(mat, (u, v, 0.0), (u, v, 0.035), [(r * 1.18, 0), (r * 1.18, 0.7), (r * 1.10, 1), (r * 1.02, 1), (r * 1.02, 0.3)], 40)
    a, b, c, d = CELLS[cell]
    around = [(math.cos(t), math.sin(t)) for t in np.linspace(0, math.tau, 40, endpoint=False)]
    f.add("facing", [V((u + r * 1.03 * p, v + r * 1.03 * q, 0.016)) for p, q in around], [list(range(40))], [[((a + c) / 2 + 0.121 * p, (b + d) / 2 + 0.121 * q) for p, q in around]])
    for k in range(4):
        t = math.tau * (k + 0.5) / 4
        f.screw("steel", u + r * 1.14 * math.cos(t), v + r * 1.14 * math.sin(t), 0.029, 0.005)


def buttons(u, v, cols, rows, lit=0.25, pitch=0.030):
    for r in range(rows):
        for c in range(cols):
            mat = R.choice(("litGreen", "litAmber", "litRed", "litGreen", "litWhite")) if R.random() < lit else "keys"
            f.box(mat, (u + (c - (cols - 1) / 2) * pitch, v + (r - (rows - 1) / 2) * pitch, 0.010), (0.021, 0.019, 0.016), 0.004, 1)


def toggle(u, v, mat="steel"):
    f.rod("steel", (u, v, 0), (u, v, 0.008), 0.0105, 6, 0.001)
    t = pick([-1, 1]) * 0.009
    f.lathe(mat, (u, v, 0.006), (u, v + t, 0.036), [(0.0034, 0), (0.0038, 0.6), (0.0058, 0.88), (0.002, 1)], 8)


def knob(u, v, r=0.018, mat="plastic"):
    f.lathe(mat, (u, v, 0), (u, v, 0.026), [(r * 1.2, 0), (r * 1.2, 0.2), (r, 0.3), (r * 0.94, 0.9), (r * 0.7, 1)], 18)
    f.box("white", (u, v + r * 0.5, 0.0262), (0.0025, r * 0.8, 0.001), 0.0003, 1)


def lampholder(u, v, mat):
    f.rod("steel", (u, v, 0), (u, v, 0.006), 0.014, 14)
    f.lathe(mat, (u, v, 0.004), (u, v, 0.020), [(0.0105, 0), (0.0105, 0.45), (0.007, 0.88), (0.002, 1)], 14)


def panel(u, v, w, h, mat="desk", deep=0.02):
    """a screwed equipment face with its lifting handles"""
    f.box(mat, (u, v, -deep / 2 + 0.004), (w - 0.006, h - 0.006, deep), 0.004, 2)
    for s in SIDES:
        for t in SIDES:
            f.screw("steel", u + s * (w / 2 - 0.018), v + t * (h / 2 - 0.018), 0.004, 0.006)


def bank(u, v, w, h):
    """one face of small controls"""
    panel(u, v, w, h)
    style = R.randrange(4)
    cols, rows = max(int((w - 0.06) / 0.062), 1), max(int((h - 0.06) / 0.072), 1)
    for r in range(rows):
        for c in range(cols):
            x, y = u + (c - (cols - 1) / 2) * 0.062, v + (r - (rows - 1) / 2) * 0.072 - 0.006
            if style == 0:
                toggle(x, y)
            elif style == 1:
                lampholder(x, y, R.choice(("litGreen", "litGreen", "litAmber", "litWhite", "litRed"))) if r % 2 else toggle(x, y)
            elif style == 2:
                knob(x, y) if c % 2 == 0 else lampholder(x, y, R.choice(("litGreen", "litAmber")))
            else:
                f.box(R.choice(("litGreen", "litAmber", "litWhite", "keys", "keys", "keys")), (x, y, 0.010), (0.040, 0.032, 0.016), 0.004, 1)
            if r % 2 == 0 or style < 2:
                tag(x, y + 0.030, 0.0105, 0.0046)


def shell():
    for side in SIDES:
        wall_ = [V((x, side * HALF, h)) for x in (AFT, FORE) for h in (z(0), z(1.75))]
        f.add("liner", [wall_[0], wall_[2], wall_[3], wall_[1]], [[0, 1, 2, 3][::side]])
        curve = [V((0, side * (HALF - 1.25 * (1 - math.cos(a))), z(1.75) + 0.67 * math.sin(a))) for a in np.linspace(0, math.pi / 2, 9)]
        rows = [[p + AHEAD * x for x in (AFT, FORE)] for p in curve]
        sheet("liner", rows, (34, 0, z(1)), flip=True)
        for x in np.arange(AFT + 0.45, FORE, 0.92):
            ring = [V((x, side * (HALF - 0.05), z(h))) for h in (0.0, 0.6, 1.2, 1.75)] + [p + V((x, -side * 0.05, -0.04)) for p in curve[1:]]
            for a, b in zip(ring, ring[1:]):
                beam("frame", a, b + (b - a) * 0.12, 0.09, 0.09, 0.006)
            f.tube("frame", [p + V((0, -side * 0.055, -0.02)) for p in ring], 0.034, 6)
    f.add("floor", [V((x, y, z(0.002))) for x, y in ((AFT, -HALF), (FORE, -HALF), (FORE, HALF), (AFT, HALF))], [[0, 1, 2, 3]])
    f.add("ceiling", [V((x, y, z(TALL))) for x, y in ((AFT, -HALF), (FORE, -HALF), (FORE, HALF), (AFT, HALF))], [[3, 2, 1, 0]])
    f.add("liner", [V((AFT, y, h)) for y, h in ((-HALF, z(0)), (HALF, z(0)), (HALF, z(TALL)), (-HALF, z(TALL)))], [[0, 1, 2, 3]])
    y0, y1 = DOOR[0] - DOOR[1] / 2, DOOR[0] + DOOR[1] / 2
    for a, b, low, high in ((-HALF, y0, 0, TALL), (y1, HALF, 0, TALL), (y0, y1, DOOR[3], TALL)):
        f.box("liner", (FORE + 0.02, (a + b) / 2, z((low + high) / 2)), (0.04, b - a, high - low), 0.001, 1)
    f.box("dark", (AFT + 0.015, 0, z(0.06)), (0.03, 2 * HALF, 0.12), 0.008, 1)
    for a, b in ((-HALF, y0 - 0.05), (y1 + 0.05, HALF)):
        f.box("dark", (FORE - 0.015, (a + b) / 2, z(0.06)), (0.03, b - a, 0.12), 0.008, 1)


def doorway():
    """the way forward to the bridge ladder, framed round its opening"""
    middle, tall = (DOOR[2] + DOOR[3]) / 2, DOOR[3] - DOOR[2]
    with f.wall((FORE, DOOR[0], z(middle)), (0, -1, 0), UP):
        f.surround("frame", (0, 0, 0), DOOR[1] - 0.06, tall - 0.06, 0.10, [(0.0, -0.040), (0.0, 0.040), (0.008, 0.048), (0.052, 0.048), (0.060, 0.040), (0.060, 0.0)], 10)
        f.surround("rubber", (0, 0, 0), DOOR[1] - 0.04, tall - 0.04, 0.10, [(0.0, 0.046), (0.004, 0.056), (0.014, 0.056), (0.018, 0.046)], 10)
        for v in (-0.55, 0.0, 0.55):
            f.box("steel", (-DOOR[1] / 2 - 0.005, v, 0.052), (0.07, 0.05, 0.028), 0.008, 2)


def overhead():
    """pipes, valves, cable runs, ducting and lamps under the pressure hull"""
    f.box("duct", (33.6, 1.72, z(2.26)), (9.4, 0.46, 0.24), 0.03, 2)
    f.box("duct", (33.6, -1.92, z(2.27)), (9.4, 0.38, 0.22), 0.03, 2)
    for x in np.arange(29.6, 38.4, 1.18):
        for y, w in ((1.72, 0.50), (-1.92, 0.42)):
            f.box("duct", (x, y, z(2.26)), (0.05, w, 0.28), 0.008, 1)
    for x in (30.7, 33.1, 35.4, 37.4):
        for y, side in ((1.72, 1), (-1.92, 1)):
            f.box("dark", (x, y, z(2.137)), (0.42, 0.20, 0.012), 0.004, 1)
            for u in np.linspace(-0.17, 0.17, 7):
                f.box("steel", (x + u, y, z(2.130)), (0.028, 0.18, 0.010), 0.004, 1)
    runs = [(-1.42, 2.30, 0.045, "pipe"), (-1.30, 2.32, 0.028, "blue"), (-1.20, 2.31, 0.034, "pipe"), (-1.08, 2.33, 0.022, "green"), (-0.42, 2.34, 0.040, "lagging"), (-0.28, 2.35, 0.018, "steel"), (-0.21, 2.35, 0.018, "steel"), (0.42, 2.34, 0.032, "pipe"), (0.54, 2.35, 0.022, "orange"),
            (0.98, 2.31, 0.055, "lagging"), (1.14, 2.33, 0.030, "blue"), (1.25, 2.34, 0.020, "steel"), (2.22, 2.24, 0.060, "lagging"), (2.42, 2.22, 0.032, "pipe"), (2.56, 2.18, 0.028, "green"), (-2.36, 2.24, 0.050, "pipe"), (-2.52, 2.20, 0.030, "blue"), (-2.66, 2.15, 0.026, "steel")]
    for y, h, r, mat in runs:
        jog = R.uniform(30.5, 37.0)
        path = [(AFT, y, z(h)), (jog - 0.2, y, z(h)), (jog, y + 0.02, z(h - 0.012)), (jog + 0.2, y, z(h)), (FORE, y, z(h))]
        f.tube(mat, path, r, 12)
        for x in np.arange(29.3 + R.random() * 0.4, FORE - 0.1, 1.35):
            f.lathe(mat, (x - 0.035, y, z(h)), (x + 0.035, y, z(h)), [(r * 1.35, 0), (r * 1.35, 1)], 12)
            f.tube("steel", [V((x + 0.3, y - r * 1.2, z(TALL))), V((x + 0.3, y - r * 1.2, z(h))), V((x + 0.3, y, z(h) - r * 1.2)), V((x + 0.3, y + r * 1.2, z(h))), V((x + 0.3, y + r * 1.2, z(TALL)))], 0.005, 5)
    for x, y, h, r, mat in ((30.6, -1.42, 2.30, 0.085, "red"), (32.3, 0.98, 2.31, 0.095, "blue"), (33.9, -1.42, 2.30, 0.075, "green"), (35.4, 0.98, 2.31, 0.08, "red"), (36.6, -1.20, 2.31, 0.07, "blue"), (31.5, 2.42, 2.22, 0.07, "red"), (34.6, 2.42, 2.22, 0.07, "green"), (36.4, 2.42, 2.22, 0.08, "blue"), (33.0, -2.36, 2.24, 0.08, "red"), (35.8, -2.36, 2.24, 0.08, "green"), (37.5, 0.42, 2.34, 0.06, "red")):
        c = V((x, y, z(h)))
        f.lathe("brass", c - UP * 0.02, c - UP * 0.13, [(0.050, 0), (0.052, 0.3), (0.034, 0.45), (0.024, 0.7), (0.018, 1)], 16)
        f.rod("steel", c - UP * 0.12, c - UP * 0.19, 0.009, 10)
        f.torus(mat, c - UP * 0.18, UP, r, 0.0095, 30, 8)
        for a in (0.3, 0.3 + math.tau / 3, 0.3 + 2 * math.tau / 3):
            f.tube(mat, [c - UP * 0.18, c - UP * 0.18 + V((r * math.cos(a), r * math.sin(a), 0))], 0.006, 6)
    for y, h in ((-0.78, 2.33), (0.75, 2.35)):
        for s in SIDES:
            f.box("steel", (33.6, y + s * 0.13, z(h)), (9.6, 0.012, 0.05), 0.003, 1)
        for x in np.arange(29.2, 38.5, 0.45):
            f.box("steel", (x, y, z(h - 0.02)), (0.03, 0.26, 0.008), 0.002, 1)
        for k in range(9):
            r = R.uniform(0.008, 0.014)
            off = -0.10 + 0.025 * k
            f.tube("cable", [(x, y + off + 0.008 * math.sin(x * 1.7 + k), z(h) + 0.004 * math.sin(x * 2.3 + k)) for x in np.arange(AFT, FORE + 0.01, 0.35)], r, 7)
    for x in (30.0, 32.2, 34.5, 36.7):
        for y in (-2.62, -0.02, 2.88):
            if y == -0.02 and x > 31:
                y = 0.10
            h = 2.30 if abs(y) < 1 else 1.98
            tilt = 0 if abs(y) < 1 else math.copysign(38, y)
            with f.turned((x, y, z(h)), "X", -tilt):
                f.box("steel", (0, 0, 0.02), (0.78, 0.19, 0.07), 0.015, 2)
                f.box("lamp", (0, 0, -0.016), (0.70, 0.135, 0.03), 0.012, 2)
                for u in np.linspace(-0.28, 0.28, 5):
                    f.tube("steel", [V((u, -0.082, -0.01)), V((u, -0.06, -0.042)), V((u, 0.06, -0.042)), V((u, 0.082, -0.01))], 0.003, 5)
    for x0, y in ((30.4, -0.62), (33.4, 0.62)):
        f.tube("steel", [V((x0, y, z(2.40))), V((x0, y, z(2.14))), V((x0 + 0.05, y, z(2.10))), V((x0 + 2.2, y, z(2.10))), V((x0 + 2.25, y, z(2.14))), V((x0 + 2.25, y, z(2.40)))], 0.015, 10)
    for x, y in ((34.1, -1.02), (36.2, 1.42), (31.4, 1.42)):
        f.lathe("bone", (x, y, z(2.40)), (x, y, z(2.13)), [(0.03, 0), (0.03, 0.4), (0.075, 0.5), (0.10, 0.95), (0.092, 1), (0.02, 0.9)], 24)
    for x, y in ((35.2, -0.95), (33.6, 1.30)):
        f.cable("plastic", [(x, y, z(2.38)), (x + 0.02, y + 0.03, z(2.2)), (x - 0.01, y, z(2.02))], 0.005, 6, 6)
        f.box("plastic", (x - 0.01, y, z(1.97)), (0.05, 0.065, 0.11), 0.018, 2)


def yoke(mat, y):
    """the planesman's wheel on its column; the wheel's hub is its pivot"""
    hub = V((36.86, y, z(0.98)))
    f.lathe("dark", hub + V((0.52, 0, -0.10)), hub + V((0.02, 0, 0)), [(0.055, 0), (0.05, 0.1), (0.032, 0.15), (0.032, 1)], 20)
    with f.wall(hub, (0, -1, 0), V((0.19, 0, 0.98))):
        f.lathe(mat, (0, 0, -0.03), (0, 0, 0.045), [(0.05, 0), (0.062, 0.2), (0.060, 0.8), (0.045, 1), (0.002, 0.95)], 28)
        f.lathe("steel", (0, 0, 0.040), (0, 0, 0.047), [(0.026, 0), (0.024, 1)], 20)
        for s in SIDES:
            f.tube(mat, f.curve([(0.03 * s, -0.01, 0.0), (0.11 * s, -0.035, 0.0), (0.175 * s, -0.02, 0.0), (0.198 * s, 0.05, 0.006), (0.190 * s, 0.125, 0.012)], 7), 0.0165, 12)
            f.lathe(mat, (0.199 * s, 0.03, 0.005), (0.190 * s, 0.135, 0.013), [(0.018, 0), (0.0225, 0.12), (0.0205, 0.5), (0.0225, 0.9), (0.014, 1)], 16)
            f.rod("red" if s > 0 else "bone", (0.189 * s, 0.137, 0.012), (0.1885 * s, 0.147, 0.013), 0.009, 12)


def ship_control():
    """the planesmen's panel across the front, with the periscope picture over it"""
    y0, y1 = -1.95, 1.95
    with f.wall((FORE - 0.02, y0, z(0)), (-1, 0, 0), UP):
        f.prism("desk", [(0, 0), (0.62, 0), (0.62, 0.10), (0.74, 0.14), (1.06, 0.68), (1.06, 0.74), (0.72, 0.80), (0.46, 1.36), (0.40, 1.40), (0, 1.40)], 0, y1 - y0, 0.012, 2)
    face = V((0.26, 0, 0.56)).normalized()
    origin = V((FORE - 0.02 - 0.59 - 0.012, 0, z(1.08)))
    with f.wall(origin, (0, -1, 0), face):
        for u, cell in ((-0.98, "pilot"), (0.98, "helm")):
            f.box("dark", (u, 0.0, -0.01), (0.86, 0.56, 0.03), 0.012, 2)
            with f.wall((u, 0.0, 0.006), (1, 0, 0), (0, 1, 0)):
                screen(cell, 0, 0.0, 0.70, 0.46)
        panel(0, 0.0, 1.06, 0.56, "bench")
        gauge("depth", -0.35, 0.09, 0.135)
        gauge("heading", 0.0, 0.09, 0.135)
        gauge("speed", 0.35, 0.09, 0.135)
        gauge("rudder", -0.19, -0.185, 0.066)
        gauge("trim", 0.19, -0.185, 0.066)
        for u in (-0.42, 0.0, 0.42):
            buttons(u, -0.19, 3, 3, 0.45, 0.032)
        for s in SIDES:
            bank(1.66 * s, 0.0, 0.44, 0.54)
    ledge = V((0.34, 0, 0.06)).normalized()
    with f.wall((FORE - 0.02 - 0.89, 0, z(0.782)), (0, -1, 0), ledge):
        for u in (-0.98, 0.98):
            buttons(u + 0.34, 0.0, 5, 5, 0.3, 0.034)
            buttons(u - 0.34, 0.0, 5, 5, 0.3, 0.034)
        f.box("bench", (0, 0, 0.004), (0.50, 0.24, 0.02), 0.01, 2)
        for u in (-0.15, 0.15):
            f.box("dark", (u, 0.0, 0.012), (0.03, 0.18, 0.006), 0.002, 1)
            f.box("steel", (u, 0.03, 0.05), (0.012, 0.014, 0.09), 0.003, 1)
            f.rod("red" if u > 0 else "plastic", (u - 0.045, 0.03, 0.10), (u + 0.045, 0.03, 0.10), 0.016, 14)
    with f.wall((FORE - 0.02 - 0.90, 0, z(0.41)), (0, -1, 0), V((-0.32, 0, 0.54))):
        doors(-1.9, 1.9, -0.27, 0.27, 6)
    for y in (0.98, -0.98):
        yoke("yokeport" if y > 0 else "yokestar", y)
        seat(35.95, y)
        for s in SIDES:
            f.box("rubber", (37.62, y + 0.16 * s, z(0.24)), (0.03, 0.13, 0.24), 0.010, 1)
            f.tube("steel", [V((37.64, y + 0.16 * s, z(0.24))), V((37.80, y + 0.16 * s, z(0.24))), V((38.05, y + 0.16 * s, z(0.32)))], 0.016, 8)
    seat(34.85, 1.55)
    with f.wall((FORE - 0.05, 0, z(1.80)), (0, -1, 0), V((-0.16, 0, 0.98))):
        f.box("dark", (0, 0, 0.03), (1.30, 0.78, 0.09), 0.02, 2)
        with f.wall((0, 0.0, 0.078), (1, 0, 0), (0, 1, 0)):
            screen("scope", 0, 0, 1.18, 0.66)
        for s, cell in ((-1, "sonar"), (1, "chart")):
            f.box("dark", (1.17 * s, -0.02, 0.03), (0.86, 0.62, 0.09), 0.02, 2)
            with f.wall((1.17 * s, -0.02, 0.078), (1, 0, 0), (0, 1, 0)):
                screen(cell, 0, 0, 0.76, 0.52)
    with f.wall((FORE, 0, z(0)), (0, -1, 0), UP):
        for u in (-1.92, 1.92):
            panel(u, 1.80, 0.50, 0.62, "bench")
            gauge("clock" if u > 0 else "depth", u, 1.92, 0.115, "brass")
            for c in range(3):
                lampholder(u - 0.10 + 0.10 * c, 1.62, ("litGreen", "litAmber", "litRed")[c])
                tag(u - 0.10 + 0.10 * c, 1.585, 0.016, 0.005)
        for u, v, w, h in ((-2.62, 1.30, 0.74, 0.70), (-2.62, 0.52, 0.74, 0.72)):
            f.box("desk", (u, v, 0.09), (w, h, 0.18), 0.015, 2)
            with f.wall((u, v, 0.182), (1, 0, 0), (0, 1, 0)):
                bank(0, 0, w - 0.03, h - 0.03)
        telephone_set(-3.24, 1.50)
        telephone_set(3.24, 1.50)
        standpipes(-3.86, 5, 0.12, 2.0)
        standpipes(3.42, 5, 0.12, 2.0)
        for u in (-3.24, 3.24):
            f.box("yellow", (u, 0.78, 0.08), (0.17, 0.15, 0.15), 0.02, 4)
            f.lathe("yellow", (u, 0.78, 0.15), (u, 0.78, 0.20), [(0.062, 0), (0.078, 0.8), (0.078, 1), (0.066, 0.7), (0.002, 0.4)], 28)


def ballast_control():
    """the ballast panel along the port side, with the two emergency blow handles above it"""
    x0, x1, y = 32.6, 37.35, HALF - 0.08
    with f.wall(((x0 + x1) / 2, y - 0.81, z(0.42)), (1, 0, 0), V((0, -0.22, 0.60))):
        doors(-2.3, 2.3, -0.27, 0.27, 7)
    with f.wall((x1, y, z(0)), (0, -1, 0), UP):
        f.prism("desk", [(0, 0), (0.62, 0), (0.62, 0.09), (0.70, 0.12), (0.92, 0.72), (0.92, 0.78), (0.64, 0.84), (0.46, 1.74), (0.40, 1.78), (0, 1.78)], 0, x1 - x0, 0.012, 2)
    up = V((0, 0.18, 0.90)).normalized()
    middle = V(((x0 + x1) / 2, y - 0.56, z(1.29)))
    with f.wall(middle, (1, 0, 0), up):
        f.box("bench", (0, 0, 0.0), (4.62, 0.86, 0.02), 0.006, 2)
        with f.wall((0, 0.02, 0.014), (1, 0, 0), (0, 1, 0)):
            screen("ballast", 0, 0, 1.06, 0.70)
        for u, cell in ((-1.02, "plant"), (1.02, "ballast")):
            with f.wall((u, 0.12, 0.014), (1, 0, 0), (0, 1, 0)):
                screen(cell, 0, 0, 0.62, 0.42)
            buttons(u, -0.27, 14, 5, 0.42, 0.040)
        for s in SIDES:
            for k in range(2):
                bank(s * (1.62 + 0.46 * k), 0.21, 0.44, 0.40)
                bank(s * (1.62 + 0.46 * k), -0.21, 0.44, 0.40)
    with f.wall((middle.x, y - 0.775, z(0.822)), (1, 0, 0), V((0, 0.28, 0.06))):
        for u in np.arange(-2.1, 2.2, 0.60):
            buttons(u, 0.0, 13, 5, 0.25, 0.034)
    for k, s in enumerate(SIDES):
        c = V((middle.x + 0.42 * s, y - 0.44, z(1.95)))
        f.box("steel", c + V((0, 0.10, 0.02)), (0.20, 0.24, 0.16), 0.02, 2)
        f.lathe("brass", c + V((0, -0.01, 0.04)), c + V((0, -0.10, 0.0)), [(0.045, 0), (0.045, 0.6), (0.030, 1)], 18)
        f.tube("steel", [c + V((0, -0.08, 0.0)), c + V((0, -0.12, -0.05)), c + V((0, -0.13, -0.16))], 0.014, 10)
        f.lathe("red", c + V((-0.075, -0.13, -0.17)), c + V((0.075, -0.13, -0.17)), [(0.017, 0), (0.022, 0.1), (0.022, 0.9), (0.017, 1)], 16)
        f.tube("pipe", [c + V((0, 0.12, 0.08)), c + V((0, 0.14, 0.22)), c + V((0, 0.02, 0.34))], 0.030, 12)
    for x in (33.6, 36.3):
        seat(x, y - 1.45, 90)


def attack_consoles():
    """the tracking consoles along the starboard side"""
    y = 0.10 - HALF
    for k in range(5):
        x = 32.55 + 1.12 * k
        with f.wall((x - 0.54, y, z(0)), (0, 1, 0), UP):
            f.prism("desk", [(0, 0), (0.60, 0), (0.60, 0.09), (0.66, 0.12), (0.66, 0.68), (0.96, 0.72), (0.96, 0.77), (0.60, 0.81), (0.50, 1.24), (0.62, 1.28), (0.52, 1.76), (0.46, 1.80), (0, 1.80)], 0, 1.08, 0.012, 2)
        with f.wall((x, y + 0.66, z(0.40)), (-1, 0, 0), UP):
            doors(-0.52, 0.52, -0.26, 0.26, 2)
        with f.wall((x, y + 0.545, z(1.03)), (-1, 0, 0), V((0, -0.10, 0.43))):
            screen(("sonar", "fire", "chart", "fire", "sonar")[k], 0, 0, 0.60, 0.36)
            buttons(0.43, 0, 3, 8, 0.4, 0.034)
            buttons(-0.43, 0, 3, 8, 0.4, 0.034)
        with f.wall((x, y + 0.575, z(1.52)), (-1, 0, 0), V((0, -0.10, 0.48))):
            screen(("fire", "sonar", "sonar", "chart", "fire")[k], 0, 0, 0.60, 0.38)
            for s in SIDES:
                for r in range(4):
                    knob(0.44 * s, -0.15 + 0.10 * r, 0.016)
        with f.wall((x, y + 0.80, z(0.797)), (-1, 0, 0), V((0, -0.36, 0.04))):
            f.box("plastic", (-0.10, 0.0, 0.008), (0.46, 0.17, 0.02), 0.008, 2)
            for r in range(5):
                for c in range(14):
                    f.box("keys", (-0.30 + c * 0.0305, -0.064 + r * 0.032, 0.022), (0.025, 0.026, 0.010), 0.004, 1)
            f.lathe("plastic", (0.30, 0.0, 0.0), (0.30, 0.0, 0.02), [(0.075, 0), (0.07, 1)], 24)
            f.lathe("red", (0.30, 0.0, 0.012), (0.30, 0.0, 0.046), [(0.036, 0), (0.034, 0.4), (0.018, 0.85), (0.002, 1)], 20)
        f.box("desk", (x, y + 0.24, z(1.98)), (1.06, 0.46, 0.30), 0.02, 2)
        with f.wall((x, y + 0.475, z(1.98)), (-1, 0, 0), UP):
            bank(0, 0, 0.98, 0.24)
        if k in (0, 2):
            seat(x, y + 1.46, -90)


def periscopes():
    """the two barrels on their raised stand abaft the watch officer"""
    f.box("bench", (32.1, 0, z(CONN / 2)), (3.5, 2.3, CONN), 0.02, 2)
    f.box("floor", (32.1, 0, z(CONN)), (3.42, 2.22, 0.012), 0.004, 1)
    edge = rounded([(30.36, -1.14, 0.05), (33.84, -1.14, 0.05), (33.84, 1.14, 0.05), (30.36, 1.14, 0.05)], 4)
    f.tube("brass", [V((p.x, p.y, z(CONN + 0.004))) for p in edge], 0.014, 8, closed=True)
    for s in SIDES:
        pts = [V((x, s * 1.06, z(CONN))) for x in (30.5, 31.6, 32.7)]
        for p in pts:
            f.tube("steel", [p, p + UP * 0.95], 0.019, 10)
        f.tube("steel", [pts[0] + UP * 0.95, pts[-1] + UP * 0.95], 0.021, 10)
        f.tube("steel", [pts[0] + UP * 0.5, pts[-1] + UP * 0.5], 0.014, 8)
    for x, y, r in ((31.85, 0.42, 0.125), (30.95, -0.40, 0.150)):
        f.lathe("barrel", (x, y, z(CONN)), (x, y, z(TALL)), [(r, 0), (r, 1)], 48)
        f.lathe("steel", (x, y, z(CONN)), (x, y, z(CONN + 0.05)), [(r + 0.07, 0), (r + 0.07, 0.6), (r + 0.02, 1)], 40)
        f.lathe("steel", (x, y, z(TALL)), (x, y, z(TALL - 0.12)), [(r + 0.10, 0), (r + 0.10, 0.5), (r + 0.03, 1)], 40)
        f.torus("yellow", (x, y, z(2.06)), UP, r + 0.16, 0.014, 48, 10)
        for a in np.linspace(0, math.tau, 6, endpoint=False):
            f.tube("steel", [V((x + (r + 0.05) * math.cos(a), y + (r + 0.05) * math.sin(a), z(TALL - 0.09))), V((x + (r + 0.16) * math.cos(a), y + (r + 0.16) * math.sin(a), z(2.06)))], 0.006, 6)
        with f.wall((x, y, z(1.52)), (0, -1, 0), UP):
            f.box("dark", (0, 0.03, 0.0), (0.36, 0.40, 0.34), 0.05, 4)
            f.lathe("plastic", (0.032, 0.06, 0.16), (0.032, 0.06, 0.25), [(0.040, 0), (0.040, 0.3), (0.028, 0.5), (0.036, 1), (0.024, 0.9)], 22)
            f.lathe("rubber", (0.032, 0.06, 0.24), (0.032, 0.06, 0.30), [(0.034, 0), (0.044, 0.7), (0.040, 1), (0.022, 0.7)], 22)
            for s in SIDES:
                f.lathe("steel", (0.18 * s, -0.10, 0.0), (0.24 * s, -0.10, 0.0), [(0.045, 0), (0.04, 1)], 18)
                f.tube("steel", [V((0.22 * s, -0.10, 0.0)), V((0.30 * s, -0.10, 0.02)), V((0.44 * s, -0.10, 0.05))], 0.015, 10)
                f.lathe("rubber", (0.32 * s, -0.10, 0.025), (0.46 * s, -0.10, 0.055), [(0.020, 0), (0.024, 0.1), (0.022, 0.5), (0.024, 0.9), (0.016, 1)], 18)
            for u in (-0.10, 0.10):
                f.lathe("steel", (u, -0.16, 0.16), (u, -0.16, 0.195), [(0.022, 0), (0.020, 1)], 18)
            f.box("bench", (-0.09, 0.15, 0.16), (0.13, 0.10, 0.05), 0.01, 2)
            f.box("litGreen", (-0.09, 0.15, 0.186), (0.10, 0.03, 0.004), 0.001, 1)

        for low, high, wide in ((1.20, 1.36, 0.045), (1.74, 1.88, 0.040)):
            f.lathe("steel", (x, y, z(low)), (x, y, z(high)), [(r, 0), (r + wide * 0.7, 0.04), (r + wide, 0.14), (r + wide, 0.40), (r + wide * 0.55, 0.46), (r + wide * 0.55, 0.54), (r + wide, 0.60), (r + wide, 0.86), (r + wide * 0.7, 0.96), (r, 1)], 56)
            for a in np.linspace(0, math.tau, 8, endpoint=False):
                c, d = math.cos(a + 0.2), math.sin(a + 0.2)
                for v in (0.27, 0.73):
                    stud("dark", (x + (r + wide - 0.002) * c, y + (r + wide - 0.002) * d, z(low + (high - low) * v)), (c, d, 0), 0.009)
        with f.wall((x + 0.17, y, z(1.55)), (0, 1, 0), UP):
            f.box("grey", (0, 0.02, 0.002), (0.27, 0.27, 0.018), 0.008, 2)
            for u, v in ((-0.118, -0.098), (0.118, -0.098), (-0.118, 0.138), (0.118, 0.138)):
                f.hexbolt("steel", u, v, 0.011, 0.007)
            f.lathe("plastic", (-0.055, 0.075, 0.010), (-0.055, 0.075, 0.034), [(0.046, 0), (0.046, 0.7), (0.040, 1), (0.036, 1), (0.036, 0.4)], 32)
            f.lathe("facing", (-0.055, 0.075, 0.016), (-0.055, 0.075, 0.020), [(0.037, 0), (0.0002, 0.2)], 32)
            f.box("bone", (-0.055, 0.092, 0.0195), (0.003, 0.026, 0.001), 0.0004, 1)
            for v in (0.098, 0.052):
                f.lathe("dark", (0.062, v, 0.010), (0.062, v, 0.034), [(0.020, 0), (0.020, 0.25), (0.015, 0.3), (0.013, 1), (0.0002, 1)], 20)
                f.box("bone", (0.062, v + 0.007, 0.0345), (0.002, 0.009, 0.001), 0.0003, 1)
                tag(0.062, v - 0.026, 0.010, 0.0115)
            for k, colour in enumerate(("litGreen", "litAmber", "litGreen", "litRed")):
                f.lathe("dark", (-0.085 + 0.032 * k, -0.018, 0.010), (-0.085 + 0.032 * k, -0.018, 0.017), [(0.009, 0), (0.009, 1), (0.007, 1)], 16)
                f.lathe(colour, (-0.085 + 0.032 * k, -0.018, 0.012), (-0.085 + 0.032 * k, -0.018, 0.021), [(0.0066, 0), (0.006, 0.6), (0.0002, 1)], 14)
            tag(-0.035, -0.062, 0.018, 0.0115)
            for u in (0.045, 0.075, 0.100):
                f.lathe("steel", (u, -0.065, 0.010), (u, -0.065, 0.020), [(0.008, 0), (0.008, 1)], 12)
                f.rod("steel", (u, -0.065, 0.018), (u, -0.058, 0.040), 0.0032, 10)
            for u in (-0.10, 0.02, 0.085):
                f.lathe("dark", (u, -0.150, 0.0), (u, -0.205, 0.0), [(0.017, 0), (0.017, 0.5), (0.012, 0.6), (0.010, 1)], 16)
                f.cable("cable", [(u, -0.195, 0.0), (u, -0.29, -0.004), (u * 0.8, -0.40, -0.012), (u * 0.55, -0.62, -0.040), (u * 0.55, -1.30, -0.040)], 0.0075, 6, 10)
        for t in SIDES:
            with f.wall((x, y + t * 0.18, z(1.60)), (-t, 0, 0), UP):
                f.box("grey", (0, 0.055, 0.001), (0.22, 0.15, 0.012), 0.006, 2)
                for u, v in ((-0.095, -0.005), (0.095, -0.005), (-0.095, 0.115), (0.095, 0.115)):
                    f.hexbolt("steel", u, v, 0.007, 0.006)
                f.lathe("dark", (0, 0.055, 0.007), (0, 0.055, 0.040), [(0.036, 0), (0.036, 0.2), (0.030, 0.3), (0.028, 1), (0.0002, 1)], 28)
                f.rod("steel", (0, 0.055, 0.034), (0.028, 0.055, 0.052), 0.004, 10)


def plotting():
    """chart tables and lockers abaft the periscopes"""
    for side in SIDES:
        y = side * (HALF - 0.62)
        f.box("desk", (30.4, y, z(0.44)), (2.5, 1.04, 0.86), 0.02, 2)
        f.box("timber", (30.4, y, z(0.90)), (2.6, 1.14, 0.05), 0.02, 2)
        with f.wall((30.2, y, z(0.9265)), (0, -side, 0), (side, 0, 0)):
            printed("paper", (0, 0, 0), 0.94, 0.70)
            f.box("steel", (0.10, -0.46, 0.006), (0.46, 0.045, 0.004), 0.001, 1)
            f.box("yellow", (0.30, 0.48, 0.006), (0.14, 0.012, 0.010), 0.003, 1)
        for k in range(4):
            f.box("bench", (30.4, y - side * 0.53, z(0.13 + 0.19 * k)), (2.3, 0.02, 0.165), 0.006, 1)
            f.rod("steel", (30.2, y - side * 0.555, z(0.14 + 0.19 * k)), (30.6, y - side * 0.555, z(0.14 + 0.19 * k)), 0.009, 8)
        mug(V((31.25, y - side * 0.2, z(0.925))))
        with f.wall((30.4, side * (HALF - 0.10), z(1.42)), (side, 0, 0), UP):
            f.box("bench", (0, 0, 0.08), (2.4, 0.62, 0.20), 0.02, 2)
            for u, cell in ((-0.72, "chart"), (0.06, "sonar")):
                with f.wall((u, 0, 0.182), (1, 0, 0), (0, 1, 0)):
                    screen(cell, 0, 0, 0.62, 0.42)
            with f.wall((0.80, 0, 0.182), (1, 0, 0), (0, 1, 0)):
                bank(0, 0, 0.66, 0.54)
    with f.wall((AFT, 0, z(0)), (0, 1, 0), UP):
        for u in (-1.75, 1.75):
            path = rounded([(u - 0.42, 0.14, 0.16), (u + 0.42, 0.14, 0.16), (u + 0.42, 1.98, 0.16), (u - 0.42, 1.98, 0.16)], 7)
            f.prism("frame", path, 0.0, 0.05, 0.012, 2)
            f.tube("rubber", [V((p.x, p.y, 0.05)) for p in path], 0.014, 6, closed=True)
            for v in (0.45, 1.65):
                f.box("steel", (u - 0.42, v, 0.05), (0.14, 0.09, 0.05), 0.012, 2)
            f.lathe("steel", (u + 0.27, 1.05, 0.05), (u + 0.27, 1.05, 0.11), [(0.03, 0), (0.024, 1)], 16)
            f.box("steel", (u + 0.20, 1.05, 0.12), (0.20, 0.032, 0.022), 0.009, 2)
        for u, v, w, h in ((-0.82, 1.38, 0.62, 0.90), (0.0, 1.38, 0.86, 0.90), (0.82, 1.38, 0.62, 0.90), (-0.45, 0.48, 0.80, 0.74), (0.45, 0.48, 0.80, 0.74)):
            f.box("desk", (u, v, 0.12), (w - 0.02, h - 0.02, 0.24), 0.015, 2)
            with f.wall((u, v, 0.242), (1, 0, 0), (0, 1, 0)):
                bank(0, 0, w - 0.05, h - 0.05)
        for u in (-2.75, 2.75):
            with f.wall((u, 0.80, 0.0), (1, 0, 0), (0, 1, 0)):
                f.lathe("red", (0, -0.25, 0.10), (0, 0.27, 0.10), [(0.045, 0), (0.070, 0.05), (0.070, 0.82), (0.045, 0.94), (0.024, 1)], 28)
                f.rod("brass", (0, 0.27, 0.10), (0, 0.33, 0.10), 0.022, 14)
                f.box("steel", (0.035, 0.345, 0.10), (0.13, 0.014, 0.024), 0.004, 1)
                f.cable("rubber", [(-0.02, 0.30, 0.11), (-0.10, 0.25, 0.14), (-0.10, 0.0, 0.15), (-0.09, -0.18, 0.14)], 0.011, 8, 10)
                for v in (-0.12, 0.13):
                    f.torus("steel", (0, v, 0.10), (0, 1, 0), 0.0725, 0.005, 32, 6)


PARTS = (shell, doorway, overhead, ship_control, ballast_control, attack_consoles, periscopes, plotting)
VIEWS = {"scopes": ((33.35, 0.15, z(1.75)), (31.0, 0.05, z(1.45)), 28), "chair": ((34.6, 0.2, z(1.55)), (36.4, 0.95, z(0.75)), 34), "conn": ((33.45, 0, z(CONN + 1.70)), (38.6, 0, z(1.30)), 20), "port": ((33.2, -1.0, z(1.8)), (36.0, 4.0, z(1.1)), 20), "starboard": ((33.2, 1.0, z(1.8)), (36.0, -4.0, z(1.1)), 20), "aft": ((36.6, 0.0, z(1.75)), (29.0, 0.1, z(1.2)), 20), "panel": ((36.0, 0.0, z(1.45)), (38.4, 0, z(1.15)), 24)}


def picture_it(names):
    assemble("submarine-room", PARTS, COLOURS, {})
    use_gpu(48)
    scene = bpy.context.scene
    scene.view_settings.view_transform = "AgX"
    scene.world = bpy.data.worlds.new("sky")
    bpy.data.materials["lamp"].node_tree.nodes["Principled BSDF"].inputs["Emission Strength"].default_value = 14
    for name in names:
        look(f"sr-{name}", *VIEWS[name], (1200, 760), 0.4)


if __name__ == "__main__":
    mode = sys.argv[sys.argv.index("--") + 1]
    if mode == "look":
        picture_it(sys.argv[sys.argv.index("--") + 2:] or list(VIEWS))
    else:
        room.walls = {}
        bake("submarine-room", PARTS, mode, {}, [], COLOURS, {}, samples=200)
