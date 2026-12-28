"""Builds RMS Titanic as she sailed and writes /tmp/lv1/titanic-raw.glb and /tmp/lv1/titanic_light.npy.
Run: blender -b --factory-startup --python titanic.py -- look|draft|final [views]"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from motoryacht_kit import *
from room_bake import assemble, bake, look
from titanic_lines import A, B, BOAT, C, D, DRAUGHT, HALF, POST, STEM, STERN, breadth, clamp, ease, lerp, sheer, stem, stern
from titanic_sidelights import A_WINDOWS, B_WINDOWS, C_ROUND, C_SQUARE, FORECASTLE, HULL, POOP

COLOURS = {
    "hull": ((0.012, 0.012, 0.013), 0.4), "gold": ((0.55, 0.33, 0.05), 0.4), "white": ((0.80, 0.80, 0.77), 0.45), "red": ((0.20, 0.035, 0.022), 0.6), "pine": ((0.50, 0.37, 0.22), 0.7), "roof": ((0.36, 0.38, 0.39), 0.7),
    "buff": ((0.56, 0.31, 0.09), 0.5), "soot": ((0.012, 0.012, 0.012), 0.6), "teak": ((0.16, 0.065, 0.028), 0.5), "spar": ((0.30, 0.15, 0.055), 0.5), "glass": ((0.02, 0.025, 0.03), 0.05), "dome": ((0.55, 0.58, 0.58), 0.2),
    "iron": ((0.02, 0.02, 0.021), 0.5), "wire": ((0.05, 0.05, 0.05), 0.5), "bronze": ((0.42, 0.24, 0.07), 0.3, 1.0), "brass": ((0.70, 0.46, 0.16), 0.25, 1.0), "canvas": ((0.52, 0.48, 0.40), 0.9), "rope": ((0.36, 0.28, 0.17), 0.9),
    "steel": ((0.30, 0.31, 0.31), 0.5), "windscreen": ((0.6, 0.65, 0.65), 0.02), "navRed": ((0.6, 0.02, 0.01), 0.3), "navGreen": ((0.02, 0.45, 0.1), 0.3), "lamp": ((1.0, 0.82, 0.55), 0.5), "wheel": ((0.16, 0.065, 0.028), 0.4), "litglass": ((0.30, 0.19, 0.08), 0.1), "dial": ((0.75, 0.72, 0.62), 0.4),
}
FUNNELS = (58.9, 22.7, -12.6, -47.9)
RAKE = 0.1735
AFT_OF_BRIDGE_DECK, FRONT, WELL, FORECASTLE_BREAK, POOP_BREAK = -85.9, 76.6, 79.2, 94.2, -102.0
FORE_END, ENCLOSED = 74.4, 66.6
STEERING = (74.1, 0, BOAT + sheer(75) + 1.26)
at_level = lambda level: lambda x: level + sheer(x)
SIDES = (1, -1)


def stations(x0, x1, step=2.0):
    n = max(round((x1 - x0) / step), 1)
    return [lerp(x0, x1, k / n) for k in range(n + 1)]


def quads(mat, rows, ref):
    sheet(mat, rows, ref)


def shell(bands):
    """the plating from the keel to the shelter deck, painted in bands of (material, low, high) heights"""
    spread = [0.5 - 0.5 * math.cos(math.pi * k / 150) for k in range(151)]
    spread = [lerp(t, k / 150, 0.45) for k, t in enumerate(spread)]
    for side in SIDES:
        for mat, low, high, count in bands:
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


def hull():
    load, strake = lambda x: 0.32, lambda x: C + sheer(x) - 0.27
    shell([("red", lambda x: -DRAUGHT, load, 18), ("hull", load, strake, 16), ("gold", strake, at_level(C), 1)])
    keel = [V((x, y, -DRAUGHT - 0.02)) for x in stations(POST, 118, 4) for y in (-0.5, 0.5)]
    sheet("red", [keel[0::2], keel[1::2]], (0, 0, 0))
    for side in SIDES:
        line = [V((x, side * (breadth(x, -8.2) - 0.05), -8.2)) for x in stations(-46, 46, 4)]
        fin = [p + V((0, side * 0.42 * clamp(min(p.x + 46, 46 - p.x) / 6), -0.42 * clamp(min(p.x + 46, 46 - p.x) / 6))) for p in line]
        sheet("red", [line, fin], (0, 0, 3))
        sheet("red", [line, fin], (0, 0, -40))


def plating(mat, x0, x1, low, high, out=0.0, rows=1, step=2.0):
    """side plating that carries the ship's own side upwards"""
    for side in SIDES:
        sheet(mat, [[V((x, side * (breadth(x, min(z, 13.6)) + out), z)) for x in stations(x0, x1, step) for z in (lerp(low(x), high(x), r / rows),)] for r in range(rows + 1)], ((x0 + x1) / 2, 0, low((x0 + x1) / 2)))


def around_the_stern(z):
    """points round the counter from the poop break on one side to the other"""
    xs = [lerp(POOP_BREAK, stern(z), 1 - (1 - k / 40) ** 2.4) for k in range(41)]
    port = [V((x, breadth(x, z))) for x in xs]
    return port + [V((p.x, -p.y)) for p in port[-2::-1]]


def white_works():
    c, b, a, boat = (at_level(v) for v in (C, B, A, BOAT))
    plating("white", AFT_OF_BRIDGE_DECK, WELL, c, b, rows=2)
    plating("white", -60.5, 71.5, b, a, rows=2)
    plating("white", FORECASTLE_BREAK, stem(C + 3.75) - 0.02, c, b, rows=2, step=1.2)
    rows = [[V((p.x, p.y, lerp(C, B, h) + sheer(p.x))) for p in around_the_stern(12.4)] for h in (0, 0.5, 1)]
    sheet("white", rows, (-112, 0, 12))
    for x, z0, z1 in ((FORECASTLE_BREAK, C, B), (POOP_BREAK, C, B), (WELL, C, B), (AFT_OF_BRIDGE_DECK, C, B)):
        wide = breadth(x, 12)
        back = 1 if x in (FORECASTLE_BREAK, AFT_OF_BRIDGE_DECK) else -1
        sheet("white", [[V((x, y, z + sheer(x))) for y in np.linspace(-wide, wide, 9)] for z in (z0, z1)], (x + back * 5, 0, 10))


def deck(mat, x0, x1, level, over=0.0, camber=0.14, half=None):
    wide = half or (lambda x: breadth(x, min(level + sheer(x), 13.6)) + over)
    rows = []
    for x in stations(x0, x1, 3.0):
        w = wide(x)
        rows.append([V((x, w * t, level + sheer(x) + camber * (1 - t * t) * (w / HALF) ** 2)) for t in np.linspace(-1, 1, 9)])
    sheet(mat, rows, (0, 0, -300))


def edging(x0, x1, level, over, thick=0.34, half=None):
    """the painted edge and underside of a deck that shows from outboard"""
    wide = half or (lambda x: breadth(x, 13.6) + over)
    for side in SIDES:
        sheet("white", [[V((x, side * wide(x), level + sheer(x) + d)) for x in stations(x0, x1, 3.0)] for d in (0.03, -thick)], (0, 0, level))
    sheet("white", [[V((x, w * t, level + sheer(x) - thick)) for t in (-1, -0.5, 0, 0.5, 1) for w in (wide(x),)] for x in stations(x0, x1, 3.0)], (0, 0, 300))


def boat_deck_half(x):
    return 14.3


def front_at(y):
    """how far forward the curved face of the bridge stands"""
    return 77.45 - 2.95 * (abs(y) / 14.3) ** 2.2


def fore_edge(level, half, back, under=0.34):
    """a deck's curved forward end with its painted edge"""
    ys = np.linspace(-half, half, 37)
    rows = [[V((lerp(back, front_at(y) - 0.05, t), y, level + sheer(back) + 0.02)) for y in ys] for t in (0, 1)]
    sheet("pine", rows, (back, 0, -300))
    sheet("white", [[p - V((0, 0, under)) for p in row] for row in rows], (back, 0, 300))
    sheet("white", [[p + V((0, 0, h)) for p in rows[1]] for h in (0.03, -under)], (back - 20, 0, level))


def decks():
    deck("pine", FORECASTLE_BREAK, stem(16) - 0.25, B)
    deck("pine", WELL - 3, FORECASTLE_BREAK + 0.5, C)
    deck("pine", POOP_BREAK - 0.5, AFT_OF_BRIDGE_DECK + 0.5, C)
    deck("pine", STERN + 0.15, POOP_BREAK, B, half=lambda x: breadth(x, 12.4))
    deck("pine", AFT_OF_BRIDGE_DECK, WELL, B)
    deck("pine", AFT_OF_BRIDGE_DECK, FORE_END, A, 0.25)
    deck("pine", -75.4, FORE_END, BOAT, 0.3, half=boat_deck_half)
    edging(AFT_OF_BRIDGE_DECK, FORE_END, A, 0.25)
    edging(-75.4, FORE_END, BOAT, 0.3, half=boat_deck_half)
    fore_edge(A, 14.3, FORE_END)
    fore_edge(BOAT, 14.3, FORE_END)
    for x, level, half in ((AFT_OF_BRIDGE_DECK, A, breadth(-85.9, 13.6) + 0.25), (-75.4, BOAT, 14.3)):
        sheet("white", [[V((x, y, level + sheer(x) + d)) for y in (-half, 0, half)] for d in (0.03, -0.34)], (x + 5, 0, level))


def ring_of(x0, x1, y0, y1, r=0.25):
    return rounded([(x1, y1, r), (x0, y1, r), (x0, y0, r), (x1, y0, r)], 3)


