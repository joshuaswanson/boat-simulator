"""The stairwell doors, signs and fire stations along the car ferry's casings, each drawn on a wall: x to the right, y up, z out."""
from ferry_lines import CABIN_DECK, CAR_DECK, CASING, CASING_END, lerp
from freighter import lettering_on, stations
from motoryacht_kit import *

DOORS, BAY, RIBS_FROM = (-32.71, -10.93, 10.85, 32.63), 2.42, 43.6
WIDE, TALL, SILL, KERB = 1.02, 2.06, 0.24, 0.20
PANE, PANE_AT, PANE_R = (0.44, 0.66), 1.50, 0.09
RIGHT, RISING, WALL_TOP = (1, 0, 0), (0, 1, 0), CABIN_DECK - CAR_DECK - 0.24
LEAF = 0.052


def ring(wide, tall, r, y=0, corner=7):
    return [(p.x, p.y + y) for p, _ in f.rounded_path(wide, tall, r, corner)]


def written(text, x, y, z, high, mat="letters", face="Arial Bold.ttf"):
    lettering_on(mat, text, (x, y, z), RIGHT, RISING, high, 0.0015, face, fine=2)


def bolted_round(wide, tall, z, count, r=0.0075, y=0):
    path = ring(wide, tall, 0.10, y, 8)
    long = np.cumsum([0] + [math.dist(a, b) for a, b in zip(path, path[1:] + path[:1])])
    for d in np.linspace(0, long[-1], count, endpoint=False):
        i = int(np.searchsorted(long, d, "right")) - 1
        a, b, t = path[i], path[(i + 1) % len(path)], (d - long[i]) / max(long[i + 1] - long[i], 1e-6)
        f.rod("steel", (lerp(a[0], b[0], t), lerp(a[1], b[1], t), z), (lerp(a[0], b[0], t), lerp(a[1], b[1], t), z + r * 0.9), r, 6)


def leaf():
    middle = TALL / 2
    plate("green", ring(WIDE - 0.074, TALL - 0.074, 0.113, middle), LEAF, [ring(*PANE, PANE_R, PANE_AT)])
    f.surround("green", (0, middle, 0), WIDE - 0.05, TALL - 0.05, 0.125, [(-0.012, LEAF), (-0.004, LEAF - 0.003), (0, LEAF - 0.012), (0, 0)], 7)
    f.surround("rubber", (0, middle, 0), WIDE - 0.054, TALL - 0.054, 0.12, [(0, 0.022), (0.031, 0.022)], 7)
    f.surround("steel", (0, PANE_AT, 0), *PANE, PANE_R, [(0, -0.05), (0, LEAF + 0.014), (0.008, LEAF + 0.019), (0.046, LEAF + 0.019), (0.053, LEAF + 0.013), (0.053, LEAF)], 7)
    f.surround("rubber", (0, PANE_AT, 0), PANE[0] - 0.024, PANE[1] - 0.024, PANE_R - 0.012, [(0, 0.024), (0, 0.040), (0.013, 0.044)], 7)
    plate("clear", ring(PANE[0], PANE[1], PANE_R, PANE_AT), 0.032)
    bolted_round(PANE[0] + 0.054, PANE[1] + 0.054, LEAF + 0.018, 22, y=PANE_AT)
    f.surround("green", (0, 0.66, 0), 0.62, 0.40, 0.05, [(0, LEAF - 0.001), (0.010, LEAF + 0.009), (0.024, LEAF + 0.009), (0.034, LEAF - 0.001)], 6)
    f.box("steel", (0, 0.235, LEAF + 0.001), (0.84, 0.25, 0.006), 0.002, 1)
    for x in stations(-0.39, 0.39, 0.13):
        for y in (0.13, 0.34):
            f.screw("steel", x, y, LEAF + 0.004, 0.007)


