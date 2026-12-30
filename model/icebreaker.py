"""Builds the polar icebreaker and writes /tmp/lv1/icebreaker-raw.glb and /tmp/lv1/icebreaker_light.npy.
Run: blender -b --factory-startup --python icebreaker.py -- look|draft|final [views]"""
import sys
from pathlib import Path

import bmesh

sys.path.insert(0, str(Path(__file__).parent))
from freighter import beam, bitts, door, fairlead, guard, ladder, lettering_on, stairs, stations, wedge, windlass
from icebreaker_lines import BOAT_DECK, BRIDGE, BRIDGE_TOP, DRAUGHT, FLIGHT_DECK, FUNNELS, HANGAR_AFT, HOUSE_DECK, HOUSE_FORE, MAST_TOP, MOORING_DECK, SCREW_RADIUS, SCREWS, STEM, STERN, TOWER_AFT, breadth, clamp, deck, ease, lerp, side_top, stem, stern
from motoryacht_kit import *
from room_bake import assemble, bake, look

COLOURS = {
    "hull": ((0.42, 0.018, 0.018), 0.4), "bottom": ((0.012, 0.012, 0.013), 0.6), "inner": ((0.30, 0.02, 0.02), 0.6), "white": ((0.80, 0.80, 0.78), 0.45), "deck": ((0.075, 0.08, 0.085), 0.8), "roof": ((0.16, 0.17, 0.175), 0.7), "buff": ((0.56, 0.31, 0.085), 0.45), "black": ((0.012, 0.012, 0.013), 0.6),
    "rail": ((0.72, 0.72, 0.70), 0.45), "steel": ((0.34, 0.35, 0.35), 0.5), "iron": ((0.025, 0.026, 0.028), 0.5), "yellow": ((0.62, 0.36, 0.02), 0.45), "orange": ((0.62, 0.13, 0.015), 0.4), "grey": ((0.22, 0.23, 0.235), 0.6), "grating": ((0.20, 0.21, 0.21), 0.6), "coaming": ((0.075, 0.08, 0.085), 0.8),
    "glass": ((0.02, 0.025, 0.03), 0.05), "litglass": ((0.30, 0.22, 0.12), 0.1), "windscreen": ((0.6, 0.65, 0.65), 0.02), "dome": ((0.78, 0.79, 0.78), 0.35), "bronze": ((0.42, 0.24, 0.07), 0.3, 1.0), "wire": ((0.05, 0.05, 0.05), 0.5), "rope": ((0.40, 0.42, 0.36), 0.9), "net": ((0.12, 0.12, 0.11), 0.9),
    "letters": ((0.80, 0.80, 0.78), 0.45), "blue": ((0.01, 0.06, 0.22), 0.4), "red": ((0.42, 0.018, 0.018), 0.4), "lamp": ((1.0, 0.86, 0.62), 0.5), "navRed": ((0.6, 0.02, 0.01), 0.3), "navGreen": ((0.02, 0.45, 0.1), 0.3), "rubber": ((0.02, 0.02, 0.022), 0.8), "canvas": ((0.03, 0.03, 0.032), 0.85), "clear": ((0.6, 0.65, 0.65), 0.05), "sundeck": ((0.16, 0.17, 0.175), 0.7), "plastic": ((0.02, 0.02, 0.022), 0.5),
}
SIDES, UP = (1, -1), V((0, 0, 1))
BOOT, SKIN = 0.55, 0.14
OPEN_AFT, OPEN_FORE, OPEN_LOW, OPEN_HIGH = -56.0, -33.2, MOORING_DECK + 0.45, 6.55
A_HALF, B_HALF, TOWER_HALF, WING_HALF = 10.6, 7.6, 9.6, 11.2
SILL, HEAD, LEAN = BRIDGE + 1.05, BRIDGE + 2.25, 0.34


def at_side(x, z, out=0.0):
    e = 0.05
    n = V((breadth(x - e, z) - breadth(x + e, z), 2 * e, breadth(x, z - e) - breadth(x, z + e))).normalized()
    return V((x, breadth(x, z), z)) + n * out


def flipped(p, side):
    return V((p.x, side * p.y, p.z))


def skinned(mat, low, high, count, side, spread):
    rows = []
    for r in range(count + 1):
        row = []
        for t in spread:
            x = lerp(-50, 55, t)
            for _ in range(7):
                z = lerp(low(x), high(x), r / count)
                x = lerp(stern(z), stem(z), t)
            row.append(V((x, side * breadth(x, z), z)))
        rows.append(row)
    sheet(mat, rows, (0, 0, 0))


def hull():
    even = [lerp(0.5 - 0.5 * math.cos(math.pi * k / 180), k / 180, 0.35) for k in range(181)]
    for side in SIDES:
        skinned("bottom", lambda x: -DRAUGHT, lambda x: BOOT, 26, side, even)
        skinned("hull", lambda x: BOOT, lambda x: OPEN_LOW, 8, side, even)
        ahead = [OPEN_FORE] + [lerp(OPEN_FORE, 1, t) for t in np.linspace(0, 1, 30)[1:]] + [lerp(1, STEM, math.sin(t * math.pi / 2)) for t in np.linspace(0, 1, 80)[1:]]
        rows = []
        for r in range(17):
            row = []
            for x in ahead:
                for _ in range(6):
                    z = lerp(OPEN_LOW, side_top(min(x, 60)), r / 16)
                    x = min(x, stem(z))
                row.append(V((x, side * breadth(x, z), z)))
            rows.append(row)
        sheet("hull", rows, (0, 0, 6))
        mooring_openings(side)
        inside = stations(35.0, STEM - 1.4, 0.8)
        sheet("inner", [[V((x, side * max(breadth(x, z) - SKIN, 0), z)) for x in inside for z in (lerp(deck(x), side_top(x), h),)] for h in (0, 0.5, 1)], (46, 0, 12), flip=True)
        f.tube("hull", [V((x, side * max(breadth(x, side_top(x)) - 0.07, 0.0), side_top(x) + 0.01)) for x in inside], 0.10, 8)
        for x in stations(41.5, 56, 1.8):
            foot, wide = breadth(x, deck(x)) - SKIN, breadth(x, side_top(x)) - SKIN
            wedge("inner", [V((x + d, side * y, z)) for d in (-0.02, 0.02) for y, z in ((foot, deck(x)), (foot - 0.6, deck(x)), (wide, side_top(x) - 0.1))])
        f.tube("hull", [V((x, side * (breadth(x, side_top(x)) - 0.06), side_top(x))) for x in stations(-30, 35.0, 2)], 0.07, 6)
    x, top = STEM - 1.4, side_top(59.4)
    half = breadth(x, top)
    f.add("hull", [V((x, -half, top + 0.02)), V((x, half, top + 0.02)), V((stem(top), 0, top + 0.02))], [[2, 1, 0]])
    f.tube("hull", [V((x, half - 0.05, top + 0.02)), V((stem(top) - 0.05, 0, top + 0.02)), V((x, 0.05 - half, top + 0.02))], 0.10, 8)
    sheet("inner", [[V((x - 0.003, y * (breadth(x, z) - SKIN * 0.9), z)) for y in np.linspace(-1, 1, 7)] for z in np.linspace(deck(x) - 0.05, top, 4)], (40, 0, 12), flip=True)


