"""Builds the container ship without her cargo and writes /tmp/lv1/freighter-raw.glb and /tmp/lv1/freighter_light.npy.
Run: blender -b --factory-startup --python freighter.py -- look|draft|final [views]"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from freighter_lines import ACROSS, BAYS, BREAK, BRIDGE, DECK, DRAUGHT, FORECASTLE, HALF, HATCH, HOUSE_AFT, HOUSE_FORE, HOUSE_HALF, LONG, POST, STEM, STERN, STOREY, TALL, breadth, clamp, ease, lerp, side_top, stem, stern
from motoryacht_kit import *
import freighter_lifeboat as free_fall_boat
from room_bake import assemble, bake, look

COLOURS = {
    "hull": ((0.018, 0.045, 0.095), 0.45), "boot": ((0.21, 0.035, 0.025), 0.6), "white": ((0.78, 0.78, 0.75), 0.45), "deck": ((0.17, 0.055, 0.038), 0.7), "hatch": ((0.19, 0.075, 0.050), 0.7), "coaming": ((0.17, 0.055, 0.038), 0.7),
    "rail": ((0.72, 0.72, 0.69), 0.45), "steel": ((0.30, 0.31, 0.31), 0.5), "iron": ((0.025, 0.026, 0.028), 0.5), "yellow": ((0.62, 0.36, 0.02), 0.45), "orange": ((0.62, 0.13, 0.015), 0.4), "glass": ((0.02, 0.025, 0.03), 0.05), "litglass": ((0.30, 0.22, 0.12), 0.1), "windscreen": ((0.6, 0.65, 0.65), 0.02),
    "funnel": ((0.018, 0.045, 0.095), 0.45), "band": ((0.60, 0.16, 0.02), 0.45), "soot": ((0.012, 0.012, 0.012), 0.7), "bronze": ((0.42, 0.24, 0.07), 0.3, 1.0), "wire": ((0.05, 0.05, 0.05), 0.5), "rope": ((0.40, 0.42, 0.36), 0.9), "grating": ((0.20, 0.21, 0.21), 0.6), "roof": ((0.12, 0.19, 0.15), 0.7),
    "lamp": ((1.0, 0.86, 0.62), 0.5), "navRed": ((0.6, 0.02, 0.01), 0.3), "navGreen": ((0.02, 0.45, 0.1), 0.3),
}
SIDES, UP = (1, -1), V((0, 0, 1))
CASING_AFT, CASING_HALF, CASING_TOP, FUNNEL_TOP = -58.2, 5.4, 34.2, 43.0
WALKWAY = HATCH + TALL + 0.05
LEDGE = 1.85
WING, WING_AFT, WING_FORE = HALF + 0.35, HOUSE_AFT + 1.6, HOUSE_FORE - 0.6


def stations(x0, x1, step=2.0):
    n = max(round((x1 - x0) / step), 1)
    return [lerp(x0, x1, k / n) for k in range(n + 1)]


def beam(mat, a, b, w, h=None, r=0.02):
    """a rectangular bar between two points, `h` deep towards the sky"""
    a, b, h = V(a), V(b), h or w
    way = (b - a).normalized()
    side = way.cross(UP).normalized() if abs(way.z) < 0.98 else V((0, 1, 0))
    with f.wall((a + b) / 2, way, side.cross(way)):
        f.box(mat, (0, 0, 0), ((b - a).length, h, w), r, 1)


def wedge(mat, corners):
    """a three-sided plate from its two outlines, wound to face outwards whichever way they run"""
    faces = [[0, 1, 2], [5, 4, 3], [0, 3, 4, 1], [1, 4, 5, 2], [2, 5, 3, 0]]
    outward = (corners[1] - corners[0]).cross(corners[2] - corners[0]).dot(corners[0] - corners[3]) > 0
    f.add(mat, corners, faces if outward else [q[::-1] for q in faces])


def guard(path, tall=1.05, bars=3, every=1.6, mat="rail"):
    """an open rail of posts and rods"""
    pts = [V(p) for p in path]
    long = np.concatenate([[0], np.cumsum([(b - a).length for a, b in zip(pts, pts[1:])])])
    n = max(round(long[-1] / every), 1)
    for k in range(n + 1):
        s = long[-1] * k / n
        i = min(max(int(np.searchsorted(long, s, "right")) - 1, 0), len(pts) - 2)
        p = pts[i].lerp(pts[i + 1], (s - long[i]) / max(long[i + 1] - long[i], 1e-9))
        f.tube(mat, [p, p + UP * tall], 0.028, 5, ends=False)
    for k in range(1, bars + 1):
        f.tube(mat, [p + UP * (tall * k / bars) for p in pts], 0.030 if k == bars else 0.017, 6 if k == bars else 4)


def stairs(foot, head, wide=0.8, mat="rail"):
    """an inclined ladder: strings, level treads and handrails that come down on to both decks"""
    foot, head = V(foot), V(head)
    along = V((head.x - foot.x, head.y - foot.y, 0)).normalized()
    aside = V((-along.y, along.x, 0))
    rise, run = head.z - foot.z, (head - foot).xy.length
    n = max(round(rise / 0.21), 2)
    for d in SIDES:
        s = aside * (d * wide / 2)
        beam(mat, foot + s - UP * 0.02, head + s - UP * 0.10, 0.03, 0.20, 0.005)
        rail = [foot - along * 0.10 + s, foot - along * 0.10 + s + UP * 0.98, head + s + UP * 1.05, head + along * 0.32 + s + UP * 1.05, head + along * 0.32 + s]
        f.tube(mat, rail, 0.026, 6)
        f.tube(mat, [p - UP * 0.48 for p in rail[1:4]], 0.015, 5)
        for t in (0.33, 0.67, 1.0):
            p = foot.lerp(head, t) + s
            f.tube(mat, [p, p + UP * lerp(0.98, 1.05, t)], 0.018, 5)
    for k in range(1, n):
        with f.turned(foot + along * (run * k / n) + UP * (rise * k / n), "Z", math.degrees(math.atan2(along.y, along.x))):
            f.box("grating", (0, 0, -0.018), (max(run / n + 0.03, 0.20), wide - 0.03, 0.036), 0.004, 1)


def ladder(foot, top, facing, mat="rail", caged=False):
    """rungs up a wall; `facing` points from the wall towards the climber"""
    foot, out = V(foot), V(facing).normalized()
    side, tall = UP.cross(out), top - foot.z
    for s in SIDES:
        a = foot + side * (0.22 * s)
        f.tube(mat, [a, a + UP * (tall + 0.95), a + UP * (tall + 1.05) - out * 0.12, a + UP * (tall + 1.05) - out * 0.45, a + UP * tall - out * 0.45], 0.024, 6)
        for h in np.arange(0.6, tall, 1.8):
            f.tube(mat, [a + UP * h, a + UP * h - out * 0.24], 0.018, 5)
    for h in np.arange(0.3, tall + 0.05, 0.30):
        f.tube(mat, [foot - side * 0.22 + UP * h, foot + side * 0.22 + UP * h], 0.013, 5)
    if caged:
        hoop = lambda a: side * (0.36 * math.cos(a)) + out * (0.72 * math.sin(a))
        for h in np.arange(2.3, tall + 0.9, 0.9):
            f.tube(mat, [foot + UP * h + hoop(a) for a in np.linspace(0, math.pi, 13)], 0.013, 5)
        for a in np.linspace(0.45, math.pi - 0.45, 4):
            f.tube(mat, [foot + UP * 2.3 + hoop(a), foot + UP * (2.3 + 0.9 * int((tall - 1.4) / 0.9)) + hoop(a)], 0.011, 5)


def lettering_on(mat, text, spot, right, up, high, thick=0.02, face="Arial Black.ttf", spread=1.0):
    curve = bpy.data.curves.new("letters", "FONT")
    curve.body, curve.size, curve.extrude, curve.resolution_u, curve.space_character = text, high, thick, 4, spread
    curve.align_x, curve.align_y = "CENTER", "CENTER"
    curve.font = bpy.data.fonts.load(f"/System/Library/Fonts/Supplemental/{face}", check_existing=True)
    ob = bpy.data.objects.new("letters", curve)
    bpy.context.scene.collection.objects.link(ob)
    mesh = bpy.data.meshes.new_from_object(ob.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    with f.wall(spot, right, up):
        f.add(mat, [v.co.copy() for v in mesh.vertices], [list(p.vertices) for p in mesh.polygons])
    bpy.data.objects.remove(ob)


def on_side(mat, text, x, z, high, side, pitch):
    """letters laid one by one along the plating"""
    for k, letter in enumerate(text):
        if letter == " ":
            continue
        at = x - side * (k - (len(text) - 1) / 2) * pitch
        p = lambda a, h: V((a, side * breadth(a, h), h))
        right, up = (p(at - side * 0.3, z) - p(at + side * 0.3, z)).normalized(), (p(at, z + 0.3) - p(at, z - 0.3)).normalized()
        out = right.cross(up).normalized()
        lettering_on(mat, letter, p(at, z) + out * 0.03, right, out.cross(right), high)


def hull():
    spread = [lerp(0.5 - 0.5 * math.cos(math.pi * k / 170), k / 170, 0.40) for k in range(171)]
    bands = (("boot", lambda x: -DRAUGHT, lambda x: 0.9, 20), ("hull", lambda x: 0.9, side_top, 14))
    for side in SIDES:
        for mat, low, high, count in bands:
            rows = []
            for r in range(count + 1):
                row = []
                for t in spread:
                    x = lerp(POST, STEM - 1, t)
                    for _ in range(6):
                        z = lerp(low(x), high(x), r / count)
                        x = lerp(stern(z), stem(z), t)
                    row.append(V((x, side * breadth(x, z), z)))
                rows.append(row)
            sheet(mat, rows, (0, 0, 0))
    for mat, low, high in (("boot", -2.4, 0.9), ("hull", 0.9, DECK + 0.18)):
        zs = np.linspace(low, high, 12)
        sheet(mat, [[V((stern(z) + 0.001, y * breadth(stern(z) + 0.001, z), z)) for y in np.linspace(-1, 1, 9)] for z in zs], (0, 0, 2))
    sheet("hull", [[V((stern(z) + 0.08, y * breadth(stern(z) + 0.08, z), z)) for y in np.linspace(-1, 1, 9)] for z in (DECK - 0.1, DECK + 0.18)], (0, 0, 2), flip=True)
    keel = [V((x, y * breadth(x, -DRAUGHT + 0.02), -DRAUGHT + 0.02)) for x in stations(POST, 88, 3) for y in (-1, 1)]
    sheet("boot", [keel[0::2], keel[1::2]], (0, 0, 0))
    inside = [x for x in stations(BREAK - 4.5, STEM - 0.9, 0.8)]
    for side in SIDES:
        rows = [[V((x, side * max(breadth(x, z) - 0.10, 0.0), z)) for x in inside for z in (lerp(DECK if x < BREAK else FORECASTLE, side_top(x), h),)] for h in (0, 0.5, 1)]
        sheet("hull", rows, ((inside[0] + inside[-1]) / 2, 0, 12), flip=True)
        f.tube("rail", [V((x, side * max(breadth(x, side_top(x)) - 0.05, 0.0), side_top(x) + 0.03)) for x in inside], 0.10, 8)
        for x in stations(BREAK + 1.5, 100, 1.8):
            foot, wide = breadth(x, FORECASTLE) - 0.12, breadth(x, FORECASTLE + 0.9) - 0.12
            wedge("hull", [V((x + d, side * y, z)) for d in (-0.02, 0.02) for y, z in ((foot, FORECASTLE), (foot - 0.55, FORECASTLE), (wide, FORECASTLE + 0.9))])
        line = [V((x, side * (breadth(x, -8.4) - 0.05), -8.4)) for x in stations(-34, 34, 4)]
        fin = [p + V((0, side * 0.45, -0.45)) * clamp(min(p.x + 34, 34 - p.x) / 6) for p in line]
        for z in (3, -40):
            sheet("boot", [line, fin], (0, 0, z))


    x = inside[-1]
    half, top = breadth(x, side_top(x)) - 0.02, side_top(x)
    f.add("hull", [V((x, -half, top + 0.02)), V((x, half, top + 0.02)), V((stem(top) - 0.02, 0, top + 0.02))], [[2, 1, 0]])
    f.tube("rail", [V((x, half - 0.03, top + 0.03)), V((stem(top) - 0.12, 0, top + 0.03)), V((x, 0.03 - half, top + 0.03))], 0.10, 8)
    low = breadth(x, FORECASTLE) - 0.02
    f.add("hull", [V((x, -low, FORECASTLE)), V((x, low, FORECASTLE)), V((x, half, top + 0.02)), V((x, -half, top + 0.02))], [[3, 2, 1, 0]])


def names():
    for side in SIDES:
        on_side("white", "KESTREL LINE", 8, 4.7, 6.0, side, 6.3)
        on_side("white", "KESTREL BAY", 87.6, 9.75, 1.15, side, 1.02)
        for n, d in enumerate(range(8, 16, 2)):
            for x in (-88.0, 82.0):
                on_side("white", str(d), x + 9.6 * (x > 80), -2.6 + 2 * n - 1.0, 0.55, side, 0.5) if -2.6 + 2 * n - 1.0 > 1.1 else None
    back = lambda z: V((stern(z) - 0.03, 0, z))
    lettering_on("white", "KESTREL BAY", back(6.4), (0, -1, 0), UP, 1.35, spread=1.12)
    lettering_on("white", "VALLETTA", back(4.7), (0, -1, 0), UP, 0.85, spread=1.12)


def decked(mat, x0, x1, level, step=1.6, over=0.0):
    rows = [[V((x, y * max(breadth(x, level) - 0.02 + over, 0.02), level)) for x in stations(x0, x1, step)] for y in np.linspace(-1, 1, 5)]
    sheet(mat, rows, (0, 0, level - 50))


def decks():
    decked("deck", STERN + 0.05, BREAK + 0.05, DECK)
    decked("deck", BREAK, STEM - 1.2, FORECASTLE)
    wide = breadth(BREAK, FORECASTLE)
    sheet("coaming", [[V((BREAK, y * breadth(BREAK, z), z)) for y in np.linspace(-1, 1, 5)] for z in (DECK, FORECASTLE)], (BREAK + 40, 0, 10))
    f.tube("coaming", [V((BREAK - 0.02, -wide + 0.1, FORECASTLE - 0.03)), V((BREAK - 0.02, wide - 0.1, FORECASTLE - 0.03))], 0.07, 8)
    for side in SIDES:
        f.tube("hull", [V((x, side * (breadth(x, DECK) - 0.03), DECK + 0.17)) for x in stations(STERN, BREAK - 4.5, 3)], 0.07, 6)
        guard([V((x, side * (breadth(x, DECK) - 0.16), DECK)) for x in stations(STERN + 0.2, BREAK - 4.0, 2.4)], 1.1, 3, 1.75)
        guard([V((BREAK + 0.10, side * y, FORECASTLE)) for y in (13.75, 7.5, 1.0)], 1.05)
        guard([V((BREAK + 0.10, side * y, FORECASTLE)) for y in (14.95, 15.45)], 1.05)
        stairs((BREAK - 2.55, side * 14.35, DECK), (BREAK + 0.02, side * 14.35, FORECASTLE))
        door("white", (BREAK - 0.03, side * 9.6, DECK), (-1, 0, 0))
    guard([V((BREAK + 0.10, y, FORECASTLE)) for y in (-1.0, 1.0)], 1.05)
    guard([V((STERN + 0.18, y, DECK)) for y in np.linspace(-14.5, 14.5, 9)], 1.1, 3, 1.75)


def door(mat, foot, out, wide=0.86, tall=2.0, light=True):
    out = V(out)
    with f.wall(V(foot) + UP * 0.16, UP.cross(out), UP):
        f.surround("steel", (0, tall / 2, 0), wide, tall, 0.14, [(0, 0.03), (0.0, 0.06), (0.06, 0.06), (0.07, 0.0)], 5)
        f.prism(mat, [(p.x, p.y + tall / 2) for p, _ in f.rounded_path(wide - 0.02, tall - 0.02, 0.13, 5)], -0.02, 0.045, 0.012, 2)
        if light:
            f.lathe("steel", (0, tall * 0.72, 0.03), (0, tall * 0.72, 0.07), [(0.17, 0), (0.17, 0.8), (0.14, 1)], 20)
            f.lathe("glass", (0, tall * 0.72, 0.05), (0, tall * 0.72, 0.078), [(0.135, 0), (0.13, 0.9), (0.02, 1)], 20)
        for h in (0.35, tall - 0.35):
            f.box("steel", (wide / 2 - 0.02, h, 0.05), (0.16, 0.09, 0.05), 0.01, 1)
        f.box("steel", (-wide / 2 + 0.12, tall * 0.48, 0.08), (0.035, 0.24, 0.035), 0.012, 2)


def holds():
    """coamings, hatch covers with their twist-lock seats, and the pedestals the outermost stacks stand on"""
    for x, _, rows in BAYS:
        half = 5.5 * ACROSS if rows == 13 else 4.5 * ACROSS
        f.box("coaming", (x, 0, (DECK + HATCH - 0.62) / 2 + 0.0), (LONG + 0.30, 2 * half - 0.30, HATCH - 0.62 - DECK), 0.03, 1)
        for side in SIDES:
            for k in range(9):
                f.box("coaming", (x - 5.6 + 1.4 * k, side * (half - 0.06), (DECK + HATCH - 0.62) / 2), (0.06, 0.24, HATCH - 0.62 - DECK), 0.01, 1)
        panels = (-1, 0, 1)
        for p in panels:
            f.box("hatch", (x, p * 2 * half / 3, HATCH - 0.34), (LONG + 0.42, 2 * half / 3 - 0.05, 0.56), 0.04, 2)
        for k in range(rows):
            y = (k - (rows - 1) / 2) * ACROSS
            on_hatch = abs(y) < half
            for u in SIDES:
                for w in SIDES:
                    c = V((x + u * (LONG / 2 - 0.10), y + w * 1.13, HATCH))
                    f.box("steel", c - UP * 0.035, (0.20, 0.20, 0.075), 0.01, 1)
                    if not on_hatch:
                        f.box("coaming", (c.x, c.y, (DECK + HATCH) / 2 - 0.03), (0.26, 0.20, HATCH - DECK - 0.06), 0.02, 1)
                if not on_hatch:
                    beam("coaming", (x + u * (LONG / 2 - 0.10), y - 1.13, HATCH - 0.20), (x + u * (LONG / 2 - 0.10), y + 1.13, HATCH - 0.20), 0.18, 0.28)
            if not on_hatch:
                for w in SIDES:
                    beam("coaming", (x - LONG / 2 + 0.1, y + w * 1.13, HATCH - 0.22), (x + LONG / 2 - 0.1, y + w * 1.13, HATCH - 0.22), 0.16, 0.24)
        for side in SIDES:
            for u in (-4.2, 4.2):
                f.lathe("coaming", (x + u, side * (half + 0.9), DECK), (x + u, side * (half + 0.9), DECK + 0.75), [(0.16, 0), (0.16, 0.7), (0.30, 0.72), (0.30, 0.9), (0.10, 1)], 14)


def lashing_bridges():
    """a steel gallery across the ship in every gap between the stacks"""
    xs = [x for x, _, _ in BAYS]
    gaps = [(xs[0] - 6.9, 13), ((xs[0] + xs[1]) / 2, 13), *(((a + b) / 2, 13) for a, b in zip(xs[2:], xs[3:]))]
    for x, _ in gaps:
        for k in range(8):
            y = (k * 2 - 7) * ACROSS - (0.0)
            y = max(min(y, 16.02), -16.02)
            for u in (-0.46, 0.46):
                f.box("rail", (x + u, y, (DECK + WALKWAY + 1.15) / 2), (0.16, 0.16, WALKWAY + 1.15 - DECK), 0.015, 1)
            f.box("rail", (x, y, WALKWAY - 0.16), (0.92, 0.12, 0.16), 0.01, 1)
        f.box("grating", (x, 0, WALKWAY - 0.03), (0.86, 32.2, 0.05), 0.008, 1)
        for u in (-0.46, 0.46):
            for h, w in ((WALKWAY - 0.10, 0.20), (WALKWAY + 1.10, 0.10), (WALKWAY + 0.55, 0.05)):
                beam("rail", (x + u, -16.02, h), (x + u, 16.02, h), 0.08, w, 0.01)
        for side in SIDES:
            beam("rail", (x - 0.46, side * 16.02, WALKWAY + 1.10), (x + 0.46, side * 16.02, WALKWAY + 1.10), 0.06, 0.08, 0.01)
            beam("rail", (x - 0.46, side * 16.02, WALKWAY + 0.55), (x + 0.46, side * 16.02, WALKWAY + 0.55), 0.05, 0.05, 0.01)
            for a, b in ((-7, -5), (5, 7)):
                beam("rail", (x, a * ACROSS * side / 1.0 if abs(a) < 6.4 else side * math.copysign(16.02, a), DECK + 0.2), (x, b * ACROSS * side if abs(b) < 6.4 else side * math.copysign(16.02, b), WALKWAY - 0.3), 0.08, 0.08, 0.01)
            f.box("lamp", (x, side * 14.6, WALKWAY - 0.26), (0.5, 0.16, 0.07), 0.02, 1)


def level(k):
    return DECK + STOREY * k


def windows(x, ys, z, out, w=0.78, h=0.92, lit=0.4):
    for y in ys:
        with f.wall((x, y, z), UP.cross(V(out)), UP):
            f.surround("white", (0, 0, 0), w, h, 0.10, [(0.0, 0.0), (0.0, 0.05), (0.07, 0.05), (0.09, 0.0)], 4)
            f.prism("litglass" if R.random() < lit else "glass", [(p.x, p.y) for p, _ in f.rounded_path(w, h, 0.10, 4)], -0.02, 0.014, 0, 1)


def side_windows(xs, side, z, w=0.78, h=0.92, lit=0.4):
    for x in xs:
        with f.wall((x, side * HOUSE_HALF, z), (-side, 0, 0), UP):
            f.surround("white", (0, 0, 0), w, h, 0.10, [(0.0, 0.0), (0.0, 0.05), (0.07, 0.05), (0.09, 0.0)], 4)
            f.prism("litglass" if R.random() < lit else "glass", [(p.x, p.y) for p, _ in f.rounded_path(w, h, 0.10, 4)], -0.02, 0.014, 0, 1)


def block(mat, x0, x1, half, z0, z1, r=0.10):
    path = rounded([(x1, half, r), (x0, half, r), (x0, -half, r), (x1, -half, r)], 3)
    sheet(mat, [[V((*p, z)) for p in path] for z in (z0, z1)], ((x0 + x1) / 2, 0, (z0 + z1) / 2), closed=True)
    return path


def house():
    """the accommodation block: seven storeys under the bridge, balconies and stairs climbing its after side"""
    path = block("white", HOUSE_AFT, HOUSE_FORE, HOUSE_HALF, DECK - 0.05, BRIDGE - 0.05)
    for k in range(1, 8):
        z = level(k)
        swept("white", path, [(0.0, z - 0.10), (0.045, z - 0.08), (0.045, z + 0.04), (0.0, z + 0.06)], ((HOUSE_AFT + HOUSE_FORE) / 2, 0, z))
    for k in range(8):
        z = level(k) + 1.55
        if k >= 1:
            windows(HOUSE_FORE, [y for y in np.linspace(-11.4, 11.4, 13)], z, (1, 0, 0))
        for side in SIDES:
            side_windows([-50.4, -48.4, -46.4] if k else [-50.0, -46.2], side, z)
            windows(HOUSE_AFT, [side * 7.2, side * 9.2], z, (-1, 0, 0), 0.62, 0.72) if k < 8 else None
            door("white", (HOUSE_AFT, side * 11.6, level(k)), (-1, 0, 0))
    for side in SIDES:
        door("white", (-48.2, side * HOUSE_HALF, DECK), (0, side, 0))


def balconies():
    x0, x1 = HOUSE_AFT - LEDGE, HOUSE_AFT
    wells = lambda k: (6.55, 9.35) if k % 2 else (9.65, 12.45)
    for k in range(1, 9):
        z = level(k)
        for side in SIDES:
            low, high = wells(k)
            slab = lambda a, b, c, d: f.box("white", ((a + b) / 2, side * (c + d) / 2, z - 0.07), (b - a, d - c, 0.14), 0.02, 1)
            slab(x0 + 0.92, x1, CASING_HALF, HOUSE_HALF)
            slab(x0, x0 + 0.92, CASING_HALF, low)
            slab(x0, x0 + 0.92, high, HOUSE_HALF)
            edge = x0 + 0.06
            guard([V((edge, side * (CASING_HALF + 0.08), z)), V((edge, side * (HOUSE_HALF - 0.06), z)), V((x1 - 0.05 if k < 8 else x0 + 0.9, side * (HOUSE_HALF - 0.06), z))], 1.05, 3, 1.3)
            foot = side * (low if k % 2 else high)
            top = side * (high if k % 2 else low)
            guard([V((x0 + 0.96, foot, z)), V((x0 + 0.96, top, z))], 1.05, 3, 1.3)
            shut = high if k % 2 else low
            guard([V((x0 + 0.06, side * (shut + (0.04 if k % 2 else -0.04)), z)), V((x0 + 0.96, side * (shut + (0.04 if k % 2 else -0.04)), z))], 1.05, 3, 0.9)
            start, end = (high - 0.35, low) if k % 2 else (low + 0.35, high)
            stairs((x0 + 0.49, side * start, level(k - 1)), (x0 + 0.49, side * end, z), 0.76)
            for y in (CASING_HALF + 0.3, HOUSE_HALF - 0.12):
                beam("white", (x0 + 0.1, side * y, z - 0.18), (x1, side * y, z - 0.18), 0.10, 0.18)
                f.box("white", (x0 + 0.10, side * y, z - STOREY / 2 - 0.07), (0.12, 0.12, STOREY - 0.14), 0.01, 1)


SILL, HEAD, LEAN = BRIDGE + 1.05, BRIDGE + 2.35, 0.30
WHEELHOUSE_AFT, WHEELHOUSE_HALF, ROOF = -51.2, 9.4, BRIDGE + 2.95


def wheelhouse_seams():
    """the pillars between the bridge windows, as (x, y) at sill height from the starboard quarter round the front to port"""
    xs = np.linspace(WHEELHOUSE_AFT + 1.1, HOUSE_FORE, 6)
    ys = np.linspace(-WHEELHOUSE_HALF, WHEELHOUSE_HALF, 14)
    return [V((x, -WHEELHOUSE_HALF)) for x in xs] + [V((HOUSE_FORE, y)) for y in ys[1:-1]] + [V((x, WHEELHOUSE_HALF)) for x in xs[::-1]]


def bridge_front(p, h):
    """where the wheelhouse wall stands at a height; its front windows lean out over the deck"""
    return V((p.x + (LEAN * clamp((h - SILL) / (HEAD - SILL)) if p.x > HOUSE_FORE - 1e-4 else 0), p.y, h))


def bridge_shell():
    """the wheelhouse from outside, its windows left open for the inside to show, and the open wings"""
    seams = wheelhouse_seams()
    ref = (-47.5, 0, BRIDGE + 1.5)
    aft = [V((WHEELHOUSE_AFT, -WHEELHOUSE_HALF)), *seams, V((WHEELHOUSE_AFT, WHEELHOUSE_HALF))]
    sheet("white", [[bridge_front(p, h) for p in aft] for h in (BRIDGE - 0.05, SILL)], ref)
    sheet("white", [[bridge_front(p, h) for p in aft] for h in (HEAD, ROOF)], ref)
    for a, b in ((aft[0], aft[1]), (aft[-2], aft[-1])):
        sheet("white", [[V((*a, h)), V((*b, h))] for h in (SILL, HEAD)], ref)
    sheet("white", [[V((WHEELHOUSE_AFT, y, h)) for y in (-WHEELHOUSE_HALF, WHEELHOUSE_HALF)] for h in (BRIDGE - 0.05, ROOF)], ref)
    for p in seams:
        beam("white", bridge_front(p, SILL - 0.05), bridge_front(p, HEAD + 0.05), 0.11, 0.11, 0.02)
    for a, b in zip(seams, seams[1:]):
        q = [bridge_front(p, h) for p, h in ((a, SILL), (b, SILL), (b, HEAD), (a, HEAD))]
        q = [p + (sum(q, V((0, 0, 0))) / 4 - V(ref)).normalized() * 0.01 for p in q]
        n = (q[1] - q[0]).cross(q[3] - q[0])
        f.add("windscreen", q, [[0, 1, 2, 3] if n.dot(q[0] - V(ref)) > 0 else [3, 2, 1, 0]])
    brow = rounded([(HOUSE_FORE + 0.75, WHEELHOUSE_HALF + 0.35, 0.3), (WHEELHOUSE_AFT - 0.2, WHEELHOUSE_HALF + 0.35, 0.2), (WHEELHOUSE_AFT - 0.2, -WHEELHOUSE_HALF - 0.35, 0.2), (HOUSE_FORE + 0.75, -WHEELHOUSE_HALF - 0.35, 0.3)], 4)
    sheet("white", [[V((*p, h)) for p in brow] for h in (ROOF - 0.12, ROOF + 0.14)], ref, closed=True)
    flat("roof", brow, ROOF + 0.14)
    flat("white", brow, ROOF - 0.12, up=False)
    for side in SIDES:
        door("white", (WHEELHOUSE_AFT + 0.55, side * WHEELHOUSE_HALF, BRIDGE), (0, side, 0))
    wing()
    monkey_island(brow)


def wing():
    x0, x1 = WING_AFT - 1.6, HOUSE_FORE
    f.box("white", ((x0 + x1) / 2 + 0.03, 0, BRIDGE - 0.12), (x1 - x0 + 0.06, 2 * HOUSE_HALF + 0.08, 0.22), 0.03, 1)
    for side in SIDES:
        y0, y1 = HOUSE_HALF, WING
        f.box("white", ((WING_AFT + WING_FORE) / 2 , side * (y0 + y1) / 2, BRIDGE - 0.12), (WING_FORE - WING_AFT, y1 - y0, 0.22), 0.03, 1)
        for x in (WING_AFT + 0.4, WING_FORE - 0.4):
            wedge("white", [V((x + d, side * y, z)) for d in (-0.05, 0.05) for y, z in ((y0, BRIDGE - 0.2), (y1 - 0.3, BRIDGE - 0.2), (y0, BRIDGE - 3.2))])
        inner = WHEELHOUSE_HALF + 0.05
        screen = [V((HOUSE_FORE - 0.05, side * inner)), V((HOUSE_FORE - 0.05, side * (HOUSE_HALF - 0.1))), V((WING_FORE - 0.05, side * (HOUSE_HALF + 0.05))), V((WING_FORE - 0.05, side * (WING - 0.05))), V((WING_AFT + 0.05, side * (WING - 0.05)))]
        inside = [p + V((-0.05 if k < 4 else 0.05, -side * (0.05 if k > 1 else 0))) for k, p in enumerate(screen)]
        sheet("white", [[V((*p, h)) for p in screen] for h in (BRIDGE - 0.02, BRIDGE + 1.12)], (-48, 0, BRIDGE))
        sheet("white", [[V((*p, h)) for p in inside] for h in (BRIDGE - 0.02, BRIDGE + 1.12)], (-48, 0, BRIDGE), flip=True)
        f.tube("rail", [V((*p, BRIDGE + 1.15)) for p in screen], 0.055, 8)
        guard([V((WING_AFT + 0.05, side * (WING - 0.05), BRIDGE)), V((WING_AFT + 0.05, side * (HOUSE_HALF - 0.06), BRIDGE)), V((HOUSE_AFT - LEDGE + 0.9, side * (HOUSE_HALF - 0.06), BRIDGE))], 1.05, 3, 1.3)
        f.box("white", (-46.0, side * (WING - 0.55), BRIDGE + 0.55), (0.9, 0.5, 1.1), 0.05, 2)
        f.box("iron", (-46.0, side * (WING - 0.55), BRIDGE + 1.12), (0.8, 0.42, 0.06), 0.02, 1)
        f.box("navGreen" if side < 0 else "navRed", (-47.2, side * (WING + 0.12), BRIDGE + 0.62), (0.42, 0.22, 0.34), 0.05, 2)
        f.box("iron", (-47.45, side * (WING + 0.12), BRIDGE + 0.62), (0.05, 0.40, 0.50), 0.01, 1)
        f.lathe("iron", (-44.9, side * 15.4, BRIDGE + 1.15), (-44.9, side * 15.4, BRIDGE + 1.75), [(0.05, 0), (0.05, 0.5), (0.22, 0.55), (0.24, 0.9), (0.10, 1)], 18)


def monkey_island(brow):
    """the wheelhouse roof with its rail, compass, domes and radar mast"""
    top = ROOF + 0.14
    path = [p - m * 0.25 for p, m in zip(brow, outward(brow))]
    keep = [p for p in path]
    keep = keep + keep[:1]
    gap = [k for k, p in enumerate(keep) if p.x < WHEELHOUSE_AFT + 0.2 and p.y > 0]
    guard([V((*p, top)) for p in keep], 1.05, 3, 1.5)
    ladder((WHEELHOUSE_AFT - 0.42, 3.2, BRIDGE), top + 1.05, (-1, 0, 0))
    f.lathe("white", (-45.6, 0, top), (-45.6, 0, top + 1.35), [(0.22, 0), (0.20, 0.7), (0.26, 0.8), (0.22, 0.95), (0.08, 1)], 20)
    for y, r in ((6.3, 0.95), (-6.3, 0.95), (7.9, 0.45), (-7.7, 0.55)):
        f.lathe("white", (-49.2, y, top), (-49.2, y, top + 0.7 + 2.0 * r), [(0.16, 0), (0.16, 0.7 / (0.7 + 2 * r) * 0.8), *((r * math.cos(a), (0.7 + r + r * math.sin(a)) / (0.7 + 2 * r)) for a in np.linspace(-1.2, 1.5, 12))], 28)
    foot = V((-48.6, 0, top))
    for u, w in ((-0.9, -0.9), (-0.9, 0.9), (0.9, -0.9), (0.9, 0.9)):
        f.tube("white", [foot + V((u, w, 0)), foot + V((u * 0.35, w * 0.35, 8.6))], 0.10, 10)
    for h in (1.5, 3.0, 4.5, 6.0, 7.4):
        s = lerp(0.9, 0.315, h / 8.6)
        t = lerp(0.9, 0.315, max(h - 1.5, 0) / 8.6)
        ring = [foot + V((u * s, w * s, h)) for u, w in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
        f.tube("white", ring, 0.045, 6, closed=True)
        under = [foot + V((u * t, w * t, max(h - 1.5, 0))) for u, w in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
        for k in range(4):
            f.tube("white", [under[k], ring[(k + 1) % 4]], 0.032, 5)
    for h, long, out in ((4.7, 2.5, 1.35), (6.9, 1.9, 1.15)):
        f.box("white", foot + V((out - 0.35, 0, h)), (1.5, 0.9, 0.10), 0.02, 1)
        f.lathe("white", foot + V((out, 0, h)), foot + V((out, 0, h + 0.48)), [(0.24, 0), (0.24, 0.6), (0.14, 0.7), (0.14, 1)], 16)
        f.box("white", foot + V((out, 0, h + 0.58)), (0.24, 2 * long, 0.24), 0.05, 2)
    f.tube("white", [foot + V((0, -2.7, 8.3)), foot + V((0, 2.7, 8.3))], 0.07, 8)
    f.lathe("white", foot + UP * 8.5, foot + UP * 12.4, [(0.14, 0), (0.09, 0.6), (0.05, 1)], 12)
    for y in (-2.6, -1.3, 1.3, 2.6):
        f.tube("wire", [foot + V((0, y, 8.3)), foot + V((0, y, 10.6 if abs(y) > 2 else 9.6))], 0.022, 6)
    f.lathe("lamp", foot + UP * 9.9 + V((0.16, 0, 0)), foot + UP * 10.15 + V((0.16, 0, 0)), [(0.10, 0), (0.12, 0.5), (0.08, 1)], 14)
    ladder(foot + V((-0.95, 0, 0)), top + 4.6, (-1, 0, 0))


def funnel():
    """the engine casing behind the house and the funnel on it"""
    path = block("white", CASING_AFT, HOUSE_AFT + 0.05, CASING_HALF, DECK - 0.05, CASING_TOP)
    flat("roof", path, CASING_TOP)
    guard([V((x, y, CASING_TOP)) for x, y in ((HOUSE_AFT - 0.1, 5.25), (CASING_AFT + 0.12, 5.25), (CASING_AFT + 0.12, -5.25), (HOUSE_AFT - 0.1, -5.25))], 1.05, 3, 1.5)
    for side in SIDES:
        for k in range(2, 9, 2):
            with f.wall((-55.6, side * CASING_HALF, level(k) + 1.0), (-side, 0, 0), UP):
                f.surround("white", (0, 0, 0), 2.4, 1.5, 0.05, [(0, 0), (0, 0.08), (0.07, 0.08), (0.07, 0)], 2)
                for h in np.linspace(-0.66, 0.66, 9):
                    f.box("steel", (0, h, 0.03), (2.36, 0.05, 0.09), 0.01, 1)
                f.box("iron", (0, 0, -0.005), (2.38, 1.48, 0.02), 0.005, 1)
    c = V((-55.3, 0))
    oval = lambda lx, ly, n=48: [V((c.x + lx * math.copysign(abs(math.cos(a)) ** 0.72, math.cos(a)), ly * math.copysign(abs(math.sin(a)) ** 0.72, math.sin(a)))) for a in np.linspace(0, math.tau, n, endpoint=False)]
    steps = [("funnel", CASING_TOP - 0.05, 1.0), ("funnel", 36.6, 1.0), ("band", 36.6, 1.0), ("band", 39.6, 0.98), ("funnel", 39.6, 0.98), ("funnel", 41.6, 0.965), ("soot", 41.6, 0.965), ("soot", FUNNEL_TOP - 0.7, 0.95), ("soot", FUNNEL_TOP - 0.9, 0.80)]
    sheet(lambda i: steps[i][0], [[V((*(c + (p - c) * s), z)) for p in oval(2.35, 3.5)] for _, z, s in steps], (c.x, 0, 38), closed=True)
    f.add("soot", [V((*(c + (p - c) * 0.80), FUNNEL_TOP - 0.9)) for p in oval(2.35, 3.5)], [list(range(48))])
    for x, y, r, h in ((0.5, 0, 0.62, 1.3), (-0.8, 1.15, 0.30, 1.0), (-0.8, -1.15, 0.30, 1.0), (0.6, 1.7, 0.24, 0.8), (0.6, -1.7, 0.24, 0.8)):
        f.lathe("soot", (c.x + x, y, FUNNEL_TOP - 1.0), (c.x + x - 0.18, y, FUNNEL_TOP + h - 0.6), [(r, 0), (r, 1), (r * 0.86, 1), (r * 0.86, 0.5), (0.01, 0.5)], 22)
    for side in SIDES:
        with f.wall((c.x, side * 3.52, 38.1), (-side, 0, 0), UP):
            for a, b in (((-1.35, 0.45), (0.05, -0.55)), ((0.05, -0.55), (1.35, 0.45)), ((-0.62, 0.62), (0.05, 0.02)), ((0.05, 0.02), (0.62, 0.62))):
                f.prism("white", [(a[0], a[1] + 0.17), (a[0], a[1] - 0.17), (b[0], b[1] - 0.17), (b[0], b[1] + 0.17)], -0.60, 0.03, 0, 1)
    ladder((c.x + 2.62, 0, CASING_TOP), 41.0, (1, 0, 0), caged=True)


def bitts(x, y, z, turn=0):
    with f.turned((x, y, z), "Z", turn):
        f.box("iron", (0, 0, 0.06), (1.9, 0.72, 0.12), 0.03, 1)
        for d in (-0.55, 0.55):
            f.lathe("iron", (d, 0, 0.10), (d, 0, 0.92), [(0.24, 0), (0.22, 0.1), (0.22, 0.8), (0.29, 0.86), (0.29, 0.96), (0.22, 1)], 18)


def winch(x, y, z, turn=0):
    with f.turned((x, y, z), "Z", turn):
        for d in (-1.35, -0.25, 1.35):
            f.box("roof", (0, d, 0.62), (1.25, 0.10, 1.24), 0.05, 2)
        for a, b, mat in ((-1.3, -0.3, "rope"), (-0.2, 1.3, "rope")):
            f.lathe("roof", (0, a, 0.86), (0, b, 0.86), [(0.72, 0), (0.72, 0.05), (0.30, 0.06), (0.30, 0.94), (0.72, 0.95), (0.72, 1)], 28)
            f.lathe(mat, (0, a + 0.07, 0.86), (0, b - 0.07, 0.86), [(0.56, 0), (0.58, 0.1), (0.55, 0.3), (0.58, 0.6), (0.56, 1)], 28)
        f.lathe("steel", (0, 1.40, 0.86), (0, 2.05, 0.86), [(0.36, 0), (0.24, 0.35), (0.24, 0.65), (0.38, 1)], 24)
        f.box("roof", (0.1, -1.85, 0.72), (0.95, 0.9, 1.05), 0.10, 2)
        f.lathe("roof", (0.1, -2.25, 0.9), (0.1, -3.0, 0.9), [(0.34, 0), (0.34, 0.9), (0.26, 1)], 20)
        f.box("roof", (0, -0.3, 0.05), (1.6, 5.4, 0.12), 0.03, 1)


def fairlead(x, y, z, turn):
    with f.turned((x, y, z), "Z", turn):
        f.box("iron", (0, 0, 0.07), (1.7, 0.5, 0.14), 0.02, 1)
        for d in (-0.6, 0, 0.6):
            f.lathe("steel", (d, 0, 0.12), (d, 0, 0.62), [(0.20, 0), (0.15, 0.2), (0.15, 0.7), (0.21, 0.9), (0.18, 1)], 16)


def foredeck():
    z = FORECASTLE
    sheet("coaming", [[V((86.0 + 1.9 * (1 - abs(y) / 12.6) + 0.3 * h, y, z + 2.5 * h)) for y in np.linspace(-12.6, 12.6, 9)] for h in (0, 1)], (60, 0, z))
    sheet("coaming", [[V((85.95 + 1.9 * (1 - abs(y) / 12.6) + 0.3 * h, y, z + 2.5 * h)) for y in np.linspace(-12.6, 12.6, 9)] for h in (0, 1)], (120, 0, z))
    f.tube("coaming", [V((86.27 + 1.9 * (1 - abs(y) / 12.6), y, z + 2.5)) for y in np.linspace(-12.6, 12.6, 9)], 0.07, 8)
    for y in np.linspace(-11, 11, 9):
        x = 85.95 + 1.9 * (1 - abs(y) / 12.6)
        wedge("coaming", [V((x + a, y + d, z + h)) for d in (-0.03, 0.03) for a, h in ((0, 0), (-1.3, 0), (0.24, 2.2))])
    for side in SIDES:
        with f.turned((92.0, side * 4.4, z), "Z", 0):
            f.box("roof", (0, 0, 0.08), (2.6, 3.4, 0.16), 0.04, 1)
            for d in (-1.2, 1.2):
                f.box("roof", (0, d, 0.85), (1.7, 0.16, 1.6), 0.10, 2)
            f.lathe("steel", (0, -0.55, 1.05), (0, 0.55, 1.05), [(0.82, 0), (0.82, 0.12), (0.55, 0.2), (0.55, 0.8), (0.82, 0.88), (0.82, 1)], 26)
            f.lathe("rope", (0, side * 1.35, 1.05), (0, side * 2.6, 1.05), [(0.70, 0), (0.52, 0.04), (0.55, 0.5), (0.52, 0.96), (0.70, 1)], 26)
            f.box("roof", (-1.1, 0, 0.8), (0.9, 1.3, 1.3), 0.12, 2)
        chain = [V((92.9, side * 4.4, z + 1.35)), V((94.2, side * 4.45, z + 0.62)), V((95.2, side * 4.5, z + 0.14))]
        for k in range(11):
            t = k / 10
            p = chain[0].lerp(chain[1], t * 2) if t < 0.5 else chain[1].lerp(chain[2], t * 2 - 1)
            f.torus("iron", p, (0, 1, 0) if k % 2 else (0.3, 0, 1), 0.15, 0.045, 12, 6, 1.5 if k % 2 else 1)
        f.lathe("iron", (95.2, side * 4.5, z - 0.02), (95.2, side * 4.5, z + 0.22), [(0.42, 0), (0.42, 0.6), (0.30, 1), (0.26, 0.4), (0.02, 0.35)], 24)
        bitts(96.6, side * 3.6, z, 62 * side)
        bitts(89.6, side * 9.6, z, 74 * -side)
        fairlead(98.3, side * 4.1, z, -58 * side)
        for x, y in ((88.6, 6.4), (97.4, 1.2)):
            f.lathe("coaming", (x, side * y, z), (x, side * y, z + 0.95), [(0.16, 0), (0.16, 0.7), (0.32, 0.72), (0.32, 0.92), (0.10, 1)], 16)
    mast = V((89.7, 0, z))
    f.lathe("white", mast, mast + UP * 11.5, [(0.34, 0), (0.30, 0.3), (0.16, 1)], 20)
    f.box("white", mast + V((0.25, 0, 9.3)), (1.3, 1.5, 0.08), 0.02, 1)
    guard([mast + V(p) for p in ((-0.35, -0.7, 9.34), (0.85, -0.7, 9.34), (0.85, 0.7, 9.34), (-0.35, 0.7, 9.34))], 0.95, 2, 0.8)
    ladder(mast + V((-0.55, 0, 0)), z + 9.34, (-1, 0, 0), caged=True)
    f.lathe("lamp", mast + UP * 11.5, mast + UP * 11.85, [(0.12, 0), (0.15, 0.4), (0.10, 0.9), (0.02, 1)], 16)
    f.tube("white", [mast + V((0, -1.3, 10.6)), mast + V((0, 1.3, 10.6))], 0.05, 8)


def anchors():
    for side in SIDES:
        x, z = 92.6, 6.9
        p = lambda a, h: V((a, side * breadth(a, h), h))
        right, up = (p(x - side * 0.4, z) - p(x + side * 0.4, z)).normalized(), (p(x, z + 0.4) - p(x, z - 0.4)).normalized()
        out = right.cross(up).normalized()
        with f.wall(p(x, z), right, out.cross(right)):
            f.lathe("hull", (0, 0.6, -0.3), (0, 0.6, 0.30), [(1.30, 0), (1.30, 0.6), (1.10, 1), (0.85, 0.95), (0.80, 0.3)], 36)
            f.lathe("iron", (0, 0.6, -0.1), (0, 0.6, 0.05), [(0.82, 0), (0.82, 1), (0.01, 1)], 28)
            f.box("iron", (0, -0.35, 0.42), (0.34, 2.3, 0.34), 0.06, 2)
            f.box("iron", (0, -1.55, 0.46), (1.9, 0.62, 0.62), 0.16, 4)
            for d in SIDES:
                f.prism("iron", [(d * 0.62, -1.55), (d * 1.02, -1.50), (d * 1.10, -0.3), (d * 0.86, 0.35), (d * 0.66, -0.35)], 0.30, 0.56, 0.06, 2)


def afterdeck():
    z = DECK
    for side in SIDES:
        winch(-94.0, side * 9.2, z, 0 if side > 0 else 180)
        bitts(-100.4, side * 11.2, z, 0)
        bitts(-90.6, side * 14.2, z, 0)
        fairlead(-102.6, side * 11.2, z, 0)
        fairlead(-102.6, side * 6.4, z, 0)
        for x in (-89.2, -98.0):
            f.lathe("coaming", (x, side * 6.2, z), (x, side * 6.2, z + 0.95), [(0.16, 0), (0.16, 0.7), (0.32, 0.72), (0.32, 0.92), (0.10, 1)], 16)


FALL_TOP, FALL_FOOT, FALL_HALF = V((-92.3, 0, 16.1)), V((-105.3, 0, 9.95)), 0.82


def lifeboat():
    """an enclosed boat on its slide over the stern, with the platform it is boarded from"""
    way = (FALL_FOOT - FALL_TOP).normalized()
    over = V((0, 1, 0)).cross(way)
    over = over if over.z > 0 else -over
    for s in SIDES:
        side = V((0, s * FALL_HALF, 0))
        beam("orange", FALL_TOP + side, FALL_FOOT + side, 0.26, 0.42)
        for t in (0.04, 0.33, 0.62, 0.86):
            p = FALL_TOP.lerp(FALL_FOOT, t) + side
            beam("white", (p.x, p.y, DECK), (p.x, p.y, p.z - 0.15), 0.26, 0.26)
        for a, b in ((0.04, 0.33), (0.33, 0.62), (0.62, 0.86)):
            p, q = FALL_TOP.lerp(FALL_FOOT, a) + side, FALL_TOP.lerp(FALL_FOOT, b) + side
            f.tube("white", [V((p.x, p.y, DECK + 0.1)), q - UP * 0.2], 0.09, 8)
    for t in (0.04, 0.33, 0.62, 0.86, 0.985):
        p = FALL_TOP.lerp(FALL_FOOT, t)
        beam("white", (p.x, -FALL_HALF, p.z - 0.3), (p.x, FALL_HALF, p.z - 0.3), 0.18, 0.22)
        if DECK + 1.2 < p.z - 2:
            f.tube("white", [V((p.x, -FALL_HALF, DECK + 0.1)), V((p.x, FALL_HALF, p.z - 0.4))], 0.07, 8)
            f.tube("white", [V((p.x, FALL_HALF, DECK + 0.1)), V((p.x, -FALL_HALF, p.z - 0.4))], 0.07, 8)
    middle = FALL_TOP + way * 5.05 + over * 1.56
    with f.wall(middle, way, over):
        free_fall_boat.lifeboat(lettering_on, 0.21 - 1.56, FALL_HALF)
        hold = V((-4.92, -1.18, 0))
        f.box("steel", hold + V((0, -0.10, 0)), (0.30, 0.44, 0.34), 0.03, 2)
        f.lathe("yellow", hold + V((0.0, 0.0, -0.30)), hold + V((0.0, 0.0, 0.30)), [(0.05, 0), (0.05, 1)], 16)
        f.tube("steel", [hold + V((0.10, 0.02, 0)), hold + V((0.30, 0.14, 0)), hold + V((0.42, 0.34, 0)), hold + V((0.36, 0.44, 0))], 0.035, 10)
        f.lathe("steel", hold + V((-0.1, -0.12, 0.17)), hold + V((-0.1, -0.12, 0.40)), [(0.05, 0), (0.05, 0.7), (0.03, 0.75), (0.03, 1)], 14)
    for s in SIDES:
        side = V((0, s * FALL_HALF, 0))
        for d in (-0.21, 0.21):
            beam("orange", FALL_TOP + side + over * d, FALL_FOOT + side + over * d, 0.34, 0.035, 0.01)
        for t in (0.04, 0.33, 0.62, 0.86):
            p = FALL_TOP.lerp(FALL_FOOT, t) + side
            f.box("white", (p.x, p.y, DECK + 0.02), (0.52, 0.52, 0.04), 0.01, 1)
            for a in SIDES:
                for b in SIDES:
                    f.lathe("steel", (p.x + 0.20 * a, p.y + 0.20 * b, DECK + 0.03), (p.x + 0.20 * a, p.y + 0.20 * b, DECK + 0.08), [(0.035, 0), (0.035, 0.7), (0.018, 0.75), (0.018, 1)], 6)
        f.box("iron", FALL_FOOT + side + over * 0.0, (0.12, 0.30, 0.46), 0.03, 2)
    top = FALL_TOP + way * 0.7
    beam("steel", top - V((0, FALL_HALF, 0)), top + V((0, FALL_HALF, 0)), 0.18, 0.22)
    level_, x0, x1, half = 16.05, -91.9, -89.9, 2.2
    f.box("grating", ((x0 + x1) / 2, 0, level_ - 0.05), (x1 - x0, 2 * half, 0.10), 0.02, 1)
    for x in (x0 + 0.1, x1 - 0.1):
        for y in (-half + 0.1, half - 0.1):
            f.box("white", (x, y, (DECK + level_) / 2 - 0.05), (0.18, 0.18, level_ - DECK - 0.1), 0.015, 1)
    for x in (x0 + 0.1, x1 - 0.1):
        beam("white", (x, -half, level_ - 0.2), (x, half, level_ - 0.2), 0.14, 0.2)
    guard([V((x1 - 0.05, half - 1.05, level_)), V((x1 - 0.05, -half + 0.05, level_)), V((x0 + 0.05, -half + 0.05, level_)), V((x0 + 0.05, -0.75, level_))], 1.05)
    guard([V((x0 + 0.05, 0.75, level_)), V((x0 + 0.05, half - 0.05, level_)), V((x1 - 0.98, half - 0.05, level_))], 1.05)
    half_way = (DECK + level_) / 2
    stairs((x1 - 0.5, half + 7.0, DECK), (x1 - 0.5, half + 4.1, half_way), 0.8)
    stairs((x1 - 0.5, half + 2.9, half_way), (x1 - 0.5, half, level_), 0.8)
    f.box("grating", (x1 - 0.5, half + 3.5, half_way - 0.05), (0.95, 1.3, 0.10), 0.02, 1)
    for x in (x1 - 0.92, x1 - 0.08):
        for y in (half + 2.95, half + 4.05):
            f.box("white", (x, y, (DECK + half_way) / 2 - 0.05), (0.12, 0.12, half_way - DECK - 0.1), 0.01, 1)
        guard([V((x, half + 2.95, half_way)), V((x, half + 4.05, half_way))], 1.05, 3, 1.1)


def deck_fittings():
    """fire mains, ventilators, life rings, rafts and the stores crane"""
    for side in SIDES:
        for y, h, r, mat in ((13.98, 0.55, 0.085, "band"), (13.98, 0.85, 0.055, "steel"), (13.98, 1.10, 0.055, "steel")):
            f.tube(mat, [V((x, side * y, DECK + h)) for x in stations(-42.6, 66.2, 12)], r, 8)
            f.tube(mat, [V((x, side * y, DECK + h)) for x in stations(-85.4, -59.8, 12)], r, 8)
        for x in stations(-42, 66, 4.0) + stations(-85, -60, 4.0):
            f.box("coaming", (x, side * 13.98, DECK + 0.6), (0.07, 0.10, 1.2), 0.01, 1)
        for x in (-41.6, 27.0, 80.0, -88.0):
            y = side * (breadth(x, DECK) - 0.10)
            with f.wall((x, y - side * 0.13, DECK + 0.72), (-side, 0, 0), UP):
                f.torus("orange", (0, 0, 0), (0, 0, 1), 0.30, 0.065, 28, 10)
                for a in range(4):
                    t = math.tau * (a + 0.5) / 4
                    f.lathe("white", (0.30 * math.cos(t) - 0.05 * math.sin(t), 0.30 * math.sin(t) + 0.05 * math.cos(t), 0), (0.30 * math.cos(t) + 0.05 * math.sin(t), 0.30 * math.sin(t) - 0.05 * math.cos(t), 0), [(0.071, 0), (0.071, 1)], 12)
        for x in (-56.6, -55.0):
            f.lathe("white", (x - 0.62, side * 15.1, DECK + 0.75), (x + 0.62, side * 15.1, DECK + 0.75), [(0.02, 0), (0.24, 0.04), (0.34, 0.16), (0.34, 0.84), (0.24, 0.96), (0.02, 1)], 22)
            for d in (-0.38, 0.38):
                f.box("steel", (x + d, side * 15.1, DECK + 0.22), (0.08, 0.62, 0.44), 0.01, 1)
                f.torus("iron", (x + d, side * 15.1, DECK + 0.75), (1, 0, 0), 0.345, 0.012, 24, 5)
        crane = V((-56.6, side * 9.6, DECK))
        f.lathe("white", crane, crane + UP * 5.2, [(0.42, 0), (0.42, 0.9), (0.55, 0.92), (0.55, 1)], 20)
        f.box("white", crane + V((0.1, 0, 5.8)), (1.1, 0.9, 1.2), 0.08, 2)
        beam("white", crane + V((0.0, side * 0.3, 6.1)), crane + V((0.0, side * 4.9, 7.2)), 0.36, 0.44, 0.05)
        f.tube("iron", [crane + V((0.0, side * 0.4, 5.5)), crane + V((0.0, side * 2.3, 6.45))], 0.09, 10)
        hook = crane + V((0.0, side * 4.75, 6.95))
        f.tube("wire", [hook, hook - UP * 1.6], 0.018, 5)
        f.lathe("yellow", hook - UP * 1.6, hook - UP * 2.05, [(0.03, 0), (0.13, 0.2), (0.13, 0.7), (0.04, 1)], 12)
    for x, y in ((HOUSE_FORE + 0.02, 0),):
        for s in SIDES:
            door("white", (x, s * 9.0, DECK), (1, 0, 0))


def running_gear():
    hub = V((POST - 1.0, 0, -6.2))
    f.lathe("boot", hub + V((8, 0, 0)), hub, [(1.3, 0), (0.85, 0.7), (0.62, 1)], 24)
    f.lathe("bronze", hub + V((0.2, 0, 0)), hub - V((1.5, 0, 0)), [(0.62, 0), (0.66, 0.3), (0.55, 0.6), (0.3, 0.88), (0.02, 1)], 18)
    for k in range(5):
        a = math.tau * k / 5
        out, across = V((0, math.cos(a), math.sin(a))), V((0, -math.sin(a), math.cos(a)))
        rows = []
        for t in np.linspace(0.16, 1, 9):
            chord, pitch = 3.6 * 0.30 * math.sin(math.pi * min(t * 0.93 + 0.05, 1)) ** 0.6 + 0.02, math.atan2(1.0, 2.2 * t + 0.25)
            blade = across * math.cos(pitch) + V((1, 0, 0)) * math.sin(pitch)
            rows.append([hub - V((0.6, 0, 0)) + out * (3.6 * t) + blade * (chord * s) for s in (-1, 0, 1)])
        for d in SIDES:
            sheet("bronze", rows, hub + V((d * 40, 0, 0)))
    with f.wall((POST - 3.2, 0, 0), (1, 0, 0), UP):
        f.prism("boot", [(-3.0, -9.6), (1.0, -9.6), (1.3, -1.2), (-3.0, -1.6)], -0.45, 0.45, 0.3, 3)


FLOODS = [(HOUSE_FORE + 0.25, 12.2, 29.6), (HOUSE_FORE + 0.25, 4.2, 29.6), (HOUSE_AFT - 0.2, 12.4, 27.6), (CASING_AFT - 0.1, 3.6, 31.6)]


def lamps():
    for x, y, z in FLOODS:
        for side in SIDES:
            f.box("steel", (x, side * y, z + 0.12), (0.34, 0.5, 0.14), 0.03, 1)
            f.box("lamp", (x, side * y, z), (0.30, 0.44, 0.12), 0.03, 2)
    f.lathe("white", (-103.3, 0, DECK), (-103.3, 0, DECK + 1.5), [(0.06, 0), (0.05, 1)], 10)
    f.lathe("lamp", (-103.3, 0, DECK + 1.5), (-103.3, 0, DECK + 1.75), [(0.10, 0), (0.12, 0.5), (0.05, 1)], 14)
    for k in range(8):
        for side in SIDES:
            f.lathe("lamp", (HOUSE_AFT, side * 10.5, level(k) + 2.30), (HOUSE_AFT - 0.16, side * 10.5, level(k) + 2.30), [(0.10, 0), (0.11, 0.6), (0.06, 1)], 14)


VIEWS = {
    "whole": ((165, 150, 70), (0, 0, 12), 40), "bow": ((150, 46, 26), (78, 0, 10), 40), "stern": ((-165, 60, 40), (-75, 0, 14), 42), "house": ((-86, 34, 40), (-52, 0, 24), 34), "balcony": ((-68, 16, 24), (-52.5, 9, 20), 30), "front": ((-14, 14, 42), (-46, 0, 29), 32),
    "deck": ((22, 0.5, 26), (60, -2, 9), 28), "foredeck": ((78, 12, 24), (93, -1, 11), 32), "passage": ((-40, 14.9, 10.3), (0, 14.9, 9.9), 24), "afterdeck": ((-112, 18, 24), (-94, 0, 12), 36), "boat": ((-109, 13, 18), (-98, 0, 13), 34), "slide": ((-98, 24, 12.5), (-98, 0, 13), 36), "door": ((-86, 5, 23), (-95, 0, 15), 34), "side": ((0, 210, 20), (0, 0, 12), 36), "bridge": ((-86, 3, 26), (-60, 0, 14), 26),
}
PARTS = (hull, names, decks, holds, lashing_bridges, house, balconies, bridge_shell, funnel, foredeck, anchors, afterdeck, lifeboat, deck_fittings, running_gear, lamps)


def cargo():
    """plain boxes standing in for the containers, which the viewer draws itself"""
    for x, tiers, rows in BAYS:
        for k in range(rows):
            for t in range(tiers - R.choice((0, 0, 1))):
                f.box(R.choice(("boot", "roof", "band", "steel", "funnel")), (x, (k - (rows - 1) / 2) * ACROSS, HATCH + TALL * (t + 0.5)), (LONG, 2.438, TALL - 0.01), 0.03, 1)


def picture_it(names):
    assemble("freighter", PARTS + (cargo,), COLOURS, {})
    use_gpu(24)
    scene = bpy.context.scene
    scene.view_settings.view_transform = "AgX"
    scene.world = bpy.data.worlds.new("sky")
    scene.world.use_nodes = True
    scene.world.node_tree.nodes["Background"].inputs[0].default_value = (0.55, 0.70, 0.88, 1)
    scene.world.node_tree.nodes["Background"].inputs[1].default_value = 0.8
    sun = bpy.data.objects.new("sun", bpy.data.lights.new("sun", "SUN"))
    sun.data.energy, sun.data.angle, sun.rotation_euler = 4.5, 0.01, (-0.75, 0.45, 0.25)
    scene.collection.objects.link(sun)
    bpy.ops.mesh.primitive_plane_add(size=2400)
    bpy.context.object.data.materials.append(material("sea", (0.004, 0.022, 0.034), 0.15))
    for name in names:
        look(f"fr-{name}", *VIEWS[name], (1200, 800), 0.5)


if __name__ == "__main__":
    mode = sys.argv[sys.argv.index("--") + 1]
    if mode == "look":
        picture_it(sys.argv[sys.argv.index("--") + 2:] or list(VIEWS))
    else:
        room.walls = {}
        bake("freighter", PARTS, mode, {}, [], COLOURS, {})
