"""Builds the inside of the cruise ship's bridge and writes /tmp/lv1/cruise-bridge-raw.glb and its light.
Run: blender -b --factory-startup --python cruise_bridge.py -- look|draft|final [views]"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
import freighter_bridge as standard
from cruise import *
from cruise_bridge_fit import FITTINGS
from room_kit import binoculars, chair, mug

COLOURS.update({k: v for k, v in standard.COLOURS.items() if k not in COLOURS})
COLOURS.update({"floor": ((0.10, 0.115, 0.13), 0.6), "desk": ((0.62, 0.63, 0.62), 0.4), "liner": ((0.70, 0.70, 0.67), 0.5), "wood": ((0.34, 0.20, 0.10), 0.35), "bench": ((0.13, 0.14, 0.15), 0.5), "clearfloor": ((0.6, 0.65, 0.65), 0.02), "paper_plain": ((0.78, 0.77, 0.72), 0.8), "tintedglass": ((0.10, 0.09, 0.08), 0.08), "leather": ((0.045, 0.065, 0.10), 0.5), "wheelsteel": ((0.62, 0.63, 0.63), 0.25)})
AFT, TOP = 98.96, BRIDGE_FLOOR + 2.54
AHEAD, RISE = 109.45 - standard.HOUSE_FORE, BRIDGE_FLOOR - standard.FLOOR
STEERING = standard.STEERING + V((AHEAD, 0, RISE))
z = lambda h: BRIDGE_FLOOR + h


def moved(part, drop=0.0):
    """sets a standard fitting the same distance from these windows as from its own"""
    with f.frame(Matrix.Translation((AHEAD, 0, RISE - drop))):
        part()


def shell():
    line = [V((AFT, 21.74)), *bridge_line(-0.07), V((AFT, -21.74))]
    ref = (103, 0, z(1.3))
    lean = lambda p, h: bridge_glass(p, h) if p.x > AFT + 0.1 else V((p.x, p.y, h))
    floor_ = [tuple(p) for p in line]
    plate("floor", floor_, z(0.004), WELLS)
    for well in WELLS:
        quad("clearfloor", *[(x, y, z(-0.005)) for x, y in well], (0, 0, 1))
        for a, b in zip(well, well[1:] + well[:1]):
            beam("steel", V((*a, z(0.01))), V((*b, z(0.01))), 0.06, 0.02, 0.004)
    over = [tuple((lean(p, HEAD) + V((0.05 if p.x > AFT + 0.1 else 0, 0, 0))).xy) for p in line]
    plate("ceiling", over, TOP, up=False)
    ring = lambda h: [lean(p, h) for p in line]
    sheet("liner", [ring(BRIDGE_FLOOR), ring(SILL)], ref, flip=True)
    sheet("liner", [ring(HEAD), [V((*p, TOP + 0.01)) for p in over]], ref, flip=True)
    quad("liner", (AFT, -21.74, BRIDGE_FLOOR), (AFT, 21.74, BRIDGE_FLOOR), (AFT, 21.74, TOP), (AFT, -21.74, TOP), (1, 0, 0))
    for a, b in zip(line, line[1:]):
        n = max(round((b - a).length / 1.8), 1)
        for h in (SILL, HEAD):
            beam("rubber", lean(a, h), lean(b, h), 0.05, 0.035, 0.008)
        for t in np.linspace(0, 1, n, endpoint=False):
            p = a.lerp(b, t)
            beam("liner", lean(p, SILL - 0.02), lean(p, HEAD + 0.02), 0.11, 0.10, 0.02)
        if b.x > AFT + 0.1 or a.x > AFT + 0.1:
            way = (b - a).normalized()
            into = V((way.y, -way.x))
            rail_ = [V((*(p + into * 0.24), SILL - 0.10)) for p in (a + way * 0.25, b - way * 0.25)]
            beam("wood", V((*(a + into * 0.07), SILL - 0.05)), V((*(b + into * 0.07), SILL - 0.05)), 0.18, 0.045, 0.015)
            f.tube("steel", rail_, 0.022, 10)
            for t in np.linspace(0.06, 0.94, max(round((b - a).length / 1.8), 2)):
                p = rail_[0].lerp(rail_[1], t)
                f.rod("steel", p, V((*(p.xy - into * 0.22), p.z)), 0.012, 8)
    for y in np.arange(-20.4, 20.5, 1.2):
        f.box("grey", ((AFT + 101.4) / 2 if abs(y) > 16 else 103.4, y, TOP - 0.001), (3.6 if abs(y) > 16 else 7.6, 0.007, 0.004), 0.001, 1)
    for x in np.arange(100.2, 108.0, 1.2):
        half = 21 if x < 102.6 else 14.5 if x < 106 else 9
        f.box("grey", (x, 0, TOP - 0.001), (0.007, 2 * half, 0.004), 0.001, 1)
    for x, ys in ((101.4, np.arange(-18.6, 18.7, 3.6)), (105.0, np.arange(-14.4, 14.5, 3.6))):
        for y in ys:
            f.box("steel", (x, y, TOP - 0.012), (0.34, 1.26, 0.03), 0.01, 1)
            f.box("lamp", (x, y, TOP - 0.022), (0.28, 1.20, 0.03), 0.01, 1)
    for y in (-3.2, 3.2, 12.6, -12.6):
        door("wood", (AFT + 0.01, y, BRIDGE_FLOOR), (1, 0, 0), light=False)


def consoles():
    moved(standard.consoles)
    moved(standard.helm)
    moved(standard.seats)
    moved(standard.overhead, 0.09)


def safety_centre():
    """the after desks, with the fire and damage screens, and the chart table"""
    for y, cells in ((7.6, ("engine", "conning", "chart")), (-7.6, ("chart", "engine", "radar"))):
        x = AFT + 0.55
        f.box("desk", (x, y, z(0.37)), (0.92, 4.5, 0.74), 0.02, 1)
        f.box("wood", (x + 0.03, y, z(0.77)), (1.06, 4.7, 0.055), 0.02, 2)
        for k, u in enumerate((-1.5, 0, 1.5)):
            f.box("bench", (x + 0.465, y + u, z(0.37)), (0.02, 1.4, 0.60), 0.006, 1)
            with f.wall((AFT + 0.05, y - u, z(1.36)), (0, 1, 0), UP):
                f.box("bench", (0, 0, 0.05), (1.34, 0.86, 0.12), 0.02, 2)
                with f.wall((0, 0, 0.112), (1, 0, 0), (0, 1, 0)):
                    standard.screen(cells[k], 0, 0, 1.12, 0.66)
            f.box("plastic", (x + 0.16, y + u, z(0.807)), (0.17, 0.46, 0.02), 0.008, 2)
            for r in range(5):
                for c in range(14):
                    f.box("keys", (x + 0.10 + r * 0.032, y + u - 0.20 + c * 0.0305, z(0.821)), (0.026, 0.025, 0.010), 0.004, 1)
        with f.turned((x + 1.15, y + 0.9, BRIDGE_FLOOR), "Z", 180):
            chair(0, 0)
    c = V((102.0, -4.7, 0))
    f.box("desk", (c.x, c.y, z(0.44)), (1.1, 2.3, 0.88), 0.02, 1)
    f.box("wood", (c.x, c.y, z(0.91)), (1.24, 2.5, 0.06), 0.02, 2)
    with f.wall((c.x, c.y, z(0.944)), (0, -1, 0), (1, 0, 0)):
        standard.printed("paper", (0, 0, 0), 1.45, 0.99)
    binoculars(V((c.x + 0.35, c.y + 1.02, z(0.942))), 30)
    mug(V((c.x - 0.38, c.y - 1.02, z(0.942))))
    for k, y in enumerate((-1.0, 0.0, 1.0)):
        f.box("bench", (AFT + 0.24, y, z(1.05)), (0.44, 0.98, 2.10), 0.02, 1)
        f.box("desk", (AFT + 0.465, y, z(1.05)), (0.02, 0.92, 2.0), 0.008, 1)
        f.rod("steel", (AFT + 0.50, y + 0.36, z(1.0)), (AFT + 0.50, y + 0.36, z(1.25)), 0.010, 8)
    for y in (4.4, -4.4):
        x = AFT + 0.16
        f.lathe("red", (x, y, z(0.12)), (x, y, z(0.70)), [(0.06, 0), (0.09, 0.03), (0.09, 0.82), (0.05, 0.92), (0.03, 1)], 24)
        f.box("steel", (x, y, z(0.75)), (0.16, 0.04, 0.05), 0.01, 1)


def wings():
    """the docking desks out over the ship's side, beside the glass set into the floor"""
    for s in SIDES:
        with f.turned((101.9, s * 21.15, 0), "Z", s * 90):
            f.box("desk", (0, 0, z(0.5)), (0.62, 1.5, 1.0), 0.03, 2)
            with f.wall((-0.02, 0, z(1.05)), (0, -1, 0), V((0.93, 0, 0.36))):
                f.box("dark", (0, 0, -0.03), (1.46, 0.60, 0.08), 0.03, 2)
                for u, cell in ((-0.44, "conning"), (0.44, "radar")):
                    with f.wall((u, 0.04, 0.012), (1, 0, 0), (0, 1, 0)):
                        standard.screen(cell, 0, 0, 0.46, 0.30)
                standard.buttons(0, 0.10, 6, 6, 0.3)
                for u in (-0.07, 0.07):
                    f.lathe("plastic", (u, -0.17, 0.01), (u, -0.17, 0.05), [(0.055, 0), (0.050, 0.6), (0.030, 1)], 20)
                    f.rod("steel", (u, -0.17, 0.05), (u, -0.14, 0.13), 0.009, 10)
                    f.lathe("keys", (u, -0.143, 0.12), (u, -0.128, 0.165), [(0.016, 0), (0.022, 0.5), (0.010, 1)], 14)