def mooring_openings(side):
    """the after plating, pierced so that the lines can be worked from the deck under the flight deck"""
    count, pitch, post = 6, (OPEN_FORE - OPEN_AFT) / 6, 0.85
    lip = FLIGHT_DECK + 0.14
    face = lambda x, z, d=0.0: V((x, side * (breadth(x, z) - d), z))
    around = [lerp(STERN, OPEN_AFT, 1 - math.cos(t * math.pi / 2)) for t in np.linspace(0, 1, 22)]
    rounded_stern = []
    for r in range(10):
        z = lerp(OPEN_LOW, lip, r / 9)
        rounded_stern.append([V((max(x, stern(z)), side * breadth(max(x, stern(z)), z), z)) for x in around])
    sheet("hull", rounded_stern, (-40, 0, 6))
    for low, high in ((OPEN_HIGH, lip),):
        xs = stations(OPEN_AFT, OPEN_FORE, 0.7)
        sheet("hull", [[face(x, z) for x in xs] for z in np.linspace(low, high, 4)], (-40, 0, 6))
        sheet("inner", [[face(x, z, SKIN) for x in xs] for z in np.linspace(low, high, 3)], (-40, 0, 6), flip=True)
    corner = 0.42
    for k in range(count):
        x0, x1 = OPEN_AFT + pitch * k + post / 2, OPEN_AFT + pitch * (k + 1) - post / 2
        ring = []
        for cx, cz, a0 in ((x1 - corner, OPEN_HIGH - corner, 0), (x0 + corner, OPEN_HIGH - corner, 90), (x0 + corner, OPEN_LOW + corner, 180), (x1 - corner, OPEN_LOW + corner, 270)):
            ring += [(cx + corner * math.cos(math.radians(a0 + a)), cz + corner * math.sin(math.radians(a0 + a))) for a in np.linspace(0, 90, 8)]
        box = [(min(max((x - (x0 + x1) / 2) * 40 + (x0 + x1) / 2, x0 - post / 2), x1 + post / 2), z) for x, z in ring]
        outer = []
        for (x, z), i in zip(ring, range(len(ring))):
            quarter, t = i // 8, (i % 8) / 7
            corners = ((x1 + post / 2, OPEN_HIGH), (x0 - post / 2, OPEN_HIGH), (x0 - post / 2, OPEN_LOW), (x1 + post / 2, OPEN_LOW))
            cx, cz = corners[quarter]
            along_first = quarter % 2 == 1
            outer.append((cx, cz))
        for mat, d, flip in (("hull", 0.0, False), ("inner", SKIN, True)):
            sheet(mat, [[face(x, z, d) for x, z in ring], [face(x, z, d) for x, z in outer]], (-40, 0, 6), flip=flip, closed=True)
        middle = face((x0 + x1) / 2, (OPEN_LOW + OPEN_HIGH) / 2, SKIN / 2)
        sheet("hull", [[face(x, z, 0) for x, z in ring], [face(x, z, SKIN) for x, z in ring]], middle, flip=True, closed=True)
        f.tube("hull", [face(x, z, SKIN / 2) for x, z in ring], 0.085, 8, closed=True)
        f.tube("rail", [face(x0, OPEN_LOW + 0.62, 0.05), face(x1, OPEN_LOW + 0.62, 0.05)], 0.028, 6)


def plating_abaft(y, z):
    """how far aft the rounded stern reaches at a distance from the centreline, along the facets it is plated with"""
    xs = [max(lerp(STERN, OPEN_AFT, 1 - math.cos(t * math.pi / 2)), stern(z)) for t in np.linspace(0, 1, 22)]
    return float(np.interp(abs(y), [breadth(x, z) for x in xs], xs))


def wrapped_round_the_stern(text, z, high, proud=0.004):
    """lettering cut into narrow strips and bent onto the plating"""
    lettering_on("signwriting", text, V((0, 0, z)), (0, -1, 0), UP, high, 0.005, "Arial Bold.ttf", 1.14)
    verts, faces, _ = f.parts.pop("signwriting")
    flat = bmesh.new()
    corners = [flat.verts.new(v) for v in verts]
    for face in faces:
        flat.faces.new([corners[i] for i in face])
    for y in np.arange(-3.6, 3.6, 0.12):
        bmesh.ops.bisect_plane(flat, geom=[*flat.verts, *flat.edges, *flat.faces], plane_co=(0, y, 0), plane_no=(0, 1, 0))
    flat.verts.index_update()
    f.add("letters", [V((plating_abaft(v.co.y, v.co.z) + v.co.x - 0.005 - proud, v.co.y, v.co.z)) for v in flat.verts], [[v.index for v in face.verts] for face in flat.faces])
    flat.free()


def names():
    """her lettering, laid one character at a time along the plating"""
    def on_side(text, x, z, high, side, pitch, face="Arial Black.ttf"):
        for k, letter in enumerate(text):
            if letter == " ":
                continue
            at = x - side * (k - (len(text) - 1) / 2) * pitch
            p = lambda a, h: V((a, side * breadth(a, h), h))
            right, up = (p(at - side * 0.3, z) - p(at + side * 0.3, z)).normalized(), (p(at, z + 0.3) - p(at, z - 0.3)).normalized()
            out = right.cross(up).normalized()
            lettering_on("letters", letter, p(at, z) + out * min(0.015, 0.010 * high), right, out.cross(right), high, min(0.012, 0.006 * high), face)
    for side in SIDES:
        on_side("U.S. COAST GUARD", 2.6, 5.2, 2.5, side, 1.98, "Arial Bold.ttf")
        on_side("10", 41.6, 6.9, 2.5, side, 1.62, "Arial Bold.ttf")
        on_side("10", -57.6, 6.0, 1.3, side, 0.86, "Arial Bold.ttf")
        for n, metres in enumerate(range(5, 10)):
            on_side(str(metres), 47.0, 1.1 + 0.72 * n, 0.34, side, 0.3, "Arial Bold.ttf")
        emblem(side)
    wrapped_round_the_stern("POLAR STAR", 6.35, 0.82)


def emblem(side):
    """the crossed anchors and shield on the white slash"""
    x, z = 31.6, 5.4
    p = lambda a, h: V((a, side * breadth(a, h), h))
    right, up = (p(x - side * 0.8, z) - p(x + side * 0.8, z)).normalized(), (p(x, z + 0.8) - p(x, z - 0.8)).normalized()
    out = right.cross(up).normalized()
    anchor_badge(p(x, z) + out * 0.05, right, out.cross(right), 1.25, 0.03)


def anchor_badge(spot, right, up, r, thick=0.02):
    with f.wall(spot, right, up):
        for lean in (-1, 1):
            c, s = math.cos(math.radians(40)), math.sin(math.radians(40)) * lean
            turn = lambda x, y: (r * (x * c + y * s), r * (-x * s + y * c))
            f.prism("blue", [turn(*q) for q in ((-0.055, -0.92), (0.055, -0.92), (0.055, 0.98), (-0.055, 0.98))], 0.0, thick, 0, 1)
            f.prism("blue", [turn(*q) for q in ((-0.30, 0.66), (0.30, 0.66), (0.30, 0.76), (-0.30, 0.76))], 0.0, thick, 0, 1)
            arc = [(0.50 * math.cos(a), -0.42 + 0.50 * math.sin(a)) for a in np.linspace(math.radians(200), math.radians(340), 12)]
            arc += [(0.37 * math.cos(a), -0.40 + 0.40 * math.sin(a)) for a in np.linspace(math.radians(340), math.radians(200), 12)]
            f.prism("blue", [turn(*q) for q in arc], 0.0, thick, 0, 1)
        f.torus("blue", (0, 0, thick * 0.6), (0, 0, 1), r * 0.52, r * 0.045, 48, 8)
        f.lathe("letters", (0, 0, 0), (0, 0, thick * 1.2), [(r * 0.48, 0), (r * 0.48, 1)], 40)
        shield = [(-0.27, 0.30), (0.27, 0.30), (0.27, -0.06), (0.17, -0.24), (0, -0.36), (-0.17, -0.24), (-0.27, -0.06)]
        f.prism("blue", [(r * a, r * b) for a, b in shield], thick, thick * 1.7, 0, 1)
        for k in range(3):
            u = -0.15 + 0.15 * k
            low = -0.33 if k == 1 else -0.21
            f.prism("red", [(r * (u - 0.035), r * 0.12), (r * (u + 0.035), r * 0.12), (r * (u + 0.035), r * low), (r * (u - 0.035), r * low)], thick * 1.6, thick * 2.2, 0, 1)


