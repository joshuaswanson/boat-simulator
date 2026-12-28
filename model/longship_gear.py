"""Builds what lies loose aboard the longship and writes viewer/longship/gear.js and /tmp/lv1/longship-gear-raw.glb.
Run: blender -b --factory-startup --python longship_gear.py"""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from longship import COLOURS, FRAMES, MAST_X, PORTS, SHEET, TORCHES, across, along, bench_at, BENCH, board, deck_at, landing, port_at, skin_of, taper, torch_at
from longship_lines import STRAKES, clamp, edge, lerp, section
from motoryacht_kit import *

LINDEN = ((0.30, 0.20, 0.11), 0.7)
SHIELDS = ("shieldRed", "shieldBlue", "shieldBlack", "shieldGold")
COLOURS |= {name: LINDEN for name in SHIELDS} | {"lime": LINDEN, "horn": ((0.42, 0.33, 0.21), 0.5), "steel": ((0.35, 0.34, 0.32), 0.35, 1.0), "coin": ((0.75, 0.46, 0.12), 0.25, 1.0), "gem": ((0.5, 0.01, 0.03), 0.1), "fur": ((0.09, 0.055, 0.035), 0.95), "hide": ((0.30, 0.22, 0.14), 0.8), "chest": ((0.16, 0.09, 0.047), 0.6), "cloth": ((0.6, 0.55, 0.45), 0.9)}
RADIUS, BURIED = 0.47, 0.35


def shield(face):
    edges = [-RADIUS + 2 * RADIUS * k / 7 + (0 if k in (0, 7) else R.uniform(-0.012, 0.012)) for k in range(8)]
    for a, b in zip(edges, edges[1:]):
        a, b = a + 0.0009, b - 0.0009
        ys = np.linspace(a, b, 5)
        reach = [math.sqrt(max(RADIUS ** 2 - y * y, 0.0004)) for y in ys]
        rim = [(x, y) for x, y in zip(reach, ys)] + [(-x, y) for x, y in zip(reach[::-1], ys[::-1])]
        n, off = len(rim), (R.random() * 20 - 10, R.random() * 6)
        lift = R.uniform(-0.0006, 0.0006)
        flat_ = lambda loop: [((off[0] + rim[i][0]) / SHEET + 0.5, (off[1] + rim[i][1]) / SHEET + 0.5) for i in loop]
        front, back = [V((x, y, 0.0045 + lift)) for x, y in rim], [V((x, y, -0.0045)) for x, y in rim]
        loop = list(range(n))
        f.add(face, front, [loop], [flat_(loop)])
        f.add("lime", back, [loop[::-1]], [flat_(loop[::-1])])
        f.add("lime", front + back, [[(i + 1) % n, i, n + i, n + (i + 1) % n] for i in loop])
    f.lathe("iron", (0, 0, 0.004), (0, 0, 0.074), [(0.100, 0), (0.098, 0.04), (0.078, 0.07), (0.076, 0.25), (0.071, 0.50), (0.055, 0.78), (0.028, 0.95), (0.004, 1)], 32)
    for k in range(4):
        a = math.tau * (k + 0.5) / 4
        f.lathe("iron", (0.088 * math.cos(a), 0.088 * math.sin(a), 0.006), (0.088 * math.cos(a), 0.088 * math.sin(a), 0.0125), [(0.010, 0), (0.008, 0.6), (0.002, 1)], 8)
    skin_of("iron", [[V((r * math.cos(a), r * math.sin(a), z)) for a in np.linspace(0, math.tau, 72, endpoint=False)] for r, z in ((RADIUS - 0.042, 0.004), (RADIUS - 0.040, 0.0095), (RADIUS, 0.0095))], (0, 0, -1), closed=True)
    f.torus("iron", (0, 0, 0), (0, 0, 1), RADIUS, 0.0105, 72, 8)
    for k in range(20):
        a = math.tau * k / 20
        c, s = math.cos(a) * (RADIUS - 0.021), math.sin(a) * (RADIUS - 0.021)
        f.lathe("iron", (c, s, 0.009), (c, s, 0.0165), [(0.0105, 0), (0.0085, 0.6), (0.002, 1)], 8)
    board("chest", (-0.43, 0, -0.016), (0.43, 0, -0.016), 0.034, 0.022, edge_=0.006)


