"""Everything within a pilot's reach on the steamboat: the great wheel, stove, bench, pulls, tubes, gauges, lamp and trim, with the steam whistles outside the glass"""
from steamboat_kit import *
from steamboat_lines import PILOT, TEXAS, lerp
from uboat_fittings import bolt_ring, hexhead, nut, swelling

ALONG, ACROSS = V((1, 0, 0)), V((0, 1, 0))


def round_belly(radii, count):
    """smooth lathe rows through (radius, share) pairs"""
    shares, widths = [t for _, t in radii], [r for r, _ in radii]
    slopes = np.gradient(widths, shares)
    rows = []
    for t in np.linspace(shares[0], shares[-1], count):
        k = min(max(np.searchsorted(shares, t) - 1, 0), len(shares) - 2)
        h = shares[k + 1] - shares[k]
        u = (t - shares[k]) / h
        r = (2 * u ** 3 - 3 * u ** 2 + 1) * widths[k] + (u ** 3 - 2 * u ** 2 + u) * h * slopes[k] + (3 * u ** 2 - 2 * u ** 3) * widths[k + 1] + (u ** 3 - u ** 2) * h * slopes[k + 1]
        rows.append((max(r, 0.0002), t))
    return rows


def rosette(mat, at, way, r, screws=3):
    """a turned plate screwed to a surface, with what it carries coming out of its middle"""
    at, way = V(at), V(way).normalized()
    f.lathe(mat, at, at + way * r * 0.42, [(r, 0), (r, 0.14), (r * 0.93, 0.26), (r * 0.55, 0.36), (r * 0.42, 0.55), (r * 0.40, 0.86), (r * 0.30, 1)], 32)
    side = way.orthogonal().normalized()
    for k in range(screws):
        a = math.tau * k / screws + 0.4
        spot = at + (side * math.cos(a) + way.cross(side) * math.sin(a)) * r * 0.75 + way * r * 0.09
        f.lathe(mat, spot, spot + way * r * 0.09, [(r * 0.10, 0), (r * 0.10, 0.5), (r * 0.05, 1)], 10)


def laid_rope(mat, path, r, pitch=0.045, strands=3):
    """strands twisted about one another along a path"""
    path = [V(p) for p in path]
    gone, before = 0.0, path[0]
    side = (path[1] - path[0]).orthogonal().normalized()
    rows = [[] for _ in range(strands)]
    for i, p in enumerate(path):
        way = (path[min(i + 1, len(path) - 1)] - path[max(i - 1, 0)]).normalized()
        side = (side - way * side.dot(way)).normalized()
        over = way.cross(side)
        gone += (p - before).length
        before = p
        for k in range(strands):
            a = math.tau * (gone / pitch + k / strands)
            rows[k].append(p + (side * math.cos(a) + over * math.sin(a)) * r * 0.52)
    for row in rows:
        f.tube(mat, row, r * 0.54, 9)


def finely(points, steps):
    return f.curve([V(p) for p in points], steps)


def pilot_lamp(hook):
    """an oil lamp in its brass harp: smoke bell, opal globe, gallery, wick wheel and font"""
    hook = V(hook)
    rosette("brass", hook, -UP, 0.042)
    f.torus("brass", hook - UP * 0.030, ACROSS, 0.013, 0.0026, 24, 9)
    drop = lambda h: hook - UP * h
    f.torus("brass", drop(0.052), ALONG, 0.012, 0.0024, 24, 9)
    f.lathe("brass", drop(0.062), drop(0.104), [(0.006, 0), (0.009, 0.2), (0.006, 0.4), (0.012, 0.7), (0.006, 1)], 20)
    f.lathe("brass", drop(0.128), drop(0.172), [(0.090, 1), (0.092, 1.02), (0.088, 0.97), (0.070, 0.72), (0.040, 0.40), (0.016, 0.16), (0.008, 0)][::-1], 48)
    for s in SIDES:
        f.tube("brass", finely([drop(0.100), drop(0.108) + ACROSS * s * 0.050, drop(0.160) + ACROSS * s * 0.110, drop(0.300) + ACROSS * s * 0.126, drop(0.430) + ACROSS * s * 0.104, drop(0.478) + ACROSS * s * 0.052], 9), 0.0036, 12)
        f.lathe("brass", drop(0.300) + ACROSS * s * 0.120, drop(0.300) + ACROSS * s * 0.133, [(0.004, 0), (0.0075, 0.3), (0.0075, 0.7), (0.004, 1)], 16)
    f.lathe("lamp", drop(0.192), drop(0.262), [(0.0235, 0), (0.0250, 0.03), (0.0245, 0.3), (0.0260, 1)], 36)
    f.lathe("lamp", drop(0.250), drop(0.392), round_belly([(0.032, 0), (0.060, 0.12), (0.084, 0.34), (0.090, 0.54), (0.080, 0.76), (0.056, 0.94), (0.046, 1)], 24), 48)
    f.torus("brass", drop(0.392), UP, 0.047, 0.0035, 48, 10)
    f.lathe("brass", drop(0.388), drop(0.432), [(0.050, 0), (0.052, 0.12), (0.040, 0.30), (0.030, 0.55), (0.031, 0.80), (0.036, 1)], 40)
    for k in range(20):
        a = math.tau * k / 20
        out = V((math.cos(a), math.sin(a), 0))
        f.lathe("brass", drop(0.392) + out * 0.052, drop(0.376) + out * 0.054, [(0.0022, 0), (0.0032, 0.5), (0.0012, 1)], 8)
    f.rod("brass", drop(0.414), drop(0.414) + ALONG * 0.058, 0.0022, 10)
    f.lathe("brass", drop(0.414) + ALONG * 0.054, drop(0.414) + ALONG * 0.061, [(0.010, 0), (0.0115, 0.2), (0.0115, 0.8), (0.010, 1)], 24)
    f.lathe("brass", drop(0.428), drop(0.512), round_belly([(0.036, 0), (0.060, 0.14), (0.074, 0.36), (0.072, 0.58), (0.050, 0.80), (0.022, 0.93), (0.010, 1)], 22), 48)
    f.torus("brass", drop(0.460), UP, 0.0735, 0.0022, 48, 8)
    f.lathe("brass", drop(0.508), drop(0.532), [(0.010, 0), (0.0065, 0.25), (0.0105, 0.6), (0.004, 0.95), (0.001, 1)], 20)


