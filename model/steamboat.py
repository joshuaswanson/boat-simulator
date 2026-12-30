"""Builds the sternwheel steamboat and writes /tmp/lv1/steamboat-raw.glb and /tmp/lv1/steamboat_light.npy.
Run: blender -b --factory-startup --python steamboat.py -- look|draft|final [views]"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from room_bake import assemble, bake, look
from steamboat_kit import *
from steamboat_lines import AXLE, BOILER, CRANK, DRAUGHT, HURRICANE, MAIN, PILOT, PITMAN, STACK, STEM, STERN, TEXAS, WHEEL_HALF, WHEEL_RADIUS, bottom, breadth, clamp, ease, guard, lerp

COLOURS = {
    "white": ((0.78, 0.77, 0.73), 0.5), "ceiling": ((0.62, 0.66, 0.66), 0.6), "hull": ((0.60, 0.58, 0.54), 0.55), "wetwood": ((0.10, 0.045, 0.030), 0.7), "deckboards": ((0.26, 0.19, 0.125), 0.8), "roofing": ((0.21, 0.20, 0.19), 0.9), "rail": ((0.25, 0.075, 0.028), 0.35),
    "tread": ((0.24, 0.16, 0.10), 0.75), "green": ((0.016, 0.075, 0.042), 0.5), "shade": ((0.006, 0.010, 0.009), 0.8), "glass": ((0.022, 0.026, 0.030), 0.05), "stained": ((0.32, 0.045, 0.020), 0.2), "stainedblue": ((0.018, 0.07, 0.24), 0.2), "pane": ((0.6, 0.65, 0.65), 0.02),
    "red": ((0.48, 0.026, 0.016), 0.45), "gold": ((0.62, 0.36, 0.08), 0.28, 1.0), "brass": ((0.62, 0.42, 0.14), 0.22, 1.0), "iron": ((0.030, 0.031, 0.034), 0.5), "guy": ((0.030, 0.031, 0.034), 0.5), "boiler": ((0.055, 0.052, 0.050), 0.55), "brick": ((0.22, 0.075, 0.045), 0.9), "fire": ((0.9, 0.24, 0.03), 0.6), "void": ((0.004, 0.004, 0.004), 0.95),
    "cotton": ((0.62, 0.58, 0.50), 0.95), "burlap": ((0.30, 0.21, 0.12), 0.95), "strap": ((0.045, 0.040, 0.036), 0.6), "barrel": ((0.20, 0.105, 0.045), 0.7), "crate": ((0.36, 0.25, 0.14), 0.85), "cordwood": ((0.22, 0.14, 0.085), 0.95), "logend": ((0.46, 0.32, 0.18), 0.9), "rope": ((0.40, 0.33, 0.22), 0.95),
    "lamp": ((1.0, 0.86, 0.60), 0.4), "navRed": ((0.5, 0.02, 0.01), 0.3), "navGreen": ((0.02, 0.4, 0.1), 0.3), "letters": ((0.42, 0.022, 0.014), 0.4), "walnut": ((0.115, 0.050, 0.022), 0.35), "leather": ((0.10, 0.028, 0.016), 0.45), "dial": ((0.75, 0.73, 0.66), 0.3), "ink": ((0.012, 0.012, 0.012), 0.5),
    "stackblack": ((0.014, 0.014, 0.015), 0.5), "stackgold": ((0.62, 0.36, 0.08), 0.28, 1.0), "stackred": ((0.48, 0.026, 0.016), 0.45), "paddlered": ((0.46, 0.024, 0.015), 0.55), "paddleiron": ((0.035, 0.035, 0.038), 0.5), "helmwood": ((0.16, 0.062, 0.024), 0.3), "helmbrass": ((0.62, 0.42, 0.14), 0.22, 1.0),
    "portwhite": ((0.74, 0.73, 0.69), 0.5), "portiron": ((0.09, 0.09, 0.095), 0.4, 1.0), "starwhite": ((0.74, 0.73, 0.69), 0.5), "stariron": ((0.09, 0.09, 0.095), 0.4, 1.0),
}
SCAPE = (-12.6, 2.35)
CABIN = {"aft": -17.0, "fore": 7.4, "half": 3.7}
HOUSE = {"aft": -9.0, "fore": 4.6, "half": 2.45}
ENGINES = {"aft": -18.1, "fore": -7.0, "half": 4.9}
WHEELHOUSE = {"aft": 0.9, "fore": 4.7, "half": 1.9, "sill": 10.95, "head": 12.30}
HELM = V((3.35, 0, PILOT + 0.42))
STAIR_WELL = (9.2, 12.9, 0.62)


def closed_deck(aft, fore, half, r, back=0.25):
    return rounded(mirrored([(fore, half, r), (aft, half, back)]), 12)


def tidy(path):
    kept = [p for i, p in enumerate(path) if (p - path[i - 1]).length > 1e-3]
    return kept


EDGE_AT = [*(STEM - 0.002 - 9.4 * np.linspace(0, 1, 46) ** 2), *np.linspace(12, STERN, 20)]
MAIN_PATH = tidy([V((x, guard(x))) for x in EDGE_AT] + [V((x, -guard(x))) for x in EDGE_AT[::-1]])
BOILER_PATH = tidy(closed_deck(-18.2, 13.2, 5.75, 2.4))
ROOF_PATH = tidy(closed_deck(-18.45, 13.45, 5.98, 2.5))
TEXAS_PATH = tidy(closed_deck(HOUSE["aft"] - 0.45, HOUSE["fore"] + 0.55, HOUSE["half"] + 0.45, 0.3))


def side_run(path, y_from, inset):
    """the port edge of a deck from its aft end round to within y_from of the centreline"""
    normals = outward(path)
    pts = [p - m * inset for p, m in zip(path, normals)]
    port = [p for p in pts if p.y > y_from]
    return sorted(port, key=lambda p: (p.x if p.y > 0.97 * max(q.y for q in port) else 100 - p.y))


def both(path):
    return ([V((p.x, s * p.y)) for p in path] for s in SIDES)


def hull():
    xs = sorted({*np.linspace(STERN, 10, 26), *(STEM - 0.001 - 12.4 * np.linspace(0, 1, 60) ** 2)})
    for s in SIDES:
        def row(x, t):
            z = lerp(bottom(x), MAIN - 0.241, t)
            return V((x, s * breadth(x, z), z))
        ts = [*(np.linspace(0, 1, 10) ** 2 * 0.24), *np.linspace(0.3, 1, 10)]
        level = next(i for i, t in enumerate(ts) if t > 0.62)
        sheet(lambda i: "wetwood" if i < level else "hull", [[row(x, t) for x in xs] for t in ts], (0, 0, 0))
        for z in (0.18, 0.44):
            f.tube("hull", [V((x, s * (breadth(x, z) + 0.004), z)) for x in xs if breadth(x, z) > 0.05], 0.022, 6)
    sheet("wetwood", [[V((x, t * breadth(x, bottom(x)), bottom(x))) for x in xs] for t in (-1, 0, 1)], (0, 0, 3))
    zs = np.linspace(bottom(STERN), MAIN, 10)
    panel("hull", [V((STERN, breadth(STERN, z), z)) for z in zs] + [V((STERN, -breadth(STERN, z), z)) for z in zs[::-1]], (-1, 0, 0))
    capped_deck(MAIN_PATH, MAIN, 0.24, under="hull")
    f.tube("rope", [V((*(p + m * 0.05), MAIN - 0.13)) for p, m in zip(MAIN_PATH, outward(MAIN_PATH)) if p.x > 17.5 and p.y >= 0][::-1] + [V((*(p + m * 0.05), MAIN - 0.13)) for p, m in zip(MAIN_PATH, outward(MAIN_PATH)) if p.x > 17.5 and p.y < 0], 0.075, 8)
    for x in np.arange(STERN + 0.6, 14, 1.3):
        for s in SIDES:
            f.box("hull", (x, s * (breadth(x, 0.5) + guard(x)) / 2, MAIN - 0.31), (0.12, guard(x) - breadth(x, 0.5) + 0.2, 0.15), 0.02, 1)


def timbers():
    """the beams that carry the wheel out behind the transom, with their bearings and the iron that braces them"""
    ax, az = AXLE
    for s in SIDES:
        y = s * 4.72
        with f.wall((0, y - 0.17, 0), (1, 0, 0), UP):
            f.prism("white", [(ax - 1.05, az - 0.62), (ax - 1.05, az - 0.20), (ax + 1.2, az - 0.20), (-17.4, 1.86), (-17.4, 0.80), (STERN, 0.80)][::-1], -0.34, 0.0, 0.03, 2)
        f.box("iron", (ax, y, az - 0.02), (0.72, 0.36, 0.36), 0.05, 4)
        f.lathe("iron", (ax, y - 0.19, az), (ax, y + 0.19, az), [(0.27, 0), (0.29, 0.1), (0.29, 0.9), (0.27, 1)], 24)
        for d in (-0.27, 0.27):
            f.lathe("iron", (ax + d, y, az + 0.10), (ax + d, y, az + 0.26), [(0.035, 0), (0.035, 0.6), (0.052, 0.62), (0.052, 1)], 6)
        f.rod("iron", (ax - 0.85, y, az - 0.22), (-17.9, y, BOILER + 0.05), 0.030, 10)
        f.rod("iron", (ax + 0.75, y, az - 0.2), (-18.15, y, BOILER - 0.25), 0.022, 8)
    f.box("white", (ax - 0.90, 0, az - 0.42), (0.24, 9.7, 0.34), 0.03, 2)
    with f.wall((ax - 1.035, 0, az - 0.42), (0, -1, 0), UP):
        lettering("NEW ORLEANS", 0.24, 0.006, "letters", "Georgia Bold.ttf")
    for y in (-3.0, 0, 3.0):
        with f.wall((0, y, 0), (1, 0, 0), UP):
            f.prism("wetwood", [(-19.75, -1.15), (-18.75, -1.05), (-18.75, 0.62), (-19.35, 0.62), (-19.75, 0.10)], -0.05, 0.05, 0.015, 1)
        f.rod("iron", (-18.85, y, -0.9), (-18.85, y, 1.25), 0.06, 10)


def paddlewheel():
    ax, az = AXLE
    hub = V((ax, 0, az))
    spin = lambda a, r, y=0.0: hub + V((r * math.cos(a), y, r * math.sin(a)))
    f.rod("paddleiron", (ax, -4.95, az), (ax, 4.95, az), 0.165, 6, 0.02)
    arms = 14
    for y in (-3.45, -1.15, 1.15, 3.45):
        f.lathe("paddleiron", (ax, y - 0.12, az), (ax, y + 0.12, az), [(0.30, 0), (0.62, 0.12), (0.62, 0.88), (0.30, 1)], 28)
        for r in (1.62, 2.52):
            for o in (-0.05, 0.05):
                f.tube("paddlered", [spin(math.tau * k / 56, r + o, y) for k in range(56)], 0.045, 6, closed=True)
        for k in range(arms):
            a = math.tau * k / arms
            with f.frame(Matrix.Translation(spin(a, 1.70, y)) @ Matrix.Rotation(-a, 4, "Y")):
                f.box("paddlered", (0, 0.06 * (-1 if y > 0 else 1), 0), (2.62, 0.075, 0.13), 0.012, 1)
            for r in (0.52, 1.62, 2.52):
                p = spin(a, r, y)
                f.lathe("paddleiron", p + V((0, -0.115, 0)), p + V((0, 0.115, 0)), [(0.028, 0), (0.028, 1)], 6)
    for k in range(arms):
        a = math.tau * k / arms
        with f.frame(Matrix.Translation(spin(a, WHEEL_RADIUS - 0.33)) @ Matrix.Rotation(-a, 4, "Y")):
            f.box("paddlered", (0, 0, 0.095), (0.32, 2 * WHEEL_HALF, 0.05), 0.010, 1)
            f.box("paddlered", (-0.335, 0, 0.095), (0.32, 2 * WHEEL_HALF, 0.05), 0.010, 1)
            for y in (-3.45, -1.15, 1.15, 3.45):
                for x in (-0.41, -0.26, -0.08, 0.08):
                    f.lathe("paddleiron", (x, y, 0.115), (x, y, 0.14), [(0.030, 0), (0.030, 0.6), (0.018, 1)], 6)
        b = a + math.pi / arms
        for y in (-2.3, 0, 2.3):
            f.rod("paddleiron", spin(a, 2.52, y - 1.0), spin(a, 1.62, y + 1.0), 0.016, 6)
    for s, a in ((1, 0.0), (-1, math.pi / 2)):
        y = s * 4.24
        pin = spin(a, CRANK)
        with f.frame(Matrix.Translation(V((ax, y - s * 0.10, az))) @ Matrix.Rotation(-a, 4, "Y")):
            f.box("paddleiron", (CRANK / 2, 0, 0), (CRANK + 0.46, 0.13, 0.36), 0.05, 4)
            f.lathe("paddleiron", (0, -0.12, 0), (0, 0.12, 0), [(0.30, 0), (0.30, 1)], 24)
        f.lathe("paddleiron", V((pin.x, y - s * 0.02, pin.z)), V((pin.x, y + s * 0.24, pin.z)), [(0.085, 0), (0.085, 0.8), (0.12, 0.82), (0.12, 1)], 18)


def pitmans():
    """the connecting rods, laid level from the crank pin forward so the viewer can swing them"""
    ax, az = AXLE
    for s, name in ((1, "port"), (-1, "star")):
        y, tail = s * 4.33, ax + PITMAN
        rows = []
        for t in np.linspace(0, 1, 15):
            deep, x = 0.115 + 0.085 * math.sin(math.pi * t), lerp(ax + 0.2, tail - 0.2, t)
            rows.append([V((x, y + d, az + h)) for d, h in ((-0.085, -deep), (0.085, -deep), (0.085, deep), (-0.085, deep))])
        sheet(f"{name}white", rows, (ax + PITMAN / 2, y, az), closed=True)
        for d in (-0.092, 0.092):
            f.tube(f"{name}iron", [V((lerp(ax + 0.2, tail - 0.2, t), y + d, az)) for t in np.linspace(0, 1, 6)], 0.018, 6)
        for x in (ax, tail):
            f.lathe(f"{name}iron", (x, y - 0.105, az), (x, y + 0.105, az), [(0.21, 0), (0.23, 0.08), (0.23, 0.92), (0.21, 1)], 24)
            f.box(f"{name}iron", (x + (0.33 if x < tail else -0.33), y, az), (0.42, 0.20, 0.30), 0.02, 2)


def corners(a, b, half, low, top):
    for x in (a, b):
        for s in SIDES:
            f.box("white", (x, s * half, (low + top) / 2), (0.17, 0.17, top - low), 0.02, 1)


def main_deck():
    a, b, half = ENGINES["aft"], ENGINES["fore"], ENGINES["half"]
    top = BOILER - 0.16
    boards((a, -half), (b, -half), MAIN, top)
    boards((b, half), (a, half), MAIN, top)
    boards((b, -half), (b, half), MAIN, top)
    boards((a, half), (a, -half), MAIN, top)
    corners(a, b, half, MAIN, top)
    for s in SIDES:
        for x in (-16.4, -14.2, -12.0, -9.0):
            window((x, s * (half + 0.02), MAIN + 1.0), facing(s), 0.8, 1.2, "glass", False)
        door((-10.5, s * (half + 0.02), MAIN), facing(s), 0.95, 2.1, "red")
        with f.wall((a - 0.025, s * 4.33, AXLE[1] - 0.02), (0, -1, 0), UP):
            f.box("white", (0, 0, 0.02), (0.72, 1.36, 0.06), 0.02, 1)
            f.box("void", (0, 0, 0.046), (0.50, 1.14, 0.02), 0.004, 1)
    for y in (-1.9, 1.9):
        window((a - 0.02, y, MAIN + 1.05), (0, -1, 0), 0.8, 1.1, "glass", False)
    door((a - 0.02, 0, MAIN), (0, -1, 0), 0.95, 2.1, "red")
    door((b + 0.02, -2.9, MAIN), (0, 1, 0), 0.95, 2.1, "red")
    freight_house()
    boilers()
    for run in both(side_run(BOILER_PATH, 3.3, 0.22)):
        stanchions([V((*p, MAIN)) for p in run if p.x > -17.9], top - MAIN, 2.55, True, 0.58)


def freight_house():
    top = BOILER - 0.16
    for args in (((-7, -1.9), (2.2, -1.9)), ((2.2, 1.9), (-7, 1.9)), ((2.2, -1.9), (2.2, 1.9))):
        boards(*args, MAIN, top)
    corners(-7, 2.2, 1.9, MAIN, top)
    for s in SIDES:
        door((-1.2, s * 1.92, MAIN), facing(s), 1.0, 2.1, "red")
    rng = random.Random(5)
    for s in SIDES:
        for i, x in enumerate(np.arange(-6.0, 1.9, 1.62)):
            if abs(x + 1.14) < 0.7:
                continue
            for row, y in enumerate((2.55, 3.42, 4.29)):
                for level in range(3 if row < 2 else 2 if i % 2 else 1):
                    bale(V((x + rng.uniform(-0.03, 0.03), s * (y + rng.uniform(-0.02, 0.02)), MAIN + 0.40 + 0.79 * level)), rng)
    for k, (x, y, z) in enumerate([(12.0, 4.0, 0), (12.7, 3.5, 0), (12.75, 4.25, 0), (12.45, 3.85, 0.92), (11.9, -4.2, 0), (12.7, -3.75, 0)]):
        barrel(V((x, y, MAIN + z)))
    for spot, size, turn in (((14.6, 4.0, 0), (1.0, 0.8, 0.7), 8), ((14.5, 3.95, 0.7), (0.7, 0.6, 0.5), -14), ((14.5, -4.0, 0), (1.1, 0.9, 0.8), -6), ((15.6, -3.5, 0), (0.7, 0.7, 0.6), 20)):
        crate(V(spot) + UP * MAIN, size, turn)


def bale(at, rng):
    with f.turned(at, "Z", rng.uniform(-1.5, 1.5)):
        f.box("burlap", (0, 0, 0), (1.30, 0.80, 0.76), 0.09, 4)
        f.box("cotton", (0, 0, 0), (1.47, 0.74, 0.70), 0.15, 4)
        for x in (-0.50, -0.25, 0, 0.25, 0.50):
            f.tube("strap", [V((x, y * 0.405, z * 0.385)) for y, z in ((-1, -0.78), (-1, 0.78), (-0.80, 1), (0.80, 1), (1, 0.78), (1, -0.78), (0.80, -1), (-0.80, -1))], 0.014, 4, closed=True)


def barrel(at):
    f.lathe("barrel", at, at + UP * 0.90, [(0.26, 0), (0.275, 0.02), (0.315, 0.25), (0.33, 0.5), (0.315, 0.75), (0.275, 0.98), (0.26, 1.0), (0.25, 0.97), (0.01, 0.97)], 20)
    for z in (0.10, 0.24, 0.66, 0.80):
        r = 0.275 + 0.055 * math.sin(math.pi * z / 0.9)
        f.lathe("strap", at + UP * (z - 0.02), at + UP * (z + 0.02), [(r, 0), (r + 0.007, 0.1), (r + 0.007, 0.9), (r, 1)], 20)


def crate(at, size, turn):
    long, wide, tall = size
    with f.turned(at, "Z", turn):
        f.box("crate", (0, 0, tall / 2), (long - 0.04, wide - 0.04, tall - 0.03), 0.004, 1)
        for x in (-1, 1):
            for y in (-1, 1):
                f.box("crate", (x * (long / 2 - 0.05), y * (wide / 2 - 0.006), tall / 2), (0.10, 0.03, tall), 0.004, 1)
        for y in (-1, 1):
            for z in np.linspace(0.06, tall - 0.06, 4):
                f.box("crate", (0, y * (wide / 2 - 0.012), z), (long - 0.2, 0.022, 0.10), 0.004, 1)


def boilers():
    """three boilers side by side over a brick furnace, with their fire doors facing the bow"""
    for y in (-1.45, 0, 1.45):
        f.lathe("boiler", (2.6, y, 2.62), (10.0, y, 2.62), [(0.60, 0), (0.64, 0.01), (0.64, 0.99), (0.60, 1)], 28)
        for x in np.arange(3.2, 9.9, 1.1):
            f.lathe("iron", (x - 0.05, y, 2.62), (x + 0.05, y, 2.62), [(0.64, 0), (0.662, 0.1), (0.662, 0.9), (0.64, 1)], 28)
        f.lathe("iron", (10.0, y, 2.62), (10.10, y, 2.62), [(0.70, 0), (0.70, 0.6), (0.62, 1)], 28)
        for k in range(12):
            a = math.tau * k / 12
            f.lathe("iron", (10.08, y + 0.64 * math.cos(a), 2.62 + 0.64 * math.sin(a)), (10.13, y + 0.64 * math.cos(a), 2.62 + 0.64 * math.sin(a)), [(0.03, 0), (0.03, 0.7), (0.015, 1)], 6)
        with f.wall((10.03, y, MAIN + 0.55), (0, 1, 0), UP):
            f.box("iron", (0, 0, 0.0), (1.10, 0.92, 0.08), 0.02, 2)
            for x in (-0.25, 0.25):
                f.box("iron", (x, 0.04, 0.05), (0.42, 0.50, 0.05), 0.02, 2)
                for q in (-0.12, 0, 0.12):
                    f.box("fire", (x + q, 0.04, 0.077), (0.045, 0.32, 0.006), 0.002, 1)
                f.lathe("brass", (x + 0.13 * (1 if x < 0 else -1), -0.10, 0.07), (x + 0.13 * (1 if x < 0 else -1), -0.10, 0.13), [(0.016, 0), (0.016, 0.6), (0.026, 0.7), (0.014, 1)], 10)
            f.box("void", (0, -0.36, 0.045), (0.92, 0.13, 0.01), 0.003, 1)
    f.box("brick", (6.3, 0, MAIN + 0.72), (7.4, 4.5, 1.44), 0.02, 1)
    f.lathe("iron", (4.2, -1.9, 3.42), (4.2, 1.9, 3.42), [(0.18, 0), (0.20, 0.04), (0.20, 0.96), (0.18, 1)], 18)
    for s in SIDES:
        x, y = STACK
        f.tube("boiler", f.curve([V((9.7, s * 1.45, 2.95)), V((9.55, s * 1.9, 3.45)), V((x, s * y, 3.8)), V((x, s * y, 4.6))], 6), 0.50, 20)
    pile = random.Random(9)
    for s in SIDES:
        for k in range(8):
            for j in range(6):
                x, z = 5.0 + 0.22 * k * 1.0 + (0.11 if j % 2 else 0), MAIN + 0.11 + 0.19 * j
                r = pile.uniform(0.085, 0.11)
                y0 = s * 3.4 + pile.uniform(-0.05, 0.05)
                f.lathe("cordwood", (x, y0 - 0.55, z), (x, y0 + 0.55, z), [(r, 0), (r * 1.03, 0.4), (r * 0.97, 1)], 7)
                for e in (-1, 1):
                    f.lathe("logend", (x, y0 + e * 0.545, z), (x, y0 + e * 0.556, z), [(r * 0.9, 0), (r * 0.9, 1)], 7)


def boiler_deck():
    top = HURRICANE - 0.14
    capped_deck(BOILER_PATH, BOILER, 0.16)
    a, b, half = CABIN["aft"], CABIN["fore"], CABIN["half"]
    boards((a, -half), (b, -half), BOILER, top)
    boards((b, half), (a, half), BOILER, top)
    boards((b, -half), (b, half), BOILER, top)
    boards((a, half), (a, -half), BOILER, top)
    corners(a, b, half, BOILER, top)
    spots = np.linspace(a + 1.05, b - 1.05, 20)
    for s in SIDES:
        for k, x in enumerate(spots):
            if k % 2:
                window((x, s * (half + 0.02), BOILER + 0.80), facing(s), 0.62, 1.30, "glass", False)
            else:
                door((x, s * (half + 0.02), BOILER), facing(s), 0.76, 2.02, "green", "stained" if k % 4 else "stainedblue")
    for end, right in ((b + 0.02, (0, 1, 0)), (a - 0.02, (0, -1, 0))):
        for y in (-0.485, 0.485):
            door((end, y, BOILER), right, 0.74, 2.1, "walnut", "stained")
        for y in (-2.85, -1.75, 1.75, 2.85):
            window((end, y, BOILER + 0.75), right, 0.66, 1.35, "glass", False)
    for run in both(side_run(BOILER_PATH, 1.4, 0.16)):
        stanchions([V((*p, BOILER)) for p in run], top - BOILER, 2.05, True, 0.55)
        line = [V((*p, BOILER)) for p in run if p.y * (1 if run[0].y > 0 else -1) > 2.75 or p.x < 0]
        railing(line)
    railing([V((-18.05, y, BOILER)) for y in (-5.55, 5.55)])
    railing([V((13.02, y, BOILER)) for y in (-1.35, 1.35)])
    for s in SIDES:
        steps((16.6, s * 2.06, MAIN), (13.1, s * 2.06, BOILER), 1.35)
    names()
    furniture()


def names():
    """the boat's name on boards hung along the after rails and across the stern"""
    for s in SIDES:
        with f.wall((-12.6, s * 5.70, BOILER + 0.52), facing(s), UP):
            f.box("white", (0, 0, 0), (9.2, 0.98, 0.05), 0.012, 1)
            f.surround("gold", (0, 0, 0.02), 9.02, 0.80, 0.10, [(0.0, 0.0), (0.012, 0.014), (0.024, 0.0)], 5)
            with f.turned((0, 0, 0.034)):
                lettering("DELTA BELLE", 0.80, 0.014, "letters", "Georgia Bold.ttf")
    with f.wall((-18.12, 0, BOILER + 0.52), (0, -1, 0), UP):
        f.box("white", (0, 0, 0), (7.6, 0.98, 0.05), 0.012, 1)
        f.surround("gold", (0, 0, 0.02), 7.42, 0.80, 0.10, [(0.0, 0.0), (0.012, 0.014), (0.024, 0.0)], 5)
        with f.turned((0, 0, 0.034)):
            lettering("DELTA BELLE", 0.76, 0.014, "letters", "Georgia Bold.ttf")


