"""Builds the Tübingen punt, bakes its light and writes /tmp/lv1/stocherkahn-raw.glb.
Run: blender -b --factory-startup --python stocherkahn.py -- [look|settle|draft|final] [view…]"""
import random
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from mathutils import Euler, Matrix, Quaternion
from longship import board, skin_of, taper
from motoryacht_kit import *
from room_bake import assemble, bake, look
from stocherkahn_lines import BACKREST, FOREDECK, PLANK, PLATFORM, POLE, RAIL, RIB, SEATS, STEM, STEP, STERN, backrest, bottom, breadth, clamp, keel, lerp, rail_out, rail_top, sheer, sole, wide

SHEET = 32
SIDES = (-1, 1)
SEAM = 0.12
RIBS = [SEATS[0] - 0.35 + 0.70 * i for i in range(10)]
LARCH, SPRUCE, IRON = ((0.20, 0.085, 0.036), 0.5), ((0.27, 0.12, 0.052), 0.55), ((0.10, 0.095, 0.09), 0.5, 0.8)
CRATE, BASKET, SCOOP = 27, 28, 29
LOOSE_LOOKS = {"seat": SPRUCE, "back": SPRUCE, "crate": ((0.42, 0.018, 0.012), 0.45), "bottle": ((0.06, 0.020, 0.005), 0.1), "crown": ((0.60, 0.42, 0.10), 0.35, 0.8), "paper": ((0.75, 0.70, 0.55), 0.6), "label": ((0.75, 0.70, 0.55), 0.6), "wicker": ((0.36, 0.23, 0.10), 0.9), "pretzel": ((0.20, 0.062, 0.016), 0.35), "crumb": ((0.72, 0.52, 0.28), 0.85), "salt": ((0.85, 0.85, 0.83), 0.6), "napkin": ((0.62, 0.60, 0.56), 0.95), "scoop": LARCH}
COLOURS = {
    "side": LARCH, "strake": LARCH, "bottom": LARCH, "block": LARCH, "rib": LARCH, "rail": LARCH, "slat": LARCH, "deck": LARCH, "riser": LARCH, "caulk": ((0.02, 0.018, 0.015), 0.9),
    "iron": IRON, "paint": ((0.78, 0.77, 0.72), 0.5), "plate": ((0.80, 0.80, 0.78), 0.35), "digit": ((0.015, 0.015, 0.015), 0.4), "pole": ((0.42, 0.27, 0.13), 0.55), "poleshoe": IRON,
    **{f"loose{n}{look}": colour for n in range(30) for look, colour in LOOSE_LOOKS.items()},
}


def shell(x, side, z, inset=0.0):
    return V((x, side * (breadth(x, z) - inset), z))


def bent(mat, xs, section, middle):
    """a board that follows the hull: `section(x)` is its ring of corners"""
    rows = [section(x) for x in xs]
    skin_of(mat, rows, middle, closed=True)
    n = len(rows[0])
    for row, way in ((rows[0], -1), (rows[-1], 1)):
        middle_ = sum(row, V((0, 0, 0))) / n
        facing = sum(((row[k] - middle_).cross(row[(k + 1) % n] - middle_) for k in range(n)), V((0, 0, 0))).x * way > 0
        order = list(range(n)) if facing else list(range(n))[::-1]
        f.add(mat, row, [order], [[((row[k].y) / SHEET + 0.5, row[k].z / SHEET + 0.5) for k in order]])


def lengthwise(a, b, step=0.16):
    return np.linspace(a, b, max(int((b - a) / step), 2) + 1)


def hull():
    for s in SIDES:
        for a, b in ((STERN + 0.005, SEAM - 0.0015), (SEAM + 0.0015, STEM - 0.005)):
            section = lambda x: [shell(x, s, keel(x) + 0.004), shell(x, s, sheer(x) - 0.004), shell(x, s, sheer(x), 0.004), shell(x, s, sheer(x), PLANK - 0.004), shell(x, s, sheer(x) - 0.004, PLANK), shell(x, s, keel(x) + 0.004, PLANK)]
            bent("side", lengthwise(a, b), section, lambda c: V((c.x, s * (breadth(c.x, (keel(c.x) + sheer(c.x)) / 2) - PLANK / 2), (keel(c.x) + sheer(c.x)) / 2)))
        rub = lambda x: [shell(x, s, sheer(x) + z, -out) for out, z in ((-0.002, -0.062), (0.018, -0.062), (0.026, -0.052), (0.026, -0.018), (0.018, -0.008), (-0.002, -0.008))]
        bent("strake", lengthwise(STERN + 0.01, STEM - 0.01), rub, lambda c: shell(c.x, s, sheer(c.x) - 0.035, -0.012))
        strap = [shell(x, s, z, inset) for x in (SEAM - 0.17, SEAM + 0.17) for z, inset in ((keel(x) + 0.10, PLANK - 0.001), (sheer(x) - 0.05, PLANK - 0.001), (sheer(x) - 0.05, PLANK + 0.018), (keel(x) + 0.10, PLANK + 0.018))]
        skin_of("rail", [strap[:4], strap[4:]], sum(strap, V((0, 0, 0))) / 8, closed=True)
        for x in (SEAM - 0.13, SEAM - 0.05, SEAM + 0.05, SEAM + 0.13):
            for t in (0.16, 0.38, 0.6, 0.82):
                z = lerp(keel(x), sheer(x), t)
                out = V((0, s, -0.45)).normalized()
                f.lathe("iron", shell(x, s, z) - out * 0.001, shell(x, s, z) + out * 0.0016, [(0.006, 0), (0.0056, 0.6), (0.003, 1)], 10)
    for k in range(5):
        a, b = -1 + 0.4 * k, -0.6 + 0.4 * k
        half = lambda x: bottom(x) + 0.007
        section = lambda x: [V((x, half(x) * a + 0.001, keel(x))), V((x, half(x) * b - 0.001, keel(x))), V((x, half(x) * b - 0.001, keel(x) + 0.028)), V((x, half(x) * a + 0.001, keel(x) + 0.028))]
        bent("bottom", lengthwise(STERN + 0.005, STEM - 0.005), section, lambda c: V((c.x, half(c.x) * (a + b) / 2, keel(c.x) + 0.014)))
        if k:
            f.tube("caulk", [V((x, half(x) * a, keel(x) + 0.004)) for x in lengthwise(STERN + 0.03, STEM - 0.03)], 0.0035, 5)
    for x, way in ((STERN, 1), (STEM, -1)):
        block = []
        for d in (-0.018, 0.055):
            at, inner = x + way * d, clamp(x + way * d, STERN, STEM)
            low, high = keel(inner) - 0.006, sheer(inner) + 0.016
            block.append([V((at, -bottom(inner) - 0.012, low)), V((at, bottom(inner) + 0.012, low)), V((at, wide(inner) + 0.030, high)), V((at, -wide(inner) - 0.030, high))])
        centre = sum(block[0] + block[1], V((0, 0, 0))) / 8
        skin_of("block", block, centre, closed=True)
        for ring in block:
            facing = (ring[1] - ring[0]).cross(ring[2] - ring[0]).dot(ring[0] - centre) > 0
            order = (0, 1, 2, 3) if facing else (3, 2, 1, 0)
            f.add("block", ring, [list(order)], [[(ring[k].y / SHEET + 0.5, ring[k].z / SHEET + 0.5) for k in order]])


