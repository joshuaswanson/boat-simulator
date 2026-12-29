"""A Browning M1919A4 in metres: x towards the muzzle, y to its left where the belt goes in, z up, with the bore along z = 0."""
from motoryacht_kit import *

UP = V((0, 0, 1))
LEFT, RIGHT = 1, -1
JACKET, MUZZLE = 0.0208, 0.6300


def bar(mat, low, high, r=0.0015, segments=2):
    f.box(mat, [(a + b) / 2 for a, b in zip(low, high)], [b - a for a, b in zip(low, high)], r, segments)


def pin(mat, p, d, long, r, sides=14, dome=0.35):
    """a round head standing off a surface"""
    p, d = V(p), V(d)
    f.lathe(mat, p - d * 0.001, p + d * long, [(r, 0), (r, 1 - dome), (r * 0.82, 1 - dome * 0.4), (r * 0.45, 1)], sides)


def slotted(p, d, r, turn):
    """a screw head with its slot"""
    p, d = V(p), V(d)
    pin("gunsteel", p, d, 0.0018, r, 18, 0.2)
    with f.wall(p + d * 0.0018, UP.cross(d) if abs(d.z) < 0.9 else V((1, 0, 0)), UP if abs(d.z) < 0.9 else V((0, 1, 0))):
        with f.turned((0, 0, 0), "Z", turn):
            f.box("black", (0, 0, 0.0001), (r * 1.7, r * 0.26, 0.0006), 0.0001, 1)


def jacket(x0=0.066, x1=0.590, around=6, pitch=0.0403, hole=0.0084, thick=0.0021, facets=20):
    """the barrel jacket, its cooling holes punched right through in staggered rows"""
    wide = math.tau / around
    at = lambda x, a, r: V((x, r * math.cos(a), r * math.sin(a)))
    n = round((x1 - x0) / pitch)
    cell = (x1 - x0) / (n + 0.5)
    for k in range(around):
        middle = wide * k
        shift = cell / 2 * (k % 2)
        blank = (x1 - cell / 2, x1) if not k % 2 else (x0, x0 + cell / 2)
        for r, way in ((JACKET, 1), (JACKET - thick, -1)):
            for j in range(4):
                a, b = middle - wide / 2 + wide * j / 4, middle - wide / 2 + wide * (j + 1) / 4
                quad_ = [at(blank[0], a, r), at(blank[1], a, r), at(blank[1], b, r), at(blank[0], b, r)]
                f.add("gun", quad_, [[0, 1, 2, 3] if way < 0 else [3, 2, 1, 0]])
        for i in range(n):
            centre = x0 + shift + cell * (i + 0.5)
            half_u, half_a = cell / 2, wide / 2
            corner = math.atan2(half_a * JACKET, half_u)
            turns = sorted({round(t, 6) for t in [*np.linspace(0, math.tau, facets, endpoint=False), corner, math.pi - corner, math.pi + corner, math.tau - corner]})
            rim, edge, bevel = [], [], []
            for t in turns:
                c, s = math.cos(t), math.sin(t)
                reach = min(half_u / max(abs(c), 1e-9), half_a * JACKET / max(abs(s), 1e-9))
                rim.append((centre + hole * c, middle + hole * s / JACKET))
                bevel.append((centre + (hole + 0.0007) * c, middle + (hole + 0.0007) * s / JACKET))
                edge.append((centre + reach * c, middle + reach * s / JACKET))
            m = len(turns)
            rows = [[at(x, a, JACKET) for x, a in edge], [at(x, a, JACKET) for x, a in bevel], [at(x, a, JACKET - 0.0005) for x, a in rim], [at(x, a, JACKET - thick) for x, a in rim], [at(x, a, JACKET - thick) for x, a in edge]]
            verts = [p for row in rows for p in row]
            faces = [[q * m + j, q * m + (j + 1) % m, (q + 1) * m + (j + 1) % m, (q + 1) * m + j] for q in range(4) for j in range(m)]
            f.add("gun", verts, [face[::-1] for face in faces])


