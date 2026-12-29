"""Builds the airboat and writes /tmp/lv1/airboat-raw.glb and /tmp/lv1/airboat_light.npy.
Run: blender -b --factory-startup --python airboat.py -- look|draft|final [views]"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from motoryacht_kit import *
from airboat_lines import FLOOR, STEM, STERN, breadth, chine, clamp, ease, gunwale, keel, lerp
from room_bake import assemble, bake, look

COLOURS = {
    "steel": ((0.55, 0.55, 0.54), 0.3, 1.0), "hull": ((0.035, 0.075, 0.035), 0.4), "bare": ((0.55, 0.56, 0.56), 0.38, 1.0), "deck": ((0.42, 0.43, 0.43), 0.5, 1.0), "slick": ((0.03, 0.03, 0.03), 0.4), "cream": ((0.70, 0.64, 0.48), 0.45), "tube": ((0.60, 0.61, 0.61), 0.33, 1.0),
    "block": ((0.045, 0.045, 0.05), 0.45), "cover": ((0.45, 0.02, 0.012), 0.3), "chrome": ((0.75, 0.75, 0.75), 0.1, 1.0), "header": ((0.42, 0.33, 0.24), 0.35, 1.0), "cast": ((0.45, 0.45, 0.44), 0.55, 1.0), "rubber": ((0.018, 0.018, 0.018), 0.7),
    "vinyl": ((0.028, 0.030, 0.030), 0.45), "piped": ((0.60, 0.55, 0.42), 0.5), "wire": ((0.50, 0.03, 0.01), 0.5), "yellow": ((0.70, 0.42, 0.02), 0.45), "white": ((0.72, 0.72, 0.70), 0.45), "red": ((0.50, 0.03, 0.02), 0.4), "orange": ((0.65, 0.16, 0.02), 0.7),
    "rope": ((0.36, 0.30, 0.20), 0.9), "wood": ((0.36, 0.20, 0.09), 0.5), "dial": ((0.01, 0.01, 0.01), 0.2), "glass": ((0.6, 0.65, 0.65), 0.05), "lamp": ((1.0, 0.92, 0.80), 0.3), "navRed": ((0.6, 0.02, 0.01), 0.3), "navGreen": ((0.02, 0.45, 0.1), 0.3),
    "propblade": ((0.02, 0.02, 0.022), 0.35), "proptip": ((0.70, 0.42, 0.02), 0.4), "prophub": ((0.65, 0.65, 0.65), 0.2, 1.0), "rudderport": ((0.035, 0.075, 0.035), 0.4), "rudderstar": ((0.035, 0.075, 0.035), 0.4), "rudderportname": ((0.70, 0.64, 0.48), 0.45), "rudderstarname": ((0.70, 0.64, 0.48), 0.45), "tiebar": ((0.60, 0.61, 0.61), 0.33, 1.0), **{f"needle{k}": ((0.50, 0.03, 0.01), 0.5) for k in range(3)}, "stick": ((0.60, 0.61, 0.61), 0.3, 1.0), "stickgrip": ((0.018, 0.018, 0.018), 0.7),
}
SIDES = (1, -1)
UP, OUT = V((0, 0, 1)), V((0, 1, 0))
HUB, REACH = V((-2.02, 0, 1.56)), 0.97
FRONT, BACK, RING = -1.62, -2.36, 1.11
HINGE, RUDDER, HORN = -2.44, 0.45, 0.17
CRANK = V((-1.28, 0, 1.02))
STICK = V((0.02, 0.36, 1.02))


def section(x, inset=0.0, n=7):
    """half a frame from the keel out to the rail"""
    low, high, half = keel(x) + inset, gunwale(x), chine(x) - inset
    r = 0.05
    ring = [V((x, half * t, low)) for t in np.linspace(0, 1, 9)[:-1]]
    ring[-1].y = min(ring[-1].y, half - r)
    ring += [V((x, half - r + r * math.sin(a), low + r - r * math.cos(a))) for a in np.linspace(0.15, 1.42, 5)]
    return ring + [V((x, breadth(x, z) - inset, z)) for z in (lerp(low + r + 0.02, high, t) for t in np.linspace(0, 1, n))]


def hull():
    xs = sorted({*np.linspace(STERN, 0.9, 12), *np.linspace(0.9, STEM, 22)})
    full = lambda x, inset: [V((p.x, -p.y, p.z)) for p in section(x, inset)[:0:-1]] + section(x, inset)
    rows = [full(x, 0.0) for x in xs]
    n = len(rows[0])
    side = 11
    for mat, a, b in (("hull", 0, side), ("slick", side - 1, n - side + 1), ("hull", n - side, n)):
        sheet(mat, [row[a:b] for row in rows], (0, 0, 0.25))
    inner = [full(x, 0.035) for x in xs if x <= 2.70] + [full(STEM - 0.035, 0.035)]
    sheet("bare", inner, (0, 0, 0.25), flip=True)
    for x, inset, away in ((STERN, 0.0, -1), (STERN + 0.035, 0.035, 1), (STEM, 0.0, 1), (STEM - 0.035, 0.035, -1)):
        ring = full(x, inset)
        facing = (ring[1] - ring[0]).cross(ring[len(ring) // 2] - ring[0]).x
        f.add("hull" if inset == 0 else "bare", ring, [list(range(len(ring))) if facing * away > 0 else list(range(len(ring)))[::-1]])
    for s in SIDES:
        line = [V((x, s * (breadth(x, 9) - 0.015), gunwale(x) + 0.012)) for x in xs]
        f.tube("tube", line, 0.030, 12)
        f.tube("rubber", [p + V((0, s * 0.028, -0.055)) for p in line], 0.014, 8)
        f.tube("hull", [V((x, s * (chine(x) + 0.012), keel(x) + 0.055)) for x in xs], 0.018, 8)
        for x in np.linspace(STERN + 0.12, STEM - 0.10, 62):
            for h in (0.13, -0.075 + gunwale(x) - keel(x)):
                z = keel(x) + h
                y = breadth(x, z)
                f.lathe("hull", (x, s * (y - 0.002), z), (x, s * (y + 0.005), z), [(0.0085, 0), (0.0075, 0.6), (0.003, 1)], 8)
        for x in np.linspace(STERN + 0.35, 1.5, 9):
            low, high = FLOOR, gunwale(x) - 0.02
            a, b = (V((x, s * (breadth(x, z) - 0.050), z)) for z in (low, high))
            with f.wall((a + b) / 2, (1, 0, 0), b - a):
                f.box("bare", (0, 0, 0), (0.044, (b - a).length, 0.026), 0.006, 1)
                for d in (-0.022, 0.022):
                    f.tube("bare", [V((d, h * (b - a).length / 2, 0)) for h in (-1, 1)], 0.008, 6)
    for y in (-0.62, -0.21, 0.21, 0.62):
        f.tube("slick", [V((x, y, keel(x) - 0.008)) for x in xs], 0.022, 8)
    for x in (STERN, STEM):
        f.tube("tube", [V((x, y, gunwale(x) + 0.012)) for y in np.linspace(-breadth(x, 9) + 0.015, breadth(x, 9) - 0.015, 9)], 0.030, 12)
    for s in SIDES:
        f.box("bare", (STERN - 0.012, s * 0.72, 0.20), (0.022, 0.12, 0.26), 0.006, 1)
        with f.wall((STERN - 0.024, s * 0.72, 0.20), (0, -1, 0), UP):
            for a in (-1, 1):
                for b in (-1, 0, 1):
                    f.hexbolt("tube", a * 0.035, b * 0.09, 0, 0.009)
            f.torus("tube", (0, 0.0, 0.045), (1, 0, 0), 0.036, 0.009, 20, 8)


def decks():
    wide = lambda x: breadth(x, FLOOR + 0.02) - 0.036
    xs = np.linspace(STERN + 0.036, 1.72, 26)
    f.add("deck", [V((x, s * wide(x), FLOOR)) for x in xs for s in (-1, 1)], [[2 * i, 2 * i + 2, 2 * i + 3, 2 * i + 1] for i in range(len(xs) - 1)])
    z = 0.47
    fore = np.linspace(1.62, STEM - 0.03, 10)
    f.add("deck", [V((x, s * (breadth(x, z) - 0.036), z)) for x in fore for s in (-1, 1)], [[2 * i, 2 * i + 2, 2 * i + 3, 2 * i + 1] for i in range(9)])
    f.box("deck", (1.625, 0, (FLOOR + z) / 2), (0.012, 2 * (breadth(1.62, 0.2) - 0.036), z - FLOOR), 0.003, 1)
    f.tube("tube", [V((1.62, y, z - 0.004)) for y in (-1.06, 1.06)], 0.017, 10)
    with f.wall((1.618, 0, 0.24), (0, -1, 0), UP):
        f.surround("bare", (0, 0, 0), 0.74, 0.30, 0.03, [(0.02, 0.0), (0.02, 0.012), (-0.004, 0.014), (-0.004, 0.0)], 4)
        f.box("bare", (0, 0, 0.004), (0.73, 0.29, 0.012), 0.004, 1)
        for x in (-0.25, 0.25):
            f.rod("tube", (x - 0.05, -0.147, 0.012), (x + 0.05, -0.147, 0.012), 0.008, 10)
        f.lathe("chrome", (0, 0.10, 0.008), (0, 0.10, 0.03), [(0.032, 0), (0.032, 0.5), (0.02, 1)], 20)
        f.box("chrome", (0, 0.10, 0.032), (0.052, 0.012, 0.014), 0.004, 1)
    for x, y in ((2.42, 0.62), (2.42, -0.62), (STERN + 0.2, 0.93), (STERN + 0.2, -0.93)):
        cleat(x, y, z if x > 0 else gunwale(x) + 0.04)


def cleat(x, y, z):
    f.box("tube", (x, y, z + 0.004), (0.13, 0.045, 0.010), 0.004, 1)
    for d in (-0.028, 0.028):
        f.rod("tube", (x + d, y, z), (x + d, y, z + 0.04), 0.010, 10)
    f.lathe("tube", (x - 0.095, y, z + 0.046), (x + 0.095, y, z + 0.046), [(0.004, 0), (0.010, 0.12), (0.013, 0.5), (0.010, 0.88), (0.004, 1)], 12)


def weld(points, mat="tube", r=0.019, sides=12, steps=0):
    f.tube(mat, f.curve(points, steps) if steps else points, r, sides)


def foot(p):
    f.box("tube", p + UP * 0.005, (0.10, 0.10, 0.010), 0.003, 1)
    with f.frame(Matrix.Translation(p + UP * 0.010)):
        for a in (-1, 1):
            for b in (-1, 1):
                f.hexbolt("tube", a * 0.035, b * 0.035, 0, 0.007)


def bow_rail():
    z = 0.47
    path = [V((1.80, 0.93, z)), V((1.86, 0.93, z + 0.36)), V((2.05, 0.91, z + 0.42)), V((2.48, 0.85, z + 0.42)), V((2.60, 0.72, z + 0.42)), V((2.62, 0.40, z + 0.42)), V((2.62, 0.0, z + 0.42))]
    port = f.curve(path, 8)
    weld(port + [V((p.x, -p.y, p.z)) for p in port[-2::-1]], r=0.020)
    for x, y in ((2.56, 0.78), (2.62, 0.0), (2.56, -0.78), (2.20, 0.89), (2.20, -0.89)):
        weld([V((x, y, z)), V((x, y, z + 0.42))], r=0.016)
        foot(V((x, y, z)))
    for s in SIDES:
        foot(V((1.80, s * 0.93, z)))
    low = f.curve([V((2.20, 0.89, z + 0.21)), V((2.48, 0.83, z + 0.21)), V((2.59, 0.70, z + 0.21)), V((2.62, 0.35, z + 0.21)), V((2.62, 0, z + 0.21))], 6)
    weld(low + [V((p.x, -p.y, p.z)) for p in low[-2::-1]], r=0.011)
    f.lathe("block", (2.62, 0, z + 0.44), (2.62, 0, z + 0.52), [(0.03, 0), (0.05, 0.2), (0.05, 0.85), (0.02, 1)], 20)
    for s, mat in ((1, "navRed"), (-1, "navGreen")):
        f.box(mat, (2.648, s * 0.026, z + 0.483), (0.052, 0.046, 0.040), 0.010, 2)


def bucket(at, wide, deep, tall, recline=12, arms=True):
    """a moulded seat with stitched pads, facing forward"""
    with f.turned(at):
        f.box("block", (0, 0, 0.02), (deep, wide, 0.035), 0.012, 2)
        for s in SIDES:
            f.box("vinyl", (0.0, s * (wide / 2 - 0.055), 0.085), (deep - 0.02, 0.105, 0.11), 0.048, 4)
        f.box("vinyl", (-0.01, 0, 0.075), (deep - 0.04, wide - 0.17, 0.085), 0.038, 4)
        f.box("vinyl", (deep / 2 - 0.045, 0, 0.078), (0.10, wide - 0.03, 0.10), 0.046, 4)
        for x in np.linspace(-deep * 0.28, deep * 0.24, 4):
            f.tube("piped", [V((x, y, 0.118)) for y in (-wide / 2 + 0.11, wide / 2 - 0.11)], 0.0035, 5)
        with f.turned((-deep / 2 + 0.03, 0, 0.06), "Y", -recline):
            f.box("block", (-0.045, 0, tall / 2), (0.03, wide - 0.02, tall), 0.012, 2)
            for s in SIDES:
                f.box("vinyl", (0.012, s * (wide / 2 - 0.05), tall * 0.48), (0.115, 0.095, tall * 0.92), 0.045, 4)
            f.box("vinyl", (0.0, 0, tall * 0.45), (0.085, wide - 0.16, tall * 0.86), 0.038, 4)
            f.box("vinyl", (0.0, 0, tall * 0.94), (0.10, wide - 0.05, 0.13), 0.048, 4)
            for h in np.linspace(tall * 0.16, tall * 0.76, 6):
                f.tube("piped", [V((0.043, y, h)) for y in (-wide / 2 + 0.10, wide / 2 - 0.10)], 0.0035, 5)
        if arms:
            for s in SIDES:
                f.tube("tube", f.curve([V((-deep / 2 + 0.0, s * (wide / 2 + 0.03), 0.30)), V((0.0, s * (wide / 2 + 0.035), 0.31)), V((deep / 2 - 0.06, s * (wide / 2 + 0.03), 0.28)), V((deep / 2 - 0.05, s * (wide / 2 + 0.02), 0.03))], 6), 0.013, 10)
                f.box("vinyl", (-0.03, s * (wide / 2 + 0.034), 0.327), (deep * 0.62, 0.055, 0.032), 0.015, 4)


def stand():
    """the driver's perch over the fuel tank, with a footrest and the passengers' bench ahead of it"""
    top, fore, aft = 1.02, 0.12, -0.72
    for s in SIDES:
        y = s * 0.46
        for x, lean in ((fore, 0.10), (aft, -0.06)):
            weld([V((x + lean, y * 1.18, FLOOR)), V((x, y, top))], r=0.021)
            foot(V((x + lean, y * 1.18, FLOOR)))
        weld([V((aft, y, top)), V((fore, y, top))], r=0.021)
        weld([V((aft - 0.03, y * 1.09, 0.52)), V((fore + 0.05, y * 1.09, 0.52))], r=0.016)
        weld([V((aft - 0.035, y * 1.10, 0.48)), V((fore, y, top - 0.02))], r=0.013)
        weld([V((fore, y, top)), V((fore + 0.42, y * 0.92, 0.60)), V((fore + 0.45, y * 0.92, 0.57))], r=0.018)
        weld([V((fore + 0.05, y * 1.09, 0.56)), V((fore + 0.45, y * 0.92, 0.57))], r=0.016)
    for x in (fore, aft, (fore + aft) / 2):
        weld([V((x, -0.46, top)), V((x, 0.46, top))], r=0.018)
    f.box("deck", (-0.30, 0, top + 0.024), (0.72, 0.84, 0.008), 0.003, 1)
    f.box("deck", (fore + 0.43, 0, 0.592), (0.26, 0.86, 0.010), 0.003, 1)
    with f.turned((fore + 0.545, 0, 0.60), "Y", -52):
        f.box("deck", (0.10, 0, 0), (0.20, 0.86, 0.008), 0.003, 1)
    f.lathe("block", (-0.30, 0, top + 0.026), (-0.30, 0, top + 0.13), [(0.13, 0), (0.13, 0.12), (0.05, 0.2), (0.05, 0.85), (0.11, 0.9), (0.11, 1)], 24)
    bucket((-0.30, 0, top + 0.13), 0.52, 0.50, 0.66)
    with f.turned((fore + 0.50, -0.20, 0.655), "Y", -38):
        f.box("bare", (0.0, 0, 0.012), (0.20, 0.085, 0.012), 0.004, 1)
        for x in np.linspace(-0.08, 0.08, 7):
            f.box("rubber", (x, 0, 0.021), (0.012, 0.075, 0.008), 0.003, 1)
    weld([V((fore + 0.42, -0.20, 0.61)), V((fore + 0.50, -0.20, 0.655))], r=0.009, sides=8)
    tank()
    dash(fore)


def tank():
    f.box("bare", (-0.27, 0, 0.25), (0.62, 0.78, 0.36), 0.035, 4)
    for x in (-0.46, -0.08):
        f.box("rubber", (x, 0, 0.25), (0.045, 0.792, 0.372), 0.036, 2)
        for s in SIDES:
            f.box("tube", (x, s * 0.40, 0.09), (0.055, 0.02, 0.16), 0.004, 1)
    f.lathe("chrome", (-0.27, 0.26, 0.43), (-0.27, 0.26, 0.475), [(0.045, 0), (0.045, 0.3), (0.052, 0.35), (0.052, 0.95), (0.044, 1)], 24)
    f.lathe("tube", (-0.27, -0.24, 0.43), (-0.27, -0.24, 0.455), [(0.032, 0), (0.032, 0.6), (0.018, 1)], 16)
    f.cable("rubber", [(-0.27, -0.24, 0.45), (-0.36, -0.30, 0.50), (-0.62, -0.40, 0.34), (-0.92, -0.36, 0.30), (-1.10, -0.30, 0.66)], 0.010, 8, 8)


def dash(fore):
    """gauges on a post by the driver's right hand"""
    weld([V((fore + 0.02, -0.46, 1.02)), V((fore + 0.10, -0.52, 1.18)), V((fore + 0.19, -0.52, 1.30))], r=0.014, steps=5)
    centre, face = V((fore + 0.18, -0.50, 1.34)), V((-0.90, 0.34, 0.40)).normalized()
    right = UP.cross(face).normalized()
    with f.wall(centre, right, face.cross(right)):
        f.box("block", (0, 0, -0.030), (0.44, 0.17, 0.060), 0.018, 4)
        f.box("bare", (0, 0, 0.004), (0.415, 0.145, 0.004), 0.002, 1)
        for k, x in enumerate((-0.145, 0.0, 0.125)):
            r = (0.056, 0.056, 0.042)[k]
            f.torus("chrome", (x, 0.008, 0.010), (0, 0, 1), r + 0.003, 0.0065, 36, 8)
            f.lathe("dial", (x, 0.008, 0.005), (x, 0.008, 0.011), [(r, 0), (r, 1)], 32)
            for t in np.linspace(-2.2, 2.2, 12):
                a, b = V((math.sin(t), math.cos(t), 0)) * r * 0.90, V((math.sin(t), math.cos(t), 0)) * r * 0.74
                f.tube("white", [V((x, 0.008, 0.0118)) + a, V((x, 0.008, 0.0118)) + b], 0.0012, 4)
            f.tube(f"needle{k}", [V((x, 0.008 - r * 0.16, 0.013)), V((x, 0.008 + r * 0.78, 0.013))], 0.0014, 5)
            f.lathe("block", (x, 0.008, 0.011), (x, 0.008, 0.016), [(0.007, 0), (0.005, 1)], 12)
        for x in (-0.09, -0.06):
            f.rod("chrome", (x, -0.058, 0.004), (x + 0.004, -0.050, 0.026), 0.0035, 8)
        f.lathe("red", (0.185, -0.045, 0.004), (0.185, -0.045, 0.022), [(0.015, 0), (0.015, 0.7), (0.011, 1)], 18)


