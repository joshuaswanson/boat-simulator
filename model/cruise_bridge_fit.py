"""What the watch lives with behind the consoles of the cruise ship's bridge: coffee, sofa, flags, keys, binders and the planning table."""
import freighter_bridge as standard
from cruise import *
from room_kit import binoculars, mug

AFT = 98.96
z = lambda h: BRIDGE_FLOOR + h
FLAGS = ("red", "gold", "letters", "white", "aqua", "coral", "yellow", "dark")


def carcass(mat, y, wide, low, high, deep, shelves=(), uprights=(), board=0.025):
    """an open-fronted cabinet against the after bulkhead"""
    x = AFT + 0.01
    f.box(mat, (x + 0.01, y, z((low + high) / 2)), (0.02, wide, high - low), 0.003, 1)
    for s in (-1, 1):
        f.box(mat, (x + deep / 2, y + s * (wide - board) / 2, z((low + high) / 2)), (deep, board, high - low), 0.004, 1)
    for h in (low + board / 2, high - board / 2, *shelves):
        f.box(mat, (x + deep / 2, y, z(h)), (deep - 0.004, wide - 2 * board, board), 0.004, 1)
    for u in uprights:
        f.box(mat, (x + deep / 2 - 0.004, y + u, z((low + high) / 2)), (deep - 0.012, board * 0.7, high - low - 2 * board), 0.003, 1)


def flag_locker():
    """the signal flags, rolled in their pigeonholes over a pair of drawers"""
    y, wide, rows, columns = 11.05, 1.70, 5, 8
    carcass("wood", y, wide, 0.74, 1.92, 0.36, [0.74 + 0.025 + (k + 1) * 0.226 for k in range(rows - 1)], [wide * ((k + 1) / columns - 0.5) for k in range(columns - 1)], 0.022)
    f.box("wood", (AFT + 0.21, y, z(0.37)), (0.40, wide, 0.73), 0.008, 1)
    for u in (-0.42, 0.42):
        for h in (0.20, 0.53):
            f.box("wood", (AFT + 0.417, y + u, z(h)), (0.022, 0.80, 0.30), 0.006, 2)
            f.tube("steel", [V((AFT + 0.425, y + u - 0.09, z(h + 0.04))), V((AFT + 0.455, y + u - 0.08, z(h + 0.04))), V((AFT + 0.455, y + u + 0.08, z(h + 0.04))), V((AFT + 0.425, y + u + 0.09, z(h + 0.04)))], 0.007, 6)
    for r in range(rows):
        for c in range(columns):
            if R.random() < 0.08:
                continue
            v, h, k = y + wide * ((c + 0.5) / columns - 0.5), 0.74 + 0.036 + r * 0.226, R.randrange(len(FLAGS))
            for n, (dv, dh, radius) in enumerate(((-0.040, 0.050, 0.044), (0.046, 0.046, 0.040), (0.004, 0.124, 0.042))[:R.choice((1, 2, 3, 3))]):
                front = AFT + 0.31 + 0.03 * R.random()
                f.lathe(FLAGS[(k + 3 * n) % len(FLAGS)], (AFT + 0.05, v + dv, z(h + dh)), (front, v + dv, z(h + dh)), [(radius, 0), (radius, 0.93), (radius * 0.86, 1), (radius * 0.55, 0.985), (radius * 0.5, 0.96), (radius * 0.2, 0.99), (0.002, 0.985)], 12)


