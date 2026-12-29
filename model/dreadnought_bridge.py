"""Builds the inside of the dreadnought's bridge, behind the red visor, and writes /tmp/lv1/dreadnought-bridge-raw.glb and its light.
Run: blender -b --factory-startup --python dreadnought_bridge.py -- look|draft|final [views]"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from dreadnought import *

FLOOR, CEILING, IN = BALCONY + 0.05, CAB_TOP - 0.2, CAB - 0.22
TALL, LOW, HIGH = CEILING - FLOOR, SILL - FLOOR, HEAD - FLOOR
FLAT, HALF = IN * math.cos(math.pi / 8), IN * math.sin(math.pi / 8)
WHEEL = V((TOWER.x + 2.85, 0, FLOOR + 1.12))
STEEL = (0.30, 0.30, 0.29)
COLOURS.update({
    "wheel": ((0.42, 0.03, 0.015), 0.4), "wheelworn": ((0.36, 0.36, 0.355), 0.35), "bezel": (STEEL, 0.35), "facing": ((0.03, 0.03, 0.03), 0.4), "leather": ((0.11, 0.035, 0.018), 0.5), "chart": ((0.60, 0.55, 0.42), 0.8),
    "wood": ((0.17, 0.070, 0.028), 0.45), "amber": ((0.6, 0.25, 0.03), 0.3), "warning": ((0.45, 0.02, 0.012), 0.4), "rubbers": ((0.012, 0.012, 0.012), 0.8), "coal": ((0.012, 0.012, 0.013), 0.6),
})
CELLS = {"boiler": (0, 1), "knots": (1, 1), "rudder": (2, 1), "compass": (0, 0), "orders": (1, 0), "revs": (2, 0)}
z = lambda h: FLOOR + h
eight = lambda r: ring_of(TOWER, r)


@contextmanager
def at_side(k, back=0.0):
    """a frame on the inside of one of the eight walls, looking inward: right, up, towards the middle"""
    a = math.radians(45 * k)
    way = V((math.cos(a), math.sin(a), 0))
    with f.wall(V((*TOWER, FLOOR)) + way * (FLAT - back), UP.cross(-way), UP):
        yield


@contextmanager
def at_corner(k):
    """the same in the corner after wall `k`"""
    a = math.radians(45 * k + 22.5)
    way = V((math.cos(a), math.sin(a), 0))
    with f.wall(V((*TOWER, FLOOR)) + way * IN, UP.cross(-way), UP):
        yield


def heads(points, r=0.030, mat="plate", out=(0, 0, 1)):
    """fat domed bolts"""
    for p in points:
        f.lathe(mat, V(p) - V(out) * 0.006, V(p) + V(out) * r * 0.8, [(r, 0), (r * 0.98, 0.35), (r * 0.72, 0.75), (r * 0.12, 1)], 14)


def around(at, r, n, out=(0, 0, 1), turn=0.5):
    at, out = V(at), V(out).normalized()
    side = out.orthogonal().normalized()
    return [at + (side * math.cos(math.tau * (k + turn) / n) + out.cross(side) * math.sin(math.tau * (k + turn) / n)) * r for k in range(n)]


def gauge(cell, r, stand=0.10):
    """a black-faced dial in a fat round case, lying in the present frame"""
    across, up = CELLS[cell]
    f.lathe("dark", (0, 0, 0), (0, 0, stand), [(r * 1.26, 0), (r * 1.34, 0.25), (r * 1.34, 0.65), (r * 1.22, 0.94), (r * 1.04, 1)], 56)
    f.torus("barrel", (0, 0, stand), (0, 0, 1), r * 1.08, r * 0.085, 64, 12)
    ring = [(math.cos(a), math.sin(a)) for a in np.linspace(0, math.tau, 56, endpoint=False)]
    f.add("facing", [V((r * 1.02 * x, r * 1.02 * y, stand + 0.004)) for x, y in ring], [list(range(56))], [[((across + 0.5 + 0.475 * x) / 3, (up + 0.5 + 0.475 * y) / 2) for x, y in ring]])


def bulb(mat, at, out, r):
    """a round lamp in a collar behind two crossed bars"""
    at, out = V(at), V(out).normalized()
    f.lathe("dark", at, at + out * r * 0.7, [(r * 1.45, 0), (r * 1.5, 0.4), (r * 1.2, 1)], 32)
    f.lathe(mat, at + out * r * 0.5, at + out * r * 1.7, [(r, 0), (r, 0.3), (r * 0.8, 0.68), (r * 0.42, 0.92), (0.001, 1)], 32)
    side = out.orthogonal().normalized()
    for s in (side, out.cross(side)):
        f.tube("barrel", [at + out * r * 0.6 + s * math.cos(a) * r * 1.22 + out * math.sin(a) * r * 1.32 for a in np.linspace(0, math.pi, 20)], r * 0.09, 10)


def handwheel(at, out, r, mat="redpaint", spokes=5):
    at, out = V(at), V(out).normalized()
    f.torus(mat, at, out, r, r * 0.135, 48, 14)
    f.lathe(mat, at - out * r * 0.18, at + out * r * 0.22, [(r * 0.22, 0), (r * 0.26, 0.5), (r * 0.16, 1)], 20)
    for p in around(at, r, spokes, out):
        f.tube(mat, [at, p], r * 0.085, 10)


def flange(at, along, r):
    at, along = V(at), V(along).normalized()
    f.lathe("plate", at - along * r * 0.30, at + along * r * 0.30, [(r * 1.30, 0), (r * 1.42, 0.12), (r * 1.42, 0.88), (r * 1.30, 1)], 32)


def bellows(path, r, mat="dark"):
    """a ribbed hose"""
    spine = f.curve(path, 10)
    f.tube(mat, spine, r * 0.86, 20)
    long, last = 0.0, spine[0]
    for a, b in zip(spine, spine[1:]):
        long += (b - a).length
        if (b - last).length > r * 0.42:
            f.torus(mat, b, b - a, r * 0.90, r * 0.17, 24, 8)
            last = b


def cell(u0, u1, h0, h1, hole=None, mat="light"):
    """a slab of armour, pierced by a rounded opening (middle u, middle h, wide, tall, corner)"""
    if not hole:
        return f.add(mat, [(u0, h0, 0), (u1, h0, 0), (u1, h1, 0), (u0, h1, 0)], [[0, 1, 2, 3]])
    u, h, wide, tall, r = hole

    def cast(a, inside):
        low, high = 0.0, 6.0
        for _ in range(40):
            t = (low + high) / 2
            low, high = (t, high) if inside(u + t * math.cos(a), h + t * math.sin(a)) else (low, t)
        return u + low * math.cos(a), h + low * math.sin(a)

    def in_hole(x, y):
        dx, dy = max(abs(x - u) - wide / 2 + r, 0), max(abs(y - h) - tall / 2 + r, 0)
        return math.hypot(dx, dy) < r

    in_slab = lambda x, y: u0 < x < u1 and h0 < y < h1
    turns = sorted([math.tau * k / 240 for k in range(240)] + [math.atan2(y - h, x - u) % math.tau for x in (u0, u1) for y in (h0, h1)])
    outer, inner = [cast(a, in_slab) for a in turns], [cast(a, in_hole) for a in turns]
    sheet(mat, [[V((*p, 0)) for p in outer], [V((*p, 0)) for p in inner]], (u, h, -9), closed=True)
    sheet("mid", [[V((*p, 0.01)) for p in inner], [V((*p, -0.19)) for p in inner]], (u, h, -0.1), flip=True, closed=True)
    f.surround("dark", (u, h, 0), wide, tall, r, [(-0.012, -0.06), (-0.012, 0.050), (0.012, 0.085), (0.095, 0.085), (0.125, 0.055), (0.125, -0.01)], 10)
    path = f.rounded_path(wide + 0.107, tall + 0.107, r + 0.053, 3)
    heads([V((u, h, 0.085)) + p for p, _ in path], 0.021, "barrel")
    for a, b in ((-1, 1), (1, 1), (-1, -1), (1, -1)):
        count = max(round((wide - 2 * r) / 0.24), 1)
        if a < 0:
            heads([(u + (wide / 2 - r) * lerp(-1, 1, k / (count + 1)), h + b * (tall / 2 + 0.0535), 0.085) for k in range(1, count + 1)], 0.021, "barrel")


def shell():
    """armour walls over a teak deck, opened by the band of red glass that runs round every side but the one with the door"""
    f.add("deck", [V((*p, FLOOR)) for p in eight(IN)], [list(range(8))])
    f.add("light", [V((*p, CEILING)) for p in eight(IN)], [list(range(8))[::-1]])
    pane = (0.0, (LOW + HIGH) / 2 - 0.01, 2 * HALF - 0.44, HIGH - LOW - 0.10, 0.06)
    for k in range(8):
        with at_side(k):
            cell(-HALF, HALF, 0.92, TALL, None if k == 4 else pane)
            cell(-HALF, HALF, 0.0, 0.92, None, "mid")
            f.box("plate", (0, 0.92, 0.0), (2 * HALF - 0.1, 0.15, 0.13), 0.055, 4)
            f.box("dark", (0, 0.07, 0.0), (2 * HALF - 0.02, 0.22, 0.20), 0.07, 4)
            if k != 4:
                heads([(u, 0.92, 0.065) for u in np.linspace(-1.12, 1.12, 5)], 0.026, "barrel")
    for k in range(8):
        with at_corner(k):
            f.lathe("plate", (0, 0, -0.02), (0, TALL, -0.02), [(0.20, 0), (0.20, 1)], 28)
            for h, tall, r in ((0.10, 0.30, 0.275), (0.92, 0.17, 0.255), (TALL - 0.16, 0.34, 0.30)):
                f.lathe("dark", (0, h - tall / 2, -0.02), (0, h + tall / 2, -0.02), [(r - 0.05, 0), (r, 0.18), (r, 0.82), (r - 0.05, 1)], 28)


def ceiling():
    """bent ribs running up to a hub with the big lamp in it"""
    top = V((*TOWER, CEILING))
    for k in range(8):
        a = math.radians(45 * k + 22.5)
        way = V((math.cos(a), math.sin(a), 0))
        f.tube("plate", f.curve([top + way * (IN - 0.16) - UP * 0.42, top + way * (IN - 0.42) - UP * 0.17, top + way * (IN - 1.1) - UP * 0.075, top + way * 0.4 - UP * 0.055], 8), 0.095, 16)
        heads([top + way * d - UP * 0.168 for d in (0.95, 1.65, 2.35)], 0.026, "barrel", (0, 0, -1))
    f.lathe("dark", top + UP * 0.01, top - UP * 0.24, [(0.66, 0), (0.66, 0.45), (0.58, 0.8), (0.46, 1)], 48)
    heads(around(top - UP * 0.215, 0.53, 8, UP), 0.030, "barrel", (0, 0, -1))
    bulb("lamp", top - UP * 0.16, -UP, 0.25)
    pipe = f.curve([top + V((1.35, 3.30, -0.20)), top + V((0.6, 2.2, -0.24)), top + V((-0.9, 1.55, -0.26)), top + V((-2.2, 1.35, -0.26)), top + V((-3.45, 1.15, -0.24))], 10)
    f.tube("pipe", pipe, 0.095, 20)
    for i in (8, 19, 30):
        flange(pipe[i], pipe[i + 1] - pipe[i], 0.095)


def brow():
    """over the forward window: one big pressure dial, a few fat lamps and the whistle pull"""
    with at_side(0):
        with f.wall((HALF - 0.20, 0, 0), (0, 0, 1), (0, 1, 0)):
            f.prism("light", [(-0.02, 2.82), (0.26, 2.82), (0.40, 2.90), (0.44, TALL + 0.02), (-0.02, TALL + 0.02)], 0, 2 * HALF - 0.40, 0.075, 4)
        with f.wall((0, 3.04, 0.415), (1, 0, 0), (0, 1, 0.12)):
            with f.turned((-0.62, 0.0, -0.03)):
                gauge("boiler", 0.130, 0.12)
            heads([(u, v, 0.0) for u in (-1.22, 1.22) for v in (-0.07, 0.10)], 0.030, "barrel")
        for u, r, mat in ((0.16, 0.070, "lamp"), (0.43, 0.055, "amber"), (0.66, 0.055, "warning")):
            bulb(mat, (u, 3.04, 0.40), (0, -0.12, 1), r)
        f.tube("chain", [V((1.02, 2.86, 0.36)), V((1.02, 2.54, 0.37))], 0.012, 10)
        f.lathe("redpaint", (1.02, 2.57, 0.37), (1.02, 2.38, 0.37), [(0.012, 0), (0.030, 0.15), (0.052, 0.62), (0.046, 0.88), (0.010, 1)], 24)


def helm():
    """a barrel of a pedestal with a fat red wheel"""
    foot = V((WHEEL.x + 0.44, 0, FLOOR))
    f.lathe("light", foot, foot + UP * 1.20, [(0.36, 0), (0.36, 0.08), (0.29, 0.12), (0.31, 0.45), (0.29, 0.78), (0.25, 0.92), (0.16, 0.985), (0.02, 1)], 48)
    for h, r in ((0.05, 0.40), (0.42, 0.335), (0.80, 0.320)):
        f.lathe("dark", foot + UP * (h - 0.05), foot + UP * (h + 0.05), [(r - 0.03, 0), (r, 0.22), (r, 0.78), (r - 0.03, 1)], 48)
    for p in around(foot + UP * 0.10, 0.375, 8, UP):
        heads([p], 0.026, "barrel", UP)
    f.lathe("dark", WHEEL + V((0.36, 0, 0)), WHEEL + V((0.10, 0, 0)), [(0.17, 0), (0.17, 0.45), (0.12, 0.7), (0.10, 1)], 36)
    f.lathe("wheelworn", WHEEL + V((0.12, 0, 0)), WHEEL, [(0.055, 0), (0.055, 1)], 24)
    spin = lambda a, r, d=0.0: WHEEL + V((d, r * math.cos(a), r * math.sin(a)))
    f.torus("wheel", WHEEL, (1, 0, 0), 0.40, 0.043, 96, 20)
    for k in range(8):
        a = math.tau * k / 8
        f.tube("wheelworn", [spin(a, 0.05), spin(a, 0.40)], 0.021, 14)
        f.lathe("wheelworn", spin(a, 0.345), spin(a, 0.455), [(0.030, 0), (0.054, 0.15), (0.054, 0.85), (0.030, 1)], 20)
        f.lathe("wheel", spin(a, 0.445), spin(a, 0.580), [(0.018, 0), (0.026, 0.2), (0.033, 0.65), (0.026, 0.92), (0.008, 1)], 18)
    f.lathe("wheel", WHEEL + V((0.06, 0, 0)), WHEEL - V((0.085, 0, 0)), [(0.090, 0), (0.105, 0.25), (0.100, 0.6), (0.060, 0.92), (0.005, 1)], 36)


def binnacle():
    """a brass compass bowl on a stout post, with an iron ball either side"""
    foot = V((WHEEL.x + 0.16, 0.98, FLOOR))
    f.lathe("mid", foot, foot + UP * 0.94, [(0.24, 0), (0.24, 0.05), (0.15, 0.10), (0.135, 0.5), (0.16, 0.88), (0.20, 1)], 40)
    heads(around(foot + UP * 0.045, 0.200, 6, UP), 0.022, "barrel", UP)
    f.lathe("brass", foot + UP * 0.92, foot + UP * 1.12, [(0.14, 0), (0.225, 0.35), (0.245, 0.8), (0.245, 1)], 48)
    with f.wall(foot + UP * 1.105, (0, -1, 0), (1, 0, 0.0)):
        with f.turned((0, 0, 0.0), "X", 0):
            gauge("compass", 0.185, 0.05)
    for s in SIDES:
        f.tube("mid", [foot + V((0, s * 0.18, 0.98)), foot + V((0, s * 0.33, 1.02))], 0.032, 14)
        ball = foot + V((0, s * 0.375, 1.06))
        f.lathe("redpaint" if s > 0 else "dark", ball - UP * 0.105, ball + UP * 0.105, [(0.105 * math.sin(a), (1 - math.cos(a)) / 2) for a in np.linspace(0.01, math.pi - 0.01, 18)], 32)


def telegraph():
    """a big drum of an engine telegraph"""
    x, y = WHEEL.x + 0.10, -0.98
    foot = V((x, y, FLOOR))
    f.lathe("light", foot, foot + UP * 0.86, [(0.23, 0), (0.23, 0.06), (0.13, 0.13), (0.115, 0.55), (0.15, 0.95), (0.15, 1)], 40)
    heads(around(foot + UP * 0.05, 0.19, 6, UP), 0.022, "barrel", UP)
    c = foot + UP * 1.08
    way = V((-1, 0.28, 0.16)).normalized()
    f.lathe("dark", c - way * 0.15, c + way * 0.15, [(0.19, 0), (0.25, 0.12), (0.265, 0.3), (0.265, 0.85), (0.24, 1)], 64)
    f.lathe("redpaint", c - way * 0.03, c + way * 0.03, [(0.262, 0), (0.278, 0.2), (0.278, 0.8), (0.262, 1)], 64)
    with f.wall(c + way * 0.10, UP.cross(way), UP):
        gauge("orders", 0.200, 0.06)
        f.lathe("brass", (0, 0, 0.055), (0, 0, 0.125), [(0.040, 0), (0.040, 0.6), (0.022, 1)], 28)
        with f.turned((0, 0, 0.095), "Z", -72):
            f.box("brass", (0, 0.145, 0), (0.034, 0.29, 0.020), 0.009, 4)
            f.lathe("redpaint", (0, 0.27, 0), (0, 0.42, 0), [(0.015, 0), (0.034, 0.2), (0.038, 0.7), (0.012, 1)], 22)


def steam_pipes():
    """under the port bow window: fat pipes, a valve and a small dial on its own stalk"""
    with at_side(1):
        for h, w, r in ((0.40, 0.20, 0.135), (0.72, 0.15, 0.080)):
            f.tube("pipe", [V((-1.36, h, w)), V((1.36, h, w))], r, 24)
            for u in ((-0.95, 0.15, 1.05) if r > 0.1 else (-0.55, 0.62)):
                flange((u, h, w), (1, 0, 0), r)
        f.lathe("light", (-0.42, 0.40, 0.20), (-0.42, 0.40, 0.46), [(0.19, 0), (0.19, 0.4), (0.10, 0.62), (0.055, 0.7), (0.045, 1)], 32)
        handwheel((-0.42, 0.40, 0.50), (0, 0, 1), 0.215)
        f.tube("brass", f.curve([V((0.62, 0.74, 0.20)), V((0.62, 0.92, 0.24)), V((0.62, 1.08, 0.23))], 6), 0.028, 14)
        with f.wall((0.62, 1.19, 0.20), (1, 0, 0), (0, 1, -0.35)):
            gauge("revs", 0.125, 0.09)
        f.lathe("light", (0.98, 0.72, 0.15), (0.98, 0.90, 0.27), [(0.07, 0), (0.07, 0.5), (0.03, 0.6), (0.03, 1)], 20)
        handwheel((0.98, 0.915, 0.28), (0, 0.8, 0.55), 0.095, "brass", 4)
    with at_corner(1):
        bellows([V((0.14, 0.46, 0.34)), V((0.02, 0.80, 0.42)), V((-0.02, 1.60, 0.36)), V((0.0, 2.45, 0.36)), V((0.02, 2.95, 0.44))], 0.115)
        for h, w in ((1.25, 0.36), (2.35, 0.34)):
            f.box("plate", (0, h, w - 0.10), (0.34, 0.12, 0.26), 0.04, 4)


def shell_rack():
    """great stubby shells standing under the port side lights, one of them gone"""
    with at_side(2):
        for h in (0.16, 0.52):
            f.box("dark", (-0.10, h, 0.27), (2.16, 0.11, 0.46), 0.045, 4)
        for k in range(5):
            u = -0.94 + 0.42 * k
            f.torus("barrel", (u, 0.58, 0.29), (0, 1, 0), 0.165, 0.022, 36, 10)
            if k == 3:
                f.lathe("bore", (u, 0.572, 0.29), (u, 0.580, 0.29), [(0.15, 0), (0.15, 1)], 28)
                continue
            tip = 1.02 + 0.03 * (k % 2)
            f.lathe("bronze" if k != 1 else "barrel", (u, 0.20, 0.29), (u, tip, 0.29), [(0.145, 0), (0.145, 0.62), (0.130, 0.74), (0.095, 0.87), (0.045, 0.97), (0.004, 1)], 36)
            f.lathe("redpaint", (u, 0.690, 0.29), (u, 0.745, 0.29), [(0.140, 0), (0.151, 0.2), (0.151, 0.8), (0.140, 1)], 36)
    with at_side(2):
        for u, h, bend in ((1.18, 1.04, 0.24), (1.35, 1.16, 0.28)):
            f.tube("brass", f.curve([V((u, TALL - 0.02, 0.18)), V((u, 2.55, 0.18)), V((u, h + 0.22, 0.18)), V((u, h + 0.05, 0.21)), V((u - 0.01, h, bend))], 7), 0.030, 16)
            f.lathe("brass", (u - 0.01, h, bend - 0.02), (u - 0.03, h - 0.03, bend + 0.13), [(0.032, 0), (0.044, 0.4), (0.088, 0.92), (0.092, 1), (0.080, 0.97), (0.030, 0.4), (0.004, 0.38)], 32)
            for v in (1.30, 2.98):
                f.box("dark", (u, v, 0.095), (0.13, 0.07, 0.21), 0.025, 4)


def bench():
    """the captain's bench and a sloping chart table on the port quarter, a lantern over them"""
    with at_side(3):
        f.box("mid", (0.58, 0.24, 0.30), (1.24, 0.44, 0.58), 0.10, 4)
        f.box("light", (0.58, 0.24, 0.585), (1.00, 0.30, 0.05), 0.024, 4)
        f.tube("barrel", f.curve([V((0.49, 0.27, 0.60)), V((0.49, 0.27, 0.66)), V((0.67, 0.27, 0.66)), V((0.67, 0.27, 0.60))], 5), 0.015, 10)
        f.box("leather", (0.58, 0.54, 0.32), (1.20, 0.18, 0.60), 0.085, 4)
        f.box("leather", (0.58, 0.86, 0.10), (1.18, 0.42, 0.17), 0.080, 4)
        f.lathe("redpaint", (0.12, 0.72, 0.16), (0.12, 0.72, 0.52), [(0.01, 0), (0.09, 0.06), (0.115, 0.3), (0.115, 0.7), (0.09, 0.94), (0.01, 1)], 28)
        f.box("light", (-0.70, 0.44, 0.36), (1.26, 0.86, 0.68), 0.09, 4)
        for h in (0.24, 0.54):
            f.box("mid", (-0.70, h, 0.700), (1.04, 0.24, 0.05), 0.024, 4)
            f.tube("barrel", f.curve([V((-0.80, h + 0.02, 0.715)), V((-0.80, h + 0.02, 0.77)), V((-0.60, h + 0.02, 0.77)), V((-0.60, h + 0.02, 0.715))], 5), 0.015, 10)
        with f.turned((-0.70, 0.985, 0.38), "X", -74):
            f.box("wood", (0, 0, 0.0), (1.36, 0.84, 0.07), 0.030, 4)
            f.add("chart", [V((a * 0.58, b * 0.35, 0.0365)) for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1))], [[0, 1, 2, 3]], [[(0, 0), (0, 1), (1, 1), (1, 0)]])
            heads([(a * 0.62, b * 0.375, 0.034) for a in SIDES for b in SIDES], 0.024, "brass")
            f.box("wood", (0, -0.395, 0.055), (1.36, 0.05, 0.07), 0.018, 4)
        with f.turned((0.70, 0.58, 0.0)):
            f.tube("dark", f.curve([V((0.28, 2.38, -0.01)), V((0.28, 2.42, 0.14)), V((0.28, 2.32, 0.26))], 6), 0.022, 12)
            f.lathe("brass", (0.28, 2.31, 0.26), (0.28, 1.89, 0.26), [(0.02, 0), (0.03, 0.12), (0.10, 0.24), (0.105, 0.30), (0.07, 0.31), (0.07, 0.80), (0.11, 0.81), (0.115, 0.95), (0.06, 1)], 32)
            f.lathe("lamp", (0.28, 2.18, 0.26), (0.28, 1.975, 0.26), [(0.074, 0), (0.092, 0.3), (0.092, 0.7), (0.074, 1)], 28)
            for p in around((0.28, 2.08, 0.26), 0.104, 4, UP):
                f.tube("brass", [p - V((0, 0.115, 0)), p + V((0, 0.115, 0))], 0.008, 8)


