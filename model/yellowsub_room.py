"""Builds the yellow submarine's cabin and writes /tmp/lv1/yellowsub-room-raw.glb and its light.
Run: blender -b --factory-startup --python yellowsub_room.py -- look|draft|final [views]"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from motoryacht_kit import *
from room_bake import assemble, bake, look
from yellowsub import FORE, SIDES, UP, hoop, lay, netted, subdivided, swell
from yellowsub_lines import AFTER, FLOOR, LINING, PORTS, PORT_R, WINDOW, breadth, clamp, closed_curve, edge, lerp, normal, skin

MINT, RED, ROYAL = (0.50, 0.62, 0.53), (0.60, 0.030, 0.014), (0.030, 0.065, 0.42)
COLOURS = {
    "paper": ((0.62, 0.38, 0.19), 0.8), "mint": (MINT, 0.38), "ceiling": (MINT, 0.42), "planks": ((0.70, 0.69, 0.64), 0.4), "white": ((0.78, 0.76, 0.69), 0.3), "gilt": ((0.72, 0.42, 0.045), 0.28), "orange": ((0.76, 0.14, 0.012), 0.3), "red": (RED, 0.25), "yellow": ((0.84, 0.50, 0.02), 0.25), "wheel": ((0.84, 0.54, 0.03), 0.22),
    "green": ((0.24, 0.46, 0.030), 0.28), "sky": ((0.10, 0.36, 0.72), 0.28), "royal": (ROYAL, 0.25), "lilac": ((0.38, 0.27, 0.66), 0.32), "pink": ((0.76, 0.10, 0.36), 0.28), "brass": ((0.66, 0.42, 0.13), 0.25, 0.4), "steel": ((0.42, 0.42, 0.41), 0.35, 0.4), "copper": ((0.55, 0.20, 0.09), 0.3, 0.3), "ball": ((0.030, 0.030, 0.032), 0.12), "throttle": ((0.030, 0.030, 0.032), 0.12), "ballast": ((0.030, 0.030, 0.032), 0.12),
    "flyred": (RED, 0.25), "flyyellow": ((0.84, 0.50, 0.02), 0.25), "flysky": ((0.10, 0.36, 0.72), 0.28), "flypink": ((0.76, 0.10, 0.36), 0.28), "conrod": ((0.84, 0.50, 0.02), 0.25), "slide": ((0.42, 0.42, 0.41), 0.35, 0.4), "moss": ((0.05, 0.25, 0.08), 0.3),
    "rubber": ((0.02, 0.02, 0.02), 0.7), "dark": ((0.03, 0.03, 0.033), 0.5), "facing": ((0.7, 0.66, 0.54), 0.3), "crystal": ((0.40, 0.55, 0.66), 0.03), "tube": ((0.10, 0.30, 0.10), 0.08), "ropered": (RED, 0.6), "ropegreen": ((0.04, 0.26, 0.07), 0.6), "ropegold": ((0.60, 0.24, 0.03), 0.6), "lamp": ((1.0, 0.80, 0.52), 0.4),
    "litGreen": ((0.05, 0.6, 0.15), 0.4), "litRed": ((0.7, 0.05, 0.02), 0.4), "litAmber": ((0.8, 0.4, 0.05), 0.4), "litBlue": ((0.05, 0.25, 0.8), 0.4),
}
BOW, SILL, WINDOW_R = WINDOW
WHEEL, LEVERS = V((5.28, 0, 0.38)), {"throttle": V((5.80, -0.98, 0.225)), "ballast": V((5.80, 0.98, 0.225))}
WHEEL_WAY = V((-0.86, 0, 0.51)).normalized()
CELLS = {"depth": (0, 0.5, 0.5, 1), "heading": (0.5, 0.5, 1, 1), "speed": (0, 0, 0.5, 0.5), "clock": (0.5, 0, 1, 0.5)}
CORNICE, HELM = 1.98, V((4.30, 0, 1.30))
FLYWHEEL, CRANK, ROD = V((0.72, 1.50, 0.62)), 0.23, 1.35
half_at = lambda x, z: breadth(x, z, LINING)
wallpoint = lambda x, z, s, off=0.0: V(skin(x, z, s, -off, LINING))


def hung(x, z, s, off=0.0):
    """a frame against the wall as seen from inside: local x to the right, y up, z into the room"""
    n = -V(normal(x, z, s, LINING))
    up = (UP - n * UP.dot(n)).normalized()
    return f.wall(wallpoint(x, z, s, off), up.cross(n), up)


def ball(mat, at, r, n=18, sides=28):
    at = V(at)
    f.lathe(mat, at, at + UP, [(r * math.sin(a), -r * math.cos(a)) for a in np.linspace(0.04, math.pi - 0.04, n)], sides)


def pipe(points, r, mat="mint", collars=True, bend=2.1):
    """a run of pipe with swept elbows and bolted collars"""
    points = [V(p) for p in points]
    path, joints = [points[0]], []
    for a, p, b in zip(points, points[1:], points[2:]):
        u, v = (a - p).normalized(), (b - p).normalized()
        half = math.acos(clamp(u.dot(v), -1, 1)) / 2
        if half > 1.52:
            continue
        cut = min(bend * r / math.tan(half), 0.45 * (a - p).length, 0.45 * (b - p).length)
        radius = cut * math.tan(half)
        c = p + (u + v).normalized() * (radius / math.sin(half))
        s, e = p + u * cut - c, p + v * cut - c
        sweep = s.angle(e)
        path += [c + (s * math.sin(sweep * (1 - t)) + e * math.sin(sweep * t)) / math.sin(sweep) for t in np.linspace(0, 1, 9)]
        joints += [(p + u * cut, u), (p + v * cut, v)]
    path.append(points[-1])
    f.tube(mat, path, r, 20)
    if collars:
        joints += [(points[0], (points[1] - points[0]).normalized()), (points[-1], (points[-2] - points[-1]).normalized())]
        for a, b in zip(points, points[1:]):
            if (b - a).length > 1.7:
                joints.append((a.lerp(b, 0.5), (b - a).normalized()))
        for p, way in joints:
            f.lathe(mat, p - way * r * 0.10, p + way * r * 0.50, [(r, 0), (r * 1.30, 0.04), (r * 1.34, 0.15), (r * 1.34, 0.42), (r * 1.08, 0.46), (r * 1.08, 0.54), (r * 1.34, 0.58), (r * 1.34, 0.85), (r * 1.30, 0.96), (r, 1)], 24)


def valve(at, way, mat="sky", r=0.12):
    at, way = V(at), V(way).normalized()
    f.lathe("mint", at, at + way * 0.20, [(0.055, 0), (0.05, 0.4), (0.028, 0.5), (0.022, 1)], 20)
    hub = at + way * 0.20
    f.torus(mat, hub, way, r, 0.018, 36, 12)
    side = way.orthogonal().normalized()
    for k in range(4):
        v = side * math.cos(k * math.pi / 2) + way.cross(side) * math.sin(k * math.pi / 2)
        f.rod(mat, hub, hub + v * r, 0.010, 10)
    ball(mat, hub, 0.028, 10, 16)


def gauge(at, right, up, r=0.10, hand=0.8):
    with f.wall(at, right, up):
        hoop("mint", (0, 0, 0), (0, 0, 1), [(r * 0.7, -0.05), (r + 0.020, -0.03), (r + 0.024, 0.025), (r + 0.008, 0.038), (r, 0.020)], 36)
        f.lathe("white", (0, 0, -0.02), (0, 0, 0.012), [(r, 0), (r, 1)], 36)
        for k in range(9):
            a = -0.7 + k * 0.57
            f.rod("dark", (r * 0.72 * math.cos(a), r * 0.72 * math.sin(a), 0.0128), (r * 0.90 * math.cos(a), r * 0.90 * math.sin(a), 0.0128), 0.0035, 6)
        f.rod("red", (-r * 0.15 * math.cos(hand), -r * 0.15 * math.sin(hand), 0.018), (r * 0.72 * math.cos(hand), r * 0.72 * math.sin(hand), 0.018), 0.005, 8)
        ball("dark", (0, 0, 0.018), 0.012, 8, 12)


def facing(mat, outline, way):
    """a flat plate seen from the side `way` points to"""
    middle = sum(outline, V((0, 0, 0))) / len(outline)
    turns = sum(((p - middle).cross(q - middle) for p, q in zip(outline, outline[1:] + outline[:1])), V((0, 0, 0)))
    f.add(mat, outline if turns.dot(way) > 0 else outline[::-1], [list(range(len(outline)))])


def outline_at(x, count=60):
    """the inside of the hull cut square across, from the floor on one side over to the other"""
    top = edge(x, True, 1.0, LINING)
    heights = [top - (top - FLOOR) * (1 - t) ** 2 for t in np.linspace(0, 1, count)]
    side = [V((x, half_at(x, z), z)) for z in heights]
    return side + [V((p.x, -p.y, p.z)) for p in side[::-1]]


def bulkhead(x, way, hole=0.0, z=0.6):
    def reach(a):
        low, high = 0.0, 6.0
        for _ in range(24):
            m = (low + high) / 2
            y, h = m * math.cos(a), z + m * math.sin(a)
            low, high = (m, high) if h > FLOOR and abs(y) < half_at(x, h) else (low, m)
        return low
    turns = np.linspace(0, math.tau, 160, endpoint=False)
    far = [reach(a) for a in turns]
    sheet("paper", [[V((x, lerp(hole, r, t) * math.cos(a), z + lerp(hole, r, t) * math.sin(a))) for a, r in zip(turns, far)] for t in (0.001, 0.35, 0.7, 1)], (x - way, 0, z), closed=True)


def lining():
    verts, faces, middle = netted((-3.5, -2.95, -0.75), (7.7, 2.95, 5.0), 0.060, LINING)
    x, z = middle[:, 0], middle[:, 2]
    keep = (x > AFTER - 0.02) & (x < BOW + 0.02) & (z > FLOOR - 0.05)
    for px, pz in PORTS:
        for s in SIDES:
            keep &= np.linalg.norm(middle - np.array([px, s * half_at(px, pz), pz]), axis=1) > PORT_R + 0.060
    high = z > CORNICE
    lay("paper", verts, faces[keep & ~high][:, ::-1])
    lay("ceiling", verts, faces[keep & high][:, ::-1])
    bulkhead(BOW, -1, WINDOW_R + 0.02, SILL)
    bulkhead(AFTER, 1)
    for x in (BOW - 0.05, AFTER + 0.05):
        f.tube("mint", outline_at(x), 0.065, 12)
    for s in SIDES:
        f.tube("mint", [wallpoint(x, CORNICE, s, 0.0) for x in np.linspace(AFTER, BOW, 90)], 0.055, 14)
        f.tube("white", [wallpoint(x, FLOOR + 0.05, s, 0.0) for x in np.linspace(AFTER, BOW, 90)], 0.060, 12)
        for x in np.arange(AFTER + 0.2, BOW - 0.1, 0.22):
            p = wallpoint(x, CORNICE, s, 0.052)
            f.lathe("mint", p, p - V(normal(x, CORNICE, s, LINING)) * 0.014, [(0.018, 0), (0.014, 0.7), (0.004, 1)], 8)
    xs = np.linspace(BOW, AFTER, 70)
    side = [V((x, half_at(x, FLOOR))) for x in xs]
    flat("planks", side + [V((p.x, -p.y)) for p in side[::-1]], FLOOR)


def screwed(r, count, z, size, mat="mint"):
    """slotted screws round a flange"""
    for k in range(count):
        a = math.tau * (k + 0.5) / count
        with f.turned((r * math.cos(a), r * math.sin(a), z), "Z", 57 * k % 180):
            f.lathe(mat, (0, 0, -0.004), (0, 0, size * 0.35), [(size, 0), (size * 0.92, 0.7), (size * 0.6, 1)], 16)
            f.box("dark", (0, 0, size * 0.35), (size * 1.6, size * 0.24, size * 0.10), 0.001, 1)


def settled(x, z, s, r, high, sides=72):
    """a ring round a port, lying on the curved wall"""
    n = -V(normal(x, z, s, LINING))
    rise = (UP - n * UP.dot(n)).normalized().z
    return [wallpoint(x + r * math.cos(a), z + r * math.sin(a) * rise, s, high) for a in np.linspace(0, math.tau, sides, endpoint=False)]


def ports():
    for x, z in PORTS:
        for s in SIDES:
            r, outside = PORT_R, wallpoint(x, z, s, -1.0)
            plating = (breadth(x, z) - half_at(x, z)) * abs(normal(x, z, s, LINING)[1])
            n = wallpoint(x, z, s, 1.0) - wallpoint(x, z, s, 0.0)
            up = (UP - n * UP.dot(n)).normalized()
            along = V((1, 0, 0)) - n * n.x
            glazed = [wallpoint(x, z, s, -plating) + (along * math.cos(a) + up * math.sin(a)) * (r - 0.012) for a in np.linspace(0, math.tau, 72, endpoint=False)]
            sheet("orange", [settled(x, z, s, r + 0.035, 0.020), settled(x, z, s, r + 0.012, 0.004), settled(x, z, s, r - 0.004, -0.030), glazed], wallpoint(x, z, s, -0.08), flip=True, closed=True)
            sheet("gilt", [settled(x, z, s, r + off, high) for off, high in ((0.110, -0.03), (0.110, 0.024), (0.106, 0.034), (0.098, 0.040), (0.034, 0.042), (0.020, 0.037), (0.010, 0.026), (0.004, -0.01))], outside, closed=True)
            for k in range(12):
                a = math.tau * (k + 0.5) / 12
                with hung(x + (r + 0.066) * math.cos(a), z + (r + 0.066) * math.sin(a) * up.z, s, 0.041):
                    with f.turned((0, 0, 0), "Z", 57 * k % 180):
                        size = 0.019
                        f.lathe("mint", (0, 0, -0.004), (0, 0, size * 0.35), [(size, 0), (size * 0.92, 0.7), (size * 0.6, 1)], 16)
                        f.box("dark", (0, 0, size * 0.35), (size * 1.6, size * 0.24, size * 0.10), 0.001, 1)
    with f.wall((BOW, 0, SILL), (0, -1, 0), UP):
        r = WINDOW_R
        hoop("orange", (0, 0, 0), (0, 0, 1), [(r + 0.05, 0.03), (r + 0.01, 0.0), (r - 0.05, -0.12), (r - 0.06, -0.26)], 112)
        hoop("gilt", (0, 0, 0), (0, 0, 1), [(r + 0.225, -0.02), (r + 0.225, 0.050), (r + 0.205, 0.068), (r + 0.045, 0.070), (r + 0.020, 0.045), (r + 0.012, -0.01)], 112)
        screwed(r + 0.130, 20, 0.069, 0.036)
        f.torus("rubber", (0, 0, -0.17), (0, 0, 1), r - 0.050, 0.020, 96, 10)
        f.lathe("glass", (0, 0, -0.18), (0, 0, -0.176), [(r - 0.05, 0), (r - 0.05, 1)], 96)


brim = lambda y: 5.72 - 0.62 * (y / 1.75) ** 2
DESK = [(0.12, FLOOR), (0.12, -0.08), (0.02, 0.0), (-0.02, 0.05), (-0.02, 0.10), (0.02, 0.13), (0.55, 0.27), (0.62, 0.275), (0.70, 0.25), (0.74, 0.20), (0.76, FLOOR)]


def console():
    ys = np.linspace(-1.95, 1.95, 64)
    sheet("mint", [[V((brim(y) + dx, y, z)) for y in ys] for dx, z in DESK], (8.5, 0, -3))
    for end in (ys[0], ys[-1]):
        facing("mint", [V((brim(end) + dx, end, z)) for dx, z in DESK], V((0, end, 0)))
    f.tube("mint", [V((brim(y) - 0.022, y, 0.075)) for y in ys], 0.034, 14)
    f.tube("white", [V((brim(y) + 0.10, y, FLOOR + 0.05)) for y in ys], 0.055, 14)
    for y in np.linspace(-1.5, 1.5, 6):
        x = brim(y) + 0.115
        way = V((-1, -2 * 0.62 * y / 1.75 ** 2, 0)).normalized()
        with f.wall((x, y, -0.20), UP.cross(way), UP):
            f.surround("mint", (0, 0, 0), 0.40, 0.17, 0.06, [(0, -0.01), (0, 0.012), (0.012, 0.018), (0.024, 0.010), (0.024, -0.01)], 6)
            for k in range(4):
                f.box("dark", (0, -0.055 + 0.037 * k, 0.004), (0.30, 0.012, 0.006), 0.002, 1)


desk_at = lambda x, y: 0.13 + (x - brim(y) - 0.02) * 0.14 / 0.53
cowl = lambda y: brim(y) + 0.62


def on_desk(y, back):
    """a frame lying on the console's slope: local y climbs it, local z stands off it"""
    slope = V((0.53, 0, 0.14)).normalized()
    return f.wall((brim(y) + 0.02 + slope.x * back, y, 0.13 + slope.z * back), (0, -1, 0), slope)