def stick():
    foot_ = V((STICK.x + 0.06, STICK.y + 0.14, 1.02))
    f.box("tube", foot_ + V((-0.06, 0, 0.012)), (0.10, 0.07, 0.016), 0.004, 1)
    f.rod("tube", foot_ + V((-0.06, -0.045, 0.03)), foot_ + V((-0.06, 0.045, 0.03)), 0.014, 12)
    base = foot_ + V((-0.06, 0, 0.03))
    rod = f.curve([base, base + V((0.03, 0.0, 0.16)), base + V((0.10, -0.01, 0.34)), base + V((0.11, -0.01, 0.50))], 6)
    f.tube("stick", rod, 0.013, 10)
    a, b = rod[-1] - UP * 0.10, rod[-1] + UP * 0.025
    f.lathe("stickgrip", a, b, [(0.014, 0), (0.021, 0.04), (0.018, 0.2), (0.021, 0.36), (0.018, 0.52), (0.021, 0.68), (0.019, 0.84), (0.020, 0.95), (0.012, 1)], 18)
    f.cable("rubber", [base + V((-0.02, 0.05, -0.02)), (-0.30, 0.60, 0.92), (-0.95, 0.72, 0.52), (-1.80, 0.86, 0.50), (-2.24, 0.70, 0.56), (BACK, RUDDER + 0.008, 0.60)], 0.009, 10, 8)


