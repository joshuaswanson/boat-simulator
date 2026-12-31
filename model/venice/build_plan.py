"""Lays out a piece of Venice that repeats every TILE metres both ways, and bakes how much daylight reaches every place in it.
x is east, z south; heights are over the usual water."""
import json
import math
import random
from pathlib import Path

import numpy as np
from PIL import Image
from scipy import ndimage
from shapely import contains_xy
from shapely.affinity import translate
from shapely.geometry import LineString, Point, Polygon, box
from shapely.ops import unary_union
from shapely.strtree import STRtree

TILE, WIDE, QUAY, QUAY_HIGH = 384, 42, 3.6, 1.0
OUT = Path(__file__).parents[1] / 'viewer/venice'
SUN = np.array([0.62, 0.70, 0.36]) / np.linalg.norm([0.62, 0.70, 0.36])
random.seed(7)

grand = lambda x: 24 * math.sin(math.tau * x / TILE) + 9 * math.sin(2 * math.tau * x / TILE + 1)
on_grand = lambda x: (x, grand(x))
RII = {
    'A': (7.8, [(0, -112), (46, -120), (98, -106), (150, -118), (196, -126), (250, -110), (300, -116), (344, -104), (384, -112)]),
    'B': (7.4, [(0, 118), (52, 128), (104, 116), (160, 126), (214, 120), (262, 132), (318, 118), (384, 118)]),
    'N1': (7.4, [on_grand(56), (64, -52), (56, -117)]),
    'N2': (6.4, [(98, -106), (92, -150), (102, -192)]),
    'N2b': (6.4, [(102, 192), (96, 160), (104, 116)]),
    'N3': (7.6, [on_grand(154), (146, -58), (150, -118)]),
    'N4': (6.2, [on_grand(262), (256, -62), (250, -110)]),
    'N5': (6.6, [(300, -116), (306, -150), (296, -192)]),
    'N5b': (6.6, [(296, 192), (304, 158), (318, 118)]),
    'N6': (6.0, [on_grand(338), (346, -60), (344, -104)]),
    'S1': (6.2, [on_grand(30), (26, 80), (34, 124)]),
    'S2': (6.0, [on_grand(122), (130, 84), (118, 118)]),
    'S3': (7.6, [on_grand(206), (200, 78), (214, 120)]),
    'S4': (7.4, [on_grand(300), (292, 78), (300, 122.7)]),
    'M': (6.2, [(102, 192), (150, 186), (204, 196), (250, 188), (296, 192)]),
    'M2': (5.8, [(204, -188), (196, -126)]),
}
QUAYS = [('A', 1, 1), ('A', 2, 1), ('A', 5, -1), ('A', 6, -1), ('B', 1, -1), ('B', 3, 1), ('B', 5, 1), ('B', 6, 1), ('N1', 1, 1), ('N3', 0, -1), ('S3', 1, -1), ('S4', 0, 1), ('N5', 0, 1), ('M', 1, -1), ('M', 2, -1), ('S2', 0, 1), ('N6', 0, -1)]
GRAND_QUAYS = [(66, 118, -1), (214, 288, 1)]
BRIDGES = [('A', 0, 0.45), ('A', 1, 0.62), ('A', 2, 0.35), ('A', 4, 0.5), ('A', 5, 0.6), ('A', 7, 0.4), ('B', 1, 0.5), ('B', 2, 0.55), ('B', 4, 0.5), ('B', 5, 0.35), ('B', 6, 0.6), ('N1', 0, 0.80), ('N1', 1, 0.55), ('N2', 0, 0.55), ('N3', 0, 0.72), ('N3', 1, 0.45), ('N4', 0, 0.75), ('N5', 0, 0.5), ('N6', 0, 0.7), ('S1', 0, 0.72), ('S2', 0, 0.70), ('S3', 0, 0.68), ('S4', 0, 0.66), ('S4', 1, 0.5), ('M', 1, 0.5), ('M', 3, 0.5), ('M2', 0, 0.45)]
SMALL_LANE = [on_grand(x) for x in range(0, 50, 8)] + [(58, 0), (64, -52), (56, -117), (98, -106), (150, -118), (146, -58), on_grand(154)] + [on_grand(x) for x in range(162, 202, 8)] + [on_grand(206), (200, 78), (214, 120), (262, 132), (300, 122.7), (292, 78), on_grand(300)] + [on_grand(x) for x in range(308, 384, 8)] + [on_grand(384)]


