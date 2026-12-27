"""Fittings shared by the carrier's bridge and the rig's control room. x runs aft to forward with the windows at 0, y to port, z up from the deck."""
import json
from pathlib import Path
from types import SimpleNamespace

from forge import *

HERE = Path(__file__).parent
COLOURS = {
    "wall": ((0.56, 0.60, 0.60), 0.45), "cream": ((0.70, 0.69, 0.62), 0.45), "grey": ((0.30, 0.33, 0.345), 0.42), "dark": ((0.075, 0.08, 0.085), 0.5),
    "ceiling": ((0.035, 0.036, 0.038), 0.5), "acoustic": ((0.62, 0.63, 0.60), 0.6), "floor": ((0.05, 0.09, 0.16), 0.35), "rubber": ((0.022, 0.022, 0.023), 0.8),
    "plastic": ((0.028, 0.029, 0.031), 0.5), "bone": ((0.62, 0.58, 0.47), 0.5), "leather": ((0.030, 0.062, 0.125), 0.5), "steel": ((0.55, 0.55, 0.54), 0.3, 1.0), "brass": ((0.60, 0.42, 0.17), 0.3, 1.0),
    "red": ((0.42, 0.028, 0.020), 0.4), "yellow": ((0.62, 0.36, 0.02), 0.45), "orange": ((0.60, 0.17, 0.02), 0.45), "green": ((0.03, 0.20, 0.10), 0.5), "white": ((0.78, 0.78, 0.75), 0.5),
    "glass": ((0.01, 0.012, 0.012), 0.08), "hole": ((0.004, 0.004, 0.004), 0.9), "lamp": ((1.0, 0.95, 0.86), 0.5, 0.0, 0.0), "decal": ((0.5, 0.5, 0.48), 0.6), "wheel": ((0.022, 0.022, 0.023), 0.5),
    "screenHelm": ((0.01, 0.01, 0.01), 0.15), "screenLee": ((0.01, 0.01, 0.01), 0.15), "screenRadar": ((0.01, 0.01, 0.01), 0.15), "screenChart": ((0.01, 0.01, 0.01), 0.15), "readout": ((0.01, 0.01, 0.01), 0.15), "litGreen": ((0.05, 0.6, 0.15), 0.4), "litRed": ((0.7, 0.05, 0.02), 0.4), "litAmber": ((0.8, 0.4, 0.05), 0.4),
}
TILES = {"wall": 1.3, "cream": 1.1, "grey": 1.2, "dark": 0.9, "ceiling": 0.176, "acoustic": 0.176, "floor": 0.6, "rubber": 0.42, "plastic": 0.3, "leather": 0.24, "steel": 0.4, "white": 1.0, "red": 1.0, "yellow": 1.0, "orange": 1.0}
f = Forge(11)
R = f.rng
pick, between = R.choice, R.uniform
room, DECALS = SimpleNamespace(), {}


def furnish(decals, **sizes):
    room.__dict__.update(sizes)
    DECALS.update(json.loads((HERE / decals).read_text()))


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
    for name, (origin, right, up, long, windows) in room.walls.items():
        with f.wall(origin, right, up):
            slab = lambda u0, v0, u1, v1: f.box("wall", ((u0 + u1) / 2, (v0 + v1) / 2, -0.03), (u1 - u0, v1 - v0, 0.06), 0.001, 1)
            if not windows:
                slab(0, 0, long, room.high)
                continue
            slab(0, 0, long, room.low)
            slab(0, room.top, long, room.high + 0.05)
            edges = sorted([0, long] + [e for u, w in windows for e in (u - w / 2, u + w / 2)])
            for a, b in zip(edges[::2], edges[1::2]):
                slab(a, room.low, b, room.top)
            for n, (u, w) in enumerate(windows):
                window(u, w, n)
    f.box("floor", (room.back / 2, 0, -0.0), (-room.back, 2 * room.half, 0.05), 0.001, 1)
    for name, (origin, right, up, long, _) in room.walls.items():
        with f.wall(origin, right, up):
            f.box("dark", (long / 2, 0.08, 0.008), (long, 0.11, 0.016), 0.006)


