"""Builds the landing craft, a plywood ramped boat, and writes /tmp/lv1/landingcraft-raw.glb and /tmp/lv1/landingcraft_light.npy.
x runs forward, y to port, z up from the waterline, in metres.
Run: blender -b --factory-startup --python landingcraft.py -- look|draft|final [views]"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from motoryacht_kit import *
from landingcraft_lines import *
from room_bake import assemble, bake, look

GREY, STEEL = (0.20, 0.23, 0.25), (0.42, 0.42, 0.41)
COLOURS = {
    "hull": (GREY, 0.55), "armour": (GREY, 0.5, 0.2), "strake": (GREY, 0.6), "transom": (GREY, 0.55), "deck": ((0.17, 0.19, 0.205), 0.75), "ply": ((0.21, 0.235, 0.25), 0.65), "frame": ((0.215, 0.24, 0.255), 0.6),
    "floor": ((0.19, 0.20, 0.205), 0.75), "grit": ((0.05, 0.052, 0.055), 0.95), "ramp": (GREY, 0.5, 0.3), "rampin": (GREY, 0.55, 0.3), "box": ((0.205, 0.23, 0.245), 0.6), "coaming": ((0.21, 0.235, 0.25), 0.6),
    "steel": (STEEL, 0.4, 1.0), "iron": ((0.13, 0.14, 0.145), 0.55, 0.7), "wire": ((0.26, 0.25, 0.235), 0.5, 1.0), "black": ((0.02, 0.02, 0.021), 0.55), "rubber": ((0.02, 0.02, 0.02), 0.85), "bronze": ((0.42, 0.27, 0.11), 0.35, 1.0),
    "rope": ((0.36, 0.29, 0.19), 0.95), "drab": ((0.115, 0.115, 0.055), 0.7), "stencil": ((0.62, 0.60, 0.44), 0.7), "letters": ((0.68, 0.69, 0.68), 0.55), "red": ((0.42, 0.025, 0.018), 0.45), "canvas": ((0.23, 0.215, 0.14), 0.95),
    "wood": ((0.34, 0.22, 0.12), 0.6), "gun": ((0.045, 0.047, 0.05), 0.42, 0.8), "brass": ((0.55, 0.38, 0.13), 0.35, 1.0), "dial": ((0.012, 0.012, 0.012), 0.35), "white": ((0.72, 0.72, 0.69), 0.5), "glass": ((0.6, 0.65, 0.65), 0.05),
    "lamp": ((1.0, 0.92, 0.80), 0.3), "navRed": ((0.6, 0.02, 0.01), 0.3), "navGreen": ((0.02, 0.45, 0.1), 0.3), "wheel": ((0.05, 0.05, 0.052), 0.45), "shift": (STEEL, 0.35, 1.0), **{f"needle{k}": ((0.72, 0.72, 0.69), 0.5) for k in range(3)}, "rudder": ((0.02, 0.021, 0.022), 0.6), "screw": ((0.42, 0.27, 0.11), 0.3, 1.0),
}
SIDES = (1, -1)
AHEAD, OUT, UP = V((1, 0, 0)), V((0, 1, 0)), V((0, 0, 1))
RAMP_LOW, RAMP_HIGH, PLANK = 1.115, 1.235, 0.028


def on(s, y, z):
    return V((STERN + s * (bow(z) - STERN), y, z))


def deck_at(x):
    return sheer(share(x, 1.2))


def skin_row(s, side_, heights):
    return [on(s, side_ * side(s, lerp(chine(s)[1], sheer(s), t)), lerp(chine(s)[1], sheer(s), t)) for t in heights]


def strip(mat, points, wide, thick, face, bevel=0.004):
    """a flat bar bent along a line, `face` pointing out of its broad side"""
    rows = []
    for i, p in enumerate(points):
        along = (points[min(i + 1, len(points) - 1)] - points[max(i - 1, 0)]).normalized()
        n = V(face(p) if callable(face) else face)
        n = (n - along * n.dot(along)).normalized()
        across = along.cross(n)
        w, t, b = wide / 2, thick, min(bevel, wide * 0.4, thick * 0.8)
        rows.append([p + across * u + n * h for u, h in ((-w, 0), (-w, t - b), (-w + b, t), (w - b, t), (w, t - b), (w, 0))])
    n = len(rows[0])
    verts = [q for row in rows for q in row]
    faces = [[i * n + k, i * n + (k + 1) % n, (i + 1) * n + (k + 1) % n, (i + 1) * n + k] for i in range(len(rows) - 1) for k in range(n)]
    faces += [list(range(n))[::-1], [(len(rows) - 1) * n + k for k in range(n)]]
    bm = bmesh.new()
    made = [bm.verts.new(v) for v in verts]
    for q in faces:
        bm.faces.new([made[k] for k in q])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    f.take(mat, bm)


def plate(mat, outline, z, holes=(), up=True):
    """a level sheet with round holes cut through it"""
    bm = bmesh.new()
    edges = []
    for ring in (outline, *holes):
        made = [bm.verts.new((x, y, z)) for x, y in ring]
        edges += [bm.edges.new((a, b)) for a, b in zip(made, made[1:] + made[:1])]
    bmesh.ops.triangle_fill(bm, use_beauty=True, use_dissolve=False, edges=edges)
    bm.normal_update()
    for face in bm.faces:
        if (face.normal.z > 0) != up:
            face.normal_flip()
    f.take(mat, bm)


def panel(mat, points, facing):
    """one flat sheet seen from the side `facing` points to"""
    normal = sum(((a - points[0]).cross(b - points[0]) for a, b in zip(points[1:], points[2:])), V((0, 0, 0)))
    f.add(mat, points if normal.dot(V(facing)) > 0 else points[::-1], [list(range(len(points)))])


def circle(x, y, r, n=40):
    return [(x + r * math.cos(k * math.tau / n), y + r * math.sin(k * math.tau / n)) for k in range(n)]


def hull():
    stations = np.linspace(0, 1, 70)
    for side_ in SIDES:
        sheet("hull", [skin_row(s, side_, np.linspace(0, 1, 9)) for s in stations], (0, 0, 0.4))
        bottom = [[on(s, side_ * chine(s)[0] * t, lerp(keel(s), chine(s)[1], t ** 1.1)) for t in np.linspace(0, 1, 7)] for s in stations]
        sheet("hull", bottom, (0, 0, 0.6))
        strip("strake", [on(s, side_ * (chine(s)[0] + 0.002), chine(s)[1] + 0.012) for s in np.linspace(0, 0.995, 60)], 0.045, 0.022, (0, side_, -0.25))
        for down, wide, thick in ((0.075, 0.105, 0.058), (0.50, 0.075, 0.040)):
            strip("strake", [on(s, side_ * (side(s, sheer(s) - down) - 0.002), sheer(s) - down) for s in np.linspace(0.0, 0.997, 64)], wide, thick, (0, side_, 0), 0.02)
        armour(side_)
        for z in np.linspace(0.05, 0.92, 5):
            f.rod("steel", on(0.0, side_ * 1.30, z) + V((0.004, 0, 0)), on(0.0, side_ * 1.30, z) - V((0.006, 0, 0)), 0.011, 10)
    back = [(side(0, z), z) for z in np.linspace(chine(0)[1], sheer(0), 8)]
    ring = [(0, keel(0)), *[(chine(0)[0] * t, lerp(keel(0), chine(0)[1], t ** 1.1)) for t in (0.33, 0.66)], *back]
    ring += [(-y, z) for y, z in ring[:0:-1]]
    panel("transom", [on(0, y, z) for y, z in ring], (-1, 0, 0))
    strip("strake", [on(0, y, sheer(0) - 0.075) for y in np.linspace(-1.50, 1.50, 12)], 0.105, 0.05, (-1, 0, 0), 0.018)
    head = [(0, keel(1)), *[(chine(1)[0] * t, lerp(keel(1), chine(1)[1], t ** 1.1)) for t in (0.33, 0.66, 1)], (side(1, HINGE), HINGE)]
    head += [(-y, z) for y, z in head[:0:-1]]
    panel("armour", [on(1, y, z) for y, z in head], (1, 0, 0))
    skeg()


def armour(side_):
    """quarter-inch steel plates bolted over the plywood abreast of the well"""
    joints = (0.485, 0.605, 0.725, 0.845, 0.965)
    for a, b in zip(joints, joints[1:]):
        rows = []
        for s in np.linspace(a + 0.0012, b - 0.0012, 9):
            low, high = sheer(s) - 0.455, sheer(s) - 0.135
            rows.append([on(s, side_ * (side(s, z) + out), z) for z, out in ((low, 0.0), (low, 0.008), *((lerp(low, high, t), 0.008) for t in (0.33, 0.66)), (high, 0.008), (high, 0.0))])
        sheet("armour", rows, (0, 0, 0.7))
        for end in (rows[0], rows[-1]):
            f.add("armour", end, [list(range(6)), list(range(6))[::-1]])
        for t in np.linspace(0.05, 0.95, 7):
            s = lerp(a, b, t)
            for z in (sheer(s) - 0.43, sheer(s) - 0.16):
                p = on(s, side_ * (side(s, z) + 0.007), z)
                f.lathe("armour", p, p + V((0, side_ * 0.008, 0)), [(0.013, 0), (0.012, 0.6), (0.006, 1)], 10)


def skeg():
    top = lambda x: keel(share(x, -0.4)) + 0.02
    fore = [(x, top(x)) for x in np.linspace(-3.95, 2.2, 14)]
    outline = [*fore, (1.6, -0.66), (-1.2, -0.80), (-3.6, -0.90), (-5.42, -0.92), (-5.42, -0.875), (-4.05, -0.855)]
    with f.wall((0, 0.045, 0), (1, 0, 0), (0, 0, 1)):
        f.prism("hull", outline, 0.0, 0.09, 0.010, 1)
    f.rod("steel", (-3.6, 0, -0.66), (-4.84, 0, -0.66), 0.024, 16)
    f.rod("bronze", (-3.9, 0, -0.66), (-4.22, 0, -0.66), 0.048, 20)
    hub = V((-4.80, 0, -0.66))
    f.lathe("screw", hub + AHEAD * 0.07, hub - AHEAD * 0.12, [(0.030, 0), (0.052, 0.15), (0.050, 0.65), (0.026, 0.9), (0.008, 1)], 24)
    for k in range(3):
        turn = Matrix.Rotation(k * math.tau / 3, 3, "X")
        rows = []
        for r in np.linspace(0.04, 0.20, 9):
            t = (r - 0.04) / 0.16
            wide, pitch = 0.075 * math.sin(math.pi * (0.22 + 0.72 * t)) + 0.012, math.atan2(0.34, math.tau * r)
            chord = V((math.sin(pitch), math.cos(pitch), 0))
            rows.append([hub + turn @ (V((0, 0, r)) + chord * u * wide + V((h * 0.006 * (1.15 - t), 0, 0))) for u, h in ((-1, 0), (-0.4, 1), (0.4, 1), (1, 0), (0.4, -1), (-0.4, -1))])
        sheet("screw", rows, hub + turn @ V((0, 0, 0.12)), closed=True)
        f.add("screw", rows[-1], [list(range(6)), list(range(6))[::-1]])
    with f.wall((0, 0.018, 0), (1, 0, 0), (0, 0, 1)):
        f.prism("rudder", [(-5.12, -0.86), (-5.12, -0.42), (-5.44, -0.42), (-5.56, -0.50), (-5.60, -0.70), (-5.55, -0.86)], 0, 0.036, 0.012, 2)
    f.rod("rudder", (-5.20, 0, -0.90), (-5.20, 0, -0.30), 0.022, 16)


def side_decks():
    xs = np.linspace(WELL_FORE, STERN + 0.02, 46)
    for side_ in SIDES:
        rows = []
        for x in np.linspace(COCKPIT_AFT, WELL_FORE, 40):
            z, lip = deck_at(x), side(share(x, 1.2), deck_at(x))
            rows.append([V((x, side_ * lerp(inner(x) + 0.02, lip - 0.012, t), z + 0.006 * math.sin(math.pi * t))) for t in np.linspace(0, 1, 5)] + [V((x, side_ * lip, z - 0.012))])
        sheet("deck", rows, (0, 0, 0))
        for x0, x1 in ((WELL_FORE, bow(deck_at(WELL_FORE)) - 0.0),):
            z = deck_at(x0)
            panel("deck", [V((x0, side_ * inner(x0), z)), V((x1, side_ * inner(x0), z)), V((x1, side_ * side(1, z), z)), V((x0, side_ * side(1, z), z))], (0, 0, 1))
        bow_post(side_)
        coaming(side_)


def bow_post(side_):
    """the hull's square shoulder beside the ramp, with the post that carries its cable"""
    y0, face = side_ * RAMP_HIGH + side_ * 0.012, []
    zs = np.linspace(HINGE - 0.04, deck_at(WELL_FORE), 8)
    rows = [[V((bow(z), side_ * lerp(RAMP_LOW, RAMP_HIGH, clamp((z - HINGE) / (RAMP_TOP - HINGE))) + side_ * 0.010, z)), V((bow(z), side_ * side(1, z), z))] for z in zs]
    sheet("armour", rows, (0, 0, 0.8))
    cheek = [[p, V((WELL_FORE - 0.02, p.y, p.z))] for p, _ in rows]
    sheet("armour", cheek, (3.5, side_ * 3, 0.8))
    x, z = bow(1.44) - 0.10, deck_at(WELL_FORE)
    for dy in (-0.036, 0.036):
        with f.wall((0, y0 + side_ * 0.075 + dy + 0.005, 0), (1, 0, 0), (0, 0, 1)):
            f.prism("iron", [(x - 0.20, z), (x + 0.06, z), (x + 0.10, z + 0.50), (x + 0.06, z + 0.60), (x - 0.02, z + 0.60), (x - 0.07, z + 0.50)], 0, 0.010, 0.003, 1)
    hub = V((x + 0.02, y0 + side_ * 0.075, z + 0.52))
    f.lathe("steel", hub - OUT * 0.026, hub + OUT * 0.026, [(0.078, 0), (0.080, 0.08), (0.060, 0.4), (0.060, 0.6), (0.080, 0.92), (0.078, 1)], 32)
    f.rod("steel", hub - OUT * 0.056, hub + OUT * 0.056, 0.014, 12)
    ramp_eye = V((bow(1.78) + 0.05, side_ * (RAMP_HIGH - 0.02), 1.78))
    f.rod("iron", ramp_eye - V((0.06, 0, 0)), ramp_eye + V((0.03, 0, 0)), 0.016, 12)
    f.torus("iron", ramp_eye + V((0.045, side_ * 0.01, 0.0)), (0, 0, 1), 0.026, 0.008, 20, 8)
    lead = [ramp_eye + V((0.045, side_ * 0.03, 0.0)), hub + V((0.062, 0, 0.020)), hub + V((0.030, 0, 0.055)), hub + V((-0.018, 0, 0.060)), hub + V((-0.055, 0, 0.030)), V((3.9, side_ * (inner(3.9) + 0.115), deck_at(3.9) + 0.135))]
    lead += [V((x_, side_ * (inner(x_) + 0.115), deck_at(x_) + 0.10)) for x_ in (3.0, 1.4, -0.2)] + [V((-1.02, side_ * (inner(-1.0) + 0.115), deck_at(-1.0) + 0.115))]
    f.tube("wire", [lead[0], *f.curve(lead[1:5], 5), *f.curve(lead[5:], 5)], 0.0065, 8)
    for x_ in (3.0, 1.4):
        c = V((x_, side_ * (inner(x_) + 0.115), deck_at(x_)))
        f.box("iron", c + UP * 0.012, (0.13, 0.085, 0.016), 0.003, 1)
        for dy in (-0.028, 0.028):
            f.box("iron", c + V((0, dy, 0.065)), (0.070, 0.007, 0.10), 0.002, 1)
        f.rod("steel", c + V((0, -0.030, 0.076)), c + V((0, 0.030, 0.076)), 0.019, 16)


