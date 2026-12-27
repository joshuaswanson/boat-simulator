"""Builds the aircraft carrier's bridge, bakes its light and writes viewer/bridge/. x runs aft to forward with the windows at 0, y to port, z up from the deck.
Run: blender -b --factory-startup --python bridge.py -- [look|draft|final], then npm --prefix pack run bridge"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from room_bake import bake
from room_kit import *

BACK, HALF, HIGH = -7.0, 5.3, 2.62
LOW, TOP, LINING = 1.12, 2.32, 0.13
HELM = 2.1
EYE = V((-2.35, HELM, 1.72))
WALLS = {
    "front": ((-LINING, HALF, 0), (0, -1, 0), (0, 0, 1), 2 * HALF, [(0.5 + 9.6 / 7 * (k + 0.5), 9.6 / 7 - 0.16) for k in range(7)]),
    "port": ((BACK, HALF - LINING, 0), (1, 0, 0), (0, 0, 1), 7, [(7 - (0.4 + 13.2 / 9 * (k + 0.5)), 13.2 / 9 - 0.16) for k in range(4)]),
    "starboard": ((0, LINING - HALF, 0), (-1, 0, 0), (0, 0, 1), 7, [(0.4 + 1.5 * (k + 0.5), 1.34) for k in range(4)]),
    "back": ((BACK + 0.06, -HALF, 0), (0, 1, 0), (0, 0, 1), 2 * HALF, []),
}
furnish("bridge_decals.json", back=BACK, half=HALF, high=HIGH, low=LOW, top=TOP, lining=LINING, walls=WALLS)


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


HUB, AXIS = V((-1.725, HELM, 1.05)), V((-0.62, 0, 0.78)).normalized()
bake("bridge", (lining, shelf, helm_console, radar_console, pelorus, side_walls, back_wall, chart_table, posts, ceiling, overhead), sys.argv[-1], {"wheel": (HUB, AXIS)}, [
    (EYE, (1, 0, -0.2), 22), (EYE, (-1, -0.55, -0.12), 20), (EYE, (0.55, -1, -0.22), 20), (EYE, (0.8, 1, -0.2), 20),
])
