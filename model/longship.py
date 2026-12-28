"""Builds the dragon ship, bakes its light and writes /tmp/lv1/longship-raw.glb.
Run: blender -b --factory-startup --python longship.py -- [look|draft|final] [view…]"""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from longship_lines import HALF_LENGTH, KEEL, LAP, PROFILE, STRAKES, THICK, clamp, edge, landing, lerp, section, sheer, spline
from motoryacht_kit import *
from room_bake import assemble, bake, look

SHEET = 32
OAK, PINE, IRON = ((0.115, 0.062, 0.032), 0.62), ((0.27, 0.165, 0.085), 0.72), ((0.045, 0.040, 0.037), 0.55, 0.6)
COLOURS = {
    "strake": OAK, "oarstrake": OAK, "banner": OAK, "oak": OAK, "scaled": ((0.055, 0.035, 0.024), 0.5), "horn": ((0.42, 0.33, 0.21), 0.5), "tooth": ((0.72, 0.64, 0.48), 0.4), "tongue": ((0.30, 0.02, 0.02), 0.4), "gullet": ((0.02, 0.006, 0.005), 0.7), "gold": ((0.62, 0.36, 0.09), 0.3, 1.0), "ember": ((0.9, 0.22, 0.02), 0.6), "pine": PINE, "deck": PINE, "spar": ((0.30, 0.185, 0.095), 0.62), "iron": IRON, "rope": ((0.20, 0.145, 0.085), 0.9),
    "rudder": OAK, "tiller": ((0.20, 0.115, 0.058), 0.5),
}
RUDDER_X, MAST_X, MAST_TOP, DECK = -9.55, 0.45, 11.7, 0.24
PORTS = [-7.55 + 0.98 * i for i in range(16)]
FRAMES = [-8.8 + 0.98 * i for i in range(19)]
OAR_STRAKE = 13
COLLARS = (3.09, 3.17, 3.44, 3.52)
TORCHES = [(x, side) for x in (-9.9, 8.7) for side in (-1, 1)]
STARBOARD = -1
deck_at = lambda x: DECK + 0.62 * (abs(x) / 9.3) ** 3.2


def across(x, z, side=1, inside=0.0):
    ring = section(x)
    i = next((k for k in range(1, len(ring)) if ring[k][2] >= z), len(ring) - 1)
    (_, y0, z0), (_, y1, z1) = ring[i - 1], ring[i]
    return V((x, side * (lerp(y0, y1, clamp((z - z0) / max(z1 - z0, 1e-6))) - inside), z))


def board(mat, a, b, wide, thick, up=(0, 0, 1), shade=0.0, edge_=0.004):
    """a sawn length whose grain runs from a to b"""
    a, b, up = V(a), V(b), V(up)
    t = (b - a).normalized()
    s = up.cross(t).normalized()
    n = t.cross(s)
    long, off = (b - a).length, R.random() * 20 - 10 + shade
    rows, uvs, faces = [], [], []
    ring = [(sy * (wide / 2 - (edge_ if k % 2 == j else 0)), sz * (thick / 2 - (0 if k % 2 == j else edge_))) for k, (sy, sz) in enumerate(((-1, -1), (1, -1), (1, 1), (-1, 1))) for j in ((1, 0) if k % 2 == 0 else (0, 1))]
    verts = [p + s * y + n * z for p in (a, b) for y, z in ring]
    m = len(ring)
    round_ = [0]
    for k in range(m):
        round_.append(round_[-1] + (V(ring[(k + 1) % m]) - V(ring[k])).length)
    v0 = R.random() * 3
    for k in range(m):
        j = (k + 1) % m
        faces.append([k, j, m + j, m + k])
        uvs.append([((off + u) / SHEET + 0.5, (v0 + v) / SHEET + 0.5) for u, v in ((0, round_[k]), (0, round_[k + 1]), (long, round_[k + 1]), (long, round_[k]))])
    for base, turn in ((0, -1), (m, 1)):
        order = list(range(m))[::turn]
        faces.append([base + k for k in order])
        uvs.append([((off + ring[k][0] * 0.2) / SHEET + 0.5, (v0 + ring[k][1]) / SHEET + 0.5) for k in order])
    f.add(mat, verts, faces, uvs)


