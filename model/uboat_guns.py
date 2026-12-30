"""The winter garden's 20 millimetre C/30 on its cone, and the pressure-tight aiming glasses on the bridge."""
import math

import numpy as np
from mathutils import Matrix, Vector as V

SIDES, UP, FORE, PORT = (1, -1), V((0, 0, 1)), V((1, 0, 0)), V((0, 1, 0))
BORE, TRUNNION = 1.415, 0.235


def round_(n, r, start=0.0):
    return [(r * math.cos(a), r * math.sin(a)) for a in np.linspace(start, start + math.tau, n, endpoint=False)]


def bolts(f, at, axis, radius, n, r, start=0.0, mat="steel"):
    side = axis.orthogonal().normalized()
    over = axis.cross(side)
    for u, w in round_(n, radius, start):
        p = at + side * u + over * w
        f.lathe(mat, p - axis * r * 0.3, p + axis * r * 0.9, [(r * 1.45, 0), (r * 1.45, 0.42), (r, 0.44), (r, 0.9), (r * 0.8, 1)], 6)


def side_plate(f, mat, outline, y, thick, bevel=0.003):
    """an outline of (forward, up) cut from plate that stands fore and aft"""
    with f.wall((0, y, 0), FORE, UP):
        f.prism(mat, outline, -thick / 2, thick / 2, bevel, 2)


def ribbon(points, wide):
    pts = [V((*p, 0)) for p in points]
    ahead = [(pts[min(i + 1, len(pts) - 1)] - pts[max(i - 1, 0)]).normalized() for i in range(len(pts))]
    off = [V((-a.y, a.x, 0)) * w / 2 for a, w in zip(ahead, wide)]
    return [((p + o).x, (p + o).y) for p, o in zip(pts, off)] + [((p - o).x, (p - o).y) for p, o in list(zip(pts, off))[::-1]]


def magazine(f, bend=0.62, long=0.30, deep=0.205, thick=0.044):
    """twenty rounds in a curved, ribbed steel box: along x, sagging towards -z, the rounds lying along y"""
    way = lambda s, h: V(((bend + h) * math.sin(s * long / bend), 0, (bend + h) * math.cos(s * long / bend) - bend))
    c, corner = 0.006, []
    for y, h, turns in ((deep / 2 - c, thick / 2 - c, 0), (c - deep / 2, thick / 2 - c, 1), (c - deep / 2, c - thick / 2, 2), (deep / 2 - c, c - thick / 2, 3)):
        corner += [(y + c * math.cos((turns + k / 3) * math.pi / 2), h + c * math.sin((turns + k / 3) * math.pi / 2)) for k in range(4)]
    n, steps = len(corner), np.linspace(0, 1, 13)
    verts = [way(s, h) + PORT * y for s in steps for y, h in corner]
    faces = [[i * n + k, i * n + (k + 1) % n, (i + 1) * n + (k + 1) % n, (i + 1) * n + k][::-1] for i in range(12) for k in range(n)]
    f.add("bore", verts, faces + [list(range(n)), [12 * n + k for k in range(n)][::-1]])
    for up in SIDES:
        for y in np.linspace(-deep * 0.36, deep * 0.36, 7):
            f.tube("bore", [way(s, up * (thick / 2 - 0.0008)) + PORT * y for s in np.linspace(0.16, 0.90, 9)], 0.0042, 6)
    for s in (0.05, 0.975):
        f.tube("bore", [way(s, h * 1.03) + PORT * y * 1.03 for y, h in corner[::2]], 0.0036, 6, closed=True)


