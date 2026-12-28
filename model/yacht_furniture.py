"""Builds the motor yacht's loose furniture, one mesh per kind, bakes its light and writes /tmp/lv1/furniture-raw.glb and viewer/motoryacht/furniture.js.
Run: blender -b --factory-startup --python yacht_furniture.py -- [look|draft|final]"""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from motoryacht_kit import *
from motoryacht_lines import FORE, MAIN, SUN, UPPER
from room_kit import HERE
from room_bake import look, unwrap
from soft_goods import box_cushion, pillow

COLOURS = {
    "wood": ((0.36, 0.215, 0.115), 0.5), "canvas": ((0.70, 0.67, 0.60), 0.9), "navy": ((0.035, 0.06, 0.12), 0.9), "stripe": ((0.45, 0.46, 0.46), 0.9), "terry": ((0.74, 0.73, 0.70), 0.95),
    "piping": ((0.05, 0.07, 0.12), 0.7), "metal": ((0.70, 0.70, 0.69), 0.15, 1.0),
}
SHEET = 4.0
ACROSS, PITCH = 0.75, 0.24
KINDS, SOFT, SETS = {}, {}, {}
CORDED = {"canvas", "navy", "stripe"}


def board(centre, size, r=0.006, turn=None):
    """a length of teak whose uv runs with its grain"""
    before = len(f.parts.get("wood", ([], [], []))[1])
    f.box("wood", centre, size, r, 2)
    verts, faces, uvs = f.parts["wood"]
    inward, c = f.at.inverted(), V(centre)
    grain = max(range(3), key=lambda i: size[i])
    others = [i for i in range(3) if i != grain]
    du, dv = between(0.3, 1.2), between(0.3, 2.6)
    for n in range(before, len(faces)):
        p = [inward @ verts[i] - c for i in faces[n]]
        out = (p[1] - p[0]).cross(p[2] - p[0])
        side = min(others, key=lambda i: abs(out[i]))
        uvs[n] = [((q[grain] + size[grain] / 2 + du) / SHEET, (q[side] + 0.2 * side + dv) / SHEET) for q in p]


def kind(name, mass, area, solids, grip=0.0, floats=1.4, friction=0.5):
    """solids are (centre, size) boxes; grip is the pull in newtons that ties or velcro stand before letting go; floats is how much sea it displaces against its own weight"""
    def build(make):
        KINDS[name] = dict(make=make, mass=mass, area=area, solids=solids, grip=grip, floats=floats, friction=friction)
        return make
    return build