def key_cabinet():
    """the master keys on their hooks, each with a coloured tag"""
    y, low, high = -10.62, 1.16, 1.82
    carcass("grey", y, 0.80, low, high, 0.12, board=0.018)
    with f.turned((AFT + 0.13, y - 0.40, 0), "Z", -28):
        f.box("grey", (0.0, -0.39, z((low + high) / 2)), (0.018, 0.78, high - low), 0.005, 2)
        f.lathe("steel", (0.0, -0.72, z(1.48)), (0.025, -0.72, z(1.48)), [(0.014, 0), (0.014, 1)], 12)
    for r in range(5):
        for c in range(9):
            v, h = y - 0.32 + 0.08 * c, high - 0.075 - r * 0.122
            f.rod("steel", (AFT + 0.028, v, z(h)), (AFT + 0.055, v, z(h + 0.006)), 0.003, 5)
            if R.random() < 0.82:
                f.torus("steel", (AFT + 0.046, v, z(h - 0.012)), (1, 0.2, 0), 0.012, 0.0016, 10, 4)
                f.box(FLAGS[R.randrange(len(FLAGS))], (AFT + 0.046, v, z(h - 0.044)), (0.004, 0.024, 0.036), 0.0015, 1)
                f.box("steel", (AFT + 0.041, v + 0.012, z(h - 0.050)), (0.002, 0.009, 0.048), 0.0008, 1)


def binders():
    """manuals and checklists in a low case under the keys"""
    y, wide = -11.05, 1.70
    carcass("wood", y, wide, 0.0, 1.02, 0.36, (0.36, 0.69), (0.0,), 0.026)
    for low, tall in ((0.03, 0.29), (0.374, 0.28), (0.704, 0.27)):
        for side in (-1, 1):
            v, end = y + (-wide / 2 + 0.035 if side < 0 else 0.02), y + (-0.02 if side < 0 else wide / 2 - 0.035)
            run = R.choice(("letters", "red", "dark", "white", "aqua"))
            while v < end - 0.08:
                thick, high = R.choice((0.045, 0.06, 0.075)), tall * R.uniform(0.90, 0.99)
                run = run if R.random() < 0.75 else R.choice(("letters", "red", "dark", "white", "gold"))
                if R.random() < 0.94:
                    f.box(run, (AFT + 0.17, v + thick / 2, z(low + high / 2)), (0.26, thick - 0.003, high), 0.005, 1)
                    f.box("paper_plain", (AFT + 0.301, v + thick / 2, z(low + high * 0.66)), (0.002, thick * 0.66, high * 0.34), 0.0005, 1)
                    f.torus("steel", (AFT + 0.301, v + thick / 2, z(low + high * 0.20)), (1, 0, 0), 0.010, 0.002, 12, 4)
                v += thick
    for k, (c, long) in enumerate((("letters", 0.31), ("red", 0.29), ("white", 0.27))):
        with f.turned((AFT + 0.19, y - 0.45, z(1.02 + 0.02 + 0.036 * k)), "Z", (4, -7, 11)[k]):
            f.box(c, (0, 0, 0), (0.24, long, 0.034), 0.004, 1)


