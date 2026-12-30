"""Builds what lives and lies on the deep sea floor and writes /tmp/lv1/deep-NAME.glb, tinted vertex by vertex with the shade in alpha.
Run: blender -b --factory-startup --python deep_life.py -- look|final NAME..."""
from itertools import takewhile
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from mathutils import noise
from motoryacht_kit import *
from room_bake import look
from submersible_lines import clamp, ease, flow, lerp

SIDES = (1, -1)
UP, OUT, FORE = V((0, 0, 1)), V((0, 1, 0)), V((1, 0, 0))
TINTS = {
    "bone": (0.50, 0.46, 0.36), "mat": (0.62, 0.61, 0.56), "stain": (0.16, 0.13, 0.10),
    "rust": (0.118, 0.056, 0.030), "dark": (0.050, 0.030, 0.021), "rusticle": (0.215, 0.090, 0.030), "wood": (0.105, 0.078, 0.055), "brass": (0.20, 0.19, 0.095), "bottle": (0.020, 0.060, 0.030), "china": (0.58, 0.57, 0.53), "void": (0.006, 0.005, 0.005),
    "shell": (0.60, 0.56, 0.50), "tip": (0.10, 0.065, 0.055), "joint": (0.50, 0.40, 0.33), "eye": (0.010, 0.012, 0.018), "gleam": (0.105, 0.125, 0.140), "prawn": (0.56, 0.46, 0.42), "roe": (0.42, 0.20, 0.13),
    "fish": (0.165, 0.150, 0.142), "belly": (0.255, 0.245, 0.245), "fin": (0.070, 0.062, 0.062), "eel": (0.56, 0.49, 0.46), "eelfin": (0.50, 0.42, 0.40),
    "mantle": (0.56, 0.42, 0.40), "arm": (0.44, 0.22, 0.17), "sucker": (0.60, 0.50, 0.44), "web": (0.36, 0.155, 0.135),
    "bell": (0.36, 0.030, 0.026), "gut": (0.42, 0.060, 0.030), "strand": (0.46, 0.085, 0.060), "pig": (0.58, 0.40, 0.38), "foot": (0.54, 0.35, 0.33), "star": (0.40, 0.155, 0.085), "stalk": (0.36, 0.32, 0.24), "lily": (0.58, 0.42, 0.13), "glass": (0.60, 0.62, 0.60),
}
rand = f.rng


def rumple(p, size, seed=0.0):
    return noise.noise(V(p) / size + V((seed, seed * 1.7, -seed)))


def spine(points, steps=6):
    return f.curve([V(p) for p in points], steps)


def limb(mat, points, radii, sides=10, flat=1.0, steps=6, knots=True):
    """a tapering round limb through the points, closed at both ends; flat squashes it across"""
    path = spine(points, steps) if steps > 1 else [V(p) for p in points]
    along = np.cumsum([0] + [(b - a).length for a, b in zip(path, path[1:])])
    at = np.linspace(0, 1, len(radii))
    size = [float(np.interp(s / along[-1], at, radii)) for s in along]
    way = (path[1] - path[0]).normalized()
    side = way.orthogonal().normalized() if abs(way.z) > 0.95 else way.cross(UP).normalized()
    rings = []
    for i, p in enumerate(path):
        way = (path[min(i + 1, len(path) - 1)] - path[max(i - 1, 0)]).normalized()
        side = (side - way * side.dot(way)).normalized()
        lift = way.cross(side)
        rings.append([p + side * math.cos(a) * size[i] + lift * math.sin(a) * size[i] * flat for a in np.linspace(0, math.tau, sides, endpoint=False)])
    verts = [p for r in rings for p in r] + [path[0], path[-1]]
    n, last = sides, (len(rings) - 1) * sides
    faces = [[i * n + k, i * n + (k + 1) % n, (i + 1) * n + (k + 1) % n, (i + 1) * n + k] for i in range(len(rings) - 1) for k in range(n)]
    faces += [[len(verts) - 2, (k + 1) % n, k] for k in range(n)] + [[len(verts) - 1, last + k, last + (k + 1) % n] for k in range(n)]
    f.add(mat, verts, faces)


def ball(mat, centre, size, turn=None, rows=12, sides=18, shape=None):
    verts = []
    for b in np.linspace(-math.pi / 2, math.pi / 2, rows + 1):
        for a in np.linspace(0, math.tau, sides, endpoint=False):
            d = V((math.cos(b) * math.cos(a), math.cos(b) * math.sin(a), math.sin(b)))
            d *= shape(d) if shape else 1
            p = V((d.x * size[0], d.y * size[1], d.z * size[2]))
            verts.append(V(centre) + (turn @ p if turn else p))
    f.add(mat, verts, [[j * sides + i, j * sides + (i + 1) % sides, (j + 1) * sides + (i + 1) % sides, (j + 1) * sides + i] for j in range(rows) for i in range(sides)])


def leaf(mat, rows):
    """a sheet seen from both sides"""
    n = len(rows[0])
    f.add(mat, [V(p) for r in rows for p in r], [[i * n + k, i * n + k + 1, (i + 1) * n + k + 1, (i + 1) * n + k] for i in range(len(rows) - 1) for k in range(n - 1)])


def swimmer(knots, skin, belly, sides=28, rows=64):
    """a fish's body: each knot is x, middle height, half width, height above and depth below"""
    xs = [k[0] for k in knots]
    line = [flow([(k[0], k[j]) for k in knots]) for j in range(1, 5)]
    rings = []
    for t in np.linspace(0, 1, rows):
        x = lerp(xs[0], xs[-1], t)
        z, w, up, down = (g(x) for g in line)
        rings.append([V((x, w * math.copysign(abs(math.cos(a)) ** 0.9, math.cos(a)), z + (up if math.sin(a) > 0 else down) * math.sin(a))) for a in np.linspace(-math.pi / 2, 1.5 * math.pi, sides + 1)])
    low = int(sides * 0.17)
    for mat, a, b in ((belly, 0, low), (skin, low, sides - low), (belly, sides - low, sides)):
        leaf(mat, [r[a:b + 1] for r in rings])
    return line


def fish_eye(x, y, z, r):
    for s in SIDES:
        ball("gleam", (x, s * y, z), (r, r * 0.55, r), rows=8, sides=16)
        ball("eye", (x + r * 0.05, s * (y + r * 0.20), z), (r * 0.80, r * 0.47, r * 0.80), rows=8, sides=16)


def rattail():
    top = swimmer([(-0.44, 0.004, 0.0010, 0.002, 0.002), (-0.30, 0.004, 0.0055, 0.008, 0.008), (-0.14, 0.003, 0.014, 0.020, 0.019), (0.0, 0.0, 0.026, 0.036, 0.034), (0.11, 0, 0.036, 0.047, 0.044), (0.18, 0.0, 0.037, 0.044, 0.040), (0.25, 0.0, 0.028, 0.030, 0.026), (0.295, 0.004, 0.014, 0.014, 0.012), (0.315, 0.005, 0.001, 0.002, 0.002)], "fish", "belly")
    back, under = (lambda x: top[0](x) + top[2](x) * 0.97), (lambda x: top[0](x) - top[3](x) * 0.97)
    fish_eye(0.215, 0.026, 0.012, 0.0175)
    leaf("fin", [[V((0.115 - 0.055 * t - 0.035 * u, 0, back(0.115 - 0.055 * t) + 0.085 * u * (1 - 0.62 * t) * (1 + 0.10 * math.cos(t * 40)))) for t in np.linspace(0, 1, 17)] for u in np.linspace(0, 1, 6)])
    xs = np.linspace(0.02, -0.44, 70)
    leaf("fin", [[V((x - 0.012 * u, 0, back(x) + u * 0.011)) for x in xs] for u in (0, 0.5, 1)])
    leaf("fin", [[V((x - 0.016 * u, 0, under(x) - u * 0.022 * (1 - ease(-0.10, 0.04, x)) * (0.55 + 0.45 * ease(-0.44, -0.20, x)))) for x in np.linspace(0.04, -0.44, 70)] for u in (0, 0.5, 1)])
    for s in SIDES:
        leaf("fin", [[V((0.125 - 0.085 * u, s * (0.036 + 0.045 * u), 0.004 + (0.020 - 0.036 * t) * (0.35 + 0.8 * math.sin(math.pi * min(u * 0.9 + 0.08, 1))) + 0.006 * u)) for t in np.linspace(0, 1, 7)] for u in np.linspace(0, 1, 9)])
        limb("fin", [(0.135, s * 0.014, -0.040), (0.10, s * 0.024, -0.060), (0.045, s * 0.030, -0.066), (0.0, s * 0.028, -0.072)], (0.0030, 0.0016, 0.0005), 6)
        limb("fin", spine([(0.302, s * 0.0045, -0.004), (0.262, s * 0.0225, -0.0150), (0.222, s * 0.0290, -0.0235)], 5), (0.0009, 0.0017, 0.0009), 6, steps=1)
        for k in range(3):
            limb("fin", [(0.168 - 0.006 * k, s * 0.0372, 0.020), (0.160 - 0.006 * k, s * 0.0378, 0.0), (0.164 - 0.006 * k, s * 0.0335, -0.018)], (0.0004, 0.0013, 0.0004), 5)
    limb("belly", [(0.255, 0, -0.024), (0.250, 0, -0.040), (0.238, 0, -0.049)], (0.0016, 0.0004), 6)