def printed(cell, r):
    a, b, c, d = CELLS[cell]
    around = [(math.cos(t), math.sin(t)) for t in np.linspace(0, math.tau, 56, endpoint=False)]
    f.add("facing", [V((r * p, r * q, 0.014)) for p, q in around], [list(range(56))], [[((a + c) / 2 + 0.247 * p, (b + d) / 2 + 0.247 * q) for p, q in around]])


def dial_pod(cell, y, r, high=0.19):
    x = brim(y) + 0.42
    p = V((x, y, 0.25 + high))
    way = (HELM - p).normalized()
    right = UP.cross(way).normalized()
    f.lathe("mint", (x, y, 0.20), (x, y, 0.27), [(0.13, 0), (0.12, 0.6), (0.06, 1)], 28)
    f.rod("mint", (x, y, 0.20), p - way * 0.06, 0.045, 20)
    with f.wall(p, right, way.cross(right)):
        hoop("mint", (0, 0, 0), (0, 0, 1), [(0.0002, -0.135), (0.05, -0.13), (0.13, -0.10), (r + 0.030, -0.03), (r + 0.045, 0.0), (r + 0.045, 0.030), (r + 0.020, 0.048), (r + 0.002, 0.040), (r - 0.004, 0.012)], 52)
        printed(cell, r)