def cone_mount(f):
    f.lathe("gun", V((0, 0, 0)), UP * 0.86, [(0.345, 0), (0.352, 0.006), (0.352, 0.024), (0.345, 0.030), (0.292, 0.031), (0.284, 0.040), (0.280, 0.052), (0.235, 0.24), (0.186, 0.46), (0.138, 0.68), (0.100, 0.86), (0.088, 0.93), (0.086, 1.0)], 56)
    bolts(f, UP * 0.026, UP, 0.318, 12, 0.0125)
    for a in np.linspace(0.3, math.tau + 0.3, 6, endpoint=False):
        out = V((math.cos(a), math.sin(a), 0))
        with f.wall(out * 0.27 + UP * 0.026, out, UP):
            f.prism("gun", [(-0.03, 0), (0.062, 0), (0.062, 0.012), (-0.022, 0.15), (-0.045, 0.15)], -0.006, 0.006, 0.002, 1)
    f.lathe("gun", UP * 0.84, UP * 1.18, [(0.090, 0), (0.104, 0.03), (0.104, 0.17), (0.092, 0.20), (0.086, 0.22), (0.086, 0.55), (0.097, 0.58), (0.097, 0.70), (0.080, 0.74), (0.078, 0.93), (0.070, 1.0)], 44)
    f.lathe("steel", UP * 0.985, UP * 1.003, [(0.0872, 0), (0.0885, 0.2), (0.0885, 0.8), (0.0872, 1)], 44)
    for a in np.linspace(0, math.tau, 8, endpoint=False):
        out = V((math.cos(a), math.sin(a), 0))
        f.lathe("steel", out * 0.099 + UP * 0.873, out * 0.112 + UP * 0.873, [(0.009, 0), (0.009, 0.7), (0.006, 1)], 6)
    lean = V((-0.226, 0, 0.86)).normalized()
    with f.wall(V((-0.218, 0, 0.32)), -PORT, lean):
        f.prism("gun", [(-0.055, -0.10), (0.055, -0.10), (0.045, 0.11), (-0.045, 0.11)], -0.004, 0.012, 0.004, 2)
        for u, v in ((-0.043, -0.088), (0.043, -0.088), (-0.036, 0.098), (0.036, 0.098)):
            f.lathe("steel", (u, v, 0.010), (u, v, 0.018), [(0.007, 0), (0.007, 0.6), (0.004, 1)], 8)
        f.lathe("steel", (0, 0.02, 0.010), (0, 0.02, 0.026), [(0.014, 0), (0.014, 0.6), (0.010, 1)], 14)
        f.box("steel", (0.012, 0.02, 0.028), (0.050, 0.012, 0.007), 0.003, 2)


def ready_rack(f):
    """spare magazines held on edge against the cone"""
    for k, a in enumerate((0.52, 0.92, 1.32, 1.72)):
        out, along = V((math.cos(a), -math.sin(a), 0)), V((math.sin(a), math.cos(a), 0))
        at = out * 0.325 + UP * 0.115
        with f.frame(Matrix.Translation(at) @ Matrix((UP, out, UP.cross(out))).transposed().to_4x4()):
            magazine(f, 1.6, 0.29, 0.115, 0.040)
        f.box("gun", out * 0.325 + UP * 0.105, (0.05, 0.05, 0.016), 0.004, 2)
    for r, z, over in ((0.392, 0.17, 0.0), (0.392, 0.33, 0.0)):
        arc = [V((r * math.cos(a), -r * math.sin(a), z + over)) for a in np.linspace(0.30, 1.94, 26)]
        inner = 0.255 if z < 0.2 else 0.215
        ends = [V((inner * math.cos(a), -inner * math.sin(a), z)) for a in (0.30, 1.94)]
        f.tube("gun", [ends[0], *arc, ends[1]], 0.0075, 8)
    f.tube("gun", [V((0.330 * math.cos(a), -0.330 * math.sin(a), 0.092)) for a in np.linspace(0.30, 1.94, 26)], 0.011, 8)
    for a in (0.30, 1.94):
        f.tube("gun", [V((0.330 * math.cos(a), -0.330 * math.sin(a), 0.092)), V((0.262 * math.cos(a), -0.262 * math.sin(a), 0.105))], 0.011, 8)