def coaming(side_):
    """upright boards along the well, held by three-cornered brackets on the side deck"""
    line = [V((x, side_ * (inner(x) + 0.012), 0)) for x in np.linspace(COCKPIT_AFT - 0.02, WELL_FORE - 0.03, 40)]
    rows = []
    for p in line:
        z = deck_at(p.x)
        y0, y1 = p.y - side_ * 0.012, p.y + side_ * 0.014
        rows.append([V((p.x, y0, z - 0.02)), V((p.x, y0, z + COAMING - 0.006)), V((p.x, y0 + side_ * 0.006, z + COAMING)), V((p.x, y1 - side_ * 0.006, z + COAMING)), V((p.x, y1, z + COAMING - 0.006)), V((p.x, y1, z - 0.02))])
    c = V((0, side_ * (inner(0) + 0.012), deck_at(0) + 0.1))
    sheet("coaming", rows, c, closed=True)
    for end in (rows[0], rows[-1]):
        f.add("coaming", end, [list(range(6)), list(range(6))[::-1]])
    strip("frame", [V((p.x, p.y + side_ * 0.012, deck_at(p.x) + COAMING - 0.030)) for p in line], 0.045, 0.022, (0, side_, 0), 0.005)
    for x in np.arange(-3.2, 4.7, 0.62):
        z, y = deck_at(x) + 0.004, inner(x) + 0.024
        with f.wall((x - 0.011 if side_ > 0 else x + 0.011, side_ * y, z), (0, side_, 0), (0, 0, 1)):
            f.prism("frame", [(0, 0), (0.170, 0), (0.170, 0.022), (0.026, 0.190), (0, 0.190)], 0, 0.022, 0.003, 1)
        for d in (0.05, 0.13):
            f.lathe("steel", (x, side_ * (y + d), z + 0.018), (x, side_ * (y + d), z + 0.027), [(0.006, 0), (0.005, 1)], 8)