def ribs():
    for x in RIBS:
        z = keel(x) + 0.028
        half = breadth(x, z) - PLANK - 0.002
        board("rib", (x, -half, z + 0.0225), (x, half, z + 0.0225), 0.052, 0.045, edge_=0.005)
        for s in SIDES:
            rows = []
            for t in np.linspace(0, 1, 12):
                high = lerp(z + 0.02, sheer(x) - 0.018, t)
                deep = PLANK + RIB + 0.10 * max(1 - t / 0.42, 0) ** 2.2 - 0.010 * t
                rows.append([shell(x - 0.022, s, high, PLANK - 0.002), shell(x + 0.022, s, high, PLANK - 0.002), shell(x + 0.022, s, high, deep - 0.005), shell(x + 0.016, s, high, deep), shell(x - 0.016, s, high, deep), shell(x - 0.022, s, high, deep - 0.005)])
            middle = [sum(row, V((0, 0, 0))) / 6 for row in rows]
            skin_of("rib", rows, lambda c: min(middle, key=lambda q: (q - c).length), closed=True)
            f.add("rib", rows[-1], [list(range(6)) if s < 0 else list(range(6))[::-1]], [[(p.x / SHEET + 0.5, p.y / SHEET + 0.5) for p in (rows[-1] if s < 0 else rows[-1][::-1])]])


def seat_rails():
    for s in SIDES:
        section = lambda x: [V((x, s * (rail_out(x) - d), rail_top(x) + z)) for d, z in ((0, -0.060), (0, 0), (RAIL, 0), (RAIL, -0.060))]
        bent("rail", lengthwise(PLATFORM + 0.01, STEP - 0.01), section, lambda c: V((c.x, s * (rail_out(c.x) - RAIL / 2), rail_top(c.x) - 0.03)))


def floor():
    for k in range(5):
        y = 0.158 * (k - 2)
        room = lambda x: bottom(x) > abs(y) + 0.10
        xs = [x for x in lengthwise(PLATFORM + 0.02, STEP - 0.02, 0.1) if room(x)]
        section = lambda x: [V((x, y + a, sole(x) + b)) for a, b in ((-0.066, -0.019), (0.066, -0.019), (0.066, -0.003), (0.063, 0), (-0.063, 0), (-0.066, -0.003))]
        bent("slat", xs, section, lambda c: V((c.x, y, sole(c.x) - 0.009)))


def decked(a, b, top, inset, count):
    for k in range(count):
        low, high = -1 + 2 * k / count, -1 + 2 * (k + 1) / count
        half = lambda x: breadth(x, top(x)) - inset
        section = lambda x: [V((x, half(x) * u + d, top(x) + z)) for u, d, z in ((low, 0.0015, -0.026), (high, -0.0015, -0.026), (high, -0.0015, -0.003), (high, -0.004, 0), (low, 0.004, 0), (low, 0.0015, -0.003))]
        bent("deck", lengthwise(a, b, 0.12), section, lambda c: V((c.x, half(c.x) * (low + high) / 2, top(c.x) - 0.013)))


def riser(x, low, high):
    rows = 3
    for k in range(rows):
        a, b = lerp(low, high, k / rows) + 0.001, lerp(low, high, (k + 1) / rows) - 0.001
        half = breadth(x, a) - PLANK - 0.003
        board("riser", (x, -half, (a + b) / 2), (x, half, (a + b) / 2), b - a, 0.022, up=(1, 0, 0), edge_=0.003)