def handwheel(f):
    """raises and lowers the head of the column"""
    hub = V((0, 0.205, 0.955))
    f.lathe("gun", V((0, 0.07, 0.955)), hub - PORT * 0.030, [(0.050, 0), (0.050, 0.5), (0.034, 0.56), (0.026, 0.9), (0.026, 1)], 26)
    f.box("gun", V((0, 0.105, 0.955)), (0.115, 0.055, 0.125), 0.012, 4)
    for u, v in ((-0.043, -0.048), (0.043, -0.048), (-0.043, 0.048), (0.043, 0.048)):
        f.lathe("steel", V((u, 0.130, 0.955 + v)), V((u, 0.140, 0.955 + v)), [(0.0085, 0), (0.0085, 0.6), (0.006, 1)], 6)
    f.lathe("gun", hub - PORT * 0.032, hub + PORT * 0.020, [(0.028, 0), (0.034, 0.2), (0.034, 0.8), (0.024, 1)], 24)
    f.lathe("steel", hub + PORT * 0.018, hub + PORT * 0.034, [(0.014, 0), (0.014, 0.7), (0.010, 1)], 6)
    f.torus("gun", hub, PORT, 0.182, 0.0125, 60, 12)
    for a in np.linspace(0.4, math.tau + 0.4, 5, endpoint=False):
        out = V((math.cos(a), 0, math.sin(a)))
        f.lathe("gun", hub + out * 0.025, hub + out * 0.178, [(0.0125, 0), (0.0085, 0.4), (0.0080, 0.8), (0.0110, 1)], 12)
    grip = hub + V((0.182 * math.cos(1.9), 0, 0.182 * math.sin(1.9)))
    f.lathe("steel", grip, grip + PORT * 0.024, [(0.0085, 0), (0.0085, 1)], 12)
    f.lathe("leather", grip + PORT * 0.022, grip + PORT * 0.118, [(0.012, 0), (0.0165, 0.12), (0.0185, 0.5), (0.0150, 0.88), (0.008, 1)], 18)


def carriage(f):
    """the cast fork on the pivot, the goosenecks that carry the trunnions and the balance spring between them"""
    f.lathe("gun", UP * 1.150, UP * 1.215, [(0.084, 0), (0.090, 0.1), (0.090, 0.85), (0.080, 1)], 36)
    f.box("gun", V((-0.02, 0, 1.222)), (0.15, 0.196, 0.036), 0.009, 2)
    spine = f.curve([V((x, z, 0)) for x, z in ((-0.44, 0.965), (-0.30, 1.100), (-0.15, 1.245), (-0.02, 1.400), (0.09, 1.480), (0.20, 1.470), (0.262, 1.385), (0.262, 1.300))], 5)
    steps = np.linspace(0, 1, len(spine))
    neck = ribbon([(p.x, p.y) for p in spine], [0.115 - 0.028 * math.sin(math.pi * t) for t in steps])
    for s in SIDES:
        side_plate(f, "gun", neck, s * 0.088, 0.016, 0.004)
        side_plate(f, "gun", [(-0.115, 1.205), (0.075, 1.205), (0.068, 1.275), (0.020, 1.375), (-0.030, 1.350), (-0.120, 1.245)], s * 0.090, 0.024, 0.005)
        pin = V((TRUNNION, s * 0.062, BORE))
        f.lathe("steel", pin, pin + PORT * s * 0.075, [(0.030, 0), (0.030, 0.44), (0.046, 0.45), (0.046, 0.66), (0.040, 0.72), (0.026, 0.74), (0.026, 0.95), (0.022, 1)], 30)
        for (u, v), r in (((-0.355, 1.045), 0.012), ((-0.22, 1.175), 0.010), ((-0.045, 1.250), 0.013), ((0.030, 1.250), 0.013), ((0.095, 1.478), 0.009), ((0.262, 1.320), 0.009)):
            f.lathe("steel", V((u, s * 0.094, v)), V((u, s * 0.111, v)), [(r * 1.35, 0), (r * 1.35, 0.45), (r, 0.5), (r, 0.9), (r * 0.8, 1)], 6)
    low, high = V((-0.445, 0, 0.990)), V((-0.115, 0, 1.290))
    f.lathe("gun", low, high, [(0.036, 0), (0.044, 0.02), (0.044, 0.10), (0.038, 0.115), (0.038, 0.88), (0.045, 0.90), (0.045, 0.98), (0.034, 1)], 28)
    f.lathe("steel", low - (high - low).normalized() * 0.030, low, [(0.012, 0), (0.017, 0.2), (0.017, 1)], 6)
    f.rod("steel", high, V((0.155, 0, 1.302)), 0.013, 14)
    for x, z in ((-0.390, 1.012), (-0.180, 1.215)):
        f.rod("gun", V((x, -0.086, z)), V((x, 0.086, z)), 0.017, 16)