def bell_pull(top, low, mat):
    """a drawn wire from the ceiling down to a turned handle"""
    top, low = V(top), V(low)
    rosette("brass", top, -UP, 0.024)
    f.rod("brass", top, low + UP * 0.050, 0.0021, 10)
    f.torus("brass", low + UP * 0.041, ALONG, 0.0088, 0.0019, 24, 9)
    f.lathe("brass", low + UP * 0.050, low + UP * 0.062, [(0.0022, 0), (0.0046, 0.2), (0.0046, 0.7), (0.0022, 1)], 14)
    f.lathe("brass", low + UP * 0.034, low + UP * 0.014, [(0.0030, 0), (0.0075, 0.2), (0.0125, 0.55), (0.0125, 0.85), (0.0110, 1)], 26)
    f.lathe(mat, low + UP * 0.016, low - UP * 0.096, round_belly([(0.0112, 0), (0.0168, 0.10), (0.0128, 0.20), (0.0150, 0.32), (0.0255, 0.62), (0.0262, 0.76), (0.0190, 0.91), (0.0040, 1)], 28), 32)
    f.torus("brass", low - UP * 0.0085, UP, 0.0130, 0.0016, 30, 8)
    f.lathe("brass", low - UP * 0.094, low - UP * 0.103, [(0.0062, 0), (0.0066, 0.3), (0.0040, 0.8), (0.0008, 1)], 16)


def whistle_rope(top, low):
    top, low = V(top), V(low)
    rosette("brass", top, -UP, 0.036)
    path = finely([top - UP * 0.004, top - UP * 0.16 + V((-0.006, 0.004, 0)), low + UP * 0.20 + V((-0.004, 0.005, 0)), low], 34)
    laid_rope("cord", path, 0.0105)
    for k in range(9):
        f.torus("cord", low + UP * (0.012 + 0.0042 * k), UP, 0.0112, 0.0023, 26, 7)
    f.lathe("brass", low + UP * 0.010, low - UP * 0.010, [(0.0112, 0), (0.0145, 0.15), (0.0145, 0.8), (0.0125, 1)], 28)
    f.lathe("walnut", low - UP * 0.008, low - UP * 0.170, round_belly([(0.0125, 0), (0.0200, 0.09), (0.0150, 0.18), (0.0175, 0.30), (0.0265, 0.56), (0.0290, 0.74), (0.0215, 0.92), (0.0060, 1)], 34), 36)
    for h in (0.034, 0.128):
        f.torus("brass", low - UP * h, UP, 0.0150 if h < 0.1 else 0.0284, 0.0017, 34, 8)


def speaking_tube(x, y, s, wall):
    """a voice pipe up from the engine room with a rolled bell mouth, strapped back to the panelling"""
    rosette("brass", (x, y, PILOT), UP, 0.072, 4)
    tube = finely([(x, y, PILOT), (x, y, PILOT + 0.55), (x, y, PILOT + 1.02), (x - 0.03, y - s * 0.010, PILOT + 1.24), (x - 0.115, y - s * 0.040, PILOT + 1.375), (x - 0.20, y - s * 0.066, PILOT + 1.425)], 12)
    f.tube("brass", tube, 0.0235, 32)
    for h in (0.46, 1.03):
        f.lathe("brass", (x, y, PILOT + h - 0.022), (x, y, PILOT + h + 0.022), [(0.0240, 0), (0.0300, 0.08), (0.0310, 0.30), (0.0275, 0.42), (0.0275, 0.58), (0.0310, 0.70), (0.0300, 0.92), (0.0240, 1)], 36)
    for h in (0.24, 0.78):
        f.lathe("brass", (x, y, PILOT + h - 0.012), (x, y, PILOT + h + 0.012), [(0.0238, 0), (0.0275, 0.08), (0.0275, 0.92), (0.0238, 1)], 32)
        f.rod("brass", (x + 0.026, y, PILOT + h), (wall, y, PILOT + h), 0.0068, 16)
        rosette("brass", (wall, y, PILOT + h), -ALONG, 0.030)
    way = (tube[-1] - tube[-2]).normalized()
    mouth = [(0.0238, 0), (0.0290, 0.02), (0.0290, 0.10), (0.0250, 0.13), (0.0262, 0.28), (0.0310, 0.48), (0.0420, 0.68), (0.0590, 0.86), (0.0760, 0.965), (0.0800, 0.985), (0.0818, 1.0), (0.0800, 1.012), (0.0765, 1.004), (0.0580, 0.90), (0.0400, 0.72), (0.0270, 0.50), (0.0215, 0.28), (0.0200, 0.12), (0.0005, 0.11)]
    f.lathe("brass", tube[-1] - way * 0.03, tube[-1] + way * 0.125, mouth, 56)
    over = way.cross(UP).normalized()
    ear = tube[-1] - way * 0.018 - way.cross(over).normalized() * 0.027
    f.torus("brass", ear, over, 0.0065, 0.0016, 18, 7)
    hang = [ear + V((0.004 * math.sin(3 * t), 0.003 * math.sin(5 * t), -0.0095 * k)) for k, t in enumerate(np.linspace(0, 2, 15))]
    for k, (p, q) in enumerate(zip(hang, hang[1:])):
        f.torus("brass", p.lerp(q, 0.5), ALONG if k % 2 else ACROSS, 0.0056, 0.0011, 14, 6, 0.62 if k % 2 else 1)
    end = hang[-1]
    f.lathe("walnut", end - UP * 0.004, end - UP * 0.050, [(0.004, 0), (0.0155, 0.10), (0.0165, 0.24), (0.0165, 0.38), (0.0215, 0.44), (0.0225, 0.50), (0.0215, 0.56), (0.0190, 0.62), (0.0170, 0.97), (0.0150, 1)], 28)


def hand(turn, long, wide, h):
    """a blued hand: a tapering blade with a counterweight behind its boss"""
    with f.turned((0, 0, h), "Z", turn):
        f.prism("ink", [(-long * 0.24, -wide * 0.55), (-long * 0.12, -wide * 0.35), (0, -wide * 0.42), (long * 0.62, -wide * 0.60), (long, 0), (long * 0.62, wide * 0.60), (0, wide * 0.42), (-long * 0.12, wide * 0.35), (-long * 0.24, wide * 0.55)], 0, 0.0012, 0.0002, 1)