def way_out():
    """the weathertight door aft, a lifebuoy on one side of it and an extinguisher on the other"""
    with at_side(4):
        door()
        f.surround("light", (0, 1.05, 0), 1.04, 2.10, 0.16, [(0.0, -0.02), (0.0, 0.15), (0.04, 0.19), (0.13, 0.19), (0.17, 0.15), (0.17, -0.02)], 8)
        heads([(s * 0.605, h, 0.19) for s in SIDES for h in (0.35, 0.85, 1.35, 1.85)], 0.030, "barrel")
        bulb("lamp", (0, 2.52, 0.0), (0, 0, 1), 0.105)
        at = V((1.04, 1.70, 0.11))
        f.torus("whitepaint", at, (0, 0, 1), 0.23, 0.075, 64, 20)
        for k in range(4):
            a = math.tau * (k + 0.5) / 4
            f.tube("redpaint", [at + V((0.23 * math.cos(t), 0.23 * math.sin(t), 0)) for t in np.linspace(a - 0.24, a + 0.24, 10)], 0.079, 20)
        f.box("dark", (1.04, 2.02, 0.07), (0.09, 0.07, 0.20), 0.025, 4)
        f.lathe("redpaint", (-1.02, 1.06, 0.15), (-1.02, 1.66, 0.15), [(0.09, 0), (0.115, 0.05), (0.118, 0.12), (0.118, 0.82), (0.085, 0.95), (0.030, 1)], 32)
        f.lathe("brass", (-1.02, 1.64, 0.15), (-1.02, 1.75, 0.15), [(0.030, 0), (0.030, 0.4), (0.048, 0.5), (0.048, 0.85), (0.015, 1)], 20)
        f.cable("rubbers", [(-1.02, 1.71, 0.18), (-0.88, 1.70, 0.22), (-0.86, 1.45, 0.21), (-0.885, 1.20, 0.19)], 0.018, 8, 12)
        f.box("dark", (-1.02, 1.36, 0.06), (0.27, 0.09, 0.17), 0.03, 4)