def chair(at, turn):
    """a ladder-backed rocking chair"""
    with f.turned(at, "Z", turn):
        for y in (-0.24, 0.24):
            f.tube("green", f.curve([V((-0.46, y, 0.10)), V((-0.2, y, 0.03)), V((0.12, y, 0.03)), V((0.40, y, 0.09))], 4), 0.018, 6)
            f.rod("green", (0.20, y, 0.04), (0.20, y, 0.64), 0.018, 8)
            f.rod("green", (-0.18, y, 0.04), (-0.34, y, 1.12), 0.018, 8)
            f.box("green", (-0.02, y, 0.65), (0.54, 0.07, 0.022), 0.008, 1)
        f.box("rope", (0.0, 0, 0.42), (0.44, 0.46, 0.03), 0.012, 1)
        for z in (0.62, 0.78, 0.94, 1.08):
            f.box("green", (-0.18 - 0.148 * (z - 0.04), 0, z), (0.018, 0.48, 0.08), 0.006, 1)


def furniture():
    for s in SIDES:
        for x in (-14.4, -10.5, -6.6, -2.7, 1.2, 4.9):
            chair((x + 0.5, s * 4.28, BOILER), s * 90 + 12)
    for y, turn in ((3.6, -20), (-3.6, 20)):
        chair((11.6, y, BOILER), turn)
    top = HURRICANE - 0.14
    for s in SIDES:
        for x in np.arange(-15.5, 8, 4.1):
            lantern((x, s * 4.7, top))
        lantern((12.2, s * 2.6, top))
        for x in (-15.0, -10.0, 4.0, 11.6):
            lantern((x, s * 5.2 if x < 5 else s * 3.6, BOILER - 0.16))


