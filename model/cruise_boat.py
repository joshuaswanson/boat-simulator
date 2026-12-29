"""Builds one of the cruise ship's lifeboats hanging from its davits and writes /tmp/lv1/cruise-boat-raw.glb and /tmp/lv1/cruise-boat_light.npy.
It hangs on the starboard side at x = 0; the viewer sets it out along both sides. The boat's own frame has x towards the bow, y up and z outboard.
Run: blender -b --factory-startup --python cruise_boat.py -- look|draft|final [views]"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from cruise import CABINS, COLOURS, HALF, PROMENADE, SLAB, block, quad
from freighter import UP, beam
from motoryacht_kit import *
from room_bake import assemble, bake, look

LONG, WIDE, DEEP, TALL = 15.4, 1.72, 1.30, 1.14
HUNG = V((0, -16.86, CABINS - 2.12))
SOFFIT, WALL = CABINS - SLAB, -14.2
HOOK = 5.2
SIDES = (1, -1)
AROUND, ALONG, OUTBOARD = 24, 50, (1,)


def lerp(a, b, t):
    return a + (b - a) * t


def step(a, b, x):
    t = min(max((x - a) / (b - a), 0), 1)
    return t * t * (3 - 2 * t)


def bent(v, p):
    return math.copysign(abs(v) ** p, v)


def plan(u):
    """half breadth at the gunwale as a share of the greatest"""
    bow = max(1 - max(u, 0) ** 2.9, 0) ** 0.62
    return bow * (1 - 0.10 * max(-u, 0) ** 3) * max(1 - max((-u - 0.95) / 0.05, 0) ** 2.4 * 0.16, 0)


def sheer(u):
    return 0.05 * u * u + 0.30 * max(u, 0) ** 3


def hull(u, a):
    """the moulded hull, a running from 0 at the gunwale to 90 degrees at the keel"""
    keel = -DEEP + 1.02 * step(0.55, 1.0, u) ** 1.5 + 0.34 * step(0.55, 1.0, -u)
    sharp = 0.60 + 0.42 * step(0.2, 0.95, u)
    y = lerp(sheer(u), keel, math.sin(a) ** (0.92 + 0.1 * step(0.2, 1, u)))
    return V((u * LONG / 2, y, WIDE * max(plan(u), 0.012) * math.cos(a) ** sharp))


def roof(u):
    return TALL * (1 - 0.93 * step(0.52, 0.985, u) ** 1.35) * (1 - 0.30 * step(0.80, 0.985, -u) ** 2)


def canopy(u, a):
    """the moulded canopy, a running from 0 at the gunwale to 90 degrees at the crown"""
    up = math.sin(a) ** 0.56
    y = roof(u) * up
    in_ = 0.075 + 0.05 * step(0.30, 0.36, y) * (1 - step(0.90, 0.96, y)) * step(-0.90, -0.88, u) * (1 - step(0.56, 0.60, u))
    z = max(WIDE * plan(u) - in_, 0.01) * math.cos(a) ** 0.40 * (1 - 0.10 * up)
    crown = 0.05 * step(0.84, 0.78, abs(z) / WIDE) * step(-0.74, -0.71, u) * (1 - step(0.44, 0.48, u)) * step(0.9, 1.0, y)
    return V((u * LONG / 2, sheer(u) + 0.015 + y + crown, z))


def seat(shape, u, y, side):
    """a point of a moulding at height y above the sheer, with the frame that lies flat on it"""
    lo, hi = 0.0, math.pi / 2
    for _ in range(40):
        a = (lo + hi) / 2
        lo, hi = (a, hi) if abs(shape(u, a).y - sheer(u)) < abs(y) else (lo, a)
    e, grow = 0.02, 1 if y >= 0 else -1
    fore, up = (shape(u + 0.01, a) - shape(u - 0.01, a)).normalized(), ((shape(u, min(a + e, 1.57)) - shape(u, max(a - e, 0))) * grow).normalized()
    mirror = V((1, 1, side))
    right, up = fore * mirror * side, up * mirror
    return shape(u, a) * mirror, right, (up - right * up.dot(right)).normalized()


def flat_on(shape, u, y, side, off=0.0):
    p, right, up = seat(shape, u, y, side)
    return f.wall(p + right.cross(up) * off, right, up)


def mouldings():
    us = [-math.cos(math.pi * k / ALONG) for k in range(ALONG + 1)]
    for shape, mat, inside in ((hull, "white", (0, -0.3, 0)), (canopy, "orange", (0, 0.4, 0))):
        turns = [math.pi / 2 * (j / AROUND) ** (1.0 if shape is hull else 1.25) for j in range(AROUND + 1)]
        for side in SIDES:
            rows = [[shape(min(max(u, -0.9999), 0.9999), a) * V((1, 1, side)) for a in turns] for u in us]
            sheet(mat, rows, inside)
            sheet(mat, [rows[0], [V((p.x, p.y, 0)) for p in rows[0]]], (0, 0, 0))
    gunwale = [V((u * LONG / 2, sheer(u) + 0.005, WIDE * max(plan(u), 0.012) + 0.03)) for u in [us[1], *us[2:-4:2], *us[-4:-1]]]
    for h, r, mat in ((0.0, 0.085, "iron"), (0.112, 0.024, "orange"), (-0.112, 0.024, "white")):
        for side in SIDES:
            f.tube(mat, [V((p.x, p.y + h, side * p.z)) for p in gunwale], r, 10 if r > 0.05 else 6)
    f.tube("iron", [V((-LONG / 2 - 0.03, sheer(-1), z)) for z in np.linspace(-1.30, 1.30, 9)], 0.085, 10)
    for y, u0, u1 in ((-0.46, -0.94, 0.80), (-0.86, -0.90, 0.62)):
        for side in SIDES:
            f.tube("white", [seat(hull, u, y, side)[0] for u in np.linspace(u0, u1, 20)], 0.03, 6)
    f.tube("steel", [V((x, hull(x * 2 / LONG, math.pi / 2).y - 0.03, 0)) for x in np.linspace(-6.0, 6.6, 34)], 0.06, 8)
    skeg = [(-6.6, -0.98), (-3.2, -1.29), (-3.2, -1.40), (-6.1, -1.46), (-6.6, -1.40)]
    f.prism("white", skeg, -0.06, 0.06, 0.02, 2)


def window(u, y, side, wide, tall, shape=canopy):
    with flat_on(shape, u, y, side):
        f.surround("iron", (0, 0, 0), wide, tall, 0.09, [(0.0, -0.05), (0.0, 0.014), (0.036, 0.022), (0.052, 0.012), (0.054, -0.05)], 5)
        f.prism("glass", [(p.x, p.y) for p, _ in f.rounded_path(wide + 0.01, tall + 0.01, 0.095, 5)], -0.05, 0.006, 0, 1)


def openings():
    for side in SIDES:
        for u in (-0.80, -0.655, -0.51, -0.365, -0.22, 0.225, 0.365, 0.50):
            window(u, 0.62, side, 0.80, 0.40)
        if side not in OUTBOARD:
            continue
        with flat_on(canopy, 0.0, 0.60, side, 0.035):
            f.surround("iron", (0, 0, 0), 2.20, 0.94, 0.08, [(0.0, -0.06), (0.0, 0.02), (0.05, 0.02), (0.05, -0.06)], 5)
            for x in (-0.555, 0.555):
                f.prism("orange", [(p.x + x, p.y) for p, _ in f.rounded_path(1.07, 0.90, 0.07, 5)], -0.03, 0.030, 0.012, 1)
                f.surround("iron", (x, 0.10, 0.030), 0.66, 0.42, 0.08, [(0.0, -0.01), (0.0, 0.010), (0.034, 0.014), (0.036, -0.01)], 5)
                f.prism("glass", [(p.x + x, p.y + 0.10) for p, _ in f.rounded_path(0.67, 0.43, 0.085, 5)], 0.0, 0.036, 0, 1)
                f.tube("steel", [V((x * 0.18, -0.30, 0.03)), V((x * 0.18, -0.30, 0.085)), V((x * 0.18, 0.02, 0.085)), V((x * 0.18, 0.02, 0.03))], 0.013, 6)
                for d in (-0.36, 0.36):
                    f.box("steel", (x + d, 0.44, 0.045), (0.12, 0.09, 0.035), 0.008, 1)
            f.tube("steel", [V((-1.95, 0.50, 0.03)), V((1.95, 0.50, 0.03))], 0.022, 8)
            for x in np.linspace(-1.9, 1.9, 7):
                f.box("steel", (x, 0.50, 0.0), (0.06, 0.08, 0.05), 0.008, 1)
        with flat_on(hull, 0.0, -0.05, side, 0.05):
            f.box("grating", (0, -0.02, 0.06), (2.0, 0.045, 0.20), 0.01, 1)
    for z in (-0.52, 0.0, 0.52):
        u, a = 0.735, math.pi / 2 - 0.0
        low, high = canopy(0.83, 1.35 if z else math.pi / 2), canopy(0.66, 1.35 if z else math.pi / 2)
        low, high = V((low.x, low.y - 0.02 * abs(z), z * 0.72)), V((high.x, high.y - 0.02 * abs(z), z * 0.96))
        up = (high - low).normalized()
        with f.wall((low + high) / 2 + V((up.y, -up.x, 0)) * 0 + V((up.y, -up.x, 0)) * 0.05, V((0, 0, -1)), up):
            tall = (high - low).length * 0.62
            f.surround("iron", (0, 0, 0), 0.40, tall, 0.07, [(0.0, -0.08), (0.0, 0.014), (0.034, 0.02), (0.05, -0.08)], 5)
            f.prism("glass", [(p.x, p.y) for p, _ in f.rounded_path(0.41, tall + 0.01, 0.075, 5)], -0.05, 0.006, 0, 1)


def markings():
    for side in OUTBOARD:
        for u in (-0.86, -0.66, -0.46, -0.26, 0.26, 0.46, 0.62):
            with flat_on(canopy, u, 0.20, side, 0.004):
                f.box("paint", (0, 0, 0), (0.46, 0.055, 0.010), 0.003, 1)
        for u in np.linspace(-0.88, 0.70, 9):
            with flat_on(hull, u, -0.20, side, 0.004):
                f.box("paint", (0, 0, 0), (0.46, 0.055, 0.010), 0.003, 1)
    for text, u, high in (("CORAL SERENADE", 0.34, 0.24), ("NASSAU", -0.40, 0.19), ("150 PERSONS", -0.70, 0.13)):
        for mat, mirrored in (("nameStar", False), ("namePort", True)):
            with flat_on(hull, u, -0.66, 1, 0.022):
                lettering(text, high, 0, mat, "Arial Bold.ttf", mirrored, painted=True)


def grab_lines():
    for side in OUTBOARD:
        eyes = [seat(hull, u, -0.32, side) for u in np.linspace(-0.92, 0.84, 17)]
        line = []
        for k, (p, right, up) in enumerate(eyes):
            out = right.cross(up)
            f.torus("steel", p + out * 0.03, right, 0.032, 0.008, 10, 5)
            if k < len(eyes) - 1:
                q, r2, u2 = eyes[k + 1]
                far = r2.cross(u2)
                for t in np.linspace(0, 1, 8)[:-1]:
                    line.append(p.lerp(q, t) + out.lerp(far, t) * 0.05 - V((0, 0.22 * 4 * t * (1 - t), 0)))
                middle = p.lerp(q, 0.5) + out * 0.05 - V((0, 0.22, 0))
                f.lathe("orange", middle - V((0.09, 0, 0)), middle + V((0.09, 0, 0)), [(0.012, 0), (0.034, 0.12), (0.034, 0.88), (0.012, 1)], 8)
        f.tube("rope", line, 0.013, 5)


def crown(x):
    return canopy(x * 2 / LONG, math.pi / 2).y


def roof_gear():
    for x in (1.3, 3.0, -0.6):
        with f.wall((x, crown(x) - 0.01, 0), (1, 0, 0), (0, 0, -1)):
            f.surround("orange", (0, 0, 0), 0.66, 0.66, 0.13, [(0.07, -0.05), (0.05, 0.04), (0.0, 0.05), (-0.02, 0.0)], 5)
            f.prism("orange", [(p.x, p.y) for p, _ in f.rounded_path(0.72, 0.72, 0.15, 5)], 0.05, 0.095, 0.016, 1)
            for y in (-0.21, 0.21):
                f.box("steel", (-0.38, y, 0.07), (0.13, 0.08, 0.028), 0.008, 1)
            f.tube("steel", [V((0.22, -0.12, 0.09)), V((0.22, -0.12, 0.14)), V((0.22, 0.12, 0.14)), V((0.22, 0.12, 0.09))], 0.012, 6)
    for side in SIDES:
        on = lambda x, z: canopy(x * 2 / LONG, math.acos(min((abs(z) / (WIDE * plan(x * 2 / LONG) - 0.075) / 0.9) ** (1 / 0.40), 1)))
        rail = [V((x, on(x, 1.16).y + 0.15, side * 1.16)) for x in np.linspace(-4.6, 3.6, 12)]
        f.tube("rail", [rail[0] - V((0.08, 0.19, 0)), *rail, rail[-1] - V((-0.08, 0.19, 0))], 0.017, 7)
        for p in rail[1:-1:2]:
            f.tube("rail", [p, p - V((0, 0.18, 0))], 0.014, 6)
        pipe = [V((x, on(x, 1.34).y + 0.05, side * 1.34)) for x in np.linspace(-6.2, 4.4, 24)]
        f.tube("steel", pipe, 0.018, 6)
        for p in pipe[1::3]:
            f.lathe("steel", p - V((0, 0.09, 0)), p, [(0.028, 0), (0.028, 0.3), (0.010, 0.32), (0.010, 1)], 7)
            f.lathe("bronze", p, p + V((0, 0.055, side * 0.03)), [(0.017, 0), (0.017, 0.5), (0.007, 1)], 7)
    for end in SIDES:
        x = end * HOOK
        top = crown(x)
        f.box("steel", (x, top + 0.01, 0), (0.62, 0.05, 0.42), 0.012, 1)
        for z in (-0.055, 0.055):
            f.prism("steel", [(x - 0.17, top), (x + 0.17, top), (x + 0.10, top + 0.29), (x - 0.10, top + 0.29)], z - 0.013, z + 0.013, 0.004, 1)
        f.lathe("bronze", (x, top + 0.20, -0.095), (x, top + 0.20, 0.095), [(0.030, 0), (0.030, 1)], 10)
        f.torus("steel", (x, top + 0.27, 0), (0, 0, 1), 0.065, 0.022, 18, 8)


def cox():
    """the coxswain's dome aft, glazed all round"""
    x, base = -3.05, crown(-3.05) - 0.03
    levels = [(0.0, 1.46, 1.36), (0.10, 1.42, 1.32), (0.335, 1.26, 1.18), (0.40, 1.16, 1.08), (0.425, 0.92, 0.84)]
    rows = [[V((x + p.x, base + h, p.y)) for p, _ in f.rounded_path(long, wide, 0.24, 5)] for h, long, wide in levels]
    sheet("orange", rows, (x, base + 0.1, 0), closed=True)
    panel("orange", rows[-1], (0, 1, 0))
    slope = math.atan2(0.08, 0.235)
    for way, half, across, panes in (((1, 0, 0), 0.67, V((0, 0, -1)), (-0.29, 0.29)), ((-1, 0, 0), 0.67, V((0, 0, 1)), (-0.29, 0.29)), ((0, 0, 1), 0.625, V((1, 0, 0)), (-0.31, 0.31)), ((0, 0, -1), 0.625, V((-1, 0, 0)), (-0.31, 0.31))):
        way = V(way)
        up = (UP_ * math.cos(slope) - way * math.sin(slope)).normalized()
        for c in panes:
            with f.wall(V((x, base + 0.215, 0)) + way * (half + 0.004) + across * c, across, up):
                f.surround("iron", (0, 0, 0), 0.44, 0.15, 0.05, [(0.0, -0.03), (0.0, 0.012), (0.026, 0.016), (0.036, -0.03)], 4)
                f.prism("glass", [(p.x, p.y) for p, _ in f.rounded_path(0.45, 0.16, 0.055, 4)], -0.03, 0.006, 0, 1)
    top = base + 0.425
    f.lathe("paint", (x - 0.30, top - 0.01, 0.20), (x - 0.30, top + 0.15, 0.20), [(0.045, 0), (0.045, 0.45), (0.058, 0.5), (0.058, 0.95), (0.02, 1)], 12)
    f.lathe("steel", (x + 0.05, top + 0.09, -0.24), (x + 0.25, top + 0.09, -0.24), [(0.02, 0), (0.065, 0.12), (0.085, 0.7), (0.085, 1)], 14)
    f.lathe("glass", (x + 0.245, top + 0.09, -0.24), (x + 0.26, top + 0.09, -0.24), [(0.078, 0), (0.05, 0.9), (0.001, 1)], 14)
    f.lathe("steel", (x + 0.12, top - 0.01, -0.24), (x + 0.12, top + 0.06, -0.24), [(0.02, 0), (0.02, 1)], 8)