def tiled(shape):
    return unary_union([translate(shape, i * TILE, j * TILE) for i in (-1, 0, 1) for j in (-1, 0, 1)])


def unit(a, b):
    d = math.dist(a, b)
    return (b[0] - a[0]) / d, (b[1] - a[1]) / d


grand_line = LineString([on_grand(x) for x in range(-TILE, 2 * TILE + 1, 32)])
grand_water = grand_line.buffer(WIDE / 2, join_style='mitre')
water = unary_union([tiled(LineString(points).buffer(wide / 2, join_style='mitre', cap_style='square' if name in 'AB' else 'round')) for name, (wide, points) in RII.items()] + [translate(grand_water, 0, j * TILE) for j in (-1, 0, 1)])
water = water.simplify(0.05)
whole = box(-TILE / 2, -TILE, TILE * 1.5, TILE)


def corners_cut(shape, by):
    return shape.buffer(-by, join_style='mitre').buffer(by, join_style='bevel')


blocks = []
for g in whole.difference(water).geoms:
    c = g.representative_point()
    m = g.centroid
    if g.bounds[0] > -TILE / 2 + 1 and g.bounds[2] < TILE * 1.5 - 1 and g.bounds[1] > -TILE + 1 and g.bounds[3] < TILE - 1 and 0 <= m.x < TILE and -TILE / 2 <= m.y < TILE / 2:
        blocks.append(corners_cut(g, 1.3))
land = tiled(unary_union(blocks))

strips = []
for name, k, side in QUAYS:
    wide, points = RII[name]
    a, b = points[k], points[k + 1]
    u = unit(a, b)
    n = (-u[1] * side, u[0] * side)
    reach = wide / 2 + QUAY
    strips.append(Polygon([a, b, (b[0] + n[0] * reach, b[1] + n[1] * reach), (a[0] + n[0] * reach, a[1] + n[1] * reach)]))
for x0, x1, side in GRAND_QUAYS:
    strips.append(LineString([on_grand(x) for x in range(-TILE, 2 * TILE + 1, 32)]).buffer(side * -(WIDE / 2 + 5.5), single_sided=True, join_style='mitre').intersection(box(x0, -TILE, x1, TILE)))

bridges = []
for name, k, share in BRIDGES:
    wide, points = RII[name]
    a, b = points[k], points[k + 1]
    u = unit(a, b)
    x, z = a[0] + (b[0] - a[0]) * share, a[1] + (b[1] - a[1]) * share
    n = (-u[1], u[0])
    bridges.append({'x': round(x, 3), 'z': round(z, 3), 'nx': round(n[0], 5), 'nz': round(n[1], 5), 'span': wide, 'wide': random.choice([2.6, 2.9, 3.3]), 'kind': random.choice([0, 0, 0, 1, 1])})
    for side in (-1, 1):
        far = wide / 2 + 17
        p, q = (x + n[0] * side * wide / 2, z + n[1] * side * wide / 2), (x + n[0] * side * far, z + n[1] * side * far)
        strips.append(LineString([p, q]).buffer(1.55, cap_style='flat'))

CHURCH = {'x': 226, 'z': -82, 'long': 34, 'wide': 17, 'high': 17}
TOWER = {'x': 211, 'z': -58, 'wide': 6.4, 'high': 41}
strips.append(box(200, -108, 243, -20).intersection(tiled(unary_union(blocks))))
open_ground = tiled(unary_union(strips))


