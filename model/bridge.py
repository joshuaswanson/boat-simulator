"""Builds the aircraft carrier's bridge, bakes its light and writes viewer/bridge/. x runs aft to forward with the windows at 0, y to port, z up from the deck.
Run: blender -b --factory-startup --python bridge.py -- [look|draft|final], then npm --prefix pack run bridge"""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from forge import *

HERE, MODE = Path(__file__).parent, sys.argv[-1]
OUT = HERE / "viewer" / "bridge"
DECALS = json.loads((HERE / "bridge_decals.json").read_text())
BACK, HALF, HIGH = -7.0, 5.3, 2.62
LOW, TOP, LINING = 1.12, 2.32, 0.13
HELM = 2.1
EYE = V((-2.35, HELM, 1.72))

COLOURS = {
    "wall": ((0.56, 0.60, 0.60), 0.45), "cream": ((0.70, 0.69, 0.62), 0.45), "grey": ((0.30, 0.33, 0.345), 0.42), "dark": ((0.075, 0.08, 0.085), 0.5),
    "ceiling": ((0.035, 0.036, 0.038), 0.5), "acoustic": ((0.62, 0.63, 0.60), 0.6), "floor": ((0.05, 0.09, 0.16), 0.35), "rubber": ((0.022, 0.022, 0.023), 0.8),
    "plastic": ((0.028, 0.029, 0.031), 0.5), "bone": ((0.62, 0.58, 0.47), 0.5), "leather": ((0.030, 0.062, 0.125), 0.5), "steel": ((0.55, 0.55, 0.54), 0.3, 1.0), "brass": ((0.60, 0.42, 0.17), 0.3, 1.0),
    "red": ((0.42, 0.028, 0.020), 0.4), "yellow": ((0.62, 0.36, 0.02), 0.45), "orange": ((0.60, 0.17, 0.02), 0.45), "green": ((0.03, 0.20, 0.10), 0.5), "white": ((0.78, 0.78, 0.75), 0.5),
    "glass": ((0.01, 0.012, 0.012), 0.08), "lamp": ((1.0, 0.95, 0.86), 0.5, 0.0, 0.0), "decal": ((0.5, 0.5, 0.48), 0.6), "wheel": ((0.022, 0.022, 0.023), 0.5),
    "screenHelm": ((0.01, 0.01, 0.01), 0.15), "screenLee": ((0.01, 0.01, 0.01), 0.15), "screenRadar": ((0.01, 0.01, 0.01), 0.15), "screenChart": ((0.01, 0.01, 0.01), 0.15), "readout": ((0.01, 0.01, 0.01), 0.15), "litGreen": ((0.05, 0.6, 0.15), 0.4), "litRed": ((0.7, 0.05, 0.02), 0.4), "litAmber": ((0.8, 0.4, 0.05), 0.4),
}
TILES = {"wall": 1.3, "cream": 1.1, "grey": 1.2, "dark": 0.9, "ceiling": 0.176, "acoustic": 0.176, "floor": 0.6, "rubber": 0.42, "plastic": 0.3, "leather": 0.24, "steel": 0.4, "white": 1.0, "red": 1.0, "yellow": 1.0, "orange": 1.0}
f = Forge(11)
R = f.rng
pick, between = R.choice, R.uniform

WALLS = {
    "front": ((-LINING, HALF, 0), (0, -1, 0), (0, 0, 1), 2 * HALF, [(0.5 + 9.6 / 7 * (k + 0.5), 9.6 / 7 - 0.16) for k in range(7)]),
    "port": ((BACK, HALF - LINING, 0), (1, 0, 0), (0, 0, 1), 7, [(7 - (0.4 + 13.2 / 9 * (k + 0.5)), 13.2 / 9 - 0.16) for k in range(4)]),
    "starboard": ((0, LINING - HALF, 0), (-1, 0, 0), (0, 0, 1), 7, [(0.4 + 1.5 * (k + 0.5), 1.34) for k in range(4)]),
    "back": ((BACK + 0.06, -HALF, 0), (0, 1, 0), (0, 0, 1), 2 * HALF, []),
}


def label(x, y, z, high=0.018, n=None):
    a, b, c, d = DECALS["where"][n if isinstance(n, str) else f"label{R.randrange(DECALS['labels']) if n is None else n}"]
    f.quad("decal", (x, y, z), high * (c - a) / (d - b), high, (a, b, c, d))


def picture(name, x, y, z, wide):
    a, b, c, d = DECALS["where"][name]
    f.quad("decal", (x, y, z), wide, wide * (d - b) / (c - a), (a, b, c, d))


def gland(x, y, z, r=0.012, direction=(0, -1, 0)):
    p, d = V((x, y, z)), V(direction)
    f.rod("steel", p, p + d * 0.018, r * 1.35, 6, 0.001)
    f.rod("steel", p + d * 0.016, p + d * 0.038, r * 1.1, 12, 0.002)


def clip(x, y, z, r, across=(1, 0, 0)):
    a = V(across)
    p = V((x, y, z))
    f.tube("steel", [p + a * (r * 1.15 * math.cos(t)) + V((0, 0, r * 1.15 * math.sin(t))) for t in np.linspace(0, math.pi, 9)], 0.0022, 4)
    for s in (-1, 1):
        f.box("steel", p + a * (s * r * 1.75) + V((0, 0, 0.001)), (r * 1.2, r * 1.2, 0.002), 0.0008, 1)


def lining():
    for name, (origin, right, up, long, windows) in WALLS.items():
        with f.wall(origin, right, up):
            slab = lambda u0, v0, u1, v1: f.box("wall", ((u0 + u1) / 2, (v0 + v1) / 2, -0.03), (u1 - u0, v1 - v0, 0.06), 0.001, 1)
            if not windows:
                slab(0, 0, long, HIGH)
                continue
            slab(0, 0, long, LOW)
            slab(0, TOP, long, HIGH + 0.05)
            edges = sorted([0, long] + [e for u, w in windows for e in (u - w / 2, u + w / 2)])
            for a, b in zip(edges[::2], edges[1::2]):
                slab(a, LOW, b, TOP)
            for n, (u, w) in enumerate(windows):
                window(u, w, n)
    f.box("floor", (BACK / 2, 0, -0.0), (7, 2 * HALF, 0.05), 0.001, 1)
    for name, (origin, right, up, long, _) in WALLS.items():
        with f.wall(origin, right, up):
            f.box("dark", (long / 2, 0.08, 0.008), (long, 0.11, 0.016), 0.006)


def window(u, w, n):
    h, v = TOP - LOW, (TOP + LOW) / 2
    c = (u, v, 0)
    f.surround("wall", c, w - 0.03, h - 0.03, 0.065, [(0, -0.115), (0, 0.026), (0.003, 0.031), (0.008, 0.033), (0.062, 0.033), (0.068, 0.030), (0.070, 0.024), (0.070, -0.002)], 8)
    f.surround("rubber", c, w - 0.03, h - 0.03, 0.065, [(0.004, -0.112), (-0.006, -0.108), (-0.014, -0.098), (-0.016, -0.088), (-0.010, -0.080), (0.002, -0.078)], 8)
    f.surround("steel", c, w - 0.03, h - 0.03, 0.065, [(0.001, -0.074), (-0.004, -0.073), (-0.004, -0.058), (0.001, -0.057)], 8)
    for k in range(9):
        x = u - w / 2 + 0.05 + (w - 0.1) * k / 8
        for y in (LOW - 0.02, TOP + 0.02):
            f.hexbolt("wall", x, y, 0.032, 0.0085)
    for k in range(1, 8):
        for s in (-1, 1):
            f.hexbolt("wall", u + s * (w / 2 + 0.02), LOW + h * k / 8, 0.032, 0.0085)
    x = u + 0.18 * (-1) ** n
    f.box("grey", (x, TOP + 0.155, 0.055), (0.17, 0.12, 0.11), 0.012)
    f.rod("grey", (x + 0.085, TOP + 0.155, 0.055), (x + 0.19, TOP + 0.155, 0.055), 0.043, 22, 0.008)
    for s in (-1, 1):
        for t in (-1, 1):
            f.screw("steel", x + s * 0.07, TOP + 0.155 + t * 0.045, 0.11)
    label(x, TOP + 0.155, 0.1115, 0.022, 19)
    f.cable("plastic", [(x - 0.085, TOP + 0.17, 0.05), (x - 0.14, TOP + 0.175, 0.045), (x - 0.17, TOP + 0.21, 0.03), (x - 0.18, HIGH, 0.03)], 0.006)
    if n % 3 == 1:
        f.rod("bone", (u - w / 2 + 0.04, TOP + 0.055, 0.075), (u + w / 2 - 0.04, TOP + 0.055, 0.075), 0.028, 18)
        f.box("green", (u, TOP - 0.03, 0.05), (w - 0.12, 0.13, 0.002), 0.0008, 1)
        f.rod("steel", (u - w / 2 + 0.06, TOP - 0.095, 0.05), (u + w / 2 - 0.06, TOP - 0.095, 0.05), 0.006, 10)
        f.cable("white", [(u + 0.2, TOP - 0.095, 0.052), (u + 0.2, TOP - 0.19, 0.055), (u + 0.203, TOP - 0.24, 0.05)], 0.0016, 5, 5)