def instrument(at, words):
    """a brass-cased clock or steam gauge screwed to the panelling"""
    with f.wall(at, (0, -1, 0), UP):
        f.lathe("walnut", (0, 0, 0), (0, 0, 0.018), [(0.196, 0), (0.196, 0.35), (0.190, 0.75), (0.180, 1)], 72)
        f.lathe("brass", (0, 0, 0.016), (0, 0, 0.072), [(0.166, 0), (0.172, 0.05), (0.172, 0.16), (0.163, 0.24), (0.163, 0.56), (0.171, 0.64), (0.173, 0.78), (0.168, 0.92), (0.157, 1.0), (0.148, 0.97), (0.144, 0.86), (0.143, 0.70)], 72)
        f.lathe("dial", (0, 0, 0.020), (0, 0, 0.056), [(0.1445, 0), (0.1445, 1)], 72)
        for k in range(6):
            a = math.tau * (k + 0.5) / 6
            f.lathe("brass", (0.183 * math.cos(a), 0.183 * math.sin(a), 0.016), (0.183 * math.cos(a), 0.183 * math.sin(a), 0.0215), [(0.0052, 0), (0.0052, 0.4), (0.0026, 1)], 12)
        clock, face = words == "CLOCK", 0.0562
        sweep = [90 - 360 * k / 60 for k in range(60)] if clock else [225 - 270 * k / 50 for k in range(51)]
        for k, turn in enumerate(sweep):
            a, major = math.radians(turn), k % 5 == 0
            r = 0.1290 if major else 0.1325
            with f.turned((r * math.cos(a), r * math.sin(a), face), "Z", turn):
                f.box("ink", (0, 0, 0), (0.016 if major else 0.009, 0.0034 if major else 0.0014, 0.0008), 0.0002, 1)
        for r in (0.1375, 0.1385):
            f.torus("ink", (0, 0, face), (0, 0, 1), r, 0.0005, 72, 4)
        if clock:
            for k, numeral in enumerate(("XII", "I", "II", "III", "IIII", "V", "VI", "VII", "VIII", "IX", "X", "XI")):
                turn = -30 * k
                a = math.radians(90 + turn)
                with f.turned((0.103 * math.cos(a), 0.103 * math.sin(a), face), "Z", turn):
                    lettering(numeral, 0.026, 0.0004, "ink", "Times New Roman Bold.ttf", painted=True)
            hand(90 - 304, 0.068, 0.0120, face + 0.0022)
            hand(90 - 48, 0.112, 0.0085, face + 0.0044)
        else:
            for k in range(0, 11, 2):
                a = math.radians(225 - 27 * k)
                with f.turned((0.100 * math.cos(a), 0.100 * math.sin(a), face)):
                    lettering(str(20 * k), 0.020, 0.0004, "ink", "Times New Roman Bold.ttf", painted=True)
            with f.turned((0, -0.052, face)):
                lettering("STEAM", 0.018, 0.0004, "ink", "Georgia Bold.ttf", painted=True)
            with f.turned((0, -0.076, face)):
                lettering("LBS. PER SQ. IN.", 0.0092, 0.0004, "ink", "Georgia.ttf", painted=True)
            hand(225 - 27 * 6.9, 0.112, 0.0085, face + 0.0030)
        f.lathe("brass", (0, 0, face), (0, 0, face + 0.0105), [(0.0100, 0), (0.0100, 0.55), (0.0070, 0.85), (0.0010, 1)], 28)
    if words != "CLOCK":
        at = V(at) + V((-0.045, 0, 0))
        pipe = finely([at - UP * 0.165, at - UP * 0.215, at - UP * 0.260 + V((0, 0.030, 0)), at - UP * 0.300, at - UP * 0.260 - V((0, 0.030, 0)), at - UP * 0.225 + V((-0.012, 0.004, 0)), at - UP * 0.300 + V((-0.014, 0.004, 0)), V((at.x - 0.014, at.y + 0.004, PILOT))], 9)
        f.tube("brass", pipe, 0.0065, 16)
        f.lathe("brass", at - UP * 0.160, at - UP * 0.192, [(0.0125, 0), (0.0125, 0.8), (0.0085, 1)], 6)