def knob_panel(y, back, cols, rows, mats, turn=0.0):
    pitch = 0.062
    with on_desk(y, back):
        with f.turned((0, 0, 0), "Z", turn):
            f.box("pink", (0, 0, 0.006), (cols * pitch + 0.03, rows * pitch + 0.03, 0.018), 0.008, 2)
            for i in range(cols):
                for j in range(rows):
                    p = V(((i - (cols - 1) / 2) * pitch, (j - (rows - 1) / 2) * pitch, 0.014))
                    f.lathe("white", p, p + UP * 0.020, [(0.024, 0), (0.021, 0.8), (0.016, 1)], 16)
                    f.lathe(mats[(i * 5 + j * 3) % len(mats)], p + UP * 0.018, p + UP * 0.042, [(0.015, 0), (0.016, 0.6), (0.010, 1)], 14)


def ball_lever(foot, way, long, r):
    foot, way = V(foot), V(way).normalized()
    end = foot + way * long
    f.lathe("mint", foot - way * 0.03, foot + way * 0.06, [(0.062, 0), (0.060, 0.5), (0.035, 1)], 20)
    f.lathe("steel", foot, end, [(0.030, 0), (0.026, 0.3), (0.016, 0.7), (0.024, 1)], 16)
    ball("ball", end, r)