def junction(u, v, w, h, deep=0.09, mat="grey", rise=True, lid=True):
    f.box(mat, (u, v, deep / 2 + 0.012), (w, h, deep), 0.009)
    for s in (-1, 1):
        for t in (-1, 1):
            f.box(mat, (u + s * (w / 2 + 0.008), v + t * h * 0.36, 0.008), (0.045, 0.026, 0.012), 0.003, 1)
            f.hexbolt("steel", u + s * (w / 2 + 0.019), v + t * h * 0.36, 0.013, 0.006)
    face = deep + 0.012
    if lid:
        f.box(mat, (u, v, face + 0.004), (w - 0.012, h - 0.012, 0.010), 0.004)
        face += 0.009
        for s in (-1, 1):
            for t in (-1, 1):
                f.screw("steel", u + s * (w / 2 - 0.016), v + t * (h / 2 - 0.016), face)
    if rise:
        for k in range(max(1, int(w / 0.065))):
            x = u - w / 2 + 0.035 + 0.055 * k
            if x > u + w / 2 - 0.02:
                break
            gland(x, v + h / 2, deep * 0.5, 0.010, (0, 1, 0))
            f.cable(pick(["plastic", "plastic", "bone", "grey"]), [(x, v + h / 2 + 0.03, deep * 0.5), (x + between(-0.01, 0.01), v + h / 2 + 0.12, 0.03), (x + between(-0.02, 0.02), (v + h / 2 + HIGH) / 2, 0.02), (x + between(-0.015, 0.015), HIGH - 0.02, 0.02)], between(0.006, 0.009))
    return face


def switches(u, v, cols, rows, mat="cream", pitch=(0.075, 0.10)):
    w, h = cols * pitch[0] + 0.05, rows * pitch[1] + 0.06
    z = junction(u, v, w, h, 0.10, mat)
    for r in range(rows):
        for c in range(cols):
            x, y = u + (c - (cols - 1) / 2) * pitch[0], v + (r - (rows - 1) / 2) * pitch[1] - 0.012
            style = R.random()
            if style < 0.5:
                f.rod("steel", (x, y, z), (x, y, z + 0.009), 0.0105, 6, 0.001)
                t = pick([-1, 1]) * 0.009
                f.lathe("steel", (x, y, z + 0.006), (x, y + t, z + 0.034), [(0.0032, 0), (0.0036, 0.6), (0.0052, 0.88), (0.002, 1)], 10)
            elif style < 0.75:
                f.rod("plastic", (x, y, z), (x, y, z + 0.016), 0.021, 24, 0.003)
                f.box("plastic", (x, y, z + 0.022), (0.009, 0.036, 0.018), 0.003)
            else:
                f.rod("steel", (x, y, z), (x, y, z + 0.007), 0.014, 20)
                f.lathe(pick(["litGreen", "litRed", "litAmber"]), (x, y, z + 0.004), (x, y, z + 0.018), [(0.0105, 0), (0.0105, 0.45), (0.007, 0.88), (0.002, 1)], 18)
            label(x, y + 0.036, z + 0.0008, 0.013)


def dial(name, u, v, z, r=0.075, mat="plastic"):
    f.lathe(mat, (u, v, z), (u, v, z + 0.055), [(r * 1.22, 0), (r * 1.22, 0.35), (r * 1.16, 0.42), (r * 1.10, 0.9), (r * 1.05, 1), (r * 0.98, 0.98), (r * 0.96, 0.7), (0.002, 0.68)], 40)
    a, b, c, d = DECALS["where"][name]
    ring = [(math.cos(k * math.tau / 40), math.sin(k * math.tau / 40)) for k in range(40)]
    f.add("decal", [(u + r * 0.97 * x, v + r * 0.97 * y, z + 0.0395) for x, y in ring], [list(range(40))], [[((a + c) / 2 + (c - a) / 2 * x * 0.95, (b + d) / 2 + (d - b) / 2 * y * 0.95) for x, y in ring]])
    for k in range(4):
        t = math.tau * (k + 0.5) / 4
        f.screw("steel", u + r * 1.165 * math.cos(t), v + r * 1.165 * math.sin(t), z + 0.020, 0.005)


def handset(mat="plastic", scale=1.0):
    """lies along local x, resting on z = 0"""
    s = scale
    f.tube(mat, f.curve([(-0.085 * s, 0, 0.026 * s), (-0.05 * s, 0, 0.040 * s), (0, 0, 0.046 * s), (0.05 * s, 0, 0.040 * s), (0.085 * s, 0, 0.026 * s)], 7), 0.0145 * s, 14)
    for e in (-1, 1):
        f.lathe(mat, (e * 0.083 * s, 0, 0.042 * s), (e * 0.092 * s, 0, 0.0), [(0.012 * s, 0), (0.026 * s, 0.25), (0.031 * s, 0.55), (0.031 * s, 0.9), (0.026 * s, 1)], 24)


def telephone(u, v, mat="plastic", long=0.55):
    z = junction(u, v, 0.16, 0.24, 0.05, "grey", rise=False)
    label(u, v + 0.095, z + 0.001, 0.02, pick([0, 1, 2]))
    with f.wall((u, v - 0.01, z), (0, 1, 0), (-1, 0, 0)):
        for x in (-0.06, 0.06):
            f.box("steel", (x, 0, 0.012), (0.018, 0.075, 0.024), 0.003)
        with f.turned((0, 0, 0.018)):
            handset(mat)
    f.coil("plastic", [(u - 0.005, v - 0.105, z + 0.03), (u - 0.03, v - 0.105 - long * 0.7, z + 0.02), (u + 0.07, v - 0.12 - long * 0.7, z), (u + 0.09, v - 0.14, 0.04)], turns=60)


def intercom(u, v):
    z = junction(u, v, 0.40, 0.30, 0.17, "grey", lid=False)
    f.box("dark", (u, v, z + 0.002), (0.37, 0.27, 0.008), 0.004)
    f.rod("plastic", (u - 0.10, v + 0.045, z + 0.004), (u - 0.10, v + 0.045, z + 0.012), 0.062, 32)
    for r in range(1, 6):
        for k in range(r * 6):
            t = k * math.tau / (r * 6)
            f.rod("dark", (u - 0.10 + r * 0.0098 * math.cos(t), v + 0.045 + r * 0.0098 * math.sin(t), z + 0.011), (u - 0.10 + r * 0.0098 * math.cos(t), v + 0.045 + r * 0.0098 * math.sin(t), z + 0.0135), 0.0028, 5, 0)
    for r in range(5):
        for c in range(2):
            x, y = u + 0.045 + c * 0.082, v + 0.10 - r * 0.045
            f.box(pick(["bone", "bone", "white", "litGreen"]), (x, y, z + 0.010), (0.030, 0.020, 0.012), 0.003)
            label(x + 0.036, y, z + 0.0068, 0.010)
    for k, x in enumerate((-0.14, -0.07)):
        f.lathe("plastic", (u + x, v - 0.085, z + 0.004), (u + x, v - 0.085, z + 0.032), [(0.024, 0), (0.024, 0.2), (0.019, 0.3), (0.017, 0.95), (0.014, 1)], 26)
        f.box("white", (u + x, v - 0.076, z + 0.0325), (0.002, 0.012, 0.001), 0.0003, 1)
    label(u, v - 0.121, z + 0.0068, 0.014, 1)


def speaker(u, v, z, wide=0.24, mat="bone"):
    f.box(mat, (u, v, z + 0.05), (wide, wide, 0.10), 0.018)
    f.lathe(mat, (u, v, z + 0.098), (u, v, z + 0.112), [(wide * 0.42, 0), (wide * 0.41, 0.8), (wide * 0.38, 1), (wide * 0.35, 0.5), (0.002, 0.45)], 36)
    for r in range(1, 6):
        f.torus("dark", (u, v, z + 0.1045), (0, 0, 1), wide * 0.061 * r, 0.0032, 36, 6)
    for s in (-1, 1):
        for t in (-1, 1):
            f.screw("steel", u + s * wide * 0.42, v + t * wide * 0.42, z + 0.0995, 0.006)


def lantern(u, v, z):
    f.box("yellow", (u, v, z + 0.065), (0.17, 0.15, 0.13), 0.02, 4)
    f.lathe("yellow", (u, v, z + 0.12), (u, v, z + 0.185), [(0.060, 0), (0.066, 0.5), (0.080, 0.8), (0.080, 1), (0.072, 0.96), (0.068, 0.6), (0.002, 0.35)], 32)
    f.lathe("glass", (u, v, z + 0.170), (u, v, z + 0.182), [(0.071, 0), (0.060, 0.6), (0.030, 0.95), (0.001, 1)], 32)
    f.tube("steel", f.curve([(u - 0.09, v, z + 0.10), (u - 0.08, v + 0.11, z + 0.10), (u, v + 0.135, z + 0.10), (u + 0.08, v + 0.11, z + 0.10), (u + 0.09, v, z + 0.10)], 6), 0.005, 8)