def stove():
    """a pot-bellied stove on its hearth, a kettle on top and a scuttle of coal beside it"""
    with at_side(5):
        u, w = 0.10, 0.62
        f.box("iron", (u - 0.05, 0.03, w - 0.03), (1.35, 0.07, 1.02), 0.03, 4)
        for a in (45, 135, 225, 315):
            t = math.radians(a)
            f.tube("dark", f.curve([V((u + 0.20 * math.cos(t), 0.30, w + 0.20 * math.sin(t))), V((u + 0.27 * math.cos(t), 0.20, w + 0.27 * math.sin(t))), V((u + 0.29 * math.cos(t), 0.07, w + 0.29 * math.sin(t)))], 5), 0.035, 12)
        f.lathe("dark", (u, 0.24, w), (u, 1.10, w), [(0.16, 0), (0.24, 0.06), (0.255, 0.16), (0.235, 0.24), (0.315, 0.42), (0.325, 0.55), (0.27, 0.76), (0.225, 0.84), (0.275, 0.88), (0.285, 0.95), (0.27, 1)], 48)
        for h, r in ((0.45, 0.250), (0.715, 0.338), (0.945, 0.245)):
            f.torus("iron", (u, h, w), (0, 1, 0), r, 0.022, 48, 10)
        with f.turned((u, 0.70, w)):
            f.lathe("iron", (0, 0, 0.27), (0, 0, 0.37), [(0.165, 0), (0.165, 0.75), (0.14, 1)], 36)
            f.lathe("lamp", (0, 0, 0.36), (0, 0, 0.374), [(0.105, 0), (0.105, 1)], 28)
            for k in range(4):
                f.box("iron", (-0.075 + 0.05 * k, 0, 0.380), (0.020, 0.215, 0.022), 0.007, 2)
            f.tube("brass", [V((0.15, 0.0, 0.37)), V((0.15, 0.0, 0.44))], 0.020, 12)
        flue = f.curve([V((u, 1.08, w - 0.05)), V((u, 1.75, w - 0.05)), V((u, 2.38, w - 0.05)), V((u, TALL + 0.02, w - 0.05))], 8)
        f.tube("iron", flue, 0.105, 24)
        for i in (6, 13):
            flange(flue[i], flue[i + 1] - flue[i], 0.105)
        f.lathe("plate", (u, TALL + 0.01, w - 0.05), (u, TALL - 0.07, w - 0.05), [(0.24, 0), (0.24, 0.6), (0.18, 1)], 36)
        k = V((u + 0.05, 1.10, w + 0.13))
        f.lathe("redpaint", k, k + V((0, 0.19, 0)), [(0.10, 0), (0.125, 0.15), (0.120, 0.5), (0.075, 0.85), (0.02, 1)], 32)
        f.lathe("brass", k + V((0, 0.18, 0)), k + V((0, 0.22, 0)), [(0.012, 0), (0.020, 0.6), (0.004, 1)], 14)
        f.tube("redpaint", f.curve([k + V((0.10, 0.06, 0)), k + V((0.16, 0.10, 0)), k + V((0.19, 0.17, 0))], 5), 0.020, 12)
        f.tube("dark", [k + V((0.10 * math.cos(t), 0.13 + 0.15 * math.sin(t), 0)) for t in np.linspace(0.15, math.pi - 0.15, 18)], 0.011, 10)
        s = V((u - 0.78, 0.06, w - 0.10))
        f.lathe("mid", s, s + V((0, 0.36, 0)), [(0.15, 0), (0.16, 0.05), (0.215, 0.95), (0.225, 1), (0.200, 0.98), (0.180, 0.70), (0.004, 0.68)], 36)
        for n in range(26):
            t, r = n * 2.4, 0.175 * math.sqrt((n % 13 + 0.5) / 13)
            size = 0.050 + 0.018 * ((n * 7) % 5) / 5
            with f.turned(s + V((r * math.cos(t), 0.27 + 0.05 * (n > 12) + 0.04 * (1 - r / 0.18), r * math.sin(t))), "XYZ"[n % 3], 37 * n):
                f.box("coal", (0, 0, 0), (size * 1.5, size * 1.2, size * 1.3), size * 0.35, 1)


