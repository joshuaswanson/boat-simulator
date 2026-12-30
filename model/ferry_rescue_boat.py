"""The ferry's rigid inflatable rescue boat in its cradle under the davit: x forward, y to port, z up from the berth's floor."""
from freighter import lettering_on, stations
from motoryacht_kit import *

STERN, BOW, BEAM, KEEL, COLLAR, FAT = -2.25, 2.42, 0.80, 0.36, 0.98, 0.215
DECK, UP = 0.86, V((0, 0, 1))
SIDES = (1, -1)


def taper(x):
    return 1 - max((x - 0.35) / (BOW - 0.35), 0) ** 2.3


def collar_line(steps=26):
    """the tube's centre line, from one quarter round the bow to the other"""
    along = [STERN + (0.35 - STERN) * k / 8 for k in range(8)] + [0.35 + (BOW - 0.35) * math.sin(math.pi / 2 * k / steps) for k in range(steps + 1)]
    port = [V((x, BEAM * max(taper(x), 0) ** 0.62, COLLAR + 0.30 * max((x + 0.2) / (BOW + 0.2), 0) ** 2.2)) for x in along]
    return port + [V((p.x, -p.y, p.z)) for p in port[-2::-1]]


def collar():
    line = collar_line()
    f.tube("orange", line, FAT, 28, ends=False)
    for a, b in ((line[0], line[1]), (line[-1], line[-2])):
        back = (a - b).normalized()
        f.lathe("orange", a, a + back * 0.46, [(FAT, 0), (FAT * 0.985, 0.18), (FAT * 0.86, 0.50), (FAT * 0.60, 0.80), (FAT * 0.30, 0.96), (0.02, 1)], 28)
        f.lathe("rubber", a + back * 0.455, a + back * 0.485, [(0.075, 0), (0.075, 0.6), (0.05, 1)], 20)
    n = len(line)
    ahead = lambda i: (line[min(i + 1, n - 1)] - line[max(i - 1, 0)]).normalized()
    outboard = lambda i: UP.cross(ahead(i)).normalized() * -1
    for rise, wide in ((-0.02, 0.085),):
        rows = [[line[i] + outboard(i) * (FAT * math.cos(a) + 0.016) + UP * FAT * math.sin(a) for i in range(n)] for a in np.linspace(rise - wide / FAT, rise + wide / FAT, 5)]
        rows = [[p - outboard(i) * 0.020 for i, p in enumerate(rows[0])], *rows, [p - outboard(i) * 0.020 for i, p in enumerate(rows[-1])]]
        sheet("rubber", rows, (0, 0, COLLAR))
    for i in (3, 7, 13, 18, 24, *(n - 1 - k for k in (3, 7, 13, 18, 24))):
        f.torus("orange", line[i], ahead(i), FAT + 0.002, 0.007, 36, 6)
    grips = [i for i in range(1, n - 1, 3) if abs(line[i].x - BOW) > 0.12]
    for side in SIDES:
        mine = [i for i in grips if line[i].y * side > 0]
        for i, j in zip(mine, mine[1:]):
            on = lambda k, a, off=0.012: line[k] + outboard(k) * ((FAT + off) * math.cos(a)) + UP * ((FAT + off) * math.sin(a))
            mid = (i + j) // 2
            f.cable("rope", [on(i, 0.72), on(mid, 0.52, 0.030), on(j, 0.72)], 0.0095, 7, 8)
            f.lathe("rubber", on(i, 0.72, -0.006), on(i, 0.72, 0.024), [(0.040, 0), (0.038, 0.4), (0.022, 0.8), (0.018, 1)], 18)
        for x in (-1.55, 0.95):
            k = min((i for i in range(n) if line[i].y * side > 0), key=lambda i: abs(line[i].x - x))
            rows = [[line[k] + ahead(k) * d + outboard(k) * ((FAT + 0.003) * math.cos(a)) + UP * ((FAT + 0.003) * math.sin(a)) for d in (-0.16, 0.16)] for a in np.linspace(0.62, 1.45, 8)]
            sheet("letters", rows, line[k])
        p = V((-0.55, side * (BEAM + 0.017), COLLAR - 0.02))
        lettering_on("letters", "RESCUE", p + V((0, side * (FAT + 0.001), 0)), (-side, 0, 0), UP, 0.115, 0.002, "Arial Bold.ttf")