def stove(at, top):
    """a cast-iron pot-bellied stove on its zinc hearth, with a jointed pipe through the roof"""
    at = V(at)
    up = lambda h: at + UP * h
    f.box("iron", up(0.006), (0.74, 0.66, 0.012), 0.004, 2)
    for k in range(4):
        a = math.tau * (k + 0.5) / 4
        out = V((math.cos(a), math.sin(a), 0))
        path = finely([up(0.150) + out * 0.125, up(0.140) + out * 0.185, up(0.090) + out * 0.212, up(0.045) + out * 0.205, up(0.018) + out * 0.232], 6)
        n = len(path)
        swelling("iron", path, [0.022 - 0.010 * math.sin(math.pi * i / (n - 1)) for i in range(n)], 14)
        f.lathe("iron", path[-1] + UP * 0.008, V((path[-1].x, path[-1].y, at.z + 0.012)), [(0.016, 0), (0.028, 0.5), (0.028, 1)], 18)
    f.lathe("iron", up(0.125), up(0.265), [(0.150, 0), (0.196, 0.03), (0.204, 0.08), (0.204, 0.16), (0.190, 0.22), (0.186, 0.70), (0.198, 0.78), (0.206, 0.86), (0.206, 0.95), (0.196, 1)], 64)
    f.lathe("iron", up(0.262), up(0.720), round_belly([(0.176, 0), (0.205, 0.10), (0.243, 0.32), (0.250, 0.50), (0.234, 0.70), (0.196, 0.90), (0.180, 1)], 30), 64)
    for h, r in ((0.375, 0.2385), (0.505, 0.2505), (0.615, 0.2265)):
        f.torus("iron", up(h), UP, r, 0.0062, 64, 10)
    f.lathe("iron", up(0.715), up(0.800), [(0.180, 0), (0.208, 0.10), (0.216, 0.22), (0.216, 0.34), (0.200, 0.44), (0.196, 0.58), (0.150, 0.80), (0.098, 0.94), (0.080, 1)], 64)
    f.torus("brass", up(0.655), UP, 0.262, 0.0065, 72, 12)
    for k in range(5):
        a = math.tau * k / 5 + 0.62
        out = V((math.cos(a), math.sin(a), 0))
        f.rod("iron", up(0.655) + out * 0.205, up(0.655) + out * 0.262, 0.0050, 10)
        f.lathe("brass", up(0.655) + out * 0.254, up(0.655) + out * 0.274, [(0.004, 0), (0.0105, 0.3), (0.0105, 0.7), (0.004, 1)], 16)
    face = lambda h, r, a: up(h) + V((r * math.cos(a), r * math.sin(a), 0))
    def skin_at(h):
        shares = [(0.176, 0.262), (0.205, 0.308), (0.243, 0.409), (0.250, 0.491), (0.234, 0.583), (0.196, 0.674), (0.180, 0.720)]
        return float(np.interp(h, [s for _, s in shares], [r for r, _ in shares]))
    def plate_on(mat, low, high, half, out, middle=-0.55):
        """a casting that follows the belly, standing `out` from it"""
        across, tall = np.linspace(-half, half, 17), np.linspace(low, high, 13)
        front = [[face(h, skin_at(h) + out, middle + q) for q in across] for h in tall]
        back = [[face(h, skin_at(h) - 0.004, middle + q) for q in across] for h in tall]
        rim = lambda g: g[0] + [r[-1] for r in g[1:-1]] + g[-1][::-1] + [r[0] for r in g[1:-1]][::-1]
        sheet(mat, front, up((low + high) / 2))
        sheet(mat, [rim(front), rim(back)], up((low + high) / 2), closed=True)
    plate_on("iron", 0.392, 0.598, 0.45, 0.012)
    for k in range(3):
        plate_on("fire", 0.455, 0.545, 0.085, 0.0128, -0.55 + 0.23 * (k - 1))
        for q in (-0.03, 0.03):
            path = [face(h, skin_at(h) + 0.0150, -0.55 + 0.23 * (k - 1) + q) for h in np.linspace(0.450, 0.550, 7)]
            f.tube("iron", path, 0.0028, 8)
    for h in (0.420, 0.570):
        f.rod("iron", face(h - 0.022, skin_at(h) + 0.016, -1.02), face(h + 0.022, skin_at(h) + 0.016, -1.02), 0.0085, 16)
    catch = face(0.500, skin_at(0.5) + 0.014, -0.13)
    out = V((math.cos(-0.13), math.sin(-0.13), 0))
    f.rod("iron", catch - out * 0.006, catch + out * 0.030, 0.0055, 14)
    for k in range(9):
        a, b = catch + out * (0.026 + 0.0065 * k), 0.0135
        f.torus("brass", a, out, b * (0.72 + 0.28 * math.sin(math.pi * (k + 0.5) / 9)), 0.0030, 22, 7)
    f.rod("iron", catch, catch + out * 0.090, 0.0060, 12)
    with f.wall(face(0.195, 0.1870, -0.55), (math.sin(0.55), math.cos(0.55), 0), UP):
        f.box("iron", (0, 0, 0.004), (0.170, 0.066, 0.020), 0.004, 2)
        for k in range(5):
            f.box("void", (-0.052 + 0.026 * k, 0, 0.0142), (0.011, 0.040, 0.0016), 0.0006, 1)
        f.lathe("brass", (0, 0.024, 0.012), (0, 0.024, 0.032), [(0.004, 0), (0.004, 0.4), (0.0085, 0.6), (0.0085, 0.9), (0.004, 1)], 18)
    r, x, y = 0.062, at.x, at.y
    f.lathe("iron", up(0.795), (x, y, top + 1.0), [(r, 0), (r, 1)], 48)
    for h in (0.815, 1.24, 1.68, 2.12):
        f.lathe("iron", up(h), up(h + 0.040), [(r, 0), (r + 0.0042, 0.05), (r + 0.0046, 0.5), (r + 0.0042, 0.95), (r, 1)], 48)
        for k in range(3):
            a = math.tau * k / 3 + 0.5
            out = V((math.cos(a), math.sin(a), 0))
            f.lathe("iron", up(h + 0.020) + out * (r + 0.004), up(h + 0.020) + out * (r + 0.0085), [(0.0052, 0), (0.0046, 0.5), (0.0016, 1)], 10)
    f.rod("iron", up(1.05) - ACROSS * (r + 0.020), up(1.05) + ACROSS * (r + 0.020), 0.0050, 12)
    f.tube("iron", [up(1.05) - ACROSS * (r + 0.036) + V((0.021 * math.cos(a), 0, 0.021 * math.sin(a))) for a in np.linspace(0, math.tau, 26)[:-1]], 0.0034, 8, closed=True)
    f.rod("iron", up(1.05) - ACROSS * (r + 0.014), up(1.05) - ACROSS * (r + 0.036) + UP * 0.0, 0.0044, 10)
    f.lathe("iron", (x, y, top), (x, y, top - 0.030), [(0.128, 0), (0.128, 0.12), (0.118, 0.24), (0.082, 0.55), (0.068, 1), (r, 1)], 56)
    f.lathe("iron", (x, y, top + 0.98), (x, y, top + 1.16), [(0.065, 0), (0.12, 0.2), (0.13, 0.5), (0.01, 1)], 32)