def lantern(hook):
    hook = V(hook)
    f.rod("brass", hook, hook - UP * 0.24, 0.010, 6)
    f.lathe("brass", hook - UP * 0.24, hook - UP * 0.32, [(0.02, 0), (0.06, 0.5), (0.095, 1)], 14)
    f.lathe("lamp", hook - UP * 0.32, hook - UP * 0.52, [(0.055, 0), (0.078, 0.35), (0.078, 0.65), (0.055, 1)], 14)
    f.lathe("brass", hook - UP * 0.52, hook - UP * 0.57, [(0.075, 0), (0.075, 0.5), (0.03, 1)], 14)


def hurricane_deck():
    x0, x1, half = STAIR_WELL
    well = [(x0, -half), (x1, -half), (x1, half), (x0, half)]
    plate("roofing", ROOF_PATH, HURRICANE, [well])
    plate("ceiling", ROOF_PATH, HURRICANE - 0.14, [well], up=False)
    normals = outward(ROOF_PATH)
    ring = lambda o, h: [V((*(p + m * o), HURRICANE + h)) for p, m in zip(ROOF_PATH, normals)]
    sheet("white", [ring(-0.10, 0.0), ring(-0.10, 0.06), ring(0.02, 0.06), ring(0.05, 0.03), ring(0.05, -0.03), ring(0.02, -0.05), ring(0.02, -0.12), ring(0.035, -0.14), ring(0, -0.14)], (0, 0, HURRICANE - 0.05), closed=True)
    for spot, way in along([V((*p, HURRICANE - 0.14)) for p in ROOF_PATH + ROOF_PATH[:1]], 0.30):
        f.lathe("white", spot + UP * 0.02, spot - UP * 0.20, [(0.05, 0), (0.05, 0.3), (0.018, 0.5), (0.036, 0.72), (0.002, 1)], 6)
    sheet("white", [[V((x, y, HURRICANE + h)) for x, y in well] for h in (0.0, -0.14)], (100, 0, 0), closed=True)
    railing([V((x0, half + 0.04, HURRICANE)), V((x1 + 0.05, half + 0.04, HURRICANE)), V((x1 + 0.05, -half - 0.04, HURRICANE)), V((x0, -half - 0.04, HURRICANE))], 0.9)
    steps((12.7, 0, BOILER), (9.3, 0, HURRICANE), 1.05)
    for x0, x1, half in ((-16.6, -9.6, 1.7),):
        boards((x0, -half), (x1, -half), HURRICANE, HURRICANE + 0.62)
        boards((x1, half), (x0, half), HURRICANE, HURRICANE + 0.62)
        boards((x0, half), (x0, -half), HURRICANE, HURRICANE + 0.62)
        boards((x1, -half), (x1, half), HURRICANE, HURRICANE + 0.62)
        corners(x0, x1, half, HURRICANE, HURRICANE + 0.62)
        for s in SIDES:
            for k, x in enumerate(np.arange(x0 + 0.5, x1 - 0.3, 0.75)):
                with f.wall((x, s * (half + 0.02), HURRICANE + 0.33), facing(s), UP):
                    f.box("white", (0, 0, 0.01), (0.60, 0.38, 0.03), 0.008, 1)
                    f.box("stained" if k % 2 else "stainedblue", (0, 0, 0.022), (0.50, 0.28, 0.012), 0.003, 1)
        with f.wall((0, 0, HURRICANE + 0.62), (0, 1, 0), UP):
            f.prism("roofing", [(-half - 0.18, 0.0), (half + 0.18, 0.0), (half + 0.18, 0.05), (0, 0.24), (-half - 0.18, 0.05)], x0 - 0.18, x1 + 0.1, 0.01, 1)
    bell()
    for s in SIDES:
        for x in (-7.2, -6.8, -6.4, -6.0):
            bucket(V((x, s * 4.6, HURRICANE)))
        f.box("white", (-6.6, s * 4.6, HURRICANE + 0.07), (1.9, 0.34, 0.10), 0.02, 1)
        yawl(V((-15.0, s * 3.9, HURRICANE)))
        foot = V((*SCAPE, HURRICANE)) if s > 0 else V((SCAPE[0], -SCAPE[1], HURRICANE))
        f.lathe("iron", foot, foot + UP * 0.12, [(0.34, 0), (0.34, 0.5), (0.20, 1)], 20)
        f.lathe("iron", foot, foot + UP * 4.2, [(0.15, 0), (0.15, 0.93), (0.17, 0.95), (0.25, 0.995), (0.24, 1), (0.13, 0.95), (0.01, 0.9)], 20)
        f.lathe("brass", foot + UP * 3.55, foot + UP * 3.65, [(0.152, 0), (0.18, 0.3), (0.18, 0.7), (0.152, 1)], 20)