def chest():
    long, wide, high = 0.92, 0.30, 0.38
    for y, tilt in ((-wide / 2, 0.02), (wide / 2, -0.02)):
        for k in range(2):
            z = 0.045 + 0.155 * (k + 0.5)
            board("chest", (-long / 2 + 0.02, y + tilt * (z / high), z), (long / 2 - 0.02, y + tilt * (z / high), z), 0.153, 0.021, (0, 1 if y > 0 else -1, 0))
    for x in (-long / 2 + 0.05, long / 2 - 0.05):
        board("chest", (x, 0, 0.0), (x, 0, high - 0.03), wide - 0.02, 0.024, (1 if x > 0 else -1, 0, 0))
    board("chest", (-long / 2 + 0.05, 0, 0.055), (long / 2 - 0.05, 0, 0.055), wide - 0.03, 0.018)
    rows = []
    for x in (-long / 2, long / 2):
        rows.append([V((x, y, high - 0.035 + 0.040 * (1 - (y / 0.17) ** 2) + t)) for y, t in [(v, 0.018) for v in np.linspace(-0.172, 0.172, 9)] + [(v, 0) for v in np.linspace(0.172, -0.172, 9)]])
    skin_of("chest", rows, (0, 0, high - 0.02), closed=True)
    for ring in rows:
        skin_of("chest", [ring, [sum(ring, V((0, 0, 0))) / len(ring)] * len(ring)], (0, 0, high - 0.02), closed=True)
    for x in (-0.30, 0.30):
        f.tube("iron", [V((x, y, high - 0.014 + 0.040 * (1 - (y / 0.17) ** 2))) for y in np.linspace(-0.172, 0.172, 9)], 0.0065, 6)
        for y in (-1, 1):
            f.box("iron", (x, y * 0.162, high - 0.10), (0.028, 0.005, 0.15), 0.002, 1)
            for z in (0.09, 0.03):
                f.lathe("iron", (x, y * 0.163, high - z - 0.03), (x, y * 0.169, high - z - 0.03), [(0.007, 0), (0.005, 0.6), (0.001, 1)], 6)
    f.box("iron", (0, -0.164, high - 0.095), (0.105, 0.007, 0.095), 0.004, 1)
    f.box("iron", (0, -0.169, high - 0.07), (0.022, 0.008, 0.11), 0.003, 1)