def scuttle(at):
    """a brass coal scuttle, half full"""
    at = V(at)
    f.lathe("brass", at, at + UP * 0.27, [(0.085, 0), (0.090, 0.03), (0.080, 0.08), (0.092, 0.14), (0.120, 0.55), (0.142, 0.95), (0.147, 0.98), (0.147, 1.0), (0.140, 1.0), (0.118, 0.60), (0.001, 0.58)], 48)
    for h in (0.075, 0.185):
        f.torus("brass", at + UP * h, UP, 0.0985 if h < 0.1 else 0.1265, 0.0030, 48, 8)
    f.tube("brass", finely([at + V((0, 0.147, 0.235)), at + V((0, 0.135, 0.36)), at + V((0, 0, 0.445)), at + V((0, -0.135, 0.36)), at + V((0, -0.147, 0.235))], 10), 0.0046, 12)
    f.lathe("walnut", at + V((0, 0.050, 0.436)), at + V((0, -0.050, 0.436)), [(0.007, 0), (0.0125, 0.12), (0.0140, 0.5), (0.0125, 0.88), (0.007, 1)], 22)
    rng = random.Random(4)
    for k in range(34):
        a, r = rng.uniform(0, math.tau), 0.098 * math.sqrt(rng.random())
        p, big = at + V((r * math.cos(a), r * math.sin(a), 0.172 + 0.040 * (1 - (r / 0.10) ** 2) + rng.uniform(-0.008, 0.010))), rng.uniform(0.018, 0.030)
        lump = [V((rng.gauss(0, 1), rng.gauss(0, 1), rng.gauss(0, 1))).normalized() * big * rng.uniform(0.75, 1.1) for _ in range(12)]
        bm = bmesh.new()
        for v in lump:
            bm.verts.new(p + v)
        hull = bmesh.ops.convex_hull(bm, input=bm.verts)
        bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context="VERTS")
        f.take("coal", bm)


def spittoon(at):
    f.lathe("brass", at, V(at) + UP * 0.150, round_belly([(0.075, 0), (0.092, 0.08), (0.106, 0.28), (0.092, 0.50), (0.056, 0.68), (0.074, 0.84), (0.118, 1)], 30) + [(0.114, 1.012), (0.070, 0.85), (0.050, 0.68), (0.001, 0.50)], 56)


def bench(x, y, deep, wide):
    """a panelled locker with a buttoned leather cushion"""
    f.box("walnut", (x, y, PILOT + 0.045), (deep - 0.05, wide - 0.05, 0.09), 0.004, 2)
    f.box("walnut", (x, y, PILOT + 0.245), (deep, wide, 0.31), 0.006, 2)
    f.box("walnut", (x, y, PILOT + 0.420), (deep + 0.035, wide + 0.035, 0.040), 0.012, 4)
    for k in range(3):
        with f.wall((x + deep / 2, y + wide * (k - 1) / 3.05, PILOT + 0.245), (0, 1, 0), UP):
            raised_panel(wide / 3.6, 0.225)
    top, tall, rows, columns = PILOT + 0.438, 0.115, 57, 97
    buttons = [(u, v) for i, u in enumerate((-0.60, 0.0, 0.60)) for v in (np.linspace(-0.80, 0.80, 5) if i != 1 else np.linspace(-0.60, 0.60, 4))]
    def height(u, v):
        edge = (1 - abs(u) ** 7) ** 0.30 * (1 - abs(v) ** 11) ** 0.30
        near = sorted((math.hypot((u - a) * deep / 2, (v - b) * wide / 2), a, b) for a, b in buttons)
        dimple = 0.034 * math.exp(-(near[0][0] / 0.036) ** 1.25)
        (d1, a1, b1), (d2, a2, b2) = near[0], near[1]
        gap = math.hypot((a1 - a2) * deep / 2, (b1 - b2) * wide / 2)
        aside = abs((a2 - a1) * deep / 2 * ((v - b1) * wide / 2) - (b2 - b1) * wide / 2 * ((u - a1) * deep / 2)) / gap
        return top + tall * max(edge, 0) - dimple - 0.012 * math.exp(-(aside / 0.011) ** 2) * (1 if d2 < gap * 1.02 else 0)
    grid = [[V((x + u * (deep / 2 + 0.006 * (1 - u * u)), y + v * wide / 2, height(u, v))) for v in np.sin(np.linspace(-1, 1, columns) * math.pi / 2)] for u in np.sin(np.linspace(-1, 1, rows) * math.pi / 2)]
    sheet("leather", grid, (x, y, PILOT))
    for u, v in buttons:
        p = V((x + u * deep / 2, y + v * wide / 2, height(u, v)))
        f.lathe("leather", p - UP * 0.004, p + UP * 0.0085, [(0.0135, 0), (0.0140, 0.3), (0.0110, 0.75), (0.0010, 1)], 22)
    edge = [p for p, _ in f.rounded_path(deep + 0.004, wide + 0.004, 0.016, 5)]
    f.tube("leather", [V((x, y, top + 0.005)) + p for p in edge], 0.0062, 10, closed=True)


def raised_panel(w, h):
    """a fielded panel standing in the current wall frame"""
    f.surround("moulding", (0, 0, 0), w, h, 0.004, [(0.024, -0.004), (0.024, 0.010), (0.019, 0.021), (0.011, 0.025), (0.005, 0.021), (0.002, 0.012), (-0.004, 0.009), (-0.008, 0.0015)], 2)
    f.surround("walnut", (0, 0, 0), w, h, 0.004, [(-0.007, -0.004), (-0.012, 0.0015), (-0.020, 0.0020), (-0.058, 0.0165), (-0.060, 0.0195), (-0.063, 0.0205)], 2)
    f.box("walnut", (0, 0, 0.009), (w - 0.124, h - 0.124, 0.023), 0.002, 1)


def panelling(a, b, half, sill):
    """fielded wainscot round the inside of the house, with a skirting and a moulded cap"""
    tall, middle = sill - PILOT, (PILOT + sill) / 2 + 0.02
    def run_of(start, end, count):
        start, end = V(start), V(end)
        way = (end - start).normalized()
        within = UP.cross(way)
        long = (end - start).length
        mid = (start + end) / 2
        size = lambda thick, high: (abs(way.x) * long + abs(within.x) * thick, abs(way.y) * long + abs(within.y) * thick, high)
        f.box("walnut", mid + UP * middle, size(0.05, tall - 0.06), 0.003, 1)
        for out, low, high in ((0.034, 0.0, 0.115), (0.029, 0.113, 0.128), (0.036, tall - 0.088, tall - 0.052)):
            f.box("moulding", mid + within * out / 2 + UP * (PILOT + (low + high) / 2), size(0.05 + out, high - low), 0.006, 3)
        for k in range(count):
            spot = start.lerp(end, (k + 0.5) / count) + within * 0.025 + UP * middle
            with f.wall(spot, way, UP):
                raised_panel(long / count - 0.115, tall - 0.33)
    inset = 0.09
    run_of((b - inset, half - inset, 0), (a + inset, half - inset, 0), 6)
    run_of((a + inset, -half + inset, 0), (b - inset, -half + inset, 0), 6)
    run_of((b - inset, -half + inset, 0), (b - inset, half - inset, 0), 3)
    run_of((a + inset, half - inset, 0), (a + inset, 0.43, 0), 2)
    run_of((a + inset, -0.43, 0), (a + inset, -half + inset, 0), 2)