def well():
    for side_ in SIDES:
        xs = np.linspace(COCKPIT_AFT, WELL_FORE, 44)
        sheet("ply", [[V((x, side_ * inner(x), z)) for z in np.linspace((floor_at(x) if x > BULKHEAD else FLOOR) - 0.02, deck_at(x) - 0.02, 6)] for x in xs], (0, side_ * 4, 0.6))
        for x in np.arange(BULKHEAD + 0.12, WELL_FORE - 0.05, 0.305):
            y = side_ * inner(x)
            f.box("frame", (x, y - side_ * 0.024, (floor_at(x) + deck_at(x) + COAMING) / 2 - 0.02), (0.045, 0.050, deck_at(x) + COAMING - floor_at(x) - 0.03), 0.005, 2)
            for z in (v + 0.7 * (floor_at(x) - FLOOR) for v in (0.20, 0.62, 1.02)):
                f.lathe("steel", (x, y - side_ * 0.074, z), (x, y - side_ * 0.080, z), [(0.008, 0), (0.0075, 0.6), (0.003, 1)], 10)
        for z, tall in ((0.20, 0.115), (0.62, 0.115), (1.02, 0.115)):
            strip("frame", [V((x, side_ * (inner(x) - 0.049), z + 0.7 * (floor_at(x) - FLOOR))) for x in np.linspace(BULKHEAD + 0.02, WELL_FORE - 0.05, 26)], tall, 0.026, (0, -side_, 0), 0.005)
        for x in np.arange(COCKPIT_AFT + 0.25, BULKHEAD - 0.1, 0.42):
            f.box("frame", (x, side_ * (inner(x) - 0.018), (SOLE + deck_at(x) + COAMING) / 2 + 0.03), (0.042, 0.038, deck_at(x) + COAMING - SOLE - 0.06), 0.004, 2)
        strip("frame", [V((x, side_ * (inner(x) - 0.036), 0.92)) for x in np.linspace(COCKPIT_AFT + 0.02, BULKHEAD - 0.05, 8)], 0.10, 0.022, (0, -side_, 0), 0.005)
        for x in (0.6, 2.4, 4.1):
            y = side_ * (inner(x) - 0.075)
            f.lathe("iron", (x, y, 0.80), (x, y - side_ * 0.010, 0.80), [(0.036, 0), (0.036, 0.8), (0.030, 1)], 20)
            f.torus("iron", (x, y - side_ * 0.022, 0.765), (0.25, side_, 0.3), 0.034, 0.0065, 24, 8)
        chock = [(4.80, 0.62), (4.80, 0.02), (3.92, -0.04), (3.95, 0.05), *[(4.80 - 0.80 * math.cos(a), 0.05 + 0.57 * math.sin(a)) for a in np.linspace(0.25, 1.45, 9)]]
        with f.wall((0, side_ * 1.045 + 0.03, floor_at(3.95) + 0.02), (1, 0, 0), (0, 0, 1)):
            f.prism("frame", chock, 0, 0.06, 0.008, 2)
    flooring()
    bulkhead()


def laid(x, y=0.0):
    """a frame lying on the well's floor, tilted with its rise towards the ramp"""
    return f.turned((x, y, floor_at(x)), "Y", -math.degrees(math.atan2(floor_at(x + 0.02) - floor_at(x - 0.02), 0.04)))


def flooring():
    ahead = bow(HINGE) - 0.12
    sheet("floor", [[V((x, y, floor_at(x))) for y in np.linspace(-inner(x) - 0.004, inner(x) + 0.004, 5)] for x in np.linspace(BULKHEAD, ahead, 30)], (2, 0, -9))
    sill = [V((ahead - 0.01, 0, floor_at(ahead) - 0.01)), V((ahead, 0, HINGE - 0.06)), V((ahead + 0.03, 0, HINGE - 0.015)), V((ahead + 0.12, 0, HINGE - 0.015))]
    sheet("rampin", [[p + OUT * y for p in sill] for y in (-1.15, 0, 1.15)], (ahead + 0.5, 0, -0.5))
    edges = np.linspace(BULKHEAD + 0.06, 4.78, 6)
    for a, b in zip(edges, edges[1:]):
        for y0, y1 in ((-1.10, -0.40), (-0.385, 0.385), (0.40, 1.10)):
            rows = []
            for x in np.linspace(a + 0.006, b - 0.006, 7):
                z = floor_at(x)
                rows.append([V((x, y0, z)), V((x, y0, z + 0.016)), V((x, y0 + 0.003, z + 0.019)), V((x, y1 - 0.003, z + 0.019)), V((x, y1, z + 0.016)), V((x, y1, z))])
            sheet("floor", rows, V(((a + b) / 2, (y0 + y1) / 2, floor_at((a + b) / 2) + 0.008)))
            for end in (rows[0], rows[-1]):
                f.add("floor", end, [list(range(6)), list(range(6))[::-1]])
            for x in (a + 0.055, b - 0.055):
                with laid(x):
                    for y in np.linspace(y0 + 0.06, y1 - 0.06, 4):
                        f.lathe("steel", (0, y, 0.0185), (0, y, 0.0215), [(0.0075, 0), (0.006, 1)], 8)
        for x in np.linspace(a + 0.17, b - 0.17, 4):
            with laid(x):
                for y in (-0.75, 0.75):
                    f.box("grit", (0, y, 0.0205), (0.085, 0.54, 0.004), 0.0015, 1)
        for y in (-0.22, 0.22):
            with laid((a + b) / 2 + 0.18, y):
                f.box("iron", (0, 0, 0.0195), (0.115, 0.055, 0.004), 0.0015, 1)
                f.torus("steel", (0.010, 0, 0.0255), (0, 0, 1), 0.020, 0.0042, 20, 8)