def decks():
    along = stations(STERN + 0.3, STEM - 1.42, 1.5)
    sheet("deck", [[V((x, y * max(breadth(x, deck(x)) - 0.04, 0.02), deck(x))) for x in along] for y in np.linspace(-1, 1, 7)], (0, 0, -60))
    aft = stations(STERN + 0.9, OPEN_FORE + 0.9, 1.5)
    sheet("deck", [[V((x, y * max(breadth(x, MOORING_DECK) - 0.03, 0.02), MOORING_DECK)) for x in aft] for y in np.linspace(-1, 1, 5)], (0, 0, -60))
    sheet("inner", [[V((x, y * max(breadth(x, FLIGHT_DECK) - 0.10, 0.02), FLIGHT_DECK - 0.22)) for x in aft] for y in np.linspace(-1, 1, 5)], (0, 0, 60))
    x = OPEN_FORE + 0.5
    sheet("inner", [[V((x, y * (breadth(x, z) - 0.05), z)) for y in np.linspace(-1, 1, 5)] for z in (MOORING_DECK, FLIGHT_DECK)], (0, 0, 6))
    for x in stations(STERN + 5, OPEN_FORE, 3.8):
        beam("inner", (x, -breadth(x, 7) + 0.2, FLIGHT_DECK - 0.34), (x, breadth(x, 7) - 0.2, FLIGHT_DECK - 0.34), 0.16, 0.26)
        for y in (-5.4, 0, 5.4):
            f.rod("inner", (x, y, MOORING_DECK), (x, y, FLIGHT_DECK - 0.4), 0.11, 12)
    for side in SIDES:
        for x in (-53.4, -45.8, -38.2):
            bitts(x, side * (breadth(x, MOORING_DECK) - 1.6), MOORING_DECK)
        f.lathe("grey", (-49.0, side * 5.0, MOORING_DECK), (-49.0, side * 5.0, MOORING_DECK + 1.1), [(0.62, 0), (0.62, 0.12), (0.34, 0.22), (0.30, 0.6), (0.46, 0.9), (0.46, 1), (0.1, 1)], 28)
        f.box("lamp", (-41.5, side * 4.0, FLIGHT_DECK - 0.27), (1.3, 0.18, 0.07), 0.02, 1)
        f.box("lamp", (-51.5, side * 4.0, FLIGHT_DECK - 0.27), (1.3, 0.18, 0.07), 0.02, 1)
        guard([V((x, side * (breadth(x, side_top(x)) - 0.18), deck(x))) for x in stations(-29.5, 35.2, 2.2)], 1.1, 3, 1.75)
        nets(side)


def nets(side):
    """the safety nets folded out along the flight deck's edge"""
    z = FLIGHT_DECK + 0.05
    edge = lambda x, d, h=0.0: V((x, side * (breadth(x, FLIGHT_DECK) + d), z + h))
    for x0 in np.arange(-56.2, -32.5, 2.62):
        x1 = min(x0 + 2.5, -31.4)
        f.tube("rail", [edge(x0, 0.0), edge(x0, 1.25, 0.20), edge(x1, 1.25, 0.20), edge(x1, 0.0)], 0.026, 6)
        for k in range(1, 9):
            x = lerp(x0, x1, k / 9)
            f.tube("net", [edge(x, 0.0), edge(x, 0.62, 0.04), edge(x, 1.25, 0.20)], 0.007, 3, ends=False)
        for k in range(1, 6):
            d = 1.25 * k / 6
            f.tube("net", [edge(x0, d, 0.16 * d ** 1.4), edge(x1, d, 0.16 * d ** 1.4)], 0.007, 3, ends=False)


def outline(x0, x1, half, r=0.10, steps=4, fore=None):
    fore = r if fore is None else fore
    return rounded([(x1, half, fore), (x0, half, r), (x0, -half, r), (x1, -half, fore)], steps)


def storey(path, z0, z1, roof="roof", mat="white", lip=0.08):
    """a deckhouse with a waterway round its roof"""
    middle = sum(path, V((0, 0))) / len(path)
    ref = (*middle, (z0 + z1) / 2)
    sheet(mat, [[V((*p, z)) for p in path] for z in np.linspace(z0, z1, 3)], ref, closed=True)
    flat(roof, path, z1)
    swept(mat, path, [(0.0, z1 - 0.18), (lip, z1 - 0.15), (lip, z1 + 0.06), (0.0, z1 + 0.06), (-0.05, z1 + 0.003)], ref)


def port(spot, out, r=0.24, lit=0.35):
    out = V(out)
    with f.wall(spot, UP.cross(out), UP):
        f.lathe("white", (0, 0, -0.01), (0, 0, 0.055), [(r + 0.09, 0), (r + 0.09, 0.6), (r + 0.05, 1), (r, 1), (r, 0.3)], 32)
        f.lathe("litglass" if R.random() < lit else "glass", (0, 0, 0.0), (0, 0, 0.018), [(r + 0.005, 0), (r + 0.005, 0.95), (0.01, 1)], 32)


def window(spot, out, w, h, lit=0.3):
    out = V(out)
    with f.wall(spot, UP.cross(out), UP):
        f.surround("white", (0, 0, 0), w, h, 0.10, [(0.0, 0.0), (0.0, 0.05), (0.07, 0.05), (0.09, 0.0)], 5)
        f.prism("litglass" if R.random() < lit else "glass", [(p.x, p.y) for p, _ in f.rounded_path(w, h, 0.10, 5)], -0.02, 0.014, 0, 1)


def house():
    """the long deckhouses under the funnels, with the hangar closing their after end"""
    a, b, c = outline(HANGAR_AFT + 11, TOWER_AFT + 3, A_HALF, 0.3), outline(HANGAR_AFT + 11, TOWER_AFT + 3, B_HALF, 0.25), outline(HANGAR_AFT, HANGAR_AFT + 11.4, 8.6, 0.25)
    storey(a, FLIGHT_DECK - 0.1, HOUSE_DECK)
    storey(b, HOUSE_DECK - 0.05, BOAT_DECK)
    storey(c, FLIGHT_DECK - 0.1, 13.4)
    for side in SIDES:
        for x in np.arange(-17.5, 9.5, 3.0):
            port((x, side * A_HALF, HOUSE_DECK - 1.15), (0, side, 0))
        for x in np.arange(-6.0, 9.0, 2.6):
            port((x, side * B_HALF, HOUSE_DECK + 1.75), (0, side, 0))
        for x in (-28.4, -25.4, -22.4):
            port((x, side * 8.6, 11.4), (0, side, 0))
        door("white", (-15.4, side * B_HALF, HOUSE_DECK), (0, side, 0))
        door("white", (-17.8, side * B_HALF, HOUSE_DECK), (0, side, 0))
        door("white", (-26.9, side * 8.6, FLIGHT_DECK), (0, side, 0))
        guard([V((x, side * y, HOUSE_DECK)) for x, y in ((-19.8, 8.7), (-19.8, A_HALF - 0.1), (8.3, A_HALF - 0.1))], 1.05, 3, 1.6)
        guard([V((x, side * y, BOAT_DECK)) for x, y in ((-19.6, B_HALF - 0.1), (8.4, B_HALF - 0.1))], 1.05, 3, 1.6)
        guard([V((x, side * y, 13.4)) for x, y in ((HANGAR_AFT + 0.15, 0), (HANGAR_AFT + 0.15, 8.45), (-19.9, 8.45))], 1.05, 3, 1.6)
        stairs((-21.9, side * 9.35, FLIGHT_DECK), (-20.05, side * 9.35, HOUSE_DECK), 0.8)
        ladder((-6.4, side * (B_HALF + 0.24), HOUSE_DECK), BOAT_DECK, (0, side, 0))
        with f.wall((HANGAR_AFT, side * 4.05, FLIGHT_DECK), (0, -1, 0), UP):
            f.surround("white", (0, 2.45, 0), 6.2, 4.7, 0.12, [(0.0, 0.0), (0.0, 0.12), (0.16, 0.12), (0.18, 0.0)], 3)
            for k in range(11):
                f.box("buff", (0, 0.32 + 0.425 * k, 0.02), (6.15, 0.40, 0.09), 0.03, 2)
            f.box("yellow", (0, 0.06, 0.10), (6.2, 0.10, 0.06), 0.02, 1)
        f.box("lamp", (HANGAR_AFT - 0.16, side * 4.0, 13.0), (0.18, 1.0, 0.10), 0.03, 1)
        f.box("white", (HANGAR_AFT - 0.08, side * 4.0, 13.08), (0.24, 1.1, 0.08), 0.02, 1)


