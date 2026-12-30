"""Builds the inside of the submersible's crew sphere and writes /tmp/lv1/submersible-room-raw.glb and its light.
Run: blender -b --factory-startup --python submersible_room.py -- look|draft|final [views]"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from motoryacht_kit import *
from room_bake import assemble, bake, look
from submersible_lines import CABIN, CREW, SHELL, VIEWPORTS, ease, lerp

COLOURS = {
    "liner": ((0.62, 0.62, 0.585), 0.5), "bezel": ((0.42, 0.41, 0.39), 0.35, 0.3), "seat": ((0.30, 0.36, 0.35), 0.35, 0.3), "rubber": ((0.014, 0.014, 0.015), 0.6), "vinyl": ((0.026, 0.027, 0.030), 0.5), "print": ((0.55, 0.55, 0.52), 0.6), "strap": ((0.020, 0.021, 0.024), 0.9), "dial": ((0.75, 0.74, 0.69), 0.5), "needle": ((0.60, 0.05, 0.02), 0.4), "acrylic": ((0.5, 0.6, 0.62), 0.03), "titanium": ((0.40, 0.39, 0.37), 0.35, 0.3), "steel": ((0.55, 0.55, 0.54), 0.3, 0.3), "cushion": ((0.030, 0.034, 0.045), 0.7), "mat": ((0.030, 0.030, 0.032), 0.9), "rack": ((0.055, 0.058, 0.062), 0.5), "module": ((0.16, 0.165, 0.17), 0.45), "pale": ((0.42, 0.43, 0.42), 0.45),
    "black": ((0.018, 0.018, 0.020), 0.5), "cable": ((0.020, 0.020, 0.022), 0.6), "bluecable": ((0.02, 0.07, 0.25), 0.6), "yellow": ((0.75, 0.45, 0.02), 0.4), "green": ((0.03, 0.30, 0.10), 0.4), "red": ((0.55, 0.03, 0.02), 0.4), "white": ((0.75, 0.75, 0.72), 0.4), "facing": ((0.4, 0.42, 0.44), 0.2), "paper": ((0.80, 0.79, 0.74), 0.85),
    "litGreen": ((0.05, 0.6, 0.15), 0.4), "litRed": ((0.7, 0.05, 0.02), 0.4), "litAmber": ((0.8, 0.4, 0.05), 0.4), "litBlue": ((0.05, 0.25, 0.8), 0.4), "lamp": ((0.9, 0.9, 0.85), 0.3), "glass": ((0.5, 0.6, 0.62), 0.03),
}
SIDES = (1, -1)
CENTRE, UP = V(CREW), V((0, 0, 1))
INNER, OUTER, FLOOR = 0.125, 0.182, CREW[2] - 0.62
FACE = CABIN - 0.045
GAUGE = (0, 16.5)
JUNCTIONS = ((20.2, 0.070), (43.6, 0.150), (60.7, 0.070), (87.5, 0.110))
PRINTS = {name: (x / 1024, 1 - (y + h) / 1024, (x + w) / 1024, 1 - y / 1024) for name, (x, y, w, h) in {
    **{f"port{n}": (8 + 200 * (n - 1), 8, 190, 76) for n in range(1, 6)}, "check": (8, 100, 300, 420), "log": (320, 100, 330, 440), "limits": (662, 100, 350, 230), "note": (662, 342, 170, 170), "note2": (842, 342, 170, 170), "gauge": (8, 540, 320, 320), "oxygen": (340, 560, 260, 120), "danger": (340, 690, 260, 110),
    **{f"tape{k}": (620 + 200 * (k % 2), 540 + 30 * (k // 2), 190, 26) for k in range(30)},
}.items()}
CELLS = {"flight": (0, 0.5, 0.5, 1), "sonar": (0.5, 0.5, 1, 1), "systems": (0, 0, 0.5, 0.5), "chart": (0.5, 0, 1, 0.5)}


def towards(azimuth, pitch):
    a, b = math.radians(azimuth), math.radians(pitch)
    return V((math.cos(b) * math.cos(a), math.cos(b) * math.sin(a), math.sin(b)))


HELM = CENTRE + towards(0, -10) * 0.66 + UP * 0.02


def hung(azimuth, pitch, away):
    """a frame facing the middle of the sphere: x to the right, y up, z towards the crew"""
    way = towards(azimuth, pitch)
    up = (UP - way * UP.dot(way)).normalized()
    return f.wall(CENTRE + way * away, up.cross(-way), up)


def ring(mat, profile, sides=128):
    """a turned part in a port's own frame, its (radius, height) pairs running inwards"""
    verts = [V((r * math.cos(a), r * math.sin(a), z)) for r, z in profile for a in np.linspace(0, math.tau, sides, endpoint=False)]
    f.add(mat, verts, [[i * sides + k, i * sides + (k + 1) % sides, (i + 1) * sides + (k + 1) % sides, (i + 1) * sides + k] for i in range(len(profile) - 1) for k in range(sides)])