def controls():
    for cell, y, r in (("speed", -0.50, 0.150), ("heading", 0.0, 0.175), ("depth", 0.50, 0.150)):
        dial_pod(cell, y, r)
    for name, at in LEVERS.items():
        slope = V((0.53, 0, 0.14)).normalized()
        with f.wall((at.x, at.y, desk_at(at.x, at.y)), slope, V((-slope.z, 0, slope.x))):
            f.box("mint", (0, 0.004, 0), (0.50, 0.036, 0.20), 0.012, 2)
            f.box("dark", (0, 0.024, 0), (0.36, 0.006, 0.060), 0.002, 1)
            for u in (-0.215, 0.215):
                for w in (-0.070, 0.070):
                    f.lathe("steel", (u, 0.020, w), (u, 0.030, w), [(0.014, 0), (0.012, 0.6), (0.006, 1)], 14)
            for t in (-0.050, 0.050):
                outline = rounded([(0.19, 0.0, 0.01), (0.19, 0.045, 0.02), (0.11, 0.135, 0.06), (-0.11, 0.135, 0.06), (-0.19, 0.045, 0.02), (-0.19, 0.0, 0.01)], 5)
                with f.turned((0, 0, t)):
                    f.prism("mint", [(p.x, p.y) for p in outline], -0.012, 0.012, 0.004, 2)
        f.rod("steel", at + V((0, -0.075, 0)), at + V((0, 0.075, 0)), 0.014, 16)
        f.lathe(name, at, at + UP * 0.30, [(0.030, 0), (0.024, 0.4), (0.018, 0.8), (0.026, 1)], 18)
        ball(name, at + UP * 0.36, 0.090, 20, 32)
    knob_panel(-1.38, 0.24, 3, 5, ("red", "white", "sky", "lilac", "orange"))
    knob_panel(1.40, 0.24, 4, 4, ("sky", "red", "white", "orange", "lilac"))
    knob_panel(0.27, 0.10, 3, 2, ("red", "white", "sky"))
    knob_panel(-0.27, 0.10, 3, 2, ("orange", "white", "lilac"))
    for side, y0 in ((1, 0.70), (-1, -0.70)):
        for k in range(3):
            with on_desk(y0, 0.13 + 0.12 * k):
                f.lathe("gilt", (0, 0, 0), (0, 0, 0.075), [(0.044, 0), (0.046, 0.25), (0.030, 0.55), (0.022, 0.85), (0.010, 1)], 22)
                f.lathe("steel", (0, 0, -0.004), (0, 0, 0.014), [(0.056, 0), (0.052, 1)], 22)
    for y, mats in ((-1.68, ("litGreen", "litAmber", "litRed")), (1.72, ("litBlue", "litGreen", "litAmber"))):
        for k, mat in enumerate(mats):
            with on_desk(y, 0.14 + 0.11 * k):
                f.lathe("white", (0, 0, -0.005), (0, 0, 0.018), [(0.040, 0), (0.038, 0.6), (0.030, 1), (0.026, 0.8)], 24)
                ball(mat, (0, 0, 0.010), 0.026, 10, 18)
    for y, way, long, r in ((1.16, (-0.15, 0.06, 1), 0.22, 0.085), (1.40, (-0.40, -0.04, 1), 0.30, 0.100), (1.65, (-0.20, -0.08, 1), 0.20, 0.078), (-1.17, (-0.20, -0.06, 1), 0.24, 0.092), (-1.44, (-0.45, 0.05, 1), 0.28, 0.080)):
        ball_lever((cowl(y), y, 0.44), way, long, r)
    for s in SIDES:
        rows = []
        for t in np.linspace(0, 1, 24):
            y = s * lerp(0.92, 1.80, t)
            x, swell_ = cowl(y), 0.115 * min(1, 0.80 + 4 * min(t, 1 - t))
            rows.append([V((x + swell_ * math.cos(a), y, 0.255 + 1.7 * swell_ * max(math.sin(a), -0.2))) for a in np.linspace(-0.4, math.pi + 0.4, 18)])
        sheet("mint", rows, (6.0, s * 1.36, 0.1))
        for ring in (rows[0], rows[-1]):
            facing("mint", ring, V((0, ring[0].y - s * 1.36, 0)))


def helm():
    n, right = WHEEL_WAY, V((0, -1, 0))
    f.lathe("mint", WHEEL - n * 0.55, WHEEL - n * 0.02, [(0.10, 0), (0.09, 0.4), (0.055, 0.7), (0.05, 1)], 26)
    with f.wall(WHEEL, right, n.cross(right)):
        f.torus("wheel", (0, 0, 0.02), (0, 0, 1), 0.285, 0.036, 72, 20)
        f.lathe("wheel", (0, 0, -0.04), (0, 0, 0.055), [(0.080, 0), (0.088, 0.3), (0.080, 0.75), (0.045, 1)], 36)
        for a in (math.pi / 2, math.pi * 7 / 6, math.pi * 11 / 6):
            swell("wheel", [V((r * math.cos(a), r * math.sin(a), 0.02 - 0.03 * math.sin(math.pi * r / 0.285))) for r in np.linspace(0.04, 0.285, 9)], [0.030, 0.028, 0.025, 0.022, 0.021, 0.021, 0.022, 0.025, 0.029], 16)


def cabinets():
    """the screens either side of the bow window"""
    for s in SIDES:
        x, y = 6.86, s * 1.60
        f.box("mint", (x + 0.12, y, 0.40), (0.42, 0.46, 1.50), 0.06, 4)
        way = V((-0.86, -s * 0.42, 0.16)).normalized()
        right = UP.cross(way).normalized()
        with f.wall(V((x - 0.22, y - s * 0.10, 0.92)), right, way.cross(right)):
            f.box("mint", (0, 0, -0.10), (0.50, 0.52, 0.38), 0.06, 4)
            f.surround("white", (0, 0.05, 0.09), 0.36, 0.28, 0.07, [(-0.02, 0.0), (0.0, 0.020), (0.025, 0.018), (0.032, -0.01)], 8)
            f.box("tube", (0, 0.05, 0.075), (0.36, 0.28, 0.05), 0.024, 4)
            for k in range(4):
                f.lathe(("red", "white", "sky", "white")[k], (-0.15 + 0.10 * k, -0.18, 0.08), (-0.15 + 0.10 * k, -0.18, 0.125), [(0.028, 0), (0.026, 0.7), (0.016, 1)], 18)