def tower_path(inset=0.0):
    return outline(TOWER_AFT + inset, HOUSE_FORE - inset, TOWER_HALF - inset, 0.3, 5, 1.1)


def tower():
    """the tall flat-fronted block that carries the bridge"""
    storey(tower_path(), deck(TOWER_AFT) - 0.3, BRIDGE - 0.05)
    for z, ys in ((12.0, np.linspace(-7.2, 7.2, 7)), (14.7, np.linspace(-7.2, 7.2, 7))):
        for y in ys:
            port((HOUSE_FORE, y, z + 0.4), (1, 0, 0), 0.26)
    for side in SIDES:
        for z in (12.4, 15.1):
            for x in (11.6, 14.6, 17.6, 20.6):
                port((x, side * TOWER_HALF, z), (0, side, 0), 0.26)
        door("white", (13.1, side * TOWER_HALF, deck(13.1)), (0, side, 0))
        door("white", (HOUSE_FORE, side * 5.2, deck(HOUSE_FORE)), (1, 0, 0))
        f.tube("rail", [V((HOUSE_FORE + 0.09, side * y, 13.4)) for y in (0.4, 8.0)], 0.02, 6)


def bridge_seams():
    """the pillars between the bridge windows from the port quarter round the front to starboard"""
    front = [V((HOUSE_FORE + 0.35, y)) for y in np.linspace(9.2, -9.2, 14)]
    corner = [V((HOUSE_FORE - 1.55, WING_HALF))]
    side = [V((x, WING_HALF)) for x in np.linspace(14.4, HOUSE_FORE - 1.55, 6)[:-1]]
    port_ = side + corner
    return port_ + front + [V((p.x, -p.y)) for p in port_[::-1]]


BRIDGE_AFT = 12.6


def leaning(p, h, inset=0.0):
    """where the wheelhouse wall stands at a height; the windows lean out over the deck"""
    out = LEAN * clamp((h - SILL) / (HEAD - SILL)) - inset
    away = V((p.x - 15.5, p.y * 0.72)).normalized() if p.x > HOUSE_FORE - 2.0 else V((0, math.copysign(1, p.y)))
    return V((p.x + away.x * out, p.y + away.y * out, h))


def bridge():
    line = bridge_seams()
    ref = (17.5, 0, BRIDGE + 1.4)
    ends = [V((BRIDGE_AFT, WING_HALF)), *line, V((BRIDGE_AFT, -WING_HALF))]
    sheet("white", [[leaning(p, h) for p in ends] for h in (BRIDGE - 0.12, SILL)], ref)
    sheet("white", [[leaning(p, h) for p in ends] for h in (HEAD, BRIDGE_TOP)], ref)
    for a, b in ((ends[0], ends[1]), (ends[-2], ends[-1])):
        sheet("white", [[leaning(p, h) for p in (a, b)] for h in (SILL, HEAD)], ref)
    aft = [(y, h) for y, h in ((-WING_HALF, BRIDGE - 0.12), (WING_HALF, BRIDGE - 0.12), (WING_HALF + LEAN, BRIDGE_TOP), (-WING_HALF - LEAN, BRIDGE_TOP))]
    f.add("white", [V((BRIDGE_AFT, y, h)) for y, h in aft], [[3, 2, 1, 0]])
    for p in line:
        beam("white", leaning(p, SILL - 0.04), leaning(p, HEAD + 0.04), 0.13, 0.12, 0.025)
    for a, b in zip(line, line[1:]):
        rows = [[leaning(p, h, 0.05) for p in (a, b)] for h in (SILL, HEAD)]
        sheet("windscreen", rows, ref)
        for h in (SILL, HEAD):
            beam("white", leaning(a, h), leaning(b, h), 0.10, 0.09, 0.02)
    eave = [leaning(p, BRIDGE_TOP, -0.22).xy for p in line]
    roof = [V((BRIDGE_AFT - 0.15, WING_HALF + LEAN + 0.2)), *eave, V((BRIDGE_AFT - 0.15, -WING_HALF - LEAN - 0.2))]
    flat("roof", roof, BRIDGE_TOP + 0.16)
    flat("white", roof, BRIDGE_TOP - 0.02, up=False)
    swept("white", roof, [(0, BRIDGE_TOP - 0.02), (0.05, BRIDGE_TOP + 0.02), (0.05, BRIDGE_TOP + 0.13), (0, BRIDGE_TOP + 0.16)], ref)
    floor_ = [V((BRIDGE_AFT, WING_HALF)), *(leaning(p, BRIDGE).xy for p in line), V((BRIDGE_AFT, -WING_HALF))]
    flat("white", floor_, BRIDGE - 0.12, up=False)
    for side in SIDES:
        for x in (15.0, 18.4):
            wedge("white", [V((x + d, side * y, z)) for d in (-0.04, 0.04) for y, z in ((TOWER_HALF, BRIDGE - 0.12), (WING_HALF - 0.1, BRIDGE - 0.12), (TOWER_HALF, BRIDGE - 1.7))])
        name, colour = ("navRed", 0) if side > 0 else ("navGreen", 0)
        f.box("black", (20.4, side * (WING_HALF + 0.60), BRIDGE_TOP + 0.42), (1.3, 0.08, 0.5), 0.02, 1)
        f.lathe(name, (20.3, side * (WING_HALF + 0.76), BRIDGE_TOP + 0.24), (20.3, side * (WING_HALF + 0.76), BRIDGE_TOP + 0.52), [(0.10, 0), (0.12, 0.5), (0.10, 1), (0.01, 1)], 18)
        f.box("black", (20.3, side * (WING_HALF + 0.70), BRIDGE_TOP + 0.20), (0.4, 0.36, 0.06), 0.02, 1)
        door("white", (BRIDGE_AFT, side * 8.9, BRIDGE - 0.16), (-1, 0, 0))
        slab_ = f.box
        slab_("white", (TOWER_AFT + 1.95, side * 8.8, BRIDGE - 0.12), (4.3, 4.6, 0.12), 0.02, 1)
        guard([V((x, side * y, BRIDGE - 0.06)) for x, y in ((BRIDGE_AFT - 0.1, 11.0), (TOWER_AFT - 0.1, 11.0), (TOWER_AFT - 0.1, 6.6))], 1.05, 3, 1.3)
        guard([V((x, side * y, BRIDGE_TOP + 0.16)) for x, y in ((BRIDGE_AFT + 0.1, 5.0), (BRIDGE_AFT + 0.1, 11.2), (20.8, 11.2), (22.9, 9.2), (23.2, 0))], 1.0, 2, 1.4)
        stairs((TOWER_AFT - 3.4, side * 6.9, BOAT_DECK), (TOWER_AFT - 0.15, side * 7.3, BRIDGE - 0.06), 0.8)


