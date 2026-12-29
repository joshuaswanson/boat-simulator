"""The freighter's free-fall lifeboat. Everything is laid out in the boat's own frame: x towards the bow, y up, z to one side."""
from motoryacht_kit import *

LONG_, WIDE_, TALL_, DEEP_ = 9.2, 1.45, 1.46, 1.16
SIDES = (1, -1)
AROUND, ALONG = 104, 96


def lerp(a, b, t):
    return a + (b - a) * t


def step(a, b, x):
    t = min(max((x - a) / (b - a), 0), 1)
    return t * t * (3 - 2 * t)


def fullness(u):
    return max(1 - max(u, 0) ** 3.1, 0) ** 0.54 * (1 - 0.05 * max(-u, 0) ** 5) * (1 - 0.10 * step(0.955, 1.0, -u))


def lift(u):
    return 0.36 * max(u, 0) ** 2.2


def skin(u, a):
    c, s = math.cos(a), math.sin(a)
    full = max(fullness(u), 0.008)
    p, q = (0.60, 0.72) if s > 0 else (0.62, 0.95)
    z = WIDE_ * full * math.copysign(abs(c) ** p, c)
    y = (TALL_ if s > 0 else DEEP_) * (0.32 * full + 0.68 * full ** 1.5) * math.copysign(abs(s) ** q, s)
    band = step(0.40, 0.47, y) * (1 - step(0.93, 1.00, y)) * step(-0.80, -0.775, u) * (1 - step(0.53, 0.56, u))
    crown = step(1.12, 1.24, y) * step(-0.28, -0.25, u) * (1 - step(0.44, 0.47, u))
    return V((u * LONG_ / 2, y + lift(u) - 0.045 * crown, z - math.copysign(0.055 * band, z)))


def seat(u, y, side):
    """a point of the shell at height y, with the frame that lies flat on it"""
    lo, hi = (0.0, math.pi / 2) if y >= 0 else (-math.pi / 2, 0.0)
    for _ in range(40):
        a = (lo + hi) / 2
        lo, hi = (a, hi) if skin(u, a).y - lift(u) < y else (lo, a)
    fore, up = (skin(u + 0.01, a) - skin(u - 0.01, a)).normalized(), (skin(u, a + 0.02) - skin(u, a - 0.02)).normalized()
    p, mirror = skin(u, a), V((1, 1, side))
    return p * mirror, fore * mirror * side, up * mirror


def flat_on(u, y, side):
    p, right, up = seat(u, y, side)
    return f.wall(p, right, (up - right * up.dot(right)).normalized())


