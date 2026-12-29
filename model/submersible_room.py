"""Builds the inside of the submersible's crew sphere and writes /tmp/lv1/submersible-room-raw.glb and its light.
Run: blender -b --factory-startup --python submersible_room.py -- look|draft|final [views]"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from motoryacht_kit import *
from room_bake import assemble, bake, look
from submersible_lines import CABIN, CREW, SHELL, VIEWPORTS, ease, lerp

COLOURS = {
    "liner": ((0.50, 0.51, 0.49), 0.55), "titanium": ((0.40, 0.39, 0.37), 0.35, 0.9), "steel": ((0.55, 0.55, 0.54), 0.3, 1.0), "cushion": ((0.030, 0.034, 0.045), 0.7), "mat": ((0.030, 0.030, 0.032), 0.9), "rack": ((0.055, 0.058, 0.062), 0.5), "module": ((0.16, 0.165, 0.17), 0.45), "pale": ((0.42, 0.43, 0.42), 0.45),
    "black": ((0.018, 0.018, 0.020), 0.5), "cable": ((0.020, 0.020, 0.022), 0.6), "bluecable": ((0.02, 0.07, 0.25), 0.6), "yellow": ((0.75, 0.45, 0.02), 0.4), "green": ((0.03, 0.30, 0.10), 0.4), "red": ((0.55, 0.03, 0.02), 0.4), "white": ((0.75, 0.75, 0.72), 0.4), "facing": ((0.4, 0.42, 0.44), 0.2), "paper": ((0.80, 0.79, 0.74), 0.85),
    "litGreen": ((0.05, 0.6, 0.15), 0.4), "litRed": ((0.7, 0.05, 0.02), 0.4), "litAmber": ((0.8, 0.4, 0.05), 0.4), "litBlue": ((0.05, 0.25, 0.8), 0.4), "lamp": ((0.9, 0.9, 0.85), 0.3), "glass": ((0.5, 0.6, 0.62), 0.03),
}
SIDES = (1, -1)
CENTRE, UP = V(CREW), V((0, 0, 1))
INNER, OUTER, FLOOR = 0.125, 0.182, CREW[2] - 0.62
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


def funnel(at, side, over):
    """the ring bolted round a port and the cone its window sits in, open at both ends"""
    profile = [(INNER + 0.075, 0.030), (INNER + 0.070, 0.012), (INNER + 0.055, 0.0), (INNER + 0.004, 0.0), (INNER, 0.006), (OUTER, SHELL + 0.02 - CABIN + 0.045)]
    around = [side * math.cos(a) + over * math.sin(a) for a in np.linspace(0, math.tau, 72, endpoint=False)]
    verts = [at(CABIN - 0.045 + deep) + way * r for r, deep in profile for way in around]
    f.add("titanium", verts, [[i * 72 + k, (i + 1) * 72 + k, (i + 1) * 72 + (k + 1) % 72, i * 72 + (k + 1) % 72] for i in range(len(profile) - 1) for k in range(72)])


def shell():
    ports = [towards(*at) for at in VIEWPORTS]
    spin, rise = 240, 120
    verts = [CENTRE + V((math.cos(b) * math.cos(a), math.cos(b) * math.sin(a), math.sin(b))) * CABIN for b in np.linspace(-math.pi / 2, math.pi / 2, rise + 1) for a in np.linspace(0, math.tau, spin, endpoint=False)]
    cut = math.asin((INNER + 0.052) / CABIN)
    upper, lower = [], []
    for j in range(rise):
        for i in range(spin):
            quad = [j * spin + i, (j + 1) * spin + i, (j + 1) * spin + (i + 1) % spin, j * spin + (i + 1) % spin]
            way = (sum((verts[k] for k in quad), V((0, 0, 0))) / 4 - CENTRE).normalized()
            if any(way.angle(p) < cut for p in ports):
                continue
            (lower if way.z < -0.42 else upper).append(quad)
    f.add("liner", verts, upper)
    f.add("cushion", verts, lower)
    for way in ports:
        at = lambda d: CENTRE + way * d
        side = way.orthogonal().normalized()
        funnel(at, side, way.cross(side))
        for k in range(12):
            p = at(CABIN - 0.045) + (side * math.cos(math.tau * k / 12) + way.cross(side) * math.sin(math.tau * k / 12)) * (INNER + 0.034)
            f.rod("steel", p, p - way * 0.012, 0.009, 6)
        round_ = [at(SHELL + 0.012) + (side * math.cos(a) + way.cross(side) * math.sin(a)) * (OUTER - 0.004) for a in np.linspace(0, math.tau, 48, endpoint=False)]
        f.add("glass", round_, [list(range(48))[::-1]])


def deck():
    r = math.sqrt(CABIN ** 2 - (FLOOR - CREW[2]) ** 2) + 0.01
    middle = V((CREW[0], 0, FLOOR))
    f.lathe("mat", middle - UP * 0.02, middle, [(r, 0), (r, 1), (0.001, 1)], 72)
    f.lathe("cushion", middle + V((0.02, 0, 0)), middle + V((0.02, 0, 0.10)), [(0.27, 0), (0.29, 0.25), (0.29, 0.7), (0.26, 0.95), (0.18, 1.02), (0.001, 1)], 56)
    for s in SIDES:
        f.lathe("cushion", middle + V((-0.40, s * 0.30, 0)), middle + V((-0.40, s * 0.30, 0.09)), [(0.19, 0), (0.21, 0.25), (0.21, 0.7), (0.18, 0.95), (0.12, 1.02), (0.001, 1)], 48)


def screen(azimuth, pitch, away, cell, w=0.30, h=0.19):
    with hung(azimuth, pitch, away):
        f.box("black", (0, 0, -0.012), (w + 0.035, h + 0.035, 0.034), 0.010, 2)
        f.quad("facing", (0, 0, 0.0062), w, h, CELLS[cell])
        f.rod("steel", (0, 0, -0.02), (0, 0, -(CABIN - away) - 0.01), 0.018, 14)
        f.box("litGreen", (w / 2 - 0.02, -h / 2 - 0.009, 0.006), (0.006, 0.004, 0.003), 0.001, 1)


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
        kind = seed % 4
        if kind == 0:
            for i in range(6):
                for j in range(2):
                    x, y = lerp(-w / 2 + 0.035, w / 2 - 0.035, i / 5), (j - 0.5) * h * 0.46
                    f.lathe("steel", (x, y, 0), (x, y, 0.006), [(0.008, 0), (0.008, 0.7), (0.004, 1)], 12)
                    f.rod("steel", (x, y, 0.004), (x, y + (0.008 if rng.random() < 0.7 else -0.008), 0.022), 0.0026, 8)
                    f.box(("litGreen", "litGreen", "litAmber", "litGreen", "litRed")[int(rng.integers(5))], (x, y + 0.020, 0.001), (0.006, 0.006, 0.004), 0.001, 1)
        elif kind == 1:
            for i in range(3):
                x = lerp(-w / 2 + 0.05, w / 2 - 0.05, i / 2)
                f.lathe("black", (x, 0, 0), (x, 0, 0.022), [(0.020, 0), (0.020, 0.2), (0.015, 0.3), (0.014, 0.95), (0.001, 1)], 24)
                f.box("white", (x, 0.008, 0.022), (0.002, 0.011, 0.001), 0.0004, 1)
                f.box("litBlue" if i == 1 else "litGreen", (x, h * 0.36, 0.001), (0.006, 0.006, 0.004), 0.001, 1)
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
            f.tube("rack", curve, 0.012, 10)
    for k, azimuth in enumerate((-41, 41)):
        module(azimuth, 12, 0.20, 0.085, 4 + 4 * k, 0.86)
    module(0, 13, 0.24, 0.085, 5, 0.88)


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
    for k, azimuth in enumerate(np.linspace(106, 254, 9)):
        path = [CENTRE + towards(azimuth + 6 * math.sin(3 * t + k), lerp(64, 27, t)) * (CABIN - 0.018 - 0.012 * (k % 2)) for t in np.linspace(0, 1, 14)]
        f.tube("bluecable" if k % 4 == 1 else "cable", path, 0.009 + 0.003 * (k % 3), 10)
    for k in range(3):
        f.tube("cable", [CENTRE + towards(a, 47 - 1.4 * k - 17 * ease(88, 112, abs(a))) * (CABIN - 0.022) for a in np.linspace(-114, 114, 72)], 0.0085, 8)
    for s in SIDES:
        for a in (20, 50, 80):
            with hung(s * a, 45, CABIN - 0.02):
                f.box("pale", (0, 0, 0), (0.018, 0.085, 0.030), 0.004, 2)
        f.tube("yellow", [CENTRE + towards(s * a, p) * (CABIN - d) for a, p, d in ((30, 3, 0.0), (30, 3, 0.055), (32, -6, 0.055), (32, -6, 0.0))], 0.010, 12)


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


def stores():
    for s in SIDES:
        a = CENTRE + towards(s * 128, -36) * 0.80
        b = CENTRE + towards(s * 160, -36) * 0.80
        f.lathe("green" if s > 0 else "white", a, b, [(0.02, 0), (0.05, 0.05), (0.058, 0.16), (0.058, 0.90), (0.040, 0.98), (0.001, 1)], 28)
        f.lathe("steel", a, a + (a - b).normalized() * 0.05, [(0.018, 0), (0.018, 0.6), (0.026, 0.6), (0.026, 1), (0.001, 1)], 16)
        for t in (0.3, 0.72):
            f.torus("steel", a.lerp(b, t), (b - a).normalized(), 0.060, 0.006, 32, 8)
    with hung(180, 6, 0.80):
        f.box("pale", (0, 0, -0.04), (0.22, 0.44, 0.10), 0.014, 4)
        for i in range(5):
            f.box("black", (0, 0.11 - 0.022 * i, 0.011), (0.15, 0.007, 0.004), 0.001, 1)
        f.lathe("red", (0, -0.10, 0.01), (0, -0.10, 0.030), [(0.030, 0), (0.030, 0.4), (0.016, 0.7), (0.016, 1), (0.001, 1)], 24)
    with hung(-90, -34, 0.88):
        f.box("paper", (0, 0, 0), (0.15, 0.20, 0.012), 0.002, 1)
        f.box("steel", (0, 0.10, 0.009), (0.06, 0.018, 0.010), 0.003, 1)


VIEWS = {"helm": (HELM, HELM + towards(0, -12), 20), "back": (CENTRE + V((-0.45, 0, 0.1)), CENTRE + V((1, 0, 0.1)), 15), "port": (CENTRE + V((0.2, -0.3, 0.05)), CENTRE + V((-0.1, 1, 0.05)), 15), "aft": (CENTRE + V((0.5, 0, 0.1)), CENTRE + V((-1, 0.1, 0.1)), 15), "up": (CENTRE + V((-0.3, 0, -0.3)), CENTRE + V((0.2, 0, 1)), 15)}
PARTS = (shell, deck, screens, racks, overhead, pilot_box, stores)


def picture_it(names):
    assemble("submersible-room", PARTS, COLOURS, {})
    use_gpu(24)
    scene = bpy.context.scene
    scene.view_settings.view_transform = "AgX"
    scene.world = bpy.data.worlds.new("sky")
    scene.world.use_nodes = True
    scene.world.node_tree.nodes["Background"].inputs[0].default_value = (0.05, 0.22, 0.32, 1)
    scene.world.node_tree.nodes["Background"].inputs[1].default_value = 1.0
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
        bake("submersible-room", PARTS, mode, {}, [], COLOURS, {}, clear=("glass",))