def gun_levers():
    """the starboard side: a frame of big levers, each thrown its own way, and the firing button in its cage"""
    with at_side(6):
        f.box("mid", (-0.70, 0.36, 0.34), (1.40, 0.72, 0.62), 0.13, 4)
        with f.wall((-0.02, 0.0, 0.0), (0, 0, 1), (0, 1, 0)):
            arc = [(0.34 + 0.34 * math.cos(a), 0.56 + 0.34 * math.sin(a)) for a in np.linspace(0, math.pi, 22)]
            f.prism("light", [(0.02, 0.50), (0.66, 0.50), *arc[1:-1]], 0.06, 1.30, 0.035, 4)
        for k, (throw, mat) in enumerate(((26, "redpaint"), (-18, "whitepaint"), (30, "whitepaint"), (-24, "redpaint"), (8, "brass"))):
            u = -1.20 + 0.255 * k
            f.torus("bore", (u, 0.56, 0.34), (1, 0, 0), 0.337, 0.012, 64, 6)
            with f.turned((u, 0.56, 0.34), "X", throw):
                f.tube("barrel", [V((0, 0.28, 0)), V((0, 0.80, 0))], 0.022, 14)
                f.lathe("dark", (0, 0.335, 0), (0, 0.40, 0), [(0.055, 0), (0.055, 0.4), (0.026, 1)], 20)
                f.lathe(mat, (0, 0.72, 0), (0, 0.94, 0), [(0.022, 0), (0.040, 0.15), (0.046, 0.65), (0.034, 0.93), (0.006, 1)], 22)
        f.box("light", (-0.62, 3.03, 0.10), (1.34, 0.38, 0.22), 0.075, 4)
        heads([(-0.62 + a * 0.59, 3.03 + b * 0.12, 0.208) for a in SIDES for b in SIDES], 0.026, "barrel")
        with f.turned((-0.92, 3.03, 0.20)):
            gauge("knots", 0.120, 0.09)
        b = V((-0.52, 3.03, 0.205))
        f.lathe("brass", b, b + V((0, 0, 0.05)), [(0.105, 0), (0.105, 0.6), (0.085, 1)], 36)
        f.lathe("warning", b + V((0, 0, 0.04)), b + V((0, 0, 0.125)), [(0.055, 0), (0.055, 0.35), (0.082, 0.42), (0.078, 0.72), (0.045, 0.94), (0.002, 1)], 32)
        bulb("amber", (-0.22, 3.03, 0.205), (0, 0, 1), 0.048)
        f.lathe("light", (0.76, 0.18, 0.30), (0.76, 0.84, 0.30), [(0.20, 0), (0.255, 0.05), (0.255, 0.30), (0.27, 0.32), (0.27, 0.38), (0.255, 0.40), (0.255, 0.88), (0.20, 1)], 40)
        handwheel((0.76, 0.95, 0.30), (0, 1, 0), 0.15, "redpaint", 4)
        f.tube("brass", [V((0.76, 0.82, 0.30)), V((0.76, 0.95, 0.30))], 0.03, 14)
        f.tube("pipe", f.curve([V((0.76, 0.32, 0.30)), V((1.10, 0.32, 0.28)), V((1.28, 0.42, 0.22)), V((1.30, 0.80, 0.18)), V((1.30, 1.08, 0.14)), V((1.30, 1.14, -0.02))], 7), 0.050, 16)