def eelpout():
    top = swimmer([(-0.24, 0, 0.0008, 0.004, 0.004), (-0.17, 0, 0.005, 0.011, 0.011), (-0.05, 0, 0.012, 0.018, 0.018), (0.07, 0, 0.018, 0.021, 0.021), (0.135, 0.001, 0.022, 0.021, 0.021), (0.175, 0.001, 0.021, 0.017, 0.017), (0.200, -0.001, 0.014, 0.010, 0.011), (0.212, -0.002, 0.001, 0.001, 0.001)], "eel", "eel")
    back, under = (lambda x: top[0](x) + top[2](x) * 0.96), (lambda x: top[0](x) - top[3](x) * 0.96)
    fish_eye(0.178, 0.0150, 0.0105, 0.0048)
    for edge, way, start in ((back, 1, 0.11), (under, -1, 0.02)):
        leaf("eelfin", [[V((x - 0.006 * u, 0, edge(x) + way * u * 0.011 * math.sin(math.pi * clamp(0.12 + 0.76 * i / 59)) ** 0.5)) for i, x in enumerate(np.linspace(start, -0.25, 60))] for u in (0, 0.5, 1)])
    for s in SIDES:
        leaf("eelfin", [[V((0.115 - 0.040 * u, s * (0.021 + 0.016 * u), -0.004 + (0.013 - 0.026 * t) * (0.5 + 0.8 * math.sin(math.pi * min(u + 0.08, 1))))) for t in np.linspace(0, 1, 7)] for u in np.linspace(0, 1, 7)])
        limb("tip", [(0.2085, s * 0.002, -0.0055), (0.198, s * 0.0120, -0.0085), (0.183, s * 0.0185, -0.0085)], (0.0004, 0.0009, 0.0004), 5)


def crab():
    def carapace(d):
        front = max(d.x, 0)
        return 1 + 0.05 * math.cos(3 * math.atan2(d.y, d.x)) * (1 - abs(d.z)) + 0.02 * rumple(d, 0.35) + (0.018 * math.cos(38 * math.atan2(d.y, d.x)) * front if abs(d.z) < 0.25 else 0)
    ball("shell", (0, 0, 0.026), (0.040, 0.060, 0.0165), rows=18, sides=56, shape=carapace)
    ball("joint", (-0.004, 0, 0.016), (0.030, 0.046, 0.011), rows=8, sides=24)
    for s in SIDES:
        limb("shell", [(0.034, s * 0.014, 0.028), (0.041, s * 0.016, 0.034)], (0.0026, 0.0020), 8)
        ball("eye", (0.0425, s * 0.0163, 0.0352), (0.0030, 0.0030, 0.0030), rows=6, sides=10)
        for k in range(2):
            limb("joint", [(0.036, s * (0.006 + 0.003 * k), 0.025), (0.052, s * (0.012 + 0.006 * k), 0.034), (0.064, s * (0.022 + 0.010 * k), 0.032)], (0.0008, 0.0002), 5)
        for k, (x, turn, long) in enumerate(((0.020, 0.55, 0.96), (0.006, 0.12, 1.08), (-0.008, -0.30, 1.04), (-0.022, -0.75, 0.86))):
            way = V((math.sin(turn), s * math.cos(turn), 0))
            root = V((x, s * 0.044, 0.018))
            knee, shin, toe = root + way * 0.046 * long + UP * 0.030, root + way * 0.082 * long + UP * 0.010, root + way * 0.106 * long - UP * 0.019
            limb("shell", [root, root.lerp(knee, 0.5) + UP * 0.004, knee], (0.0052, 0.0062, 0.0046), 10, 0.62)
            limb("shell", [knee, knee.lerp(shin, 0.5) + UP * 0.003, shin], (0.0044, 0.0046, 0.0034), 10, 0.62)
            limb("shell", [shin, shin.lerp(toe, 0.7)], (0.0033, 0.0018), 8, 0.7)
            limb("tip", [shin.lerp(toe, 0.68), toe], (0.0019, 0.0003), 7)
            for p, r in ((knee, 0.0048), (shin, 0.0037)):
                ball("joint", p, (r, r, r), rows=6, sides=10)
        elbow, wrist = V((0.052, s * 0.070, 0.024)), V((0.078, s * 0.050, 0.020))
        limb("shell", [(0.024, s * 0.040, 0.020), (0.036, s * 0.060, 0.026), elbow], (0.0065, 0.0082, 0.0068), 12)
        ball("joint", elbow, (0.0070, 0.0070, 0.0070), rows=8, sides=12)
        limb("shell", [elbow, (0.066, s * 0.063, 0.024), wrist], (0.0066, 0.0088, 0.0060), 12)
        ball("joint", wrist, (0.0060, 0.0060, 0.0060), rows=8, sides=12)
        hand = V((0.100, s * 0.030, 0.018))
        limb("shell", [wrist, wrist.lerp(hand, 0.45) + V((0.004, s * 0.004, 0)), hand], (0.0055, 0.0132, 0.0095), 16, 0.66)
        limb("shell", [hand + V((-0.002, s * 0.006, 0)), (0.114, s * 0.024, 0.017), (0.119, s * 0.013, 0.016)], (0.0066, 0.0046, 0.0026), 10, 0.75)
        limb("tip", [(0.1185, s * 0.0145, 0.0161), (0.1175, s * 0.006, 0.0155)], (0.0029, 0.0004), 8)
        limb("shell", [hand + V((-0.008, -s * 0.005, 0)), (0.103, s * 0.016, 0.018), (0.110, s * 0.009, 0.017)], (0.0052, 0.0038, 0.0022), 10, 0.75)
        limb("tip", [(0.1090, s * 0.0100, 0.0171), (0.1140, s * 0.0045, 0.0162)], (0.0024, 0.0004), 8)