def lid(mat, path, height, up=True):
    bm, ring = bmesh.new(), []
    for p in path:
        if not ring or (V((*p, height(p.x))) - ring[-1].co).length > 1e-4:
            ring.append(bm.verts.new((p.x, p.y, height(p.x))))
    if (ring[0].co - ring[-1].co).length < 1e-4:
        bm.verts.remove(ring.pop())
    bm.faces.new(ring)
    bmesh.ops.triangulate(bm, faces=bm.faces[:], ngon_method="BEAUTY")
    bm.normal_update()
    for face in bm.faces:
        if (face.normal.z > 0) != up:
            face.normal_flip()
    f.take(mat, bm)


def house(path, level, tall, roof="roof", over=0.10, wall="white"):
    """a deckhouse standing on a sheered deck"""
    foot, middle = at_level(level), sum(path, V((0, 0))) / len(path)
    ref = (middle.x, middle.y, foot(middle.x) + tall / 2)
    sheet(wall, [[V((*p, foot(p.x) + h)) for p in path] for h in (-0.1, tall)], ref, closed=True)
    eaves = [p + m * over for p, m in zip(path, outward(path))]
    sheet("white", [[V((*p, foot(p.x) + h)) for p in ring] for ring, h in ((path, tall), (eaves, tall), (eaves, tall + 0.12))], ref, closed=True)
    lid(roof, eaves, lambda x: foot(x) + tall + 0.12)


BOXES = {
    "second_entrance": (-70.8, -62.8, -3.1, 3.1, 2.5), "smoke_roof": (-61.6, -41.3, -8.6, 8.6, 1.0), "fourth_casing": (-55.2, -40.3, -3.2, 3.2, 2.9), "aft_dome": (-38.6, -32.2, -3.15, 3.15, 1.5), "tank_room": (-32.2, -23.8, -6.9, 7.0, 2.7),
    "third_casing": (-19.9, -5.7, -3.1, 3.1, 2.9), "officers_mess": (-18.2, -10.5, -7.4, -3.1, 2.5), "lounge_roof": (-10.5, 20.6, -8.8, 8.8, 1.0), "lounge_raised": (-3.6, 3.1, -2.0, 2.0, 1.9), "second_casing": (15.7, 30.3, -3.1, 3.1, 2.9),
    "gymnasium": (15.8, 30.3, -8.5, -3.1, 2.7), "first_entrance": (30.3, 40.4, -8.5, 8.9, 2.7), "officers": (40.4, 66.8, -7.0, 7.2, 2.7), "first_casing": (51.6, 66.0, -3.2, 3.2, 3.3),
}


def houses():
    for x0, x1, y0, y1, tall in BOXES.values():
        house(ring_of(x0, x1, y0, y1), BOAT, tall)
    house(ring_of(-27.6, -24.2, -2.6, 2.6), BOAT, 4.6)
    house(ring_of(-68.6, -65.2, -1.8, 1.8), BOAT, 3.9)
    lounge = [(-6.8, 1.1, 2.6), (0.2, 1.1, 2.6)]
    for x, deep, half in lounge:
        for s in SIDES:
            house([V((x + half + 0.8, s * 8.7)), V((x + half, s * (8.8 + deep))), V((x - half, s * (8.8 + deep))), V((x - half - 0.8, s * 8.7))][::s], BOAT, 1.0)
    promenade = [(72.6, 8.8, 0.6), (-60.0, 8.8, 0.6), (-60.0, 5.2, 0.3), (-73.5, 5.2, 0.5)]
    house(rounded(mirrored(promenade), 4), A, BOAT - A - 0.36, over=0.0)
    house(ring_of(-80.0, -60.5, -10.2, 10.2, 0.5), B, A - B - 0.36, over=0.0)
    house(ring_of(-116.5, -108.5, -3.4, 3.4, 0.4), B, 2.2)
    house(ring_of(99.0, 102.4, -1.6, 1.6, 0.3), B, 2.1)


def framed(mat, x, y, z, w, h, side, arched=False, bars=1, rim="white", proud=0.03):
    """a window let into a wall that faces abeam"""
    with f.wall((x, side * y, z), (-side, 0, 0), (0, 0, 1)):
        window(mat, w, h, arched, bars, rim, proud)


def window(mat, w, h, arched=False, bars=1, rim="white", proud=0.03):
    head = [(w / 2 * math.cos(a), h / 2 - w / 2 + w / 2 * math.sin(a)) for a in np.linspace(0, math.pi, 9)] if arched else [(w / 2, h / 2), (-w / 2, h / 2)]
    ring = head + [(-w / 2, -h / 2), (w / 2, -h / 2)]
    f.add(pane_of(mat), [V((x, y, proud * 0.4)) for x, y in ring], [list(range(len(ring)))])
    for scale0, scale1, z0, z1 in ((0.0, 0.055, proud, proud), (0.055, 0.055, proud, 0.0), (0.0, 0.0, proud * 0.4, proud)):
        grow = lambda x, y, d: V((x + math.copysign(d, x) if abs(x) > 1e-6 else x, y + math.copysign(d, y), 0))
        verts = [grow(x, y, scale0) + V((0, 0, z0)) for x, y in ring] + [grow(x, y, scale1) + V((0, 0, z1)) for x, y in ring]
        n = len(ring)
        f.add(rim, verts, [[k, n + k, n + (k + 1) % n, (k + 1) % n] for k in range(n)])
    for k in range(1, bars + 1):
        x = -w / 2 + w * k / (bars + 1)
        f.add(rim, [V((x + dx, dy, proud * 0.8)) for dx, dy in ((-0.02, -h / 2), (0.02, -h / 2), (0.02, h / 2), (-0.02, h / 2))], [[0, 1, 2, 3]])


def pane_of(mat):
    """some of the cabins have their lights on"""
    return "litglass" if mat == "glass" and f.rng.random() < 0.62 else mat


def port(x, z, side, r=0.20, rim="iron", wide=None):
    y = side * (wide if wide is not None else breadth(x, min(z, 13.6)))
    e = 0.3
    along = V((2 * e, side * (breadth(x + e, min(z, 13.6)) - breadth(x - e, min(z, 13.6))), 0)) if wide is None else V((1, 0, 0))
    up = V((0, side * (breadth(x, min(z + e, 13.6)) - breadth(x, min(z - e, 13.6))), 2 * e)) if wide is None else V((0, 0, 1))
    out = along.cross(up).normalized()
    out = out if out.y * side > 0 else -out
    right = V((0, 0, 1)).cross(out).normalized()
    ring = [(right * math.cos(t) + out.cross(right) * math.sin(t)) for t in np.linspace(0, math.tau, 12, endpoint=False)]
    p, n = V((x, y, z)), len(ring)
    circles = [p + d * (r * wide_) + out * lift for wide_, lift in ((1.24, 0.0), (1.20, 0.03), (1.0, 0.03), (0.98, 0.012)) for d in ring]
    f.add(rim, circles, [[i * n + k, i * n + (k + 1) % n, (i + 1) * n + (k + 1) % n, (i + 1) * n + k] for i in range(3) for k in range(n)])
    f.add(pane_of("glass"), [p + d * r + out * 0.014 for d in ring], [list(range(n))])


def side_lights():
    for side in SIDES:
        for x, z in HULL:
            port(x, z, side, 0.17, "hull")
        for x in POOP:
            port(x, B + sheer(x) - 1.25, side, 0.17, "white")
        for x in FORECASTLE:
            port(x, B + sheer(x) - 1.25, side, 0.18, "white")
        for x in C_ROUND:
            port(x, C + sheer(x) + 1.55, side, 0.23, "white")
        for x in C_SQUARE:
            framed("glass", x, breadth(x, 11) + 0.0, C + sheer(x) + 1.45, 0.75, 0.95, side)
        for x, w in B_WINDOWS:
            framed("glass", x, breadth(x, 13.4), B + sheer(x) + 1.45, w, 1.18, side)
        for x in A_WINDOWS:
            framed("glass", x, 14.32, A + sheer(x) + 1.72, 0.66, 0.95, side)
        for k in range(26):
            x = -58.5 + 2.55 * k
            framed("glass", x + (0.4 if k % 3 else -0.3), 8.8, A + sheer(x) + 1.45, 1.05, 1.5, side, arched=True, bars=1, rim="teak")
        for x in (-78, -75.4, -72.8, -70.2, -67.6, -65):
            framed("glass", x, 10.2, B + sheer(x) + 1.4, 0.8, 1.0, side)


def bridge_front(x, level, half, n, tall, w, h, up):
    for k in range(n):
        y = -half + 2 * half * (k + 0.5) / n
        with f.wall((x, y, level + sheer(x) + up), (0, 1, 0), (0, 0, 1)):
            window("glass", w, h)