def bucket(at):
    f.lathe("red", at + UP * 0.12, at + UP * 0.42, [(0.10, 0), (0.105, 0.03), (0.145, 0.97), (0.15, 1), (0.14, 1), (0.10, 0.08), (0.01, 0.08)], 16)
    f.tube("iron", [at + V((0, 0.145 * math.cos(a), 0.40 + 0.12 * math.sin(a))) for a in np.linspace(0, math.pi, 9)], 0.006, 5)


def yawl(at):
    """a clinker rowing boat lashed down on chocks"""
    long, wide, deep = 4.2, 0.72, 0.62
    half = lambda t: wide * (1 - abs(2 * t - 1) ** 2.6) ** 0.8 if 0 < t < 1 else 0.0
    sheer = lambda t: deep + 0.20 * (2 * t - 1) ** 2
    for inner in (0, 1):
        rows = []
        for q in np.linspace(0, 1, 9):
            row = []
            for t in np.linspace(0, 1, 23):
                a = q * math.pi / 2
                w = max(half(t) - 0.03 * inner, 0)
                row.append(at + V((long * (t - 0.5), w * math.sin(a) ** 0.8, 0.16 + 0.03 * inner + (sheer(t) - 0.03 * inner) * (1 - math.cos(a)) ** 0.9)))
            rows.append(row)
        for s in SIDES:
            sheet("green" if not inner else "crate", [[V((p.x, at.y + s * (p.y - at.y), p.z)) for p in row] for row in rows], at + UP * 0.7, flip=bool(inner))
    for s in SIDES:
        f.tube("white", [at + V((long * (t - 0.5), s * half(t), 0.17 + sheer(t))) for t in np.linspace(0, 1, 23)], 0.025, 6)
    for x in (-1.0, 0.0, 1.0):
        f.box("crate", at + V((x, 0, 0.56)), (0.24, 1.36 if not x else 1.20, 0.03), 0.006, 1)
    for x in (-1.1, 1.1):
        f.box("white", at + V((x, 0, 0.10)), (0.12, 1.0, 0.20), 0.02, 1)


