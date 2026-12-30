"""Builds the inside of the ferry's wheelhouse and writes /tmp/lv1/ferry-bridge-raw.glb and its light.
Run: blender -b --factory-startup --python ferry_bridge.py -- look|draft|final [views]"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
import freighter_bridge as standard
from ferry import *
from room_kit import binoculars, mug

COLOURS.update({k: v for k, v in standard.COLOURS.items() if k not in COLOURS})
COLOURS.update({
    "liner": ((0.62, 0.61, 0.55), 0.5), "ceiling": ((0.60, 0.61, 0.60), 0.45), "floor": ((0.055, 0.095, 0.12), 0.6), "wood": ((0.30, 0.13, 0.05), 0.35), "desk": ((0.045, 0.047, 0.050), 0.4), "bench": ((0.10, 0.10, 0.105), 0.5),
    "frame": ((0.030, 0.045, 0.055), 0.45), "cream": ((0.60, 0.54, 0.38), 0.45), "ball": ((0.004, 0.10, 0.045), 0.3), "chrome": ((0.62, 0.62, 0.62), 0.12, 1.0), "leather": ((0.012, 0.028, 0.024), 0.45), "sheetpaper": ((0.75, 0.75, 0.70), 0.8), "clearfloor": ((0.1, 0.1, 0.1), 0.5),
})
AFT, TOP = 44.26, HOUSE_DECK + 2.62
AHEAD, RISE = 50.55 - standard.HOUSE_FORE, HOUSE_DECK - standard.FLOOR
STEERING = standard.STEERING + V((AHEAD, 0, RISE))
z = lambda h: HOUSE_DECK + h


def moved(part):
    """sets a standard fitting the same distance from these windows as from its own"""
    with f.frame(Matrix.Translation((AHEAD, 0, RISE))):
        part()


def shell():
    line, ref = seams(), (47, 0, z(1.3))
    inset = lambda p, h: leaning(p, h, 0.09)
    floor_ = [V((AFT, 4.80))] + [inset(p, HOUSE_DECK).xy for p in line[1:-1]] + [V((AFT, -4.80))]
    over = [V((AFT, 4.95))] + [(leaning(p, HEAD, -0.06)).xy for p in line[1:-1]] + [V((AFT, -4.95))]
    flat("floor", floor_, z(0.004))
    flat("ceiling", over, TOP, up=False)
    sheet("liner", [[inset(p, h) for p in line] for h in (HOUSE_DECK, SILL)], ref, flip=True)
    sheet("frame", [[inset(p, HEAD) for p in line], [V((*q, TOP + 0.01)) for q in over]], ref, flip=True)
    f.add("liner", [V((AFT, y, h)) for y, h in ((-4.95, HOUSE_DECK), (4.95, HOUSE_DECK), (4.95, TOP), (-4.95, TOP))], [[0, 1, 2, 3]])
    for p in line:
        beam("frame", inset(p, SILL - 0.02), inset(p, HEAD + 0.02), 0.11, 0.10, 0.02)
    for a, b in zip(line, line[1:]):
        if max(a.x, b.x) < DOOR_POST:
            sheet("liner", [[inset(p, h) for p in (a, b)] for h in (SILL - 0.01, HEAD + 0.01)], ref, flip=True)
            continue
        middle = (inset(a, z(1.7)) + inset(b, z(1.7))) / 2
        q = [inset(p, h).lerp(middle, 0.055) for p, h in ((a, SILL), (b, SILL), (b, HEAD), (a, HEAD))]
        into = (V((46.5, 0, z(1.7))) - middle).normalized()
        for u, v in zip(q, q[1:] + q[:1]):
            beam("wood", u + into * 0.02, v + into * 0.02, 0.075, 0.075, 0.02)
        way = (b - a).normalized()
        inner = V((way.y, -way.x))
        beam("wood", V((*(a + inner * 0.13), SILL - 0.09)), V((*(b + inner * 0.13), SILL - 0.09)), 0.22, 0.05, 0.015)
    for y in np.arange(-4.6, 4.61, 0.42):
        ends_ = 50.6 if abs(y) < 2.7 else 49.2
        f.box("dark", ((AFT + ends_) / 2, y, TOP - 0.001), (ends_ - AFT, 0.016, 0.006), 0.002, 1)
    for x in (45.9, 48.4):
        for y in (-2.94, 0.0, 2.94):
            f.box("steel", (x, y, TOP - 0.012), (1.26, 0.32, 0.024), 0.008, 1)
            f.box("lamp", (x, y, TOP - 0.022), (1.20, 0.26, 0.024), 0.008, 1)
    for side in SIDES:
        door("wood", (45.0, side * 4.80, HOUSE_DECK - 0.12), (0, -side, 0), 0.9, 2.05)
        f.box("rubber", (45.0, side * 4.25, z(0.012)), (1.1, 0.8, 0.022), 0.008, 1)
    door("wood", (AFT + 0.02, 0.9, HOUSE_DECK - 0.12), (1, 0, 0), 0.9, 2.05, light=False)
    with f.wall((AFT + 0.03, -0.9, z(1.75)), (0, 1, 0), UP):
        f.box("wood", (0, 0, 0.02), (1.25, 0.85, 0.05), 0.015, 2)
        standard.printed("paper", (0, 0, 0.048), 1.12, 0.74)


def stool(x, y, turn):
    """a high padded chair on a bent chrome frame"""
    with f.turned((x, y, HOUSE_DECK), "Z", turn):
        for s in SIDES:
            path = [(0.30, s * 0.27, 0.03), (-0.30, s * 0.27, 0.03), (-0.26, s * 0.27, 0.40), (-0.22, s * 0.27, 0.78), (-0.32, s * 0.27, 1.30)]
            f.tube("chrome", f.curve(path, 7), 0.016, 10)
            f.tube("chrome", f.curve([(0.30, s * 0.27, 0.03), (0.26, s * 0.27, 0.42), (0.25, s * 0.27, 0.78), (0.24, s * 0.27, 0.98), (0.10, s * 0.27, 1.01), (-0.26, s * 0.27, 1.00)], 7), 0.016, 10)
            f.box("leather", (0.0, s * 0.27, 1.035), (0.34, 0.065, 0.045), 0.02, 4)
        for u, h in ((0.28, 0.30), (-0.27, 0.30), (0.25, 0.74), (-0.22, 0.74)):
            f.rod("chrome", (u, -0.27, h), (u, 0.27, h), 0.013, 10)
        f.box("leather", (0.01, 0, 0.80), (0.50, 0.50, 0.11), 0.045, 4)
        with f.turned((-0.285, 0, 1.18), "Y", -9):
            f.box("leather", (0, 0, 0), (0.09, 0.50, 0.40), 0.04, 4)


def seats():
    stool(47.35, 2.15, 4)
    stool(47.35, -2.15, -6)


def binnacle():
    """the magnetic compass with its green correcting spheres"""
    x, y = 48.1, -3.72
    f.lathe("wood", (x, y, HOUSE_DECK), (x, y, z(0.92)), [(0.24, 0), (0.24, 0.05), (0.18, 0.10), (0.17, 0.85), (0.22, 0.95), (0.22, 1)], 28)
    f.lathe("bronze", (x, y, z(0.92)), (x, y, z(1.10)), [(0.22, 0), (0.225, 0.3), (0.215, 0.9), (0.20, 1), (0.185, 1), (0.18, 0.72)], 36)
    f.lathe("dark", (x, y, z(1.02)), (x, y, z(1.06)), [(0.182, 0), (0.182, 1)], 36)
    f.lathe("sheetpaper", (x, y, z(1.055)), (x, y, z(1.064)), [(0.15, 0), (0.15, 1)], 40)
    f.lathe("dark", (x, y, z(1.062)), (x, y, z(1.068)), [(0.095, 0), (0.095, 1)], 36)
    for s in SIDES:
        f.box("steel", (x, y + s * 0.27, z(0.93)), (0.07, 0.14, 0.03), 0.006, 1)
        c = V((x, y + s * 0.36, z(1.03)))
        f.lathe("ball", c - UP * 0.105, c + UP * 0.105, [(0.105 * math.sin(a), (1 - math.cos(a)) / 2) for a in np.linspace(0.02, math.pi - 0.02, 14)], 26)


def telegraphs():
    """the propulsion levers beside the helm"""
    for s in SIDES:
        c = V((STEERING.x + 0.30, s * 0.78, HOUSE_DECK))
        f.box("desk", c + UP * 0.46, (0.34, 0.30, 0.92), 0.03, 2)
        f.lathe("steel", c + V((0, -0.10, 0.93)), c + V((0, 0.10, 0.93)), [(0.13, 0), (0.14, 0.1), (0.14, 0.9), (0.13, 1)], 28)
        f.rod("chrome", c + UP * 0.93, c + V((0.10, 0, 1.20)), 0.013, 10)
        f.lathe("ball" if s < 0 else "red", c + V((0.09, 0, 1.17)), c + V((0.115, 0, 1.25)), [(0.012, 0), (0.034, 0.25), (0.036, 0.7), (0.012, 1)], 18)


def after_wall():
    """the chart table, lockers and the gear hung on the after bulkhead"""
    x, y, wide = AFT + 0.45, -3.2, 2.5
    f.box("cream", (x, y, z(0.44)), (0.84, wide - 0.06, 0.88), 0.02, 1)
    f.box("wood", (x + 0.02, y, z(0.91)), (0.94, wide, 0.055), 0.02, 2)
    for k in range(3):
        for u in (-0.61, 0.61):
            f.box("cream", (x + 0.425, y + u, z(0.18 + 0.26 * k)), (0.02, 1.14, 0.235), 0.006, 1)
            f.rod("steel", (x + 0.455, y + u - 0.13, z(0.18 + 0.26 * k)), (x + 0.455, y + u + 0.13, z(0.18 + 0.26 * k)), 0.009, 8)
            for v in (-0.11, 0.11):
                f.rod("steel", (x + 0.430, y + u + v, z(0.18 + 0.26 * k)), (x + 0.457, y + u + v, z(0.18 + 0.26 * k)), 0.006, 8)
    with f.wall((x + 0.02, y, z(0.940)), (0, -1, 0), (1, 0, 0)):
        standard.printed("chart", (-0.35, 0, 0), 1.0, 0.70)
    binoculars(V((x + 0.15, y + 0.75, z(0.94))), 20)
    mug(V((x + 0.22, y - 1.0, z(0.94))))
    f.box("cream", (AFT + 0.26, 3.2, z(1.0)), (0.50, 1.9, 2.0), 0.025, 2)
    for u in (-0.47, 0.47):
        f.box("cream", (AFT + 0.515, 3.2 + u, z(1.0)), (0.02, 0.90, 1.88), 0.008, 1)
        f.box("steel", (AFT + 0.535, 3.2 + u * 0.16, z(1.02)), (0.03, 0.03, 0.18), 0.008, 1)
    for x_, y_ in ((AFT + 0.17, -0.12),):
        f.lathe("red", (x_, y_, z(0.10)), (x_, y_, z(0.66)), [(0.06, 0), (0.085, 0.03), (0.085, 0.82), (0.05, 0.92), (0.03, 1)], 24)
        f.box("steel", (x_ - 0.10, y_, z(0.5)), (0.04, 0.20, 0.05), 0.006, 1)
        f.box("steel", (x_, y_, z(0.70)), (0.14, 0.04, 0.05), 0.01, 1)
        f.cable("rubber", [(x_ + 0.03, y_, z(0.70)), (x_ + 0.12, y_ + 0.04, z(0.55)), (x_ + 0.10, y_ + 0.04, z(0.30))], 0.011)


def consoles(): moved(standard.consoles)
def helm(): moved(standard.helm)


def overhead():
    """a small bank of repeaters hung over the middle windows"""
    c = V((50.40, 0, z(2.44)))
    with f.wall(c, (0, -1, 0), V((0.35, 0, 0.94))):
        f.box("desk", (0, 0, -0.09), (2.5, 0.32, 0.20), 0.03, 2)
        for u, cell in ((-0.9, "speed"), (0.0, "heading"), (0.9, "rudder")):
            f.lathe("plastic", (u, 0, 0.0), (u, 0, 0.035), [(0.140, 0), (0.140, 0.7), (0.130, 1), (0.120, 1), (0.120, 0.3)], 36)
            a, b, e, g = standard.CELLS[cell]
            ring = [(math.cos(t), math.sin(t)) for t in np.linspace(0, math.tau, 40, endpoint=False)]
            f.add("facing", [V((u + 0.121 * p, 0.121 * q, 0.014)) for p, q in ring], [list(range(40))], [[((a + e) / 2 + 0.119 * p, (b + g) / 2 + 0.238 * q) for p, q in ring]])
        for u in (-0.45, 0.45):
            standard.buttons(u, 0, 2, 4, 0.5, 0.032)
    for y in (-1.1, 1.1):
        f.rod("steel", (50.36, y, z(2.50)), (50.36, y, TOP + 0.02), 0.018, 10)


BRIDGE_PARTS = (shell, consoles, helm, telegraphs, seats, binnacle, overhead, after_wall)
INSIDE_VIEWS = {"helm": ((STEERING.x - 1.05, 0, z(1.74)), (52.0, 0, z(1.25)), 18), "aft": ((49.4, 1.4, z(1.8)), (44.2, -0.9, z(1.0)), 17), "wing": ((45.2, 2.6, z(1.75)), (49.8, -3.4, z(1.0)), 18), "side": ((46.4, -1.2, z(1.7)), (49.6, 4.4, z(1.1)), 18)}


if __name__ == "__main__":
    mode = sys.argv[sys.argv.index("--") + 1]
    if mode == "look":
        assemble("ferry-bridge", BRIDGE_PARTS, COLOURS, {})
        use_gpu(48)
        scene = bpy.context.scene
        scene.view_settings.view_transform = "AgX"
        scene.world = bpy.data.worlds.new("sky")
        scene.world.use_nodes = True
        scene.world.node_tree.nodes["Background"].inputs[0].default_value = (0.62, 0.74, 0.88, 1)
        scene.world.node_tree.nodes["Background"].inputs[1].default_value = 3
        for name in sys.argv[sys.argv.index("--") + 2:] or list(INSIDE_VIEWS):
            look(f"fe-in-{name}", *INSIDE_VIEWS[name], (1200, 800), 0.4)
    else:
        room.walls = {}
        bake("ferry-bridge", BRIDGE_PARTS, mode, {}, [], COLOURS, {}, samples=200)