def bulkhead():
    x = BULKHEAD
    low, high = FLOOR - 0.01, BOX
    f.box("ply", (x - 0.014, 0, (low + high) / 2), (0.028, 2 * inner(x) - 0.004, high - low), 0.004, 1)
    for y in (-1.15, -0.74, -0.25, 0.25, 0.74, 1.15):
        f.box("frame", (x + 0.022, y, (low + high) / 2), (0.044, 0.075, high - low - 0.02), 0.005, 2)
    for z in (0.03, 0.55, 1.05):
        for a, b in ((-1.11, -0.78), (-0.70, -0.29), (-0.21, 0.21), (0.29, 0.70), (0.78, 1.11)):
            f.box("frame", (x + 0.018, (a + b) / 2, z), (0.036, b - a + 0.004, 0.085), 0.005, 2)
    f.box("frame", (x - 0.02, 0, high + 0.016), (0.13, 2 * inner(x) - 0.03, 0.032), 0.008, 2)
    for y, mark in ((-0.495, "CAL .30"), (0.495, "RATIONS")):
        c = V((x + 0.21, y, FLOOR + 0.165))
        ammo_chest(c, mark)
    pump = V((x + 0.10, 0.955, FLOOR + 0.02))
    f.rod("iron", pump, pump + UP * 0.72, 0.042, 20)
    f.rod("bronze", pump + UP * 0.72, pump + UP * 0.76, 0.048, 20)
    f.rod("steel", pump + UP * 0.76, pump + UP * 0.92, 0.010, 10)
    f.rod("wood", pump + V((0, -0.10, 0.93)), pump + V((0, 0.10, 0.93)), 0.015, 12)
    f.tube("rubber", f.curve([pump + V((0.03, 0, 0.62)), pump + V((0.11, 0.01, 0.62)), pump + V((0.13, 0.03, 0.80)), pump + V((0.08, 0.10, 1.05)), pump + V((-0.02, 0.19, 1.22)), pump + V((-0.02, 0.34, 1.34))], 6), 0.021, 12)
    ext = V((x + 0.085, -0.955, 0.42))
    f.lathe("red", ext, ext + UP * 0.42, [(0.052, 0), (0.060, 0.03), (0.060, 0.80), (0.040, 0.92), (0.018, 0.96), (0.018, 1)], 24)
    f.rod("brass", ext + UP * 0.42, ext + UP * 0.47, 0.020, 14)
    f.box("brass", ext + V((0.03, 0, 0.475)), (0.11, 0.018, 0.010), 0.003, 1)
    f.tube("rubber", f.curve([ext + V((0.012, 0.018, 0.45)), ext + V((0.05, 0.08, 0.42)), ext + V((0.045, 0.085, 0.20)), ext + V((0.03, 0.070, 0.06))], 6), 0.009, 8)
    for z in (0.08, 0.30):
        f.torus("iron", ext + UP * z, (0, 0, 1), 0.062, 0.004, 28, 6)


def ammo_chest(c, mark):
    f.box("drab", c, (0.27, 0.42, 0.27), 0.006, 2)
    f.box("drab", c + UP * 0.142, (0.285, 0.435, 0.026), 0.005, 2)
    for y in (-0.15, 0.15):
        f.box("drab", c + V((0.139, y, 0)), (0.012, 0.045, 0.27), 0.003, 1)
        f.box("iron", c + V((0.146, y, 0.112)), (0.007, 0.024, 0.060), 0.002, 1)
    f.tube("rope", f.curve([c + V((-0.02, 0.215, 0.06)), c + V((-0.02, 0.255, 0.02)), c + V((0.05, 0.262, 0.0)), c + V((0.10, 0.215, 0.06))], 5), 0.009, 8)
    with f.wall(c + V((0.1355, 0, -0.01)), (0, 1, 0), (0, 0, 1)):
        lettering(mark, 0.046, 0.0008, "stencil", "Courier New Bold.ttf")


def ramp():
    """a trapezoid of steel plate, stiffened outside and cleated inside, hinged on the headlog"""
    lean = V((RAKE, 0, 1)).normalized()
    long, ahead = (RAMP_TOP - HINGE) * V((RAKE, 0, 1)).length, V((0, 1, 0)).cross(lean).normalized()
    ahead = ahead if ahead.x > 0 else -ahead
    slot = (1.18, 1.40)
    with f.wall(on(1, 0, HINGE) - ahead * 0.030, (0, 1, 0), lean):
        half = lambda v: lerp(RAMP_LOW, RAMP_HIGH, v / long)
        for v0, v1, u0, u1 in ((0.0, slot[0], None, None), (slot[1], long, None, None), (*slot, None, -0.62), (*slot, -0.46, -0.10), (*slot, 0.10, 0.46), (*slot, 0.62, None)):
            corners = [(-half(v0) if u0 is None else u0, v0), (half(v0) if u1 is None else u1, v0), (half(v1) if u1 is None else u1, v1), (-half(v1) if u0 is None else u0, v1)]
            f.prism("ramp", corners, 0.0, 0.030, 0.002, 1)
        for u in (-0.94, -0.54, -0.02, 0.02, 0.54, 0.94)[::1]:
            if abs(u) < 0.1:
                continue
            f.box("ramp", (u, 0.57, 0.030 + 0.034), (0.009, 1.10, 0.068), 0.002, 1)
            f.box("ramp", (u, 0.57, 0.030 + 0.070), (0.062, 1.10, 0.009), 0.002, 1)
        f.box("ramp", (0, 0.57, 0.030 + 0.034), (0.009, 1.10, 0.068), 0.002, 1)
        f.box("ramp", (0, 0.57, 0.030 + 0.070), (0.062, 1.10, 0.009), 0.002, 1)
        for v in (0.10, 0.62, 1.13, 1.44):
            w = half(v) - 0.02
            f.box("ramp", (0, v, 0.030 + 0.028), (2 * w, 0.009, 0.056), 0.002, 1)
            f.box("ramp", (0, v, 0.030 + 0.058), (2 * w, 0.050, 0.009), 0.002, 1)
        f.tube("ramp", [(-half(long) + 0.01, long, 0.015), (half(long) - 0.01, long, 0.015)], 0.026, 14)
        for side_ in SIDES:
            f.tube("ramp", [(side_ * half(0.02), 0.02, 0.015), (side_ * half(long), long, 0.015)], 0.020, 12)
        for v in np.arange(0.16, 1.14, 0.235):
            f.box("rampin", (0, v, -0.018), (2 * half(v) - 0.24, 0.042, 0.036), 0.006, 2)
            for u in np.linspace(-0.9, 0.9, 7):
                f.lathe("steel", (u, v, -0.036), (u, v, -0.041), [(0.009, 0), (0.008, 0.6), (0.003, 1)], 8)
        for v in np.arange(0.275, 1.1, 0.235):
            for u in (-0.70, 0.0, 0.70):
                f.box("grit", (u, v, -0.0015), (0.56, 0.085, 0.004), 0.0015, 1)
        for v in (0.34, 0.95):
            for side_ in SIDES:
                c = V((side_ * (half(v) - 0.10), v, 0))
                f.box("iron", c + V((0, 0, -0.004)), (0.075, 0.075, 0.008), 0.002, 1)
                f.torus("steel", c + V((0, -0.028, -0.014)), (0.1, 0.35, 1), 0.034, 0.0065, 24, 8)
        for v0, v1 in (slot,):
            for u0, u1 in ((-0.62, -0.46), (-0.10, 0.10), (0.46, 0.62)):
                f.box("rampin", ((u0 + u1) / 2, v0 - 0.008, 0.012), (u1 - u0 + 0.02, 0.016, 0.050), 0.003, 1)
                f.box("rampin", ((u0 + u1) / 2, v1 + 0.008, 0.012), (u1 - u0 + 0.02, 0.016, 0.050), 0.003, 1)
        for y in np.linspace(-0.92, 0.92, 7):
            f.rod("iron", (y - 0.075, -0.012, 0.020), (y + 0.075, -0.012, 0.020), 0.026, 16)
            f.box("iron", (y, 0.045, 0.034), (0.085, 0.10, 0.010), 0.003, 1)
        f.rod("steel", (-1.10, -0.012, 0.020), (1.10, -0.012, 0.020), 0.013, 12)
    seal = [on(1, y, HINGE - 0.055) + V((0.012, 0, 0)) for y in np.linspace(-1.12, 1.12, 9)]
    strip("rubber", seal, 0.055, 0.014, (1, 0, -0.1), 0.004)
    for side_ in SIDES:
        for z in (0.95, 1.36):
            y = lerp(RAMP_LOW, RAMP_HIGH, (z - HINGE) / (RAMP_TOP - HINGE))
            c = V((bow(z) - 0.055, side_ * (y - 0.02), z))
            f.rod("iron", c + V((0.0, side_ * 0.07, 0)), c - V((0, side_ * 0.05, 0)), 0.017, 14)
            f.box("iron", c - V((0.018, side_ * 0.035, -0.055)), (0.020, 0.030, 0.13), 0.005, 2)