def cradle(f):
    """the trough the gun recoils in, the shoulder rests at its end and the prop that steadies it"""
    for s in SIDES:
        side_plate(f, "gun", [(0.150, 1.268), (0.175, 1.255), (1.060, 1.262), (1.085, 1.275), (1.085, 1.318), (0.150, 1.330)], s * 0.050, 0.014, 0.003)
        for x in (0.21, 0.34, 0.60, 0.74, 0.90, 1.04):
            f.lathe("steel", V((x, s * 0.056, 1.294)), V((x, s * 0.067, 1.294)), [(0.0105, 0), (0.0105, 0.5), (0.008, 0.55), (0.007, 1)], 6)
        for x in (0.30, 0.655):
            side_plate(f, "gun", [(x - 0.030, 1.300), (x + 0.030, 1.300), (x + 0.022, 1.375), (x - 0.022, 1.375)], s * 0.0615, 0.010, 0.002)
            f.lathe("steel", V((x, s * 0.064, 1.352)), V((x, s * 0.074, 1.352)), [(0.010, 0), (0.010, 0.6), (0.007, 1)], 6)
        side_plate(f, "gun", [(TRUNNION - 0.045, 1.270), (TRUNNION + 0.045, 1.270), (TRUNNION + 0.036, BORE + 0.030), (TRUNNION, BORE + 0.044), (TRUNNION - 0.036, BORE + 0.030)], s * 0.066, 0.016, 0.003)
        root = V((1.045, s * 0.050, 1.300))
        centre = V((1.225, s * 0.175, 1.435))
        arc = [centre + V((0.165 * math.cos(a), s * 0.055 * math.cos(a) ** 2, 0.175 * math.sin(a))) for a in np.linspace(math.radians(78), math.radians(262), 25)]
        f.tube("gun", arc, 0.0135, 12)
        f.tube("leather", arc[2:-2], 0.0255, 14)
        for end, by in ((2, 1), (-3, -2)):
            f.lathe("steel", arc[end], arc[by], [(0.0262, 0), (0.0262, 0.7), (0.0180, 1)], 14)
        joint = arc[13]
        f.tube("gun", f.curve([root, V((1.090, s * 0.110, 1.325)), joint + V((-0.030, -s * 0.020, -0.035)), joint], 6), 0.0135, 12)
        f.lathe("gun", joint - UP * 0.030, joint + UP * 0.030, [(0.030, 0), (0.0315, 0.1), (0.0315, 0.9), (0.030, 1)], 18)
        f.tube("gun", f.curve([V((0.900, s * 0.052, 1.280)), V((0.925, s * 0.120, 1.235)), V((0.955, s * 0.155, 1.170))], 6), 0.0105, 10)
        f.lathe("leather", V((0.955, s * 0.155, 1.175)), V((0.975, s * 0.160, 1.060)), [(0.014, 0), (0.0185, 0.1), (0.0165, 0.35), (0.0190, 0.6), (0.0170, 0.9), (0.010, 1)], 16)
    for x in (0.185, 0.47, 0.83, 1.062):
        f.box("gun", V((x, 0, 1.292)), (0.034, 0.098, 0.040), 0.005, 2)
    f.tube("steel", f.curve([V((0.915, 0.040, 1.262)), V((0.935, 0.030, 1.205)), V((0.965, 0.018, 1.200)), V((0.985, 0.012, 1.262))], 5), 0.0055, 8)
    f.box("steel", V((0.945, 0.020, 1.245)), (0.009, 0.014, 0.055), 0.003, 2)
    top, foot = V((1.010, 0, 1.268)), V((0.905, 0, 0.012))
    f.lathe("steel", top + PORT * -0.040, top + PORT * 0.040, [(0.015, 0), (0.015, 1)], 14)
    f.rod("gun", top, top.lerp(foot, 0.56), 0.0155, 16)
    f.rod("steel", top.lerp(foot, 0.52), foot + UP * 0.012, 0.0105, 14)
    collar = top.lerp(foot, 0.545)
    f.lathe("gun", collar, collar + (foot - top).normalized() * 0.050, [(0.019, 0), (0.022, 0.1), (0.022, 0.9), (0.017, 1)], 18)
    f.tube("steel", [collar + V((-0.002, 0.018, -0.024)), collar + V((-0.002, 0.052, -0.024))], 0.0055, 8)
    f.lathe("steel", foot - UP * 0.010, foot + UP * 0.022, [(0.036, 0), (0.038, 0.2), (0.034, 0.5), (0.016, 1)], 22)