def lots(area, plain):
    """rows of houses round the edge of a piece of ground, each a convex plot with its front on the edge"""
    ring = [p for p in area.exterior.simplify(0.4).coords][:-1]
    if Polygon(ring).exterior.is_ccw:
        ring = ring[::-1]
    many = len(ring)
    taken, found = Polygon(), []
    room = area.buffer(0.08)

    def add(poly, front):
        nonlocal taken
        if not poly.is_valid:
            return False
        whole_plot, face = poly.area, LineString([poly.exterior.coords[0], poly.exterior.coords[1]])
        left = poly.intersection(room).difference(taken)
        left = max(getattr(left, 'geoms', [left]), key=lambda g: g.area)
        if left.is_empty or left.geom_type != 'Polygon' or left.area < max(20, 0.45 * whole_plot) or left.buffer(0.05).intersection(face).length < 0.97 * face.length:
            return False
        poly = left.simplify(0.12)
        if poly.convex_hull.area > 1.012 * poly.area:
            return False
        poly = poly.convex_hull
        taken = taken.union(poly.buffer(0.01))
        found.append((poly, front))
        return True

    begins, ends = [0] * many, [0] * many
    sides = [None] * many
    for i, c in enumerate(ring):
        p, q = ring[i - 1], ring[(i + 1) % many]
        back, on = unit(c, p), unit(c, q)
        cross = -(back[0] * on[1] - back[1] * on[0])
        la, lb = math.dist(c, p), math.dist(c, q)
        if cross < 0.42 or la < 7 or lb < 7:
            continue
        w1, w2 = min(random.uniform(8.5, 13), la * 0.48), min(random.uniform(8.5, 13), lb * 0.48)
        a, b = (c[0] + back[0] * w1, c[1] + back[1] * w1), (c[0] + on[0] * w2, c[1] + on[1] * w2)
        if add(Polygon([a, c, b, (a[0] + on[0] * w2, a[1] + on[1] * w2)]), True):
            ends[i - 1], begins[i] = w1, w2
            sides[i] = (on, back)
    for i, c in enumerate(ring):
        q = ring[(i + 1) % many]
        u, long = unit(c, q), math.dist(c, q)
        n = (-u[1], u[0])
        if not room.contains(Point((c[0] + q[0]) / 2 + n[0], (c[1] + q[1]) / 2 + n[1])):
            n = (-n[0], -n[1])
        first = sides[i][1] if sides[i] else n
        last = sides[(i + 1) % many][0] if sides[(i + 1) % many] else n
        lean = lambda d: (d[0] / max(d[0] * n[0] + d[1] * n[1], 0.5), d[1] / max(d[0] * n[0] + d[1] * n[1], 0.5))
        first, last = lean(first), lean(last)
        at, stop = begins[i], long - ends[i]
        while stop - at > 3.2:
            left = stop - at
            wide = random.uniform(6.5, 13.5) if not plain else random.uniform(8, 14)
            if left < wide + 5.5:
                wide = left if left < 14.5 else left / 2
            deep = random.uniform(9, 13)
            edge = lambda s: ((1 - (s - begins[i]) / max(stop - begins[i], 1)) * first[0] + (s - begins[i]) / max(stop - begins[i], 1) * last[0], (1 - (s - begins[i]) / max(stop - begins[i], 1)) * first[1] + (s - begins[i]) / max(stop - begins[i], 1) * last[1])
            for shrink in (1, 0.8, 0.6, 0.42):
                d = deep * shrink
                e0, e1 = edge(at), edge(at + wide)
                a, b = (c[0] + u[0] * at, c[1] + u[1] * at), (c[0] + u[0] * (at + wide), c[1] + u[1] * (at + wide))
                if add(Polygon([a, b, (b[0] + e1[0] * d, b[1] + e1[1] * d), (a[0] + e0[0] * d, a[1] + e0[1] * d)]), True):
                    break
            else:
                if not plain:
                    walls.append([a, b])
            at += wide + (random.uniform(1.7, 2.3) if random.random() < 0.10 and left > 22 else 0)
    return found, taken


walls, plots = [], []
pieces = []
for b in blocks:
    rest = b.difference(open_ground)
    pieces += [p for p in getattr(rest, 'geoms', [rest]) if p.area > 60]
pieces = [g for piece in pieces for cut in [corners_cut(piece, 0.2)] for g in getattr(cut, 'geoms', [cut]) if g.area > 40]
for piece in pieces:
    outer, taken = lots(piece, False)
    plots += [(p, 0) for p, _ in outer]
    for ring in range(4):
        rest = piece.buffer(-1.0).difference(taken.buffer(2.0 if ring else 2.4, join_style='mitre')).buffer(-3.2, join_style='mitre').buffer(3.2, join_style='mitre')
        for g in getattr(rest, 'geoms', [rest]):
            if not g.is_empty and g.area > 55:
                inner, more = lots(Polygon(g.exterior).simplify(0.8), True)
                inner = [(p, f) for p, f in inner if p.intersection(taken).area < 0.02 * p.area]
                taken = taken.union(unary_union([p for p, _ in inner]))
                plots += [(p, 1) for p, _ in inner]

