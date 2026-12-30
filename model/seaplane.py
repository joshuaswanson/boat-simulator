"""Builds the seaplane, a high-winged bush plane on twin floats, and writes /tmp/lv1/seaplane-raw.glb and /tmp/lv1/seaplane_light.npy.
x runs forward, y to port, z up from the waterline, in metres.
Run: blender -b --factory-startup --python seaplane.py -- look|draft|final [views]"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from motoryacht_kit import *
from mathutils.bvhtree import BVHTree
from mathutils import noise
from upholstery import Cushion, boxing, ribbon, stitches
from room_bake import assemble, bake, look

STEEL, RED, CREAM = (0.55, 0.55, 0.54), (0.42, 0.022, 0.014), (0.74, 0.69, 0.56)
COLOURS = {
    "livery": (CREAM, 0.3), "wing": (CREAM, 0.32), "redpaint": (RED, 0.3), "float": ((0.62, 0.63, 0.63), 0.35, 1.0), "tread": ((0.03, 0.03, 0.03), 0.8), "steel": (STEEL, 0.3, 1.0), "tube": ((0.60, 0.61, 0.61), 0.3, 1.0), "chrome": ((0.75, 0.75, 0.75), 0.1, 1.0),
    "rubber": ((0.018, 0.018, 0.018), 0.7), "block": ((0.045, 0.045, 0.05), 0.45), "cast": ((0.40, 0.40, 0.39), 0.5, 1.0), "exhaust": ((0.22, 0.14, 0.10), 0.6, 1.0), "seam": ((0.05, 0.03, 0.025), 0.7), "letters": ((0.03, 0.035, 0.06), 0.35),
    "glass": ((0.6, 0.65, 0.65), 0.05), "liner": ((0.50, 0.47, 0.40), 0.7), "quilt": ((0.13, 0.15, 0.14), 0.85), "panel": ((0.030, 0.031, 0.033), 0.5), "floor": ((0.30, 0.31, 0.31), 0.5, 1.0), "vinyl": ((0.20, 0.075, 0.030), 0.5), "welt": ((0.10, 0.036, 0.016), 0.5), "thread": ((0.55, 0.46, 0.32), 0.8), "webbing": ((0.10, 0.10, 0.095), 0.8), "matting": ((0.035, 0.035, 0.035), 0.8), "trim": ((0.44, 0.45, 0.40), 0.5), "headlining": ((0.55, 0.52, 0.45), 0.85), "piped": ((0.50, 0.40, 0.27), 0.5),
    "dials": ((0.02, 0.02, 0.02), 0.3), "white": ((0.72, 0.72, 0.70), 0.45), "yellow": ((0.70, 0.42, 0.02), 0.45), "red": ((0.50, 0.03, 0.02), 0.4), "rope": ((0.36, 0.30, 0.20), 0.9), "wood": ((0.36, 0.20, 0.09), 0.5), "canvas": ((0.16, 0.17, 0.10), 0.9),
    "lamp": ((1.0, 0.92, 0.80), 0.3), "navRed": ((0.6, 0.02, 0.01), 0.3), "navGreen": ((0.02, 0.45, 0.1), 0.3), "propblade": ((0.02, 0.02, 0.022), 0.35), "proptip": ((0.70, 0.42, 0.02), 0.4), "prophub": ((0.65, 0.65, 0.65), 0.2, 1.0),
    "aileronport": (CREAM, 0.32), "aileronstar": (CREAM, 0.32), "flaps": (CREAM, 0.32), "elevator": (CREAM, 0.32), "rudder": (RED, 0.3), "steerport": ((0.6, 0.6, 0.6), 0.35, 1.0), "steerstar": ((0.6, 0.6, 0.6), 0.35, 1.0),
    "yoke": ((0.018, 0.018, 0.018), 0.5), "yokemetal": (STEEL, 0.3, 1.0), "throttle": ((0.02, 0.02, 0.02), 0.4), "throttlearm": (STEEL, 0.3, 1.0),
}
SIDES = (1, -1)
UP, OUT, AHEAD = V((0, 0, 1)), V((0, 1, 0)), V((1, 0, 0))
lerp = lambda a, b, t: a + (b - a) * t
clamp = lambda v, a=0.0, b=1.0: min(max(v, a), b)

HUB, REACH = V((2.93, 0, 1.72)), 1.25
APART, STEP, BOW, HEEL = 1.45, 0.05, 4.35, -3.85
WIDE, FLOOR, ROOF, AFT, BASE, HEAD = 0.62, 1.25, 2.72, -1.75, 1.25, 0.68
LEAD, CHORD, HALF, RISE, RIG = 0.80, 1.59, 7.31, 0.035, 2.78
PANEL = 1.17
CLEATS = (3.35, -3.05)


def keel(x):
    if x >= STEP:
        return -0.42 + 0.74 * clamp((x - 1.5) / (BOW - 1.5)) ** 2.1
    return -0.31 + 0.42 * clamp((STEP - x) / (STEP - HEEL)) ** 1.15


def deck(x):
    return 0.40 + 0.09 * clamp((x - 0.5) / 3.5) ** 2 - 0.06 * clamp((-1.5 - x) / 2.3)


def beam(x):
    fore, aft = clamp((x - 1.9) / (BOW - 1.9)), clamp((-0.6 - x) / (-0.6 - HEEL))
    return 0.45 * math.sqrt(max(1 - 0.955 * fore ** 2.3, 0)) - 0.21 * aft ** 1.4


def float_ring(x, y, low=None):
    k, d, b = keel(x) if low is None else low, deck(x), beam(x)
    c = k + min(0.19, 0.55 * (d - k)) * min(b / 0.42, 1)
    r = min(0.11, 0.4 * (d - c), 0.45 * b)
    half = [(0.0, k), (0.33 * b, k + 0.40 * (c - k)), (0.70 * b, k + 0.76 * (c - k)), (0.985 * b, c - 0.004), (b, c + 0.012), (b, lerp(c, d - r, 0.5)), (b, d - r)]
    half += [(b - r + r * math.cos(a), d - r + r * math.sin(a)) for a in np.linspace(0.3, math.pi / 2, 5)]
    half += [(0.5 * (b - r), d + 0.012), (0, d + 0.018)]
    return [V((x, y + p, z)) for p, z in half] + [V((x, y - p, z)) for p, z in half[-2:0:-1]]


def cap(mat, ring, away):
    normal = sum(((a - ring[0]).cross(b - ring[0]) for a, b in zip(ring[1:], ring[2:])), V((0, 0, 0)))
    f.add(mat, ring, [list(range(len(ring))) if normal.dot(V(away)) > 0 else list(range(len(ring)))[::-1]])


def floats():
    for s in SIDES:
        y = s * APART
        fore = [float_ring(x, y) for x in [STEP, *np.linspace(0.4, 2.6, 8), *np.linspace(2.8, BOW - 0.12, 12), BOW - 0.05, BOW]]
        aft = [float_ring(x, y) for x in np.linspace(HEEL, STEP - 1e-4, 16)]
        for rows in (fore, aft):
            sheet("float", rows, (rows[len(rows) // 2][0].x, y, 0.1), closed=True)
        cap("float", fore[0], (-1, 0, 0))
        cap("float", aft[0], (-1, 0, 0))
        cap("float", fore[-1], (1, 0, 0))
        bumper = [(0.11, 0), (0.135, 0.3), (0.12, 0.7), (0.05, 1)]
        z = (keel(BOW) + deck(BOW)) / 2 + 0.02
        f.lathe("rubber", (BOW - 0.10, y, z), (BOW + 0.09, y, z), bumper, 28)
        strip = [x for x in np.linspace(-3.2, 3.1, 28)]
        w = lambda x: min(0.20, beam(x) * 0.62)
        sheet("tread", [[V((x, y + d * w(x), deck(x) + 0.024)) for d in (-1, 1)] for x in strip], (0, y, -5))
        for q in SIDES:
            f.tube("float", [V((x, y + q * (beam(x) + 0.004), keel(x) + 0.20)) for x in np.linspace(STEP, 3.1, 24)], 0.013, 8)
        f.tube("float", [V((x, y, keel(x) - 0.004)) for x in np.linspace(STEP, 3.9, 22)], 0.017, 8)
        for x in (-2.9, -2.1, -1.0, 0.75, 1.75, 2.75):
            f.lathe("rubber", (x, y + 0.27 * min(1, beam(x) / 0.45), deck(x) + 0.004), (x, y + 0.27 * min(1, beam(x) / 0.45), deck(x) + 0.032), [(0.030, 0), (0.030, 0.4), (0.022, 0.85), (0.008, 1)], 18)
            f.lathe("steel", (x + 0.16, y, deck(x) + 0.016), (x + 0.16, y, deck(x) + 0.031), [(0.105, 0), (0.105, 0.7), (0.095, 1)], 32) if x in (-2.1, 1.75) else None
        for x in CLEATS:
            cleat(x, y, deck(x) + 0.018)
        steer(s, y)
        line = [V((x, y - s * 0.30 * min(1, beam(x) / 0.45), deck(x) + 0.05)) for x in np.linspace(-0.55, HEEL + 0.15, 9)]
        f.tube("steel", line, 0.0035, 5)
        for p in line[1:-1:2]:
            f.box("steel", p - UP * 0.02, (0.02, 0.03, 0.05), 0.004, 1)


def cleat(x, y, z):
    f.box("tube", (x, y, z + 0.004), (0.13, 0.045, 0.010), 0.004, 1)
    for d in (-0.028, 0.028):
        f.rod("tube", (x + d, y, z), (x + d, y, z + 0.04), 0.010, 10)
    f.lathe("tube", (x - 0.095, y, z + 0.046), (x + 0.095, y, z + 0.046), [(0.004, 0), (0.010, 0.12), (0.013, 0.5), (0.010, 0.88), (0.004, 1)], 12)


def steer(s, y):
    """the little water rudder hung on the heel of a float"""
    name = "steerport" if s > 0 else "steerstar"
    x = HEEL - 0.07
    f.box("steel", (HEEL - 0.02, y, 0.20), (0.05, 0.07, 0.20), 0.008, 1)
    f.rod("steel", (x, y, 0.06), (x, y, 0.36), 0.014, 12)
    outline = [(0.03, 0.20), (0.03, -0.30), (-0.04, -0.38), (-0.22, -0.36), (-0.27, -0.26), (-0.25, 0.02), (-0.12, 0.20)]
    with f.wall((x, y, 0.0), (1, 0, 0), UP):
        f.prism(name, outline, -0.007, 0.007, 0.004, 1)
    f.box(name, (x, y, 0.33), (0.03, 0.26, 0.016), 0.005, 1)


def bow_line(s, r=0.009):
    """the mooring line belayed on the bow cleat, drawn taut to the forward strut and lashed round it"""
    y, chord, thick = s * APART, 0.15, 0.055
    horn = V((CLEATS[0], y, deck(CLEATS[0]) + 0.064))
    belayed = []
    for a in np.linspace(math.pi * 0.5, math.pi * 3.0, 80):
        grown = 1 + 0.35 * (a - math.pi * 0.5) / math.tau
        belayed.append(horn + V((0.058 * grown * math.sin(a), 0.030 * grown * math.sin(2 * a), 0.024 * math.cos(2 * a) * (grown if math.cos(2 * a) > 0 else 1))))
    foot, head = V((0.98, y, deck(1) + 0.08)), V((1.18, s * 0.52, 1.24))
    way = (head - foot).normalized()
    fore = (AHEAD - way * AHEAD.dot(way)).normalized()
    side = way.cross(fore)
    lashed = []
    for a in np.linspace(math.pi * 0.42, math.tau * 5.25, 220):
        u, v = math.cos(a), math.sin(a)
        lashed.append(foot + way * (0.17 + 2.15 * r * a / math.tau) + fore * u * (chord * (0.42 if u > 0 else 0.58) + r) + side * v * (thick / 2 + r))
    a, b = belayed[-1], lashed[0]
    span = [a.lerp(b, t) - UP * 0.10 * t * (1 - t) for t in np.linspace(0, 1, 26)[1:-1]]
    end = lashed[-1]
    loose = f.curve([end, end - fore * 0.022 + way * 0.004 + side * 0.008, end - fore * 0.024 - way * 0.022 + side * 0.019, end - fore * 0.012 - way * 0.06 + side * 0.022, end - way * 0.13 + side * 0.026, end - way * 0.20 + side * 0.020], 6)[1:]
    f.tube("rope", belayed + span + lashed + loose, r, 14)
    f.rod("rubber", loose[-1] + way * 0.025, loose[-1] - way * 0.004, r + 0.0035, 14)


def strut(mat, a, b, chord=0.13, thick=0.045, sides=20):
    """a streamlined tube whose section lies along the flow"""
    a, b = V(a), V(b)
    way = (b - a).normalized()
    fore = (AHEAD - way * AHEAD.dot(way)).normalized()
    side = way.cross(fore)
    ring = [(math.cos(t) * (0.42 if math.cos(t) > 0 else 0.58), 0.5 * math.sin(t)) for t in np.linspace(0, math.tau, sides, endpoint=False)]
    rows = [[p + fore * u * chord + side * v * thick for u, v in ring] for p in (a, b)]
    sheet(mat, rows, (a + b) / 2, closed=True)
    cap(mat, rows[0], -way)
    cap(mat, rows[1], way)


def undercarriage():
    fore, aft = 1.18, -1.15
    for x in (0.98, -1.05):
        f_ = deck(x) + 0.10
        strut("tube", (x, 0.035 - APART, f_), (x, APART - 0.035, f_), 0.12, 0.055)
        for s in SIDES:
            f.box("steel", (x, s * APART, deck(x) + 0.055), (0.20, 0.12, 0.09), 0.012, 2)
    for s in SIDES:
        y, belly = s * APART, s * 0.52
        strut("wing", (0.98, y, deck(1) + 0.08), (fore, belly, 1.24), 0.15, 0.055)
        strut("wing", (-1.05, y, deck(-1) + 0.08), (aft, belly, 1.24), 0.15, 0.055)
        strut("wing", (-1.05, y, deck(-1) + 0.10), (fore - 0.12, belly, 1.22), 0.10, 0.042)
        for a, b in (((0.98, y - s * 0.03, deck(1) + 0.12), (fore, -belly, 1.24)), ((-1.05, y - s * 0.03, deck(-1) + 0.12), (aft, -belly, 1.24))):
            f.tube("steel", [V(a), V(b)], 0.007, 6)
        for x in (fore, aft, fore - 0.12):
            f.box("steel", (x, belly, 1.215), (0.16, 0.10, 0.09), 0.02, 2)
        ladder(s)
        bow_line(s)
    paddle(-APART)


def ladder(s):
    x, top, low = 0.30, V((0.30, s * 0.655, 1.20)), V((0.30, s * 1.16, deck(0.3) + 0.004))
    for d in (-0.15, 0.15):
        f.tube("tube", f.curve([low + V((d, 0, 0)), low.lerp(top, 0.5) + V((d, s * 0.04, 0)), top + V((d, 0, 0))], 8), 0.013, 10)
    for t in (0.18, 0.42, 0.66, 0.90):
        p = low.lerp(top, t) + V((0, s * 0.04 * 4 * t * (1 - t), 0))
        f.box("tread", p, (0.30, 0.07, 0.018), 0.006, 1)


def paddle(y):
    y, z = y - 0.27, deck(1.5) + 0.055
    f.lathe("wood", (0.25, y, z), (1.35, y, z), [(0.014, 0), (0.015, 0.5), (0.017, 1)], 12)
    blade = [(1.33, 0.016), (1.42, 0.052), (1.56, 0.072), (1.74, 0.074), (1.84, 0.058)]
    with f.wall((0, y, z), (1, 0, 0), UP):
        f.prism("wood", [(x, h * 0.55) for x, h in blade] + [(x, -h * 0.55) for x, h in blade[::-1]], -0.007, 0.007, 0.005, 2)
    f.lathe("wood", (0.25, y - 0.05, z), (0.25, y + 0.05, z), [(0.010, 0), (0.016, 0.3), (0.016, 0.7), (0.010, 1)], 12)
    for x in (0.45, 1.20):
        f.torus("rubber", (x, y, z), (1, 0, 0), 0.021, 0.006, 20, 8)
        f.box("tube", (x, y, z - 0.03), (0.03, 0.05, 0.05), 0.004, 1)


STATIONS = np.array([  # x, half width, bottom, top, bottom radius, top radius
    (1.64, 0.575, 1.145, 2.295, 0.57, 0.57), (1.50, 0.605, 1.115, 2.25, 0.46, 0.42), (1.38, 0.615, 1.115, 2.19, 0.28, 0.16), (1.25, 0.62, 1.12, 2.14, 0.14, 0.03),
    (0.68, 0.62, 1.12, 2.72, 0.14, 0.12), (-1.75, 0.62, 1.12, 2.72, 0.14, 0.12), (-2.10, 0.608, 1.135, 2.69, 0.17, 0.16), (-2.7, 0.55, 1.20, 2.61, 0.22, 0.22), (-3.6, 0.42, 1.37, 2.49, 0.23, 0.24), (-4.6, 0.27, 1.60, 2.40, 0.18, 0.18), (-5.6, 0.135, 1.84, 2.32, 0.10, 0.10), (-6.15, 0.05, 1.98, 2.26, 0.045, 0.045)])


def station(x):
    return [float(np.interp(-x, -STATIONS[:, 0], STATIONS[:, k])) for k in range(1, 6)]


def smooth_station(x):
    """eased between stations, so that the tapering tail shows no kinks"""
    return [sum(station(x + d)[k] * w for d, w in ((-0.30, 0.15), (-0.15, 0.22), (0, 0.26), (0.15, 0.22), (0.30, 0.15))) for k in range(5)]


def ring(x, spec=None, inset=0.0, arc=8):
    w, b, t, rb, rt = spec or station(x)
    w, b, t, rb, rt = w - inset, b + inset, t - inset, max(rb - inset, 0.01), max(rt - inset, 0.01)
    half = [(0, b), ((w - rb) * 0.5, b)] + [(w - rb + rb * math.sin(a), b + rb - rb * math.cos(a)) for a in np.linspace(0, math.pi / 2, arc)]
    half += [(w, lerp(b + rb, t - rt, u)) for u in (0.33, 0.67)]
    half += [(w - rt + rt * math.cos(a), t - rt + rt * math.sin(a)) for a in np.linspace(0, math.pi / 2, arc)] + [((w - rt) * 0.5, t), (0, t)]
    return [V((x, y, z)) for y, z in half] + [V((x, -y, z)) for y, z in half[-2:0:-1]]


def filled(mat, outline, holes, lift, ref, flip=False):
    """fills a flat outline round its holes and lays it on a surface"""
    bm = bmesh.new()
    for loop in (outline, *holes):
        verts = [bm.verts.new((*p[:2], 0)) for p in loop]
        for a, b in zip(verts, verts[1:] + verts[:1]):
            bm.edges.new((a, b))
    bmesh.ops.triangle_fill(bm, use_beauty=True, use_dissolve=False, edges=bm.edges[:])
    inside = lambda p, loop: sum((a[1] > p.y) != (b[1] > p.y) and p.x < (b[0] - a[0]) * (p.y - a[1]) / (b[1] - a[1]) + a[0] for a, b in zip(loop, loop[1:] + loop[:1])) % 2
    bmesh.ops.delete(bm, geom=[face for face in bm.faces if any(inside(face.calc_center_median(), hole) for hole in holes)], context="FACES")
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context="VERTS")
    for v in bm.verts:
        v.co = lift(v.co.x, v.co.y)
    bm.normal_update()
    for face in bm.faces:
        if (face.normal.dot(face.calc_center_median() - V(ref)) < 0) != flip:
            face.normal_flip()
    f.take(mat, bm)


def tidy(loop):
    out = []
    for p in loop:
        if not out or (V(p[:2]) - V(out[-1][:2])).length > 1e-3:
            out.append((p[0], p[1]))
    return out if (V(out[0]) - V(out[-1])).length > 1e-3 else out[:-1]


FRONT_LIGHT = tidy(rounded([(1.06, 1.98, 0.05), (1.06, 2.17, 0.07), (0.66, 2.535, 0.07), (0.30, 2.535, 0.06), (0.30, 1.98, 0.06)], 5))
REAR_LIGHT = tidy(rounded([(0.10, 1.90, 0.10), (0.10, 2.53, 0.10), (-0.83, 2.53, 0.10), (-0.83, 1.90, 0.10)], 7))
PORTHOLE = [(-1.36 + 0.20 * math.cos(a), 2.20 + 0.20 * math.sin(a)) for a in np.linspace(0, math.tau, 40, endpoint=False)]
DOORS = (tidy(rounded([(1.15, 1.30, 0.08), (1.15, 2.16, 0.08), (0.70, 2.575, 0.08), (0.205, 2.575, 0.05), (0.205, 1.30, 0.08)], 5)), tidy(rounded([(0.185, 1.30, 0.08), (0.185, 2.575, 0.08), (-0.93, 2.575, 0.10), (-0.93, 1.30, 0.10)], 6)))


def cabin():
    zb, zt = 1.26, 2.60
    lights = [FRONT_LIGHT, REAR_LIGHT, PORTHOLE]
    xs = np.linspace(AFT, HEAD, 8)
    wall = [(AFT, zb), (BASE, zb), (BASE, 2.11)] + [(x, zt) for x in xs[::-1]]
    for s in SIDES:
        filled("livery", wall, lights, lambda u, v: V((u, s * WIDE, v)), (0, 0, 2))
        inner = [(AFT, FLOOR), (PANEL + 0.02, FLOOR), (PANEL + 0.02, 2.17), (HEAD + 0.06, 2.56), (AFT, 2.56)]
        filled("trim", inner, lights, lambda u, v: V((u, s * (WIDE - 0.035), v)), (0, 0, 2), flip=True)
        for loop in lights:
            c = V((sum(p[0] for p in loop) / len(loop), 0, sum(p[1] for p in loop) / len(loop)))
            on = lambda d: [V((x, s * (WIDE - d), z)) for x, z in loop]
            sheet("block", [on(0.0), on(0.035)], c + V((0, s * WIDE, 0)), closed=True, flip=True)
            f.tube("rubber", on(0.0), 0.011, 8, closed=True)
            f.tube("block", on(0.036), 0.010, 8, closed=True)
            f.add("glass", on(0.017), [list(range(len(loop)))])
        for loop in DOORS:
            f.tube("seam", [V((x, s * (WIDE - 0.0005), z)) for x, z in loop], 0.0035, 6, closed=True)
        for x, hinge in ((0.27, 1.13), (-0.02, -0.92)):
            f.box("chrome", (x, s * (WIDE + 0.022), 1.80), (0.12, 0.014, 0.022), 0.006, 2)
            f.rod("chrome", (x + 0.045, s * WIDE, 1.80), (x + 0.045, s * (WIDE + 0.02), 1.80), 0.011, 12)
            for z in (1.42, 1.98):
                f.box("wing", (hinge, s * (WIDE + 0.004), z), (0.05, 0.016, 0.09), 0.005, 1)
    belly = [[p for p in ring(x) if p.z <= zb + 1e-4] for x in (BASE, 0.7, 0, -0.9, AFT)]
    belly = [sorted(row, key=lambda p: math.atan2(p.y, 3 - p.z)) for row in belly]
    sheet("livery", belly, (0, 0, 2))
    roof = [sorted([p for p in ring(x) if p.z >= zt - 1e-4], key=lambda p: math.atan2(p.y, p.z)) for x in (HEAD, 0.2, -0.5, -1.1, AFT)]
    sheet("livery", roof, (0, 0, 2))
    windscreen(roof[0])


def windscreen(edge):
    n = len(edge)
    across = [p.y / WIDE for p in edge]
    top = [V((HEAD + 0.10 * (1 - t * t), p.y, p.z)) for p, t in zip(edge, across)]
    base = [V((lerp(BASE + 0.23, BASE - 0.02, t * t), p.y * 0.985, lerp(2.215, 2.12, abs(t) ** 1.5))) for p, t in zip(edge, across)]
    bulge = lambda h: 0.045 * math.sin(math.pi * h)
    rows = [[a.lerp(b, h) + V((0.7, 0, 0.7)) * bulge(h) for a, b in zip(base, top)] for h in np.linspace(0, 1, 9)]
    sheet("glass", rows, (0, 0, 1.9))
    fill = [[p, V((HEAD, q.y, q.z))] for p, q in zip(top, edge)]
    sheet("livery", fill, (0, 0, 2))
    for line, r, mat in ((base, 0.016, "rubber"), (top, 0.018, "block"), ([row[0] for row in rows], 0.024, "livery"), ([row[-1] for row in rows], 0.024, "livery")):
        f.tube(mat, line, r, 10)
    middle = [(row[n // 2 - 1] + row[n // 2]) / 2 if n % 2 == 0 else row[n // 2] for row in rows]
    f.tube("block", middle, 0.017, 10)
    for s in SIDES:
        root = V((1.44, s * 0.23, 2.225))
        f.rod("block", root, root + V((-0.03, 0, 0.04)), 0.014, 12)
        f.tube("block", [root + V((-0.035, 0, 0.045)), root + V((-0.30, s * 0.05, 0.250))], 0.006, 8)
        f.tube("rubber", [root + V((-0.13, s * 0.032, 0.105)), root + V((-0.42, s * 0.068, 0.325))], 0.008, 8)


def cheatline(x):
    """the height of the line between the red and the cream, as painted in seaplane-skin.js"""
    return 1.60 + 0.012 * (1.9 - x) + 0.0125 * max(0.6 - x, 0) ** 2


def nose_and_tail():
    front = [ring(x) for x in (1.64, 1.57, 1.50, 1.44, 1.38, 1.31, BASE)]
    sheet("livery", front, (1.4, 0, 1.75), closed=True)
    xs = np.linspace(AFT, -6.15, 26)
    rows = [ring(x, station(x) if x > AFT - 0.2 else smooth_station(max(x, -5.85)) if x > -5.85 else [lerp(a, b, (-5.85 - x) / 0.30) for a, b in zip(smooth_station(-5.85), station(-6.15))]) for x in xs]
    sheet("livery", rows, (-3.5, 0, 2.0), closed=True)
    cap("livery", rows[-1], (-1, 0, 0))
    f.tube("steel", f.curve([V((-6.10, 0, 1.99)), V((-6.05, 0, 1.92)), V((-5.95, 0, 1.92)), V((-5.90, 0, 1.96))], 5), 0.012, 8)
    f.cable("steel", [(-0.3, 0, 3.32), (-2.6, 0, 3.38), (-5.35, 0, 3.52)], 0.0035, 12, 5)
    f.lathe("block", (-0.3, 0, 2.90), (-0.3, 0, 3.33), [(0.018, 0), (0.012, 0.3), (0.007, 1)], 10)
    for x, h in ((-1.45, 0.26), (-2.05, 0.20)):
        strut("white", (x, 0, ROOF - 0.03), (x - 0.07, 0, ROOF + h), 0.09, 0.016, 12)
    for s in SIDES:
        verts, faces, _ = f.parts["livery"]
        skin, before = BVHTree.FromPolygons(verts, faces), len(f.parts["letters"][0]) if "letters" in f.parts else 0
        with f.wall((-2.95, 0, 0), (-s, 0, 0), UP):
            lettering("CF-SEA", 0.34, 0.003, "letters", "Arial Bold.ttf")
        for p in f.parts["letters"][0][before:]:
            p.z += cheatline(p.x) + 0.265
            p.y += skin.ray_cast(V((p.x, s * 3, p.z)), V((0, -s, 0)))[0].y


def cowl():
    z = HUB.z
    f.lathe("redpaint", (1.60, 0, z), (2.70, 0, z), [(0.575, 0.0), (0.598, 0.0), (0.606, 0.02), (0.625, 0.10), (0.628, 0.50), (0.615, 0.78), (0.58, 0.92), (0.525, 0.985), (0.47, 1.0), (0.445, 0.985), (0.445, 0.95), (0.50, 0.88), (0.56, 0.70), (0.57, 0.1)], 72)
    for a in np.linspace(0, math.tau, 18, endpoint=False):
        n = V((0, math.cos(a), math.sin(a)))
        f.lathe("steel", V((1.72, 0, z)) + n * 0.622, V((1.72, 0, z)) + n * 0.630, [(0.008, 0), (0.008, 0.6), (0.004, 1)], 8)
    f.torus("steel", (1.79, 0, z), (1, 0, 0), 0.628, 0.006, 96, 8)
    f.lathe("block", (1.62, 0, z), (1.70, 0, z), [(0.58, 0), (0.58, 1)], 48)
    for s in SIDES:
        pipe = [V((1.95, s * 0.36, z - 0.40)), V((1.72, s * 0.38, z - 0.52)), V((1.54, s * 0.36, z - 0.65)), V((1.34, s * 0.33, z - 0.70))]
        f.tube("exhaust", f.curve(pipe, 8), 0.062, 20, ends=False)
        f.tube("exhaust", f.curve(pipe, 8)[-7:], 0.050, 20)
    f.box("redpaint", (1.86, 0, z - 0.655), (0.46, 0.24, 0.16), 0.055, 4)
    f.box("block", (2.092, 0, z - 0.665), (0.012, 0.18, 0.10), 0.004, 1)


def engine():
    """nine finned cylinders round a crankcase, seen through the front of the cowl"""
    z = HUB.z
    at = lambda x, r, a: V((x, r * math.cos(a), z + r * math.sin(a)))
    f.lathe("cast", (1.75, 0, z), (2.66, 0, z), [(0.20, 0), (0.24, 0.1), (0.24, 0.62), (0.20, 0.70), (0.155, 0.80), (0.12, 0.93), (0.075, 1)], 48)
    for a in np.linspace(0, math.tau, 12, endpoint=False):
        f.lathe("steel", at(2.38, 0.18, a), at(2.402, 0.18, a), [(0.011, 0), (0.011, 0.7), (0.006, 1)], 6)
    for k in range(9):
        a = math.tau * k / 9 + math.pi / 2
        fins = [(0.078, 0.0)]
        for n in range(15):
            d = 0.10 + 0.052 * n
            r = 0.098 if n < 9 else 0.108
            fins += [(0.080, d), (r, d + 0.012), (r, d + 0.026), (0.080, d + 0.038)]
        fins += [(0.084, 0.90), (0.060, 1.0)]
        f.lathe("cast", at(2.14, 0.20, a), at(2.14, 0.555, a), fins, 22)
        way = at(0, 1, a) - at(0, 0, a)
        side = V((0, -math.sin(a), math.cos(a)))
        for q in SIDES:
            f.tube("chrome", [at(2.36, 0.215, a) + side * q * 0.045, at(2.235, 0.51, a) + side * q * 0.062], 0.0085, 8)
            f.lathe("cast", at(2.215, 0.50, a) + side * q * 0.062 - AHEAD * 0.06, at(2.215, 0.50, a) + side * q * 0.062 + AHEAD * 0.05, [(0.022, 0), (0.034, 0.3), (0.034, 0.8), (0.020, 1)], 14)
        f.cable("red", [at(2.40, 0.235, a + 0.12), at(2.37, 0.34, a + 0.17), at(2.26, 0.44, a + 0.10), at(2.235, 0.46, a)], 0.0055, 6, 6)
    f.torus("steel", (2.405, 0, z), (1, 0, 0), 0.235, 0.012, 56, 8)


def propeller():
    f.lathe("prophub", HUB - AHEAD * 0.27, HUB + AHEAD * 0.17, [(0.045, 0), (0.045, 0.40), (0.085, 0.45), (0.100, 0.52), (0.100, 0.70), (0.070, 0.76), (0.066, 0.92), (0.040, 0.985), (0.002, 1)], 32)
    for k in range(3):
        a = math.tau * k / 3 + 0.5
        way, side = V((0, math.cos(a), math.sin(a))), V((0, -math.sin(a), math.cos(a)))
        f.lathe("prophub", HUB + way * 0.05, HUB + way * 0.21, [(0.062, 0), (0.062, 0.6), (0.052, 0.95), (0.044, 1)], 20)
        rows = []
        for r in (0.17, 0.24, 0.34, 0.48, 0.64, 0.82, 1.00, 1.12, 1.121, 1.19, 1.235, REACH):
            u = r / REACH
            chord = np.interp(u, (0.13, 0.20, 0.34, 0.55, 0.80, 0.94, 0.985, 1.0), (0.075, 0.090, 0.165, 0.195, 0.180, 0.145, 0.100, 0.03))
            thick = np.interp(u, (0.13, 0.3, 0.6, 1), (0.070, 0.034, 0.018, 0.006))
            twist = math.atan(0.80 / (2.0 * max(r, 0.2)))
            c, w = math.cos(twist), math.sin(twist)
            rows.append([HUB + way * r + side * (chord * p * c - thick * q * w) + AHEAD * (chord * p * w + thick * q * c) for p, q in ((0.5, 0), (0.32, 0.42), (0.05, 0.62), (-0.25, 0.42), (-0.5, 0.0), (-0.25, -0.28), (0.05, -0.38), (0.32, -0.3))])
        for mat, part in (("propblade", rows[:8]), ("proptip", rows[8:])):
            sheet(mat, part, HUB + way * 0.7, closed=True)
        cap("proptip", rows[-1], way)


def skin_height(c, s, thick=0.13, camber=0.035):
    """how far the top (s=1) or bottom (s=-1) of a wing section stands off its chord, as shares of the chord"""
    half = 5 * thick * (0.2969 * math.sqrt(c) - 0.1260 * c - 0.3516 * c * c + 0.2843 * c ** 3 - 0.1036 * c ** 4)
    mean = camber / 0.16 * (0.8 * c - c * c) if c < 0.4 else camber / 0.36 * (0.2 + 0.8 * c - c * c)
    return mean + s * (half + 0.0012)


def aerofoil(c0=0.0, c1=1.0, n=17, thick=0.13, camber=0.035):
    """a closed loop round part of a wing section, running along the top from c1 forward and back along the bottom"""
    cs = [c0 + (c1 - c0) * (1 - math.cos(math.pi * k / (n - 1))) / 2 if c0 == 0 else c0 + (c1 - c0) * k / (n - 1) for k in range(n)]
    top, low = [(c, skin_height(c, 1, thick, camber)) for c in cs[::-1]], [(c, skin_height(c, -1, thick, camber)) for c in cs]
    return top + (low[1:] if c0 == 0 else low)


def wing_at(y, loop, s, lead=LEAD, chord=CHORD, squash=1.0):
    return [V((lead - c * chord, s * y, RIG + RISE * y + h * chord * squash)) for c, h in loop]


def closed_loft(mat, rows, away0, away1):
    middle = sum((p for row in rows for p in row), V((0, 0, 0))) / sum(len(r) for r in rows)
    sheet(mat, rows, middle, closed=True)
    cap(mat, rows[0], away0)
    cap(mat, rows[-1], away1)


HINGE = 0.735


def wings():
    whole, fore, back = aerofoil(), aerofoil(0, HINGE - 0.008), aerofoil(HINGE + 0.004, 1, 7)
    for s in SIDES:
        away = V((0, s, 0))
        tip = [(6.92, 0, 1, 1), (7.06, 0.012, 0.975, 0.97), (7.18, 0.045, 0.90, 0.84), (7.26, 0.10, 0.78, 0.62), (HALF, 0.20, 0.58, 0.28)]
        for mat, ys, loop in (("wing", (0.0, 0.40, 0.78), whole), ("wing", (0.78, 2.0, 3.56, 5.0, 6.92), fore)):
            closed_loft(mat, [wing_at(y, loop, s) for y in ys], -away, away)
        closed_loft("redpaint", [wing_at(y, whole, s, LEAD - a * CHORD, CHORD * c, q) for y, a, c, q in tip], -away, away)
        closed_loft("flaps", [wing_at(y, back, s) for y in (0.80, 2.2, 3.54)], -away, away)
        closed_loft("aileronport" if s > 0 else "aileronstar", [wing_at(y, back, s) for y in (3.58, 5.2, 6.90)], -away, away)
        for y in (0.95, 2.15, 3.40, 3.75, 5.2, 6.75):
            p = V((LEAD - HINGE * CHORD, s * y, RIG + RISE * y - 0.055))
            strut("wing", p + V((0.10, 0, 0.0)), p + V((-0.02, 0, -0.045)), 0.12, 0.018, 12)
        low, high = V((0.10, s * 0.60, 1.36)), V((0.22, s * 3.30, RIG + RISE * 3.3 - 0.03))
        strut("wing", low, high, 0.17, 0.060, 24)
        mid = low.lerp(high, 0.60)
        strut("wing", mid, V((0.10, s * 2.02, RIG + RISE * 2.0 - 0.03)), 0.07, 0.03)
        f.box("steel", low, (0.20, 0.07, 0.10), 0.02, 2)
        f.box("steel", high + V((0, 0, -0.02)), (0.22, 0.10, 0.05), 0.015, 2)
        lamp = V((LEAD - 0.42, s * (HALF - 0.01), RIG + RISE * HALF + 0.012))
        f.lathe("navRed" if s > 0 else "navGreen", lamp - AHEAD * 0.07, lamp + AHEAD * 0.07, [(0.004, 0), (0.024, 0.3), (0.028, 0.6), (0.004, 1)], 16)
        for y in (3.0, 6.2):
            p = V((LEAD - 0.30, s * y, RIG + RISE * y + 0.155))
            f.lathe("steel", p - UP * 0.02, p + UP * 0.012, [(0.045, 0), (0.045, 0.7), (0.035, 1)], 24)
    p = V((LEAD + 0.004, 4.35, RIG + RISE * 4.35 + 0.004))
    f.lathe("chrome", p - AHEAD * 0.05, p + AHEAD * 0.012, [(0.075, 0), (0.078, 0.8), (0.070, 1)], 32)
    f.lathe("lamp", p, p + AHEAD * 0.022, [(0.066, 0), (0.060, 0.5), (0.030, 0.9), (0.002, 1)], 32)
    q = V((LEAD - 0.10, 5.4, RIG + RISE * 5.4 - 0.01))
    f.tube("steel", f.curve([q, q + V((0.02, 0, -0.10)), q + V((0.08, 0, -0.14)), q + V((0.38, 0, -0.14))], 6), 0.009, 8)
    before = len(f.parts["letters"][0])
    with f.wall((LEAD - 0.60, 5.0, 0), (0, -1, 0), (1, 0, 0)):
        lettering("CF-SEA", 0.95, 0.003, "letters", "Arial Bold.ttf")
    for p in f.parts["letters"][0][before:]:
        p.z += RIG + RISE * abs(p.y) + CHORD * skin_height((LEAD - p.x) / CHORD, 1)


def eased(rows, steps=5):
    """runs smooth curves through a list of number tuples"""
    rows = [np.array(r, float) for r in rows]
    pts, out = [2 * rows[0] - rows[1], *rows, 2 * rows[-1] - rows[-2]], []
    for a, b, c, e in zip(pts, pts[1:], pts[2:], pts[3:]):
        out += [0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - e) * t * t + (3 * b - a - 3 * c + e) * t ** 3) for t in np.arange(steps) / steps]
    return [tuple(map(float, r)) for r in out] + [tuple(map(float, rows[-1]))]


def slab_wing(mat, sections, away0, away1, thick=0.10):
    """symmetrical lofts for the tail: each section is (leading point, chord, direction of thickness)"""
    loop = aerofoil(0, 1, 11, thick, 0.0)
    closed_loft(mat, [[p - AHEAD * c * chord + way * h * chord for c, h in loop] for p, chord, way in sections], away0, away1)


def hinged(mat, sections, away0, away1):
    """a moving surface, round at its hinge and drawn out to a thin edge"""
    loop = [(0.03, 0.5), (0.0, 0.32), (-0.02, 0.0), (0.0, -0.32), (0.03, -0.5), (0.5, -0.32), (1.0, -0.04), (1.0, 0.04), (0.5, 0.32)]
    closed_loft(mat, [[p - AHEAD * c * chord + way * h * thick for c, h in loop] for p, chord, way, thick in sections], away0, away1)


def tail():
    fin = [(2.22, -4.55, -5.80), (2.45, -4.82, -5.80), (2.85, -5.08, -5.80), (3.25, -5.30, -5.80), (3.46, -5.44, -5.80), (3.56, -5.56, -5.80), (3.605, -5.70, -5.80)]
    slab_wing("redpaint", [(V((a, 0, z)), a - b, OUT) for z, a, b in eased(fin)], -UP, UP, 0.085)
    aft = [(2.02, 0.42), (2.25, 0.56), (2.6, 0.62), (3.0, 0.60), (3.3, 0.53), (3.48, 0.42), (3.58, 0.27), (3.615, 0.12)]
    hinged("rudder", [(V((-5.825, 0, z)), c, OUT, 0.075 if z < 3.3 else 0.05) for z, c in eased(aft)], -UP, UP)
    f.box("steel", (-6.13, 0.055, 2.12), (0.09, 0.03, 0.02), 0.005, 1)
    for s in SIDES:
        away = V((0, s, 0))
        plane = [(0.0, -4.86), (0.3, -4.87), (1.6, -4.96), (2.05, -5.02), (2.25, -5.12), (2.36, -5.28), (2.40, -5.42)]
        slab_wing("wing", [(V((a, s * y, 2.28)), a + 5.60, UP) for y, a in eased(plane)], -away, away, 0.09)
        lift = [(0.13, 0.36), (0.30, 0.50), (1.2, 0.52), (2.0, 0.48), (2.24, 0.40), (2.36, 0.26), (2.40, 0.12)]
        hinged("elevator", [(V((-5.625, s * y, 2.28)), c, UP, 0.066 if y < 2.1 else 0.045) for y, c in eased(lift)], -away, away)
        small = [(1.735, -5.24, 0.12), (1.76, -5.12, 0.31), (1.86, -5.02, 0.47), (2.05, -4.96, 0.57), (2.28, -4.95, 0.60), (2.52, -5.00, 0.55), (2.72, -5.09, 0.43), (2.81, -5.19, 0.28), (2.835, -5.29, 0.11)]
        slab_wing("redpaint", [(V((a, s * 1.62, z)), c, OUT) for z, a, c in eased(small, 3)], -UP, UP, 0.05)
        strut("wing", (-5.30, s * 0.10, 1.90), (-5.25, s * 1.10, 2.25), 0.08, 0.026)
    f.lathe("block", (-5.72, 0, 3.60), (-5.72, 0, 3.635), [(0.032, 0), (0.028, 1)], 16)
    f.lathe("red", (-5.72, 0, 3.632), (-5.72, 0, 3.70), [(0.026, 0), (0.026, 0.5), (0.014, 0.9), (0.002, 1)], 20)


CELLS = {"speed": (0, 2), "horizon": (1, 2), "height": (2, 2), "bank": (3, 2), "heading": (0, 1), "climb": (1, 1), "revs": (2, 1), "boost": (3, 1), "oil": (0, 0), "fuel": (1, 0), "clock": (2, 0), "heat": (3, 0)}


def gauge(u, v, r, cell):
    across, up = CELLS[cell]
    ring_ = [(math.cos(a), math.sin(a)) for a in np.linspace(0, math.tau, 48, endpoint=False)]
    f.lathe("block", (u, v, -0.004), (u, v, 0.016), [(r * 1.16, 0), (r * 1.16, 0.7), (r * 1.06, 1)], 48)
    f.add("dials", [V((u + r * x, v + r * y, 0.0172)) for x, y in ring_], [list(range(48))], [[((across + 0.5 + 0.475 * x) / 4, (up + 0.5 + 0.475 * y) / 3) for x, y in ring_]])
    f.torus("block", (u, v, 0.017), (0, 0, 1), r * 1.04, r * 0.055, 48, 10)
    for a in (0.785, 2.356, 3.927, 5.498):
        f.screw("steel", u + r * 1.32 * math.cos(a), v + r * 1.32 * math.sin(a), 0.001, 0.006)


def instruments():
    with f.wall((PANEL, 0, 1.93), (0, -1, 0), UP):
        outline = [(p[0], p[1]) for p in tidy(rounded([(-0.565, -0.21, 0.03), (0.565, -0.21, 0.03), (0.565, 0.165, 0.05), (0.40, 0.225, 0.10), (-0.40, 0.225, 0.10), (-0.565, 0.165, 0.05)], 5))]
        f.prism("panel", outline, -0.012, 0.0, 0.003, 1)
        for k, cell in enumerate(("speed", "horizon", "height")):
            gauge(-0.455 + 0.145 * k, 0.095, 0.058, cell)
        for k, cell in enumerate(("bank", "heading", "climb")):
            gauge(-0.455 + 0.145 * k, -0.060, 0.058, cell)
        for u, v, r, cell in ((0.105, 0.100, 0.058, "boost"), (0.250, 0.100, 0.058, "revs"), (0.085, -0.055, 0.046, "oil"), (0.200, -0.055, 0.046, "heat"), (0.315, -0.055, 0.046, "fuel"), (0.395, 0.095, 0.050, "clock")):
            gauge(u, v, r, cell)
        f.box("block", (0.47, -0.065, 0.012), (0.155, 0.11, 0.026), 0.006, 2)
        for v in (-0.040, -0.088):
            f.box("chrome", (0.455, v, 0.027), (0.085, 0.026, 0.004), 0.002, 1)
            f.lathe("white", (0.525, v, 0.022), (0.525, v, 0.046), [(0.014, 0), (0.014, 0.7), (0.010, 1)], 18)
        for k in range(9):
            u = -0.50 + 0.062 * k
            f.lathe("steel", (u, -0.170, 0), (u, -0.170, 0.008), [(0.010, 0), (0.010, 0.6), (0.007, 1)], 12)
            f.lathe("steel", (u, -0.170, 0.006), (u, -0.157, 0.030), [(0.0035, 0), (0.005, 1)], 8)
        for u, mat in ((0.12, "red"), (0.20, "block"), (0.28, "block"), (0.36, "yellow")):
            f.rod("steel", (u, -0.170, 0), (u, -0.170, 0.035), 0.005, 10)
            f.lathe(mat, (u, -0.170, 0.032), (u, -0.170, 0.050), [(0.010, 0), (0.017, 0.35), (0.017, 0.8), (0.011, 1)], 18)
        f.box("white", (-0.02, 0.197, 0.003), (0.15, 0.026, 0.004), 0.002, 1)
        with f.turned((-0.02, 0.197, 0.006)):
            lettering("CF-SEA", 0.020, 0.0008, "letters", "Arial Bold.ttf")
    coaming = [[V((PANEL - 0.055, y, 2.150 - 0.03 * abs(y / 0.565) ** 2)), V((PANEL - 0.045, y, 2.172 - 0.03 * abs(y / 0.565) ** 2)), V((PANEL + 0.09, y, 2.158 - 0.03 * abs(y / 0.565) ** 2))] for y in np.linspace(-0.575, 0.575, 25)]
    sheet("quilt", coaming, (PANEL, 0, 1.8))
    under = [[row[0], V((PANEL + 0.0, row[0].y, row[0].z - 0.002))] for row in coaming]
    sheet("quilt", under, (PANEL, 0, 2.6))
    f.tube("rubber", [row[0].lerp(row[1], 0.5) for row in coaming], 0.013, 10)
    c = V((PANEL + 0.01, 0, 2.235))
    f.lathe("block", c - UP * 0.075, c - UP * 0.04, [(0.05, 0), (0.035, 1)], 24)
    f.lathe("block", c - UP * 0.045, c + UP * 0.045, [(0.036, 0), (0.044, 0.2), (0.044, 0.8), (0.030, 1)], 32)
    f.box("block", c + V((-0.040, 0, 0.0)), (0.024, 0.074, 0.052), 0.008, 2)
    f.box("white", c + V((-0.0515, 0, 0.0)), (0.004, 0.056, 0.030), 0.0015, 1)
    f.box("red", c + V((-0.0540, 0, 0.0)), (0.002, 0.003, 0.030), 0.0005, 1)


YOKE = V((0.86, 0.32, 1.93))


def controls():
    base = V((0.93, 0, FLOOR))
    f.lathe("rubber", base, base + UP * 0.13, [(0.10, 0), (0.09, 0.3), (0.075, 0.55), (0.05, 1)], 28)
    f.tube("block", f.curve([base + UP * 0.05, base + V((0.0, 0, 0.38)), base + V((0.0, 0.02, 0.60)), base + V((0.0, 0.14, 0.675)), YOKE + V((0.075, -0.05, 0)), YOKE + V((0.075, 0, 0))], 8), 0.024, 16)
    f.lathe("block", YOKE + V((0.10, 0, 0)), YOKE + V((0.022, 0, 0)), [(0.040, 0), (0.046, 0.3), (0.046, 0.8), (0.034, 1)], 28)
    f.lathe("yokemetal", YOKE + V((0.03, 0, 0)), YOKE + V((-0.026, 0, 0)), [(0.034, 0), (0.042, 0.4), (0.036, 0.85), (0.010, 1)], 28)
    rim = [YOKE + V((-0.012, 0.150 * math.sin(a), 0.150 * math.cos(a) * 0.86 - 0.02)) for a in np.linspace(0.72, math.tau - 0.72, 44)]
    f.tube("yoke", rim, 0.0145, 14)
    for a in (math.pi / 2, math.pi, 3 * math.pi / 2):
        f.tube("yokemetal", [YOKE, YOKE + V((-0.012, 0.150 * math.sin(a), 0.150 * math.cos(a) * 0.86 - 0.02))], 0.009, 10)
    for s in SIDES:
        for y in (-0.10, 0.10):
            p = V((1.05, s * 0.32 + y, FLOOR + 0.02))
            f.tube("tube", [p, p + V((0.05, 0, 0.17))], 0.010, 10)
            f.box("tread", p + V((0.045, 0, 0.19)), (0.022, 0.085, 0.11), 0.008, 2)
        f.tube("tube", [V((1.05, s * 0.32 - 0.13, FLOOR + 0.03)), V((1.05, s * 0.32 + 0.13, FLOOR + 0.03))], 0.012, 10)
    f.box("panel", (PANEL - 0.06, 0, 1.975 - 0.27), (0.13, 0.20, 0.10), 0.02, 4)
    q = V((PANEL - 0.09, 0, 1.75))
    for y, mat, arm in ((0.055, "throttle", "throttlearm"), (0.0, "yellow", "steel"), (-0.055, "red", "steel")):
        f.tube(arm, [q + V((0, y, 0)), q + V((-0.085, y, 0.060))], 0.006, 8)
        f.lathe(mat, q + V((-0.080, y - 0.016, 0.064)), q + V((-0.080, y + 0.016, 0.064)), [(0.008, 0), (0.019, 0.2), (0.019, 0.8), (0.008, 1)], 20)
    f.torus("steel", (0.62, 0.05, FLOOR + 0.26), (0.0, 1, 0.0), 0.085, 0.010, 40, 10)
    f.tube("steel", [V((0.62, 0.05, FLOOR)), V((0.62, 0.05, FLOOR + 0.26))], 0.014, 10)


def cabin_inside():
    f.add("floor", [V((x, y, FLOOR)) for x, y in ((AFT, -0.585), (1.36, -0.585), (1.36, 0.585), (AFT, 0.585))], [[0, 1, 2, 3]])
    for x0, x1, w in ((-0.52, 1.12, 1.08), (-1.72, -1.14, 1.10)):
        f.box("matting", ((x0 + x1) / 2, 0, FLOOR + 0.004), (x1 - x0, w, 0.009), 0.004, 2)
        for x in (x0, x1):
            f.box("trim", (x, 0, FLOOR + 0.008), (0.032, w, 0.007), 0.003, 1)
            for y in np.linspace(-w / 2 + 0.05, w / 2 - 0.05, 9):
                with f.turned((x, y, FLOOR + 0.0115)):
                    f.screw("steel", 0, 0, 0, 0.005)
    footwell()
    trimmed_walls()
    headlining()
    for s in SIDES:
        front_seat(V((0.18, s * 0.32, FLOOR)), s)
    bench()
    aft_bulkhead()
    luggage()
    e = V((-0.40, 0.0, FLOOR + 0.012))
    f.lathe("red", e, e + UP * 0.27, [(0.036, 0), (0.040, 0.03), (0.040, 0.80), (0.034, 0.90), (0.018, 0.97), (0.014, 1)], 28)
    f.lathe("chrome", e + UP * 0.265, e + UP * 0.295, [(0.016, 0), (0.016, 0.6), (0.010, 1)], 16)
    f.tube("block", f.curve([e + V((0.0, 0, 0.29)), e + V((-0.03, 0, 0.305)), e + V((-0.075, 0, 0.295))], 5), 0.006, 8)
    f.tube("block", f.curve([e + V((0.0, 0, 0.30)), e + V((-0.03, 0, 0.325)), e + V((-0.080, 0, 0.330))], 5), 0.005, 8)
    f.box("white", e + V((-0.0395, 0, 0.13)), (0.003, 0.045, 0.085), 0.001, 1)
    for h in (0.06, 0.20):
        f.lathe("steel", e + UP * h, e + UP * (h + 0.014), [(0.0415, 0), (0.0425, 0.2), (0.0425, 0.8), (0.0415, 1)], 28)
    f.rod("trim", e + V((0.055, 0, -0.01)), e + V((0.055, 0, 0.235)), 0.012, 12)


def footwell():
    rows = [ring(x, inset=0.03) for x in (PANEL, BASE, 1.31, 1.38, 1.44, 1.50)]
    sheet("trim", rows, (1.35, 0, 1.75), closed=True, flip=True)
    cap("trim", rows[-1], (-1, 0, 0))
    with f.wall((1.485, 0, 1.55), (0, -1, 0), UP):
        for u in (-0.27, 0.0, 0.27):
            Cushion(0.25, 0.34, 0.020, lambda x, y, h, u=u: V((u + x, y, h)), corner=0.02, crease=0.003, seed=u * 9).cover("quilt", (u, 0, -0.1), 16, 14)
        for u, v in ((-0.12, 0.05), (0.13, 0.08), (0.16, -0.06)):
            f.lathe("steel", (u, v, 0.01), (u, v, 0.04), [(0.018, 0), (0.018, 0.5), (0.010, 0.6), (0.010, 1)], 14)
    for y, sagging, mat in ((-0.13, 0.05, "block"), (-0.16, 0.09, "red"), (0.12, 0.06, "block"), (0.16, 0.10, "steel")):
        f.cable(mat, [(PANEL + 0.03, y * 1.6, 1.76), (1.28, y * 1.3, 1.70 - sagging), (1.38, y, 1.60), (1.48, y, 1.60)], 0.0055, 7, 8)


def trimmed_walls():
    for s in SIDES:
        inner = lambda u, v, h, s=s: V((u, s * (WIDE - 0.037 - h), v))
        for x0, x1, seed in ((0.235, 1.10, 1.0), (-0.86, 0.13, 2.0)):
            mid, w = (x0 + x1) / 2, x1 - x0
            lower = Cushion(w, 0.50, 0.016, lambda x, y, h, m=mid: inner(m + x, 1.585 + y, h), pleats=0, corner=0.03, seed=seed + s, crease=0.0010).cover("vinyl", (mid, s * 3, 1.585), 40, 20)
            lower.piping()
            pocket = Cushion(w * 0.52, 0.20, 0.034, lambda x, y, h, m=mid: inner(m + x - 0.02, 1.475 + y, h + 0.014), corner=0.03, seed=seed + 5, crease=0.0030).cover("vinyl", (mid, s * 3, 1.475), 26, 16)
            pocket.piping(r=0.0035)
            f.tube("welt", [pocket.on(a, 0.86, 0.002) for a in np.linspace(-0.96, 0.96, 24)], 0.0055, 8)
            stitches([pocket.on(a, 0.70, 0.0004) for a in np.linspace(-0.93, 0.93, 60)])
            for k in np.linspace(x0 + 0.03, x1 - 0.03, 7):
                for z in (1.350, 1.820):
                    with f.wall(tuple(inner(k, z, 0.013)), (-s, 0, 0), UP):
                        f.lathe("steel", (0, 0, 0), (0, 0, 0.004), [(0.008, 0), (0.0075, 0.5), (0.004, 1)], 12)
        for x in (0.168, -0.90):
            f.box("trim", (x, s * (WIDE - 0.044), 1.94), (0.062, 0.024, 1.36), 0.009, 4)
            for z in np.linspace(1.36, 2.52, 9):
                with f.wall((x, s * (WIDE - 0.056), z), (-s, 0, 0), UP):
                    f.screw("steel", 0, 0, 0, 0.0055)
        for x, way in ((0.33, 1), (0.04, -1)):
            hub = inner(x, 1.80, 0.018)
            into = V((0, -s, 0))
            f.lathe("steel", hub, hub + into * 0.012, [(0.027, 0), (0.027, 0.5), (0.021, 1)], 24)
            f.lathe("steel", hub + into * 0.010, hub + into * 0.030, [(0.011, 0), (0.012, 1)], 16)
            grip = [hub + into * 0.026, hub + into * 0.032 + V((way * 0.045, 0, 0.002)), hub + into * 0.035 + V((way * 0.090, 0, -0.005))]
            f.tube("chrome", f.curve(grip, 5), 0.0065, 12)
            f.lathe("block", grip[-1] - V((way * 0.018, 0, 0)), grip[-1] + V((way * 0.030, 0, -0.003)), [(0.007, 0), (0.0105, 0.25), (0.011, 0.75), (0.006, 1)], 16)
        rest = Cushion(0.34, 0.075, 0.030, lambda x, y, h: V((-0.33 + x, s * (WIDE - 0.092) + y, 1.765 + h)), corner=0.035, seed=3).cover("vinyl", (-0.33, s * 0.53, 1.6), 26, 12)
        boxing("vinyl", rest, 0.030, (-0.33, s * 0.53, 1.765))
        a, b = V((0.98, s * 0.565, 2.17)), V((0.72, s * 0.545, 2.42))
        out = V((0, -s * 0.045, 0))
        f.tube("vinyl", f.curve([a + out * 0.2, a + out + (b - a) * 0.10, a.lerp(b, 0.5) + out * 1.25, b + out - (b - a) * 0.10, b + out * 0.2], 7), 0.0125, 14)
        for p in (a, b):
            f.lathe("chrome", p - out * 0.2, p + out * 0.30, [(0.021, 0), (0.021, 0.5), (0.014, 1)], 18)


def headlining():
    """cloth stretched over bows, a sewn seam at each"""
    bows = [HEAD, 0.36, 0.02, -0.32, -0.66, -1.00, -1.36, AFT]
    def arch(x, inset):
        half = ring(x, inset=inset)[12:22]
        half = [V((x, half[0].y, 2.555)), *half]
        return half + [V((p.x, -p.y, p.z)) for p in half[-2::-1]]
    rows = [arch(x, 0.042 - 0.012 * math.sin(math.pi * (k % 6) / 6)) for k, x in enumerate(np.interp(np.arange(6 * (len(bows) - 1) + 1) / 6, range(len(bows)), bows))]
    sheet("headlining", rows, (0, 0, 2), flip=True)
    for k in (0, -1):
        f.tube("trim", [row[k] for row in rows], 0.008, 8)
    for x in bows[1:-1]:
        f.tube("headlining", arch(x, 0.046), 0.0055, 8)
        for d in (-0.012, 0.012):
            path = [V((p.x + d, p.y, p.z)) for p in arch(x, 0.0445)]
            stitches([a.lerp(b, t) for a, b in zip(path, path[1:]) for t in np.linspace(0, 1, 6)[:-1]])
    c = V((0.19, 0, 2.668))
    f.lathe("chrome", c, c - UP * 0.018, [(0.062, 0), (0.060, 0.5), (0.047, 1)], 40)
    f.lathe("lamp", c - UP * 0.014, c - UP * 0.028, [(0.046, 0), (0.038, 0.6), (0.004, 1)], 32)
    for s in SIDES:
        f.rod("chrome", (0.62, s * 0.13, 2.632), (0.62, s * 0.51, 2.632), 0.0055, 12)
        for y in (0.14, 0.50):
            f.lathe("chrome", (0.62, s * y, 2.672), (0.62, s * y, 2.626), [(0.013, 0), (0.011, 0.4), (0.009, 1)], 14)
        lean = lambda x, y, h, s=s: V((0.535 + y * 0.97 - h * 0.2, s * 0.32 + x, 2.614 - y * -0.20 - h))
        visor = Cushion(0.33, 0.155, 0.009, lean, corner=0.025, crease=0.0007, seed=s).cover("vinyl", (0.53, s * 0.32, 2.75), 22, 12)
        Cushion(0.33, 0.155, 0.006, lambda x, y, h: lean(x, y, -h), corner=0.025, crease=0.0004).cover("vinyl", (0.53, s * 0.32, 2.55), 14, 8)
        visor.piping(r=0.0035)


def front_seat(at, s):
    """a sprung leather seat on a welded steel frame that slides on two rails"""
    base = 0.285
    with f.turned(tuple(at)):
        for y in (-0.165, 0.165):
            f.box("trim", (0.0, y, 0.021), (0.78, 0.034, 0.020), 0.004, 2)
            f.box("block", (0.0, y, 0.032), (0.76, 0.012, 0.003), 0.001, 1)
            for x in np.arange(-0.34, 0.36, 0.05):
                f.lathe("block", (x, y - 0.0175 * (1 if y > 0 else -1), 0.021), (x, y - 0.0182 * (1 if y > 0 else -1), 0.021), [(0.006, 0), (0.006, 1)], 10)
            hoop_ = [V((-0.185, y, 0.045)), V((-0.170, y, base - 0.03)), V((-0.140, y, base - 0.006)), V((0.150, y, base - 0.006)), V((0.180, y, base - 0.03)), V((0.205, y, 0.045))]
            f.tube("trim", f.curve(hoop_, 6), 0.0125, 14)
            f.tube("trim", [V((-0.175, y, 0.10)), V((0.185, y, base - 0.05))], 0.0085, 10)
            for x in (-0.185, 0.205):
                f.box("steel", (x, y, 0.040), (0.060, 0.044, 0.026), 0.006, 2)
                f.lathe("steel", (x, y - 0.026, 0.040), (x, y + 0.026, 0.040), [(0.008, 0), (0.008, 1)], 8)
        for x, z in ((-0.180, 0.12), (0.190, 0.12), (0.02, base - 0.006)):
            f.rod("trim", (x, -0.165, z), (x, 0.165, z), 0.0095, 12)
        f.tube("steel", f.curve([V((0.02, s * -0.19, 0.055)), V((0.18, s * -0.20, 0.055)), V((0.245, s * -0.20, 0.085))], 6), 0.0055, 10)
        f.lathe("block", (0.235, s * -0.20, 0.080), (0.275, s * -0.20, 0.100), [(0.007, 0), (0.012, 0.3), (0.012, 0.8), (0.006, 1)], 14)
        f.box("trim", (-0.005, 0, base + 0.004), (0.40, 0.42, 0.018), 0.008, 2)

        roll = lambda x, y, h: V((y + 0.01, x, base + 0.085 + h - 0.040 * max(0, (y - 0.12) / 0.11) ** 2 + 0.030 * (abs(x) / 0.23) ** 3 + 0.05 * y))
        squab = Cushion(0.46, 0.46, 0.055, roll, pleats=6, panel=(0.66, 0.74), sag=0.016, seed=2.1 * s, corner=0.065).cover("vinyl", (0, 0, base - 0.2), 72, 40)
        squab.piping()
        squab.thread()
        boxing("vinyl", squab, 0.075, (0, 0, base + 0.05))

        lean, foot_ = math.radians(11), V((-0.195, 0, base + 0.10))
        def back(x, y, h, face=1):
            up = y + 0.275
            swell = 0.018 * math.exp(-((up - 0.14) / 0.10) ** 2) if face > 0 else 0
            forward = face * (h + 0.026) + swell + 0.075 * (abs(x) / 0.235) ** 2.6 * (1 - 0.45 * max(0, up / 0.55))
            return foot_ + V((forward * math.cos(lean) - up * math.sin(lean), x, up * math.cos(lean) + forward * math.sin(lean)))
        rest = Cushion(0.47, 0.55, 0.046, back, pleats=6, panel=(0.62, 0.74), sag=0.008, taper=0.13, seed=5.3 * s, corner=0.105).cover("vinyl", tuple(foot_ + V((-0.4, 0, 0.27))), 72, 44)
        rest.piping()
        rest.thread()
        rear = Cushion(0.47, 0.55, 0.020, lambda x, y, h: back(x, y, h, -1), taper=0.13, seed=1.0, corner=0.105).cover("vinyl", tuple(foot_ + V((0.4, 0, 0.27))), 30, 24)
        rear.piping()
        sheet("vinyl", [rest.rim(), rear.rim()], tuple(foot_ + V((-0.05, 0, 0.27))), closed=True)
        pouch = Cushion(0.30, 0.22, 0.030, lambda x, y, h: back(x, y - 0.10, h + 0.018, -1), corner=0.03, seed=8, crease=0.003).cover("vinyl", tuple(foot_ + V((0.4, 0, 0.17))), 22, 14)
        pouch.piping(r=0.0035)
        for y in (-0.215, 0.215):
            f.tube("trim", f.curve([V((-0.12, y, base + 0.0)), V((-0.185, y, base + 0.03)), V((-0.225, y, base + 0.14)), V((-0.262, y * 0.98, base + 0.30))], 6), 0.0105, 12)
            f.lathe("steel", (-0.185, y - 0.018, base + 0.045), (-0.185, y + 0.018, base + 0.045), [(0.015, 0), (0.016, 0.3), (0.016, 0.7), (0.015, 1)], 16)
        harness(squab, rest, s, base)


def harness(squab, rest, s, base):
    """a lap belt left lying across the cushion and a shoulder strap hung down the back"""
    for q in SIDES:
        laid = squab.strap("webbing", [(q * x, y) for x, y in ((0.206, -0.101), (0.182, -0.100), (0.125, -0.066), (0.075, -0.018), (0.030, 0.008))])
        start = V((-0.115, q * 0.247, base - 0.015))
        ribbon("webbing", f.curve([start, V((-0.108, q * 0.250, base + 0.05)), V((-0.104, q * 0.249, base + 0.100)), V((-0.101, q * 0.238, laid[0].z - 0.004)), laid[0], laid[1]], 5), AHEAD, 0.046)
        f.box("steel", start + V((0, q * 0.004, -0.012)), (0.050, 0.005, 0.040), 0.002, 1)
    c = squab.place(0.0, 0.008, squab.height(0.0, 0.0) + 0.012)
    with f.turned(tuple(c), "Z", 6):
        f.box("steel", (0, 0.0, 0.004), (0.056, 0.074, 0.013), 0.004, 4)
        f.box("chrome", (0, -0.006, 0.0125), (0.050, 0.050, 0.005), 0.002, 2)
        f.box("block", (0, 0.029, 0.0115), (0.040, 0.006, 0.004), 0.001, 1)
        f.box("steel", (0, 0.050, 0.001), (0.052, 0.030, 0.005), 0.002, 1)
    side = -s * 0.085
    laid = rest.strap("webbing", [(side + 0.018 * t, y) for t, y in zip(np.linspace(0, 1, 7), np.linspace(0.245, -0.14, 7))], 0.044)
    over = rest.place(side, 0.275, 0.0)
    ribbon("webbing", f.curve([over + V((-0.100, 0, -0.12)), over + V((-0.090, 0, -0.03)), over + V((-0.045, 0, 0.012)), over + V((0.004, 0, 0.010)), laid[0], laid[1]], 5), OUT, 0.044)
    b = laid[int(len(laid) * 0.62)] + V((0.004, 0, 0))
    with f.turned(tuple(b), "Y", 78):
        f.box("steel", (0, 0, 0.004), (0.040, 0.058, 0.006), 0.002, 2)
        f.box("block", (0, 0, 0.007), (0.022, 0.040, 0.003), 0.001, 1)


def bench():
    at = V((-0.84, 0, FLOOR))
    f.box("trim", at + V((-0.01, 0, 0.15)), (0.40, 1.06, 0.27), 0.012, 4)
    for y in (-0.39, 0, 0.39):
        with f.wall(tuple(at + V((0.191, y, 0.15))), (0, 1, 0), UP):
            f.prism("trim", rounded([(-0.15, -0.09, 0.03), (0.15, -0.09, 0.03), (0.15, 0.09, 0.03), (-0.15, 0.09, 0.03)], 5), 0.0, 0.005, 0.002, 1)
            for u in (-0.135, 0.135):
                for v in (-0.075, 0.075):
                    f.screw("steel", u, v, 0.005, 0.005)
    for s in SIDES:
        y = s * 0.268
        seat = Cushion(0.53, 0.45, 0.055, lambda x, d, h: at + V((d + 0.01, y + x, 0.355 + h - 0.035 * max(0, (d - 0.11) / 0.11) ** 2 + 0.04 * d)), pleats=7, panel=(0.72, 0.72), sag=0.012, seed=11 * s, corner=0.045).cover("vinyl", tuple(at + V((0, y, 0))), 66, 34)
        seat.piping()
        seat.thread()
        boxing("vinyl", seat, 0.070, tuple(at + V((0, y, 0.33))))
        lean = math.radians(12)
        def back(x, d, h, face=1):
            up, forward = d + 0.27, face * (h + 0.030)
            return at + V((-0.20 + forward * math.cos(lean) - up * math.sin(lean), y + x, 0.36 + up * math.cos(lean) + forward * math.sin(lean)))
        rest = Cushion(0.53, 0.54, 0.045, back, pleats=7, panel=(0.72, 0.76), sag=0.008, seed=7 * s, corner=0.055).cover("vinyl", tuple(at + V((-0.6, y, 0.6))), 66, 38)
        rest.piping()
        rest.thread()
        rear = Cushion(0.53, 0.54, 0.012, lambda x, d, h: back(x, d, h, -1), corner=0.055).cover("vinyl", tuple(at + V((0.4, y, 0.6))), 20, 16)
        rear.piping()
        sheet("vinyl", [rest.rim(), rear.rim()], tuple(at + V((-0.25, y, 0.62))), closed=True)
        for q in SIDES:
            seat.strap("webbing", [(q * x, d) for x, d in ((0.200, -0.200), (0.185, -0.120), (0.150, -0.030), (0.090, 0.030), (0.028, 0.045))])
        with f.turned(tuple(seat.place(0, 0.045, seat.height(0, 0.2) + 0.012)), "Z", 4):
            f.box("steel", (0, 0, 0.004), (0.056, 0.074, 0.013), 0.004, 4)
            f.box("chrome", (0, -0.006, 0.0125), (0.050, 0.050, 0.005), 0.002, 2)


def aft_bulkhead():
    x = AFT + 0.012
    f.add("trim", [V((x, y, z)) for y, z in ((0.60, FLOOR), (-0.60, FLOOR), (-0.60, 2.70), (0.60, 2.70))], [[3, 2, 1, 0]])
    with f.wall((x, 0, 1.95), (0, 1, 0), UP):
        door = rounded([(-0.36, -0.52, 0.07), (0.36, -0.52, 0.07), (0.36, 0.40, 0.07), (-0.36, 0.40, 0.07)], 6)
        f.prism("trim", door, 0.0, 0.010, 0.003, 1)
        f.tube("rubber", [V((p[0] * 1.012, p[1] * 1.012, 0.004)) for p in door], 0.004, 8, closed=True)
        for v in (-0.36, 0.24):
            f.rod("steel", (-0.375, v - 0.04, 0.010), (-0.375, v + 0.04, 0.010), 0.007, 12)
        f.lathe("steel", (0.29, -0.06, 0.010), (0.29, -0.06, 0.020), [(0.024, 0), (0.020, 1)], 20)
        f.tube("chrome", [V((0.29, -0.06, 0.026)), V((0.225, -0.06, 0.030))], 0.006, 10)
        for u in np.linspace(-0.55, 0.55, 12):
            for v in (-0.66, 0.68):
                f.lathe("steel", (u, v, 0), (u, v, 0.003), [(0.005, 0), (0.002, 1)], 8)


def luggage():
    c = V((-1.42, 0.24, FLOOR + 0.165))
    radius = lambda t: 0.150 * (1 - abs(t) ** 9) ** 0.5
    rows = []
    for t in [math.copysign(1 - (1 - abs(q)) ** 1.8, q) for q in np.linspace(-0.999, 0.999, 40)]:
        rows.append([c + V((r * 1.05 * math.sin(a), 0.255 * t, r * math.cos(a) * (0.86 if math.cos(a) > 0 else 0.98))) for a in np.linspace(0, math.tau, 48, endpoint=False) for r in [radius(t) + 0.012 * noise.noise(V((3 * math.sin(a), 9 * t, 3 * math.cos(a)))) + 0.006 * noise.noise(V((9 * math.sin(a), 24 * t, 9 * math.cos(a))))]])
    sheet("canvas", rows, tuple(c), closed=True)
    for d in (-0.12, 0.12):
        ribbon("webbing", [c + V((0.166 * math.sin(a), d, 0.166 * math.cos(a) * (0.86 if math.cos(a) > 0 else 0.98))) for a in np.linspace(-2.4, 2.4, 40)], OUT, 0.032)
        f.tube("webbing", f.curve([c + V((0.09, d, 0.118)), c + V((0.05, d * 0.7, 0.185)), c + V((0.03, 0, 0.205)), c + V((0.05, -d * 0.02, 0.200))], 6), 0.0065, 8)
    f.tube("steel", [c + V((0.0, y, 0.142)) for y in np.linspace(-0.2, 0.2, 12)], 0.0035, 6)
    k = V((-1.42, -0.27, FLOOR))
    for z in (0.055, 0.150, 0.245):
        for x in (-0.205, 0.205):
            f.box("wood", k + V((x, 0, z)), (0.014, 0.46, 0.082), 0.003, 2)
        for y in (-0.223, 0.223):
            f.box("wood", k + V((0, y, z)), (0.396, 0.014, 0.082), 0.003, 2)
    for x in (-0.19, 0.19):
        for y in (-0.208, 0.208):
            f.box("wood", k + V((x, y, 0.150)), (0.030, 0.030, 0.285), 0.003, 2)
    f.box("wood", k + V((0, 0, 0.022)), (0.40, 0.44, 0.012), 0.002, 1)
    f.tube("rope", [k + V((0.120 * math.cos(a), 0.135 * math.sin(a), 0.045 + 0.026 * a / math.tau)) for a in np.linspace(0, math.tau * 7.3, 190)], 0.0125, 9)


VIEWS = {
    "whole": ((9.5, 8.0, 3.6), (-0.6, 0.3, 1.7), 36), "quarter": ((-10.0, 7.5, 4.4), (-1.0, 0.4, 1.8), 36), "side": ((-0.8, 15, 2.0), (-0.8, 0, 1.75), 44), "nose": ((5.4, 2.9, 2.5), (1.6, 0.2, 1.7), 42), "front": ((13, 0.01, 1.9), (0, 0, 1.75), 40),
    "door": ((1.4, 4.2, 2.3), (0.1, 0.5, 1.9), 40), "tail": ((-8.2, 3.6, 3.6), (-5.2, 0, 2.6), 40), "top": ((-1.0, 3.0, 17), (-1.0, 0, 1), 34), "bowline": ((2.9, 3.4, 1.7), (2.2, 1.40, 0.62), 40), "cleat": ((3.75, 1.95, 0.95), (3.3, 1.45, 0.50), 60), "lashing": ((1.7, 2.4, 1.0), (1.02, 1.38, 0.68), 60), "floats": ((1.8, 5.2, 1.3), (0.2, 1.0, 0.4), 34), "below": ((3.5, 5, -1.6), (0, 0, 1.0), 32),
    "pilot": ((0.20, 0.32, 2.39), (1.25, 0.24, 2.10), 17), "panel": ((0.52, 0.20, 2.20), (1.17, 0.08, 1.92), 22), "cabin": ((0.9, -0.1, 2.40), (-1.0, 0.05, 1.75), 17), "seats": ((0.62, -0.02, 2.42), (-0.10, 0.0, 1.62), 18), "down": ((0.20, 0.32, 2.39), (0.30, 0.05, 1.5), 16), "port": ((0.20, 0.32, 2.39), (0.3, 1.5, 2.1), 17),
}
PARTS = (floats, undercarriage, cabin, nose_and_tail, cowl, engine, propeller, wings, tail, instruments, controls, cabin_inside)


def picture_it(chosen):
    assemble("seaplane", PARTS, COLOURS, {})
    use_gpu(32)
    scene = bpy.context.scene
    glass = bpy.data.materials["glass"].node_tree.nodes["Principled BSDF"]
    glass.inputs["Alpha"].default_value = 0.12
    scene.view_settings.view_transform = "AgX"
    scene.world = bpy.data.worlds.new("sky")
    scene.world.use_nodes = True
    scene.world.node_tree.nodes["Background"].inputs[0].default_value = (0.55, 0.70, 0.88, 1)
    scene.world.node_tree.nodes["Background"].inputs[1].default_value = 0.8
    sun = bpy.data.objects.new("sun", bpy.data.lights.new("sun", "SUN"))
    sun.data.energy, sun.data.angle, sun.rotation_euler = 4.5, 0.01, (-0.75, 0.45, 0.25)
    scene.collection.objects.link(sun)
    if "below" not in chosen:
        bpy.ops.mesh.primitive_plane_add(size=300)
        bpy.context.object.data.materials.append(material("sea", (0.02, 0.05, 0.06), 0.15))
    for name in chosen:
        eye, to, lens = VIEWS[name]
        look(f"sp-{name}", eye, to, lens, (1100, 760), 1.4 if name in ("pilot", "panel", "cabin", "port", "seats", "down") else 0.4)


if __name__ == "__main__":
    mode = sys.argv[sys.argv.index("--") + 1]
    if mode == "look":
        picture_it(sys.argv[sys.argv.index("--") + 2:] or list(VIEWS))
    else:
        room.walls = {}
        bake("seaplane", PARTS, mode, {}, [], COLOURS, {}, clear=("glass",))