def monkey_island():
    """what stands on the wheelhouse roof"""
    z = BRIDGE_TOP + 0.16
    for x, y, r in ((15.2, 7.6, 0.62), (15.2, -7.6, 0.62), (17.8, -4.2, 0.40)):
        radome(x, y, z, r, 0.7)
    for y in (-6.6, 6.6):
        searchlight((21.6, y, z), 14)
    f.lathe("white", (20.4, 0, z), (20.4, 0, z + 1.25), [(0.20, 0), (0.16, 0.2), (0.16, 0.8), (0.26, 0.86), (0.26, 0.97), (0.12, 1)], 24)
    f.box("grey", (17.6, 3.6, z + 0.45), (1.6, 1.1, 0.9), 0.05, 2)
    for x, y, h in ((13.4, 10.4, 7.6), (13.4, -10.4, 7.6), (19.4, 9.0, 5.2)):
        f.lathe("white", (x, y, z), (x, y, z + h), [(0.07, 0), (0.05, 0.1), (0.018, 0.12), (0.008, 1)], 8)


def radome(x, y, z, r, stand):
    f.lathe("white", (x, y, z), (x, y, z + stand), [(0.24, 0), (0.17, 0.12), (0.17, 0.85), (r * 0.7, 1)], 22)
    profile = [(r * 0.72, 0), (r * 0.96, 0.10)] + [(r * math.cos(a), 0.36 + 0.64 * math.sin(a)) for a in np.linspace(-0.2, math.pi / 2 - 0.02, 14)]
    f.lathe("dome", (x, y, z + stand), (x, y, z + stand + 1.62 * r), profile, 36)


def searchlight(foot, lean):
    foot = V(foot)
    f.lathe("white", foot, foot + UP * 0.75, [(0.13, 0), (0.08, 0.2), (0.08, 1)], 16)
    for s in SIDES:
        f.box("white", foot + V((0, s * 0.32, 1.0)), (0.08, 0.04, 0.52), 0.01, 1)
    f.box("white", foot + UP * 0.76, (0.08, 0.68, 0.05), 0.01, 1)
    with f.turned(foot + UP * 1.10, "Y", lean):
        f.lathe("white", (-0.30, 0, 0), (0.30, 0, 0), [(0.10, 0), (0.24, 0.2), (0.28, 0.5), (0.29, 1), (0.25, 1), (0.24, 0.85)], 28)
        f.lathe("glass", (0.20, 0, 0), (0.26, 0, 0), [(0.25, 0), (0.24, 0.6), (0.01, 1)], 28)


def funnels():
    """two broad buff stacks with black caps and a badge on either side"""
    for (x, top), foot in zip(FUNNELS, (BOAT_DECK, BOAT_DECK)):
        long, wide = 3.75, 3.05
        oval = lambda k, z: [V((x + long * k * math.copysign(abs(math.cos(a)) ** 0.86, math.cos(a)), wide * k * math.copysign(abs(math.sin(a)) ** 0.86, math.sin(a)), z)) for a in np.linspace(0, math.tau, 64, endpoint=False)]
        steps = [("buff", foot - 0.05, 1.03), ("buff", foot + 0.35, 1.03), ("buff", foot + 0.42, 1.0), ("buff", top - 1.75, 0.97), ("black", top - 1.75, 0.99), ("black", top - 1.6, 1.01), ("black", top - 0.25, 1.01), ("black", top - 0.05, 1.03), ("black", top, 1.02), ("black", top, 0.90), ("black", top - 0.8, 0.88)]
        sheet(lambda i: steps[i][0], [oval(k, z) for _, z, k in steps], (x, 0, (foot + top) / 2), closed=True)
        f.add("black", oval(0.885, top - 0.75), [list(range(64))])
        for u, v, r, h in ((1.6, 0.9, 0.52, 0.75), (1.6, -0.9, 0.52, 0.75), (-0.2, 1.3, 0.42, 0.65), (-0.2, -1.3, 0.42, 0.65), (-1.9, 0.0, 0.62, 0.9)):
            f.lathe("black", (x + u, v, top - 0.8), (x + u, v, top - 0.8 + h + 0.2), [(r, 0), (r, 1), (r * 0.88, 1), (r * 0.88, 0.5), (0.01, 0.5)], 26)
        for h in (0.45, 0.72):
            z = lerp(foot, top - 1.75, h)
            f.tube("buff", [p for p in oval(lerp(1.0, 0.97, h) + 0.006, z)], 0.045, 8, closed=True)
        for side in SIDES:
            y = wide * 0.985
            with f.wall((x, side * (y - 0.03), lerp(foot, top, 0.60)), (-side, 0, 0), UP):
                f.lathe("letters", (0, 0, -0.1), (0, 0, 0.045), [(0.98, 0), (0.98, 1), (0.90, 1)], 48)
                f.lathe("letters", (0, 0, -0.1), (0, 0, 0.05), [(0.92, 0), (0.92, 1), (0.01, 1)], 48)
            anchor_badge(V((x, side * (y + 0.025), lerp(foot, top, 0.60))), V((-side, 0, 0)), UP, 0.80, 0.014)
        ladder((x - long - 0.26, 0, foot), top - 0.3, (-1, 0, 0), "buff", caged=True)


def mast():
    """the black pole mast on the forward funnel, with the conning station aloft"""
    c, foot = V((FUNNELS[0][0], 0, 0)), FUNNELS[0][1] - 0.8
    at = lambda z, x=0.0, y=0.0: V((c.x + x, y, z))
    f.lathe("black", at(foot), at(37.6), [(1.02, 0), (0.86, 0.35), (0.62, 0.6), (0.36, 1)], 32)
    for a in np.linspace(0, math.tau, 6, endpoint=False):
        foot_, top_ = at(foot + 0.1, 2.5 * math.cos(a), 2.05 * math.sin(a)), at(30.9, 0.85 * math.cos(a), 0.85 * math.sin(a))
        f.tube("black", [foot_, top_], 0.11, 10)
    for t in (0.35, 0.7):
        f.tube("black", [at(foot + 0.1, 2.5 * math.cos(a), 2.05 * math.sin(a)).lerp(at(30.9, 0.85 * math.cos(a), 0.85 * math.sin(a)), t) for a in np.linspace(0, math.tau, 24, endpoint=False)], 0.055, 8, closed=True)
    conning(at(31.0))
    for z, r in ((34.6, 1.35), (37.4, 0.95)):
        f.lathe("black", at(z), at(z + 0.10), [(r, 0), (r, 1), (0.01, 1)], 28)
        f.lathe("black", at(z - 0.7), at(z), [(0.45, 0), (r * 0.92, 1)], 24)
        guard([at(z + 0.1, (r - 0.05) * math.cos(a), (r - 0.05) * math.sin(a)) for a in np.linspace(0, math.tau, 13)], 0.95, 2, 0.8, "black")
    for z, long, out in ((35.5, 1.95, 0.8), (38.3, 1.45, 0.55)):
        f.box("black", at(z - 0.55, out, 0), (0.9, 0.5, 0.10), 0.02, 1)
        f.lathe("grey", at(z - 0.5, out), at(z - 0.02, out), [(0.24, 0), (0.24, 0.7), (0.12, 1)], 18)
        f.box("dome", at(z + 0.08, out), (0.22, 2 * long, 0.22), 0.06, 4)
    f.lathe("black", at(37.5), at(MAST_TOP), [(0.20, 0), (0.10, 0.6), (0.03, 1)], 14)
    for z, long in ((36.4, 3.3), (39.6, 1.9)):
        f.tube("black", [at(z, 0, -long), at(z, 0, long)], 0.075, 10)
        for y in (-long, -0.62 * long, 0.62 * long, long):
            f.lathe("black", at(z, 0, y), at(z + (1.5 if abs(y) > 2 else 0.9), 0, y), [(0.035, 0), (0.030, 0.6), (0.010, 1)], 8)
        for s in SIDES:
            f.tube("black", [at(z - 0.05, 0, s * long * 0.7), at(z - 0.9, 0, s * 0.3)], 0.040, 8)
    f.lathe("lamp", at(38.9, 0.24), at(39.2, 0.24), [(0.10, 0), (0.13, 0.4), (0.09, 1), (0.01, 1)], 16)
    ladder(at(foot + 0.1, -1.0), 31.1, (-1, 0, 0), "black", caged=True)
    for s in SIDES:
        for z, x, y, h in ((36.4, 16.0, 9.6, BRIDGE_TOP + 0.3), (36.4, -14.0, 6.8, BOAT_DECK + 0.4)):
            f.tube("wire", [at(z, 0, s * 2.6), V((x, s * y, h))], 0.018, 5, ends=False)


