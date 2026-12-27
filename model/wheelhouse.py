"""Builds the motor yacht's wheelhouse, bakes its light and writes viewer/wheelhouse/. x forward and y to port from midships, z up from the upper deck.
Run: blender -b --factory-startup --python wheelhouse.py -- [look|draft|final], then npm --prefix pack run wheelhouse"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from motoryacht_kit import *
from room_bake import bake
from room_kit import *

AFT, HIGH, LINING = 3.6, 2.2, 0.14
EYE = V((5.62, 0, 1.58))
furnish("wheelhouse_decals.json", high=HIGH, walls={})
SCREENS = ("screenEngines", "screenChart", "screenConning", "screenRadar", "screenSystems")
COLOURS |= {
    "wall": ((0.74, 0.71, 0.65), 0.6), "ceiling": ((0.80, 0.78, 0.73), 0.6), "leather": ((0.62, 0.50, 0.36), 0.5), "hide": ((0.035, 0.033, 0.032), 0.55), "walnut": ((0.26, 0.145, 0.075), 0.35), "sole": ((0.30, 0.18, 0.10), 0.4),
    "holly": ((0.66, 0.55, 0.38), 0.4), "lacquer": ((0.012, 0.012, 0.013), 0.08), "levers": ((0.7, 0.7, 0.69), 0.2, 1.0), "wheel": ((0.035, 0.033, 0.032), 0.5), "stone": ((0.10, 0.10, 0.105), 0.12),
    **{name: ((0.01, 0.01, 0.01), 0.15) for name in SCREENS},
}
TILES |= {"wall": 0.5, "walnut": 1.1, "sole": 1.3, "hide": 0.24, "leather": 0.30, "ceiling": 0.5}
SHELL, SEAMS = wheelhouse(aft=AFT, inset=LINING)
SILL, HEAD = WHEELHOUSE["sill"], WHEELHOUSE["head"]
REF, MOVING = (5.8, 0, 1.2), {}
WIDE = 0.92
BODY = [(1.02, 0.02), (1.02, 0.98), (0.71, 1.222), (0.665, 1.232), (0.365, 0.892), (0.345, 0.880), (0.03, 0.820), (-0.015, 0.800), (-0.03, 0.765), (-0.005, 0.728), (0.06, 0.715), (0.25, 0.62), (0.25, 0.02)]
PANEL, SCREEN = (V((0.030, 0, 0.823)), V((0.315, 0, 0.060)).normalized(), 0.32), (V((0.367, 0, 0.898)), V((0.300, 0, 0.340)).normalized(), 0.453)


def inward(s, z, d=0.0):
    return SHELL(s, z) - normal_of(SHELL, s, z, REF) * d


def strip(mat, s0, s1, profile, z, n=60, step=1):
    """runs a moulding of (inward, up) points round the shell at height z"""
    along = np.linspace(s0, s1, n)
    rows = [[inward(s, z, d) + V((0, 0, h)) for s in along] for d, h in profile]
    middle = V((5.6, 0, z))
    sheet(mat, rows, middle, flip=True)


def shell():
    gap = (SEAMS[0] + SHELL.long, SEAMS[-1] + SHELL.long, SILL, HEAD)
    SHELL.wall("walnut", REF, band=(0.0, 0.94), flip=True)
    SHELL.wall("wall", REF, [gap], step=0.4, band=(0.94, HIGH + 0.06), flip=True)
    around = (0, SHELL.long - 1e-4)
    strip("hide", *around, [(0, 0), (0.018, 0.004), (0.020, 0.10), (0.014, 0.108), (0, 0.110)], 0.02, 160)
    strip("steel", *around, [(0, 0), (0.010, 0.002), (0.010, 0.012), (0, 0.014)], 0.932, 160)
    a, b = SEAMS[0], SEAMS[-1]
    strip("hide", a - 0.05, b + 0.05, [(-0.01, 0.012), (0.045, 0.012), (0.052, 0.002), (0.052, -0.045), (0.04, -0.055), (0, -0.056)], SILL, 120)
    strip("hide", a - 0.05, b + 0.05, [(-0.01, -0.012), (0.045, -0.012), (0.052, -0.002), (0.052, 0.045), (0.04, 0.055), (0, 0.056)], HEAD, 120)
    for s in SEAMS:
        rows = [[inward(s + ds, z, d) for ds, d in ((-0.036, -0.02), (-0.036, 0.040), (-0.028, 0.050), (0.028, 0.050), (0.036, 0.040), (0.036, -0.02))] for z in np.linspace(SILL - 0.02, HEAD + 0.02, 3)]
        sheet("hide", rows, inward(s, (SILL + HEAD) / 2, -0.4), flip=False)
    outline = lambda z, d=0.0: [V(inward(s, z, d).xy) for s in np.linspace(0, SHELL.long, 200, endpoint=False)]
    flat("sole", outline(0.0, -0.01), 0.02)
    for k in range(-24, 25):
        y = 0.117 * k
        f.box("holly", (5.45, y, 0.0205), (3.66, 0.006, 0.002), 0.0004, 1)
    flat("ceiling", outline(HIGH, -0.02), HIGH, up=False)


def overhead():
    with f.wall((0, 0, HIGH), (0, 1, 0), (1, 0, 0)):
        for cx, cy, w, h in ((0, 4.55, 4.6, 1.35), (0, 6.02, 3.7, 0.95)):
            f.surround("walnut", (cx, cy, 0), w, h, 0.10, [(0, -0.004), (0, 0.030), (0.006, 0.036), (0.052, 0.036), (0.058, 0.030), (0.058, -0.004)], 8)
            f.surround("lamp", (cx, cy, 0), w - 0.02, h - 0.02, 0.10, [(0, 0.006), (0.006, 0.006)], 8)
            for sx in (-1, 0, 1):
                f.box("wall", (cx + sx * w * 0.315, cy, 0.006), (w * 0.305, h - 0.10, 0.012), 0.008)
        for x, y in [(u, v) for v in (4.25, 4.85) for u in (-1.8, -0.6, 0.6, 1.8)] + [(u, 6.02) for u in (-1.2, 1.2)]:
            f.lathe("steel", (x, y, 0.010), (x, y, 0.018), [(0.050, 0), (0.050, 0.6), (0.040, 1)], 32)
            f.lathe("lamp", (x, y, 0.012), (x, y, 0.0165), [(0.036, 0), (0.036, 1)], 24)
        for s in (-1, 1):
            f.tube("steel", f.curve([(s * 1.95, 5.35, 0), (s * 1.95, 5.35, 0.07), (s * 1.85, 5.35, 0.09), (0, 5.35, 0.09)] if s < 0 else [(0, 5.35, 0.09), (1.85, 5.35, 0.09), (1.95, 5.35, 0.07), (1.95, 5.35, 0)], 8), 0.015, 14)
        f.lathe("white", (0, 4.55, 0.012), (0, 4.55, 0.05), [(0.05, 0), (0.05, 0.3), (0.042, 0.8), (0.002, 1)], 32)
    with f.wall((6.72, 0, HIGH - 0.10), (0, -1, 0), (-0.42, 0, 1)):
        f.box("lacquer", (0, 0, -0.02), (1.72, 0.17, 0.05), 0.016, 4)
        for x in (-0.60, 0, 0.60):
            f.surround("steel", (x, 0, 0.004), 0.45, 0.135, 0.008, [(0, 0), (0, 0.004), (0.004, 0.005), (0.006, 0)], 4)
            f.quad("readout", (x, 0, 0.0062), 0.446, 0.131)


def buttons(x, y, cols, rows, lit=0.3):
    for r in range(rows):
        for c in range(cols):
            u, v = x + (c - (cols - 1) / 2) * 0.034, y + (r - (rows - 1) / 2) * 0.036
            f.surround("steel", (u, v, 0.004), 0.025, 0.025, 0.004, [(0, 0), (0, 0.004), (0.0015, 0.005), (0.002, 0)], 4)
            f.box("plastic", (u, v, 0.0065), (0.024, 0.024, 0.007), 0.003)
            f.box(pick(["litGreen", "litAmber", "litGreen"]) if R.random() < lit else "white", (u, v + 0.006, 0.0102), (0.010, 0.0022, 0.0006), 0.0002, 1)


def ball(x, y):
    f.torus("steel", (x, y, 0.006), (0, 0, 1), 0.031, 0.003, 40, 8)
    f.lathe("glass", (x, y, 0), (x, y, 0.030), [(0.027, 0), (0.0285, 0.35), (0.024, 0.68), (0.014, 0.92), (0.001, 1)], 30)


def bay(origin, turn, screen, kind):
    with f.turned(origin, "Z", turn):
        with f.wall((0, 0, 0), (1, 0, 0), (0, 0, 1)):
            f.prism("hide", BODY[1:12], -WIDE / 2 + 0.0004, WIDE / 2 - 0.0004, 0.006, 3)
        f.box("walnut", (0.63, 0, 0.32), (0.74, WIDE - 0.004, 0.60), 0.006)
        f.box("steel", (0.262, 0, 0.60), (0.012, WIDE - 0.06, 0.010), 0.003)
        for s in (-1, 1):
            with f.wall((0.259, s * WIDE / 4, 0.31), (0, 1, 0), (0, 0, 1)):
                f.box("walnut", (0, 0, 0.004), (WIDE / 2 - 0.016, 0.50, 0.014), 0.006)
                f.box("steel", (-s * 0.17, 0.12, 0.020), (0.010, 0.13, 0.014), 0.004)
        with on(SCREEN, 0):
            f.box("lacquer", (0, 0.226, 0.002), (WIDE - 0.02, 0.440, 0.010), 0.008, 4)
            with f.turned((0, 0, 0.0062)):
                f.surround("steel", (0, 0.226, 0), 0.602, 0.4125, 0.006, [(0, 0), (0.0002, 0.0024), (0.003, 0.0028), (0.0045, 0)], 5)
                f.quad(screen, (0, 0.226, 0.0012), 0.60, 0.410)
                for s in (-1, 1):
                    for k in range(5):
                        f.lathe("steel", (s * 0.378, 0.10 + 0.060 * k, 0), (s * 0.378, 0.10 + 0.060 * k, 0.006), [(0.011, 0), (0.011, 0.6), (0.008, 1), (0.002, 0.9)], 22)
        with on(PANEL, 0):
            f.box("lacquer", (0, 0.160, 0.001), (WIDE - 0.05, 0.285, 0.008), 0.006, 4)
            if kind == "helm":
                helm()
            elif kind == "chart":
                ball(0.22, 0.13)
                keyboard(-0.13, 0.13, 15, 5)
                buttons(0.33, 0.15, 3, 5)
            elif kind == "radar":
                ball(-0.24, 0.13)
                buttons(-0.05, 0.15, 6, 5)
                radio(0.24, 0.16)
            else:
                buttons(-0.26, 0.16, 7, 5, 0.4)
                buttons(0.03, 0.16, 7, 5)
                for x in (0.25, 0.35):
                    f.lathe("steel", (x, 0.16, 0), (x, 0.16, 0.030), [(0.030, 0), (0.030, 0.2), (0.025, 0.3), (0.024, 0.9), (0.020, 1), (0.002, 0.95)], 36)
                    label(x, 0.225, 0.0055, 0.010, 14)
                label(-0.26, 0.268, 0.0055, 0.011, 6)
                label(0.03, 0.268, 0.0055, 0.011, 3)


def helm():
    up = lambda: (f.at.to_3x3() @ V((0, 0, 1))).normalized()
    f.lathe("steel", (0.300, 0.150, 0.002), (0.300, 0.150, 0.026), [(0.070, 0), (0.070, 0.4), (0.062, 0.8), (0.040, 1), (0.002, 1)], 44)
    f.box("lacquer", (0.300, 0.150, 0.026), (0.062, 0.10, 0.030), 0.012, 4)
    across = (f.at.to_3x3() @ V((1, 0, 0))).normalized()
    MOVING["levers"] = (f.at @ V((0.300, 0.150, 0.030)), across)
    for s in (-1, 1):
        x = 0.300 + s * 0.022
        f.rod("levers", (x, 0.150, 0.030), (x, 0.150, 0.125), 0.0065, 16, r1=0.005)
        f.lathe("levers", (x - s * 0.004, 0.150, 0.135), (x + s * 0.034, 0.150, 0.135), [(0.009, 0), (0.015, 0.2), (0.016, 0.6), (0.011, 0.95), (0.002, 1)], 26)
    buttons(-0.31, 0.215, 4, 3, 0.5)
    label(-0.31, 0.283, 0.0055, 0.011, 21)
    f.lathe("steel", (-0.31, 0.085, 0.002), (-0.31, 0.085, 0.012), [(0.044, 0), (0.044, 0.5), (0.034, 1), (0.024, 0.7)], 36)
    f.lathe("rubber", (-0.31, 0.085, 0.006), (-0.31, 0.085, 0.040), [(0.026, 0), (0.022, 0.4), (0.024, 0.55), (0.010, 1)], 28)
    f.lathe("steel", (-0.31, 0.085, 0.036), (-0.31, 0.085, 0.092), [(0.005, 0), (0.005, 0.45), (0.014, 0.6), (0.016, 0.85), (0.002, 1)], 24)
    label(-0.31, 0.030, 0.0055, 0.010, 9)


def wheel(x, y, z):
    axis = V((-0.86, 0, 0.51)).normalized()
    hub = V((x, y, z))
    f.lathe("steel", hub - axis * 0.17, hub - axis * 0.01, [(0.048, 0), (0.048, 0.08), (0.028, 0.2), (0.024, 0.9), (0.030, 1)], 36)
    side = V((0, 1, 0))
    up = axis.cross(side).normalized()
    f.torus("wheel", hub + axis * 0.012, axis, 0.185, 0.0155, 72, 18)
    f.lathe("wheel", hub - axis * 0.012, hub + axis * 0.022, [(0.040, 0), (0.044, 0.3), (0.040, 0.8), (0.026, 1), (0.002, 1)], 40)
    for a in (90, 210, 330):
        t = math.radians(a)
        d = side * math.cos(t) + up * math.sin(t)
        f.tube("wheel", [hub + d * 0.03 + axis * 0.004, hub + d * 0.10 + axis * 0.002, hub + d * 0.182 + axis * 0.012], 0.0085, 12)
    MOVING["wheel"] = (hub, axis)


def radio(x, y):
    f.box("plastic", (x, y, 0.008), (0.24, 0.10, 0.018), 0.006)
    with f.turned((x, y - 0.002, 0.016), "Z", 0):
        handset("plastic", 0.92)
    f.coil("plastic", [(x - 0.085, y - 0.02, 0.03), (x - 0.10, y - 0.09, 0.012), (x - 0.02, y - 0.115, 0.012), (x + 0.03, y - 0.06, 0.010)], turns=30, radius=0.006, r=0.0018)


def console():
    x = 6.42
    places = [(k + 1, V((x, (1 - k) * WIDE, 0)), 0) for k in range(3)]
    reach, t = 1.5 * WIDE, math.radians(32)
    for n, s in ((0, 1), (4, -1)):
        places.append((n, V((x - math.sin(t) * WIDE / 2, s * (reach + math.cos(t) * WIDE / 2), 0)), s * 32))
        ends = [[V((x + px, s * reach, pz)) for px, pz in BODY], [V((x + px * math.cos(t), s * (reach + px * math.sin(t)), pz)) for px, pz in BODY]]
        m = len(BODY)
        f.add("hide", ends[0] + ends[1], [[k, (k + 1) % m, m + (k + 1) % m, m + k][::-s] for k in range(m)])
    for n, origin, turn in places:
        bay(origin, turn, SCREENS[n], ("systems", "chart", "helm", "radar", "systems")[n])
        if n in (0, 4):
            s = 1 if n == 0 else -1
            with f.turned(origin, "Z", turn), f.wall((0, 0, 0), (1, 0, 0), (0, 0, 1)):
                f.prism("walnut", [(px + (0.016 if px > 0.3 else -0.016), pz + (0.018 if pz > 0.7 else 0)) for px, pz in BODY], -s * WIDE / 2 - 0.016, -s * WIDE / 2 + 0.016, 0.008, 3)
    wheel(x - 0.085, 0, 0.93)
    dash = [s for s in np.linspace(SEAMS[0], SEAMS[-1], 160) if inward(s, 0.99).x > 6.95]
    edge = [V(inward(s, 0.99, 0.0).xy) for s in dash]
    flat("hide", edge, 0.985)
    front = [inward(dash[-1], 0.985), inward(dash[0], 0.985)]
    sheet("walnut", [[V((p.x, p.y, z)) for p in front] for z in (0.02, 0.985)], (9, 0, 0.5))
    f.tube("steel", [V((p.x - 0.004, p.y, 0.985)) for p in front], 0.010, 10)
    for k in range(5):
        y = -1.2 + 0.6 * k
        f.box("lacquer", (7.92, y, 0.988), (0.05, 0.42, 0.006), 0.002)
        for r in range(12):
            f.box("hole", (7.92, y - 0.18 + 0.033 * r, 0.9915), (0.036, 0.018, 0.001), 0.0004, 1)
    f.lathe("steel", (7.70, 0, 0.985), (7.70, 0, 1.075), [(0.085, 0), (0.085, 0.25), (0.070, 0.35), (0.068, 0.6), (0.030, 0.95), (0.002, 1)], 44)
    f.lathe("glass", (7.70, 0, 1.040), (7.70, 0, 1.095), [(0.066, 0), (0.060, 0.5), (0.034, 0.9), (0.001, 1)], 40)


def seats():
    for y in (-0.98, 0.98):
        chair(5.60, y)
    x, y = 4.15, -2.05
    f.box("walnut", (x, y, 0.19), (0.84, 1.42, 0.34), 0.010)
    f.box("hide", (x, y, 0.045), (0.80, 1.38, 0.05), 0.004)
    for k in (-1, 1):
        f.box("leather", (x + 0.04, y + k * 0.345, 0.44), (0.72, 0.68, 0.16), 0.045, 4)
        with f.turned((x - 0.31, y + k * 0.345, 0.48), "Y", -9):
            f.box("leather", (0, 0, 0.26), (0.16, 0.68, 0.50), 0.050, 4)
    for k in (-1, 1):
        f.box("leather", (x + 0.02, y + k * 0.75, 0.42), (0.78, 0.11, 0.42), 0.045, 4)
    with f.turned((x - 0.10, y + 0.42, 0.55), "Z", 18), f.turned((0, 0, 0), "Y", -24):
        f.box("hide", (0, 0, 0.19), (0.12, 0.40, 0.36), 0.05, 4)
    tx, ty = 5.02, -2.18
    f.lathe("steel", (tx, ty, 0.02), (tx, ty, 0.66), [(0.21, 0), (0.20, 0.02), (0.045, 0.06), (0.04, 0.92), (0.12, 1)], 40)
    f.prism("walnut", [tuple(p + V((tx, ty))) for p in rounded([(0.27, 0.42, 0.12), (-0.27, 0.42, 0.12), (-0.27, -0.42, 0.12), (0.27, -0.42, 0.12)], 8)], 0.66, 0.70, 0.010, 3)
    mug((tx - 0.10, ty + 0.22, 0.70))
    with f.turned((tx + 0.02, ty - 0.12, 0.70), "Z", 12):
        f.box("hide", (0, 0, 0.010), (0.21, 0.15, 0.020), 0.004)


def chart_desk():
    x, y, top = 4.22, 2.12, 0.92
    f.box("walnut", (x, y, 0.45), (1.10, 1.22, 0.84), 0.008)
    f.box("walnut", (x, y, top - 0.02), (1.18, 1.30, 0.04), 0.012, 4)
    with f.wall((x + 0.551, y, 0), (0, 1, 0), (0, 0, 1)):
        for k in range(5):
            f.box("walnut", (0, 0.165 + 0.146 * k, 0.006), (1.18, 0.136, 0.016), 0.005)
            for s in (-0.32, 0.32):
                f.box("steel", (s, 0.205 + 0.146 * k, 0.020), (0.14, 0.010, 0.014), 0.004)
    with f.wall((x + 0.02, y - 0.02, top + 0.0012), (0, -1, 0), (1, 0, 0)):
        picture("chart", 0, 0, 0, 1.10)
        with f.turned((0.12, 0.04, 0.004), "Z", 28):
            for v in (-0.026, 0.026):
                f.box("glass", (0, v, 0), (0.36, 0.032, 0.005), 0.001)
            for u in (-0.10, 0.10):
                f.box("brass", (u, 0, 0.003), (0.012, 0.072, 0.003), 0.001)
        for s in (-1, 1):
            f.lathe("brass", (-0.32, 0.14, 0.006), (-0.32 + s * 0.026, 0.00, 0.004), [(0.005, 0), (0.0042, 0.5), (0.0008, 1)], 10)
        f.rod("brass", (-0.32, 0.14, 0), (-0.32, 0.14, 0.014), 0.008, 14)
        with f.turned((0.30, -0.18, 0.005), "Z", 50):
            f.rod("yellow", (-0.085, 0, 0), (0.075, 0, 0), 0.0036, 6, 0.0003)
    binoculars((x + 0.38, y - 0.48, top), 70)
    f.lathe("brass", (x - 0.45, y + 0.50, top), (x - 0.45, y + 0.50, top + 0.03), [(0.06, 0), (0.06, 0.6), (0.02, 1)], 28)
    f.cable("brass", [(x - 0.45, y + 0.50, top + 0.02), (x - 0.45, y + 0.50, top + 0.26), (x - 0.38, y + 0.42, top + 0.42), (x - 0.26, y + 0.28, top + 0.42)], 0.007, 10, 10)
    f.lathe("brass", (x - 0.28, y + 0.30, top + 0.43), (x - 0.22, y + 0.23, top + 0.35), [(0.016, 0), (0.028, 0.25), (0.055, 1), (0.051, 0.98), (0.02, 0.4)], 28)


def bulkhead():
    with f.wall((AFT + LINING, 0, 0), (0, 1, 0), (0, 0, 1)):
        for u, w in ((-2.05, 1.42), (2.05, 1.42)):
            f.box("walnut", (u, 1.54, 0.010), (w, 1.12, 0.024), 0.006)
        f.surround("walnut", (0, 1.06, 0), 0.92, 2.06, 0.02, [(0, 0), (0, 0.040), (0.006, 0.046), (0.070, 0.046), (0.076, 0.040), (0.076, 0)], 4)
        f.box("walnut", (0, 1.06, 0.012), (0.90, 2.04, 0.026), 0.004)
        f.box("steel", (0.36, 1.05, 0.050), (0.022, 0.42, 0.018), 0.007)
        for v in (0.88, 1.22):
            f.rod("steel", (0.36, v, 0.02), (0.36, v, 0.05), 0.007, 12)
        for u, name in ((-1.10, "clock"), (-0.78, "barometer")):
            dial(name, u, 1.72, 0.004, 0.105, "brass")
        clipboard("watchbill", 0.92, 1.42, 0.004, 0.20)
        for k in range(3):
            v = 1.24 + 0.30 * k
            f.box("walnut", (2.05, v, 0.12), (1.36, 0.022, 0.22), 0.004)
            f.rod("steel", (1.40, v + 0.07, 0.215), (2.70, v + 0.07, 0.215), 0.005, 12)
            u = 1.42
            while u < 2.62 and k < 2:
                w, h = between(0.022, 0.052), between(0.19, 0.255)
                f.box(pick(["hide", "accent", "red", "bone", "green", "leather", "accent"]), (u + w / 2, v + 0.011 + h / 2, 0.11), (w - 0.002, h, between(0.13, 0.17)), 0.004)
                u += w
        telephone(1.20, 1.42, "plastic", 0.4)
        extinguisher(-1.12, 0.48)


COLOURS["accent"] = ((0.035, 0.07, 0.14), 0.7)
bake("wheelhouse", (shell, overhead, console, seats, chart_desk, bulkhead), sys.argv[-1], MOVING, [
    (EYE, (1, 0, -0.16), 18), ((5.0, 0, 1.75), (1, 0, -0.42), 24), ((7.0, 1.6, 1.7), (-1, -0.75, -0.18), 17), ((5.75, 0.0, 1.45), (1, 0, -0.95), 24), ((6.2, -1.4, 1.75), (-1, 1.15, -0.3), 18), ((6.3, -0.9, 1.5), (0.7, 1.4, -0.4), 20),
])
print("SEAMS", [tuple(round(v, 3) for v in SHELL(s, 1.55)) for s in SEAMS])
print("HUBS", {k: (tuple(a), tuple(b)) for k, (a, b) in MOVING.items()})