def extinguisher(u, v):
    z = 0.095
    f.lathe("red", (u, v - 0.25, z), (u, v + 0.25, z), [(0.045, 0), (0.064, 0.02), (0.070, 0.06), (0.070, 0.80), (0.064, 0.88), (0.045, 0.94), (0.026, 0.97), (0.024, 1)], 32)
    f.rod("brass", (u, v + 0.25, z), (u, v + 0.30, z), 0.022, 18)
    f.box("steel", (u + 0.035, v + 0.32, z), (0.12, 0.012, 0.022), 0.003)
    f.box("steel", (u + 0.035, v + 0.295, z), (0.11, 0.010, 0.020), 0.003)
    f.cable("rubber", [(u - 0.02, v + 0.28, z + 0.01), (u - 0.09, v + 0.25, z + 0.04), (u - 0.095, v, z + 0.05), (u - 0.085, v - 0.17, z + 0.045)], 0.011, 8, 10)
    f.lathe("rubber", (u - 0.085, v - 0.15, z + 0.045), (u - 0.082, v - 0.26, z + 0.045), [(0.012, 0), (0.014, 0.3), (0.026, 1)], 16)
    for y in (-0.12, 0.13):
        f.torus("steel", (u, v + y, z), (0, 1, 0), 0.0725, 0.004, 36, 6)
        f.box("steel", (u, v + y, 0.012), (0.10, 0.03, 0.022), 0.003)
    picture("frequencies", u, v - 0.02, z + 0.0715, 0.055)


def clipboard(name, u, v, z=0.004, wide=0.23):
    a, b, c, d = DECALS["where"][name]
    h = wide * (d - b) / (c - a)
    f.box("plastic", (u, v - 0.012, z + 0.002), (wide + 0.02, h + 0.045, 0.005), 0.003)
    picture(name, u, v - 0.012, z + 0.0055, wide)
    f.box("steel", (u, v + h / 2 - 0.004, z + 0.008), (0.10, 0.026, 0.010), 0.004)
    f.rod("steel", (u - 0.045, v + h / 2 + 0.010, z + 0.013), (u + 0.045, v + h / 2 + 0.010, z + 0.013), 0.005, 10)


def acoustic(u0, v0, u1, v1):
    f.box("acoustic", ((u0 + u1) / 2, (v0 + v1) / 2, 0.016), (u1 - u0 - 0.006, v1 - v0 - 0.006, 0.032), 0.005)
    for u in np.arange(u0 + 0.05, u1, 0.28):
        for v in (v0 + 0.025, v1 - 0.025):
            f.rod("steel", (u, v, 0.032), (u, v, 0.034), 0.013, 16, 0.001)
            f.screw("steel", u, v, 0.034, 0.005)


def bundle(points, count, spread, r=(0.005, 0.009), mats=("plastic", "plastic", "plastic", "bone", "grey"), normal=(0, 0, 1), ties=0.45):
    pts, n = [V(p) for p in points], V(normal)
    along = (pts[-1] - pts[0]).normalized()
    across = along.cross(n).normalized()
    for k in range(count):
        size = between(*r)
        place = (k - (count - 1) / 2) * spread / count
        lift = size + (0.012 if k % 3 == 1 else 0)
        f.cable(pick(mats), [p + across * (place + between(-0.004, 0.004)) + n * (lift + between(0, 0.004)) for p in pts], size, 3)
    long = (pts[-1] - pts[0]).length
    for d in np.arange(ties / 2, long, ties):
        p = pts[0] + along * d
        for a, b in zip(pts, pts[1:]):
            if (a - pts[0]).dot(along) <= d <= (b - pts[0]).dot(along):
                p = a.lerp(b, (d - (a - pts[0]).dot(along)) / max((b - a).dot(along), 1e-6))
        w = spread / 2 + 0.012
        f.tube("steel", [p - across * w + n * 0.001, p - across * w * 0.98 + n * 0.022, p - across * w * 0.8 + n * 0.031, p + across * w * 0.8 + n * 0.031, p + across * w * 0.98 + n * 0.022, p + across * w + n * 0.001], 0.0035, 4)


def console(y0, y1, aft, front_high=1.22):
    """profile in x and z, extruded along y"""
    body = [(aft + 0.88, 0.03), (aft + 0.88, front_high - 0.07), (aft + 0.80, front_high), (aft + 0.62, front_high), (aft + 0.275, 0.865), (aft + 0.02, 0.80), (aft, 0.775), (aft, 0.735), (aft + 0.05, 0.71), (aft + 0.20, 0.12), (aft + 0.20, 0.03)]
    with f.wall((0, 0, 0), (1, 0, 0), (0, 0, 1)):
        f.prism("grey", body, -y1, -y0, 0.007, 3)
        cheek = [(x + dx, z + dz) for (x, z), (dx, dz) in zip(body, [(0.006, 0), (0.008, 0.003), (0.003, 0.012), (-0.006, 0.013), (-0.010, 0.014), (-0.008, 0.016), (-0.014, 0.004), (-0.014, -0.006), (-0.005, -0.008), (-0.006, 0), (-0.006, 0)])]
        for y in (y0, y1):
            f.prism("grey", cheek, -y - 0.016, -y + 0.016, 0.006, 3)
    f.box("dark", (aft + 0.54, (y0 + y1) / 2, 0.045), (0.74, y1 - y0 + 0.02, 0.06), 0.004)
    slope = V((0.345, 0, front_high - 0.865)).normalized()
    ledge = V((0.255, 0, 0.065)).normalized()
    return (V((aft + 0.275, 0, 0.865)), slope, (V((aft + 0.62, 0, front_high)) - V((aft + 0.275, 0, 0.865))).length), (V((aft + 0.02, 0, 0.80)), ledge, 0.263)


def on(place, y):
    """a frame lying in a console face: right is to starboard, up is away from the reader"""
    origin, up, _ = place
    return f.wall((origin.x, y, origin.z), (0, -1, 0), up)


def monitor(name, w, h, v, deep=0.016):
    f.surround("plastic", (0, v, 0), w, h, 0.006, [(0, 0.004), (0.004, deep), (0.010, deep + 0.004), (0.030, deep + 0.004), (0.036, deep), (0.037, 0)], 4)
    f.quad(name, (0, v, 0.0055), w + 0.002, h + 0.002)
    for s in (-1, 1):
        for t in (-1, 1):
            f.screw("steel", s * (w / 2 + 0.02), v + t * (h / 2 + 0.02), deep + 0.004, 0.0045)


def key(x, y, w=0.017, h=0.015, mat="plastic", z=0.004):
    f.box(mat, (x, y, z + 0.004), (w, h, 0.010), 0.0028, 1)


def keyboard(x, y, cols=14, rows=5, pitch=0.0195):
    f.box("dark", (x, y, 0.004), (cols * pitch + 0.03, rows * pitch + 0.03, 0.014), 0.005)
    for r in range(rows):
        for c in range(cols):
            if r == 0 and 4 <= c <= 9:
                if c == 4:
                    key(x + (c + 2.5 - (cols - 1) / 2) * pitch, y + (r - (rows - 1) / 2) * pitch, 6 * pitch - 0.003, 0.0165, "plastic", 0.008)
                continue
            key(x + (c - (cols - 1) / 2) * pitch, y + (r - (rows - 1) / 2) * pitch, 0.0165, 0.0165, "plastic" if 0 < c < cols - 1 else "grey", 0.008)


def trackball(x, y):
    f.box("dark", (x, y, 0.004), (0.13, 0.15, 0.014), 0.008)
    f.torus("steel", (x, y, 0.012), (0, 0, 1), 0.030, 0.0035, 36, 8)
    f.lathe("glass", (x, y, 0.004), (x, y, 0.036), [(0.027, 0), (0.0285, 0.35), (0.024, 0.68), (0.014, 0.92), (0.001, 1)], 30)
    for k in (-1, 0, 1):
        key(x + k * 0.034, y - 0.055, 0.030, 0.020, "grey", 0.009)


def louvres(count, y, x, z, out):
    with f.wall((x, y, z), (-out, 0, 0), (0, 0, 1)):
        for k in range(count):
            v = k * 0.052
            f.prism("grey", [(-0.13, v), (-0.12, v + 0.024), (0.12, v + 0.024), (0.13, v)], -0.002, 0.012, 0.004, 2)
            f.box("plastic", (0, v - 0.0035, 0.006), (0.235, 0.004, 0.010), 0.001, 1)