def cap_screw(x, y, z, r=0.0078, turn=0.0):
    """a socket-head screw on its washer, open at the hexagon"""
    with f.turned((x, y, z), "Z", turn):
        ring("steel", [(r * 1.65, 0), (r * 1.65, 0.0012), (r * 1.55, 0.0016), (r * 1.02, 0.0016)], 28)
        ring("steel", [(r, 0.0010), (r, 0.0072), (r * 0.90, 0.0082), (r * 0.62, 0.0082)], 28)
        hexagon = [(math.cos(math.tau * k / 6), math.sin(math.tau * k / 6)) for k in range(6)]
        rim = [(r * 0.62 * math.cos(math.tau * k / 24), r * 0.62 * math.sin(math.tau * k / 24)) for k in range(24)]
        edge = [V((*(V(hexagon[k // 4]).lerp(V(hexagon[(k // 4 + 1) % 6]), k % 4 / 4) * r * 0.56), 0)) for k in range(24)]
        verts = [V((x, y, 0.0082)) for x, y in rim] + [p + V((0, 0, 0.0080)) for p in edge] + [p + V((0, 0, 0.0030)) for p in edge]
        f.add("steel", verts, [[i * 24 + k, i * 24 + (k + 1) % 24, (i + 1) * 24 + (k + 1) % 24, (i + 1) * 24 + k] for i in range(2) for k in range(24)])
        f.add("black", [p + V((0, 0, 0.0031)) for p in edge], [list(range(24))])


def printed(cell, x, y, w, h, z=0.0012, turn=0, backed=None):
    with f.turned((x, y, z), "Z", turn):
        if backed:
            f.box(backed, (0, 0, -0.0012), (w + 0.006, h + 0.006, 0.0022), 0.0010, 1)
        f.quad("print", (0, 0, 0.0002), w, h, PRINTS[cell])


def port(number, azimuth, pitch):
    wall_ = lambda r: math.sqrt(CABIN ** 2 - r * r) - FACE
    rng = np.random.default_rng(number)
    with hung(azimuth, pitch, FACE):
        ring("liner", [(r, high - wall_(r)) for r, high in ((0.294, -0.0030), (0.286, -0.0008), (0.278, 0.0016), (0.268, 0.0050), (0.257, 0.0082), (0.246, 0.0100), (0.234, 0.0108), (0.198, 0.0110))])
        ring("bezel", [(0.2030, -0.026), (0.2030, -0.0024), (0.2006, 0), (0.1600, 0), (0.1590, -0.0006), (0.1584, -0.0030), (0.1552, -0.0030), (0.1546, -0.0008), (0.1536, -0.0002), (0.1470, -0.0002), (0.1455, -0.0010), (0.1335, -0.0105), (0.1325, -0.0125), (0.1325, -0.0190)], 160)
        f.torus("rubber", (0, 0, -0.0165), (0, 0, 1), 0.1300, 0.0038, 128, 10)
        ring("seat", [(0.1325, -0.0165), (0.1300, -0.0185), (OUTER, FACE - SHELL - 0.02)], 128)
        for k in range(12):
            a = math.tau * (k + 0.5) / 12
            cap_screw(0.1800 * math.cos(a), 0.1800 * math.sin(a), 0, turn=60 * rng.random())
        for a in (0.0, math.pi):
            ring_ = [(0.0052, 0.0002), (0.0044, -0.0016), (0.0001, -0.0030)]
            with f.turned((0.1800 * math.cos(a), 0.1800 * math.sin(a), 0)):
                ring("black", ring_, 20)
        f.add("acrylic", [V((0.1312 * math.cos(a), 0.1312 * math.sin(a), -0.0150)) for a in np.linspace(0, math.tau, 96, endpoint=False)], [list(range(96))])
        arc = np.radians(np.linspace(24, 156, 64))
        pad = []
        for a in arc:
            fat = 0.72 + 0.28 * ease(0, 0.16, min(a - arc[0], arc[-1] - a))
            tuck = 1 - 0.07 * max(0, math.cos((a - math.pi / 2) * 10.9)) ** 8
            out, back = V((math.cos(a), math.sin(a), 0)), -wall_(0.232)
            pad.append([out * (0.232 + 0.0185 * fat * tuck * math.copysign(abs(math.cos(b)) ** 0.75, math.cos(b))) + V((0, 0, back + 0.012 + 0.019 * fat * tuck * (1 + math.copysign(abs(math.sin(b)) ** 0.75, math.sin(b))))) for b in np.linspace(0, math.tau, 22, endpoint=False)])
        n = 22
        f.add("vinyl", [p for row in pad for p in row], [[i * n + k, i * n + (k + 1) % n, (i + 1) * n + (k + 1) % n, (i + 1) * n + k][::-1] for i in range(len(pad) - 1) for k in range(n)] + [list(range(n)), [(len(pad) - 1) * n + k for k in range(n)][::-1]])
        for side in (0, 11):
            f.tube("strap", [row[side].lerp(row[(side + (1 if side == 0 else -1)) % n], 0.5) + V((math.cos(a), math.sin(a), 0)) * (0.0006 if side == 0 else -0.0006) for row, a in zip(pad[2:-2], arc[2:-2])], 0.0016, 6)
        at = math.radians(-62)
        with f.turned((0.1385 * 0, 0, 0)):
            printed(f"port{number}", 0.232 * math.cos(at), 0.232 * math.sin(at), 0.050, 0.020, 0.0135 - wall_(0.232), 28, "steel")
    way = towards(azimuth, pitch)
    side = way.orthogonal().normalized()
    f.add("glass", [CENTRE + way * (SHELL + 0.012) + (side * math.cos(a) + way.cross(side) * math.sin(a)) * (OUTER - 0.004) for a in np.linspace(0, math.tau, 64, endpoint=False)], [list(range(64))[::-1]])


def shell():
    ports = [towards(*at) for at in VIEWPORTS]
    spin, rise = 288, 144
    verts = [CENTRE + V((math.cos(b) * math.cos(a), math.cos(b) * math.sin(a), math.sin(b))) * CABIN for b in np.linspace(-math.pi / 2, math.pi / 2, rise + 1) for a in np.linspace(0, math.tau, spin, endpoint=False)]
    cut = math.asin(0.184 / CABIN)
    faces = []
    for j in range(rise):
        for i in range(spin):
            quad = [j * spin + i, (j + 1) * spin + i, (j + 1) * spin + (i + 1) % spin, j * spin + (i + 1) % spin]
            way = (sum((verts[k] for k in quad), V((0, 0, 0))) / 4 - CENTRE).normalized()
            if not any(way.angle(p) < cut for p in ports):
                faces.append(quad)
    f.add("liner", verts, faces)
    for number, at in enumerate(VIEWPORTS, 1):
        port(number, *at)


def bolster_top(spin):
    """the pitch of the pad's upper edge all the way round, scooped to pass below every porthole"""
    ports, clear = [towards(*at) for at in VIEWPORTS], math.radians(18.6)
    def highest(azimuth):
        return next(p for p in np.arange(-26.9, -41, -0.05) if all(towards(azimuth, p).angle(port_) > clear for port_ in ports))
    top = np.array([highest(360 * i / spin) for i in range(spin)])
    near = round(spin * 5 / 360)
    lowest = np.min([np.roll(top, k) for k in range(-near, near + 1)], axis=0)
    weight = np.hanning(2 * near + 1)
    return sum(w * np.roll(lowest, k) for w, k in zip(weight / weight.sum(), range(-near, near + 1)))


def bolster():
    """the channelled pad that runs round the foot of the sphere"""
    spin, rows = 624, 12
    top = bolster_top(spin)
    def at(i, j):
        a, t = math.tau * i / spin, j / (rows - 1)
        channel = abs(math.sin(a * 26)) ** 0.42
        full = math.sin(math.pi * min(max(t, 0.0), 1.0)) ** 0.32
        return CENTRE + towards(math.degrees(a), lerp(-42, top[i % spin], t)) * (CABIN + 0.004 - full * (0.017 + 0.021 * channel))
    f.add("vinyl", [at(i, j) for j in range(rows) for i in range(spin)], [[j * spin + i, (j + 1) * spin + i, (j + 1) * spin + (i + 1) % spin, j * spin + (i + 1) % spin] for j in range(rows - 1) for i in range(spin)])
    f.tube("strap", [CENTRE + towards(360 * i / spin, top[i] - 0.3) * (CABIN - 0.004) for i in range(0, spin, 2)], 0.0058, 8, closed=True)


def deck():
    r = math.sqrt(CABIN ** 2 - (FLOOR - CREW[2]) ** 2) + 0.01
    middle = V((CREW[0], 0, FLOOR))
    f.lathe("mat", middle - UP * 0.02, middle, [(r, 0), (r, 1), (0.001, 1)], 72)
    f.lathe("cushion", middle + V((0.02, 0, 0)), middle + V((0.02, 0, 0.10)), [(0.27, 0), (0.29, 0.25), (0.29, 0.7), (0.26, 0.95), (0.18, 1.02), (0.001, 1)], 56)
    for h, r in ((0.026, 0.291), (0.074, 0.288)):
        f.torus("strap", middle + V((0.02, 0, h)), UP, r, 0.0042, 80, 8)
    for s in SIDES:
        for h, r in ((0.024, 0.2115), (0.068, 0.2085)):
            f.torus("strap", middle + V((-0.40, s * 0.30, h)), UP, r, 0.0038, 64, 8)
        f.lathe("cushion", middle + V((-0.40, s * 0.30, 0)), middle + V((-0.40, s * 0.30, 0.09)), [(0.19, 0), (0.21, 0.25), (0.21, 0.7), (0.18, 0.95), (0.12, 1.02), (0.001, 1)], 48)


def screen(azimuth, pitch, away, cell, w=0.30, h=0.19):
    """a display on a jointed arm, its cable run up to the loom"""
    with hung(azimuth, pitch, away):
        f.prism("black", [(p.x, p.y) for p, _ in f.rounded_path(w + 0.040, h + 0.044, 0.014, 5)], -0.020, 0.0048, 0.003, 2)
        f.surround("black", (0, 0, 0.0046), w + 0.002, h + 0.002, 0.004, [(0.018, 0), (0.017, 0.0028), (0.004, 0.0032), (0.0, 0.0010)], 4)
        f.quad("facing", (0, 0, 0.0062), w, h, CELLS[cell])
        f.prism("rack", [(p.x, p.y) for p, _ in f.rounded_path(w * 0.74, h * 0.74, 0.018, 4)], -0.044, -0.018, 0.006, 2)
        for i in range(8):
            f.box("black", (0, lerp(-h * 0.25, h * 0.25, i / 7), -0.0442), (w * 0.52, 0.004, 0.002), 0.0008, 1)
        for i in range(5):
            f.rod("rack", (-0.036 + 0.018 * i, -h / 2 - 0.0125, 0.003), (-0.036 + 0.018 * i, -h / 2 - 0.0125, 0.0066), 0.0044, 14)
        f.box("litGreen", (w / 2 - 0.012, -h / 2 - 0.0125, 0.0052), (0.004, 0.0030, 0.003), 0.001, 1)
        for x in (-1, 1):
            for y in (-1, 1):
                f.screw("steel", x * (w / 2 + 0.0125), y * (h / 2 + 0.0145), 0.0050, 0.0030)
        back = -(CABIN - away)
        f.lathe("steel", (0, 0, -0.042), (0, 0, -0.068), [(0.026, 0), (0.026, 0.25), (0.018, 0.4), (0.0195, 0.7), (0.016, 1)], 24)
        f.rod("bezel", (0, 0, -0.060), (0, 0, back), 0.0125, 20)
        f.lathe("bezel", (0, 0, back + 0.020), (0, 0, back - 0.006), [(0.018, 0), (0.021, 0.12), (0.021, 0.42), (0.040, 0.48), (0.041, 1)], 32)
        for k in range(4):
            f.hexbolt("steel", 0.031 * math.cos(math.tau * (k + 0.5) / 4), 0.031 * math.sin(math.tau * (k + 0.5) / 4), back + 0.007, 0.0034)
        plug = V((0, h * 0.30, -0.042))
        f.lathe("black", plug, plug - V((0, 0, 0.026)), [(0.0095, 0), (0.0095, 0.7), (0.006, 1)], 16)
        start = f.at @ (plug - V((0, 0, 0.022)))
        lead = (f.at @ (plug - V((0, 0, 0.082)))) - start
    top = CENTRE + towards(math.copysign(JUNCTIONS[0 if abs(azimuth) < 40 else 2][0], azimuth), 43.6) * (CABIN - 0.024)
    f.lathe("black", top, top.lerp(start, 0.10), [(0.0105, 0), (0.0105, 0.6), (0.0070, 0.7), (0.0070, 1)], 16)
    f.cable("cable", [start, start + lead * 0.7, start + lead * 1.25 + UP * 0.045, top.lerp(start + lead, 0.35), top], 0.0052, 10, 10)


def screens():
    screen(-22, 27, 0.80, "flight")
    screen(22, 27, 0.80, "sonar")
    screen(-66, 24, 0.80, "systems", 0.24, 0.152)
    screen(66, 24, 0.80, "chart", 0.24, 0.152)


def module(azimuth, pitch, w, h, seed, away=0.80):
    """one drawer of electronics, its face turned to the crew"""
    rng = np.random.default_rng(seed)
    with hung(azimuth, pitch, away):
        f.box("module" if seed % 3 else "pale", (0, 0, -0.07), (w, h, 0.14), 0.006, 2)
        for x in (-w / 2 + 0.010, w / 2 - 0.010):
            for y in (-h / 2 + 0.012, h / 2 - 0.012):
                f.lathe("steel", (x, y, 0), (x, y, 0.004), [(0.005, 0), (0.005, 0.6), (0.001, 1)], 10)
        post = away * math.cos(math.radians(pitch)) * math.sin(math.radians(13))
        for s in SIDES if abs(azimuth) < 150 else (1 if azimuth > 0 else -1,):
            f.box("steel", (s * (w / 2 + post) / 2, 0, -0.004), (post - w / 2 + 0.010, h * 0.62, 0.0030), 0.0010, 1)
            f.box("steel", (s * post, 0, 0.004), (0.0060, h * 0.62, 0.0200), 0.0010, 1)
        printed(f"tape{seed % 30}", -w / 2 + 0.062, h / 2 - 0.0095, 0.066, 0.0090, 0.0010)
        kind = seed % 4
        if kind == 0:
            for i in range(6):
                for j in range(2):
                    x, y = lerp(-w / 2 + 0.035, w / 2 - 0.035, i / 5), (j - 0.5) * h * 0.40 - 0.009
                    f.lathe("steel", (x, y, 0), (x, y, 0.006), [(0.008, 0), (0.008, 0.7), (0.004, 1)], 12)
                    f.rod("steel", (x, y, 0.004), (x, y + (0.008 if rng.random() < 0.7 else -0.008), 0.022), 0.0026, 8)
                    f.box(("litGreen", "litGreen", "litAmber", "litGreen", "litRed")[int(rng.integers(5))], (x, y + 0.0165, 0.001), (0.006, 0.006, 0.004), 0.001, 1)
        elif kind == 1:
            for i in range(3):
                x = lerp(-w / 2 + 0.05, w / 2 - 0.05, i / 2)
                f.lathe("black", (x, 0, 0), (x, 0, 0.022), [(0.020, 0), (0.020, 0.2), (0.015, 0.3), (0.014, 0.95), (0.001, 1)], 24)
                f.box("white", (x, 0.008, 0.022), (0.002, 0.011, 0.001), 0.0004, 1)
                f.box("litBlue" if i == 1 else "litGreen", (x, h * 0.27, 0.001), (0.006, 0.006, 0.004), 0.001, 1)
        elif kind == 2:
            f.quad("black", (-w * 0.12, 0, 0.0012), w * 0.55, h * 0.6)
            for i in range(9):
                f.box("litGreen" if i < 6 else "litAmber", (-w * 0.33 + 0.012 * i, 0, 0.002), (0.007, h * (0.12 + 0.36 * rng.random()), 0.002), 0.0005, 1)
            f.lathe("black", (w * 0.34, 0, 0), (w * 0.34, 0, 0.020), [(0.017, 0), (0.014, 0.4), (0.013, 0.95), (0.001, 1)], 24)
        else:
            for i in range(7):
                f.box("black", (0, lerp(-h * 0.32, h * 0.32, i / 6), 0.001), (w * 0.72, 0.005, 0.003), 0.001, 1)
        for s in SIDES:
            f.tube("steel", [V((s * (w / 2 - 0.022), -h * 0.28, 0)), V((s * (w / 2 - 0.022), -h * 0.28, 0.026)), V((s * (w / 2 - 0.022), h * 0.28, 0.026)), V((s * (w / 2 - 0.022), h * 0.28, 0))], 0.0035, 8)


def racks():
    seed = 0
    for s in SIDES:
        for column, azimuth in enumerate((112, 138, 164)):
            for pitch, h in ((-18, 0.115), (-8.4, 0.115), (1.2, 0.115), (10.8, 0.115), (20.4, 0.115), (30, 0.115)):
                seed += 1
                module(s * azimuth, pitch, 0.31 if abs(pitch) < 25 else 0.28, h, seed)
        for azimuth in (99, 125, 151):
            curve = [CENTRE + towards(s * azimuth, p) * 0.80 for p in np.linspace(-26, 38, 16)]
            f.tube("rack", curve, 0.012, 14)
            for p in (-22, 0, 29 if azimuth < 110 else 21):
                out = towards(s * azimuth, p)
                f.lathe("steel", CENTRE + out * 0.80, CENTRE + out * (CABIN + 0.006), [(0.009, 0), (0.009, 0.86), (0.024, 0.90), (0.024, 1)], 20)


def clipped(mat, points, r, every=0.16):
    """a line along the wall held down by P-clips"""
    path = f.curve(points, 14)
    path = [CENTRE + (p - CENTRE).normalized() * (CABIN - r - 0.0015) for p in path]
    f.tube(mat, path, r, 12)
    since = every * 0.6
    for a, b in zip(path, path[1:]):
        since += (b - a).length
        if since < every:
            continue
        since = 0
        out, way = (CENTRE - a).normalized(), (b - a).normalized()
        with f.wall(a - out * r, way.cross(out), way):
            f.tube("strap", [V((r * 1.18 * math.cos(t), 0, r + r * 1.18 * math.sin(t))) for t in np.linspace(-0.6, math.pi + 0.1, 12)], 0.0022, 6)
            f.box("steel", (-r - 0.0085, 0, 0.0014), (0.018, 0.011, 0.0018), 0.0006, 1)
            f.screw("steel", -r - 0.0105, 0, 0.0020, 0.0036)


def grab(azimuth):
    with hung(azimuth, 1, CABIN):
        lift, half = 0.066, 0.105
        path = f.curve([V((0, -half, 0.004)), V((0, -half, 0.030)), V((0, -half + 0.016, 0.052)), V((0, -half + 0.036, lift)), V((0, 0, lift)), V((0, half - 0.036, lift)), V((0, half - 0.016, 0.052)), V((0, half, 0.030)), V((0, half, 0.004))], 8)
        f.tube("yellow", path, 0.0095, 18)
        f.tube("rubber", [p for p in path if abs(p.y) < half - 0.040], 0.0118, 18)
        for s in SIDES:
            f.lathe("yellow", (0, s * half, -0.006), (0, s * half, 0.0145), [(0.030, 0), (0.030, 0.80), (0.0285, 1), (0.012, 1)], 32)
            for k in range(3):
                a = math.tau * k / 3 + 0.5
                cap_screw(0.0205 * math.cos(a), s * half + 0.0205 * math.sin(a), 0.0145, 0.0042, 30 * k)


def switch_box(azimuth, pitch, w=0.20, h=0.105, first=0):
    """breakers in a shallow box screwed flat to the wall"""
    with hung(azimuth, pitch, CABIN - 0.052):
        f.box("module", (0, 0, -0.024), (w, h, 0.062), 0.005, 2)
        f.box("pale", (0, 0, 0.0076), (w - 0.012, h - 0.012, 0.0022), 0.0010, 1)
        for x in SIDES:
            for y in SIDES:
                cap_screw(x * (w / 2 - 0.0135), y * (h / 2 - 0.0135), 0.0086, 0.0032)
        for i in range(6):
            x = lerp(-w / 2 + 0.036, w / 2 - 0.036, i / 5)
            f.lathe("steel", (x, 0.004, 0.0085), (x, 0.004, 0.0150), [(0.0078, 0), (0.0078, 0.35), (0.0060, 0.40), (0.0060, 0.85), (0.0040, 1)], 20)
            up = 1 if (i * 7 + first) % 5 else -1
            f.rod("steel", (x, 0.004, 0.013), (x, 0.004 + up * 0.0095, 0.031), 0.0022, 12, r1=0.0033)
            f.box("litGreen" if up > 0 else "litRed", (x, 0.029, 0.0090), (0.0042, 0.0042, 0.003), 0.0012, 1)
            f.box("black", (x, -0.0165, 0.0089), (0.013, 0.0016, 0.0006), 0.0002, 1)
        printed(f"tape{first}", -0.047, -0.031, 0.076, 0.0104, 0.0090)
        printed(f"tape{first + 1}", 0.041, -0.031, 0.076, 0.0104, 0.0090)
        for x in (-0.05, 0.05):
            f.lathe("black", (x, h / 2 - 0.001, -0.020), (x, h / 2 + 0.026, -0.022), [(0.0115, 0), (0.0115, 0.55), (0.0080, 0.62), (0.0080, 1)], 18)
        tops = [f.at @ V((x, h / 2 + 0.022, -0.030)) for x in (-0.05, 0.05)]
    for k, p in enumerate(tops):
        far = CENTRE + towards(math.copysign(JUNCTIONS[1][0], azimuth) + (-3 if k else 3), 43.6) * CABIN
        clipped("bluecable" if k else "cable", [p, p.lerp(far, 0.3), p.lerp(far, 0.7), far], 0.0052)


def gauge():
    """the mechanical depth gauge over the pilot's window, plumbed straight to the sea"""
    with hung(*GAUGE, CABIN - 0.040):
        ring("bezel", [(0.066, -0.060), (0.066, -0.004), (0.0645, 0), (0.0590, 0), (0.0555, -0.0030), (0.0550, -0.0100)], 96)
        f.add("print", [V((0.0556 * math.cos(a), 0.0556 * math.sin(a), -0.0098)) for a in np.linspace(0, math.tau, 72, endpoint=False)], [list(range(72))], [[(lerp(PRINTS["gauge"][0], PRINTS["gauge"][2], 0.5 + 0.5 * math.cos(a)), lerp(PRINTS["gauge"][1], PRINTS["gauge"][3], 0.5 + 0.5 * math.sin(a))) for a in np.linspace(0, math.tau, 72, endpoint=False)]])
        f.prism("needle", [(-0.0022, -0.012), (0.0022, -0.012), (0.0013, 0.036), (0, 0.045), (-0.0013, 0.036)], -0.0068, -0.0058, 0)
        f.lathe("black", (0, 0, -0.0095), (0, 0, -0.0035), [(0.0052, 0), (0.0052, 0.8), (0.003, 1)], 20)
        for k in range(3):
            a = math.tau * k / 3 + math.pi / 2
            with f.turned((0, 0, 0), "Z", 120 * k + 90):
                f.box("bezel", (0.072, 0, -0.036), (0.022, 0.018, 0.010), 0.003, 2)
                cap_screw(0.0755, 0, -0.031, 0.0040, 20)
        foot = f.at @ V((0.030, 0.056, -0.034))
        union = f.at @ V((0.034, 0.080, -0.034))
    f.lathe("steel", foot, union, [(0.0085, 0), (0.0085, 0.35), (0.0060, 0.4), (0.0060, 1)], 6)
    clipped("steel", [union, CENTRE + towards(-3.2, 27) * CABIN, CENTRE + towards(-4.6, 36) * CABIN, CENTRE + towards(-4.8, 45) * CABIN], 0.0036, 0.075)


def telephone_(azimuth, pitch):
    """the handset of the underwater telephone, on its hook with the cord hanging"""
    with hung(azimuth, pitch, CABIN - 0.030):
        f.box("rack", (0, 0, -0.012), (0.070, 0.150, 0.040), 0.007, 4)
        printed("tape4", 0, -0.062, 0.058, 0.0080, 0.0084)
        for y in (-0.036, 0.046):
            f.surround("black", (0, y, 0.008), 0.040, 0.030, 0.012, [(0.007, 0), (0.0065, 0.013), (0.002, 0.014), (0.0, 0.004)], 5)
        body = [V((0, y, 0.030 + 0.012 * math.cos(y / 0.075 * math.pi / 2))) for y in np.linspace(-0.070, 0.080, 15)]
        f.tube("black", body, 0.0115, 16)
        for y in (-0.060, 0.070):
            f.lathe("black", (0, y, 0.034), (0, y, 0.014), [(0.012, 0), (0.021, 0.25), (0.0225, 0.7), (0.020, 1)], 28)
        start, end = f.at @ V((0, -0.080, 0.030)), f.at @ V((0.024, -0.074, -0.012))
        low = f.at @ V((0.030, -0.170, 0.012))
    f.coil("cable", [start, start.lerp(low, 0.5) - UP * 0.01, low, low.lerp(end, 0.6), end], 0.0019, 0.0062, 46, 6, 9)


def pouch(azimuth, pitch):
    """a webbing pocket with what the crew keep to hand"""
    w, h = 0.150, 0.095
    with hung(azimuth, pitch, CABIN - 0.002):
        rows = [[V((x, y, 0.004 + (0.028 * math.sin(math.pi * (x / w + 0.5)) ** 0.6) * ease(-h / 2 - 0.004, -h / 2 + 0.030, y) + 0.0016 * math.sin(60 * x + 40 * y))) for x in np.linspace(-w / 2, w / 2, 26)] for y in np.linspace(-h / 2, h / 2, 14)]
        f.add("cushion", [p for row in rows for p in row], [[j * 26 + i, j * 26 + i + 1, (j + 1) * 26 + i + 1, (j + 1) * 26 + i] for j in range(13) for i in range(25)])
        f.tube("strap", [p + V((0, 0, 0.0005)) for p in rows[-1]], 0.0024, 6)
        for x in (-w / 2, w / 2):
            f.box("strap", (x, -0.002, 0.003), (0.010, h + 0.012, 0.005), 0.001, 1)
            for y in (-h / 2, h / 2):
                f.screw("steel", x, y, 0.0055, 0.0036)
        with f.turned((-0.012, 0.020, 0.012), "Z", 4):
            f.box("red", (0, 0.010, 0), (0.078, 0.112, 0.013), 0.0020, 2)
            f.box("paper", (0.0012, 0.0106, 0), (0.0776, 0.1125, 0.0098), 0.0004, 1)
        for x, mat, tall, tilt in ((0.038, "yellow", 0.074, -3), (0.048, "black", 0.080, 2), (0.058, "steel", 0.066, -1)):
            with f.turned((x, 0.0, 0.012), "Z", tilt):
                f.lathe(mat, (0, -0.030, 0), (0, tall, 0), [(0.0042, 0), (0.0042, 0.93), (0.0030, 0.97), (0.0012, 1)], 14)
                f.box("steel", (0, tall - 0.022, 0.0050), (0.0030, 0.030, 0.0012), 0.0005, 1)


def lamp_on_a_stalk(azimuth, pitch):
    with hung(azimuth, pitch, CABIN):
        f.lathe("black", (0, 0, -0.004), (0, 0, 0.014), [(0.021, 0), (0.021, 0.7), (0.018, 0.95), (0.007, 1)], 28)
        neck = f.curve([V((0, 0, 0.012)), V((0, 0.006, 0.050)), V((0.012, -0.004, 0.092)), V((0.030, -0.036, 0.104)), V((0.040, -0.062, 0.088))], 16)
        f.tube("black", neck, 0.0036, 10)
        for p, q in zip(neck[1:-1:1], neck[2::1]):
            f.torus("black", p, q - p, 0.0036, 0.0011, 12, 5)
        tip = (neck[-1] - neck[-3]).normalized()
        f.lathe("black", neck[-1], neck[-1] + tip * 0.040, [(0.0055, 0), (0.0120, 0.25), (0.0145, 0.95), (0.0130, 1), (0.0110, 0.80)], 24)


def cards():
    with hung(24, 12.5, CABIN - 0.005):
        printed("limits", 0, 0, 0.112, 0.0736, 0.002, 1.2, "pale")
        for x in SIDES:
            f.screw("steel", x * 0.0510, 0.0318, 0.0024, 0.0028)
            f.screw("steel", x * 0.0510, -0.0318, 0.0024, 0.0028)
    with hung(-24, 12.8, CABIN - 0.0015):
        printed("danger", 0, 0.004, 0.100, 0.0423, 0.0012, -1.0)
    with hung(-34.5, 8.5, CABIN - 0.001):
        printed("note", 0, 0, 0.052, 0.052, 0.0014, -7)
    with hung(58, 12, CABIN - 0.001):
        printed("note2", 0, 0, 0.050, 0.050, 0.0014, 5)
    with hung(5.8, 33.5, CABIN - 0.006):
        printed("check", 0, 0, 0.114, 0.160, 0.002, 1.5)


def fittings():
    for s in SIDES:
        grab(s * 24)
    switch_box(45, 11, first=6)
    switch_box(-47, 11, first=8)
    telephone_(64.5, 5)
    pouch(-65, 7)
    lamp_on_a_stalk(-31.5, 16)
    gauge()
    cards()
    for s in SIDES:
        clipped("cable", [CENTRE + towards(s * a, p) * CABIN for a, p in ((102.5, -27), (102.5, -12), (102, 4), (98, 18), (90, 32), (86.0, 43))], 0.0062, 0.13)
        clipped("bluecable", [CENTRE + towards(s * a, p) * CABIN for a, p in ((106.5, -27), (106.5, -11), (105.5, 5), (101, 19), (95, 31), (89.5, 43))], 0.0048, 0.13)


def overhead():
    """the hatch and its trunk, a ring of light round it and the lines that run along the crown"""
    crown = CENTRE + UP * CABIN
    f.lathe("titanium", crown - UP * 0.075, crown + UP * 0.02, [(0.30, 0.5), (0.30, 0.1), (0.285, 0), (0.245, 0), (0.24, 0.3), (0.24, 0.6), (0.18, 0.75), (0.001, 0.78)], 64)
    f.torus("steel", crown - UP * 0.075, UP, 0.115, 0.010, 48, 12)
    for k in range(3):
        a = math.tau * k / 3
        f.rod("steel", crown - UP * 0.075, crown + V((0.115 * math.cos(a), 0.115 * math.sin(a), -0.075)), 0.008, 10)
    f.rod("steel", crown - UP * 0.09, crown + UP * 0.01, 0.018, 14)
    for a0 in np.arange(0, 360, 60):
        arc = [CENTRE + towards(a, 63) * (CABIN - 0.028) for a in np.linspace(a0 + 6, a0 + 54, 12)]
        f.tube("lamp", arc, 0.013, 12)
        f.tube("pale", [CENTRE + towards(a, 63) * (CABIN - 0.010) for a in np.linspace(a0 + 4, a0 + 56, 12)], 0.022, 10)
    f.tube("rack", [CENTRE + towards(a, 54.5) * (CABIN - 0.017) for a in np.linspace(117, 243, 60)], 0.0165, 16)
    for azimuth in (117, 150, 180, 210, 243):
        with hung(azimuth, 54.5, CABIN - 0.018):
            f.box("steel", (0, 0, 0.002), (0.016, 0.046, 0.040), 0.004, 2)
    for k, azimuth in enumerate(np.linspace(124, 236, 9)):
        r = 0.009 + 0.0025 * (k % 3)
        path = [CENTRE + towards(azimuth + 2.6 * math.sin(3 * t + k), lerp(54.0, 27, t)) * (CABIN - r - 0.002) for t in np.linspace(0, 1, 18)]
        f.tube("bluecable" if k % 4 == 1 else "cable", path, r, 12)
        f.lathe("black", path[0], path[2], [(r + 0.0060, 0), (r + 0.0060, 0.70), (r + 0.0025, 0.78), (r + 0.0025, 1)], 18)
    for k in range(3):
        f.tube("cable", [CENTRE + towards(a, 47 - 1.4 * k - 17 * ease(92 - 2.4 * k, 116 - 2.4 * k, abs(a))) * (CABIN - 0.022) for a in np.linspace(-118 + 2.4 * k, 118 - 2.4 * k, 110)], 0.0085, 10)
    for s in SIDES:
        for a in (8, 32, 52, 74):
            with hung(s * a, 45.6, CABIN - 0.02):
                f.box("strap", (0, 0, 0), (0.016, 0.082, 0.032), 0.006, 2)
        for a, wide in JUNCTIONS:
            with hung(s * a, 45.6, CABIN - 0.024):
                f.box("rack", (0, 0, 0), (wide, 0.088, 0.050), 0.006, 2)
                f.box("module", (0, 0, 0.0255), (wide - 0.010, 0.078, 0.0030), 0.0014, 2)
                for x in SIDES:
                    for y in SIDES:
                        f.screw("steel", x * (wide / 2 - 0.010), y * 0.033, 0.0270, 0.0034)


def pilot_box():
    """the box the pilot flies her from, on a stalk below the forward window"""
    at = V((CREW[0] + 0.56, -0.30, CREW[2] - 0.47))
    f.rod("steel", (at.x, at.y, FLOOR), at, 0.018, 14)
    with f.wall(at, V((0, -1, 0)), V((0.95, 0, 0.32)).normalized()):
        f.box("rack", (0, 0, 0), (0.26, 0.15, 0.055), 0.010, 2)
        for x in (-0.075, 0.075):
            f.lathe("black", (x, 0.01, 0.027), (x, 0.01, 0.095), [(0.026, 0), (0.022, 0.15), (0.008, 0.25), (0.008, 0.45), (0.016, 0.55), (0.018, 0.85), (0.010, 0.98), (0.001, 1)], 24)
        for i in range(5):
            f.lathe(("red", "white", "green", "white", "yellow")[i], (-0.05 + 0.025 * i, -0.055, 0.027), (-0.05 + 0.025 * i, -0.055, 0.034), [(0.008, 0), (0.008, 0.7), (0.001, 1)], 14)
    f.tube("cable", f.curve([at + V((-0.02, 0.10, -0.03)), at + V((-0.12, 0.16, -0.10)), V((CREW[0] + 0.30, -0.50, FLOOR + 0.02)), V((CREW[0] - 0.05, -0.66, FLOOR + 0.03))], 10), 0.008, 10)


def bottle(mat, a, b, r, cell):
    way = (b - a).normalized()
    long = (b - a).length
    dome = [(r * math.sin(t), (r - r * math.cos(t)) * 0.75 / long) for t in np.linspace(0.12, math.pi / 2, 9)]
    f.lathe(mat, a, b, dome + [(x, 1 - y) for x, y in dome[::-1]], 48)
    neck = a - way * 0.004
    f.lathe("steel", a + way * 0.010, a - way * 0.046, [(0.019, 0), (0.019, 0.30), (0.013, 0.36), (0.013, 1)], 24)
    side = way.cross(UP).normalized()
    f.lathe("steel", neck - way * 0.026, neck - way * 0.026 + side * 0.034, [(0.0085, 0), (0.0085, 1)], 16)
    knob = neck - way * 0.026 - side * 0.012
    f.lathe("black", knob, knob - side * 0.024, [(0.010, 0), (0.021, 0.2), (0.022, 0.8), (0.018, 1)], 14)
    for t in (0.27, 0.74):
        p = a.lerp(b, t)
        f.torus("strap", p, way, r + 0.0008, 0.0030, 48, 6)
        f.torus("strap", p + way * 0.010, way, r + 0.0008, 0.0030, 48, 6)
        f.torus("strap", p + way * 0.005, way, r + 0.0006, 0.0034, 48, 6)
    face = (CENTRE + UP * 0.25 - a.lerp(b, 0.5)).normalized()
    face = (face - way * face.dot(way)).normalized()
    rise = way.cross(face)
    rise = rise if rise.z > 0 else -rise
    right = rise.cross(face)
    cells = PRINTS[cell]
    rows = 9
    ends = ((a + b) / 2 - right * 0.050, (a + b) / 2 + right * 0.050)
    turns = np.linspace(-0.42, 0.42, rows)
    verts = [p + (face * math.cos(t) + rise * math.sin(t)) * (r + 0.0006) for p in ends for t in turns]
    uv = [[(lerp(cells[0], cells[2], k), lerp(cells[1], cells[3], i / (rows - 1))) for k, i in ((0, i), (1, i), (1, i + 1), (0, i + 1))] for i in range(rows - 1)]
    f.add("print", verts, [[i, rows + i, rows + i + 1, i + 1] for i in range(rows - 1)], uv)


def stores():
    for s in SIDES:
        a, b = CENTRE + towards(s * 128, -36) * 0.80, CENTRE + towards(s * 160, -36) * 0.80
        bottle("green" if s > 0 else "white", a, b, 0.058, "oxygen")
    with hung(180, 6, 0.80):
        f.box("pale", (0, 0, -0.07), (0.128, 0.44, 0.16), 0.010, 4)
        for i in range(5):
            f.box("black", (0, 0.11 - 0.022 * i, 0.011), (0.090, 0.007, 0.004), 0.001, 1)
        f.lathe("red", (0, -0.10, 0.01), (0, -0.10, 0.030), [(0.030, 0), (0.030, 0.4), (0.016, 0.7), (0.016, 1), (0.001, 1)], 24)
        printed("tape14", 0, -0.155, 0.090, 0.0123, 0.0115)
        for x in SIDES:
            for y in SIDES:
                cap_screw(x * 0.052, y * 0.206, 0.010, 0.0046)
    with hung(-90, -34, 0.88):
        f.box("rack", (0, 0, -0.006), (0.170, 0.228, 0.004), 0.0018, 2)
        f.box("paper", (0, -0.004, -0.0025), (0.150, 0.200, 0.0035), 0.0008, 1)
        printed("log", 0, -0.004, 0.150, 0.200, -0.0004)
        f.box("steel", (0, 0.104, 0.002), (0.066, 0.020, 0.0085), 0.003, 2)
        with f.turned((0.052, -0.030, 0.004), "Z", 24):
            f.lathe("yellow", (0, -0.062, 0), (0, 0.062, 0), [(0.0008, 0), (0.0036, 0.09), (0.0036, 0.93), (0.0030, 1)], 6)


EYE = V((2.46, 0, -0.865))
VIEWS = {"helm": (EYE, EYE + towards(0, -10), 23), "left": (EYE, EYE + towards(50, 5), 20), "right": (EYE, EYE + towards(-50, 5), 20), "high": (EYE, EYE + towards(0, 32), 20), "ring": (EYE + V((0.08, 0.06, 0.06)), EYE + towards(-24, -4), 45), "back": (CENTRE + V((-0.45, 0, 0.1)), CENTRE + V((1, 0, 0.1)), 15), "port": (CENTRE + V((0.2, -0.3, 0.05)), CENTRE + V((-0.1, 1, 0.05)), 15), "aft": (CENTRE + V((0.5, 0, 0.1)), CENTRE + V((-1, 0.1, 0.1)), 15), "up": (CENTRE + V((-0.3, 0, -0.3)), CENTRE + V((0.2, 0, 1)), 15)}
VIEWS["foot"] = (CENTRE + V((-0.35, 0.35, 0.15)), CENTRE + towards(-55, -24), 18)
VIEWS["foot2"] = (CENTRE + V((-0.35, -0.35, 0.15)), CENTRE + towards(65, -24), 18)
PARTS = (shell, bolster, deck, screens, racks, fittings, overhead, pilot_box, stores)


def picture_it(names):
    assemble("submersible-room", PARTS, COLOURS, {})
    use_gpu(24)
    scene = bpy.context.scene
    scene.view_settings.view_transform = "AgX"
    scene.world = bpy.data.worlds.new("sky")
    scene.world.use_nodes = True
    scene.world.node_tree.nodes["Background"].inputs[0].default_value = (0.05, 0.22, 0.32, 1)
    scene.world.node_tree.nodes["Background"].inputs[1].default_value = 1.0
    bpy.data.materials["acrylic"].node_tree.nodes["Principled BSDF"].inputs["Alpha"].default_value = 0.02
    bpy.data.materials["glass"].node_tree.nodes["Principled BSDF"].inputs["Alpha"].default_value = 0.08
    lamp = bpy.data.materials["lamp"].node_tree.nodes["Principled BSDF"]
    lamp.inputs["Emission Color"].default_value, lamp.inputs["Emission Strength"].default_value = (1, 0.95, 0.86, 1), 14
    for name in names:
        look(f"dr-{name}", *VIEWS[name], (1000, 660), 0.4)


if __name__ == "__main__":
    mode = sys.argv[sys.argv.index("--") + 1]
    if mode == "look":
        picture_it(sys.argv[sys.argv.index("--") + 2:] or list(VIEWS))
    else:
        room.walls = {}
        bake("submersible-room", PARTS, mode, {}, [], COLOURS, {}, clear=("glass", "acrylic"))