def shell():
    """a deep V bottom with a chine and two spray strakes a side"""
    along = [STERN + 0.05 + (BOW - 0.05 - STERN) * (1 - (1 - k / 30) ** 1.35) for k in range(31)]
    rise = lambda x: 0.56 * max((x - 0.2) / (BOW - 0.2), 0) ** 2.4
    for side in SIDES:
        rows = []
        for u, h in ((0, 0), (0.30, 0.095), (0.315, 0.085), (0.335, 0.105), (0.62, 0.205), (0.635, 0.195), (0.655, 0.215), (0.90, 0.32), (0.93, 0.318), (0.97, 0.36), (1.0, 0.60)):
            rows.append([V((x, side * u * 0.76 * max(taper(x), 0.0) ** 0.70, KEEL + rise(x) + h * (1 - 0.35 * max((x - 0.2) / (BOW - 0.2), 0) ** 2))) for x in along])
        sheet("grey", rows, (0, 0, 2.2))
    f.tube("rubber", [V((x, 0, KEEL + rise(x) - 0.006)) for x in along], 0.020, 10)
    edge = [V((STERN + 0.05, y, z)) for y, z in ((-0.76, KEEL + 0.60), (-0.74, KEEL + 0.36), (0, KEEL), (0.74, KEEL + 0.36), (0.76, KEEL + 0.60))]
    panel("grey", edge, (-1, 0, 0))
    panel("grey", [p + V((0.05, 0, 0)) for p in edge], (1, 0, 0))
    floor = [V((x, 0.74 * max(taper(x), 0.0) ** 0.66)) for x in along]
    flat("sundeck", [*floor, *(V((p.x, -p.y)) for p in floor[-2::-1])], DECK)
    for x in stations(-1.9, 1.5, 0.34):
        w = 0.60 * max(taper(x), 0.0) ** 0.66
        f.box("rubber", (x, 0, DECK + 0.003), (0.022, 2 * w, 0.006), 0.002, 1)


def console():
    with f.wall((-0.02, -0.33, DECK), (1, 0, 0), UP):
        f.prism("white", [(-0.26, 0), (0.30, 0), (0.36, 0.44), (0.22, 0.72), (-0.05, 0.80), (-0.26, 0.66)], -0.66, 0, 0.035, 4)
    f.box("rubber", (0.02, 0, DECK + 0.02), (0.66, 0.72, 0.05), 0.015, 1)
    with f.wall((-0.155, 0, DECK + 0.735), (0, -1, 0), V((0.21, 0, 0.14))):
        f.box("canvas", (0, 0, 0.002), (0.56, 0.20, 0.012), 0.004, 1)
        for x in (-0.19, -0.07):
            f.lathe("steel", (x, 0.02, 0.006), (x, 0.02, 0.020), [(0.050, 0), (0.050, 0.6), (0.044, 1)], 28)
            f.lathe("iron", (x, 0.02, 0.012), (x, 0.02, 0.0205), [(0.043, 0), (0.043, 1)], 28)
            f.box("letters", (x + 0.012, 0.030, 0.0212), (0.003, 0.034, 0.001), 0.0004, 1)
        for x in (0.04, 0.09, 0.14):
            f.box("rubber", (x, 0.03, 0.012), (0.026, 0.045, 0.016), 0.005, 1)
        f.box("red", (0.21, 0.03, 0.014), (0.030, 0.030, 0.020), 0.008, 2)
    hub, axis = V((-0.30, 0, DECK + 0.70)), V((-0.82, 0, 0.57)).normalized()
    f.rod("steel", hub - axis * 0.14, hub, 0.018, 14)
    f.torus("rubber", hub, axis, 0.150, 0.014, 40, 12)
    f.lathe("rubber", hub - axis * 0.02, hub + axis * 0.02, [(0.034, 0), (0.038, 0.5), (0.026, 1)], 20)
    across = V((0, 1, 0))
    over = axis.cross(across)
    for a in (math.pi / 2, math.pi * 7 / 6, math.pi * 11 / 6):
        f.rod("steel", hub, hub + (across * math.cos(a) + over * math.sin(a)) * 0.148, 0.007, 10)
    rail = f.curve([(0.18, 0.29, DECK + 0.70), (0.13, 0.29, DECK + 0.98), (0.06, 0.24, DECK + 1.06), (0.06, -0.24, DECK + 1.06), (0.13, -0.29, DECK + 0.98), (0.18, -0.29, DECK + 0.70)], 7)
    f.tube("steel", rail, 0.0145, 12)
    glass = [[V((0.185 + 0.03 * math.cos(math.pi * u / 2) - lean, 0.275 * u, DECK + h)) for u in np.linspace(-1, 1, 11)] for h, lean in ((0.72, 0), (0.97, 0.06))]
    sheet("clear", glass, (-1, 0, DECK + 0.8))
    f.tube("rubber", glass[1], 0.007, 8)
    lever = V((-0.10, -0.36, DECK + 0.60))
    f.box("canvas", lever, (0.12, 0.07, 0.15), 0.02, 2)
    f.rod("steel", lever + V((0, -0.03, 0.02)), lever + V((0.05, -0.05, 0.20)), 0.008, 10)
    f.lathe("rubber", lever + V((0.05, -0.075, 0.20)), lever + V((0.05, 0.005, 0.20)), [(0.014, 0), (0.021, 0.2), (0.021, 0.8), (0.014, 1)], 18)