def shrimp():
    path = spine([(0.030, 0, 0.010), (0.016, 0, 0.0125), (0.002, 0, 0.0125), (-0.012, 0, 0.0095), (-0.022, 0, 0.0035), (-0.026, 0, -0.004)], 7)
    size = flow([(0, 0.0012), (0.10, 0.0048), (0.30, 0.0072), (0.44, 0.0070), (0.60, 0.0056), (0.85, 0.0034), (1.0, 0.0016)])
    n = len(path)
    limb("prawn", path, [size(i / (n - 1)) * (1 + (0.07 * math.cos(i * 1.75) if i > n * 0.45 else 0)) for i in range(n)], 14, 1.12, steps=1)
    ball("roe", (0.018, 0, 0.0165), (0.0070, 0.0042, 0.0030), rows=8, sides=12)
    limb("prawn", [(0.028, 0, 0.0128), (0.040, 0, 0.0160)], (0.0016, 0.0002), 6)
    for k in (-2, -1, 0, 1, 2):
        leaf("prawn", [[V((-0.0255 - 0.0045 * u, (0.0022 * k + 0.0016 * (t - 0.5)) * (0.5 + 1.0 * u), -0.004 - 0.0105 * u + 0.0012 * abs(k) * u)) for t in (0, 0.5, 1)] for u in (0, 0.5, 1)])
    for s in SIDES:
        for k in range(2):
            limb("prawn", [(0.029, s * 0.0020, 0.011), (0.052, s * (0.010 + 0.006 * k), 0.020 - 0.004 * k), (0.078 - 0.012 * k, s * (0.026 + 0.012 * k), 0.014)], (0.0005, 0.0003, 0.0001), 4, steps=5)
        for k in range(5):
            x = 0.022 - 0.0058 * k
            limb("prawn", [(x, s * 0.0035, 0.006), (x + 0.003 - 0.001 * k, s * 0.0110, 0.0035), (x + 0.004 - 0.0025 * k, s * 0.0135, -0.0065)], (0.0009, 0.0006, 0.0002), 5, steps=3)
        for k in range(4):
            x = -0.004 - 0.0045 * k
            limb("prawn", [(x, s * 0.0025, 0.005 - 0.0018 * k), (x - 0.002, s * 0.0042, -0.0030 - 0.0014 * k)], (0.0011, 0.0004), 5, steps=2)


def octopus():
    rows, sides = 62, 160
    high = flow([(0, 0.215), (0.05, 0.211), (0.10, 0.197), (0.16, 0.172), (0.25, 0.122), (0.38, 0.048), (0.50, -0.008), (0.65, -0.065), (0.85, -0.135), (1, -0.165)])
    wide_ = flow([(0, 0.0), (0.05, 0.040), (0.10, 0.066), (0.16, 0.085), (0.25, 0.096), (0.36, 0.085), (0.47, 0.073), (0.60, 0.115), (0.80, 0.205), (1, 0.285)])
    rings = []
    for u in np.linspace(0, 1, rows):
        skirt = ease(0.50, 1.0, u)
        ring = []
        for a in np.linspace(0, math.tau, sides, endpoint=False):
            arm = 0.5 + 0.5 * math.cos(8 * a)
            r = wide_(u) * (1 + skirt * (0.20 * arm ** 1.4 - 0.13 * (1 - arm)))
            z = high(u) - skirt * 0.045 * arm + skirt * 0.030 * (1 - arm) + 0.004 * rumple((r * math.cos(a), r * math.sin(a), high(u)), 0.03)
            ring.append(V((r * math.cos(a) * 1.06 - 0.030 * (1 - ease(0.1, 0.5, u)), r * math.sin(a), z)))
        rings.append(ring + ring[:1])
    split = int(rows * 0.60)
    leaf("mantle", rings[:split + 1])
    leaf("web", rings[split:])
    for k in range(8):
        a = math.tau * k / 8
        d, across = V((math.cos(a), math.sin(a), 0)), V((-math.sin(a), math.cos(a), 0))
        curl = 0.8 + 0.5 * rand.random()
        x_ = lambda q: V((q.x * 1.06, q.y, q.z))
        size = lambda t: lerp(0.0185, 0.0062, t)
        along = [(t, 0.56 + 0.44 * t) for t in np.linspace(0, 1, 9)]
        path = [x_(d * wide_(u) * (1 + 0.20 * ease(0.5, 1, u)) + UP * (high(u) - 0.045 * ease(0.5, 1, u) - size(t) * 0.55)) for t, u in along]
        end = path[-1]
        path += [end + d * 0.045 - UP * 0.012 + across * 0.010, end + d * 0.078 + UP * 0.012 + across * 0.022, end + d * 0.072 + UP * (0.040 + 0.012 * curl) + across * 0.032, end + d * 0.048 + UP * (0.046 + 0.008 * curl) + across * 0.034]
        limb("arm", path, [size(t) for t, _ in along] + [0.0050, 0.0036, 0.0022, 0.0009], 12, steps=5)
        for t in np.linspace(0.06, 0.97, 17):
            u = 0.56 + 0.44 * t
            r = lerp(0.0062, 0.0022, t)
            p = x_(d * wide_(u) * (1 + 0.20 * ease(0.5, 1, u)) + UP * (high(u) - 0.045 * ease(0.5, 1, u) - size(t) * 0.55))
            ball("sucker", p - (UP * 0.9 + d * 0.45).normalized() * size(t) * 0.96, (r, r, r * 0.8), rows=5, sides=9)
    for s in SIDES:
        blade = []
        for u in np.linspace(0, 1, 16):
            broad = 0.036 + 0.036 * math.sin(math.pi * min(u * 0.82 + 0.10, 1)) ** 0.8 if u < 0.97 else 0.018
            mid = V((-0.036 - 0.030 * u * u, s * (0.076 + 0.150 * u), 0.128 + 0.048 * math.sin(u * 1.7)))
            blade.append([mid + V((broad * t, 0, 0.007 * (1 - t * t) * (1 - u) * lift)) for lift, ts in ((1, np.linspace(-1, 1, 10)), (-1, np.linspace(1, -1, 10))) for t in ts])
        leaf("mantle", blade)
        ball("mantle", (0.050, s * 0.064, 0.020), (0.030, 0.022, 0.030), rows=10, sides=20)
        ball("eye", (0.056, s * 0.0755, 0.020), (0.0205, 0.0140, 0.0205), rows=12, sides=22)
    limb("mantle", [(-0.030, 0, 0.055), (-0.085, 0, 0.018), (-0.115, 0, -0.012)], (0.022, 0.017, 0.013), 14)


def jelly():
    rows, sides = 26, 72
    rings, inner = [], []
    for u in np.linspace(0, 1, rows):
        a = u * math.pi * 0.54
        r, z = 0.150 * math.sin(a) ** 0.92 if u else 0, 0.135 * math.cos(a)
        lobes = lambda b: 1 + 0.012 * math.cos(16 * b) * u
        rings.append([V((r * lobes(b) * math.cos(b), r * lobes(b) * math.sin(b), z)) for b in np.linspace(0, math.tau, sides + 1)])
        inner.append([V((0.90 * r * math.cos(b), 0.90 * r * math.sin(b), 0.80 * z - 0.002)) for b in np.linspace(0, math.tau, sides + 1)])
    leaf("bell", rings + inner[::-1])
    for k in range(8):
        a = math.tau * k / 8
        d = V((math.cos(a), math.sin(a), 0))
        limb("gut", [d * 0.012 + UP * 0.100, d * 0.070 + UP * 0.088, d * 0.115 + UP * 0.050, d * 0.134 + UP * 0.002], (0.0030, 0.0024, 0.0018), 6)
        limb("gut", [d * 0.040 + UP * 0.092, d * 0.050 + UP * 0.066, d * 0.052 + UP * 0.040], (0.0050, 0.0078, 0.0020), 8)
    limb("gut", [(0, 0, 0.102), (0.004, 0, 0.060), (0, 0.004, 0.020), (0.003, 0, -0.012)], (0.026, 0.015, 0.012, 0.018), 14)
    for k in range(64):
        a = math.tau * (k + 0.35 * rand.random()) / 64
        d, across, long = V((math.cos(a), math.sin(a), 0)), V((-math.sin(a), math.cos(a), 0)), 0.22 + 0.30 * rand.random()
        sway = (rand.random() - 0.5) * 0.05
        limb("strand", [d * 0.147 - UP * 0.004, d * 0.170 - UP * long * 0.22 + across * sway, d * 0.150 - UP * long * 0.62 - across * sway, d * 0.135 - UP * long], (0.0017, 0.0013, 0.0009, 0.0004), 4, steps=7)