def platforms():
    level = lambda x: sheer(x) - 0.020
    decked(STERN + 0.056, PLATFORM + 0.03, level, PLANK + 0.002, 6)
    decked(FOREDECK - 0.03, STEM - 0.056, level, PLANK + 0.002, 4)
    decked(STEP - 0.02, FOREDECK, lambda x: keel(x) + 0.17, PLANK + 0.002, 4)
    riser(PLATFORM + 0.01, keel(PLATFORM) + 0.03, level(PLATFORM) - 0.027)
    riser(FOREDECK - 0.01, keel(FOREDECK) + 0.171, level(FOREDECK) - 0.027)
    riser(STEP - 0.005, keel(STEP) + 0.03, keel(STEP) + 0.143)
    for x in (STERN + 0.45, STERN + 0.95):
        for y in np.linspace(-0.8, 0.8, 6):
            p = V((x, y * (wide(x) - 0.05), level(x)))
            f.lathe("iron", p - V((0, 0, 0.002)), p + V((0, 0, 0.0014)), [(0.0055, 0), (0.005, 0.7), (0.002, 1)], 8)


def seats():
    for n, x in enumerate(SEATS):
        half = min(rail_out(x - 0.12), rail_out(x + 0.12)) - 0.001
        z = max(rail_top(x - 0.12), rail_top(x + 0.12)) + 0.0135
        board(f"loose{n}seat", (x, -half, z), (x, half, z), 0.235, 0.026, edge_=0.005)


def holed(mat, foot, up, over, long_, wide_, thick):
    """a plank with rounded shoulders and a finger hole through its head"""
    normal = up.cross(over)
    u0, v0 = R.random() * 16 - 8, R.random() * 6
    middle, reach, corner = long_ - 0.10, 0.10, 0.035
    shoulder = math.atan2(wide_ / 2, -reach)
    corners = (shoulder, math.tau - shoulder)
    turns = np.array(sorted([*(a for a in np.linspace(0, math.tau, 40, endpoint=False) if min(abs(a - c) for c in corners) > 0.09), *corners]))

    def rim(a):
        c, s = math.cos(a), math.sin(a)
        t = min(reach / max(abs(c), 1e-6), (wide_ / 2) / max(abs(s), 1e-6))
        u, v = c * t, s * t
        cu, cv = reach - corner, wide_ / 2 - corner
        if u > cu and abs(v) > cv:
            du, dv = u - cu, abs(v) - cv
            k = corner / max(math.hypot(du, dv), 1e-6)
            u, v = cu + du * min(k, 1), math.copysign(cv + dv * min(k, 1), v)
        return middle + u, v

    outer, hole = [rim(a) for a in turns], [(middle + 0.024 * math.cos(a), 0.024 * math.sin(a)) for a in turns]
    n = len(turns)
    spot = lambda p, h: foot + up * p[0] + over * p[1] + normal * h
    uv = lambda p, d=0.0: ((u0 + p[0]) / SHEET + 0.5, (v0 + p[1] + d) / SHEET + 0.5)
    neck = middle - reach
    body = [(0, -wide_ / 2), (neck, -wide_ / 2), (neck, wide_ / 2), (0, wide_ / 2)]

    def face(points, heights, reverse=False, shift=0.0):
        order = list(range(len(points)))[::-1 if reverse else 1]
        f.add(mat, [spot(p, h) for p, h in zip(points, heights)], [order], [[uv(points[k], shift + heights[k]) for k in order]])

    for h, back in ((thick / 2, False), (-thick / 2, True)):
        face(body, [h] * 4, back)
        for k in range(n):
            j = (k + 1) % n
            face([hole[k], outer[k], outer[j], hole[j]], [h] * 4, back)
    for k in range(n):
        j = (k + 1) % n
        if not (abs(outer[k][0] - neck) < 1e-4 and abs(outer[j][0] - neck) < 1e-4):
            face([outer[k], outer[j], outer[j], outer[k]], [-thick / 2, -thick / 2, thick / 2, thick / 2], False, 0.5)
        face([hole[j], hole[k], hole[k], hole[j]], [-thick / 2, -thick / 2, thick / 2, thick / 2], False, 0.8)
    for a, b in ((body[0], body[1]), (body[2], body[3]), (body[3], body[0])):
        face([a, b, b, a], [-thick / 2, -thick / 2, thick / 2, thick / 2], False, 0.5)


def backrests():
    for i, x in enumerate(SEATS):
        for j, s in enumerate(SIDES):
            foot, up, _ = backrest(x, s)
            along_ = V((1, s * (wide(x + 0.05) - wide(x - 0.05)) / 0.1, 0)).normalized()
            up = V(up)
            over = (along_ - up * along_.dot(up)).normalized()
            holed(f"loose{9 + 2 * i + j}back", V(foot), up, over, BACKREST["long"], BACKREST["wide"], BACKREST["thick"])