def handle():
    x, y = -WIDE / 2 + 0.115, 1.02
    f.box("steel", (x, y, LEAF + 0.004), (0.062, 0.27, 0.010), 0.004, 2)
    for v in (-0.115, 0.115):
        f.screw("steel", x, y + v, LEAF + 0.008, 0.006)
    f.rod("steel", (x, y + 0.045, LEAF), (x, y + 0.045, LEAF + 0.062), 0.013, 18)
    f.cable("steel", [(x, y + 0.045, LEAF + 0.055), (x + 0.03, y + 0.045, LEAF + 0.060), (x + 0.09, y + 0.043, LEAF + 0.058), (x + 0.135, y + 0.037, LEAF + 0.050)], 0.0105, 6, 14)
    f.lathe("bronze", (x, y - 0.055, LEAF + 0.007), (x, y - 0.055, LEAF + 0.018), [(0.017, 0), (0.017, 0.7), (0.013, 1)], 20)
    f.box("iron", (x, y - 0.055, LEAF + 0.018), (0.003, 0.014, 0.002), 0.0005, 1)


def hinges():
    x = WIDE / 2 - 0.018
    for y in (0.30, 1.03, 1.76):
        f.box("steel", (x - 0.062, y, LEAF + 0.004), (0.10, 0.115, 0.010), 0.003, 1)
        f.box("steel", (x + 0.052, y, 0.074), (0.062, 0.115, 0.010), 0.003, 1)
        for k, (v0, v1) in enumerate(((-0.064, -0.022), (-0.020, 0.020), (0.022, 0.064))):
            f.rod("steel", (x + 0.005, y + v0, 0.078), (x + 0.005, y + v1, 0.078), 0.0165, 16, 0.003)
        f.lathe("steel", (x + 0.005, y + 0.062, 0.078), (x + 0.005, y + 0.076, 0.078), [(0.010, 0), (0.012, 0.4), (0.004, 1)], 12)
        for u in (-0.092, -0.045):
            for v in (-0.036, 0.036):
                f.screw("steel", x + u, y + v, LEAF + 0.008, 0.007)


def closer():
    y = TALL - 0.105
    f.box("grey", (0.20, y, LEAF + 0.030), (0.27, 0.062, 0.060), 0.012, 2)
    f.rod("steel", (0.27, y + 0.028, LEAF + 0.030), (0.27, y + 0.048, LEAF + 0.030), 0.014, 14)
    elbow, head = V((0.03, y + 0.046, 0.205)), V((-0.10, TALL + 0.035, 0.082))
    f.rod("steel", (0.27, y + 0.044, LEAF + 0.030), elbow, 0.0075, 10)
    f.rod("steel", elbow - V((0, 0.012, 0)), elbow + V((0, 0.016, 0)), 0.011, 12)
    f.rod("steel", elbow, head, 0.0075, 10)
    f.box("steel", head - V((0, 0, 0.012)), (0.07, 0.035, 0.022), 0.004, 1)


def stairwell():
    """what shows through the window: a white shaft with its flight of stairs"""
    half, back, top = 1.30, -1.42, 3.4
    corners = {(u, v, w): V((u * half, v * top - SILL, w * back)) for u in (-1, 1) for v in (0, 1) for w in (0, 1)}
    c = lambda *keys: [corners[k] for k in keys]
    panel("inner", c((-1, 0, 1), (1, 0, 1), (1, 1, 1), (-1, 1, 1)), (0, 0, 1))
    panel("inner", c((-1, 0, 0), (-1, 0, 1), (-1, 1, 1), (-1, 1, 0)), (1, 0, 0))
    panel("inner", c((1, 0, 0), (1, 0, 1), (1, 1, 1), (1, 1, 0)), (-1, 0, 0))
    panel("white", c((-1, 1, 0), (1, 1, 0), (1, 1, 1), (-1, 1, 1)), (0, -1, 0))
    panel("cardeck", c((-1, 0, 0), (1, 0, 0), (1, 0, 1), (-1, 0, 1)), (0, 1, 0))
    for k in range(11):
        x, y = -1.05 + 0.235 * k, 0.19 * (k + 1) - SILL
        f.box("cardeck", (x, y - 0.02, -1.02), (0.27, 0.04, 0.76), 0.004, 1)
        f.box("yellow", (x - 0.118, y + 0.001, -1.02), (0.035, 0.008, 0.76), 0.002, 1)
        f.box("grey", (x + 0.115, y - 0.095, -1.02), (0.012, 0.19, 0.76), 0.002, 1)
    rise = V((0.235, 0.19, 0)).normalized()
    foot = V((-1.17, 0.03 - SILL, -0.62))
    f.tube("green", [foot + V((0, 0.02, 0)), foot + V((0, 0.95, 0)), foot + V((0.04, 1.02, 0)), foot + V((0.04, 1.02, 0)) + rise * 2.7], 0.021, 12)
    for k in range(1, 5):
        p = foot + V((0.04, 0.12, 0)) + rise * (0.62 * k)
        f.rod("green", p, p + V((0, 0.90, 0)), 0.012, 10)
    f.box("lamp", (0.0, top - SILL - 0.05, -0.75), (0.9, 0.05, 0.16), 0.015, 1)