def superstructure_sides():
    a = at_level(A)
    out = lambda x: breadth(x, 13.6) + 0.22
    for side in SIDES:
        for x0, x1, low, high in ((-75.4, 7.2, 0.0, 1.08), (7.2, ENCLOSED, 0.0, BOAT - A - 0.3), (ENCLOSED, FORE_END, 0.0, 1.12)):
            xs = stations(x0, x1, 2.0)
            for skin, ref in ((out, 0), (lambda x: out(x) - 0.05, 60)):
                sheet("white", [[V((x, side * skin(x), a(x) + h)) for x in xs] for h in (low, high)], (0, side * ref, A + 0.5))
            if high < 2:
                f.tube("white", [V((x, side * (out(x) - 0.02), a(x) + high)) for x in xs], 0.05, 6)
        for x in np.arange(-75.2, 7.3, 2.65):
            f.box("white", (x, side * (out(x) - 0.07), a(x) + (BOAT - A) / 2), (0.16, 0.12, BOAT - A - 0.2), 0.01, 1)
        for x in (ENCLOSED, 68.4, 71.0, 73.6):
            f.box("white", (x, side * (out(x) - 0.07), a(x) + (BOAT - A) / 2), (0.22, 0.12, BOAT - A - 0.2), 0.01, 1)
        b = at_level(B)
        for x in list(np.arange(-85.6, -60.6, 2.5)) + [71.5, 73.4]:
            f.box("white", (x, side * (breadth(x, 13.4) - 0.1), b(x) + (A - B) / 2), (0.16, 0.14, A - B - 0.2), 0.01, 1)
        sheet("white", [[V((x, side * (breadth(x, 13.4) - 0.05), b(x) + h)) for x in stations(71.5, WELL, 1.5)] for h in (0, 1.15)], (0, 0, B))
        sheet("white", [[V((x, side * (breadth(x, 13.4) - 0.1), b(x) + h)) for x in stations(71.5, WELL, 1.5)] for h in (0, 1.15)], (74, side * 60, B))
    for level, top in ((A, BOAT), (B, A)):
        x = 72.6 if level == A else 73.2
        wide = 14.1 if level == B else 8.8
        sheet("white", [[V((x, y, z + sheer(x))) for y in np.linspace(-wide, wide, 7)] for z in (level, top - 0.3)], (x - 5, 0, level))
        bridge_front(x, level, wide - 0.8, 9 if level == A else 11, top - level, 0.72, 1.0, 1.5)
    for skin, back in ((0.0, -8), (-0.06, 40)):
        sheet("white", [[V((front_at(y) + skin, y, A + sheer(FORE_END) + h)) for y in np.linspace(-14.3, 14.3, 37)] for h in (-0.3, 1.12)], (FRONT + back, 0, A))
        sheet("white", [[V((WELL + skin, y, B + sheer(WELL) + h)) for y in np.linspace(-13.7, 13.7, 9)] for h in (0, 1.12)], (WELL + back, 0, B))
    for y in np.linspace(-13.9, 13.9, 8):
        f.box("white", (front_at(y) - 0.1, y, A + sheer(FORE_END) + 1.45), (0.14, 0.2, BOAT - A - 0.2), 0.01, 1)
    for x, back in ((WELL, 1), (AFT_OF_BRIDGE_DECK, -1), (POOP_BREAK, 1), (FORECASTLE_BREAK, -1)):
        for y in np.linspace(-9.5, 9.5, 8):
            with f.wall((x, y, C + sheer(x) + 1.5), (0, back, 0), (0, 0, 1)):
                window("glass", 0.55, 0.55, bars=0)


def ellipse(x, z, along, across, n=48):
    return [V((x + along * math.cos(a), across * math.sin(a), z + along * math.cos(a) * -RAKE)) for a in np.linspace(0, math.tau, n, endpoint=False)]


def funnels():
    long, wide = 3.735, 2.895
    for i, x in enumerate(FUNNELS):
        foot, top = BOAT + sheer(x) + 2.6, 42.1
        axis = lambda z: x - (z - foot) * RAKE
        split = lerp(foot, top, 0.705)
        ref = (axis((foot + top) / 2), 0, (foot + top) / 2)
        for mat, z0, z1 in (("buff", foot - 0.6, split), ("soot", split, top)):
            sheet(mat, [ellipse(axis(z), z, long, wide) for z in np.linspace(z0, z1, 5)], ref, closed=True)
        for z, grow, tall in ((split, 0.05, 0.16), (top - 0.12, 0.10, 0.22), (foot + 0.25, 0.10, 0.25)):
            sheet("soot" if z > split - 1 else "buff", [ellipse(axis(z + h), z + h, long + g, wide + g) for g, h in ((0, 0), (grow, 0), (grow, tall), (0, tall))], (axis(z), 0, z + tall / 2), closed=True)
        inner = [ellipse(axis(z), z, long - 0.12, wide - 0.12) for z in (top + 0.1, top - 6)]
        sheet("soot", inner, ref, flip=True, closed=True)
        lid_ring = ellipse(axis(top - 6), top - 6, long - 0.12, wide - 0.12)
        f.add("soot", lid_ring, [list(range(len(lid_ring)))])
        for end in (1, -1):
            pipe = [V((axis(z) + end * (long + 0.30), 0, z)) for z in (foot - 0.8, lerp(foot, top, 0.35), lerp(foot, top, 0.82))]
            for y in (-0.42, 0.42):
                f.tube("buff", [p + V((0, y, 0)) for p in pipe[:2]] + [V((axis(split) + end * (long + 0.3), y, split))], 0.17, 10)
                f.tube("soot", [V((axis(split) + end * (long + 0.3), y, split)), pipe[2] + V((0, y, 0))], 0.17, 10)
                f.lathe("soot", pipe[2] + V((0, y, -0.05)), pipe[2] + V((0, y, 0.35)), [(0.17, 0), (0.30, 0.6), (0.30, 1), (0.22, 1), (0.16, 0.5)], 12)
            for z in np.linspace(foot + 1.5, lerp(foot, top, 0.78), 6):
                f.box("soot" if z > split else "buff", (axis(z) + end * (long + 0.18), 0, z), (0.36, 1.1, 0.07), 0.01, 1)
        for side in SIDES:
            for a in (24, 52, 78, 102, 128, 156):
                a = math.radians(a)
                p = V((axis(split) + long * math.cos(a), side * wide * math.sin(a), split - 0.2))
                reach = 9.2 + 1.4 * abs(math.cos(a))
                foot_ = V((x + 11.5 * math.cos(a) * 1.05, side * min(reach, 9.6 + 2.5 * math.sin(a)), BOAT + sheer(x) + (1.1 if -61 < x + 11.5 * math.cos(a) < -41 or -10 < x + 11.5 * math.cos(a) < 20 else 0.1)))
                f.tube("wire", [p, foot_], 0.028, 10, ends=False)
                way = (p - foot_).normalized()
                f.lathe("iron", foot_, foot_ + way * 0.9, [(0.03, 0), (0.07, 0.15), (0.07, 0.8), (0.03, 1)], 8)
        ladder = lambda z, y: V((axis(z) + 0.6, wide + 0.14, z)) + V((y, 0, 0))
        for y in (-0.2, 0.2):
            f.tube("buff", [ladder(foot, y), ladder(split, y)], 0.022, 5)
        for z in np.arange(foot + 0.3, split, 0.36):
            f.tube("buff", [ladder(z, -0.2), ladder(z, 0.2)], 0.014, 4)
    for x in FUNNELS[:3]:
        z = lerp(BOAT + 2.6, 42.1, 0.80)
        px = x - (z - BOAT - 2.6) * RAKE + long + 0.75
        f.box("soot", (px - 0.15, 0, z - 0.45), (1.1, 1.8, 0.07), 0.01, 1)
        for y in (-0.55, 0, 0.55):
            f.lathe("brass", (px, y, z - 0.4), (px, y, z + 0.75), [(0.07, 0), (0.07, 0.35), (0.19, 0.4), (0.19, 0.78), (0.15, 0.8), (0.15, 0.86), (0.19, 0.88), (0.17, 0.97), (0.03, 1)], 14)


def mast(x, deck_z, top, tapered=(0.46, 0.15)):
    head = V((x - (top - deck_z) * 0.1445, 0, top))
    foot = V((x, 0, deck_z))
    f.rod("spar", foot, head, tapered[0], 20, 0.02, r1=tapered[1])
    f.lathe("brass", head, head + V((0, 0, 0.35)), [(0.10, 0), (0.24, 0.3), (0.24, 0.7), (0.02, 1)], 12)
    return lambda z: foot.lerp(head, (z - deck_z) / (top - deck_z))


