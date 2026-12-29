"""Builds the cruise ship and writes /tmp/lv1/cruise-raw.glb and /tmp/lv1/cruise_light.npy.
x runs forward, y to port, z up from the waterline, in metres.
Run: blender -b --factory-startup --python cruise.py -- look|draft|final [views]"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from freighter import UP, beam, door, guard, stairs, stations
from motoryacht_kit import *
from cruise_lines import *
from room_bake import assemble, bake, look

WHITE, DARK = (0.80, 0.81, 0.81), (0.018, 0.024, 0.03)
COLOURS = {
    "hull": (WHITE, 0.35), "boot": ((0.02, 0.07, 0.14), 0.55), "white": (WHITE, 0.4), "cabin": ((0.72, 0.70, 0.66), 0.5), "divider": ((0.78, 0.79, 0.79), 0.45), "deck": ((0.33, 0.22, 0.13), 0.7), "green": ((0.05, 0.20, 0.13), 0.8), "court": ((0.03, 0.12, 0.27), 0.7), "track": ((0.30, 0.07, 0.04), 0.8),
    "roof": ((0.52, 0.54, 0.55), 0.7), "glass": (DARK, 0.05), "litglass": ((0.30, 0.22, 0.12), 0.1), "pane": (DARK, 0.05), "litpane": ((0.30, 0.22, 0.12), 0.1), "trim": (WHITE, 0.4), "seam": ((0.3, 0.31, 0.32), 0.5), "tinted": ((0.03, 0.07, 0.09), 0.05), "railglass": ((0.45, 0.62, 0.66), 0.05), "dome": ((0.40, 0.55, 0.60), 0.05), "windscreen": ((0.6, 0.65, 0.65), 0.02),
    "steel": ((0.45, 0.46, 0.46), 0.4), "rail": (WHITE, 0.4), "iron": ((0.05, 0.05, 0.055), 0.5), "funnel": ((0.02, 0.08, 0.17), 0.4), "soot": ((0.012, 0.012, 0.012), 0.7), "bronze": ((0.42, 0.24, 0.07), 0.3, 1.0), "letters": ((0.015, 0.07, 0.15), 0.4), "gold": ((0.65, 0.42, 0.10), 0.4),
    "orange": ((0.75, 0.21, 0.03), 0.4), "yellow": ((0.80, 0.52, 0.05), 0.35), "aqua": ((0.02, 0.45, 0.48), 0.35), "coral": ((0.75, 0.12, 0.08), 0.35), "tile": ((0.10, 0.50, 0.58), 0.3), "coping": ((0.62, 0.60, 0.54), 0.6), "chair": ((0.10, 0.25, 0.38), 0.8), "table": ((0.55, 0.56, 0.56), 0.5),
    "paint": (WHITE, 0.6), "navRed": ((0.6, 0.02, 0.01), 0.3), "navGreen": ((0.02, 0.45, 0.1), 0.3), "lamp": ((1.0, 0.9, 0.75), 0.5), "wire": ((0.05, 0.05, 0.05), 0.5), "screen": ((0.01, 0.01, 0.012), 0.2), "plant": ((0.03, 0.13, 0.03), 0.8), "soffit": ((0.70, 0.71, 0.71), 0.6), "grating": ((0.30, 0.31, 0.32), 0.6),
}
SIDES = (1, -1)
PITCH, CABIN_WALL, SLAB = 2.9, HALF - 1.95, 0.26
FUNNEL = (-73.0, 50.2, 65.0)
POOLS = [(43.0, 0.0, 15.0, 8.6), (15.0, 0.0, 13.0, 8.0), (-112.6, 0.0, 8.6, 12.0)]
TUBS = [(29.0, 9.0), (29.0, -9.0), (29.0, 4.6), (29.0, -4.6)]
GALLERY = (-14.0, 60.0, 12.6)
DEEP = 1.7


def quad(mat, a, b, c, d, facing):
    """a flat four-cornered sheet seen from the side `facing` points to"""
    a, b, c, d = map(V, (a, b, c, d))
    n = (b - a).cross(c - a)
    f.add(mat, [a, b, c, d], [[0, 1, 2, 3] if n.dot(V(facing)) > 0 else [3, 2, 1, 0]])


def block(mat, low, high, open_=""):
    """a square-edged box without the faces named in `open_`"""
    (x0, y0, z0), (x1, y1, z1) = low, high
    x0, x1, y0, y1, z0, z1 = min(x0, x1), max(x0, x1), min(y0, y1), max(y0, y1), min(z0, z1), max(z0, z1)
    p = [V((x, y, z)) for z in (z0, z1) for x, y in ((x0, y0), (x1, y0), (x1, y1), (x0, y1))]
    faces = {"b": [3, 2, 1, 0], "t": [4, 5, 6, 7], "s": [0, 1, 5, 4], "f": [1, 2, 6, 5], "p": [2, 3, 7, 6], "a": [3, 0, 4, 7]}
    f.add(mat, p, [q for name, q in faces.items() if name not in open_])


def outline(z, aft, inset=0.0, r=4.0, steps=26):
    """a deck's edge from its after end round the front and back, as (x, y) points running anticlockwise from port aft"""
    fore = front(z) - inset
    bend = [SHOULDER + (fore - SHOULDER) * math.sin(math.pi / 2 * t) for t in np.linspace(0, 1, steps)]
    port = [V((aft + r - r * math.sin(a), HALF - inset - r + r * math.cos(a))) for a in np.linspace(math.pi / 2, 0, 6)]
    port += [V((x, HALF - inset)) for x in np.arange(aft + r + 8, SHOULDER - 4, 8)]
    port += [V((x, max(HALF - inset, 0.1) * max(1 - ((x - SHOULDER) / (fore - SHOULDER)) ** 2.5, 0) ** 0.4)) for x in bend]
    return port + [V((p.x, -p.y)) for p in port[-2::-1]]


def after_end(k):
    return -145.5 + 3.3 * k


def band(mat, path, low, high, ref, flip=False):
    sheet(mat, [[V((p.x, p.y, z)) for p in path] for z in (low, high)], ref, flip)


def slab_deck(path, top, mat="deck", thick=SLAB, holes=(), edge="white"):
    plate(mat, [tuple(p) for p in path], top, holes)
    plate("soffit", [tuple(p) for p in path], top - thick, holes, up=False)
    band(edge, [*path, path[0]], top - thick, top + 0.02, (0, 0, top))


def shell():
    """the plating from the keel to its top edge, in painted bands"""
    spread = [lerp(0.5 - 0.5 * math.cos(math.pi * k / 170), k / 170, 0.45) for k in range(171)]
    for side in SIDES:
        for mat, low, high, count in (("boot", lambda x: -DRAUGHT, lambda x: 0.35, 18), ("hull", lambda x: 0.35, lambda x: PROMENADE, 14), ("hull", lambda x: PROMENADE, side_top, 6)):
            rows = []
            for r in range(count + 1):
                row = []
                for t in spread:
                    x = lerp(POST, STEM - 0.6, t)
                    for _ in range(4):
                        z = lerp(low(x), high(x), r / count)
                        x = lerp(stern(z), stem(z), t)
                    row.append(V((x, side * breadth(x, z), z)))
                rows.append(row)
            sheet(mat, rows, (0, 0, 2))
    for z0, z1 in zip((-2.0, 0.35, 3, 6, 9, PROMENADE, 14.4), (0.35, 3, 6, 9, PROMENADE, 14.4, CABINS)):
        rows = [[V((stern(z) + 0.001, breadth(stern(z) + 0.002, z) * t, z)) for t in np.linspace(-1, 1, 9)] for z in (z0, z1)]
        sheet("hull" if z1 > 1 else "boot", rows, (0, 0, 5))
    keel = [V((x, y, -DRAUGHT - 0.02)) for x in stations(POST, 128, 4) for y in (-0.5, 0.5)]
    sheet("boot", [keel[0::2], keel[1::2]], (0, 0, 0))


def lit(chance_=0.45):
    return "litglass" if R.random() < chance_ else "glass"


def lit_pane(chance_=0.45):
    return "litpane" if R.random() < chance_ else "pane"


def pane_at(x, side, z, w, h, mat, y=None, rim="trim", proud=0.02):
    """a window let into plating that faces abeam, laid to the plating's own slope"""
    if y is None:
        y0, along, up = breadth(x, z), breadth(x + 0.5, z) - breadth(x - 0.5, z), breadth(x, z + 0.5) - breadth(x, z - 0.5)
        origin, right, over = V((x, side * y0, z)), V((1, side * along, 0)), V((0, side * up, 1))
    else:
        origin, right, over = V((x, side * y, z)), V((1, 0, 0)), UP
    right = (right * -side).normalized()
    with f.wall(origin, right, over - right * over.dot(right)):
        for m, grow, lift in ((rim, 0.07, proud), (mat, 0.0, proud * 1.7)):
            ring = [(p.x, p.y) for p, _ in f.rounded_path(w + 2 * grow, h + 2 * grow, 0.16 + grow, 3)]
            f.add(m, [V((u, v, lift)) for u, v in ring], [list(range(len(ring)))])