def barrel():
    f.rod("gunsteel", (0.05, 0, 0), (0.612, 0, 0), 0.0118, 20)
    f.lathe("gun", (0.050, 0, 0), (0.078, 0, 0), [(0.0235, 0), (0.0245, 0.08), (0.0245, 0.80), (0.0215, 1)], 32)
    for a in np.linspace(0, math.tau, 24, endpoint=False):
        f.rod("gun", (0.054, 0.0243 * math.cos(a), 0.0243 * math.sin(a)), (0.071, 0.0243 * math.cos(a), 0.0243 * math.sin(a)), 0.0011, 6)
    f.lathe("gun", (0.583, 0, 0), (MUZZLE, 0, 0), [(JACKET, 0), (0.0226, 0.02), (0.0226, 0.36), (0.0212, 0.40), (0.0212, 0.52), (0.0168, 0.66), (0.0158, 0.96), (0.0148, 1), (0.0092, 1), (0.0080, 0.90)], 36)
    f.lathe("gunsteel", (0.606, 0, 0), (0.6275, 0, 0), [(0.0082, 0), (0.0082, 0.94), (0.0074, 1), (0.0040, 1), (0.0038, 0.4), (0.0001, 0.4)], 24)
    for a in (0.6, 0.6 + math.pi):
        f.rod("gunsteel", (0.594, 0.0218 * math.cos(a), 0.0218 * math.sin(a)), (0.594, 0.0236 * math.cos(a), 0.0236 * math.sin(a)), 0.0026, 10)


def receiver():
    """two riveted side plates round the works, open where the belt and the bolt handle run"""
    x0, x1, low, high = -0.292, 0.054, -0.074, 0.032
    for y in (LEFT, RIGHT):
        inner, outer = (0.0255, 0.0310)
        a, b = sorted((y * inner, y * outer))
        gap = (-0.036, 0.018, 0.0105, 0.0265) if y == LEFT else (-0.190, -0.055, 0.0040, 0.0140)
        g0, g1, h0, h1 = gap
        for lo, hi in (((x0, low), (x1, h0)), ((x0, h1), (x1, high)), ((x0, h0), (g0, h1)), ((g1, h0), (x1, h1))):
            bar("gun", (lo[0], a, lo[1]), (hi[0], b, hi[1]), 0.0004, 1)
        for x, z in [(-0.282, -0.066), (-0.282, -0.048), (-0.282, -0.028), (-0.262, -0.067), (-0.236, -0.067), (-0.120, -0.067), (-0.094, -0.067), (-0.068, -0.067), (-0.020, -0.067), (0.004, -0.067), (0.028, -0.067), (0.044, -0.054), (0.044, -0.036), (0.044, -0.016), (0.044, 0.004), (0.028, -0.030), (0.028, -0.048), (-0.262, 0.024), (-0.282, 0.020)]:
            pin("gun", (x, y * outer, z), (0, y, 0), 0.0016, 0.0031)
        bar("gun", (-0.215, min(y * 0.0305, y * 0.0335), -0.060), (-0.140, max(y * 0.0305, y * 0.0335), -0.034), 0.0010, 2)
        for x in (-0.206, -0.149):
            slotted((x, y * 0.0335, -0.047), (0, y, 0), 0.0040, 30 + 70 * y + 400 * x)
        slotted((-0.244, y * 0.0310, -0.012), (0, y, 0), 0.0052, 62)
        slotted((0.010, y * 0.0310, -0.006), (0, y, 0), 0.0046, 15)
    bar("gun", (x0, -0.0256, low), (x1, 0.0256, low + 0.007), 0.0008, 1)
    bar("gun", (0.030, -0.0256, low), (x1, 0.0256, high), 0.0008, 1)
    bar("black", (-0.285, -0.0200, -0.060), (0.030, 0.0200, -0.004), 0.0008, 1)
    bar("gunsteel", (-0.262, -0.0235, -0.0035), (-0.040, 0.0235, 0.0195), 0.0018, 2)
    bar("gunsteel", (-0.036, -0.0250, 0.0020), (0.022, 0.0250, 0.0085), 0.0010, 1)
    f.rod("gunsteel", (-0.074, -0.022, 0.009), (-0.074, -0.052, 0.009), 0.0058, 18)
    f.lathe("gunsteel", (-0.074, -0.050, 0.009), (-0.074, -0.079, 0.009), [(0.0062, 0), (0.0098, 0.15), (0.0112, 0.55), (0.0098, 0.88), (0.0050, 1)], 24)