def helm_console():
    y0, y1, aft = HELM - 1.62, HELM + 0.50, -1.80
    slant, ledge = console(y0, y1, aft)
    for y, screen in ((HELM, "screenHelm"), (HELM - 1.03, "screenLee")):
        with on(slant, y):
            f.box("dark", (0, 0.245, 0.002), (0.72, 0.44, 0.010), 0.004)
            with f.turned((0, 0, 0.006)):
                monitor(screen, 0.44, 0.33, 0.245)
                for s in (-1, 1):
                    for k in range(5):
                        x, v = s * 0.308, 0.10 + 0.052 * k
                        if k == 4:
                            f.lathe("plastic", (x, v + 0.03, 0), (x, v + 0.03, 0.026), [(0.020, 0), (0.020, 0.2), (0.015, 0.35), (0.0135, 1)], 24)
                            f.box("white", (x, v + 0.038, 0.0262), (0.0018, 0.010, 0.0008), 0.0002, 1)
                        else:
                            f.box("steel", (x, v, 0.003), (0.034, 0.034, 0.006), 0.002)
                            f.box(pick(["litGreen", "litAmber", "bone", "bone", "litRed"]), (x, v, 0.009), (0.026, 0.026, 0.012), 0.003)
                        label(x, v + 0.0245, 0.0012, 0.0085)
    with on(ledge, HELM):
        f.box("dark", (0, 0.13, 0.002), (0.94, 0.215, 0.010), 0.004)
        for s in (-1, 1):
            for k in range(4):
                x = s * (0.27 + 0.055 * k)
                f.rod("steel", (x, 0.155, 0.006), (x, 0.155, 0.013), 0.013, 6, 0.001)
                f.lathe("steel", (x, 0.155, 0.010), (x, 0.155 + pick([-1, 1]) * 0.010, 0.040), [(0.0036, 0), (0.004, 0.6), (0.0062, 0.88), (0.002, 1)], 10)
                label(x, 0.188, 0.0078, 0.011)
                label(x, 0.118, 0.0078, 0.009)
                f.rod("steel", (x, 0.070, 0.006), (x, 0.070, 0.011), 0.012, 20)
                f.lathe(pick(["litGreen", "litRed", "litAmber", "litGreen"]), (x, 0.070, 0.008), (x, 0.070, 0.021), [(0.009, 0), (0.009, 0.5), (0.006, 0.9), (0.001, 1)], 16)
    with on(ledge, HELM - 1.03):
        f.box("dark", (0, 0.13, 0.002), (0.94, 0.215, 0.010), 0.004)
        for x in (-0.06, 0.06):
            f.box("plastic", (x, 0.135, 0.012), (0.085, 0.19, 0.020), 0.006)
            f.box("dark", (x, 0.135, 0.0225), (0.014, 0.165, 0.003), 0.001, 1)
            f.lathe("steel", (x, 0.115, 0.02), (x, 0.085, 0.105), [(0.007, 0), (0.006, 1)], 14)
            f.lathe("plastic", (x - 0.030, 0.083, 0.113), (x + 0.030, 0.083, 0.113), [(0.010, 0), (0.017, 0.12), (0.019, 0.5), (0.017, 0.88), (0.010, 1)], 22)
            for k in range(7):
                f.box("white", (x + 0.022, 0.065 + 0.023 * k, 0.0224), (0.014, 0.0018, 0.001), 0.0003, 1)
        trackball(0.24, 0.13)
        for r in range(4):
            for c in range(4):
                key(-0.36 + c * 0.032, 0.075 + r * 0.034, 0.025, 0.025, pick(["plastic", "plastic", "grey", "bone"]), 0.006)
        label(-0.31, 0.212, 0.0078, 0.012, 22)
    column = V((aft + 0.13, HELM, 0.83))
    hub = V((aft + 0.075, HELM, 1.05))
    axis = V((-0.62, 0, 0.78)).normalized()
    f.lathe("plastic", column + V((0.03, 0, -0.05)), column + V((0.02, 0, 0.05)), [(0.075, 0), (0.072, 0.4), (0.052, 0.8), (0.040, 1)], 30)
    f.rod("plastic", column + V((0.02, 0, 0.02)), hub - axis * 0.035, 0.032, 24)
    f.rod("steel", hub - axis * 0.05, hub - axis * 0.028, 0.040, 28)
    wheel(hub, axis)
    for y, out in ((y0 - 0.016, -1), (y1 + 0.016, 1)):
        louvres(6, y, aft + 0.52, 0.22, out)
    with f.wall((aft + 0.885, 0, 0), (0, 1, 0), (0, 0, 1)):
        for y in (HELM - 1.08, HELM - 0.02):
            f.box("grey", (y, 0.60, 0.003), (0.92, 0.86, 0.008), 0.004)
            for s in (-1, 1):
                for t in (-1, 1):
                    f.rod("steel", (y + s * 0.42, 0.60 + t * 0.39, 0.006), (y + s * 0.42, 0.60 + t * 0.39, 0.010), 0.012, 18, 0.001)
    f.box("rubber", (aft - 0.42, HELM - 0.5, 0.034), (0.86, 2.0, 0.018), 0.006)
    top = 1.222
    mug((aft + 0.72, HELM - 0.62, top))
    f.box("plastic", (aft + 0.72, HELM + 0.30, top + 0.012), (0.085, 0.17, 0.026), 0.005)
    with f.turned((aft + 0.72, HELM + 0.30, top + 0.024), "Z", 90):
        handset()
    f.coil("plastic", [(aft + 0.72, HELM + 0.22, top + 0.03), (aft + 0.66, HELM + 0.12, top + 0.014), (aft + 0.74, HELM + 0.04, top + 0.014), (aft + 0.80, HELM + 0.06, top + 0.013)], turns=30)
    f.box("grey", (aft + 0.73, HELM - 0.28, top + 0.022), (0.10, 0.22, 0.046), 0.008)
    with f.wall((aft + 0.679, HELM - 0.28, top + 0.022), (0, -1, 0), (0, 0, 1)):
        label(0, 0, 0.001, 0.028, 21)


def wheel(hub, axis):
    f.torus("wheel", hub, axis, 0.178, 0.0155, 72, 18)
    s = axis.orthogonal().normalized()
    s = (V((0, 1, 0)) - axis * axis.y).normalized()
    o = axis.cross(s)
    for k in range(30):
        t = k * math.tau / 30
        d = s * math.cos(t) + o * math.sin(t)
        f.torus("wheel", hub + d * 0.1775 - axis * 0.004, (-s * math.sin(t) + o * math.cos(t)), 0.0148, 0.0022, 14, 5)
    for a in (90, 210, 330):
        d = s * math.cos(math.radians(a)) + o * math.sin(math.radians(a))
        side = axis.cross(d)
        w = [(-0.017, 0.030), (0.017, 0.030), (0.012, 0.172), (-0.012, 0.172)]
        low, high = [hub + side * x + d * y - axis * 0.006 for x, y in w], [hub + side * x + d * y + axis * 0.004 for x, y in w]
        f.add("wheel", low + high, [[3, 2, 1, 0], [4, 5, 6, 7], [0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7]])
    f.lathe("wheel", hub - axis * 0.030, hub + axis * 0.022, [(0.034, 0), (0.044, 0.25), (0.046, 0.6), (0.038, 0.88), (0.024, 1)], 32)


def mug(p):
    p = V(p)
    f.lathe("white", p, p + V((0, 0, 0.092)), [(0.034, 0), (0.0385, 0.05), (0.040, 0.5), (0.040, 0.97), (0.0385, 1), (0.0365, 0.97), (0.036, 0.8), (0.001, 0.79)], 32)
    f.tube("white", f.curve([p + V(q) for q in ((0, 0.038, 0.075), (0, 0.062, 0.070), (0, 0.068, 0.045), (0, 0.055, 0.022), (0, 0.037, 0.018))], 6), 0.0052, 10)


def radar_console():
    aft, y0, y1 = -1.72, -2.72, -1.06
    slant, ledge = console(y0, y1, aft, 1.24)
    for y, screen in ((-1.48, "screenRadar"), (-2.30, "screenChart")):
        with on(slant, y):
            f.box("dark", (0, 0.25, 0.002), (0.76, 0.46, 0.010), 0.004)
            with f.turned((0, 0, 0.006)):
                monitor(screen, 0.52, 0.39, 0.25)
        with on(ledge, y):
            keyboard(-0.12, 0.13, 15, 5)
            trackball(0.245, 0.13)
    for y, out in ((y0 - 0.016, -1), (y1 + 0.016, 1)):
        louvres(6, y, aft + 0.52, 0.22, out)
    f.box("rubber", (aft - 0.40, (y0 + y1) / 2, 0.034), (0.8, 1.6, 0.018), 0.006)
    binoculars((aft + 0.72, -2.45, 1.242), 20)
    with f.turned((aft + 0.72, -1.55, 1.2425), "Z", -84):
        clipboard("checklist", 0, 0, 0, 0.17)