def bench():
    """a low seat for two"""
    x = 1.02
    for s in SIDES:
        for d in (-0.18, 0.17):
            weld([V((x + d, s * 0.50, FLOOR)), V((x + d, s * 0.50, 0.34))], r=0.018)
            foot(V((x + d, s * 0.50, FLOOR)))
        weld([V((x - 0.20, s * 0.50, 0.34)), V((x + 0.19, s * 0.50, 0.34))], r=0.018)
        weld([V((x - 0.18, s * 0.50, 0.34)), V((x - 0.27, s * 0.50, 0.80))], r=0.016)
    for d in (-0.18, 0.17):
        weld([V((x + d, -0.5, 0.34)), V((x + d, 0.5, 0.34))], r=0.016)
    for s in SIDES:
        bucket((x, s * 0.262, 0.355), 0.50, 0.46, 0.44, 10, arms=False)
    weld(f.curve([V((x - 0.20, 0.56, 0.36)), V((x - 0.10, 0.585, 0.60)), V((x + 0.12, 0.585, 0.60)), V((x + 0.20, 0.56, 0.36))], 6), r=0.013)
    weld(f.curve([V((x - 0.20, -0.56, 0.36)), V((x - 0.10, -0.585, 0.60)), V((x + 0.12, -0.585, 0.60)), V((x + 0.20, -0.56, 0.36))], 6), r=0.013)


