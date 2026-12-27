"""Builds the oil rig's control room, bakes its light and writes viewer/control-room/. x runs aft to forward with the windows at 0, y to port, z up from the floor.
Run: blender -b --factory-startup --python control_room.py -- [look|draft|final], then npm --prefix pack run control-room"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from control_room_plan import GAS, TANKS
from room_bake import bake
from room_kit import *

BACK, HALF, HIGH, LOW, TOP, LINING = -7.3, 9.0, 3.05, 1.0, 2.5, 0.13
EYE = V((-2.92, 0, 1.60))
SIDE = [BACK + 0.65 + 1.45 * k for k in range(5)]
WALLS = {
    "front": ((-LINING, HALF, 0), (0, -1, 0), (0, 0, 1), 2 * HALF, [(HALF - 8.4 + 1.4 * k, 1.2) for k in range(13)]),
    "port": ((BACK, HALF - LINING, 0), (1, 0, 0), (0, 0, 1), -BACK, [(x - BACK, 1.2) for x in SIDE]),
    "starboard": ((0, LINING - HALF, 0), (-1, 0, 0), (0, 0, 1), -BACK, [(-x, 1.2) for x in SIDE[::-1]]),
    "back": ((BACK + 0.06, -HALF, 0), (0, 1, 0), (0, 0, 1), 2 * HALF, []),
}
furnish("control_room_decals.json", back=BACK, half=HALF, high=HIGH, low=LOW, top=TOP, lining=LINING, walls=WALLS)
COLOURS |= {
    "wall": ((0.72, 0.73, 0.70), 0.45), "ceiling": ((0.76, 0.77, 0.75), 0.6), "grey": ((0.46, 0.48, 0.49), 0.42), "leather": ((0.022, 0.022, 0.024), 0.5), "floor": ((0.07, 0.10, 0.14), 0.4),
    "stick": ((0.028, 0.029, 0.031), 0.5), "knob": ((0.028, 0.029, 0.031), 0.5), "timber": ((0.36, 0.22, 0.11), 0.4),
    **{name: ((0.01, 0.01, 0.01), 0.15) for name in ("screenPosition", "screenThrusters", "screenMotion", "screenPower", "screenBallast")},
}
WIDE, MOVING = 0.80, {}
BODY = [(0.62, 0.03), (0.62, 1.29), (0.575, 1.345), (0.535, 1.345), (0.395, 0.885), (0.375, 0.870), (0.012, 0.802), (-0.008, 0.785), (-0.008, 0.745), (0.030, 0.722), (0.24, 0.66), (0.24, 0.03)]
PANEL, SCREEN = (V((0.005, 0, 0.800)), V((0.37, 0, 0.069)).normalized(), 0.376), (V((0.397, 0, 0.888)), V((0.14, 0, 0.460)).normalized(), 0.48)


def dish(x, y, r=0.056, knob="plastic", tall=0.030):
    f.lathe("white", (x, y, 0.004), (x, y, 0.017), [(r * 1.08, 0), (r * 1.08, 0.3), (r, 0.85), (r * 0.8, 1), (0.002, 0.8)], 48)
    f.lathe(knob, (x, y, 0.012), (x, y, 0.014 + tall), [(r * 0.62, 0), (r * 0.64, 0.12), (r * 0.60, 0.85), (r * 0.52, 1), (0.002, 0.93)], 40)
    for k in range(24):
        t = k * math.tau / 24
        f.rod(knob, (x + r * 0.615 * math.cos(t), y + r * 0.615 * math.sin(t), 0.016), (x + r * 0.60 * math.cos(t), y + r * 0.60 * math.sin(t), 0.010 + tall), 0.0022, 6, 0)


def joystick(x, y, mat="plastic"):
    r = 0.062
    f.lathe("white", (x, y, 0.004), (x, y, 0.020), [(r * 1.08, 0), (r * 1.08, 0.3), (r, 0.85), (r * 0.72, 1), (r * 0.66, 0.6), (0.002, 0.5)], 48)
    f.lathe("rubber", (x, y, 0.010), (x, y, 0.052), [(0.040, 0), (0.041, 0.14), (0.034, 0.22), (0.036, 0.36), (0.027, 0.46), (0.029, 0.60), (0.019, 0.72), (0.020, 0.86), (0.010, 1)], 32)
    f.rod(mat, (x, y, 0.035), (x, y, 0.105), 0.0065, 16)
    f.lathe(mat, (x, y, 0.088), (x, y, 0.182), [(0.008, 0), (0.0165, 0.10), (0.0175, 0.24), (0.0140, 0.46), (0.0165, 0.68), (0.0205, 0.86), (0.0165, 0.97), (0.002, 1)], 30)
    f.box(mat, (x, y - 0.0165, 0.158), (0.014, 0.010, 0.022), 0.004)


def field(x, y, cols, rows, pitch=(0.0265, 0.030), lit=0.22):
    """a block of push buttons, each with its own status lamp"""
    w, h = cols * pitch[0] + 0.010, rows * pitch[1] + 0.010
    f.box("hole", (x, y, 0.0065), (w, h, 0.003), 0.001, 1)
    for r in range(rows):
        for c in range(cols):
            u, v = x + (c - (cols - 1) / 2) * pitch[0], y + (r - (rows - 1) / 2) * pitch[1]
            f.box("plastic", (u, v - 0.003, 0.0105), (pitch[0] - 0.005, pitch[1] - 0.011, 0.008), 0.0026)
            f.box(pick(["litGreen", "litGreen", "litAmber"]) if R.random() < lit else "dark", (u, v + pitch[1] * 0.36, 0.0092), (0.0075, 0.0032, 0.002), 0.0008, 1)


def bay(origin, turn, screen, kind):
    with f.turned(origin, "Z", turn):
        with f.wall((0, 0, 0), (1, 0, 0), (0, 0, 1)):
            f.prism("grey", BODY, -WIDE / 2 + 0.0004, WIDE / 2 - 0.0004, 0.004, 3)
        f.box("dark", (0.43, 0, 0.045), (0.40, WIDE - 0.02, 0.06), 0.004)
        with on(SCREEN, 0):
            f.box("dark", (0, 0.232, 0.002), (WIDE - 0.05, 0.435, 0.010), 0.006)
            with f.turned((0, 0, 0.006)):
                monitor(screen, 0.56, 0.383, 0.238, 0.010)
                for s in (-1, 1):
                    for k in range(3):
                        key(s * 0.352, 0.16 + 0.045 * k, 0.020, 0.018, "plastic", 0.002)
                f.lathe("litGreen", (0.352, 0.40, 0), (0.352, 0.40, 0.006), [(0.004, 0), (0.003, 1)], 12)
        with on(PANEL, 0):
            f.box("dark", (0, 0.188, 0.002), (WIDE - 0.05, 0.345, 0.010), 0.006)
            for s in (-1, 1):
                for v in (0.034, 0.342):
                    f.screw("steel", s * 0.363, v, 0.0072, 0.0045)
            if kind == "position":
                field(-0.285, 0.275, 5, 3)
                field(-0.125, 0.275, 5, 3)
                field(0.045, 0.275, 6, 3)
                field(0.235, 0.275, 6, 3, lit=0.4)
                dish(-0.275, 0.115)
                f.torus("steel", (-0.115, 0.115, 0.0075), (0, 0, 1), 0.031, 0.003, 36, 8)
                f.lathe("glass", (-0.115, 0.115, 0), (-0.115, 0.115, 0.032), [(0.027, 0), (0.0285, 0.35), (0.024, 0.68), (0.014, 0.92), (0.001, 1)], 30)
                for s in (-1, 1):
                    key(-0.115 + s * 0.019, 0.060, 0.034, 0.018, "plastic", 0.006)
                live = screen == "screenPosition"
                dish(0.050, 0.115, knob="knob" if live else "plastic")
                joystick(0.245, 0.115, "stick" if live else "plastic")
                if live:
                    up = (f.at.to_3x3() @ V((0, 0, 1))).normalized()
                    MOVING.update(knob=(f.at @ V((0.050, 0.115, 0.02)), up), stick=(f.at @ V((0.245, 0.115, 0.03)), up))
                for x, n in ((-0.285, 23), (-0.125, 21), (0.045, 30), (0.235, 22)):
                    label(x, 0.334, 0.0078, 0.009, n)
            elif kind == "keys":
                keyboard(-0.105, 0.115, 17, 5)
                trackball(0.215, 0.115)
                field(-0.20, 0.275, 8, 3)
                field(0.075, 0.275, 6, 3, lit=0.35)
                field(0.275, 0.275, 4, 3, lit=0.5)
            else:
                field(-0.24, 0.275, 8, 3, lit=0.35)
                field(0.24, 0.275, 8, 3, lit=0.35)
                for k in range(8):
                    x = -0.315 + 0.09 * k
                    f.box("plastic", (x, 0.128, 0.010), (0.060, 0.155, 0.010), 0.004)
                    f.box("hole", (x, 0.128, 0.0152), (0.008, 0.125, 0.001), 0.0004, 1)
                    v = 0.128 + between(-0.03, 0.03)
                    f.box("steel", (x, v, 0.024), (0.006, 0.012, 0.018), 0.002, 1)
                    f.box("plastic", (x, v, 0.038), (0.036, 0.020, 0.018), 0.007)
                    for t in range(6):
                        f.box("white", (x + 0.019, 0.070 + 0.0235 * t, 0.0152), (0.010, 0.0014, 0.0008), 0.0002, 1)
        with f.wall((0.625, 0, 0), (0, 1, 0), (0, 0, 1)):
            f.box("grey", (0, 0.66, 0.003), (WIDE - 0.10, 1.10, 0.008), 0.004)
            for k in range(9):
                f.box("dark", (0, 0.24 + 0.032 * k, 0.008), (0.46, 0.012, 0.003), 0.001, 1)
            for s in (-1, 1):
                for t in (-1, 1):
                    f.rod("steel", (s * 0.31, 0.66 + t * 0.50, 0.006), (s * 0.31, 0.66 + t * 0.50, 0.011), 0.012, 18, 0.001)


def bank(x, y, bays, wing=0):
    """consoles side by side; the outer pair swing in to face the operator"""
    count, places = len(bays), []
    middle = [n for n in range(count) if not (wing and n in (0, count - 1))]
    for k, n in enumerate(middle):
        places.append((n, V((x, y + ((len(middle) - 1) / 2 - k) * WIDE, 0)), 0))
    if wing:
        reach = len(middle) * WIDE / 2
        for n, s in ((0, 1), (count - 1, -1)):
            t = math.radians(wing)
            places.append((n, V((x - math.sin(t) * WIDE / 2, y + s * (reach + math.cos(t) * WIDE / 2), 0)), s * wing))
            ends = [[V((x + px, y + s * reach, pz)) for px, pz in BODY], [V((x + px * math.cos(t), y + s * (reach + px * math.sin(t)), pz)) for px, pz in BODY]]
            m = len(BODY)
            f.add("grey", ends[0] + ends[1], [[k, (k + 1) % m, m + (k + 1) % m, m + k][:: -s] for k in range(m)])
    for n, origin, turn in places:
        bay(origin, turn, *bays[n])
    return places


def cheek(x, y, turn, side):
    with f.turned((x, y, 0), "Z", turn):
        with f.wall((0, 0, 0), (1, 0, 0), (0, 0, 1)):
            f.prism("grey", [(px + (0.014 if px > 0.3 else -0.014), pz + (0.016 if pz > 0.7 else 0)) for px, pz in BODY], -side * WIDE / 2 - 0.014, -side * WIDE / 2 + 0.014, 0.007, 3)


def stations():
    main = bank(-2.34, 0, [("screenThrusters", "levers"), ("screenPosition", "position"), ("screenMotion", "position"), ("screenPower", "keys")], 27)
    for n, o, t in main:
        if n in (0, 3):
            cheek(o.x, o.y, t, 1 if n == 0 else -1)
    for y, bays in ((5.2, [("screenBallast", "levers"), ("screenPower", "keys")]), (-5.0, [("screenRadar", "position"), ("screenMotion", "keys")])):
        for (n, o, t), side in zip(bank(-2.34, y, bays), (1, -1)):
            cheek(o.x, o.y, t, side)
        f.box("rubber", (-2.95, y, 0.034), (1.0, 1.5, 0.018), 0.006)
    for s in (-1, 1):
        f.box("steel", (-3.10, s * 0.17, 0.032), (1.35, 0.045, 0.018), 0.004)
        f.box("dark", (-3.10, s * 0.17, 0.0425), (1.33, 0.014, 0.003), 0.001, 1)
    chair(-3.06, 0)
    chair(-3.15, 5.35, 8)
    chair(-3.25, -4.8, -14)
    top = 1.346
    mug((-1.795, 0.62, top))
    with f.turned((-1.79, -0.36, top + 0.0), "Z", 90):
        f.box("plastic", (0, 0, 0.014), (0.19, 0.075, 0.028), 0.006)
        with f.turned((0, 0, 0.026)):
            handset()


def ledge():
    with f.wall((-LINING, HALF, 0), (0, -1, 0), (0, 0, 1)):
        f.box("grey", (HALF, 0.90, 0.13), (2 * HALF - 0.28, 0.030, 0.26), 0.009, 4)
        f.box("grey", (HALF, 0.862, 0.252), (2 * HALF - 0.28, 0.055, 0.014), 0.004)
        for k in range(12):
            u = 0.95 + 1.4625 * k
            f.box("wall", (u, 0.50, 0.075), (1.30, 0.52, 0.10), 0.014)
            for r in range(16):
                f.box("dark", (u, 0.30 + 0.026 * r, 0.1255), (1.16, 0.008, 0.002), 0.0006, 1)
            f.rod("steel", (u - 0.68, 0.30, 0.07), (u - 0.62, 0.30, 0.07), 0.013, 14)
        for v, r in ((0.17, 0.014), (0.21, 0.014)):
            f.rod("steel", (0.2, v, 0.05), (2 * HALF - 0.2, v, 0.05), r, 14)
    top, x = 0.9155, -LINING - 0.13
    binoculars((x - 0.01, -1.15, top), 100)
    mug((x, 1.9, top))
    for y in (3.3, -3.0, -7.2):
        f.box("plastic", (x, y, top + 0.014), (0.09, 0.21, 0.028), 0.006)
        with f.turned((x, y, top + 0.026), "Z", 90):
            handset()
        f.coil("plastic", [(x, y - 0.10, top + 0.03), (x + 0.02, y - 0.18, top + 0.014), (x - 0.04, y - 0.26, top + 0.015), (x + 0.03, y - 0.22, top + 0.016)], turns=34)
    for k in range(5):
        y = -2.05 - 0.085 * k
        f.box("dark", (x, y, top + 0.022), (0.11, 0.075, 0.044), 0.006)
        if k != 3:
            f.box("plastic", (x, y, top + 0.085), (0.036, 0.054, 0.12), 0.007)
            f.rod("rubber", (x, y + 0.016, top + 0.14), (x, y + 0.016, top + 0.225), 0.0055, 10, r1=0.004)
            f.rod("plastic", (x, y - 0.012, top + 0.14), (x, y - 0.012, top + 0.156), 0.007, 14)
        f.lathe("litGreen" if k != 3 else "dark", (x - 0.056, y, top + 0.02), (x - 0.060, y, top + 0.02), [(0.004, 0), (0.003, 1)], 10)
    with f.turned((x, 0.75, top), "Z", -86):
        clipboard("sheet", 0, 0, 0, 0.17)
    with f.turned((x, 6.6, top), "Z", -95):
        clipboard("checklist", 0, 0, 0, 0.17)


def sides():
    for name in ("port", "starboard"):
        origin, right, up, long, _ = WALLS[name]
        with f.wall(origin, right, up):
            f.box("grey", (long / 2, 0.90, 0.11), (long - 0.3, 0.030, 0.22), 0.009, 4)
            for k in range(5):
                u = 0.75 + 1.45 * k
                f.box("wall", (u, 0.46, 0.09), (1.38, 0.80, 0.16), 0.010)
                f.box("wall", (u, 0.46, 0.176), (1.26, 0.68, 0.014), 0.005)
                f.box("steel", (u + 0.5, 0.62, 0.188), (0.014, 0.11, 0.014), 0.004)
                label(u, 0.72, 0.1838, 0.022)
            with f.turned((2.2, 0.916, 0.11), "X", -90):
                clipboard("permit", 0, 0, 0, 0.16)


def esd(u, v):
    z = junction(u, v, 0.86, 0.34, 0.12, "yellow", rise=False)
    for k, n in enumerate((25, 26, 27)):
        x = u - 0.27 + 0.27 * k
        f.rod("steel", (x, v - 0.02, z), (x, v - 0.02, z + 0.012), 0.044, 36, 0.003)
        f.lathe("red", (x, v - 0.02, z + 0.008), (x, v - 0.02, z + 0.058), [(0.020, 0), (0.020, 0.45), (0.036, 0.52), (0.037, 0.80), (0.026, 0.97), (0.002, 1)], 32)
        f.surround("glass", (x, v - 0.02, z), 0.105, 0.105, 0.012, [(0, 0), (0, 0.050), (0.004, 0.052), (0.006, 0.050), (0.006, 0)], 4)
        label(x, v + 0.10, z + 0.001, 0.050, n)


def lampboard(u, v, w, h, name):
    f.box("grey", (u, v, 0.06), (w + 0.09, h + 0.09, 0.12), 0.012, 4)
    a, b, c, d = DECALS["where"][name]
    f.quad("decal", (u, v, 0.1215), w, h, (a, b, c, d))
    f.surround("grey", (u, v, 0.118), w, h, 0.01, [(0, 0), (0.001, 0.010), (0.012, 0.010), (0.014, 0)], 4)
    for s in (-1, 1):
        for t in (-1, 1):
            f.screw("steel", u + s * (w / 2 + 0.028), v + t * (h / 2 + 0.028), 0.12, 0.007)
    return lambda x, y: (u + (x - 0.5) * w, v + (y - 0.5) * h)


def bead(x, y, z, mat, r=0.010):
    f.rod("steel", (x, y, z), (x, y, z + 0.004), r * 1.35, 20)
    f.lathe(mat, (x, y, z + 0.002), (x, y, z + 0.014), [(r, 0), (r, 0.4), (r * 0.7, 0.85), (0.001, 1)], 18)


def rack(u, n):
    w, h, deep = 0.62, 2.10, 0.42
    f.box("dark", (u, h / 2 + 0.06, deep / 2), (w, h, deep), 0.010)
    f.surround("dark", (u, h / 2 + 0.06, deep), w - 0.10, h - 0.12, 0.01, [(0, 0), (0, 0.022), (0.05, 0.022), (0.05, 0)], 3)
    v = 0.24
    while v < h - 0.16:
        tall = pick([0.044, 0.088, 0.088, 0.132])
        f.box(pick(["plastic", "plastic", "grey"]), (u, v + tall / 2, deep + 0.004), (w - 0.12, tall - 0.004, 0.016), 0.003)
        for k in range(R.randrange(3, 11)):
            f.box(pick(["litGreen", "litGreen", "litGreen", "litAmber"]), (u - 0.21 + 0.022 * k, v + tall * 0.7, deep + 0.0125), (0.006, 0.004, 0.002), 0.0008, 1)
        if tall > 0.05:
            for k in range(14):
                f.box("hole", (u - 0.02 + 0.017 * k, v + tall * 0.42, deep + 0.0122), (0.007, tall * 0.5, 0.001), 0.0004, 1)
        v += tall + 0.004
    f.box("steel", (u + w / 2 - 0.035, 1.12, deep + 0.034), (0.016, 0.15, 0.018), 0.004)
    label(u, h - 0.02, deep + 0.0225, 0.028, 15 + n)


def coffee(u):
    f.box("cream", (u, 0.46, 0.30), (1.5, 0.84, 0.56), 0.008)
    f.box("grey", (u, 0.905, 0.31), (1.56, 0.04, 0.62), 0.010, 4)
    for s in (-1, 0, 1):
        f.box("cream", (u + s * 0.495, 0.47, 0.586), (0.48, 0.78, 0.018), 0.005)
        f.tube("steel", f.curve([(u + s * 0.495 + 0.17, 0.60, 0.594), (u + s * 0.495 + 0.17, 0.61, 0.622), (u + s * 0.495 + 0.17, 0.69, 0.622), (u + s * 0.495 + 0.17, 0.70, 0.594)], 5), 0.006, 10)
    top = 0.926
    f.box("dark", (u - 0.42, top + 0.20, 0.30), (0.30, 0.40, 0.36), 0.018, 4)
    f.box("hole", (u - 0.42, top + 0.13, 0.475), (0.20, 0.19, 0.03), 0.010)
    f.box("steel", (u - 0.42, top + 0.018, 0.48), (0.22, 0.016, 0.10), 0.004)
    f.rod("steel", (u - 0.42, top + 0.215, 0.50), (u - 0.42, top + 0.18, 0.50), 0.012, 16)
    field_at = [(u - 0.50 + 0.04 * k, top + 0.32) for k in range(5)]
    for k, (x, y) in enumerate(field_at):
        f.rod("litGreen" if k == 0 else "steel", (x, y, 0.478), (x, y, 0.486), 0.011, 20, 0.002)
    label(u - 0.42, top + 0.37, 0.4812, 0.018, 32)
    with f.wall((u + 0.12, top, 0.30), (1, 0, 0), (0, 0, -1)):
        for x, y in ((0, 0), (0.11, 0.03), (0.02, 0.12), (0.30, -0.05)):
            mug((x, y, 0.0))
    f.lathe("white", (u + 0.62, top, 0.2), (u + 0.62, top + 0.26, 0.2), [(0.055, 0), (0.056, 0.05), (0.056, 0.96), (0.050, 1), (0.018, 0.99), (0.018, 0.9)], 30)


def back():
    origin, right, up, long, _ = WALLS["back"]
    with f.wall(origin, right, up):
        coffee(1.35)
        clipboard("frequencies", 2.45, 1.62, 0.004, 0.24)
        clipboard("permit", 2.80, 1.62, 0.004, 0.23)
        f.box("steel", (4.15, 1.60, 0.012), (1.76, 1.13, 0.024), 0.006)
        picture("board", 4.15, 1.60, 0.0245, 1.70)
        f.box("steel", (4.15, 1.03, 0.045), (1.0, 0.012, 0.07), 0.004)
        for k, mat in enumerate(("red", "green", "dark", "litAmber")):
            f.rod(mat, (3.8 + 0.16 * k, 1.045, 0.05), (3.92 + 0.16 * k, 1.045, 0.05), 0.008, 14, 0.002)
        dial("clock", 4.15, 2.46, 0.004, 0.15, "plastic")
        for k in range(3):
            rack(5.62 + 0.64 * k, k % 2)
        door(8.05, 0.10)
        label(8.05, 2.30, 0.002, 0.10, 17)
        telephone(8.78, 1.45)
        extinguisher(8.80, 0.60)
        esd(9.65, 1.55)
        dial("dial1", 9.42, 2.15, 0.004, 0.10, "brass")
        dial("dial0", 9.88, 2.15, 0.004, 0.10, "brass")
        spot = lampboard(11.20, 1.62, 1.30, 1.197, "gas")
        for r, y in enumerate(GAS["y"]):
            for c, x in enumerate(GAS["x"]):
                u, v = spot(x, y)
                lit = "litGreen" if c == 3 and R.random() < 0.8 else "litAmber" if c == 4 and r in (3, 11) else "red" if c < 2 else "dark"
                bead(u, v, 0.1215, lit)
        spot = lampboard(13.75, 1.62, 2.75, 1.269, "mimic")
        for k, (x, y) in enumerate(TANKS):
            u, v = spot(x, y)
            for d, mat in ((-0.045, "litGreen" if k % 5 else "dark"), (0.045, "dark" if k % 5 else "litRed")):
                bead(u + d, v - 0.045, 0.1215, mat, 0.009)
            f.rod("plastic", (u, v + 0.005, 0.1215), (u, v + 0.005, 0.134), 0.017, 22, 0.002)
            f.box("plastic", (u, v + 0.005, 0.140), (0.008, 0.032, 0.016), 0.003)
        for x in (0.40, 0.60):
            u, v = spot(x, 0.5)
            bead(u, v + 0.085, 0.1215, "litGreen", 0.012)
        f.box("grey", (13.75, 0.84, 0.13), (2.84, 0.14, 0.24), 0.012, 4)
        for k in range(18):
            u = 12.48 + 0.149 * k
            with f.wall((u, 0.911, 0.13), (1, 0, 0), (0, 0, -1)):
                f.rod("steel", (0, 0, 0), (0, 0, 0.008), 0.016, 20, 0.002)
                f.rod(pick(["green", "red", "dark", "green"]), (0, 0, 0.006), (0, 0, 0.019), 0.012, 20, 0.003)
        for k in range(3):
            f.box("cream", (15.75 + 0.92 * k, 1.03, 0.22), (0.90, 1.96, 0.44), 0.008)
            for s in (-1, 1):
                f.box("cream", (15.75 + 0.92 * k + s * 0.222, 1.03, 0.446), (0.434, 1.90, 0.016), 0.005)
                f.box("steel", (15.75 + 0.92 * k + s * 0.045, 1.08, 0.465), (0.014, 0.16, 0.022), 0.004)
                for r in range(5):
                    f.box("dark", (15.75 + 0.92 * k + s * 0.222, 1.72 + 0.03 * r, 0.4545), (0.24, 0.008, 0.002), 0.0006, 1)
            label(15.75 + 0.92 * k - 0.222, 1.55, 0.4545, 0.045, (24, 5, 31)[k])
        for k, x in enumerate((15.5, 16.3)):
            f.box(("orange", "yellow")[k], (x, 2.10, 0.22), (0.50, 0.17, 0.32), 0.03, 4)
        f.box("wall", (long / 2, 2.80, 0.05), (long - 0.2, 0.11, 0.10), 0.006)
        for u in np.arange(1.0, long, 1.2):
            f.box("dark", (u, 2.80, 0.1005), (0.002, 0.11, 0.001), 0.0003, 1)
        for u in (5.62, 6.26, 6.90, 11.2, 13.0, 14.5):
            f.box("wall", (u, 2.52, 0.03), (0.07, 0.48, 0.06), 0.005)


def columns():
    for y in (2.9, -2.9):
        f.box("wall", (-4.55, y, HIGH / 2), (0.30, 0.30, HIGH - 0.03), 0.030, 4)
        f.box("dark", (-4.55, y, 0.08), (0.325, 0.325, 0.11), 0.008)
        with f.wall((-4.40, y, 0), (0, 1, 0), (0, 0, 1)):
            telephone(0, 1.45)
            z = junction(0, 1.86, 0.12, 0.17, 0.04, "red", rise=False)
            f.rod("white", (0, 1.86, z), (0, 1.86, z + 0.006), 0.026, 24, 0.001)
            f.rod("red", (0, 1.86, z + 0.005), (0, 1.86, z + 0.012), 0.017, 24, 0.002)


LAMPS = [(j, i) for j in (3, 8) for i in (1, 4, 7, 10, 13)]


def ceiling():
    along, across = -BACK / 12, 2 * HALF / 15
    with f.wall((0, -HALF, HIGH), (0, 1, 0), (1, 0, 0)):
        f.box("dark", (HALF, BACK / 2, -0.012), (2 * HALF, -BACK, 0.01), 0.001, 1)
        vents, speakers, smoke = {(1, 3), (1, 11), (6, 6), (6, 9), (10, 2), (10, 12)}, {(2, 5), (2, 9), (7, 1), (7, 13), (9, 7)}, {(5, 4), (5, 10), (10, 7)}
        for j in range(12):
            for i in range(15):
                u, v = (i + 0.5) * across, -(j + 0.5) * along
                if (j, i) in LAMPS:
                    f.surround("white", (u, v, 0.0), across - 0.09, along - 0.09, 0.004, [(0, 0.008), (0.002, 0.018), (0.036, 0.018), (0.040, 0.0)], 3)
                    f.box("lamp", (u, v, 0.003), (across - 0.085, along - 0.085, 0.012), 0.002, 1)
                    continue
                f.box("ceiling", (u, v, 0.004), (across - 0.024, along - 0.024, 0.016), 0.004)
                if (j, i) in vents:
                    f.surround("white", (u, v, 0.012), 0.46, 0.46, 0.01, [(0, 0), (0, 0.010), (0.01, 0.014), (0.035, 0.014), (0.045, 0.006), (0.045, 0)], 3)
                    for r in range(5):
                        f.surround("white", (u, v, 0.012), 0.40 - 0.08 * r, 0.40 - 0.08 * r, 0.004, [(0, 0.002), (0.018, 0.013), (0.020, 0.012), (0.002, 0)], 3)
                    f.box("hole", (u, v, 0.013), (0.45, 0.45, 0.001), 0.0003, 1)
                elif (j, i) in speakers:
                    f.lathe("white", (u, v, 0.012), (u, v, 0.024), [(0.105, 0), (0.104, 0.5), (0.094, 1), (0.088, 0.5), (0.002, 0.45)], 44)
                    for r in range(1, 8):
                        f.torus("dark", (u, v, 0.0175), (0, 0, 1), 0.0115 * r, 0.0022, 40, 5)
                elif (j, i) in smoke:
                    f.lathe("white", (u, v, 0.012), (u, v, 0.062), [(0.052, 0), (0.052, 0.22), (0.045, 0.30), (0.043, 0.75), (0.030, 0.98), (0.002, 1)], 34)
                    f.lathe("litRed", (u + 0.036, v, 0.045), (u + 0.036, v, 0.056), [(0.004, 0), (0.001, 1)], 8)
                elif (i + 2 * j) % 7 == 3:
                    f.lathe("steel", (u, v, 0.012), (u, v, 0.055), [(0.030, 0), (0.028, 0.08), (0.009, 0.14), (0.008, 0.72), (0.019, 0.78), (0.019, 0.84), (0.002, 0.88)], 20)
        for j in range(13):
            f.box("white", (HALF, -j * along, 0.006), (2 * HALF, 0.022, 0.012), 0.002, 1)
        for i in range(16):
            f.box("white", (i * across, BACK / 2, 0.006), (0.022, -BACK, 0.012), 0.002, 1)


def overhead():
    def screen(name, wide=0.52):
        def body(x, y, z):
            with f.wall((x - 0.04, y, z - 0.13), (0, -1, 0), (-0.34, 0, 1)):
                tall = wide * 700 / 1024
                f.box("dark", (0, 0, -0.022), (wide + 0.06, tall + 0.06, 0.05), 0.012)
                monitor(name, wide, tall, 0, 0.006)
            f.cable("plastic", [(x + 0.05, y - 0.1, z - 0.1), (x + 0.12, y - 0.13, z - 0.02), (x + 0.08, y - 0.12, HIGH - 0.02)], 0.007)
        return body

    def readout(x, y, z):
        with f.wall((x - 0.07, y, z - 0.075), (0, -1, 0), (-0.25, 0, 1)):
            f.box("dark", (0, 0, -0.05), (0.44, 0.160, 0.11), 0.010)
            f.surround("plastic", (0, 0, 0.005), 0.40, 0.12, 0.006, [(0, 0), (0.002, 0.007), (0.012, 0.007), (0.016, 0)], 3)
            f.quad("readout", (0, 0, 0.0062), 0.40, 0.12)

    def alert(x, y, z):
        with f.wall((x - 0.05, y, z - 0.09), (0, -1, 0), (-0.2, 0, 1)):
            f.box("grey", (0, 0, -0.04), (0.40, 0.17, 0.10), 0.010)
            for k, mat in enumerate(("litGreen", "litAmber", "red")):
                u = -0.12 + 0.12 * k
                f.rod("steel", (u, -0.012, 0.008), (u, -0.012, 0.016), 0.044, 32, 0.002)
                f.lathe(mat, (u, -0.012, 0.012), (u, -0.012, 0.042), [(0.038, 0), (0.038, 0.35), (0.028, 0.80), (0.002, 1)], 32)
            label(0, 0.062, 0.0105, 0.020, 30)

    for y, body in ((0.0, readout), (0.78, screen("screenThrusters")), (-0.78, screen("screenPosition")), (1.62, alert), (-1.62, readout), (4.55, screen("screenBallast")), (5.45, screen("screenPower")), (-4.4, screen("screenRadar")), (-5.3, screen("screenMotion")), (-6.05, readout)):
        hung(-0.95, y, 0.06, body)
    for y in (6.9, -7.3):
        with f.wall((-3.6, y, HIGH - 0.01), (0, 1, 0), (1, 0, 0)):
            f.box("white", (0, 0, 0.05), (0.34, 0.14, 0.09), 0.02, 4)
            for s in (-1, 1):
                f.lathe("white", (s * 0.10, 0, 0.09), (s * 0.13, 0, 0.17), [(0.022, 0), (0.044, 0.4), (0.050, 0.9), (0.046, 1), (0.036, 0.7), (0.002, 0.6)], 28)


def radio_desk():
    x0, y0 = -1.98, -6.75
    f.box("grey", (x0, y0, 0.78), (0.72, 1.45, 0.045), 0.012, 4)
    for s in (-1, 1):
        f.box("grey", (x0, y0 + s * 0.68, 0.40), (0.66, 0.035, 0.74), 0.006)
    top = 0.803
    for k in range(3):
        for r in range(2):
            y, z = y0 + 0.44 - 0.44 * k, top + 0.085 + 0.162 * r
            f.box("dark", (x0 + 0.12, y, z), (0.30, 0.40, 0.155), 0.010)
            with f.wall((x0 - 0.031, y, z), (0, -1, 0), (0, 0, 1)):
                f.box("plastic", (0, 0, 0.001), (0.385, 0.140, 0.006), 0.004)
                f.quad("readout", (-0.06, 0.025, 0.0046), 0.17, 0.056)
                f.lathe("plastic", (0.12, 0.018, 0.003), (0.12, 0.018, 0.026), [(0.024, 0), (0.024, 0.3), (0.019, 0.4), (0.018, 1)], 28)
                f.lathe("plastic", (0.165, -0.035, 0.003), (0.165, -0.035, 0.020), [(0.011, 0), (0.010, 1)], 18)
                for c in range(8):
                    key(-0.15 + c * 0.028, -0.040, 0.022, 0.016, "grey", 0.002)
    for y in (y0 + 0.30, y0 - 0.30):
        with f.turned((x0 - 0.20, y, top + 0.002), "Z", 82):
            handset()
        f.coil("plastic", [(x0 - 0.20, y - 0.10, top + 0.02), (x0 - 0.15, y - 0.17, top + 0.014), (x0 - 0.10, y - 0.10, top + 0.014), (x0 - 0.04, y - 0.05, top + 0.05)], turns=34)
    with f.turned((x0 - 0.2, y0, top), "Z", -80):
        clipboard("frequencies", 0, 0, 0, 0.17)


bake("control-room", (lining, ledge, stations, radio_desk, sides, back, columns, chart_table, ceiling, overhead), sys.argv[-1], MOVING, [
    (EYE, (1, 0, -0.22), 22), (EYE, (-1, 0.75, -0.1), 20), (EYE, (0.55, 1, -0.16), 20), (EYE, (0.5, -1, -0.16), 20), (EYE, (-1, -0.8, -0.1), 20), (EYE, (0.8, -0.05, -0.75), 26),
])
print("MOVING", {k: tuple(tuple(round(c, 4) for c in v) for v in p) for k, p in MOVING.items()})