def hoard():
    long, wide, high = 0.86, 0.46, 0.34
    for y in (-wide / 2, wide / 2):
        for k in range(2):
            board("chest", (-long / 2, y, 0.03 + high * (k + 0.5) / 2), (long / 2, y, 0.03 + high * (k + 0.5) / 2), high / 2 - 0.003, 0.024, (0, math.copysign(1, y), 0))
    for x in (-long / 2 + 0.012, long / 2 - 0.012):
        board("chest", (x, -wide / 2 + 0.012, 0.03 + high / 2), (x, wide / 2 - 0.012, 0.03 + high / 2), high, 0.024, (math.copysign(1, x), 0, 0))
    board("chest", (-long / 2, 0, 0.03), (long / 2, 0, 0.03), wide, 0.022)
    tilt, hinge, arch = math.radians(108), V((0, wide / 2, high + 0.035)), []
    lid = lambda x, y, z: hinge + V((x, -y * math.cos(tilt) - z * math.sin(tilt) * -1, y * math.sin(tilt) - z * math.cos(tilt) * -1))
    for x in (-long / 2 - 0.01, long / 2 + 0.01):
        arch.append([lid(x, wide * t, 0.13 * math.sin(math.pi * t) + d) for t, d in [(t, 0.022) for t in np.linspace(0, 1, 11)] + [(t, 0) for t in np.linspace(1, 0, 11)]])
    skin_of("chest", arch, lid(0, wide / 2, 0.06), closed=True)
    for ring in arch:
        skin_of("chest", [ring, [sum(ring, V((0, 0, 0))) / len(ring)] * len(ring)], lid(0, wide / 2, 0.06), closed=True)
    for x in (-0.28, 0.28):
        f.tube("iron", [lid(x, wide * t, 0.13 * math.sin(math.pi * t) + 0.025) for t in np.linspace(0, 1, 11)], 0.0085, 6)
        f.box("iron", (x, -wide / 2 - 0.014, 0.03 + high / 2), (0.034, 0.006, high), 0.002, 1)
        f.torus("iron", (math.copysign(long / 2 + 0.018, x), 0, 0.22), (1, 0, 0), 0.055, 0.008, 20, 6)
    f.box("iron", (0, -wide / 2 - 0.015, high - 0.03), (0.12, 0.008, 0.11), 0.004, 1)
    heap = lambda x, y: high - 0.035 + 0.115 * max(1 - (x / 0.46) ** 2, 0) * max(1 - (y / 0.27) ** 2, 0) + 0.012 * math.sin(17 * x + 3) * math.sin(23 * y)
    skin_of("coin", [[V((x, y, heap(x, y) - 0.012)) for y in np.linspace(-0.215, 0.215, 12)] for x in np.linspace(-0.405, 0.405, 20)], (0, 0, 0))
    for k in range(230):
        x, y = R.uniform(-0.385, 0.385), R.uniform(-0.195, 0.195)
        lean = V((R.gauss(0, 0.32) + x * 0.4, R.gauss(0, 0.32) + y * 0.5, 1)).normalized()
        at, r = V((x, y, heap(x, y) - 0.004)), R.uniform(0.017, 0.024)
        f.lathe("coin", at, at + lean * 0.0045, [(r * 0.02, 0), (r, 0.02), (r, 0.75), (r * 0.84, 1), (r * 0.80, 0.8), (r * 0.02, 0.8)], 12)
    cup = V((-0.17, -0.04, heap(-0.17, -0.04) - 0.02))
    f.lathe("coin", cup, cup + V((-0.055, -0.02, 0.17)), [(0.045, 0), (0.040, 0.05), (0.012, 0.16), (0.010, 0.38), (0.018, 0.42), (0.044, 0.56), (0.055, 0.78), (0.056, 1), (0.051, 1), (0.046, 0.75), (0.01, 0.58)], 24)
    for x, y, r in ((0.10, -0.10, 0.021), (0.21, 0.02, 0.017), (-0.02, 0.05, 0.019), (0.02, -0.15, 0.015), (0.28, -0.10, 0.016)):
        at = V((x, y, heap(x, y) + 0.004))
        f.lathe("gem", at - V((0, 0, r * 0.6)), at + V((0, 0, r * 0.7)), [(0.002, 0), (r, 0.6), (r * 0.62, 1), (0.001, 1)], 8)
    f.torus("coin", (0.16, -0.05, heap(0.16, -0.05) + 0.018), (0.3, -0.2, 1), 0.085, 0.009, 36, 8)