def conning(foot):
    """the enclosed position from which she is steered through the ice"""
    r, z0, z1 = 1.75, foot.z, foot.z + 2.35
    ring = lambda k, z: [V((foot.x + k * math.cos(a), k * math.sin(a), z)) for a in np.linspace(0, math.tau, 12, endpoint=False) + math.pi / 12]
    sill, head = z0 + 1.0, z0 + 1.85
    f.lathe("black", foot - UP * 0.75, foot, [(0.8, 0), (1.55, 0.9), (1.55, 1)], 24)
    middle = foot + UP * 1.2
    sheet("black", [ring(r, z0), ring(r, sill)], middle, closed=True)
    sheet("glass", [ring(r - 0.03, sill), ring(r + 0.06, head)], middle, closed=True)
    sheet("black", [ring(r + 0.08, head), ring(r + 0.12, z1 - 0.12), ring(r * 0.85, z1)], middle, closed=True)
    f.add("black", ring(r * 0.85, z1), [list(range(12))])
    f.add("black", ring(r, z0), [list(range(12))[::-1]])
    for a, b in zip(ring(r, sill - 0.03), ring(r + 0.09, head + 0.03)):
        f.tube("black", [a, b], 0.055, 8)
    f.lathe("black", foot + UP * 0.02, foot + UP * 0.08, [(r + 0.75, 0), (r + 0.75, 1), (0.01, 1)], 32)
    guard([foot + V(((r + 0.68) * math.cos(a), (r + 0.68) * math.sin(a), 0.08)) for a in np.linspace(0, math.tau, 17)], 1.0, 2, 0.9, "black")


def crane(foot, tall, reach, sweep, droop, stout=1.0):
    """a slewing pedestal crane with its two-part boom laid along its rest"""
    foot = V(foot)
    f.lathe("buff", foot, foot + UP * tall, [(1.15 * stout, 0), (1.15 * stout, 0.05), (0.88 * stout, 0.10), (0.82 * stout, 0.86), (1.05 * stout, 0.90), (1.05 * stout, 1)], 36)
    for k in range(18):
        a = math.tau * k / 18
        p = foot + V((1.03 * stout * math.cos(a), 1.03 * stout * math.sin(a), 0.05 * tall))
        f.lathe("steel", p, p + UP * 0.07, [(0.04, 0), (0.04, 0.7), (0.02, 1)], 6)
    with f.turned(foot + UP * tall, "Z", sweep):
        f.lathe("grey", (0, 0, 0), (0, 0, 0.18), [(1.0 * stout, 0), (1.0 * stout, 1)], 32)
        for s in SIDES:
            with f.wall((0, s * 0.62 * stout + 0.05, 0.16), (1, 0, 0), UP):
                f.prism("buff", [(-1.15 * stout, 0), (0.95 * stout, 0), (0.62 * stout, 1.7 * stout), (0.1, 2.1 * stout), (-0.75 * stout, 1.5 * stout)], 0, 0.10, 0.02, 2)
        f.box("buff", (-0.55 * stout, 0, 0.75 * stout), (1.0 * stout, 1.15 * stout, 1.1 * stout), 0.06, 2)
        f.lathe("grey", (-0.95 * stout, -0.45 * stout, 1.5 * stout), (-0.95 * stout, 0.45 * stout, 1.5 * stout), [(0.40 * stout, 0), (0.40 * stout, 0.05), (0.27 * stout, 0.08), (0.27 * stout, 0.92), (0.40 * stout, 0.95), (0.40 * stout, 1)], 24)
        cab = V((0.55 * stout, 1.15 * stout, 0.95))
        f.box("buff", cab - UP * 0.35, (1.25, 0.95, 0.85), 0.05, 2)
        f.box("glass", cab + UP * 0.42, (1.18, 0.90, 0.75), 0.05, 2)
        f.box("buff", cab + UP * 0.84, (1.32, 1.02, 0.10), 0.03, 2)
        for dx in (-0.59, 0.59):
            for dy in (-0.45, 0.45):
                f.box("buff", cab + V((dx, dy, 0.42)), (0.08, 0.08, 0.8), 0.015, 1)
        heel = V((0.12 * stout, 0, 0.16 + 1.72 * stout))
        knee = heel + V((reach * 0.56, 0, droop[0]))
        tip = knee + V((reach * 0.44, 0, droop[1]))
        f.lathe("steel", heel - V((0, 0.8 * stout, 0)), heel + V((0, 0.8 * stout, 0)), [(0.16 * stout, 0), (0.16 * stout, 1)], 20)
        for a, b, wide, deep in ((heel, knee, 0.62 * stout, 0.85 * stout), (knee, tip, 0.46 * stout, 0.62 * stout)):
            way = (b - a).normalized()
            up = V((-way.z, 0, way.x))
            rows = [[a.lerp(b, t) + V((0, s * wide / 2, 0)) + up * (d * deep / 2 * k) for s, d in ((1, 1), (-1, 1), (-1, -1), (1, -1))] for t, k in ((0, 0.55), (0.12, 1.0), (0.75, 0.9), (1, 0.55))]
            sheet("buff", rows, a.lerp(b, 0.5), closed=True)
            for q, row in ((a, rows[0]), (b, rows[-1])):
                f.add("buff", row, [[0, 1, 2, 3], [3, 2, 1, 0]])
        f.lathe("steel", knee - V((0, 0.45 * stout, 0)), knee + V((0, 0.45 * stout, 0)), [(0.20 * stout, 0), (0.20 * stout, 1)], 20)
        for a, b, r in ((V((0.75 * stout, 0, 0.45)), heel.lerp(knee, 0.42) - UP * 0.42 * stout, 0.15 * stout), (heel.lerp(knee, 0.55) + UP * 0.45 * stout, knee.lerp(tip, 0.22) + UP * 0.36 * stout, 0.11 * stout)):
            f.rod("grey", a, a.lerp(b, 0.62), r, 18)
            f.rod("steel", a.lerp(b, 0.6), b, r * 0.6, 14)
        sheave = tip - UP * 0.12
        f.lathe("grey", sheave - V((0, 0.12, 0)), sheave + V((0, 0.12, 0)), [(0.30, 0), (0.30, 0.15), (0.22, 0.3), (0.22, 0.7), (0.30, 0.85), (0.30, 1)], 24)
        hang = tip + V((0.28, 0, -1.0))
        f.rod("wire", tip + V((0.28, 0, -0.1)), hang, 0.018, 8)
        f.lathe("yellow", hang + UP * 0.05, hang - UP * 0.45, [(0.05, 0), (0.16, 0.2), (0.16, 0.8), (0.06, 1)], 18)
        f.tube("steel", [hang + V((0.10 * math.cos(a), 0, -0.56 + 0.11 * math.sin(a))) for a in np.linspace(1.5, -2.8, 14)], 0.026, 8)