def masts():
    fore = mast(99.2, B + sheer(99.2), 60.4)
    main = mast(-83.3, A + sheer(-83.3), 61.0)
    for on, deck_x, rows in ((fore, 97.6, C), (main, -85.4, C)):
        for side in SIDES:
            tops = [on(z) for z in (44.0, 44.0, 44.0, 57.0)]
            for k, p in enumerate(tops):
                x = deck_x - 1.7 * k - 0.4
                f.tube("wire", [p, V((x, side * (breadth(x, 10) - 0.15), rows + sheer(x) + 0.7))], 0.026, 10, ends=False)
            a, b = on(44.0), [V((deck_x - 1.7 * k - 0.4, side * (breadth(deck_x, 10) - 0.15), rows + sheer(deck_x) + 0.7)) for k in (0, 1)]
            for t in np.arange(0.02, 0.86, 0.014):
                f.tube("rope", [b[0].lerp(a, t), b[1].lerp(a, t)], 0.012, 4, ends=False)
    nest = fore(28.4) + V((0.95, 0, 0))
    f.lathe("white", nest, nest + V((0, 0, 1.25)), [(0.001, 0), (0.62, 0), (0.78, 0.3), (0.80, 1), (0.76, 1), (0.74, 0.32), (0.001, 0.30)], 22)
    f.lathe("brass", fore(30.4) + V((0.55, 0.1, 0)), fore(30.8) + V((0.55, 0.1, 0)), [(0.05, 0), (0.16, 0.05), (0.09, 0.7), (0.03, 1)], 14)
    f.box("iron", fore(34.0) + V((0.6, 0, 0)), (0.5, 0.5, 0.06), 0.01, 1)
    f.lathe("lamp", fore(34.0) + V((0.6, 0, 0.03)), fore(34.0) + V((0.6, 0, 0.5)), [(0.14, 0), (0.17, 0.3), (0.17, 0.7), (0.05, 1)], 12)
    derrick = [fore(14.6) + V((-0.6, 0, 0.6)), V((83.2, 0, 30.0))]
    f.rod("spar", *derrick, 0.18, 14, 0.02, r1=0.11)
    f.tube("wire", [derrick[1], fore(44.0)], 0.022, 10, ends=False)
    f.tube("wire", [derrick[1], derrick[1] - V((0, 0, 4.6))], 0.03, 10)
    f.box("iron", derrick[1] - V((0, 0, 4.9)), (0.34, 0.22, 0.6), 0.05, 1)
    for p, q in ((fore(57.0), V((131.6, 0, B + sheer(131) + 1.4))), (fore(44.0), V((131.0, 0.0, B + sheer(131) + 0.3))), (fore(40.0), V((112.0, 0, B + sheer(112) + 0.2))), (main(57.0), V((-115.0, 0, B + sheer(-115) + 0.2))), (main(44.0), V((-72.0, 3.6, BOAT + 0.4))), (main(44.0), V((-72.0, -3.6, BOAT + 0.4))), (main(57.0), V((-56.0, 0, BOAT + 3.2)))):
        f.tube("wire", [p, q], 0.026, 10, ends=False)
    a, b = fore(58.6), main(59.2)
    spread = lambda p, y, s: p + V((s * 7.5, y, -1.5))
    for p, s in ((a, -1), (b, 1)):
        f.rod("spar", spread(p, -2.0, s), spread(p, 2.0, s), 0.055, 10, 0.01)
        for y in (-1.9, 1.9):
            f.tube("wire", [p, spread(p, y, s)], 0.018, 10, ends=False)
    for y in (-1.8, -0.6, 0.6, 1.8):
        p, q = spread(a, y, -1), spread(b, y, 1)
        line = [p.lerp(q, t) - V((0, 0, 3.4 * 4 * t * (1 - t))) for t in np.linspace(0, 1, 40)]
        f.tube("wire", line, 0.016, 10, ends=False)
        f.tube("wire", [line[14], V((47.0, y * 0.12, BOAT + sheer(47) + 3.3))], 0.014, 10, ends=False)


def lifeboat(x, y, side, z, long=9.14, wide=2.77, deep=1.25, mat="white"):
    """a clinker boat in its chocks under a canvas cover, with its davits"""
    with f.turned((x, y, z), "Z", 0):
        rows = []
        for u in np.linspace(-1, 1, 21):
            full = (1 - abs(u) ** 2.6) ** 0.62
            lift = 0.34 * abs(u) ** 2.4
            rows.append([V((u * long / 2 * (0.94 + 0.06 * h), s * wide / 2 * full * h ** 0.42, deep * h + lift * (0.35 + 0.65 * h))) for s, h in [(-1, k / 6) for k in range(6, 0, -1)] + [(1, 0.0)] + [(1, k / 6) for k in range(1, 7)]])
        sheet(mat, rows, (0, 0, deep * 0.8))
        gunwale = [row[0] for row in rows] + [row[-1] for row in rows[::-1]]
        f.tube("teak", gunwale, 0.055, 6, closed=True)
        ridge = [[row[0], row[0].lerp(row[-1], 0.5) + V((0, 0, 0.42 * (1 - abs(u) ** 3))), row[-1]] for row, u in zip(rows, np.linspace(-1, 1, 21))]
        sheet("canvas", ridge, (0, 0, -20))
        def on_the_side(u, h):
            full = (1 - abs(u) ** 2.6) ** 0.62
            return V((u * long / 2 * (0.94 + 0.06 * h), wide / 2 * full * h ** 0.42, deep * h + 0.34 * abs(u) ** 2.4 * (0.35 + 0.65 * h)))

        for s in (1, -1):
            f.tube("rope", [p + V((0, s * abs(p.y) - p.y + s * 0.03, 0)) for u in np.linspace(-0.93, 0.93, 57) for p in (on_the_side(u, 0.93 - 0.17 * abs(math.sin((u + 0.93) / 1.86 * math.pi * 7)) ** 0.7),)], 0.016, 4)
        for u in (-0.27, 0.27):
            f.box("teak", (u * long, 0, 0.0), (0.22, wide * 0.62, 0.62), 0.03, 1)


def davit(x, y, side, z, turn, reach=1.5):
    """a Welin quadrant davit cranked inboard"""
    with f.turned((x, y, z), "Z", 0):
        f.box("white", (0, side * 0.1, 0.42), (0.30, 1.30, 0.84), 0.04, 1)
        arm = f.curve([V((0, side * -0.25, 0.55)), V((0, side * -0.55, 1.7)), V((0, side * -0.55, 3.0)), V((0, side * -0.18, 3.95)), V((turn * 0.25, side * 0.35, 4.25)), V((turn * 0.75, side * 0.62, 4.05))], 5)
        f.tube("white", arm, 0.105, 8)
        head = arm[-1]
        f.box("iron", head - V((0, 0, 0.35)), (0.16, 0.12, 0.34), 0.03, 1)
        for d in (-0.05, 0.05):
            f.tube("rope", [head - V((d, 0, 0.5)), V((turn * 0.75 + d, side * -0.35, 2.35))], 0.018, 4)
        f.box("iron", (turn * 0.75, side * -0.35, 2.22), (0.14, 0.10, 0.28), 0.03, 1)


BOATS = (-64.35, -53.7, -42.6, -31.97, 30.3, 41.5, 52.5)


def boats():
    for side in SIDES:
        for x in BOATS:
            z = BOAT + sheer(x)
            lifeboat(x, side * 12.9, side, z + 0.55)
            for end in (-1, 1):
                davit(x + end * 5.05, side * 13.65, side, z, -end)
        x, z = 63.2, BOAT + sheer(63.2)
        lifeboat(x, side * 15.35, side, z + 1.05, 7.6, 2.15, 1.0)
        for end in (-1, 1):
            with f.turned((x + end * 4.3, side * 13.75, z), "Z", 0):
                f.box("white", (0, 0, 0.42), (0.30, 1.0, 0.84), 0.04, 1)
                f.tube("white", f.curve([V((0, 0, 0.5)), V((0, side * 0.1, 2.2)), V((0, side * 0.7, 3.5)), V((-end * 0.5, side * 1.6, 3.7))], 5), 0.105, 8)
                f.tube("rope", [V((-end * 0.5, side * 1.6, 3.6)), V((-end * 0.7, side * 1.6, 2.35))], 0.03, 5)
        for x, y, z in ((63.0, 11.9, BOAT + sheer(63) + 0.1), (56.5, 5.4, BOAT + sheer(56) + 2.9)):
            rows = [[V((x + 4.1 * u, side * y + s * 1.2 * (1 - abs(u) ** 3.2) ** 0.6, z + h)) for u in np.linspace(-1, 1, 15)] for s, h in ((-1, 0.45), (-0.8, 0.0), (0.8, 0.0), (1, 0.45))]
            sheet("white", rows, (x, side * y, z + 2))
            sheet("canvas", [[p + V((0, 0, 0.02)) for p in rows[0]], [p.lerp(q, 0.5) + V((0, 0, 0.18)) for p, q in zip(rows[0], rows[3])], [p + V((0, 0, 0.02)) for p in rows[3]]], (x, side * y, z - 30))


def guard(path, tall=1.07, bars=4, every=1.55, cap="teak", closed=False):
    """an open rail of stanchions and rods under a wooden cap"""
    pts = [V(p) for p in path]
    long = np.concatenate([[0], np.cumsum([(b - a).length for a, b in zip(pts, pts[1:])])])
    n = max(round(long[-1] / every), 1)
    for k in range(n + 1):
        s = long[-1] * k / n
        i = min(max(int(np.searchsorted(long, s, "right")) - 1, 0), len(pts) - 2)
        p = pts[i].lerp(pts[i + 1], (s - long[i]) / max(long[i + 1] - long[i], 1e-9))
        f.tube("white", [p, p + V((0, 0, tall))], 0.024, 5, ends=False)
    for k in range(1, bars):
        f.tube("white", [p + V((0, 0, tall * k / bars)) for p in pts], 0.014, 4)
    f.tube(cap, [p + V((0, 0, tall)) for p in pts], 0.042, 6)


def rails():
    for side in SIDES:
        guard([(x, side * (breadth(x, 13.6) - 0.12), B + sheer(x) + 0.03) for x in stations(FORECASTLE_BREAK + 0.1, 132.6, 1.6)])
        guard([(x, side * 14.15, BOAT + sheer(x) + 0.03) for x in stations(-74.9, -70.0, 1.5)])
        guard([(x, side * (breadth(x, 13.6) + 0.1), A + sheer(x) + 0.03) for x in stations(AFT_OF_BRIDGE_DECK + 0.1, -75.6, 1.5)])
        guard([(x, side * (breadth(x, 13.6) - 0.1), B + sheer(x) + 0.03) for x in stations(AFT_OF_BRIDGE_DECK + 0.1, -60.6, 1.5)])
        solid = [(x, side * 14.2, BOAT + sheer(x)) for x in stations(-26.4, 24.8, 3)]
        for d, ref in ((0, 0), (-0.05, 60)):
            sheet("white", [[V(p) + V((0, side * d, h)) for p in solid] for h in (0, 1.1)], (0, side * ref, BOAT))
        f.tube("teak", [V(p) + V((0, 0, 1.12)) for p in solid], 0.05, 6)
        for x in BOATS:
            guard([(x + d, side * 14.2, BOAT + sheer(x) + 0.03) for d in (-4.6, 0, 4.6)], 1.0, 3, 2.3, "white")
        for (x0, x1, y0, y1, tall) in (BOXES["first_casing"], BOXES["second_casing"], BOXES["third_casing"], BOXES["fourth_casing"]):
            y = y1 if side > 0 else y0
            guard([(x, y, BOAT + sheer(x) + tall + 0.12) for x in stations(x0, x1, 3)], 1.0, 3, 1.8, "white")
        for name in ("lounge_roof", "smoke_roof", "officers"):
            x0, x1, y0, y1, tall = BOXES[name]
            y = y1 if side > 0 else y0
            guard([(x, y, BOAT + sheer(x) + tall + 0.12) for x in stations(x0, x1, 3)], 1.0, 3, 1.8, "white")
    guard([(p.x * 0.999, p.y * 0.985, B + sheer(p.x) + 0.03) for p in around_the_stern(12.4)])
    for x, level, half in ((FORECASTLE_BREAK + 0.15, B, 11.0), (POOP_BREAK - 0.15, B, 11.6), (AFT_OF_BRIDGE_DECK + 0.1, B, 12.9), (AFT_OF_BRIDGE_DECK + 0.1, A, 13.2), (-75.3, BOAT, 14.1)):
        guard([(x, y, level + sheer(x) + 0.03) for y in np.linspace(-half, half, 5)])