def spyglass():
    """a stubby great telescope in a ball mount at the starboard bow window, above a round-doored locker"""
    with at_side(7):
        f.box("light", (0.10, 0.40, 0.26), (2.00, 0.78, 0.54), 0.12, 4)
        f.lathe("dark", (-0.44, 0.41, 0.52), (-0.44, 0.41, 0.60), [(0.27, 0), (0.27, 0.6), (0.23, 1)], 44)
        heads(around((-0.44, 0.41, 0.60), 0.20, 6), 0.022, "barrel")
        handwheel((-0.44, 0.41, 0.66), (0, 0, 1), 0.105, "barrel", 3)
        f.tube("barrel", [V((-0.44, 0.41, 0.58)), V((-0.44, 0.41, 0.66))], 0.024, 12)
        for n in range(4):
            f.box("dark", (0.52, 0.24 + 0.105 * n, 0.53), (0.62, 0.050, 0.05), 0.020, 4)
        c = V((-0.16, 1.80, 0.42))
        f.lathe("mid", (-0.16, 0.76, 0.38), (-0.16, 1.66, 0.42), [(0.20, 0), (0.20, 0.12), (0.10, 0.30), (0.09, 0.7), (0.14, 1)], 32)
        f.lathe("dark", c - V((0, 0.19, 0)), c + V((0, 0.19, 0)), [(0.19 * math.sin(a), (1 - math.cos(a)) / 2) for a in np.linspace(0.01, math.pi - 0.01, 22)], 40)
        way = V((-0.22, 0.10, -1.0)).normalized()
        f.lathe("barrel", c - way * 0.12, c + way * 0.52, [(0.105, 0), (0.105, 0.35), (0.125, 0.37), (0.125, 0.52), (0.115, 0.54), (0.115, 0.82), (0.145, 0.85), (0.145, 1), (0.115, 0.995), (0.110, 0.86), (0.004, 0.85)], 44)
        f.lathe("brass", c - way * 0.10, c - way * 0.46, [(0.092, 0), (0.092, 0.42), (0.074, 0.46), (0.074, 0.80), (0.098, 0.84), (0.098, 1), (0.070, 0.99), (0.065, 0.90), (0.003, 0.89)], 36)
        for s in SIDES:
            f.tube("redpaint", f.curve([c + V((s * 0.17, -0.02, 0.05)), c + V((s * 0.27, -0.04, 0.16)), c + V((s * 0.27, -0.05, 0.30))], 5), 0.021, 12)
        m = V((0.72, 0.785, 0.30))
        f.lathe("whitepaint", m, m + V((0, 0.125, 0)), [(0.052, 0), (0.058, 0.08), (0.058, 1), (0.050, 0.98), (0.048, 0.25), (0.002, 0.24)], 28)
        f.torus("whitepaint", m + V((0.068, 0.062, 0)), (0, 0, 1), 0.034, 0.010, 24, 10)
        f.lathe("redpaint", m + V((0, 0.088, 0)), m + V((0, 0.106, 0)), [(0.0575, 0), (0.0595, 0.2), (0.0595, 0.8), (0.0575, 1)], 28)
    with at_corner(7):
        at = V((0, 2.42, 0.17))
        f.tube("dark", f.curve([V((0, 2.10, 0.12)), V((0, 2.22, 0.24)), at], 6), 0.035, 14)
        f.lathe("redpaint", at - V((0, 0, 0.10)), at + V((0, -0.06, 0.34)), [(0.05, 0), (0.07, 0.15), (0.060, 0.30), (0.085, 0.6), (0.165, 0.93), (0.180, 1), (0.160, 0.98), (0.07, 0.6), (0.004, 0.55)], 40)