def binoculars(p, turn=0):
    with f.turned(p, "Z", turn):
        for s in (-1, 1):
            f.lathe("rubber", (-0.075, s * 0.036, 0.032), (0.095, s * 0.036, 0.032), [(0.017, 0), (0.021, 0.03), (0.020, 0.16), (0.024, 0.28), (0.029, 0.45), (0.029, 0.72), (0.0335, 0.80), (0.0335, 0.99), (0.030, 1)], 28)
            f.rod("glass", (0.088, s * 0.036, 0.032), (0.0952, s * 0.036, 0.032), 0.028, 26, 0.002)
        f.rod("plastic", (-0.04, 0, 0.036), (0.05, 0, 0.036), 0.010, 16)
        f.box("rubber", (0.005, 0, 0.036), (0.05, 0.05, 0.016), 0.006)
        f.cable("rubber", [(-0.03, -0.055, 0.03), (-0.09, -0.09, 0.006), (-0.16, -0.03, 0.005), (-0.13, 0.06, 0.005), (-0.05, 0.06, 0.025)], 0.004)


def shelf():
    deep = 0.36
    with f.wall((-LINING, HALF, 0), (0, -1, 0), (0, 0, 1)):
        f.box("grey", (HALF, 1.005, deep / 2), (2 * HALF - 0.28, 0.032, deep), 0.010, 4)
        f.box("rubber", (HALF, 1.0225, deep / 2 - 0.01), (2 * HALF - 0.36, 0.005, deep - 0.07), 0.002)
        f.box("grey", (HALF, 0.955, deep - 0.012), (2 * HALF - 0.28, 0.075, 0.018), 0.005)
        for u in np.arange(0.35, 10.4, 0.86):
            f.box("grey", (u, 0.86, 0.09), (0.012, 0.26, 0.18), 0.003)
        for v, r, mat in ((0.80, 0.022, "wall"), (0.74, 0.016, "wall"), (0.69, 0.020, "red"), (0.60, 0.028, "grey")):
            f.rod(mat, (0.2, v, 0.06), (10.4, v, 0.06), r, 16)
            for u in np.arange(0.5, 10.3, 1.18):
                f.torus("steel", (u, v, 0.06), (1, 0, 0), r + 0.003, 0.003, 18, 5)
                f.box("steel", (u, v, 0.018), (0.022, 0.03, 0.036), 0.003)
    top = 1.0255
    with f.wall((-LINING - deep, 0, 0.955), (0, -1, 0), (0, 0, 1)):
        for u, n in ((-3.2, 6), (-1.1, 18), (0.9, 12), (2.7, 11)):
            label(u, 0, -0.002 + 0.0, 0.026, n)
    front = -LINING - 0.19
    for y, h in ((3.02, 0.17), (0.18, 0.20), (-3.6, 0.17)):
        f.box("grey", (front, y, top + h / 2), (0.22, 0.30, h), 0.014, 4)
        with f.wall((front - 0.111, y, top + h / 2), (0, -1, 0), (0, 0, 1)):
            f.box("dark", (0, 0, 0.001), (0.27, h - 0.03, 0.006), 0.003)
            f.quad("readout", (-0.045, 0.022, 0.0046), 0.15, 0.05)
            for k in range(3):
                f.lathe("plastic", (0.065 + 0.028 * (k % 2), 0.03 - 0.032 * k, 0.003), (0.065 + 0.028 * (k % 2), 0.03 - 0.032 * k, 0.02), [(0.011, 0), (0.010, 1)], 18)
            for k in range(6):
                key(-0.105 + k * 0.024, -0.030, 0.019, 0.014, "bone", 0.002)
        f.cable("plastic", [(front + 0.10, y - 0.05, top + 0.05), (front + 0.16, y - 0.09, top + 0.03), (front + 0.17, y - 0.2, top + 0.008), (front + 0.17, y - 0.5, top + 0.007)], 0.006)
    binoculars((front - 0.02, 1.28, top), 170)
    mug((front + 0.02, 0.62, top))
    with f.turned((front - 0.03, 2.35, top), "Z", -80):
        clipboard("sheet", 0, 0, 0, 0.19)
    for y in (1.72, -0.55, -2.9):
        f.box("plastic", (front, y, top + 0.014), (0.21, 0.09, 0.028), 0.006)
        with f.turned((front, y, top + 0.026)):
            handset("plastic")
        f.coil("plastic", [(front - 0.09, y, top + 0.03), (front - 0.13, y - 0.12, top + 0.014), (front + 0.02, y - 0.20, top + 0.015), (front + 0.13, y - 0.16, top + 0.016)], turns=44)
    f.lathe("white", (front, -1.75, top), (front, -1.75, top + 0.19), [(0.033, 0), (0.036, 0.04), (0.036, 0.72), (0.028, 0.84), (0.020, 0.88), (0.020, 1)], 28)


def pelorus():
    p = V((-0.80, 0.18, 0.025))
    f.lathe("grey", p, p + V((0, 0, 1.12)), [(0.19, 0), (0.19, 0.012), (0.10, 0.03), (0.085, 0.06), (0.080, 0.80), (0.13, 0.86), (0.165, 0.93), (0.165, 1)], 40)
    c = p + V((0, 0, 1.12))
    f.torus("brass", c + V((0, 0, 0.004)), (0, 0, 1), 0.150, 0.012, 56, 10)
    a, b, cc, d = DECALS["where"]["clock"]
    ring = [(math.cos(k * math.tau / 48), math.sin(k * math.tau / 48)) for k in range(48)]
    f.add("decal", [(c.x + 0.142 * x, c.y + 0.142 * y, c.z + 0.002) for x, y in ring], [list(range(48))], [[((a + cc) / 2 + (cc - a) / 2 * -y * 0.96, (b + d) / 2 + (d - b) / 2 * x * 0.96) for x, y in ring]])
    f.torus("plastic", c + V((0, 0, 0.022)), (0, 0, 1), 0.125, 0.009, 48, 8)
    f.box("plastic", c + V((0, 0, 0.030)), (0.26, 0.022, 0.012), 0.003)
    for x, h in ((-0.115, 0.075), (0.115, 0.10)):
        f.box("plastic", c + V((x, 0, 0.03 + h / 2)), (0.014, 0.034, h), 0.004)
    f.rod("plastic", c + V((-0.11, 0, 0.115)), c + V((0.13, 0, 0.115)), 0.022, 24)
    f.rod("glass", c + V((0.126, 0, 0.115)), c + V((0.132, 0, 0.115)), 0.019, 22, 0.001)


def chair(x, y, turn=0):
    with f.turned((x, y, 0.025), "Z", turn):
        f.lathe("steel", (0, 0, 0), (0, 0, 0.62), [(0.27, 0), (0.27, 0.02), (0.24, 0.035), (0.075, 0.07), (0.060, 0.11), (0.060, 0.70), (0.080, 0.74), (0.080, 1)], 40)
        f.torus("steel", (0, 0, 0.30), (0, 0, 1), 0.24, 0.014, 48, 12)
        for a in (45, 135, 225, 315):
            t = math.radians(a)
            f.rod("steel", (0.05 * math.cos(t), 0.05 * math.sin(t), 0.30), (0.235 * math.cos(t), 0.235 * math.sin(t), 0.30), 0.009, 12)
        f.box("dark", (0, 0, 0.64), (0.46, 0.48, 0.045), 0.012)
        f.box("leather", (0.02, 0, 0.725), (0.54, 0.40, 0.125), 0.052, 4)
        for s in (-1, 1):
            f.box("leather", (0.02, s * 0.235, 0.745), (0.52, 0.095, 0.145), 0.045, 4)
        with f.turned((-0.25, 0, 0.78), "Y", -11):
            f.box("dark", (-0.075, 0, 0.36), (0.035, 0.46, 0.70), 0.015)
            for z, h in ((0.16, 0.235), (0.40, 0.235)):
                f.box("leather", (0, 0, z), (0.115, 0.36, h), 0.048, 4)
                for s in (-1, 1):
                    f.box("leather", (0.012, s * 0.222, z), (0.130, 0.095, h), 0.044, 4)
            f.box("leather", (0.004, 0, 0.665), (0.125, 0.34, 0.20), 0.055, 4)
        for s in (-1, 1):
            f.box("dark", (-0.17, s * 0.32, 0.86), (0.05, 0.026, 0.30), 0.008)
            f.box("leather", (0.05, s * 0.325, 1.01), (0.44, 0.085, 0.060), 0.027, 4)
        f.box("steel", (0.36, 0, 0.28), (0.13, 0.36, 0.016), 0.005)
        for s in (-1, 1):
            f.rod("steel", (0.32, s * 0.15, 0.28), (0.10, s * 0.11, 0.62), 0.010, 12)