UP_ = V((0, 1, 0))


def stern_gear():
    back = -LONG / 2
    with f.wall((back + 0.02, 0.50, 0), (0, 0, 1), (0, 1, 0)):
        f.surround("iron", (0, 0, 0), 0.86, 0.62, 0.12, [(0.0, -0.05), (0.0, 0.02), (0.04, 0.02), (0.05, -0.05)], 5)
        f.prism("orange", [(p.x, p.y) for p, _ in f.rounded_path(0.86, 0.62, 0.12, 5)], -0.02, 0.035, 0.012, 1)
        f.torus("steel", (0.24, 0, 0.09), (0, 0, 1), 0.10, 0.012, 20, 6)
        f.lathe("steel", (0.24, 0, 0.02), (0.24, 0, 0.10), [(0.028, 0), (0.022, 1)], 8)
    axis = V((back + 0.62, -1.12, 0))
    f.lathe("iron", axis + V((0.75, 0.05, 0)), axis + V((0.10, 0, 0)), [(0.09, 0), (0.06, 0.4), (0.05, 1)], 12)
    ring = [(0.35, -0.16), (0.385, -0.13), (0.40, 0.0), (0.38, 0.14), (0.355, 0.15), (0.33, 0.08), (0.325, -0.05)]
    duct = [[axis + V((d, r * math.sin(t), r * math.cos(t))) for r, d in ring] for t in np.linspace(0, math.tau, 30, endpoint=False)]
    m = len(ring)
    f.add("iron", [p for row in duct for p in row], [[i * m + k, i * m + (k + 1) % m, (i + 1) % 30 * m + (k + 1) % m, (i + 1) % 30 * m + k] for i in range(30) for k in range(m)])
    f.lathe("bronze", axis + V((0.10, 0, 0)), axis - V((0.14, 0, 0)), [(0.055, 0), (0.065, 0.3), (0.055, 0.7), (0.004, 1)], 12)
    for k in range(4):
        t, blade = math.tau * k / 4, []
        out, across = V((0, math.sin(t), math.cos(t))), V((0, math.cos(t), -math.sin(t)))
        for r in np.linspace(0.05, 0.31, 6):
            pitch, chord = math.atan2(0.09, r), 0.075 + 0.09 * math.sin(math.pi * min((r - 0.03) / 0.33, 1))
            blade.append([axis + out * r + (across * math.cos(pitch) + V((math.sin(pitch), 0, 0))) * chord * (s - 0.5) + V((0.010 * h, 0, 0)) for s, h in ((0, 0), (0.3, 0.9), (1, 0), (0.3, -0.4))])
        sheet("bronze", blade, axis + out * 0.18, closed=True)
    f.box("white", axis + V((-0.36, 0.04, 0)), (0.30, 0.78, 0.05), 0.02, 2)
    f.lathe("steel", axis + V((-0.30, 0.42, 0)), axis + V((-0.30, 0.86, 0)), [(0.035, 0), (0.035, 1)], 10)
    f.box("white", axis + V((0.10, 0.52, 0)), (0.5, 0.36, 0.06), 0.02, 2)