def hull_windows():
    for side in SIDES:
        for x in np.arange(-132, 118, 2.9):
            if breadth(x, 3.6) < 3:
                continue
            f.lathe("trim", V((x, side * breadth(x, 3.6), 3.6)), V((x, side * (breadth(x, 3.6) + 0.03), 3.6)), [(0.33, 0), (0.33, 0.8), (0.27, 1)], 14)
            f.lathe(lit_pane(0.4), V((x, side * breadth(x, 3.6), 3.6)), V((x, side * (breadth(x, 3.6) + 0.035), 3.6)), [(0.26, 0), (0.26, 1)], 14)
        for x in np.arange(-138, 120, 2.9):
            pane_at(x, side, 6.6, 1.25, 1.05, lit_pane(0.45))
        for x in np.arange(-140, 122, 2.9):
            pane_at(x, side, 9.4, 1.45, 1.20, lit_pane(0.45))
        for x in [*np.arange(-141.5, -98, 2.9), *np.arange(78, 100, 2.9)]:
            for z in (13.0, 15.7):
                pane_at(x, side, z, 1.7, 1.5, lit_pane(0.5))
        for x in (-60.0, -18.0, 32.0, 88.0):
            pane_at(x, side, 1.75, 2.3, 1.9, "trim", rim="seam", proud=0.03)
    for z, rows in ((5.2, 3.0), (12.9, 1.6)):
        for y in np.linspace(-13.5, 13.5, 8 if z < 6 else 10):
            slope = stern(z + 0.5) - stern(z - 0.5)
            with f.wall((stern(z) - 0.03, y, z), (0, -1, 0), (slope, 0, 1)):
                for m, grow, lift in (("trim", 0.08, 0.0), ("pane" if z < 6 else lit_pane(0.5), 0.0, 0.015)):
                    f.add(m, [V((p.x, p.y, lift)) for p, _ in f.rounded_path((2.6 if z < 6 else 1.8) + 2 * grow, 1.5 + 2 * grow, 0.2 + grow, 3)], [list(range(16))])


def names():
    for side in SIDES:
        text, high = "CORAL SERENADE", 1.75
        letters_along(text, high, side, 100.5, 13.4)
    with f.wall((stern(9.4) - 0.06, 0, 9.6), (0, -1, 0), (0.0, 0, 1)):
        lettering("CORAL SERENADE", 1.5, 0.02, "letters", "Arial Bold.ttf")
    with f.wall((stern(7.6) - 0.06, 0, 7.7), (0, -1, 0), (0.0, 0, 1)):
        lettering("NASSAU", 0.8, 0.02, "letters", "Arial Bold.ttf")


def letters_along(text, high, side, x0, z):
    """the name bent along the plating, one letter at a time"""
    widths = {"I": 0.42, " ": 0.45, "N": 0.92, "O": 0.98, "C": 0.92, "R": 0.92, "A": 0.90, "L": 0.78, "S": 0.86, "E": 0.86, "D": 0.92}
    steps = [widths[c] * high * 0.92 for c in text]
    x = x0 if side < 0 else x0 + sum(steps)
    for c, wide in zip(text, steps):
        mid = x - side * wide / 2
        x -= side * wide
        if c == " ":
            continue
        y = lambda u, v: breadth(u, v)
        origin = V((mid, side * (y(mid, z) + 0.015), z))
        with f.wall(origin, V((1, side * (y(mid + 0.5, z) - y(mid - 0.5, z)), 0)) * -side, V((0, side * (y(mid, z + 0.5) - y(mid, z - 0.5)), 1))):
            lettering(c, high, 0.015, "letters", "Arial Bold.ttf")


def promenade():
    """the recessed deck under the boats, with its long shop windows"""
    a, b = RECESS
    for side in SIDES:
        inner, outer = side * 14.2, side * (HALF - 0.05)
        quad("deck", (a - 4, inner, PROMENADE), (b + 4, inner, PROMENADE), (b + 4, outer, PROMENADE), (a - 4, outer, PROMENADE), (0, 0, 1))
        quad("soffit", (a - 4, inner, CABINS - SLAB), (b + 4, inner, CABINS - SLAB), (b + 4, outer, CABINS - SLAB), (a - 4, outer, CABINS - SLAB), (0, 0, -1))
        quad("white", (a - 4, inner, PROMENADE), (b + 4, inner, PROMENADE), (b + 4, inner, CABINS), (a - 4, inner, CABINS), (0, side, 0))
        for x, way in ((a - 4, 1), (b + 4, -1)):
            quad("white", (x, inner, PROMENADE), (x, outer, PROMENADE), (x, outer, CABINS), (x, inner, CABINS), (way, 0, 0))
        for x in np.arange(a - 1, b + 2, 3.1):
            pane_at(x, side, PROMENADE + 1.55, 2.5, 2.1, lit_pane(0.8), abs(inner))
            pane_at(x, side, PROMENADE + 4.45, 2.5, 1.3, lit_pane(0.6), abs(inner))
        for x in np.arange(a + 2, b, 9.3):
            block("lamp", (x - 0.5, side * 15.4, CABINS - SLAB - 0.05), (x + 0.5, side * 15.7, CABINS - SLAB - 0.01), "t")
        rail_line = [V((x, side * (HALF - 0.12), PROMENADE)) for x in stations(a - 1.5, b + 1.5, 3.1)]
        glazed(rail_line, 1.1, side)
        for x in np.arange(a, b + 1, 23.0):
            block("white", (x - 0.45, side * (HALF - 0.75), PROMENADE), (x + 0.45, side * (HALF - 0.05), CABINS - SLAB), "tb")


def glazed(path, tall=1.1, side=None, mat="railglass"):
    """a glass balustrade with a capping rail and slim posts"""
    path = [V(p) for p in path]
    for a, b in zip(path, path[1:]):
        f.add(mat, [a + UP * 0.10, b + UP * 0.10, b + UP * (tall - 0.05), a + UP * (tall - 0.05)], [[0, 1, 2, 3]])
        beam("rail", a + UP * tall, b + UP * tall, 0.075, 0.05, 0.012)
    for p in path:
        block("rail", (p.x - 0.03, p.y - 0.03, p.z), (p.x + 0.03, p.y + 0.03, p.z + tall), "tb")


def lifeboats():
    """seven enclosed boats a side, hung from their davits in the recess"""
    for side in SIDES:
        for k in range(7):
            x = -80.5 + 23.0 * k
            lifeboat(V((x, side * 16.95, CABINS - 2.15)), side)
            for dx in (-5.2, 5.2):
                block("white", (x + dx - 0.22, side * 14.2, CABINS - 1.0), (x + dx + 0.22, side * 18.1, CABINS - SLAB), "t")
                block("white", (x + dx - 0.18, side * 17.6, CABINS - 1.35), (x + dx + 0.18, side * 18.1, CABINS - 0.9), "t")
                f.tube("wire", [V((x + dx, side * 16.95, CABINS - 1.0)), V((x + dx, side * 16.95, CABINS - 1.75))], 0.04, 6)


def lifeboat(c, side):
    long, wide = 7.6, 1.62
    full = lambda u: max(1 - abs(u) ** 3.4, 0.0) ** 0.55
    us = [math.sin(math.pi / 2 * t) for t in np.linspace(-1, 1, 25)]

    def ring(u):
        w, up = wide * max(full(u), 0.02), 0.25 * u * u
        lower = [(math.cos(a), math.sin(a)) for a in np.linspace(0, -math.pi / 2, 7)]
        upper = [(math.cos(a), math.sin(a)) for a in np.linspace(math.pi / 2, 0, 7)]
        half = [(w * max(p, 0) ** 0.62, 1.15 * max(full(u), 0.25) * s * abs(s) ** 0.1 + up if s < 0 else 0) for p, s in lower]
        top = [(w * max(p, 0) ** 0.70 * 0.985, 1.30 * max(full(u), 0.06) ** 0.8 * s) for p, s in upper]
        return [V((c.x + u * long, c.y + y, c.z + z)) for y, z in half], [V((c.x + u * long, c.y + y, c.z + z)) for y, z in top]

    rings = [ring(u) for u in us]
    for s in SIDES:
        turned = lambda rows: [[V((p.x, c.y + s * (p.y - c.y), p.z)) for p in row] for row in rows]
        sheet("white", turned([a for a, _ in rings]), c)
        sheet("orange", turned([b for _, b in rings]), c)
        strip("iron", [V((c.x + u * long, c.y + s * wide * max(full(u), 0.02), c.z)) for u in us[1:-1]], 0.12, 0.06, (0, s, 0), 0.02)
        for u in np.linspace(-0.62, 0.62, 8):
            w = wide * full(u)
            with f.wall((c.x + u * long, c.y + s * (w * 0.93), c.z + 0.60), (-s, 0, 0), (0, -s * 0.55, 1)):
                f.add("glass", [V((p.x, p.y, 0.055)) for p, _ in f.rounded_path(0.95, 0.42, 0.10, 3)], [list(range(16))])
    block("orange", (c.x - 5.6, c.y - 0.55, c.z + 1.0), (c.x - 4.2, c.y + 0.55, c.z + 1.75))
    for dx in (-0.28, 0.28):
        f.add("glass", [V((c.x - 4.19, c.y + dx + u, c.z + v)) for u, v in ((-0.2, 1.42), (0.2, 1.42), (0.2, 1.68), (-0.2, 1.68))], [[0, 1, 2, 3]])


