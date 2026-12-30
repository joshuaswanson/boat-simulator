"""Joinery shared by the steamboat's decks: posts, sawn brackets, railings, doors, windows and stairs"""
from motoryacht_kit import *

SIDES, UP = (1, -1), V((0, 0, 1))


def facing(side):
    """the rightward direction of a wall that faces out to port or starboard"""
    return V((-side, 0, 0))


def along(path, step, inset=0.0):
    """evenly spaced spots down a polyline with the direction of travel at each"""
    path = [V(p) for p in path]
    lengths = np.cumsum([0] + [(b - a).length for a, b in zip(path, path[1:])])
    total = lengths[-1] - 2 * inset
    count = max(round(total / step), 1)
    out = []
    for k in range(count + 1):
        d = inset + total * k / count
        i = min(int(np.searchsorted(lengths, d, "right")) - 1, len(path) - 2)
        way = path[i + 1] - path[i]
        out.append((path[i] + way * ((d - lengths[i]) / max(way.length, 1e-9)), way.normalized()))
    return out


def post(foot, tall, r=0.055, mat="white"):
    foot = V(foot)
    f.box(mat, foot + UP * 0.35, (r * 2.7, r * 2.7, 0.70), 0.012, 1)
    f.lathe(mat, foot + UP * 0.70, foot + UP * (tall - 0.45), [(r * 1.5, 0), (r * 1.5, 0.012), (r * 0.95, 0.03), (r * 1.25, 0.05), (r, 0.075), (r * 0.82, 0.94), (r * 1.2, 0.955), (r * 0.9, 0.975), (r * 1.5, 0.99), (r * 1.5, 1)], 12)
    f.box(mat, foot + UP * (tall - 0.225), (r * 2.7, r * 2.7, 0.45), 0.012, 1)


def bracket_line(a, b, top, deep=0.62, mat="white"):
    """the sawn gingerbread arch hung between two posts"""
    a, b = V(a), V(b)
    way = (b - a).normalized()
    long = (b - a).length
    with f.wall((a.x, a.y, top), way, UP):
        n = 26
        curve = []
        for k in range(n + 1):
            t = k / n
            s = abs(2 * t - 1)
            drop = 0.13 + (deep - 0.13) * s ** 3.2
            curve.append((lerp_(0.05, long - 0.05, t), -drop - 0.028 * abs(math.sin(t * math.pi * 9))))
        f.prism(mat, [(0.05, 0.0), (long - 0.05, 0.0)][::-1] + curve, -0.016, 0.016, 0, 1)
        f.rod(mat, (0, -0.03, 0), (long, -0.03, 0), 0.035, 8)
        f.lathe(mat, (long / 2, -0.12, 0), (long / 2, -0.36, 0), [(0.018, 0), (0.045, 0.25), (0.016, 0.45), (0.034, 0.7), (0.003, 1)], 8)
        for s in (0, 1):
            c = V((0.05 + 0.27 if not s else long - 0.05 - 0.27, -deep * 0.62, 0))
            f.torus(mat, c, (0, 0, 1), 0.115, 0.014, 18, 6)
            f.lathe(mat, c - V((0, 0, 0.02)), c + V((0, 0, 0.02)), [(0.035, 0), (0.035, 1)], 10)
            for q in range(4):
                turn = math.pi * q / 2 + math.pi / 4
                f.rod(mat, c + V((math.cos(turn), math.sin(turn), 0)) * 0.03, c + V((math.cos(turn), math.sin(turn), 0)) * 0.112, 0.010, 6)


lerp_ = lambda a, b, t: a + (b - a) * t