def helmet():
    dome = lambda a, up: V((0.122 * math.cos(up) * math.cos(a), 0.102 * math.cos(up) * math.sin(a), 0.055 + 0.150 * math.sin(up)))
    skin_of("steel", [[dome(a, up) for a in np.linspace(0, math.tau, 36, endpoint=False)] for up in np.linspace(0, math.pi / 2 - 0.02, 12)], (0, 0, 0.06), closed=True)
    skin_of("iron", [[dome(a, up) * 0.965 for a in np.linspace(0, math.tau, 36, endpoint=False)] for up in np.linspace(0, math.pi / 2 - 0.02, 8)], (0, 0, 0.06), closed=True, turn=True)
    f.tube("coin", [V((0.124 * math.cos(a), 0.104 * math.sin(a), 0.060)) for a in np.linspace(0, math.tau, 40, endpoint=False)], 0.0125, 8, closed=True)
    f.tube("coin", [dome(0, up) for up in np.linspace(0, math.pi / 2, 10)] + [dome(math.pi, up) for up in np.linspace(math.pi / 2, 0, 10)], 0.0085, 8)
    f.tube("coin", [dome(math.pi / 2, up) for up in np.linspace(0, math.pi / 2, 10)] + [dome(-math.pi / 2, up) for up in np.linspace(math.pi / 2, 0, 10)], 0.0065, 8)
    f.box("steel", (0.128, 0, 0.018), (0.008, 0.024, 0.085), 0.003, 1)
    for s in (-1, 1):
        f.tube("steel", [V((0.128 - 0.018 * abs(math.sin(a)) * (math.cos(a) < 0) , s * (0.044 + 0.034 * math.cos(a)), 0.030 + 0.030 * math.sin(a))) for a in np.linspace(0, math.tau, 20, endpoint=False)], 0.006, 7, closed=True)
        f.lathe("coin", (0, s * 0.088, 0.105), (0, s * 0.128, 0.118), [(0.040, 0), (0.038, 0.5), (0.031, 0.7), (0.031, 1)], 18)
        taper("horn", *along([(0, s * 0.115, 0.113, 0.031), (0.012, s * 0.175, 0.135, 0.028), (0.020, s * 0.222, 0.195, 0.021), (0.012, s * 0.228, 0.265, 0.012), (-0.008, s * 0.205, 0.325, 0.002)], 6), sides=14)


def axe():
    f.tube("chest", f.curve([V((-0.50, 0, 0.030)), V((-0.2, 0.012, 0.030)), V((0.15, -0.006, 0.030)), V((0.46, 0, 0.030))], 8), 0.0175, 10)
    outline = [(0.385, -0.030), (0.445, -0.030), (0.448, 0.055), (0.475, 0.125), (0.525, 0.190), (0.500, 0.225), (0.445, 0.250), (0.370, 0.258), (0.285, 0.240), (0.225, 0.205), (0.300, 0.160), (0.362, 0.110), (0.384, 0.055)]
    thick = lambda y: 0.0215 if y < 0.03 else lerp(0.017, 0.0012, clamp((y - 0.03) / 0.17) ** 0.7)
    rows = [[V((x, y, 0.030 + s * thick(y))) for x, y in outline] for s in (-1, 1)]
    skin_of("steel", rows, (0.42, 0.08, 0.030), closed=True)
    for ring, up in zip(rows, (-1, 1)):
        middle = V((0.415, 0.085, 0.030 + up * 0.013))
        skin_of("steel", [ring, [middle.lerp(p, 0.55) + V((0, 0, up * 0.001)) for p in ring], [middle.lerp(p, 0.02) for p in ring]], (0.42, 0.08, 0.030), closed=True)
    for k in range(9):
        f.torus("hide", (-0.47 + 0.021 * k, 0.002, 0.030), (1, 0.05, 0), 0.0185, 0.0055, 14, 6)


def cask():
    n, high, r = 15, 0.62, lambda t: 0.215 + 0.05 * math.sin(math.pi * t)
    for k in range(n):
        a0, a1 = math.tau * k / n + 0.005, math.tau * (k + 1) / n - 0.005
        rows = []
        for t in np.linspace(0, 1, 8):
            ring = [V((math.cos(a) * r(t), math.sin(a) * r(t), high * t)) for a in np.linspace(a0, a1, 4)]
            rows.append(ring + [V((p.x * 0.92, p.y * 0.92, p.z)) for p in ring[::-1]])
        mid = (a0 + a1) / 2
        skin_of("chest", rows, lambda c: V((math.cos(mid) * 0.22, math.sin(mid) * 0.22, c.z)), closed=True)
    for z in (0.035, high - 0.035):
        f.lathe("chest", (0, 0, z - 0.01), (0, 0, z + 0.01), [(0.0, 0), (0.205, 0.01), (0.205, 0.99), (0.0, 1)], 30)
    for z in (0.06, 0.13, 0.20, high - 0.20, high - 0.13, high - 0.06):
        f.torus("hide", (0, 0, z), (0, 0, 1), r(z / high) + 0.004, 0.0095, 40, 6)