def staterooms():
    """eight floors of cabins behind their balconies"""
    for k in range(FLOORS + 1):
        z, aft = level(k), after_end(min(k, FLOORS - 1)) if k < FLOORS else after_end(FLOORS - 1) + 3.3
        path = outline(z, aft)
        if k == FLOORS:
            continue
        slab_deck(path, z, "roof" if k else "deck")
        top = level(k + 1) - SLAB
        for side in SIDES:
            quad("cabin", (aft + 5, side * CABIN_WALL, z), (SHOULDER, side * CABIN_WALL, z), (SHOULDER, side * CABIN_WALL, top), (aft + 5, side * CABIN_WALL, top), (0, side, 0))
            n = int((SHOULDER - aft - 6) / PITCH)
            start = SHOULDER - n * PITCH
            for i in range(n):
                balcony(start + PITCH * i, side, z, top, i, k)
            block("white", (start - 0.04, side * CABIN_WALL, z), (start + 0.04, side * (HALF - 0.06), top), "tb")
            for x0, x1 in ((start, SHOULDER),):
                block("rail", (x0, side * (HALF - 0.09), z + 1.06), (x1, side * (HALF - 0.01), z + 1.13), "fa")
        curved_front(k, z, top)
        ledge = [tuple(p) for p in outline(z, 60, 0.10, steps=30) if p.x >= SHOULDER - 0.01]
        if k != 4:
            plate("white", ledge, top)
        stern_balconies(k, z, top, aft)


def balcony(x, side, z, top, i, k):
    x1, y0, y1 = x + PITCH, side * CABIN_WALL, side * (HALF - 0.05)
    block("divider", (x1 - 0.035, y0, z), (x1 + 0.035, side * (HALF - 0.10), top), "tb" + ("s" if side > 0 else "p"))
    f.add("railglass", [V((x + 0.05, y1, z + 0.08)), V((x1 - 0.05, y1, z + 0.08)), V((x1 - 0.05, y1, z + 1.05)), V((x + 0.05, y1, z + 1.05))], [[0, 1, 2, 3]])
    out, glass_ = side * (CABIN_WALL + 0.02), lit(0.42)
    quad("white", (x + 0.30, out, z + 0.04), (x1 - 0.30, out, z + 0.04), (x1 - 0.30, out, z + 2.26), (x + 0.30, out, z + 2.26), (0, side, 0))
    for a, b in ((x + 0.36, x + PITCH / 2 - 0.03), (x + PITCH / 2 + 0.03, x1 - 0.36)):
        quad(glass_, (a, out + side * 0.015, z + 0.10), (b, out + side * 0.015, z + 0.10), (b, out + side * 0.015, z + 2.20), (a, out + side * 0.015, z + 2.20), (0, side, 0))
    if (i * 7 + k * 3) % 3 == 0:
        block("lamp", (x + PITCH / 2 - 0.09, side * (CABIN_WALL + 0.5), top - 0.03), (x + PITCH / 2 + 0.09, side * (CABIN_WALL + 0.68), top), "t")
    for dx, turn in ((0.62, 0.10), (2.05, -0.12)):
        cx, cy = x + dx + 0.1 * R.random(), side * (CABIN_WALL + 0.80 + 0.12 * R.random())
        block("chair", (cx - 0.28, cy - 0.28, z + 0.36), (cx + 0.28, cy + 0.28, z + 0.42), "b")
        block("chair", (cx - 0.28, cy - side * 0.28, z + 0.42), (cx + 0.28, cy - side * 0.34, z + 0.98), "b")
        for ex in (-0.25, 0.25):
            block("table", (cx + ex - 0.02, cy - 0.26, z), (cx + ex + 0.02, cy + 0.26, z + 0.37), "tb")
    block("table", (x + 1.32, side * (CABIN_WALL + 0.75), z + 0.44), (x + 1.74, side * (CABIN_WALL + 1.17), z + 0.48))
    block("table", (x + 1.50, side * (CABIN_WALL + 0.93), z), (x + 1.56, side * (CABIN_WALL + 0.99), z + 0.44), "tb")


def along_path(path, spacing, start=0.0):
    """points spaced along a path with the direction out of its left-hand side reversed to face outboard"""
    long = np.concatenate([[0], np.cumsum([(b - a).length for a, b in zip(path, path[1:])])])
    n = int((long[-1] - 2 * start) / spacing)
    first = (long[-1] - n * spacing) / 2
    for k in range(n + 1):
        s = first + spacing * k
        i = min(max(int(np.searchsorted(long, s, "right")) - 1, 0), len(path) - 2)
        a, b = path[i], path[i + 1]
        yield a.lerp(b, (s - long[i]) / max(long[i + 1] - long[i], 1e-9)), (b - a).normalized()


def curved_front(k, z, top):
    """the rounded face between the last balconies, with its bands of windows"""
    path = [p for p in outline(z, 0, 0.10, steps=30) if p.x >= SHOULDER - 0.01]
    if k == 4:
        for side in SIDES:
            band("white", [p for p in path if p.y * side > 0 and p.x < 99.6], z, top, (40, 0, z + 1))
        return
    band("white", path, z, top, (40, 0, z + 1))
    for side in SIDES:
        block("white", (SHOULDER - 0.05, side * CABIN_WALL, z), (SHOULDER + 0.05, side * (HALF - 0.10), top), "tb")
    if k == 3:
        return
    for p, along in along_path(path, 2.55, 1.0):
        with f.wall((p.x, p.y, z + 1.42), V((-along.x, -along.y, 0)), UP):
            for m, w, h, lift in (("trim", 1.86, 1.46, 0.02), (lit_pane(0.42), 1.70, 1.30, 0.035)):
                f.add(m, [V((q.x, q.y, lift)) for q, _ in f.rounded_path(w, h, 0.14, 3)], [list(range(16))])