def cover():
    """the hinged top cover, its latch, and the sights standing on the receiver"""
    outline = [(-0.0300, 0.0330), (0.0300, 0.0330), (0.0300, 0.0395), (0.0245, 0.0455), (-0.0245, 0.0455), (-0.0300, 0.0395)]
    with f.wall((-0.178, 0, 0), (0, 1, 0), UP):
        f.prism("gun", outline, 0, 0.214, 0.0012, 2)
    bar("gun", (-0.140, -0.0165, 0.0450), (-0.020, 0.0165, 0.0478), 0.0010, 2)
    for x in (-0.128, -0.080, -0.032):
        pin("gun", (x, 0, 0.0478), UP, 0.0014, 0.0034)
    f.rod("gunsteel", (0.043, -0.0335, 0.0385), (0.043, 0.0335, 0.0385), 0.0056, 18)
    for y in (-0.024, 0.0, 0.024):
        f.rod("gun", (0.043, y - 0.0065, 0.0385), (0.043, y + 0.0065, 0.0385), 0.0078, 20)
    bar("gun", (-0.198, -0.0110, 0.0350), (-0.176, 0.0110, 0.0445), 0.0020, 2)
    f.lathe("gunsteel", (-0.187, 0.0320, 0.0375), (-0.187, 0.0440, 0.0375), [(0.0060, 0), (0.0085, 0.2), (0.0085, 0.85), (0.0060, 1)], 20)
    f.tube("gunsteel", [(-0.036, 0.0300, 0.0330), (-0.036, 0.0430, 0.0300), (0.018, 0.0430, 0.0300), (0.018, 0.0300, 0.0330)], 0.0022, 8)
    bar("gun", (-0.290, -0.0290, 0.0320), (-0.200, 0.0290, 0.0385), 0.0010, 2)
    bar("gun", (-0.272, -0.0165, 0.0380), (-0.212, 0.0165, 0.0430), 0.0012, 2)
    for y in (-0.0120, 0.0120):
        bar("gun", (-0.2465, y - 0.0021, 0.0430), (-0.2425, y + 0.0021, 0.1080), 0.0006, 1)
        for k in range(15):
            f.box("engraved", (-0.2468, y, 0.0500 + 0.0037 * k), (0.0004, 0.0030 if k % 5 == 0 else 0.0018, 0.0005), 0.0001, 1)
    for z in (0.0455, 0.1080):
        bar("gun", (-0.2470, -0.0141, z - 0.0020), (-0.2420, 0.0141, z + 0.0020), 0.0006, 1)
    bar("gunsteel", (-0.2485, -0.0145, 0.0655), (-0.2405, 0.0145, 0.0735), 0.0008, 1)
    f.torus("gunsteel", (-0.2490, 0, 0.0695), (1, 0, 0), 0.0033, 0.0013, 20, 8)
    f.lathe("gunsteel", (-0.2445, 0.0145, 0.0695), (-0.2445, 0.0215, 0.0695), [(0.0044, 0), (0.0052, 0.15), (0.0052, 0.85), (0.0040, 1)], 18)
    f.lathe("gunsteel", (-0.2445, -0.0165, 0.0405), (-0.2445, -0.0270, 0.0405), [(0.0050, 0), (0.0078, 0.2), (0.0078, 0.85), (0.0055, 1)], 22)
    bar("gun", (0.050, -0.0080, 0.0230), (0.066, 0.0080, 0.0350), 0.0012, 2)
    with f.wall((0.054, 0, 0), (0, 1, 0), UP):
        f.prism("gun", [(-0.0042, 0.034), (0.0042, 0.034), (0.0014, 0.060), (0.0011, 0.083), (-0.0011, 0.083), (-0.0014, 0.060)], 0, 0.0055, 0.0004, 1)