def seat():
    x = -0.86
    with f.wall((x, -0.17, DECK), (1, 0, 0), UP):
        f.prism("white", [(-0.40, 0), (0.42, 0), (0.36, 0.40), (-0.40, 0.44)], -0.34, 0, 0.03, 3)
    for u, long in ((0.19, 0.38), (-0.21, 0.40)):
        f.box("canvas", (x + u, 0, DECK + 0.475), (long, 0.36, 0.13), 0.055, 4)
        f.box("canvas", (x + u - long / 2 + 0.035, 0, DECK + 0.62), (0.075, 0.32, 0.24), 0.034, 4)
        f.tube("steel", f.curve([(x + u - long / 2 + 0.01, s, DECK + h) for s, h in ((0.17, 0.46), (0.17, 0.70), (0.10, 0.80), (-0.10, 0.80), (-0.17, 0.70), (-0.17, 0.46))], 6), 0.011, 10)


def arch():
    """the self-righting frame over the engine, with its lamp and aerial"""
    foot, top = -1.78, DECK + 1.14
    for x in (foot, foot + 0.30):
        lean = -0.08 if x == foot else -0.26
        f.tube("steel", f.curve([(x, 0.60, DECK + 0.02), (x + lean * 0.6, 0.59, DECK + 0.70), (x + lean, 0.46, top - 0.04), (x + lean, 0.30, top), (x + lean, -0.30, top), (x + lean, -0.46, top - 0.04), (x + lean * 0.6, -0.59, DECK + 0.70), (x, -0.60, DECK + 0.02)], 7), 0.019, 12)
    for s in SIDES:
        f.rod("steel", (foot - 0.045, s * 0.592, DECK + 0.60), (foot + 0.155, s * 0.592, DECK + 0.60), 0.012, 10)
        for x in (foot, foot + 0.30):
            f.lathe("steel", (x, s * 0.60, DECK), (x, s * 0.60, DECK + 0.02), [(0.045, 0), (0.045, 1)], 18)
    f.box("orange", (foot - 0.02, 0, top + 0.02), (0.30, 0.62, 0.10), 0.045, 4)
    f.rod("steel", (foot - 0.02, 0.22, top + 0.06), (foot - 0.02, 0.22, top + 0.15), 0.012, 10)
    f.lathe("litglass", (foot - 0.02, 0.22, top + 0.15), (foot - 0.02, 0.22, top + 0.215), [(0.028, 0), (0.030, 0.6), (0.016, 1)], 18)
    f.lathe("steel", (foot + 0.10, -0.20, top + 0.10), (foot + 0.20, -0.20, top + 0.08), [(0.050, 0), (0.070, 0.5), (0.072, 1)], 22)
    f.lathe("clear", (foot + 0.195, -0.20, top + 0.081), (foot + 0.205, -0.20, top + 0.079), [(0.068, 0), (0.066, 1)], 22)