def sash_posts(uprights, half, a, b, sill, head):
    for x, y in uprights:
        corner = abs(y) == half and x in (a, b)
        w, tall = 0.12 if corner else 0.055, head - sill
        f.box("white", (x, y, (sill + head) / 2), (w, w, tall + 0.1), 0.006, 3)
        for h, high, more in ((sill + 0.040, 0.055, 0.026), (sill + 0.074, 0.016, 0.014), (head - 0.040, 0.050, 0.026), (head - 0.072, 0.016, 0.014)):
            f.box("white", (x, y, h), (w + more, w + more, high), 0.005, 3)
        if not corner:
            lies = V((1, 0, 0)) if abs(y) == half else V((0, 1, 0))
            for s in SIDES:
                f.box("white", V((x, y, (sill + head) / 2)) + lies * s * (w / 2 + 0.004), (0.014 if lies.x else 0.030, 0.014 if lies.y else 0.030, tall), 0.004, 2)


def sash_bar(mid, way, long, inward):
    size = lambda along_, out, high: (abs(way.x) * along_ + abs(way.y) * out, abs(way.y) * along_ + abs(way.x) * out, high)
    f.box("white", mid, size(long, 0.032, 0.036), 0.006, 3)
    f.box("white", mid, size(long, 0.044, 0.012), 0.004, 2)
    with f.wall(mid + inward * 0.021, way if way.cross(UP).dot(inward) > 0 else -way, UP):
        f.box("brass", (0, 0, 0.002), (0.058, 0.022, 0.004), 0.0015, 2)
        f.lathe("brass", (0, 0, 0.003), (0, 0, 0.014), [(0.0090, 0), (0.0090, 0.5), (0.0060, 1)], 22)
        f.box("brass", (0.017, 0.004, 0.011), (0.044, 0.0085, 0.005), 0.002, 2)
        for s in SIDES:
            f.lathe("brass", (0.023 * s, -0.004, 0.0035), (0.023 * s, -0.004, 0.0058), [(0.0034, 0), (0.0018, 1)], 10)


def turned_drop(spot):
    """one of the turned pendants under the eaves"""
    f.lathe("white", V(spot) + UP * 0.02, V(spot) - UP * 0.215, [(0.036, 0), (0.036, 0.20), (0.039, 0.22), (0.039, 0.27), (0.030, 0.31), (0.016, 0.38), (0.0135, 0.45), (0.0170, 0.52), (0.0250, 0.60), (0.0300, 0.69), (0.0290, 0.77), (0.0215, 0.86), (0.0115, 0.93), (0.0095, 0.955), (0.0105, 0.975), (0.0012, 1)], 18)


def ceiling(a, b, half, head):
    f.box("ceiling", ((a + b) / 2, 0, head - 0.02), (b - a - 0.1, 2 * half - 0.1, 0.03), 0.002, 1)
    for x in np.linspace(a + 0.4, b - 0.4, 6):
        f.box("white", (x, 0, head - 0.075), (0.070, 2 * half - 0.14, 0.085), 0.009, 4)
        for s in SIDES:
            f.box("white", (x + s * 0.037, 0, head - 0.043), (0.018, 2 * half - 0.14, 0.018), 0.006, 3)
    for s in SIDES:
        f.box("white", ((a + b) / 2, s * (half - 0.078), head - 0.070), (b - a - 0.14, 0.030, 0.075), 0.010, 4)
    for x in (a + 0.078, b - 0.078):
        f.box("white", (x, 0, head - 0.070), (0.030, 2 * half - 0.14, 0.075), 0.010, 4)