def pipework():
    for s in SIDES:
        for z, off, r, x0, x1 in ((2.22, 0.10, 0.075, 6.9, AFTER), (2.46, 0.09, 0.055, 6.2, 2.7), (1.93, 0.075, 0.032, 6.55, AFTER)):
            line = [wallpoint(x, z, s, off) for x in np.linspace(x0, x1, 7)]
            pipe(line, r)
        drop = lambda x, low, high, off: [wallpoint(x, z, s, off) for z in np.linspace(high, low, 6)]
        for x, r, off, low in ((2.36, 0.085, 0.13, FLOOR), (2.60, 0.045, 0.09, FLOOR), (6.48, 0.060, 0.10, 0.2), (-1.78, 0.075, 0.12, FLOOR)):
            line = drop(x, low, 2.18, off)
            f.tube("mint", line, r, 18)
            for p, q in ((line[0], line[1]), (line[2], line[3]), (line[-1] + (line[-2] - line[-1]) * 0.1, line[-2])):
                way = (q - p).normalized()
                f.lathe("mint", p - way * 0.03, p + way * 0.06, [(r, 0), (r * 1.35, 0.05), (r * 1.35, 0.42), (r * 1.1, 0.46), (r * 1.1, 0.54), (r * 1.35, 0.58), (r * 1.35, 0.95), (r, 1)], 22)
        p = wallpoint(2.36, 0.95, s, 0.20)
        valve(p, -V(normal(2.36, 0.95, s, LINING)), "sky" if s > 0 else "red", 0.13)
        run = [wallpoint(x, 0.76, s, 0.07) for x in np.linspace(2.6, 6.5, 9)]
        f.tube("mint", run, 0.040, 16)
        low = [wallpoint(x, 0.52, s, 0.09) for x in np.linspace(2.6, 6.4, 9)]
        f.tube("mint", low, 0.060, 18)
        for x in (3.3, 4.3, 5.0):
            a, b = wallpoint(x - 0.05, 0.52, s, 0.09), wallpoint(x + 0.05, 0.52, s, 0.09)
            f.lathe("mint", a, b, [(0.06, 0), (0.085, 0.05), (0.085, 0.42), (0.068, 0.46), (0.068, 0.54), (0.085, 0.58), (0.085, 0.95), (0.06, 1)], 22)
        q = wallpoint(3.55, 0.76, s, 0.10)
        valve(q, -V(normal(3.55, 0.76, s, LINING)), "red" if s > 0 else "sky", 0.085)
        with hung(4.50, 0.22, s, 0.03):
            f.box("mint", (0, 0, 0.0), (0.95, 0.40, 0.12), 0.03, 4)
            for k in range(6):
                f.box("white", (-0.35 + 0.14 * k, 0.09, 0.065), (0.085, 0.11, 0.02), 0.006, 2)
                f.box("dark", (-0.35 + 0.14 * k, 0.09 + (0.02 if k % 3 else -0.02), 0.080), (0.030, 0.050, 0.026), 0.005, 2)
            for k in range(3):
                f.torus("steel", (-0.28 + 0.28 * k, -0.09, 0.075), (0, 0, 1), 0.050, 0.012, 24, 8)
                f.lathe("ball", (-0.28 + 0.28 * k, -0.09, 0.05), (-0.28 + 0.28 * k, -0.09, 0.10), [(0.032, 0), (0.028, 0.6), (0.016, 1)], 18)
    for x in np.arange(-2.3, 2.0, 0.40):
        if abs(x - FLYWHEEL.x) < 0.80:
            continue
        f.tube("mint", [wallpoint(x, z, 1, off) for z, off in ((1.68, 0.09), (1.35, 0.09), (1.18, 0.085), (1.06, 0.05), (1.00, -0.02))], 0.040, 16)
        p, q = wallpoint(x, 1.30, 1, 0.088), wallpoint(x, 1.24, 1, 0.087)
        f.lathe("mint", p, q, [(0.04, 0), (0.056, 0.1), (0.056, 0.9), (0.04, 1)], 20)
    pipe([wallpoint(2.2, 1.68, 1, 0.10), wallpoint(-2.75, 1.68, 1, 0.10)], 0.085)
    pipe([wallpoint(2.15, 1.84, 1, 0.08), wallpoint(-2.75, 1.84, 1, 0.08)], 0.036)
    for x in (4.95, 3.75):
        gauge((x, 0.0, edge(x, True, 1.0, LINING) - 0.24), (0, -1, 0), V((0.45, 0, 1)), 0.12, 0.6 + x)
        f.rod("mint", (x + 0.05, 0, edge(x, True, 1.0, LINING) + 0.02), (x + 0.03, 0, edge(x, True, 1.0, LINING) - 0.22), 0.026, 14)


def clock():
    with hung(1.05, 1.28, -1, 0.17):
        f.box("gilt", (0, 0, -0.05), (1.28, 1.08, 0.12), 0.05, 4)
        f.box("lilac", (0, 0, 0.004), (1.16, 0.96, 0.045), 0.03, 4)
        with f.turned((-0.09, 0.04, 0.026)):
            r = 0.30
            hoop("moss", (0, 0, 0), (0, 0, 1), [(r + 0.135, 0.0), (r + 0.130, 0.030), (r + 0.075, 0.036), (r + 0.070, 0.02)], 72)
            hoop("red", (0, 0, 0), (0, 0, 1), [(r + 0.075, 0.0), (r + 0.072, 0.045), (r + 0.035, 0.050), (r + 0.030, 0.02)], 72)
            hoop("gilt", (0, 0, 0), (0, 0, 1), [(r + 0.036, 0.0), (r + 0.033, 0.040), (r + 0.004, 0.036), (r - 0.002, 0.008)], 72)
            printed("clock", r)
        for y, size in ((0.10, 0.055), (-0.10, 0.065)):
            f.lathe("copper", (0.46, y, 0.02), (0.46, y, 0.075), [(size, 0), (size * 0.97, 0.6), (size * 0.75, 1), (size * 0.3, 0.8)], 28)
        for x, size, mat in ((-0.44, 0.028, "pink"), (-0.35, 0.036, "pink"), (-0.26, 0.016, "gilt")):
            f.lathe(mat, (x, -0.40, 0.02), (x, -0.40, 0.055), [(size, 0), (size * 0.95, 0.6), (size * 0.6, 1)], 20)
        f.rod("gilt", (-0.52, -0.38, 0.04), (-0.49, -0.24, 0.10), 0.013, 12)
        ball("gilt", (-0.49, -0.24, 0.10), 0.034, 12, 18)
        f.tube("gilt", [V((-0.12, -0.43, 0.02)), V((-0.12, -0.415, 0.06)), V((0.20, -0.415, 0.06)), V((0.20, -0.43, 0.02))], 0.012, 12)
        for x in (-0.45, 0.45):
            for y in (-0.40, 0.40):
                f.rod("mint", (x, y, -0.20), (x, y, -0.06), 0.040, 16)
    pipe([wallpoint(1.62, 0.85, -1, 0.12), wallpoint(1.62, 1.05, -1, 0.30), wallpoint(2.05, 1.05, -1, 0.30), wallpoint(2.05, 1.80, -1, 0.13)], 0.045)


