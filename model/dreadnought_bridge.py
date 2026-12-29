"""Builds the inside of the dreadnought's bridge, behind the red visor, and writes /tmp/lv1/dreadnought-bridge-raw.glb and its light.
Run: blender -b --factory-startup --python dreadnought_bridge.py -- look|draft|final [views]"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from titanic_bridge import disc
from dreadnought import *
from dreadnought_menace import furnace, fang, hook, scowl, skull, tusk

FLOOR, CEILING, IN = BALCONY + 0.05, CAB_TOP - 0.2, CAB - 0.22
WHEEL = V((TOWER.x + 2.85, 0, FLOOR + 1.12))
COLOURS.update({
    "steel": ((0.075, 0.080, 0.066), 0.5), "ribs": ((0.040, 0.043, 0.038), 0.5), "overhead": ((0.075, 0.080, 0.066), 0.5), "floor": ((0.05, 0.05, 0.05), 0.6), "gun": ((0.055, 0.057, 0.058), 0.35, 1.0), "worn": ((0.30, 0.30, 0.29), 0.3, 1.0),
    "wheel": ((0.055, 0.057, 0.058), 0.35, 1.0), "wheelworn": ((0.30, 0.30, 0.29), 0.3, 1.0), "wheelgrip": ((0.030, 0.026, 0.024), 0.6), "bezel": ((0.055, 0.057, 0.058), 0.35, 1.0), "facing": ((0.03, 0.03, 0.03), 0.4), "leather": ((0.030, 0.026, 0.024), 0.6), "warning": ((0.42, 0.03, 0.015), 0.45), "ember": ((0.9, 0.18, 0.02), 0.8), "wheeleye": ((0.6, 0.02, 0.01), 0.3), "standard": ((0.42, 0.03, 0.02), 0.9), "casing": ((0.60, 0.40, 0.15), 0.3, 1.0),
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
        foot = V((*TOWER, FLOOR)) + out * (IN - 0.16)
        tusk("ribs", [q + out * 0.30 - UP * 0.02, q + out * 1.7 - UP * 0.03, q + out * 2.9 - UP * 0.16, foot + UP * 2.62 - out * 0.22, foot + UP * 2.05 - out * 0.08], 0.13, 0.02, 14)
        for h in np.arange(0.35, 2.0, 0.27):
            fang("gun", foot + UP * h + out * 0.05, foot + UP * (h + 0.02) - out * 0.13, 0.10, 0.10)
        rivets([V((p.x - 0.115 * out.x, p.y - 0.115 * out.y, z(h))) for h in np.arange(0.15, 3.0, 0.24)], -out, 0.018, "ribs")
    f.lathe("ribs", (*TOWER, CEILING - 0.20), (*TOWER, CEILING), [(0.62, 0), (0.70, 0.3), (0.70, 1)], 8)
    for k in range(8):
        wide = 2 * IN * math.sin(math.pi / 8)
        if k == 4:
            continue
        with at_side(k):
            for h, tall in ((SILL - FLOOR - 0.03, 0.07), (0.10, 0.18), (HEAD - FLOOR + 0.05, 0.07)):
                f.box("ribs", (0, h, 0.05), (wide - 0.12, tall, 0.12), 0.02, 2)
            down = {0: (0.46, 0.10), 1: (0.36, 0.08), 7: (0.08, 0.36), 2: (0.24, 0.10), 6: (0.10, 0.24), 3: (0.12, 0.12), 5: (0.12, 0.12)}[k]
            scowl(k, wide - 0.16, SILL - FLOOR, HEAD - FLOOR, *down)
            if k:
                f.box("ribs", (0, (SILL + HEAD) / 2 - FLOOR, -0.10), (0.05, HEAD - SILL, 0.09), 0.015, 2)
            rivets([V((u, h, 0.105)) for h in (0.10,) for u in np.arange(-wide / 2 + 0.2, wide / 2 - 0.1, 0.22)], V((0, 0, 1)), 0.018, "ribs")
    with at_side(4):
        f.box("steel", (0, (SILL + HEAD) / 2 - FLOOR, -0.02), (2 * IN * math.sin(math.pi / 8) - 0.1, HEAD - SILL + 0.1, 0.05), 0.01, 1)
        door()
        for s in SIDES:
            hang = lambda u, v: V((s * 1.07 + 0.72 * (u - 0.5), 2.62 - 1.75 * v + (0.10 * abs(math.sin(u * math.pi * 2.5)) if v > 0.99 else 0), 0.09 + 0.022 * math.sin(u * 9 + 2 * v)))
            n, m = 20, 18
            spots = [(u, 1 - v) for v in np.linspace(0, 1, m) for u in np.linspace(0, 1, n)]
            faces = [[(i + 1) * n + k, (i + 1) * n + k + 1, i * n + k + 1, i * n + k] for i in range(m - 1) for k in range(n - 1)]
            f.add("standard", [hang(u, 1 - v) for u, v in spots], faces, [[(1 - spots[v][0], spots[v][1]) for v in q] for q in faces])
            f.lathe("gun", (s * 1.07 - 0.42, 2.63, 0.09), (s * 1.07 + 0.42, 2.63, 0.09), [(0.004, 0), (0.026, 0.08), (0.018, 0.1), (0.018, 0.9), (0.026, 0.92), (0.004, 1)], 12)
    with at_side(0):
        with f.turned((0, HEAD - FLOOR - 0.02, 0.17), "X", 14):
            skull("worn", 0.29, "navRed", horns=[(0.50, 0.58, 0.10), (1.05, 0.80, 0.10), (1.55, 1.10, 0.24), (1.75, 1.62, 0.50)])
    for a in (1.9, 2.75, 3.9, 4.5):
        c = V((TOWER.x + 3.05 * math.cos(a), 3.05 * math.sin(a), CEILING - 0.05))
        hook(c, 0.75 + 0.25 * math.sin(a * 5))
    for u in np.arange(-3.4, 3.5, 0.42):
        reach = math.sqrt(max((IN * 0.93) ** 2 - u * u, 0))
        f.box("ribs", (TOWER.x + u, 0, FLOOR + 0.012), (0.035, 2 * min(reach, 3.55), 0.022), 0.006, 1)


def bolt_line(points, out, r=0.022, mat="gun"):
    for p in points:
        f.lathe(mat, V(p), V(p) + V(out) * r * 0.8, [(r, 0), (r, 0.7), (r * 0.7, 1)], 6)


def gauge(cell, r):
    """a black-faced gauge in a bolted iron case, lying in the present frame"""
    f.lathe("gun", (0, 0, -0.12), (0, 0, 0.035), [(r + 0.040, 0), (r + 0.040, 0.86), (r + 0.026, 1)], 40)
    f.torus("bezel", (0, 0, 0.036), (0, 0, 1), r + 0.012, 0.014, 48, 10)
    disc(cell, r, 0.036, 40)
    bolt_line([((r + 0.031) * math.cos(a), (r + 0.031) * math.sin(a), 0.028) for a in np.linspace(0, math.tau, 6, endpoint=False)], (0, 0, 1), 0.010, "worn")


def helm():
    """an armoured pedestal carrying a cast wheel"""
    x = WHEEL.x
    with f.wall((x + 0.16, 0.30, FLOOR), (1, 0, 0), UP):
        f.prism("steel", [(0.0, 0.0), (0.95, 0.0), (0.95, 0.98), (0.55, 1.34), (0.20, 1.34), (0.12, 0.92), (0.0, 0.70)], 0, 0.60, 0.035, 3)
    for y in (-0.315, 0.315):
        f.box("ribs", (x + 0.62, y, FLOOR + 0.45), (0.62, 0.04, 0.62), 0.02, 2)
        bolt_line([(x + 0.62 + a, y * 1.06, FLOOR + 0.45 + b) for a in (-0.26, 0, 0.26) for b in (-0.26, 0.26)], (0, 1 if y > 0 else -1, 0), 0.018)
    f.lathe("gun", V((x + 0.03, 0, WHEEL.z)), V((x + 0.30, 0, WHEEL.z)), [(0.055, 0), (0.055, 0.3), (0.13, 0.36), (0.15, 0.5), (0.15, 1)], 36)
    with f.wall((x + 0.50, 0, FLOOR + 1.345), (0, -1, 0), V((0.92, 0, 0.38))):
        gauge("compass", 0.17)
    spin = lambda a, r, d=0.0: WHEEL + V((d, r * math.cos(a), r * math.sin(a)))
    section = [(-0.030, -0.034), (0.030, -0.034), (0.040, -0.018), (0.040, 0.018), (0.030, 0.034), (-0.030, 0.034), (-0.040, 0.018), (-0.040, -0.018)]
    sheet("wheel", [[spin(a, 0.43 + dr, d) for d, dr in section] for a in np.linspace(0, math.tau, 73)], WHEEL + V((0.0, 0, 0)), closed=True)
    for k in range(5):
        a = math.tau * k / 5 + math.pi / 2
        side = V((0, -math.sin(a), math.cos(a)))
        with f.wall(WHEEL + V((-0.018, 0, 0)), V((0, math.cos(a), math.sin(a))), side):
            f.prism("wheel", [(0.08, -0.050), (0.40, -0.034), (0.40, 0.034), (0.08, 0.050)], -0.018, 0.018, 0.008, 2)
        with f.wall(WHEEL + V((-0.018, 0, 0)), V((0, math.cos(a), math.sin(a))), side):
            f.prism("wheelgrip", [(0.17, -0.016), (0.33, -0.011), (0.33, 0.011), (0.17, 0.016)], -0.0195, 0.0195, 0.002, 1)
        for at_, long in ((a, 0.235), (a + math.tau / 10, 0.13)):
            with f.wall(WHEEL, V((0, math.cos(at_), math.sin(at_))), V((0, -math.sin(at_), math.cos(at_)))):
                f.lathe("wheel", (0.445, 0, 0), (0.50, 0, 0), [(0.034, 0), (0.030, 0.8), (0.022, 1)], 18)
                hooked = 0.05 if long > 0.2 else 0.0
                f.prism("wheelworn", [(0.47, -0.026), (0.47 + long * 0.35, -0.040), (0.47 + long * 0.7, -0.018), (0.47 + long, hooked), (0.47 + long * 0.6, 0.030), (0.47, 0.026)], -0.009, 0.009, 0.007, 2)
    f.lathe("wheel", WHEEL + V((-0.075, 0, 0)), WHEEL + V((0.04, 0, 0)), [(0.045, 0), (0.095, 0.14), (0.115, 0.4), (0.115, 1)], 40)
    with f.wall(WHEEL + V((-0.115, 0, 0.006)), (0, -1, 0), UP):
        skull("wheelworn", 0.115, "wheeleye", (48, 40))


def throttle(y):
    """an iron quadrant on the floor with a pair of long red-topped levers"""
    x = WHEEL.x + 0.12
    with f.wall((x, y + 0.17, FLOOR), (1, 0, 0), UP):
        f.prism("steel", [(-0.34, 0.0), (0.34, 0.0), (0.34, 0.50), (0.24, 0.74), (0.0, 0.84), (-0.24, 0.74), (-0.34, 0.50)], 0, 0.34, 0.025, 3)
    arc = lambda r, a, d: V((x + r * math.sin(a), y + d, FLOOR + 0.46 + r * math.cos(a)))
    for d in (-0.115, 0.0, 0.115):
        f.tube("worn", [arc(0.395, a, d) for a in np.linspace(-1.05, 1.05, 21)], 0.014, 6)
        for a in np.linspace(-1.0, 1.0, 15):
            f.rod("worn", arc(0.39, a, d), arc(0.425, a, d), 0.008, 6)
    for d, a in ((-0.058, 0.42), (0.058, 0.30)):
        f.lathe("gun", arc(0.30, a, d), arc(0.86, a, d), [(0.024, 0), (0.019, 0.5), (0.015, 1)], 14)
        with f.wall(arc(0.90, a, d), (0, -1, 0), (arc(1.0, a, d) - arc(0.9, a, d)).normalized()):
            skull("worn", 0.056, "navRed", (32, 28))
        f.rod("worn", arc(0.70, a, d) + V((-0.045, 0, 0)), arc(0.84, a, d) + V((-0.05, 0, 0)), 0.008, 8)
    bolt_line([(x + a, y + 0.172 * s, FLOOR + b) for s in SIDES for a in (-0.27, 0.27) for b in (0.08, 0.44)], (0, 1, 0), 0.018)


def machinery():
    for y in (0.98, -0.98):
        throttle(y)


def console():
    """gauges, guarded switches and tell-tales on sloping armour under the visor"""
    for k in (7, 0, 1):
        with at_side(k):
            wide = 2 * IN * math.sin(math.pi / 8) - 0.34
            with f.wall((wide / 2, 0, 0.025), (0, 0, 1), (0, 1, 0)):
                f.prism("steel", [(0.0, 0.30), (0.26, 0.42), (0.56, 0.86), (0.52, 0.98), (0.0, 1.30)], 0, wide, 0.022, 2)
            slope = V((0, 0.32, -0.52)).normalized()
            with f.wall((0, 1.145, 0.262), (1, 0, 0), slope):
                for u, cell, r in ((-0.98, "engine", 0.155), (-0.58, "helm", 0.125), (0.58, "docking", 0.125), (0.98, "engine", 0.155)):
                    with f.wall((u, 0.0, 0.0), (1, 0, 0), (0, 1, 0)):
                        gauge(cell, r)
                f.box("ribs", (0, 0, 0.0), (0.66, 0.40, 0.05), 0.02, 2)
                for n in range(5):
                    u = -0.24 + 0.12 * n
                    f.lathe("gun", (u, -0.09, 0.02), (u, -0.09, 0.045), [(0.024, 0), (0.024, 1)], 6)
                    f.lathe("worn", (u, -0.09, 0.04), (u, -0.09 + (0.030 if n % 2 else -0.030), 0.115), [(0.007, 0), (0.012, 0.8), (0.004, 1)], 10)
                    f.lathe("gun", (u, 0.09, 0.02), (u, 0.09, 0.042), [(0.028, 0), (0.024, 1)], 20)
                    f.lathe("navRed" if n in (0, 1, 3) else "lamp", (u, 0.09, 0.040), (u, 0.09, 0.062), [(0.020, 0), (0.017, 0.5), (0.002, 1)], 18)
            bolt_line([(u, 0.62, 0.41) for u in np.linspace(-wide / 2 + 0.12, wide / 2 - 0.12, 9)], V((0, -0.55, 0.83)), 0.018)
            for u in np.linspace(-wide / 2 + 0.10, wide / 2 - 0.10, 17):
                fang("gun", (u, 0.80, 0.505), (u, 0.62 - 0.05 * math.sin(u * 7), 0.52), 0.12, 0.07)
            for u in (-0.9, -0.3, 0.3, 0.9):
                f.tube("pipe", [V((u, 0.02, 0.10)), V((u, 0.40, 0.10))], 0.036, 10)
                f.lathe("gun", (u, 0.17, 0.10), (u, 0.23, 0.10), [(0.052, 0), (0.052, 1)], 14)


def periscope():
    c = V((TOWER.x + 0.55, 1.95, 0))
    f.lathe("steel", c + UP * (FLOOR + 1.15), c + UP * CEILING, [(0.10, 0), (0.135, 0.04), (0.135, 0.22), (0.095, 0.26), (0.095, 1)], 30)
    f.lathe("ribs", c + UP * (CEILING - 0.28), c + UP * CEILING, [(0.15, 0), (0.22, 0.4), (0.26, 1)], 30)
    for h in (1.75, 2.1, 2.5):
        f.lathe("gun", c + UP * z(h), c + UP * z(h + 0.05), [(0.11, 0), (0.125, 0.3), (0.125, 0.7), (0.11, 1)], 30)
    eye = c + UP * z(1.52)
    f.lathe("gun", eye, eye - V((0.26, 0, 0)), [(0.080, 0), (0.080, 0.6), (0.055, 0.75), (0.068, 1)], 24)
    for s in SIDES:
        f.lathe("leather", eye + V((0, s * 0.12, -0.22)), eye + V((0, s * 0.42, -0.22)), [(0.018, 0), (0.018, 0.3), (0.028, 0.4), (0.028, 0.95), (0.01, 1)], 16)


def firing_board():
    """red-handled firing levers, ready shells and the ship's colours along the after walls"""
    for k in (3, 5):
        with at_side(k):
            f.box("steel", (0, 0.80, 0.16), (2.3, 0.70, 0.32), 0.04, 2)
            for n in range(6):
                u = -0.90 + 0.36 * n
                f.box("gun", (u, 0.80, 0.325), (0.13, 0.50, 0.020), 0.006, 1)
                f.box("bore", (u, 0.80, 0.337), (0.045, 0.40, 0.004), 0.001, 1)
                foot, tip = V((u, 0.80, 0.31)), V((u, 1.0 if n % 3 else 0.68, 0.54))
                f.tube("worn", [foot, tip], 0.014, 8)
                f.lathe("warning", tip - V((0.075, 0, 0)), tip + V((0.075, 0, 0)), [(0.012, 0), (0.024, 0.1), (0.024, 0.9), (0.012, 1)], 14)
            bolt_line([(u, h, 0.32) for u in np.linspace(-1.08, 1.08, 13) for h in (0.49, 1.11)], (0, 0, 1), 0.014)
            f.box("ribs", (0, 0.06, 0.20), (2.2, 0.10, 0.40), 0.02, 2)
            for n in range(7):
                u = -0.93 + 0.31 * n
                f.lathe("casing", (u, 0.11, 0.22), (u, 0.33, 0.22), [(0.098, 0), (0.098, 0.05), (0.088, 0.09), (0.086, 1)], 24)
                f.lathe("warning" if n % 3 == 0 else "gun", (u, 0.33, 0.22), (u, 0.46, 0.22), [(0.083, 0), (0.078, 0.3), (0.045, 0.75), (0.006, 1)], 24)
    for k in (2, 6):
        with at_side(k):
            furnace()
            for u in (-1.28, 1.28):
                f.tube("pipe", f.curve([V((u, 0.05, 0.20)), V((u, 0.70, 0.20)), V((u, 1.10, 0.20)), V((u * 0.93, 1.30, 0.20)), V((u * 0.70, 1.34, 0.12))], 6), 0.045, 12)
                f.lathe("gun", (u, 0.70, 0.20), (u, 0.76, 0.20), [(0.066, 0), (0.066, 1)], 16)
                with f.wall((u, 0.73, 0.27), (1, 0, 0), (0, 1, 0)):
                    f.torus("warning", (0, 0, 0.05), (0, 0, 1), 0.085, 0.013, 32, 8)
                    f.rod("gun", (0, 0, -0.04), (0, 0, 0.055), 0.012, 8)
                    for a in range(3):
                        t = math.pi * a / 3
                        f.rod("warning", (-0.08 * math.cos(t), -0.08 * math.sin(t), 0.05), (0.08 * math.cos(t), 0.08 * math.sin(t), 0.05), 0.008, 6)