def bucket():
    n, high = 12, 0.27
    for k in range(n):
        a0, a1 = math.tau * k / n + 0.006, math.tau * (k + 1) / n - 0.006
        rows = []
        for t in (0, 0.5, 1):
            ring = [V((math.cos(a) * (0.135 + 0.018 * t), math.sin(a) * (0.135 + 0.018 * t), high * t)) for a in np.linspace(a0, a1, 4)]
            rows.append(ring + [V((p.x * 0.90, p.y * 0.90, p.z)) for p in ring[::-1]])
        mid = (a0 + a1) / 2
        skin_of("chest", rows, lambda c: V((math.cos(mid) * 0.135, math.sin(mid) * 0.135, c.z)), closed=True)
    f.lathe("chest", (0, 0, 0.02), (0, 0, 0.035), [(0.0, 0), (0.127, 0.01), (0.127, 0.99), (0.0, 1)], 24)
    for z in (0.05, high - 0.04):
        f.torus("iron", (0, 0, z), (0, 0, 1), 0.139 + 0.018 * z / high, 0.006, 32, 6)
    f.tube("rope", [V((0.156 * math.cos(a), 0.02, high - 0.02 + 0.13 * math.sin(a))) for a in np.linspace(0, math.pi, 16)], 0.0085, 7)


def bundle():
    """a sleeping bag of hide and wool, rolled and lashed"""
    n, rows = 30, []
    for x in np.linspace(-0.36, 0.36, 16):
        end = 1 - 0.35 * (abs(x) / 0.36) ** 8
        rows.append([V((x, (0.15 + 0.012 * math.sin(3 * a + x * 9) + 0.008 * math.sin(7 * a - x * 14)) * end * math.cos(a), 0.14 + (0.135 + 0.010 * math.sin(2 * a - x * 11)) * end * math.sin(a))) for a in np.linspace(0, math.tau, n, endpoint=False)])
    skin_of("fur", rows, lambda c: V((c.x, 0, 0.14)), closed=True)
    for ring in (rows[0], rows[-1]):
        c = sum(ring, V((0, 0, 0))) / n
        skin_of("fur", [[c.lerp(p, s) + V(((1 - s) * 0.012 * (1 if c.x > 0 else -1), 0, 0)) for p in ring] for s in (1, 0.7, 0.4, 0.05)], (0, 0, 0.14), closed=True)
    for x in (-0.2, 0.2):
        f.tube("rope", [V((x, 0.157 * math.cos(a), 0.14 + 0.142 * math.sin(a))) for a in np.linspace(0, math.tau, 28, endpoint=False)], 0.0075, 7, closed=True)


KINDS = {
    **{name: {"make": lambda name=name: shield(name), "mass": 5.0, "area": 0.69, "grip": 1500, "hung": True, "floats": 1.9, "friction": 0.5, "solids": [((0, 0, 0.004), (0.88, 0.88, 0.03))]} for name in SHIELDS},
    "hoard": {"make": hoard, "mass": 95.0, "area": 0.36, "grip": 420, "floats": 0.35, "friction": 0.55, "solids": [((0, 0, 0.20), (0.90, 0.50, 0.40))]},
    "helmet": {"make": helmet, "mass": 2.2, "area": 0.05, "grip": 18, "floats": 0.4, "friction": 0.45, "solids": [((0, 0, 0.10), (0.25, 0.25, 0.20))]},
    "axe": {"make": axe, "mass": 1.7, "area": 0.05, "grip": 16, "floats": 0.7, "friction": 0.5, "solids": [((0, 0.06, 0.030), (1.0, 0.24, 0.05))]},
    "chest": {"make": chest, "mass": 34.0, "area": 0.36, "grip": 150, "floats": 1.35, "friction": 0.52, "solids": [((0, 0, 0.20), (0.92, 0.34, 0.40))]},
    "cask": {"make": cask, "mass": 62.0, "area": 0.31, "grip": 240, "floats": 1.25, "friction": 0.5, "solids": [((0, 0, 0.31), (0.46, 0.46, 0.62))]},
    "bucket": {"make": bucket, "mass": 3.2, "area": 0.08, "grip": 14, "floats": 2.2, "friction": 0.5, "solids": [((0, 0, 0.14), (0.27, 0.27, 0.28))]},
    "bundle": {"make": bundle, "mass": 9.0, "area": 0.21, "grip": 35, "floats": 1.6, "friction": 0.65, "solids": [((0, 0, 0.14), (0.72, 0.29, 0.27))]},
}