def chart_table():
    x0, x1, y0, y1, top = -5.95, -4.95, -1.55, 0.35, 0.95
    f.box("cream", ((x0 + x1) / 2, (y0 + y1) / 2, 0.47), (x1 - x0 - 0.08, y1 - y0 - 0.08, 0.86), 0.010)
    f.box("grey", ((x0 + x1) / 2, (y0 + y1) / 2, top - 0.022), (x1 - x0, y1 - y0, 0.044), 0.014, 4)
    for side, right in ((1, 1), (-1, -1)):
        x = x1 - 0.04 if side > 0 else x0 + 0.04
        with f.wall((x, (y0 + y1) / 2, 0), (0, right, 0), (0, 0, 1)):
            for k in range(6):
                v = 0.12 + 0.127 * k + 0.05
                f.box("cream", (0, v, 0.006), (1.72, 0.118, 0.016), 0.006)
                for s in (-0.5, 0.5):
                    f.tube("steel", f.curve([(s - 0.055, v, 0.013), (s - 0.05, v, 0.036), (s, v, 0.042), (s + 0.05, v, 0.036), (s + 0.055, v, 0.013)], 5), 0.0055, 10)
                label(0, v, 0.0148, 0.024)
    with f.wall((-5.45, -0.72, top + 0.0012), (0, -1, 0), (1, 0, 0)):
        picture("chart", 0, 0, 0, 1.12)
        with f.turned((0.18, -0.05, 0.004), "Z", 24):
            for y in (-0.028, 0.028):
                f.box("glass", (0, y, 0), (0.38, 0.034, 0.005), 0.001)
            for x in (-0.11, 0.11):
                f.box("brass", (x, 0, 0.003), (0.012, 0.075, 0.003), 0.001)
        with f.turned((-0.30, 0.14, 0.005), "Z", 65):
            f.rod("yellow", (-0.085, 0, 0), (0.075, 0, 0), 0.0036, 6, 0.0003)
            f.lathe("bone", (0.075, 0, 0), (0.094, 0, 0), [(0.0036, 0), (0.0005, 1)], 6)
        for s in (-1, 1):
            f.lathe("brass", (0.33, 0.20, 0.006), (0.33 + s * 0.026, 0.06, 0.004), [(0.005, 0), (0.0042, 0.5), (0.0008, 1)], 10)
        f.rod("brass", (0.33, 0.20, 0), (0.33, 0.20, 0.014), 0.008, 14)
    f.lathe("dark", (-5.80, 0.20, top), (-5.80, 0.20, top + 0.035), [(0.055, 0), (0.055, 0.6), (0.02, 1)], 26)
    f.cable("steel", [(-5.80, 0.20, top + 0.03), (-5.80, 0.20, top + 0.25), (-5.74, 0.13, top + 0.42), (-5.62, 0.02, top + 0.42)], 0.008, 10, 10)
    f.lathe("dark", (-5.64, 0.04, top + 0.43), (-5.58, -0.03, top + 0.35), [(0.018, 0), (0.030, 0.25), (0.058, 1), (0.054, 0.98), (0.02, 0.4)], 26)
    laptop((-5.45, 0.13, top), 180)


def laptop(p, turn):
    with f.turned(p, "Z", turn):
        f.box("dark", (0, 0, 0.016), (0.24, 0.33, 0.030), 0.007)
        with f.wall((0, 0, 0.031), (0, -1, 0), (1, 0, 0)):
            keyboard(0, 0.02, 15, 5, 0.0185)
        with f.turned((0.115, 0, 0.035), "Y", 14):
            f.box("dark", (0.006, 0, 0.115), (0.018, 0.33, 0.235), 0.007)
            f.box("glass", (-0.0035, 0, 0.12), (0.002, 0.285, 0.18), 0.001, 1)


def ceiling():
    with f.wall((BACK, -HALF, HIGH), (0, 1, 0), (1, 0, 0)):
        f.box("dark", (HALF, 3.5, -0.012), (2 * HALF, 7, 0.01), 0.001, 1)
        lights = {(2, 2), (2, 5), (5, 2), (5, 5), (8, 2), (8, 5)}
        vents, speakers = {(1, 4), (6, 3), (9, 5)}, {(4, 5), (7, 4), (3, 3), (6, 1)}
        su, sv = 2 * HALF / 11, 7 / 7
        for i in range(11):
            for j in range(7):
                u, v = (i + 0.5) * su, (j + 0.5) * sv
                f.box("ceiling", (u, v, between(0.004, 0.008)), (su - 0.010, sv - 0.010, 0.020), 0.005)
                for s in (-1, 1):
                    for t in (-1, 1):
                        f.rod("steel", (u + s * (su / 2 - 0.05), v + t * (sv / 2 - 0.05), 0.014), (u + s * (su / 2 - 0.05), v + t * (sv / 2 - 0.05), 0.020), 0.009, 8, 0.002)
                if (i, j) in lights:
                    f.box("white", (u, v, 0.045), (0.28, 0.72, 0.07), 0.012)
                    f.box("lamp", (u, v, 0.082), (0.23, 0.66, 0.034), 0.014, 4)
                    for t in (-0.2, 0.2):
                        f.box("steel", (u, v + t, 0.085), (0.262, 0.012, 0.036), 0.003)
                elif (i, j) in vents:
                    f.surround("dark", (u, v, 0.014), 0.44, 0.44, 0.01, [(0, 0), (0, 0.016), (0.01, 0.022), (0.04, 0.022), (0.05, 0.012), (0.05, 0)], 3)
                    for k in range(11):
                        with f.turned((u, v - 0.2 + 0.04 * k, 0.024), "X", 38):
                            f.box("dark", (0, 0, 0), (0.44, 0.036, 0.003), 0.001, 1)
                elif (i, j) in speakers:
                    speaker(u, v, 0.012, 0.27, pick(["bone", "white"]))
        for v, n in ((6.35, 13), (5.45, 7), (3.95, 9), (1.9, 8), (0.55, 10)):
            points = [(u, v + between(-0.03, 0.03), 0.018 + (0.09 if 0.4 < (u % 2.9) / 2.9 < 0.55 else 0)) for u in np.arange(0.1, 2 * HALF, 0.72)]
            bundle(points, n, 0.022 * n)
        for u, n in ((0.85, 8), (3.35, 6), (6.35, 7), (9.75, 8)):
            bundle([(u + between(-0.03, 0.03), v, 0.058) for v in np.arange(0.1, 6.95, 0.7)], n, 0.021 * n)
        for u, r, mat in ((1.45, 0.034, "ceiling"), (5.52, 0.026, "red"), (9.0, 0.040, "ceiling")):
            f.rod(mat, (u, 0.05, 0.13), (u, 6.95, 0.13), r, 20)
            for v in np.arange(0.4, 6.8, 1.15):
                f.torus("steel", (u, v, 0.13), (0, 1, 0), r + 0.004, 0.004, 22, 6)
                f.rod("steel", (u, v, 0), (u, v, 0.13 - r), 0.006, 8)
        for v in (1.3, 3.4, 5.2):
            f.lathe("brass", (5.52, v, 0.15), (5.52, v, 0.205), [(0.013, 0), (0.013, 0.5), (0.006, 0.6), (0.006, 0.85), (0.022, 0.88), (0.022, 1)], 18)


def hung(x, y, drop, body):
    """things that hang from the overhead, facing aft"""
    z = HIGH - drop
    f.box("dark", (x, y, HIGH - 0.012), (0.12, 0.16, 0.014), 0.004)
    for s in (-1, 1):
        f.rod("dark", (x, y + s * 0.045, z), (x, y + s * 0.045, HIGH - 0.01), 0.008, 12)
    body(x, y, z)