def barrel(f):
    share = lambda x: (x + 1.290) / 1.290
    tapers = [(0.0205, -1.180), (0.0225, -0.95), (0.0250, -0.62), (0.0275, -0.36)]
    f.lathe("bore", V((-1.290, 0, BORE)), V((0, 0, BORE)), [
        (0.0100, share(-1.17)), (0.0100, share(-1.23)), (0.0270, share(-1.286)), (0.0300, share(-1.290)), (0.0350, share(-1.287)), (0.0352, share(-1.276)), (0.0255, share(-1.215)), (0.0255, share(-1.186)), *[(r, share(x)) for r, x in tapers],
        (0.0275, share(-0.345)), (0.0375, share(-0.340)), (0.0395, share(-0.334)), (0.0395, share(-0.195)), (0.0375, share(-0.190)), (0.0375, share(-0.180)), (0.0455, share(-0.175)), (0.0475, share(-0.168)), (0.0475, 1)], 40)
    for a in np.linspace(0, math.tau, 6, endpoint=False):
        for x in (-1.262, -1.240):
            out = V((0, math.cos(a), math.sin(a)))
            f.lathe("gap", V((x, 0, BORE)) + out * 0.0272, V((x, 0, BORE)) + out * (0.0325 if x < -1.25 else 0.0296), [(0.0042, 0), (0.0042, 1)], 10)
    for x in np.arange(-0.325, -0.205, 0.0165):
        f.torus("bore", V((x, 0, BORE)), FORE, 0.0392, 0.0026, 32, 6)
    f.lathe("bore", V((-0.935, 0, BORE)), V((-0.885, 0, BORE)), [(0.0225, 0), (0.0310, 0.08), (0.0310, 0.92), (0.0225, 1)], 28)
    f.box("bore", V((-0.910, 0, BORE - 0.038)), (0.032, 0.020, 0.030), 0.004, 2)
    f.lathe("steel", V((-0.910, -0.015, BORE - 0.040)), V((-0.910, 0.015, BORE - 0.040)), [(0.006, 0), (0.006, 1)], 8)
    f.box("bore", V((-0.910, 0, BORE + 0.040)), (0.040, 0.012, 0.024), 0.003, 2)
    f.box("bore", V((-0.900, 0, BORE + 0.062)), (0.007, 0.004, 0.030), 0.001, 1)