def skin_of(mat, rows, ref, closed=False, turn=False):
    """sheets a grid whose rows run across the grain"""
    n, m = len(rows), len(rows[0])
    around = m if closed else m - 1
    along = np.concatenate([[0], np.cumsum([(b[0] - a[0]).length for a, b in zip(rows, rows[1:])])])
    middle = rows[n // 2]
    wide = np.concatenate([[0], np.cumsum([(middle[(k + 1) % m] - middle[k]).length for k in range(around)])])
    u0, v0 = R.random() * 16 - 8, R.random() * 6
    towards, quads, uvs = 0, [], []
    for i in range(n - 1):
        for k in range(around):
            q = [rows[i][k], rows[i][(k + 1) % m], rows[i + 1][(k + 1) % m], rows[i + 1][k]]
            c = sum(q, V((0, 0, 0))) / 4
            towards += (q[2] - q[0]).cross(q[3] - q[1]).dot(c - V(ref(c) if callable(ref) else ref))
            quads.append([i * m + k, i * m + (k + 1) % m, (i + 1) * m + (k + 1) % m, (i + 1) * m + k])
            uvs.append([((u0 + along[a]) / SHEET + 0.5, (v0 + wide[b]) / SHEET + 0.5) for a, b in ((i, k), (i, k + 1), (i + 1, k + 1), (i + 1, k))])
    if (towards < 0) != turn:
        quads, uvs = [q[::-1] for q in quads], [q[::-1] for q in uvs]
    f.add(mat, [p for row in rows for p in row], quads, uvs)


def strake(k, side):
    """one lap-sewn plank; its uv is metres along the ship and metres up from its lower edge"""
    steps = [-1 + 2 * i / 88 for i in range(89)]
    steps = [math.copysign(1 - (1 - abs(t)) ** 1.12, t) for t in steps]
    thick = 0.044 if k == 9 else 0.032 if k == OAR_STRAKE else 0.018 if k > OAR_STRAKE else THICK
    rows, spots = [], []
    for t in steps:
        low, high = V(edge(k, t)), V(edge(k + 1, t))
        ahead = (V(edge(k, min(t + 0.01, 1))) - V(edge(k, max(t - 0.01, -1)))).normalized()
        up = (high - low).normalized()
        out = ahead.cross(up).normalized()
        out = out if out.y * 1.0 - out.z * 0.3 > 0 else -out
        wide = (high - low).length
        lip = 0.0 if k == 0 else LAP
        a, b, c, d = low - up * lip + out * thick, high + out * 0.001, high + out * (0.001 - thick), low - up * lip
        belly = (a + b) / 2 + out * 0.004
        rows.append([a, belly, b, c, (c + d) / 2 + out * 0.004, d])
        spots.append((low.x, wide + lip, thick))
    m, faces, uvs = 6, [], []
    at = lambda i, j: {0: 0, 1: 0.5, 2: 1, 3: 1, 4: 0.5, 5: 0}[j] * spots[i][1]
    for i in range(len(rows) - 1):
        for j in range(m):
            n = (j + 1) % m
            quad = [i * m + j, i * m + n, (i + 1) * m + n, (i + 1) * m + j]
            uv = [((spots[p][0] + (0 if side > 0 else 0.05)) / SHEET + 0.5, (at(p, q) + 0.5 * k + (8.5 if j in (2, 3, 4, 5) else 0)) / SHEET) for p, q in ((i, j), (i, n), (i + 1, n), (i + 1, j))]
            faces.append(quad if side > 0 else quad[::-1])
            uvs.append(uv if side > 0 else uv[::-1])
    f.add("oarstrake" if k == OAR_STRAKE else "banner" if k == STRAKES - 1 else "strake", [V((p.x, p.y * side, p.z)) for row in rows for p in row], faces, uvs)


def port_at(x, side):
    return across(x, edge(OAR_STRAKE, x / landing(OAR_STRAKE)[0])[2] + 0.115, side, 0.045)


def planking():
    for side in (-1, 1):
        for k in range(STRAKES):
            strake(k, side)
        for x in PORTS:
            spot = port_at(x, side)
            n = (across(x, spot.z + 0.05, side) - across(x, spot.z - 0.05, side)).cross(across(x + 0.1, spot.z, side) - across(x - 0.1, spot.z, side)).normalized()
            n = n if n.y * side > 0 else -n
            f.lathe("oak", spot - n * 0.016, spot, [(0.076, 0), (0.082, 0.3), (0.082, 1)], 20)
            f.lathe("iron", spot - n * 0.024 + V((0.055, 0, 0.055)), spot + V((0.055, 0, 0.055)), [(0.012, 0), (0.014, 0.4), (0.014, 1)], 8)


def stem_path(sign, top):
    keel = [(x, z) for x, z in PROFILE if x > 0.01]
    return [V((sign * x, 0, z)) for x, z in keel[::6]] + [V((sign * x, 0, z)) for x, z in top]


def keel_and_stems():
    row = lambda p, n, deep, foot, waist, head: [p + n * h + V((0, y, 0)) for y, h in ((-foot, 0.012), (-foot * 0.7, 0), (foot * 0.7, 0), (foot, 0.012), (waist, deep * 0.72), (head, deep), (-head, deep), (-waist, deep * 0.72))]
    centre = lambda c: V((c.x * 0.93, 0, c.z + 0.18 if abs(c.x) < 8 else c.z))
    for sign in (-1, 1):
        path = [V((0, 0, KEEL))] + stem_path(sign, spline([(11.9, 3.62), (11.895, 3.8), (11.885, 4.0)], 4))
        rows = []
        for i, p in enumerate(path):
            t = (path[min(i + 1, len(path) - 1)] - path[max(i - 1, 0)]).normalized()
            n = V((0, 1, 0)).cross(t) * -sign
            n = n if (n.z > 0 or n.x * sign < 0) else -n
            up = clamp((p.z - 0.4) / 3.6)
            rows.append(row(p, n, lerp(0.37, 0.30, up), 0.052, lerp(0.062, 0.070, up), lerp(0.10, 0.075, up)))
        skin_of("oak", rows, centre, closed=True)


def loft(mat, spine, sizes, ref=None, sides=14, square=2.6):
    """an animal's trunk: sizes are half breadth, half depth"""
    rows = []
    for i, p in enumerate(spine):
        t = (spine[min(i + 1, len(spine) - 1)] - spine[max(i - 1, 0)]).normalized()
        n = t.cross(V((0, 1, 0))).normalized()
        w, h = sizes[i]
        ring = []
        for k in range(sides):
            a = math.tau * k / sides
            c, s = math.cos(a), math.sin(a)
            ring.append(p + V((0, 1, 0)) * (math.copysign(abs(c) ** (2 / square), c) * w) + n * (math.copysign(abs(s) ** (2 / square), s) * h))
        rows.append(ring)
    near = lambda c: min(spine, key=lambda q: (q - c).length)
    skin_of(mat, rows, near, closed=True)
    for ring, end in ((rows[0], spine[0]), (rows[-1], spine[-1])):
        inner = [end.lerp(p, 0.02) for p in ring]
        skin_of(mat, [ring, inner], near if end is spine[0] else (lambda c: spine[-2]), closed=True)


def taper(mat, path, radii, sides=12, squash=1.0):
    """a horn, claw or spine: a tube whose girth changes along a path free to leave the centreline"""
    path = [V(p) for p in path]
    side, rows = V((0, 1, 0)), []
    for i, p in enumerate(path):
        t = (path[min(i + 1, len(path) - 1)] - path[max(i - 1, 0)]).normalized()
        side = (side - t * side.dot(t)).normalized()
        over = t.cross(side)
        rows.append([p + (side * math.cos(a) * squash + over * math.sin(a)) * max(radii[i], 0.0015) for a in np.linspace(0, math.tau, sides, endpoint=False)])
    skin_of(mat, rows, lambda c: min(path, key=lambda q: (q - c).length), closed=True)


def along(points, steps=8):
    """a smooth path through (x, y, z, girth) points"""
    rows = spline(points, steps)
    return [V(p[:3]) for p in rows], [p[3] for p in rows]


def fin(mat, root, tip, wide, thick, sweep):
    """a flat spine rising from root to tip, `wide` along `sweep`"""
    root, tip, sweep = V(root), V(tip), V(sweep).normalized()
    side, rows = sweep.cross(tip - root).normalized(), []
    for t in np.linspace(0, 1, 7):
        c, w = root.lerp(tip, t) - sweep * wide * 0.55 * t * t, wide * (1 - t) ** 0.8 + 0.004
        rows.append([c + sweep * w * math.cos(a) + side * thick * (1 - 0.85 * t) * math.sin(a) for a in np.linspace(0, math.tau, 10, endpoint=False)])
    skin_of(mat, rows, lambda c: root.lerp(tip, 0.4), closed=True)


def crest(spine, sizes, first, last, every, high, back):
    """a row of spines down the outside of a neck or tail"""
    run, due = 0.0, 0.0
    for i in range(1, len(spine) - 1):
        run += (spine[i] - spine[i - 1]).length
        if i < first or i > last or run < due:
            continue
        t = (spine[i + 1] - spine[i - 1]).normalized()
        n = t.cross(V((0, 1, 0))).normalized() * back
        k = math.sin(math.pi * clamp((i - first) / (last - first), 0.12, 0.88))
        base = spine[i] + n * sizes[i][1] * 0.86
        fin("horn", base, base + n * high * k - t * high * 0.35 * k, every * 0.50, 0.022, t)
        due = run + every


side_view = lambda pts, steps=10: [V((x, 0, z)) for x, z in spline(pts, steps)]
girths = lambda pts, steps=10: [(max(a, 0.006), max(b, 0.006)) for a, b in spline(pts, steps)]


def beast():
    """the prow: a roaring dragon"""
    neck = side_view([(11.76, 3.05), (11.84, 3.55), (11.80, 4.10), (11.62, 4.65), (11.52, 5.20), (11.66, 5.72), (12.02, 6.08), (12.42, 6.17)])
    thick = girths([(0.085, 0.17), (0.125, 0.24), (0.165, 0.27), (0.180, 0.265), (0.185, 0.26), (0.200, 0.27), (0.230, 0.27), (0.215, 0.22)])
    loft("scaled", neck, thick, sides=26, square=2.2)
    crest(neck, thick, 12, 66, 0.215, 0.30, 1)
    skull = side_view([(12.10, 6.06), (12.36, 6.13), (12.66, 6.10), (12.96, 6.01), (13.26, 5.96), (13.50, 5.97), (13.68, 5.93), (13.76, 5.85)])
    loft("scaled", skull, girths([(0.18, 0.18), (0.270, 0.225), (0.262, 0.185), (0.200, 0.135), (0.165, 0.112), (0.172, 0.118), (0.140, 0.095), (0.055, 0.040)]), sides=26, square=2.5)
    jaw = side_view([(12.22, 5.92), (12.44, 5.74), (12.70, 5.56), (12.98, 5.42), (13.24, 5.345), (13.37, 5.355), (13.43, 5.37)])
    loft("scaled", jaw, girths([(0.19, 0.15), (0.215, 0.115), (0.185, 0.080), (0.145, 0.062), (0.120, 0.058), (0.075, 0.044), (0.012, 0.010)]), sides=22, square=2.5)
    gape = side_view([(12.34, 5.93), (12.60, 5.79), (12.86, 5.66), (13.08, 5.61), (13.26, 5.66), (13.40, 5.74)])
    loft("tongue", gape, girths([(0.10, 0.045), (0.105, 0.034), (0.090, 0.028), (0.070, 0.022), (0.045, 0.016), (0.022, 0.010)]), sides=14, square=2.2)
    loft("gullet", side_view([(12.18, 5.98), (12.40, 5.92), (12.66, 5.83)]), girths([(0.17, 0.16), (0.19, 0.15), (0.13, 0.05)]), sides=16)
    for s in (-1, 1):
        horn, girth = along([(12.24, 0.16 * s, 6.24, 0.098), (11.98, 0.27 * s, 6.44, 0.092), (11.62, 0.37 * s, 6.56, 0.074), (11.24, 0.40 * s, 6.72, 0.050), (10.98, 0.36 * s, 7.00, 0.024), (10.92, 0.32 * s, 7.20, 0.003)], 9)
        taper("horn", horn, girth, sides=16)
        for i in range(3, 24, 2):
            f.torus("horn", horn[i], horn[i + 1] - horn[i - 1], girth[i] - 0.002, 0.0085, 20, 6)
        taper("horn", *along([(12.36, 0.15 * s, 5.99, 0.055), (12.06, 0.37 * s, 5.96, 0.046), (11.84, 0.45 * s, 6.03, 0.026), (11.72, 0.47 * s, 6.14, 0.003)]))
        taper("horn", *along([(12.44, 0.10 * s, 5.80, 0.046), (12.16, 0.29 * s, 5.62, 0.036), (12.00, 0.35 * s, 5.55, 0.018), (11.90, 0.37 * s, 5.55, 0.003)]))
        taper("scaled", *along([(12.24, 0.20 * s, 6.25, 0.03), (12.44, 0.245 * s, 6.305, 0.066), (12.64, 0.250 * s, 6.265, 0.066), (12.84, 0.200 * s, 6.165, 0.045), (12.98, 0.150 * s, 6.105, 0.016)]), sides=14)
        eye = V((12.62, 0.232 * s, 6.165))
        f.lathe("ember", eye - V((0.02, 0.05 * s, 0)), eye + V((0.030, 0.055 * s, 0.012)), [(0.058, 0), (0.066, 0.35), (0.058, 0.65), (0.036, 0.88), (0.004, 1)], 22)
        taper("scaled", *along([(12.46, 0.262 * s, 6.12, 0.016), (12.60, 0.272 * s, 6.095, 0.026), (12.74, 0.250 * s, 6.095, 0.018), (12.80, 0.235 * s, 6.11, 0.006)]))
        taper("scaled", *along([(13.44, 0.070 * s, 6.05, 0.02), (13.54, 0.100 * s, 6.075, 0.052), (13.64, 0.105 * s, 6.045, 0.046), (13.70, 0.09 * s, 5.99, 0.018)]))
        f.lathe("gullet", (13.655, 0.112 * s, 6.045), (13.685, 0.126 * s, 6.05), [(0.024, 0), (0.026, 0.6), (0.018, 1)], 12)
        for x, long, r in ((12.74, 0.10, 0.022), (12.85, 0.13, 0.024), (12.96, 0.11, 0.021), (13.07, 0.12, 0.022), (13.18, 0.10, 0.020), (13.29, 0.11, 0.021), (13.41, 0.25, 0.034), (13.54, 0.17, 0.027), (13.64, 0.11, 0.020)):
            at = min(range(len(skull)), key=lambda i: abs(skull[i].x - x))
            half, deep = girths([(0.18, 0.18), (0.270, 0.225), (0.262, 0.185), (0.200, 0.135), (0.165, 0.112), (0.172, 0.118), (0.140, 0.095), (0.055, 0.040)])[at]
            top = V((x, s * half * 0.80, skull[at].z - deep * 0.72))
            taper("tooth", *along([(*top, r), (top.x + 0.012, top.y + 0.010 * s, top.z - long * 0.55, r * 0.72), (top.x - 0.022, top.y, top.z - long, 0.002)], 5), sides=9)
        for x, long, r in ((12.72, 0.08, 0.019), (12.82, 0.10, 0.020), (12.92, 0.09, 0.019), (13.02, 0.10, 0.019), (13.12, 0.12, 0.022), (13.22, 0.21, 0.030), (13.31, 0.11, 0.019)):
            at = min(range(len(jaw)), key=lambda i: abs(jaw[i].x - x))
            half, deep = girths([(0.19, 0.15), (0.215, 0.115), (0.185, 0.080), (0.145, 0.062), (0.120, 0.058), (0.075, 0.044), (0.012, 0.010)])[at]
            low = V((x, s * half * 0.76, jaw[at].z + deep * 0.66))
            taper("tooth", *along([(*low, r), (low.x + 0.012, low.y + 0.010 * s, low.z + long * 0.55, r * 0.72), (low.x - 0.015, low.y, low.z + long, 0.002)], 5), sides=9)
    for z in COLLARS:
        at = min(range(len(neck)), key=lambda i: abs(neck[i].z - z))
        w, h = thick[at]
        f.tube("gold", [neck[at] + V((math.sin(a) * (h + 0.012), math.cos(a) * (w + 0.012), 0)) for a in np.linspace(0, math.tau, 40, endpoint=False)], 0.030, 8, closed=True)


def tail():
    """the stern post: the same dragon's tail, barbed"""
    spine = side_view([(-11.76, 3.05), (-11.84, 3.55), (-11.72, 4.10), (-11.42, 4.62), (-11.16, 5.16), (-11.22, 5.72), (-11.62, 6.08), (-12.12, 6.06), (-12.42, 5.74), (-12.40, 5.38)])
    sizes = girths([(0.085, 0.17), (0.120, 0.23), (0.150, 0.24), (0.150, 0.215), (0.135, 0.185), (0.118, 0.155), (0.098, 0.125), (0.078, 0.098), (0.056, 0.068), (0.036, 0.040)])
    loft("scaled", spine, sizes, sides=24, square=2.2)
    crest(spine, sizes, 12, 84, 0.20, 0.24, -1)
    end = spine[-1]
    outline = [(0, 0.10), (0.05, 0.02), (0.24, 0.14), (0.17, -0.10), (0.09, -0.32), (0, -0.62)]
    rim = [V((x, 0, z)) for x, z in outline] + [V((-x, 0, z)) for x, z in outline[-2:0:-1]]
    for s in (-1, 1):
        middle = V((0, 0.045 * s, -0.16))
        skin_of("horn", [[end + p for p in rim], [end + (p * 0.45 + middle * 0.75 + V((0, 0, -0.04))) for p in rim], [end + middle + p * 0.02 for p in rim]], end + V((0, -0.3 * s, -0.16)), closed=True)
    for z in COLLARS:
        at = min(range(len(spine)), key=lambda i: abs(spine[i].z - z))
        w, h = sizes[at]
        f.tube("gold", [spine[at] + V((math.sin(a) * (h + 0.012), math.cos(a) * (w + 0.012), 0)) for a in np.linspace(0, math.tau, 40, endpoint=False)], 0.030, 8, closed=True)


def torch_at(x, side):
    """where a fire burns, over the gunwale"""
    foot = across(x, sheer(x), side, 0.02)
    return foot, V((x, foot.y + side * 0.16, foot.z + 1.05))


def torches():
    for x, side in TORCHES:
        foot, fire = torch_at(x, side)
        f.tube("iron", f.curve([foot - V((0, 0, 0.42)), foot + V((0, side * 0.035, 0.10)), fire - V((0, side * 0.02, 0.55)), fire - V((0, 0, 0.16))], 7), 0.021, 10)
        for z in (-0.34, -0.12):
            f.torus("iron", foot + V((0, 0, z)), (0, 0, 1), 0.034, 0.011, 16, 6)
        f.lathe("iron", fire - V((0, 0, 0.20)), fire - V((0, 0, 0.10)), [(0.02, 0), (0.075, 0.25), (0.110, 0.75), (0.112, 1)], 18)
        for r, z in ((0.130, 0.0), (0.150, 0.11)):
            f.torus("iron", fire + V((0, 0, z)), (0, 0, 1), r, 0.011, 28, 7)
        for k in range(8):
            a = math.tau * k / 8
            c = V((math.cos(a), math.sin(a), 0))
            taper("iron", *along([(*(fire + c * 0.105 - V((0, 0, 0.12))), 0.011), (*(fire + c * 0.135), 0.011), (*(fire + c * 0.155 + V((0, 0, 0.14))), 0.010), (*(fire + c * 0.205 + V((0, 0, 0.24))), 0.002)], 4), sides=7)
        for k in range(7):
            a = 2.4 * k
            c = V((math.cos(a), math.sin(a), 0)) * 0.055
            f.rod("ember", fire + c - V((0, 0, 0.10)), fire - c * 0.7 + V((0.02 * math.sin(k), 0, 0.09)), 0.024, 7)


def frame_ring(x, side, inside, low, high, n=22):
    ring = section(x)
    pts = [V((x, side * y, z)) for _, y, z in ring]
    long = np.concatenate([[0], np.cumsum([(b - a).length for a, b in zip(pts, pts[1:])])])
    out = []
    for i in range(n + 1):
        s = lerp(long[low], long[high], i / n)
        j = min(int(np.searchsorted(long, s, "right")) - 1, len(pts) - 2)
        p, t = pts[j].lerp(pts[j + 1], (s - long[j]) / max(long[j + 1] - long[j], 1e-9)), (pts[j + 1] - pts[j]).normalized()
        m = V((0, -side * t.z, side * t.y))
        m = m if m.y * side < 0 or (abs(m.y) < 0.3 and m.z > 0) else -m
        out.append((p + m * inside, m))
    return out


def rib(x, side, low, high, wide, deep, taper=0.55, inside=0.030):
    rows = []
    line = frame_ring(x, side, inside, low, high)
    for i, (p, m) in enumerate(line):
        d = deep * lerp(1, taper, i / (len(line) - 1))
        w = wide / 2
        rows.append([p + V((sx * w, 0, 0)) + m * h for sx, h in ((-1, 0), (-1, d * 0.8), (-0.72, d), (0.72, d), (1, d * 0.8), (1, 0))])
    skin_of("oak", rows, lambda c: min((p + m * deep * 0.4 for p, m in line), key=lambda q: (q - c).length), closed=True)


def framing():
    for i, x in enumerate(FRAMES):
        inner = 10 if abs(x) < 7 else 9
        for side in (-1, 1):
            rib(x, side, 0, inner, 0.115, 0.125)
            if i % 2 == 0:
                rib(x + 0.13, side, inner - 1, STRAKES, 0.075, 0.070, 0.7, 0.012)
        z = deck_at(x) - 0.075
        half = across(x, z, 1, 0.05).y
        if half < 0.35:
            continue
        board("oak", (x, -half, z), (x, half, z), 0.20, 0.13, edge_=0.018)
        for side in (-1, 1):
            foot, tip = across(x, z + 0.06, side, 0.05), across(x, edge(OAR_STRAKE + 1, x / landing(OAR_STRAKE + 1)[0])[2], side, 0.03)
            rows = []
            for t in np.linspace(0, 1, 12):
                p = across(x, lerp(foot.z, tip.z, t), side, 0.030)
                inward = lerp(0.32, 0.055, t ** 0.42)
                rows.append([p + V((sx * 0.052, -side * d, 0)) for sx, d in ((-1, 0), (-1, inward - 0.02), (-0.7, inward), (0.7, inward), (1, inward - 0.02), (1, 0))])
            skin_of("oak", rows, lambda c: across(x, c.z, side, 0.1), closed=True)
            for h in (0.25, 0.6):
                q = across(x, lerp(foot.z, tip.z, h), side, 0.030 + lerp(0.32, 0.055, h ** 0.42))
                f.lathe("iron", q, q - V((0, side * 0.007, 0)), [(0.013, 0), (0.011, 0.6), (0.004, 1)], 8)


def fitted(x0, x1, z, thick=0.026):
    """a board laid across the ship with its ends cut to the planking"""
    (_, ya, _), (_, yb, _) = across(x0, z, 1, 0.045), across(x1, z, 1, 0.045)
    outline = [(x0, -ya), (x1, -yb), (x1, yb), (x0, ya)]
    verts = [V((x, y, z + h)) for h in (-thick / 2, thick / 2) for x, y in outline]
    faces = [(3, 2, 1, 0), (4, 5, 6, 7), *((k, (k + 1) % 4, 4 + (k + 1) % 4, 4 + k) for k in range(4))]
    off = R.random() * 12 - 6
    f.add("deck", verts, faces, [[((off + verts[i].y) / SHEET + 0.5, (off + verts[i].x + verts[i].z) / SHEET + 0.5) for i in face] for face in faces])


def decking():
    for a, b in zip(FRAMES, FRAMES[1:]):
        za, zb = deck_at(a), deck_at(b)
        half = min(across(a, za, 1, 0.07).y, across(b, zb, 1, 0.07).y)
        if half < 0.2:
            continue
        n = max(round(2 * half / 0.235), 2)
        for k in range(n):
            y = -half + (k + 0.5) * 2 * half / n
            lift = R.uniform(-0.002, 0.003)
            board("deck", (a + 0.008, y, za - 0.012 + lift), (b - 0.008, y, zb - 0.012 + lift), 2 * half / n - 0.007, 0.024, shade=k * 0.1)
    for sign in (-1, 1):
        z = deck_at(FRAMES[-1]) + 0.24
        for step in range(8):
            x = sign * (9.02 + 0.215 * step)
            fitted(x - 0.104, x + 0.104, z)
        half = across(sign * 8.95, z - 0.13, 1, 0.06).y
        board("deck", (sign * 8.925, -half, z - 0.115), (sign * 8.925, half, z - 0.115), 0.20, 0.022, (sign, 0, 0))


def gunwale():
    for side in (-1, 1):
        for mat, inward, down, wide, tall in (("oak", 0.045, 0.02, 0.095, 0.105), ("spar", 0.13, 0.13, 0.030, 0.075)):
            rows = []
            top = 1.0 if mat == "oak" else 0.74
            for t in np.linspace(-top, top, 90):
                p = V(edge(STRAKES, t))
                p = V((p.x, side * max(p.y - inward * min((1 - abs(t)) * 14, 1), 0.0), p.z - down))
                rows.append([p + V((0, sy * wide / 2, sz * tall / 2)) for sy, sz in ((-1, -0.8), (-0.8, -1), (0.8, -1), (1, -0.8), (1, 0.8), (0.8, 1), (-0.8, 1), (-1, 0.8))])
            skin_of(mat, rows, lambda c: min((row[0].lerp(row[4], 0.5) for row in rows), key=lambda q: (q - c).length), closed=True)
        for x in (-8.9, -6.1, 6.1, 8.9):
            p = across(x, edge(STRAKES, x / landing(STRAKES)[0])[2], side, 0.06) + V((0, 0, 0.045))
            f.rod("oak", p - V((0, 0, 0.02)), p + V((0, 0, 0.055)), 0.026, 10)
            f.tube("oak", f.curve([p + V((-0.17, 0, 0.085)), p + V((-0.07, 0, 0.060)), p + V((0.07, 0, 0.060)), p + V((0.17, 0, 0.085))], 5), 0.021, 8)


def mast_step():
    outline = [(MAST_X - 2.6, 0.03), (MAST_X - 2.35, 0.13), (MAST_X - 1.1, 0.36), (MAST_X - 0.2, 0.49), (MAST_X + 0.6, 0.47), (MAST_X + 1.6, 0.30), (MAST_X + 2.2, 0.10), (MAST_X + 2.4, 0.03)]
    rim = [V(p) for p in outline] + [V((x, -y)) for x, y in outline[::-1]]
    rows = []
    for up, shrink in ((-0.10, 1.0), (0.12, 1.0), (0.19, 0.94), (0.235, 0.80), (0.255, 0.55), (0.262, 0.2)):
        rows.append([V((MAST_X + (p.x - MAST_X) * lerp(1, shrink, 0.5), p.y * shrink, DECK + up * (1 - 0.45 * (abs(p.x - MAST_X) / 2.6) ** 2 if up > 0 else 1))) for p in rim])
    skin_of("oak", rows, (MAST_X, 0, DECK - 0.3), closed=True)
    skin_of("oak", [[V((p.x, p.y * k, DECK + 0.255 * (1 - 0.45 * (abs(p.x - MAST_X) / 2.6) ** 2))) for p in rim] for k in (0.22, 0.01)], (MAST_X, 0, DECK - 3), closed=True)
    board("oak", (MAST_X - 0.95, 0, DECK + 0.275), (MAST_X - 0.18, 0, DECK + 0.285), 0.30, 0.06, edge_=0.012)


def mast():
    foot, head = V((MAST_X, 0, KEEL + 0.42)), V((MAST_X - 0.10, 0, MAST_TOP))
    n, rows = 26, []
    for i in range(n + 1):
        t = i / n
        r = 0.155 * (1 - 0.42 * t ** 1.6) if t < 0.985 else 0.066
        p = foot.lerp(head, t)
        rows.append([p + V((math.cos(a), math.sin(a), 0)) * r for a in np.linspace(0, math.tau, 24, endpoint=False)])
    skin_of("spar", rows, lambda c: V((MAST_X, 0, c.z)), closed=True)
    f.lathe("spar", head - V((0, 0, 0.02)), head + V((0, 0, 0.09)), [(0.088, 0), (0.094, 0.4), (0.07, 0.85), (0.02, 1)], 20)
    for z in (MAST_TOP - 0.42, MAST_TOP - 0.36, MAST_TOP - 0.30):
        f.torus("rope", (MAST_X - 0.10, 0, z), (0, 0, 1), 0.098, 0.013, 26, 8)


def shroud(a, b, r=0.0125):
    a, b = V(a), V(b)
    f.tube("rope", [a.lerp(b, k / 10) - V((0, 0, 0.05 * math.sin(math.pi * k / 10) * (a - b).xy.length / 8)) for k in range(11)], r, 7)


def rigging():
    top = V((MAST_X - 0.10, 0, MAST_TOP - 0.36))
    for side in (-1, 1):
        for x in (-2.45, -1.65, -0.85):
            foot = across(x, edge(STRAKES, x / landing(STRAKES)[0])[2] - 0.17, side, 0.10)
            knot = foot + (top - foot).normalized() * 0.55
            shroud(top, knot)
            f.lathe("oak", knot - (top - foot).normalized() * 0.09, knot + (top - foot).normalized() * 0.09, [(0.012, 0), (0.034, 0.2), (0.036, 0.6), (0.014, 1)], 10)
            for off in (-0.018, 0.018):
                shroud(knot + V((off, 0, 0)), foot + V((off, 0, 0)), 0.009)
    shroud(top + V((0.05, 0, 0.03)), (11.30, 0, 2.82), 0.016)
    shroud(top + V((-0.05, 0, 0.03)), (-8.6, 0, deck_at(-8.6) + 0.06), 0.014)
    f.torus("rope", (11.52, 0, 2.86), (0.9, 0, 0.35), 0.19, 0.016, 26, 8, 0.6)


def steering():
    x, side = RUDDER_X, STARBOARD
    wart = across(x, 0.62, side, -0.03)
    out = V((0, side, -0.18)).normalized()
    f.lathe("oak", wart - out * 0.06, wart + out * 0.20, [(0.23, 0), (0.215, 0.3), (0.16, 0.75), (0.125, 1)], 24)
    hub = wart + out * 0.27
    rows = []
    for d, fore, aft, thick in ((1.02, 0.055, 0.055, 0.050), (0.70, 0.075, 0.080, 0.060), (0.30, 0.10, 0.13, 0.062), (0.0, 0.11, 0.17, 0.060), (-0.45, 0.11, 0.24, 0.050), (-1.0, 0.115, 0.29, 0.040), (-1.6, 0.12, 0.31, 0.034), (-2.08, 0.12, 0.31, 0.026), (-2.22, 0.05, 0.36, 0.014)):
        c = V((hub.x - 0.05 * d, hub.y, hub.z + d))
        ring = []
        for a in np.linspace(0, math.tau, 18, endpoint=False):
            px = math.cos(a)
            ring.append(c + V(((fore if px > 0 else aft) * px, math.sin(a) * thick * (0.55 + 0.45 * abs(math.sin(a))), 0)))
        rows.append(ring)
    skin_of("rudder", rows, lambda c: V((hub.x - 0.04, hub.y, c.z)), closed=True)
    skin_of("rudder", [rows[0], [rows[0][0].lerp(rows[0][9], 0.5) + (p - rows[0][0].lerp(rows[0][9], 0.5)) * 0.02 for p in rows[0]]], hub, closed=True)
    head = V((hub.x - 0.05 * 0.92, hub.y, hub.z + 0.92))
    grip = V((head.x + 0.10, head.y - side * 1.18, head.z + 0.12))
    f.lathe("tiller", head + (head - grip).normalized() * 0.10, grip, [(0.022, 0), (0.030, 0.10), (0.028, 0.55), (0.026, 0.86), (0.036, 0.94), (0.030, 0.98), (0.01, 1)], 14)
    for d in (-0.018, 0.018):
        f.tube("rope", f.curve([hub + V((d, side * 0.075, 0.02)), hub + V((d, side * 0.02, 0.07)), wart + V((d, -side * 0.02, 0.06)), wart + V((d, -side * 0.18, 0.03))], 5), 0.016, 8)
    strap = across(x, edge(STRAKES, x / landing(STRAKES)[0])[2] + 0.02, side, 0.04)
    f.tube("rope", [V((hub.x - 0.05 * 0.55 + 0.10 * math.cos(a), lerp(strap.y, hub.y, 0.5) + (abs(strap.y - hub.y) / 2 + 0.085) * math.sin(a), strap.z + 0.075)) for a in np.linspace(0, math.tau, 28, endpoint=False)], 0.015, 8, closed=True)
    MOVING["rudder"] = (hub, V((-1, 0, 0)))
    MOVING["tiller"] = (hub, V((-1, 0, 0)))


def anchor():
    x, y, z = 8.55, 0.42, deck_at(8.55) + 0.045
    a, b = V((x - 0.75, y, z)), V((x + 0.35, y - 0.10, z))
    f.rod("iron", a, b, 0.021, 10)
    f.tube("iron", f.curve([b + V((-0.22, 0.34, 0.03)), b + V((-0.04, 0.20, 0)), b, b + V((-0.04, -0.20, 0)), b + V((-0.22, -0.34, 0.03))], 6), 0.022, 8)
    f.torus("iron", a - V((0.06, 0, 0)), (0, 0, 1), 0.065, 0.013, 24, 8)
    f.box("oak", a + V((0.10, 0, 0.0)), (0.10, 0.95, 0.075), 0.02)
    for k in range(9):
        f.torus("rope", (x - 1.35, y - 0.95, z - 0.03 + 0.026 * (k // 3)), (0, 0, 1), 0.34 - 0.034 * (k % 3), 0.0165, 40, 8)


MOVING = {}
PARTS = [planking, keel_and_stems, beast, tail, torches, framing, decking, gunwale, mast_step, mast, rigging, steering, anchor]
VIEWS = {
    "side": ((3, -26, 5.5), (0, 0, 2.6), 34), "bow": ((21, -9, 4.2), (6, 0, 1.6), 38), "head": ((16.0, -4.0, 6.0), (12.4, 0, 5.7), 48), "tail": ((-15.0, -5.0, 5.0), (-11.6, 0, 4.8), 40), "deck": ((-7.6, 0.5, 2.6), (3, 0, 0.6), 22),
    "prow": ((6.5, 0.9, 2.6), (11.4, -0.2, 1.2), 26), "helm": ((-6.6, 1.0, 2.6), (-10.5, -0.8, 0.9), 24),
    "midship": ((3.4, -1.5, 2.1), (-1.5, 0.9, 0.2), 24), "stern": ((-18, -7.5, 3.6), (-8, 0, 1.2), 40), "plank": ((5.2, -5.0, 1.0), (4.2, -2.2, 0.4), 40),
}


def picture_it(names):
    whole = assemble("longship", PARTS, COLOURS, {k: SHEET / 128 for k in COLOURS})
    world = bpy.data.worlds.new("sky")
    bpy.context.scene.world = world
    world.use_nodes = True
    world.node_tree.nodes["Background"].inputs[0].default_value = (0.62, 0.74, 0.86, 1)
    world.node_tree.nodes["Background"].inputs[1].default_value = 1.1
    sun = bpy.data.objects.new("sun", bpy.data.lights.new("sun", "SUN"))
    sun.data.energy, sun.data.angle, sun.rotation_euler = 5, 0.01, (0.85, 0.25, 0.5)
    bpy.context.scene.collection.objects.link(sun)
    use_gpu(40)
    bpy.context.scene.view_settings.view_transform = "AgX"
    for name in names:
        eye, to, lens = VIEWS[name]
        look(f"ls-{name}", eye, to, lens, (1200, 760), 0.6)


if __name__ == "__main__":
    mode = sys.argv[sys.argv.index("--") + 1]
    if mode == "look":
        picture_it(sys.argv[sys.argv.index("--") + 2:] or list(VIEWS))
    else:
        room.walls = {}
        bake("longship", PARTS, mode, MOVING, [], COLOURS, {k: SHEET / 128 for k in COLOURS})