def bell():
    x, base = 6.3, HURRICANE
    for y in (-0.52, 0.52):
        f.lathe("white", (x, y, base), (x, y, base + 1.35), [(0.10, 0), (0.10, 0.12), (0.06, 0.18), (0.055, 0.85), (0.09, 0.93), (0.02, 1)], 14)
    f.rod("iron", (x, -0.52, base + 1.18), (x, 0.52, base + 1.18), 0.035, 10)
    f.lathe("brass", (x, 0, base + 1.16), (x, 0, base + 0.44), [(0.05, 0), (0.16, 0.05), (0.21, 0.16), (0.235, 0.45), (0.28, 0.72), (0.37, 0.93), (0.385, 1.0), (0.35, 1.0), (0.24, 0.72), (0.01, 0.2)], 36)
    f.lathe("iron", (x, 0, base + 0.95), (x, 0, base + 0.40), [(0.02, 0), (0.02, 0.75), (0.055, 0.85), (0.055, 0.95), (0.02, 1)], 12)


def texas():
    top = TEXAS - 0.12
    a, b, half = HOUSE["aft"], HOUSE["fore"], HOUSE["half"]
    boards((a, -half), (b, -half), HURRICANE, top)
    boards((b, half), (a, half), HURRICANE, top)
    boards((b, -half), (b, half), HURRICANE, top)
    boards((a, half), (a, -half), HURRICANE, top)
    corners(a, b, half, HURRICANE, top)
    for s in SIDES:
        for k, x in enumerate(np.linspace(a + 0.95, b - 0.95, 11)):
            if k % 2:
                window((x, s * (half + 0.02), HURRICANE + 0.72), facing(s), 0.60, 1.15, "glass", False)
            else:
                door((x, s * (half + 0.02), HURRICANE), facing(s), 0.72, 1.84, "green", "stained" if k % 4 else "stainedblue")
    for end, right in ((b + 0.02, (0, 1, 0)), (a - 0.02, (0, -1, 0))):
        door((end, 0, HURRICANE), right, 0.78, 1.84, "walnut", "stained")
        for y in (-1.45, 1.45):
            window((end, y, HURRICANE + 0.72), right, 0.70, 1.15, "glass", False)
    capped_deck(TEXAS_PATH, TEXAS, 0.12, "roofing")
    for spot, _ in along([V((*p, TEXAS - 0.12)) for p in TEXAS_PATH + TEXAS_PATH[:1]], 0.26):
        f.lathe("white", spot + UP * 0.02, spot - UP * 0.17, [(0.042, 0), (0.042, 0.3), (0.015, 0.5), (0.030, 0.72), (0.002, 1)], 6)
    steps((-5.6, -3.32, HURRICANE), (-2.9, -3.32, TEXAS), 0.72)
    f.box("roofing", (-2.55, -3.2, TEXAS - 0.06), (0.75, 0.9, 0.12), 0.01, 1)
    for x in (-2.25, -2.85):
        f.box("white", (x, -3.58, (HURRICANE + TEXAS) / 2 - 0.06), (0.10, 0.10, TEXAS - HURRICANE - 0.12), 0.01, 1)
    calliope()
    whistles()


def whistle(at, r, tall):
    f.rod("brass", at, at + UP * 0.10, r * 0.4, 8)
    f.lathe("brass", at + UP * 0.10, at + UP * 0.16, [(r * 0.4, 0), (r, 0.5), (r, 1)], 12)
    f.rod("brass", at + UP * 0.15, at + UP * (0.26 + tall), r * 0.16, 6)
    f.lathe("brass", at + UP * 0.20, at + UP * (0.20 + tall), [(r * 0.9, 0), (r, 0.02), (r, 0.94), (r * 0.7, 0.985), (0.003, 1)], 12)


def calliope():
    """the steam organ behind the pilothouse"""
    at = V((-6.6, 0, TEXAS))
    for y in (-1.0, 1.0):
        f.box("iron", at + V((0, y, 0.30)), (0.9, 0.08, 0.60), 0.02, 1)
    for x in (-0.30, 0.0, 0.30):
        f.lathe("brass", at + V((x, -1.3, 0.62)), at + V((x, 1.3, 0.62)), [(0.05, 0), (0.07, 0.02), (0.07, 0.98), (0.05, 1)], 14)
        for k in range(11):
            t = k / 10
            whistle(at + V((x, -1.15 + 2.3 * t, 0.68)), 0.050 - 0.020 * t, lerp(0.86, 0.22, t) * (1 - 0.10 * (x + 0.3)))
    f.box("walnut", at + V((0.70, 0, 0.72)), (0.34, 1.5, 0.12), 0.02, 2)
    f.box("dial", at + V((0.74, 0, 0.785)), (0.20, 1.36, 0.02), 0.004, 1)
    for k in range(30):
        if k % 7 not in (2, 6):
            f.box("ink", at + V((0.70, -0.64 + 1.30 * k / 30, 0.80)), (0.12, 0.022, 0.02), 0.003, 1)
    for y in (-0.66, 0.66):
        f.box("walnut", at + V((0.72, y, 0.33)), (0.08, 0.08, 0.66), 0.01, 1)
    f.rod("brass", at + V((-0.30, -1.2, 0.0)), at + V((-0.30, -1.2, 0.60)), 0.05, 10)


def whistles():
    base = V((-0.35, 0.95, TEXAS))
    f.lathe("brass", base, base + UP * 0.95, [(0.09, 0), (0.09, 0.03), (0.055, 0.06), (0.055, 0.92), (0.09, 1)], 14)
    f.rod("brass", base + V((-0.42, 0, 0.92)), base + V((0.42, 0, 0.92)), 0.055, 12)
    for x, r, tall in ((-0.34, 0.075, 0.55), (0.0, 0.10, 0.82), (0.34, 0.085, 0.66)):
        whistle(base + V((x, 0, 0.94)), r, tall)


