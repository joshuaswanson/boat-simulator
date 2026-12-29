"""Builds the yellow submarine's outside and writes /tmp/lv1/yellowsub-raw.glb and its light.
Run: blender -b --factory-startup --python yellowsub.py -- look|draft|final [views]"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from yellowsub_lines import AFT_END, PORTS, PORT_R, TOWER, WINDOW_R, WINDOW_X, axis, clamp, ease, girth, lerp, normal, port_turn, skin
from motoryacht_kit import *
from room_bake import assemble, bake, look

COLOURS = {
    "yellow": ((0.86, 0.50, 0.018), 0.22), "red": ((0.62, 0.030, 0.014), 0.24), "blue": ((0.018, 0.12, 0.42), 0.26), "white": ((0.80, 0.77, 0.68), 0.28), "orange": ((0.82, 0.19, 0.012), 0.24),
    "brass": ((0.66, 0.42, 0.13), 0.24, 1.0), "steel": ((0.42, 0.42, 0.41), 0.35, 1.0), "rubber": ((0.02, 0.02, 0.02), 0.7), "dark": ((0.025, 0.025, 0.028), 0.6), "zinc": ((0.40, 0.41, 0.42), 0.6), "rope": ((0.42, 0.31, 0.17), 0.9),
    "screw": ((0.66, 0.40, 0.12), 0.26, 1.0), "rudder": ((0.62, 0.030, 0.014), 0.24), "planes": ((0.62, 0.030, 0.014), 0.24), "bowplanes": ((0.62, 0.030, 0.014), 0.24),
    "glass": ((0.6, 0.7, 0.7), 0.02), "lens": ((0.9, 0.88, 0.8), 0.05), "scopeglass": ((0.01, 0.015, 0.03), 0.04), "lamp": ((1.0, 0.80, 0.50), 0.4), "navRed": ((0.6, 0.02, 0.01), 0.3), "navGreen": ((0.02, 0.45, 0.1), 0.3), "beacon": ((0.75, 0.30, 0.02), 0.3),
}
SIDES, UP, FORE = (1, -1), V((0, 0, 1)), V((1, 0, 0))
SEAMS = (6.55, 3.6, 0.8, -2.0, -4.8, -6.9)
SCREW = V((-9.62, 0, axis(AFT_END)))
TOWER_X, LONG, HALF, FOOT, HEAD = TOWER
NOSE = V((WINDOW_X, 0, axis(WINDOW_X)))


def seated(x, turn, off=0.0):
    """a frame standing on the plating: local x forward, local z outward"""
    n = V(normal(x, turn))
    right = (FORE - n * FORE.dot(n)).normalized()
    return f.wall(V(skin(x, turn, off)), right, n.cross(right))


def hoop(mat, *shape):
    """a turned ring left open at both ends"""
    f.lathe(mat, *shape)
    for listed in f.parts[mat][1:]:
        del listed[-2:]


def pierced(mat, off, xs, turns, holes, inward=False):
    """the round skin with openings left where fittings go through it"""
    rows = [[V(skin(x, t, off)) for t in turns] for x in xs]
    n, faces = len(turns), []
    for i in range(len(xs) - 1):
        for k in range(n):
            j = (k + 1) % n
            middle = (rows[i][k] + rows[i + 1][j]) / 2
            if any((middle - at).length < r for at, r in holes):
                continue
            q = [i * n + k, i * n + j, (i + 1) * n + j, (i + 1) * n + k]
            faces.append(q if inward else q[::-1])
    verts = [p for row in rows for p in row]
    a, b, c = (verts[v] for v in faces[len(faces) // 2][:3])
    out = (b - a).cross(c - b).dot(a - V((a.x, 0, axis(a.x)))) > 0
    f.add(mat, verts, faces if out != inward else [q[::-1] for q in faces])


def openings(off=0.0, r=PORT_R + 0.10):
    return [(V(skin(x, s * port_turn(x), off)), r) for x in PORTS for s in SIDES]


def dome(mat, r, high, n=16, sides=24, base=0.0):
    f.lathe(mat, (0, 0, 0), (0, 0, 1), [(r, base - 0.03), *((r * math.cos(a), base + high * math.sin(a)) for a in np.linspace(0, math.pi / 2 - 0.02, n))], sides)


def rivet(mat="yellow", r=0.030):
    dome(mat, r, r * 0.62, 5, 12)


def hull():
    turns = np.linspace(-math.pi, math.pi, 264, endpoint=False)
    xs = np.concatenate([np.linspace(WINDOW_X, 6.6, 26), np.linspace(6.52, -5.0, 165), np.linspace(-5.1, AFT_END, 50)])
    pierced("yellow", 0.0, xs, turns, openings())
    for x in SEAMS:
        for off in (-0.085, 0.085):
            for t in np.linspace(-math.pi, math.pi, max(round(girth(x) * math.tau / 0.19), 12), endpoint=False):
                if min((V(skin(x + off, t)) - at).length for at, _ in openings()) > PORT_R + 0.30:
                    with seated(x + off, t):
                        rivet()
    for s in SIDES:
        for turn in (0.62, 2.30):
            for x in np.arange(-6.6, 6.7, 0.19):
                if abs(min(SEAMS, key=lambda v: abs(v - x)) - x) > 0.12:
                    with seated(x, s * turn):
                        rivet()


def belt():
    """the padded rubbing band round her middle"""
    for s in SIDES:
        path = [V(skin(x, s * math.acos(clamp((-0.10 - 0.25 * ease(abs(x), 3, 7.5) * 0 + 0.0 - axis(x)) / girth(x), -1, 1)), 0.05)) for x in np.linspace(7.25, -7.6, 90)]
        f.tube("red", path, 0.115, 20)
        for p, n in ((path[0], path[0] - path[1]), (path[-1], path[-1] - path[-2])):
            with f.wall(p, n.normalized().orthogonal(), n.normalized().cross(n.normalized().orthogonal())):
                dome("red", 0.115, 0.11, 10, 20)
        for p, q in zip(path[4::7], path[5::7]):
            c = (q - p).normalized()
            f.tube("brass", [p - c * 0.045, p + c * 0.045], 0.126, 24)


def bow_window():
    n = V((1, 0, 0.10)).normalized()
    with f.wall(NOSE, (0, 1, 0), n.cross(V((0, 1, 0)))):
        r = WINDOW_R
        hoop("brass", (0, 0, 0), (0, 0, 1), [(r + 0.20, -0.30), (r + 0.25, -0.16), (r + 0.255, -0.02), (r + 0.22, 0.06), (r + 0.13, 0.10), (r + 0.03, 0.10), (r - 0.04, 0.05), (r - 0.05, -0.04), (r - 0.05, -0.20)], 128)
        f.torus("rubber", (0, 0, 0.075), (0, 0, 1), r - 0.035, 0.026, 112, 12)
        f.lathe("glass", (0, 0, 0), (0, 0, 1), [((r - 0.03) * math.cos(a), 0.05 + 0.62 * math.sin(a)) for a in np.linspace(0, math.pi / 2 - 0.01, 26)], 112)
        for k in range(24):
            a = math.tau * k / 24
            with f.wall(((r + 0.115) * math.cos(a), (r + 0.115) * math.sin(a), 0.10), (1, 0, 0), (0, 1, 0)):
                f.lathe("brass", (0, 0, -0.01), (0, 0, 0.012), [(0.062, 0), (0.058, 1)], 20)
                f.lathe("brass", (0, 0, 0.010), (0, 0, 0.055), [(0.044, 0), (0.044, 0.75), (0.036, 1), (0.0002, 1)], 6)


def portholes():
    for x in PORTS:
        for s in SIDES:
            with seated(x, s * port_turn(x)):
                r = PORT_R
                hoop("white", (0, 0, 0), (0, 0, 1), [(r + 0.24, -0.16), (r + 0.245, 0.03), (r + 0.21, 0.085), (r + 0.15, 0.105), (r + 0.10, 0.10), (r + 0.085, 0.06)], 72)
                hoop("brass", (0, 0, 0), (0, 0, 1), [(r + 0.095, 0.05), (r + 0.095, 0.115), (r + 0.07, 0.145), (r + 0.02, 0.145), (r - 0.015, 0.11), (r - 0.02, 0.03), (r - 0.02, -0.17)], 72)
                f.torus("rubber", (0, 0, 0.055), (0, 0, 1), r - 0.012, 0.016, 64, 10)
                f.lathe("glass", (0, 0, 0), (0, 0, 1), [((r - 0.01) * math.cos(a), 0.04 + 0.13 * math.sin(a)) for a in np.linspace(0, math.pi / 2 - 0.01, 12)], 56)
                for k in range(10):
                    a = math.tau * (k + 0.5) / 10
                    with f.turned(((r + 0.168) * math.cos(a), (r + 0.168) * math.sin(a), 0.098)):
                        dome("brass", 0.030, 0.020, 6, 14)


def lozenge(long, half, n=96, power=2.5, shift=0.0):
    out = []
    for k in range(n):
        a = math.tau * k / n
        c, s = math.cos(a), math.sin(a)
        out.append(V((shift + long * math.copysign(abs(c) ** (2 / power), c), half * math.copysign(abs(s) ** (2 / power), s))))
    return out


def evenly(path, count):
    """points spaced equally round a closed path"""
    ends = path + [path[0]]
    long = np.cumsum([0] + [(b - a).length for a, b in zip(ends, ends[1:])])
    out = []
    for k in range(count):
        d = long[-1] * k / count
        i = int(np.searchsorted(long, d, "right")) - 1
        out.append(ends[i].lerp(ends[i + 1], (d - long[i]) / max(long[i + 1] - long[i], 1e-9)))
    return out


def walkway():
    """the slatted walking deck that sits on her back"""
    rim = lozenge(4.35, 1.52, 160, 3.2, -0.25)
    drop = lambda p, up: V((p.x, p.y, axis(p.x) + math.sqrt(girth(p.x) ** 2 - p.y ** 2) + up))
    level = lambda p, z: V((p.x, p.y, z))
    top = 2.80
    outer = [V((p.x * 1.0, p.y, 0)) for p in rim]
    wide = lambda k, d: V((-0.25 + (outer[k].x + 0.25) * (1 + d / 4.35), outer[k].y * (1 + d / 1.52)))
    n = len(rim)
    rows = [[drop(wide(k, 0.05), -0.10) for k in range(n)]] + [[level(wide(k, d), z) for k in range(n)] for d, z in ((0.05, top - 0.10), (0.04, top - 0.04), (0.0, top), (-0.06, top + 0.012), (-0.12, top), (-0.13, top - 0.05))]
    sheet("red", rows, (-0.25, 0, 1.5), closed=True)
    for y in np.arange(-1.275, 1.28, 0.17):
        reach = 4.20 * (1 - (abs(y) / 1.40) ** 3.2) ** (1 / 3.2)
        inside = (LONG + 0.06) * max(1 - (abs(y) / (HALF + 0.06)) ** 2.2, 0) ** (1 / 2.2)
        for a, b in ((-0.25 - reach, TOWER_X - inside), (TOWER_X + inside, -0.25 + reach)) if inside else ((-0.25 - reach, -0.25 + reach),):
            if b - a > 0.3:
                f.box("teak", ((a + b) / 2, y, top - 0.045), (b - a, 0.146, 0.05), 0.012, 2)
                for x in np.arange(a + 0.12, b - 0.05, 0.62):
                    f.lathe("brass", (x, y, top - 0.021), (x, y, top - 0.0185), [(0.013, 0), (0.012, 1)], 10)
    flat("dark", [V((-0.25 + (p.x + 0.25) * 0.975, p.y * 0.92)) for p in rim], top - 0.075)
    posts = []
    for p in evenly([level(wide(k, -0.10), top) for k in range(n)], 22):
        posts.append(p)
        f.lathe("brass", p, p + UP * 0.05, [(0.052, 0), (0.048, 0.5), (0.026, 1)], 18)
        f.rod("white", p, p + UP * 0.52, 0.021, 14)
        with f.turned(p + UP * 0.55):
            f.lathe("red", (0, 0, 0), (0, 0, 1), [(0.052 * math.sin(a), -0.052 * math.cos(a)) for a in np.linspace(0.05, math.pi - 0.05, 14)], 20)
    for i, p in enumerate(posts):
        q = posts[(i + 1) % len(posts)]
        for h in (0.49, 0.26):
            a, b = p + UP * h, q + UP * h
            f.tube("rope", [a.lerp(b, t) - UP * 0.28 * t * (1 - t) for t in np.linspace(0, 1, 9)], 0.014, 10)


def tower():
    ring = lambda grow, z, back=0.0: [V((p.x + back, p.y, z)) for p in lozenge(LONG + grow, HALF + grow, 128, 2.2, TOWER_X)]
    sheet("yellow", [ring(g, z) for g, z in ((0.20, FOOT + 0.42), (0.13, FOOT + 0.47), (0.07, FOOT + 0.56), (0.02, FOOT + 0.72), (0.0, FOOT + 0.95), (0.0, HEAD - 0.62), (0.02, HEAD - 0.50), (0.06, HEAD - 0.42))], (TOWER_X, 0, 3.4), closed=True)
    sheet("orange", [ring(g, z) for g, z in ((0.05, HEAD - 0.44), (0.13, HEAD - 0.42), (0.16, HEAD - 0.36), (0.16, HEAD - 0.10), (0.13, HEAD - 0.03), (0.06, HEAD + 0.01), (-0.04, HEAD), (-0.09, HEAD - 0.05), (-0.10, HEAD - 0.20))], (TOWER_X, 0, HEAD - 0.4), closed=True)
    flat("dark", [V((p.x, p.y)) for p in ring(-0.09, 0)], HEAD - 0.17)
    for p in evenly(ring(0.012, FOOT + 0.86), 40):
        out = V((p.x - TOWER_X, p.y * 1.9, 0)).normalized()
        with f.wall(p, out.cross(UP) * -1, UP):
            rivet()
    for p in evenly(ring(0.165, HEAD - 0.23), 22):
        out = V((p.x - TOWER_X, p.y * 1.9, 0)).normalized()
        with f.wall(p, UP.cross(out), UP):
            dome("white", 0.062, 0.030, 7, 20)
    for s in SIDES:
        for x in (0.55, -0.70):
            at = TOWER_X + x
            y = HALF * (1 - abs(x / LONG) ** 2.2) ** (1 / 2.2)
            n = V((2.2 * abs(x / LONG) ** 1.2 / LONG * math.copysign(1, x), s * 2.2 * (y / HALF) ** 1.2 / HALF, 0)).normalized()
            port((at, s * y, 3.42), n, 0.29)
    port((TOWER_X + LONG, 0, 3.42), FORE, 0.29)
    with f.turned((TOWER_X - 0.45, 0, HEAD - 0.16)):
        f.lathe("white", (0, 0, 0), (0, 0, 1), [(0.60, 0), (0.60, 0.22), (0.56, 0.27), (0.50, 0.28)], 60)
        with f.turned((0, 0, 0.27)):
            dome("red", 0.545, 0.26, 16, 60)
            f.torus("brass", (0, 0, 0.36), (0, 0, 1), 0.17, 0.022, 40, 12)
            for a in (0.3, 2.4, 4.5):
                f.rod("brass", (0.0, 0.0, 0.37), (0.17 * math.cos(a), 0.17 * math.sin(a), 0.36), 0.013, 10)
            f.lathe("brass", (0, 0, 0.22), (0, 0, 0.40), [(0.05, 0), (0.038, 0.6), (0.045, 0.8), (0.02, 1)], 20)
        for y in (-0.13, 0.13):
            f.rod("brass", (-0.62, y - 0.05, 0.25), (-0.62, y + 0.05, 0.25), 0.045, 18)
    for k in range(6):
        z = 3.0 + 0.27 * k
        x = TOWER_X - LONG - 0.02
        f.tube("brass", rounded_u(x, 0.19, z, 0.13), 0.017, 12)


def rounded_u(x, half, z, out):
    return [V((x + 0.05, half, z)), V((x - out * 0.7, half, z)), V((x - out * 0.95, half - 0.03, z)), V((x - out, half - 0.07, z)), V((x - out, 0.07 - half, z)), V((x - out * 0.95, 0.03 - half, z)), V((x - out * 0.7, -half, z)), V((x + 0.05, -half, z))]


def port(at, n, r):
    n = V(n)
    with f.wall(at, UP.cross(n), UP):
        hoop("white", (0, 0, 0), (0, 0, 1), [(r + 0.13, -0.10), (r + 0.135, 0.02), (r + 0.11, 0.055), (r + 0.06, 0.065), (r + 0.045, 0.04)], 56)
        hoop("brass", (0, 0, 0), (0, 0, 1), [(r + 0.055, 0.03), (r + 0.055, 0.075), (r + 0.035, 0.095), (r + 0.005, 0.09), (r - 0.012, 0.06), (r - 0.012, -0.06)], 56)
        f.lathe("dark", (0, 0, -0.07), (0, 0, -0.06), [(r, 0), (r, 1)], 40)
        f.lathe("glass", (0, 0, 0), (0, 0, 1), [(r * math.cos(a), 0.035 + 0.07 * math.sin(a)) for a in np.linspace(0, math.pi / 2 - 0.01, 10)], 48)
        for k in range(8):
            a = math.tau * (k + 0.5) / 8
            with f.turned(((r + 0.088) * math.cos(a), (r + 0.088) * math.sin(a), 0.062)):
                dome("brass", 0.019, 0.013, 5, 12)


def cane(mat, trim, x, y, tall, r, bell, bend):
    """a periscope like a walking stick, with a trumpet mouth"""
    foot = HEAD - 0.17
    f.lathe("brass", (x, y, foot - 0.02), (x, y, foot + 0.16), [(r + 0.10, 0), (r + 0.10, 0.35), (r + 0.045, 0.55), (r + 0.04, 1)], 40)
    path = [V((x, y, foot)), V((x, y, tall - 0.4))] + [V((x + bend - bend * math.cos(a), y, tall + bend * math.sin(a))) for a in np.linspace(0, math.pi / 2, 18)]
    spine = path + [path[-1] + FORE * 0.10]
    f.tube(mat, spine, r, 32)
    for z in np.arange(foot + 0.55, tall - 0.1, 0.55):
        f.lathe(trim, (x, y, z), (x, y, z + 0.10), [(r + 0.002, 0), (r + 0.022, 0.2), (r + 0.022, 0.8), (r + 0.002, 1)], 36)
    end = spine[-1]
    f.lathe(trim, end - FORE * 0.02, end + FORE * 0.34, [(r + 0.01, 0), (r + 0.02, 0.15), (r + 0.05, 0.45), (bell * 0.88, 0.85), (bell, 0.95), (bell * 0.99, 1.0), (bell * 0.92, 0.985), (bell * 0.80, 0.84), (bell * 0.79, 0.70)], 48)
    f.torus("brass", end + FORE * 0.318, FORE, bell * 0.985, 0.020, 56, 10)
    with f.wall(end + FORE * 0.225, (0, 1, 0), UP):
        dome("scopeglass", bell * 0.80, 0.10, 12, 44)


def periscopes():
    cane("yellow", "red", TOWER_X + 0.62, -0.34, 6.05, 0.115, 0.30, 0.34)
    cane("orange", "white", TOWER_X + 0.40, 0.42, 5.35, 0.095, 0.24, 0.28)
    x = TOWER_X - 1.18
    f.lathe("brass", (x, 0.45, HEAD - 0.17), (x, 0.45, 6.9), [(0.05, 0), (0.05, 0.03), (0.022, 0.06), (0.010, 1)], 16)
    with f.turned((x, 0.45, 6.9)):
        f.lathe("red", (0, 0, 0), (0, 0, 1), [(0.06 * math.sin(a), -0.06 * math.cos(a)) for a in np.linspace(0.05, math.pi - 0.05, 14)], 20)
    x, y = TOWER_X - 1.10, -0.42
    f.lathe("brass", (x, y, HEAD - 0.17), (x, y, 5.42), [(0.055, 0), (0.05, 0.1), (0.026, 0.16), (0.026, 1)], 18)
    f.lathe("white", (x, y, 5.42), (x, y, 5.50), [(0.09, 0), (0.09, 1)], 24)
    f.lathe("lamp", (x, y, 5.50), (x, y, 5.68), [(0.070, 0), (0.078, 0.4), (0.07, 0.9), (0.03, 1)], 24)
    f.lathe("brass", (x, y, 5.67), (x, y, 5.76), [(0.10, 0), (0.08, 0.4), (0.02, 1)], 24)
    for a in np.linspace(0, math.tau, 4, endpoint=False):
        f.rod("brass", (x + 0.086 * math.cos(a), y + 0.086 * math.sin(a), 5.49), (x + 0.086 * math.cos(a), y + 0.086 * math.sin(a), 5.69), 0.007, 8)


def headlamps():
    """two lamps on stalks that sit on her brow like eyes"""
    for s in SIDES:
        foot = V(skin(6.35, s * 0.52, -0.02))
        head = foot + V((0.34, s * 0.16, 0.46))
        f.tube("brass", f.curve([foot, foot + V((0.0, s * 0.05, 0.22)), head + V((-0.16, 0, -0.10)), head], 8), 0.062, 20)
        with seated(6.35, s * 0.52):
            f.lathe("brass", (0, 0, -0.02), (0, 0, 0.06), [(0.16, 0), (0.15, 0.6), (0.09, 1)], 36)
            for k in range(6):
                with f.turned((0.122 * math.cos(k * math.tau / 6), 0.122 * math.sin(k * math.tau / 6), 0.036)):
                    rivet("brass", 0.017)
        n = V((1, s * 0.10, -0.05)).normalized()
        with f.wall(head, (UP.cross(n)).normalized(), n.cross(UP.cross(n)).normalized()):
            hoop("white", (0, 0, 0), (0, 0, 1), [(0.02, -0.33), (0.13, -0.31), (0.22, -0.24), (0.285, -0.12), (0.31, 0.02), (0.315, 0.13)], 56)
            hoop("brass", (0, 0, 0), (0, 0, 1), [(0.318, 0.10), (0.345, 0.12), (0.348, 0.19), (0.325, 0.225), (0.285, 0.225), (0.275, 0.18)], 56)
            hoop("steel", (0, 0, 0), (0, 0, 1), [(0.275, 0.17), (0.24, 0.05), (0.16, -0.04), (0.05, -0.07), (0.01, -0.07)], 48)
            f.lathe("lamp", (0, 0, -0.07), (0, 0, 0.07), [(0.035, 0), (0.06, 0.4), (0.055, 0.8), (0.02, 1)], 24)
            f.lathe("lens", (0, 0, 0), (0, 0, 1), [(0.285 * math.cos(a), 0.18 + 0.075 * math.sin(a)) for a in np.linspace(0, math.pi / 2 - 0.02, 12)], 48)


def fin(mat, outline, thick, place):
    """a plump rounded fin: outline in the plane, swelling to `thick` at its heart"""
    n, rings = len(outline), 9
    c = sum(outline, V((0, 0))) / n
    for side in SIDES:
        rows = []
        for i in range(rings):
            a = math.pi / 2 * i / (rings - 1)
            k = 1 - (1 - math.cos(a)) * 0.97
            rows.append([place(c + (p - c) * k, side * thick * math.sin(a) ** 0.75) for p in outline])
        sheet(mat, rows, place(c, -side * 0.6), closed=True)
        f.add(mat, rows[-1], [list(range(n)) if (rows[-1][1] - rows[-1][0]).cross(rows[-1][2] - rows[-1][1]).dot(place(c, side) - place(c, 0)) > 0 else list(range(n))[::-1]])


def smooth_outline(points):
    pts = [V((*p, 0)) for p in points]
    ring = f.curve([pts[-1], *pts, pts[0], pts[1]], 9)
    return [V((p.x, p.y)) for p in ring[9:-9 - 1]]


def tail():
    z = axis(-7.6)
    for s in SIDES:
        root = 0.62
        place = lambda p, d, s=s: V((p.x, s * p.y, z + d))
        fin("red", smooth_outline([(-6.35, root), (-6.7, 1.45), (-7.25, 2.12), (-7.72, 2.24), (-7.80, 1.7), (-7.82, 1.0), (-7.80, 0.30), (-7.0, 0.40)]), 0.15, place)
        fin("planes", smooth_outline([(-7.90, 0.62), (-7.90, 1.4), (-7.90, 2.18), (-8.30, 2.26), (-8.66, 1.95), (-8.72, 1.3), (-8.55, 0.72), (-8.2, 0.60)]), 0.115, place)
        f.rod("brass", V((-7.86, s * 0.55, z)), V((-7.86, s * 2.10, z)), 0.045, 18)
    for up, high in ((1, 1.0), (-1, 0.88)):
        place = lambda p, d, up=up: V((p.x, d, axis(-7.6) + up * p.y))
        fin("red", smooth_outline([(-6.15, 0.80), (-6.6, 1.55 * high), (-7.2, 2.35 * high), (-7.72, 2.50 * high), (-7.80, 1.8), (-7.82, 1.0), (-7.80, 0.30), (-7.0, 0.45)]), 0.15, place)
        fin("rudder", smooth_outline([(-7.90, 0.62), (-7.90, 1.5), (-7.90, 2.42 * high), (-8.32, 2.50 * high), (-8.72, 2.1 * high), (-8.78, 1.4), (-8.58, 0.75), (-8.2, 0.62)]), 0.115, place)
        f.rod("brass", V((-7.86, 0, axis(-7.6) + up * 0.55)), V((-7.86, 0, axis(-7.6) + up * 2.3 * high)), 0.045, 18)
    for s in SIDES:
        x, zz = 4.55, -1.62
        y = math.sqrt(girth(x) ** 2 - (zz - axis(x)) ** 2)
        place = lambda p, d, s=s: V((x + p.x, s * (y + p.y), zz + d))
        fin("bowplanes", smooth_outline([(0.52, -0.10), (0.50, 0.45), (0.28, 0.95), (-0.15, 1.10), (-0.50, 0.90), (-0.60, 0.42), (-0.55, -0.10), (0, -0.16)]), 0.115, place)
        with f.wall((x, s * (y - 0.03), zz), (1, 0, 0), UP if s < 0 else -UP):
            f.lathe("brass", (0, 0, -0.05), (0, 0, 0.12), [(0.30, 0), (0.29, 0.6), (0.20, 1)], 36)


def screw():
    c = SCREW
    f.lathe("brass", (AFT_END + 0.06, 0, c.z), (AFT_END - 0.20, 0, c.z), [(0.46, 0), (0.47, 0.35), (0.40, 1), (0.10, 1)], 44)
    f.lathe("screw", c + FORE * 0.40, c - FORE * 0.62, [(0.33, 0), (0.36, 0.25), (0.35, 0.5), (0.28, 0.74), (0.16, 0.92), (0.02, 1)], 44)
    outline = smooth_outline([(0.22, -0.10), (0.55, -0.34), (1.02, -0.50), (1.42, -0.36), (1.56, 0.02), (1.40, 0.38), (1.00, 0.46), (0.55, 0.28), (0.22, 0.10)])
    for k in range(4):
        with f.turned(c, "X", 90 * k):
            pitch = lambda r: 0.98 - 0.30 * r
            place = lambda p, d: V((p.y * math.sin(pitch(p.x)) + d * math.cos(pitch(p.x)) - 0.05 * p.x ** 2, p.y * math.cos(pitch(p.x)) - d * math.sin(pitch(p.x)), p.x))
            fin("screw", outline, 0.055, place)


def keel():
    rows = []
    for u in np.linspace(0, 1, 60):
        x = lerp(5.2, -5.4, u)
        fat = (1 - abs(2 * u - 1) ** 5) ** (1 / 3)
        base = axis(x) - girth(x)
        rows.append([V((x, 0.40 * fat * math.sin(a) * (1 + 0.12 * math.cos(a)), base + 0.12 - (0.52 * fat + 0.10) * (0.5 + 0.5 * math.cos(a)) + 0.12 * (0.5 - 0.5 * math.cos(a)))) for a in np.linspace(0, math.tau, 40, endpoint=False)])
    sheet("blue", rows, (0, 0, -3.3), closed=True)
    for x in (3.4, 1.2, -1.0, -3.2):
        for s in SIDES:
            f.box("zinc", (x, s * 0.40, axis(x) - girth(x) - 0.20), (0.55, 0.05, 0.14), 0.02, 2)


def fittings():
    for s in SIDES:
        for x in (5.7, -5.4):
            with seated(x, s * 0.20 if x > 0 else s * 0.35):
                f.lathe("brass", (0, 0, -0.02), (0, 0, 0.05), [(0.15, 0), (0.14, 1)], 28)
                for t in SIDES:
                    f.lathe("brass", (0.09 * t, 0, 0.02), (0.09 * t, 0, 0.20), [(0.042, 0), (0.038, 0.7), (0.058, 0.85), (0.05, 1)], 20)
                f.rod("brass", (-0.24, 0, 0.13), (0.24, 0, 0.13), 0.028, 14)
        for x, mat in ((3.55, "navGreen" if s < 0 else "navRed"),):
            y = 1.62
            p = V(skin(x, s * math.asin(y / girth(x))))
            with seated(x, s * math.asin(y / girth(x))):
                f.lathe("brass", (0, 0, -0.02), (0, 0, 0.09), [(0.12, 0), (0.11, 0.6), (0.085, 1)], 28)
                with f.turned((0, 0, 0.09)):
                    dome(mat, 0.075, 0.095, 10, 24)
                    for a in np.linspace(0, math.pi, 3, endpoint=False):
                        f.tube("brass", [V((0.088 * math.cos(b) * math.cos(a), 0.088 * math.cos(b) * math.sin(a), 0.112 * math.sin(b))) for b in np.linspace(0, math.pi, 13)], 0.006, 8)
        with seated(6.30, s * 1.02):
            f.lathe("dark", (0, 0, -0.06), (0, 0, 0.012), [(0.17, 0), (0.17, 1)], 32)
            f.torus("brass", (0, 0, 0.02), (0, 0, 1), 0.18, 0.034, 44, 14)
        hang = V(skin(6.34, s * 1.10, 0.115))
        f.tube("red", [V(skin(6.30, s * 1.02, -0.05)), hang, V(skin(6.34, s * 1.24, 0.105))], 0.036, 16)
        foot = V(skin(6.34, s * 1.24, 0.105))
        f.tube("red", [V(skin(6.34 + 0.24 * math.sin(a), s * (1.24 - 0.075 + 0.085 * math.cos(a)), 0.105)) for a in np.linspace(-1.35, 1.35, 15)], 0.046, 16)
        for a in (-1.35, 1.35):
            tip = V(skin(6.34 + 0.24 * math.sin(a), s * (1.24 - 0.075 + 0.085 * math.cos(a)), 0.105))
            f.lathe("red", tip - UP * 0.04, tip + UP * 0.10, [(0.055, 0), (0.06, 0.2), (0.005, 1)], 16)
        for x in np.arange(-4.6, 4.7, 1.32):
            with seated(x, s * 2.02):
                f.box("dark", (0, 0, -0.01), (0.34, 0.12, 0.04), 0.018, 2)
        for x in (-5.9, 5.95):
            with seated(x, s * 0.95):
                f.torus("brass", (0, 0, 0.07), (1, 0, 0), 0.085, 0.020, 28, 10)
                f.lathe("brass", (0, 0, -0.02), (0, 0, 0.03), [(0.075, 0), (0.06, 1)], 24)


COLOURS["teak"] = ((0.34, 0.19, 0.085), 0.6)
VIEWS = {
    "whole": ((17, 17, 6.5), (0.4, 0, 0.9), 36), "bow": ((15.5, 4.6, 2.6), (4, 0, 0.9), 34), "side": ((0, 26, 1.5), (-0.4, 0, 1.0), 36), "stern": ((-16, 8, 4.5), (-5, 0, 0.7), 34), "tower": ((4.6, 5.4, 5.8), (-0.2, 0, 3.9), 34), "eyes": ((10.4, 3.4, 2.6), (6.7, 0.4, 1.5), 34),
    "port": ((4.2, 6.2, 1.5), (3.6, 2.6, 0.7), 36), "belly": ((9, 11, -7), (0, 0, -0.6), 34), "deck": ((5.4, 1.4, 4.9), (0, 0, 2.9), 26), "screw": ((-12.6, 2.6, 1.8), (-9.0, 0, 0.5), 34),
}
PARTS = (hull, belt, bow_window, portholes, walkway, tower, periscopes, headlamps, tail, screw, keel, fittings)


def picture_it(names):
    assemble("yellowsub", PARTS, COLOURS, {})
    use_gpu(32)
    scene = bpy.context.scene
    scene.view_settings.view_transform = "AgX"
    scene.world = bpy.data.worlds.new("sky")
    scene.world.use_nodes = True
    scene.world.node_tree.nodes["Background"].inputs[0].default_value = (0.60, 0.72, 0.88, 1)
    scene.world.node_tree.nodes["Background"].inputs[1].default_value = 1.1
    for pane in ("glass", "lens"):
        bpy.data.materials[pane].node_tree.nodes["Principled BSDF"].inputs["Alpha"].default_value = 0.18
    sun = bpy.data.objects.new("sun", bpy.data.lights.new("sun", "SUN"))
    sun.data.energy, sun.data.angle, sun.rotation_euler = 4, 0.01, (-0.75, 0.45, 0.25)
    scene.collection.objects.link(sun)
    for name in names:
        look(f"ye-{name}", *VIEWS[name], (1200, 760), 0.0)


if __name__ == "__main__":
    mode = sys.argv[sys.argv.index("--") + 1]
    if mode == "look":
        picture_it(sys.argv[sys.argv.index("--") + 2:] or list(VIEWS))
    else:
        room.walls = {}
        bake("yellowsub", PARTS, mode, {}, [], COLOURS, {}, clear=("glass", "lens"))