def railing(path, tall=0.98, mat="white", cap="rail"):
    """sawn balusters between two rails"""
    path = [V(p) for p in path]
    lift = lambda z: [p + UP * z for p in path]
    f.tube(cap, lift(tall), 0.034, 8)
    f.tube(mat, lift(tall - 0.10), 0.018, 6)
    f.tube(mat, lift(0.11), 0.024, 6)
    outline = [(0.022, 0.0), (0.050, 0.10), (0.050, 0.22), (0.018, 0.34), (0.050, 0.46), (0.018, 0.58), (0.050, 0.70), (0.022, 0.80)]
    scale = (tall - 0.21) / 0.80
    shape = [(w, z * scale) for w, z in outline] + [(-w, z * scale) for w, z in outline[::-1]]
    for spot, way in along(path, 0.155, 0.08):
        with f.wall(spot + UP * 0.11, way, UP):
            verts = [V((x, y, d)) for d in (-0.009, 0.009) for x, y in shape]
            m = len(shape)
            f.add(mat, verts, [list(range(m))[::-1], [m + k for k in range(m)]] + [[k, (k + 1) % m, m + (k + 1) % m, m + k] for k in range(m)])


def stanchions(path, tall, step=2.4, brackets=True, deep=0.62):
    """posts along a path carrying the deck above"""
    spots = [spot for spot, _ in along(path, step)]
    for spot in spots:
        post(spot, tall)
    if brackets:
        for a, b in zip(spots, spots[1:]):
            if (a - b).length > 0.9:
                bracket_line(a, b, a.z + tall, deep)


def slat(mat, x, y, d, wide):
    """one sloping louvre: a face and the lower edge under it"""
    w = wide / 2
    lines = [(y + 0.023, d - 0.014), (y - 0.023, d + 0.016), (y - 0.030, d + 0.010), (y - 0.026, d - 0.010)]
    f.add(mat, [V((x + e, h, z)) for h, z in lines for e in (-w, w)], [[2 * i + 2, 2 * i + 3, 2 * i + 1, 2 * i] for i in range(3)])


def door(origin, right, wide=0.80, tall=2.02, leaf="green", lit="stained"):
    """a louvred stateroom door with a coloured light over it"""
    with f.wall(origin, right, UP):
        f.box("white", (0, tall / 2 + 0.20, 0.018), (wide + 0.22, tall + 0.44, 0.05), 0.012, 1)
        f.box(leaf, (0, tall / 2 + 0.02, 0.044), (wide, tall, 0.03), 0.008, 1)
        for low, high in ((0.16, 0.92), (1.06, tall - 0.12)):
            f.box("shade", (0, (low + high) / 2, 0.0575), (wide - 0.22, high - low, 0.006), 0.002, 1)
            for z in np.arange(low + 0.03, high - 0.02, 0.062):
                slat(leaf, 0, z, 0.062, wide - 0.22)
        f.box(lit, (0, tall + 0.21, 0.046), (wide - 0.06, 0.24, 0.012), 0.003, 1)
        for x in (-wide / 6, wide / 6):
            f.box("white", (x, tall + 0.21, 0.052), (0.022, 0.24, 0.014), 0.003, 1)
        f.lathe("brass", (wide / 2 - 0.08, 0.99, 0.055), (wide / 2 - 0.08, 0.99, 0.12), [(0.022, 0), (0.012, 0.2), (0.012, 0.5), (0.030, 0.65), (0.030, 0.9), (0.012, 1)], 14)


def window(origin, right, wide=0.78, tall=1.25, glass="glass", shutters=True):
    """a sash window whose sill stands at the origin"""
    with f.wall(origin, right, UP):
        f.box("white", (0, tall / 2, 0.018), (wide + 0.20, tall + 0.20, 0.05), 0.012, 1)
        f.box("white", (0, tall + 0.15, 0.045), (wide + 0.32, 0.07, 0.11), 0.014, 1)
        f.box("white", (0, -0.11, 0.045), (wide + 0.28, 0.05, 0.11), 0.012, 1)
        f.box(glass, (0, tall / 2, 0.041), (wide, tall, 0.010), 0.002, 1)
        f.box("white", (0, tall / 2, 0.052), (wide, 0.05, 0.022), 0.006, 1)
        for y in (tall * 0.25, tall * 0.75):
            f.box("white", (0, y, 0.049), (0.022, tall / 2 - 0.04, 0.012), 0.003, 1)
            f.box("white", (0, y, 0.049), (wide, 0.022, 0.012), 0.003, 1)
        for s in SIDES if shutters else ():
            x = s * (wide / 2 + 0.31)
            f.box("green", (x, tall / 2, 0.060), (0.38, tall + 0.06, 0.028), 0.006, 1)
            f.box("shade", (x, tall / 2, 0.0735), (0.28, tall - 0.12, 0.004), 0.001, 1)
            for z in np.arange(0.12, tall - 0.08, 0.062):
                slat("green", x, z, 0.077, 0.28)