def written(mat, text, high, x, side, up_at, face, proud=0.0012):
    """paint that lies along the side of the hull, reading from left to right from outboard"""
    curve = bpy.data.curves.new("name", "FONT")
    curve.body, curve.size, curve.align_x, curve.align_y, curve.resolution_u, curve.space_character = text, high, "CENTER", "CENTER", 4, 1.08
    curve.font = bpy.data.fonts.load(f"/System/Library/Fonts/Supplemental/{face}", check_existing=True)
    ob = bpy.data.objects.new("name", curve)
    bpy.context.scene.collection.objects.link(ob)
    mesh = bpy.data.meshes.new_from_object(ob.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    place = lambda c: (x - side * c.x, lerp(keel(x - side * c.x), sheer(x - side * c.x), up_at) + c.y * 0.92)
    f.add(mat, [shell(px, side, z, -proud) for px, z in (place(v.co) for v in mesh.vertices)], [list(p.vertices) for p in mesh.polygons])
    bpy.data.objects.remove(ob)


def names():
    for s in SIDES:
        written("paint", "Hölderlin", 0.165, 3.05, s, 0.50, "Georgia Bold Italic.ttf", 0.0026)
        x, half = -3.62, 0.085
        rim = [(a, b) for a in np.linspace(-half, half, 5) for b in (-0.05, 0.05)]
        lift = lambda a, b, out: shell(x + a, s, lerp(keel(x), sheer(x), 0.50) + b, -out)
        rows = [[lift(a, b, o) for b, o in ((-0.05, 0), (-0.05, 0.003), (0.05, 0.003), (0.05, 0))] for a in np.linspace(-half, half, 5)]
        skin_of("plate", rows, lambda c: V((c.x, c.y - s * 0.2, c.z)))
        written("digit", "29", 0.095, x, s, 0.50, "DIN Alternate Bold.ttf", 0.0042)


def links(path, r=0.0045, long_=0.036):
    marks = f.curve(path, 40)
    walked, last, k = 0.0, marks[0], 0
    for a, b in zip(marks, marks[1:]):
        walked += (b - a).length
        if walked < long_ * 0.74:
            continue
        walked, way = 0.0, (b - a).normalized()
        flat_ = V((0, 0, 1)) if abs(way.z) < 0.8 else V((1, 0, 0))
        side = way.cross(flat_).normalized()
        over = side if k % 2 else way.cross(side).normalized()
        ring = [b + way * math.cos(t) * long_ / 2 + over * math.sin(t) * long_ * 0.30 for t in np.linspace(0, math.tau, 12, endpoint=False)]
        f.tube("iron", ring, r, 6, closed=True)
        k += 1


def moorings():
    for x, way in ((STERN - 0.018, -1), (STEM + 0.018, 1)):
        at = clamp(x, STERN, STEM)
        eye = V((x, 0, sheer(at) - 0.07))
        f.lathe("iron", eye, eye + V((way * 0.010, 0, 0)), [(0.030, 0), (0.028, 0.7), (0.020, 1)], 16)
        f.torus("iron", eye + V((way * 0.016, 0, 0.0)), (0, 1, 0), 0.016, 0.005, 16, 6)
        f.torus("iron", eye + V((way * 0.020, 0, -0.038)), (1, 0, 0), 0.030, 0.0055, 22, 6)
    top = lambda x: sheer(x) - 0.012
    aft = STERN
    links([(aft - 0.040, 0.02, sheer(aft) - 0.125), (aft - 0.055, 0.05, sheer(aft) - 0.04), (aft - 0.03, 0.08, sheer(aft) + 0.026), (aft + 0.05, 0.10, sheer(aft) + 0.024), (aft + 0.10, 0.11, top(aft + 0.1)), (aft + 0.22, 0.14, top(aft + 0.22)), (aft + 0.30, 0.09, top(aft + 0.3)), (aft + 0.24, 0.02, top(aft + 0.24)), (aft + 0.13, -0.03, top(aft + 0.13)), (aft + 0.17, -0.12, top(aft + 0.17)), (aft + 0.31, -0.13, top(aft + 0.31))])


def crate():
    x, y, z = -3.04, 0.17, sole(-3.04)
    c, long_, across_, high = V((x, y, z)), 0.40, 0.30, 0.265
    mat, wall = f"loose{CRATE}crate", 0.012
    f.box(mat, c + V((0, 0, 0.010)), (long_, across_, 0.016), 0.004)
    for level, tall in ((0.050, 0.075), (high - 0.030, 0.055), (0.155, 0.022)):
        for s in SIDES:
            f.box(mat, c + V((0, s * (across_ / 2 - wall / 2), level)), (long_, wall, tall), 0.003)
            f.box(mat, c + V((s * (long_ / 2 - wall / 2), 0, level)), (wall, across_ - 2 * wall + 0.002, tall - 0.001), 0.003)
    for s in SIDES:
        for u in np.linspace(-1, 1, 5):
            f.box(mat, c + V((u * (long_ / 2 - 0.014), s * (across_ / 2 - wall / 2), high / 2)), (0.028, wall * 1.1, high - 0.01), 0.003)
        for u in (-1, 0.33, -0.33, 1):
            f.box(mat, c + V((s * (long_ / 2 - wall / 2), u * (across_ / 2 - 0.014), high / 2)), (wall * 1.1, 0.028, high - 0.01), 0.003)
        written_ = c + V((0, s * (across_ / 2 + 0.0008), 0.050))
        with f.wall(written_, (-s, 0, 0), (0, 0, 1)):
            lettering("NECKAR", 0.050, 0.001, f"loose{CRATE}label", "Georgia Bold.ttf", painted=True)
    for i in range(5):
        for j in range(4):
            if (i, j) not in ((1, 3), (4, 0)):
                bottle(c + V(((i - 2) * 0.0735, (j - 1.5) * 0.069, 0.018)), random.Random(5 * i + j))


GLASS = [(0.0240, 0.0012), (0.0290, 0.0), (0.0318, 0.0030), (0.0325, 0.0080), (0.0325, 0.0400), (0.0325, 0.0900), (0.0325, 0.1400), (0.0320, 0.1500), (0.0300, 0.1610), (0.0262, 0.1720), (0.0218, 0.1820), (0.0180, 0.1920), (0.0156, 0.2030), (0.0143, 0.2150), (0.0135, 0.2290), (0.0131, 0.2400), (0.0133, 0.2420), (0.0147, 0.2435), (0.0147, 0.2475), (0.0135, 0.2490), (0.0130, 0.2520)]
FLUTES = 21


def turned(mat, foot, rows, angles):
    """a surface of revolution whose uv is metres around and metres up; `rows` gives (radius at an angle, height)"""
    n = len(angles)
    points = [foot + V((r(a) * math.cos(a), r(a) * math.sin(a), z)) for r, z in rows for a in angles]
    cells = [[(i, k), (i, k + 1), (i + 1, k + 1), (i + 1, k)] for i in range(len(rows) - 1) for k in range(n - 1)]
    around = [(a - (angles[0] + angles[-1]) / 2) * 0.0325 for a in angles]
    f.add(mat, points, [[i * n + k for i, k in cell] for cell in cells], [[(around[k] / SHEET + 0.5, rows[i][1] / SHEET + 0.5) for i, k in cell] for cell in cells])


def bottle(foot, chance):
    """a returnable brown half-litre"""
    own = lambda look: f"loose{CRATE}{look}"
    girth = lambda z: float(np.interp(z, [z for _, z in GLASS[1:]], [r for r, _ in GLASS[1:]]))
    round_ = lambda r: lambda a: r
    turned(own("bottle"), foot, [(round_(r), z) for r, z in GLASS], np.linspace(0, math.tau, 29))
    front = chance.uniform(0, math.tau)
    turned(own("paper"), foot, [(round_(0.0328), z) for z in (0.045, 0.085, 0.128)], np.linspace(front - 1.45, front + 1.45, 17))
    turned(own("paper"), foot, [(round_(girth(z) + 0.0004), z) for z in np.linspace(0.198, 0.232, 6)], np.linspace(front - 2.2, front + 2.2, 17))
    skirt = lambda r, deep: lambda a: r + deep * math.cos(FLUTES * a)
    cap = [(skirt(0.0154, 0.0009), 0.2462), (skirt(0.0153, 0.0008), 0.2480), (skirt(0.0144, 0.0004), 0.2505), (round_(0.0134), 0.2522), (round_(0.0118), 0.2531), (round_(0.0060), 0.2536), (round_(0.0001), 0.2537)]
    turned(own("crown"), foot, cap, np.linspace(0, math.tau, FLUTES * 4 + 1) + chance.uniform(0, 1))


PRETZEL = 0.078
TRAY, ARM, TWIST = -0.15, 0.120, 0.112
SPLIT_AT, SPLIT_WIDE, SPLIT_LONG = math.radians(66), math.radians(36), 0.66
ease = lambda t: clamp(t, 0, 1) ** 2 * (3 - 2 * clamp(t, 0, 1))


def strand(chance):
    """half a pretzel's centreline from the middle of the belly to the tip of an arm, in half-widths: across, towards the loops, up off the tray"""
    j = lambda much: chance.uniform(-much, much)
    outline = [(0, -0.60), (0.34, -0.56), (0.67, -0.36), (0.87, -0.02), (0.84 + j(0.03), 0.34), (0.60 + j(0.03), 0.58 + j(0.02)), (0.33, 0.57 + j(0.02)), (0.17, 0.43)]
    twist = [(TWIST * math.cos(a), 0.30 - 0.40 * a / math.tau, TRAY + ARM + TWIST + TWIST * math.sin(a)) for a in np.linspace(0, math.tau, 9)]
    tip = [(0.20 + j(0.01), -0.22, 0.05), (0.32 + j(0.02), -0.33, 0.085), (0.43 + j(0.03), -0.42, 0.095)]
    return outline, twist, tip


def pretzel(place, chance):
    """a Swabian one: fat belly burst open along its shoulder, thin arms wound once round each other. `place` takes half-widths to the basket"""
    halves = []
    for way in SIDES:
        outline, twist, tip = strand(chance)
        flat = [V((u, v, 0)) for u, v in outline] + [V((u, v, 0.0)) for u, v, w in twist[:1]]
        spine = f.curve([V((-u, v, 0)) for u, v in outline[1:2]] + flat, 8)[8:]
        run = np.concatenate([[0], np.cumsum([(q - p).length for p, q in zip(spine, spine[1:])])])
        fat = [lerp(0.180, ARM, ease(s / 2.0)) for s in run]
        for q, r in zip(spine, fat):
            q.z = TRAY + 0.88 * r
        reach = [ease((s - run[-1] + 0.35) / 0.35) for s in run]
        for q, r in zip(spine, reach):
            q.z = lerp(q.z, TRAY + ARM + TWIST, r)
        swing = lambda z: z if way > 0 else 2 * (TRAY + ARM + TWIST) - z
        arm = f.curve([spine[-1]] + [V((u, v, swing(w))) for u, v, w in twist[1:]] + [V(q) for q in tip], 5)[1:]
        halves.append(([V((way * q.x, q.y, q.z)) for q in spine + arm], fat + [ARM] * len(arm)))
    (left, thin), (right, thick) = halves
    spine, girth = left[:0:-1] + right, thin[:0:-1] + thick
    n, middle = len(spine), len(left) - 1
    run = np.concatenate([[0], np.cumsum([(q - p).length for p, q in zip(spine, spine[1:])])])
    run -= run[middle]
    for k, less in enumerate((0.05, 0.62, 0.90)):
        girth[k] *= less
        girth[-1 - k] *= less
    lumps = [chance.uniform(0, math.tau) for _ in range(4)]
    crust, crumb, ridges, tears = [], [], [], []

    def skin(i, a, swell):
        t = (spine[min(i + 1, n - 1)] - spine[max(i - 1, 0)]).normalized()
        up = (V((0, 0, 1)) - t * t.z).normalized()
        out = t.cross(up)
        r = girth[i] * swell * (1 + 0.022 * math.sin(4.3 * run[i] + lumps[0] + math.sin(a + lumps[1])) + 0.014 * math.sin(11 * run[i] + 2 * a + lumps[2]))
        p = spine[i] + (out * math.cos(a) + up * math.sin(a)) * r
        if p.z < TRAY + 0.03:
            p.z = TRAY + 0.03 * math.exp((p.z - TRAY - 0.03) / 0.09)
        return p

    bursts = [SPLIT_WIDE * math.sqrt(max(1 - (s / SPLIT_LONG) ** 2, 0)) * (1 + 0.10 * math.sin(9 * s + lumps[3])) for s in run]
    for i, gape in enumerate(bursts):
        at = [gape + (math.tau - 2 * gape) * k / 22 for k in range(23)]
        burst = gape / SPLIT_WIDE
        crust.append([skin(i, SPLIT_AT + a, 1 + 0.055 * burst * math.exp(-(min(a, math.tau - a) - gape) / 0.16)) for a in at])
        ridges.append([(run[i] * PRETZEL, (min(a, math.tau - a) - gape) * girth[i] * PRETZEL + 0.05 * (1 - ease(burst * 4))) for a in at])
        if gape > 0 or (0 < i < n - 1 and max(bursts[i - 1], bursts[i + 1]) > 0):
            across = np.linspace(-1, 1, 11)
            crumb.append([skin(i, SPLIT_AT + gape * q, 1 + burst * (0.055 if abs(q) > 0.99 else -0.055 + 0.075 * (1 - q * q) + chance.uniform(-0.016, 0.016))) for q in across])
            tears.append([(run[i] * PRETZEL, 0.01 * q) for q in across])
    for look, rows, marks in (("pretzel", crust, ridges), ("crumb", crumb, tears)):
        m = len(rows[0])
        cells = [[(i, k), (i + 1, k), (i + 1, k + 1), (i, k + 1)] for i in range(len(rows) - 1) for k in range(m - 1)]
        f.add(f"loose{BASKET}{look}", [place(p) for row in rows for p in row], [[i * m + k for i, k in cell] for cell in cells], [[(marks[i][k][0] / SHEET + 0.5, marks[i][k][1] / SHEET + 0.5) for i, k in cell] for cell in cells])
    for _ in range(130):
        s, a = (chance.gauss(0, 0.5), SPLIT_AT + chance.gauss(0.25, 0.75)) if chance.random() < 0.4 else (chance.uniform(run[4], run[-5]), math.pi / 2 + chance.gauss(0, 0.6))
        i = int(np.argmin(np.abs(run - s)))
        if not 0.1 < a < 2.9 or (abs(a - SPLIT_AT) < bursts[i] and chance.random() < 0.7):
            continue
        grain(place(skin(i, a, 1.0)), chance)


def grain(at, chance):
    size = chance.uniform(0.0009, 0.0019)
    turned = Euler([chance.uniform(0, math.tau) for _ in range(3)]).to_matrix()
    corners = [at + turned @ V([size * w * chance.uniform(0.45, 1.2) for w in (x, y, z)]) for z in (-1, 1) for y in (-1, 1) for x in (-1, 1)]
    f.add(f"loose{BASKET}salt", corners, [(0, 2, 3, 1), (4, 5, 7, 6), (0, 1, 5, 4), (2, 6, 7, 3), (0, 4, 6, 2), (1, 3, 7, 5)])


RESTING = [((0.03284, 0.02657, 0.08825), (0.97357, 0.01198, -0.00919, 0.22787)), ((-0.05147, 0.01272, 0.10151), (0.62245, -0.06925, -0.12295, 0.76983)), ((0.01647, -0.04851, 0.11329), (0.66617, 0.20018, -0.02853, 0.71787)), ((0.01487, 0.05914, 0.12536), (0.85936, -0.37714, 0.06016, -0.34006)), ((-0.06536, -0.01705, 0.12882), (0.39175, -0.22958, -0.24050, 0.85790)), ((0.08437, -0.01200, 0.12962), (0.68143, 0.38489, 0.27408, 0.55892))]
STAKES, WITHY, PITCH = 27, 0.0036, 0.0079
CLOTH = [(0.0, 0.50), (0.112, 0.50), (0.124, 0.53), (0.135, 0.63), (0.145, 0.84), (0.150, 1.03), (0.156, 1.13), (0.168, 1.17), (0.180, 1.14), (0.187, 1.04), (0.192, 0.80), (0.194, 0.30)]


def cloth(base, high):
    """a square napkin pushed down into the basket: its corners hang out over the rim, and it is tucked in beside the handle"""
    path = [V((q, 0, high * h)) for q, h in CLOTH]
    run = np.concatenate([[0], np.cumsum([(b - a).length for a, b in zip(path, path[1:])])])
    rows, marks, steps, turns = [], [], 34, 97
    for i in range(steps):
        row, mark = [], []
        for a in np.linspace(0, math.tau, turns):
            square = 0.246 / max(abs(math.cos(a - 0.12)), abs(math.sin(a - 0.12))) ** 0.88
            tucked = math.exp(-(math.cos(a) / 0.30) ** 2)
            d = lerp(square, 0.196, tucked) * (0.002 + 0.998 * i / (steps - 1))
            q, z = float(np.interp(d, run, [p.x for p in path])), float(np.interp(d, run, [p.z for p in path]))
            hung, walled = ease((d - 0.245) / 0.09), ease((d - 0.11) / 0.06)
            fold = 0.55 * math.sin(9 * a + 1.0) + 0.45 * math.sin(14 * a + 2.2 + 6 * d)
            q += 0.0030 * walled * fold + 0.011 * hung * (1 + fold)
            row.append(base + V((q * math.cos(a), q * math.sin(a), z + 0.0010 * math.sin(5 * a) * walled)))
            mark.append((d * math.cos(a) / SHEET + 0.5, d * math.sin(a) / SHEET + 0.5))
        rows.append(row)
        marks.append(mark)
    cells = [[(i, k), (i + 1, k), (i + 1, k + 1), (i, k + 1)] for i in range(steps - 1) for k in range(turns - 1)]
    f.add(f"loose{BASKET}napkin", [p for row in rows for p in row], [[i * turns + k for i, k in cell] for cell in cells], [[marks[i][k] for i, k in cell] for cell in cells])


def wickerwork(base, r, high):
    """one long withy woven in and out of an odd number of stakes, so that every round falls opposite the last"""
    mat, chance = f"loose{BASKET}wicker", random.Random(7)
    girth = lambda z: r * lerp(0.80, 1.0, math.sin(clamp(z / high, 0, 1) * math.pi / 2) ** 0.9)
    round_ = lambda a, q, z: base + V((q * math.cos(a), q * math.sin(a), z))
    f.lathe(mat, base, base + V((0, 0, high)), [((girth(high * t) - 0.0075), t) for t in (0, 0.2, 0.4, 0.6, 0.8, 1)] + [(girth(high * t) - 0.0095, t) for t in (1, 0.6, 0.12)], 30)
    for k in range(STAKES):
        a = math.tau * k / STAKES
        f.tube(mat, [round_(a, girth(z), z) for z in np.linspace(0.004, high, 7)], 0.0030, 5)
    rounds = (high - 0.020) / PITCH
    drift = [chance.uniform(-1, 1) for _ in range(int(rounds) * 9 + 20)]
    woven = []
    for t in np.linspace(0, rounds, int(rounds * STAKES * 4)):
        a, z = math.tau * t, 0.014 + PITCH * t
        slip = float(np.interp(t * 9, range(len(drift)), drift))
        woven.append(round_(a, girth(z) + (0.0052 + 0.0006 * slip) * math.sin(a * STAKES / 2), z + 0.0008 * slip))
    f.tube(mat, woven, WITHY, 5)
    for level, wide, strands, twists, reach, thick in ((0.007, girth(0.007) + 0.001, 2, 17, 0.0036, 0.0042), (high + 0.001, r * 0.985, 3, 13, 0.0064, 0.0052)):
        for k in range(strands):
            plait = [round_(a, wide + reach * math.cos(twists * a + math.tau * k / strands), level + reach * math.sin(twists * a + math.tau * k / strands)) for a in np.linspace(0, math.tau, twists * 10 + 1)]
            f.tube(mat, plait, thick, 6)
    arch = [V((0, r * 0.985 * math.cos(a), high + 0.19 * math.sin(a))) for a in np.linspace(0, math.pi, 74)]
    for k in range(3):
        twisted = []
        for i, p in enumerate(arch):
            t = (arch[min(i + 1, 73)] - arch[max(i - 1, 0)]).normalized()
            phase = math.tau * (k / 3 + 5.5 * i / 73)
            twisted.append(base + p + (V((1, 0, 0)) * math.cos(phase) + V((1, 0, 0)).cross(t) * math.sin(phase)) * 0.0056)
        f.tube(mat, twisted, 0.0054, 7)


def basket():
    x, y = -3.06, -0.21
    base, r, high = V((x, y, sole(x) + 0.002)), 0.170, 0.15
    wickerwork(base, r, high)
    cloth(base, high)
    for k, (at, turn) in enumerate(RESTING):
        pose = Matrix.LocRotScale(base + V(at), Quaternion(turn), None)
        pretzel(lambda p: pose @ (V(p) * PRETZEL), random.Random(29 + k))


def settle(seed, count=6, larger=20):
    """drops the pretzels into the cloth and prints how they come to rest, for RESTING"""
    bpy.ops.wm.read_factory_settings(use_empty=True)
    chance, scene = random.Random(seed), bpy.context.scene

    def solid(look, make, kind):
        f.parts.clear()
        make()
        points, faces, _ = f.parts[f"loose{BASKET}{look}"]
        mesh = bpy.data.meshes.new(look)
        mesh.from_pydata([V(p) * larger for p in points], [], [tuple(q) for q in faces])
        body = bpy.data.objects.new(look, mesh)
        scene.collection.objects.link(body)
        bpy.context.view_layer.objects.active = body
        bpy.ops.rigidbody.object_add(type=kind)
        own = body.rigid_body
        own.collision_shape, own.use_margin, own.collision_margin, own.friction, own.restitution = "MESH", True, 0.012, 0.75, 0.0
        if kind == "ACTIVE":
            own.mass, own.linear_damping, own.angular_damping = 1.0, 0.25, 0.55
        return body

    solid("napkin", lambda: cloth(V((0, 0, 0)), 0.15), "PASSIVE")
    bodies = []
    for k in range(count):
        body = solid("pretzel", lambda: pretzel(lambda p: V(p) * PRETZEL, random.Random(29 + k)), "ACTIVE")
        around = 2.4 * k + chance.uniform(-0.5, 0.5)
        body.location = V((0.035 * math.cos(around), 0.045 * math.sin(around), 0.19 + 0.085 * k)) * larger
        body.rotation_euler = (chance.uniform(-0.45, 0.45), chance.uniform(-0.45, 0.45), chance.uniform(0, math.tau))
        bodies.append(body)
    world = scene.rigidbody_world
    world.substeps_per_frame, world.solver_iterations = 40, 60
    world.point_cache.frame_end = 420
    poses = []
    for frame in range(1, 421):
        scene.frame_set(frame)
        poses.append([body.matrix_world.copy() for body in bodies])
    print("STIRRING", max((a.translation - b.translation).length for a, b in zip(poses[-1], poses[-40])) / larger, "HIGHEST", max((m @ v.co).z for m, body in zip(poses[-1], bodies) for v in body.data.vertices) / larger)
    print("RESTING = [" + ", ".join("(({:.5f}, {:.5f}, {:.5f}), ({:.5f}, {:.5f}, {:.5f}, {:.5f}))".format(*(m.translation / larger), *m.to_quaternion()) for m in poses[-1]) + "]")


def scoop():
    """the wooden bailer"""
    x, y, z = 3.18, -0.02, sole(3.18)
    mat = f"loose{SCOOP}scoop"
    board(mat, (x - 0.13, y, z + 0.008), (x + 0.13, y, z + 0.008), 0.17, 0.014)
    for s in SIDES:
        board(mat, (x - 0.13, y + s * 0.080, z + 0.055), (x + 0.13, y + s * 0.080, z + 0.055), 0.082, 0.012, up=(0, 1, 0))
    board(mat, (x - 0.125, y - 0.075, z + 0.055), (x - 0.125, y + 0.075, z + 0.055), 0.082, 0.014, up=(1, 0, 0))
    f.rod(mat, (x - 0.12, y, z + 0.066), (x - 0.40, y, z + 0.115), 0.015, 14)


def pole():
    at = lambda u: V((u - POLE / 2, 0, 9.0))
    taper("pole", [at(0.12), *(at(u) for u in np.linspace(0.121, POLE - 0.001, 26)), at(POLE)], [0.001, *(0.0235 - 0.0060 * (u / POLE) ** 2 for u in np.linspace(0.12, POLE, 26)), 0.001], 16)
    f.lathe("poleshoe", at(0.0), at(0.24), [(0.004, 0), (0.013, 0.05), (0.016, 0.22), (0.0245, 0.32), (0.0262, 0.36), (0.0262, 0.96), (0.0245, 1)], 18)
    for u, turn in ((0.12, 0.4), (0.19, 2.1)):
        out = V((0, math.cos(turn), math.sin(turn)))
        f.lathe("poleshoe", at(u) + out * 0.024, at(u) + out * 0.029, [(0.0055, 0), (0.005, 0.7), (0.002, 1)], 8)


PARTS = [hull, ribs, seat_rails, floor, platforms, seats, backrests, names, moorings, crate, basket, scoop, pole]
LAID = {k: 1 / 128 * SHEET for k in COLOURS}
VIEWS = {
    "whole": ((7.4, -7.6, 3.6), (0, 0, 0.3), 42), "side": ((0, -13.5, 1.5), (0, 0, 0.4), 46), "above": ((0.01, -2.5, 11.5), (0, 0, 0), 40), "bow": ((7.6, -2.6, 1.9), (3.9, 0, 0.35), 44), "stern": ((-7.4, 2.2, 2.2), (-3.9, 0, 0.35), 44),
    "helm": ((-4.3, 0, 2.1), (0.5, 0, 0.3), 24), "seat": ((-1.5, -0.1, 1.35), (0.0, 0.62, 0.35), 32), "crate": ((-2.45, -0.75, 1.25), (-3.05, 0, 0.12), 42), "pretzels": ((-3.62, -0.30, 0.72), (-3.05, -0.215, 0.17), 58), "basket": ((-2.52, -0.42, 0.62), (-3.06, -0.21, 0.13), 50), "bottles": ((-3.62, 0.02, 0.80), (-3.06, 0.17, 0.20), 58), "under": ((4, -7, -3.5), (0, 0, 0), 40), "name": ((3.2, -3.0, 0.8), (3.0, -0.5, 0.25), 55),
}


def picture_it(chosen):
    assemble("stocherkahn", PARTS, COLOURS, LAID)
    world = bpy.data.worlds.new("sky")
    bpy.context.scene.world = world
    world.use_nodes = True
    world.node_tree.nodes["Background"].inputs[0].default_value = (0.62, 0.74, 0.86, 1)
    world.node_tree.nodes["Background"].inputs[1].default_value = 1.1
    sun = bpy.data.objects.new("sun", bpy.data.lights.new("sun", "SUN"))
    sun.data.energy, sun.data.angle, sun.rotation_euler = 5, 0.01, (0.65, 0.35, 0.5)
    bpy.context.scene.collection.objects.link(sun)
    use_gpu(24)
    bpy.context.scene.view_settings.view_transform = "AgX"
    for name in chosen:
        eye, to, lens = VIEWS[name]
        look(f"sk-{name}", eye, to, lens, (1100, 720), 0.4)


if __name__ == "__main__":
    mode = sys.argv[sys.argv.index("--") + 1]
    if mode == "look":
        picture_it(sys.argv[sys.argv.index("--") + 2:] or list(VIEWS))
    elif mode == "settle":
        settle(int(sys.argv[-1]))
    else:
        room.walls = {}
        bake("stocherkahn", PARTS, mode, {}, [], COLOURS, LAID)