def overhead():
    def repeater(name):
        def body(x, y, z):
            with f.wall((x - 0.06, y, z - 0.10), (0, -1, 0), (-0.22, 0, 1)):
                f.lathe("grey", (0, 0, -0.10), (0, 0, 0.02), [(0.07, 0), (0.105, 0.25), (0.118, 0.7), (0.118, 1)], 40)
                dial(name, 0, 0, 0.005, 0.092, "grey")
            for s in (-1, 1):
                f.box("grey", (x + 0.0, y + s * 0.13, z - 0.05), (0.05, 0.014, 0.17), 0.004)
                f.lathe("plastic", (x - 0.01, y + s * 0.125, z - 0.09), (x - 0.01, y + s * 0.165, z - 0.09), [(0.024, 0), (0.024, 0.8), (0.018, 1)], 12)
            f.box("grey", (x, y, z + 0.035), (0.06, 0.275, 0.014), 0.004)
            f.cable("plastic", [(x + 0.05, y + 0.02, z - 0.10), (x + 0.13, y + 0.05, z - 0.07), (x + 0.11, y + 0.10, z + 0.06), (x + 0.06, y + 0.13, HIGH - 0.02)], 0.008)
        return body

    def readout(x, y, z):
        with f.wall((x - 0.07, y, z - 0.055), (0, -1, 0), (-0.25, 0, 1)):
            f.box("dark", (0, 0, -0.05), (0.40, 0.145, 0.11), 0.010)
            f.surround("plastic", (0, 0, 0.005), 0.36, 0.105, 0.006, [(0, 0), (0.002, 0.007), (0.012, 0.007), (0.016, 0)], 3)
            f.quad("readout", (0, 0, 0.0062), 0.36, 0.105)
        f.cable("plastic", [(x + 0.05, y + 0.1, z - 0.04), (x + 0.10, y + 0.14, z), (x + 0.08, y + 0.15, HIGH - 0.02)], 0.006)

    def screen(name):
        def body(x, y, z):
            with f.wall((x - 0.04, y, z - 0.13), (0, -1, 0), (-0.36, 0, 1)):
                f.box("dark", (0, 0, -0.022), (0.46, 0.33, 0.05), 0.012)
                monitor(name, 0.40, 0.27, 0, 0.006)
            f.cable("plastic", [(x + 0.05, y - 0.1, z - 0.1), (x + 0.12, y - 0.13, z - 0.02), (x + 0.08, y - 0.12, HIGH - 0.02)], 0.007)
            f.cable("plastic", [(x + 0.05, y - 0.06, z - 0.1), (x + 0.15, y - 0.05, z - 0.03), (x + 0.10, y - 0.02, HIGH - 0.02)], 0.005)
        return body

    hung(-0.62, HELM, 0.13, readout)
    hung(-0.66, HELM + 0.72, 0.11, repeater("dial0"))
    hung(-0.66, HELM - 0.72, 0.11, repeater("dial1"))
    hung(-0.62, 0.18, 0.12, screen("screenChart"))
    hung(-0.66, -0.62, 0.11, repeater("dial2"))
    hung(-0.62, -1.55, 0.13, readout)
    hung(-0.66, -2.35, 0.11, repeater("dial3"))
    hung(-0.62, 3.95, 0.12, screen("screenLee"))
    hung(-0.62, -3.75, 0.12, screen("screenRadar"))
    for x, y in ((-1.35, 3.25), (-2.6, -0.2), (-4.2, 1.6)):
        with f.wall((x, y, HIGH - 0.02), (0, 1, 0), (1, 0, 0)):
            lantern(0, 0, 0)
    for x, y, long in ((-1.05, 1.42, 0.30), (-1.15, -0.95, 0.42)):
        with f.wall((x, y, HIGH - 0.02), (0, 1, 0), (1, 0, 0)):
            f.box("bone", (0, 0, 0.04), (0.13, 0.20, 0.08), 0.014, 4)
            with f.turned((0, 0, 0.078), "Z", 90):
                handset("bone")
            f.coil("bone", [(0.02, -0.09, 0.08), (0.05, -0.15, 0.09 + long), (0.12, -0.08, 0.10 + long), (0.17, 0.05, 0.03)], turns=70)
    with f.wall((-0.75, 4.62, HIGH - 0.02), (0, 1, 0), (1, 0, 0)):
        f.rod("dark", (0, 0, 0), (0, 0, 0.12), 0.012, 14)
        with f.turned((0, -0.02, 0.17), "X", 62):
            f.lathe("orange", (0, 0, -0.05), (0, 0, 0.06), [(0.03, 0), (0.06, 0.3), (0.115, 0.85), (0.118, 1), (0.112, 0.96), (0.05, 0.5)], 40)
            for r in (0.035, 0.06, 0.085, 0.108):
                f.torus("orange", (0, 0, 0.062), (0, 0, 1), r, 0.0025, 40, 6)
            for k in range(12):
                t = k * math.tau / 12
                f.rod("orange", (0, 0, 0.062), (0.11 * math.cos(t), 0.11 * math.sin(t), 0.062), 0.002, 6)


def side_walls():
    for name in ("port", "starboard"):
        origin, right, up, long, windows = WALLS[name]
        with f.wall(origin, right, up):
            solid = (0.06, 0.74) if name == "port" else (6.42, 6.98)
            acoustic(*[solid[0], 1.1, solid[1], 2.5]) if name == "starboard" else None
            for u in np.arange(0.5, 6.9, 0.95):
                f.box("wall", (u, 0.56, 0.012), (0.05, 0.98, 0.03), 0.004)
            f.box("grey", (3.5, 1.005, 0.10), (6.6, 0.030, 0.20), 0.009, 4)
            f.box("rubber", (3.5, 1.022, 0.10), (6.4, 0.005, 0.15), 0.002)
            for v, r, mat in ((0.86, 0.020, "wall"), (0.79, 0.014, "wall"), (0.30, 0.03, "wall")):
                f.rod(mat, (0.1, v, 0.06), (6.8, v, 0.06), r, 16)
            for u, kind in ((1.05, "switch"), (1.9, "box"), (2.7, "phone"), (3.5, "box"), (4.35, "switch"), (5.2, "box"), (5.95, "phone")):
                if kind == "switch":
                    z = junction(u, 0.55, 0.32, 0.36, 0.12, pick(["grey", "cream"]), rise=False)
                    label(u, 0.68, z + 0.001, 0.026)
                    f.rod("plastic", (u, 0.53, z), (u, 0.53, z + 0.02), 0.034, 28, 0.004)
                    f.box("plastic", (u, 0.53, z + 0.026), (0.014, 0.062, 0.022), 0.004)
                elif kind == "box":
                    z = junction(u, 0.52, between(0.2, 0.34), between(0.2, 0.34), 0.10, "grey", rise=False)
                    label(u, 0.55, z + 0.001, 0.03)
                else:
                    telephone(u, 0.62, "plastic", 0.36)
            if name == "port":
                clipboard("watchbill", 0.38, 1.62, 0.004, 0.24)
                telephone(0.62, 1.6)
    chair(-1.55, 4.30, -6)
    chair(-1.75, -4.15, 6)


def back_wall():
    origin, right, up, long, _ = WALLS["back"]
    with f.wall(origin, right, up):
        for u0, u1, v0, v1 in ((0.1, 1.05, 0.2, 2.5), (1.05, 1.95, 0.2, 2.5), (6.35, 7.35, 1.35, 2.5), (9.55, 10.45, 0.2, 2.5)):
            acoustic(u0, v0, u1, v1)
        clipboard("watchbill", 0.6, 1.62, 0.036, 0.26)
        clipboard("frequencies", 1.45, 1.66, 0.036, 0.24)
        switches(2.42, 1.62, 5, 4)
        intercom(3.02, 1.50)
        switches(3.62, 1.72, 4, 3, "grey")
        junction(3.64, 1.22, 0.36, 0.26, 0.12, "grey", rise=False)
        label(3.64, 1.25, 0.143, 0.032, 17)
        door(4.95, 0.10)
        telephone(5.78, 1.62)
        dial("clock", 6.85, 2.05, 0.034, 0.115, "brass")
        telephone(6.55, 1.10, "bone")
        intercom(7.65, 1.66)
        switches(8.32, 1.62, 6, 5)
        extinguisher(6.98, 0.62)
        for u, v, w, h, d in ((2.35, 0.75, 0.62, 0.85, 0.22), (3.12, 0.62, 0.5, 0.66, 0.18), (7.82, 0.72, 0.66, 0.92, 0.24), (8.62, 0.66, 0.48, 0.78, 0.20), (9.16, 1.55, 0.34, 0.46, 0.13), (9.16, 0.80, 0.40, 0.56, 0.16)):
            z = junction(u, v, w, h, d, pick(["grey", "cream", "wall"]), rise=False)
            label(u, v + h * 0.30, z + 0.001, 0.034)
            f.rod("steel", (u + w * 0.36, v - 0.05, z), (u + w * 0.36, v - 0.05, z + 0.022), 0.013, 18)
            f.box("steel", (u + w * 0.36, v - 0.08, z + 0.026), (0.016, 0.09, 0.012), 0.004)
            if w > 0.45:
                for k in range(7):
                    f.box("dark", (u, v - h * 0.22 - k * 0.022, z + 0.001), (w * 0.55, 0.007, 0.003), 0.001, 1)
        for v, n in ((2.36, 12), (2.22, 7)):
            bundle([(u, v + between(-0.012, 0.012), 0.022) for u in np.arange(2.0, 9.5, 0.55)], n, 0.02 * n)
        for v, r in ((0.17, 0.03), (0.24, 0.018)):
            f.rod("wall", (0.1, v, 0.05), (4.3, v, 0.05), r, 18)
            f.rod("wall", (5.6, v, 0.05), (10.4, v, 0.05), r, 18)
        with f.turned((9.99, 1.7, 0.036)):
            f.box("red", (0, 0, 0.01), (0.30, 0.36, 0.022), 0.006)
            label(0, 0.05, 0.022, 0.05, 4)