def doorway():
    f.surround("white", (0, TALL / 2, 0), WIDE, TALL, 0.14, [(0, 0.0), (0, 0.062), (0.008, 0.070), (0.078, 0.070), (0.086, 0.062), (0.086, 0.012), (0.100, 0.0)], 8)
    leaf()
    handle()
    hinges()
    closer()
    f.box("steel", (0, -0.002, 0.075), (WIDE - 0.20, 0.022, 0.13), 0.006, 1)


def sign():
    wide, tall, z = 1.92, 0.40, 0.045
    for x in (-0.8, 0.8):
        f.box("steel", (x, 0, 0.015), (0.05, 0.30, 0.034), 0.004, 1)
    f.prism("sign", ring(wide, tall, 0.045), 0.03, z, 0.003, 1)
    f.surround("letters", (0, 0, 0), wide - 0.050, tall - 0.050, 0.030, [(-0.010, z), (-0.010, z + 0.0015), (0, z + 0.0015), (0, z)], 7)
    for x in (-1, 1):
        for y in (-1, 1):
            f.screw("steel", x * (wide / 2 - 0.060), y * (tall / 2 - 0.060), z, 0.009)
    step, steps = 0.058, 4
    flight = [(-0.86, -0.115)] + [p for k in range(steps) for p in ((-0.86 + step * k, -0.115 + step * (k + 1)), (-0.86 + step * (k + 1), -0.115 + step * (k + 1)))] + [(-0.86 + step * steps, -0.115)]
    f.prism("letters", flight, z, z + 0.002, 0, 1)
    f.prism("letters", [(-0.855, 0.030), (-0.775, 0.110), (-0.802, 0.137), (-0.735, 0.137), (-0.735, 0.070), (-0.757, 0.092), (-0.837, 0.012)], z, z + 0.002, 0, 1)
    written("Passenger Deck", 0.165, 0.0, z + 0.0015, 0.185)


def bulkhead_light():
    f.lathe("steel", (0, 0, 0), (0, 0, 0.055), [(0.125, 0), (0.125, 0.5), (0.112, 0.9), (0.100, 1)], 36)
    f.lathe("lamp", (0, 0, 0.05), (0, 0, 0.115), [(0.092, 0), (0.090, 0.35), (0.072, 0.70), (0.040, 0.93), (0.008, 1)], 32)
    for a in (0.0, math.pi / 2):
        f.tube("steel", [(math.cos(a) * 0.108 * math.cos(t), math.sin(a) * 0.108 * math.cos(t), 0.045 + 0.082 * math.sin(t)) for t in np.linspace(0, math.pi, 17)], 0.0045, 8)
    f.torus("steel", (0, 0, 0.098), (0, 0, 1), 0.083, 0.0045, 32, 8)
    f.rod("steel", (0, 0.115, 0.03), (0, WALL_TOP - 3.28, 0.03), 0.011, 10)