def window(u, w, n):
    h, v = room.top - room.low, (room.top + room.low) / 2
    c = (u, v, 0)
    f.surround("wall", c, w - 0.03, h - 0.03, 0.065, [(0, -0.115), (0, 0.026), (0.003, 0.031), (0.008, 0.033), (0.062, 0.033), (0.068, 0.030), (0.070, 0.024), (0.070, -0.002)], 8)
    f.surround("rubber", c, w - 0.03, h - 0.03, 0.065, [(0.004, -0.112), (-0.006, -0.108), (-0.014, -0.098), (-0.016, -0.088), (-0.010, -0.080), (0.002, -0.078)], 8)
    f.surround("steel", c, w - 0.03, h - 0.03, 0.065, [(0.001, -0.074), (-0.004, -0.073), (-0.004, -0.058), (0.001, -0.057)], 8)
    for k in range(9):
        x = u - w / 2 + 0.05 + (w - 0.1) * k / 8
        for y in (room.low - 0.02, room.top + 0.02):
            f.hexbolt("wall", x, y, 0.032, 0.0085)
    for k in range(1, 8):
        for s in (-1, 1):
            f.hexbolt("wall", u + s * (w / 2 + 0.02), room.low + h * k / 8, 0.032, 0.0085)
    x = u + 0.18 * (-1) ** n
    f.box("grey", (x, room.top + 0.155, 0.055), (0.17, 0.12, 0.11), 0.012)
    f.rod("grey", (x + 0.085, room.top + 0.155, 0.055), (x + 0.19, room.top + 0.155, 0.055), 0.043, 22, 0.008)
    for s in (-1, 1):
        for t in (-1, 1):
            f.screw("steel", x + s * 0.07, room.top + 0.155 + t * 0.045, 0.11)
    label(x, room.top + 0.155, 0.1115, 0.022, 19)
    f.cable("plastic", [(x - 0.085, room.top + 0.17, 0.05), (x - 0.14, room.top + 0.175, 0.045), (x - 0.17, room.top + 0.21, 0.03), (x - 0.18, room.high, 0.03)], 0.006)
    if n % 3 == 1:
        f.rod("bone", (u - w / 2 + 0.04, room.top + 0.055, 0.075), (u + w / 2 - 0.04, room.top + 0.055, 0.075), 0.028, 18)
        f.box("green", (u, room.top - 0.03, 0.05), (w - 0.12, 0.13, 0.002), 0.0008, 1)
        f.rod("steel", (u - w / 2 + 0.06, room.top - 0.095, 0.05), (u + w / 2 - 0.06, room.top - 0.095, 0.05), 0.006, 10)
        f.cable("white", [(u + 0.2, room.top - 0.095, 0.052), (u + 0.2, room.top - 0.19, 0.055), (u + 0.203, room.top - 0.24, 0.05)], 0.0016, 5, 5)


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
            f.cable(pick(["plastic", "plastic", "bone", "grey"]), [(x, v + h / 2 + 0.03, deep * 0.5), (x + between(-0.01, 0.01), v + h / 2 + 0.12, 0.03), (x + between(-0.02, 0.02), (v + h / 2 + room.high) / 2, 0.02), (x + between(-0.015, 0.015), room.high - 0.02, 0.02)], between(0.006, 0.009))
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


def mug(p):
    p = V(p)
    f.lathe("white", p, p + V((0, 0, 0.092)), [(0.034, 0), (0.0385, 0.05), (0.040, 0.5), (0.040, 0.97), (0.0385, 1), (0.0365, 0.97), (0.036, 0.8), (0.001, 0.79)], 32)
    f.tube("white", f.curve([p + V(q) for q in ((0, 0.038, 0.075), (0, 0.062, 0.070), (0, 0.068, 0.045), (0, 0.055, 0.022), (0, 0.037, 0.018))], 6), 0.0052, 10)


def binoculars(p, turn=0):
    with f.turned(p, "Z", turn):
        for s in (-1, 1):
            f.lathe("rubber", (-0.075, s * 0.036, 0.032), (0.095, s * 0.036, 0.032), [(0.017, 0), (0.021, 0.03), (0.020, 0.16), (0.024, 0.28), (0.029, 0.45), (0.029, 0.72), (0.0335, 0.80), (0.0335, 0.99), (0.030, 1)], 28)
            f.rod("glass", (0.088, s * 0.036, 0.032), (0.0952, s * 0.036, 0.032), 0.028, 26, 0.002)
        f.rod("plastic", (-0.04, 0, 0.036), (0.05, 0, 0.036), 0.010, 16)
        f.box("rubber", (0.005, 0, 0.036), (0.05, 0.05, 0.016), 0.006)
        f.cable("rubber", [(-0.03, -0.055, 0.03), (-0.09, -0.09, 0.006), (-0.16, -0.03, 0.005), (-0.13, 0.06, 0.005), (-0.05, 0.06, 0.025)], 0.004)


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


def hung(x, y, drop, body):
    """things that hang from the overhead, facing aft"""
    z = room.high - drop
    f.box("dark", (x, y, room.high - 0.012), (0.12, 0.16, 0.014), 0.004)
    for s in (-1, 1):
        f.rod("dark", (x, y + s * 0.045, z), (x, y + s * 0.045, room.high - 0.01), 0.008, 12)
    body(x, y, z)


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