grand_all = tiled(grand_water.intersection(box(0, -TILE, TILE, TILE)))
water_all = tiled(water.intersection(box(0, -TILE / 2, TILE, TILE / 2)))
houses = []
TINTS = 14
for poly, inner in plots:
    ring = list(poly.exterior.coords)[:-1]
    if poly.exterior.is_ccw:
        ring = ring[::-1]
    on_big = poly.distance(grand_all) < 7
    floors = random.choice([3, 3, 4, 4]) if on_big else random.choice([2, 3, 3, 3, 4]) if not inner else random.choice([2, 2, 3, 3])
    houses.append({'poly': poly, 'ring': ring, 'inner': inner, 'palace': bool(on_big and random.random() < 0.62), 'floors': floors, 'seed': random.randrange(1 << 20)})
for h in houses:
    ground, floor, top = random.uniform(3.5, 4.3), random.uniform(3.1, 3.6), random.uniform(2.4, 3.0)
    if h['palace']:
        ground, floor = random.uniform(4.6, 5.4), random.uniform(4.2, 4.8)
    h['levels'] = [round(ground, 2)] + [round(floor, 2)] * (h['floors'] - 2) + [round(top if not h['palace'] else floor * 0.8, 2)]
    h['high'] = QUAY_HIGH * 0.55 + sum(h['levels']) + 0.25

church = box(CHURCH['x'] - CHURCH['wide'] / 2, CHURCH['z'] - CHURCH['long'] / 2, CHURCH['x'] + CHURCH['wide'] / 2, CHURCH['z'] + CHURCH['long'] / 2)
all_copies = [(translate(h['poly'], i * TILE, j * TILE), h) for h in houses for i in (-1, 0, 1) for j in (-1, 0, 1)]
near = STRtree([p for p, _ in all_copies])
WATER, QUAYSIDE, LANE, PARTY = 0, 1, 2, 3
for h in houses:
    h['edges'] = []
    ring = h['ring']
    for k, a in enumerate(ring):
        b = ring[(k + 1) % len(ring)]
        u = unit(a, b)
        n = (u[1], -u[0])
        mid = ((a[0] + b[0]) / 2 + n[0] * 0.05, (a[1] + b[1]) / 2 + n[1] * 0.05)
        if h['poly'].contains(Point(mid)):
            n = (-n[0], -n[1])
        probe = LineString([(a[0] + u[0] * 0.3 + n[0] * 0.3, a[1] + u[1] * 0.3 + n[1] * 0.3), (b[0] - u[0] * 0.3 + n[0] * 0.3, b[1] - u[1] * 0.3 + n[1] * 0.3)])
        beside = [all_copies[i] for i in near.query(probe) if all_copies[i][1] is not h and all_copies[i][0].intersects(probe)]
        shared = sum(p.intersection(probe).length for p, _ in beside) / max(probe.length, 0.1)
        outside = Point((a[0] + b[0]) / 2 + n[0] * 0.8, (a[1] + b[1]) / 2 + n[1] * 0.8)
        to_water = outside.distance(water_all)
        if shared > 0.12:
            kind, over = PARTY, min(o['high'] for _, o in beside) if shared > 0.9 else 0
        else:
            kind, over = (WATER if to_water < 0.05 else QUAYSIDE if to_water < 5.6 else LANE), 0
        h['edges'].append([kind, round(over, 2), round(n[0], 5), round(n[1], 5)])


def settle(points, wide, rounds=260):
    """spreads a lane's points evenly, rounds its corners off and pushes it to the middle of the free water; it closes on itself one tile on"""
    line = LineString(points)
    count = round(line.length / 1.0)
    p = np.array([line.interpolate(i / count, normalized=True).coords[0] for i in range(count)])
    shift = np.array([TILE, 0.0])
    for r in range(rounds):
        before, after = np.vstack([p[-1:] - shift, p[:-1]]), np.vstack([p[1:], p[:1] + shift])
        p = p + 0.42 * ((before + after) / 2 - p)
        gx, gz, d = slope(p)
        push = np.clip(wide - d, 0, 0.5)[:, None]
        p += push * np.stack([gx, gz], 1) * 0.6
    return p