def stern_balconies(k, z, top, aft):
    """cabins that look out over the wake from each terrace"""
    wall_ = aft + 2.6
    for side in SIDES:
        quad("cabin", (aft + 4.9, side * CABIN_WALL, z), (wall_, side * (HALF - 1.9), z), (wall_, side * (HALF - 1.9), top), (aft + 4.9, side * CABIN_WALL, top), (0, side, 0))
        block("divider", (aft + 6.9, side * CABIN_WALL, z), (aft + 7.0, side * (HALF - 0.1), top), "tb")
    quad("cabin", (wall_, -HALF + 1.9, z), (wall_, HALF - 1.9, z), (wall_, HALF - 1.9, top), (wall_, -HALF + 1.9, top), (-1, 0, 0))
    for side in SIDES:
        quad("cabin", (wall_, side * CABIN_WALL, z), (aft + 6, side * CABIN_WALL, z), (aft + 6, side * CABIN_WALL, top), (wall_, side * CABIN_WALL, top), (0, side, 0))
    edge = [p for p in outline(z, aft, 0.08) if p.x < aft + 4.01]
    ring = edge[len(edge) // 2:] + edge[:len(edge) // 2]
    glazed([V((p.x, p.y, z)) for p in ring], 1.1)
    n = 11
    wide = 2 * (HALF - 2.0) / n
    for i in range(n):
        y = -HALF + 2.0 + wide * i
        if i:
            block("divider", (aft + 0.25, y - 0.035, z), (wall_, y + 0.035, top), "tbf")
        g = lit(0.45)
        quad(g, (wall_ - 0.02, y + 0.35, z + 0.08), (wall_ - 0.02, y + wide - 0.35, z + 0.08), (wall_ - 0.02, y + wide - 0.35, z + 2.2), (wall_ - 0.02, y + 0.35, z + 2.2), (-1, 0, 0))
        if i % 2:
            block("lamp", (wall_ - 0.75, y + wide / 2 - 0.1, top - 0.03), (wall_ - 0.55, y + wide / 2 + 0.1, top), "t")


def foredeck():
    """the bow, with its helipad and mooring gear behind a high bulwark"""
    edge = lambda x: breadth(x, FOREDECK) - 0.12
    xs = [*stations(80, 148, 2.0), 149.6, 150.6]
    skirt = [p for p in outline(CABINS, 60, 0.10, steps=30) if p.x >= SHOULDER - 0.01]
    band("white", skirt, FOREDECK, CABINS - SLAB, (60, 0, FOREDECK + 1))
    after = [(x, breadth(x, CABINS)) for x in stations(stern(CABINS) + 0.05, -134, 1.6)]
    plate("deck", [*after, *[(x, -y) for x, y in after[::-1]]], CABINS - 0.02)
    port = [(x, max(edge(x), 0.05)) for x in xs]
    plate("green", [*port, *[(x, -y) for x, y in port[::-1]]], FOREDECK)
    for side in SIDES:
        inner = [[V((x, side * max(breadth(x, lerp(FOREDECK, side_top(x), t)) - 0.14, 0.03), lerp(FOREDECK, side_top(x), t))) for x in xs] for t in (0, 1)]
        sheet("white", inner, (130, 0, FOREDECK + 1), flip=True)
        cap = [V((x, side * max(breadth(x, side_top(x)) - 0.10, 0.04), side_top(x))) for x in stations(80, 150, 2.0) + [151.2, 151.8]]
        for a, b in zip(cap, cap[1:]):
            beam("white", a, b, 0.30, 0.08, 0.02)
        for x in np.arange(108, 146, 2.4):
            block("white", (x - 0.03, side * (edge(x) - 0.45), FOREDECK), (x + 0.03, side * edge(x), FOREDECK + 1.0), "b")
        winch(V((137.0, side * 3.6, FOREDECK)), side)
        for x in (113.5, 141.2):
            for dx in (-0.45, 0.45):
                f.lathe("iron", (x + dx, side * (edge(x) - 1.6), FOREDECK), (x + dx, side * (edge(x) - 1.6), FOREDECK + 0.85), [(0.24, 0), (0.22, 0.75), (0.30, 0.85), (0.28, 1)], 18)
        anchor_pocket(side)
    ring = lambda r0, r1, mat, n=72: f.add(mat, [V((124.5 + r * math.cos(a), r * math.sin(a), FOREDECK + 0.012)) for a in np.linspace(0, math.tau, n, endpoint=False) for r in (r0, r1)], [[2 * k, 2 * k + 1, (2 * k + 3) % (2 * n), (2 * k + 2) % (2 * n)] for k in range(n)])
    ring(8.3, 8.75, "paint")
    ring(5.1, 5.45, "gold")
    for y in (-1.35, 1.35):
        block("paint", (122.4, y - 0.28, FOREDECK), (126.6, y + 0.28, FOREDECK + 0.014), "b")
    block("paint", (124.22, -1.1, FOREDECK), (124.78, 1.1, FOREDECK + 0.014), "b")
    f.lathe("white", (147.2, 0, FOREDECK), (147.2, 0, FOREDECK + 5.4), [(0.16, 0), (0.10, 1)], 14)
    f.lathe("lamp", (147.2, 0, FOREDECK + 5.4), (147.2, 0, FOREDECK + 5.7), [(0.12, 0), (0.14, 0.5), (0.05, 1)], 14)
    block("white", (133.6, -1.0, FOREDECK), (134.4, 1.0, FOREDECK + 1.6), "b")


def winch(c, side):
    f.box("steel", c + UP * 0.12, (3.2, 2.6, 0.24), 0.03, 1)
    for dx, r in ((-0.9, 0.55), (0.3, 0.55)):
        f.lathe("iron", c + V((dx, -0.55, 0.9)), c + V((dx, 0.55, 0.9)), [(r + 0.22, 0), (r + 0.22, 0.06), (r, 0.07), (r, 0.93), (r + 0.22, 0.94), (r + 0.22, 1)], 24)
    f.lathe("white", c + V((1.2, -0.5, 0.85)), c + V((1.2, 0.6, 0.85)), [(0.40, 0), (0.46, 0.1), (0.46, 0.9), (0.36, 1)], 18)
    for dy in (-0.75, 0.75):
        f.box("steel", c + V((-0.3, dy, 0.65)), (2.0, 0.12, 0.9), 0.03, 1)


def anchor_pocket(side):
    x, z = 139.0, 10.6
    y0 = breadth(x, z)
    along, up = breadth(x + 0.5, z) - breadth(x - 0.5, z), breadth(x, z + 0.5) - breadth(x, z - 0.5)
    with f.wall((x, side * y0, z), V((1, side * along, 0)) * -side, V((0, side * up, 1))):
        f.add("iron", [V((p.x, p.y, 0.02)) for p, _ in f.rounded_path(2.5, 2.7, 0.5, 4)], [list(range(20))])
        f.box("steel", (0, 0.35, 0.16), (0.26, 2.0, 0.26), 0.06, 2)
        f.prism("steel", [(-1.0, -0.45), (-0.72, -0.95), (0.72, -0.95), (1.0, -0.45), (0.94, 0.25), (0.70, -0.35), (-0.70, -0.35), (-0.94, 0.25)], 0.03, 0.34, 0.05, 2)


def bridge_line(out=0.0):
    """the edge of the navigating bridge, wing to wing, from port aft round the front"""
    port = [(100.6, 21.8), (103.4, 21.8), (106.2, 15.6), (108.0, 10.4), (109.1, 5.2), (109.45, 1.75)]
    pts = [V((x + out * (1 if x > 101 else 0), y + (out if y > 21 else 0))) for x, y in port]
    return pts + [V((p.x, -p.y)) for p in pts[::-1]]


WELLS = [[(102.8, y + 0.9), (101.0, y + 0.9), (101.0, y - 0.9), (102.8, y - 0.9)] for y in (19.7, -19.7)]
SILL, HEAD, CEILING, LEAN = BRIDGE_FLOOR + 1.02, BRIDGE_FLOOR + 2.30, BRIDGE_FLOOR + 2.62, 0.40


def bridge_glass(p, z):
    """the windows lean out over the deck below as they rise"""
    t = clamp((z - SILL) / (HEAD - SILL))
    return V((p.x + (LEAN * t if p.x > 101 else 0), p.y, z))


def bridge():
    line = bridge_line()
    base = [V((98.8, 21.8)), *line, V((98.8, -21.8))]
    plate("roof", [tuple(p) for p in base], BRIDGE_FLOOR - 0.04, WELLS)
    plate("soffit", [tuple(p) for p in base], BRIDGE_FLOOR - 0.42, WELLS, up=False)
    for well in WELLS:
        for a, b in zip(well, well[1:] + well[:1]):
            quad("white", (*a, BRIDGE_FLOOR), (*b, BRIDGE_FLOOR), (*b, BRIDGE_FLOOR - 0.42), (*a, BRIDGE_FLOOR - 0.42), (101.9 - (a[0] + b[0]) / 2, math.copysign(19.7, a[1]) - (a[1] + b[1]) / 2, 0))
    over = [V((98.8, 21.95)), *[V((p.x + (LEAN + 0.35 if p.x > 101 else 0), p.y + 0.15 * (1 if p.y > 0 else -1))) for p in line], V((98.8, -21.95))]
    plate("roof", [tuple(p) for p in over], CEILING + 0.36)
    plate("soffit", [tuple(p) for p in over], CEILING + 0.06, up=False)
    ref = (102, 0, BRIDGE_FLOOR + 1)
    band("white", [*over, over[0]], CEILING + 0.06, CEILING + 0.38, ref)
    band("white", base, BRIDGE_FLOOR - 0.42, SILL, ref)
    sheet("white", [[bridge_glass(p, HEAD) if p.x > 99 else V((*p, HEAD)) for p in base], [V((*p, CEILING + 0.08)) + V((LEAN if p.x > 101 else 0, 0, 0)) for p in base]], ref)
    for a, b in zip(base, base[1:]):
        f.add("windscreen", [bridge_glass(a, SILL), bridge_glass(b, SILL), bridge_glass(b, HEAD), bridge_glass(a, HEAD)], [[3, 2, 1, 0]])
    mullions = [p for a, b in zip(base, base[1:]) for p in [a.lerp(b, t) for t in np.linspace(0, 1, max(round((b - a).length / 1.8), 1), endpoint=False)]] + [base[-1]]
    for p in mullions:
        beam("white", bridge_glass(p, SILL - 0.02), bridge_glass(p, HEAD + 0.02), 0.13, 0.12, 0.02)
    for side in SIDES:
        block("white", (98.75, side * 14.0, BRIDGE_FLOOR - 0.42), (98.9, side * 21.8, CEILING + 0.1), "tb")
        for x in (99.6, 102.6):
            f.tube("white", [V((x, side * 21.0, BRIDGE_FLOOR - 0.4)), V((x - 0.2, side * 17.9, BRIDGE_FLOOR - 3.2))], 0.16, 10)
        colour = "navRed" if side > 0 else "navGreen"
        block("iron", (101.0, side * 21.95, CEILING - 0.35), (102.2, side * 22.1, CEILING + 0.3))
        block(colour, (102.0, side * 22.1, CEILING - 0.2), (102.4, side * 22.45, CEILING + 0.15))


def lido():
    """the open deck: pools, bars and rows of glass"""
    aft = after_end(FLOORS - 1) + 3.3
    path = outline(LIDO, aft)
    wells = [rounded_hole(x, y, long, wide) for x, y, long, wide in POOLS]
    slab_deck(path, LIDO, "deck", holes=wells)
    for pool in POOLS:
        basin(*pool)
    for x, y in TUBS:
        tub(x, y)
    rim = [p for p in outline(LIDO, aft, 0.10)]
    for side in SIDES:
        run = [V((x, side * (HALF - 0.12), LIDO)) for x in stations(-100, -62, 2.4)]
        glazed(run, 2.0, mat="railglass")
        run = [V((x, side * (HALF - 0.12), LIDO)) for x in stations(GALLERY[0], GALLERY[1], 2.6)]
        for a, b in zip(run, run[1:]):
            for lift, way in ((0.03, side), (-0.03, -side)):
                quad("tinted", *[p + V((0, side * lift, 0)) for p in (a + UP * 0.3, b + UP * 0.3, b + UP * 2.7, a + UP * 2.7)], (0, way, 0))
        for p in run:
            block("white", (p.x - 0.10, p.y - 0.10, LIDO), (p.x + 0.10, p.y + 0.10, SUN - SLAB), "tb")
        block("white", (GALLERY[0], side * (HALF - 0.22), LIDO), (GALLERY[1], side * (HALF - 0.02), LIDO + 0.3), "b")
        block("white", (GALLERY[0], side * (HALF - 0.22), LIDO + 2.7), (GALLERY[1], side * (HALF - 0.02), SUN - SLAB), "t")
    ring = [p for p in rim if p.x < aft + 4.01]
    ring = ring[len(ring) // 2:] + ring[:len(ring) // 2]
    glazed([V((p.x, p.y, LIDO)) for p in ring], 1.3)
    for side in SIDES:
        glazed([V((x, side * (HALF - 0.12), LIDO)) for x in stations(aft + 4, -100, 2.4)], 1.3)


def rounded_hole(x, y, long, wide, r=1.6):
    return [(x + p.x, y + p.y) for p, _ in f.rounded_path(long, wide, r, 6)]


def basin(x, y, long, wide):
    ring = [V((*p, 0)) for p in rounded_hole(x, y, long, wide)]
    sheet("tile", [[p + UP * (LIDO + z) for p in ring] for z in (0.02, -0.5, -1.1, -DEEP)], (x, y, LIDO - 0.8), flip=True, closed=True)
    panel("tile", [p + UP * (LIDO - DEEP) for p in ring], (0, 0, 1))
    n = len(ring)
    outer = [V((*p, 0)) for p in rounded_hole(x, y, long + 1.3, wide + 1.3, 2.25)]
    f.add("coping", [p + UP * (LIDO + 0.16) for p in ring] + [p + UP * (LIDO + 0.16) for p in outer] + [p + UP * (LIDO - 0.02) for p in outer] + [p + UP * (LIDO - 0.05) for p in ring], [[k, n + k, n + (k + 1) % n, (k + 1) % n] for k in range(n)] + [[n + k, 2 * n + k, 2 * n + (k + 1) % n, n + (k + 1) % n] for k in range(n)] + [[3 * n + k, k, (k + 1) % n, 3 * n + (k + 1) % n] for k in range(n)])
    for side in SIDES:
        u = x + long * 0.28
        for dx in (-0.28, 0.28):
            f.tube("steel", f.curve([V((u + dx, y + side * (wide / 2 - 0.10), LIDO - 1.1)), V((u + dx, y + side * (wide / 2 - 0.10), LIDO + 0.5)), V((u + dx, y + side * (wide / 2 + 0.16), LIDO + 0.95)), V((u + dx, y + side * (wide / 2 + 0.5), LIDO + 0.75)), V((u + dx, y + side * (wide / 2 + 0.55), LIDO + 0.1))], 4), 0.028, 8)


def tub(x, y):
    """a raised whirlpool with a stepped surround"""
    ring = lambda r, z: [V((x + r * math.cos(a), y + r * math.sin(a), LIDO + z)) for a in np.linspace(0, math.tau, 36, endpoint=False)]
    sheet("coping", [ring(2.35, 0), ring(2.35, 0.34), ring(1.95, 0.34), ring(1.95, 0.66), ring(1.55, 0.68)], (x, y, LIDO + 0.1), closed=True)
    sheet("tile", [ring(1.55, 0.68), ring(1.50, 0.05)], (x, y, LIDO + 0.3), flip=True, closed=True)
    panel("tile", ring(1.50, 0.05), (0, 0, 1))


def gallery():
    """the sun deck, a broad balcony looking down on the pools"""
    a, b, inner = GALLERY
    r = 2.4
    corner = lambda cx, cy, t0: [(cx + r * math.cos(t), cy + r * math.sin(t)) for t in np.linspace(t0, t0 + math.pi / 2, 7)]
    hole = [*corner(b - 3 - r, inner - r, 0), *corner(a + 2 + r, inner - r, math.pi / 2), *corner(a + 2 + r, -inner + r, math.pi), *corner(b - 3 - r, -inner + r, 1.5 * math.pi)]
    path = [V((x, y)) for x, y in ((b, HALF), (a, HALF), (a, -HALF), (b, -HALF))]
    slab_deck(path, SUN, "deck", holes=[hole])
    band("white", [V(p) for p in [*hole, hole[0]]], SUN - SLAB, SUN + 0.02, (20, 0, SUN), flip=True)
    glazed([V((*p, SUN)) for p in [*hole, hole[0]]], 1.15)
    for side in SIDES:
        glazed([V((x, side * (HALF - 0.12), SUN)) for x in stations(a, b, 2.6)], 1.7)
        for x in np.arange(a + 3, b - 2, 7.4):
            f.lathe("white", (x, side * (inner + 0.5), LIDO), (x, side * (inner + 0.5), SUN - SLAB), [(0.17, 0), (0.17, 1)], 14)
        for x in np.arange(a + 4, b, 7.4):
            block("lamp", (x - 0.25, side * (inner + 2.7), SUN - SLAB - 0.04), (x + 0.25, side * (inner + 3.0), SUN - SLAB), "t")
        flight(V((a + 5.0, side * 10.6, LIDO)), V((a + 10.8, side * 10.6, SUN)), side)


def flight(foot, head, side):
    stairs(foot, V((head.x - 0.2, head.y, head.z)), 1.5)
    block("deck", (head.x - 0.25, head.y - 0.85, SUN - 0.12), (head.x + 1.3, side * 12.7, SUN))


def bars():
    """thatch-free deck bars, planters and the band stand under the screen"""
    for x, y in ((55.0, 0.0), (1.0, 0.0)):
        ring = lambda r, z: [V((x + r * math.cos(t), y + r * math.sin(t), LIDO + z)) for t in np.linspace(0, math.tau, 40, endpoint=False)]
        sheet("aqua", [ring(2.3, 0), ring(2.3, 1.02)], (x, y, LIDO + 0.5), closed=True)
        sheet("coping", [ring(2.3, 1.02), ring(2.7, 1.04), ring(2.7, 1.12), ring(1.8, 1.12)], (x, y, LIDO + 0.9), closed=True)
        f.lathe("white", (x, y, LIDO), (x, y, LIDO + 3.0), [(0.55, 0), (0.55, 1)], 24)
        sheet("white", [ring(0.02, 3.2), ring(3.4, 2.75), ring(3.4, 2.6), ring(0.5, 2.7)], (x, y, LIDO + 2.72), closed=True)
        for k in range(10):
            t = k * math.tau / 10
            s = V((x + 3.2 * math.cos(t), y + 3.2 * math.sin(t), LIDO))
            f.lathe("steel", s, s + UP * 0.70, [(0.20, 0), (0.05, 0.05), (0.04, 0.95), (0.05, 1)], 10)
            f.lathe("coral", s + UP * 0.70, s + UP * 0.80, [(0.20, 0), (0.22, 0.4), (0.18, 1)], 16)
        block("lamp", (x - 0.4, y - 0.4, LIDO + 2.66), (x + 0.4, y + 0.4, LIDO + 2.69), "t")
    for x, y in [(x, s * 7.4) for x in (52.5, 33.0, 24.0, 5.5) for s in SIDES]:
        f.lathe("white", (x, y, LIDO), (x, y, LIDO + 0.75), [(0.42, 0), (0.60, 0.9), (0.60, 1), (0.52, 1)], 20)
        palm(V((x, y, LIDO + 0.6)))


def palm(c):
    trunk = f.curve([c, c + V((0.12, 0.05, 1.2)), c + V((0.05, 0.16, 2.5))], 5)
    f.tube("gold", trunk, 0.075, 8)
    for k in range(11):
        t = k * math.tau / 11 + R.random() * 0.3
        d, across = V((math.cos(t), math.sin(t), 0)), V((-math.sin(t), math.cos(t), 0))
        long, rows = 1.25 + 0.3 * R.random(), []
        for u in np.linspace(0, 1, 6):
            p = trunk[-1] + d * (long * u) + UP * (0.55 * u - 1.15 * u * u)
            w = 0.17 * math.sin(math.pi * (0.12 + 0.88 * u)) + 0.01
            rows.append([p - across * w - UP * 0.05, p, p + across * w - UP * 0.05])
        for s in SIDES:
            sheet("plant", rows, trunk[-1] - UP * 60 * s)


def solarium():
    """the glass-roofed garden forward of the pools and the lounge that looks out over the bow"""
    a, b = GALLERY[1], 88.0
    half = HALF - 0.2
    arch = lambda x: [V((x, half * math.cos(t), LIDO + 0.0 + 6.4 * math.sin(t) ** 0.8)) for t in np.linspace(0, math.pi, 25)]
    xs = stations(a, b, 3.5)
    rows = [arch(x) for x in xs]
    for d in SIDES:
        sheet("dome", rows, (a, 0, LIDO + (-5 if d > 0 else 400)))
    for x in xs:
        f.tube("white", arch(x), 0.11, 6)
    for k in range(3, 23, 3):
        f.tube("white", [row[k] for row in rows], 0.07, 6)
    for x, way in ((a, -1), (b, 1)):
        pts = arch(x)
        f.add("tinted", pts, [list(range(len(pts))) if way > 0 else list(range(len(pts)))[::-1]])
        for t in np.linspace(-0.85, 0.85, 9):
            y = half * t
            beam("white", (x + way * 0.05, y, LIDO), (x + way * 0.05, y, LIDO + 6.4 * max(1 - t * t, 0) ** 0.4), 0.10, 0.12)
    z, top = LIDO, SUN
    path = [p for p in outline(z, 0, 1.6) if p.x >= b - 4]
    path = [V((b, HALF - 1.7)), *[p for p in path if p.x > b + 0.3], V((b, -HALF + 1.7))]
    band("tinted", path, z + 0.35, top - 0.35, (80, 0, z))
    band("white", path, z, z + 0.35, (80, 0, z))
    for p, along in along_path(path, 2.3):
        beam("white", (p.x, p.y, z), (p.x, p.y, top), 0.14, 0.12)
    roof = outline(z, 0, 0.7)
    roof = [V((b - 1.0, HALF - 1.2)), *[p for p in roof if p.x > b], V((b - 1.0, -HALF + 1.2))]
    slab_deck(roof, top + 0.1, "roof", 0.5)
    edge = [V((p.x, p.y, LIDO)) for p in outline(LIDO, 0, 0.10) if p.x > b - 3]
    glazed(edge, 1.2)


def big_screen():
    """the poolside cinema on its two legs, with the buffet's glass front behind it"""
    x = GALLERY[0] - 0.5
    for y in (-6.4, 6.4):
        block("white", (x - 0.7, y - 0.5, SUN), (x + 0.3, y + 0.5, SUN + 9.4), "b")
    f.box("iron", (x + 0.1, 0, SUN + 6.0), (0.9, 13.4, 7.6), 0.12, 2)
    f.add("screen", [V((x + 0.57, y, z)) for y, z in ((-6.4, SUN + 2.5), (6.4, SUN + 2.5), (6.4, SUN + 9.5), (-6.4, SUN + 9.5))], [[0, 1, 2, 3]], [[(0, 0), (1, 0), (1, 1), (0, 1)]])
    block("white", (x - 0.9, -7.2, SUN + 9.6), (x + 0.7, 7.2, SUN + 10.0))


HOUSE = (-62.0, GALLERY[0])


def buffet():
    """two glazed floors aft of the pools with the games deck on their roof"""
    a, b = HOUSE
    for z, top in ((LIDO, SUN), (SUN, SUN + 3.3)):
        half = HALF - (0.15 if z == LIDO else 2.4)
        path = [V((x, y)) for x, y in ((a, half), (a, -half), (b, -half), (b, half), (a, half))]
        band("white", path, z, z + 0.7, ((a + b) / 2, 0, z))
        band("tinted", path, z + 0.7, top - 0.6, ((a + b) / 2, 0, z))
        band("white", path, top - 0.6, top, ((a + b) / 2, 0, z))
        for p, along in along_path(path, 2.8):
            block("white", (p.x - 0.09, p.y - 0.09, z), (p.x + 0.09, p.y + 0.09, top), "tb")
        for side in SIDES:
            for x in np.arange(a + 3, b - 2, 2.8):
                if R.random() < 0.7:
                    quad("litglass", (x, side * (half + 0.012), z + 0.75), (x + 2.6, side * (half + 0.012), z + 0.75), (x + 2.6, side * (half + 0.012), top - 0.65), (x, side * (half + 0.012), top - 0.65), (0, side, 0))
    slab_deck([V((x, y)) for x, y in ((b, HALF), (a, HALF), (a, -HALF), (b, -HALF))], SUN, "deck", 0.3)
    top = SUN + 3.6
    slab_deck([V((x, y)) for x, y in ((b, HALF - 1.6), (a, HALF - 1.6), (a, -HALF + 1.6), (b, -HALF + 1.6))], top, "court", 0.32)
    for side in SIDES:
        glazed([V((x, side * (HALF - 0.12), SUN)) for x in stations(a, b, 2.6)], 1.15)
        glazed([V((x, side * (HALF - 1.7), top)) for x in stations(a, b, 2.6)], 1.15)
    games(top)


def games(z):
    """a basketball court in its cage and a putting green"""
    a, b, half = -58.0, -34.0, 7.4
    line = lambda p, q, w=0.06: strip("paint", [V((*p, z + 0.004)), V((*q, z + 0.004))], w, 0.008, UP, 0.001)
    block("track", (a - 0.6, -half - 0.6, z), (b + 0.6, half + 0.6, z + 0.012), "b")
    block("court", (a, -half, z), (b, half, z + 0.018), "b")
    z += 0.018
    for p, q in (((a, -half), (b, -half)), ((a, half), (b, half)), ((a, -half), (a, half)), ((b, -half), (b, half)), (((a + b) / 2, -half), ((a + b) / 2, half))):
        line(p, q)
    arc = lambda cx, r, t0, t1: strip("paint", [V((cx + r * math.cos(t), r * math.sin(t), z + 0.004)) for t in np.linspace(t0, t1, 40)], 0.06, 0.008, UP, 0.001)
    arc((a + b) / 2, 1.8, 0, math.tau)
    for x, way in ((a, 1), (b, -1)):
        arc(x + way * 1.5, 6.2, -math.pi / 2 if way > 0 else math.pi / 2, math.pi / 2 if way > 0 else 1.5 * math.pi)
        for y in (-1.9, 1.9):
            line((x, y), (x + way * 5.8, y))
        line((x + way * 5.8, -1.9), (x + way * 5.8, 1.9))
        f.tube("steel", [V((x - way * 0.5, 0, z)), V((x - way * 0.5, 0, z + 2.7)), V((x + way * 0.8, 0, z + 3.3))], 0.09, 10)
        f.box("paint", (x + way * 0.95, 0, z + 3.45), (0.05, 1.8, 1.05), 0.015, 1)
        f.torus("orange", (x + way * 1.36, 0, z + 3.05), (0, 0, 1), 0.23, 0.02, 24, 6)
    for side in SIDES:
        for x in stations(a - 0.6, b + 0.6, 4.2):
            f.tube("white", [V((x, side * (half + 0.6), z)), V((x, side * (half + 0.6), z + 5.0))], 0.05, 6)
        for h in (0.1, 2.5, 5.0):
            f.tube("white", [V((a - 0.6, side * (half + 0.6), z + h)), V((b + 0.6, side * (half + 0.6), z + h))], 0.035, 5)
        for x in np.arange(a, b, 0.7):
            f.tube("wire", [V((x, side * (half + 0.6), z + 0.1)), V((x, side * (half + 0.6), z + 5.0))], 0.008, 3, ends=False)
        for h in np.arange(0.8, 5.0, 0.7):
            f.tube("wire", [V((a - 0.6, side * (half + 0.6), z + h)), V((b + 0.6, side * (half + 0.6), z + h))], 0.008, 3, ends=False)
    green = [(-25 + (5.2 + 0.9 * math.sin(3 * t) + 0.5 * math.cos(5 * t)) * math.cos(t), (8.0 + 0.8 * math.sin(2 * t + 1)) * math.sin(t)) for t in np.linspace(0, math.tau, 60, endpoint=False)]
    plate("green", green, z + 0.02)
    for x, y in ((-27, -4.5), (-23.5, 0.8), (-26, 5.0)):
        f.lathe("white", (x, y, z), (x, y, z + 1.6), [(0.02, 0), (0.02, 1)], 6)
        f.add("coral", [V((x, y, z + 1.6)), V((x - 0.5, y, z + 1.42)), V((x, y, z + 1.25))], [[0, 1, 2], [2, 1, 0]])


def funnel():
    """the swept stack on its casing"""
    x, foot, top = FUNNEL
    ring = [V((p.x, p.y)) for p in rounded([(x + 11, 7.5, 2.5), (x - 11, 7.5, 2.5), (x - 11, -7.5, 2.5), (x + 11, -7.5, 2.5)], 5)]
    sheet("white", [[V((p.x, p.y, z)) for p in ring] for z in (LIDO, foot)], (x, 0, LIDO + 4), closed=True)
    plate("roof", [tuple(p) for p in ring], foot)
    for side in SIDES:
        for k in range(6):
            for h in range(9):
                u = x - 7.5 + 3.0 * k
                block("iron" if h % 2 else "steel", (u - 1.2, side * 7.5, LIDO + 4.2 + 0.5 * h), (u + 1.2, side * 7.56, LIDO + 4.5 + 0.5 * h), "b")
    def section(t):
        z = lerp(foot, top, t)
        centre, long, wide = x + 1.0 - 7.0 * t ** 1.3, lerp(8.4, 6.0, t), lerp(5.6, 4.0, t)
        return [V((centre + long * math.copysign(abs(math.cos(a)) ** 0.8, math.cos(a)), wide * math.copysign(abs(math.sin(a)) ** 0.8, math.sin(a)), z + 0.16 * long * math.cos(a) * t)) for a in np.linspace(0, math.tau, 48, endpoint=False)]
    sheet("funnel", [section(t) for t in np.linspace(0, 1, 13)], (x - 2, 0, foot + 6), closed=True)
    crown = section(1.0)
    middle = sum(crown, V((0, 0, 0))) / len(crown)
    inner = [middle + (p - middle) * 0.94 for p in crown]
    n = len(crown)
    f.add("white", crown + inner, [[k, (k + 1) % n, n + (k + 1) % n, n + k] for k in range(n)])
    sheet("soot", [inner, [p - UP * 1.6 for p in inner]], middle - UP * 0.8, flip=True, closed=True)
    panel("soot", [p - UP * 1.6 for p in inner], (0, 0, 1))
    for k in range(5):
        c = middle + V((-3.2 + 1.7 * k, 1.1 if k % 2 else -1.1, -1.5))
        f.lathe("steel", c, c + V((-0.7, 0, 3.0 + 0.25 * k)), [(0.52, 0), (0.52, 1), (0.44, 1), (0.44, 0.9)], 20)
    for side in SIDES:
        for t, long in ((0.70, 7.5), (0.86, 6.2)):
            z = lerp(foot, top, t)
            c = V((x + 1.0 - 7.0 * t ** 1.3, side * lerp(5.6, 4.0, t), z))
            wing = [(c.x + 2.0, 0), (c.x - 6.2, 0), (c.x - long - 1.6, 3.0), (c.x - 3.6, 3.0)]
            with f.wall((0, c.y - side * 0.5, z), (1, 0, 0), (0, side, 0)):
                f.prism("white", wing, -0.14, 0.14, 0.05, 1)


def radomes():
    for x, y, z, r in ((-58.0, 11.5, SUN + 3.6, 1.9), (-58.0, -11.5, SUN + 3.6, 1.9), (-88.0, 8.0, LIDO, 1.6), (99.0, 9.0, SUN + 0.1, 1.3), (99.0, -9.0, SUN + 0.1, 1.3)):
        c = V((x, y, z + 1.0 + r))
        f.lathe("white", (x, y, z), (x, y, z + 1.6), [(r * 0.62, 0), (r * 0.62, 1)], 20)
        f.lathe("white", c - UP * r, c + UP * r, [(max(r * math.sin(t), 0.01), (1 - math.cos(t)) / 2) for t in np.linspace(0.2, math.pi, 14)], 32)


def mast():
    x, z = 94.0, SUN + 0.1
    sheet("white", [[V((x + dx * lerp(2.2, 0.8, t) - 1.6 * t, dy * lerp(1.7, 0.6, t), z + 13 * t)) for dx, dy in ((1, 1), (-1, 1), (-1, -1), (1, -1))] for t in np.linspace(0, 1, 4)], (x - 0.8, 0, z + 6), closed=True)
    for h, wide in ((5.4, 7.6), (8.6, 5.6), (11.4, 3.6)):
        f.box("white", (x - 1.6 * h / 13 + 0.5, 0, z + h), (2.6, wide, 0.22), 0.05, 1)
    for h, y, long in ((5.7, 2.6, 3.8), (5.7, -2.6, 3.8), (8.9, 0.0, 4.6)):
        p = V((x + 1.0, y, z + h))
        f.lathe("steel", p, p + UP * 0.5, [(0.24, 0), (0.20, 1)], 14)
        with f.turned(p + UP * 0.62, "Z", 24 + 50 * y):
            f.box("white", (0, 0, 0), (0.20, long, 0.24), 0.05, 2)
    f.lathe("white", (x - 1.6, 0, z + 13), (x - 1.8, 0, z + 18.5), [(0.12, 0), (0.05, 1)], 10)
    f.lathe("lamp", (x - 0.4, 0, z + 12.6), (x - 0.4, 0, z + 13.0), [(0.16, 0), (0.20, 0.5), (0.08, 1)], 14)
    for y in (-2.2, 2.2, -1.2, 1.2):
        f.lathe("white", (x - 1.0, y, z + 8.7), (x - 1.0, y, z + 8.7 + 2.8 + y * 0.3), [(0.035, 0), (0.015, 1)], 6)


def slides():
    """three water slides winding down from their tower to the splash pool"""
    c, high = V((-93.5, 0, LIDO)), 15.0
    f.lathe("white", c, c + UP * (high + 2.4), [(0.75, 0), (0.62, 1)], 24)
    n = 66
    for k in range(n):
        t = k * math.tau * 3.5 / n
        d, across = V((math.cos(t), math.sin(t), 0)), V((-math.sin(t), math.cos(t), 0))
        p = c + UP * (high * (k + 1) / n)
        with f.wall(p + d * 1.55, d, across):
            f.box("grating", (0, 0, 0), (1.75, 0.62, 0.06), 0.01, 1)
    rail_ = lambda h: [c + V((2.45 * math.cos(t), 2.45 * math.sin(t), high * t / (3.5 * math.tau) + h)) for t in np.linspace(0, 3.5 * math.tau, 130)]
    f.tube("white", rail_(1.15), 0.035, 6)
    f.tube("white", rail_(0.65), 0.02, 5)
    f.tube("white", rail_(-0.05), 0.07, 6)
    f.lathe("white", c + UP * (high - 0.16), c + UP * high, [(3.4, 0), (3.4, 1)], 40)
    glazed([c + V((3.3 * math.cos(t), 3.3 * math.sin(t), high)) for t in np.linspace(0.6, math.tau * 0.93, 26)], 1.2)
    f.lathe("coral", c + UP * (high + 2.4), c + UP * (high + 4.0), [(4.2, 0), (4.0, 0.12), (2.2, 0.5), (0.7, 0.85), (0.05, 1)], 40)
    runs = {
        "yellow": [(-3.0, 0.4, 14.6), (-5.2, 4.5, 13.6), (-3.0, 10.2, 12.4), (4.0, 13.6, 11.2), (10.5, 12.2, 10.0), (11.8, 8.6, 9.0), (5.0, 9.4, 7.8), (-3.5, 11.8, 6.5), (-9.5, 11.6, 5.0), (-12.6, 8.0, 3.6), (-14.2, 5.0, 1.9), (-17.6, 4.0, 0.75)],
        "aqua": [(-3.0, -0.4, 14.6), (-6.4, -3.6, 13.4), (-5.6, -9.4, 12.0), (0.5, -13.4, 10.8), (7.6, -13.4, 9.6), (11.4, -9.8, 8.6), (6.6, -7.2, 7.6), (0.4, -9.6, 6.6), (-5.4, -13.2, 5.4), (-11.4, -12.4, 4.0), (-14.0, -7.6, 2.1), (-17.6, -4.2, 0.75)],
        "orange": [(-3.2, 0.0, 14.6), (-7.0, 0.6, 13.2), (-10.6, 4.4, 11.4), (-14.2, 1.4, 9.8), (-12.6, -3.6, 8.4), (-8.4, -2.0, 7.0), (-8.6, 3.0, 5.6), (-12.6, 2.6, 3.8), (-14.6, 0.6, 1.7), (-17.6, 0.0, 0.75)],
    }
    for mat, points in runs.items():
        path = f.curve([c + V(p) for p in points], 9)
        f.tube(mat, path, 0.62, 16, ends=False)
        f.tube("iron", [path[-1] + V((0.02, 0, 0)), path[-1] - V((0.02, 0, 0))], 0.56, 16)
        for i in range(8, len(path) - 8, 9):
            f.torus("white", path[i], path[i + 1] - path[i], 0.64, 0.05, 20, 6)
        for i in range(12, len(path) - 6, 18):
            p = path[i]
            f.tube("white", [V((p.x, p.y, LIDO)), V((p.x, p.y, p.z - 0.62))], 0.13, 10)


def lounger(x, y, z, turn, back=0.55):
    """a sunbed on a pale frame, its head raised"""
    c, sn = math.cos(turn), math.sin(turn)
    at = lambda u, v, h: V((x + u * c - v * sn, y + u * sn + v * c, z + h))
    for mat, half, low, high in (("chair", 0.29, 0.31, 0.38), ("table", 0.33, 0.27, 0.31)):
        side_ = [(-0.95, low), (0.32, low), (0.95, low + back), (0.92, high + back), (0.30, high), (-0.95, high)]
        n = len(side_)
        verts = [at(u, v, h) for v in (-half, half) for u, h in side_]
        f.add(mat, verts, [[0, 1, 4, 5], [1, 2, 3, 4], [n + 5, n + 4, n + 1, n], [n + 4, n + 3, n + 2, n + 1]] + [[(k + 1) % n, k, n + k, n + (k + 1) % n] for k in range(n)])
    for u in (-0.8, 0.45):
        for v in (-0.27, 0.27):
            p = at(u, v, 0)
            block("table", (p.x - 0.022, p.y - 0.022, z), (p.x + 0.022, p.y + 0.022, z + 0.3), "tb")


def parasol_stand(x, y, z):
    """the foot and pole; the viewer hoists the canopy itself"""
    f.lathe("white", (x, y, z), (x, y, z + 2.5), [(0.26, 0), (0.26, 0.03), (0.03, 0.035), (0.03, 1)], 10)


def sunbathing():
    """the sunbeds, in rows round the pools and along the sun deck"""
    face = lambda side: side * math.pi / 2
    for side in SIDES:
        for x in np.arange(3.0, 57.0, 1.05):
            if abs(x - 29) > 4.2:
                lounger(x, side * 9.2, LIDO, face(side))
        for x in np.arange(-6.0, 54.0, 1.15):
            lounger(x, side * 15.9, SUN, face(-side), 0.5)
        for x in np.arange(-4.0, 54.0, 5.75):
            parasol_stand(x + 0.58, side * 14.6, SUN)
        for x in np.arange(-105.5, -98.0, 1.1):
            lounger(x, side * 11.0, LIDO, face(side))
        for x in np.arange(-86.0, -64.0, 1.15):
            lounger(x, side * 15.4, LIDO, face(-side), 0.5)
        for x in np.arange(-82.0, -64.0, 5.75):
            parasol_stand(x + 0.6, side * 13.9, LIDO)


def rafts():
    """the liferafts in their canisters along the promenade"""
    for side in SIDES:
        for x in (-69.0, -46.0, -23.0, 0.0, 23.0, 46.0):
            for k in range(3):
                c = V((x + 1.6 + 1.7 * k, side * 15.0, PROMENADE + 0.62))
                f.lathe("white", c - V((0.72, 0, 0)), c + V((0.72, 0, 0)), [(0.02, 0), (0.28, 0.04), (0.36, 0.14), (0.36, 0.86), (0.28, 0.96), (0.02, 1)], 16)
                for u in (-0.4, 0.4):
                    block("steel", (c.x + u - 0.05, c.y - 0.3, PROMENADE), (c.x + u + 0.05, c.y + 0.3, PROMENADE + 0.34), "b")


def emblem():
    """three gold waves on the funnel"""
    x, foot, top = FUNNEL
    for side in SIDES:
        for k in range(3):
            rows = []
            for lift in (0.0, 1.0):
                row = []
                for t in np.linspace(0, 1, 28):
                    u = lerp(-3.9, 3.9, t)
                    z = foot + 6.4 - 1.65 * k + 0.62 * math.sin(math.tau * t * 1.25 + 0.4 * k) + 0.75 * lift * math.sin(math.pi * min(t * 1.02 + 0.02, 1)) ** 0.6
                    h = (z - foot) / (top - foot)
                    centre, long, wide = x + 1.0 - 7.0 * h ** 1.3, lerp(8.4, 6.0, h), lerp(5.6, 4.0, h)
                    s_ = clamp(abs(u) / long) ** (1 / 0.8)
                    row.append(V((centre + u, side * (wide * math.sqrt(1 - s_ * s_) ** 0.8 + 0.03), z + 0.16 * h * u)))
                rows.append(row)
            sheet("gold", rows, (x - 1, 0, foot + 6))


def fittings():
    """nets of festoon wire over the pools, life rings, and the aft bar's awning"""
    for x in stations(GALLERY[0] + 6, GALLERY[1] - 6, 8.6):
        f.tube("wire", [V((x, 12.6 * t, SUN + 4.6 - 1.5 * (1 - t * t))) for t in np.linspace(-1, 1, 19)], 0.018, 4)
        for side in SIDES:
            f.lathe("white", (x, side * 12.75, SUN), (x, side * 12.75, SUN + 4.8), [(0.07, 0), (0.05, 1)], 10)
    for side in SIDES:
        for x in np.arange(RECESS[0] + 4, RECESS[1], 23):
            with f.wall((x + 8.0, side * 14.24, PROMENADE + 1.5), (-side, 0, 0), UP):
                f.torus("orange", (0, 0, 0.06), (0, 0, 1), 0.31, 0.065, 24, 8)
    ropes = [V((-104.0 + 0.0, y, LIDO)) for y in (-15.5, 15.5)]
    for c in ropes:
        f.box("white", c + UP * 1.4, (4.4, 4.0, 2.8), 0.12, 2)
        f.box("roof", c + UP * 2.88, (4.9, 4.5, 0.16), 0.05, 1)
        with f.wall(c + V((-2.22, 0, 1.6)), (0, -1, 0), UP):
            f.add("litglass", [V((p.x, p.y, 0.012)) for p, _ in f.rounded_path(2.8, 1.3, 0.1, 3)], [list(range(16))])


def running_gear():
    """two steerable pods under the stern, with a fixed skeg between"""
    for side in SIDES:
        c = V((-124.0, side * 7.2, -6.0))
        f.lathe("boot", c + V((3.6, 0, 0)), c - V((3.6, 0, 0)), [(0.5, 0), (1.15, 0.12), (1.25, 0.4), (1.05, 0.8), (0.2, 1)], 28)
        with f.wall(c + V((0, 0.35, 0)), (1, 0, 0), UP):
            f.prism("boot", [(-1.7, 0.8), (1.9, 0.8), (2.4, 4.6), (-1.6, 4.6)], 0, 0.7, 0.25, 3)
        hub = c + V((4.0, 0, 0))
        f.lathe("bronze", hub - V((0.6, 0, 0)), hub + V((1.0, 0, 0)), [(0.55, 0), (0.60, 0.4), (0.35, 0.8), (0.02, 1)], 20)
        for k in range(4):
            a = math.tau * k / 4
            out, across, rows = V((0, math.cos(a), math.sin(a))), V((0, -math.sin(a), math.cos(a))), []
            for t in np.linspace(0.16, 1, 9):
                chord, pitch = 2.4 * 0.34 * math.sin(math.pi * min(t * 0.93 + 0.05, 1)) ** 0.6 + 0.02, math.atan2(1.0, 2.2 * t + 0.25)
                blade = across * math.cos(pitch) + V((1, 0, 0)) * math.sin(pitch)
                rows.append([hub + out * (2.4 * t) + blade * (chord * s) for s in (-1, 0, 1)])
            for d in SIDES:
                sheet("bronze", rows, hub + V((d * 40, 0, 0)))


VIEWS = {
    "whole": ((215, 175, 80), (0, 0, 20), 40), "bow": ((205, 60, 24), (95, 0, 22), 40), "stern": ((-215, 80, 62), (-85, 0, 26), 40), "side": ((0, 330, 40), (0, 0, 24), 40), "cabins": ((10, 62, 32), (0, 18, 26), 38), "boats": ((-70, 48, 16), (-62, 16, 15), 32),
    "lido": ((70, 26, 66), (20, 0, 41), 32), "pool": ((58, 6, 45.6), (10, 0, 42), 24), "slides": ((-128, 26, 62), (-94, 0, 46), 32), "aft": ((-150, 0, 58), (-100, 0, 42), 34), "bridge": ((140, 26, 38), (103, 0, 30), 40), "fore": ((112, 7, 36), (130, 0, 15), 22), "funnel": ((-40, 40, 66), (-74, 0, 54), 38), "terraces": ((-190, 22, 34), (-130, 0, 26), 40), "above": ((0.01, 0, 260), (0, 0, 0), 32),
}
PARTS = (shell, hull_windows, names, promenade, lifeboats, staterooms, foredeck, bridge, lido, gallery, bars, solarium, big_screen, buffet, funnel, radomes, mast, slides, sunbathing, rafts, emblem, fittings, running_gear)


def picture_it(names_):
    assemble("cruise", PARTS, COLOURS, {})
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
    bpy.ops.mesh.primitive_plane_add(size=3000)
    bpy.context.object.data.materials.append(material("sea", (0.004, 0.022, 0.034), 0.15))
    for name in names_:
        look(f"cr-{name}", *VIEWS[name], (1200, 800), 0.2)


if __name__ == "__main__":
    mode = sys.argv[sys.argv.index("--") + 1]
    if mode == "look":
        picture_it(sys.argv[sys.argv.index("--") + 2:] or list(VIEWS))
    else:
        room.walls = {}
        bake("cruise", PARTS, mode, {}, [], COLOURS, {}, clear=("pane", "litpane", "trim", "seam"))