def engine():
    """the green, blue and red steam engine"""
    w = FLYWHEEL
    with f.wall((w.x, w.y, w.z), (1, 0, 0), UP):
        for k in range(8):
            a = math.tau * k / 8
            at = lambda r: V((r * math.cos(a), r * math.sin(a), 0))
            f.lathe("flyyellow", at(0.08), at(0.66), [(0.040, 0), (0.030, 0.3), (0.026, 0.7), (0.040, 1)], 14)
    c = lambda y: V((w.x, w.y + y, w.z))
    hoop("flyred", c(-0.07), c(0.07), [(0.70, 0), (0.86, 0), (0.885, 0.1), (0.885, 0.9), (0.86, 1), (0.70, 1), (0.70, 0)], 96)
    hoop("flysky", c(-0.05), c(0.05), [(0.65, 0), (0.705, 0), (0.705, 1), (0.65, 1), (0.65, 0)], 88)
    f.lathe("flyyellow", c(-0.10), c(0.10), [(0.10, 0), (0.12, 0.2), (0.12, 0.8), (0.10, 1)], 32)
    f.rod("flyyellow", c(-0.50), c(0.32), 0.045, 20)
    face = 1.06
    f.lathe("flypink", (w.x, face + 0.05, w.z), (w.x, face - 0.01, w.z), [(0.15, 0), (0.15, 0.9), (0.13, 1)], 36)
    with f.wall((w.x, face + 0.02, w.z), (1, 0, 0), UP):
        web = rounded([(-0.09, -0.10, 0.06), (0.32, -0.085, 0.07), (0.32, 0.085, 0.07), (-0.09, 0.10, 0.06)], 6)
        f.prism("flypink", [(p.x, p.y) for p in web], -0.012, 0.025, 0.006, 2)
    pin = V((w.x + CRANK, face, w.z))
    f.rod("flyyellow", pin + V((0, 0.02, 0)), pin - V((0, 0.13, 0)), 0.035, 18)
    head = pin - FORE * ROD
    y = face - 0.075
    f.lathe("conrod", (pin.x, y + 0.035, pin.z), (pin.x, y - 0.035, pin.z), [(0.070, 0), (0.082, 0.15), (0.082, 0.85), (0.070, 1)], 28)
    f.lathe("conrod", (head.x, y + 0.030, head.z), (head.x, y - 0.030, head.z), [(0.050, 0), (0.060, 0.15), (0.060, 0.85), (0.050, 1)], 24)
    f.lathe("conrod", (head.x + 0.04, y, head.z), (pin.x - 0.06, y, pin.z), [(0.026, 0), (0.030, 0.2), (0.042, 0.8), (0.046, 1)], 16)
    f.box("slide", (head.x, y + 0.045, head.z), (0.17, 0.05, 0.15), 0.015, 2)
    f.rod("slide", (head.x - 0.05, y + 0.045, head.z), (head.x - 0.82, y + 0.045, head.z), 0.026, 16)
    cx = head.x - CRANK * 2 - 0.55
    cy = y + 0.045
    f.lathe("yellow", (cx - 0.36, cy, w.z), (cx + 0.26, cy, w.z), [(0.08, -0.05), (0.17, 0), (0.17, 1), (0.08, 1.04)], 36)
    for x in (cx - 0.34, cx + 0.24):
        f.lathe("yellow", (x - 0.03, cy, w.z), (x + 0.03, cy, w.z), [(0.21, 0), (0.215, 0.2), (0.215, 0.8), (0.21, 1)], 36)
        for k in range(8):
            a = math.tau * k / 8
            f.rod("red", (x - 0.045, cy + 0.192 * math.cos(a), w.z + 0.192 * math.sin(a)), (x + 0.045, cy + 0.192 * math.cos(a), w.z + 0.192 * math.sin(a)), 0.014, 8)
    x0, x1 = cx - 0.45, w.x + 0.62
    for yy in (1.16, 1.86):
        with f.wall((0, yy, 0), (1, 0, 0), UP):
            floor_ = FLOOR + 0.06
            outline = rounded([(x0, 0.40, 0.03), (x0, 0.28, 0.05), (x0 + 0.20, 0.24, 0.10), (x0 + 0.34, floor_, 0.03), (x0 + 0.78, floor_, 0.03), (x0 + 0.90, 0.22, 0.10), (w.x - 0.42, 0.20, 0.10), (w.x - 0.30, floor_, 0.03), (w.x + 0.30, floor_, 0.03), (w.x + 0.42, 0.22, 0.10), (x1, 0.28, 0.05), (x1, 0.40, 0.03), (w.x + 0.24, 0.42, 0.06), (w.x + 0.13, 0.76, 0.05), (w.x - 0.13, 0.76, 0.05), (w.x - 0.24, 0.42, 0.06)], 5)
            f.prism("green", [(p.x, p.y) for p in outline], -0.035, 0.035, 0.012, 2)
        f.box("pink", ((x0 + w.x - 0.27) / 2, yy, 0.415), (w.x - 0.27 - x0, 0.13, 0.035), 0.012, 2)
        f.box("red", ((x1 + w.x + 0.27) / 2, yy, 0.415), (x1 - w.x - 0.27, 0.13, 0.035), 0.012, 2)
        f.lathe("yellow", (w.x, yy - 0.055, w.z), (w.x, yy + 0.055, w.z), [(0.10, 0), (0.11, 0.2), (0.11, 0.8), (0.10, 1)], 28)
        for x in (x0 + 0.44, x0 + 0.68, w.x - 0.20, w.x + 0.20):
            f.lathe("red", (x, yy - 0.05, FLOOR + 0.16), (x, yy + 0.05, FLOOR + 0.16), [(0.035, 0), (0.042, 0.1), (0.042, 0.9), (0.035, 1)], 16)
    for x in (x0 + 0.1, x0 + 1.0, w.x + 0.52):
        f.rod("green", (x, 1.16, 0.33), (x, 1.86, 0.33), 0.035, 14)
    f.box("sky", ((x0 + x1) / 2, 1.50, FLOOR + 0.035), (x1 - x0 + 0.1, 1.0, 0.07), 0.02, 2)
    b, plump = V((x0 + 0.72, 1.47, 0.86)), 0.81
    for x in (-0.36, 0.34):
        f.box("green", (b.x + x, b.y, (FLOOR + 0.05 + 0.64) / 2), (0.12, 0.34, 0.64 - FLOOR - 0.05), 0.015, 2)
    f.lathe("sky", b - FORE * 0.62, b + FORE * 0.58, [(plump * r, z) for r, z in ((0.05, -0.05), (0.22, -0.035), (0.32, 0.015), (0.345, 0.05), (0.345, 0.95), (0.32, 0.985), (0.22, 1.035), (0.05, 1.05))], 56)
    for x in (-0.50, -0.42, 0.40, 0.48):
        hoop("moss" if x in (-0.50, 0.48) else "yellow", b + FORE * (x - 0.022), b + FORE * (x + 0.022), [(plump * r, z) for r, z in ((0.34, 0), (0.358, 0.1), (0.358, 0.9), (0.34, 1))], 56)
    s = b + V((0, -0.13, 0.22))
    f.lathe("sky", s, s + UP * 0.14, [(0.15, 0), (0.12, 0.5), (0.105, 1)], 36)
    f.lathe("red", s + UP * 0.13, s + UP * 0.18, [(0.14, 0), (0.145, 0.2), (0.145, 0.8), (0.14, 1)], 36)
    f.lathe("pink", s + UP * 0.18, s + UP * 0.25, [(0.10, 0), (0.11, 0.5), (0.10, 1)], 36)
    f.lathe("yellow", s + UP * 0.25, s + UP * 0.29, [(0.125, 0), (0.13, 0.2), (0.13, 0.8), (0.125, 1)], 36)
    pipe([s + UP * 0.28, V((s.x, s.y - 0.04, 1.62)), wallpoint(s.x, 1.74, 1, -0.02)], 0.07, "sky")
    f.rod("red", b + V((0.40, -0.16, 0.18)), b + V((0.40, -0.16, 0.52)), 0.022, 12)
    ball("red", b + V((0.40, -0.16, 0.54)), 0.045, 12, 18)
    pipe([V((cx, cy, w.z + 0.16)), V((cx, cy, w.z + 0.42)), V((cx, b.y - 0.19, w.z + 0.42))], 0.035, "copper")