def door(u, v):
    w, h, r = 0.72, 1.72, 0.14
    c = (u, v + h / 2 + 0.12, 0)
    f.surround("wall", c, w + 0.03, h + 0.03, r, [(0, 0), (0, 0.055), (0.004, 0.060), (0.012, 0.060), (0.016, 0.055), (0.016, 0.008), (0.075, 0.006), (0.078, 0)], 10)
    f.surround("rubber", c, w - 0.01, h - 0.01, r, [(-0.01, 0.02), (-0.006, 0.050), (0.012, 0.054), (0.018, 0.040)], 10)
    path = f.rounded_path(w, h, r, 10)
    outline = [(p.x + c[0], p.y + c[1]) for p, _ in path]
    f.prism("cream", outline, 0.030, 0.056, 0.006)
    for y in (-0.42, 0.06, 0.52):
        f.box("cream", (u, c[1] + y, 0.062), (w - 0.10, 0.045, 0.022), 0.006)
    for y in (-0.62, 0, 0.62):
        for s in (-1, 1):
            x = u + s * (w / 2 + 0.01)
            f.rod("steel", (x, c[1] + y, 0.04), (x, c[1] + y, 0.105), 0.013, 16)
            with f.turned((x, c[1] + y, 0.108), "Z", 78 if s > 0 else 102):
                f.box("steel", (0.062, 0, 0), (0.16, 0.022, 0.014), 0.005)
    f.tube("steel", f.curve([(u + 0.22, c[1] - 0.12, 0.066), (u + 0.22, c[1] - 0.11, 0.105), (u + 0.22, c[1], 0.115), (u + 0.22, c[1] + 0.11, 0.105), (u + 0.22, c[1] + 0.12, 0.066)], 6), 0.010, 12)
    label(u, c[1] + 0.30, 0.0575, 0.075, 17)
    for y in (-0.5, 0.5):
        f.rod("steel", (u - w / 2 - 0.02, c[1] + y - 0.06, 0.055), (u - w / 2 - 0.02, c[1] + y + 0.06, 0.055), 0.016, 16)


def posts():
    for x, y in ((-3.75, 0.72), (-3.75, -2.35)):
        f.rod("wall", (x, y, 0.02), (x, y, HIGH), 0.075, 36, 0.002)
        for z in (0.03, HIGH - 0.03):
            f.rod("wall", (x, y, z - 0.012), (x, y, z + 0.012), 0.125, 36)
        with f.wall((x + 0.075, y, 0), (0, 1, 0), (0, 0, 1)):
            f.box("grey", (0, 1.52, 0.03), (0.14, 0.22, 0.09), 0.010)
            label(0, 1.59, 0.0757, 0.022)
            with f.wall((0, 1.49, 0.078), (0, 1, 0), (-1, 0, 0)):
                handset()
            f.coil("plastic", [(0, 1.40, 0.10), (0.03, 0.98, 0.09), (0.08, 1.02, 0.05), (0.06, 1.40, 0.02)], turns=52)
        for k in range(3):
            t = 2.2 + k * 0.5
            f.rod("plastic", (x + 0.085 * math.cos(t), y + 0.085 * math.sin(t), 1.0), (x + 0.085 * math.cos(t), y + 0.085 * math.sin(t), HIGH), 0.008, 8)


bpy.ops.wm.read_factory_settings(use_empty=True)
for part in (lining, shelf, helm_console, radar_console, pelorus, side_walls, back_wall, chart_table, posts, ceiling, overhead):
    before = sum(len(x) - 2 for p in f.parts.values() for x in p[1])
    part()
    print(part.__name__, sum(len(x) - 2 for p in f.parts.values() for x in p[1]) - before)
print({k: sum(len(x) - 2 for x in p[1]) for k, p in f.parts.items()})
obs = f.objects(COLOURS, TILES)
room = join(list(obs.values()), "bridge")
smooth(room)
print("TRIANGLES", sum(len(p.vertices) - 2 for p in room.data.polygons))

world = bpy.data.worlds.new("sky")
bpy.context.scene.world = world
world.use_nodes = True
nodes, links = world.node_tree.nodes, world.node_tree.links
where, split, ramp = nodes.new("ShaderNodeTexCoord"), nodes.new("ShaderNodeSeparateXYZ"), nodes.new("ShaderNodeMapRange")
links.new(where.outputs["Generated"], split.inputs[0])
links.new(split.outputs["Z"], ramp.inputs["Value"])
ramp.inputs["From Min"].default_value, ramp.inputs["From Max"].default_value = -0.04, 0.06
ramp.inputs["To Min"].default_value, ramp.inputs["To Max"].default_value = 0.30, 1.0
sky = nodes["Background"]
links.new(ramp.outputs[0], sky.inputs["Strength"])
use_gpu(48)
scene = bpy.context.scene
scene.view_settings.view_transform = "AgX"


def look(name, eye, to, lens=24, size=(1500, 940), exposure=0.9):
    camera = bpy.data.objects.new(name, bpy.data.cameras.new(name))
    scene.collection.objects.link(camera)
    camera.data.sensor_width, camera.data.lens, camera.data.clip_start = 36, lens, 0.02
    camera.location = eye
    camera.rotation_euler = (V(to) - V(eye)).to_track_quat("-Z", "Y").to_euler()
    scene.camera = camera
    scene.render.resolution_x, scene.render.resolution_y = size
    scene.view_settings.exposure = exposure
    scene.render.filepath = f"/tmp/lv1/P/{name}.png"
    bpy.ops.render.render(write_still=True)


if MODE == "look":
    ramp.inputs["To Min"].default_value, ramp.inputs["To Max"].default_value = 5, 16
    bpy.data.materials["lamp"].node_tree.nodes["Principled BSDF"].inputs["Emission Strength"].default_value = 30
    look("k1", EYE, EYE + V((1, 0, -0.2)), 22)
    look("k2", EYE, EYE + V((-1, -0.55, -0.12)), 20)
    look("k3", EYE, EYE + V((0.55, -1, -0.22)), 20)
    look("k4", EYE, EYE + V((0.8, 1, -0.2)), 20)
    sys.exit()

light = room.data.uv_layers.new(name="light")
room.data.uv_layers.active = light
only(room)
bpy.ops.object.mode_set(mode="EDIT")
bpy.ops.mesh.select_all(action="SELECT")
bpy.ops.uv.smart_project(angle_limit=math.radians(60), island_margin=0.0003, area_weight=0.0, margin_method="ADD")
bpy.ops.object.mode_set(mode="OBJECT")
bpy.ops.object.mode_set(mode="EDIT")
bpy.ops.mesh.select_all(action="DESELECT")
bpy.ops.object.mode_set(mode="OBJECT")
turning = room.data.materials.find("wheel")
for poly in room.data.polygons:
    poly.select = poly.material_index == turning
bpy.ops.object.mode_set(mode="EDIT")
bpy.ops.mesh.separate(type="SELECTED")
bpy.ops.object.mode_set(mode="OBJECT")
rim = next(ob for ob in bpy.context.selected_objects if ob is not room)
rim.name = rim.data.name = "wheel"
hub, axis = V((-1.725, HELM, 1.05)), V((-0.62, 0, 0.78)).normalized()
settle = Matrix.Translation(hub) @ V((1, 0, 0)).rotation_difference(-axis).to_matrix().to_4x4()
rim.data.transform(settle.inverted())
rim.matrix_world = settle
only(room, rim)
bpy.context.view_layer.objects.active = room
for name, (origin, right, up, long, windows) in WALLS.items():
    right, up = V(right), V(up)
    for u, w in windows:
        light = bpy.data.lights.new("portal", "AREA")
        light.shape, light.size, light.size_y = "RECTANGLE", w, TOP - LOW
        light.cycles.is_portal = True
        ob = bpy.data.objects.new("portal", light)
        out = right.cross(up)
        turn = Matrix((right, up, out)).transposed().to_4x4()
        turn = turn @ Matrix.Rotation(math.pi, 4, "Y")
        turn.translation = V(origin) + right * u + up * (TOP + LOW) / 2 - out * 0.1
        ob.matrix_world = turn
        scene.collection.objects.link(ob)
size = 4096 if MODE == "final" else 2048
scene.cycles.samples = 160 if MODE == "final" else 64


def baked(kind):
    image = bpy.data.images.new(kind, size, size, float_buffer=True)
    for ob in (room, rim):
        for slot in ob.material_slots:
            if slot.material is None:
                continue
            nodes = slot.material.node_tree.nodes
            node = nodes.get("bake") or nodes.new("ShaderNodeTexImage")
            node.name, node.image = "bake", image
            nodes.active = node
    bpy.ops.object.bake(type="DIFFUSE", pass_filter={"DIRECT", "INDIRECT"}, margin=5, margin_type="EXTEND")
    out = np.empty(size * size * 4, np.float32)
    image.pixels.foreach_get(out)
    return denoised(out.reshape(size, size, 4), f"clean-{kind}")[::-1, :, :3].mean(axis=2)


ramp.inputs["To Min"].default_value, ramp.inputs["To Max"].default_value = 0.3, 1.0
daylight = baked("day")
links.remove(sky.inputs["Strength"].links[0])
sky.inputs["Strength"].default_value = 0
bpy.data.materials["lamp"].node_tree.nodes["Principled BSDF"].inputs["Emission Strength"].default_value = 5
lamplight = baked("lamps")
print("LIGHT", np.percentile(daylight, [50, 90, 99]), np.percentile(lamplight, [50, 90, 99]))
np.save("/tmp/lv1/bridge_light.npy", np.dstack([daylight, lamplight]).astype(np.float16))
room.data.uv_layers.active = room.data.uv_layers["surface"]
only(room, rim)
bpy.ops.export_scene.gltf(filepath="/tmp/lv1/bridge-raw.glb", export_format="GLB", export_yup=True, use_selection=True, export_materials="EXPORT", export_image_format="NONE")
print("DONE")