def seapig():
    ball("pig", (0, 0, 0.056), (0.074, 0.035, 0.033), rows=22, sides=30, shape=lambda d: 1 + 0.10 * rumple(d, 0.5, 3) + 0.05 * math.cos(9 * d.x) * (1 - abs(d.x)))
    for s in SIDES:
        for k in range(6):
            x = 0.050 - 0.020 * k
            wide_ = 0.030 * math.sqrt(max(1 - (x / 0.074) ** 2, 0.05))
            limb("foot", [(x, s * wide_ * 0.6, 0.038), (x + 0.004, s * (wide_ + 0.012), 0.024), (x + 0.007, s * (wide_ + 0.015), 0.0)], (0.0085, 0.0068, 0.0078), 10)
        for x, long, lean in ((0.034, 0.075, 0.030), (-0.026, 0.060, -0.028)):
            limb("foot", [(x, s * 0.013, 0.082), (x + lean * 0.4, s * 0.022, 0.082 + long * 0.55), (x + lean, s * 0.030, 0.082 + long)], (0.0050, 0.0030, 0.0010), 8)
    for k in range(10):
        a = math.tau * k / 10
        limb("foot", [(0.060, 0.012 * math.cos(a), 0.034 + 0.008 * math.sin(a)), (0.076, 0.021 * math.cos(a), 0.024 + 0.012 * math.sin(a)), (0.080, 0.024 * math.cos(a), 0.014 + 0.012 * math.sin(a))], (0.0030, 0.0026, 0.0048), 7)


def brittlestar():
    ball("star", (0, 0, 0.007), (0.017, 0.017, 0.0055), rows=8, sides=30, shape=lambda d: 1 + 0.10 * math.cos(5 * math.atan2(d.y, d.x)))
    for k in range(5):
        a, bend = math.tau * k / 5, 0.6 * (rand.random() - 0.5)
        points = [V((r * math.cos(a + bend * math.sin(r * 42) + 0.5 * bend), r * math.sin(a + bend * math.sin(r * 42) + 0.5 * bend), 0.0045 + 0.004 * max(math.sin(r * 60 + k), 0))) for r in np.linspace(0.012, 0.150, 34)]
        limb("star", points, [lerp(0.0042, 0.0007, i / 33) * (1.12 if i % 2 else 0.9) for i in range(34)], 7, 0.75, steps=1)


def sealily():
    limb("stalk", [(0, 0, -0.03), (0.012, 0.004, 0.14), (0.004, -0.006, 0.30), (0.030, 0.004, 0.44)], (0.0048, 0.0036, 0.0034, 0.0044), 7)
    top = V((0.030, 0.004, 0.44))
    ball("lily", top + UP * 0.006, (0.010, 0.010, 0.012), rows=7, sides=12)
    for k in range(14):
        a = math.tau * k / 14
        d, across = V((math.cos(a), math.sin(a), 0)), V((-math.sin(a), math.cos(a), 0))
        path = spine([top + UP * 0.010, top + d * 0.045 + UP * 0.050, top + d * 0.095 + UP * 0.115, top + d * 0.120 + UP * 0.185, top + d * 0.098 + UP * 0.225], 7)
        limb("lily", path, (0.0032, 0.0026, 0.0018, 0.0007), 5, steps=1)
        for i in range(3, len(path) - 1):
            long = 0.021 * math.sin(math.pi * (0.10 + 0.86 * i / len(path)))
            for s in SIDES:
                p, way = path[i], (path[i + 1] - path[i])
                f.add("lily", [p, p + way * 0.55, p + across * s * long + way * 1.5 + d * long * 0.25], [[0, 1, 2]])


def sponge():
    limb("glass", [(0, 0, -0.03), (0.006, 0, 0.10), (-0.004, 0.004, 0.22)], (0.0045, 0.0050, 0.0095), 9)
    rows = []
    for u in np.linspace(0, 1, 26):
        out = u < 0.62
        t = u / 0.62 if out else (1 - u) / 0.38
        r = lerp(0.008, 0.062, math.sin(t * 1.35) / math.sin(1.35)) * (1 if out else 0.86)
        rows.append([V((-0.004 + r * (1 + 0.10 * rumple((math.cos(a), math.sin(a), t * 2), 0.6)) * math.cos(a), 0.004 + r * (1 + 0.10 * rumple((math.cos(a), math.sin(a), t * 2), 0.6)) * math.sin(a), 0.215 + 0.135 * t * (1 if out else 0.98) + 0.006 * rumple((math.cos(a), math.sin(a), 9), 0.3) * t)) for a in np.linspace(0, math.tau, 45)])
    leaf("glass", rows)


def knobble(v, size, high, seed=0.0):
    return V(v) + V((rumple(v, size, seed), rumple(v, size, seed + 9), rumple(v, size, seed + 21))) * high


def roughen(names, *layers):
    for name in names:
        part = f.parts.get(name)
        if part:
            for size, high in layers:
                part[0][:] = [knobble(v, size, high) for v in part[0]]