def davits():
    """a pair of beams run out along the deckhead, with the sheaves and wires the boat hangs from"""
    for end in SIDES:
        x, y = end * HOOK, HUNG.y
        eye = HUNG.z + crown(x) + 0.27
        for d in (-0.15, 0.15):
            f.box("white", (x + d, (WALL - HALF + 0.12) / 2, SOFFIT - 0.17), (0.035, HALF - 0.12 + WALL, 0.34), 0.006, 1)
        for z in (SOFFIT - 0.345, SOFFIT - 0.02):
            f.box("white", (x, (WALL - HALF + 0.12) / 2, z), (0.44, HALF - 0.12 + WALL, 0.03), 0.006, 1)
        f.box("yellow", (x, -HALF + 0.11, SOFFIT - 0.18), (0.46, 0.05, 0.38), 0.015, 2)
        for v in np.linspace(WALL - 0.5, -HALF + 0.6, 5):
            for d in (-0.172, 0.172):
                f.box("white", (x + d, v, SOFFIT - 0.18), (0.012, 0.03, 0.30), 0.003, 1)
        f.box("white", (x, WALL - 0.10, SOFFIT - 0.62), (0.40, 0.20, 1.24), 0.03, 2)
        f.lathe("steel", (x, WALL - 0.18, SOFFIT - 1.10), (x, y + 0.95, SOFFIT - 0.36), [(0.075, 0), (0.075, 0.55), (0.040, 0.56), (0.040, 1)], 12)
        for v in (y - 0.17, y + 0.17):
            f.lathe("iron", (x - 0.05, v, SOFFIT - 0.42), (x + 0.05, v, SOFFIT - 0.42), [(0.09, 0), (0.12, 0.05), (0.095, 0.3), (0.095, 0.7), (0.12, 0.95), (0.09, 1)], 18)
            f.tube("wire", [V((x, v, SOFFIT - 0.45)), V((x, lerp(v, y, 0.45), eye + 0.13))], 0.013, 6)
        for d in (-0.075, 0.075):
            f.box("yellow", (x + d, y, SOFFIT - 0.44), (0.022, 0.62, 0.24), 0.02, 2)
        f.box("yellow", (x, y, eye + 0.115), (0.09, 0.24, 0.10), 0.025, 2)
        f.torus("steel", (x, y, eye + 0.03), (1, 0, 0), 0.055, 0.02, 16, 7)
        strap = [HUNG + V((x, -p.z, p.y)) for p in ([seat(hull, x * 2 / LONG, -h, 1)[0] for h in (1.1, 0.8, 0.5, 0.2, 0.02)])]
        out = [V((p.x, p.y - 0.035, p.z - 0.01)) for p in strap]
        out[-1].y -= 0.10
        f.tube("rope", [*out, V((x, -HALF + 0.11, SOFFIT - 0.30))], 0.018, 5)
    f.lathe("steel", (-HOOK, WALL - 0.10, SOFFIT - 1.32), (HOOK, WALL - 0.10, SOFFIT - 1.32), [(0.05, 0), (0.05, 1)], 10)
    f.box("white", (0, WALL - 0.24, SOFFIT - 1.32), (1.0, 0.46, 0.60), 0.05, 2)
    f.lathe("steel", (-0.95, WALL - 0.24, SOFFIT - 1.32), (-0.5, WALL - 0.24, SOFFIT - 1.32), [(0.24, 0), (0.24, 0.08), (0.17, 0.09), (0.17, 0.91), (0.24, 0.92), (0.24, 1)], 20)


