"""The horrors of the dreadnought's bridge: iron skulls, fangs, tusks and furnace mouths. Each is built in the present frame, facing its z."""
from dreadnought import *


def step(a, b, x):
    t = clamp((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def tusk(mat, path, r0, r1=0.004, sides=12):
    """a horn tapering along a curve"""
    pts = f.curve([V(p) for p in path], 6)
    side, rows = None, []
    for i, p in enumerate(pts):
        way = (pts[min(i + 1, len(pts) - 1)] - pts[max(i - 1, 0)]).normalized()
        side = way.orthogonal().normalized() if side is None else (side - way * side.dot(way)).normalized()
        over, r = way.cross(side), lerp(r0, r1, (i / (len(pts) - 1)) ** 1.25)
        rows.append([p + (side * math.cos(t) + over * math.sin(t)) * r for t in np.linspace(0, math.tau, sides, endpoint=False)])
    for a, b in zip(rows, rows[1:]):
        n = sides
        f.add(mat, a + b, [[k, (k + 1) % n, n + (k + 1) % n, n + k] for k in range(n)])
    f.add(mat, rows[0], [list(range(sides))[::-1]])
    f.add(mat, rows[-1], [list(range(sides))])


def fang(mat, root, tip, wide, thick):
    """a four-edged tooth from its root to its point"""
    root, tip = V(root), V(tip)
    way = (tip - root).normalized()
    side = V((1, 0, 0)) if abs(way.x) < 0.9 else V((0, 1, 0))
    side = (side - way * side.dot(way)).normalized()
    over = way.cross(side)
    ring = [root + side * wide / 2, root + over * thick / 2, root - side * wide / 2, root - over * thick / 2]
    middle = [root.lerp(tip, 0.45) + (p - root) * 0.72 for p in ring]
    f.add(mat, ring + middle + [tip], [[k, (k + 1) % 4, 4 + (k + 1) % 4, 4 + k] for k in range(4)] + [[4 + k, 4 + (k + 1) % 4, 8] for k in range(4)] + [[3, 2, 1, 0]])


def skull(mat, size, eyes="ember", n=(72, 60), horns=None, teeth=True):
    across, up = n

    def face(lon, lat):
        d = V((math.cos(lat) * math.sin(lon), math.sin(lat), math.cos(lat) * math.cos(lon)))
        x, y, side, front = d.x, d.y, abs(d.x), step(-0.1, 0.35, d.z)
        slant = y - 0.05 - 0.42 * (side - 0.36)
        eye = math.exp(-(((side - 0.36) / 0.205) ** 2 + (slant / 0.135) ** 2) ** 1.7)
        brow = math.exp(-((side - 0.33) / 0.33) ** 2 - ((slant - 0.215) / 0.080) ** 2)
        nose = math.exp(-((side / (0.045 + 0.32 * clamp(-0.10 - y, 0, 0.3))) ** 2) ** 1.4 - ((y + 0.27) / 0.12) ** 4)
        cheek = math.exp(-((side - 0.56) / 0.17) ** 2 - ((y + 0.20) / 0.10) ** 2)
        hollow = math.exp(-((side - 0.62) / 0.16) ** 2 - ((y + 0.50) / 0.14) ** 2)
        ridge = math.exp(-(x / 0.045) ** 2) * step(0.35, 0.55, y)
        r = 1 + front * (-0.36 * eye + 0.13 * brow - 0.26 * nose + 0.12 * cheek - 0.15 * hollow) + 0.035 * ridge
        jaw = step(0.10, 0.95, -y)
        return V((x * r * (0.80 - 0.26 * jaw), y * r * (1.0 + 0.10 * jaw), d.z * r * (0.94 - 0.10 * jaw))) * size
    rows = [[face(math.tau * i / across, lat) for i in range(across)] for lat in np.linspace(-math.pi / 2 + 0.03, math.pi / 2 - 0.03, up + 1)]
    sheet(mat, rows, (0, 0, 0), closed=True)
    for s in SIDES:
        c = face(s * 0.375, 0.055) * 0.97
        with f.wall(c, (1, 0, 0), (0, 1, 0)):
            f.lathe(eyes, (0, 0, -0.05 * size), (0, 0, 0.075 * size), [(0.11 * size, 0), (0.10 * size, 0.5), (0.065 * size, 0.85), (0.002, 1)], 18)
        if horns:
            tusk(mat, [V(p) * size * V((s, 1, 1)) for p in horns], 0.17 * size)
    if teeth:
        for row, (y, long) in enumerate(((-0.56, -0.20), (-0.93, 0.18))):
            for k in range(8):
                lon = (k - 3.5) * 0.155
                p = face(lon, math.asin(clamp(y, -0.99, 0.99))) * 1.0
                p = V((p.x * 1.02, y * size, max(p.z, 0.50 * size) + 0.015 * size))
                fang(mat if row else mat, p, p + V((0, long * size * (1.35 if k in (1, 6) else 1), 0.015 * size)), 0.085 * size, 0.08 * size)


def scowl(k, wide, sill, head, inner, outer):
    """black armour cut to a glaring slit, `inner` and `outer` being how far the brow comes down at each end"""
    n = 9
    for s in SIDES if k == 0 else (0,):
        span = (0.0, s * wide / 2) if s else (-wide / 2, wide / 2)
        edge = lambda t: head - lerp(inner, outer, t ** 0.9)
        ring = [(span[0], head + 0.10), (span[1], head + 0.10)]
        ring += [(lerp(span[1], span[0], t), edge(1 - t)) for t in np.linspace(0, 1, 8)]
        area = sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(ring, ring[1:] + ring[:1]))
        f.prism("ribs", ring if area > 0 else ring[::-1], -0.03, 0.07, 0.014, 2)
        lip = [V((lerp(*span, t), edge(t) + 0.035, 0.075)) for t in np.linspace(0, 1, 12)]
        f.tube("gun", lip, 0.026, 8)
        for t in (np.arange(n) + 0.5) / n:
            u, long = lerp(*span, t), 0.10 + 0.07 * (math.sin(t * 9.0) ** 2)
            fang("gun", (u, edge(t) + 0.02, 0.02), (u, edge(t) - long, 0.035), 0.085, 0.05)
    for u in np.arange(-wide / 2 + 0.16, wide / 2 - 0.1, 0.20):
        fang("gun", (u, sill - 0.01, 0.045), (u, sill + 0.085, 0.030), 0.075, 0.05)


def furnace(wide=1.7, tall=0.98, deep=0.52):
    """a boiler's mouth set in the wall, with iron jaws across the fire"""
    for s in SIDES:
        with f.wall((s * wide / 2 - 0.07, 0, 0), (0, 0, 1), (0, 1, 0)):
            f.prism("ribs", [(0.0, 0.0), (deep + 0.06, 0.0), (deep + 0.10, 0.30), (deep, tall), (0.0, tall + 0.10)], 0, 0.14, 0.022, 2)
        tusk("gun", [(s * (wide / 2 + 0.05), 0.06, deep - 0.04), (s * (wide / 2 + 0.22), 0.45, deep + 0.10), (s * (wide / 2 + 0.16), 0.90, deep + 0.16), (s * (wide / 2 - 0.05), 1.20, deep + 0.12)], 0.075)
    with f.wall((-wide / 2, 0, 0), (0, 0, 1), (0, 1, 0)):
        f.prism("ribs", [(0.0, 0.0), (deep + 0.05, 0.0), (deep + 0.03, 0.15), (0.0, 0.15)], -wide, 0, 0.02, 2)
        f.prism("ribs", [(0.0, tall - 0.26), (deep + 0.02, tall - 0.34), (deep + 0.05, tall - 0.12), (deep - 0.10, tall + 0.02), (0.0, tall + 0.12)], -wide, 0, 0.022, 2)
    f.add("bore", [(-wide / 2, 0.1, 0.012), (wide / 2, 0.1, 0.012), (wide / 2, tall, 0.012), (-wide / 2, tall, 0.012)], [[0, 1, 2, 3]])
    n, m = 34, 10
    heap = lambda i, j: V((lerp(-wide / 2 + 0.07, wide / 2 - 0.07, i / n), 0.13 + 0.30 * (1 - j / m) ** 0.8 + 0.055 * math.sin(i * 2.3 + j * 1.7) * math.cos(i * 1.1 - j * 2.9), 0.02 + (deep - 0.07) * j / m))
    f.add("ember", [heap(i, j) for j in range(m + 1) for i in range(n + 1)], [[j * (n + 1) + i, (j + 1) * (n + 1) + i, (j + 1) * (n + 1) + i + 1, j * (n + 1) + i + 1] for j in range(m) for i in range(n)])
    f.box("lamp", (0, tall - 0.36, deep * 0.45), (wide - 0.4, 0.02, 0.10), 0.004, 1)
    for k in range(11):
        u = lerp(-wide / 2 + 0.14, wide / 2 - 0.14, k / 10)
        far = 0.05 * math.sin(k * 2.1)
        fang("gun", (u, tall - 0.28, deep - 0.01), (u, tall - 0.54 - far, deep + 0.03), 0.13, 0.08)
        if k < 10:
            fang("gun", (u + (wide - 0.28) / 20, 0.10, deep), (u + (wide - 0.28) / 20, 0.36 - far, deep + 0.02), 0.13, 0.08)
    bolts = [(u, tall - 0.20, deep + 0.045) for u in np.linspace(-wide / 2 + 0.12, wide / 2 - 0.12, 9)]
    for p in bolts:
        f.lathe("worn", p, V(p) + V((0, 0, 0.022)), [(0.024, 0), (0.024, 0.7), (0.012, 1)], 6)


def hook(top, drop):
    """a hanging chain with a butcher's hook at its end"""
    chain([V(top) - UP * drop * t for t in np.linspace(0, 1, 12)], 0.12, 0.013)
    e = V(top) - UP * (drop + 0.02)
    f.tube("worn", f.curve([e, e - UP * 0.10, e + V((0.05, 0, -0.17)), e + V((0.11, 0, -0.13)), e + V((0.12, 0, -0.05))], 6), 0.013, 8)
