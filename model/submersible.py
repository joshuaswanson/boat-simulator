"""Builds the research submersible and writes /tmp/lv1/submersible-raw.glb and /tmp/lv1/submersible_light.npy.
Run: blender -b --factory-startup --python submersible.py -- look|draft|final [views]"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from motoryacht_kit import *
from room_bake import assemble, bake, look
from submersible_lines import CREW, LAMPS, SHELL, SKIDS, STEM, STERN, VIEWPORTS, breadth, clamp, ease, foot, front, lerp, section, top, wide

WHITE, ORANGE = (0.76, 0.77, 0.76), (0.74, 0.115, 0.018)
COLOURS = {
    "white": (WHITE, 0.32), "orange": (ORANGE, 0.34), "titanium": ((0.40, 0.39, 0.37), 0.38, 0.9), "steel": ((0.55, 0.55, 0.54), 0.3, 1.0), "frame": ((0.46, 0.46, 0.45), 0.45, 0.8), "black": ((0.020, 0.020, 0.022), 0.5), "rubber": ((0.016, 0.016, 0.016), 0.8), "hose": ((0.022, 0.022, 0.024), 0.55),
    "glass": ((0.010, 0.018, 0.022), 0.04), "lamp": ((0.92, 0.92, 0.88), 0.2), "housing": ((0.30, 0.31, 0.31), 0.35, 0.9), "strap": ((0.035, 0.036, 0.038), 0.7), "crate": ((0.045, 0.046, 0.048), 0.6), "yellow": ((0.78, 0.48, 0.02), 0.4), "green": ((0.03, 0.26, 0.10), 0.45), "clear": ((0.45, 0.52, 0.53), 0.1), "arm": ((0.42, 0.42, 0.41), 0.36, 0.85), "armblack": ((0.03, 0.03, 0.032), 0.45),
    "ink": ((0.012, 0.022, 0.060), 0.4), "letters": (WHITE, 0.4), "strobe": ((0.8, 0.8, 0.75), 0.2), "gap": ((0.004, 0.004, 0.004), 0.9), "weight": ((0.12, 0.10, 0.09), 0.7), "zinc": ((0.32, 0.33, 0.34), 0.7),
    **{f"prop{k}": ((0.035, 0.036, 0.038), 0.4) for k in range(5)},
}
SIDES = (1, -1)
UP, OUT, FORE = V((0, 0, 1)), V((0, 1, 0)), V((1, 0, 0))
CENTRE = V(CREW)
THRUSTERS = [((-3.72, 0, -0.42), (1, 0, 0), 0.36), ((-0.25, 1.52, -0.62), (0, 0, 1), 0.23), ((-0.25, -1.52, -0.62), (0, 0, 1), 0.23), ((-2.62, 1.22, -0.42), (1, 0, 0), 0.25), ((-2.62, -1.22, -0.42), (1, 0, 0), 0.25)]


def on_hull(x, angle, off=0.0):
    e = 0.01
    p = lambda x, a: V((x, *section(x, a)))
    n = (p(x, angle + e) - p(x, angle - e)).cross(p(x + e, angle) - p(x - e, angle)).normalized()
    if n.dot(p(x, angle) - V((x, 0, -0.7))) < 0:
        n = -n
    return p(x, angle) + n * off


def towards(azimuth, pitch):
    a, b = math.radians(azimuth), math.radians(pitch)
    return V((math.cos(b) * math.cos(a), math.cos(b) * math.sin(a), math.sin(b)))


def hull():
    around = np.linspace(-math.pi / 2, 1.5 * math.pi, 97)
    along = [t for t in np.linspace(0, 1, 60)]
    rows = [[V((x, *section(x, a))) for x in (lerp(STERN, front(a), t) for t in along)] for a in around]
    sheet("white", rows, (0, 0, -0.7))
    lip = lambda a, k: V((front(a), *section(front(a), a))).lerp(CENTRE + (V((front(a), *section(front(a), a))) - CENTRE).normalized() * (SHELL + 0.004), k)
    f.tube("black", [on_hull(front(a), a, 0.004) for a in around[:-1]], 0.020, 10, closed=True)
    sheet("black", [[lip(a, k) - FORE * 0.03 * math.sin(math.pi * k) for a in around] for k in np.linspace(0, 1, 5)], (-9, 0, -0.7), flip=False)
    ring = [V((STERN, *section(STERN, a))) for a in around[:-1]]
    f.add("white", ring, [list(range(len(ring))), list(range(len(ring)))[::-1]])
    for x in (-2.35, -1.25, 0.15, 1.15):
        f.tube("gap", [on_hull(x, a, -0.0015) for a in around[:-1]], 0.0055, 6, closed=True)
    for angle in (0.42, math.pi - 0.42, -0.62, math.pi + 0.62):
        f.tube("gap", [on_hull(x, angle, -0.0015) for x in np.linspace(-2.35, front(angle) - 0.02, 40)], 0.0050, 6)
    for x in (-2.35, -1.25, 0.15, 1.15):
        for a in np.arange(-0.35, math.pi + 0.36, 0.235):
            for d in (-0.05, 0.05):
                p, q = on_hull(x + d, a, 0.0005), on_hull(x + d, a, 0.0045)
                f.lathe("steel", p, q, [(0.012, 0), (0.012, 0.6), (0.008, 1), (0.001, 1)], 10)


def crew_sphere():
    spin, rise = 288, 144
    ports = [towards(*at) for at in VIEWPORTS]
    verts = [CENTRE + V((math.cos(b) * math.cos(a), math.cos(b) * math.sin(a), math.sin(b))) * SHELL for b in np.linspace(-math.pi / 2, math.pi / 2, rise + 1) for a in np.linspace(0, math.tau, spin, endpoint=False)]
    cut, skin = math.asin(0.245 / SHELL), []
    for j in range(rise):
        for i in range(spin):
            quad = [j * spin + i, j * spin + (i + 1) % spin, (j + 1) * spin + (i + 1) % spin, (j + 1) * spin + i]
            middle = sum((verts[k] for k in quad), V((0, 0, 0))) / 4 - CENTRE
            if middle.x > -0.72 and not any(middle.normalized().angle(way) < cut for way in ports):
                skin.append(quad)
    f.add("titanium", verts, skin)
    for way in ports:
        at = CENTRE + way * (SHELL - 0.02)
        side = way.orthogonal().normalized()
        around = [side * math.cos(a) + way.cross(side) * math.sin(a) for a in np.linspace(0, math.tau, 72, endpoint=False)]
        profile = [(0.285, -0.03), (0.285, 0.044), (0.270, 0.061), (0.235, 0.068), (0.232, 0.085), (0.190, 0.085), (0.183, 0.038), (0.183, 0.020)]
        ring = [at + way * out + d * r for r, out in profile for d in around]
        f.add("titanium", ring, [[i * 72 + k, i * 72 + (k + 1) % 72, (i + 1) * 72 + (k + 1) % 72, (i + 1) * 72 + k] for i in range(len(profile) - 1) for k in range(72)])
        for k in range(16):
            p = at + way * 0.050 + (side * math.cos(math.tau * k / 16) + way.cross(side) * math.sin(math.tau * k / 16)) * 0.260
            f.rod("steel", p, p + way * 0.016, 0.011, 6)


def sail_section(z):
    t = (z - 0.36) / 1.24
    return -0.66 + 0.10 * t, 1.06 - 0.16 * t, 0.43 - 0.06 * t


def sail():
    """the orange tower round the hatch trunk"""
    angles = np.linspace(0, math.tau, 65)
    def ring(z, shrink=0.0):
        aft, fore, half = sail_section(z)
        middle, long = (aft + fore) / 2, (fore - aft) / 2 - shrink
        return [V((middle + long * signed_(math.cos(a), 0.78) - 0.05 * (1 - abs(math.cos(a))), (half - shrink) * signed_(math.sin(a), 0.80), z)) for a in angles]
    levels = [(0.34, 0.0), *[(z, 0.0) for z in np.linspace(0.45, 1.50, 10)], (1.565, 0.006), (1.595, 0.018), (1.600, 0.030), (1.588, 0.044), (1.30, 0.05), (1.12, 0.05)]
    sheet("orange", [ring(z, s) for z, s in levels[:14]], (0.2, 0, 0.9))
    sheet("orange", [ring(z, s) for z, s in levels[13:]], (0.2, 0, 1.3), flip=True)
    f.add("black", ring(1.12, 0.05)[:-1], [list(range(64)), list(range(64))[::-1]])
    f.lathe("titanium", (0.32, 0, 1.10), (0.32, 0, 1.36), [(0.265, 0), (0.265, 0.30), (0.243, 0.36), (0.243, 0.55), (0.275, 0.60), (0.275, 0.80), (0.225, 0.92), (0.12, 0.99), (0.001, 1)], 56)
    f.torus("steel", (0.32, 0, 1.45), UP, 0.125, 0.012, 40, 10)
    for k in range(3):
        a = math.tau * k / 3
        f.rod("steel", (0.32, 0, 1.45), (0.32 + 0.125 * math.cos(a), 0.125 * math.sin(a), 1.45), 0.010, 10)
    f.rod("steel", (0.32, 0, 1.34), (0.32, 0, 1.46), 0.022, 14)
    f.box("frame", (-0.33, 0, 1.36), (0.10, 0.20, 0.52), 0.012, 2)
    f.lathe("steel", (-0.33, -0.17, 1.66), (-0.33, 0.17, 1.66), [(0.055, 0), (0.055, 0.12), (0.038, 0.16), (0.038, 0.84), (0.055, 0.88), (0.055, 1)], 24)
    for y in (-0.19, 0.19):
        f.rod("black", (0.66, y, 1.12), (0.66, y, 1.74), 0.014, 12, r1=0.009)
        f.lathe("strobe" if y > 0 else "orange", (0.66, y, 1.74), (0.66, y, 1.83), [(0.026, 0), (0.030, 0.3), (0.026, 0.8), (0.001, 1)], 18)
    for s in SIDES:
        aft, fore, half = sail_section(0.98)
        out = V((0, s, 0.05)).normalized()
        with f.wall(((aft + fore) / 2 - 0.05, s * (half + 0.001), 0.98), (-s, 0, 0), out.cross(V((-s, 0, 0)))):
            lettering("ALVIN", 0.30, 0.002, "letters", "Arial Bold.ttf", painted=True)
        for v in f.parts["letters"][0]:
            if v.y * s > 0:
                v.y = s * (sail_half(v.x, v.z) + 0.0025)


def signed_(v, p):
    return math.copysign(abs(v) ** p, v)


def sail_half(x, z):
    aft, fore, half = sail_section(z)
    low, high = 0.0, math.pi / 2
    middle, long = (aft + fore) / 2, (fore - aft) / 2
    pick = min(np.linspace(0, math.pi, 400), key=lambda a: abs(middle + long * signed_(math.cos(a), 0.78) - 0.05 * (1 - abs(math.cos(a))) - x))
    return half * signed_(math.sin(pick), 0.80)


def thruster(k, at, way, r):
    at, way = V(at), V(way).normalized()
    long = r * 0.95
    a, b = at - way * long / 2, at + way * long / 2
    f.lathe("black", a, b, [(r * 1.02, 0.02), (r * 1.10, 0.10), (r * 1.20, 0.60), (r * 1.20, 0.86), (r * 1.13, 0.98), (r * 1.05, 0.97), (r * 1.01, 0.80), (r * 1.00, 0.45), (r * 1.02, 0.02)], 56)
    side = way.orthogonal().normalized()
    over = way.cross(side)
    f.lathe("housing", a - way * r * 0.10, b - way * r * 0.12, [(0.02, 0), (r * 0.20, 0.10), (r * 0.24, 0.3), (r * 0.24, 0.62), (r * 0.18, 0.64)], 28)
    for j in range(3):
        d = side * math.cos(math.tau * j / 3 + 0.5) + over * math.sin(math.tau * j / 3 + 0.5)
        f.rod("housing", a + way * long * 0.18 + d * r * 0.18, a + way * long * 0.18 + d * r * 1.06, r * 0.045, 10)
    mat = f"prop{k}"
    f.lathe(mat, at + way * r * 0.10, at + way * r * 0.52, [(r * 0.20, 0), (r * 0.20, 0.45), (r * 0.13, 0.8), (0.004, 1)], 24)
    for j in range(5):
        base = math.tau * j / 5
        rows = []
        for t in np.linspace(0, 1, 10):
            radius, chord, pitch = r * lerp(0.16, 0.96, t), r * (0.30 + 0.32 * math.sin(math.pi * min(t * 0.85 + 0.1, 1))), lerp(1.05, 0.42, t)
            row = []
            for u in np.linspace(-0.5, 0.5, 7):
                turn = base + 0.35 * t + chord * u * math.cos(pitch) / max(radius, 0.05)
                row.append(at + way * (r * 0.28 + chord * u * math.sin(pitch)) + (side * math.cos(turn) + over * math.sin(turn)) * radius)
            rows.append(row)
        sheet(mat, rows, at - way * 5)
        sheet(mat, [[p - way * 0.006 for p in row] for row in rows], at + way * 5)
    for q in np.linspace(0.25, 0.96, 5):
        f.torus("steel", b + way * 0.012, way, r * q, 0.0045, 40, 6)
    for j in range(6):
        d = side * math.cos(math.pi * j / 6) + over * math.sin(math.pi * j / 6)
        f.rod("steel", b + way * 0.012 - d * r * 1.03, b + way * 0.012 + d * r * 1.03, 0.005, 6)


def thrusters():
    for k, (at, way, r) in enumerate(THRUSTERS):
        thruster(k, at, way, r)
    for a in (0, math.pi / 2, math.pi, 1.5 * math.pi):
        d = V((0, math.cos(a), math.sin(a)))
        f.rod("frame", V((-3.36, 0, -0.42)) + d * 0.30, V((-3.72, 0, -0.42)) + d * 0.41, 0.022, 12)
    for s in SIDES:
        for z in (-0.52, -0.72):
            f.rod("frame", (-0.25, s * 1.15, z), (-0.25, s * 1.27, z), 0.028, 12)
        for x in (-2.52, -2.70):
            f.rod("frame", (x, s * (wide(x) - 0.12), -0.42), (x, s * 0.95, -0.42), 0.026, 12)


def frame():
    """the skids she lands on, with the cage which carries them"""
    for s in SIDES:
        y = s * 0.74
        f.tube("frame", [V((x, y, z)) for x, z in ((-1.85, -1.86), (-1.72, -2.00), (-1.50, -2.075), (1.9, -2.075), (2.62, -2.075), (2.80, -2.02), (2.90, -1.90))], 0.045, 16)
        for x in (-1.2, -0.3, 0.6, 1.4):
            f.rod("frame", (x, y, foot(x) + 0.10), (x, y, -2.05), 0.032, 14)
        f.box("rubber", (0.3, y, SKIDS + 0.012), (2.6, 0.075, 0.028), 0.008, 2)
        f.box("weight", (-0.45, s * 1.02, -1.80), (0.62, 0.16, 0.26), 0.010, 2)
        for x in (-0.68, -0.22):
            f.box("steel", (x, s * 1.02, -1.80), (0.035, 0.175, 0.275), 0.006, 2)
        for x in (-1.75, -2.05):
            f.box("zinc", on_hull(x, -0.95 if s > 0 else math.pi + 0.95, 0.018), (0.20, 0.09, 0.045), 0.012, 2)
    for x in (-1.2, 0.6, 1.4):
        f.rod("frame", (x, -0.74, -2.03), (x, 0.74, -2.03), 0.028, 14)


TRAY = (2.55, 3.72, 0.78, -1.93, -1.66)


def bolted(at, size):
    """a foot clamped down on the wire floor with one bolt"""
    at = V(at)
    f.box("frame", at, (*size, 0.012), 0.003, 1)
    f.rod("steel", at + UP * 0.004, at + UP * 0.020, 0.012, 6)


def basket():
    """the sample tray slung ahead of the sphere: a wire mesh floor in a tube rim, loaded for a dive"""
    aft, fore, half, low, high = TRAY
    side = lambda x: half - max(x - fore + 0.10, 0)
    for z in (low, high):
        f.tube("steel", [V(p) for p in ((aft, -half, z), (aft, half, z), (fore - 0.10, half, z), (fore, half - 0.10, z), (fore, -half + 0.10, z), (fore - 0.10, -half, z))], 0.018, 12, closed=True)
    for x in np.linspace(aft + 0.02, fore - 0.05, 9):
        for s in SIDES:
            f.rod("steel", (x, s * side(x), low), (x, s * side(x), high), 0.009, 8)
    for y in np.linspace(-half + 0.12, half - 0.12, 9):
        f.rod("steel", (fore, y, low), (fore, y, high), 0.009, 8)
    for x in np.arange(aft + 0.05, fore, 0.055):
        f.rod("steel", (x, -side(x), low), (x, side(x), low), 0.0045, 6)
    for y in np.arange(-half + 0.055, half, 0.055):
        f.rod("steel", (aft, y, low + 0.004), (fore - max(abs(y) - half + 0.10, 0), y, low + 0.004), 0.0045, 6)
    for s in SIDES:
        f.rod("frame", (1.9, s * 0.62, -2.03), (aft + 0.05, s * 0.62, low - 0.01), 0.034, 14)
        f.rod("frame", (aft, s * 0.62, low), (aft, s * 0.62, low - 0.10), 0.030, 14)
    f.box("crate", (2.98, -0.42, low + 0.15), (0.52, 0.40, 0.27), 0.018, 4)
    f.box("crate", (2.98, -0.42, low + 0.300), (0.55, 0.43, 0.030), 0.010, 2)
    f.tube("yellow", [V((2.86, -0.42, low + 0.32)), V((2.86, -0.42, low + 0.37)), V((3.10, -0.42, low + 0.37)), V((3.10, -0.42, low + 0.32))], 0.011, 10)
    for x in (2.80, 3.16):
        f.tube("strap", [V((x, -0.42 + y, z)) for y, z in ((-0.235, low + 0.01), (-0.219, low + 0.29), (-0.214, low + 0.321), (0.214, low + 0.321), (0.219, low + 0.29), (0.235, low + 0.01))], 0.011, 8)
    for x in (2.70, 3.26):
        for y in (-0.56, -0.28):
            bolted((x, y, low + 0.016), (0.075, 0.075))
    f.box("frame", (3.36, 0.36, low + 0.055), (0.46, 0.62, 0.06), 0.010, 2)
    for x in (3.11, 3.61):
        for y in (0.13, 0.59):
            bolted((x, y, low + 0.034), (0.07, 0.09))
    for i in range(3):
        f.box("frame", (3.21 + 0.15 * i, 0.3625, low + 0.18), (0.022, 0.56, 0.018), 0.003, 1)
    for i in (0, 2):
        for y in (0.07, 0.655):
            f.rod("steel", (3.21 + 0.15 * i, y, low + 0.07), (3.21 + 0.15 * i, y, low + 0.18), 0.008, 8)
    for i in range(3):
        for j in range(4):
            p = V((3.21 + 0.15 * i, 0.13 + 0.155 * j, low + 0.085))
            f.lathe("clear", p, p + UP * 0.24, [(0.036, 0), (0.036, 1)], 20)
            f.lathe("yellow" if (i + j) % 3 else "orange", p + UP * 0.235, p + UP * 0.29, [(0.043, 0), (0.043, 0.6), (0.020, 0.7), (0.020, 1), (0.001, 1)], 20)
            f.tube("black", [p + UP * 0.28 + FORE * -0.035, p + UP * 0.345 + FORE * -0.035, p + UP * 0.345 + FORE * 0.035, p + UP * 0.28 + FORE * 0.035], 0.008, 8)
    for j in range(3):
        a = V((2.72, 0.12 + 0.21 * j, low + 0.09))
        f.lathe("clear", a, a + FORE * 0.34, [(0.062, 0), (0.062, 1)], 24)
        for x in (0.08, 0.26):
            f.torus("steel", a + FORE * x, FORE, 0.065, 0.007, 32, 8)
            f.box("frame", a + V((x, 0, -0.068)), (0.035, 0.15, 0.022), 0.004, 1)
            for y in (-0.062, 0.062):
                f.rod("steel", a + V((x, y, -0.060)), a + V((x, y, -0.046)), 0.009, 6)
        for p, d in ((a, -1), (a + FORE * 0.34, 1)):
            f.lathe("green", p, p + FORE * 0.045 * d, [(0.072, 0), (0.072, 0.5), (0.05, 1), (0.001, 1)], 24)


def joint(at, way, r, long, mat="arm"):
    at, way = V(at), V(way).normalized()
    f.lathe(mat, at - way * long / 2, at + way * long / 2, [(r * 0.80, 0), (r, 0.10), (r, 0.42), (r * 0.94, 0.45), (r * 0.94, 0.55), (r, 0.58), (r, 0.90), (r * 0.80, 1), (0.001, 1)], 28)
    f.lathe(mat, at + way * long / 2, at - way * long / 2, [(r * 0.80, 0), (0.001, 0)], 28)
    for d in (-1, 1):
        f.rod("steel", at + way * long / 2 * d, at + way * (long / 2 + 0.012) * d, r * 0.42, 6)


def limb(a, b, r0, r1):
    a, b = V(a), V(b)
    f.lathe("arm", a, b, [(r0 * 1.12, 0), (r0 * 1.12, 0.20), (r0, 0.23), (r1, 0.79), (r1 * 1.15, 0.82), (r1 * 1.15, 1)], 32)
    f.lathe("orange", a.lerp(b, 0.24), a.lerp(b, 0.78), [(r0 * 1.0, 0), (r0 * 1.08, 0.03), (r1 * 1.10, 0.97), (r1 * 1.0, 1)], 32)
    side = (b - a).normalized().cross(UP).normalized() * (r0 + 0.036)
    f.rod("armblack", a.lerp(b, 0.12) + side, a.lerp(b, 0.60) + side, 0.034, 18)
    f.rod("steel", a.lerp(b, 0.60) + side, a.lerp(b, 0.90) + side * 0.9, 0.018, 14)


SHOULDER = lambda s: V((2.40, s * 1.00, -1.68))


def manipulators():
    for s in SIDES:
        shoulder = SHOULDER(s)
        foot_ = shoulder - UP * 0.17
        f.box("frame", foot_, (0.32, 0.30, 0.05), 0.010, 2)
        for a in ((1.95, s * 0.70, -2.03), (1.40, s * 0.74, -2.03)):
            f.rod("frame", a, foot_ + V((-0.04, 0, -0.01)), 0.042, 16)
        f.rod("frame", (2.42, s * 0.62, -1.985), foot_ + V((0.02, -s * 0.04, -0.01)), 0.034, 16)
        for x, y in ((-0.13, -0.12), (-0.13, 0.12), (0.13, -0.12), (0.13, 0.12)):
            f.rod("steel", foot_ + V((x, y, 0.02)), foot_ + V((x, y, 0.042)), 0.013, 6)
        elbow = V((3.02, s * 1.50, -1.06)) if s > 0 else V((3.10, s * 1.54, -1.18))
        wrist = V((3.84, s * 1.10, -1.00)) if s > 0 else V((3.98, s * 1.02, -1.26))
        joint(shoulder, UP, 0.128, 0.30)
        lift = shoulder + V((0.12, s * 0.05, 0.14))
        joint(lift, OUT, 0.112, 0.27)
        limb(lift, elbow, 0.088, 0.074)
        joint(elbow, OUT, 0.106, 0.26)
        limb(elbow, wrist, 0.074, 0.060)
        joint(wrist, OUT, 0.080, 0.20)
        way = V((0.82, -s * 0.44, -0.36)).normalized()
        palm = wrist + way * 0.31
        f.lathe("arm", wrist + way * 0.03, palm, [(0.058, 0), (0.076, 0.25), (0.076, 0.55), (0.066, 0.58), (0.066, 0.66), (0.076, 0.69), (0.076, 0.82), (0.094, 0.87), (0.094, 1), (0.001, 1)], 32)
        across = way.cross(UP).normalized()
        for d in SIDES:
            path = f.curve([palm + across * 0.045 * d, palm + across * 0.140 * d + way * 0.085, palm + across * 0.125 * d + way * 0.200, palm + across * 0.040 * d + way * 0.300], 8)
            lay_plate(path, way.cross(across), 0.085, 0.030)
            f.rod("steel", palm + across * 0.060 * d - way.cross(across) * 0.060, palm + across * 0.060 * d + way.cross(across) * 0.060, 0.022, 14)
            f.rod("steel", palm - way * 0.02 + across * 0.020 * d, palm + across * 0.118 * d + way * 0.090, 0.015, 10)
        slack = f.curve([shoulder + V((-0.07, -s * 0.05, 0.15)), lift.lerp(elbow, 0.45) + V((-0.10, s * 0.02, 0.20)), elbow + V((-0.05, s * 0.02, 0.19)), elbow.lerp(wrist, 0.5) + V((0, s * 0.03, 0.17)), wrist + V((0.0, s * 0.02, 0.125)), wrist + way * 0.16 + UP * 0.075], 10)
        for k in range(3):
            f.tube("hose", [p + V((0, s * 0.027 * (k - 1), 0.014 * (k % 2))) for p in slack], 0.0125, 10)
        for a, b in ((lift, elbow), (elbow, wrist)):
            at = a.lerp(b, 0.5)
            hose = min(slack, key=lambda p: (p - at).length)
            f.torus("armblack", at, (b - a).normalized(), 0.084, 0.012, 32, 8)
            f.rod("armblack", at, hose, 0.012, 10)
            f.box("armblack", hose - UP * 0.006, (0.045, 0.095, 0.022), 0.004, 1)


def lay_plate(path, across, wide_, thick):
    """a finger of plate steel following the path"""
    rows = [[], [], [], []]
    for i, p in enumerate(path):
        way = (path[min(i + 1, len(path) - 1)] - path[max(i - 1, 0)]).normalized()
        n = way.cross(across).normalized()
        for row, (u, v) in zip(rows, ((-1, -1), (1, -1), (1, 1), (-1, 1))):
            row.append(p + across * wide_ / 2 * u + n * thick / 2 * v)
    middle = sum(path, V((0, 0, 0))) / len(path)
    faces = []
    count = len(path)
    points = [p for row in rows for p in row]
    for r in range(4):
        for i in range(count - 1):
            faces.append([r * count + i, r * count + i + 1, (r + 1) % 4 * count + i + 1, (r + 1) % 4 * count + i])
    faces += [[0, 3 * count, 2 * count, count], [count - 1, 2 * count - 1, 3 * count - 1, 4 * count - 1]]
    f.add("steel", points, faces)
    f.add("steel", points, [face[::-1] for face in faces])


def clamped(x, y):
    """a bolted foot lying on the deck"""
    at = V((x, y, breadth_top(x, y)))
    e = 0.01
    fore = V((2 * e, 0, breadth_top(x + e, y) - breadth_top(x - e, y))).normalized()
    side = V((0, 2 * e, breadth_top(x, y + e) - breadth_top(x, y - e))).normalized()
    n = fore.cross(side).normalized()
    f.lathe("frame", at - n * 0.012, at + n * 0.012, [(0.062, 0), (0.062, 0.8), (0.056, 1), (0.001, 1)], 28)
    for k in range(4):
        p = at + (fore * math.cos(0.785 + k * math.pi / 2) + side * math.sin(0.785 + k * math.pi / 2)) * 0.045
        f.rod("steel", p, p + n * 0.019, 0.008, 6)


def light_bar():
    """six floods on the brow and one low on either side, with the cameras between them"""
    f.tube("frame", [V(p) for p in ((2.12, 0.88, breadth_top(2.12, 0.88)), (2.42, 1.00, 0.33), (2.70, 1.06, 0.44), (2.78, 1.02, 0.47), (2.78, -1.02, 0.47), (2.70, -1.06, 0.44), (2.42, -1.00, 0.33), (2.12, -0.88, breadth_top(2.12, -0.88)))], 0.024, 14)
    for y in (-0.47, 0.47):
        f.rod("frame", (2.50, y, breadth_top(2.50, y)), (2.78, y, 0.47), 0.022, 14)
        f.rod("frame", (2.20, y, breadth_top(2.20, y)), (2.78, y, 0.47), 0.016, 12)
    for x, y in ((2.12, 0.88), (2.12, -0.88), (2.50, 0.47), (2.50, -0.47), (2.20, 0.47), (2.20, -0.47)):
        clamped(x, y)
    for x, y, z in LAMPS:
        at = V((x, y, z))
        way = V((0.96, 0.10 * math.copysign(1, y), -0.27)).normalized() if z > 0 else V((0.95, -0.22 * math.copysign(1, y), -0.12)).normalized()
        f.lathe("housing", at - way * 0.17, at, [(0.030, 0), (0.058, 0.10), (0.066, 0.45), (0.066, 0.60), (0.084, 0.70), (0.084, 0.98), (0.074, 1.0), (0.072, 0.90)], 32)
        for q in (0.22, 0.32, 0.42):
            f.torus("housing", at - way * 0.17 * (1 - q), way, 0.068, 0.006, 32, 8)
        f.lathe("lamp", at - way * 0.022, at - way * 0.006, [(0.074, 0), (0.070, 0.6), (0.001, 1)], 32)
        if z < 0:
            s = math.copysign(1, y)
            f.tube("frame", [at - way * 0.10, V((2.24, s * 1.24, -1.30)), V((2.26, s * 1.10, -1.80)), SHOULDER(s) + V((-0.10, s * 0.06, -0.17))], 0.020, 12)
        else:
            f.rod("frame", at - way * 0.09, (2.78, y, 0.47), 0.018, 10)
    for y, z in ((0.0, 0.50), (-0.14, 0.50)):
        a = V((2.80, y, z))
        f.lathe("titanium", a - FORE * 0.14, a + FORE * 0.14, [(0.04, 0), (0.052, 0.04), (0.052, 0.92), (0.044, 1), (0.036, 0.97)], 28)
        f.lathe("glass", a + FORE * 0.115, a + FORE * 0.132, [(0.038, 0), (0.030, 0.7), (0.001, 1)], 24)
    f.box("frame", (2.78, -0.07, 0.445), (0.10, 0.26, 0.022), 0.006, 2)
    f.lathe("black", (2.70, 0.17, 0.44), (2.70, 0.17, 0.60), [(0.05, 0), (0.055, 0.2), (0.055, 0.7), (0.045, 0.95), (0.001, 1)], 28)


def breadth_top(x, y):
    """the height of the deck this far off the middle"""
    share = clamp(abs(y) / wide(x))
    high = (top(x) - foot(x)) / 2
    return foot(x) + high * (1 + (1 - share ** (2 / 0.69)) ** 0.345 if share < 1 else 1)


def deck():
    for s in SIDES:
        rail_ = [V((x, s * 0.62, top(x) - 0.03 + 0.17 * ease(-1.75, -1.60, x) * (1 - ease(1.72, 1.86, x)))) for x in np.linspace(-1.80, 1.90, 60)]
        f.tube("steel", rail_, 0.013, 10)
        for x in (-1.0, -0.2, 0.6, 1.4):
            f.rod("steel", (x, s * 0.62, top(x) - 0.06), (x, s * 0.62, top(x) + 0.14), 0.011, 10)
    for x0, x1 in ((-2.02, -1.72), (-1.62, -1.32), (-1.10, -0.80)):
        laid = lambda x, y, h: V((x, y, breadth_top(x, y) + h))
        rims = ((x0, -0.004), (x0 + 0.004, 0.008), (x1 - 0.004, 0.008), (x1, -0.004))
        sheet("rubber", [[laid(x, y, h if abs(y) < 0.299 else -0.004) for x, h in [rims[0], *[(x, 0.008) for x in np.linspace(x0 + 0.004, x1 - 0.004, 7)], rims[-1]]] for y in (-0.30, -0.296, -0.2, -0.1, 0, 0.1, 0.2, 0.296, 0.30)], (0, 0, -3))
    f.lathe("black", (-2.3, 0, top(-2.3) - 0.05), (-2.3, 0, top(-2.3) + 0.12), [(0.075, 0), (0.075, 0.6), (0.05, 0.9), (0.001, 1)], 24)
    for s in SIDES:
        x, a = -0.65, 0.18 if s > 0 else math.pi - 0.18
        p = on_hull(x, a, 0.002)
        with f.wall(p, (-s, 0, 0), UP):
            placed = len(f.parts["ink"][0]) if "ink" in f.parts else 0
            lettering("DEEP SUBMERGENCE", 0.125, 0.001, "ink", "Arial Bold.ttf", painted=True)
        for v in f.parts["ink"][0][placed:]:
            v.y = s * (breadth(v.x, v.z) + 0.003)


VIEWS = {
    "whole": ((7.0, 5.6, 2.2), (0.1, 0, -0.35), 48), "side": ((0, 12, 0.2), (0, 0, -0.25), 55), "front": ((8.2, 0.9, 0.1), (1, 0, -0.55), 55), "quarter": ((-6.4, 5.0, 1.8), (-0.4, 0, -0.4), 45), "nose": ((5.6, -2.3, 0.6), (2.6, 0, -0.85), 45),
    "tray": ((4.6, 1.5, -0.4), (3.1, 0, -1.72), 45), "arms": ((3.6, 4.6, -0.7), (2.4, 0.4, -1.2), 45), "bar": ((4.0, 2.6, 1.5), (2.45, 0.45, 0.25), 60), "sail": ((3.0, 2.8, 2.9), (0.2, 0, 0.9), 45), "under": ((3.8, 3.4, -4.2), (0, 0, -1.3), 45), "stern": ((-6.0, -1.8, 0.4), (-3.0, 0, -0.45), 48),
}
PARTS = (hull, crew_sphere, sail, thrusters, frame, basket, manipulators, light_bar, deck)


def picture_it(chosen):
    assemble("submersible", PARTS, COLOURS, {})
    use_gpu(32)
    scene = bpy.context.scene
    scene.view_settings.view_transform = "AgX"
    scene.world = bpy.data.worlds.new("sky")
    scene.world.use_nodes = True
    scene.world.node_tree.nodes["Background"].inputs[0].default_value = (0.55, 0.70, 0.88, 1)
    scene.world.node_tree.nodes["Background"].inputs[1].default_value = 0.8
    sun = bpy.data.objects.new("sun", bpy.data.lights.new("sun", "SUN"))
    sun.data.energy, sun.data.angle, sun.rotation_euler = 4.0, 0.01, (-0.75, 0.45, 0.25)
    scene.collection.objects.link(sun)
    for name in chosen:
        eye, to, lens = VIEWS[name]
        look(f"ds-{name}", eye, to, lens, (1300, 900), 0.2)


if __name__ == "__main__":
    mode = sys.argv[sys.argv.index("--") + 1]
    if mode == "look":
        picture_it(sys.argv[sys.argv.index("--") + 2:] or list(VIEWS))
    else:
        room.walls = {}
        bake("submersible", PARTS, mode, {}, [], COLOURS, {})