def pillar():
    """the blue and pink column"""
    x, y = -0.55, -1.30
    at = lambda a, b: ((x, y, a), (x, y, b))
    f.lathe("royal", *at(FLOOR, FLOOR + 0.24), [(0.50, 0), (0.50, 0.5), (0.44, 1)], 56)
    hoop("lilac", *at(FLOOR + 0.20, FLOOR + 0.34), [(0.42, 0.2), (0.52, 0.2), (0.54, 0.5), (0.52, 1), (0.44, 1), (0.42, 0.4)], 56)
    f.lathe("sky", *at(FLOOR + 0.20, FLOOR + 0.27), [(0.44, 0), (0.44, 1)], 48)
    for k in range(10):
        a = math.tau * k / 10
        p = (x + 0.29 * math.cos(a), y + 0.29 * math.sin(a))
        f.rod("pink", (*p, FLOOR + 0.24), (*p, 0.86), 0.052, 18)
        f.lathe("pink", (*p, 0.32 + 0.08 * (k % 3)), (*p, 0.40 + 0.08 * (k % 3)), [(0.052, 0), (0.066, 0.2), (0.066, 0.8), (0.052, 1)], 18)
    f.lathe("copper", *at(FLOOR + 0.25, 0.86), [(0.10, 0), (0.10, 1)], 20)
    f.lathe("lilac", *at(0.82, 1.02), [(0.40, 0), (0.43, 0.15), (0.43, 0.85), (0.40, 1)], 56)
    f.lathe("royal", *at(1.02, 1.52), [(0.385, 0), (0.385, 0.35), (0.36, 0.65), (0.26, 0.92), (0.20, 1)], 56)
    f.lathe("white", *at(1.50, 1.80), [(0.20, 0), (0.19, 0.4), (0.13, 0.75), (0.12, 1)], 40)
    pipe([(x, y, 1.76), (x, y, 2.00), wallpoint(x, 2.45, -1, -0.02)], 0.10)


def flames():
    """the painted boiler in the corner"""
    x, y, r = -2.38, -1.03, 0.36
    at = lambda a, b: ((x, y, a), (x, y, b))
    f.lathe("mint", *at(FLOOR, FLOOR + 0.12), [(0.43, 0), (0.43, 0.7), (0.39, 1)], 48)
    f.lathe("lilac", *at(FLOOR + 0.10, 1.42), [(r, 0), (r, 0.88), (r * 0.8, 0.96), (r * 0.42, 1)], 64)
    for z in (FLOOR + 0.16, 1.22):
        f.lathe("copper", *at(z, z + 0.05), [(r, 0), (r + 0.018, 0.2), (r + 0.018, 0.8), (r, 1)], 56)
    pipe([(x, y, 1.40), (x, y, 1.60), wallpoint(x, 1.78, -1, -0.02)], 0.085)
    blob = subdivided(closed_curve([(0, -0.52), (0.36, -0.40), (0.40, -0.05), (0.24, 0.10), (0.33, 0.33), (0.13, 0.30), (0.04, 0.56), (-0.10, 0.30), (-0.30, 0.38), (-0.22, 0.10), (-0.42, -0.02), (-0.34, -0.40)], 8), 0.05)
    turn = math.atan2(1.4, 2.6)
    for k, (mat, size) in enumerate((("gilt", 1.0), ("red", 0.86), ("pink", 0.68), ("sky", 0.48), ("moss", 0.28))):
        rows = []
        for t, lift in ((1, -0.004), (1, 0.006 + 0.006 * k), (0.9, 0.008 + 0.006 * k), (0.6, 0.008 + 0.006 * k), (0.3, 0.008 + 0.006 * k), (0.0, 0.008 + 0.006 * k)):
            rows.append([V((x + (r + lift) * math.cos(turn + u * size * t / r), y + (r + lift) * math.sin(turn + u * size * t / r), 0.42 + v * size * t)) for u, v in blob])
        sheet(mat, rows, (x, y, 0.42), closed=True)


def rope_machine():
    """the pale round-eyed machine with striped ropes, and the blue lever beside it"""
    x, y = 3.05, -1.92
    f.box("mint", (x, y - 0.05, -0.10), (0.95, 0.75, 0.50), 0.12, 4)
    with hung(3.0, 0.15, -1, 0.42):
        hoop("white", (0, 0, 0), (0, 0, 1), [(0.31, -0.24), (0.31, 0.02), (0.29, 0.055), (0.24, 0.055), (0.225, 0.03)], 56)
        f.lathe("crystal", (0, 0, 0), (0, 0, 1), [(0.235 * math.cos(a), 0.025 + 0.05 * math.sin(a)) for a in np.linspace(0, math.pi / 2 - 0.02, 8)], 48)
    for k, mat in enumerate(("ropered", "ropegreen", "ropegold")):
        a = V((x - 0.30 + 0.10 * k, y + 0.10, 0.10))
        f.lathe("steel", a, a + UP * 0.10, [(0.045, 0), (0.04, 0.6), (0.032, 1)], 18)
        spine = f.curve([a + UP * 0.06, a + V((0.0, 0.10, 0.55)), a + V((-0.02 - 0.05 * k, 0.26, 1.15)), wallpoint(x - 0.42 + 0.10 * k, 1.80, -1, 0.16), wallpoint(x - 0.42 + 0.10 * k, 2.10, -1, -0.03)], 12)
        f.tube(mat, spine, 0.028, 16)
    x, y = 3.95, -1.30
    f.lathe("royal", (x, y, FLOOR), (x, y, FLOOR + 0.10), [(0.27, 0), (0.27, 0.6), (0.22, 1)], 40)
    swell("royal", f.curve([V((x, y, FLOOR + 0.05)), V((x + 0.02, y, -0.05)), V((x - 0.08, y, 0.20)), V((x - 0.20, y, 0.36))], 8), [0.20 - 0.10 * t for t in np.linspace(0, 1, 25)], 32)
    ball("royal", (x - 0.21, y, 0.37), 0.13)
    f.lathe("steel", (x - 0.21, y, 0.42), (x - 0.06, y + 0.02, 0.86), [(0.030, 0), (0.022, 0.5), (0.026, 1)], 16)
    ball("sky", (x - 0.05, y + 0.02, 0.90), 0.085)