def back():
    """the back plate with its buffer tube, trigger and pistol grip"""
    bar("gun", (-0.3010, -0.0300, -0.0740), (-0.2900, 0.0300, 0.0320), 0.0018, 2)
    for y, z in ((-0.0225, 0.0240), (0.0225, 0.0240), (-0.0225, -0.0660), (0.0225, -0.0660)):
        slotted((-0.3010, y, z), (-1, 0, 0), 0.0036, 900 * y + 300 * z)
    f.lathe("gun", (-0.300, 0, 0.0060), (-0.3420, 0, 0.0060), [(0.0195, 0), (0.0195, 0.08), (0.0165, 0.12), (0.0165, 0.80), (0.0150, 0.90), (0.0110, 0.98), (0.0040, 1)], 30)
    for a in np.linspace(0, math.tau, 26, endpoint=False):
        f.rod("gun", (-0.3345, 0.0162 * math.cos(a), 0.0060 + 0.0162 * math.sin(a)), (-0.3255, 0.0162 * math.cos(a), 0.0060 + 0.0162 * math.sin(a)), 0.0010, 6)
    spine = f.curve([V((-0.306, 0, -0.030)), V((-0.330, 0, -0.040)), V((-0.348, 0, -0.072)), V((-0.360, 0, -0.112)), V((-0.374, 0, -0.146))], 6)
    rows = []
    for k, p in enumerate(spine):
        t = k / (len(spine) - 1)
        way = (spine[min(k + 1, len(spine) - 1)] - spine[max(k - 1, 0)]).normalized()
        over = way.cross(V((0, 1, 0))).normalized()
        deep, wide = 0.0125 + 0.0065 * math.sin(math.pi * min(t * 1.15, 1)), 0.0115 + 0.0030 * math.sin(math.pi * t)
        rows.append([p + over * (deep * math.copysign(abs(math.cos(a)) ** 0.8, math.cos(a))) + V((0, wide * math.copysign(abs(math.sin(a)) ** 0.8, math.sin(a)), 0)) for a in np.linspace(0, math.tau, 24, endpoint=False)])
    sheet("grip", rows, spine[len(spine) // 2] + V((0.001, 0, 0)), closed=True)
    panel("grip", rows[-1], spine[-1] - spine[-2])
    bar("gun", (-0.330, -0.0095, -0.0500), (-0.298, 0.0095, -0.0220), 0.0030, 2)
    for y in (LEFT, RIGHT):
        slotted((-0.3535, y * 0.0142, -0.092), (0, y, 0), 0.0042, 40)
    f.tube("gunsteel", f.curve([V((-0.316, 0, -0.050)), V((-0.323, 0, -0.063)), V((-0.321, 0, -0.078)), V((-0.314, 0, -0.088))], 5), 0.0032, 10)
    f.tube("gun", f.curve([V((-0.300, 0, -0.064)), V((-0.302, 0, -0.092)), V((-0.318, 0, -0.105)), V((-0.350, 0, -0.103))], 6), 0.0024, 10)


def cartridge(c, forward):
    """a ball round: brass case, bottle neck and copper bullet"""
    c, d = V(c), V(forward).normalized()
    f.lathe("brass", c - d * 0.0405, c + d * 0.0230, [(0.0044, 0), (0.0060, 0.01), (0.0060, 0.025), (0.0051, 0.035), (0.0051, 0.05), (0.0060, 0.062), (0.0057, 0.76), (0.0043, 0.88), (0.0043, 1)], 12)
    f.lathe("copper", c + d * 0.0225, c + d * 0.0440, [(0.0039, 0), (0.0038, 0.25), (0.0029, 0.65), (0.0010, 0.97), (0.0001, 1)], 12)


def belt(path):
    """rounds in their woven belt, laid along a path"""
    path = [V(p) for p in path]
    long = np.concatenate([[0], np.cumsum([(b - a).length for a, b in zip(path, path[1:])])])
    def along(s):
        i = min(max(int(np.searchsorted(long, s, "right")) - 1, 0), len(path) - 2)
        return path[i].lerp(path[i + 1], (s - long[i]) / max(long[i + 1] - long[i], 1e-9)), (path[i + 1] - path[i]).normalized()
    n, fwd = int(long[-1] / 0.0150), V((1, 0, 0))
    upper, lower = [], []
    for k in range(4 * n + 1):
        p, way = along(long[-1] * k / (4 * n))
        off = way.cross(fwd).normalized()
        swell = 0.0068 if k % 4 == 2 else 0.0050 if k % 2 else 0.0016
        upper.append(p + off * swell)
        lower.append(p - off * swell)
    for k in range(n):
        p, _ = along(long[-1] * (k + 0.5) / n)
        cartridge(p, fwd)
    for rows, s in ((upper, 1), (lower, -1)):
        for i in range(len(rows) - 1):
            a, b = rows[i], rows[i + 1]
            off = (b - a).cross(fwd) * s
            panel("webbing", [a - fwd * 0.026, a + fwd * 0.012, b + fwd * 0.012, b - fwd * 0.026], off)


def ammunition():
    """the open steel box on its bracket, with the belt climbing out of it into the feedway"""
    x0, x1, y0, y1, low, high, wall_ = -0.150, 0.130, 0.088, 0.180, -0.180, -0.005, 0.0016
    for lo, hi in (((x0, y0, low), (x1, y0 + wall_, high)), ((x0, y1 - wall_, low), (x1, y1, high)), ((x0, y0, low), (x0 + wall_, y1, high)), ((x1 - wall_, y0, low), (x1, y1, high)), ((x0, y0, low), (x1, y1, low + wall_))):
        bar("can", lo, hi, 0.0004, 1)
    for z in (high - 0.004, high - 0.022, low + 0.010):
        for lo, hi in (((x0 - 0.0015, y0 - 0.0015, z - 0.0025), (x1 + 0.0015, y0 + 0.001, z + 0.0025)), ((x0 - 0.0015, y1 - 0.001, z - 0.0025), (x1 + 0.0015, y1 + 0.0015, z + 0.0025)), ((x0 - 0.0015, y0, z - 0.0025), (x0 + 0.001, y1, z + 0.0025)), ((x1 - 0.001, y0, z - 0.0025), (x1 + 0.0015, y1, z + 0.0025))):
            bar("can", lo, hi, 0.0008, 1)
    with f.wall((0, y1 + 0.001, high), (1, 0, 0), V((0, 0.42, -0.91))):
        f.box("can", ((x0 + x1) / 2, 0.050, -0.0015), (x1 - x0 + 0.006, 0.098, 0.0030), 0.0012, 2)
        for u in (x0, x1):
            f.box("can", (u, 0.050, -0.007), (0.003, 0.096, 0.013), 0.0008, 1)
        f.tube("gunsteel", [((x0 + x1) / 2 + q * 0.045, 0.050, 0.001 + h) for q, h in ((-1, 0), (-0.95, 0.010), (0.95, 0.010), (1, 0))], 0.0026, 8)
    f.rod("can", (x0 - 0.002, y1 + 0.002, high + 0.001), (x1 + 0.002, y1 + 0.002, high + 0.001), 0.0036, 12)
    with f.wall(((x0 + x1) / 2, y1 + 0.0004, (low + high) / 2 - 0.012), (-1, 0, 0), UP):
        for text, high_, v in (("CAL. .30 M1", 0.021, 0.018), ("250 CARTRIDGES", 0.012, -0.008), ("BALL M2  BELTED", 0.012, -0.030)):
            with f.wall((0, v, 0), (1, 0, 0), (0, 1, 0)):
                lettering(text, high_, 0.0004, "stencil", "Arial Bold.ttf")
    f.box("gunsteel", (x0 - 0.004, (y0 + y1) / 2, high - 0.030), (0.004, 0.022, 0.044), 0.0010, 2)
    for k in range(4):
        z = high - 0.026 - 0.016 * k
        for j in range(5):
            cartridge((-0.008, y0 + 0.012 + 0.0162 * j, z - 0.003 * math.sin(j * 1.4 + k)), (1, 0, 0))
    bar("webbing", (-0.034, y0 + 0.004, low + 0.03), (0.004, y1 - 0.004, high - 0.032), 0.004, 1)
    belt(f.curve([V((-0.008, 0.130, -0.030)), V((-0.008, 0.112, 0.005)), V((-0.008, 0.082, 0.030)), V((-0.008, 0.054, 0.024)), V((-0.008, 0.022, 0.0165))], 8))
    tail = f.curve([V((-0.018, -0.0300, 0.0165)), V((-0.018, -0.0400, 0.0150)), V((-0.018, -0.0480, 0.0020)), V((-0.019, -0.0475, -0.0240)), V((-0.021, -0.0520, -0.0500))], 5)
    strip("webbing", tail, 0.036, 0.0022, (0, -0.7, 0.7), 0.0006)
    bar("gunsteel", (-0.120, 0.052, low - 0.005), (0.100, 0.182, low - 0.0005), 0.0010, 1)
    bar("gunsteel", (-0.120, 0.050, low - 0.005), (0.100, 0.054, -0.090), 0.0010, 1)
    bar("gunsteel", (-0.120, 0.178, low - 0.005), (0.100, 0.183, low + 0.022), 0.0010, 1)


def cradle():
    """the forked cradle the gun is pinned to, with its elevating post"""
    for y in (LEFT, RIGHT):
        a, b = sorted((y * 0.0345, y * 0.0405))
        with f.wall((0, b, 0), (1, 0, 0), UP):
            f.prism("mount", [(-0.190, -0.104), (0.030, -0.104), (0.046, -0.060), (0.040, -0.038), (0.012, -0.038), (-0.004, -0.076), (-0.150, -0.080), (-0.190, -0.080)], 0, b - a, 0.0010, 2)
        f.lathe("gunsteel", (0.027, y * 0.040, -0.052), (0.027, y * 0.052, -0.052), [(0.0110, 0), (0.0110, 0.7), (0.0085, 1)], 6)
        f.lathe("gunsteel", (-0.172, y * 0.040, -0.092), (-0.172, y * 0.048, -0.092), [(0.0080, 0), (0.0080, 0.7), (0.0060, 1)], 6)
    f.rod("gunsteel", (0.027, -0.047, -0.052), (0.027, 0.047, -0.052), 0.0060, 16)
    f.rod("gunsteel", (-0.172, -0.045, -0.092), (-0.172, 0.045, -0.092), 0.0045, 14)
    bar("mount", (-0.190, -0.0405, -0.112), (0.030, 0.0405, -0.103), 0.0016, 2)
    f.tube("gunsteel", [(0.027, -0.052, -0.052), (0.027, -0.060, -0.056), (0.027, -0.062, -0.078), (0.027, -0.060, -0.098)], 0.0022, 8)


def pintle():
    """the post under the cradle and its clamp"""
    f.lathe("mount", (-0.070, 0, -0.110), (-0.070, 0, -0.150), [(0.034, 0), (0.034, 0.25), (0.026, 0.45), (0.024, 1)], 28)
    for a in np.linspace(0.4, math.tau + 0.4, 6, endpoint=False):
        f.lathe("gunsteel", (-0.070 + 0.0285 * math.cos(a), 0.0285 * math.sin(a), -0.1185), (-0.070 + 0.0285 * math.cos(a), 0.0285 * math.sin(a), -0.1250), [(0.0044, 0), (0.0044, 1)], 6)


def browning():
    for part in (jacket, barrel, receiver, cover, back, ammunition, cradle, pintle):
        part()