def receiver(f):
    low, high = BORE - 0.072, BORE + 0.062
    body = [(-0.006, low + 0.020), (0.060, low), (0.700, low), (0.700, high - 0.020), (0.660, high), (0.040, high), (-0.006, high - 0.026)]
    side_plate(f, "bore", body, 0, 0.104, 0.005)
    f.box("bore", V((0.345, 0, high + 0.004)), (0.430, 0.062, 0.018), 0.004, 2)
    side_plate(f, "bore", [(0.694, low + 0.010), (0.872, low + 0.016), (0.880, low + 0.030), (0.880, high - 0.040), (0.860, high - 0.026), (0.694, high - 0.030)], 0, 0.090, 0.006)
    f.lathe("bore", V((0.876, 0, BORE - 0.006)), V((0.990, 0, BORE - 0.006)), [(0.036, 0), (0.036, 0.10), (0.025, 0.13), (0.025, 0.62), (0.031, 0.66), (0.031, 0.93), (0.026, 1)], 28)
    for s in SIDES:
        f.box("bore", V((0.355, s * 0.0525, BORE + 0.036)), (0.600, 0.008, 0.012), 0.002, 2)
        f.box("bore", V((0.355, s * 0.0525, BORE - 0.048)), (0.600, 0.008, 0.016), 0.002, 2)
        for x in (0.030, 0.150, 0.560, 0.665):
            f.lathe("steel", V((x, s * 0.050, BORE + 0.012)), V((x, s * 0.058, BORE + 0.012)), [(0.0095, 0), (0.0095, 0.6), (0.0070, 1)], 10)
        for x in (0.735, 0.835):
            for z in (-0.032, 0.012):
                f.lathe("steel", V((x, s * 0.043, BORE + z)), V((x, s * 0.050, BORE + z)), [(0.0072, 0), (0.0072, 0.6), (0.0050, 1)], 8)
        f.torus("steel", V((0.785, s * 0.047, BORE - 0.010)), PORT, 0.017, 0.0035, 18, 6)
    f.box("bore", V((0.410, 0.066, BORE - 0.004)), (0.250, 0.036, 0.074), 0.006, 2)
    with f.frame(Matrix.Translation(V((0.410, 0.070, BORE - 0.002))) @ Matrix((PORT, -FORE, UP)).transposed().to_4x4()):
        magazine(f)
    f.box("steel", V((0.292, 0.076, BORE + 0.020)), (0.016, 0.040, 0.026), 0.004, 2)
    f.box("gap", V((0.410, -0.0515, BORE - 0.006)), (0.190, 0.004, 0.046), 0.001, 1)
    f.box("steel", V((0.440, -0.0520, BORE - 0.006)), (0.120, 0.005, 0.036), 0.001, 1)
    f.tube("bore", [V((x, -0.058, z)) for x, z in ((0.312, BORE - 0.032), (0.508, BORE - 0.032), (0.508, BORE + 0.020), (0.312, BORE + 0.020))], 0.0045, 8, closed=True)
    f.box("gap", V((0.615, -0.0530, BORE - 0.022)), (0.140, 0.010, 0.010), 0.002, 1)
    f.lathe("steel", V((0.575, -0.050, BORE - 0.022)), V((0.575, -0.112, BORE - 0.022)), [(0.0080, 0), (0.0080, 0.35), (0.0130, 0.45), (0.0150, 0.75), (0.0095, 1)], 16)


def sights(f):
    base = BORE + 0.074
    for x in (0.205, 0.500):
        f.box("bore", V((x, 0, base + 0.004)), (0.050, 0.046, 0.016), 0.003, 2)
        f.lathe("bore", V((x, 0, base)), V((x, 0, base + 0.072)), [(0.0125, 0), (0.0095, 0.3), (0.0085, 1)], 16)
    f.rod("bore", V((0.150, 0, base + 0.078)), V((0.560, 0, base + 0.078)), 0.0105, 16)
    for x in (0.205, 0.500):
        f.lathe("bore", V((x - 0.014, 0, base + 0.078)), V((x + 0.014, 0, base + 0.078)), [(0.0155, 0), (0.0165, 0.15), (0.0165, 0.85), (0.0155, 1)], 18)
    ring = V((0.165, 0, base + 0.158))
    f.rod("bore", V((0.165, 0, base + 0.080)), ring - UP * 0.066, 0.0045, 10)
    for r, w in ((0.066, 0.0030), (0.040, 0.0018), (0.014, 0.0018)):
        f.torus("bore", ring, FORE, r, w, 44, 6)
    for a in (0.25, 0.75, 1.25, 1.75):
        out = V((0, math.cos(a * math.pi), math.sin(a * math.pi)))
        f.rod("bore", ring + out * 0.014, ring + out * 0.066, 0.0014, 6)
    peep = V((0.545, 0, base + 0.158))
    f.rod("bore", V((0.545, 0, base + 0.080)), peep - UP * 0.011, 0.0045, 10)
    f.lathe("bore", peep - FORE * 0.004, peep + FORE * 0.004, [(0.0045, 0), (0.0140, 0.05), (0.0140, 0.95), (0.0045, 1), (0.0045, 0)], 22)


def flak(f, foot):
    with f.frame(Matrix.Translation(foot)):
        for part in (cone_mount, ready_rack, handwheel, carriage, cradle, barrel, receiver, sights):
            part(f)