def engine_bed():
    for s in SIDES:
        for x, lean in ((-0.98, 0.06), (-1.60, -0.05)):
            weld([V((x + lean, s * 0.44, FLOOR)), V((x, s * 0.30, 0.70))], r=0.024)
            foot(V((x + lean, s * 0.44, FLOOR)))
        weld([V((-0.92, s * 0.30, 0.70)), V((-1.72, s * 0.30, 0.70))], r=0.024)
        weld([V((-0.95, s * 0.42, 0.10)), V((-1.60, s * 0.31, 0.66))], r=0.016)
        weld([V((-1.62, s * 0.42, 0.08)), V((-1.70, s * 0.30, 0.70)), V((-1.74, s * 0.18, 1.30))], r=0.018)
        for x in (-1.04, -1.52):
            f.lathe("rubber", (x, s * 0.29, 0.72), (x, s * 0.29, 0.765), [(0.034, 0), (0.038, 0.5), (0.034, 1)], 16)
            f.box("block", (x, s * 0.245, 0.785), (0.07, 0.15, 0.03), 0.008, 2)
    for x in (-0.98, -1.30, -1.60):
        weld([V((x, -0.31, 0.70)), V((x, 0.31, 0.70))], r=0.018)
    f.box("block", (-1.95, 0.60, 0.13), (0.30, 0.19, 0.22), 0.012, 2)
    f.box("bare", (-1.95, 0.60, 0.012), (0.34, 0.23, 0.016), 0.004, 1)
    for d, mat in ((-0.09, "red"), (0.09, "block")):
        f.lathe("cast", (-1.95 + d, 0.60, 0.24), (-1.95 + d, 0.60, 0.262), [(0.012, 0), (0.010, 1)], 12)
        f.box(mat, (-1.95 + d, 0.60, 0.262), (0.05, 0.04, 0.022), 0.006, 1)
    f.cable("wire", [(-2.04, 0.60, 0.262), (-1.98, 0.50, 0.40), (-1.70, 0.36, 0.60), (-1.58, 0.24, 0.86)], 0.009, 8, 8)
    f.cable("rubber", [(-1.86, 0.60, 0.262), (-1.76, 0.50, 0.36), (-1.58, 0.42, 0.52), (-1.42, 0.30, 0.72)], 0.009, 8, 8)


def engine():
    """a V8 lying fore and aft, its gearbox at the after end lifting the drive to the propeller"""
    x0, x1, c = -1.60, -0.98, CRANK
    with f.wall((x1, 0, c.z), (0, 1, 0), UP):
        f.prism("block", [(-0.13, -0.20), (0.13, -0.20), (0.17, -0.10), (0.17, 0.00), (0.255, 0.10), (0.135, 0.225), (-0.135, 0.225), (-0.255, 0.10), (-0.17, 0.0), (-0.17, -0.10)], x0 - x1, 0.0, 0.012, 2)
        f.prism("cast", [(-0.12, -0.32), (0.12, -0.32), (0.15, -0.20), (-0.15, -0.20)], x0 - x1 + 0.05, -0.03, 0.014, 2)
    for s in SIDES:
        axis = V((0, s, 1)).normalized()
        across = V((0, -s, 1)).normalized()
        with f.wall(V(((x0 + x1) / 2, 0, c.z)) + axis * 0.285, (1, 0, 0) if s < 0 else (-1, 0, 0), across):
            f.box("cast", (0, 0, 0.0), (0.60, 0.185, 0.10), 0.010, 2)
            f.box("cover", (0, 0.0, 0.085), (0.575, 0.150, 0.085), 0.030, 4)
            for y in np.linspace(-0.045, 0.045, 4):
                f.box("chrome", (0.0, y, 0.1285), (0.40, 0.006, 0.006), 0.002, 1)
            for x in (-0.25, 0.25):
                f.lathe("chrome", (x, 0, 0.12), (x, 0, 0.145), [(0.014, 0), (0.014, 0.6), (0.006, 1)], 14)
            if s > 0:
                f.lathe("chrome", (0.16, 0, 0.125), (0.16, 0, 0.165), [(0.022, 0), (0.022, 0.4), (0.030, 0.45), (0.030, 1)], 18)
            for x in np.linspace(-0.27, 0.27, 7):
                f.hexbolt("tube", x, 0.082, 0.036, 0.007)
        headers(s, axis, across)
    f.box("cast", ((x0 + x1) / 2, 0, c.z + 0.275), (0.50, 0.20, 0.10), 0.02, 4)
    for s in SIDES:
        for x in np.linspace(x0 + 0.09, x1 - 0.09, 4):
            f.tube("cast", f.curve([V((x, s * 0.05, c.z + 0.31)), V((x, s * 0.13, c.z + 0.30)), V((x, s * 0.175, c.z + 0.225))], 5), 0.026, 10)
    m = V((-1.27, 0, c.z + 0.32))
    f.box("cast", m + UP * 0.05, (0.17, 0.16, 0.10), 0.014, 2)
    f.lathe("chrome", m + UP * 0.10, m + UP * 0.115, [(0.185, 0), (0.19, 0.5), (0.185, 1)], 48)
    f.lathe("white", m + UP * 0.113, m + UP * 0.178, [(0.172 + 0.0, 0), (0.172, 1)], 48)
    for k in range(48):
        t = math.tau * k / 48
        d = V((math.cos(t), math.sin(t), 0)) * 0.174
        f.tube("white", [m + UP * 0.114 + d, m + UP * 0.177 + d], 0.0035, 4, ends=False)
    f.lathe("chrome", m + UP * 0.176, m + UP * 0.208, [(0.190, 0), (0.190, 0.35), (0.165, 0.8), (0.03, 0.9), (0.03, 1)], 48)
    f.lathe("chrome", m + UP * 0.205, m + UP * 0.235, [(0.012, 0), (0.020, 0.3), (0.020, 0.8), (0.008, 1)], 12)
    ignition(x0, c)
    pulleys(x1, c)
    gearbox(x0, c)
    radiator()


