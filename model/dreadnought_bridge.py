"""Builds the inside of the dreadnought's bridge, behind the red visor, and writes /tmp/lv1/dreadnought-bridge-raw.glb and its light.
Run: blender -b --factory-startup --python dreadnought_bridge.py -- look|draft|final [views]"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from titanic_bridge import disc, steering_wheel
from dreadnought import *

FLOOR, CEILING, IN = BALCONY + 0.05, 30.35, CAB - 0.22
WHEEL = V((0.55, 0, FLOOR + 1.12))
COLOURS.update({
    "steel": ((0.115, 0.125, 0.115), 0.45), "ribs": ((0.070, 0.078, 0.070), 0.45), "overhead": ((0.32, 0.32, 0.29), 0.5), "floor": ((0.05, 0.05, 0.05), 0.6), "wheel": ((0.14, 0.05, 0.02), 0.3),
    "wheelbrass": ((0.70, 0.46, 0.16), 0.25, 1.0), "wheelrope": ((0.35, 0.27, 0.16), 0.9), "bezel": ((0.70, 0.46, 0.16), 0.25, 1.0), "facing": ((0.7, 0.68, 0.6), 0.4), "leather": ((0.09, 0.02, 0.012), 0.5),
})
z = lambda h: FLOOR + h
eight = lambda r: ring_of(TOWER, r)
FLAT = IN * math.cos(math.pi / 8)


@contextmanager
def at_side(k, back=0.0):
    """a frame on the inside of one of the eight walls, looking inward"""
    a = math.radians(45 * k)
    way = V((math.cos(a), math.sin(a), 0))
    with f.wall(V((*TOWER, FLOOR)) + way * (FLAT - back), UP.cross(-way), UP):
        yield


def shell():
    ref = (*TOWER, z(1.2))
    f.add("floor", [V((*p, FLOOR)) for p in eight(IN)], [list(range(8))])
    sheet("steel", [[V((*p, h)) for p in eight(IN)] for h in (FLOOR, SILL)], ref, flip=True, closed=True)
    sheet("ribs", [[V((*p, h)) for p in eight(r)] for h, r in ((SILL, IN), (SILL, CAB - 0.02))], (*TOWER, 0), closed=True)
    sheet("ribs", [[V((*p, h)) for p in eight(r)] for h, r in ((HEAD, CAB - 0.02), (HEAD, IN))], (*TOWER, 60), closed=True)
    sheet("steel", [[V((*p, h)) for p in eight(IN)] for h in (HEAD, CEILING)], ref, flip=True, closed=True)
    f.add("overhead", [V((*p, CEILING)) for p in eight(IN)], [list(range(8))[::-1]])
    for k, p in enumerate(eight(IN - 0.07)):
        a = math.radians(22.5 + 45 * k)
        f.box("ribs", (p.x, p.y, (FLOOR + CEILING) / 2), (0.20, 0.20, CEILING - FLOOR), 0.03, 2)
        q = V((*TOWER, CEILING - 0.10))
        out = V((math.cos(a), math.sin(a), 0))
        f.tube("ribs", [q + out * 0.5, q + out * (IN - 0.1)], 0.085, 8)
        rivets([V((p.x - 0.115 * out.x, p.y - 0.115 * out.y, z(h))) for h in np.arange(0.15, 3.0, 0.24)], -out, 0.018, "ribs")
    f.lathe("ribs", (*TOWER, CEILING - 0.20), (*TOWER, CEILING), [(0.62, 0), (0.70, 0.3), (0.70, 1)], 8)
    for k in range(8):
        wide = 2 * IN * math.sin(math.pi / 8)
        if k == 4:
            continue
        with at_side(k):
            for h, tall in ((SILL - FLOOR - 0.03, 0.07), (0.10, 0.18), (HEAD - FLOOR + 0.05, 0.07)):
                f.box("ribs", (0, h, 0.05), (wide - 0.12, tall, 0.12), 0.02, 2)
            f.box("ribs", (0, (SILL + HEAD) / 2 - FLOOR, -0.10), (0.05, HEAD - SILL, 0.09), 0.015, 2)
            rivets([V((u, h, 0.105)) for h in (0.10,) for u in np.arange(-wide / 2 + 0.2, wide / 2 - 0.1, 0.22)], V((0, 0, 1)), 0.018, "ribs")
    with at_side(4):
        f.box("steel", (0, (SILL + HEAD) / 2 - FLOOR, -0.02), (2 * IN * math.sin(math.pi / 8) - 0.1, HEAD - SILL + 0.1, 0.05), 0.01, 1)
        door()
    for u in np.arange(-3.4, 3.5, 0.42):
        reach = math.sqrt(max((IN * 0.93) ** 2 - u * u, 0))
        f.box("ribs", (TOWER.x + u, 0, FLOOR + 0.012), (0.035, 2 * min(reach, 3.55), 0.022), 0.006, 1)


def pillar_telegraph(x, y, cell):
    base = V((x, y, FLOOR))
    f.lathe("ribs", base, base + V((0, 0, 0.06)), [(0.24, 0), (0.24, 0.8), (0.22, 1)], 40)
    f.lathe("wheelbrass", base + V((0, 0, 0.05)), base + V((0, 0, 0.96)), [(0.19, 0), (0.17, 0.03), (0.10, 0.10), (0.085, 0.2), (0.080, 0.8), (0.10, 0.92), (0.11, 1)], 36)
    c = base + V((0, 0, 1.16))
    f.lathe("wheelbrass", c - V((0, 0.13, 0)), c + V((0, 0.13, 0)), [(0.205, 0), (0.215, 0.06), (0.215, 0.14), (0.20, 0.2), (0.20, 0.8), (0.215, 0.86), (0.215, 0.94), (0.205, 1)], 56)
    for s in SIDES:
        with f.wall(c + V((0, 0.13 * s, 0)), (-s, 0, 0), UP):
            f.torus("bezel", (0, 0, 0.004), (0, 0, 1), 0.208, 0.015, 64, 12)
            disc(cell, 0.196, 0.005, 56)
            f.lathe("wheelbrass", (0, 0, 0.004), (0, 0, 0.05), [(0.032, 0), (0.028, 0.8), (0.018, 1)], 22)
            with f.turned((0, 0, 0.035), "Z", 28 * s):
                f.box("wheelbrass", (0, 0.11, 0), (0.024, 0.22, 0.009), 0.004, 2)
                f.lathe("wheel", (0, 0.21, 0), (0, 0.36, 0), [(0.012, 0), (0.020, 0.3), (0.021, 0.6), (0.012, 0.95), (0.003, 1)], 20)


def helm():
    x = WHEEL.x
    foot = V((x + 0.52, 0, FLOOR))
    f.lathe("ribs", foot, foot + V((0, 0, 0.06)), [(0.30, 0), (0.30, 0.8), (0.27, 1)], 44)
    f.lathe("ribs", foot + V((0, 0, 0.05)), foot + V((0, 0, 1.0)), [(0.25, 0), (0.22, 0.04), (0.17, 0.12), (0.15, 0.3), (0.15, 0.85), (0.19, 0.93), (0.19, 1)], 40)
    f.lathe("wheelbrass", V((x + 0.05, 0, WHEEL.z)), V((x + 0.80, 0, WHEEL.z)), [(0.036, 0), (0.036, 0.22), (0.13, 0.24), (0.15, 0.27), (0.15, 0.36), (0.125, 0.40), (0.125, 0.86), (0.15, 0.89), (0.15, 0.97), (0.10, 1)], 44)
    f.lathe("wheelbrass", foot + V((0, 0, 1.10)), foot + V((0, 0, 1.36)), [(0.11, 0), (0.17, 0.25), (0.205, 0.8), (0.205, 0.95), (0.19, 1)], 44)
    with f.wall(foot + V((-0.03, 0, 1.34)), (0, -1, 0), V((0.78, 0, 0.62))):
        f.lathe("wheelbrass", (0, 0, -0.10), (0, 0, 0.02), [(0.17, 0), (0.195, 0.3), (0.195, 1)], 44)
        f.torus("bezel", (0, 0, 0.022), (0, 0, 1), 0.185, 0.014, 56, 10)
        disc("compass", 0.176, 0.021)


def console():
    """gauges and voice pipes under the visor"""
    for k in (7, 0, 1):
        with at_side(k):
            for u, cell, r in ((-1.02, "engine", 0.13), (-0.66, "helm", 0.10), (0.66, "helm", 0.10), (1.02, "docking", 0.13)):
                with f.wall((u, 0.90, 0.10), (1, 0, 0), V((0, 1, -0.25))):
                    f.lathe("wheelbrass", (0, 0, -0.10), (0, 0, 0.03), [(r + 0.022, 0), (r + 0.022, 0.8), (r + 0.010, 1)], 40)
                    f.torus("bezel", (0, 0, 0.034), (0, 0, 1), r + 0.010, 0.010, 48, 10)
                    disc(cell, r, 0.034, 40)
                f.tube("wheelbrass", [V((u, 0.78, 0.07)), V((u, 0.40, 0.06)), V((u, 0.20, 0.06))], 0.014, 8)
            for u in (-0.30, 0.0, 0.30):
                f.tube("wheelbrass", f.curve([V((u, 0.18, 0.09)), V((u, 0.70, 0.09)), V((u, 0.98, 0.12)), V((u, 1.05, 0.24))], 6), 0.024, 12)
                f.lathe("wheelbrass", (u, 1.045, 0.22), (u, 1.075, 0.34), [(0.026, 0), (0.034, 0.3), (0.062, 0.85), (0.068, 1)], 24)
                f.lathe("ribs", (u, 1.072, 0.325), (u, 1.08, 0.352), [(0.056, 0), (0.05, 0.6), (0.016, 0.8), (0.012, 1)], 20)


def periscope():
    c = V((TOWER.x - 1.75, 1.55, 0))
    f.lathe("steel", c + UP * (FLOOR + 1.15), c + UP * CEILING, [(0.10, 0), (0.125, 0.04), (0.125, 0.22), (0.085, 0.26), (0.085, 1)], 30)
    f.lathe("ribs", c + UP * (CEILING - 0.28), c + UP * CEILING, [(0.14, 0), (0.20, 0.4), (0.24, 1)], 30)
    eye = c + UP * z(1.52)
    f.lathe("ribs", eye, eye + V((0.24, 0, 0)), [(0.075, 0), (0.075, 0.6), (0.052, 0.75), (0.062, 1)], 24)
    for s in SIDES:
        f.lathe("wheelbrass", eye + V((0, s * 0.11, -0.22)), eye + V((0, s * 0.40, -0.22)), [(0.018, 0), (0.018, 0.4), (0.026, 0.5), (0.026, 0.95), (0.01, 1)], 16)


def firing_board():
    """levers for the batteries along the after walls"""
    for k in (3, 5):
        with at_side(k):
            f.box("ribs", (0, 0.72, 0.16), (2.3, 0.62, 0.32), 0.04, 2)
            f.box("steel", (0, 0.36, 0.12), (2.0, 0.40, 0.22), 0.02, 2)
            for n in range(7):
                u = -0.90 + 0.30 * n
                f.box("wheelbrass", (u, 0.74, 0.325), (0.055, 0.40, 0.012), 0.004, 1)
                tip = V((u, 0.92 if n % 3 else 0.62, 0.52))
                f.tube("bezel", [V((u, 0.74, 0.31)), tip], 0.011, 8)
                f.lathe("redpaint" if n % 3 == 0 else "leather", tip, tip + (tip - V((u, 0.74, 0.31))).normalized() * 0.11, [(0.012, 0), (0.026, 0.3), (0.028, 0.7), (0.005, 1)], 16)
    for k, side in ((2, 1), (6, -1)):
        with at_side(k):
            f.box("ribs", (0, 0.44, 0.24), (1.5, 0.08, 0.46), 0.03, 2)
            f.box("leather", (0, 0.53, 0.25), (1.44, 0.12, 0.42), 0.05, 4)
            for u in (-0.6, 0.6):
                f.tube("ribs", [V((u, 0.02, 0.05)), V((u, 0.40, 0.38))], 0.028, 8)


def overhead_lamps():
    for a in (0.0, 2.1, 4.2):
        c = V((TOWER.x + 2.0 * math.cos(a + 0.5), 2.0 * math.sin(a + 0.5), CEILING))
        f.lathe("wheelbrass", c, c - UP * 0.09, [(0.15, 0), (0.155, 0.4), (0.14, 1)], 36)
        f.lathe("lamp", c - UP * 0.05, c - UP * 0.18, [(0.12, 0), (0.12, 0.25), (0.10, 0.6), (0.06, 0.88), (0.005, 1)], 30)
        for k in range(3):
            b = math.pi * k / 3
            f.tube("wheelbrass", [c + V((0.135 * math.cos(t) * math.cos(b), 0.135 * math.cos(t) * math.sin(b), -0.07 - 0.13 * math.sin(t))) for t in np.linspace(0, math.pi, 13)], 0.007, 6)


def machinery():
    for y, cell in ((1.15, "engine"), (-1.15, "engine"), (2.05, "docking")):
        pillar_telegraph(0.35 if abs(y) < 2 else -0.25, y, cell)
    steering_wheel(WHEEL)


BRIDGE = (shell, helm, machinery, console, periscope, firing_board, overhead_lamps)
INSIDE_VIEWS = {"helm": ((-1.15, 0, z(1.74)), (4, 0, z(1.35)), 19), "aft": ((0.9, 1.4, z(1.7)), (-5.5, -0.8, z(1.1)), 19), "side": ((-3.6, -1.6, z(1.75)), (1.6, 1.8, z(1.0)), 21)}


if __name__ == "__main__":
    mode = sys.argv[sys.argv.index("--") + 1]
    if mode == "look":
        assemble("dreadnought-bridge", BRIDGE, COLOURS, {})
        use_gpu(48)
        scene = bpy.context.scene
        scene.view_settings.view_transform = "AgX"
        scene.world = bpy.data.worlds.new("sky")
        scene.world.use_nodes = True
        scene.world.node_tree.nodes["Background"].inputs[0].default_value = (0.62, 0.74, 0.88, 1)
        scene.world.node_tree.nodes["Background"].inputs[1].default_value = 3
        for name in sys.argv[sys.argv.index("--") + 2:] or list(INSIDE_VIEWS):
            look(f"dn-in-{name}", *INSIDE_VIEWS[name], (1300, 900), 0.8)
    else:
        room.walls = {}
        bake("dreadnought-bridge", BRIDGE, mode, {}, [], COLOURS, {}, samples=200)