def engine_box():
    x0, x1, w = BOX_AFT, BULKHEAD - 0.03, BOX_WIDE
    f.box("box", ((x0 + x1) / 2, 0, (SOLE + BOX) / 2), (x1 - x0, 2 * w, BOX - SOLE), 0.012, 2)
    for side_ in SIDES:
        for x in (x0 + 0.045, (x0 + x1) / 2, x1 - 0.045):
            f.box("frame", (x, side_ * (w + 0.010), (SOLE + BOX) / 2), (0.07, 0.022, BOX - SOLE - 0.02), 0.004, 2)
        for z in (SOLE + 0.055, BOX - 0.055):
            f.box("frame", ((x0 + x1) / 2, side_ * (w + 0.008), z), (x1 - x0 - 0.02, 0.018, 0.085), 0.004, 2)
        for x in ((3 * x0 + x1) / 4, (x0 + 3 * x1) / 4):
            for k in range(7):
                with f.wall((x, side_ * (w + 0.004), 0.50 + 0.062 * k), (-side_, 0, 0), (0, 0, 1)):
                    with f.turned((0, 0, 0.012), "X", -38):
                        f.box("black" if k % 7 == 9 else "box", (0, 0, 0), (0.52, 0.056, 0.006), 0.002, 1)
            f.box("black", (x, side_ * (w + 0.0012), 0.685), (0.53, 0.003, 0.45), 0.001, 1)
        x = (x0 + x1) / 2
    middle = (x0 + x1) / 2
    for a, b in ((x0 - 0.03, middle - 0.006), (middle + 0.006, x1 + 0.015)):
        f.box("box", ((a + b) / 2, 0, BOX + 0.020), (b - a, 2 * w + 0.07, 0.036), 0.010, 2)
        for y in (-0.42, 0.42):
            f.box("grit", ((a + b) / 2, y, BOX + 0.0385), (b - a - 0.22, 0.30, 0.004), 0.0015, 1)
        for y in (-0.62, 0.62):
            c = V(((a + b) / 2, y, BOX + 0.038))
            f.box("iron", c, (0.13, 0.055, 0.006), 0.002, 1)
            f.tube("steel", f.curve([c + V((-0.045, 0, 0)), c + V((-0.042, 0, 0.026)), c + V((0, 0, 0.032)), c + V((0.042, 0, 0.026)), c + V((0.045, 0, 0))], 4), 0.006, 8)
    for y in (-0.45, 0.45):
        f.box("iron", (middle, y, BOX + 0.041), (0.13, 0.085, 0.006), 0.002, 1)
        f.rod("steel", (middle, y - 0.045, BOX + 0.046), (middle, y + 0.045, BOX + 0.046), 0.008, 10)
    for side_ in SIDES:
        c = V((x1 - 0.20, side_ * 0.30, BOX + 0.036))
        f.rod("iron", c, c + UP * 0.115, 0.058, 20)
        f.lathe("iron", c + UP * 0.105, c + UP * 0.205, [(0.062, 0), (0.105, 0.25), (0.108, 0.45), (0.070, 0.85), (0.020, 1)], 28)
    f.tube("rope", [V((x0 + 0.42 + r * math.cos(a), r * math.sin(a) - 0.05, BOX + 0.053 + 0.022 * (k // 88))) for k in range(300) for a, r in ((k * math.tau / 44, 0.10 + 0.024 * ((k % 88) / 44) + (0.0 if k < 264 else 0.02)),)], 0.0115, 8)


def cockpit():
    a, b, w = COCKPIT_AFT, BULKHEAD - 0.02, inner(-2)
    plate("floor", [(a, -w), (b, -w), (b, w), (a, w)], SOLE)
    for side_ in SIDES:
        for x0, x1 in ((BOX_AFT, -1.42), (-1.40, b)):
            f.box("floor", ((x0 + x1) / 2, side_ * (BOX_WIDE + 0.03 + w) / 2, SOLE + 0.010), (x1 - x0 - 0.01, w - BOX_WIDE - 0.10, 0.020), 0.003, 1)
            for x in np.linspace(x0 + 0.15, x1 - 0.15, 4):
                f.box("grit", (x, side_ * (BOX_WIDE + 0.03 + w) / 2, SOLE + 0.0215), (0.085, 0.30, 0.004), 0.0015, 1)
    for k, y in enumerate(np.arange(-w + 0.075, w, 0.1165)):
        f.box("wood", ((a + BOX_AFT) / 2 - 0.01, y, STAND - 0.012), (BOX_AFT - a - 0.09, 0.088, 0.024), 0.005, 2)
    for x in (a + 0.12, (a + BOX_AFT) / 2, BOX_AFT - 0.14):
        f.box("wood", (x, 0, (SOLE + STAND) / 2 - 0.012), (0.045, 2 * w - 0.06, STAND - SOLE - 0.024), 0.004, 1)
    f.box("ply", (a - 0.012, 0, (SOLE + AFTERDECK) / 2), (0.024, 2 * w, AFTERDECK - SOLE - 0.008), 0.003, 1)
    f.box("frame", (a + 0.004, 0, AFTERDECK - 0.018), (0.060, 2 * w + 0.03, 0.044), 0.008, 2)
    for y in np.linspace(-1.05, 1.05, 6):
        f.box("frame", (a + 0.016, y, (SOLE + AFTERDECK) / 2), (0.034, 0.055, AFTERDECK - SOLE - 0.02), 0.004, 2)
    steering()


def steering():
    """a flat wheel on its box by the port coaming, with the throttle and gear levers beside it"""
    c = V((-2.62, 0.80, 0))
    f.box("box", c + UP * 0.80, (0.34, 0.52, 0.76), 0.012, 2)
    f.box("frame", c + UP * 1.192, (0.37, 0.55, 0.026), 0.008, 2)
    hub = c + V((-0.02, 0.02, 1.36))
    f.rod("bronze", c + V((-0.02, 0.02, 1.20)), c + V((-0.02, 0.02, 1.235)), 0.055, 24)
    f.rod("steel", c + V((-0.02, 0.02, 1.22)), hub, 0.019, 16)
    f.lathe("wheel", hub - UP * 0.022, hub + UP * 0.030, [(0.044, 0), (0.050, 0.3), (0.046, 0.75), (0.020, 1)], 24)
    f.torus("wheel", hub + UP * 0.004, (0, 0, 1), 0.228, 0.0155, 72, 14)
    for k in range(5):
        d = V((math.cos(k * math.tau / 5 + 0.3), math.sin(k * math.tau / 5 + 0.3), 0))
        f.rod("wheel", hub + d * 0.035, hub + d * 0.222, 0.0095, 12)
    knob = hub + V((0.228 * math.cos(0.3 + math.tau / 5), 0.228 * math.sin(0.3 + math.tau / 5), 0.012))
    f.lathe("wheel", knob, knob + UP * 0.075, [(0.010, 0), (0.010, 0.25), (0.020, 0.45), (0.019, 0.85), (0.006, 1)], 16)
    root = V((-2.60, 0.44, STAND))
    f.box("iron", root + UP * 0.012, (0.24, 0.10, 0.022), 0.004, 2)
    for dy in (-0.024, 0.024):
        with f.wall(root + V((0, dy + 0.004, 0.02)), (1, 0, 0), (0, 0, 1)):
            f.prism("iron", [(-0.10, 0), (0.10, 0), *[(0.085 * math.cos(a), 0.05 + 0.085 * math.sin(a)) for a in np.linspace(0, math.pi, 9)]], 0, 0.008, 0.002, 1)
    top = root + V((-0.10, 0, 0.93))
    f.tube("shift", [root + UP * 0.05, root + V((-0.02, 0, 0.40)), top], 0.0125, 12)
    f.tube("shift", [top + V((0.036 * math.sin(a), 0, 0.060 - 0.058 * math.cos(a))) for a in np.linspace(0, math.tau, 26)[:-1]], 0.0095, 10, closed=True)
    with f.wall((-2.45, 0.78, 1.26), (0, -1, 0), (0.42, 0, 0.9)):
        f.box("black", (0, 0, 0.0), (0.44, 0.145, 0.018), 0.006, 2)
        for k, u in enumerate((-0.145, 0.0, 0.145)):
            f.lathe("steel", (u, 0, 0.006), (u, 0, 0.0195), [(0.057, 0), (0.057, 0.8), (0.052, 1)], 32)
            f.lathe("dial", (u, 0, 0.012), (u, 0, 0.0205), [(0.050, 0), (0.049, 1)], 32)
            for a in np.linspace(-120, 120, 13):
                r = math.radians(a)
                with f.turned((u + 0.040 * math.sin(r), 0.040 * math.cos(r), 0.0208), "Z", -a):
                    f.box("white", (0, 0, 0), (0.0022, 0.0085, 0.0008), 0.0003, 1)
            f.tube(f"needle{k}", [(u, -0.010, 0.0225), (u, 0.034, 0.0225)], 0.0013, 6)
            f.rod("black", (u, 0, 0.0205), (u, 0, 0.0245), 0.005, 12)
    for y in (0.62, 0.94):
        f.rod("iron", (-2.47, y, 1.19), (-2.46, y, 1.24), 0.010, 10)
    compass = V((-2.50, 1.07, 1.205))
    f.lathe("iron", compass, compass + UP * 0.115, [(0.075, 0), (0.078, 0.1), (0.070, 0.35), (0.078, 0.55), (0.078, 0.95), (0.070, 1)], 32)
    f.lathe("dial", compass + UP * 0.10, compass + UP * 0.1165, [(0.068, 0), (0.067, 1)], 32)
    for k in range(24):
        a = k * math.tau / 24
        with f.turned(compass + V((0.055 * math.cos(a), 0.055 * math.sin(a), 0.1172)), "Z", math.degrees(a)):
            f.box("white", (0, 0, 0), (0.014 if k % 6 == 0 else 0.007, 0.0022, 0.0008), 0.0003, 1)
    f.tube("shift", [V((-2.72, 0.52, 1.205)), V((-2.72, 0.52, 1.33)), V((-2.75, 0.52, 1.36))], 0.007, 10)
    f.lathe("red", (-2.75, 0.52, 1.355), (-2.76, 0.52, 1.395), [(0.012, 0), (0.021, 0.4), (0.019, 0.8), (0.006, 1)], 16)


def afterdeck():
    x, y, r = TUB
    aft = STERN + 0.02
    outline = [(COCKPIT_AFT, -inner(-3)), (COCKPIT_AFT, inner(-3))]
    port = [(q, side(share(q, 1.1), 1.1) + 0.004) for q in np.linspace(COCKPIT_AFT, STERN + 0.10, 12)]
    edge_ = [*port, *[(q, -w) for q, w in port[::-1]]]
    plate("deck", edge_, AFTERDECK, [circle(x, y, r), circle(x, -y, r)])
    panel("deck", [V((STERN + 0.10, 1.49, AFTERDECK)), V((STERN + 0.10, -1.49, AFTERDECK)), V((STERN + 0.02, -1.49, sheer(0) - 0.004)), V((STERN + 0.02, 1.49, sheer(0) - 0.004))], (0, 0, 1))
    for side_ in SIDES:
        f.box("strake", (COCKPIT_AFT + 0.012, side_ * 1.40, AFTERDECK - 0.012), (0.060, 0.43, 0.036), 0.006, 2)
        strip("strake", [V((q, side_ * (w - 0.034), AFTERDECK - 0.014)) for q, w in [(COCKPIT_AFT + 0.03, port[0][1]), *port[1:], (STERN + 0.02, port[-1][1])]], 0.085, 0.022, (0, 0, 1), 0.006)
        c = V((x, side_ * y, 0))
        ring = lambda q, z: [c + V((q * math.cos(k * math.tau / 40), q * math.sin(k * math.tau / 40), z)) for k in range(40)]
        sheet("ply", [ring(r, z) for z in np.linspace(STAND, AFTERDECK + 0.02, 5)], c + UP * 0.8, flip=True, closed=True)
        panel("floor", ring(r + 0.002, STAND), (0, 0, 1))
        profile = [(r, AFTERDECK - 0.005), (r, AFTERDECK + 0.205), (r + 0.008, AFTERDECK + 0.215), (r + 0.020, AFTERDECK + 0.215), (r + 0.028, AFTERDECK + 0.205), (r + 0.028, AFTERDECK - 0.005)]
        rows = [ring(q, z) for q, z in profile]
        n = 40
        f.add("coaming", [p for row in rows for p in row], [[i * n + k, (i + 1) * n + k, (i + 1) * n + (k + 1) % n, i * n + (k + 1) % n] for i in range(len(rows) - 1) for k in range(n)])
        f.torus("steel", c + UP * (AFTERDECK + 0.232), (0, 0, 1), r + 0.030, 0.0165, 64, 12)
        for k in range(8):
            a = (k + 0.5) * math.tau / 8
            d = V((math.cos(a), math.sin(a), 0))
            f.rod("iron", c + d * (r + 0.030) + UP * AFTERDECK, c + d * (r + 0.030) + UP * (AFTERDECK + 0.225), 0.010, 10)
        f.box("grit", c + UP * (STAND + 0.004), (0.40, 0.40, 0.006), 0.002, 1)
        machine_gun(c, side_)
    transom_gear()


def machine_gun(c, side_):
    """an air-cooled .30 on the tub's ring, muzzle lashed down ahead and outboard"""
    x, y, r = TUB
    foot = c + V(((r + 0.030) * math.cos(0.75), side_ * (r + 0.030) * math.sin(0.75), AFTERDECK + 0.232))
    f.box("iron", foot + UP * 0.012, (0.085, 0.085, 0.050), 0.008, 2)
    f.rod("iron", foot, foot + UP * 0.17, 0.019, 16)
    head = foot + UP * 0.19
    aim = V((math.cos(0.52), side_ * math.sin(0.52), 0.10)).normalized()
    across = aim.cross(UP).normalized()
    over = across.cross(aim)
    at = lambda u, v=0.0, w=0.0: head + aim * u + across * v + over * w
    m = Matrix((aim, -across, over)).transposed().to_4x4()
    m.translation = at(0, 0, 0.055)
    f.box("iron", head, (0.05, 0.075, 0.06), 0.006, 2)
    with f.frame(m):
        f.box("gun", (-0.10, 0, 0), (0.36, 0.060, 0.092), 0.005, 2)
        f.box("gun", (-0.09, 0, 0.052), (0.24, 0.056, 0.016), 0.004, 2)
        f.box("gun", (-0.292, 0, -0.004), (0.026, 0.052, 0.080), 0.005, 2)
        f.box("gun", (-0.335, 0, -0.055), (0.030, 0.026, 0.105), 0.007, 2)
        f.tube("gun", [(-0.300, 0, -0.030), (-0.345, 0, -0.024), (-0.372, 0, -0.052)], 0.007, 8)
        f.rod("gun", (0.08, 0, 0.004), (0.70, 0, 0.004), 0.0215, 20)
        for k in range(13):
            for a in range(6):
                t = a * math.tau / 6 + (k % 2) * math.pi / 6
                n = V((0, math.cos(t), math.sin(t)))
                f.lathe("black", V((0.13 + 0.040 * k, 0, 0.004)) + n * 0.0212, V((0.13 + 0.040 * k, 0, 0.004)) + n * 0.0222, [(0.0075, 0), (0.0074, 1)], 10)
        f.rod("gun", (0.70, 0, 0.004), (0.755, 0, 0.004), 0.0125, 16)
        f.lathe("gun", (0.685, 0, 0.004), (0.720, 0, 0.004), [(0.0235, 0), (0.0245, 0.5), (0.018, 1)], 20)
        f.box("gun", (0.655, 0, 0.036), (0.012, 0.004, 0.030), 0.001, 1)
        f.box("gun", (-0.20, 0, 0.080), (0.010, 0.032, 0.046), 0.002, 1)
        f.rod("steel", (-0.12, -0.030, 0.016), (-0.12, -0.075, 0.016), 0.006, 10)
        f.box("drab", (-0.06, 0.105, -0.040), (0.27, 0.095, 0.175), 0.006, 2)
        f.box("iron", (-0.06, 0.042, -0.060), (0.10, 0.040, 0.012), 0.002, 1)
        for k in range(9):
            f.rod("brass", (-0.085, 0.036 + 0.0135 * k, 0.026 + 0.010 * math.sin(k * 0.45)), (-0.020, 0.036 + 0.0135 * k, 0.026 + 0.010 * math.sin(k * 0.45)), 0.0055, 8, r1=0.0038)


def cleat(c, turn=0.0):
    with f.turned(c, "Z", turn):
        f.box("iron", (0, 0, 0.007), (0.17, 0.065, 0.014), 0.004, 2)
        for x in (-0.040, 0.040):
            f.rod("iron", (x, 0, 0.010), (x, 0, 0.058), 0.014, 12)
        f.tube("iron", [(-0.135, 0, 0.070), (-0.09, 0, 0.062), (0.09, 0, 0.062), (0.135, 0, 0.070)], 0.0135, 12)


def transom_gear():
    staff = V((-5.44, 0, AFTERDECK))
    f.rod("iron", staff, staff + V((-0.03, 0, 0.20)), 0.026, 16)
    f.rod("wood", staff + V((-0.008, 0, 0.05)), staff + V((-0.21, 0, 1.38)), 0.0145, 14, r1=0.010)
    f.lathe("brass", staff + V((-0.21, 0, 1.375)), staff + V((-0.217, 0, 1.42)), [(0.012, 0), (0.021, 0.45), (0.004, 1)], 16)
    for side_ in SIDES:
        cleat(V((-5.18, side_ * 1.22, AFTERDECK)), 0)
        cleat(V((-3.86, side_ * 1.30, AFTERDECK)), 0)
        cleat(V((2.2, side_ * (inner(2.2) + 0.235), deck_at(2.2) + 0.004)), 0)
        cleat(V((4.35, side_ * (inner(4.35) + 0.225), deck_at(4.35) + 0.004)), 4 * side_)
        for dx in (-0.05, 0.05):
            f.tube("iron", f.curve([V((-5.30 + dx, side_ * 0.38, AFTERDECK)), V((-5.30 + dx * 0.9, side_ * 0.38, AFTERDECK + 0.055)), V((-5.30 + dx * 0.3, side_ * 0.38, AFTERDECK + 0.075))], 4), 0.013, 10)
        out = on(0, side_ * 0.95, 0.24)
        f.rod("iron", out + V((0.02, 0, 0)), out - V((0.085, 0, 0.0)), 0.052, 24, 0.004)
        f.rod("black", out - V((0.080, 0, 0)), out - V((0.0862, 0, 0)), 0.044, 24)
        f.rod("iron", out + V((0.01, 0, 0)), out - V((0.012, 0, 0)), 0.082, 24)
        vent = V((-3.78, side_ * 0.18, AFTERDECK))
        f.lathe("iron", vent, vent + UP * 0.13, [(0.046, 0), (0.046, 0.45), (0.080, 0.55), (0.082, 0.7), (0.05, 0.92), (0.01, 1)], 24)
    fill = V((-4.75, 0, AFTERDECK))
    f.lathe("brass", fill, fill + UP * 0.012, [(0.062, 0), (0.060, 0.8), (0.054, 1)], 24)
    f.box("brass", fill + UP * 0.016, (0.075, 0.014, 0.010), 0.003, 1)
    f.rod("iron", (-5.36, 0, AFTERDECK + 0.0), (-5.36, 0, AFTERDECK + 0.02), 0.03, 16)
    stern_lamp = V((-5.40, 0.22, AFTERDECK))
    f.rod("iron", stern_lamp, stern_lamp + UP * 0.13, 0.013, 12)
    f.lathe("lamp", stern_lamp + UP * 0.13, stern_lamp + UP * 0.19, [(0.028, 0), (0.030, 0.3), (0.030, 0.8), (0.024, 1)], 20)
    f.lathe("iron", stern_lamp + UP * 0.188, stern_lamp + UP * 0.21, [(0.036, 0), (0.030, 0.6), (0.008, 1)], 20)
    for side_, glass in ((1, "navRed"), (-1, "navGreen")):
        c = V((3.55, side_ * (inner(3.55) + 0.215), deck_at(3.55)))
        f.box("iron", c + V((0, 0, 0.055)), (0.12, 0.085, 0.10), 0.010, 2)
        f.lathe(glass, c + V((0.055, side_ * 0.012, 0.058)), c + V((0.082, side_ * 0.012, 0.058)), [(0.034, 0), (0.030, 0.6), (0.012, 1)], 20)
    anchor()


def anchor():
    """a lightweight anchor lashed flat on the afterdeck between the tubs"""
    c = V((-4.42, 0, AFTERDECK + 0.045))
    f.rod("iron", c + V((0.52, 0, 0.01)), c + V((-0.40, 0, 0.0)), 0.017, 14)
    f.torus("iron", c + V((0.55, 0, 0.012)), (0, 1, 0.4), 0.036, 0.008, 24, 8)
    f.rod("iron", c + V((-0.38, -0.225, 0)), c + V((-0.38, 0.225, 0)), 0.017, 14)
    for side_ in SIDES:
        with f.wall(c + V((-0.40, side_ * 0.035, -0.008)), (1, 0, 0), (0, side_, 0)):
            f.prism("iron", [(0, 0), (0.44, 0.02), (0.02, 0.15)], -0.008 if side_ > 0 else -0.008, 0.008, 0.003, 1)
    for x in (-0.12, 0.30):
        f.tube("rope", f.curve([c + V((x, -0.10, -0.044)), c + V((x, -0.045, 0.012)), c + V((x, 0, 0.028)), c + V((x, 0.045, 0.012)), c + V((x, 0.10, -0.044))], 5), 0.0085, 8)


def fenders():
    """rope puddings hung over the side on lanyards"""
    for side_ in SIDES:
        for x in (-3.05, -0.35, 1.62, 3.9):
            s = share(x, 0.8)
            top, y = deck_at(x), side(s, 0.75) + 0.040 + 0.085
            c = V((x, side_ * y, 0))
            f.lathe("rope", c + UP * 0.46, c + UP * 0.98, [(0.020, 0), (0.058, 0.05), (0.080, 0.16), (0.086, 0.5), (0.080, 0.84), (0.058, 0.95), (0.020, 1)], 20)
            for k in range(11):
                z = 0.51 + 0.042 * k
                f.torus("rope", c + UP * z, (0.10, 0.06, 1), 0.079, 0.0125, 24, 7)
            f.torus("rope", c + UP * 1.0, (1, 0, 0), 0.026, 0.011, 18, 8)
            f.tube("rope", f.curve([c + UP * 1.02, V((x, side_ * (side(s, top) + 0.062), top - 0.03)), V((x, side_ * (side(s, top) + 0.01), top + 0.020)), V((x, side_ * (side(s, top) - 0.08), top + 0.016)), V((x, side_ * (inner(x) + 0.032), top + 0.05)), V((x, side_ * (inner(x) + 0.031), top + COAMING + 0.008)), V((x, side_ * (inner(x) - 0.015), top + COAMING + 0.004)), V((x, side_ * (inner(x) - 0.068), top + COAMING - 0.09))], 6), 0.010, 8)


def winch():
    """the hand winch that hoists the ramp, on the starboard side deck, and the cable drum opposite"""
    for side_ in SIDES:
        c = V((-1.16, side_ * (inner(-1.1) + 0.115), deck_at(-1.1)))
        f.box("iron", c + UP * 0.010, (0.32, 0.17, 0.018), 0.004, 2)
        for dy in (-0.066, 0.066):
            with f.wall(c + V((0, dy + 0.005, 0.015)), (1, 0, 0), (0, 0, 1)):
                f.prism("iron", [(-0.13, 0), (0.13, 0), (0.055, 0.17), (-0.055, 0.17)], 0, 0.010, 0.003, 1)
        hub = c + UP * 0.115
        f.lathe("steel", hub - OUT * 0.055, hub + OUT * 0.055, [(0.072, 0), (0.072, 0.09), (0.040, 0.10), (0.040, 0.90), (0.072, 0.91), (0.072, 1)], 28)
        for k in range(8):
            f.torus("wire", hub + OUT * (-0.040 + 0.0115 * k), (0, 1, 0), 0.046, 0.0062, 28, 7)
        f.rod("steel", hub - OUT * 0.09, hub + OUT * 0.09, 0.012, 12)
        if side_ < 0:
            gear = hub + OUT * -0.082
            f.lathe("iron", gear - OUT * 0.008, gear + OUT * 0.008, [(0.088, 0), (0.088, 1)], 36)
            for k in range(28):
                a = k * math.tau / 28
                with f.turned(gear, "Y", math.degrees(a)):
                    f.box("iron", (0.092, 0, 0), (0.012, 0.016, 0.010), 0.002, 1)
            arm = gear + V((0.0, -0.030, 0.0))
            f.rod("steel", gear, arm, 0.013, 12)
            f.tube("steel", [arm, arm + V((-0.16, 0, 0.17))], 0.0115, 10)
            f.rod("wood", arm + V((-0.16, 0.004, 0.17)), arm + V((-0.16, -0.125, 0.17)), 0.017, 14)


def markings():
    for side_ in SIDES:
        s, z = 0.80, 0.40
        p, q = on(s - 0.05, side_ * (side(s - 0.05, z)), z), on(s + 0.05, side_ * (side(s + 0.05, z)), z)
        u, d = on(s, side_ * side(s, z + 0.12), z + 0.12), on(s, side_ * side(s, z - 0.12), z - 0.12)
        right = (q - p) if side_ < 0 else (p - q)
        with f.wall(on(s, side_ * side(s, z), z) - V((0, side_ * 0.002, 0)), right, u - d):
            lettering("PA 33-21", 0.255, 0.004, "letters", "Arial Bold.ttf")
    with f.wall(on(0, 0, 0.62) - AHEAD * 0.001, (0, -1, 0), (0, 0, 1)):
        lettering("PA 33-21", 0.22, 0.004, "letters", "Arial Bold.ttf")


def stowage():
    for side_, x in ((1, 1.02),):
        a, b = V((-0.30, side_ * (inner(0) - 0.115), 1.205)), V((2.75, side_ * (inner(2.7) - 0.115), 1.215))
        f.rod("wood", a, b, 0.018, 14)
        f.lathe("bronze", b - AHEAD * 0.02, b + AHEAD * 0.14, [(0.021, 0), (0.021, 0.35), (0.012, 0.6), (0.004, 1)], 14)
        f.tube("bronze", f.curve([b + AHEAD * 0.05, b + V((0.09, 0, -0.035)), b + V((0.07, 0, -0.085)), b + V((0.015, 0, -0.085))], 5), 0.008, 8)
        for x_ in (0.15, 2.05):
            y = side_ * (inner(x_) - 0.115)
            f.tube("iron", [V((x_, y + side_ * 0.045, 1.165)), V((x_, y, 1.180)), V((x_, y - side_ * 0.030, 1.190)), V((x_, y - side_ * 0.034, 1.225))], 0.007, 8)
    hang = V((1.9, -(inner(1.9) - 0.090), 0.88))
    for k in range(5):
        f.torus("rope", hang + V((0.006 * k, 0.010 * k, -0.235 + 0.008 * (k % 3))), (0.05 * (k - 2), 1, 0.05), 0.215 + 0.006 * (k % 2), 0.0125, 48, 8, squash=1.12)
    f.rod("iron", hang + V((0, -0.05, 0.010)), hang + V((0, 0.075, 0.022)), 0.010, 10)
    bucket = V((-3.28, -0.86, STAND))
    f.lathe("iron", bucket, bucket + UP * 0.27, [(0.095, 0), (0.100, 0.02), (0.135, 0.96), (0.142, 1)], 28)
    f.lathe("black", bucket + UP * 0.18, bucket + UP * 0.272, [(0.120, 0), (0.133, 0.99)], 28)
    f.tube("steel", [bucket + V((0.137 * math.cos(a), 0.05 * math.sin(a), 0.262 - 0.02 * math.sin(a))) for a in np.linspace(0, math.pi, 14)], 0.004, 6)
    roll = V((-3.38, 0.10, STAND + 0.10))
    f.lathe("canvas", roll - OUT * 0.36, roll + OUT * 0.36, [(0.070, 0), (0.090, 0.03), (0.096, 0.25), (0.090, 0.5), (0.097, 0.75), (0.090, 0.97), (0.070, 1)], 24)
    for y in (-0.2, 0.2):
        f.torus("rope", roll + OUT * y, (0, 1, 0), 0.0965, 0.007, 28, 7)


VIEWS = {
    "whole": ((10.5, 8.5, 4.2), (0.2, 0, 0.7), 38), "bow": ((10.6, -2.6, 1.9), (3.8, 0, 0.9), 40), "quarter": ((-10.5, 7.5, 4.6), (-0.8, 0, 0.7), 38), "side": ((0, 17, 1.4), (0, 0, 0.6), 46), "top": ((0.01, 0, 17), (0, 0, 0), 46),
    "below": ((-9, 5.5, -2.4), (-3.2, 0, -0.3), 40), "cox": ((-3.12, 0.72, 2.10), (3.0, 0.1, 1.2), 17), "well": ((-0.2, 0.3, 1.9), (4.6, -0.1, 0.4), 18), "back": ((4.2, 0.3, 1.8), (-2.2, 0, 0.7), 20), "wheel": ((-3.35, 0.25, 2.0), (-2.5, 0.75, 1.15), 28),
    "guns": ((-2.6, -1.9, 2.4), (-4.4, 0.0, 1.15), 30), "ramp": ((2.6, 0.5, 1.6), (5.1, -0.1, 0.9), 22), "port": ((5.8, 6.8, 1.5), (2.8, 1.3, 0.8), 40), "deckside": ((-0.2, 2.6, 2.4), (-1.3, 1.3, 1.2), 35), "stern": ((-9.6, -2.2, 2.0), (-4.8, 0, 0.7), 44),
}
PARTS = (hull, side_decks, well, ramp, engine_box, cockpit, afterdeck, fenders, winch, markings, stowage)


def picture_it(chosen):
    assemble("landingcraft", PARTS, COLOURS, {})
    use_gpu(32)
    scene = bpy.context.scene
    scene.view_settings.view_transform = "AgX"
    scene.world = bpy.data.worlds.new("sky")
    scene.world.use_nodes = True
    scene.world.node_tree.nodes["Background"].inputs[0].default_value = (0.55, 0.70, 0.88, 1)
    scene.world.node_tree.nodes["Background"].inputs[1].default_value = 0.8
    sun = bpy.data.objects.new("sun", bpy.data.lights.new("sun", "SUN"))
    sun.data.energy, sun.data.angle, sun.rotation_euler = 4.5, 0.01, (-0.55, 0.5, 0.25)
    scene.collection.objects.link(sun)
    if "below" not in chosen:
        bpy.ops.mesh.primitive_plane_add(size=300)
        bpy.context.object.data.materials.append(material("sea", (0.02, 0.05, 0.06), 0.15))
        hole = bpy.context.object
        cut = hole.modifiers.new("cut", "BOOLEAN")
        bpy.ops.mesh.primitive_cube_add(size=1, location=(0.0, 0, 0), scale=(10.2, 2.7, 1))
        cut.object = bpy.context.object
        cut.object.hide_render = True
    for name in chosen:
        eye, to, lens = VIEWS[name]
        look(f"lc-{name}", eye, to, lens, (1100, 760), 0.9)


if __name__ == "__main__":
    mode = sys.argv[sys.argv.index("--") + 1]
    if mode == "look":
        picture_it(sys.argv[sys.argv.index("--") + 2:] or list(VIEWS))
    else:
        room.walls = {}
        bake("landingcraft", PARTS, mode, {}, [], COLOURS, {})