def hose_cabinet():
    wide, tall, deep, hole, at = 0.74, 0.96, 0.27, (0.50, 0.50), -0.02
    plate("red", ring(wide - 0.076, tall - 0.076, 0.052), deep, [ring(*hole, 0.07, at)])
    f.surround("red", (0, 0, 0), wide, tall, 0.09, [(-0.038, deep), (-0.020, deep - 0.004), (-0.007, deep - 0.014), (0, deep - 0.032), (0, 0.203), (-0.013, 0.200), (-0.013, 0.190), (0, 0.187), (0, 0.02), (-0.02, 0.0)], 8)
    f.surround("red", (0, at, 0), *hole, 0.07, [(0, 0.02), (0, deep)], 8)
    plate("red", ring(*hole, 0.07, at), 0.02)
    f.surround("rubber", (0, at, 0), hole[0] - 0.012, hole[1] - 0.012, 0.064, [(0, deep - 0.012), (0, deep + 0.006), (0.006, deep + 0.010), (0.022, deep + 0.010), (0.027, deep)], 8)
    plate("clear", ring(*hole, 0.07, at), deep - 0.004)
    for k in range(11):
        f.torus("rope", (0, at, 0.155), (0, 0, 1), 0.050 + 0.0155 * k, 0.0085, 36, 6, 1)
    f.lathe("bronze", (0, at, 0.10), (0, at, 0.185), [(0.036, 0), (0.036, 0.6), (0.041, 0.62), (0.041, 0.86), (0.030, 1)], 28)
    f.lathe("bronze", (0.155, at + 0.17, 0.18), (0.02, at + 0.215, 0.18), [(0.020, 0), (0.020, 0.2), (0.013, 0.3), (0.010, 0.9), (0.014, 1)], 20)
    written("FIRE HOSE", 0, 0.345, deep + 0.0005, 0.105)
    written("In case of fire break glass", 0, -0.335, deep + 0.0005, 0.034)
    for y in (-0.30, 0.30):
        f.box("steel", (wide / 2 + 0.004, y, 0.196), (0.012, 0.085, 0.085), 0.004, 1)
        f.rod("steel", (wide / 2 + 0.013, y - 0.045, 0.196), (wide / 2 + 0.013, y + 0.045, 0.196), 0.010, 14)
    f.box("steel", (-wide / 2 - 0.003, 0, 0.196), (0.012, 0.13, 0.070), 0.004, 1)
    f.box("iron", (-wide / 2 - 0.020, 0.0, 0.196), (0.024, 0.10, 0.026), 0.007, 2)


def fire_main():
    z, r, foot = 0.10, 0.055, KERB - 1.50
    f.rod("red", (0, foot, z), (0, WALL_TOP - 1.50, z), r, 24)
    f.lathe("red", (0, foot, z), (0, foot + 0.02, z), [(0.095, 0), (0.095, 1)], 28)
    for y in (-0.62, 0.62):
        for h in (-0.011, 0.011):
            f.lathe("red", (0, y + h - 0.009, z), (0, y + h + 0.009, z), [(0.090, 0), (0.092, 0.2), (0.092, 0.8), (0.090, 1)], 30)
        for a in np.linspace(0, math.tau, 8, endpoint=False):
            f.rod("steel", (0.074 * math.cos(a), y - 0.032, z + 0.074 * math.sin(a)), (0.074 * math.cos(a), y + 0.032, z + 0.074 * math.sin(a)), 0.0085, 6)
    for y in (-1.05, 1.05, 2.6, 3.9):
        f.torus("steel", (0, y, z), (0, 1, 0), r + 0.004, 0.007, 28, 8)
        f.box("steel", (0, y, 0.025), (0.045, 0.030, 0.050), 0.003, 1)
        f.box("steel", (0, y, 0.005), (0.15, 0.06, 0.010), 0.003, 1)
    f.lathe("red", (0, 0, z), (0, 0, z + 0.115), [(0.045, 0), (0.045, 0.70), (0.062, 0.72), (0.062, 1)], 24)
    f.lathe("bronze", (0, 0, z + 0.115), (0, 0, z + 0.26), [(0.062, 0), (0.062, 0.10), (0.044, 0.14), (0.050, 0.45), (0.044, 0.78), (0.030, 0.84), (0.026, 1)], 26)
    f.lathe("bronze", (0, 0, z + 0.175), (0, -0.155, z + 0.235), [(0.034, 0), (0.034, 0.62), (0.046, 0.66), (0.046, 0.94), (0.040, 1)], 26)
    f.rod("steel", (0, 0, z + 0.25), (0, 0, z + 0.325), 0.010, 12)
    f.torus("red", (0, 0, z + 0.315), (0, 0, 1), 0.074, 0.0105, 36, 10)
    f.lathe("red", (0, 0, z + 0.300), (0, 0, z + 0.328), [(0.020, 0), (0.021, 0.7), (0.014, 1)], 18)
    for a in np.linspace(0.3, 0.3 + math.tau, 5, endpoint=False):
        f.rod("red", (0.014 * math.cos(a), 0.014 * math.sin(a), z + 0.312), (0.070 * math.cos(a), 0.070 * math.sin(a), z + 0.315), 0.0072, 8)