def faces_water(wall):
    (ax, az), (bx, bz) = wall
    u = unit(*wall)
    return any(Point((ax + bx) / 2 + s * u[1], (az + bz) / 2 - s * u[0]).distance(water_all) < 5.0 for s in (-0.8, 0.8)) and all(LineString(wall).distance(Point(b['x'], b['z'])) > b['span'] / 2 - 0.5 or LineString(wall).distance(LineString([(b['x'] + s * b['nx'] * (b['span'] / 2 + 0.5), b['z'] + s * b['nz'] * (b['span'] / 2 + 0.5)) for s in (-1, 1)])) > 0.4 for b in bridges)


walls = [w for w in walls if faces_water(w)]
CELL = 0.5
N = int(TILE / CELL)
grid_x, grid_z = np.meshgrid((np.arange(N) + 0.5) * CELL, (np.arange(N) + 0.5) * CELL)


def inside(shape):
    parts = [translate(shape, 0, j * TILE) for j in (0, 1)] + [translate(shape, i * TILE, j * TILE) for i in (-1, 1) for j in (0, 1)]
    found = np.zeros((N, N), bool)
    for part in parts:
        for g in getattr(part, 'geoms', [part]):
            if g.is_empty or g.geom_type != 'Polygon':
                continue
            x0, z0, x1, z1 = g.bounds
            i0, i1, j0, j1 = max(int(x0 / CELL) - 1, 0), min(int(x1 / CELL) + 2, N), max(int(z0 / CELL) - 1, 0), min(int(z1 / CELL) + 2, N)
            if i0 < i1 and j0 < j1:
                found[j0:j1, i0:i1] |= contains_xy(g, grid_x[j0:j1, i0:i1], grid_z[j0:j1, i0:i1])
    return found


def field(solid):
    pad = 64
    big = np.pad(solid, pad, mode='wrap')
    fine = np.repeat(np.repeat(big, 2, 0), 2, 1)
    out = ndimage.distance_transform_edt(~fine) - ndimage.distance_transform_edt(fine)
    out = (out[::2, ::2] + out[1::2, ::2] + out[::2, 1::2] + out[1::2, 1::2]) / 4 * CELL / 2
    return out[pad:-pad, pad:-pad]


tower = Point(TOWER['x'], TOWER['z']).buffer(TOWER['wide'] / 2 + 0.3, cap_style='square')
built = unary_union([h['poly'] for h in houses] + [church, tower] + [LineString(w).buffer(0.2) for w in walls])
houses_at, land_at = inside(built), inside(unary_union(blocks))

boats, posts = [], []


def moor(name, k, side, shares, kinds):
    wide, points = RII[name]
    a, b = points[k], points[k + 1]
    u = unit(a, b)
    n = (-u[1] * side, u[0] * side)
    long = math.dist(a, b)
    for share in shares:
        kind = random.choice(kinds)
        half = [0.78, 0.95, 0.71][kind]
        off = wide / 2 - half - 0.22
        x, z = a[0] + (b[0] - a[0]) * share + n[0] * off, a[1] + (b[1] - a[1]) * share + n[1] * off
        turn = math.atan2(-u[1], u[0]) + (math.pi if random.random() < 0.4 else 0) + random.uniform(-0.03, 0.03)
        boats.append({'x': round(x, 2), 'z': round(z, 2), 'turn': round(turn, 3), 'kind': kind, 'seed': random.randrange(1 << 16)})
        reach = [2.7, 3.2, 5.6][kind]
        for end in (-1, 1):
            posts.append({'x': round(x + u[0] * end * reach + n[0] * (half + 0.02), 2), 'z': round(z + u[1] * end * reach + n[1] * (half + 0.02), 2), 'kind': 0, 'high': round(random.uniform(1.7, 2.5), 2)})


