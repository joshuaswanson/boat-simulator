"""Inside the trawler's wheelhouse: the wrap-round console, wheel, skipper's chairs and chart table"""
from trawler_kit import *
from trawler_lines import CASING, HEAD, HOUSE, SILL, lerp

FLOOR = CASING + 0.03
HELM = V((4.62, 0.0, FLOOR + 1.02))
CELLS = {"radar": (0, 0, 1, 2), "sounder": (1, 0, 1, 2), "chart": (0, 2, 1, 1), "winch": (1, 2, 1, 1), "engine": (0, 3, 1, 1), "pilot": (1, 3, 1, 1)}


def cell(name):
    column, row, wide, high = CELLS[name]
    return (column / 2 + 0.002, 1 - (row + high) / 4 + 0.002, (column + wide) / 2 - 0.002, 1 - row / 4 - 0.002)


def monitor(at, right, up, name, w, h):
    with f.wall(at, right, up):
        f.box("knob", (0, 0, 0.0), (w + 0.035, h + 0.045, 0.045), 0.010, 2)
        f.quad("display", (0, 0.004, 0.0235), w, h, cell(name))


def wheelhouse_room():
    a, half, front = HOUSE["aft"], HOUSE["half"] - 0.06, HOUSE["front"] - 0.06
    floor = [V((a + 0.06, half)), V((HOUSE["side"], half)), V((front, HOUSE["face"])), V((front, -HOUSE["face"])), V((HOUSE["side"], -half)), V((a + 0.06, -half))]
    flat("floor", floor, FLOOR)
    head = [V((a + 0.06, half)), V((HOUSE["side"] + 0.30, half)), V((front + HOUSE["rake"], 1.47)), V((front + HOUSE["rake"], -1.47)), V((HOUSE["side"] + 0.30, -half)), V((a + 0.06, -half))]
    flat("lining", head, HEAD - 0.045, up=False)
    console()
    wheel()
    for y in (-0.95, 0.95):
        chair(V((3.55, y, FLOOR)))
    chart_table()
    overhead()
    way_out()


def way_out():
    """the door aft, seen from inside"""
    with f.wall((HOUSE["aft"] + 0.065, 0, FLOOR), (0, 1, 0), UP):
        f.box("lining", (0, 0.86, 0.0), (0.78, 1.72, 0.05), 0.02, 2)
        f.box("wood", (0, 0.84, 0.02), (0.64, 1.60, 0.04), 0.02, 2)
        f.lathe("steel", (0, 1.24, 0.036), (0, 1.24, 0.060), [(0.165, 0), (0.165, 0.7), (0.150, 1), (0.125, 1), (0.125, 0.3)], 28)
        f.lathe("glass", (0, 1.24, 0.036), (0, 1.24, 0.046), [(0.126, 0), (0.126, 0.9), (0.002, 1)], 28)
        f.lathe("steel", (0.24, 0.80, 0.036), (0.24, 0.80, 0.075), [(0.026, 0), (0.026, 0.3), (0.012, 0.5), (0.012, 1)], 14)
        f.box("steel", (0.19, 0.80, 0.078), (0.13, 0.022, 0.016), 0.006, 1)


