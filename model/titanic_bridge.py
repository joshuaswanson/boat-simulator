"""Builds the enclosed middle of Titanic's navigating bridge, after the photograph of Olympic's, and writes /tmp/lv1/titanic-bridge-raw.glb and its light.
Run: blender -b --factory-startup --python titanic_bridge.py -- look|draft|final [views]"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from titanic import *

FLOOR = BOAT + sheer(75) + 0.14
TALL, HALF_WIDE, SKIN = 2.55, 7.2, 0.13
SILL, HEAD, PITCH, OPENING = 1.16, 2.20, 1.56, 1.14
WINDOWS = [PITCH * (k - 4) for k in range(9)]
WHEEL = V((74.45, 0, FLOOR + 1.18))
CELLS = {"engine": (0, 0.5), "docking": (0.5, 0.5), "helm": (0, 0), "compass": (0.5, 0)}
COLOURS.update({
    "boards": ((0.78, 0.77, 0.72), 0.45), "ceiling": ((0.80, 0.79, 0.75), 0.5), "enamel": ((0.80, 0.79, 0.75), 0.35), "mahogany": ((0.075, 0.022, 0.011), 0.3), "grating": ((0.20, 0.10, 0.045), 0.6),
    "facing": ((0.7, 0.68, 0.6), 0.4), "indoors": ((0.42, 0.31, 0.19), 0.6), "bezel": ((0.70, 0.46, 0.16), 0.25, 1.0),
})
z = lambda h: FLOOR + h


def disc(cell, r, height, n=48):
    """a printed dial lying in the present frame"""
    u, v = CELLS[cell]
    ring = [(math.cos(a), math.sin(a)) for a in np.linspace(0, math.tau, n, endpoint=False)]
    f.add("facing", [V((r * x, r * y, height)) for x, y in ring], [list(range(n))], [[(u + 0.25 + 0.2375 * x, v + 0.25 + 0.2375 * y) for x, y in ring]])


def framed_by(mat, x, y, w, h, profile):
    """carries (outward, height) pairs round a square-cornered opening"""
    m = len(profile)
    verts = [V((x + sx * (w / 2 + o), y + sy * (h / 2 + o), up)) for sx, sy in ((1, 1), (-1, 1), (-1, -1), (1, -1)) for o, up in profile]
    f.add(mat, verts, [[i * m + k, (i + 1) % 4 * m + k, (i + 1) % 4 * m + k + 1, i * m + k + 1] for i in range(4) for k in range(m - 1)])


def front_line(back, n=61, reach=HALF_WIDE):
    return [V((front_at(y) - back, y)) for y in np.linspace(-reach, reach, n)]


def at_window(y, back):
    """a frame on the inner face of the front, centred on a window, looking aft"""
    way = V((front_at(y + 0.3) - front_at(y - 0.3), 0.6, 0)).normalized()
    return f.wall((front_at(y) - back, y, FLOOR), -way, (0, 0, 1))


def floor_and_roof():
    ys = np.linspace(-HALF_WIDE, HALF_WIDE, 37)
    span = lambda back, h, inset: [[V((back, y, z(h))) for y in ys], [V((front_at(y) - inset, y, z(h))) for y in ys]]
    sheet("indoors", span(66.6, 0.02, SKIN), (70, 0, z(-300)))
    sheet("roof", span(66.6, TALL + 0.14, -0.12), (70, 0, z(-300)))
    sheet("ceiling", span(66.6, TALL, 0.0), (70, 0, z(300)))
    brim = [V((front_at(y) + 0.12, y)) for y in ys] + [V((66.6, HALF_WIDE)), V((66.6, -HALF_WIDE))]
    sheet("white", [[V((*p, z(TALL + h))) for p in brim] for h in (0, 0.14)], (71, 0, z(TALL)), closed=True)
    sheet("white", [[V((front_at(y) + d, y, z(TALL))) for y in ys] for d in (0.12, -0.02)], (77, 0, z(300)))
    for x in np.arange(67.4, 76.8, 1.15):
        f.box("enamel", (x, 0, z(TALL - 0.07)), (0.085, 2 * HALF_WIDE - 0.1, 0.14), 0.012, 2)
    for y in (-4.7, -2.35, 2.35, 4.7):
        f.box("enamel", (0.5 * (66.7 + front_at(y) - SKIN), y, z(TALL - 0.10)), (front_at(y) - SKIN - 66.7, 0.11, 0.20), 0.014, 2)


def front():
    outer, inner = front_line(0.0), front_line(SKIN)
    for line, mat, low, ref in ((outer, "white", -0.6, (60, 0, z(1))), (inner, "boards", 0.0, (90, 0, z(1)))):
        wall = Skin(line, line, z(low), z(TALL), closed=False)
        gaps = [(wall.find(front_at(y - OPENING / 2), y - OPENING / 2), wall.find(front_at(y + OPENING / 2), y + OPENING / 2), z(SILL), z(HEAD)) for y in WINDOWS]
        wall.wall(mat, ref, gaps, step=0.4)
    for y in WINDOWS:
        with at_window(y, SKIN):
            w, h, mid = OPENING / 2, (HEAD - SILL) / 2, (SILL + HEAD) / 2
            framed_by("mahogany", 0, mid, 2 * w, 2 * h, [(0.085, 0.0), (0.085, 0.022), (0.075, 0.032), (0.012, 0.032), (0.0, 0.024), (0.0, -SKIN)])
            framed_by("mahogany", 0, mid, 2 * w - 0.10, 2 * h - 0.10, [(0.052, -0.045), (0.004, -0.045), (0.0, -0.052), (0.0, -0.085)])
            f.quad("windscreen", (0, mid, -0.068), 2 * w - 0.09, 2 * h - 0.09)
            f.box("mahogany", (0, SILL - 0.105, 0.035), (2 * w + 0.24, 0.035, 0.12), 0.008, 2)
            for d in (-0.32, 0.32):
                f.lathe("brass", (d, SILL + 0.075, -0.045), (d, SILL + 0.075, -0.020), [(0.018, 0), (0.018, 0.4), (0.008, 0.5), (0.010, 1)], 14)
            f.box("mahogany", (0, 0.60, 0.012), (1.24, 0.80, 0.03), 0.006, 2)
            framed_by("mahogany", 0, 0.60, 1.04, 0.60, [(o, up + 0.027) for o, up in [(0.10, 0.0), (0.10, 0.018), (0.012, 0.018), (0.0, 0.0)]])
    for k in range(10):
        y = PITCH * (k - 4.5)
        with at_window(y, SKIN):
            f.box("enamel", (0, TALL / 2, 0.018), (0.12, TALL, 0.05), 0.010, 2)
    for h, d, tall in ((0.075, 0.06, 0.15), (0.165, 0.045, 0.03), (TALL - 0.17, 0.03, 0.10)):
        run = [front_line(SKIN + a, 41) for a in (0, d)]
        sheet("enamel", [[V((*p, z(v))) for p in run[i]] for i, v in ((0, h + tall / 2), (1, h + tall / 2 - 0.012), (1, h - tall / 2), (0, h - tall / 2))], (90, 0, z(h)))
    f.tube("enamel", [V((*p, z(2.30))) for p in front_line(SKIN + 0.02, 41)], 0.013, 8)
    f.tube("enamel", [V((*p, z(2.335))) for p in front_line(SKIN + 0.018, 41)], 0.009, 8)
    for y in (PITCH * 0.5, PITCH * -0.5):
        for h in (1.62, 1.80):
            with at_window(y, SKIN + 0.04):
                f.lathe("brass", (0, h, 0), (0, h, 0.05), [(0.045, 0), (0.045, 0.3), (0.036, 0.4), (0.040, 0.8), (0.02, 1)], 24)


def sides():
    for side in SIDES:
        fore = front_at(HALF_WIDE) - SKIN
        for y, ref in ((side * HALF_WIDE, 0), (side * (HALF_WIDE - 0.09), side * 40)):
            sheet("white" if ref == 0 else "boards", [[V((x, y, z(h))) for x in (73.5, 75, fore + 0.12)] for h in (0, TALL)], (75, ref, z(1)))
        f.box("enamel", (73.48, side * (HALF_WIDE - 0.045), z(TALL / 2)), (0.12, 0.14, TALL), 0.012, 2)
        f.box("enamel", (75.1, side * (HALF_WIDE - 0.12), z(0.075)), (fore - 73.5, 0.06, 0.15), 0.01, 2)
        f.box("mahogany", (75.1, side * (HALF_WIDE - 0.13), z(1.12)), (fore - 73.6, 0.07, 0.05), 0.012, 2)
        f.lathe("iron", (74.0, side * 1.95, z(0.02)), (74.0, side * 1.95, z(TALL - 0.14)), [(0.10, 0), (0.10, 0.006), (0.055, 0.014), (0.042, 0.03), (0.042, 0.97), (0.055, 0.985), (0.09, 0.99), (0.09, 1)], 28)
    y = HALF_WIDE - 0.40
    f.box("mahogany", (75.2, y, z(1.02)), (1.10, 0.56, 0.035), 0.010, 2)
    for x in (74.75, 75.65):
        f.tube("mahogany", [V((x, y + 0.27, z(0.52))), V((x, y - 0.20, z(1.0)))], 0.020, 8)
    f.box("facing", (75.2, y - 0.02, z(1.040)), (0.62, 0.40, 0.004), 0.001, 1)


def telegraph(y, cell):
    x = front_at(y) - 1.12
    base = V((x, y, z(0.02)))
    f.lathe("iron", base, base + V((0, 0, 0.055)), [(0.255, 0), (0.262, 0.2), (0.262, 0.8), (0.245, 1)], 48)
    f.lathe("enamel", base + V((0, 0, 0.05)), base + V((0, 0, 0.94)), [(0.232, 0), (0.228, 0.025), (0.196, 0.055), (0.158, 0.11), (0.130, 0.19), (0.112, 0.32), (0.100, 0.55), (0.092, 0.80), (0.092, 0.90), (0.118, 0.93), (0.124, 0.965), (0.112, 1)], 48)
    for k in range(6):
        a = math.tau * k / 6
        f.lathe("brass", base + V((0.225 * math.cos(a), 0.225 * math.sin(a), 0.052)), base + V((0.225 * math.cos(a), 0.225 * math.sin(a), 0.072)), [(0.014, 0), (0.014, 0.6), (0.008, 1)], 8)
    c = V((x, y, z(1.20)))
    across = V((0, 1, 0))
    f.lathe("brass", c - V((0, 0, 0.27)), c - V((0, 0, 0.16)), [(0.095, 0), (0.105, 0.2), (0.120, 1)], 40)
    f.lathe("brass", c - across * 0.20, c + across * 0.20, [(0.205, 0), (0.205, 0.10), (0.193, 0.13), (0.193, 0.30), (0.198, 0.32), (0.198, 0.36), (0.193, 0.38), (0.193, 0.62), (0.198, 0.64), (0.198, 0.68), (0.193, 0.70), (0.193, 0.87), (0.205, 0.90), (0.205, 1)], 72)
    for s in SIDES:
        with f.wall(c + across * (0.20 * s), (-s, 0, 0), (0, 0, 1)):
            f.torus("bezel", (0, 0, 0.004), (0, 0, 1), 0.217, 0.017, 84, 14)
            disc(cell, 0.206, 0.006, 64)
            f.lathe("brass", (0, 0, 0.004), (0, 0, 0.062), [(0.034, 0), (0.030, 0.25), (0.030, 0.8), (0.020, 1)], 28)
            turn = 0.0 if s > 0 else 0.0
            with f.turned((0, 0, 0.040), "Z", turn):
                f.box("brass", (0, 0.115, 0), (0.024, 0.23, 0.009), 0.004, 2)
                f.lathe("brass", (0, 0.225, 0.0), (0, 0.262, 0.0), [(0.012, 0), (0.017, 0.4), (0.013, 1)], 18)
                f.lathe("mahogany", (0, 0.258, 0.0), (0, 0.385, 0.0), [(0.012, 0), (0.0165, 0.12), (0.0205, 0.45), (0.0190, 0.75), (0.012, 0.95), (0.003, 1)], 22)
                f.box("iron", (0, -0.060, 0.002), (0.016, 0.115, 0.004), 0.002, 1)
    f.lathe("brass", c + V((0, 0, 0.188)), c + V((0, 0, 0.255)), [(0.055, 0), (0.055, 0.35), (0.038, 0.5), (0.034, 0.9), (0.016, 1)], 28)
    for d in (-0.06, 0.06):
        f.tube("brass", [V((x + 0.09, y + d, z(1.0))), V((x + 0.17, y + d, z(0.72))), V((x + 0.17, y + d, z(0.03)))], 0.010, 10)


def telegraphs():
    for y, cell in ((2.34, "engine"), (3.90, "docking"), (5.46, "engine"), (-2.34, "engine"), (-3.90, "docking")):
        telegraph(y, cell)


def steering_wheel(c=WHEEL, wood="wheel", metal="wheelbrass", cord="wheelrope"):
    r, n = 0.475, 8
    ring = lambda radius, tube, back, mat, sides=18, squash=1.0: f.add(mat, *swept_ring(c + V((back, 0, 0)), radius, tube, squash, sides))
    ring(r, 0.030, 0, wood, 22, 1.25)
    ring(r + 0.022, 0.008, -0.027, wood, 10)
    ring(r - 0.020, 0.008, -0.027, wood, 10)
    ring(r + 0.001, 0.0065, -0.0325, metal, 10)
    for k in range(n):
        a = math.tau * k / n + math.pi / 2
        out = V((0, math.cos(a), math.sin(a)))
        f.lathe(wood, c + out * 0.075, c + out * (r - 0.018), [(0.0190, 0), (0.0190, 0.10), (0.0235, 0.13), (0.0235, 0.17), (0.0150, 0.20), (0.0175, 0.30), (0.0225, 0.48), (0.0185, 0.68), (0.0140, 0.80), (0.0215, 0.84), (0.0215, 0.89), (0.0165, 0.92), (0.0185, 1)], 26)
        grip = [(0.0150, 0), (0.0150, 0.08), (0.0215, 0.12), (0.0215, 0.17), (0.0130, 0.22), (0.0150, 0.38), (0.0205, 0.66), (0.0195, 0.84), (0.0120, 0.96), (0.002, 1)]
        f.lathe(wood, c + out * (r + 0.022), c + out * (r + 0.180), grip, 26)
        f.lathe(metal, c + out * r - V((0.036, 0, 0)), c + out * r - V((0.040, 0, 0)), [(0.010, 0), (0.010, 0.5), (0.006, 1)], 14)
    king = V((0, 0, 1))
    for k in range(5):
        f.add(cord, *swept_ring(c + king * (r + 0.050 + 0.009 * k), 0.0205, 0.0052, 1, 8, king, 28))
    f.lathe(wood, c + V((0.050, 0, 0)), c - V((0.050, 0, 0)), [(0.080, 0), (0.105, 0.12), (0.105, 0.80), (0.085, 1)], 48)
    f.lathe(metal, c - V((0.046, 0, 0)), c - V((0.078, 0, 0)), [(0.078, 0), (0.078, 0.18), (0.060, 0.30), (0.036, 0.36), (0.034, 0.85), (0.018, 1)], 44)
    for k in range(6):
        a = math.tau * k / 6
        p = c + V((-0.050, 0.066 * math.cos(a), 0.066 * math.sin(a)))
        f.lathe(metal, p, p - V((0.008, 0, 0)), [(0.006, 0), (0.006, 0.5), (0.003, 1)], 10)


def swept_ring(c, radius, r, squash, sides, axis=V((1, 0, 0)), segments=168):
    side = V((0, 1, 0)) if abs(axis.y) < 0.9 else V((1, 0, 0))
    over = axis.cross(side)
    verts, faces = [], []
    for i in range(segments):
        a = math.tau * i / segments
        out = side * math.cos(a) + over * math.sin(a)
        for k in range(sides):
            b = math.tau * k / sides
            verts.append(c + out * (radius + r * squash * math.cos(b)) + axis * (r * math.sin(b)))
    for i in range(segments):
        for k in range(sides):
            j, m = (i + 1) % segments, (k + 1) % sides
            faces.append([i * sides + k, j * sides + k, j * sides + m, i * sides + m])
    return verts, faces


def telemotor():
    x = WHEEL.x
    for k in range(13):
        f.box("grating", (x - 1.02 + 0.105 * k, 0, z(0.085)), (0.032, 1.72, 0.045), 0.004, 1)
    for k in range(17):
        f.box("grating", (x - 0.39, -0.84 + 0.105 * k, z(0.090)), (1.30, 0.032, 0.040), 0.004, 1)
    for y in (-0.88, 0.88):
        f.box("grating", (x - 0.39, y, z(0.065)), (1.40, 0.07, 0.09), 0.010, 2)
    for d in (-1.07, 0.29):
        f.box("grating", (x + d, 0, z(0.065)), (0.07, 1.82, 0.09), 0.010, 2)
    foot = V((x + 0.60, 0, z(0.02)))
    f.lathe("iron", foot, foot + V((0, 0, 0.05)), [(0.25, 0), (0.255, 0.2), (0.255, 0.8), (0.24, 1)], 44)
    f.lathe("enamel", foot + V((0, 0, 0.045)), foot + V((0, 0, 0.93)), [(0.225, 0), (0.220, 0.03), (0.185, 0.07), (0.150, 0.14), (0.130, 0.25), (0.120, 0.6), (0.120, 0.88), (0.150, 0.92), (0.155, 0.97), (0.14, 1)], 44)
    axle = V((x + 0.05, 0, WHEEL.z))
    f.lathe("brass", axle, axle + V((0.24, 0, 0)), [(0.034, 0), (0.034, 0.5), (0.055, 0.55), (0.055, 1)], 28)
    f.lathe("brass", V((x + 0.27, 0, WHEEL.z)), V((x + 0.92, 0, WHEEL.z)), [(0.11, 0), (0.150, 0.03), (0.150, 0.11), (0.128, 0.13), (0.128, 0.42), (0.138, 0.44), (0.138, 0.50), (0.128, 0.52), (0.128, 0.86), (0.150, 0.89), (0.150, 0.97), (0.10, 1)], 52)
    f.lathe("brass", foot + V((0, 0, 0.92)), foot + V((0, 0, 1.10)), [(0.13, 0), (0.115, 0.3), (0.125, 1)], 40)
    for s in SIDES:
        f.lathe("brass", (x + 0.60, s * 0.19, z(0.72)), (x + 0.60, s * 0.19, WHEEL.z + 0.10), [(0.030, 0), (0.042, 0.03), (0.042, 0.12), (0.033, 0.15), (0.033, 0.86), (0.042, 0.88), (0.042, 0.96), (0.02, 1)], 26)
        f.tube("brass", f.curve([V((x + 0.60, s * 0.19, z(0.73))), V((x + 0.60, s * 0.195, z(0.50))), V((x + 0.64, s * 0.13, z(0.30))), V((x + 0.64, s * 0.13, z(0.03)))], 8), 0.013, 12)
        f.lathe("brass", (x + 0.60, s * 0.10, WHEEL.z), (x + 0.60, s * 0.20, WHEEL.z), [(0.045, 0), (0.045, 0.6), (0.03, 1)], 24)
    with f.wall((x + 0.268, 0, WHEEL.z + 0.205), (0, -1, 0), (0, 0, 1)):
        f.lathe("brass", (0, 0, -0.10), (0, 0, 0.0), [(0.088, 0), (0.096, 0.2), (0.096, 1)], 44)
        f.torus("bezel", (0, 0, 0.002), (0, 0, 1), 0.092, 0.008, 56, 10)
        disc("helm", 0.087, 0.002)


def binnacle():
    x = 76.15
    eight = lambda r, h: [V((x + r * math.cos(math.radians(45 * k + 22.5)), r * math.sin(math.radians(45 * k + 22.5)), z(h))) for k in range(8)]
    sheet("mahogany", [eight(r, h) for r, h in ((0.36, 0.02), (0.36, 0.09), (0.33, 0.12), (0.255, 0.16), (0.24, 0.20), (0.235, 0.90), (0.255, 0.93), (0.275, 0.96), (0.275, 1.00), (0.22, 1.005))], (x, 0, z(0.6)), closed=True)
    for k in range(8):
        a = math.radians(45 * k)
        with f.wall((x + 0.219 * math.cos(a), 0.219 * math.sin(a), z(0.55)), (-math.sin(a), math.cos(a), 0), (0, 0, 1)):
            framed_by("mahogany", 0, 0, 0.105, 0.56, [(0.022, 0.0), (0.022, 0.011), (0.004, 0.011), (0.0, 0.0)])
    top = V((x, 0, z(1.0)))
    f.lathe("brass", top, top + V((0, 0, 0.40)), [(0.205, 0), (0.215, 0.03), (0.215, 0.10), (0.200, 0.13), (0.198, 0.38), (0.206, 0.41), (0.206, 0.46), (0.190, 0.50), (0.165, 0.66), (0.115, 0.82), (0.062, 0.91), (0.052, 0.94), (0.045, 0.985), (0.012, 1)], 64)
    with f.wall((x - 0.163, 0, z(1.215)), (0, -1, 0), V((0.50, 0, 0.86))):
        f.surround("bezel", (0, 0, 0.012), 0.17, 0.135, 0.018, [(0.0, 0.006), (0.002, 0.020), (0.012, 0.022), (0.020, 0.014), (0.020, -0.05)], 6)
        u, v = CELLS["compass"]
        f.quad("facing", (0, 0, 0.018), 0.175, 0.14, (u + 0.07, v + 0.20, u + 0.43, v + 0.488))
    for s in SIDES:
        at = V((x, s * 0.27, z(1.02)))
        f.tube("brass", [V((x, s * 0.19, z(1.10))), V((x, s * 0.27, z(1.10)))], 0.016, 10)
        f.lathe("brass", at, at + V((0, 0, 0.27)), [(0.040, 0), (0.052, 0.06), (0.052, 0.56), (0.058, 0.60), (0.050, 0.68), (0.028, 0.80), (0.028, 0.92), (0.012, 1)], 30)
    with f.wall((x - 0.2215, 0, z(0.80)), (0, -1, 0), (0, 0, 1)):
        f.box("brass", (0, 0, 0.003), (0.10, 0.055, 0.004), 0.002, 1)


def overhead():
    f.box("enamel", (75.35, 0, z(TALL - 0.36)), (0.42, 0.42, 0.34), 0.018, 2)
    f.lathe("enamel", (75.35, 0, z(TALL - 0.20)), (75.35, 0, z(TALL - 0.02)), [(0.12, 0), (0.12, 1)], 28)
    with f.wall((75.138, 0, z(TALL - 0.36)), (0, -1, 0), (0, 0, 1)):
        f.torus("bezel", (0, 0, 0.004), (0, 0, 1), 0.128, 0.011, 64, 12)
        disc("helm", 0.122, 0.005)
        f.box("iron", (0, 0.045, 0.012), (0.008, 0.10, 0.003), 0.001, 1)
    for s in SIDES:
        f.tube("enamel", [V((75.35, s * 0.21, z(TALL - 0.30))), V((75.35, s * 1.0, z(TALL - 0.30))), V((75.35, s * 1.06, z(TALL - 0.24))), V((75.35, s * 6.9, z(TALL - 0.24)))], 0.016, 10)
    for x, y in ((74.65, 3.55), (74.65, -3.55), (74.65, 6.0), (74.65, -6.0), (72.35, 1.2), (72.35, -1.2)):
        c = V((x, y, z(TALL)))
        f.lathe("brass", c, c - V((0, 0, 0.055)), [(0.125, 0), (0.130, 0.4), (0.118, 1)], 40)
        f.lathe("lamp", c - V((0, 0, 0.03)), c - V((0, 0, 0.125)), [(0.100, 0), (0.100, 0.25), (0.088, 0.6), (0.055, 0.88), (0.005, 1)], 32)
        for k in range(3):
            a = math.pi * k / 3
            f.tube("brass", [c + V((0.112 * math.cos(t) * math.cos(a), 0.112 * math.cos(t) * math.sin(a), -0.045 - 0.095 * math.sin(t))) for t in np.linspace(0, math.pi, 13)], 0.0042, 6)


def wheelhouse():
    path = rounded(mirrored([(71.5, 2.6, 0.2), (70.9, 4.2, 0.3), (66.9, 4.2, 0.1)]), 4)
    inner = [p - m * 0.08 for p, m in zip(path, outward(path))]
    middle = (69, 0, z(1.2))
    low, high = 1.16, 2.14
    out = Skin(path, path, z(0), z(TALL))
    centres = [out.find(71.5, y) for y in (-2.0, -1.0, 0, 1.0, 2.0)] + [out.find(x, s * 4.2) for s in SIDES for x in (67.6, 70.1)]
    gaps = [(s - 0.40, s + 0.40, z(low), z(high)) for s in centres]
    out.wall("boards", middle, gaps, step=0.4)
    lining = Skin(inner, inner, z(0), z(TALL))
    scale = lining.long / out.long
    lining.wall("boards", middle, [(a * scale, b * scale, c, d) for a, b, c, d in gaps], step=0.4, flip=True)
    for s in centres:
        here, ahead = out(s, z(1)), (out(s + 0.05, z(1)) - out(s - 0.05, z(1))).normalized()
        if ahead.cross(V((0, 0, 1))).dot(here - V((69, 0, here.z))) < 0:
            ahead = -ahead
        with f.wall((here.x, here.y, FLOOR), ahead, (0, 0, 1)):
            mid = (low + high) / 2
            framed_by("mahogany", 0, mid, 0.80, high - low, [(0.07, 0.0), (0.07, 0.022), (0.06, 0.030), (0.010, 0.030), (0.0, 0.022), (0.0, -0.10)])
            framed_by("mahogany", 0, mid, 0.72, high - low - 0.08, [(0.042, -0.03), (0.0, -0.03), (0.0, -0.06)])
            f.quad("windscreen", (0, mid, -0.045), 0.73, high - low - 0.07)
            f.box("mahogany", (0, low - 0.09, 0.03), (0.98, 0.03, 0.10), 0.007, 2)
    for s in SIDES:
        with f.wall((68.85, s * 4.2, FLOOR), (-s, 0, 0), (0, 0, 1)):
            f.box("mahogany", (0, 1.02, 0.015), (0.84, 2.02, 0.05), 0.006, 2)
            for y, h in ((0.52, 0.72), (1.47, 0.80)):
                framed_by("mahogany", 0, y, 0.52, h, [(o, up + 0.040) for o, up in [(0.05, 0.0), (0.05, 0.014), (0.008, 0.014), (0.0, 0.0)]])
            f.lathe("brass", (0.33, 1.02, 0.04), (0.33, 1.02, 0.10), [(0.028, 0), (0.028, 0.15), (0.012, 0.2), (0.012, 0.55), (0.026, 0.65), (0.026, 0.9), (0.012, 1)], 24)
    for y in (-1.5, -0.5, 0.5, 1.5):
        with f.wall((71.5, y, z(1.62)), (0, 1, 0), (0, 0, 1)):
            f.box("mahogany", (0, 0, 0.045), (0.115, 0.32, 0.09), 0.008, 2)
            f.lathe("brass", (0, 0.05, 0.09), (0, 0.05, 0.19), [(0.020, 0), (0.020, 0.35), (0.030, 0.55), (0.052, 1)], 28)
            f.lathe("brass", (0, -0.09, 0.09), (0, -0.09, 0.105), [(0.032, 0), (0.032, 0.6), (0.022, 1)], 24)
    steering_wheel(V((69.75, 0, WHEEL.z)), "mahogany", "brass", "rope")
    f.lathe("brass", (69.80, 0, WHEEL.z), (70.55, 0, WHEEL.z), [(0.034, 0), (0.034, 0.3), (0.11, 0.33), (0.125, 0.38), (0.125, 0.95), (0.09, 1)], 44)
    f.lathe("enamel", (70.30, 0, z(0.02)), (70.30, 0, WHEEL.z - 0.08), [(0.24, 0), (0.22, 0.05), (0.16, 0.13), (0.13, 0.3), (0.12, 0.85), (0.15, 1)], 44)
    f.lathe("mahogany", (71.0, 0, z(0.02)), (71.0, 0, z(0.98)), [(0.27, 0), (0.25, 0.08), (0.19, 0.14), (0.19, 0.92), (0.23, 1)], 8)
    f.lathe("brass", (71.0, 0, z(0.98)), (71.0, 0, z(1.34)), [(0.20, 0), (0.205, 0.4), (0.17, 0.62), (0.08, 0.88), (0.012, 1)], 44)
    for y in (-2.4, 2.4):
        c = V((69.3, y, z(TALL)))
        f.lathe("brass", c, c - V((0, 0, 0.055)), [(0.125, 0), (0.130, 0.4), (0.118, 1)], 40)
        f.lathe("lamp", c - V((0, 0, 0.03)), c - V((0, 0, 0.125)), [(0.100, 0), (0.100, 0.25), (0.088, 0.6), (0.055, 0.88), (0.005, 1)], 32)
    f.box("mahogany", (67.35, 0, z(0.92)), (0.72, 4.6, 0.05), 0.012, 2)
    f.box("mahogany", (67.32, 0, z(0.45)), (0.60, 4.4, 0.88), 0.012, 2)
    for y in (-1.7, -0.6, 0.6, 1.7):
        for h in (0.22, 0.48, 0.74):
            f.box("mahogany", (67.63, y, z(h)), (0.03, 0.98, 0.22), 0.008, 2)
            f.lathe("brass", (67.645, y, z(h)), (67.68, y, z(h)), [(0.016, 0), (0.010, 0.4), (0.018, 0.8), (0.010, 1)], 14)


BRIDGE_COLOURS = {**COLOURS, "wheelbrass": COLOURS["brass"], "wheelrope": COLOURS["rope"]}
BRIDGE_PARTS = (floor_and_roof, front, sides, telegraphs, telemotor, binnacle, overhead, wheelhouse, steering_wheel)
BRIDGE_VIEWS = {"helm": ((72.55, 0, z(1.74)), (76.5, 0, z(1.45)), 20), "port": ((73.2, -4.5, z(1.65)), (76.3, 1.5, z(1.15)), 24), "aft": ((76.0, 1.4, z(1.6)), (70.5, -0.6, z(1.3)), 20)}


def look_in(names):
    whole = assemble("titanic-bridge", BRIDGE_PARTS, BRIDGE_COLOURS, {})
    use_gpu(48)
    scene = bpy.context.scene
    scene.view_settings.view_transform = "AgX"
    scene.world = bpy.data.worlds.new("sky")
    scene.world.use_nodes = True
    scene.world.node_tree.nodes["Background"].inputs[0].default_value = (0.62, 0.74, 0.88, 1)
    scene.world.node_tree.nodes["Background"].inputs[1].default_value = 3
    for slot in whole.material_slots:
        if slot.material.name == "windscreen":
            slot.material.node_tree.nodes["Principled BSDF"].inputs["Alpha"].default_value = 0.05
    for name in names:
        look(f"tb-{name}", *BRIDGE_VIEWS[name], (1300, 800), 0.6)


if __name__ == "__main__":
    mode = sys.argv[sys.argv.index("--") + 1]
    if mode == "look":
        look_in(sys.argv[sys.argv.index("--") + 2:] or list(BRIDGE_VIEWS))
    else:
        room.walls = {}
        bake("titanic-bridge", BRIDGE_PARTS, mode, {}, [], BRIDGE_COLOURS, {}, samples=200, clear=("windscreen",))