BRIDGE_PARTS = (shell, consoles, safety_centre, wings, *FITTINGS)
INSIDE_VIEWS = {"helm": ((104.8, 0, z(1.75)), (109.5, 0, z(1.20)), 20), "aft": ((108.4, 3.0, z(1.8)), (99.5, -3.0, z(1.0)), 18), "port": ((103.2, 11.0, z(1.75)), (99.0, 14.6, z(1.0)), 19), "star": ((103.4, -10.6, z(1.75)), (99.0, -14.8, z(0.95)), 18), "keys": ((101.0, -10.9, z(1.6)), (99.0, -10.9, z(1.1)), 24), "brew": ((101.0, 15.0, z(1.55)), (99.2, 15.7, z(1.0)), 24), "flags": ((101.2, 11.0, z(1.6)), (99.0, 11.0, z(1.2)), 26), "wing": ((103.4, 11.0, z(1.75)), (102.4, 21, z(0.9)), 18), "wide": ((100.0, 10.5, z(2.0)), (106, -4, z(0.9)), 18)}


if __name__ == "__main__":
    mode = sys.argv[sys.argv.index("--") + 1]
    if mode == "look":
        assemble("cruise-bridge", BRIDGE_PARTS, COLOURS, {})
        use_gpu(48)
        scene = bpy.context.scene
        scene.view_settings.view_transform = "AgX"
        scene.world = bpy.data.worlds.new("sky")
        scene.world.use_nodes = True
        scene.world.node_tree.nodes["Background"].inputs[0].default_value = (0.62, 0.74, 0.88, 1)
        scene.world.node_tree.nodes["Background"].inputs[1].default_value = 3
        for name in sys.argv[sys.argv.index("--") + 2:] or list(INSIDE_VIEWS):
            look(f"cr-in-{name}", *INSIDE_VIEWS[name], (1200, 800), 0.4)
    else:
        room.walls = {}
        bake("cruise-bridge", BRIDGE_PARTS, mode, {}, [], COLOURS, {}, samples=200, clear=("clearfloor",))