def console():
    """a dark desk along the windows with a sloping face, the screens standing at its back"""
    desk, top = 5.02, FLOOR + 0.86
    f.box("wood", ((desk + 5.86) / 2, 0, (FLOOR + top) / 2), (5.86 - desk, 3.0, top - FLOOR), 0.02, 2)
    f.box("console", ((desk + 5.88) / 2 - 0.03, 0, top + 0.02), (5.88 - desk + 0.10, 3.06, 0.05), 0.018, 2)
    f.rod("wood", (desk - 0.10, -1.50, top + 0.02), (desk - 0.10, 1.50, top + 0.02), 0.026, 12)
    lean = V((-0.32, 0, 1)).normalized()
    for y, name, w, h in ((-1.17, "sounder", 0.44, 0.44), (-0.60, "radar", 0.44, 0.44), (0.66, "chart", 0.56, 0.28), (1.20, "winch", 0.40, 0.20)):
        at = V((5.52, y, top + 0.10 + h / 2))
        monitor(at + V((0, 0, 0)), (0, -1, 0), -lean if lean.z < 0 else V((0.32, 0, 1)), name, w, h)
        f.box("knob", at + V((0.10, 0, -h / 2 - 0.02)), (0.12, 0.10, 0.12), 0.02, 1)
    for y, name in ((-0.22, "engine"), (0.22, "pilot")):
        monitor(V((5.40, y, top + 0.115)), (0, -1, 0), (0.75, 0, 0.70), name, 0.30, 0.15)
    rng = random.Random(3)
    for y in np.arange(-1.38, 1.39, 0.092):
        if abs(y) < 0.18:
            continue
        kind = rng.random()
        at = V((5.17, float(y), top + 0.045))
        if kind < 0.40:
            f.lathe("knob", at, at + UP * 0.022, [(0.018, 0), (0.017, 0.8), (0.012, 1)], 14)
        elif kind < 0.72:
            f.box("lamp" if kind < 0.46 else "red" if kind < 0.52 else "steel", at + UP * 0.004, (0.026, 0.020, 0.012), 0.003, 1)
        else:
            f.rod("steel", at, at + V((-0.012, 0, 0.032)), 0.0045, 6)
    for y in (0.40, 0.50):
        f.box("knob", (5.20, y, top + 0.05), (0.18, 0.06, 0.02), 0.006, 1)
        f.rod("steel", (5.19, y, top + 0.05), (5.17, y, top + 0.17), 0.009, 8)
        f.lathe("red" if y > 0.45 else "knob", (5.172, y, top + 0.155), (5.162, y, top + 0.215), [(0.012, 0), (0.024, 0.35), (0.022, 0.75), (0.006, 1)], 14)
    mug = V((5.12, -0.36, top + 0.045))
    f.lathe("mug", mug, mug + UP * 0.095, [(0.036, 0), (0.040, 0.06), (0.040, 1), (0.035, 1), (0.034, 0.12), (0.002, 0.10)], 22)
    f.tube("mug", [mug + V((0.0, 0.038 + 0.028 * math.sin(q), 0.048 + 0.030 * math.cos(q))) for q in np.linspace(0.05, math.pi - 0.05, 9)], 0.006, 6)
    for s in SIDES:
        x0, x1, y0, y1 = 4.15, 5.05, s * 1.62, s * 2.36
        f.box("wood", ((x0 + x1) / 2, (y0 + y1) / 2, FLOOR + 0.42), (x1 - x0, abs(y1 - y0), 0.84), 0.02, 2)
        f.box("console", ((x0 + x1) / 2, (y0 + y1) / 2, FLOOR + 0.87), (x1 - x0 + 0.05, abs(y1 - y0) + 0.05, 0.05), 0.018, 2)
        for x in (4.38, 4.82):
            f.box("steel", (x, y0 + s * 0.012 - s * 0.03, FLOOR + 0.55), (0.12, 0.02, 0.02), 0.006, 1)


def wheel():
    """a small spoked wheel on the front of the console"""
    axis = V((-0.94, 0, 0.34)).normalized()
    up = V((0.34, 0, 0.94)).normalized()
    right = V((0, 1, 0))
    at = HELM + V((0.30, 0, 0))
    spot = lambda a, r, d=0.0: at + right * r * math.cos(a) + up * r * math.sin(a) + axis * d
    f.rod("steel", at + axis * -0.24, at + axis * 0.03, 0.028, 14)
    f.box("console", at - axis * 0.25 + V((0.05, 0, -0.10)), (0.22, 0.24, 0.34), 0.03, 2)
    f.tube("helmwood", [spot(math.tau * k / 48, 0.245) for k in range(48)], 0.017, 12, closed=True)
    for k in range(6):
        a = math.tau * k / 6 + math.pi / 2
        between_ = spot(a, 0.33) - spot(a, 0.05)
        f.lathe("helmwood", spot(a, 0.045), spot(a, 0.045) + between_, [(0.010, 0), (0.014, 0.25), (0.009, 0.5), (0.013, 0.68), (0.010, 0.74), (0.015, 0.88), (0.009, 0.97), (0.003, 1)], 12)
    f.lathe("helmbrass", at - axis * 0.02, at + axis * 0.045, [(0.055, 0), (0.058, 0.4), (0.045, 0.8), (0.018, 1)], 24)