def globe():
    x, y = 3.0, 1.95
    f.box("mint", (x, y + 0.05, -0.05), (0.80, 0.75, 0.60), 0.10, 4)
    for k in range(5):
        f.rod("mint", (x - 0.28 + 0.14 * k, y - 0.34, FLOOR + 0.06), (x - 0.28 + 0.14 * k, y - 0.34, 0.16), 0.042, 14)
    f.lathe("mint", (x, y - 0.06, 0.24), (x, y - 0.06, 0.36), [(0.14, 0), (0.10, 0.4), (0.13, 1)], 32)
    ball("crystal", (x, y - 0.06, 0.55), 0.205, 26, 44)
    f.torus("gilt", (x, y - 0.06, 0.37), UP, 0.115, 0.018, 36, 10)


def ladder():
    for s in SIDES:
        f.tube("white", [V((-0.42, s * 0.20, FLOOR)), V((-0.10, s * 0.20, 4.25))], 0.026, 16)
    for k in range(15):
        t = (k + 0.8) / 15.4
        x, z = lerp(-0.42, -0.10, t), lerp(FLOOR, 4.25, t)
        f.rod("white", (x, -0.20, z), (x, 0.20, z), 0.018, 14)


def aft():
    x = AFTER + 0.01
    with f.wall((x, 0, 0.62), (0, 1, 0), UP):
        arch = lambda half, high, low: [(half, low)] + [(half * math.cos(a), high - half + half * math.sin(a)) for a in np.linspace(0, math.pi, 28)] + [(-half, low)]
        f.prism("mint", arch(0.62, 1.12, -0.95), -0.01, 0.05, 0.02, 2)
        f.prism("white", arch(0.52, 1.02, -0.93), 0.0, 0.085, 0.02, 2)
        for v in (-0.45, 0.25):
            f.surround("mint", (0, v, 0.085), 0.62, 0.52, 0.10, [(0, -0.01), (0, 0.012), (0.012, 0.020), (0.030, 0.012), (0.030, -0.01)], 8)
        with f.turned((0, 0.25, 0.09)):
            f.torus("red", (0, 0, 0.10), (0, 0, 1), 0.17, 0.020, 44, 12)
            f.rod("steel", (0, 0, -0.01), (0, 0, 0.12), 0.030, 18)
            for k in range(4):
                a = math.tau * k / 4 + 0.4
                f.rod("red", (0, 0, 0.10), (0.17 * math.cos(a), 0.17 * math.sin(a), 0.10), 0.013, 12)
        for v in (-0.55, 0.45):
            f.box("mint", (-0.56, v, 0.08), (0.20, 0.10, 0.05), 0.015, 2)
    with f.wall((x, 1.14, 0.95), (0, 1, 0), UP):
        f.box("mint", (0, 0, 0.05), (0.62, 0.78, 0.12), 0.03, 4)
        for j in range(2):
            for i in range(6):
                f.box("white", (-0.21 + 0.084 * i, 0.24 - 0.17 * j, 0.115), (0.056, 0.115, 0.016), 0.005, 2)
                f.box("dark", (-0.21 + 0.084 * i, 0.24 - 0.17 * j + (0.02 if (i + j) % 3 else -0.02), 0.128), (0.022, 0.045, 0.024), 0.004, 2)
        for i in range(4):
            f.torus("steel", (-0.18 + 0.12 * i, -0.13, 0.115), (0, 0, 1), 0.036, 0.010, 22, 8)
        f.box("white", (0, -0.28, 0.115), (0.34, 0.13, 0.02), 0.01, 2)
    pipe([(AFTER + 0.12, 1.14, 0.55), (AFTER + 0.12, 1.14, FLOOR)], 0.045)
    for y in (0.78, -0.78):
        pipe([(AFTER + 0.10, y, FLOOR), (AFTER + 0.10, y, 1.62), (AFTER + 0.55, y, 1.78)], 0.055)


def lamps():
    for x, top in ((3.2, None), (-1.7, None), (5.6, None)):
        z = edge(x, True, 1.0, LINING)
        f.lathe("white", (x, 0, z + 0.01), (x, 0, z - 0.06), [(0.13, 0), (0.12, 0.5), (0.05, 1)], 32)
        f.rod("mint", (x, 0, z - 0.04), (x, 0, z - 0.14), 0.016, 12)
        f.lathe("mint", (x, 0, z - 0.12), (x, 0, z - 0.20), [(0.03, 0), (0.075, 0.5), (0.085, 1), (0.07, 1)], 32)
        ball("lamp", (x, 0, z - 0.29), 0.115, 20, 36)
    f.lathe("lamp", (0.9, 0, 4.42), (0.9, 0, 4.30), [(0.20, 0), (0.19, 0.6), (0.05, 1)], 36)


COLOURS["glass"] = ((0.6, 0.7, 0.7), 0.02)
VIEWS = {"helm": (HELM, HELM + V((1, 0, -0.16)), 18), "down": (HELM, HELM + V((1, 0, -0.75)), 22), "port": (HELM, HELM + V((0.35, 1, -0.12)), 18), "starboard": (HELM, HELM + V((0.35, -1, -0.12)), 18), "aft": (HELM, HELM + V((-1, 0.0, -0.18)), 18), "aftport": (HELM, HELM + V((-1, 0.45, -0.22)), 20), "aftstar": (HELM, HELM + V((-1, -0.50, -0.20)), 20), "up": ((3.0, 0, 1.2), (0.4, 0, 3.4), 20)}
PARTS = (lining, ports, console, controls, helm, cabinets, pipework, clock, engine, pillar, flames, rope_machine, globe, ladder, aft, lamps)


def picture_it(names):
    assemble("yellowsub-room", PARTS, COLOURS, {})
    use_gpu(12)
    scene = bpy.context.scene
    scene.view_settings.view_transform = "AgX"
    scene.world = bpy.data.worlds.new("sky")
    scene.world.use_nodes = True
    scene.world.node_tree.nodes["Background"].inputs[0].default_value = (0.45, 0.62, 0.75, 1)
    scene.world.node_tree.nodes["Background"].inputs[1].default_value = 2.2
    bpy.data.materials["glass"].node_tree.nodes["Principled BSDF"].inputs["Alpha"].default_value = 0.1
    lamp = bpy.data.materials["lamp"].node_tree.nodes["Principled BSDF"]
    lamp.inputs["Emission Color"].default_value, lamp.inputs["Emission Strength"].default_value = (1, 0.88, 0.72, 1), 18
    for name in names:
        look(f"yr-{name}", *VIEWS[name], (900, 570), 0.4)


if __name__ == "__main__":
    mode = sys.argv[sys.argv.index("--") + 1]
    if mode == "look":
        picture_it(sys.argv[sys.argv.index("--") + 2:] or list(VIEWS))
    else:
        room.walls = {}
        bake("yellowsub-room", PARTS, mode, {}, [], COLOURS, {}, clear=("glass",))