def boards(a, b, low, high, mat="white", pitch=0.15):
    """a wall of lapped clapboards facing right of the run from a to b, seen from outside"""
    a, b = V((*a, 0)), V((*b, 0))
    way = (b - a).normalized()
    out, long = way.cross(UP), (b - a).length
    count = round((high - low) / pitch)
    step = (high - low) / count
    rows = []
    for k in range(count):
        rows += [(low + step * k, 0.020), (low + step * (k + 1) - 0.001, 0.004)]
    verts, faces = [], []
    for z, d in rows:
        verts += [a + out * d + UP * z, b + out * d + UP * z]
    for i in range(len(rows) - 1):
        faces.append([2 * i, 2 * i + 1, 2 * i + 3, 2 * i + 2])
    f.add(mat, verts, faces)
    middle = (a + b) / 2 + UP * (low + high) / 2 - out * 0.05
    with f.wall(middle, way, UP):
        f.box(mat, (0, 0, 0), (long, high - low, 0.10), 0.004, 1)


def steps(foot, head, wide, mat="tread", side="white", rise=0.19):
    """a straight open stair from foot to head"""
    foot, head = V(foot), V(head)
    count = max(round((head.z - foot.z) / rise), 2)
    run = V((head.x - foot.x, head.y - foot.y, 0))
    way = run.normalized()
    across = way.cross(UP)
    for k in range(1, count):
        spot = foot + run * (k / count) + UP * ((head.z - foot.z) * k / count)
        with f.wall(spot, across, way):
            f.box(mat, (0, 0, -0.02), (wide - 0.06, run.length / count + 0.05, 0.045), 0.010, 1)
            f.box(side, (0, -run.length / count / 2, -0.10), (wide - 0.06, 0.018, 0.16), 0.003, 1)
    for s in SIDES:
        edge = across * s * wide / 2
        n = way.cross(head - foot).normalized().cross(head - foot).normalized() * 0.13
        ends = [foot + edge + n, head + edge + n, head + edge - n, foot + edge - n]
        verts = [p + across * d for d in (-0.025, 0.025) for p in ends]
        f.add(side, verts, [[0, 1, 2, 3], [7, 6, 5, 4], [0, 4, 5, 1], [1, 5, 6, 2], [2, 6, 7, 3], [3, 7, 4, 0]])
        railing_slope(foot + edge, head + edge)


def railing_slope(a, b, tall=0.92):
    f.tube("rail", [a + UP * tall, b + UP * tall], 0.032, 8)
    f.tube("white", [a + UP * 0.16, b + UP * 0.16], 0.020, 6)
    for spot, _ in along([a, b], 0.17, 0.05):
        f.lathe("white", spot + UP * 0.12, spot + UP * tall, [(0.014, 0), (0.028, 0.18), (0.012, 0.4), (0.026, 0.55), (0.012, 0.75), (0.016, 1)], 10)
    for end in (a, b):
        f.lathe("white", end, end + UP * (tall + 0.24), [(0.062, 0), (0.062, 0.28), (0.044, 0.34), (0.050, 0.72), (0.070, 0.82), (0.052, 0.86), (0.075, 0.93), (0.045, 0.985), (0.004, 1)], 12)


def capped_deck(path, z, thick, mat="deckboards", edge="white", under="ceiling"):
    """a deck of the given closed outline with a moulded edge"""
    flat(mat, path, z)
    flat(under, path, z - thick, up=False)
    normals = outward(path)
    ring = lambda o, h: [V((*(p + m * o), z + h)) for p, m in zip(path, normals)]
    sheet(edge, [ring(0, 0), ring(0.030, 0.0), ring(0.045, -0.02), ring(0.045, -0.06), ring(0.018, -0.085), ring(0.018, -thick + 0.03), ring(0.032, -thick + 0.012), ring(0.032, -thick), ring(0, -thick)], (0, 0, z - thick / 2), closed=True)