def cowl(x, y, z, tall, r, turn=0.0):
    """a ventilator with its bell mouth turned `turn` degrees from ahead"""
    with f.turned((x, y, z), "Z", turn):
        f.lathe("white", (0, 0, 0), (0, 0, tall), [(r * 1.25, 0), (r * 1.25, 0.05), (r, 0.06), (r, 1)], 16)
        rings = []
        for t in np.linspace(0, 1, 7):
            a, grow = t * math.pi / 2, r * (1 + 0.85 * t ** 2)
            centre = V((r * 1.35 * (1 - math.cos(a)), 0, tall + r * 1.35 * math.sin(a)))
            u = V((math.cos(a), 0, -math.sin(a)))
            rings.append([centre + u * (grow * math.cos(b)) + V((0, grow * math.sin(b), 0)) for b in np.linspace(0, math.tau, 16, endpoint=False)])
        sheet("white", rings, (0, 0, tall), closed=True)
        inner = [[p + V((-0.03, 0, 0)) for p in rings[-1]], [V((r * 0.5, 0, tall + r * 1.35)) + (p - V((r * 1.35, 0, tall + r * 1.35))) * 0.5 for p in rings[-1]]]
        sheet("white", inner, (r * 0.8, 0, tall + r * 1.35), flip=True, closed=True)
        f.add("iron", inner[1], [list(range(16))])


def ventilators():
    for x, y, tall, r in ((-59.0, 5.6, 1.9, 0.42), (-57.2, -5.6, 1.9, 0.42), (-44.0, 5.4, 2.0, 0.5), (-44.0, -5.4, 2.0, 0.5), (-8.2, 4.9, 2.1, 0.5), (-8.2, -4.9, 2.1, 0.5), (9.4, 6.4, 1.8, 0.42), (9.4, -6.4, 1.8, 0.42), (12.6, 4.4, 2.3, 0.55), (12.6, -4.4, 2.3, 0.55)):
        cowl(x, y, BOAT + sheer(x) + 1.1, tall, r)
    for x, y, tall, r in ((-21.6, 3.9, 2.8, 0.5), (-21.6, -3.9, 2.8, 0.5), (-39.4, 4.6, 2.4, 0.42), (-39.4, -4.6, 2.4, 0.42), (-72.8, 1.9, 2.0, 0.34), (-72.8, -1.9, 2.0, 0.34), (25.0, 5.6, 2.9, 0.5), (18.6, 5.6, 2.9, 0.5)):
        cowl(x, y, BOAT + sheer(x), tall, r)
    for x, y, tall, r in ((49.5, 2.3, 1.6, 0.5), (49.5, -2.3, 1.6, 0.5), (46.6, 4.6, 1.2, 0.36), (46.6, -4.6, 1.2, 0.36)):
        cowl(x, y, BOAT + sheer(x) + 2.85, tall, r)
    for x, y, tall, r in ((-104.8, 5.2, 1.7, 0.36), (-104.8, -5.2, 1.7, 0.36), (-118.8, 3.6, 1.7, 0.36), (-118.8, -3.6, 1.7, 0.36), (-121.4, 2.6, 1.5, 0.32), (-121.4, -2.6, 1.5, 0.32), (103.8, 3.4, 1.7, 0.36), (103.8, -3.4, 1.7, 0.36), (108.6, 2.6, 1.5, 0.32), (108.6, -2.6, 1.5, 0.32)):
        cowl(x, y, B + sheer(x), tall, r)
    for x, y in ((-34.0, 0), (43.8, 0), (-16.2, 5.0), (27.6, 0)):
        z = BOAT + sheer(x) + (2.8 if x in (43.8, 27.6) else 0 if y else 1.6)
        f.box("white", (x, y, z + 0.8), (1.5, 1.7, 1.6), 0.05, 1)
        f.box("white", (x, y, z + 1.72), (1.8, 2.0, 0.12), 0.03, 1)
        for s in SIDES:
            for k in range(4):
                f.box("steel", (x, y + s * 0.86, z + 0.35 + 0.3 * k), (1.2, 0.04, 0.12), 0.01, 1)


def skylights():
    x, z = 35.6, BOAT + sheer(35.6) + 2.8
    rings = [[V((x + 3.4 * c * math.cos(t), 2.9 * c * math.sin(t), z + h)) for t in np.linspace(0, math.tau, 32, endpoint=False)] for c, h in ((1.06, -0.05), (1.06, 0.35), (1.0, 0.36), (0.86, 0.85), (0.6, 1.22), (0.3, 1.40), (0.02, 1.46))]
    sheet(lambda i: "white" if i < 2 else "dome", rings, (x, 0, z), closed=True)
    for k in range(16):
        t = math.tau * k / 16
        f.tube("white", [V((x + 3.4 * c * math.cos(t), 2.9 * c * math.sin(t), z + h + 0.02)) for c, h in ((1.0, 0.36), (0.86, 0.85), (0.6, 1.22), (0.3, 1.40), (0.05, 1.46))], 0.035, 5)
    for x0, x1, half, z in ((-37.6, -33.2, 2.2, BOAT + 1.65), (-53.6, -51.8, 2.0, BOAT + 3.05), (-31.0, -28.4, 2.2, BOAT + 2.85), (-2.8, 2.2, 1.4, BOAT + 2.05)):
        z += sheer((x0 + x1) / 2)
        for s in SIDES:
            f.add("dome", [V((x0, s * half, z + 0.2)), V((x1, s * half, z + 0.2)), V((x1, 0, z + 1.0)), V((x0, 0, z + 1.0))][:: s], [[0, 1, 2, 3]])
            for k in range(6):
                xx = lerp(x0, x1, k / 5)
                f.tube("white", [V((xx, s * half, z + 0.22)), V((xx, 0, z + 1.02))], 0.04, 5)
            f.box("white", ((x0 + x1) / 2, s * half, z + 0.08), (x1 - x0 + 0.1, 0.1, 0.3), 0.01, 1)
        for x_, turn in ((x0, 1), (x1, -1)):
            f.add("white", [V((x_, -half, z)), V((x_, half, z)), V((x_, half, z + 0.2)), V((x_, 0, z + 1.0)), V((x_, -half, z + 0.2))][:: -turn], [[0, 1, 2, 3, 4]])


def compass_platform():
    x, z = 5.0, BOAT + sheer(5) + 1.1
    for sx in (-1, 1):
        for sy in (-1, 1):
            f.tube("white", [V((x + sx * 2.0, sy * 2.0, z)), V((x + sx * 1.1, sy * 1.1, z + 3.4))], 0.07, 8)
            f.tube("white", [V((x + sx * 2.0, sy * 2.0, z)), V((x + sx * 1.1, -sy * 1.1, z + 3.4))], 0.03, 6)
    f.box("teak", (x, 0, z + 3.45), (2.7, 2.7, 0.12), 0.02, 1)
    guard([(x + a, b, z + 3.5) for a, b in ((1.3, 1.3), (-1.3, 1.3), (-1.3, -1.3), (1.3, -1.3), (1.3, 1.3))], 1.0, 3, 1.3)
    f.lathe("teak", (x, 0, z + 3.5), (x, 0, z + 4.5), [(0.22, 0), (0.16, 0.2), (0.16, 0.9), (0.2, 1)], 12)
    f.lathe("brass", (x, 0, z + 4.5), (x, 0, z + 4.95), [(0.2, 0), (0.24, 0.2), (0.2, 0.6), (0.04, 1)], 14)
    stairs(V((x - 4.0, 0, z)), V((x - 1.35, 0, z + 3.5)), 0.7)


def stairs(foot, head, wide, side=(0, 1, 0)):
    s = V(side) * wide / 2
    for d in (-1, 1):
        f.tube("white", [foot + s * d, head + s * d], 0.05, 6)
        f.tube("teak", [foot + s * d + V((0, 0, 0.95)), head + s * d + V((0, 0, 0.95))], 0.03, 6)
        for t in (0.1, 0.5, 0.9):
            p = foot.lerp(head, t) + s * d
            f.tube("white", [p, p + V((0, 0, 0.95))], 0.02, 5)
    n = max(int((head.z - foot.z) / 0.22), 1)
    for k in range(1, n):
        p = foot.lerp(head, k / n)
        with f.turned(p, "Z", math.degrees(math.atan2(head.y - foot.y, head.x - foot.x))):
            f.box("teak", (0, 0, 0), (0.26, wide, 0.035), 0.004, 1)