def bearing_head(f):
    """the column with its voice pipe's bearing circle, and the bell that turns on it"""
    f.lathe("fitting", V((0, 0, 0)), UP * 0.90, [(0.172, 0), (0.176, 0.006), (0.176, 0.020), (0.170, 0.026), (0.104, 0.027), (0.094, 0.036), (0.084, 0.060), (0.068, 0.24), (0.064, 0.60), (0.068, 0.86), (0.086, 0.93), (0.122, 0.96), (0.128, 0.97), (0.128, 1.0)], 44)
    bolts(f, UP * 0.022, UP, 0.142, 8, 0.010)
    f.lathe("steel", UP * 0.899, UP * 0.915, [(0.140, 0), (0.144, 0.1), (0.144, 0.75), (0.139, 1), (0.108, 1)], 72)
    for k, (u, w) in enumerate(round_(72, 1.0)):
        out, long = V((u, w, 0)), 0.018 if k % 6 == 0 else 0.010
        f.tube("black", [out * 0.1375 + UP * 0.9152, out * (0.1375 - long) + UP * 0.9152], 0.0009, 4)
    f.lathe("optic", UP * 0.914, UP * 1.165, [(0.106, 0), (0.112, 0.02), (0.112, 0.10), (0.106, 0.12), (0.103, 0.14), (0.103, 0.40), (0.096, 0.56), (0.080, 0.70), (0.058, 0.80), (0.044, 0.86), (0.040, 1.0)], 44)
    f.lathe("steel", V((-0.111, 0, 0.927)), V((-0.142, 0, 0.927)), [(0.006, 0), (0.006, 0.3), (0.011, 0.4), (0.011, 0.9), (0.008, 1)], 14)
    for a in np.linspace(0.4, math.tau + 0.4, 6, endpoint=False):
        out = V((math.cos(a), math.sin(a), 0))
        f.lathe("steel", out * 0.101 + UP * 0.985, out * 0.1075 + UP * 0.985, [(0.0062, 0), (0.0062, 0.6), (0.0042, 1)], 8)
    hub = V((0, -0.095, 1.040))
    f.lathe("optic", V((0, -0.060, 1.040)), hub, [(0.030, 0), (0.030, 0.8), (0.026, 1)], 22)
    f.lathe("steel", hub, hub - PORT * 0.022, [(0.010, 0), (0.010, 0.5), (0.022, 0.55), (0.022, 0.95), (0.019, 1)], 18)