def skeleton():
    """a grey whale come to rest on its belly, the ribs still arching from the backbone into the mud"""
    line = flow([(-8.2, 0.07), (-6.0, 0.16), (-4.2, 0.42), (-2.2, 0.84), (-0.8, 0.90), (0.0, 0.62)])
    bend = lambda x: 0.55 * math.sin(max(-x - 2.5, 0) * 0.42) + 0.05 * math.sin(x * 2.1)
    x, k = -0.10, 0
    while x > -8.1:
        t = -x / 8.2
        r = flow([(0, 0.125), (0.10, 0.125), (0.40, 0.165), (0.62, 0.170), (0.80, 0.115), (1.0, 0.035)])(t)
        long = 0.045 if k < 6 else r * 1.18
        way = V((-1, (bend(x - 0.1) - bend(x)) / 0.1 * -1 * -1, (line(x - 0.1) - line(x)) / 0.1)).normalized()
        slip = V((0, 0.05 * rumple((k * 3.1, 0, 0), 1), 0))
        roll = 0.30 * rumple((k * 1.7, 4, 0), 1) + (1.1 if k in (31, 40) else 0)
        if k in (31, 40):
            slip = V((0, 0.42 if k == 31 else -0.30, r + 0.02 - line(x)))
        at = V((x, bend(x), line(x))) + slip
        side = way.cross(UP).normalized()
        up = side.cross(way).normalized()
        up, side = up * math.cos(roll) + side * math.sin(roll), side * math.cos(roll) - up * math.sin(roll)
        rows = []
        for u, w in ((0, 0.02), (0.004, 0.80), (0.05, 1.0), (0.16, 1.02), (0.24, 0.92), (0.5, 0.80), (0.76, 0.92), (0.84, 1.02), (0.95, 1.0), (0.996, 0.80), (1, 0.02)):
            rows.append([at + way * (u - 0.5) * long + (side * math.cos(a) * 1.05 + up * math.sin(a) * (0.94 if math.sin(a) < 0 else 0.86)) * r * w for a in np.linspace(0, math.tau, 25)])
        leaf("bone", rows)
        if t < 0.86:
            tall = r * flow([(0, 0.8), (0.12, 1.5), (0.45, 2.5), (0.65, 2.0), (0.86, 0.5)])(t)
            lean = 0.55
            for s in SIDES:
                limb("bone", [at + up * r * 0.72 + side * s * r * 0.55, at + up * r * 1.22 + side * s * r * 0.42, at + up * r * 1.55], (r * 0.20, r * 0.17, r * 0.14), 8, 1.6)
            plank("bone", at + up * r * 1.36, at + up * (r * 1.4 + tall) + way * tall * lean, way, side, r * 0.44, r * 0.52, r * 0.10)
            reach = r * flow([(0, 1.0), (0.15, 1.5), (0.45, 2.6), (0.65, 2.0), (0.86, 0.2)])(t)
            for s in SIDES:
                plank("bone", at + side * s * r * 0.80 + up * r * 0.12, at + side * s * (r * 0.8 + reach) + up * (0.05 if t > 0.32 else 0.10 + r * 0.4) * 1.0 - UP * reach * 0.10, way, up, r * 0.42, r * 0.56, r * 0.11)
        x -= long + (0.012 if k < 6 else 0.030 + 0.012 * rand.random())
        k += 1
    for j in range(13):
        root = -0.62 - 0.225 * j
        for s in SIDES:
            tilt = 0.10 * rumple((j * 2.3, s * 5, 1), 1)
            size = flow([(0, 0.62), (3, 0.95), (7, 1.0), (12, 0.72)])(j)
            z0, y0 = line(root), bend(root)
            if (j, s) in ((4, -1), (8, 1), (9, 1), (11, -1)):
                q = V((root - 0.3 + 0.35 * s, y0 + s * (1.75 + 0.25 * (j % 3)), 0.055))
                turn = 0.5 + j * 0.7
                d, n = V((math.cos(turn), math.sin(turn), 0)), V((-math.sin(turn), math.cos(turn), 0))
                limb("bone", [q - d * 0.85, q - d * 0.35 + n * 0.28, q + d * 0.25 + n * 0.32, q + d * 0.85 + UP * 0.02], (0.030, 0.052, 0.050, 0.044, 0.026), 12, 0.60, 9)
                continue
            broken = (j, s) in ((6, 1), (2, -1))
            points = [(root, y0 + s * 0.14, z0 + 0.10), (root - 0.03, y0 + s * 0.40 * size, z0 + 0.17), (root - 0.10, y0 + s * (0.86 + tilt) * size, z0 - 0.02), (root - 0.20, y0 + s * (1.12 + tilt) * size, z0 - 0.42), (root - 0.30, y0 + s * (1.13 + 1.6 * tilt) * size, z0 - 0.82), (root - 0.38, y0 + s * (1.00 + 2 * tilt) * size, min(z0 - 1.20, -0.12))]
            limb("bone", points[:4] if broken else points, (0.034, 0.046, 0.050, 0.052, 0.050, 0.040), 12, 0.62, 9)
    skull()
    for s in SIDES:
        fan = [[V((-0.55 + 0.52 * t * math.cos(b) - 0.25, s * (1.72 + 0.42 * t * math.sin(b)), 0.05 + 0.05 * t * math.cos(b * 2) + 0.03)) for b in np.linspace(-1.05, 1.05, 15)] for t in np.linspace(0.16, 1, 10)]
        leaf("bone", [row + [p - UP * 0.04 for p in row[::-1]] + row[:1] for row in fan])
        limb("bone", [(-0.62, s * 1.72, 0.07), (-0.30, s * 1.90, 0.08), (-0.10, s * 2.02, 0.07)], (0.10, 0.065, 0.095), 14)
        for k in range(2):
            limb("bone", [(-0.02, s * (2.02 + 0.13 * k), 0.06), (0.24, s * (2.20 + 0.15 * k), 0.05), (0.44, s * (2.34 + 0.16 * k), 0.045)], (0.055, 0.036, 0.048), 10)
        for k in range(9):
            p = V((0.60 + 0.13 * (k % 3) + 0.05 * rand.random(), s * (2.38 + 0.12 * (k // 3) + 0.12 * (k % 3)), 0.035))
            limb("bone", [p, p + V((0.09, s * 0.05, 0))], (0.026, 0.018, 0.024), 8)
    roughen(["bone"], (0.30, 0.020), (0.07, 0.007), (0.022, 0.0025))


def plank(mat, a, b, along, thin, w0, w1, thick):
    """a flat bony wing from a to b, widening along the spine and thin across it"""
    a, b = V(a), V(b)
    rows = []
    for t in np.linspace(0, 1, 9):
        w, h = lerp(w0, w1, t) * (1 if t < 0.95 else 0.72), thick * lerp(1.25, 0.72, t)
        rows.append([a.lerp(b, t) + along * w * math.cos(c) + thin * h * math.sin(c) for c in np.linspace(0, math.tau, 17)])
    leaf(mat, rows + [[b] * 17])


def skull():
    """long narrow arched rostrum, the blowhole notch, then the broad flat back of the head and its eye arches"""
    wide_ = flow([(-0.05, 0.30), (0.12, 0.56), (0.32, 0.60), (0.52, 0.44), (0.80, 0.33), (1.5, 0.215), (2.1, 0.10), (2.34, 0.02)])
    peak = flow([(-0.05, 0.50), (0.10, 0.74), (0.30, 0.90), (0.52, 0.90), (0.9, 0.80), (1.5, 0.58), (2.1, 0.27), (2.34, 0.13)])
    deep = flow([(-0.05, 0.22), (0.12, 0.10), (0.35, 0.06), (0.6, 0.30), (0.9, 0.42), (1.5, 0.37), (2.1, 0.16), (2.34, 0.10)])
    rows = []
    for x in np.linspace(-0.05, 2.34, 90):
        w, hi, lo = wide_(x), peak(x), deep(x)
        ring = []
        for a in np.linspace(-math.pi / 2, 1.5 * math.pi, 65):
            c, s = math.cos(a), math.sin(a)
            y, z = w * math.copysign(abs(c) ** 0.8, c), (hi + lo) / 2 + (hi - lo) / 2 * math.copysign(abs(s) ** (0.9 if s > 0 else 0.7), s)
            if s > 0:
                z -= 0.17 * math.exp(-((y / 0.085) ** 2)) * ease(0.45, 0.62, x) * (1 - ease(0.95, 1.35, x))
                z -= 0.045 * math.exp(-((y / 0.022) ** 2)) * ease(1.0, 1.3, x)
                z -= 0.030 * (math.exp(-(((abs(y) - w * 0.52) / 0.030) ** 2))) * ease(0.6, 0.9, x)
            ring.append(V((x, y, z)))
        rows.append(ring)
    leaf("bone", rows)
    leaf("bone", [[V((-0.05, 0, 0.36))] * 65, rows[0]])
    leaf("bone", [rows[-1], [V((2.345, 0, 0.115))] * 65])
    for s in SIDES:
        limb("bone", [(0.34, s * 0.46, 0.62), (0.36, s * 0.70, 0.56), (0.30, s * 0.86, 0.44), (0.22, s * 0.90, 0.34)], (0.15, 0.10, 0.085, 0.10), 16, 0.62, 8)
        limb("bone", [(0.18, s * 0.46, 0.50), (0.06, s * 0.70, 0.42), (0.04, s * 0.80, 0.22), (0.10, s * 0.80, 0.02)], (0.15, 0.12, 0.11, 0.09), 14, 0.8, 8)
        limb("bone", [(0.62, s * 0.34, 0.60), (0.56, s * 0.58, 0.52), (0.42, s * 0.78, 0.46)], (0.10, 0.060, 0.045), 12, 0.6, 8)
        ball("bone", (-0.075, s * 0.085, 0.36), (0.055, 0.070, 0.095), rows=10, sides=16)
        jaw = [(-0.10, s * 1.02, 0.10), (0.35, s * 1.22, 0.13), (1.05, s * 1.24, 0.12), (1.75, s * 0.92, 0.10), (2.42, s * 0.36, 0.07)]
        limb("bone", jaw, (0.105, 0.085, 0.080, 0.078, 0.070, 0.050), 16, 1.35, 12)
        ball("bone", (-0.13, s * 1.01, 0.13), (0.12, 0.10, 0.13), rows=10, sides=16)


LONG, DECK = 17.0, 5.4
deck_at = lambda x: DECK + 1.25 * (max(x, 0) / LONG) ** 2.2
stem_at = lambda z: LONG - 1.25 * (1 - clamp(z / 6.6)) ** 1.6


def half(x, z):
    """the wreck's half breadth: round bilges amidships, fining to a flared stem"""
    t = clamp(x / stem_at(z))
    full = 3.15 * (1 - t ** 3.1) ** 0.92
    bilge = clamp(z / lerp(1.1, 5.4, t ** 1.5)) ** lerp(0.42, 0.75, t)
    return max(full * bilge * (1 + 0.05 * ease(3.5, 6.5, z) * t), 0.025)


def gone(p):
    """how far the rust has got here"""
    return noise.noise(p * 0.42) * 0.6 + noise.noise(p * 1.15 + V((9, 3, 1))) * 0.3 + noise.noise(p * 3.1) * 0.16 + noise.noise(p * 8.0) * 0.07


def spared(grid, lost):
    """the part of a grid where lost is below nothing, cut along that line"""
    verts, at, faces, n = [], {}, [], len(grid[0])

    def corner(k):
        if k not in at:
            at[k] = len(verts)
            verts.append(grid[k // n][k % n])
        return at[k]

    def cut(a, b):
        a, b = min(a, b), max(a, b)
        if (a, b) not in at:
            u, v = lost[a // n][a % n], lost[b // n][b % n]
            at[a, b] = len(verts)
            verts.append(grid[a // n][a % n].lerp(grid[b // n][b % n], u / (u - v)))
        return at[a, b]
    for j in range(len(grid) - 1):
        for i in range(n - 1):
            ring, face = [j * n + i, j * n + i + 1, (j + 1) * n + i + 1, (j + 1) * n + i], []
            for a, b in zip(ring, ring[1:] + ring[:1]):
                here, there = lost[a // n][a % n] < 0, lost[b // n][b % n] < 0
                if here:
                    face.append(corner(a))
                if here != there:
                    face.append(cut(a, b))
            if len(face) > 2:
                faces.append(face)
    return verts, faces


def off_hull(x, z, s):
    e = 0.05
    return V((-(half(x + e, z) - half(x - e, z)) / (2 * e), s, -s * s * (half(x, z + e) - half(x, z - e)) / (2 * e))).normalized()


def torn(z):
    return 1.6 + 1.7 * noise.noise(V((0, 0, z * 0.55))) + 0.7 * noise.noise(V((3, 0, z * 2.1))) + 0.35 * z / 6


def wasted(p, s):
    """above nought where the plating has torn or rusted away"""
    return max((torn(p.z) - p.x) * 0.6, gone(p + V((0, s * 7, 0))) - (0.42 - 0.10 * ease(3, 6.5, p.z) + 0.25 * ease(12, 16.5, p.x) + 0.5 * (1 - ease(0.9, 1.6, p.z))))


def wreck():
    """the fore part of an old iron steamer, broken off at the hold and standing in the mud"""
    columns, rows = 230, 92
    for s in SIDES:
        grid = []
        for j in range(rows + 1):
            row = []
            for i in range(columns + 1):
                t = i / columns
                z = (j / rows) * (deck_at(t * LONG) + 0.95)
                x = t * stem_at(z)
                y = half(x, z)
                dent = 0.10 * noise.noise(V((x * 0.5, s * 3, z * 0.6))) + 0.025 * math.sin(x * math.pi / 0.62) ** 8 * -1
                strake = 0.014 * (int(z / 0.92) % 2)
                row.append(V((x, s * (y + (dent * min(y, 1)) + strake), z)))
            grid.append(row)
        lost = [[wasted(p, s) for p in row] for row in grid]
        f.add("rust", *spared(grid, lost))
        for k in range(24):
            x = 0.7 + 0.66 * k
            top_ = deck_at(x) - 0.05 if x > 2.2 else 1.5 + 2.5 * rand.random()
            backed = list(takewhile(lambda z: x > torn(z) - 0.22, np.linspace(0.1, top_, 60)))
            if len(backed) < 8:
                continue
            pts = [V((x, s * (half(x, z) - 0.07), z)) for z in np.linspace(backed[0], backed[-1], 26)]
            for a in (0.0, 0.09):
                leaf("dark", [[p + V((a if v else 0, 0, 0)) - V((0, s * 0.10 * u, 0)) for p in pts] for u, v in ((0, 0), (1, 0), (1, 1))])
        rail_ = [V((x, s * (half(x, deck_at(x) + 0.95) + 0.02), deck_at(x) + 0.96)) for x in np.linspace(3.4, LONG - 0.15, 60)]
        limb("dark", rail_, (0.055, 0.055), 10, 0.5, steps=1)
        for z in (0.92 * 4, 0.92 * 5):
            limb("dark", [V((x, s * (half(x, z) + 0.025), z)) for x in np.linspace(4.0, 16.0, 50)], (0.030, 0.030), 6, steps=1)
        hawse(s)
        for x in (7.0, 9.1, 11.2, 13.2):
            z = deck_at(x) - 1.25
            way = off_hull(x, z, s)
            at = V((x, s * half(x, z), z)) + way * 0.045
            f.torus("brass" if x == 9.1 else "dark", at, way, 0.20, 0.036, 26, 10)
            f.lathe("void", at - way * 0.022, at - way * 0.012, [(0.19, 0), (0.001, 1)], 26)
    forecastle()
    rusticles()
    with f.turned((0, 0, GROUNDED["wreck"] - 0.03)):
        debris()
    roughen(["rust", "dark", "wood"], (0.55, 0.030), (0.12, 0.012))


def hawse(s):
    z = deck_at(14.6) - 0.85
    at = V((14.6, s * (half(14.6, z) + 0.02), z))
    way = off_hull(14.6, z, s)
    f.torus("dark", at, way, 0.24, 0.085, 24, 12)
    f.lathe("void", at + way * 0.015, at + way * 0.025, [(0.24, 0), (0.001, 1)], 24)
    if s < 0:
        hang = [at + way * 0.10, at + way * 0.26 - UP * 0.35, at + way * 0.24 - UP * 1.6, at + way * 0.24 - UP * 3.6, V((14.9, at.y - 0.6, 0.90)), V((13.9, at.y - 1.7, 0.80)), V((12.4, at.y - 2.3, 0.79)), V((11.2, at.y - 1.9, 0.79))]
        links(hang)
        return
    shank = at + way * 0.17
    limb("dark", [shank + UP * 0.15, shank - UP * 1.15], (0.085, 0.105), 12, 1.0, 2)
    crown = shank - UP * 1.2
    fore = way.cross(UP).normalized()
    limb("dark", [crown - fore * 0.52, crown, crown + fore * 0.52], (0.11, 0.16, 0.11), 12, 0.8, 4)
    for d in SIDES:
        limb("dark", [crown + fore * 0.46 * d, crown + fore * 0.54 * d + UP * 0.40 + way * 0.05, crown + fore * 0.45 * d + UP * 0.86 + way * 0.09], (0.13, 0.17, 0.02), 12, 0.35, 5)


def links(points):
    path = spine(points, 60)
    step, since, flip = 0.235, 0, False
    for a, b in zip(path, path[1:]):
        since += (b - a).length
        if since < step:
            continue
        since, flip = 0, not flip
        way = (b - a).normalized()
        side = way.cross(UP if abs(way.z) < 0.9 else FORE).normalized()
        across = side if flip else way.cross(side)
        ring = [a + way * 0.115 * math.cos(c) * 1.45 + across * 0.085 * math.sin(c) for c in np.linspace(0, math.tau, 14, endpoint=False)]
        f.tube("dark", ring, 0.030, 7, closed=True)


def forecastle():
    lay = lambda x, y, d=0.0: V((x, y, deck_at(x) - 0.02 * y * y + d))
    for k in range(-24, 25):
        y = 0.125 * k
        run = [x for x in np.arange(3.2, 16.6, 0.30) if abs(y) < half(x, deck_at(x)) - 0.10]
        piece = []
        for x in run + [None]:
            gone = x is None or noise.noise(V((x * 0.30, y * 0.55, 4))) + 0.35 * noise.noise(V((x * 1.4, y * 3, 8))) > 0.13 + 0.12 * ease(9, 14, x) or x < 3.9 + 1.4 * noise.noise(V((y * 1.7, 2, 5)))
            if not gone:
                piece.append(x)
            else:
                if len(piece) > 1:
                    f.add("wood", *board([lay(x, y, 0.05 + 0.02 * noise.noise(V((x, y * 9, 0)))) for x in piece], 0.055, 0.032))
                piece = []
    for x in np.arange(2.6, 16.4, 0.62):
        w = half(x, deck_at(x)) - 0.08
        sag = -0.25 * ease(5.5, 2.4, x)
        f.add("dark", *board([lay(x, y, -0.07 + sag * (1 - (y / w) ** 2)) for y in np.linspace(-w, w, 14)], 0.05, 0.075))
    for a, b in (((5.0, 1.25), (8.2, 1.25)), ((8.2, 1.25), (8.2, -1.25)), ((8.2, -1.25), (5.0, -1.25)), ((5.0, -1.25), (5.0, 1.25))):
        leaf("rust", [[lay(lerp(a[0], b[0], t), lerp(a[1], b[1], t), h) for t in np.linspace(0, 1, 16)] for h in np.linspace(-0.1, 0.62, 5)])
        limb("dark", [lay(lerp(a[0], b[0], t), lerp(a[1], b[1], t), 0.63) for t in np.linspace(0, 1, 9)], (0.045, 0.045), 8, steps=1)
    winch(12.2)
    for s in SIDES:
        for x in (10.3, 14.1):
            for d in (-0.19, 0.19):
                y = s * (half(x, deck_at(x)) - 0.42)
                f.lathe("dark", lay(x + d, y, 0), lay(x + d, y, 0.48), [(0.125, 0), (0.095, 0.10), (0.090, 0.72), (0.128, 0.80), (0.128, 0.95), (0.09, 1), (0.001, 1)], 18)
            f.box("dark", lay(x, y, 0.04), (0.72, 0.32, 0.07), 0.01, 1)
        stood = []
        for x in np.arange(4.4, 16.4, 0.95):
            if noise.noise(V((x * 0.8, s * 4, 2))) > 0.12:
                continue
            stood.append(x)
            foot_, lean = V((x, s * (half(x, deck_at(x) + 0.95) + 0.02), deck_at(x) + 0.95)), V((0.25 * noise.noise(V((x, s, 1))), s * 0.30 * noise.noise(V((x, s, 5))), 0))
            limb("dark", [foot_, foot_ + UP * 0.55 + lean * 0.35, foot_ + UP * 1.02 + lean], (0.026, 0.022, 0.022), 7, steps=4)
        tip = lambda x, h: V((x + h * 0.25 * noise.noise(V((x, s, 1))), s * (half(x, deck_at(x) + 0.95) + 0.02 + h * 0.30 * noise.noise(V((x, s, 5)))), deck_at(x) + 0.95 + h))
        for a, b in zip(stood, stood[1:]):
            for h in (0.52, 1.0):
                if noise.noise(V((a * 2.1, h * 7, s * 3))) < 0.16:
                    limb("dark", [tip(a, h), (tip(a, h) + tip(b, h)) / 2 - UP * 0.10 * (b - a) * (1.2 - h), tip(b, h)], (0.016, 0.016), 6, steps=5)
    limb("rust", [lay(9.6, 0.1, -0.2), lay(9.6, 0.1, 1.3), lay(9.55, 0.16, 2.2)], (0.24, 0.225, 0.215), 22)
    a, b = V((9.05, -2.30, 8.35)), V((7.25, -8.75, 0.45))
    limb("rust", [a.lerp(b, t) for t in np.linspace(0, 1, 26)], (0.215, 0.205, 0.17, 0.135, 0.12), 20, steps=1)
    down = (b - a).normalized()
    f.lathe("dark", a.lerp(b, 0.63), a.lerp(b, 0.63) + down * 0.95, [(0.16, 0), (0.44, 0.01), (0.50, 0.5), (0.47, 1), (0.44, 1), (0.46, 0.5), (0.40, 0.04), (0.16, 0.05)], 24)
    for q, end in ((0.18, (10.4, -5.2)), (0.40, (9.6, -7.0)), (0.62, (5.0, -7.4)), (0.85, (8.9, -9.6))):
        p = a.lerp(b, q)
        limb("dark", [p, p.lerp(V((*end, 0.8)), 0.5) - UP * 0.5, V((*end, 0.76)), V((end[0] + 0.9, end[1] - 0.6, 0.77))], (0.018, 0.018), 6)


def board(path, wide, thick):
    way = (path[-1] - path[0]).normalized()
    side = way.cross(UP).normalized()
    ring = ((-1, -1), (1, -1), (1, 1), (-1, 1))
    verts = [p + side * wide * u + UP * thick * v for p in path for u, v in ring]
    faces = [[i * 4 + k, i * 4 + (k + 1) % 4, i * 4 + 4 + (k + 1) % 4, i * 4 + 4 + k] for i in range(len(path) - 1) for k in range(4)]
    return verts, faces + [[3, 2, 1, 0], [len(verts) - 4 + k for k in range(4)]]


def winch(x):
    z = deck_at(x)
    f.lathe("dark", (x, -1.25, z + 0.62), (x, 1.25, z + 0.62), [(0.10, 0), (0.24, 0.01), (0.17, 0.10), (0.26, 0.17), (0.12, 0.18), (0.12, 0.26), (0.36, 0.27), (0.36, 0.30), (0.23, 0.31), (0.20, 0.42), (0.36, 0.45), (0.36, 0.55), (0.20, 0.58), (0.23, 0.69), (0.36, 0.70), (0.36, 0.73), (0.12, 0.74), (0.12, 0.82), (0.26, 0.83), (0.17, 0.90), (0.24, 0.99), (0.10, 1), (0.001, 1)], 30)
    for y in (-0.72, 0.72):
        f.box("dark", (x, y, z + 0.32), (0.62, 0.10, 0.70), 0.02, 1)
    f.box("rust", (x - 0.10, 0, z + 0.06), (1.3, 1.9, 0.12), 0.02, 1)
    f.lathe("dark", (x - 0.55, -0.45, z + 0.40), (x + 0.10, -0.45, z + 0.40), [(0.17, 0), (0.17, 0.9), (0.10, 1), (0.001, 1)], 18)


def icicle(p, long, r):
    """a drip of rust"""
    wander = [V((0.10 * long * (rand.random() - 0.5), 0.10 * long * (rand.random() - 0.5), 0)) for _ in range(4)]
    limb("rusticle", [p + UP * 0.03, p - UP * long * 0.3 + wander[0], p - UP * long * 0.65 + wander[1], p - UP * long + wander[2]], (r * 0.8, r * 1.15, r * 0.95, r * 0.75, r * 0.12), 7, 1.0, 4)


def rusticles():
    for s in SIDES:
        for _ in range(520):
            x = 2.4 + 14.0 * rand.random()
            clumpy = noise.noise(V((x * 0.9, s * 5, 0)))
            if clumpy < -0.12:
                continue
            z = 1.6 + (deck_at(x) - 1.4) * rand.random() if rand.random() < 0.22 else rand.choice((deck_at(x) + 0.93, deck_at(x) + 0.93, deck_at(x) - 0.03, 0.92 * 5, 0.92 * 4, deck_at(x) - 1.45))
            if any(wasted(V((x + a, s * half(x, z), z)), s) > -0.02 for a in (-0.05, 0, 0.05)):
                continue
            long = (0.10 + 0.75 * rand.random() ** 2.2) * (1.0 + clumpy)
            icicle(V((x, s * (half(x, z) + 0.035 + 0.03 * rand.random()), z)), long, 0.018 + 0.030 * rand.random())
    for _ in range(170):
        z = 1.2 + 4.6 * rand.random()
        s, x = rand.choice(SIDES), torn(z) + 0.12
        if wasted(V((x, s * half(x, z), z)), s) < -0.02:
            icicle(V((x, s * half(x, z), z)), 0.10 + 0.6 * rand.random() ** 2, 0.015 + 0.022 * rand.random())
    for _ in range(120):
        x = 2.7 + 13.5 * rand.random()
        w = half(x, deck_at(x)) - 0.2
        icicle(V((2.6 + 0.62 * round((x - 2.6) / 0.62), w * (2 * rand.random() - 1), deck_at(x) - 0.14)), 0.10 + 0.5 * rand.random() ** 2, 0.014 + 0.018 * rand.random())


def debris():
    """what spilled as she broke: the boiler, bent plates and a little of the pantry"""
    a, b = V((-6.9, 1.4, 1.10)), V((-4.1, 2.3, 1.22))
    way = (b - a).normalized()
    f.lathe("rust", a, b, [(0.001, 0), (1.30, 0.0), (1.38, 0.02), (1.38, 0.32), (1.41, 0.325), (1.41, 0.355), (1.38, 0.36), (1.38, 0.66), (1.41, 0.665), (1.41, 0.695), (1.38, 0.70), (1.38, 0.98), (1.30, 1.0), (0.001, 1)], 60)
    side = way.cross(UP).normalized()
    up = side.cross(way)
    for u, v in ((-0.68, -0.42), (0.0, -0.72), (0.68, -0.42)):
        p = b + side * u + up * v
        f.torus("dark", p + way * 0.01, way, 0.30, 0.055, 28, 10)
        f.lathe("void", p + way * 0.004, p + way * 0.012, [(0.29, 0), (0.29, 1), (0.001, 1)], 28)
    for k in range(40):
        r, c = 0.95 * math.sqrt((k + 0.5) / 40), 2.4 * k
        p = b + side * r * math.cos(c) + up * (0.28 + r * 0.72 * abs(math.sin(c)))
        f.rod("dark", p - way * 0.01, p + way * 0.035, 0.030, 8)
    for k in range(26):
        c, r = rand.random() * math.tau, 1.5 + 5.5 * rand.random()
        q = V((-2.6 + r * math.cos(c) * 1.1, r * math.sin(c), 0.02 + 0.10 * rand.random()))
        if q.x > 1 and abs(q.y) < 3.4 or (q - V((-5.5, 1.8, 0))).length < 2.0:
            continue
        w, h, turn, tip = 0.3 + 1.0 * rand.random(), 0.25 + 0.6 * rand.random(), rand.random() * 6.3, 0.5 * (rand.random() - 0.3)
        d, n = V((math.cos(turn), math.sin(turn), tip * 0.5)), V((-math.sin(turn), math.cos(turn), tip))
        leaf("rust", [[q + d * w * u + n * h * v + UP * (0.16 * noise.noise(V((u * 1.3 + k, v * 1.3, 0))) + 0.05) for u in np.linspace(-0.5, 0.5, 12) if True] for v in np.linspace(-0.5, 0.5, 9)])
    for k in range(9):
        c = rand.random() * math.tau
        q = V((-1.4 + 1.9 * math.cos(c), -3.6 + 1.5 * math.sin(c), 0.036))
        d = V((math.cos(c * 7), math.sin(c * 7), 0.12))
        f.lathe("bottle", q, q + d * 0.30, [(0.001, 0), (0.036, 0.0), (0.040, 0.04), (0.040, 0.58), (0.015, 0.76), (0.014, 0.95), (0.018, 0.96), (0.018, 1), (0.001, 1)], 18)
    for k in range(8):
        q = V((-2.3 + 2.2 * rand.random(), -4.6 + 1.6 * rand.random(), 0.030))
        d = V((0.5 * (rand.random() - 0.5), 0.5 * (rand.random() - 0.5), 1)).normalized()
        f.lathe("china", q, q + d * 0.028, [(0.001, 0.25), (0.070, 0.25), (0.085, 0.55), (0.125, 1.0), (0.127, 0.86), (0.088, 0.30), (0.070, 0.0), (0.001, 0.0)], 30)
    limb("wood", [(-3.6, -2.6, 0.08), (-1.2, -1.7, 0.30), (0.6, -1.4, 0.75)], (0.10, 0.10), 8, 0.6)


MODELS = {
    "rattail": (rattail, 0.05, 60, ((0.55, -0.80, 0.30), (-0.04, 0, 0), 60)), "eelpout": (eelpout, 0.03, 60, ((0.45, -0.45, 0.22), (0, 0, 0), 60)), "crab": (crab, 0.05, 50, ((0.30, -0.22, 0.20), (0.02, 0, 0.02), 60)), "shrimp": (shrimp, 0.02, 60, ((0.10, -0.12, 0.06), (0.01, 0, 0.004), 60)),
    "octopus": (octopus, 0.14, 60, ((0.95, -1.05, 0.10), (0, 0, 0), 55)), "jelly": (jelly, 0.08, 60, ((0.6, -1.2, 0.10), (0, 0, -0.12), 50)), "seapig": (seapig, 0.05, 60, ((0.30, -0.32, 0.18), (0, 0, 0.06), 60)), "brittlestar": (brittlestar, 0.02, 60, ((0.25, -0.30, 0.30), (0, 0, 0), 60)),
    "sealily": (sealily, 0.05, 60, ((0.8, -1.0, 0.5), (0, 0, 0.33), 60)), "sponge": (sponge, 0.05, 60, ((0.6, -0.7, 0.5), (0, 0, 0.18), 60)), "skeleton": (skeleton, 0.9, 50, ((6.5, -8.5, 4.0), (-2.4, 0, 0.3), 42)), "wreck": (wreck, 1.6, 40, ((21, -15, 8.0), (6.0, -1, 3.0), 34)),
}
GROUNDED = {"skeleton": 0.0, "wreck": 0.75}


def made(name):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    f.parts.clear()
    rand.seed(5)
    build, reach, sharp, view = MODELS[name]
    build()
    pieces = f.objects({k: (TINTS[k], 0.6) for k in f.parts}, {})
    whole = join(list(pieces.values()), name)
    only(whole)
    bpy.ops.object.shade_smooth_by_angle(angle=math.radians(sharp))
    mesh = whole.data
    count = len(mesh.vertices)
    print("TRIANGLES", name, sum(len(p.vertices) - 2 for p in mesh.polygons))
    tint = np.ones((count, 4))
    for p in mesh.polygons:
        tint[list(p.vertices), :3] = TINTS[mesh.materials[p.material_index].name]
    shade = mesh.color_attributes.new("shade", "FLOAT_COLOR", "POINT")
    mesh.color_attributes.active_color = shade
    if name in GROUNDED:
        bpy.ops.mesh.primitive_plane_add(size=80, location=(0, 0, GROUNDED[name]))
        bpy.context.object.name = "ground"
    use_gpu(64)
    scene = bpy.context.scene
    scene.world = bpy.data.worlds.new("sky")
    scene.world.light_settings.distance = reach
    only(whole)
    tint[:, 3] = 0.02
    out = np.empty(count * 4, np.float32)
    for _ in SIDES:
        bpy.ops.object.bake(type="AO", target="VERTEX_COLORS")
        shade.data.foreach_get("color", out)
        tint[:, 3] = np.maximum(tint[:, 3], np.clip(out.reshape(-1, 4)[:, 0], 0, 1))
        mesh.flip_normals()
    print("SHADE", name, tint[:, 3].mean())
    shade.data.foreach_set("color", tint.astype(np.float32).ravel())
    return whole, view


def show(name, whole, view):
    for m in whole.data.materials:
        tree = m.node_tree
        read, times = tree.nodes.new("ShaderNodeVertexColor"), tree.nodes.new("ShaderNodeVectorMath")
        read.layer_name, times.operation = "shade", "SCALE"
        tree.links.new(read.outputs["Color"], times.inputs[0])
        tree.links.new(read.outputs["Alpha"], times.inputs["Scale"])
        tree.links.new(times.outputs[0], tree.nodes["Principled BSDF"].inputs["Base Color"])
    scene = bpy.context.scene
    scene.view_settings.view_transform = "AgX"
    scene.world.use_nodes = True
    scene.world.node_tree.nodes["Background"].inputs[0].default_value = (0.35, 0.5, 0.6, 1)
    scene.world.node_tree.nodes["Background"].inputs[1].default_value = 0.8
    lamp = bpy.data.objects.new("lamp", bpy.data.lights.new("lamp", "SUN"))
    lamp.data.energy, lamp.rotation_euler = 4, (0.7, 0.35, 0.3)
    scene.collection.objects.link(lamp)
    eye, to, lens = view
    look(f"deep-{name}", eye, to, lens, (1000, 700), 0.6)


mode, *names = sys.argv[sys.argv.index("--") + 1:]
for name in names or MODELS:
    whole, view = made(name)
    if mode == "look":
        show(name, whole, view)
    only(whole)
    whole.data.materials.clear()
    bpy.ops.export_scene.gltf(filepath=f"/tmp/lv1/deep-{name}.glb", use_selection=True, export_yup=True, export_materials="NONE", export_vertex_color="ACTIVE", export_all_vertex_colors=False, export_texcoords=False)