def pilothouse():
    a, b, half, sill, head = (WHEELHOUSE[k] for k in ("aft", "fore", "half", "sill", "head"))
    floor = tidy(rounded(mirrored([(b, half, 0.02), (a, half, 0.02)]), 1))
    flat("deckboards", floor, PILOT)
    for args in (((a, -half), (b, -half)), ((b, half), (a, half)), ((b, -half), (b, half))):
        boards(*args, TEXAS, sill - 0.05)
    boards((a, half), (a, 0.42), TEXAS, sill - 0.05)
    boards((a, -0.42), (a, -half), TEXAS, sill - 0.05)
    corners(a, b, half, TEXAS, sill - 0.05)
    for s in SIDES:
        f.box("walnut", ((a + b) / 2, s * (half - 0.09), (PILOT + sill) / 2), (b - a - 0.2, 0.05, sill - PILOT - 0.06), 0.01, 1)
        for k in range(6):
            with f.wall((lerp(a + 0.35, b - 0.35, k / 5), s * (half - 0.12), (PILOT + sill) / 2), (s, 0, 0), UP):
                f.surround("walnut", (0, 0, 0), 0.44, 0.60, 0.02, [(0, 0), (0.012, 0.016), (0.024, 0)], 2)
    f.box("walnut", (b - 0.09, 0, (PILOT + sill) / 2), (0.05, 2 * half - 0.2, sill - PILOT - 0.06), 0.01, 1)
    f.box("walnut", (a + 0.09, 1.12, (PILOT + sill) / 2), (0.05, 1.38, sill - PILOT - 0.06), 0.01, 1)
    f.box("walnut", (a + 0.09, -1.12, (PILOT + sill) / 2), (0.05, 1.38, sill - PILOT - 0.06), 0.01, 1)
    f.box("white", ((a + b) / 2, half, sill - 0.02), (b - a + 0.24, 0.22, 0.07), 0.015, 1)
    f.box("white", ((a + b) / 2, -half, sill - 0.02), (b - a + 0.24, 0.22, 0.07), 0.015, 1)
    f.box("white", (b, 0, sill - 0.02), (0.22, 2 * half + 0.24, 0.07), 0.015, 1)
    for s in SIDES:
        f.box("white", (a, s * 1.16, sill - 0.02), (0.22, 1.48, 0.07), 0.015, 1)
    tall = head - sill
    uprights = [(x, s * half) for s in SIDES for x in np.linspace(a, b, 5)] + [(b, y) for y in np.linspace(-half, half, 5)[1:-1]] + [(a, s * 0.47) for s in SIDES]
    for x, y in uprights:
        corner = abs(y) == half and x in (a, b)
        w = 0.12 if corner else 0.055
        f.box("white", (x, y, (sill + head) / 2), (w, w, tall + 0.1), 0.010, 1)
    for s in SIDES:
        f.box("white", (a, s * 0.47, (PILOT + sill) / 2), (0.10, 0.10, sill - PILOT + 0.1), 0.01, 1)
    panes = [((lerp(a, b, k / 4), s * half), (lerp(a, b, (k + 1) / 4), s * half)) for s in SIDES for k in range(4)] + [((b, lerp(-half, half, k / 4)), (b, lerp(-half, half, (k + 1) / 4))) for k in range(4) if k not in (1, 2)] + [((a, s * 0.47), (a, s * half)) for s in SIDES]
    for p, q in panes:
        for flip in (0, 1):
            ends = [V((*p, sill)), V((*q, sill)), V((*q, head)), V((*p, head))]
            panel("pane", ends, ((ends[1] - ends[0]).cross(UP)) * (1 if flip else -1))
        mid = (V((*p, 0)) + V((*q, 0))) / 2
        way = (V((*q, 0)) - V((*p, 0))).normalized()
        for z in (sill + tall * 0.5,):
            f.box("white", mid + UP * z, (abs(way.x) * (V(q) - V(p)).length + 0.03, abs(way.y) * (V(q) - V(p)).length + 0.03, 0.035), 0.006, 1)
    f.box("white", ((a + b) / 2, 0, head + 0.10), (b - a + 0.16, 2 * half + 0.16, 0.22), 0.02, 1)
    eave = tidy(closed_deck(a - 0.45, b + 0.45, half + 0.45, 0.5, 0.5))
    capped_deck(eave, head + 0.32, 0.12, "roofing")
    for spot, _ in along([V((*p, head + 0.20)) for p in eave + eave[:1]], 0.22):
        f.lathe("white", spot + UP * 0.02, spot - UP * 0.22, [(0.038, 0), (0.038, 0.3), (0.014, 0.5), (0.028, 0.72), (0.002, 1)], 6)
    dome((a + b) / 2, head + 0.32)
    helm()
    fittings(a, b, half, sill, head)


def dome(x, z):
    n = 32
    ring = lambda r, h: [V((x + 1.05 * r * math.cos(math.tau * k / n), r * math.sin(math.tau * k / n), z + h)) for k in range(n)]
    sheet("white", [ring(1.42, 0), ring(1.42, 0.16), ring(1.50, 0.18), ring(1.50, 0.24), ring(1.40, 0.26)], (x, 0, z + 0.1), closed=True)
    sheet("red", [ring(1.40 * math.cos(a) ** 0.85 if a < 1.5 else 0.05, 0.26 + 0.78 * math.sin(a)) for a in np.linspace(0, 1.53, 13)], (x, 0, z), closed=True)
    for k in range(16):
        a = math.tau * k / 16
        f.tube("gold", [V((x + 1.05 * 1.41 * math.cos(q) ** 0.85 * math.cos(a), 1.41 * math.cos(q) ** 0.85 * math.sin(a), z + 0.265 + 0.785 * math.sin(q))) for q in np.linspace(0, 1.5, 9)], 0.014, 5)
    f.lathe("gold", (x, 0, z + 1.0), (x, 0, z + 1.85), [(0.16, 0), (0.16, 0.05), (0.05, 0.12), (0.05, 0.22), (0.15, 0.32), (0.17, 0.42), (0.13, 0.53), (0.04, 0.60), (0.03, 0.75), (0.055, 0.80), (0.003, 1)], 20)


def helm():
    """the great steering wheel, half sunk through the pilothouse floor"""
    at = lambda a, r, d=0.0: HELM + V((d, r * math.cos(a), r * math.sin(a)))
    ring = lambda r, d, n=60: [at(math.tau * k / n, r, d) for k in range(n)]
    for low, high in ((0.96, 1.08), (0.40, 0.47)):
        rows = [ring(low, -0.035), ring(low - 0.012, 0), ring(low, 0.035), ring(high, 0.035), ring(high + 0.012, 0), ring(high, -0.035), ring(low, -0.035)]
        flat_ = [p for row in rows for p in row]
        n = 60
        f.add("helmwood", flat_, [[i * n + (k + 1) % n, i * n + k, (i + 1) * n + k, (i + 1) * n + (k + 1) % n] for i in range(6) for k in range(n)])
    for r in (1.02,):
        for d in (-0.037, 0.037):
            f.tube("helmbrass", ring(r, d), 0.008, 5, closed=True)
    for k in range(10):
        a = math.tau * k / 10
        f.lathe("helmwood", at(a, 0.14), at(a, 1.46), [(0.030, 0), (0.030, 0.10), (0.042, 0.17), (0.026, 0.24), (0.038, 0.40), (0.024, 0.55), (0.030, 0.62), (0.030, 0.72), (0.020, 0.74), (0.028, 0.80), (0.030, 0.90), (0.022, 0.97), (0.008, 1)], 12)
    f.lathe("helmwood", HELM - V((0.10, 0, 0)), HELM + V((0.42, 0, 0)), [(0.12, 0), (0.17, 0.08), (0.17, 0.22), (0.13, 0.26), (0.13, 0.96), (0.15, 1)], 24)
    f.lathe("helmbrass", HELM - V((0.135, 0, 0)), HELM - V((0.095, 0, 0)), [(0.03, 0), (0.085, 0.4), (0.10, 1)], 24)
    f.box("void", HELM + V((0, 0, PILOT - HELM.z + 0.004)), (0.20, 2.78, 0.012), 0.002, 1)
    for x in (-0.13, 0.13):
        f.box("walnut", HELM + V((x, 0, PILOT - HELM.z + 0.012)), (0.05, 2.90, 0.03), 0.008, 1)
    f.box("walnut", (HELM.x + 0.55, 0, PILOT + 0.28), (0.16, 0.30, 0.56), 0.03, 2)