def chair(at):
    f.lathe("steel", at, at + UP * 0.48, [(0.21, 0), (0.21, 0.04), (0.055, 0.09), (0.055, 1)], 22)
    with f.turned(at + UP * 0.52):
        f.box("vinyl", (0.02, 0, 0.05), (0.52, 0.52, 0.13), 0.05, 4)
        with f.turned((-0.27, 0, 0.44), "Y", -9):
            f.box("vinyl", (0, 0, 0), (0.12, 0.50, 0.70), 0.055, 4)
            f.box("vinyl", (0.015, 0, 0.45), (0.10, 0.30, 0.18), 0.045, 4)
        for y in (-0.30, 0.30):
            f.box("vinyl", (0.02, y, 0.30), (0.38, 0.075, 0.055), 0.024, 4)
            f.rod("steel", (-0.10, y, 0.04), (-0.10, y, 0.28), 0.016, 8)
    f.torus("steel", at + V((0.12, 0, 0.20)), (0, 0, 1), 0.17, 0.012, 24, 6)


def chart_table():
    x, y = 1.98, -1.72
    f.box("wood", (x, y, FLOOR + 0.42), (1.0, 1.24, 0.84), 0.02, 2)
    f.box("wood", (x, y, FLOOR + 0.87), (1.06, 1.30, 0.04), 0.012, 2)
    f.box("paper", (x + 0.02, y, FLOOR + 0.894), (0.76, 0.98, 0.004), 0.001, 1)
    for k in range(3):
        f.box("lettersdark", (x + 0.02, y - 0.3 + 0.3 * k, FLOOR + 0.8965), (0.70, 0.004, 0.001), 0.0002, 1)
        f.box("steel", (x + 0.51, y, FLOOR + 0.22 + 0.22 * k), (0.02, 0.30, 0.022), 0.006, 1)
    f.box("wood", (1.85, 1.75, FLOOR + 0.24), (0.72, 1.15, 0.46), 0.02, 2)
    f.box("vinyl", (1.85, 1.75, FLOOR + 0.52), (0.72, 1.15, 0.12), 0.045, 4)
    for k, mat in enumerate(("orange", "orange", "lettersdark")):
        f.box(mat, (1.52, 0.66 + 0.10 * k, FLOOR + 1.16), (0.12, 0.09, 0.80), 0.04, 4)
        f.rod("steel", (1.47, 0.66 + 0.10 * k, FLOOR + 1.60), (1.56, 0.66 + 0.10 * k, FLOOR + 1.62), 0.008, 6)


def overhead():
    top = HEAD - 0.045
    f.box("console", (5.62, 0, top - 0.055), (0.42, 2.5, 0.11), 0.02, 2)
    for y in (-0.85, -0.40, 0.40, 0.85):
        with f.wall((5.405, y, top - 0.055), (0, -1, 0), UP):
            f.box("knob", (0, 0, 0.004), (0.34, 0.085, 0.014), 0.006, 1)
            for x in (-0.12, -0.05, 0.10):
                f.lathe("steel", (x, 0, 0.010), (x, 0, 0.028), [(0.014, 0), (0.012, 1)], 12)
            f.box("lamp", (0.03, 0.012, 0.0125), (0.05, 0.022, 0.003), 0.001, 1)
    for y in (-0.62, 0.62):
        handset = V((5.38, y, top - 0.20))
        f.box("knob", handset, (0.05, 0.05, 0.09), 0.015, 2)
        f.tube("knob", [handset + V((0.012 * math.sin(q * 6), 0.012 * math.cos(q * 6), -0.04 - 0.028 * q)) for q in np.linspace(0, 5, 70)] , 0.004, 5)
    for x in (2.4, 3.9):
        f.lathe("lamp", (x, 0, top), (x, 0, top - 0.035), [(0.11, 0), (0.11, 0.6), (0.07, 1)], 22)
        f.lathe("steel", (x, 0, top + 0.002), (x, 0, top - 0.022), [(0.135, 0), (0.135, 0.7), (0.11, 1)], 22)
    for s in SIDES:
        f.rod("wood", (1.9, s * 1.35, top - 0.10), (4.9, s * 1.35, top - 0.10), 0.017, 12)
        for x in (2.0, 3.4, 4.8):
            f.rod("steel", (x, s * 1.35, top - 0.10), (x, s * 1.35, top), 0.009, 8)