def great_wheel(hub, spokes=10):
    """the steering wheel, half sunk through the floor: moulded felloes, turned spokes and a brass-bound hub"""
    at = lambda a, r, d=0.0: hub + V((d, r * math.cos(a), r * math.sin(a)))
    n = 160
    ring = lambda r, d: [at(math.tau * k / n, r, d) for k in range(n)]
    def felloe(low, high, thick):
        w = high - low
        outline = [(0, -0.55), (-0.02, 0), (0, 0.55), (0.06, 0.80), (0.13, 0.86), (0.18, 0.84), (0.21, 1.0), (0.79, 1.0), (0.82, 0.84), (0.87, 0.86), (0.94, 0.80), (1.0, 0.55), (1.02, 0), (1.0, -0.55), (0.94, -0.80), (0.87, -0.86), (0.82, -0.84), (0.79, -1.0), (0.21, -1.0), (0.18, -0.84), (0.13, -0.86), (0.06, -0.80)]
        m = len(outline)
        verts = [p for u, d in outline for p in ring(low + w * u, thick * d)]
        f.add("helmwood", verts, [[i * n + (k + 1) % n, i * n + k, (i + 1) % m * n + k, (i + 1) % m * n + (k + 1) % n] for i in range(m) for k in range(n)])
    felloe(0.958, 1.082, 0.037)
    felloe(0.396, 0.474, 0.034)
    for d in (-1, 1):
        for low, high in ((1.006, 1.034),):
            verts = ring(low, d * 0.0362) + ring(low, d * 0.0384) + ring(high, d * 0.0384) + ring(high, d * 0.0362)
            f.add("helmbrass", verts, [[(i * n + (k + 1) % n), i * n + k, (i + 1) * n + k, (i + 1) * n + (k + 1) % n][::1 if d > 0 else -1] for i in range(3) for k in range(n)])
        for k in range(spokes):
            for more in (-0.055, 0.055):
                a = math.tau * k / spokes + more
                p = at(a, 0.982 if more < 0 else 1.058, d * 0.0350)
                f.lathe("helmbrass", p, p + V((d * 0.0044, 0, 0)), [(0.0085, 0), (0.0085, 0.6), (0.0050, 1)], 16)
            p = at(math.tau * k / spokes, 1.020, d * 0.0380)
            f.lathe("helmbrass", p, p + V((d * 0.0040, 0, 0)), [(0.0075, 0), (0.0070, 0.5), (0.0020, 1)], 16)
    turned = round_belly([(0.031, 0), (0.030, 0.07), (0.034, 0.10), (0.042, 0.15), (0.034, 0.205), (0.026, 0.235)], 16) + [(0.030, 0.250), (0.030, 0.262), (0.034, 0.264), (0.034, 0.272), (0.028, 0.276)] + round_belly([(0.026, 0.285), (0.034, 0.36), (0.0385, 0.43), (0.034, 0.51), (0.026, 0.575)], 16) + [(0.031, 0.582), (0.034, 0.590), (0.034, 0.600), (0.030, 0.608), (0.030, 0.722), (0.033, 0.728), (0.033, 0.738), (0.022, 0.746)] + round_belly([(0.0195, 0.755), (0.0225, 0.80), (0.0295, 0.875), (0.0300, 0.920), (0.0235, 0.9822)], 20) + [(0.0235 * math.cos(q) + 0.0002, 0.9822 + 0.0178 * math.sin(q)) for q in np.linspace(0.2, math.pi / 2, 8)]
    for k in range(spokes):
        a = math.tau * k / spokes
        f.lathe("helmwood", at(a, 0.14), at(a, 1.46), turned, 30)
        f.lathe("helmbrass", at(a, 1.0850), at(a, 1.1050), [(0.0312, 0), (0.0345, 0.15), (0.0345, 0.80), (0.0312, 1)], 30)
    f.lathe("helmwood", hub - V((0.10, 0, 0)), hub + V((0.42, 0, 0)), [(0.118, 0), (0.150, 0.02), (0.166, 0.05), (0.172, 0.09), (0.172, 0.20), (0.164, 0.235), (0.146, 0.255), (0.130, 0.275), (0.128, 0.95), (0.142, 0.965), (0.150, 1)], 64)
    for x in (-0.062, 0.018):
        f.lathe("helmbrass", hub + V((x - 0.009, 0, 0)), hub + V((x + 0.009, 0, 0)), [(0.170, 0), (0.1755, 0.1), (0.1755, 0.9), (0.170, 1)], 64)
    f.lathe("helmbrass", hub - V((0.145, 0, 0)), hub - V((0.095, 0, 0)), [(0.0005, 0), (0.020, 0.02), (0.040, 0.14), (0.052, 0.34), (0.060, 0.42), (0.094, 0.52), (0.106, 0.66), (0.108, 1)], 64)
    for k in range(8):
        a = math.tau * (k + 0.5) / 8
        hexhead(at(a, 0.083, -0.117), (-1, 0, 0), 0.0085, "helmbrass")
    f.box("void", hub + V((0, 0, PILOT - hub.z + 0.004)), (0.20, 2.78, 0.012), 0.002, 1)
    for x in (-0.13, 0.13):
        f.box("walnut", hub + V((x, 0, PILOT - hub.z + 0.014)), (0.055, 2.90, 0.034), 0.009, 4)
        for y in np.linspace(-1.36, 1.36, 9):
            f.lathe("brass", hub + V((x, y, PILOT - hub.z + 0.030)), hub + V((x, y, PILOT - hub.z + 0.0335)), [(0.0065, 0), (0.0060, 0.5), (0.0030, 1)], 14)
    f.box("walnut", (hub.x + 0.55, 0, PILOT + 0.045), (0.24, 0.40, 0.09), 0.012, 3)
    f.box("walnut", (hub.x + 0.55, 0, PILOT + 0.30), (0.16, 0.30, 0.52), 0.022, 4)


def steam_whistle(at, r, tall, sides=36, valved=True):
    """a brass bell over a slotted bowl, held by a stem and its acorn nut"""
    at = V(at)
    up = lambda h: at + UP * h
    f.lathe("brass", at, up(0.115), [(r * 0.42, 0), (r * 0.42, 0.50), (r * 0.52, 0.56), (r * 0.52, 0.66), (r * 0.42, 0.72), (r * 0.42, 1)], sides)
    f.lathe("brass", up(0.105), up(0.178), [(r * 0.42, 0), (r * 0.62, 0.10), (r * 0.90, 0.38), (r * 1.02, 0.62), (r * 1.08, 0.68), (r * 1.08, 0.88), (r * 0.99, 0.93), (r * 0.97, 1), (r * 0.80, 1)], sides)
    f.lathe("brass", up(0.170), up(0.186), [(r * 0.86, 0), (r * 0.86, 1)], sides)
    f.rod("brass", up(0.170), up(0.290 + tall), max(r * 0.14, 0.004), 14)
    base = 0.186 + r * 0.55
    f.lathe("brass", up(base), up(base + tall), [(r * 0.86, 0.02), (r * 0.93, 0.0), (r, 0.006), (r, 0.030), (r * 1.05, 0.036), (r * 1.05, 0.052), (r, 0.058), (r, 0.900), (r * 1.05, 0.908), (r * 1.05, 0.930), (r * 0.99, 0.940), (r * 0.90, 0.965), (r * 0.66, 0.988), (r * 0.30, 1.0)], sides)
    crown = base + tall
    f.lathe("brass", up(crown), up(crown + r * 0.95), [(r * 0.30, 0), (r * 0.34, 0.06), (r * 0.34, 0.36), (r * 0.27, 0.42), (r * 0.27, 0.58), (r * 0.20, 0.80), (r * 0.09, 0.94), (r * 0.01, 1)], 20)
    if valved:
        hub = up(0.055)
        f.lathe("brass", hub - ACROSS * r * 0.95, hub + ACROSS * r * 0.95, [(r * 0.24, 0), (r * 0.30, 0.10), (r * 0.30, 0.90), (r * 0.24, 1)], 22)
        f.tube("brass", finely([hub + ACROSS * r * 0.86, hub + V((-0.05, r * 0.86, 0.004)), hub + V((-0.13, r * 0.86, 0.022)), hub + V((-0.20, r * 0.86, 0.020))], 7), 0.0058, 14)
        f.lathe("brass", hub + V((-0.193, r * 0.86, 0.020)), hub + V((-0.215, r * 0.86, 0.020)), [(0.005, 0), (0.0105, 0.35), (0.0105, 0.65), (0.003, 1)], 16)