def cranes():
    z = FLIGHT_DECK
    for side in SIDES:
        crane((-29.0, side * 10.55, deck(-29)), 4.6, 11.3, 3 * side, (0.9, -0.35), 1.0)
        rest = V((-18.4, side * 10.05, HOUSE_DECK))
        f.box("buff", rest + UP * 1.75, (0.30, 0.30, 3.5), 0.03, 1)
    x = 38.5
    crane((x, 4.4, deck(x)), 1.5, 11.5, 176, (0.30, -0.25), 0.78)
    f.box("buff", (28.0, 4.9, deck(28) + 1.35), (0.24, 0.24, 2.7), 0.03, 1)
    f.box("buff", (28.0, 4.9, deck(28) + 2.75), (0.30, 1.0, 0.14), 0.03, 1)


def hatch(x, y, long, wide):
    z = deck(x) + 0.02
    f.box("deck", (x, y, z + 0.33), (long, wide, 0.66), 0.05, 2)
    f.box("grey", (x, y, z + 0.72), (long + 0.18, wide + 0.18, 0.14), 0.04, 2)
    for u in np.linspace(-0.42, 0.42, 5):
        for s in SIDES:
            f.box("steel", (x + u * long, y + s * (wide / 2 + 0.07), z + 0.56), (0.10, 0.12, 0.26), 0.02, 1)


def vent(x, y, z, tall=1.0, r=0.17):
    f.lathe("white", (x, y, z), (x, y, z + tall), [(r, 0), (r, 0.68), (r * 2, 0.72), (r * 2, 0.92), (r * 0.6, 1)], 20)


def foredeck():
    """breakwater, hatches, windlasses and mooring gear inside the forecastle's bulwark"""
    height = lambda x: deck(x)
    edge = lambda y: 45.2 - 2.4 * (abs(y) / 8.0) ** 1.2
    ys = np.linspace(-8.2, 8.2, 13)
    for flip in (False, True):
        sheet("white" if flip else "deck", [[V((edge(y) + 0.32 * h + (0.0 if flip else 0.07), y, height(edge(y)) + 1.5 * h)) for y in ys] for h in (0, 1)], (200 if flip else -200, 0, 12))
    f.tube("white", [V((edge(y) + 0.32, y, height(edge(y)) + 1.5)) for y in ys], 0.06, 8)
    for y in ys[1:-1:2]:
        x, z = edge(y), height(edge(y))
        wedge("deck", [V((x + a, y + d, z + h)) for d in (-0.03, 0.03) for a, h in ((0, 0), (-1.0, 0), (0.25, 1.35))])
    hatch(31.0, 0.0, 4.4, 3.6)
    hatch(37.0, -4.2, 2.6, 2.4)
    for side in SIDES:
        with f.turned((48.6, side * 2.55, height(50.0)), "Z", 0):
            with f.frame(Matrix.Scale(0.72, 4)):
                windlass(side)
        for x, y, turn in ((54.6, 2.6, 58 * side), (42.4, 8.8, 14 * -side), (26.5, 10.6, 0)):
            bitts(x, side * y, height(x), turn)
        for x, y in ((46.6, 6.4), (28.6, 8.2), (39.8, 9.2)):
            vent(x, side * y, height(x))
    staff = V((57.8, 0, height(57.8)))
    f.lathe("white", staff, staff + UP * 5.6, [(0.10, 0), (0.08, 0.3), (0.035, 1)], 14)
    f.lathe("lamp", staff + UP * 5.6, staff + UP * 5.8, [(0.06, 0), (0.08, 0.5), (0.01, 1)], 12)


def anchors():
    for side in SIDES:
        x, z = 48.6, 8.1
        p = lambda a, h: V((a, side * breadth(a, h), h))
        right, up = (p(x - side * 0.4, z) - p(x + side * 0.4, z)).normalized(), (p(x, z + 0.4) - p(x, z - 0.4)).normalized()
        out = right.cross(up).normalized()
        with f.wall(p(x, z), right, out.cross(right)):
            f.surround("hull", (0, 0.0, 0.0), 2.5, 2.7, 0.35, [(0.0, 0.03), (0.0, 0.16), (0.10, 0.18), (0.22, 0.02)], 6)
            f.prism("black", [(q.x, q.y) for q, _ in f.rounded_path(2.5, 2.7, 0.35, 6)], -0.02, 0.035, 0, 1)
            f.lathe("black", (0, 0.72, 0.0), (0, 0.72, 0.22), [(0.62, 0), (0.60, 0.7), (0.42, 1), (0.34, 0.5)], 30)
            f.box("iron", (0, 0.10, 0.24), (0.24, 1.6, 0.24), 0.05, 2)
            f.box("iron", (0, -0.78, 0.26), (1.45, 0.42, 0.42), 0.12, 4)
            for d in SIDES:
                f.prism("iron", [(d * 0.46, -0.78), (d * 0.76, -0.74), (d * 0.82, 0.10), (d * 0.64, 0.52), (d * 0.50, 0.02)], 0.16, 0.36, 0.05, 2)


def boats():
    """the rescue boats under their davits on the house's side deck"""
    from ferry_rescue_boat import arch, collar, console, cradle, outboard, seat, shell
    for side in SIDES:
        x, y = -10.9, side * 9.25
        with f.frame(Matrix.Translation((x, y, HOUSE_DECK + 0.02)) @ Matrix.Scale(1.28, 4)):
            for part in (collar, shell, console, seat, arch, outboard, cradle):
                part()
        for u in (-1.9, 1.7):
            arm = f.curve([(x + u, side * 7.9, HOUSE_DECK), (x + u, side * 7.9, HOUSE_DECK + 2.6), (x + u, side * 8.3, HOUSE_DECK + 3.75), (x + u, side * 9.35, HOUSE_DECK + 4.05)], 8)
            f.tube("buff", arm, 0.13, 12)
            f.rod("buff", V((x + u, side * 7.9, HOUSE_DECK + 1.4)), V((x + u, side * 8.75, HOUSE_DECK + 3.80)), 0.06, 10)
            f.lathe("steel", (x + u, side * 9.25, HOUSE_DECK + 3.9), (x + u, side * 9.25, HOUSE_DECK + 3.55), [(0.07, 0), (0.12, 0.3), (0.12, 0.8), (0.05, 1)], 16)
            f.rod("wire", (x + u, side * 9.25, HOUSE_DECK + 3.58), (x + u * 0.7, side * 9.25, HOUSE_DECK + 2.0), 0.012, 8)
        for k in range(3):
            raft(4.6 - 2.1 * k, side * 9.75, HOUSE_DECK)


def raft(x, y, z):
    """a liferaft in its canister on a cradle"""
    for u in (-0.42, 0.42):
        f.box("steel", (x + u, y, z + 0.17), (0.07, 0.72, 0.34), 0.01, 1)
    f.lathe("dome", (x - 0.78, y, z + 0.62), (x + 0.78, y, z + 0.62), [(0.05, 0), (0.29, 0.02), (0.36, 0.08), (0.36, 0.49), (0.38, 0.49), (0.38, 0.51), (0.36, 0.51), (0.36, 0.92), (0.29, 0.98), (0.05, 1)], 30)
    for u in (-0.42, 0.42):
        f.lathe("black", (x + u - 0.03, y, z + 0.62), (x + u + 0.03, y, z + 0.62), [(0.368, 0), (0.368, 1)], 30)