moor('A', 1, -1, (0.30, 0.44, 0.80), (0, 1))
moor('A', 2, 1, (0.55, 0.68, 0.82), (0, 1))
moor('N1', 1, 1, (0.22, 0.34, 0.75), (0, 1))
moor('N3', 0, -1, (0.86,), (0,))
moor('B', 4, 1, (0.2, 0.33, 0.7, 0.84), (0, 1))
moor('B', 1, 1, (0.25, 0.7), (0, 1))
moor('B', 6, 1, (0.2, 0.8), (0, 1))
moor('S3', 1, -1, (0.3, 0.6), (0, 1))
moor('S4', 0, 1, (0.80, 0.88), (0,))
moor('A', 5, -1, (0.25, 0.4, 0.8), (0, 1))
moor('N5', 0, 1, (0.3, 0.75), (0, 1))
moor('M', 2, -1, (0.3, 0.5, 0.7), (0, 1))
moor('N2', 0, -1, (0.35, 0.75), (0,))
moor('S1', 1, 1, (0.4, 0.6), (0,))
moor('N6', 0, -1, (0.8, 0.9), (0,))


def bank(x, side):
    """a place on the edge of the wide canal, with the way across the water from it"""
    a = np.array(on_grand(x - 1))
    b = np.array(on_grand(x + 1))
    u = (b - a) / np.linalg.norm(b - a)
    n = np.array([-u[1], u[0]]) * side
    p = Point(*(np.array(on_grand(x)) + n * WIDE))
    ray = LineString([on_grand(x), (p.x, p.y)])
    hit = ray.intersection(land)
    d = Point(on_grand(x)).distance(hit)
    return np.array(on_grand(x)) + n * d, u, -n


def stand(p, u, out, along, off, kind, high):
    q = p + u * along + out * off
    posts.append({'x': round(q[0], 2), 'z': round(q[1], 2), 'kind': kind, 'high': round(high, 2)})


for x, side, stripe in [(20, -1, 1), (88, 1, 2), (112, 1, 3), (176, -1, 1), (188, 1, 2), (320, -1, 3), (356, 1, 1), (372, -1, 2), (276, -1, 1)]:
    p, u, out = bank(x, side)
    for along in (-4.4, -1.5, 1.5, 4.4):
        stand(p, u, out, along, 3.1 + random.uniform(-0.15, 0.15), stripe, random.uniform(3.4, 3.9))
for x, side in [(78, -1), (104, -1), (236, 1), (262, 1)]:
    p, u, out = bank(x, side)
    for k in range(4):
        q = p + u * (k * 1.95 - 2.9) + out * 6.0
        turn = math.atan2(-out[1], out[0]) + random.uniform(-0.04, 0.04)
        boats.append({'x': round(q[0], 2), 'z': round(q[1], 2), 'turn': round(turn, 3), 'kind': 2, 'seed': random.randrange(1 << 16)})
        stand(p, u, out, k * 1.95 - 2.9 + 0.97, 11.6, 0, random.uniform(2.0, 2.5))
    stand(p, u, out, -2.9 - 0.98, 11.6, 0, 2.3)
for x, side in [(40, 1), (140, -1), (230, -1), (330, 1), (8, -1)]:
    p, u, out = bank(x, side)
    for a in range(3):
        stand(p, u, out, 0.24 * math.cos(a * 2.1), 7.2 + 0.24 * math.sin(a * 2.1), 0, 2.7)

moored = unary_union([Polygon([(b['x'] + s * math.cos(b['turn']) + t * math.sin(b['turn']), b['z'] - s * math.sin(b['turn']) + t * math.cos(b['turn'])) for s, t in ((-q, -w), (q, -w * 0.8), (q + 0.4, 0), (q, w * 0.8), (-q, w))]) for b in boats for q, w in [[(2.4, 0.78), (2.9, 0.95), (5.0, 0.66)][b['kind']]]] + [Point(p['x'], p['z']).buffer(0.14) for p in posts])
moored_at = inside(moored)
to_houses, to_land = field(houses_at | moored_at), field(land_at | moored_at)
to_bank = field(land_at)


def slope(p):
    u, v = p[:, 0] / CELL - 0.5, p[:, 1] / CELL - 0.5
    at = lambda a, b: ndimage.map_coordinates(to_land, [v + b, u + a], order=1, mode='grid-wrap')
    gx, gz = at(1, 0) - at(-1, 0), at(0, 1) - at(0, -1)
    size = np.hypot(gx, gz) + 1e-6
    return gx / size, gz / size, at(0, 0)