def recess():
    """the bay round the boat, only there to shade it"""
    quad("mock", (-11.5, WALL, PROMENADE), (11.5, WALL, PROMENADE), (11.5, WALL, SOFFIT), (-11.5, WALL, SOFFIT), (0, -1, 0))
    quad("mock", (-14, WALL, SOFFIT), (14, WALL, SOFFIT), (14, -HALF, SOFFIT), (-14, -HALF, SOFFIT), (0, 0, -1))
    quad("mockdeck", (-14, WALL, PROMENADE), (14, WALL, PROMENADE), (14, -HALF, PROMENADE), (-14, -HALF, PROMENADE), (0, 0, 1))
    quad("mock", (-14, -HALF, SOFFIT), (14, -HALF, SOFFIT), (14, -HALF, SOFFIT + 14), (-14, -HALF, SOFFIT + 14), (0, -1, 0))
    for x in (-11.5, 11.5):
        block("mock", (x - 0.45, -HALF + 0.75, PROMENADE), (x + 0.45, -HALF + 0.05, SOFFIT), "tb")
    for x in (-4.65, 4.65, -13.9, 13.9):
        block("lamp", (x - 0.5, -15.4, SOFFIT - 0.05), (x + 0.5, -15.7, SOFFIT - 0.01), "t")