def overhead_lamps():
    for a in (0.0, 2.1, 4.2):
        c = V((TOWER.x + 2.0 * math.cos(a + 0.5), 2.0 * math.sin(a + 0.5), CEILING))
        f.lathe("gun", c, c - UP * 0.09, [(0.17, 0), (0.175, 0.4), (0.15, 1)], 8)
        f.lathe("lamp", c - UP * 0.05, c - UP * 0.18, [(0.12, 0), (0.12, 0.25), (0.10, 0.6), (0.06, 0.88), (0.005, 1)], 30)
        for k in range(3):
            b = math.pi * k / 3
            f.tube("gun", [c + V((0.142 * math.cos(t) * math.cos(b), 0.142 * math.cos(t) * math.sin(b), -0.07 - 0.14 * math.sin(t))) for t in np.linspace(0, math.pi, 13)], 0.010, 6)
    for y, r in ((-1.1, 0.06), (-0.92, 0.04), (1.05, 0.05), (1.22, 0.05)):
        f.tube("pipe", [V((TOWER.x - 3.0, y, CEILING - 0.26)), V((TOWER.x + 3.3, y, CEILING - 0.26))], r, 12)
        for x in np.arange(-2.6, 3.2, 1.4):
            f.box("ribs", (TOWER.x + x, y, CEILING - 0.18), (0.06, 2.6 * r, 0.24), 0.01, 1)


BRIDGE = (shell, helm, machinery, console, periscope, firing_board, overhead_lamps)
INSIDE_VIEWS = {"helm": ((-2.05, 0, z(1.74)), (3.1, 0, z(1.35)), 19), "aft": ((0.0, 1.4, z(1.7)), (-6.4, -0.8, z(1.1)), 19), "side": ((-4.5, -1.6, z(1.75)), (0.7, 1.8, z(1.0)), 21)}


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
