"""Builds the Tübingen punt, bakes its light and writes /tmp/lv1/stocherkahn-raw.glb.
Run: blender -b --factory-startup --python stocherkahn.py -- [look|draft|final] [view…]"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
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
LOOSE_LOOKS = {"seat": SPRUCE, "back": SPRUCE, "crate": ((0.42, 0.018, 0.012), 0.45), "bottle": ((0.06, 0.020, 0.005), 0.1), "crown": ((0.60, 0.42, 0.10), 0.35, 0.8), "label": ((0.75, 0.70, 0.55), 0.6), "wicker": ((0.36, 0.23, 0.10), 0.9), "pretzel": ((0.24, 0.075, 0.018), 0.35), "salt": ((0.85, 0.85, 0.83), 0.6), "napkin": ((0.62, 0.60, 0.56), 0.95), "scoop": LARCH}
COLOURS = {
    "side": LARCH, "strake": LARCH, "bottom": LARCH, "block": LARCH, "rib": LARCH, "rail": LARCH, "slat": LARCH, "deck": LARCH, "riser": LARCH, "caulk": ((0.02, 0.018, 0.015), 0.9),
    "iron": IRON, "rope": ((0.70, 0.68, 0.62), 0.9), "paint": ((0.78, 0.77, 0.72), 0.5), "plate": ((0.80, 0.80, 0.78), 0.35), "digit": ((0.015, 0.015, 0.015), 0.4), "pole": ((0.42, 0.27, 0.13), 0.55), "poleshoe": IRON,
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
    c, r = V((FOREDECK + 0.29, -0.02, 0)), 0.0065
    lay = lambda x, y, k: V((x, y, sheer(x) - 0.020 + r + k))
    coil = []
    for t in np.linspace(0, 1, 210):
        a = math.tau * 6.2 * t
        radius = 0.150 - 0.0155 * (a / math.tau) + 0.006 * math.sin(2.3 * a)
        coil.append(lay(c.x + radius * math.cos(a) * 1.08, c.y + radius * math.sin(a), 0.004 * math.sin(a * 0.7) ** 2))
    end = coil[0]
    lead = f.curve([V((STEM + 0.036, 0.0, sheer(STEM) - 0.135)), V((STEM + 0.055, 0.02, sheer(STEM) - 0.03)), V((STEM + 0.02, 0.045, sheer(STEM) + 0.030)), V((STEM - 0.06, 0.06, sheer(STEM) + 0.022)), lay(STEM - 0.13, 0.07, 0.002), lay(STEM - 0.28, 0.05, 0), end + V((0.04, -0.07, 0))], 9)
    f.tube("rope", lead + coil, r, 8)


def crate():
    x, y, z = -3.04, 0.17, sole(-3.04)
    c, long_, across_, high = V((x, y, z)), 0.40, 0.30, 0.265
    mat, wall = f"loose{CRATE}crate", 0.012
    f.box(mat, c + V((0, 0, 0.010)), (long_, across_, 0.016), 0.004)
    for level, tall in ((0.050, 0.075), (high - 0.030, 0.055), (0.155, 0.022)):
        for s in SIDES:
            f.box(mat, c + V((0, s * (across_ / 2 - wall / 2), level)), (long_, wall, tall), 0.003)
            f.box(mat, c + V((s * (long_ / 2 - wall / 2), 0, level)), (wall, across_, tall), 0.003)
    for s in SIDES:
        for u in np.linspace(-1, 1, 5):
            f.box(mat, c + V((u * (long_ / 2 - 0.014), s * (across_ / 2 - wall / 2), high / 2)), (0.028, wall * 1.1, high - 0.01), 0.003)
        for u in (-1, 0.33, -0.33, 1):
            f.box(mat, c + V((s * (long_ / 2 - wall / 2), u * (across_ / 2 - 0.014), high / 2)), (wall * 1.1, 0.028, high - 0.01), 0.003)
        written_ = c + V((0, s * (across_ / 2 + 0.0008), 0.050))
        with f.wall(written_, (-s, 0, 0), (0, 0, 1)):
            lettering("NECKAR", 0.050, 0.001, f"loose{CRATE}label", "Georgia Bold.ttf", painted=True)
    profile = [(0.026, 0), (0.0295, 0.015), (0.0295, 0.56), (0.027, 0.64), (0.0165, 0.78), (0.0130, 0.88), (0.0135, 0.955)]
    for i in range(5):
        for j in range(4):
            if (i, j) in ((1, 3), (4, 0)):
                continue
            p = c + V(((i - 2) * 0.0735, (j - 1.5) * 0.069, 0.018))
            top = p + V((0, 0, 0.255))
            f.lathe(f"loose{CRATE}bottle", p, top, profile, 14)
            f.lathe(f"loose{CRATE}crown", p.lerp(top, 0.945), p.lerp(top, 0.985), [(0.0160, 0), (0.0150, 0.55), (0.0125, 1)], 14)


PRETZEL = [(0, -0.80), (0.60, -0.62), (0.92, -0.10), (0.80, 0.50), (0.42, 0.72), (0.10, 0.42), (-0.08, 0.06), (-0.40, -0.60)]


def pretzel(at, size, turn, tip):
    out = V((math.cos(turn), math.sin(turn), 0))
    up = (V((-math.sin(turn), math.cos(turn), 0)) * math.cos(tip) + V((0, 0, 1)) * math.sin(tip)).normalized()
    normal = out.cross(up)
    half = [(u, v, 0.10 if k >= 5 else 0.0) for k, (u, v) in enumerate(PRETZEL)]
    path = [(-u, v, -w * 0.9) for u, v, w in half[:0:-1]] + half
    spine = f.curve([V(at) + (out * u + up * v + normal * w) * size for u, v, w in path], 6)
    share = np.linspace(-1, 1, len(spine))
    taper(f"loose{BASKET}pretzel", spine, [size * (0.075 + 0.115 * math.exp(-(t / 0.30) ** 2)) for t in share], 10)
    for t in np.linspace(0.36, 0.64, 13):
        p = spine[int(t * (len(spine) - 1))]
        f.box(f"loose{BASKET}salt", p + normal * size * 0.165 + up * size * R.uniform(-0.09, 0.09), (0.004, 0.004, 0.003), 0.0008)


def basket():
    x, y = -3.06, -0.20
    base, r, high = V((x, y, sole(x) + 0.002)), 0.165, 0.15
    mat = f"loose{BASKET}wicker"
    f.lathe(mat, base, base + V((0, 0, high)), [(r * 0.78, 0), (r * 0.90, 0.3), (r, 0.94), (r * 0.99, 1), (r * 0.93, 0.98), (r * 0.84, 0.3), (r * 0.72, 0.12)], 30)
    f.torus(mat, base + V((0, 0, high)), (0, 0, 1), r * 0.97, 0.010, 30, 8)
    f.tube(mat, [base + V((0, r * 0.97 * math.cos(a), high + 0.17 * math.sin(a))) for a in np.linspace(0, math.pi, 22)], 0.0085, 8)
    ring = np.linspace(0, math.tau, 44, endpoint=False)
    rows = [[base + V((q * math.cos(a), q * math.sin(a), high * h + lift * (0.6 * math.sin(4 * a + 1) + 0.4 * math.sin(7 * a)))) for a in ring] for q, h, lift in ((0.02, 0.62, 0.0), (0.09, 0.64, 0.004), (0.138, 0.84, 0.006), (0.150, 1.09, 0.006), (0.168, 1.10, 0.005), (0.181, 0.86, 0.022))]
    skin_of(f"loose{BASKET}napkin", rows, base - V((0, 0, 0.6)), closed=True)
    for k, (dx, dy, turn, tip) in enumerate(((-0.045, 0.045, 0.3, 0.35), (0.060, -0.040, 2.2, 0.45), (-0.035, -0.055, 4.0, 0.3), (0.040, 0.060, 5.2, 0.55))):
        pretzel(base + V((dx, dy, high * 0.80 + 0.012 * k)), 0.062, turn, tip)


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
    "helm": ((-4.3, 0, 2.1), (0.5, 0, 0.3), 24), "seat": ((-1.5, -0.1, 1.35), (0.0, 0.62, 0.35), 32), "crate": ((-2.45, -0.75, 1.25), (-3.05, 0, 0.12), 42), "under": ((4, -7, -3.5), (0, 0, 0), 40), "name": ((3.2, -3.0, 0.8), (3.0, -0.5, 0.25), 55),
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
    else:
        room.walls = {}
        bake("stocherkahn", PARTS, mode, {}, [], COLOURS, LAID)