def coffee():
    """a galley counter with an espresso machine, a sink and cupboards above"""
    y, wide, deep, top = 16.0, 2.80, 0.60, 0.92
    f.box("dark", (AFT + deep / 2 - 0.03, y, z(0.05)), (deep - 0.08, wide - 0.04, 0.10), 0.004, 1)
    f.box("desk", (AFT + deep / 2, y, z(0.49)), (deep, wide, 0.78), 0.006, 1)
    f.box("coping", (AFT + deep / 2 + 0.01, y, z(top - 0.018)), (deep + 0.04, wide + 0.03, 0.036), 0.012, 2)
    f.box("coping", (AFT + 0.018, y, z(top + 0.06)), (0.02, wide, 0.12), 0.004, 1)
    for k in range(4):
        v = y + wide * ((k + 0.5) / 4 - 0.5)
        f.box("wood", (AFT + deep + 0.010, v, z(0.49)), (0.020, wide / 4 - 0.012, 0.75), 0.005, 2)
        f.rod("steel", (AFT + deep + 0.045, v - 0.10, z(0.80)), (AFT + deep + 0.045, v + 0.10, z(0.80)), 0.006, 8)
        for d in (-0.09, 0.09):
            f.rod("steel", (AFT + deep + 0.015, v + d, z(0.80)), (AFT + deep + 0.045, v + d, z(0.80)), 0.004, 6)
        f.box("wood", (AFT + 0.17, v, z(1.86)), (0.34, wide / 4 - 0.008, 0.62), 0.006, 2)
        f.rod("steel", (AFT + 0.37, v + 0.10, z(1.60)), (AFT + 0.37, v + 0.10, z(1.74)), 0.006, 8)
        for h in (1.61, 1.73):
            f.rod("steel", (AFT + 0.335, v + 0.10, z(h)), (AFT + 0.37, v + 0.10, z(h)), 0.004, 6)
    m = V((AFT + 0.31, y - 0.75, z(top)))
    f.box("dark", m + V((0, 0, 0.035)), (0.44, 0.52, 0.07), 0.012, 2)
    f.box("wheelsteel", m + V((-0.12, 0, 0.24)), (0.20, 0.50, 0.36), 0.015, 2)
    f.box("wheelsteel", m + V((0.02, 0, 0.385)), (0.40, 0.52, 0.11), 0.018, 2)
    f.box("steel", m + V((0.09, 0, 0.074)), (0.24, 0.46, 0.008), 0.003, 1)
    for d in (-0.12, 0.12):
        f.lathe("steel", m + V((0.10, d, 0.27)), m + V((0.10, d, 0.335)), [(0.030, 0), (0.037, 0.15), (0.037, 1)], 18)
        f.rod("dark", m + V((0.13, d, 0.30)), m + V((0.27, d, 0.285)), 0.012, 10)
        f.lathe("white", m + V((0.10, d, 0.080)), m + V((0.10, d, 0.145)), [(0.022, 0), (0.034, 0.5), (0.037, 1), (0.033, 0.98), (0.026, 0.3), (0.002, 0.28)], 16)
        f.lathe("dark", m + V((0.215, d, 0.385)), m + V((0.235, d, 0.385)), [(0.020, 0), (0.016, 1)], 14)
    f.tube("steel", [m + V((0.17, 0.215, 0.35)), m + V((0.22, 0.225, 0.28)), m + V((0.21, 0.23, 0.16))], 0.006, 8)
    f.box("litGreen", m + V((0.222, 0, 0.39)), (0.004, 0.05, 0.02), 0.001, 1)
    for k in range(6):
        c = m + V((-0.10 + 0.10 * (k % 2), -0.18 + 0.18 * (k // 2), 0.44))
        f.lathe("white", c, c + UP * 0.075, [(0.024, 0), (0.036, 0.4), (0.039, 1), (0.036, 0.98), (0.028, 0.2), (0.002, 0.15)], 14)
    g = V((AFT + 0.30, y - 0.30, z(top)))
    f.box("dark", g + V((0, 0, 0.13)), (0.20, 0.15, 0.26), 0.02, 2)
    f.lathe("tintedglass", g + V((0, 0, 0.26)), g + V((0, 0, 0.42)), [(0.050, 0), (0.075, 0.7), (0.075, 0.95), (0.060, 1)], 18)
    s = V((AFT + 0.32, y + 0.55, z(top)))
    f.surround("steel", s + V((0, 0, 0.003)), 0.40, 0.46, 0.05, [(0.022, -0.003), (0.020, 0.002), (0.0, 0.002)], 5)
    f.box("dark", s + V((0, 0, 0.0015)), (0.39, 0.45, 0.002), 0.0005, 1)
    f.tube("wheelsteel", f.curve([s + V((-0.23, 0, 0)), s + V((-0.23, 0, 0.24)), s + V((-0.17, 0, 0.31)), s + V((-0.08, 0, 0.29)), s + V((-0.06, 0, 0.22))], 6), 0.012, 12)
    f.rod("wheelsteel", s + V((-0.23, 0.03, 0.05)), s + V((-0.21, 0.10, 0.08)), 0.006, 8)
    k = V((AFT + 0.29, y + 1.12, z(top)))
    f.lathe("wheelsteel", k, k + UP * 0.21, [(0.085, 0), (0.090, 0.08), (0.070, 0.85), (0.050, 0.95), (0.012, 1), (0.012, 1.06), (0.001, 1.08)], 24)
    f.tube("dark", f.curve([k + V((0, 0.06, 0.19)), k + V((0, 0.14, 0.17)), k + V((0, 0.14, 0.07)), k + V((0, 0.085, 0.04))], 5), 0.010, 8)
    for d in (0.02, 0.12, 0.22):
        mug(V((AFT + 0.45, y - 0.12 + d, z(top))))
    f.rod("steel", (AFT + 0.55, y - wide / 2 + 0.06, z(top + 0.05)), (AFT + 0.55, y + wide / 2 - 0.06, z(top + 0.05)), 0.007, 8)
    for v in np.linspace(-wide / 2 + 0.08, wide / 2 - 0.08, 6):
        f.rod("steel", (AFT + 0.55, y + v, z(top)), (AFT + 0.55, y + v, z(top + 0.05)), 0.006, 6)


def cushion(mat, c, size, r):
    f.box(mat, c, size, r, 4)


def sofa():
    """a leather settee with a low table and a plant wedged in the corner"""
    y, wide = -16.0, 2.50
    x = AFT + 0.06
    f.box("dark", (x + 0.44, y, z(0.07)), (0.76, wide - 0.12, 0.06), 0.01, 1)
    cushion("leather", V((x + 0.45, y, z(0.20))), (0.88, wide, 0.22), 0.04)
    for k in range(3):
        v = y + (wide - 0.40) * ((k + 0.5) / 3 - 0.5)
        cushion("leather", V((x + 0.54, v, z(0.385))), (0.72, (wide - 0.42) / 3, 0.17), 0.055)
        with f.turned((x + 0.20, v, z(0.44)), "Y", -11):
            cushion("leather", V((0, 0, 0.21)), (0.20, (wide - 0.42) / 3 - 0.01, 0.46), 0.075)
    cushion("leather", V((x + 0.08, y, z(0.45))), (0.14, wide, 0.66), 0.05)
    for s in (-1, 1):
        cushion("leather", V((x + 0.45, y + s * (wide / 2 - 0.10), z(0.36))), (0.88, 0.20, 0.52), 0.07)
    for v, mat, tilt in ((-0.82, "aqua", 14), (0.80, "gold", -12)):
        with f.turned((x + 0.38, y + v, z(0.66)), "X", tilt), f.turned((0, 0, 0), "Y", -20):
            cushion(mat, V((0, 0, 0)), (0.13, 0.40, 0.40), 0.06)
    t = V((x + 1.52, y, 0))
    f.box("wood", (t.x, t.y, z(0.40)), (0.60, 1.20, 0.04), 0.015, 2)
    f.surround("wood", (t.x, t.y, z(0.42)), 0.56, 1.16, 0.03, [(0.018, 0), (0.018, 0.018), (0.0, 0.018), (0.0, 0)], 4)
    for a in (-1, 1):
        for b in (-1, 1):
            f.rod("steel", (t.x + a * 0.24, t.y + b * 0.52, z(0.0)), (t.x + a * 0.24, t.y + b * 0.52, z(0.385)), 0.016, 12)
    for k, (c, turn) in enumerate((("coral", 8), ("letters", -14), ("paper_plain", 5))):
        with f.turned((t.x - 0.03, t.y - 0.28, z(0.424 + 0.007 * k)), "Z", turn):
            f.box(c, (0, 0, 0), (0.28, 0.21, 0.006), 0.001, 1)
    mug(V((t.x + 0.10, t.y + 0.30, z(0.421))))
    p = V((AFT + 0.36, y - wide / 2 - 0.42, z(0)))
    f.lathe("coping", p, p + UP * 0.46, [(0.17, 0), (0.23, 0.94), (0.24, 1), (0.205, 1), (0.195, 0.9)], 28)
    f.lathe("soot", p + UP * 0.40, p + UP * 0.415, [(0.20, 0), (0.001, 1)], 20)
    for k in range(17):
        a, lean, long = k * 2.399, 0.10 + 0.50 * (k / 17), 0.95 - 0.30 * (k / 17)
        out, across = V((math.cos(a), math.sin(a), 0)), V((-math.sin(a), math.cos(a), 0))
        rows = []
        for t_ in np.linspace(0, 1, 7):
            c = p + UP * (0.40 + long * t_ * (1 - 0.25 * lean * t_)) + out * (0.05 + lean * 0.62 * t_ ** 1.8 * long)
            w = 0.042 * math.sin(math.pi * (0.12 + 0.88 * t_) ** 0.8) + 0.002
            rows.append([c - across * w, c + out * w * 0.35, c + across * w])
        sheet("plant", rows, p + UP * 0.6)
        sheet("plant", rows, p + UP * 0.6, flip=True)


def planning_table():
    """an island for passage planning over chart drawers, with a lamp on a long neck"""
    c, wide = V((102.0, 4.7, 0)), 2.3
    f.box("desk", (c.x, c.y, z(0.44)), (1.1, wide, 0.88), 0.02, 1)
    f.box("wood", (c.x, c.y, z(0.91)), (1.24, wide + 0.2, 0.06), 0.02, 2)
    for table in (4.7, -4.7):
        for side in (-1, 1):
            for r in range(7):
                for u in (-0.555, 0.555):
                    h = 0.115 + r * 0.108
                    f.box("bench", (c.x + side * 0.553, table + u, z(h)), (0.012, 1.08, 0.098), 0.003, 1)
                    f.box("steel", (c.x + side * 0.566, table + u, z(h + 0.012)), (0.018, 0.13, 0.016), 0.004, 1)
        foot = V((c.x - 0.50, table + (1.08 if table > 0 else -0.62), z(0.942)))
        f.lathe("dark", foot, foot + UP * 0.03, [(0.060, 0), (0.055, 0.7), (0.012, 1)], 18)
        neck = f.curve([foot + UP * 0.02, foot + UP * 0.32, foot + V((0.08, -0.06, 0.46)), foot + V((0.24, -0.20, 0.44))], 6)
        f.tube("dark", neck, 0.007, 8)
        f.lathe("dark", neck[-1], neck[-1] + V((0.05, -0.04, -0.07)), [(0.018, 0), (0.050, 0.8), (0.052, 1), (0.046, 0.98), (0.012, 0.3)], 16)
    with f.wall((c.x, c.y - 0.22, z(0.944)), (0, -1, 0), (1, 0, 0)):
        standard.printed("paper", (0, 0, 0), 1.30, 0.89)
    with f.turned((c.x + 0.10, c.y + 0.80, z(0.945)), "Z", 96):
        f.box("letters", (0, 0, 0.004), (0.44, 0.31, 0.008), 0.002, 1)
        for d in (-1, 1):
            f.box("paper_plain", (d * 0.107, 0, 0.014), (0.205, 0.29, 0.014), 0.004, 2)
        f.rod("gold", (0.06, -0.10, 0.026), (0.13, 0.04, 0.026), 0.004, 8)
    for a, b in ((c + V((-0.28, -0.55, z(0.948))), c + V((-0.02, -0.20, z(0.948)))), (c + V((-0.24, -0.50, z(0.948))), c + V((0.02, -0.15, z(0.948))))):
        beam("tintedglass", a, b, 0.045, 0.005, 0.001)
    binoculars(V((c.x - 0.40, c.y + 0.40, z(0.942))), -40)


def wall_gear():
    """what hangs on the after bulkhead"""
    for y, mark in ((-13.95, 0.2), (13.95, 1.9)):
        f.lathe("wheelsteel", (AFT, y, z(1.72)), (AFT + 0.045, y, z(1.72)), [(0.155, 0), (0.160, 0.7), (0.148, 1), (0.140, 0.8), (0.139, 0.55)], 36)
        f.lathe("white", (AFT + 0.026, y, z(1.72)), (AFT + 0.030, y, z(1.72)), [(0.142, 0), (0.142, 0.9), (0.001, 1)], 36)
        spot = lambda a, r, x: V((AFT + x, y + r * math.sin(a), z(1.72) + r * math.cos(a)))
        for k in range(12):
            f.rod("dark", spot(k * math.pi / 6, 0.115 if k % 3 else 0.105, 0.0315), spot(k * math.pi / 6, 0.130, 0.0315), 0.0022 if k % 3 else 0.004, 5)
        for a, r, w in ((mark, 0.075, 0.005), (mark * 12, 0.108, 0.0035)):
            f.rod("dark", spot(a + math.pi, 0.015, 0.034), spot(a, r, 0.034), w, 5)
    for y in (4.72, -4.72):
        f.box("red", (AFT + 0.05, y + 0.02, z(1.55)), (0.09, 0.20, 0.26), 0.012, 2)
        f.box("white", (AFT + 0.097, y + 0.02, z(1.55)), (0.004, 0.13, 0.13), 0.002, 1)
        f.lathe("red", (AFT + 0.098, y + 0.02, z(1.55)), (AFT + 0.112, y + 0.02, z(1.55)), [(0.030, 0), (0.026, 1)], 18)
    for y in (2.02, -2.02):
        f.box("plastic", (AFT + 0.035, y, z(1.42)), (0.05, 0.10, 0.24), 0.012, 2)
        f.tube("plastic", f.curve([V((AFT + 0.075, y, z(1.52))), V((AFT + 0.095, y, z(1.49))), V((AFT + 0.095, y, z(1.35))), V((AFT + 0.075, y, z(1.32)))], 5), 0.018, 10)
        f.tube("rubber", [V((AFT + 0.05 + 0.012 * math.cos(t), y + 0.012 * math.sin(t), z(1.30 - 0.20 * t / 40))) for t in np.linspace(0, 40, 90)], 0.003, 5)
    f.box("wood", (AFT + 0.015, -19.9, z(1.52)), (0.03, 1.40, 0.86), 0.008, 2)
    f.box("aqua", (AFT + 0.030, -19.9, z(1.52)), (0.006, 1.32, 0.78), 0.002, 1)
    for k in range(9):
        v, h = -20.35 + 0.30 * (k % 4) + 0.04 * R.random(), 1.74 - 0.24 * (k // 4) - 0.05 * R.random()
        with f.wall((AFT + 0.0345, v, z(h)), (0, 1, 0.06 * (R.random() - 0.5)), UP):
            f.box("paper_plain", (0, 0, 0), (0.19, 0.21 if k % 3 else 0.14, 0.002), 0.0005, 1)
            f.lathe("coral", (0, 0.06, 0.001), (0, 0.06, 0.010), [(0.006, 0), (0.005, 1)], 8)
    for s in (-1, 1):
        for k in range(2):
            y = s * (19.0 if s > 0 else 0) + (0.52 * k if s > 0 else 0)
            if s > 0:
                f.box("bench", (AFT + 0.24, y, z(1.0)), (0.44, 0.51, 2.0), 0.012, 1)
                f.box("orange", (AFT + 0.466, y, z(1.0)), (0.016, 0.48, 1.94), 0.006, 1)
                f.rod("steel", (AFT + 0.49, y - 0.17, z(0.95)), (AFT + 0.49, y - 0.17, z(1.12)), 0.008, 8)
                for h in range(4):
                    f.box("dark", (AFT + 0.475, y, z(1.72 + 0.035 * h)), (0.004, 0.26, 0.010), 0.001, 1)


FITTINGS = (flag_locker, key_cabinet, binders, coffee, sofa, planning_table, wall_gear)