def hung_shields():
    out = []
    for side in (-1, 1):
        for n in range(16):
            x = PORTS[0] + 0.49 + 0.98 * n
            z = edge(STRAKES, x / landing(STRAKES)[0])[2] - 0.10
            a, b = across(x - 0.05, z, side), across(x + 0.05, z, side)
            up = across(x, z + 0.15, side) - across(x, z - 0.15, side)
            ahead = (b - a).normalized()
            out_ = ahead.cross(up.normalized()) * side
            out_ = out_ if out_.y * side > 0 else -out_
            out_ = (out_ + ahead * -0.030).normalized()
            spin = R.uniform(-0.14, 0.14)
            east = up.normalized().cross(out_).normalized()
            turned = Matrix((east, out_.cross(east), out_)).transposed() @ Matrix.Rotation(spin + math.pi / 2, 3, "Z")
            out.append((SHIELDS[(n + (side > 0) * 2) % 4], across(x, z, side) + out_ * 0.066, turned.to_quaternion()))
    return out


def stowed():
    things = hung_shields()
    place = lambda name, x, y, turn: things.append((name, V((x, y, deck_at(x) - 0.012 + 0.014)), Matrix.Rotation(turn, 3, "Z").to_quaternion()))
    for x, y in ((-6.35, -0.62), (-3.42, -0.92), (-2.98, 1.00), (-1.45, -1.02), (-0.62, 1.04), (0.55, -1.03), (0.62, 1.03), (3.45, -1.00), (4.40, 0.94), (5.40, -0.72)):
        place("chest", x + R.uniform(-0.03, 0.03), y, R.uniform(-0.05, 0.05) + (math.pi if y > 0 else 0))
    for name, spots in {
        "hoard": ((-1.75, 0.70, 0.25), (3.55, -0.35, 2.9)),
        "cask": ((2.35, 0.50, 1), (2.40, -0.12, 2), (1.80, -0.78, 4)),
        "bucket": ((-7.2, 0.72, 0),),
        "helmet": ((-2.3, -0.15, 0.6), (-1.5, -0.42, 2.2), (3.0, 0.55, -0.7), (4.75, 0.30, 1.2), (-6.1, 0.55, 0.3), (6.1, -0.45, 3.5)),
        "axe": ((-2.75, 0.30, 0.35), (4.1, 0.35, 2.7), (-6.2, -0.20, 1.1), (5.5, 0.10, 0.2), (-3.4, -0.45, 2.9)),
        "bundle": ((6.75, 0.55, 0.3), (6.70, -0.20, 1.4), (7.45, 0.25, 0.1), (-5.2, 0.60, 0.2), (-5.35, -0.15, 1.7), (-4.2, -0.75, 0.1)),
    }.items():
        for x, y, turn in spots:
            place(name, x, y, turn)
    return things