def fittings(a, b, half, sill, head):
    """bench, stove, speaking tubes, bell pulls, gauge and clock"""
    top = head - 0.02
    f.box("ceiling", ((a + b) / 2, 0, head - 0.02), (b - a - 0.1, 2 * half - 0.1, 0.03), 0.002, 1)
    for x in np.linspace(a + 0.4, b - 0.4, 6):
        f.box("white", (x, 0, head - 0.07), (0.07, 2 * half - 0.14, 0.09), 0.012, 1)
    f.box("walnut", (a + 0.50, -1.18, PILOT + 0.24), (0.58, 1.16, 0.42), 0.015, 1)
    f.box("leather", (a + 0.50, -1.18, PILOT + 0.51), (0.60, 1.18, 0.13), 0.045, 4)
    for x in (a + 0.36, a + 0.64):
        for y in (-1.52, -1.18, -0.84):
            f.lathe("leather", (x, y, PILOT + 0.570), (x, y, PILOT + 0.584), [(0.022, 0), (0.016, 0.7), (0.004, 1)], 10)
    stove = V((a + 0.55, 1.32, PILOT))
    f.lathe("iron", stove + UP * 0.10, stove + UP * 0.86, [(0.16, 0), (0.22, 0.05), (0.24, 0.12), (0.17, 0.25), (0.20, 0.45), (0.21, 0.75), (0.17, 0.88), (0.19, 0.91), (0.19, 0.95), (0.10, 1)], 26)
    for k in range(3):
        q = math.tau * k / 3
        f.rod("iron", stove + V((0.15 * math.cos(q), 0.15 * math.sin(q), 0.14)), stove + V((0.23 * math.cos(q), 0.23 * math.sin(q), 0.0)), 0.018, 8)
    f.rod("iron", stove + UP * 0.84, V((stove.x, stove.y, head + 1.0)), 0.065, 16)
    f.lathe("iron", V((stove.x, stove.y, head + 1.0)), V((stove.x, stove.y, head + 1.16)), [(0.065, 0), (0.12, 0.2), (0.13, 0.5), (0.01, 1)], 16)
    for s in SIDES:
        x, y = b - 0.42, s * 1.52
        tube = f.curve([V((x, y, PILOT)), V((x, y, PILOT + 1.0)), V((x - 0.05, y - s * 0.02, PILOT + 1.32)), V((x - 0.16, y - s * 0.05, PILOT + 1.42))], 7)
        f.tube("brass", tube, 0.026, 12)
        way = (tube[-1] - tube[-2]).normalized()
        f.lathe("brass", tube[-1] - way * 0.02, tube[-1] + way * 0.13, [(0.027, 0), (0.030, 0.3), (0.055, 0.75), (0.082, 1), (0.074, 1), (0.03, 0.5), (0.01, 0.45)], 22)
        for k in range(3):
            y = s * (0.62 + 0.20 * k)
            f.rod("brass", (b - 0.95, y, top), (b - 0.95, y, PILOT + 1.62), 0.0055, 6)
            f.lathe("brass" if k else "red", (b - 0.95, y, PILOT + 1.64), (b - 0.95, y, PILOT + 1.52), [(0.008, 0), (0.026, 0.3), (0.030, 0.6), (0.018, 0.92), (0.003, 1)], 14)
    f.tube("rope", f.curve([V((b - 1.6, 0.0, top)), V((b - 1.62, 0.02, PILOT + 1.95)), V((b - 1.6, 0.0, PILOT + 1.80))], 6), 0.011, 6)
    f.lathe("walnut", (b - 1.6, 0, PILOT + 1.82), (b - 1.6, 0, PILOT + 1.68), [(0.012, 0), (0.028, 0.3), (0.024, 0.8), (0.006, 1)], 12)
    for y, words in ((-1.05, "STEAM"), (1.05, "CLOCK")):
        with f.wall((b - 0.115, y, PILOT + 0.62), (0, -1, 0), UP):
            f.lathe("brass", (0, 0, 0), (0, 0, 0.06), [(0.16, 0), (0.17, 0.3), (0.17, 0.8), (0.15, 1), (0.142, 0.9)], 36)
            f.lathe("dial", (0, 0, 0), (0, 0, 0.056), [(0.143, 0), (0.143, 1)], 36)
            for k in range(12):
                q = math.tau * k / 12
                if words == "STEAM" and 7 <= k <= 10:
                    continue
                with f.turned((0.115 * math.cos(q), 0.115 * math.sin(q), 0.057), "Z", math.degrees(q)):
                    f.box("ink", (0, 0, 0), (0.030, 0.008, 0.002), 0.0004, 1)
            for turn, long in ((62, 0.10),) if words == "STEAM" else ((140, 0.065), (35, 0.10)):
                with f.turned((0, 0, 0.0595), "Z", turn):
                    f.box("ink", (long / 2 - 0.015, 0, 0), (long, 0.009, 0.002), 0.0004, 1)
            if words == "STEAM":
                with f.turned((0, -0.055, 0.0575)):
                    lettering("STEAM", 0.034, 0.0005, "ink", "Georgia Bold.ttf", painted=True)
    lantern((b - 2.4, 0.9, top))


def stacks():
    x, y0 = STACK
    top = 17.0
    for s in SIDES:
        y = s * y0
        f.lathe("iron", (x, y, HURRICANE), (x, y, HURRICANE + 0.35), [(0.86, 0), (0.86, 0.12), (0.62, 0.3), (0.60, 1)], 28)
        f.lathe("stackblack", (x, y, HURRICANE + 0.02), (x, y, top), [(0.52, 0), (0.52, 1)], 32)
        for z in np.arange(HURRICANE + 1.4, top - 1.4, 1.35):
            f.lathe("stackblack", (x, y, z - 0.06), (x, y, z + 0.06), [(0.52, 0), (0.545, 0.1), (0.545, 0.9), (0.52, 1)], 32)
        for z in (top - 1.75, top - 1.30):
            f.lathe("stackgold", (x, y, z - 0.05), (x, y, z + 0.05), [(0.53, 0), (0.575, 0.3), (0.575, 0.7), (0.53, 1)], 32)
        f.lathe("stackred", (x, y, top - 1.70), (x, y, top - 1.35), [(0.527, 0), (0.532, 0.02), (0.532, 0.98), (0.527, 1)], 32)
        f.lathe("stackblack", (x, y, top - 0.55), (x, y, top + 0.12), [(0.53, 0), (0.60, 0.3), (0.78, 0.7), (0.92, 0.95), (0.93, 1), (0.86, 0.98), (0.55, 0.5), (0.45, 0.1), (0.01, 0.05)], 32)
        for k in range(18):
            a = math.tau * k / 18
            out, over = V((math.cos(a), math.sin(a), 0)), V((-math.sin(a), math.cos(a), 0))
            centre = V((x, y, top - 0.10))
            leaf = [(0.0, 0.66, 0.0), (0.15, 0.78, 0.22), (0.165, 0.92, 0.46), (0.10, 1.06, 0.68), (0.0, 1.20, 0.86)]
            pts = [centre + out * r + UP * z + over * w for w, r, z in leaf] + [centre + out * r + UP * z - over * w for w, r, z in leaf[1:-1][::-1]]
            for flip in (1, -1):
                panel("stackgold" if k % 2 else "stackred", [p + (out - UP * 0.6) * 0.008 * flip for p in pts], (out - UP * 0.6) * flip)
        for q in ((x - 5.2, s * 5.4), (x + 3.4, s * 4.4)):
            f.rod("guy", (x, y, top - 2.1), (*q, HURRICANE + 0.05), 0.012, 6)
    for z in (13.2, 15.0):
        f.rod("stackblack", (x, -y0, z), (x, y0, z), 0.045, 10)
    for s in SIDES:
        f.rod("stackblack", (x, s * (y0 - 0.5), 13.2), (x, 0, 15.0), 0.022, 8)
        f.rod("stackblack", (x, s * (y0 - 0.5), 15.0), (x, 0, 13.2), 0.022, 8)
    centre = V((x, 0, 14.1))
    f.torus("stackgold", centre, (1, 0, 0), 0.72, 0.035, 48, 8)
    points = [centre + V((0, (0.66 if k % 2 == 0 else 0.27) * math.sin(math.pi * k / 5), (0.66 if k % 2 == 0 else 0.27) * math.cos(math.pi * k / 5))) for k in range(10)]
    for d in (-1, 1):
        for k in range(10):
            panel("stackgold", [centre + V((0.07 * d, 0, 0)), points[k], points[(k + 1) % 10]], (d, 0, 0))