def glasses(f):
    """7 by 50, cast to stand the pressure of a dive: objectives forward, prisms in the drums, eyecups winged against the light"""
    z, back, front = 1.270, -0.055, 0.175
    long = front - back
    at = lambda x: (x - back) / long
    for s in SIDES:
        a, b = V((back, s * 0.0600, z)), V((front, s * 0.0640, z))
        f.lathe("optic", a, b, [(0.0520, 0), (0.0560, 0.012), (0.0575, 0.030), (0.0575, at(-0.004)), (0.0550, at(0.001)), (0.0480, at(0.010)), (0.0425, at(0.026)), (0.0405, at(0.045)), (0.0420, at(0.075)), (0.0470, at(0.115)), (0.0505, at(0.138)), (0.0560, at(0.142)), (0.0570, at(0.146)), (0.0570, at(0.170)), (0.0555, 1.0), (0.0425, 1.0), (0.0405, at(0.165)), (0.0400, at(0.150)), (0.001, at(0.150))], 48)
        ahead = (b - a).normalized()
        f.lathe("lens", b - ahead * 0.024, b - ahead * 0.014, [(0.0402, 0), (0.0400, 0.2), (0.0300, 0.62), (0.0150, 0.92), (0.001, 1)], 36)
        f.lathe("black", b - ahead * 0.016, b - ahead * 0.006, [(0.0375, 0), (0.0420, 0), (0.0420, 1), (0.0375, 0.9), (0.0375, 0)], 36)
        for u, w in round_(6, 0.0492, 0.3):
            p = b + PORT * u + UP * w
            f.lathe("steel", p - ahead * 0.002, p + ahead * 0.0022, [(0.0036, 0), (0.0036, 0.8), (0.0022, 1)], 10)
        for u, w in round_(8, 0.0480, 0.2):
            p = a + PORT * u + UP * w
            f.lathe("steel", p + ahead * 0.002, p - ahead * 0.0026, [(0.0034, 0), (0.0034, 0.8), (0.0020, 1)], 10)
        f.torus("optic", a + ahead * 0.030, FORE, 0.0570, 0.0022, 44, 6)
        eye, lens_ = V((back - 0.052, s * 0.0325, z + 0.006)), V((back + 0.006, s * 0.0325, z + 0.006))
        f.lathe("optic", lens_, eye, [(0.0265, 0), (0.0285, 0.14), (0.0285, 0.30), (0.0215, 0.36), (0.0215, 1)], 32)
        for u, w in round_(20, 1.0):
            out = V((0, u, w))
            f.tube("black", [lens_ - FORE * 0.0085 + out * 0.0283, lens_ - FORE * 0.0165 + out * 0.0283], 0.0011, 4)
        f.lathe("lens", eye + FORE * 0.016, eye + FORE * 0.012, [(0.0165, 0), (0.0120, 0.6), (0.001, 1)], 24)
        rows, n = [], 36
        for r, x, wing in ((0.0222, 0.024, 0), (0.0250, 0.020, 0), (0.0250, 0.004, 0), (0.0262, -0.008, 0.5), (0.0290, -0.020, 1.0), (0.0262, -0.0195, 1.0), (0.0225, -0.006, 0.5), (0.0170, 0.004, 0), (0.0165, 0.014, 0)):
            ring = []
            for k in range(n):
                t = k * math.tau / n
                outward = max(0.0, s * math.cos(t)) ** 2
                ring.append(eye + V((x - 0.017 * wing * outward, math.cos(t) * r * (1 + 0.22 * wing * outward), math.sin(t) * r)))
            rows.append(ring)
        verts = [p for row in rows for p in row]
        f.add("rubber", verts, [[i * n + k, i * n + (k + 1) % n, (i + 1) * n + (k + 1) % n, (i + 1) * n + k][::-1] for i in range(len(rows) - 1) for k in range(n)])
        f.box("steel", eye + V((0.030, 0, 0.0265)), (0.014, 0.022, 0.009), 0.002, 2)
        f.lathe("steel", eye + V((0.030, -0.014, 0.0315)), eye + V((0.030, 0.014, 0.0315)), [(0.0036, 0), (0.0036, 1)], 10)
        lug = V((0.060, s * 0.100, z - 0.012))
        f.lathe("optic", V((0.060, s * 0.092, z - 0.012)) - PORT * s * 0.020, lug + PORT * s * 0.006, [(0.012, 0), (0.012, 0.8), (0.009, 1)], 16)
        f.lathe("steel", lug, lug + PORT * s * 0.030, [(0.0055, 0), (0.0055, 0.4), (0.0100, 0.45), (0.0110, 0.9), (0.0080, 1)], 16)
    for x, dz, r in ((0.120, 0.012, 0.0085), (0.120, -0.022, 0.0085), (0.018, -0.020, 0.0100)):
        f.rod("steel", V((x, -0.026, z + dz)), V((x, 0.026, z + dz)), r, 16)
    f.box("optic", V((-0.028, 0, z)), (0.040, 0.030, 0.056), 0.008, 2)
    f.box("optic", V((0.120, 0, z - 0.004)), (0.022, 0.030, 0.060), 0.006, 2)
    f.box("optic", V((0.046, 0, z - 0.052)), (0.170, 0.070, 0.022), 0.007, 2)
    f.lathe("optic", V((0, 0, 1.150)), V((0, 0, z - 0.056)), [(0.043, 0), (0.046, 0.15), (0.046, 0.7), (0.034, 1)], 30)
    for x in (-0.018, 0.108):
        f.box("optic", V((x, 0, z - 0.036)), (0.024, 0.090, 0.026), 0.005, 2)
    rail = z + 0.0575
    f.box("black", V((-0.028, 0.060, rail)), (0.034, 0.030, 0.012), 0.003, 2)
    for s in SIDES:
        with f.wall(V((-0.028, 0.060, rail + 0.005)), -PORT, UP):
            f.prism("black", [(s * 0.003, 0), (s * 0.014, 0), (s * 0.014, 0.026), (s * 0.010, 0.026)][::s], -0.004, 0.004, 0.0008, 1)
    f.box("black", V((0.156, 0.064, z + 0.0590)), (0.022, 0.018, 0.010), 0.002, 2)
    f.lathe("black", V((0.156, 0.064, z + 0.060)), V((0.156, 0.064, z + 0.092)), [(0.0036, 0), (0.0022, 0.5), (0.0010, 1)], 10)


def aiming_glasses(f, foot):
    with f.frame(Matrix.Translation(foot)):
        bearing_head(f)
        glasses(f)