def write_plan():
    out = lambda v: [round(v[0], 4), round(v[2], 4), round(-v[1], 4)]
    size = lambda v: [round(v[0] / 2, 4), round(v[2] / 2, 4), round(v[1] / 2, 4)]
    kinds = {name: {**{k: v for k, v in kind.items() if k not in ("make", "solids")}, "solids": [[out(c), size(s)] for c, s in kind["solids"]]} for name, kind in KINDS.items()}
    layout = [[name, *out(p), *(round(c, 5) for c in (q.x, q.z, -q.y, q.w))] for name, p, q in stowed()]
    solids, square = [], lambda x0, x1, half: [[round(x0, 3), round(-half, 3)], [round(x1, 3), round(-half, 3)], [round(x1, 3), round(half, 3)], [round(x0, 3), round(half, 3)]]
    for a, b in zip(FRAMES, FRAMES[1:]):
        for k in range(2):
            x0, x1 = lerp(a, b, k / 2), lerp(a, b, (k + 1) / 2)
            solids.append([-0.9, round(deck_at((x0 + x1) / 2), 4), square(x0, x1, across((x0 + x1) / 2, deck_at((x0 + x1) / 2)).y + 0.1)])
    end = round(deck_at(FRAMES[-1]) + 0.253, 4)
    for sign in (-1, 1):
        solids.append([-0.9, end, square(*sorted((sign * 8.92, sign * 10.74)), 1.3)])
    solids.append([0.1, 11.0, square(MAST_X - 0.15, MAST_X + 0.15, 0.15)])
    solids.append([0.1, 0.47, [[round(x, 2), y] for x, y in ((-1.9, 0.1), (-0.7, 0.33), (0.3, 0.46), (1.0, 0.44), (2.0, 0.24), (2.7, 0.05), (2.7, -0.05), (2.0, -0.24), (1.0, -0.44), (0.3, -0.46), (-0.7, -0.33), (-1.9, -0.1))]])
    for port in PORTS:
        for side in (-1, 1):
            a, b = bench_at(port, side)
            low, high = sorted((round(-a.y, 3), round(-b.y, 3)))
            solids.append([round(deck_at(a.x) - 0.9, 4), round(a.z, 4), [[round(a.x + sx * BENCH / 2, 3), z] for sx, z in ((-1, low), (1, low), (1, high), (-1, high))]])
    fences = []
    for side in (-1, 1):
        line = []
        for t in np.linspace(-0.97, 0.97, 27):
            _, y, z = edge(STRAKES, t)
            x = t * landing(STRAKES)[0]
            low = across(x, min(deck_at(x) + 0.25, z), 1, 0.06).y
            line.append([round(x, 3), round(-side * low, 3), round(z + 0.05, 3)])
        fences.append([-0.2, line])
    (Path(__file__).parent / "viewer" / "longship" / "gear.js").write_text("".join(f"export const {k} = {json.dumps(v, separators=(',', ':'))}\n" for k, v in (("KINDS", kinds), ("LAYOUT", layout), ("PLAN", {"solids": solids, "fences": fences}), ("OARPORTS", [[*out(port_at(x, side)), -side] for side in (-1, 1) for x in PORTS]), ("FIRES", [out(torch_at(x, side)[1]) for x, side in TORCHES]))))
    print("THINGS", len(layout))


write_plan()
bpy.ops.wm.read_factory_settings(use_empty=True)
made = []
for name, kind in KINDS.items():
    f.parts.clear()
    kind["make"]()
    pieces = list(f.objects(COLOURS, {k: SHEET / 128 for k in COLOURS}).values())
    for ob in pieces:
        smooth(ob, 35)
    whole = join(pieces, name)
    shade = whole.data.color_attributes.new("shade", "BYTE_COLOR", "CORNER")
    whole.data.color_attributes.active_color = shade
    made.append(whole)
    print("KIND", name, sum(len(p.vertices) - 2 for p in whole.data.polygons), [round(c, 3) for c in whole.dimensions])
use_gpu(64)
bpy.context.scene.world = bpy.data.worlds.new("sky")
bpy.context.scene.world.light_settings.distance = 0.5
for ob in made:
    for other in made:
        other.hide_render = other is not ob
    only(ob)
    bpy.ops.object.bake(type="AO", target="VERTEX_COLORS")
    shades, open_ = ob.data.color_attributes["shade"].data, [slot.material.name in (*SHIELDS, "lime") for slot in ob.material_slots]
    for poly in ob.data.polygons:
        for loop in poly.loop_indices:
            shades[loop].color = [1.0 if open_[poly.material_index] else BURIED + (1 - BURIED) * shades[loop].color[0]] * 3 + [1]
only(*made)
bpy.ops.export_scene.gltf(filepath="/tmp/lv1/longship-gear-raw.glb", export_format="GLB", export_yup=True, use_selection=True, export_materials="EXPORT", export_image_format="NONE", export_vertex_color="ACTIVE")