def hatch():
    """a round hatch in the deck, off to one side"""
    at = V((TOWER.x - 1.55, -1.10, FLOOR))
    f.lathe("light", at - UP * 0.02, at + UP * 0.12, [(0.56, 0), (0.56, 0.6), (0.50, 1)], 56)
    f.lathe("mid", at + UP * 0.06, at + UP * 0.20, [(0.46, 0), (0.46, 0.55), (0.36, 0.9), (0.02, 1)], 56)
    heads(around(at + UP * 0.105, 0.51, 10, UP), 0.026, "barrel", UP)
    f.tube("barrel", [at + UP * 0.18, at + UP * 0.29], 0.032, 14)
    handwheel(at + UP * 0.29, UP, 0.19, "redpaint", 4)
    f.box("dark", at + V((-0.50, 0, 0.13)), (0.20, 0.34, 0.12), 0.045, 4)


BRIDGE = (shell, ceiling, brow, helm, binnacle, telegraph, steam_pipes, shell_rack, bench, way_out, stove, gun_levers, spyglass, hatch)
INSIDE_VIEWS = {"helm": ((-2.05, 0, z(1.74)), (3.1, 0, z(1.55)), 19), "aft": ((-0.4, 0.3, z(1.75)), (-6.4, -0.1, z(1.25)), 17), "port": ((-2.6, -1.2, z(1.75)), (-2.6, 3.0, z(1.25)), 17), "starboard": ((-2.6, 1.2, z(1.75)), (-2.6, -3.0, z(1.25)), 17), "stove": ((-3.4, 0.6, z(1.6)), (-5.6, -2.3, z(1.1)), 22), "above": ((-2.05, 0, z(1.74)), (0.6, 1.0, z(3.6)), 17)}