def stairways():
    for side in SIDES:
        for x0, l0, x1, l1, y in ((91.5, C, 94.4, B, 6.5), (-99.0, C, -102.2, B, 7.0), (82.0, C, 79.4, B, 8.6), (-88.9, C, -86.0, B, 8.6), (-79.4, B, -82.4 + 0.0, A, 11.6)):
            stairs(V((x0, side * y, l0 + sheer(x0) + 0.05)), V((x1, side * y, l1 + sheer(x1) + 0.05)), 0.95)
        stairs(V((-77.4, side * 9.4, A + sheer(-77) + 0.05)), V((-74.9, side * 9.4, BOAT + sheer(-75) + 0.05)), 0.9)


def crane(x, y, z, turn, long=8.4):
    with f.turned((x, y, z), "Z", turn):
        f.lathe("white", (0, 0, 0), (0, 0, 0.5), [(0.95, 0), (0.95, 0.9), (0.6, 1)], 18)
        f.box("white", (0, 0, 1.75), (0.75, 0.85, 2.7), 0.06, 1)
        f.box("white", (-0.75, 0, 1.1), (0.9, 1.1, 1.0), 0.06, 1)
        tip = V((long, 0, 4.6))
        for s in (-0.3, 0.3):
            f.tube("white", [V((0.3, s, 0.9)), tip + V((0, s * 0.35, 0))], 0.085, 8)
            f.tube("white", [V((0.1, s, 3.0)), tip + V((0, s * 0.35, 0.1))], 0.045, 6)
        for t in np.linspace(0.15, 0.9, 7):
            p = V((0.3, 0, 0.9)).lerp(tip, t)
            f.tube("white", [p + V((0, 0.3 * (1 - 0.65 * t), 0)), p - V((0, 0.3 * (1 - 0.65 * t), 0))], 0.03, 5)
        f.torus("iron", tip, (0, 1, 0), 0.26, 0.06, 18, 6)
        f.tube("wire", [tip + V((0.26, 0, 0)), tip + V((0.26, 0, -1.8))], 0.025, 10)
        f.lathe("iron", tip + V((0.26, 0, -1.8)), tip + V((0.26, 0, -2.3)), [(0.03, 0), (0.12, 0.3), (0.12, 0.7), (0.03, 1)], 10)


def cargo():
    for side in SIDES:
        crane(81.9, side * 9.3, C + sheer(81.9), 26 * side)
        crane(-87.2, side * 9.3, C + sheer(-87.2) + 0.05, 180 - 22 * side)
        crane(-105.4, side * 7.6, B + sheer(-105.4), 14 * side)
        crane(-75.9, side * 11.6, A + sheer(-76) + 0.05, 180 - 14 * side, 6.6)
    for x, level, long, wide in ((108.5, B, 4.4, 4.6), (87.0, C, 5.6, 5.8), (-92.4, C, 4.6, 5.4), (-97.6, C, 3.6, 5.4)):
        z = level + sheer(x) + 0.12
        f.box("white", (x, 0, z + 0.4), (long, wide, 0.85), 0.05, 1)
        f.box("canvas", (x, 0, z + 0.88), (long + 0.12, wide + 0.12, 0.16), 0.06, 2)
        for y in np.linspace(-wide / 2 + 0.5, wide / 2 - 0.5, 4):
            f.box("teak", (x, y, z + 0.98), (long, 0.10, 0.04), 0.01, 1)


def bollards(x, y, level, turn=0):
    with f.turned((x, y, level + sheer(x) + 0.05), "Z", turn):
        f.box("iron", (0, 0, 0.05), (1.7, 0.62, 0.10), 0.03, 1)
        for d in (-0.5, 0.5):
            f.lathe("iron", (d, 0, 0.08), (d, 0, 0.72), [(0.22, 0), (0.20, 0.1), (0.20, 0.8), (0.26, 0.86), (0.26, 0.96), (0.2, 1)], 14)


def ground_tackle():
    for side in SIDES:
        for x, y, turn in ((114.0, 7.4, -14), (120.6, 4.9, -20), (98.0, 10.6, -6)):
            bollards(x, side * y, B, side * turn)
        for x, y, turn in ((-112.0, 10.0, 6), (-123.6, 7.6, 18), (-129.0, 4.6, 34)):
            bollards(x, side * y, B, side * turn)
        for x in (83.5, 90.5, -89.5, -98.5):
            bollards(x, side * 11.6, C)
        z = B + sheer(114) + 0.05
        f.lathe("iron", (113.2, side * 2.1, z), (113.2, side * 2.1, z + 1.15), [(0.75, 0), (0.75, 0.12), (0.42, 0.2), (0.36, 0.6), (0.5, 0.85), (0.5, 0.95), (0.3, 1)], 24)
        chain = [V((x, side * lerp(2.1, 3.1, ease(x, 113, 122)), B + sheer(x) + 0.16)) for x in np.arange(113.6, 122.2, 0.42)]
        for k, p in enumerate(chain):
            with f.turned(p, "X", 90 * (k % 2)):
                f.tube("iron", [V((0.3 * math.cos(a), 0.14 * math.sin(a), 0)) for a in np.linspace(0, math.tau, 10, endpoint=False)], 0.05, 5, closed=True)
        x, zz = 125.0, C + sheer(125) - 2.7
        y = side * (breadth(x, zz) + 0.10)
        f.lathe("hull", (x, y - side * 0.5, zz + 0.6), (x, y + side * 0.05, zz + 0.6), [(0.85, 0), (0.85, 0.8), (0.72, 1), (0.5, 1), (0.45, 0.7)], 20)
        f.rod("iron", (x, y + side * 0.12, zz + 0.9), (x - 0.15, y + side * 0.22, zz - 1.7), 0.16, 10)
        f.tube("iron", f.curve([V((x - 1.45, y + side * 0.25, zz - 0.4)), V((x - 1.0, y + side * 0.28, zz - 1.5)), V((x - 0.15, y + side * 0.25, zz - 1.9)), V((x + 0.8, y + side * 0.28, zz - 1.5)), V((x + 1.2, y + side * 0.25, zz - 0.4))], 5), 0.19, 8)
        for d, lean in ((-1.4, 0.2), (1.15, -0.2)):
            f.box("iron", (x + d, y + side * 0.3, zz - 0.5), (0.55, 0.16, 0.95), 0.05, 1)
    x, z = 131.2, B + sheer(131)
    f.rod("white", (124.2, 0, z - 0.4), (124.2, 0, z + 4.4), 0.24, 14)
    f.tube("white", [V((124.2, 0, z + 0.2)), V((116.6, 0, z + 5.6))], 0.16, 10)
    f.tube("wire", [V((124.2, 0, z + 4.4)), V((116.6, 0, z + 5.6))], 0.03, 10)
    f.box("iron", (120.4, 0, z - 0.35), (3.0, 1.0, 0.5), 0.08, 1)
    f.rod("iron", (118.9, 0, z - 0.1), (122.6, 0, z - 0.1), 0.15, 10)
    f.rod("spar", (133.3, 0, z + 0.2), (133.3, 0, z + 5.0), 0.07, 10, r1=0.04)
    f.rod("spar", (-133.8, 0, B + 1.9), (-138.4, 0, B + 9.0), 0.10, 10, r1=0.05)
    f.box("white", (-118.0, 0, B + 1.45 + 2.6), (1.7, 21.0, 0.14), 0.03, 1)
    guard([(-118.7, y, B + 1.45 + 2.7) for y in np.linspace(-10.4, 10.4, 7)])
    guard([(-117.3, y, B + 1.45 + 2.7) for y in np.linspace(-10.4, 10.4, 7)])
    for y in (-9.8, -6, 6, 9.8):
        f.rod("white", (-118, y, B + 1.3), (-118, y, B + 4.0), 0.07, 8)
    for y in (-1.5, 1.5):
        f.lathe("brass", (-118.0, y, B + 4.1), (-118.0, y, B + 5.2), [(0.2, 0), (0.1, 0.1), (0.1, 0.7), (0.2, 0.75), (0.2, 1)], 12)


def benches():
    for side in SIDES:
        for x in list(np.arange(-20.0, 22.0, 4.7)) + [-67.0, -60.0, -48.0, -37.4]:
            y, z = side * 11.0, BOAT + sheer(x) + 0.13
            with f.turned((x, y, z), "Z", 0):
                for k in range(4):
                    f.box("teak", (0, side * (-0.2 + 0.12 * k), 0.43), (1.9, 0.09, 0.03), 0.005, 1)
                for k in range(3):
                    f.box("teak", (0, side * -0.30, 0.58 + 0.14 * k), (1.9, 0.03, 0.09), 0.005, 1)
                for d in (-0.8, 0.8):
                    f.box("iron", (d, side * -0.03, 0.21), (0.05, 0.42, 0.42), 0.01, 1)


def boat_deck_windows():
    for name, mat, xs in (("officers", "glass", np.arange(41.8, 66, 2.15)), ("first_entrance", "glass", np.arange(31.6, 40, 1.85)), ("gymnasium", "glass", np.arange(17.0, 30, 1.95)), ("third_casing", "glass", np.arange(-18, -7, 3.2)), ("fourth_casing", "glass", np.arange(-53, -42, 3.4)), ("second_entrance", "glass", np.arange(-69.6, -63, 1.9)), ("tank_room", "glass", np.arange(-31, -24.5, 2.9)), ("officers_mess", "glass", np.arange(-17.2, -11, 1.9))):
        x0, x1, y0, y1, tall = BOXES[name]
        arched = name in ("first_entrance", "gymnasium", "officers", "tank_room")
        for x in xs:
            for side in SIDES:
                if name == "gymnasium" and side > 0 or name == "officers_mess" and side > 0:
                    continue
                y = y1 if side > 0 else -y0
                framed("glass", x, y, BOAT + sheer(x) + 1.55, 0.78 if arched else 0.5, 1.35 if arched else 0.5, side, arched=arched and name != "officers", bars=1 if arched else 0, rim="teak" if arched else "white")
        for side in SIDES:
            if name in ("officers", "second_entrance", "first_entrance"):
                x = x0 + 0.55 * (x1 - x0) + 0.9
                y = y1 if side > 0 else -y0
                with f.wall((x, side * y, BOAT + sheer(x) + 1.05), (-side, 0, 0), (0, 0, 1)):
                    f.box("teak", (0, 0, 0.02), (0.85, 2.0, 0.05), 0.01, 1)