lanes = {'small': settle(SMALL_LANE, 2.6), 'large': settle([on_grand(x) for x in range(0, TILE + 1, 8)], 14)}
for name, lane in lanes.items():
    print(name, len(lane), 'least room', round(slope(lane)[2].min(), 2))

to_built = field(houses_at)
gardens = []
for _ in range(9000):
    x, z = random.uniform(0, TILE), random.uniform(0, TILE)
    i, j = int(x / CELL) % N, int(z / CELL) % N
    if to_built[j, i] > 2.3 and to_land[j, i] < -6.5 and not (195 < x < 246 and 260 < z < 384) and all(math.dist((x, z), g) > 5.5 for g in gardens):
        gardens.append((round(x, 2), round(z, 2)))

SPAN = 384
light_x, light_z = np.meshgrid((np.arange(SPAN) + 0.5) * TILE / SPAN, (np.arange(SPAN) + 0.5) * TILE / SPAN)
tops = np.zeros((N, N), np.float32) + np.where(land_at, QUAY_HIGH, 0)
for h in houses + [{'poly': church, 'high': CHURCH['high'] + 3}, {'poly': tower, 'high': TOWER['high']}]:
    tops[inside(h['poly'])] = h['high'] + 1.0
AZIMUTHS, HEIGHTS, REACHES = 20, (0.6, 5.0, 11.0), np.concatenate([np.arange(0.6, 14, 0.7), np.arange(14, 60, 2.0)])


def top_at(x, z):
    return tops[np.floor(z / CELL).astype(int) % N, np.floor(x / CELL).astype(int) % N]


def sunlit(x, y, z):
    lit = np.ones(x.shape, bool)
    for t in np.arange(0.8, 34, 0.8):
        lit &= top_at(x + t * SUN[0], z + t * SUN[2]) < y + t * SUN[1]
    return lit


sky, bounce = np.zeros((SPAN, SPAN, 3)), np.zeros((SPAN, SPAN, 3))
for h, high in enumerate(HEIGHTS):
    for k in range(AZIMUTHS):
        a = math.tau * (k + 0.5) / AZIMUTHS
        c, s = math.cos(a), math.sin(a)
        steepest = np.zeros((SPAN, SPAN))
        met = np.full((SPAN, SPAN), 1e3)
        for r in REACHES:
            over = top_at(light_x + r * c, light_z + r * s) - high
            met = np.where((over > 0) & (met > 900), r, met)
            steepest = np.maximum(steepest, over / r)
        sky[:, :, h] += 1 / (1 + steepest ** 2) / AZIMUTHS
        faces = max(-(c * SUN[0] + s * SUN[2]), 0)
        if faces:
            for up in (0.35, 0.75):
                wall = up * np.minimum(steepest * met + high, 18)
                d = met - 0.8
                bounce[:, :, h] += np.where((met < 900), faces * sunlit(light_x + d * c, wall, light_z + d * s) * (steepest ** 2 / (1 + steepest ** 2)), 0) / AZIMUTHS / 2
    solid = top_at(light_x, light_z) > high
    for field_ in (sky, bounce):
        nearest = ndimage.distance_transform_edt(solid, return_distances=False, return_indices=True)
        field_[:, :, h] = field_[:, :, h][nearest[0], nearest[1]]
sky = ndimage.gaussian_filter(sky, (0.8, 0.8, 0), mode='wrap')
bounce = ndimage.gaussian_filter(bounce, (1.2, 1.2, 0), mode='wrap')
print('sky', sky.mean((0, 1)), 'bounce', bounce.mean((0, 1)), bounce.max())