def bow_gear():
    """the swinging landing stages with their boom, the capstan, bitts and jackstaff"""
    mast = V((18.4, 0, MAIN))
    f.lathe("white", mast, mast + UP * 9.4, [(0.22, 0), (0.22, 0.05), (0.17, 0.07), (0.15, 0.95), (0.19, 0.955), (0.19, 0.975), (0.02, 1)], 18)
    f.lathe("iron", mast, mast + UP * 0.5, [(0.42, 0), (0.42, 0.1), (0.26, 0.3), (0.24, 1)], 20)
    for s in SIDES:
        a, b = V((14.7, s * 3.55, 3.05)), V((24.9, s * 4.65, 3.05))
        way = (b - a).normalized()
        over = way.cross(UP)
        with f.wall((a + b) / 2, way, UP.cross(way)):
            long = (b - a).length
            for y in (-0.62, 0.62):
                f.box("white", (0, y, -0.08), (long, 0.09, 0.26), 0.02, 1)
            for k in range(int(long / 0.17)):
                f.box("deckboards", (-long / 2 + 0.10 + 0.17 * k, 0, 0.02), (0.155, 1.16, 0.035), 0.006, 1)
            for k in range(8):
                f.box("white", (-long / 2 + 0.6 + (long - 1.2) * k / 7, 0, -0.14), (0.10, 1.22, 0.10), 0.01, 1)
        head = V((20.6, s * 4.0, 7.6))
        f.rod("white", mast + UP * 1.4, head, 0.085, 12, r1=0.060)
        f.rod("iron", mast + UP * 8.9, head, 0.014, 6)
        for t in (0.12, 0.88):
            for y in (-0.62, 0.62):
                f.rod("rope", head, a.lerp(b, t) + over * y, 0.016, 6)
        bitt = V((17.2, s * 3.9, MAIN))
        for x in (-0.22, 0.22):
            f.lathe("iron", bitt + V((x, 0, 0)), bitt + V((x, 0, 0.62)), [(0.13, 0), (0.10, 0.1), (0.10, 0.8), (0.14, 0.88), (0.14, 0.96), (0.09, 1)], 16)
        f.tube("rope", [bitt + V((0.30 * math.cos(q) * (1.15), 0.17 * math.sin(q), 0.16 + 0.022 * q / math.tau * 1.6)) for q in np.linspace(0, math.tau * 6, 90)], 0.020, 6)
        coil = V((16.0, s * 4.4, MAIN + 0.03))
        f.tube("rope", [coil + V(((0.42 - 0.030 * q / math.tau) * math.cos(q), (0.42 - 0.030 * q / math.tau) * math.sin(q), 0)) for q in np.linspace(0, math.tau * 9, 160)], 0.021, 6)
    cap = V((20.1, 0, MAIN))
    f.lathe("iron", cap, cap + UP * 0.95, [(0.46, 0), (0.46, 0.06), (0.27, 0.14), (0.21, 0.5), (0.30, 0.72), (0.34, 0.76), (0.34, 0.95), (0.26, 1)], 24)
    for k in range(8):
        q = math.tau * k / 8 + 0.2
        f.box("void", cap + V((0.335 * math.cos(q), 0.335 * math.sin(q), 0.81)), (0.05, 0.05, 0.07), 0.006, 1)
    staff = V((21.85, 0, MAIN))
    f.lathe("white", staff, staff + UP * 9.6, [(0.10, 0), (0.09, 0.1), (0.045, 0.98), (0.04, 1)], 12)
    f.lathe("gold", staff + UP * 9.55, staff + UP * 9.95, [(0.03, 0), (0.12, 0.35), (0.14, 0.55), (0.10, 0.8), (0.003, 1)], 18)
    for s in SIDES:
        spot = V((11.6, s * 5.05, HURRICANE + 0.05))
        f.lathe("iron", spot, spot + UP * 0.12, [(0.10, 0), (0.10, 1)], 12)
        f.lathe("navRed" if s > 0 else "navGreen", spot + UP * 0.12, spot + UP * 0.34, [(0.075, 0), (0.09, 0.4), (0.075, 1)], 14)
        f.lathe("iron", spot + UP * 0.34, spot + UP * 0.44, [(0.10, 0), (0.08, 0.5), (0.01, 1)], 12)


def hog_chains():
    """the iron rods over tall braces that stop her long shallow hull from sagging at its ends"""
    for s in SIDES:
        y = s * 2.9
        line = [V((-17.6, y, MAIN + 0.3)), V((-12.6, y, 11.4)), V((-1.5, y, 11.8)), V((7.0, y, 10.6)), V((15.4, y, MAIN + 0.1))]
        for a, b in zip(line, line[1:]):
            f.rod("iron", a, b, 0.022, 6)
        for p in line[1:-1]:
            f.rod("white", V((p.x, y, HURRICANE)), p + UP * 0.06, 0.075, 10)
            f.lathe("iron", p - UP * 0.02, p + UP * 0.14, [(0.10, 0), (0.10, 0.6), (0.04, 1)], 10)


VIEWS = {
    "whole": ((38, 30, 12), (0, 0, 5.0), 38), "quarter": ((-42, 27, 12), (-3, 0, 4.6), 38), "side": ((0, 62, 8), (0, 0, 6.2), 40), "wheel": ((-33, 9.5, 5.5), (-20.5, 0, 3.0), 36), "bow": ((30, -11, 6.5), (12, 0, 5.4), 34),
    "pilot": ((1.75, 0.0, PILOT + 1.75), (4.7, 0, PILOT + 1.25), 20), "pilotback": ((4.5, -1.4, PILOT + 1.7), (1.4, 0.5, PILOT + 0.8), 20), "boilers": ((14.2, 0.2, 2.7), (9.5, 0.0, 2.3), 24), "promenade": ((11.8, 4.75, BOILER + 1.65), (0, 4.6, BOILER + 1.2), 24),
    "roof": ((-14, -9, 14), (0, 0, 9.0), 30), "cotton": ((5.5, 10, 3.6), (-2.5, 3.5, 2.2), 30), "crown": ((15.5, 6, 18.5), (8.7, 0, 15.6), 45),
}
PARTS = (hull, timbers, paddlewheel, pitmans, main_deck, boiler_deck, hurricane_deck, texas, pilothouse, stacks, hog_chains, bow_gear)


def picture_it(chosen):
    assemble("steamboat", PARTS, COLOURS, {})
    use_gpu(24)
    bpy.data.materials["pane"].node_tree.nodes["Principled BSDF"].inputs["Alpha"].default_value = 0.12
    scene = bpy.context.scene
    scene.view_settings.view_transform = "AgX"
    scene.world = bpy.data.worlds.new("sky")
    scene.world.use_nodes = True
    scene.world.node_tree.nodes["Background"].inputs[0].default_value = (0.55, 0.70, 0.88, 1)
    scene.world.node_tree.nodes["Background"].inputs[1].default_value = 0.8
    sun = bpy.data.objects.new("sun", bpy.data.lights.new("sun", "SUN"))
    sun.data.energy, sun.data.angle, sun.rotation_euler = 4.0, 0.01, (-0.75, 0.45, 0.25)
    scene.collection.objects.link(sun)
    for name in chosen:
        eye, to, lens = VIEWS[name]
        look(f"st-{name}", eye, to, lens, (1300, 900), 0.0)


if __name__ == "__main__":
    mode = sys.argv[sys.argv.index("--") + 1]
    if mode == "look":
        picture_it(sys.argv[sys.argv.index("--") + 2:] or list(VIEWS))
    else:
        room.walls = {}
        bake("steamboat", PARTS, mode, {}, [], COLOURS, {}, clear=("pane",))