def lettered():
    for side in SIDES:
        z = C + sheer(113) - 0.85
        spots = [V((x, side * (breadth(x, h) + 0.02), h)) for x in np.linspace(116.2, 109.8, 7)[::side] for h in (z + sheer(x) - sheer(113),)]
        for k, (spot, letter) in enumerate(zip(spots, "TITANIC")):
            right = (spots[min(k + 1, 6)] - spots[max(k - 1, 0)]).normalized()
            up = V((0, side * (breadth(spot.x, spot.z + 0.4) - breadth(spot.x, spot.z - 0.4)), 0.8))
            with f.wall(spot, right, right.cross(up).cross(right)):
                letters(letter, 0, 0.62)
    for text, z, high, gap in (("TITANIC", C + sheer(-134) - 0.62, 0.62, 0.80), ("LIVERPOOL", C + sheer(-134) - 1.42, 0.42, 0.56)):
        for k, letter in enumerate(text):
            y = -(k - (len(text) - 1) / 2) * gap
            spot = counter(y, z)
            right = (counter(y - 0.2, z) - counter(y + 0.2, z)).normalized()
            up = counter(y, z + 0.2) - counter(y, z - 0.2)
            with f.wall(spot + right.cross(up).normalized() * 0.02, right, right.cross(up).cross(right)):
                letters(letter, 0, high)


def counter(y, z):
    """the point on the round of the stern at a given distance off the centreline"""
    low, high = stern(z), stern(z) + 14
    for _ in range(40):
        x = (low + high) / 2
        low, high = (x, high) if breadth(x, z) < abs(y) else (low, x)
    return V((high, y, z))