noise = ndimage.gaussian_filter(np.random.default_rng(3).normal(size=(N, N)), 5, mode='wrap')
noise /= noise.std()
broad = np.clip(ndimage.gaussian_filter(np.where(inside(tiled(grand_water)), 1.0, 0), 6, mode='wrap'), 0, 1)
deep = -0.95 - np.minimum(np.maximum(to_bank, 0), 3.5) * 0.36 - 3.9 * broad * np.clip((to_bank - 1) / 9, 0, 1) + 0.13 * noise
bed = np.where(land_at, QUAY_HIGH, deep)
OUT.mkdir(exist_ok=True)
pack = lambda *layers: np.stack([np.clip(np.round(v), 0, 255).astype(np.uint8) for v in layers], -1)
ROOM = lambda v: (v + 1.5) / 0.03
Image.fromarray(pack(ROOM(to_houses), ROOM(to_land), (bed + 6.6) / 0.03)).save(OUT / 'room.webp', lossless=True, method=6)
Image.fromarray(np.concatenate([pack(*[sky[:, :, i] * 255 for i in range(3)]), pack(*[bounce[:, :, i] * 510 for i in range(3)])], 1)).save(OUT / 'daylight.webp', lossless=True, method=6)

flat = lambda ring: [round(v, 2) for p in ring for v in p]
pave = []
for b in [b.buffer(-0.1, join_style='mitre') for b in blocks]:
    pave.append(flat(list(b.exterior.coords)[:-1] if not b.exterior.is_ccw else list(b.exterior.coords)[:-1][::-1]))
plan = {
    'tile': TILE, 'sun': [round(float(v), 5) for v in SUN], 'quay': QUAY_HIGH, 'blocks': pave,
    'houses': [{'r': flat(h['ring']), 'e': h['edges'], 'l': h['levels'], 'h': round(h['high'], 2), 's': h['seed'], 'p': int(h['palace']), 'i': h['inner'], 'b': next((k for k, b in enumerate(blocks) if b.buffer(0.5).contains(h['poly'].representative_point())), 0)} for h in houses],
    'bridges': bridges, 'boats': boats, 'posts': posts, 'church': CHURCH, 'tower': TOWER, 'walls': [flat(w) for w in walls], 'gardens': flat(gardens),
    'lanes': {k: flat(v) for k, v in lanes.items()},
}
(OUT / 'plan.json').write_text(json.dumps(plan, separators=(',', ':')))
print(len(blocks), 'blocks', len(houses), 'houses', sum(h['palace'] for h in houses), 'palaces', len(walls), 'walls', len(gardens), 'trees', len(boats), 'boats', len(posts), 'posts', (OUT / 'plan.json').stat().st_size, (OUT / 'room.webp').stat().st_size, (OUT / 'daylight.webp').stat().st_size)

if __name__ == '__main__':
    import sys
    if len(sys.argv) > 1:
        import matplotlib
        matplotlib.use('Agg')
        import matplotlib.pyplot as plt
        fig, ax = plt.subplots(1, 2, figsize=(26, 13))
        ax[0].set_facecolor('#7bb')
        for b in blocks:
            ax[0].fill(*b.exterior.xy, fc='#ccc')
        for h in houses:
            ax[0].fill(*h['poly'].exterior.xy, fc='#c86' if h['palace'] else '#ba7' if h['inner'] else '#d95', ec='k', lw=0.3)
            for k, a in enumerate(h['ring']):
                b = h['ring'][(k + 1) % len(h['ring'])]
                if h['edges'][k][0] < 3:
                    ax[0].plot([a[0], b[0]], [a[1], b[1]], c=['b', 'g', '#888'][h['edges'][k][0]], lw=1.2)
        ax[0].fill(*church.exterior.xy, fc='#fff', ec='k')
        for g in getattr(moored, 'geoms', [moored]):
            ax[0].fill(*g.exterior.xy, fc='#000')
        for b in bridges:
            ax[0].plot([b['x'] - b['nx'] * b['span'] / 2, b['x'] + b['nx'] * b['span'] / 2], [b['z'] - b['nz'] * b['span'] / 2, b['z'] + b['nz'] * b['span'] / 2], c='m', lw=4)
        for lane, colour in zip(lanes.values(), 'ry'):
            ax[0].plot(*lane.T, c=colour, lw=1)
        for w in walls:
            ax[0].plot(*zip(*w), c='lime', lw=2.5)
        ax[0].set_ylim(240, -240)
        ax[0].set_xlim(-30, 414)
        ax[0].set_aspect('equal')
        ax[1].imshow(np.concatenate([sky, bounce * 2], 1)[:, :, [0, 1, 2]])
        plt.tight_layout()
        plt.savefig(sys.argv[1], dpi=75)