def headers(s, axis, across):
    """four pipes a side swept into a collector that turns up into a standing muffler ahead of the cage"""
    meet = V((-1.27, s * 0.60, 0.90))
    for k, x in enumerate(np.linspace(-1.52, -1.06, 4)):
        port = V((x, 0, CRANK.z)) + axis * 0.285 - across * 0.095
        out, aside = V((0, s, -0.25)).normalized(), (k - 1.5) / 1.5
        f.box("cast", port + out * 0.004, (0.085, 0.022, 0.07), 0.005, 1)
        end = meet + V((0.028 * math.copysign(1, aside), 0, 0.028 * (1 if abs(aside) < 0.5 else -1)))
        f.tube("header", f.curve([port, port + out * 0.07, V((lerp(x, meet.x, 0.35), s * (0.455 + 0.02 * (abs(aside) > 0.5)), port.z - 0.13)), end - V((-0.05 * aside, s * 0.07, 0)), end], 7), 0.0215, 12)
    f.lathe("header", meet - V((0, s * 0.03, 0)), meet + V((0, s * 0.10, 0)), [(0.066, 0), (0.064, 0.4), (0.043, 1)], 24)
    pipe = f.curve([meet + V((0, s * 0.09, 0)), meet + V((0, s * 0.15, 0.004)), meet + V((0, s * 0.205, 0.05)), meet + V((0, s * 0.215, 0.12))], 8)
    f.tube("header", pipe, 0.040, 18)
    b, way = pipe[-1], V((-0.10, s * 0.06, 1)).normalized()
    f.lathe("chrome", b - way * 0.02, b + way * 0.46, [(0.042, 0), (0.066, 0.08), (0.068, 0.12), (0.068, 0.86), (0.064, 0.90), (0.044, 0.97), (0.044, 1)], 28)
    f.lathe("rubber", b + way * 0.4595, b + way * 0.4605, [(0.036, 0), (0.036, 1)], 20)
    for d in (0.08, 0.36):
        p = b + way * d
        f.torus("tube", p, way, 0.071, 0.006, 28, 6)
        weld([p - V((0.07, 0, 0)), V((FRONT, p.y, p.z + 0.02))], r=0.010, sides=8)