def outboard():
    x = STERN - 0.20
    shape = lambda z, x0, x1, half: [V((x + (x0 + x1) / 2 + (x1 - x0) / 2 * math.copysign(abs(math.cos(a)) ** 0.62, math.cos(a)), half * math.copysign(abs(math.sin(a)) ** 0.72, math.sin(a)), z)) for a in np.linspace(0, math.tau, 36, endpoint=False)]
    cowl = [(0.98, -0.21, 0.17, 0.135), (1.03, -0.27, 0.20, 0.165), (1.16, -0.30, 0.21, 0.178), (1.34, -0.31, 0.20, 0.175), (1.46, -0.29, 0.17, 0.160), (1.53, -0.25, 0.12, 0.130), (1.56, -0.18, 0.05, 0.080)]
    sheet("canvas", [shape(*row) for row in cowl], (x, 0, 1.25), closed=True)
    panel("canvas", shape(*cowl[-1]), (0, 0, 1))
    sheet("steel", [[p + V(((p.x - x) * 0.010, p.y * 0.022, 0)) for p in shape(z, -0.305, 0.208, 0.1775)] for z in (1.20, 1.245)], (x, 0, 1.22), closed=True)
    for s in SIDES:
        lettering_on("letters", "150", V((x - 0.06, s * 0.180, 1.36)), (-s, 0, 0), UP, 0.075, 0.002, "Arial Bold Italic.ttf")
    leg = [(1.00, -0.16, 0.12, 0.095), (0.86, -0.13, 0.10, 0.070), (0.60, -0.12, 0.10, 0.058), (0.42, -0.14, 0.11, 0.045)]
    sheet("iron", [shape(*row) for row in leg], (x, 0, 0.7), closed=True)
    sheet("iron", [shape(z, a, b, h) for z, a, b, h in ((0.425, -0.30, 0.14, 0.012), (0.44, -0.30, 0.14, 0.095), (0.452, -0.30, 0.13, 0.090), (0.456, -0.28, 0.11, 0.010))], (x, 0, 0.44), closed=True)
    f.lathe("iron", (x + 0.20, 0, 0.30), (x - 0.18, 0, 0.30), [(0.008, 0), (0.040, 0.15), (0.055, 0.4), (0.055, 0.8), (0.045, 1)], 24)
    sheet("iron", [shape(z, a, b, h) for z, a, b, h in ((0.42, -0.10, 0.09, 0.030), (0.30, -0.08, 0.10, 0.026), (0.17, -0.09, 0.03, 0.010))], (x, 0, 0.3), closed=True)
    f.lathe("steel", (x - 0.18, 0, 0.30), (x - 0.30, 0, 0.30), [(0.045, 0), (0.042, 0.7), (0.020, 1)], 20)
    for a in (0.4, 0.4 + math.tau / 3, 0.4 + 2 * math.tau / 3):
        out, round_ = V((0, math.cos(a), math.sin(a))), V((0, -math.sin(a), math.cos(a)))
        rows = [[V((x - 0.235, 0, 0.30)) + out * (0.03 + 0.125 * t) + (round_ * 0.86 + V((0.5, 0, 0))) * (u * 0.075 * math.sin(math.pi * min(0.18 + 0.78 * t, 1)) ** 0.6) for u in np.linspace(-1, 1, 7)] for t in np.linspace(0, 1, 8)]
        for flip in (False, True):
            sheet("steel", rows, (9, 0, 0.3), flip=flip)
    f.box("steel", (x + 0.17, 0, 0.90), (0.10, 0.26, 0.24), 0.02, 2)
    for s in SIDES:
        f.box("steel", (x + 0.235, s * 0.10, 0.90), (0.05, 0.05, 0.30), 0.01, 1)