def shell():
    us = [-math.cos(math.pi * k / ALONG) for k in range(ALONG + 1)]
    turns = [math.tau * (j + 0.5) / AROUND for j in range(AROUND)]
    rows = [[skin(u, a) for a in turns] for u in us]
    sheet("orange", rows, (0, 0, 0), closed=True)
    order = list(range(AROUND))
    outward = (rows[0][AROUND // 4] - rows[0][0]).cross(rows[0][AROUND // 2] - rows[0][0]).x < 0
    f.add("orange", rows[0], [order if outward else order[::-1]])
    gunwale = [u for u in np.linspace(-0.995, 0.992, 60)]
    belt = [seat(u, 0.015, 1) for u in gunwale]
    for h, r, mat in ((0.0, 0.085, "iron"), (0.115, 0.022, "orange"), (-0.115, 0.022, "orange")):
        for side in SIDES:
            f.tube(mat, [V((p.x, p.y + h * (0.4 + 0.6 * fullness(p.x * 2 / LONG_)), side * (p.z + 0.02))) for p, _, _ in belt], r, 10)
    for side in SIDES:
        f.tube("iron", [V((-LONG_ / 2 - 0.02, 0.0, side * z)) for z in np.linspace(0.62, WIDE_ * 0.86, 5)], 0.085, 10)
    for y, u0, u1 in ((-0.52, -0.9, 0.72), (-0.86, -0.86, 0.60)):
        for side in SIDES:
            f.tube("orange", [seat(u, y * (0.55 + 0.45 * fullness(u)), side)[0] for u in np.linspace(u0, u1, 40)], 0.032, 8)
    f.tube("steel", [V((x, skin(x * 2 / LONG_, -math.pi / 2).y - 0.02, 0)) for x in np.linspace(-4.2, 4.1, 40)], 0.055, 8)


def ports():
    for side in SIDES:
        for u in (-0.70, -0.51, -0.32, -0.13, 0.06, 0.25, 0.43):
            with flat_on(u, 0.70, side):
                f.surround("steel", (0, 0, 0), 0.50, 0.27, 0.11, [(0.0, -0.02), (0.0, 0.022), (0.035, 0.030), (0.052, 0.018), (0.054, -0.02)], 7)
                f.prism("glass", [(p.x, p.y) for p, _ in f.rounded_path(0.51, 0.28, 0.115, 7)], -0.04, 0.010, 0, 1)
                for p, d in f.rounded_path(0.50, 0.27, 0.11, 1):
                    q = p + d * 0.027
                    f.lathe("iron", (q.x, q.y, 0.022), (q.x, q.y, 0.036), [(0.010, 0), (0.009, 0.8), (0.002, 1)], 8)


def markings(lettering_on):
    for side in SIDES:
        for u in (-0.60, -0.36, -0.12, 0.12, 0.36, 0.56):
            with flat_on(u, 0.255, side):
                f.box("white", (0, 0, 0), (0.42, 0.055, 0.014), 0.004, 1)
        for text, u, y, high in (("KESTREL BAY", 0.12, -0.36, 0.27), ("VALLETTA", -0.42, -0.36, 0.17), ("32 PERSONS", -0.72, -0.36, 0.10)):
            p, right, up = seat(u, y, side)
            lettering_on("white", text, p + right.cross(up).normalized() * 0.012, right, up, high, 0.012)
        for u in np.linspace(-0.78, 0.50, 9):
            with flat_on(u, 1.05, side):
                f.box("white", (0, 0, 0), (0.18, 0.05, 0.012), 0.004, 1)


def grab_lines():
    for side in SIDES:
        eyes = [seat(u, -0.17, side) for u in np.linspace(-0.90, 0.80, 14)]
        line = []
        for k, (p, right, up) in enumerate(eyes):
            out = right.cross(up).normalized()
            f.torus("steel", p + out * 0.035, right, 0.035, 0.008, 12, 6)
            f.box("steel", p, (0.07, 0.07, 0.03), 0.006, 1)
            if k < len(eyes) - 1:
                q, r2, u2 = eyes[k + 1]
                far = r2.cross(u2).normalized()
                for t in np.linspace(0, 1, 9)[:-1]:
                    line.append(p.lerp(q, t) + out.lerp(far, t) * 0.055 - V((0, 0.17 * 4 * t * (1 - t), 0)))
        line.append(eyes[-1][0] + eyes[-1][1].cross(eyes[-1][2]).normalized() * 0.055)
        f.tube("rope", line, 0.013, 6)


def roof():
    top = lambda x: skin(x * 2 / LONG_, math.pi / 2).y
    with f.wall((1.15, top(1.15) + 0.01, 0), (1, 0, 0), (0, 0, -1)):
        f.surround("orange", (0, 0, 0), 0.78, 0.78, 0.16, [(0.10, -0.08), (0.08, 0.05), (0.0, 0.06), (-0.02, 0.0)], 6)
        f.prism("orange", [(p.x, p.y) for p, _ in f.rounded_path(0.86, 0.86, 0.18, 6)], 0.062, 0.115, 0.018, 3)
        for y in (-0.26, 0.26):
            f.box("steel", (-0.46, y, 0.085), (0.16, 0.09, 0.03), 0.008, 1)
            f.lathe("steel", (-0.49, y - 0.07, 0.085), (-0.49, y + 0.07, 0.085), [(0.02, 0), (0.02, 1)], 10)
        f.tube("steel", [V((0.26, -0.14, 0.11)), V((0.26, -0.14, 0.17)), V((0.26, 0.14, 0.17)), V((0.26, 0.14, 0.11))], 0.014, 8)
    for x in (-1.35, 2.75):
        for z in (-0.42, 0.42):
            u, a = x * 2 / LONG_, math.pi / 2 - (0.62 if x < 0 else 0.80) * math.copysign(1, z)
            spot = skin(u, a)
            f.box("steel", spot + V((0, 0.0, 0)), (0.34, 0.05, 0.16), 0.01, 1)
            with f.wall(spot + V((0, 0.10, 0)), (1, 0, 0), (0, 1, 0)):
                f.surround("steel", (0, 0, -0.015), 0.09, 0.09, 0.044, [(0.0, 0.0), (0.0, 0.03), (0.055, 0.03), (0.055, 0.0), (0.0, 0.0)], 6)
                f.box("steel", (0, -0.075, 0), (0.17, 0.08, 0.03), 0.006, 1)
    for side in SIDES:
        pipe = [skin(u, math.pi / 2 - side * 0.95) + V((0, 0.055, side * 0.03)) for u in np.linspace(-0.26, 0.72, 30)]
        f.tube("steel", pipe, 0.019, 8)
        for k in range(2, 30, 5):
            f.lathe("steel", pipe[k] - V((0, 0.075, 0)), pipe[k], [(0.026, 0), (0.026, 0.3), (0.010, 0.32), (0.010, 1)], 8)
            f.lathe("bronze", pipe[k], pipe[k] + V((0, 0.05, side * 0.03)), [(0.018, 0), (0.018, 0.5), (0.008, 1)], 8)
    rail = [V((x, top(x) + 0.17, 0)) for x in np.linspace(1.85, 3.5, 12)]
    f.tube("rail", [V((1.80, top(1.8) - 0.02, 0)), *rail, V((3.58, top(3.58) - 0.02, 0))], 0.018, 8)
    f.tube("rail", [V((2.65, top(2.65) - 0.02, 0)), V((2.65, top(2.65) + 0.17, 0))], 0.016, 8)


TOWER = [(0.90, -4.18, -1.62, 0.80), (1.20, -4.16, -1.72, 0.79), (1.46, -4.13, -1.94, 0.775), (1.55, -4.11, -2.04, 0.765), (1.98, -4.01, -2.40, 0.70), (2.09, -3.98, -2.50, 0.68), (2.16, -3.93, -2.57, 0.64), (2.20, -3.82, -2.70, 0.54), (2.215, -3.55, -2.95, 0.30)]


def tower_wall(y):
    (y0, *a), (y1, *b) = next(pair for pair in zip(TOWER, TOWER[1:]) if pair[0][0] <= y <= pair[1][0])
    return [lerp(p, q, (y - y0) / (y1 - y0)) for p, q in zip(a, b)]


def pane(low, high, inset, half_low, half_high):
    """a framed window set in the sloping plane from `low` to `high`"""
    up = (high - low).normalized()
    tall = (high - low).length
    right = inset
    with f.wall((low + high) / 2, right, up):
        ring = [(-half_low, -tall / 2), (half_low, -tall / 2), (half_high, tall / 2), (-half_high, tall / 2)]
        f.prism("iron", ring, -0.02, 0.012, 0.010, 2)
        k = 0.88
        f.prism("glass", [(x - math.copysign(0.028, x), y - math.copysign(0.028, y)) for x, y in ring], 0.0, 0.018, 0.004, 1)


def tower():
    rows = []
    for y, aft, fore, half in TOWER:
        r = min(0.17, half * 0.6)
        rows.append([V(((aft + fore) / 2 + p.x, y, p.y)) for p, _ in f.rounded_path(fore - aft, 2 * half, r, 7)])
    sheet("orange", rows, (-3.0, 1.5, 0), closed=True)
    n = len(rows[-1])
    order = list(range(n))
    up = (rows[-1][n // 4] - rows[-1][0]).cross(rows[-1][n // 2] - rows[-1][0]).y > 0
    f.add("orange", rows[-1], [order if up else order[::-1]])
    base = [V(((-4.18 - 1.62) / 2 + p.x, 0, p.y)) for p, _ in f.rounded_path(2.62, 1.66, 0.2, 7)]
    f.tube("orange", [V((p.x, seat(p.x * 2 / LONG_, 0.9, 1)[0].y * 0 + skin(p.x * 2 / LONG_, math.acos(min((abs(p.z) / (WIDE_ * fullness(p.x * 2 / LONG_))) ** (1 / 0.60), 1))).y + 0.005, p.z)) for p in base], 0.045, 8, closed=True)
    lo, hi = tower_wall(1.60), tower_wall(1.94)
    for z in (-0.40, 0.0, 0.40):
        pane(V((lo[1] + 0.006, 1.60, z)), V((hi[1] + 0.006, 1.94, z * 0.92)), V((0, 0, -1)), 0.17, 0.155)
    pane(V((lo[0] - 0.006, 1.62, 0)), V((hi[0] - 0.006, 1.92, 0)), V((0, 0, 1)), 0.34, 0.31)
    for side in SIDES:
        for x, half in ((-3.62, 0.27), (-2.90, 0.32)):
            pane(V((x, 1.60, side * (lo[2] + 0.004))), V((x - 0.03, 1.93, side * (hi[2] + 0.004))), V((side, 0, 0)), half, half - 0.05)
    crown = 2.2
    f.lathe("white", (-3.62, crown - 0.02, 0.0), (-3.62, crown + 0.17, 0.0), [(0.05, 0), (0.05, 0.45), (0.065, 0.5), (0.065, 0.95), (0.02, 1)], 16)
    f.lathe("steel", (-3.80, crown - 0.03, 0.34), (-3.80, crown + 0.10, 0.34), [(0.035, 0), (0.030, 1)], 12)
    f.tube("iron", [V((-3.80, crown + 0.08, 0.34)), V((-3.83, crown + 0.75, 0.35)), V((-3.90, crown + 1.45, 0.37))], 0.010, 6)
    f.lathe("steel", (-2.92, crown - 0.04, -0.26), (-2.92, crown + 0.12, -0.26), [(0.022, 0), (0.022, 1)], 10)
    f.lathe("steel", (-3.02, crown + 0.19, -0.26), (-2.80, crown + 0.19, -0.26), [(0.02, 0), (0.075, 0.12), (0.095, 0.7), (0.095, 1)], 18)
    f.lathe("glass", (-2.81, crown + 0.19, -0.26), (-2.795, crown + 0.19, -0.26), [(0.088, 0), (0.05, 0.9), (0.001, 1)], 18)
    for side in SIDES:
        f.tube("rail", [V((-3.75, 2.17, side * 0.58)), V((-3.70, 2.27, side * 0.58)), V((-2.80, 2.27, side * 0.56)), V((-2.72, 2.17, side * 0.55))], 0.015, 8)


def stern():
    x = -LONG_ / 2
    with f.wall((x, 0, 0), (0, 0, 1), (0, 1, 0)):
        f.surround("steel", (0, 0.32, 0), 0.92, 1.42, 0.22, [(-0.03, -0.02), (-0.03, 0.035), (0.03, 0.045), (0.07, 0.02), (0.07, -0.02)], 8)
        f.prism("orange", [(p.x, p.y + 0.32) for p, _ in f.rounded_path(0.90, 1.40, 0.21, 8)], 0.0, 0.055, 0.018, 3)
        f.surround("orange", (0, 0.32, 0.05), 0.62, 1.08, 0.16, [(-0.02, -0.01), (0.0, 0.022), (0.03, 0.022), (0.05, -0.01)], 6)
        for y in (-0.14, 0.32, 0.78):
            f.box("steel", (-0.47, y, 0.06), (0.24, 0.10, 0.03), 0.008, 2)
            f.lathe("steel", (-0.53, y - 0.08, 0.075), (-0.53, y + 0.08, 0.075), [(0.022, 0), (0.022, 1)], 12)
        for y in (-0.22, 0.10, 0.54, 0.86):
            f.lathe("steel", (0.40, y, 0.05), (0.40, y, 0.10), [(0.028, 0), (0.028, 1)], 10)
            f.box("steel", (0.46, y, 0.10), (0.17, 0.035, 0.022), 0.007, 2)
        f.torus("steel", (0.10, 0.32, 0.13), (0, 0, 1), 0.13, 0.014, 28, 8)
        f.lathe("steel", (0.10, 0.32, 0.04), (0.10, 0.32, 0.15), [(0.035, 0), (0.025, 0.6), (0.032, 1)], 14)
        for k in range(3):
            with f.turned((0.10, 0.32, 0.13), "Z", 120 * k + 30):
                f.box("steel", (0.065, 0, 0), (0.13, 0.022, 0.012), 0.004, 1)
        f.lathe("glass", (0, 0.80, 0.05), (0, 0.80, 0.082), [(0.10, 0), (0.09, 0.8), (0.001, 1)], 20)
        f.torus("steel", (0, 0.80, 0.066), (0, 0, 1), 0.112, 0.016, 28, 8)
        for z in (-0.72, 0.72):
            f.tube("steel", [V((z, 0.05, 0)), V((z, 0.05, 0.08)), V((z, 0.72, 0.08)), V((z * 0.98, 0.72, 0))], 0.016, 8)
        f.box("steel", (0.0, -0.46, 0.02), (1.3, 0.05, 0.06), 0.01, 1)
    axis = V((x - 0.28, -0.80, 0))
    f.lathe("iron", V((x + 0.35, -0.76, 0)), axis - V((0.13, 0, 0)), [(0.09, 0), (0.06, 0.4), (0.045, 0.7), (0.045, 1)], 16)
    ring = [(0.36, -0.15), (0.385, -0.13), (0.40, 0.0), (0.385, 0.13), (0.365, 0.15), (0.335, 0.11), (0.325, -0.02), (0.345, -0.13), (0.36, -0.15)]
    turns = [math.tau * k / 40 for k in range(40)]
    duct = [[axis + V((d, r * math.sin(t), r * math.cos(t))) for r, d in ring[:-1]] for t in turns]
    f.add("orange", [p for row in duct for p in row], [[i * 8 + k, i * 8 + (k + 1) % 8, (i + 1) % 40 * 8 + (k + 1) % 8, (i + 1) % 40 * 8 + k] for i in range(40) for k in range(8)])
    f.lathe("bronze", axis + V((0.10, 0, 0)), axis - V((0.14, 0, 0)), [(0.055, 0), (0.065, 0.3), (0.055, 0.7), (0.004, 1)], 16)
    for k in range(4):
        blade = []
        for r in np.linspace(0.05, 0.312, 8):
            pitch, chord = math.atan2(0.09, r), 0.075 + 0.10 * math.sin(math.pi * min((r - 0.03) / 0.33, 1)) * 0.9
            t = math.tau * k / 4
            out, across = V((0, math.sin(t), math.cos(t))), V((0, math.cos(t), -math.sin(t)))
            blade.append([axis + out * r + (across * math.cos(pitch) + V((math.sin(pitch), 0, 0))) * chord * (s - 0.5) + V((0.010 * h, 0, 0)) for s, h in ((0, 0), (0.25, 0.8), (0.6, 0.9), (1, 0), (0.6, -0.4), (0.25, -0.4))])
        sheet("bronze", blade, axis + V((0, math.sin(math.tau * k / 4), math.cos(math.tau * k / 4))) * 0.18, closed=True)
    for z in (-0.30, 0.30):
        f.box("orange", axis + V((0.30, 0.27, z)), (0.62, 0.22, 0.05), 0.02, 2)
    f.box("orange", axis + V((0.18, -0.40, 0)), (0.75, 0.06, 0.10), 0.02, 2)
    f.box("steel", axis + V((-0.22, 0, 0)), (0.16, 0.66, 0.035), 0.016, 2)
    f.lathe("steel", axis + V((-0.18, 0.30, 0)), axis + V((-0.18, 0.62, 0)), [(0.03, 0), (0.03, 1)], 12)


def underside(y, z):
    """the shell's height on its lower side at a given breadth"""
    def at(x):
        u = x * 2 / LONG_
        share = min(abs(z) / (WIDE_ * max(fullness(u), 0.01)), 1)
        return skin(u, -math.acos(share ** (1 / 0.62))).y
    return at(y)


def cradle(rail_top, gauge):
    """skates under the hull, the rollers they run on, and the hook that lets go"""
    for side in SIDES:
        z = side * gauge
        xs = np.linspace(-3.9, 2.5, 33)
        tops = [underside(x, gauge) + 0.05 for x in xs]
        low = rail_top + 0.14
        for d in (-0.05, 0.05):
            rows = [[V((x, low, z + d)) for x in xs], [V((x, max(t, low), z + d)) for x, t in zip(xs, tops)]]
            sheet("steel", rows, (0, (low + tops[0]) / 2, z))
        f.box("steel", ((xs[0] + xs[-1]) / 2, low, z), (xs[-1] - xs[0] + 0.1, 0.05, 0.20), 0.015, 2)
        for end in (0, -1):
            tall = tops[end] - low
            f.box("steel", (xs[end], low + tall / 2, z), (0.03, tall, 0.11), 0.005, 1)
        for x in np.linspace(-3.6, 2.2, 8):
            f.lathe("iron", (x, rail_top + 0.06, z - 0.09), (x, rail_top + 0.06, z + 0.09), [(0.02, 0), (0.055, 0.04), (0.055, 0.96), (0.02, 1)], 16)
            for d in (-0.115, 0.115):
                f.box("steel", (x, rail_top + 0.045, z + d), (0.11, 0.13, 0.02), 0.006, 1)
                f.lathe("steel", (x, rail_top + 0.06, z + d * 1.02), (x, rail_top + 0.06, z + d * 1.28), [(0.026, 0), (0.022, 0.9), (0.004, 1)], 6)
            f.box("steel", (x + 0.2, (low + underside(x + 0.2, gauge)) / 2, z), (0.025, max(underside(x + 0.2, gauge) - low, 0.03), 0.19), 0.004, 1)


def lifeboat(lettering_on, rail_top, gauge):
    shell()
    ports()
    markings(lettering_on)
    grab_lines()
    roof()
    tower()
    stern()
    cradle(rail_top, gauge)