def frame_of(seats, arms):
    inner, slats = seats * ACROSS + 0.03, 9
    wide = inner + (0.18 if arms else 0.0)

    def make():
        for s in (-1, 1):
            y = s * (wide / 2 - 0.035)
            board((-0.465, y, 0.36), (0.06, 0.07, 0.72))
            board((0.395, y, 0.29 if arms else 0.115), (0.06, 0.07, 0.58 if arms else 0.23))
            board((-0.035, y, 0.17), (0.80, 0.035, 0.09))
            if arms:
                board((-0.02, y, 0.592), (0.95, 0.105, 0.026), 0.010)
                for k in range(5):
                    board((-0.30 + 0.135 * k, y, 0.40), (0.055, 0.016, 0.37), 0.004)
        for x in (0.395, -0.465):
            board((x, 0, 0.17), (0.035, wide - 0.14, 0.09))
        for k in range(slats):
            board((-0.39 + 0.092 * k, 0, PITCH - 0.012), (0.070, wide - 0.07, 0.022), 0.005)
        for z, tall in ((0.70, 0.07), (0.38, 0.05)):
            board((-0.465, 0, z), (0.032, wide - 0.14, tall))
        for k in range(round(inner / 0.125)):
            board((-0.465, -inner / 2 + inner * (k + 0.5) / round(inner / 0.125), 0.54), (0.014, 0.055, 0.26), 0.004)
        for k in range(1, seats // 2 + seats % 2 if seats > 2 else 0):
            y = -wide / 2 + wide * k / (seats // 2 + seats % 2)
            for x in (0.395, -0.465):
                board((x, y, 0.10), (0.05, 0.06, 0.20))
    solids = [((-0.035, 0, 0.12), (0.93, wide, 0.24)), ((-0.465, 0, 0.48), (0.07, wide, 0.48))]
    if arms:
        solids += [((-0.03, s * (wide / 2 - 0.045), 0.42), (0.93, 0.09, 0.37)) for s in (-1, 1)]
    return make, solids


SEAT, BACK = (0.76, ACROSS - 0.02, 0.15), (0.17, ACROSS - 0.03, 0.44)
SEATED = PITCH + 0.092


def lounge(name, seats, arms, mass, pillows):
    make, solids = frame_of(seats, arms)
    kind(name, mass, 0.35 * seats + 0.2, solids, floats=1.35, friction=0.55)(make)
    members = [(name, (0, 0, 0), (0, 0, 0))]
    for k in range(seats):
        v = (k - (seats - 1) / 2) * ACROSS
        members += [("seat", (0.0, v, SEATED), (0, 0, 0 if k % 2 else 180)), ("back", (-0.315, v, SEATED + 0.315), (0, -11, 0))]
    for which, at, turn in pillows:
        members.append((which, (-0.115, at, SEATED + 0.30), (0, 66, turn)))
    SETS[name] = members


lounge("sofaLong", 5, True, 78, [("pillowNavy", -1.35, 8), ("pillowStripe", 0.35, -6), ("pillowNavy", 1.42, -12)])
lounge("sofaBow", 4, True, 66, [("pillowNavy", -1.05, 10), ("pillowStripe", 1.02, -9)])
lounge("sofaShort", 2, True, 42, [("pillowNavy", 0.32, -10)])
lounge("settee", 2, False, 34, [("pillowStripe", -0.30, 7)])


def table_of(long, wide, tall, legs):
    def make():
        outline = [tuple(p) for p in rounded([(long / 2, wide / 2, wide * 0.3), (-long / 2, wide / 2, wide * 0.3), (-long / 2, -wide / 2, wide * 0.3), (long / 2, -wide / 2, wide * 0.3)], 14)]
        planks = round(wide / 0.105)
        for k in range(planks):
            y = -wide / 2 + wide * (k + 0.5) / planks
            edge = min((abs(px) for (px, py), (qx, qy) in zip(outline, outline[1:] + outline[:1]) for e in (y - wide / planks / 2, y + wide / planks / 2) if min(py, qy) - 1e-3 <= e <= max(py, qy) + 1e-3 for px in (px, qx)), default=long / 2)
            board((0, y, tall - 0.016), (2 * edge - 0.012, wide / planks - 0.004, 0.032), 0.004)
        for y in (-wide * 0.30, wide * 0.30):
            board((0, y, tall - 0.058), (long * 0.80, 0.05, 0.052))
        for x in (-long * 0.36, long * 0.36) + ((0,) if long > 2 else ()):
            board((x, 0, tall - 0.056), (0.06, wide * 0.78, 0.048))
        for x in ((-long * 0.33, long * 0.33) if legs == 4 else (0,)):
            for s in (-1, 1):
                f.tube("metal", f.curve([(x + 0.02, s * wide * 0.32, tall - 0.08), (x, s * wide * 0.24, tall * 0.5), (x, s * wide * 0.33, 0.02)], 8), 0.028 if tall > 0.6 else 0.02, 16)
                f.lathe("metal", (x, s * wide * 0.33, 0), (x, s * wide * 0.33, 0.02), [(0.05, 0), (0.05, 0.6), (0.03, 1)], 20)
            f.tube("metal", [(x, -wide * 0.25, tall * 0.42), (x, wide * 0.25, tall * 0.42)], 0.016, 12)
        if legs == 4:
            f.tube("metal", [(-long * 0.33, 0, tall * 0.42), (long * 0.33, 0, tall * 0.42)], 0.016, 12)
    reach = long * 0.33 if legs == 4 else long * 0.12
    return make, [((0, 0, tall - 0.045), (long, wide, 0.09)), ((0, 0, tall / 2 - 0.05), (2 * reach + 0.08, wide * 0.72, tall - 0.10))]


for name, long, wide, tall, mass in (("tableAft", 2.5, 1.15, 0.74, 62), ("tableDining", 3.8, 1.25, 0.74, 88), ("tableLow", 1.3, 0.72, 0.42, 21)):
    make, solids = table_of(long, wide, tall, 4)
    kind(name, mass, long * 0.16 + 0.25, solids, floats=1.05, friction=0.42)(make)
    SETS[name] = [(name, (0, 0, 0), (0, 0, 0))]


@kind("chair", 7.5, 0.42, [((0, 0, 0.225), (0.50, 0.54, 0.45)), ((-0.02, 0.255, 0.55), (0.52, 0.05, 0.22)), ((-0.02, -0.255, 0.55), (0.52, 0.05, 0.22)), ((-0.265, 0, 0.68), (0.06, 0.50, 0.40))], floats=1.6, friction=0.42)
def chair():
    for s in (-1, 1):
        y = s * 0.255
        f.tube("wood", f.curve([(-0.27, y, 0.0), (-0.225, y, 0.40), (-0.235, y, 0.62), (-0.30, y, 0.88)], 8), 0.0175, 12)
        f.tube("wood", f.curve([(0.235, y, 0.0), (0.215, y, 0.30), (0.215, y, 0.645)], 8), 0.0165, 12)
        board((-0.01, y, 0.655), (0.50, 0.052, 0.022), 0.010)
        board((-0.005, y, 0.405), (0.42, 0.022, 0.05))
        board((-0.02, y, 0.16), (0.46, 0.018, 0.028))
    for x in (-0.225, 0.215):
        board((x, 0, 0.405), (0.022, 0.49, 0.05))
    for k in range(6):
        board((-0.175 + 0.072 * k, 0, 0.434), (0.056, 0.49, 0.014), 0.004)
    lean = lambda u, h, d: V((-0.262 - 0.13 * (h - 0.60) - 0.045 * (1 - (u / 0.245) ** 2) * (0.5 + 0.5 * math.sin((h - 0.60) / 0.27 * math.pi)) + d, u, h + 0.006 * math.sin(u * 40) * (1 - abs(u) / 0.25)))
    around = np.linspace(-0.262, 0.262, 25)
    for d in (0.0, 0.004):
        rows = [[lean(u, h, d) for u in around] for h in np.linspace(0.60, 0.87, 11)]
        verts = [p for row in rows for p in row]
        faces = [[i * 25 + k, i * 25 + k + 1, (i + 1) * 25 + k + 1, (i + 1) * 25 + k] for i in range(10) for k in range(24)]
        uvs = [[((around[n % 25] + 0.5) / SHEET, (0.027 * (n // 25) + 0.5) / SHEET) for n in face] for face in faces]
        f.add("canvas", verts, faces if d else [face[::-1] for face in faces], uvs if d else [uv[::-1] for uv in uvs])
    for h in (0.60, 0.87):
        f.tube("canvas", [lean(u, h, 0.002) for u in around], 0.006, 8)


SOFT["chair"] = [("canvas", lambda: box_cushion("chairPad", 0.45, 0.46, 0.045, 5, 0.030, 0.5, 0.25, 0.02), (0.0, 0, 0.473))]
SETS["chair"] = [("chair", (0, 0, 0), (0, 0, 0))]


@kind("lounger", 24, 0.5, [((0, 0, 0.17), (1.98, 0.68, 0.26)), ((-0.62, 0, 0.42), (0.60, 0.64, 0.30))], floats=1.4, friction=0.5)
def lounger():
    for s in (-1, 1):
        board((0, s * 0.315, 0.255), (1.98, 0.045, 0.07), 0.010)
        board((0.82, s * 0.315, 0.11), (0.06, 0.05, 0.22))
        board((-0.72, s * 0.315, 0.13), (0.06, 0.05, 0.20))
        f.lathe("wood", (-0.72, s * 0.345, 0.075), (-0.72, s * 0.385, 0.075), [(0.02, 0), (0.075, 0.05), (0.075, 0.95), (0.02, 1)], 32)
        f.torus("piping", (-0.72, s * 0.365, 0.075), (0, 1, 0), 0.074, 0.010, 36, 8)
    f.tube("metal", [(-0.72, -0.39, 0.075), (-0.72, 0.39, 0.075)], 0.010, 10)
    for x in (0.96, -0.97, -0.24):
        board((x, 0, 0.25), (0.045, 0.60, 0.055))
    for k in range(12):
        board((-0.18 + 0.096 * k, 0, 0.283), (0.074, 0.62, 0.018), 0.005)
    with f.turned((-0.25, 0, 0.285), "Y", 32):
        for s in (-1, 1):
            board((-0.37, s * 0.27, -0.012), (0.74, 0.04, 0.035))
        for k in range(8):
            board((-0.045 - 0.093 * k, 0, 0.012), (0.074, 0.62, 0.016), 0.005)
    for s in (-1, 1):
        f.tube("metal", [(-0.70, s * 0.25, 0.54), (-0.86, s * 0.25, 0.27)], 0.009, 10)


def lounger_pad():
    lying, raised = box_cushion("lying", 1.20, 0.62, 0.075, 7, 0.034, 0.6, 0.22, 0.02), box_cushion("raised", 0.74, 0.62, 0.075, 8, 0.034, 0.6, 0.22, 0.02)
    lying.transform(Matrix.Translation((0.35, 0, 0.0)))
    raised.transform(Matrix.Translation((-0.24, 0, 0.0)) @ Matrix.Rotation(math.radians(32), 4, "Y") @ Matrix.Translation((-0.37, 0, 0.01)))
    return lying, raised


kind("mattress", 4.2, 0.9, [((0.35, 0, 0), (1.20, 0.60, 0.09)), ((-0.42, 0, 0.12), (0.34, 0.60, 0.16)), ((-0.74, 0, 0.32), (0.30, 0.60, 0.16))], grip=60, floats=7, friction=0.6)(None)
SOFT["mattress"] = [("canvas", lambda: lounger_pad()[0], (0, 0, 0)), ("canvas", lambda: lounger_pad()[1], (0, 0, 0)), ("navy", lambda: headroll(), (0, 0, 0))]


def headroll():
    roll = pillow("roll", 0.24, 0.50, 6, 0.020, 2.6, 0.03)
    roll.transform(Matrix.Translation((-0.24, 0, 0)) @ Matrix.Rotation(math.radians(32), 4, "Y") @ Matrix.Translation((-0.60, 0, 0.105)))
    return roll


@kind("towel", 0.8, 0.12, [((0, 0, 0), (0.13, 0.42, 0.13))], floats=1.5, friction=0.7)
def towel():
    turns, thick = 4.4, 0.0125
    spiral = lambda t, o: ((0.008 + thick * 1.10 * t / math.tau + o) * (1 + 0.012 * math.sin(3 * t)), t)
    n = 84
    path = [spiral(turns * math.tau * k / n, 0) for k in range(n + 1)]
    ring = [V((r * math.cos(t), 0, r * math.sin(t))) for r, t in path] + [V((r * math.cos(t), 0, r * math.sin(t))) for r, t in [(r + thick, t) for r, t in path[::-1]]]
    ends = [(-0.212, 0.3), (-0.208, 0.8), (-0.202, 1.0), (0.202, 1.0), (0.208, 0.8), (0.212, 0.3)]
    m = len(ring)
    middle = [ring[i].lerp(ring[m - 1 - i], 0.5) for i in range(m)]
    verts, long = [], np.concatenate([[0], np.cumsum([(b - a).length for a, b in zip(ring, ring[1:])])])
    stations = [(y, k) for y, k in ends[:3]] + [(y, 1.0) for y in np.linspace(-0.19, 0.19, 8)] + [(y, k) for y, k in ends[3:]]
    for j, (y, k) in enumerate(stations):
        for i in range(m):
            p = middle[i].lerp(ring[i], k)
            verts.append(V((p.x, y + 0.004 * math.sin(i * 0.21), p.z)) * (1 if abs(y) > 0.2 else 1 + 0.02 * math.sin(j * 1.7 + i * 0.05)))
    faces = [[j * m + i, j * m + (i + 1) % m, (j + 1) * m + (i + 1) % m, (j + 1) * m + i] for j in range(len(stations) - 1) for i in range(m)]
    uvs = [[((stations[n // m][0] + 0.5) / SHEET, (long[n % m] + 0.2) / SHEET) for n in face] for face in faces]
    f.add("terry", verts, faces, uvs)
    for j in (0, len(stations) - 1):
        cap = [[j * m + i, j * m + i + 1, j * m + m - 2 - i, j * m + m - 1 - i] for i in range(m // 2 - 1)]
        f.add("terry", verts, cap if j else [c[::-1] for c in cap], [[(0.1, 0.1)] * 4] * len(cap))


SETS["lounger"] = [("lounger", (0, 0, 0), (0, 0, 0)), ("mattress", (0, 0, 0.335), (0, 0, 0)), ("towel", (0.72, 0, 0.445), (0, 0, 4))]


@kind("stool", 9, 0.2, [((0, 0, 0.02), (0.38, 0.38, 0.04)), ((0, 0, 0.38), (0.12, 0.12, 0.70)), ((0, 0, 0.765), (0.37, 0.37, 0.09))], floats=0.3, friction=0.45)
def stool():
    f.lathe("metal", (0, 0, 0), (0, 0, 0.72), [(0.21, 0), (0.21, 0.012), (0.19, 0.024), (0.05, 0.05), (0.028, 0.09), (0.028, 0.93), (0.07, 0.99), (0.12, 1)], 40)
    f.torus("metal", (0, 0, 0.28), (0, 0, 1), 0.15, 0.010, 40, 10)
    for k in range(3):
        a = k * math.tau / 3
        f.tube("metal", [(0.02 * math.cos(a), 0.02 * math.sin(a), 0.28), (0.15 * math.cos(a), 0.15 * math.sin(a), 0.28)], 0.007, 8)
    f.lathe("canvas", (0, 0, 0.72), (0, 0, 0.815), [(0.165, 0), (0.182, 0.10), (0.190, 0.35), (0.188, 0.6), (0.172, 0.82), (0.13, 0.94), (0.07, 0.985), (0.01, 1.0)], 48)
    f.torus("piping", (0, 0, 0.785), (0, 0, 1), 0.183, 0.0045, 48, 8)
    f.torus("piping", (0, 0, 0.728), (0, 0, 1), 0.180, 0.0045, 48, 8)


SETS["stool"] = [("stool", (0, 0, 0), (0, 0, 0))]


def soft(name, mass, size, sew, mat="canvas", grip=0.0, floats=6, area=None, friction=0.6):
    kind(name, mass, area or size[0] * size[1] * 0.75, [((0, 0, 0), size)], grip, floats, friction)(None)
    SOFT[name] = [(mat, sew, (0, 0, 0))]


def tapered(name, side):
    def sew():
        mesh = box_cushion(name, 1.92, 1.0, 0.11, 21 + side, 0.045, 0.7, 0.22, 0.015)
        for v in mesh.vertices:
            along, out = min(max(v.co.x / 1.92 + 0.5, 0), 1), v.co.y * side + 0.5
            v.co.y = side * out * (1.10 - 0.66 * along ** 1.15)
        mesh.transform(Matrix.Translation((0, -side * 0.40, 0)))
        return mesh
    return sew


soft("seat", 3.0, (0.75, 0.72, 0.185), lambda: box_cushion("seat", *SEAT, 1, 0.031, 0.9, 0.16, 0.025), grip=38)
soft("back", 2.0, (0.21, 0.70, 0.44), lambda: box_cushion("back", *BACK, 2, 0.029, 1.0, 0.12, 0.03), grip=26, area=0.3)
soft("pillowNavy", 0.7, (0.46, 0.46, 0.13), lambda: pillow("pillowNavy", 0.52, 0.52, 3, 0.0185, 1.7, 0.02), "navy", floats=9)
soft("pillowStripe", 0.6, (0.36, 0.54, 0.12), lambda: pillow("pillowStripe", 0.40, 0.60, 4, 0.0185, 1.7, 0.02), "stripe", floats=9)
soft("bedMiddle", 5.5, (1.90, 0.98, 0.13), lambda: box_cushion("bedMiddle", 1.92, 0.99, 0.11, 20, 0.045, 0.7, 0.22, 0.015), grip=110, floats=8)
soft("bedPort", 4.6, (1.88, 0.76, 0.13), tapered("bedPort", 1), grip=95, floats=8)
soft("bedStarboard", 4.6, (1.88, 0.76, 0.13), tapered("bedStarboard", -1), grip=95, floats=8)
soft("daybed", 6.0, (1.14, 1.72, 0.15), lambda: box_cushion("daybed", 1.15, 1.74, 0.13, 23, 0.045, 0.8, 0.20, 0.02), grip=120, floats=8)
soft("bench", 3.2, (1.08, 0.82, 0.15), lambda: box_cushion("bench", 1.09, 0.84, 0.13, 24, 0.036, 0.8, 0.18, 0.02), grip=55, floats=7)

SETS["bowBed"] = [("bedMiddle", (0, 0, 0.392), (0, 0, 0)), ("bedPort", (0, 0.915, 0.392), (0, 0, 0)), ("bedStarboard", (0, -0.915, 0.392), (0, 0, 0)), ("pillowNavy", (-0.66, 0.02, 0.525), (0, 6, 5)), ("pillowStripe", (-0.70, 0.92, 0.52), (0, 5, -6)), ("pillowStripe", (-0.70, -0.94, 0.52), (0, 5, 8)), ]
SETS["daybed"] = [("daybed", (0, 0, 0.383), (0, 0, 0)), ("pillowNavy", (-0.28, 0.45, 0.53), (0, 5, 12)), ("pillowNavy", (-0.27, -0.42, 0.53), (0, 4, -8))]
SETS["benches"] = [("bench", (-0.555, 0, 0.383), (0, 0, 0)), ("bench", (0.555, 0, 0.383), (0, 0, 180))]

LAYOUT = [
    ("sofaLong", (-20.34, 0, MAIN), 0), ("tableAft", (-18.72, 0, MAIN), 90), *[("chair", (-17.72, 0.75 * s, MAIN), 180 + 5 * s) for s in (-1, 0, 1)], *[("chair", (-18.74, 1.72 * s, MAIN), -90 * s) for s in (-1, 1)],
    *[("sofaShort", (-13.6, 2.3 * s, MAIN), -90 * s) for s in (-1, 1)],
    ("tableDining", (-13.4, 0, UPPER), 0), *[("chair", (-14.9 + 0.75 * k, 0.98 * s, UPPER), -90 * s + 4 * math.sin(k * 2.4 + s)) for k in range(5) for s in (-1, 1)], ("chair", (-15.72, 0, UPPER), 3), ("chair", (-11.08, 0, UPPER), 178),
    *[("lounger", (-9.9, -2.25 + 1.5 * k, SUN), 180) for k in range(4)], *[("settee", (-5.0, 1.55 * s, SUN), 180) for s in (-1, 1)], *[("stool", (-1.45, -1.2 + 0.8 * k, SUN), 40 * k) for k in range(4)],
    *[("daybed", (4.46, 0.95 * s, SUN), 180) for s in (-1, 1)], *[("benches", (2.3, 2.35 * s, SUN), 0) for s in (-1, 1)],
    ("sofaBow", (13.05, 0, FORE), 0), ("tableLow", (14.25, 0, FORE), 90), ("bowBed", (16.1, 0, FORE), 0),
]


def seat_of(at, turn):
    x, y, z = (math.radians(a) for a in turn)
    return Matrix.Translation(at) @ Matrix.Rotation(z, 4, "Z") @ Matrix.Rotation(y, 4, "Y") @ Matrix.Rotation(x, 4, "X")


def built(name):
    f.parts.clear()
    if KINDS[name]["make"]:
        KINDS[name]["make"]()
    sewn = [(mat, sew(), at) for mat, sew, at in SOFT.get(name, ())]
    for mat, mesh, at in sewn:
        ring = []
        for i in mesh.get("seams", ()):
            if i >= 0:
                ring.append(mesh.vertices[i])
                continue
            if mat in CORDED:
                f.tube("piping" if mat != "navy" else "canvas", [v.co + V(at) + v.normal * 0.002 for v in ring], 0.0042, 6, closed=True)
            ring = []
    pieces = list(f.objects(COLOURS, {mat: SHEET / 128 for mat in COLOURS}).values())
    for ob in pieces:
        smooth(ob, 38)
    for mat, mesh, at in sewn:
        mesh.materials.clear()
        mesh.materials.append(material(mat, *COLOURS[mat]))
        mesh.transform(Matrix.Translation(at))
        uv = mesh.uv_layers["surface"].uv
        flat_ = np.empty(len(uv) * 2, np.float32)
        uv.foreach_get("vector", flat_)
        uv.foreach_set("vector", flat_ / SHEET)
        for p in mesh.polygons:
            p.use_smooth, p.material_index = True, 0
        ob = bpy.data.objects.new(name, mesh)
        bpy.context.scene.collection.objects.link(ob)
        pieces.append(ob)
    whole = join(pieces, name)
    print("KIND", name, sum(len(p.vertices) - 2 for p in whole.data.polygons), [round(c, 3) for c in whole.dimensions])
    return whole


def write_plan():
    out = lambda v: [round(v[0], 4), round(v[2], 4), round(-v[1], 4)]
    size = lambda v: [round(v[0] / 2, 4), round(v[2] / 2, 4), round(v[1] / 2, 4)]
    kinds = {name: {"mass": k["mass"], "area": round(k["area"], 3), "grip": k["grip"], "floats": k["floats"], "friction": k["friction"], "solids": [[out(c), size(s)] for c, s in k["solids"]]} for name, k in KINDS.items()}
    things = []
    for name, at, turn in LAYOUT:
        for member, spot, tilt in SETS[name]:
            m = seat_of(at, (0, 0, turn)) @ seat_of(spot, tilt)
            q = m.to_quaternion()
            things.append([member, *out(m.translation), *(round(c, 5) for c in (q.x, q.z, -q.y, q.w))])
    (HERE / "viewer" / "motoryacht" / "furniture.js").write_text(f"export const KINDS = {json.dumps(kinds, separators=(',', ':'))}\nexport const LAYOUT = {json.dumps(things, separators=(',', ':'))}\n")
    print("THINGS", len(things))


def sky(strength):
    world = bpy.data.worlds.new("sky")
    bpy.context.scene.world = world
    world.use_nodes = True
    world.node_tree.nodes["Background"].inputs[0].default_value = (0.8, 0.9, 1, 1) if strength != 1 else (1, 1, 1, 1)
    world.node_tree.nodes["Background"].inputs[1].default_value = strength


def deck_plane(z=0.0):
    bpy.ops.mesh.primitive_plane_add(size=400, location=(0, 0, z))
    bpy.context.object.data.materials.append(material("deck", (0.34, 0.21, 0.115), 0.6))


def picture():
    made = {name: built(name) for name in KINDS}
    for ob in made.values():
        ob.hide_render = True
    for n, name in enumerate(("sofaLong", "lounger", "chair", "tableAft", "bowBed", "stool", "daybed", "sofaShort")):
        spot = V(((n // 4) * 3.4, (n % 4) * 3.2 - 4.8, 0))
        for member, at, tilt in SETS[name]:
            ob = bpy.data.objects.new("copy", made[member].data)
            bpy.context.scene.collection.objects.link(ob)
            ob.matrix_world = Matrix.Translation(spot) @ seat_of(at, tilt)
    deck_plane()
    sky(0.5)
    sun = bpy.data.lights.new("sun", "SUN")
    sun.energy, sun.angle = 4, 0.01
    ob = bpy.data.objects.new("sun", sun)
    ob.rotation_euler = (0.9, 0.3, 0.6)
    bpy.context.scene.collection.objects.link(ob)
    use_gpu(48)
    bpy.context.scene.view_settings.view_transform = "AgX"
    look("fu-sofa", (3.3, -3.4, 1.7), (0, -4.8, 0.4), 32, (1300, 800), 0.3)
    look("fu-lounger", (2.6, -3.0, 1.6), (0, -1.6, 0.3), 36, (1300, 800), 0.3)
    look("fu-chair", (1.6, 0.9, 1.1), (0, 1.6, 0.45), 40, (1300, 800), 0.3)
    look("fu-wide", (12.5, -2.0, 6.0), (2, 0, 0), 32, (1300, 800), 0.3)


SPACING = 7.0


def bake_all(final):
    names = list(KINDS)
    made = {name: built(name) for name in names}
    for n, name in enumerate(names):
        mark = made[name].data.attributes.new("kind", "INT", "FACE")
        mark.data.foreach_set("value", [n] * len(mark.data))
    whole = join(list(made.values()), "furniture")
    whole.data.uv_layers.active = whole.data.uv_layers.new(name="light")
    unwrap(whole)
    made = {}
    for n, name in enumerate(names):
        mesh = whole.data.copy()
        bm = bmesh.new()
        bm.from_mesh(mesh)
        layer = bm.faces.layers.int["kind"]
        bmesh.ops.delete(bm, geom=[face for face in bm.faces if face[layer] != n], context="FACES")
        bm.to_mesh(mesh)
        bm.free()
        mesh.name = name
        made[name] = bpy.data.objects.new(name, mesh)
        bpy.context.scene.collection.objects.link(made[name])
        only(made[name])
        bpy.ops.object.material_slot_remove_unused()
        mesh.attributes.remove(mesh.attributes["kind"])
    bpy.data.objects.remove(whole)
    use_gpu(200 if final else 32)
    scene = bpy.context.scene
    sky(1)
    deck_plane()
    size = 2048

    def baked(label):
        image = bpy.data.images.new(label, size, size, float_buffer=True)
        for mat in {slot.material for ob in made.values() for slot in ob.material_slots}:
            nodes = mat.node_tree.nodes
            node = nodes.get("bake") or nodes.new("ShaderNodeTexImage")
            node.name, node.image = "bake", image
            nodes.active = node
        only(*made.values())
        bpy.ops.object.bake(type="DIFFUSE", pass_filter={"DIRECT", "INDIRECT"}, margin=5, margin_type="EXTEND")
        out = np.empty(size * size * 4, np.float32)
        image.pixels.foreach_get(out)
        return denoised(out.reshape(size, size, 4), f"clean-{label}")[::-1, :, :3].mean(axis=2)

    lowest = {name: min(v.co.z for v in made[name].data.vertices) for name in names}
    for n, name in enumerate(names):
        made[name].matrix_world = Matrix.Translation((SPACING * n, 0, 0.002 - lowest[name]))
    alone = baked("alone")
    for n, name in enumerate(names):
        chosen = next((s for s in SETS.values() if s[0][0] == name), None) or next(s for s in SETS.values() if any(m[0] == name for m in s))
        at = [i for i, m in enumerate(chosen) if m[0] == name]
        mine = at[len(at) // 2]
        slot = Matrix.Translation((SPACING * n, 0, 0.002))
        made[name].matrix_world = slot @ seat_of(*chosen[mine][1:])
        for i, (member, spot, tilt) in enumerate(chosen):
            if i != mine:
                other = bpy.data.objects.new("neighbour", made[member].data)
                scene.collection.objects.link(other)
                other.matrix_world = slot @ seat_of(spot, tilt)
    nested = baked("nested")
    print("LIGHT", np.percentile(alone, [50, 90, 99]), np.percentile(nested, [50, 90, 99]))
    np.save("/tmp/lv1/furniture_light.npy", np.dstack([alone, nested]).astype(np.float16))
    for ob in made.values():
        ob.matrix_world = Matrix.Identity(4)
        ob.data.uv_layers.active = ob.data.uv_layers["surface"]
    only(*made.values())
    bpy.ops.export_scene.gltf(filepath="/tmp/lv1/furniture-raw.glb", export_format="GLB", export_yup=True, use_selection=True, export_materials="EXPORT", export_image_format="NONE")
    print("DONE")


mode = sys.argv[sys.argv.index("--") + 1]
bpy.ops.wm.read_factory_settings(use_empty=True)
write_plan()
if mode == "look":
    picture()
elif mode != "plan":
    bake_all(mode == "final")