def boat():
    with f.wall(HUNG, V((1, 0, 0)), UP):
        for part in (mouldings, openings, markings, grab_lines, roof_gear, cox, stern_gear):
            part()


PARTS = (boat, davits, recess)
PAINTS = {**COLOURS, "mock": COLOURS["white"], "mockdeck": COLOURS["deck"], "rope": ((0.55, 0.52, 0.42), 0.9), "nameStar": COLOURS["letters"], "namePort": COLOURS["letters"]}
VIEWS = {"side": ((4, -34, 17.5), (0, -17, 15.3), 60), "bow": ((13, -25, 17.0), (1, -17, 15.4), 45), "stern": ((-13, -24, 13.4), (-3, -17, 15.2), 45), "near": ((-1.5, -23, 17.0), (-2.0, -17, 15.6), 40)}


def picture_it(names):
    whole = assemble("cruise-boat", PARTS, PAINTS, {})
    scene = bpy.context.scene
    scene.view_settings.view_transform = "AgX"
    scene.world = bpy.data.worlds.new("sky")
    scene.world.use_nodes = True
    scene.world.node_tree.nodes["Background"].inputs[0].default_value = (0.60, 0.72, 0.88, 1)
    sun = bpy.data.objects.new("sun", bpy.data.lights.new("sun", "SUN"))
    sun.data.energy, sun.data.angle, sun.rotation_euler = 3.5, 0.01, (0.95, 0.15, 0.0)
    scene.collection.objects.link(sun)
    for name in names:
        eye, to, lens = VIEWS[name]
        look(f"cb-{name}", eye, to, lens, (1200, 720), 0.5)


if __name__ == "__main__":
    mode = sys.argv[sys.argv.index("--") + 1]
    if mode == "look":
        picture_it(sys.argv[sys.argv.index("--") + 2:] or list(VIEWS))
    else:
        room.walls = {}
        bake("cruise-boat", PARTS, mode, {}, [], PAINTS, {})
