"""Builds the inside of the container ship's bridge and writes /tmp/lv1/freighter-bridge-raw.glb and its light.
Run: blender -b --factory-startup --python freighter_bridge.py -- look|draft|final [views]"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from freighter import *
from room_kit import COLOURS as ROOM_COLOURS, binoculars, chair, mug

FLOOR, CEILING = BRIDGE, BRIDGE + 2.62
STEERING = V((-47.32, 0, FLOOR + 1.06))
COLOURS.update({k: ROOM_COLOURS[k] for k in ("leather", "rubber", "plastic", "steel", "red", "yellow", "grey", "dark")})
COLOURS.update({
    "liner": ((0.60, 0.62, 0.60), 0.5), "ceiling": ((0.66, 0.67, 0.65), 0.6), "floor": ((0.055, 0.085, 0.115), 0.5), "desk": ((0.30, 0.33, 0.34), 0.45), "bench": ((0.10, 0.11, 0.115), 0.5), "facing": ((0.02, 0.025, 0.03), 0.3), "keys": ((0.05, 0.052, 0.055), 0.5),
    "wood": ((0.27, 0.15, 0.075), 0.4), "wheel": ((0.022, 0.022, 0.023), 0.5), "wheelsteel": ((0.45, 0.45, 0.44), 0.3, 1.0), "litGreen": ((0.05, 0.6, 0.15), 0.4), "litRed": ((0.7, 0.05, 0.02), 0.4), "litAmber": ((0.8, 0.4, 0.05), 0.4),
})
CELLS = {name: (k % 4 / 4, 1 - (k // 4 + 1) / 2, k % 4 / 4 + 0.25, 1 - (k // 4) / 2) for k, name in enumerate(("radar", "chart", "conning", "engine", "rudder", "heading", "speed", "paper"))}
z = lambda h: FLOOR + h


def printed(cell, centre, w, h):
    f.quad("facing", centre, w, h, CELLS[cell])


def screen(cell, u, v, w, h):
    f.surround("plastic", (u, v, 0), w, h, 0.012, [(0, 0.004), (0.004, 0.022), (0.012, 0.028), (0.034, 0.028), (0.042, 0.020), (0.044, -0.03)], 4)
    printed(cell, (u, v, 0.006), w + 0.004, h + 0.004)


def shell():
    seams, ref = wheelhouse_seams(), (-47.5, 0, z(1.3))
    inset = lambda p: V((min(p.x, HOUSE_FORE) - (0.07 if p.x > HOUSE_FORE - 1e-4 else 0), clamp(p.y, -WHEELHOUSE_HALF + 0.07, WHEELHOUSE_HALF - 0.07)))
    aft = [V((WHEELHOUSE_AFT + 0.06, -WHEELHOUSE_HALF + 0.07)), *map(inset, seams), V((WHEELHOUSE_AFT + 0.06, WHEELHOUSE_HALF - 0.07))]
    lean = lambda p, h: bridge_front(V((HOUSE_FORE, p.y)) if p.x > HOUSE_FORE - 0.08 else p, h) - V((0.07 if p.x > HOUSE_FORE - 0.08 else 0, 0, 0))
    ring = lambda h: [lean(p, h) for p in aft]
    f.add("floor", [V((x, y, FLOOR + 0.004)) for x, y in ((WHEELHOUSE_AFT, -9.4), (HOUSE_FORE, -9.4), (HOUSE_FORE, 9.4), (WHEELHOUSE_AFT, 9.4))], [[0, 1, 2, 3]])
    f.add("ceiling", [V((x, y, CEILING)) for x, y in ((WHEELHOUSE_AFT, -9.4), (HOUSE_FORE + 0.3, -9.4), (HOUSE_FORE + 0.3, 9.4), (WHEELHOUSE_AFT, 9.4))], [[3, 2, 1, 0]])
    sheet("liner", [ring(FLOOR), ring(SILL)], ref, flip=True)
    sheet("liner", [ring(HEAD), ring(CEILING)], ref, flip=True)
    for a, b in ((0, 1), (-2, -1)):
        sheet("liner", [[lean(aft[a], h), lean(aft[b], h)] for h in (SILL, HEAD)], ref, flip=True)
    f.add("liner", [V((WHEELHOUSE_AFT + 0.06, y, h)) for y, h in ((-9.4, FLOOR), (9.4, FLOOR), (9.4, CEILING), (-9.4, CEILING))], [[0, 1, 2, 3]])
    for p in seams:
        beam("liner", lean(inset(p), SILL - 0.02), lean(inset(p), HEAD + 0.02), 0.10, 0.09, 0.02)
    for a, b in zip(seams, seams[1:]):
        for h in (SILL, HEAD):
            beam("rubber", lean(inset(a), h) , lean(inset(b), h), 0.05, 0.035, 0.008)
    front = [V((HOUSE_FORE - 0.10, y, SILL - 0.05)) for y in (-9.3, 9.3)]
    beam("wood", front[0], front[1], 0.20, 0.05, 0.02)
    f.tube("steel", [V((HOUSE_FORE - 0.26, y, SILL - 0.12)) for y in (-9.0, 9.0)], 0.022, 10)
    for y in np.arange(-8.6, 9, 2.15):
        f.rod("steel", (HOUSE_FORE - 0.26, y, SILL - 0.12), (HOUSE_FORE - 0.07, y, SILL - 0.12), 0.012, 8)
    for y in np.arange(-7.8, 7.9, 2.6):
        f.box("grey", (-47.5, y + 1.3, CEILING - 0.002), (7.0, 0.010, 0.006), 0.002, 1)
    for x in np.arange(-50.2, -44.4, 1.2):
        f.box("grey", (x, 0, CEILING - 0.002), (0.010, 18.6, 0.006), 0.002, 1)
    for x in (-49.6, -46.0):
        for y in (-6.5, -3.9, 0.0, 3.9, 6.5):
            f.box("steel", (x, y, CEILING - 0.015), (0.34, 1.26, 0.03), 0.01, 1)
            f.box("lamp", (x, y, CEILING - 0.026), (0.28, 1.20, 0.03), 0.01, 1)
    for y in (-2.6, 2.6):
        door("wood", (WHEELHOUSE_AFT + 0.07, y, FLOOR), (1, 0, 0), light=False)


def desk(y0, y1, x=-45.55, turn=1):
    """a console with a low keyboard shelf and a raised, tilted screen bank"""
    with f.wall((x + 0.55, y0, FLOOR), (-1, 0, 0), UP):
        f.prism("desk", [(0.0, 0.0), (1.02, 0.0), (1.02, 0.10), (0.96, 0.12), (0.96, 0.72), (1.18, 0.80), (1.18, 0.86), (0.74, 0.93), (0.50, 1.30), (0.12, 1.30), (0.0, 1.18)], 0, y1 - y0, 0.015, 2)
    slope = V((0.24, 0, 0.37)).normalized()
    return f.wall((x - 0.07, (y0 + y1) / 2, z(1.115)), (0, -1, 0), slope)


def shelf(y, x=-45.55):
    return f.wall((x - 0.41, y, z(0.898)), (0, -1, 0), V((0.44, 0, 0.07)))


def buttons(u, v, cols, rows, lit=0.25, pitch=0.030):
    for r in range(rows):
        for c in range(cols):
            mat = R.choice(("litGreen", "litAmber", "litRed", "litGreen")) if R.random() < lit else "keys"
            f.box(mat, (u + (c - (cols - 1) / 2) * pitch, v + (r - (rows - 1) / 2) * pitch, 0.010), (0.021, 0.019, 0.016), 0.004, 1)


def consoles():
    for y0, y1, cells in ((0.55, 3.75, ("radar", "conning")), (-3.75, -0.55, ("chart", "radar"))):
        wide = y1 - y0
        with desk(y0, y1):
            for u, cell in ((-wide / 4 - 0.05, cells[1 if y0 > 0 else 0]), (wide / 4 + 0.05, cells[0 if y0 > 0 else 1])):
                f.box("dark", (u, 0.075, -0.05), (0.76, 0.50, 0.16), 0.03, 2)
                with f.wall((u, 0.075, 0.035), (1, 0, 0), (0, 1, 0)):
                    screen(cell, 0, 0, 0.66, 0.40)
            f.box("dark", (0, 0.02, 0.0), (0.30, 0.30, 0.02), 0.01, 1)
            buttons(0, 0.05, 7, 7)
        for u in (-0.85, 0.85):
            with shelf((y0 + y1) / 2 + u):
                f.box("plastic", (0.0, 0.02, 0.008), (0.46, 0.17, 0.02), 0.008, 2)
                for r in range(5):
                    for c in range(14):
                        f.box("keys", (-0.20 + c * 0.0305, -0.045 + r * 0.032, 0.022), (0.025, 0.026, 0.010), 0.004, 1)
                f.lathe("plastic", (0.36, 0.02, 0.0), (0.36, 0.02, 0.02), [(0.075, 0), (0.07, 1)], 24)
                f.lathe("red", (0.36, 0.02, 0.012), (0.36, 0.02, 0.046), [(0.036, 0), (0.034, 0.4), (0.018, 0.85), (0.002, 1)], 20)
    with desk(-0.55, 0.55):
        with f.wall((0, 0.075, 0.03), (1, 0, 0), (0, 1, 0)):
            screen("engine", 0, 0, 0.62, 0.38)
    x, y = -45.98, 0.98
    f.box("dark", (x, y - 0.26, z(0.92)), (0.34, 0.20, 0.10), 0.03, 2)
    f.tube("steel", [V((x + 0.01, y - 0.26, z(0.95))), V((x + 0.09, y - 0.26, z(1.12)))], 0.012, 8)
    f.lathe("plastic", (x + 0.09, y - 0.32, z(1.13)), (x + 0.09, y - 0.20, z(1.13)), [(0.018, 0), (0.026, 0.15), (0.026, 0.85), (0.018, 1)], 16)


def helm():
    """the steering stand and its small wheel"""
    x = STEERING.x
    f.box("bench", (x + 0.30, 0, z(0.05)), (0.62, 0.62, 0.10), 0.02, 1)
    with f.wall((x + 0.58, -0.27, FLOOR), (-1, 0, 0), UP):
        f.prism("desk", [(0.04, 0.10), (0.44, 0.10), (0.50, 0.88), (0.44, 1.02), (0.12, 1.20), (0.04, 1.18)], 0, 0.54, 0.02, 2)
    with f.wall((x + 0.31, 0, z(1.122)), (0, -1, 0), V((0.32, 0, 0.18))):
        with f.wall((0, 0.02, 0.0), (1, 0, 0), (0, 1, 0)):
            f.surround("plastic", (0, 0, 0), 0.24, 0.24, 0.02, [(0, 0.004), (0.004, 0.014), (0.018, 0.014), (0.022, 0.0)], 4)
            printed("heading", (0, 0, 0.005), 0.242, 0.242)
        for u in (-0.19, 0.19):
            buttons(u, 0.02, 2, 5, 0.4, 0.034)
    spin = lambda a, r, d=0.0: STEERING + V((d, r * math.cos(a), r * math.sin(a)))
    f.rod("steel", STEERING, STEERING + V((0.12, 0, 0)), 0.028, 18)
    f.tube("wheel", [spin(a, 0.185) for a in np.linspace(0, math.tau, 48, endpoint=False)], 0.0165, 14, closed=True)
    for a in (math.pi / 2, math.pi / 2 + math.tau / 3, math.pi / 2 - math.tau / 3):
        with f.wall(STEERING, V((0, math.cos(a), math.sin(a))), V((0, -math.sin(a), math.cos(a)))):
            f.prism("wheelsteel", [(0.02, -0.020), (0.180, -0.012), (0.180, 0.012), (0.02, 0.020)], -0.005, 0.005, 0.002, 1)
    f.lathe("wheel", STEERING - V((0.022, 0, 0)), STEERING + V((0.03, 0, 0)), [(0.030, 0), (0.046, 0.15), (0.048, 1)], 28)


def seats():
    for y in (2.15, -2.15):
        with f.turned((-47.35, y, FLOOR), "Z", 0):
            chair(0, 0)


def overhead():
    """the repeaters over the centre windows"""
    c = V((HOUSE_FORE - 0.42, 0, z(2.44)))
    with f.wall(c, (0, -1, 0), V((0.35, 0, 0.94))):
        f.box("desk", (0, 0, -0.09), (3.3, 0.34, 0.20), 0.03, 2)
        for u, cell in ((-1.2, "speed"), (-0.4, "heading"), (0.4, "rudder"), (1.2, "speed")):
            f.lathe("plastic", (u, 0, 0.0), (u, 0, 0.035), [(0.150, 0), (0.150, 0.7), (0.140, 1), (0.130, 1), (0.130, 0.3)], 36)
            a, b, d, e = CELLS[cell]
            ring = [(math.cos(t), math.sin(t)) for t in np.linspace(0, math.tau, 40, endpoint=False)]
            f.add("facing", [V((u + 0.131 * p, 0.131 * q, 0.014)) for p, q in ring], [list(range(40))], [[((a + d) / 2 + 0.119 * p, (b + e) / 2 + 0.238 * q) for p, q in ring]])
        for u in (-0.8, 0, 0.8):
            buttons(u, 0, 2, 4, 0.5, 0.032)
    for y in (-1.45, 1.45):
        f.rod("steel", (HOUSE_FORE - 0.40, y, z(2.55)), (HOUSE_FORE - 0.40, y, CEILING), 0.02, 10)
    for y in (-3.2, 3.2):
        f.box("dark", (-45.0, y, CEILING - 0.07), (0.20, 0.42, 0.14), 0.03, 2)
        f.cable("plastic", [(-45.0, y, CEILING - 0.14), (-45.0, y + 0.02, CEILING - 0.34), (-45.02, y - 0.02, CEILING - 0.52)], 0.005)
        f.lathe("plastic", (-45.02, y - 0.02, CEILING - 0.52), (-45.02, y - 0.02, CEILING - 0.64), [(0.022, 0), (0.030, 0.3), (0.030, 0.8), (0.018, 1)], 14)


def chart_room():
    """the chart table, lockers and radio desk along the after bulkhead"""
    x = WHEELHOUSE_AFT + 0.62
    for y, wide in ((-5.9, 2.8), (5.9, 2.8)):
        f.box("desk", (x, y, z(0.44)), (0.98, wide - 0.06, 0.88), 0.02, 1)
        f.box("wood", (x + 0.02, y, z(0.93)), (1.10, wide, 0.06), 0.02, 2)
        for k in range(4):
            for u in (-0.7, 0.7):
                f.box("bench", (x + 0.495, y + u, z(0.13 + 0.20 * k)), (0.02, 1.30, 0.175), 0.006, 1)
                f.rod("steel", (x + 0.525, y + u - 0.16, z(0.14 + 0.20 * k)), (x + 0.525, y + u + 0.16, z(0.14 + 0.20 * k)), 0.009, 8)
    with f.wall((x + 0.02, -5.9, z(0.963)), (0, -1, 0), (1, 0, 0)):
        printed("paper", (0, 0, 0), 1.15, 0.80)
    binoculars(V((x + 0.2, -4.95, z(0.96))), 30)
    with f.wall((x - 0.40, 5.9, z(1.42)), (0, 1, 0), UP):
        f.box("bench", (0, 0, 0.06), (2.6, 0.80, 0.16), 0.02, 2)
        for u, cell in ((-0.85, "engine"), (0.0, "conning"), (0.85, "chart")):
            with f.wall((u, 0.06, 0.145), (1, 0, 0), (0, 1, 0)):
                screen(cell, 0, 0, 0.60, 0.38)
    mug(V((x + 0.24, 6.9, z(0.96))))
    for y in (8.6, -8.6):
        f.lathe("red", (WHEELHOUSE_AFT + 0.24, y, z(0.12)), (WHEELHOUSE_AFT + 0.24, y, z(0.70)), [(0.06, 0), (0.09, 0.03), (0.09, 0.82), (0.05, 0.92), (0.03, 1)], 24)
        f.box("steel", (WHEELHOUSE_AFT + 0.24, y, z(0.75)), (0.16, 0.04, 0.05), 0.01, 1)
        f.cable("rubber", [(WHEELHOUSE_AFT + 0.28, y, z(0.74)), (WHEELHOUSE_AFT + 0.36, y + 0.05, z(0.60)), (WHEELHOUSE_AFT + 0.35, y + 0.05, z(0.34))], 0.012)
    for y in (-0.62, 0.62):
        f.box("bench", (WHEELHOUSE_AFT + 0.24, y, z(1.05)), (0.36, 1.16, 2.10), 0.02, 1)
        f.box("desk", (WHEELHOUSE_AFT + 0.425, y, z(1.05)), (0.02, 1.08, 2.0), 0.008, 1)
        f.rod("steel", (WHEELHOUSE_AFT + 0.46, y * 0.3, z(1.0)), (WHEELHOUSE_AFT + 0.46, y * 0.3, z(1.25)), 0.010, 8)


def wings():
    """the manoeuvring desks at either side"""
    for s in SIDES:
        y = s * 8.55
        f.box("desk", (-46.2, y, z(0.5)), (0.8, 0.9, 1.0), 0.03, 2)
        with f.wall((-46.2, y, z(1.06)), (0, -1, 0), V((0.93, 0, 0.36))):
            f.box("dark", (0, 0, -0.03), (0.84, 0.66, 0.08), 0.03, 2)
            with f.wall((-0.16, 0.06, 0.012), (1, 0, 0), (0, 1, 0)):
                screen("conning", 0, 0, 0.40, 0.26)
            buttons(0.26, 0.06, 5, 6, 0.3)
            f.lathe("plastic", (0.26, -0.20, 0.01), (0.26, -0.20, 0.06), [(0.05, 0), (0.05, 0.3), (0.034, 0.5), (0.034, 1)], 20)


BRIDGE_PARTS = (shell, consoles, helm, seats, overhead, chart_room, wings)
INSIDE_VIEWS = {"helm": ((-48.35, 0, z(1.72)), (-44.0, 0, z(1.25)), 20), "aft": ((-44.8, 3.0, z(1.8)), (-51.2, -2.0, z(1.0)), 19), "wing": ((-50.0, 1.2, z(1.75)), (-44.5, -7.5, z(1.1)), 20)}


if __name__ == "__main__":
    mode = sys.argv[sys.argv.index("--") + 1]
    if mode == "look":
        assemble("freighter-bridge", BRIDGE_PARTS, COLOURS, {})
        use_gpu(48)
        scene = bpy.context.scene
        scene.view_settings.view_transform = "AgX"
        scene.world = bpy.data.worlds.new("sky")
        scene.world.use_nodes = True
        scene.world.node_tree.nodes["Background"].inputs[0].default_value = (0.62, 0.74, 0.88, 1)
        scene.world.node_tree.nodes["Background"].inputs[1].default_value = 3
        for name in sys.argv[sys.argv.index("--") + 2:] or list(INSIDE_VIEWS):
            look(f"fr-in-{name}", *INSIDE_VIEWS[name], (1200, 800), 0.4)
    else:
        room.walls = {}
        bake("freighter-bridge", BRIDGE_PARTS, mode, {}, [], COLOURS, {}, samples=200)