if __name__ == "__main__":
    mode = sys.argv[sys.argv.index("--") + 1]
    if mode == "look":
        assemble("dreadnought-bridge", BRIDGE, COLOURS, {})
        use_gpu(48)
        scene = bpy.context.scene
        scene.view_settings.view_transform = "AgX"
        scene.world = bpy.data.worlds.new("sky")
        scene.world.use_nodes = True
        scene.world.node_tree.nodes["Background"].inputs[0].default_value = (0.62, 0.74, 0.88, 1)
        scene.world.node_tree.nodes["Background"].inputs[1].default_value = 1
        for name, strength in (("lamp", 14), ("amber", 3)):
            bpy.data.materials[name].node_tree.nodes["Principled BSDF"].inputs["Emission Strength"].default_value = strength
        bpy.data.materials["lamp"].node_tree.nodes["Principled BSDF"].inputs["Emission Color"].default_value = (1.0, 0.80, 0.52, 1)
        for name in sys.argv[sys.argv.index("--") + 2:] or list(INSIDE_VIEWS):
            look(f"dnb-{name}", *INSIDE_VIEWS[name], (1300, 900), 0.8)
    else:
        room.walls = {}
        bake("dreadnought-bridge", BRIDGE, mode, {}, [], COLOURS, {}, samples=200)