def letters(text, x, high, thick=0.02):
    curve = bpy.data.curves.new("letters", "FONT")
    curve.body, curve.size, curve.extrude, curve.resolution_u, curve.space_character = text, high, thick, 3, 1.35
    curve.align_x, curve.align_y = "CENTER", "CENTER"
    curve.font = bpy.data.fonts.load("/System/Library/Fonts/Supplemental/Arial Bold.ttf", check_existing=True)
    ob = bpy.data.objects.new("letters", curve)
    bpy.context.scene.collection.objects.link(ob)
    mesh = bpy.data.meshes.new_from_object(ob.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    f.add("gold", [v.co + V((x, 0, 0)) for v in mesh.vertices], [list(p.vertices) for p in mesh.polygons])
    bpy.data.objects.remove(ob)


def aperture():
    """opens the deadwood round the centre propeller"""
    verts, faces, uvs = f.parts["red"]
    inside = lambda q: sum(((sum(verts[v][i] for v in q) / len(q) - c) / r) ** 4 for i, c, r in ((0, -121.6, 2.3), (2, -6.2, 3.1))) < 1
    keep = [k for k, q in enumerate(faces) if not inside(q)]
    faces[:], uvs[:] = [faces[k] for k in keep], [uvs[k] for k in keep]
    f.tube("red", [V((-121.6 + 2.4 * math.copysign(abs(math.cos(t)) ** 0.5, math.cos(t)), 0, -6.2 + 3.2 * math.copysign(abs(math.sin(t)) ** 0.5, math.sin(t)))) for t in np.linspace(0, math.tau, 40, endpoint=False)], 0.46, 8, closed=True)


def running_gear():
    aperture()
    outline = [(POST - 0.05, 8.2), (POST - 0.05, -10.4), (-128.6, -10.4), (-130.6, -8.6), (-131.0, -5.0), (-130.4, -1.5), (-128.6, 1.8), (-127.2, 6.2)]
    for side in SIDES:
        f.add("red", [V((x, side * (0.24 if x > -126 else 0.05), z)) for x, z in outline], [list(range(len(outline)))[:: side]])
        hub, z = V((-116.5, side * 5.6, -6.6)), -6.6
        rows = []
        for t in np.linspace(0, 1, 14):
            x = lerp(-92, -115.4, t)
            inner = breadth(x, -6.6)
            c = V((x, side * lerp(inner - 0.6, 5.6, ease(t, 0, 1)), z))
            r = lerp(0.5, 0.95, t)
            rows.append([c + V((0, r * math.cos(a), r * math.sin(a))) for a in np.linspace(0, math.tau, 16, endpoint=False)])
        sheet("red", rows, (-104, side * 5.0, z), closed=True)
        for t in range(1, 12):
            a, b = rows[t], rows[t + 1]
            wall_a, wall_b = (V((q[0].x, side * breadth(q[0].x, -6.6) * 0.9, z)) for q in (a, b))
            for d in (0.35, -0.35):
                f.add("red", [wall_a + V((0, 0, d)), wall_b + V((0, 0, d)), (sum(b, V()) / 16) + V((0, 0, d)), (sum(a, V()) / 16) + V((0, 0, d))][:: (1 if d > 0 else -1) * -side], [[0, 1, 2, 3]])
        propeller(hub, 3.58, 3, side * 20)
    propeller(V((-121.4, 0, -6.2)), 2.59, 3, 30)


def propeller(hub, r, blades, turn):
    f.lathe("bronze", hub + V((0.9, 0, 0)), hub - V((1.5, 0, 0)), [(0.55, 0), (0.62, 0.3), (0.55, 0.6), (0.3, 0.88), (0.02, 1)], 18)
    for k in range(blades):
        a = math.tau * k / blades + math.radians(turn)
        out, across = V((0, math.cos(a), math.sin(a))), V((0, -math.sin(a), math.cos(a)))
        rows = []
        for t in np.linspace(0.12, 1, 10):
            chord = r * 0.30 * math.sin(math.pi * min(t * 0.93 + 0.05, 1)) ** 0.6 + 0.02
            pitch = math.atan2(1.0, 2.2 * t + 0.25)
            way = across * math.cos(pitch) + V((1, 0, 0)) * math.sin(pitch)
            rows.append([hub + out * (r * t) + way * (chord * s) for s in (-1, -0.5, 0, 0.5, 1)])
        for d in (1, -1):
            sheet("bronze", rows, hub + V((d * 40, 0, 0)))


def telegraph(x, y, z):
    f.lathe("brass", (x, y, z), (x, y, z + 1.02), [(0.21, 0), (0.21, 0.03), (0.11, 0.08), (0.075, 0.2), (0.075, 0.82), (0.12, 0.9), (0.12, 1)], 20)
    f.lathe("brass", (x, y - 0.11, z + 1.18), (x, y + 0.11, z + 1.18), [(0.17, 0), (0.205, 0.04), (0.205, 0.96), (0.17, 1)], 28)
    for s in SIDES:
        f.lathe("dial", (x, y + s * 0.111, z + 1.18), (x, y + s * 0.114, z + 1.18), [(0.165, 0), (0.165, 0.9), (0.001, 1)], 28)
        f.rod("brass", (x, y + s * 0.135, z + 1.18), (x - 0.10, y + s * 0.135, z + 1.46), 0.013, 8)
        f.lathe("teak", (x - 0.10, y + s * 0.135, z + 1.44), (x - 0.125, y + s * 0.135, z + 1.55), [(0.02, 0), (0.027, 0.5), (0.015, 1)], 10)
        for k in range(9):
            a = math.pi * (0.1 + 0.1 * k)
            with f.wall((x + 0.12 * math.cos(a), y + s * 0.1155, z + 1.18 + 0.12 * math.sin(a)), (-s, 0, 0), (0, 0, 1)):
                f.box("iron", (0, 0, 0), (0.006, 0.05, 0.001), 0.0002, 1)


def wheel(x, y, z, r=0.62, mat="teak"):
    for k in range(10):
        a = math.tau * k / 10
        out = V((0, math.cos(a), math.sin(a)))
        c = V((x, y, z))
        f.lathe(mat, c + out * 0.08, c + out * (r + 0.17), [(0.017, 0), (0.024, 0.25), (0.015, 0.55), (0.02, 0.76), (0.014, 0.8), (0.022, 0.9), (0.017, 1)], 24)
    f.torus(mat, (x, y, z), (1, 0, 0), r, 0.032, 120, 20, 1.4)
    f.torus("brass", (x + 0.034, y, z), (1, 0, 0), r, 0.010, 120, 10)
    f.lathe("brass", (x - 0.07, y, z), (x + 0.07, y, z), [(0.02, 0), (0.09, 0.15), (0.09, 0.85), (0.02, 1)], 18)


def navigating_bridge():
    """the enclosed front of the bridge, its wing cabs, the wheelhouse behind and what stands between"""
    z = BOAT + sheer(75) + 0.14
    tall, sill, head = 2.55, 1.12, 2.12
    middle_, cab = 7.2, 12.3
    ys = np.linspace(-14.3, 14.3, 45)
    outer = [V((front_at(y), y)) for y in ys]
    spans = [[p for p in outer if abs(p.y) <= middle_ + 0.3], [p for p in outer if p.y >= cab], [p for p in outer if p.y <= -cab]]
    for skin, ref in ((0.0, -20), (-0.07, 60)):
        for span, low, high in [(outer, -0.6, sill)] + [(span, head, tall) for span in spans]:
            sheet("white", [[V((p.x + skin, p.y, z + h)) for p in span] for h in (low, high)], (77 + ref, 0, z))
    sheet("teak", [[V((p.x + d, p.y, z + sill)) for p in outer] for d in (0.05, -0.12)], (77, 0, z - 40))
    f.tube("teak", [V((p.x + 0.05, p.y, z + sill)) for p in outer], 0.03, 6)
    for span in spans:
        sheet("teak", [[V((p.x + d, p.y, z + head)) for p in span] for d in (0.05, -0.12)], (77, 0, z + 40))
        f.tube("teak", [V((p.x + 0.05, p.y, z + head)) for p in span], 0.025, 6)
        for p in span[::2]:
            f.box("white", (p.x - 0.03, p.y, z + (sill + head) / 2), (0.10, 0.13, head - sill), 0.01, 1)
        sheet("windscreen", [[V((p.x - 0.02, p.y, z + h)) for p in span] for h in (sill, head)], (0, 0, z))
        back = 66.6 if span is spans[0] else 72.0
        for mat, h, up in (("roof", tall + 0.14, -300), ("white", tall, 300)):
            sheet(mat, [[V((p.x + 0.12, p.y, z + h)) for p in span], [V((back, p.y, z + h)) for p in span]], (70, 0, up))
        brim = [V((p.x + 0.12, p.y)) for p in span] + [V((back, span[-1].y)), V((back, span[0].y))]
        sheet("white", [[V((*p, z + tall + h)) for p in brim] for h in (0, 0.14)], ((back + 76) / 2, span[len(span) // 2].y, z + tall), closed=True)
    for side in SIDES:
        y = side * 14.35
        for skin, ref in ((0, 0), (0.06, 60)):
            sheet("white", [[V((x, y - side * skin, z + h)) for x in (72.0, 73.2, 74.55)] for h in (-0.5, sill)], (73, side * ref, z))
            sheet("white", [[V((72.03 + skin, lerp(cab, 14.35, t) * side, z + h)) for t in (0, 1)] for h in (0, tall)], (72 + (60 if not skin else -60), side * 13, z))
        for x, w in ((72.05, 14.3), (74.4, 14.3), (72.05, cab), (75.3, cab)):
            f.box("white", (x, side * w, z + tall / 2), (0.14, 0.14, tall), 0.01, 1)
        f.box("white", (73.0, side * (middle_ + 0.05), z + tall / 2), (0.12, 0.12, tall), 0.01, 1)
        f.box("navGreen" if side < 0 else "navRed", (73.4, y + side * 0.18, z + 0.65), (0.5, 0.24, 0.42), 0.04, 1)
        f.box("iron", (73.1, y + side * 0.18, z + 0.65), (0.12, 0.34, 0.62), 0.02, 1)
        telegraph(75.35, side * 3.1, z)
        telegraph(75.35, side * 1.65, z)
    house_ring = rounded(mirrored([(71.5, 2.6, 0.2), (70.9, 4.2, 0.3), (66.9, 4.2, 0.1)]), 4)
    gaps_z = (1.12, 2.06)
    middle = (69, 0, z + 1)
    path = house_ring
    for skin, flip in ((0.0, False), (0.06, True)):
        ring = [p - m * skin for p, m in zip(path, outward(path))]
        for low, high in ((0, gaps_z[0]), (gaps_z[1], tall)):
            sheet("white" if not skin else "teak", [[V((*p, z + h)) for p in ring] for h in (low, high)], middle, flip=flip, closed=True)
        back = [p for p in ring if p.x < 67.4]
        sheet("white" if not skin else "teak", [[V((67.0 + (0.06 if skin else 0), y, z + h)) for y in (-4.2, 0, 4.2)] for h in gaps_z], middle, flip=flip)
    for y in np.linspace(-2.6, 2.6, 6):
        f.box("teak", (71.47, y, z + 1.59), (0.09, 0.09, 0.96), 0.008, 1)
    for side in SIDES:
        for x in (67.0, 68.3, 69.6, 70.9):
            f.box("teak", (x, side * 4.17, z + 1.59), (0.09, 0.09, 0.96), 0.008, 1)
    sheet("pine", [[V((x, y, z + 0.01)) for y in (-4.1, 4.1)] for x in (66.9, 71.4)], (69, 0, -100))
    wheel(69.9, 0, z + 1.12)
    f.lathe("brass", (70.4, 0, z), (70.4, 0, z + 1.12), [(0.24, 0), (0.24, 0.05), (0.13, 0.1), (0.13, 0.9), (0.19, 1)], 20)
    wheel(*STEERING, mat="wheel")
    f.lathe("brass", (74.5, 0, z), (74.5, 0, z + 1.12), [(0.24, 0), (0.24, 0.05), (0.13, 0.1), (0.13, 0.9), (0.19, 1)], 20)
    f.lathe("teak", (75.5, -0.0, z), (75.5, -0.0, z + 0.95), [(0.26, 0), (0.24, 0.06), (0.19, 0.12), (0.19, 0.92), (0.23, 1)], 8)
    f.lathe("brass", (75.5, 0, z + 0.95), (75.5, 0, z + 1.34), [(0.23, 0), (0.235, 0.15), (0.225, 0.35), (0.20, 0.52), (0.16, 0.70), (0.11, 0.85), (0.06, 0.95), (0.02, 1)], 36)
    for side in SIDES:
        f.lathe("iron", (75.5, side * 0.20, z + 0.98), (75.5, side * 0.42, z + 0.98), [(0.03, 0), (0.09, 0.08), (0.125, 0.25), (0.14, 0.5), (0.125, 0.75), (0.09, 0.92), (0.03, 1)], 30)
    for x in np.arange(68.2, 76.6, 1.4):
        f.box("white", (x, 0, z + tall - 0.05), (0.10, 14.2, 0.18), 0.01, 1)
    lamp = lambda x, y: f.lathe("lamp", (x, y, z + tall - 0.30), (x, y, z + tall - 0.14), [(0.001, 0), (0.09, 0.15), (0.11, 0.7), (0.12, 1)], 14)
    for x, y in ((73.8, 4.4), (73.8, -4.4), (69.6, 0)):
        lamp(x, y)
    f.box("white", (73.8, 0, z + tall + 0.55), (1.2, 1.2, 0.8), 0.05, 1)


def deck_lamps():
    for side in SIDES:
        spots = [(x, side * 11.6, BOAT + sheer(x) - 0.36) for x in np.arange(-72, 74, 7.65)] + [(x, side * 12.0, A + sheer(x) - 0.36) for x in (-83, -76, -69, -63)]
        for x, y, z in spots:
            f.lathe("lamp", (x, y, z - 0.14), (x, y, z), [(0.001, 0), (0.12, 0.1), (0.15, 0.6), (0.15, 1)], 12)
        for name in ("first_entrance", "officers", "gymnasium", "second_entrance", "tank_room"):
            x0, x1, y0, y1, tall = BOXES[name]
            if name == "gymnasium" and side > 0:
                continue
            y = (y1 if side > 0 else y0) + side * 0.14
            for x in np.arange(x0 + 1.0, x1, 6.3):
                f.lathe("lamp", (x, y, BOAT + sheer(x) + 2.28), (x, y, BOAT + sheer(x) + 2.5), [(0.001, 0), (0.09, 0.15), (0.12, 0.6), (0.10, 1)], 12)


MOVING = {"wheel": (V(STEERING), V((-1, 0, 0)))}
VIEWS = {
    "side": ((0, 330, 24), (0, 0, 16), 42), "quarter": ((-215, 150, 62), (-15, 0, 12), 40), "bow": ((205, 95, 28), (62, 0, 13), 44), "bridge": ((112, 42, 42), (64, 0, 20), 40), "top": ((60, -45, 62), (15, 0, 18), 34),
    "sterns": ((-185, -60, 16), (-112, 0, 10), 44), "wheel": ((73.0, 1.4, 20.5), (76.6, -0.8, 19.6), 20), "boats": ((22, 36, 30), (46, 10, 19), 46), "under": ((-165, 40, -14), (-110, 0, -4), 40), "promenade": ((-40, 60, 24), (-30, 10, 17), 50),
}
PARTS = (hull, white_works, decks, houses, side_lights, superstructure_sides, funnels, masts, boats, rails, ventilators, skylights, compass_platform, stairways, cargo, ground_tackle, benches, boat_deck_windows, lettered, running_gear, navigating_bridge, deck_lamps)


def picture_it(names):
    assemble("titanic", PARTS, COLOURS, {})
    use_gpu(24)
    scene = bpy.context.scene
    scene.view_settings.view_transform = "AgX"
    scene.world = bpy.data.worlds.new("sky")
    scene.world.use_nodes = True
    scene.world.node_tree.nodes["Background"].inputs[0].default_value = (0.55, 0.70, 0.88, 1)
    scene.world.node_tree.nodes["Background"].inputs[1].default_value = 0.8
    sun = bpy.data.objects.new("sun", bpy.data.lights.new("sun", "SUN"))
    sun.data.energy, sun.data.angle, sun.rotation_euler = 4.5, 0.01, (-0.8, 0.35, 0.25)
    scene.collection.objects.link(sun)
    for name in names:
        eye, to, lens = VIEWS[name]
        look(f"ti-{name}", eye, to, lens, (1400, 800), 0.3)


if __name__ == "__main__":
    mode = sys.argv[sys.argv.index("--") + 1]
    if mode == "look":
        picture_it(sys.argv[sys.argv.index("--") + 2:] or list(VIEWS))
    else:
        room.walls = {}
        bake("titanic", PARTS, mode, MOVING, [], COLOURS, {})