def extinguisher():
    z, low, high = 0.115, -0.30, 0.24
    f.lathe("red", (0, low, z), (0, high, z), [(0.060, 0), (0.080, 0.02), (0.084, 0.05), (0.084, 0.82), (0.076, 0.90), (0.054, 0.96), (0.029, 0.99), (0.027, 1)], 36)
    f.rod("bronze", (0, high, z), (0, high + 0.05, z), 0.024, 18)
    f.lathe("letters", (0.018, high + 0.026, z + 0.020), (0.022, high + 0.026, z + 0.042), [(0.019, 0), (0.019, 1)], 20)
    f.box("iron", (-0.035, high + 0.060, z), (0.135, 0.014, 0.024), 0.004, 1)
    f.cable("iron", [(0.02, high + 0.060, z), (-0.03, high + 0.095, z), (-0.10, high + 0.100, z)], 0.0085, 6, 10)
    f.cable("rubber", [(0.02, high + 0.03, z), (0.10, high + 0.01, z + 0.02), (0.115, high - 0.14, z + 0.03), (0.105, high - 0.32, z + 0.03)], 0.012, 8, 12)
    f.lathe("rubber", (0.105, high - 0.30, z + 0.03), (0.102, high - 0.43, z + 0.03), [(0.013, 0), (0.016, 0.3), (0.029, 1)], 18)
    f.lathe("letters", (0, -0.13, z), (0, 0.07, z), [(0.0800, 0), (0.0868, 0), (0.0868, 1), (0.0800, 1)], 36)
    for y in (-0.115, 0.055):
        f.lathe("sign", (0, y - 0.006, z), (0, y + 0.006, z), [(0.0800, 0), (0.0880, 0), (0.0880, 1), (0.0800, 1)], 36)
    written("ABC", 0, -0.03, z + 0.0872, 0.022, "sign")
    for y in (-0.21, 0.13):
        f.torus("steel", (0, y, z), (0, 1, 0), 0.0870, 0.0045, 36, 6)
        f.box("steel", (0, y, 0.016), (0.10, 0.03, 0.030), 0.003, 1)


def lane_wall():
    """the casing's face toward the middle lanes, pierced by the door windows"""
    end, sill, dado = CASING_END - 0.25, SILL - 0.02, 1.1
    plate("inner", [(-end, dado), (end, dado), (end, WALL_TOP), (-end, WALL_TOP)], 0, [[(x + u, v) for u, v in ring(PANE[0] + 0.02, PANE[1] + 0.02, PANE_R, PANE_AT + sill)] for x in DOORS])
    plate("grey", [(-end, 0), (end, 0), (end, dado), (-end, dado)], 0)


def stair_doors(side):
    with f.wall((0, side * CASING[0], CAR_DECK), (side, 0, 0), (0, 0, 1)):
        lane_wall()
        for x in DOORS:
            for part, at in ((doorway, (x, SILL - 0.02, 0)), (stairwell, (x, SILL - 0.02, -0.004)), (sign, (x, 2.74, 0)), (bulkhead_light, (x, 3.28, 0)), (hose_cabinet, (x - BAY, 1.50, 0)), (fire_main, (x - BAY + 0.80, 1.50, 0)), (extinguisher, (x - BAY - 0.76, 1.42, 0))):
                with f.wall(at, RIGHT, RISING):
                    part()