def ignition(x0, c):
    cap = V((x0 + 0.10, 0, c.z + 0.36))
    f.lathe("block", cap - UP * 0.12, cap, [(0.032, 0), (0.032, 0.6), (0.055, 0.62), (0.055, 1)], 24)
    f.lathe("wire", cap, cap + UP * 0.055, [(0.056, 0), (0.054, 0.6), (0.045, 1)], 24)
    for k in range(8):
        s, x = SIDES[k % 2], np.linspace(-1.50, -1.06, 4)[k // 2]
        t = math.tau * (k + 0.5) / 8
        a = cap + UP * 0.05 + V((math.cos(t), math.sin(t), 0)) * 0.034
        plug = V((x, 0, c.z)) + V((0, s, 1)).normalized() * 0.26 - V((0, -s, 1)).normalized() * 0.115
        f.lathe("block", a, a + UP * 0.035, [(0.009, 0), (0.007, 1)], 8)
        f.cable("wire", [a + UP * 0.03, a + V((0.02, s * 0.04, 0.09)), V(((x + a.x) / 2, s * 0.26, c.z + 0.415)), V((x, s * 0.385, c.z + 0.27)), plug + V((0, s * 0.045, 0.0)), plug], 0.0045, 7, 7)
        f.lathe("block", plug + V((0, s * 0.05, 0.0)), plug, [(0.010, 0), (0.011, 1)], 8)


def pulleys(x1, c):
    wheels = [(V((x1 + 0.05, 0, c.z - 0.06)), 0.092), (V((x1 + 0.05, 0.0, c.z + 0.17)), 0.070), (V((x1 + 0.05, 0.215, c.z + 0.06)), 0.042)]
    f.box("cast", (x1 + 0.012, 0, c.z + 0.04), (0.035, 0.24, 0.40), 0.012, 2)
    for p, r in wheels:
        f.lathe("cast", p - V((0.05, 0, 0)), p + V((0.026, 0, 0)), [(0.028, 0), (0.028, 0.55), (r, 0.56), (r * 0.90, 0.75), (r, 0.94), (r * 0.62, 0.95), (r * 0.58, 0.80), (0.022, 0.80), (0.022, 1)], 36)
    f.lathe("cast", (x1 + 0.02, 0.215, c.z + 0.06), (x1 - 0.15, 0.215, c.z + 0.06), [(0.058, 0), (0.068, 0.12), (0.068, 0.85), (0.045, 1)], 24)
    belt, order = [], (0, 2, 1)
    for i, k in enumerate(order):
        (p, r), (q, u), (o, w) = wheels[k], wheels[order[(i + 1) % 3]], wheels[order[i - 1]]
        for near, far, first in ((o, p, True), (p, q, False)):
            d = (far - near).normalized()
            out = V((0, d.z, -d.y))
            belt.append((p + out * r * 0.97, p, r))
    loop = []
    for i in range(0, 6, 2):
        a, p, r = belt[i]
        b = belt[i + 1][0]
        t0, t1 = math.atan2(a.z - p.z, a.y - p.y), math.atan2(b.z - p.z, b.y - p.y)
        while t1 < t0:
            t1 += math.tau
        loop += [V((p.x + 0.008, p.y + math.cos(t) * r * 0.97, p.z + math.sin(t) * r * 0.97)) for t in np.linspace(t0, t1, 12)]
    f.tube("rubber", loop, 0.0085, 6, closed=True)
    f.lathe("white", (x1 - 0.16, -0.20, c.z - 0.17), (x1 - 0.16, -0.34, c.z - 0.20), [(0.034, 0), (0.044, 0.08), (0.044, 0.92), (0.036, 1)], 24)


def gearbox(x0, c):
    f.lathe("cast", (x0 + 0.01, 0, c.z), (x0 - 0.10, 0, c.z), [(0.215, 0), (0.215, 0.12), (0.18, 0.5), (0.15, 1)], 40)
    with f.wall((x0 - 0.10, 0, 0), (0, -1, 0), UP):
        outline = []
        low, high, r0, r1 = c.z, HUB.z, 0.155, 0.125
        outline += [(r0 * math.cos(t), low + r0 * math.sin(t)) for t in np.linspace(math.pi, math.tau, 20)]
        outline += [(r1 * math.cos(t), high + r1 * math.sin(t)) for t in np.linspace(0, math.pi, 18)]
        f.prism("cast", outline, 0.0, 0.10, 0.012, 2)
        for x, y in outline[::3]:
            mid = low if y < (low + high) / 2 else high
            d = V((x, y - mid, 0)).normalized()
            f.hexbolt("tube", x - d.x * 0.018, y - d.y * 0.018, 0.099, 0.008)
        for h in (low, high):
            f.lathe("cast", (0, h, 0.10), (0, h, 0.115), [(0.062, 0), (0.058, 1)], 28)
    f.lathe("chrome", (x0 - 0.20, 0, HUB.z), (HUB.x + 0.075, 0, HUB.z), [(0.046, 0), (0.046, 1)], 24)


def radiator():
    f.box("block", (-0.845, 0, 0.90), (0.055, 0.60, 0.36), 0.008, 2)
    for z in np.linspace(0.745, 1.055, 26):
        f.box("cast", (-0.815, 0, z), (0.010, 0.54, 0.004), 0.001, 1)
    for z in (0.715, 1.09):
        f.box("bare", (-0.845, 0, z), (0.075, 0.62, 0.05), 0.012, 2)
    f.lathe("chrome", (-0.845, 0.22, 1.112), (-0.845, 0.22, 1.135), [(0.030, 0), (0.030, 0.8), (0.022, 1)], 20)
    f.cable("rubber", [(-0.87, -0.24, 1.08), (-0.95, -0.27, 1.12), (-1.00, -0.16, 1.24), (-1.05, -0.07, 1.30)], 0.021, 8, 12)
    f.cable("rubber", [(-0.87, 0.24, 0.72), (-0.93, 0.27, 0.70), (-0.96, 0.18, 0.80), (-0.95, 0.06, 0.90)], 0.021, 8, 12)
    for s in SIDES:
        weld([V((-0.92, s * 0.30, 0.70)), V((-0.875, s * 0.315, 0.72)), V((-0.875, s * 0.315, 1.10))], r=0.012, sides=8)


def propeller():
    f.lathe("prophub", HUB + V((0.075, 0, 0)), HUB - V((0.075, 0, 0)), [(0.085, 0), (0.092, 0.08), (0.092, 0.92), (0.085, 1)], 36)
    f.lathe("prophub", HUB - V((0.075, 0, 0)), HUB - V((0.235, 0, 0)), [(0.090, 0), (0.084, 0.25), (0.066, 0.55), (0.036, 0.85), (0.004, 1)], 36)
    for k in range(3):
        turn = Matrix.Translation(HUB) @ Matrix.Rotation(math.tau * k / 3, 4, "X")
        with f.frame(turn):
            f.lathe("prophub", (0, 0, 0.06), (0, 0, 0.15), [(0.040, 0), (0.040, 0.7), (0.030, 1)], 20)

            def rib(r):
                t = r / REACH
                chord = 0.075 + 0.155 * ease(0.10, 0.42, t) - 0.03 * ease(0.75, 1.0, t)
                thick = lerp(0.052, 0.012, clamp((t - 0.12) / 0.6) ** 0.7)
                pitch = math.atan(0.95 / (math.tau * max(r, 0.12) / 1.0)) + math.radians(3)
                face, lift = V((math.sin(pitch), math.cos(pitch), 0)), V((-math.cos(pitch), math.sin(pitch), 0))
                loop = []
                for a in np.linspace(0, math.tau, 26, endpoint=False):
                    u = 0.5 * math.cos(a)
                    v = 0.5 * math.sin(a) * (1 - 0.55 * u) * (1.0 if math.sin(a) > 0 else 0.35)
                    loop.append(V((0, 0, r)) + face * (u * chord + 0.012) + lift * (v * thick * 1.5))
                return loop

            for mat, a, b, n in (("propblade", 0.12, 0.865, 18), ("proptip", 0.865, REACH, 5)):
                rows = [rib(r) for r in np.linspace(a, b, n)]
                sheet(mat, rows, (0, 0, (a + b) / 2), closed=True)
            tip = rib(REACH)
            f.add("proptip", tip, [list(range(26)) if (tip[1] - tip[0]).cross(tip[12] - tip[0]).z > 0 else list(range(26))[::-1]])


def hoop(x, r=RING, low=0.44, n=60):
    """the cage's outline: round above, brought down to the rails below"""
    spread = math.acos(clamp((HUB.z - low) / r, -1, 1))
    return [V((x, r * math.sin(t), HUB.z - r * math.cos(t))) for t in np.linspace(spread, math.tau - spread, n)]


def cage():
    front, back = hoop(FRONT), hoop(BACK)
    for loop in (front, back):
        weld(loop, r=0.021)
        a, b = loop[0], loop[-1]
        weld([a, b], r=0.019)
        for p in (a, b):
            s = 1 if p.y > 0 else -1
            y = s * (breadth(p.x, 9) - 0.06)
            weld([p, V((p.x, y, gunwale(p.x) + 0.02))], r=0.021)
            weld([V((p.x, y, gunwale(p.x) + 0.02)), V((p.x, s * (breadth(p.x, 0.1) - 0.10), FLOOR))], r=0.019)
            foot(V((p.x, s * (breadth(p.x, 0.1) - 0.10), FLOOR)))
    weld(hoop((FRONT + BACK) / 2, RING + 0.004), r=0.009, sides=8)
    for k in np.linspace(0, 59, 15).astype(int):
        weld([front[k], back[k]], r=0.013, sides=10)
    for s in SIDES:
        weld([front[8 if s > 0 else -9], back[0 if s > 0 else -1]], r=0.012, sides=10)
    for x, inner in ((BACK, 0.16), (FRONT + 0.004, 0.52)):
        for r in np.arange(inner, RING - 0.03, 0.105):
            if HUB.z - r > 0.45:
                f.torus("tube", (x, 0, HUB.z), (1, 0, 0), r, 0.0045, 72, 6)
            else:
                weld(hoop(x, r, 0.45, 56), r=0.0045, sides=6)
        for k in range(24):
            t = math.tau * k / 24
            way = V((0, math.sin(t), -math.cos(t)))
            long = RING if way.z >= 0 or HUB.z + way.z * RING > 0.44 else (HUB.z - 0.44) / -way.z
            weld([V((x, 0, HUB.z)) + way * inner, V((x, 0, HUB.z)) + way * long], r=0.0045 if k % 6 else 0.011, sides=6 if k % 6 else 10)
    f.torus("tube", (BACK, 0, HUB.z), (1, 0, 0), 0.16, 0.011, 36, 8)
    for s in SIDES:
        weld([V((FRONT, s * 0.18, 1.30)), V((FRONT, s * 0.52, 1.52))], r=0.013, sides=8)
        weld([V((-1.72, s * 0.30, 0.70)), V((FRONT, s * 0.62, 0.64))], r=0.013, sides=8)
    lights()


def lights():
    """a bar of flood lamps over the cage, and the stern light"""
    top = HUB.z + RING
    f.box("block", (FRONT + 0.03, 0, top + 0.075), (0.075, 0.86, 0.075), 0.014, 2)
    for s in SIDES:
        weld([V((FRONT, s * 0.30, top - 0.045)), V((FRONT + 0.01, s * 0.30, top + 0.06))], r=0.012, sides=8)
    for y in np.linspace(-0.36, 0.36, 7):
        with f.wall((FRONT + 0.068, y, top + 0.075), (0, 1, 0), UP):
            f.lathe("chrome", (0, 0, -0.012), (0, 0, 0.006), [(0.018, 0), (0.031, 1), (0.029, 0.8)], 20)
            f.lathe("lamp", (0, 0, -0.006), (0, 0, 0.0035), [(0.026, 0), (0.024, 0.7), (0.012, 1)], 18)
    weld([V((BACK, 0, top)), V((BACK, 0, top + 0.34))], r=0.009, sides=8)
    f.lathe("block", (BACK, 0, top + 0.32), (BACK, 0, top + 0.345), [(0.022, 0), (0.026, 1)], 16)
    f.lathe("lamp", (BACK, 0, top + 0.345), (BACK, 0, top + 0.40), [(0.022, 0), (0.022, 0.8), (0.014, 1)], 16)
    f.lathe("block", (BACK, 0, top + 0.40), (BACK, 0, top + 0.412), [(0.026, 0), (0.018, 1)], 16)
    weld(f.curve([V((BACK, 0.86, HUB.z + 0.70)), V((BACK - 0.02, 0.90, HUB.z + 1.3)), V((BACK - 0.10, 0.93, HUB.z + 2.1))], 6), "white", 0.005, 6)
    f.lathe("orange", (BACK - 0.098, 0.93, HUB.z + 2.06), (BACK - 0.104, 0.932, HUB.z + 2.13), [(0.010, 0), (0.026, 0.3), (0.026, 0.7), (0.010, 1)], 14)


def rudders():
    for s, mat in ((1, "rudderport"), (-1, "rudderstar")):
        y = s * RUDDER
        low, high, long = 0.62, 2.44, 0.62

        def rib(z):
            t = (z - low) / (high - low)
            chord = long * (0.80 + 0.20 * math.sin(math.pi * clamp(t, 0.02, 0.98)) ** 0.6)
            return [V((HINGE + 0.09 - chord * (0.5 - 0.5 * math.cos(a)), y + 0.032 * math.sin(a) * (1.25 - 0.55 * (0.5 - 0.5 * math.cos(a)) * 2), z)) for a in np.linspace(0, math.tau, 32, endpoint=False)]

        rows = [rib(z) for z in np.linspace(low, high, 24)]
        sheet(mat, rows, (HINGE - 0.2, y, (low + high) / 2), closed=True)
        for row, way in ((rows[0], -1), (rows[-1], 1)):
            facing = (row[1] - row[0]).cross(row[16] - row[0]).z
            f.add(mat, row, [list(range(32)) if facing * way > 0 else list(range(32))[::-1]])
        for z in (low + 0.14, (low + high) / 2, high - 0.14):
            f.rod("tube", (HINGE, y, z - 0.05), (HINGE, y, z + 0.05), 0.017, 12)
            edge = V((BACK, y, z))
            f.box("tube", (edge + V((HINGE, y, z))) / 2, (abs(HINGE - BACK) + 0.02, 0.030, 0.026), 0.006, 1)
        weld([V((BACK, y, 0.46)), V((BACK, y, HUB.z + math.sqrt(RING ** 2 - y * y)))], r=0.013, sides=10)
        f.box(mat, (HINGE - HORN / 2, y, low - 0.008), (HORN + 0.05, 0.04, 0.018), 0.004, 1)
        f.lathe("tiebar", (HINGE - HORN, y, low - 0.042), (HINGE - HORN, y, low + 0.004), [(0.011, 0), (0.011, 1)], 12)
        with f.wall((HINGE - 0.235, y + s * 0.036, 1.66), (-s, 0, 0), UP):
            lettering("BAYOU BELLE", 0.060, 0.003, mat + "name", "Rockwell.ttc")
    f.rod("tiebar", (HINGE - HORN, RUDDER + 0.02, 0.586), (HINGE - HORN, -RUDDER - 0.02, 0.586), 0.010, 10)


def names():
    for s in SIDES:
        x = 1.35
        at = lambda x, z: V((x, s * breadth(x, z), z))
        fore = (at(x + 0.2, 0.22) - at(x - 0.2, 0.22)).normalized()
        up = (at(x, 0.32) - at(x, 0.12)).normalized()
        with f.wall(at(x, 0.215) + V((0, s * 0.002, 0)), -fore if s > 0 else fore, up):
            lettering("LA 3187 BK", 0.13, 0.003, "cream", "Arial Black.ttf")
        xs = np.linspace(STERN + 0.06, 0.66, 24)
        for z, h in ((0.285, 0.030), (0.232, 0.010)):
            sheet("cream", [[at(x, z - h) + V((0, s * 0.003, 0)) for x in xs], [at(x, z + h) + V((0, s * 0.003, 0)) for x in xs]], (0, 0, 0.2))


def gear():
    c = V((-0.50, -0.76, FLOOR))
    f.box("white", c + UP * 0.165, (0.62, 0.34, 0.30), 0.035, 4)
    f.box("white", c + UP * 0.345, (0.65, 0.37, 0.065), 0.026, 4)
    for d in (-0.2, 0.2):
        f.box("rubber", c + V((d, 0.187, 0.31)), (0.045, 0.016, 0.085), 0.006, 2)
        f.box("tube", c + V((d, -0.18, 0.325)), (0.07, 0.014, 0.05), 0.004, 1)
    f.tube("rope", f.curve([c + V((-0.325, 0, 0.27)), c + V((-0.39, -0.02, 0.18)), c + V((-0.39, 0.02, 0.18)), c + V((-0.325, 0, 0.27))], 4), 0.008, 6)
    for k in range(5):
        r, z = 0.155 - 0.004 * (k % 2), 0.484 + 0.023 * k
        f.torus("rope", (2.14, 0.46, z), (0.05 * (k % 2), 0.04, 1), r - 0.026 * (k > 3), 0.0125, 44, 8)
    f.cable("rope", [(2.14, 0.605, 0.50), (2.25, 0.66, 0.484), (2.36, 0.60, 0.486), (2.42, 0.62, 0.51)], 0.0125, 8, 8)
    line = [V((-1.42, 0.985, 0.355)), V((1.22, 0.985, 0.355))]
    f.lathe("wood", line[0], line[1], [(0.014, 0), (0.019, 0.05), (0.019, 0.95), (0.014, 1)], 14)
    f.lathe("cast", line[0] - V((0.14, 0, 0)), line[0] + V((0.06, 0, 0)), [(0.002, 0), (0.016, 0.5), (0.021, 0.7), (0.021, 1)], 14)
    for x in (-1.02, 0.80):
        f.torus("rubber", (x, 0.985, 0.355), (1, 0, 0), 0.023, 0.006, 20, 8)
        f.box("tube", (x, 1.015, 0.325), (0.03, 0.05, 0.05), 0.004, 1)
    paddle()
    e = V((-0.60, 0.70, FLOOR))
    f.lathe("red", e + UP * 0.02, e + UP * 0.36, [(0.052, 0), (0.056, 0.03), (0.056, 0.84), (0.040, 0.95), (0.020, 1)], 28)
    f.lathe("block", e + UP * 0.355, e + UP * 0.40, [(0.018, 0), (0.018, 1)], 14)
    f.box("block", e + V((0.03, 0, 0.415)), (0.12, 0.022, 0.018), 0.006, 1)
    f.cable("rubber", [e + V((0.01, 0.02, 0.385)), e + V((0.075, 0.03, 0.33)), e + V((0.07, 0.03, 0.18))], 0.009, 7, 8)
    for z in (0.09, 0.26):
        f.torus("tube", e + UP * z, UP, 0.059, 0.005, 28, 6)
        f.box("tube", e + V((0, -0.10, z)), (0.03, 0.09, 0.018), 0.003, 1)
    vests()


def paddle():
    y, z = -0.985, 0.345
    f.lathe("wood", (-0.15, y, z), (0.82, y, z), [(0.014, 0), (0.015, 0.5), (0.017, 1)], 12)
    f.lathe("wood", (-0.15, y - 0.045, z), (-0.15, y + 0.045, z), [(0.010, 0), (0.016, 0.3), (0.016, 0.7), (0.010, 1)], 12)
    blade = [(0.80, 0.016), (0.88, 0.052), (1.02, 0.072), (1.18, 0.074), (1.26, 0.060)]
    outline = [(x, h) for x, h in blade] + [(x, -h) for x, h in blade[::-1]]
    with f.wall((0, y, z), (1, 0, 0), UP):
        f.prism("wood", outline, -0.007, 0.007, 0.005, 2)
    for x in (0.02, 0.70):
        f.torus("rubber", (x, y, z), (1, 0, 0), 0.021, 0.006, 20, 8)
        f.box("tube", (x, y - 0.028, z - 0.03), (0.03, 0.05, 0.05), 0.004, 1)


def vests():
    """two folded life vests under the bench"""
    for k, (y, turn) in enumerate(((0.24, 4), (-0.25, -7))):
        with f.turned((1.0, y, FLOOR + 0.005), "Z", turn):
            for h, (long, wide) in enumerate(((0.36, 0.40), (0.34, 0.37))):
                for s in SIDES:
                    f.box("orange", (0, s * wide / 4, 0.045 + 0.085 * h), (long, wide / 2 - 0.012, 0.085), 0.036, 4)
            for x in (-0.09, 0.09):
                f.tube("block", [V((x, -0.205, 0.05)), V((x, -0.20, 0.14)), V((x, -0.15, 0.178)), V((x, 0.15, 0.178)), V((x, 0.20, 0.14)), V((x, 0.205, 0.05))], 0.007, 6)
                f.box("block", (x, 0.0, 0.181), (0.03, 0.055, 0.014), 0.004, 1)


VIEWS = {
    "whole": ((6.6, 5.4, 3.0), (-0.1, 0, 0.95), 42), "quarter": ((-6.0, 4.6, 3.0), (-0.6, 0, 1.05), 42), "side": ((0, 9.5, 1.3), (0, 0, 1.1), 48), "engine": ((-0.6, 2.9, 2.1), (-1.35, 0, 1.15), 42), "seat": ((1.9, -2.0, 2.3), (-0.1, 0, 0.85), 36), "astern": ((-5.4, -0.9, 1.9), (-2.2, 0, 1.45), 44), "bow": ((4.9, -2.2, 1.7), (1.6, 0, 0.45), 44), "helm": ((-0.32, 0, 1.98), (1.6, 0, 0.75), 20), "gauges": ((-0.45, 0.0, 1.85), (0.25, -0.45, 1.34), 40), "top": ((-1.0, 0.8, 4.0), (-1.1, 0, 1.0), 42),
}
PARTS = (hull, decks, bow_rail, stand, stick, bench, engine_bed, engine, propeller, cage, rudders, names, gear)


def picture_it(chosen):
    assemble("airboat", PARTS, COLOURS, {})
    use_gpu(32)
    scene = bpy.context.scene
    scene.view_settings.view_transform = "AgX"
    scene.world = bpy.data.worlds.new("sky")
    scene.world.use_nodes = True
    scene.world.node_tree.nodes["Background"].inputs[0].default_value = (0.55, 0.70, 0.88, 1)
    scene.world.node_tree.nodes["Background"].inputs[1].default_value = 0.8
    sun = bpy.data.objects.new("sun", bpy.data.lights.new("sun", "SUN"))
    sun.data.energy, sun.data.angle, sun.rotation_euler = 4.5, 0.01, (-0.75, 0.45, 0.25)
    scene.collection.objects.link(sun)
    bpy.ops.mesh.primitive_plane_add(size=300)
    bpy.context.object.data.materials.append(material("sea", (0.02, 0.03, 0.02), 0.15))
    for name in chosen:
        eye, to, lens = VIEWS[name]
        look(f"ab-{name}", eye, to, lens, (1300, 900), 0.4)


if __name__ == "__main__":
    mode = sys.argv[sys.argv.index("--") + 1]
    if mode == "look":
        picture_it(sys.argv[sys.argv.index("--") + 2:] or list(VIEWS))
    else:
        room.walls = {}
        bake("airboat", PARTS, mode, {}, [], COLOURS, {})
