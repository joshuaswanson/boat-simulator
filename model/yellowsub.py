"""Builds the yellow submarine's outside and writes /tmp/lv1/yellowsub-raw.glb and its light.
Run: blender -b --factory-startup --python yellowsub.py -- look|draft|final [views]"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from motoryacht_kit import *
from room_bake import assemble, bake, look
from yellowsub_lines import COLLAR, HINGE, PORTS, PORT_R, SADDLE, SCREWS, WINDOW, at, breadth, clamp, closed_curve, edge, lerp, metres, normal, open_curve, sampled, skin, within

RED, YELLOW, GOLD, CREAM = (0.62, 0.030, 0.014), (0.90, 0.60, 0.02), (0.84, 0.40, 0.016), (0.80, 0.76, 0.66)
COLOURS = {
    "yellow": (YELLOW, 0.24), "gold": (GOLD, 0.24), "nose": (GOLD, 0.24), "white": (CREAM, 0.28), "red": (RED, 0.24), "orange": ((0.76, 0.12, 0.012), 0.24), "amber": ((0.80, 0.26, 0.015), 0.24),
    "pink": ((0.72, 0.045, 0.30), 0.26), "navy": ((0.030, 0.018, 0.13), 0.26), "brass": ((0.66, 0.42, 0.13), 0.24, 1.0), "rubber": ((0.02, 0.02, 0.02), 0.7), "dark": ((0.025, 0.025, 0.028), 0.6),
    "rudder": (CREAM, 0.28), "portscrew": (RED, 0.24), "starscrew": (RED, 0.24), "glass": ((0.6, 0.7, 0.7), 0.02), "lens": ((0.9, 0.5, 0.1), 0.05), "eye": ((0.60, 0.012, 0.010), 0.05), "lamp": ((1.0, 0.80, 0.50), 0.4),
}
SIDES, UP, FORE = (1, -1), V((0, 0, 1)), V((1, 0, 0))
NOSE_FROM = 7.05
SADDLE_LINE, COLLAR_LINE = open_curve(metres(SADDLE), 200), open_curve(metres(COLLAR), 60)
PAINTED = np.concatenate([SADDLE_LINE, [(SADDLE_LINE[-1][0], 9), (SADDLE_LINE[0][0], 9)]])


def seated(x, z, side=1, off=0.0, lost=0.0):
    """a frame standing on the plating: local x forward, local z outward"""
    n = V(normal(x, z, side, lost))
    right = (FORE - n * FORE.dot(n)).normalized()
    return f.wall(V(skin(x, z, side, off, lost)), right, n.cross(right))


def hoop(mat, *shape):
    """a turned ring left open at both ends"""
    f.lathe(mat, *shape)
    for listed in f.parts[mat][1:]:
        del listed[-2:]


def netted(low, high, step, lost=0.0):
    """wraps the swollen hull in quads and settles them on its true surface"""
    axes = [np.arange(a, b + step, step) for a, b in zip(low, high)]
    x, z = np.meshgrid(axes[0], axes[2], indexing="ij")
    field = (sampled(x.ravel(), z.ravel())[0] - lost).reshape(x.shape)
    solid = axes[1][None, :, None] ** 2 - field[:, None, :]
    inside, shape = solid < 0, np.array(solid.shape)
    total, count = np.zeros((*(shape - 1), 3)), np.zeros(shape - 1)
    grid = np.stack(np.meshgrid(*axes, indexing="ij"), -1)
    crossings = []
    for axis in range(3):
        a, b = [slice(None)] * 3, [slice(None)] * 3
        a[axis], b[axis] = slice(None, -1), slice(1, None)
        spots = np.argwhere(inside[tuple(a)] != inside[tuple(b)])
        hop = np.eye(3, dtype=int)[axis]
        fa, fb = solid[tuple(spots.T)], solid[tuple((spots + hop).T)]
        point = grid[tuple(spots.T)] + (fa / (fa - fb))[:, None] * hop * step
        others = [k for k in range(3) if k != axis]
        cells = []
        for p, q in ((0, 0), (-1, 0), (-1, -1), (0, -1)):
            cell = spots.copy()
            cell[:, others[0]] += p
            cell[:, others[1]] += q
            cells.append(cell)
        crossings.append((cells, point))
        for cell in cells:
            fits = ((cell >= 0) & (cell < shape - 1)).all(1)
            np.add.at(total, tuple(cell[fits].T), point[fits])
            np.add.at(count, tuple(cell[fits].T), 1)
    used = count > 0
    index = np.full(shape - 1, -1)
    index[used] = np.arange(used.sum())
    verts = total[used] / count[used][:, None]
    for _ in range(6):
        value, dx, dz = sampled(verts[:, 0], verts[:, 2])
        slope = np.stack([-dx, 2 * verts[:, 1], -dz], 1)
        verts -= slope * ((verts[:, 1] ** 2 - value + lost) / np.maximum((slope ** 2).sum(1), 1e-3))[:, None]
    faces = []
    for cells, _ in crossings:
        fits = np.all([((c >= 0) & (c < shape - 1)).all(1) for c in cells], axis=0)
        faces.append(np.stack([index[tuple(c[fits].T)] for c in cells], 1))
    faces = np.concatenate(faces)
    corners = verts[faces]
    middle = corners.mean(1)
    _, dx, dz = sampled(middle[:, 0], middle[:, 2])
    facing = np.cross(corners[:, 2] - corners[:, 0], corners[:, 3] - corners[:, 1])
    away = (facing * np.stack([-dx, 2 * middle[:, 1], -dz], 1)).sum(1) > 0
    faces[~away] = faces[~away][:, ::-1]
    return verts, faces, middle


def lay(mat, verts, faces):
    if len(faces):
        used, back = np.unique(faces, return_inverse=True)
        f.add(mat, [V(v) for v in verts[used]], back.reshape(faces.shape).tolist())


def clear_of(middle, r):
    keep = np.ones(len(middle), bool)
    for x, z in PORTS:
        y = breadth(x, z)
        for s in SIDES:
            keep &= np.linalg.norm(middle - np.array([x, s * y, z]), axis=1) > r
    return keep


def hull():
    verts, faces, middle = netted((-10.4, -3.1, -2.5), (10.4, 3.1, 5.2), 0.082)
    x, z = middle[:, 0], middle[:, 2]
    keep = clear_of(middle, PORT_R + 0.055)
    white = within(PAINTED, x, z)
    line = COLLAR_LINE[::-1]
    aft = np.where(z < COLLAR_LINE[0][1], x < np.interp(z, line[:, 1], line[:, 0]), x < -1.9) & ~white
    nose = (x > NOSE_FROM) & ~white
    for mat, own in (("white", white), ("yellow", aft), ("nose", nose), ("gold", ~(white | aft | nose))):
        lay(mat, verts, faces[own & keep])


def trimmed(line):
    """cuts a painted line where it leaves the side view, crowding points where it turns over the edge"""
    inside = np.array([sampled(*p)[0][0] > 0 for p in line])
    first, last = np.argmax(inside), len(line) - 1 - np.argmax(inside[::-1])
    out = [np.array(p) for p in line[first:last + 1]]

    def over(near, beyond):
        a, b = near, beyond
        for _ in range(20):
            m = (a + b) / 2
            a, b = (m, b) if sampled(*m)[0][0] > 0 else (a, m)
        return [a + (near - a) * s * s for s in np.linspace(0.08, 0.92, 7)]
    if first > 0:
        out = over(out[2], line[first - 1]) + out[3:]
    if last < len(line) - 1:
        out = out[:-3] + over(out[-3], line[last + 1])[::-1]
    return out


def strip(mat, run, half, high, closed=False, n=9):
    """a raised band following (x, z, side) places round the plating"""
    spots = [V(skin(*p)) for p in run]
    count, rows = len(spots), []
    for i, (p, place) in enumerate(zip(spots, run)):
        ahead = (spots[(i + 1) % count] if closed or i < count - 1 else p) - (spots[i - 1] if closed or i else p)
        n_ = V(normal(*place))
        across = n_.cross(ahead.normalized()).normalized()
        rows.append([p + across * half * math.cos(a) + n_ * (high * math.sin(a) ** 0.6 - 0.012) for a in np.linspace(0, math.pi, n)])
    rows = [list(r) for r in zip(*rows)]
    faces = [[i * count + k, i * count + (k + 1) % count, (i + 1) * count + (k + 1) % count, (i + 1) * count + k] for i in range(n - 1) for k in range(count if closed else count - 1)]
    verts = [p for row in rows for p in row]
    q = faces[len(faces) // 2]
    if (verts[q[2]] - verts[q[0]]).cross(verts[q[3]] - verts[q[1]]).dot(V(normal(*run[q[0] % count]))) < 0:
        faces = [q[::-1] for q in faces]
    f.add(mat, verts, faces)


def rivet(mat, r=0.024):
    f.lathe(mat, (0, 0, 0), (0, 0, 1), [(r, -0.01), (r * 0.94, r * 0.28), (r * 0.62, r * 0.52), (r * 0.2, r * 0.6)], 8)


def studded(mat, line, side, aside, every=0.19, r=0.024):
    """rivets `aside` metres from a painted line"""
    spots = [V(skin(*p, side)) for p in line]
    run, next_ = 0.0, every / 2
    for i in range(1, len(spots)):
        run += (spots[i] - spots[i - 1]).length
        if run >= next_:
            next_ += every
            x, z = line[i]
            n, ahead = V(normal(x, z, side)), (spots[i] - spots[i - 1]).normalized()
            p = spots[i] + n.cross(ahead) * aside * side
            if sampled(p.x, p.z)[0][0] > 0.02 and min((p - V(skin(*q, side))).length for q in PORTS) > PORT_R + 0.16:
                with seated(p.x, p.z, side):
                    rivet(mat, r)


def bands():
    saddle, collar = trimmed(SADDLE_LINE), trimmed(np.concatenate([COLLAR_LINE, [(COLLAR_LINE[-1][0] + 0.35, COLLAR_LINE[-1][1] - 0.25), (COLLAR_LINE[-1][0] + 0.8, COLLAR_LINE[-1][1] - 0.7)]]))
    strip("red", [(*p, 1) for p in saddle] + [(*p, -1) for p in saddle[::-1]], 0.15, 0.055, closed=True)
    strip("red", [(*p, 1) for p in collar] + [(*p, -1) for p in collar[::-1]], 0.13, 0.055)
    for s in SIDES:
        studded("white", saddle, s, 0.23)
        studded("gold", [p for p in saddle if p[0] > -1.7], s, -0.23)
        studded("yellow", collar, s, -0.21)
        studded("gold", collar, s, 0.21)


def plate(mat, outline, side, off=0.022, rings=12):
    """a raised panel whose outline is given in the side view"""
    c = outline.mean(0)
    rows = []
    for k, up in [(1.0, -0.02), (1.0, off * 0.6), (0.992, off)] + [(v, off) for v in np.linspace(0.93, 0.0, rings)]:
        rows.append([V(skin(*(c + (p - c) * k), side, up)) for p in outline])
    sheet(mat, rows, skin(*c, side, -2.0), closed=True)


def panel_px(corners, steps=6):
    return np.array([(p.x, p.y) for p in rounded([(*at(u, v), r * 0.0238) for u, v, r in corners], steps)])


def subdivided(outline, every=0.12):
    out = []
    for a, b in zip(outline, np.roll(outline, -1, 0)):
        n = max(int(np.linalg.norm(b - a) / every), 1)
        out += [a + (b - a) * k / n for k in range(n)]
    return np.array(out)


DOORS = {
    "door": ("yellow", [(688, 500, 3), (687, 398, 16), (795, 398, 20), (793, 484, 3)]),
    "sill": ("yellow", [(488, 503, 2), (492, 476, 7), (616, 476, 7), (622, 505, 2)]),
    "hatch": ("amber", [(246, 321, 2), (247, 361, 9), (329, 361, 9), (330, 321, 2)]),
}


SCREEN = [(p.x, p.y) for p in rounded([(*at(577, 200), 0.02), (*at(577, 311), 0.40), (*at(698, 311), 0.20), (*at(698, 270), 0.02)], 8)[9:27]]


def windscreen():
    line = trimmed(open_curve([at(577, 200), *SCREEN, at(698, 270)], 160))
    strip("white", [(*p, 1) for p in line] + [(*p, -1) for p in line[::-1]], 0.045, 0.028, closed=True)
    for s in SIDES:
        studded("white", line, s, -0.10, 0.18, 0.018)


def panels():
    for s in SIDES:
        for name, (mat, corners) in DOORS.items():
            outline = subdivided(panel_px(corners))
            outline = np.array([p if sampled(*p)[0][0] > 0.03 else p + (outline.mean(0) - p) * 0.12 for p in outline])
            plate(mat, outline, s, 0.030, 11)
            c, inner = outline.mean(0), []
            for p in np.concatenate([outline, outline[:1]]):
                inner.append(p + (c - p) / np.linalg.norm(c - p) * 0.075)
            spots = [V(skin(*p, s, 0.030)) for p in inner]
            run, next_ = 0.0, 0.1
            for i in range(1, len(spots)):
                run += (spots[i] - spots[i - 1]).length
                if run >= next_:
                    next_ += 0.20
                    with seated(*inner[i], s, 0.030):
                        rivet(mat, 0.020)
        with seated(*at(712, 448), s, 0.03):
            f.torus("brass", (0, 0, 0.045), (0, 0, 1), 0.10, 0.018, 24, 8)
            f.lathe("brass", (0, 0, -0.01), (0, 0, 0.05), [(0.05, 0), (0.045, 0.6), (0.02, 1)], 16)


def bow_lamps():
    for s in SIDES:
        x, z = at(854, 345)
        turn = 0.36
        ring = lambda grow: np.array([(x + (0.50 + grow) * math.cos(a) * math.cos(turn) + (0.29 + grow) * math.sin(a) * math.sin(turn), z - (0.50 + grow) * math.cos(a) * math.sin(turn) + (0.29 + grow) * math.sin(a) * math.cos(turn)) for a in np.linspace(0, math.tau, 48, endpoint=False)])
        plate("amber", ring(0.05), s, 0.035, 8)
        plate("lens", ring(-0.02), s, 0.060, 8)
        for p in ring(0.015)[::4]:
            with seated(*p, s, 0.036):
                rivet("amber", 0.014)


def portholes():
    for x, z in PORTS:
        for s in SIDES:
            with seated(x, z, s):
                r = PORT_R
                hoop("orange", (0, 0, 0), (0, 0, 1), [(r + 0.135, -0.05), (r + 0.135, 0.035), (r + 0.115, 0.055), (r + 0.02, 0.060), (r - 0.005, 0.045), (r - 0.01, 0.0), (r - 0.01, -0.22)], 56)
                f.torus("rubber", (0, 0, 0.018), (0, 0, 1), r - 0.008, 0.012, 48, 8)
                f.lathe("glass", (0, 0, 0), (0, 0, 1), [((r - 0.008) * math.cos(a), 0.012 + 0.035 * math.sin(a)) for a in np.linspace(0, math.pi / 2 - 0.01, 8)], 40)
                for k in range(8):
                    a = math.tau * (k + 0.5) / 8
                    with f.turned(((r + 0.07) * math.cos(a), (r + 0.07) * math.sin(a), 0.057)):
                        rivet("orange", 0.017)


def flower():
    """the pink and red rosette on her tower"""
    x0, z0 = at(517, 314)
    polar = lambda r, a: np.array((x0 + r * math.cos(a), z0 + 0.02 + r * math.sin(a)))
    fan = lambda r, steps=40: subdivided(np.array([polar(r, a) for a in np.linspace(0, math.pi, steps)]), 0.08)
    count, inner, outer = 11, 0.70, 1.14
    for s in SIDES:
        plate("pink", fan(0.88), s, 0.022, 14)
        for k in range(count):
            a0, a1 = math.pi * (k + 0.03) / count, math.pi * (k + 0.97) / count
            petal = [polar(inner, a) for a in np.linspace(a1, a0, 5)]
            half, middle = (a1 - a0) / 2, (a0 + a1) / 2
            straight = outer - 0.15
            petal += [polar(straight + 0.15 * math.sin(t), middle - half * math.cos(t)) for t in np.linspace(0.0, math.pi, 13)]
            plate("red" if k % 2 == 0 else "pink", subdivided(np.array(petal), 0.10), s, 0.040, 6)
        plate("navy", fan(0.48), s, 0.045, 8)
        plate("red", fan(0.17, 20), s, 0.066, 5)


def swell(mat, path, radii, sides=36):
    path = [V(p) for p in path]
    side, rows = None, []
    for i, (p, r) in enumerate(zip(path, radii)):
        t = (path[min(i + 1, len(path) - 1)] - path[max(i - 1, 0)]).normalized()
        side = t.orthogonal().normalized() if side is None else (side - t * side.dot(t)).normalized()
        over = t.cross(side)
        rows.append([p + (side * math.cos(a) + over * math.sin(a)) * r for a in np.linspace(0, math.tau, sides, endpoint=False)])
    f.add(mat, [p for row in rows for p in row], [[i * sides + k, i * sides + (k + 1) % sides, (i + 1) * sides + (k + 1) % sides, (i + 1) * sides + k] for i in range(len(rows) - 1) for k in range(sides)])


EYES = (
    ((0.40, -0.14), (497, 88), (-0.60, -0.80, 0.02), 0.52, 0.30),
    ((1.02, 0.18), (560, 56), (0.72, 0.68, 0.06), 0.47, 0.29),
    ((1.46, -0.18), (578, 124), (0.80, -0.60, 0.0), 0.52, 0.31),
    ((0.20, 0.26), (484, 146), (-0.74, 0.67, 0.0), 0.37, 0.20),
)


def periscopes():
    for (x, y), head, way, bell, stem in EYES:
        way, (hx, hz) = V(way).normalized(), at(*head)
        end = V((hx, y, hz)) + way * 0.10
        back = end - way * bell * 1.35
        foot = V((x, y, 4.62))
        path = f.curve([foot, foot.lerp(V((back.x, back.y, foot.z)), 0.15) + UP * 0.45, V((back.x, back.y, lerp(foot.z, back.z, 0.62))), back - UP * 0.10 + way * 0.02, end - way * bell * 0.55 + UP * 0.03, end], 9)
        n = len(path) - 1
        radii = [lerp(stem * 1.12, stem, clamp(i / n * 2.5)) + (bell - stem) * clamp((i / n - 0.30) / 0.66) ** 1.4 * (1 if i / n < 0.97 else 1.0) for i in range(n + 1)]
        swell("yellow", path, radii)
        hoop("yellow", (x, y, 4.70), (x, y, 4.98), [(stem + 0.13, 0), (stem + 0.12, 0.45), (stem + 0.05, 0.75), (stem + 0.02, 1.0)], 36)
        a = end - way * 0.02
        hoop("white", a, a + way, [(bell * 0.78, -0.13), (bell - 0.012, -0.05), (bell + 0.012, 0.0), (bell + 0.018, 0.045), (bell - 0.015, 0.075), (bell * 0.80, 0.070), (bell * 0.70, 0.030), (bell * 0.68, -0.04)], 48)
        f.torus("brass", a + way * 0.030, way, bell * 0.685, 0.014, 44, 8)
        f.lathe("eye", a, a + way, [(bell * 0.675 * math.cos(t), -0.01 + bell * 0.52 * math.sin(t)) for t in np.linspace(0, math.pi / 2 - 0.02, 14)], 44)


def tower_rail():
    ring = [V((0.90 + 1.17 * math.cos(a), 0.60 * math.sin(a), 0)) for a in np.linspace(0, math.tau, 96, endpoint=False)]

    def deck(p):
        a, b = 4.0, 5.2
        for _ in range(20):
            m = (a + b) / 2
            a, b = (m, b) if sampled(p.x, m)[0][0] > p.y ** 2 else (a, m)
        return a
    f.tube("red", [p + UP * 5.42 for p in ring], 0.050, 14, closed=True)
    f.tube("red", [p + UP * 4.98 for p in ring], 0.032, 12, closed=True)
    for p in ring[::6]:
        foot = deck(p)
        f.rod("red", (p.x, p.y, foot - 0.05), (p.x, p.y, 5.42), 0.030, 12)
        f.lathe("red", (p.x, p.y, foot - 0.03), (p.x, p.y, foot + 0.05), [(0.075, 0), (0.07, 0.5), (0.03, 1)], 14)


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


def rudder():
    points = [(122, 271), (124, 300), (124, 340), (122, 368), (100, 371), (76, 370)]
    for low, high in ((366, 345), (343, 320), (318, 295), (293, 270)):
        points += [(66 - 6 * math.sin(math.pi * t) + 8 * (abs(2 * t - 1) ** 6), lerp(low, high, t)) for t in np.linspace(0.04, 0.96, 7)]
    points += [(78, 268), (100, 267)]
    with f.wall((0, 0, 0), (1, 0, 0), (0, 0, 1)):
        f.prism("rudder", [at(*p) for p in points], -0.075, 0.075, 0.045, 4)
    x, z = HINGE
    f.rod("brass", (x - 0.13, 0, z - 1.13), (x - 0.13, 0, z + 1.13), 0.040, 16)
    for dz in (-0.55, 0.62):
        f.box("white", (x - 0.07, 0, z + dz), (0.34, 0.16, 0.17), 0.03, 2)
        for y in (-0.082, 0.082):
            f.rod("brass", (x - 0.13, y * 0.9, z + dz), (x - 0.13, y * 1.25, z + dz), 0.035, 12)


def screws():
    x, y, z = SCREWS
    outline = [V(p) for p in closed_curve([(0.10, -0.05), (0.45, -0.07), (0.92, -0.10), (0.97, 0.02), (0.93, 0.27), (0.74, 0.45), (0.50, 0.43), (0.30, 0.24), (0.10, 0.07)], 7)]
    for s, name in ((1, "portscrew"), (-1, "starscrew")):
        hub = V((x, s * y, z))
        f.lathe("yellow", hub + FORE * 2.6, hub + FORE * 0.10, [(0.03, 0), (0.12, 0.10), (0.20, 0.30), (0.235, 0.52), (0.21, 0.8), (0.165, 1)], 32)
        f.lathe("brass", hub + FORE * 0.11, hub + FORE * 0.05, [(0.15, 0), (0.15, 1)], 28)
        f.lathe(name, hub + FORE * 0.07, hub - FORE * 0.26, [(0.15, 0), (0.17, 0.2), (0.165, 0.55), (0.12, 0.85), (0.03, 1)], 32)
        for k in range(3):
            with f.turned(hub, "X", 120 * k + 20):
                pitch = lambda r: 0.80 - 0.38 * r
                place = lambda p, d, s=s: V((p.y * math.sin(pitch(p.x)) + d * math.cos(pitch(p.x)) - 0.06, s * (p.y * math.cos(pitch(p.x)) - d * math.sin(pitch(p.x))), p.x))
                fin(name, outline, 0.034, place)


def fittings():
    for x in (8.0, -5.6):
        z = edge(x, True, 1.0)
        for s in SIDES:
            f.lathe("brass", (x, s * 0.26, z - 0.10), (x, s * 0.26, z + 0.20), [(0.055, 0), (0.045, 0.7), (0.070, 0.85), (0.05, 1)], 18)
        f.rod("brass", (x, -0.42, z + 0.10), (x, 0.42, z + 0.10), 0.026, 14)
    for line, mats in (([(6.75, z) for z in np.linspace(1.9, -1.55, 90)], ("gold",)), ([(-5.25, z) for z in np.linspace(2.2, -0.5, 80)], ("yellow",))):
        for s in SIDES:
            strip(mats[0], [(*p, s) for p in line], 0.030, 0.010, n=5)
            for aside in (-0.075, 0.075):
                studded(mats[0], line, s, aside, 0.17, 0.020)


VIEWS = {
    "side": ((0, -34, 2.2), (0, 0, 2.2), 52), "whole": ((20, -20, 6.5), (0.2, 0, 1.7), 46), "front": ((30, -1.5, 2.2), (0, 0, 2.4), 56), "stern": ((-19, 9, 4.5), (-4, 0, 1.4), 40), "tower": ((7.0, -8.5, 6.6), (0.8, 0, 4.6), 34), "port": ((6.8, -6.0, 2.2), (4.4, -2.0, 1.2), 36), "tail": ((-13.5, -7, 1.5), (-8.0, 0, 1.2), 34),
}
PARTS = (hull, bands, windscreen, panels, bow_lamps, portholes, flower, periscopes, tower_rail, rudder, screws, fittings)


def picture_it(names):
    assemble("yellowsub", PARTS, COLOURS, {})
    use_gpu(12)
    scene = bpy.context.scene
    scene.view_settings.view_transform = "AgX"
    scene.world = bpy.data.worlds.new("sky")
    scene.world.use_nodes = True
    scene.world.node_tree.nodes["Background"].inputs[0].default_value = (0.60, 0.72, 0.88, 1)
    scene.world.node_tree.nodes["Background"].inputs[1].default_value = 1.1
    bpy.data.materials["glass"].node_tree.nodes["Principled BSDF"].inputs["Alpha"].default_value = 0.18
    sun = bpy.data.objects.new("sun", bpy.data.lights.new("sun", "SUN"))
    sun.data.energy, sun.data.angle, sun.rotation_euler = 4, 0.01, (0.75, 0.45, 0.25)
    scene.collection.objects.link(sun)
    for name in names:
        look(f"ye-{name}", *VIEWS[name], (900, 570), 0.0)


if __name__ == "__main__":
    mode = sys.argv[sys.argv.index("--") + 1]
    if mode == "look":
        picture_it(sys.argv[sys.argv.index("--") + 2:] or list(VIEWS))
    else:
        room.walls = {}
        bake("yellowsub", PARTS, mode, {}, [], COLOURS, {}, clear=("glass",))