def housetop():
    """machinery between the funnels, domes on the hangar and vents along the roofs"""
    z = BOAT_DECK
    f.box("grey", (-4.0, 0, z + 1.45), (6.6, 5.4, 2.9), 0.08, 2)
    f.box("roof", (-4.0, 0, z + 2.95), (6.8, 5.6, 0.12), 0.03, 1)
    for side in SIDES:
        for x in (-5.8, -2.2):
            with f.wall((x, side * 2.7, z + 1.5), (-side, 0, 0), UP):
                f.surround("grey", (0, 0, 0), 2.6, 1.7, 0.05, [(0, 0), (0, 0.08), (0.07, 0.08), (0.07, 0)], 2)
                f.box("iron", (0, 0, 0.0), (2.58, 1.68, 0.02), 0.005, 1)
                for h in np.linspace(-0.75, 0.75, 11):
                    f.box("grey", (0, h, 0.035), (2.54, 0.05, 0.08), 0.01, 1)
        for x, y, tall in ((1.2, 5.8, 1.5), (-9.2, 5.6, 1.4), (-18.0, 6.0, 1.3), (-18.6, 3.4, 1.0)):
            vent(x, side * y, z, tall, 0.24)
        radome(-22.4, side * 5.9, 13.4, 0.95, 0.9)
        f.box("white", (-26.4, side * 3.2, 13.4 + 0.5), (2.2, 1.6, 1.0), 0.06, 2)
    f.box("white", (-21.6, 0, 13.4 + 0.9), (1.8, 2.4, 1.8), 0.06, 2)
    f.lathe("white", (-24.4, 0, 13.4), (-24.4, 0, 21.0), [(0.16, 0), (0.12, 0.5), (0.05, 1)], 14)
    f.tube("white", [V((-24.4, -1.4, 18.6)), V((-24.4, 1.4, 18.6))], 0.045, 8)
    f.lathe("lamp", (-24.4, 0, 21.0), (-24.4, 0, 21.25), [(0.09, 0), (0.12, 0.4), (0.01, 1)], 14)


def running_gear():
    """three screws in their bossings and one deep rudder"""
    for x, y, z in SCREWS:
        hub, r = V((x, y, z)), SCREW_RADIUS
        ahead = 15.0 if y else 8.0
        nose = V((x + ahead, y * 0.80, z + (1.4 if y else 0.6)))
        rows = [[(hub + V((0.9, 0, 0))).lerp(nose, t) + V((0, k * math.cos(a), k * 1.15 * math.sin(a))) for a in np.linspace(0, math.tau, 24, endpoint=False)] for t, k in ((0, 0.62), (0.08, 0.78), (0.4, 0.95), (0.8, 0.8), (1.0, 0.3))]
        sheet("bottom", rows, hub.lerp(nose, 0.5), closed=True)
        if y:
            for u in (2.4,):
                a, b = hub + V((u, 0, 0.2)), V((x + u + 0.6, y * 0.72, -1.6))
                f.tube("bottom", [a, b], 0.32, 14)
                f.tube("bottom", [a, V((x + u + 0.6, y * 0.18, z + 1.2))], 0.32, 14)
        f.lathe("bronze", hub + V((0.95, 0, 0)), hub - V((1.35, 0, 0)), [(0.62, 0), (0.78, 0.15), (0.80, 0.5), (0.58, 0.8), (0.05, 1)], 32)
        for k in range(4):
            a = k * math.pi / 2 + 0.5
            out, round_ = V((0, math.cos(a), math.sin(a))), V((0, -math.sin(a), math.cos(a)))
            hand = -1 if y < 0 else 1
            blade = []
            for t in np.linspace(0.26, 1, 12):
                wide, pitch = 1.75 * math.sin(math.pi * min(t * 0.80 + 0.14, 1)) ** 0.75, math.radians(lerp(58, 25, t))
                blade.append([hub + out * (r * t) + (round_ * math.cos(pitch) * hand + V((1, 0, 0)) * math.sin(pitch)) * (u * wide / 2) for u in np.linspace(-1, 1, 9)])
            for flip in (False, True):
                sheet("bronze", blade, hub + V((9, 0, 0)), flip=flip)
    chord = lambda z: (lerp(-56.2, -55.2, clamp((z + 8.2) / 6)), lerp(-51.8, -51.6, clamp((z + 8.2) / 6)))
    foil = [(t, 0.30 * math.sin(math.pi * (1 - t) ** 0.62) ** 0.9 * s) for s, ts in ((1, np.linspace(0, 1, 14)), (-1, np.linspace(1, 0, 14)[1:-1])) for t in ts]
    rows = [[V((lerp(*chord(z), t), y, z)) for t, y in foil] for z in (-8.2, -5, -1.9)]
    sheet("bottom", rows, (-53.8, 0, -5), closed=True)
    for z, up in ((-8.2, False), (-1.9, True)):
        flat("bottom", [p.xy for p in rows[0 if not up else -1]], z, up)
    f.lathe("bottom", (-53.0, 0, -2.6), (-53.0, 0, 1.0), [(0.42, 0), (0.42, 1)], 20)


VIEWS = {
    "whole": ((105, 105, 34), (2, 0, 10), 40), "side": ((0, 220, 12), (0, 0, 14), 58), "bow": ((104, 24, 9), (40, 0, 9), 45), "name": ((-84, 7, 8), (-60, 0, 6.3), 60), "aft": ((-95, 60, 34), (-15, 0, 10), 40), "bridge": ((52, 22, 24), (18, 0, 17), 40), "foredeck": ((66, 14, 27), (42, 0, 11), 40), "mast": ((32, 24, 32), (7, 0, 31), 50), "hangar": ((-56, 14, 17), (-24, 0, 10), 32),
    "funnel": ((-8, 32, 23), (-6, 0, 16), 34), "boats": ((-22, 24, 16), (-12, 9, 12.2), 50), "openings": ((-48, 30, 8), (-45, 10, 6), 45), "screw": ((-78, 32, -10), (-46, 0, -4), 45), "over": ((0, 1, 200), (0, 0, 0), 50), "anchor": ((66, 26, 8), (48.6, 8, 8), 70), "crane": ((-44, 26, 15), (-27, 9, 12), 45),
}
PARTS = (hull, names, decks, house, tower, bridge, monkey_island, funnels, mast, cranes, foredeck, anchors, boats, housetop, running_gear)


def picture_it(names_):
    assemble("icebreaker", PARTS, COLOURS, {})
    use_gpu(16)
    scene = bpy.context.scene
    scene.view_settings.view_transform = "AgX"
    scene.world = bpy.data.worlds.new("sky")
    scene.world.use_nodes = True
    scene.world.node_tree.nodes["Background"].inputs[0].default_value = (0.55, 0.70, 0.88, 1)
    scene.world.node_tree.nodes["Background"].inputs[1].default_value = 0.8
    bpy.data.materials["windscreen"].node_tree.nodes["Principled BSDF"].inputs["Alpha"].default_value = 0.25
    sun = bpy.data.objects.new("sun", bpy.data.lights.new("sun", "SUN"))
    sun.data.energy, sun.data.angle, sun.rotation_euler = 4.5, 0.01, (-0.75, 0.45, 0.25)
    scene.collection.objects.link(sun)
    if "screw" not in names_:
        bpy.ops.mesh.primitive_plane_add(size=3000)
        bpy.context.object.data.materials.append(material("sea", (0.004, 0.022, 0.034), 0.15))
    for name in names_:
        look(f"ib-{name}", *VIEWS[name], (1200, 800), 0.2)


if __name__ == "__main__":
    mode = sys.argv[sys.argv.index("--") + 1]
    if mode == "look":
        picture_it(sys.argv[sys.argv.index("--") + 2:] or list(VIEWS))
    else:
        room.walls = {}
        bake("icebreaker", PARTS, mode, {}, [], COLOURS, {}, clear=("windscreen",))