def cradle():
    for x in (-1.35, 0.95):
        for s in SIDES:
            f.box("yellow", (x, s * 0.52, 0.03), (0.22, 0.30, 0.06), 0.01, 1)
            f.box("yellow", (x, s * 0.52, 0.27), (0.10, 0.09, 0.46), 0.012, 1)
            with f.turned((x, s * 0.40, KEEL + 0.135), "X", s * 19):
                f.box("yellow", (0, 0, -0.045), (0.16, 0.62, 0.05), 0.01, 1)
                f.box("rubber", (0, 0, -0.012), (0.18, 0.60, 0.035), 0.012, 2)
        f.box("yellow", (x, 0, 0.09), (0.09, 1.10, 0.07), 0.01, 1)
    for s in SIDES:
        x = -1.35
        f.cable("canvas", [(x, s * 0.70, COLLAR + 0.21), (x, s * 0.93, COLLAR + 0.165), (x, s * 1.030, COLLAR), (x, s * 0.86, 0.45), (x, s * 0.60, 0.07)], 0.015, 7, 8)


def davit(roof, deep):
    hook = V((-0.05, 0, 2.02))
    for x, y, z in ((-1.48, 0.52, DECK), (-1.48, -0.52, DECK), (1.18, 0.36, DECK + 0.02), (1.18, -0.36, DECK + 0.02)):
        eye = V((x, y, z))
        f.torus("steel", eye + UP * 0.035, (1, 0, 0), 0.030, 0.0085, 20, 8)
        f.lathe("steel", eye - UP * 0.005, eye + UP * 0.010, [(0.045, 0), (0.040, 1)], 16)
        f.rod("canvas", eye + UP * 0.065, hook - UP * 0.03, 0.0115, 10)
    f.torus("steel", hook, (0, 1, 0), 0.055, 0.0125, 28, 10)
    f.tube("steel", [hook + V((0.040 * math.cos(a) - 0.0, 0, 0.082 + 0.045 * math.sin(a))) for a in np.linspace(-2.7, 1.5, 16)], 0.012, 10)
    f.lathe("yellow", hook + UP * 0.125, hook + UP * 0.215, [(0.030, 0), (0.052, 0.15), (0.052, 0.85), (0.035, 1)], 24)
    for y in (-0.03, 0.03):
        f.rod("steel", hook + V((0, y, 0.20)), V((hook.x, y, roof - 0.24)), 0.0065, 8)
    f.box("yellow", (hook.x, 0, roof - 0.045), (0.20, deep, 0.022), 0.004, 1)
    f.box("yellow", (hook.x, 0, roof - 0.115), (0.022, deep, 0.12), 0.004, 1)
    f.box("yellow", (hook.x, 0, roof - 0.180), (0.20, deep, 0.022), 0.004, 1)
    for y in stations(-deep / 2 + 0.2, deep / 2 - 0.2, 0.5):
        f.box("yellow", (hook.x, y, roof - 0.02), (0.26, 0.10, 0.04), 0.006, 1)
    f.box("grey", (hook.x, 0, roof - 0.245), (0.30, 0.22, 0.10), 0.02, 2)
    for x in (-0.115, 0.115):
        for y in (-0.07, 0.07):
            f.lathe("steel", (hook.x + x * 0.55, y, roof - 0.155), (hook.x + x, y, roof - 0.155), [(0.030, 0), (0.030, 0.8), (0.024, 1)], 18)
    f.lathe("grey", (hook.x + 0.15, 0, roof - 0.25), (hook.x + 0.42, 0, roof - 0.25), [(0.065, 0), (0.070, 0.05), (0.070, 0.85), (0.050, 1)], 24)


def rescue_boat(berth_centre, roof, deep):
    with f.frame(Matrix.Translation(berth_centre)):
        for part in (collar, shell, console, seat, arch, outboard, cradle):
            part()
        davit(roof, deep)