def chime(base):
    """three whistles on a common pipe, sounded together from the pilothouse"""
    base = V(base)
    up = lambda h: base + UP * h
    f.lathe("brass", base, up(0.94), [(0.105, 0), (0.105, 0.018), (0.098, 0.024), (0.064, 0.030), (0.058, 0.055), (0.052, 0.09), (0.052, 0.44), (0.062, 0.45), (0.066, 0.46), (0.066, 0.48), (0.062, 0.49), (0.052, 0.50), (0.052, 0.90), (0.066, 0.93), (0.066, 1)], 40)
    bolt_ring(up(0.017), UP, 0.084, 8, 0.0085, "brass")
    f.lathe("brass", up(0.92) - ALONG * 0.44, up(0.92) + ALONG * 0.44, [(0.001, 0), (0.030, 0.006), (0.050, 0.030), (0.054, 0.050), (0.054, 0.10), (0.060, 0.105), (0.060, 0.135), (0.054, 0.14), (0.054, 0.43), (0.072, 0.45), (0.072, 0.55), (0.054, 0.57), (0.054, 0.86), (0.060, 0.865), (0.060, 0.895), (0.054, 0.90), (0.054, 0.95), (0.050, 0.970), (0.030, 0.994), (0.001, 1)], 40)
    ends = []
    for x, r, tall in ((-0.34, 0.075, 0.55), (0.0, 0.10, 0.82), (0.34, 0.085, 0.66)):
        steam_whistle(base + V((x, 0, 0.955)), r, tall)
        ends.append(base + V((x - 0.204, r * 0.86, 1.030)))
    f.tube("brass", [p - UP * 0.008 for p in ends], 0.0040, 10)


def calliope(at):
    """the steam organ behind the pilothouse"""
    at = V(at)
    for y in (-1.0, 1.0):
        f.box("iron", at + V((0, y, 0.025)), (0.98, 0.16, 0.05), 0.010, 2)
        for x in (-0.34, 0.34):
            f.lathe("iron", at + V((x, y, 0.04)), at + V((x * 0.9, y, 0.56)), [(0.050, 0), (0.050, 0.06), (0.032, 0.12), (0.026, 0.5), (0.032, 0.88), (0.050, 0.95), (0.050, 1)], 24)
            hexhead(at + V((x * 1.28, y, 0.049)), UP, 0.012, "iron")
        f.box("iron", at + V((0, y, 0.575)), (0.86, 0.10, 0.045), 0.010, 2)
    for x in (-0.30, 0.0, 0.30):
        f.lathe("brass", at + V((x, -1.33, 0.645)), at + V((x, 1.33, 0.645)), [(0.001, 0), (0.035, 0.002), (0.058, 0.010), (0.066, 0.020), (0.066, 0.030), (0.078, 0.032), (0.078, 0.042), (0.066, 0.044), (0.066, 0.956), (0.078, 0.958), (0.078, 0.968), (0.066, 0.970), (0.066, 0.980), (0.058, 0.990), (0.035, 0.998), (0.001, 1)], 32)
        for k in range(11):
            t = k / 10
            steam_whistle(at + V((x, -1.15 + 2.3 * t, 0.700)), 0.050 - 0.020 * t, lerp(0.86, 0.22, t) * (1 - 0.10 * (x + 0.3)), 20, False)
    front = at + V((0.70, 0, 0))
    f.box("walnut", front + UP * 0.700, (0.36, 1.56, 0.075), 0.012, 3)
    for y in (-0.735, 0.735):
        f.box("walnut", front + V((0, y, 0.775)), (0.36, 0.085, 0.110), 0.016, 4)
    f.box("walnut", front + V((-0.145, 0, 0.790)), (0.045, 1.40, 0.130), 0.010, 3)
    f.box("walnut", front + V((0.162, 0, 0.748)), (0.030, 1.40, 0.035), 0.008, 3)
    whites, pitch = 29, 1.376 / 29
    for k in range(whites):
        y = -0.688 + pitch * (k + 0.5)
        f.box("dial", front + V((0.026, y, 0.760)), (0.235, pitch - 0.0022, 0.030), 0.0022, 2)
        if k % 7 not in (2, 6) and k < whites - 1:
            f.box("ink", front + V((-0.022, y + pitch / 2, 0.783)), (0.145, 0.023, 0.026), 0.0040, 2)
    for y in (-0.68, 0.68):
        f.lathe("walnut", front + V((0.06, y, 0)), front + V((0.06, y, 0.67)), round_belly([(0.028, 0), (0.037, 0.035), (0.029, 0.08), (0.024, 0.12), (0.035, 0.30), (0.043, 0.50), (0.034, 0.72), (0.028, 0.78)], 40) + [(0.044, 0.80), (0.044, 1)], 30)
    riser = at + V((-0.30, -1.2, 0.0))
    f.lathe("brass", riser, riser + UP * 0.62, [(0.092, 0), (0.092, 0.03), (0.056, 0.05), (0.047, 0.08), (0.047, 0.94), (0.060, 0.96), (0.060, 1)], 32)
    bolt_ring(riser + UP * 0.018, UP, 0.074, 6, 0.0085, "brass")
    for x in (-0.15, 0.15):
        f.lathe("brass", at + V((x - 0.10, -1.2, 0.645)), at + V((x + 0.10, -1.2, 0.645)), [(0.034, 0), (0.034, 1)], 24)


def furnish(a, b, half, head):
    ceiling(a, b, half, head)
    top = head - 0.035
    bench(a + 0.47, -1.13, 0.56, 1.16)
    stove((a + 0.58, 1.30, PILOT), top)
    scuttle((a + 1.12, 1.46, PILOT))
    spittoon((a + 0.98, -0.34, PILOT))
    for s in SIDES:
        speaking_tube(b - 0.42, s * 1.52, s, b - 0.120)
        for k in range(3):
            y = s * (0.62 + 0.20 * k)
            bell_pull((b - 0.95, y, top), (b - 0.95, y, PILOT + 1.610), "brass" if k else "red")
    whistle_rope((b - 1.62, 0.0, top), (b - 1.62, 0.0, PILOT + 1.83))
    for y, words in ((-1.19, "STEAM"), (1.19, "CLOCK")):
        instrument((b - 0.121, y, PILOT + 0.60), words)
    pilot_lamp((b - 2.4, 0.9, top))
