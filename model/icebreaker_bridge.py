"""Builds the inside of the icebreaker's bridge and writes /tmp/lv1/icebreaker-bridge-raw.glb and its light.
Run: blender -b --factory-startup --python icebreaker_bridge.py -- look|draft|final [views]"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
import freighter_bridge as standard
from icebreaker import *
from room_kit import binoculars, mug

COLOURS.update({k: v for k, v in standard.COLOURS.items() if k not in COLOURS})
COLOURS.update({
    "liner": ((0.62, 0.63, 0.60), 0.5), "ceiling": ((0.64, 0.65, 0.63), 0.6), "floor": ((0.060, 0.075, 0.085), 0.55), "desk": ((0.33, 0.36, 0.35), 0.45), "bench": ((0.10, 0.11, 0.115), 0.5), "frame": ((0.50, 0.51, 0.49), 0.5),
    "wood": ((0.28, 0.14, 0.06), 0.35), "chrome": ((0.62, 0.62, 0.62), 0.14, 1.0), "leather": ((0.016, 0.017, 0.020), 0.45), "brass": ((0.62, 0.42, 0.14), 0.25, 1.0), "sheetpaper": ((0.75, 0.75, 0.70), 0.8),
})
AFT, CEILING = 14.30, BRIDGE + 2.66
AHEAD, RISE = HOUSE_FORE + 0.28 - standard.HOUSE_FORE, BRIDGE - standard.FLOOR
STEERING = standard.STEERING + V((AHEAD, 0, RISE))
z = lambda h: BRIDGE + h


def moved(part, ahead=AHEAD):
    """sets a standard fitting the same distance from these windows as from its own"""
    with f.frame(Matrix.Translation((ahead, 0, RISE))):
        part()


def shell():
    line, ref = bridge_seams(), (17.5, 0, z(1.3))
    inset = lambda p, h, d=0.09: leaning(p, h, d)
    ends = [V((AFT, WING_HALF)), *line, V((AFT, -WING_HALF))]
    flat("floor", [inset(p, BRIDGE).xy for p in ends], z(0.004))
    over = [inset(p, HEAD, -0.06).xy for p in ends]
    flat("ceiling", over, CEILING, up=False)
    sheet("liner", [[inset(p, h) for p in ends] for h in (BRIDGE, SILL)], ref, flip=True)
    sheet("frame", [[inset(p, HEAD) for p in ends], [V((*q, CEILING + 0.01)) for q in over]], ref, flip=True)
    f.add("liner", [V((AFT, y, h)) for y, h in ((-WING_HALF - LEAN, BRIDGE), (WING_HALF + LEAN, BRIDGE), (WING_HALF + LEAN, CEILING), (-WING_HALF - LEAN, CEILING))], [[0, 1, 2, 3]])
    for p in line:
        beam("frame", inset(p, SILL - 0.02), inset(p, HEAD + 0.02), 0.12, 0.10, 0.02)
    for a, b in zip(line, line[1:]):
        middle = (inset(a, z(1.7)) + inset(b, z(1.7))) / 2
        q = [inset(p, h).lerp(middle, 0.05) for p, h in ((a, SILL), (b, SILL), (b, HEAD), (a, HEAD))]
        into = (V((17.5, 0, z(1.7))) - middle).normalized()
        for u, v in zip(q, q[1:] + q[:1]):
            beam("rubber", u + into * 0.01, v + into * 0.01, 0.05, 0.035, 0.01)
        way = (b - a).normalized()
        inner = V((way.y, -way.x))
        beam("frame", V((*(a + inner * 0.13), SILL - 0.06)), V((*(b + inner * 0.13), SILL - 0.06)), 0.20, 0.05, 0.015)
        beam("wood", V((*(a + inner * 0.30), SILL - 0.13)), V((*(b + inner * 0.30), SILL - 0.13)), 0.055, 0.055, 0.022)
        f.rod("steel", V((*((a + b) / 2 + inner * 0.30), SILL - 0.13)), V((*((a + b) / 2 + inner * 0.07), SILL - 0.13)), 0.012, 8)
    fore = HOUSE_FORE + 0.2
    for y in np.arange(-10.4, 10.5, 1.3):
        ends_ = fore if abs(y) < 9.0 else fore - 1.6
        f.box("dark", ((AFT + ends_) / 2, y, CEILING - 0.001), (ends_ - AFT, 0.012, 0.006), 0.002, 1)
    for x in (15.9, 18.5, 21.0):
        for y in (-9.1, -5.85, -1.95, 1.95, 5.85, 9.1):
            f.box("steel", (x, y, CEILING - 0.012), (0.34, 1.26, 0.024), 0.008, 1)
            f.box("lamp", (x, y, CEILING - 0.022), (0.28, 1.20, 0.024), 0.008, 1)
    for y in (-2.0, 2.0):
        f.tube("steel", f.curve([V((14.9, y, CEILING)), V((14.95, y, CEILING - 0.14)), V((15.1, y, CEILING - 0.17)), V((21.3, y, CEILING - 0.17)), V((21.45, y, CEILING - 0.14)), V((21.5, y, CEILING))], 6), 0.017, 10)
        for x in (17.2, 19.3):
            f.rod("steel", (x, y, CEILING - 0.17), (x, y, CEILING), 0.012, 8)
    for y in (-3.6, 3.6):
        door("wood", (AFT + 0.02, y, BRIDGE), (1, 0, 0), light=False)


def consoles(): moved(standard.consoles)
def helm(): moved(standard.helm)
def seats(): moved(standard.seats)
def overhead(): moved(standard.overhead)
def chart_room(): moved(standard.chart_room, AFT - standard.WHEELHOUSE_AFT)


def island():
    """the plotting table amidships with its chart, lamp and fiddle rail"""
    x, y, long, wide = 17.35, 0.0, 1.25, 2.3
    f.box("bench", (x, y, z(0.05)), (long - 0.16, wide - 0.16, 0.10), 0.02, 1)
    f.box("desk", (x, y, z(0.49)), (long - 0.08, wide - 0.08, 0.82), 0.02, 2)
    f.box("wood", (x, y, z(0.925)), (long, wide, 0.055), 0.02, 2)
    for side in SIDES:
        f.box("wood", (x, y + side * (wide / 2 - 0.02), z(0.965)), (long, 0.035, 0.04), 0.012, 2)
        f.box("wood", (x + side * (long / 2 - 0.02), y, z(0.965)), (0.035, wide, 0.04), 0.012, 2)
        for k in range(4):
            for u in (-0.56, 0.56):
                f.box("bench", (x + side * (long / 2 - 0.035), u, z(0.20 + 0.18 * k)), (0.02, 1.06, 0.16), 0.006, 1)
                f.rod("steel", (x + side * (long / 2 - 0.008), u - 0.14, z(0.21 + 0.18 * k)), (x + side * (long / 2 - 0.008), u + 0.14, z(0.21 + 0.18 * k)), 0.008, 8)
    with f.wall((x + 0.02, y - 0.35, z(0.956)), (0, -1, 0), (1, 0, 0)):
        standard.printed("chart", (0, 0, 0), 1.2, 0.84)
    binoculars(V((x - 0.18, y + 0.62, z(0.953))), 35)
    mug(V((x + 0.36, y + 0.90, z(0.953))))
    f.rod("brass", (x - 0.2, y + 0.42, z(0.962)), (x + 0.24, y + 0.46, z(0.962)), 0.008, 8)
    f.tube("steel", f.curve([V((x - 0.52, y + 1.0, z(0.95))), V((x - 0.52, y + 1.0, z(1.30))), V((x - 0.40, y + 0.80, z(1.46))), V((x - 0.24, y + 0.58, z(1.40)))], 8), 0.010, 10)
    f.lathe("dark", (x - 0.26, y + 0.61, z(1.43)), (x - 0.20, y + 0.53, z(1.33)), [(0.022, 0), (0.040, 0.3), (0.062, 1), (0.055, 1), (0.03, 0.4)], 22)


def propulsion():
    """the three-shaft throttle stand to starboard of the wheel"""
    x, y = STEERING.x + 0.26, -0.78
    f.box("bench", (x, y, z(0.05)), (0.46, 0.58, 0.10), 0.02, 1)
    with f.wall((x + 0.25, y - 0.27, BRIDGE), (-1, 0, 0), UP):
        f.prism("desk", [(0.03, 0.10), (0.40, 0.10), (0.46, 0.84), (0.42, 0.93), (0.10, 1.08), (0.03, 1.06)], 0, 0.54, 0.02, 2)
    with f.wall((x - 0.012, y, z(1.022)), (0, -1, 0), V((0.32, 0, 0.15))):
        f.box("dark", (0, 0.0, 0.004), (0.48, 0.30, 0.016), 0.008, 2)
        for u, on in zip((-0.15, 0.0, 0.15), (0.045, 0.030, 0.045)):
            f.box("plastic", (u, 0, 0.012), (0.030, 0.24, 0.006), 0.003, 1)
            for k in range(-4, 5):
                f.box("sheetpaper", (u + 0.028, k * 0.026, 0.0130), (0.018 if k % 2 == 0 else 0.010, 0.003, 0.002), 0.001, 1)
            f.rod("chrome", (u, on, 0.006), (u, on + 0.022, 0.125), 0.008, 12)
            f.lathe("black", (u, on + 0.018, 0.105), (u, on + 0.032, 0.178), [(0.012, 0), (0.019, 0.2), (0.022, 0.65), (0.016, 0.92), (0.004, 1)], 22)


def wings():
    """the conning stands at the windows on either side"""
    for s in SIDES:
        x, y = 20.55, s * 9.75
        f.box("bench", (x, y, z(0.05)), (0.66, 0.82, 0.10), 0.02, 1)
        f.box("desk", (x, y, z(0.52)), (0.74, 0.90, 0.88), 0.03, 2)
        with f.wall((x, y, z(1.03)), (0, -1, 0), V((0.93, 0, 0.30))):
            f.box("dark", (0, 0, -0.03), (0.86, 0.70, 0.09), 0.03, 2)
            with f.wall((-0.17, 0.08, 0.017), (1, 0, 0), (0, 1, 0)):
                standard.screen("conning", 0, 0, 0.40, 0.26)
            standard.buttons(0.25, 0.09, 5, 6, 0.3)
            for u in (0.12, 0.24, 0.36):
                f.rod("chrome", (u, -0.20, 0.01), (u, -0.18, 0.09), 0.007, 10)
                f.lathe("black", (u, -0.185, 0.075), (u, -0.175, 0.128), [(0.010, 0), (0.016, 0.25), (0.018, 0.7), (0.003, 1)], 18)
        f.tube("steel", f.curve([V((x - 0.37, y - 0.36, z(0.80))), V((x - 0.46, y - 0.34, z(0.82))), V((x - 0.46, y + 0.34, z(0.82))), V((x - 0.37, y + 0.36, z(0.80)))], 6), 0.016, 10)


def searchlights():
    """the grips that train the searchlights on the roof"""
    for y in (-4.6, 4.6):
        x = 22.15
        f.lathe("steel", (x, y, CEILING), (x, y, CEILING - 0.05), [(0.10, 0), (0.10, 0.6), (0.06, 1)], 28)
        f.rod("steel", (x, y, CEILING), (x, y, CEILING - 0.36), 0.020, 14)
        f.lathe("brass", (x, y, CEILING - 0.30), (x, y, CEILING - 0.40), [(0.022, 0), (0.036, 0.25), (0.036, 0.75), (0.022, 1)], 24)
        for s in SIDES:
            f.rod("steel", (x, y, CEILING - 0.35), (x - 0.02, y + s * 0.20, CEILING - 0.37), 0.010, 10)
            f.rod("rubber", (x - 0.012, y + s * 0.11, CEILING - 0.361), (x - 0.021, y + s * 0.21, CEILING - 0.371), 0.017, 12)


BRIDGE_PARTS = (shell, consoles, helm, seats, overhead, chart_room, island, propulsion, wings, searchlights)
INSIDE_VIEWS = {"helm": ((STEERING.x - 1.05, 0, z(1.74)), (24.0, 0, z(1.25)), 18), "aft": ((21.4, 3.0, z(1.8)), (14.3, -1.6, z(1.0)), 17), "wing": ((16.0, 2.6, z(1.75)), (21.5, -9.0, z(1.05)), 18), "side": ((20.0, -5.5, z(1.7)), (20.8, 9.8, z(1.0)), 18), "levers": ((STEERING.x - 0.5, -0.35, z(1.62)), (STEERING.x + 0.26, -0.78, z(1.0)), 34)}


if __name__ == "__main__":
    mode = sys.argv[sys.argv.index("--") + 1]
    if mode == "look":
        assemble("icebreaker-bridge", BRIDGE_PARTS, COLOURS, {})
        use_gpu(48)
        scene = bpy.context.scene
        scene.view_settings.view_transform = "AgX"
        scene.world = bpy.data.worlds.new("sky")
        scene.world.use_nodes = True
        scene.world.node_tree.nodes["Background"].inputs[0].default_value = (0.62, 0.74, 0.88, 1)
        scene.world.node_tree.nodes["Background"].inputs[1].default_value = 3
        for name in sys.argv[sys.argv.index("--") + 2:] or list(INSIDE_VIEWS):
            look(f"ib-in-{name}", *INSIDE_VIEWS[name], (1200, 800), 0.4)
    else:
        room.walls = {}
        bake("icebreaker-bridge", BRIDGE_PARTS, mode, {}, [], COLOURS, {}, samples=200)
