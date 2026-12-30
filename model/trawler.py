"""Builds the North Sea stern trawler and writes /tmp/lv1/trawler-raw.glb and /tmp/lv1/trawler_light.npy.
Run: blender -b --factory-startup --python trawler.py -- look|draft|final [views]"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from room_bake import assemble, bake, look
from trawler_kit import *
from trawler_lines import BAG, BREAK, BULWARK, CASING, DRUM, GANTRY, HEAD, HOUSE, KEEL, MAIN, ROOF, SHELTER, SILL, STEM, STERN, WINCH, bottom, breadth, clamp, ease, lerp, sheer, stem_at
from trawler_room import wheelhouse_room

WHITE, OCHRE, STEEL = (0.76, 0.76, 0.73), (0.62, 0.30, 0.035), (0.42, 0.42, 0.42)
COLOURS = {
    "hull": ((0.012, 0.050, 0.17), 0.4), "white": (WHITE, 0.4), "inner": (WHITE, 0.5), "timber": ((0.23, 0.17, 0.115), 0.85), "green": ((0.035, 0.13, 0.085), 0.7), "ochre": (OCHRE, 0.45), "railing": (WHITE, 0.4), "steel": (STEEL, 0.4, 1.0), "iron": ((0.040, 0.041, 0.043), 0.6), "wire": ((0.16, 0.16, 0.16), 0.5), "black": ((0.015, 0.015, 0.016), 0.6), "void": ((0.004, 0.004, 0.004), 0.95),
    "netting": ((0.020, 0.16, 0.10), 0.9), "twine": ((0.030, 0.24, 0.15), 0.9), "twineblue": ((0.020, 0.10, 0.28), 0.9), "twineorange": ((0.62, 0.17, 0.020), 0.9), "float": ((0.68, 0.30, 0.012), 0.45), "bobbin": ((0.016, 0.016, 0.017), 0.7), "chain": ((0.12, 0.11, 0.10), 0.6), "otter": ((0.36, 0.035, 0.018), 0.55), "rope": ((0.45, 0.38, 0.25), 0.95), "ropeblue": ((0.025, 0.12, 0.34), 0.9),
    "bagfish": ((0.42, 0.45, 0.46), 0.25), "bagcore": ((0.16, 0.17, 0.175), 0.5), "bagnet": ((0.030, 0.24, 0.15), 0.9), "bagrope": ((0.62, 0.17, 0.020), 0.9), "bagwire": ((0.16, 0.16, 0.16), 0.5), "bagiron": (STEEL, 0.4, 1.0),
    "boxblue": ((0.015, 0.085, 0.36), 0.5), "boxorange": ((0.66, 0.15, 0.015), 0.5), "boxwhite": ((0.62, 0.63, 0.61), 0.5), "orange": ((0.75, 0.14, 0.012), 0.5), "red": ((0.50, 0.020, 0.012), 0.45), "letters": ((0.80, 0.80, 0.77), 0.4), "lettersdark": ((0.012, 0.030, 0.10), 0.4), "canvas": ((0.60, 0.61, 0.58), 0.9),
    "glass": ((0.022, 0.026, 0.030), 0.05), "pane": ((0.6, 0.65, 0.65), 0.02), "lamp": ((1.0, 0.92, 0.78), 0.4), "flood": ((1.0, 0.92, 0.78), 0.4), "navRed": ((0.5, 0.02, 0.01), 0.3), "navGreen": ((0.02, 0.4, 0.1), 0.3), "scanone": (WHITE, 0.35), "scantwo": (WHITE, 0.35), "propeller": ((0.42, 0.27, 0.11), 0.35, 1.0), "rudder": ((0.24, 0.028, 0.016), 0.6),
    "lining": ((0.66, 0.63, 0.55), 0.6), "wood": ((0.24, 0.115, 0.045), 0.4), "floor": ((0.085, 0.085, 0.088), 0.8), "console": ((0.055, 0.058, 0.062), 0.55), "vinyl": ((0.020, 0.021, 0.023), 0.5), "display": ((0.02, 0.05, 0.06), 0.2), "knob": ((0.02, 0.02, 0.02), 0.4), "helmwood": ((0.22, 0.09, 0.032), 0.3), "helmbrass": ((0.62, 0.42, 0.14), 0.22, 1.0), "paper": ((0.72, 0.72, 0.66), 0.8), "mug": ((0.55, 0.05, 0.03), 0.3),
}
PORTS = [(-11.3, -10.5), (-9.3, -8.5), (-7.3, -6.5), (-5.3, -4.5)]
PORT_LOW, PORT_HIGH, GATE = MAIN + 0.05, MAIN + 0.42, 1.55
THICK = 0.09
FUNNEL = (0.2, -1.55)


def freeing(p):
    return PORT_LOW < p.z < PORT_HIGH and any(a < p.x < b for a, b in PORTS)


def hull():
    marks = [v for pair in PORTS for v in pair]
    xs = sorted({round(float(v), 4) for v in (*np.linspace(STERN, BREAK, 24), *np.linspace(BREAK, 9, 26), *marks)})
    low_part = [0, 0.03, 0.08, 0.15, 0.24, 0.34, 0.46, 0.60, 0.76, 0.90, 1.0]
    for s in SIDES:
        out = lambda p, s=s: V((max(p.x - 9, 0) * 0.3, s, -0.2))
        rows = []
        for t in low_part:
            rows.append([V((x, s * breadth(x, z), z)) for x in xs for z in [lerp(bottom(x), MAIN + 0.05, t)]])
        rows += [[V((x, s * breadth(x, PORT_HIGH), PORT_HIGH)) for x in xs]]
        rows += [[V((x, s * breadth(x, z), z)) for x in xs for z in [lerp(PORT_HIGH, sheer(x), t)]] for t in (0.33, 0.66, 1.0)]
        grid("hull", rows, out, lambda p: not freeing(p))
        bow = []
        for t in np.linspace(0, 1, 20):
            row = []
            for q in np.linspace(0, 1, 34) ** 0.75:
                x = lerp(9, STEM, q)
                for _ in range(12):
                    z = lerp(KEEL, sheer(x), t)
                    x = lerp(9, stem_at(z), q)
                row.append(V((x, s * breadth(x, z), z)))
            bow.append(row)
        grid("hull", bow, out)
    keel = sorted({*np.linspace(STERN, 10.2, 30), *np.linspace(10.2, 12.15, 12)})
    grid("hull", [[V((x, t * breadth(x, bottom(x) + 1e-4), bottom(x))) for x in keel] for t in (-1, 0, 1)], lambda p: (0, 0, -1))
    transom()
    inside_the_bulwarks()
    f.tube("hull", [V((stem_at(z) - 0.02, 0, z)) for z in np.linspace(-2.6, sheer(STEM - 0.05), 26)], 0.075, 10)
    for z, r in ((MAIN - 0.10, 0.075),):
        for s in SIDES:
            f.tube("black", [V((x, s * (breadth(x, z) + 0.02), z)) for x in np.linspace(STERN + 0.05, 11.4, 48)], r, 8)
    with f.wall((0, 0, 0), (1, 0, 0), UP):
        f.prism("hull", [(-9.6, -2.98), (-3, -2.98), (-3, -2.6), (-7.5, -2.2), (-9.3, -1.05), (-9.6, -1.05)], -0.16, 0.16, 0.05, 2)
        f.prism("hull", [(-11.6, -3.12), (-9.4, -3.12), (-9.4, -2.92), (-11.6, -2.98)], -0.12, 0.12, 0.03, 2)
    for s in SIDES:
        f.tube("hull", [V((x, s * (breadth(x, -2.2) + 0.03), -2.2 - 0.05)) for x in np.linspace(-5, 4, 16)], 0.05, 6)


def transom():
    top = BULWARK
    zs = [lerp(bottom(STERN), MAIN - 0.02, t) for t in (0, 0.004, 0.012, 0.03, 0.08, 0.15, 0.24, 0.34, 0.46, 0.60, 0.76, 0.90, 1.0)]
    grid("hull", [[V((STERN, t * breadth(STERN, z), z)) for t in np.linspace(-1, 1, 9)] for z in zs], lambda p: (-1, 0, 0))
    for s in SIDES:
        rows = [[V((STERN, s * lerp(GATE, breadth(STERN, z), t), z)) for t in np.linspace(0, 1, 5)] for z in np.linspace(MAIN - 0.02, top, 5)]
        grid("hull", rows, lambda p: (-1, 0, 0))
        grid("inner", [[p + V((THICK, 0, 0)) for p in row] for row in rows], lambda p: (1, 0, 0))
        f.box("hull", (STERN + THICK / 2, s * GATE, (MAIN + top) / 2), (THICK + 0.04, 0.05, top - MAIN), 0.01, 1)
        f.box("ochre", (STERN + 0.12, s * (GATE + 0.10), MAIN + 0.52), (0.20, 0.14, 1.04), 0.02, 1)
        f.box("timber", (STERN + THICK / 2, s * (GATE + breadth(STERN, top)) / 2, top + 0.02), (0.26, breadth(STERN, top) - GATE + 0.05, 0.07), 0.015, 1)
    f.lathe("steel", (STERN - 0.02, -GATE, MAIN + 0.12), (STERN - 0.02, GATE, MAIN + 0.12), [(0.17, 0), (0.19, 0.02), (0.19, 0.98), (0.17, 1)], 24)
    lettered("letters", "SILVER DARLING", 0.44, lambda a, u: V((STERN - 0.012, -a, 0.42 + u)))


def inside_the_bulwarks():
    marks = [v for pair in PORTS for v in pair]
    xs = sorted({round(float(v), 4) for v in (*np.linspace(STERN, BREAK, 24), *marks)})
    for s in SIDES:
        rows = [[V((x, s * (breadth(x, z) - THICK), z)) for x in xs for z in [z_ if t < 0 else lerp(PORT_HIGH, sheer(x), t)]] for z_, t in ((MAIN, -1), (PORT_LOW, -1), (PORT_HIGH, -1), (0, 0.5), (0, 1.0))]
        grid("inner", rows, lambda p, s=s: V((0, -s, 0)), lambda p: not freeing(p))
        for a, b in PORTS:
            for z, up in ((PORT_LOW, 1), (PORT_HIGH, -1)):
                grid("hull", [[V((x, s * (breadth(x, z) - d), z)) for x in (a, b)] for d in (0, THICK)], lambda p, up=up: (0, 0, up))
            for x, way in ((a, 1), (b, -1)):
                grid("hull", [[V((x, s * (breadth(x, z) - d), z)) for z in (PORT_LOW, PORT_HIGH)] for d in (0, THICK)], lambda p, way=way: (way, 0, 0))
            for x in np.linspace(a, b, 4)[1:-1]:
                f.rod("steel", (x, s * (breadth(x, 1.3) - THICK / 2), PORT_LOW), (x, s * (breadth(x, 1.3) - THICK / 2), PORT_HIGH), 0.016, 8)
        line = [V((x, s * (breadth(x, sheer(x)) - THICK / 2), sheer(x) + 0.02)) for x in np.linspace(STERN + 0.02, BREAK - 0.1, 34)]
        strip("timber", line, 0.24, 0.05, UP, 0.012)
        for x in np.arange(-11.8, -1.8, 1.0):
            if any(a - 0.08 < x < b + 0.08 for a, b in PORTS):
                x = min((v for pair in PORTS for v in (pair[0] - 0.09, pair[1] + 0.09)), key=lambda v: abs(v - x))
            y0, y1, top = breadth(x, MAIN) - THICK, breadth(x, sheer(x)) - THICK, sheer(x)
            gusset("inner", [V((x, s * y, z)) for y, z in ((y0, MAIN), (y0 - 0.34, MAIN), (y1 - 0.10, top - 0.02), (y1, top - 0.02))], FORE)
    fore = [x for x in np.linspace(BREAK - 0.05, 13.2, 48)] + [13.38, 13.48]
    for s in SIDES:
        rows = []
        for t in (0, 0.25, 0.5, 0.75, 1):
            row = []
            for q in np.linspace(0, 1, 60) ** 0.8:
                x = lerp(BREAK - 0.05, STEM, q)
                for _ in range(10):
                    z = lerp(SHELTER, sheer(x), t)
                    x = lerp(BREAK - 0.05, stem_at(z) - 0.16, q)
                row.append(V((x, s * max(breadth(x, z) - THICK, 0) * (q < 1), z)))
            rows.append(row)
        grid("inner", rows, lambda p, s=s: V((-0.3, -s, 0)))
        strip("hull", [V((x, s * max(breadth(x, sheer(x)) - THICK / 2, 0), sheer(x))) for x in fore], 0.17, 0.045, UP, 0.012)
        for x in np.arange(8.6, 12.7, 0.75):
            y0, y1, top = breadth(x, SHELTER) - THICK, breadth(x, sheer(x)) - THICK, sheer(x)
            if y0 < 0.6:
                continue
            gusset("inner", [V((x, s * y, z)) for y, z in ((y0, SHELTER), (y0 - 0.30, SHELTER), (y1 - 0.08, top - 0.02), (y1, top - 0.02))], FORE)


def marked():
    """her name and registration on the bows, and draught figures at the stem"""
    def on_the_bow(at, level, s, lift=0.010):
        def place(a, u):
            x, z = at - s * a, level + u
            return V((x, s * (breadth(x, z) + lift), z))
        return place
    for s in SIDES:
        lettered("letters", "SILVER DARLING", 0.42, on_the_bow(8.9, 3.72, s))
        lettered("letters", "SD 47", 0.86, on_the_bow(6.4, 2.35, s), "Arial Black.ttf")
        for k in range(5):
            lettered("letters", str(22 + 2 * k), 0.13, on_the_bow(11.3, 0.15 + 0.32 * k, s))
        with f.wall((3.7, s * (HOUSE["half"] + 0.012), 5.17), starboard_or_port(s), UP):
            f.box("lettersdark", (0, 0, 0), (2.7, 0.46, 0.016), 0.006, 1)
            with f.turned((0, 0, 0.010)):
                lettering("SILVER DARLING", 0.26, 0.002, "letters", "Arial Bold.ttf", painted=True)


def screwed():
    """propeller, nozzle and rudder"""
    hub = V((-9.98, 0, -1.95))
    f.lathe("propeller", hub + FORE * 0.30, hub - FORE * 0.34, [(0.15, 0), (0.17, 0.3), (0.15, 0.7), (0.02, 1)], 20)
    for k in range(4):
        a = math.tau * k / 4
        rows = []
        for t in np.linspace(0, 1, 8):
            r, wide, pitch = lerp(0.13, 0.83, t), 0.30 * math.sin(math.pi * (0.16 + 0.76 * t)) + 0.03, lerp(1.05, 0.45, t)
            across, up = V((0, math.cos(a), math.sin(a))), V((0, -math.sin(a), math.cos(a)))
            rows.append([hub + across * r + (up * math.cos(pitch) + FORE * math.sin(pitch)) * wide * u for u in np.linspace(-1, 1, 5)])
        for way in (1, -1):
            grid("propeller", [[p + FORE * 0.012 * way for p in row] for row in rows], lambda p, way=way: FORE * way)
    n = 40
    ring = lambda x, r: [V((x, r * math.cos(math.tau * k / n), hub.z + r * math.sin(math.tau * k / n))) for k in range(n)]
    sheet("hull", [ring(-9.70, 0.98), ring(-9.62, 1.02), ring(-9.72, 1.07), ring(-10.25, 0.99), ring(-10.28, 0.95), ring(-10.0, 0.88), ring(-9.70, 0.98)], hub, closed=True, flip=False)
    with f.wall((0, 0, 0), (1, 0, 0), UP):
        f.prism("rudder", [(-11.62, -2.95), (-10.62, -2.95), (-10.62, -0.72), (-11.62, -0.72)], -0.07, 0.07, 0.05, 3)
    f.rod("rudder", (-10.85, 0, -3.0), (-10.85, 0, -0.35), 0.075, 12)


def decks():
    aft = [V((x, breadth(x, MAIN) - THICK / 2)) for x in np.linspace(STERN + 0.01, BREAK + 0.3, 24)]
    flat("timber", aft + [V((p.x, -p.y)) for p in aft[::-1]], MAIN)
    path = [V((x, breadth(x, SHELTER) - THICK / 2)) for x in [*np.linspace(-2.6, 9, 24), *np.linspace(9.2, 13.06, 24)]]
    ring = path + [V((p.x, -p.y)) for p in path[::-1]]
    flat("green", ring, SHELTER)
    under = [p for p in path if p.x < 0]
    flat("white", under + [V((p.x, -p.y)) for p in under[::-1]], SHELTER - 0.10, up=False)
    f.box("white", (-2.6, 0, SHELTER - 0.05), (0.05, 2 * path[0].y, 0.16), 0.01, 1)
    f.box("inner", (BREAK - 0.03, 0, (MAIN + SHELTER) / 2), (0.06, 2 * breadth(BREAK, 2) - 0.14, SHELTER - MAIN), 0.004, 1)
    for s in SIDES:
        f.rod("white", (-2.5, s * 2.2, MAIN), (-2.5, s * 2.2, SHELTER - 0.08), 0.055, 14)
    watertight((BREAK - 0.06, 2.75, MAIN), (0, -1, 0))
    watertight((BREAK - 0.06, -2.75, MAIN), (0, -1, 0))
    for y in (-1.6, 1.6):
        port((BREAK - 0.06, y, MAIN + 1.5), (-1, 0, 0), 0.14)
    for y in (-1.0, 1.0):
        f.lathe("lamp", (-2.0, y, SHELTER - 0.10), (-2.0, y, SHELTER - 0.18), [(0.10, 0), (0.10, 0.6), (0.06, 1)], 16)
    edge = [V((x, breadth(x, SHELTER) - 0.12, SHELTER)) for x in np.linspace(-2.45, 6.5, 15)]
    for s in SIDES:
        pipe_rail([V((p.x, s * p.y, p.z + (sheer(p.x) - SHELTER if p.x > 0 else 0))) for p in edge], 0.98)
    pipe_rail([V((-2.5, y, SHELTER)) for y in (-3.7, -1.55)], 0.98)
    pipe_rail([V((-2.5, y, SHELTER)) for y in (-0.95, 3.7)], 0.98)
    ladder((-2.72, -1.25, MAIN), (-2.72, -1.25, SHELTER + 0.95), (0, 1, 0))
    for x, r in ((-10.2, 0.0), (-4.55, 0.0)):
        f.box("steel", (x, 0, MAIN + 0.05), (0.75, 0.75, 0.10), 0.02, 2)
        f.box("iron", (x, 0, MAIN + 0.11), (0.62, 0.62, 0.03), 0.01, 1)
        for d in (-0.2, 0.2):
            f.tube("steel", [V((x + d, y, MAIN + h)) for y, h in ((-0.08, 0.12), (-0.05, 0.17), (0.05, 0.17), (0.08, 0.12))], 0.010, 6)


def gantry():
    x, top = GANTRY, 7.05
    for s in SIDES:
        foot, head = V((x, s * 3.32, MAIN)), V((x + 0.55, s * 2.95, top))
        with f.frame(Matrix.Identity(4)):
            rows = []
            for t in np.linspace(0, 1, 9):
                p, a, b = foot.lerp(head, t), lerp(0.36, 0.20, t), lerp(0.17, 0.13, t)
                rows.append([p + V((i * a, j * b, 0)) for i, j in ((-1, -1), (1, -1), (1, 1), (-1, 1))])
            sheet("ochre", rows, (x + 0.27, s * 3.13, 4), closed=True)
        for d in (-0.36, 0.36):
            f.box("ochre", foot + V((d * 0.55, 0, 0.03)), (0.55, 0.62, 0.05), 0.01, 1)
        f.rod("ochre", (x + 2.9, s * 3.45, MAIN), (x + 0.72, s * 3.02, top - 0.7), 0.085, 14)
        f.lathe("ochre", (x + 2.9, s * 3.45, MAIN), (x + 2.9, s * 3.45, MAIN + 0.06), [(0.17, 0), (0.17, 0.6), (0.085, 1)], 16)
        f.box("ochre", (x + 0.28, s * 3.58, top - 0.12), (0.30, 1.55, 0.26), 0.03, 2)
        gusset("ochre", [V((x + 0.28, s * y, z)) for y, z in ((3.05, top - 0.95), (3.05, top - 0.2), (4.0, top - 0.2))], FORE, 0.08)
        ladder((x - 0.40, s * 3.32, MAIN + 0.3), (x + 0.14, s * 2.95, top + 0.1), (0, 1, 0), 0.30)
        floodlight((x + 0.75, s * 1.9, top - 0.28), (0.75, 0, -0.75))
        floodlight((x + 0.75, s * 2.5, top - 0.28), (0.4, s * -0.2, -0.9))
    f.box("ochre", (x + 0.55, 0, top + 0.02), (0.44, 6.6, 0.38), 0.04, 2)
    for y in np.linspace(-2.6, 2.6, 7):
        f.box("ochre", (x + 0.55, y, top + 0.02), (0.47, 0.04, 0.41), 0.006, 1)
    pipe_rail([V((x + 0.36, y, top + 0.21)) for y in (-3.1, 3.1)], 0.75, 1)
    f.box("ochre", (BAG[0] + 0.1 - 0.75, 0, top + 0.02), (2.1, 0.22, 0.24), 0.02, 1)
    for s in SIDES:
        f.rod("ochre", (x + 0.7, s * 1.3, top + 0.05), (BAG[0] + 0.15, 0, top + 0.05), 0.06, 10)
    block((BAG[0], 0, BAG[1] + 0.42), 0.19)
    mast = V((x + 0.55, 0, top + 0.2))
    f.lathe("ochre", mast, mast + UP * 2.2, [(0.09, 0), (0.05, 1)], 12)
    f.lathe("steel", mast + UP * 2.2, mast + UP * 2.24, [(0.09, 0), (0.09, 1)], 12)
    f.lathe("lamp", mast + UP * 2.24, mast + UP * 2.40, [(0.06, 0), (0.065, 0.5), (0.05, 1)], 12)


def otter_boards():
    """the pair of cambered steel doors that spread the net's mouth, chained up under the gantry on either quarter"""
    for s in SIDES:
        at = V((-11.0, s * 4.20, 2.35))
        rows = []
        for t in np.linspace(-1, 1, 7):
            row = []
            for u in np.linspace(-1, 1, 11):
                a = u * 1.05
                cut = 1.0 - 0.16 * abs(u) ** 3
                row.append(at + V((a, s * (0.13 * (1 - u * u) + 0.05 * (1 - t * t)), t * 0.92 * cut)))
            rows.append(row)
        grid("otter", rows, lambda p, s=s: (0, s, 0))
        grid("otter", [[p - V((0, s * 0.03, 0)) for p in row] for row in rows], lambda p, s=s: (0, -s, 0))
        rim = rows[0] + [r[-1] for r in rows[1:]] + rows[-1][::-1][1:] + [r[0] for r in rows[::-1][1:-1]]
        f.tube("otter", [p - V((0, s * 0.015, 0)) for p in rim], 0.030, 8, closed=True)
        for u in (-0.55, 0.0, 0.55):
            f.tube("otter", [at + V((u, s * (0.13 * (1 - (u / 1.05) ** 2) + 0.05 * (1 - t * t) + 0.02), t * 0.88)) for t in np.linspace(-1, 1, 7)], 0.026, 6)
        for x in np.linspace(-0.85, 0.85, 5):
            f.box("steel", at + V((x, s * 0.03, -0.92 + 0.10 * abs(x) ** 3)), (0.33, 0.12, 0.10), 0.012, 1)
        for x in (-0.42, 0.42):
            links(at + V((x, -s * 0.02, 0.80)), V((GANTRY + 0.28, s * 4.18, 5.72)))
        eye = V((GANTRY + 0.28, s * 4.18, 6.80))
        c = block(eye, 0.21)
        warp = V((WINCH[0], s * 1.35, WINCH[1] + 0.42))
        f.rod("wire", c + V((0.0, 0, 0.205)), warp, 0.013, 8)
        f.rod("wire", c + V((-0.02, 0, -0.205)), V((GANTRY + 0.28, s * 4.18, 5.70)), 0.013, 8)
        f.torus("steel", V((GANTRY + 0.28, s * 4.18, 5.72)), (0, 1, 0), 0.055, 0.017, 16, 6)


def links(a, b, size=0.052, mat="chain"):
    a, b = V(a), V(b)
    way = (b - a).normalized()
    side = way.cross(V((0.3, 1, 0.2))).normalized()
    other = way.cross(side)
    count = max(round((b - a).length / (size * 1.55)), 1)
    for k in range(count + 1):
        c = a.lerp(b, k / count)
        w = side if k % 2 else other
        f.tube(mat, [c + way * size * 1.15 * math.cos(q) + w * size * 0.62 * math.sin(q) for q in np.linspace(0, math.tau, 10, endpoint=False)], size * 0.21, 5, closed=True)


def net_drum():
    x, z = DRUM
    half, rng = 1.55, random.Random(4)
    for s in SIDES:
        y = s * (half + 0.03)
        f.lathe("ochre", (x, y - 0.025, z), (x, y + 0.025, z), [(1.22, 0), (1.25, 0.2), (1.25, 0.8), (1.22, 1)], 44)
        f.torus("ochre", (x, y, z), (0, 1, 0), 1.25, 0.038, 48, 8)
        for k in range(8):
            a = math.tau * k / 8
            with f.frame(Matrix.Translation(V((x, y + s * 0.045, z))) @ Matrix.Rotation(-a, 4, "Y")):
                f.box("ochre", (0.70, 0, 0), (1.02, 0.045, 0.09), 0.01, 1)
        for d in (-1, 1):
            f.rod("ochre", (x + d * 0.95, s * (half + 0.32), MAIN), (x, s * (half + 0.32), z), 0.075, 12, r1=0.065)
            f.box("ochre", (x + d * 0.95, s * (half + 0.32), MAIN + 0.03), (0.42, 0.34, 0.05), 0.01, 1)
        f.rod("ochre", (x - 0.62, s * (half + 0.32), MAIN + 0.55), (x + 0.62, s * (half + 0.32), MAIN + 0.55), 0.05, 10)
        f.lathe("steel", (x, s * (half + 0.10), z), (x, s * (half + 0.48), z), [(0.16, 0), (0.19, 0.2), (0.19, 0.8), (0.13, 1)], 22)
    f.lathe("iron", (x, -half - 0.48, z), (x, -half - 0.95, z), [(0.24, 0), (0.27, 0.1), (0.27, 0.7), (0.20, 0.8), (0.12, 1)], 22)
    for k in (-1, 1):
        f.tube("black", f.curve([V((x + 0.1 * k, -half - 0.80, z - 0.24)), V((x + 0.2 * k, -half - 0.80, z - 0.8)), V((x + 0.3, -half - 0.75, MAIN + 0.12)), V((x + 1.3, -half - 0.95 - 0.05 * k, MAIN + 0.05)), V((BREAK - 0.1, -half - 0.9 - 0.05 * k, MAIN + 0.06))], 6), 0.022, 8)
    phases = [(rng.uniform(1.5, 5), rng.randint(2, 7), rng.uniform(0, 6.3), rng.uniform(0.010, 0.030)) for _ in range(9)]

    def swell(a, t):
        lump = sum(h * math.sin(w * t * 3 + n * a + p) for w, n, p, h in phases)
        return 1.02 + 0.07 * math.cos(1.45 * t) + lump
    n, m = 72, 30
    rows = [[V((x + swell(math.tau * k / n, t) * math.cos(math.tau * k / n), t * half, z + swell(math.tau * k / n, t) * math.sin(math.tau * k / n))) for k in range(n)] for t in np.linspace(-1, 1, m)]
    sheet("netting", rows, (x, 0, z), closed=True)
    for k in range(110):
        turn, start, slope, long = rng.uniform(0, math.tau), rng.uniform(-0.96, 0.96), rng.uniform(-0.16, 0.16), rng.uniform(1.2, 4.2)
        points = []
        for q in np.linspace(0, 1, 22):
            a, t = turn + long * q, clamp(start + slope * q + 0.03 * math.sin(9 * q + turn), -0.97, 0.97)
            r = swell(a, t) + 0.010 + 0.012 * math.sin(14 * q + turn * 3)
            points.append(V((x + r * math.cos(a), t * half, z + r * math.sin(a))))
        f.tube(rng.choice(("twine", "twine", "twine", "twineblue", "twineorange")), points, rng.uniform(0.010, 0.022), 5)
    for k in range(17):
        a, t = 0.5 + 0.35 * k + rng.uniform(-0.05, 0.05), -0.85 + 0.10 * k + rng.uniform(-0.02, 0.02)
        r = swell(a, t) + 0.045
        ball("float", V((x + r * math.cos(a), t * half, z + r * math.sin(a))), 0.11, (math.cos(a), 0, math.sin(a)))
    for k in range(26):
        a, t = 3.3 + 0.115 * k, 0.72 - 0.045 * k
        r = swell(a, t) + 0.05
        p = V((x + r * math.cos(a), t * half, z + r * math.sin(a)))
        f.lathe("bobbin", p - V((-math.sin(a), 0, math.cos(a))) * 0.035, p + V((-math.sin(a), 0, math.cos(a))) * 0.035, [(0.05, 0), (0.09, 0.15), (0.09, 0.85), (0.05, 1)], 14)


def trawl_winch():
    x, z = WINCH
    for s in SIDES:
        y = s * 1.35
        f.lathe("steel", (x, y - 0.40, z), (x, y + 0.40, z), [(0.42, 0), (0.42, 1)], 30)
        for k in range(26):
            f.torus("wire", (x, y - 0.385 + 0.0308 * k, z), (0, 1, 0), 0.425 + (0.012 if k % 2 else 0), 0.017, 30, 5)
        for d in (-0.43, 0.43):
            f.lathe("green", (x, y + d - 0.022, z), (x, y + d + 0.022, z), [(0.64, 0), (0.66, 0.2), (0.66, 0.8), (0.64, 1)], 34)
        f.box("green", (x, y + s * 0.56, MAIN + 0.50), (0.85, 0.08, 1.0), 0.02, 1)
        f.lathe("steel", (x, y + s * 0.44, z), (x, y + s * 0.66, z), [(0.15, 0), (0.15, 1)], 18)
        f.lathe("steel", (x, y + s * 0.66, z), (x, y + s * 1.05, z), [(0.24, 0), (0.17, 0.25), (0.15, 0.6), (0.21, 0.92), (0.24, 1)], 24)
        f.rod("steel", (x - 0.62, y - 0.42, z - 0.35), (x - 0.62, y + 0.42, z - 0.35), 0.035, 10)
    f.box("green", (x, 0, z - 0.05), (0.85, 0.95, 0.95), 0.06, 4)
    f.lathe("green", (x + 0.05, 0, z + 0.4), (x + 0.05, 0, z + 0.75), [(0.20, 0), (0.22, 0.1), (0.22, 0.85), (0.12, 1)], 20)
    f.box("green", (x, 0, MAIN + 0.08), (1.05, 3.9, 0.16), 0.03, 1)
    for k in range(5):
        f.rod("steel", (x - 0.44, -0.28 + 0.14 * k, z + 0.30), (x - 0.56, -0.28 + 0.14 * k, z + 0.55), 0.010, 6)
        f.lathe("red" if k % 2 else "knob", (x - 0.55, -0.28 + 0.14 * k, z + 0.53), (x - 0.575, -0.28 + 0.14 * k, z + 0.59), [(0.012, 0), (0.022, 0.5), (0.006, 1)], 10)


def cod_end():
    """the full tail of the net hanging from the gantry, fish pressed against the mesh"""
    x, top = BAG
    long, rng = 3.25, random.Random(11)

    def girth(t):
        return 0.09 + 0.80 * math.sin(math.pi * clamp((t - 0.10) / 0.90) ** 1.55) ** 0.62 if 0.10 < t < 1 else 0.09 if t <= 0.10 else 0.0
    lump = lambda a, t: 1 + 0.05 * math.sin(3 * a + 5 * t) + 0.03 * math.sin(5 * a - 9 * t)
    spot = lambda a, t, lift=0.0: V((x + (girth(t) * lump(a, t) + lift) * math.cos(a), (girth(t) * lump(a, t) + lift) * math.sin(a), top - 0.55 - (long - 0.55) * t))
    sheet("bagcore", [[spot(math.tau * k / 28, t, -0.05) for k in range(28)] for t in np.linspace(0.14, 0.985, 22)], (x, 0, top - 2), closed=True)
    for k in range(820):
        t = 0.24 + 0.74 * ((k + rng.random()) / 820) ** 0.92
        a = 2.399963 * k + rng.uniform(-0.12, 0.12)
        p, e = spot(a, t, -0.018), 0.01
        out = (spot(a + e, t) - spot(a - e, t)).cross(spot(a, t + e) - spot(a, t - e)).normalized()
        if out.dot(p - V((x, 0, p.z))) < 0:
            out = -out
        down = (spot(a, t + e) - spot(a, t - e)).normalized()
        turn = rng.gauss(0.0, 0.75) + (math.pi if rng.random() < 0.4 else 0)
        way = down * math.cos(turn) + out.cross(down) * math.sin(turn)
        fish(p, way, out, rng.uniform(0.26, 0.38))
    strands = 30
    for way in (1, -1):
        for k in range(strands):
            f.tube("bagnet", [spot(math.tau * k / strands + way * 2.6 * t, t, 0.018) for t in np.linspace(0.09, 0.995, 34)], 0.0065, 4)
    for t in (0.40, 0.62, 0.84):
        f.tube("bagrope", [spot(math.tau * k / 40, t, 0.030) for k in range(40)], 0.017, 6, closed=True)
    for k in range(6):
        f.tube("bagrope", [spot(math.tau * k / 6 + 0.3, t, 0.030) for t in np.linspace(0.08, 0.99, 26)], 0.013, 6)
    for k in range(5):
        f.torus("bagrope", spot(0, 0, 0) - V((0.09, 0, -0.03 * k + 0.06)), (0, 0, 1), 0.105, 0.019, 18, 6)
    knot = V((x, 0, top - long + 0.02))
    f.tube("bagrope", f.curve([knot + UP * 0.08, knot - UP * 0.05, knot + V((0.10, 0.04, -0.14)), knot + V((0.03, -0.09, -0.10)), knot + V((-0.04, 0.02, -0.05)), knot + V((-0.05, 0.05, -0.45))], 6), 0.018, 7)
    f.rod("bagwire", (x, 0, top - 0.36), (x, 0, top), 0.014, 8)
    f.torus("bagiron", (x, 0, top - 0.42), (0, 1, 0), 0.07, 0.020, 18, 8)
    for k in range(4):
        a = math.tau * k / 4 + 0.4
        f.tube("bagrope", [V((x, 0, top - 0.47)), V((x + 0.05 * math.cos(a), 0.05 * math.sin(a), top - 0.55)), spot(a, 0.07, 0.01)], 0.014, 6)


def fish(at, way, out, long):
    side = way.cross(out).normalized()
    shape = [(-0.50, 0.012, 0.03), (-0.40, 0.055, 0.085), (-0.20, 0.080, 0.125), (0.05, 0.072, 0.115), (0.28, 0.035, 0.055), (0.38, 0.016, 0.028)]
    rows = [[at + (way * u + side * (tall * math.cos(q)) + out * (thick * math.sin(q))) * long for q in np.linspace(0, math.tau, 8, endpoint=False)] for u, thick, tall in shape]
    sheet("bagfish", rows, at, closed=True)
    fan = [at + (way * u + side * w) * long for u, w in ((0.36, 0.0), (0.52, 0.12), (0.47, 0.0), (0.52, -0.12))]
    for d in (1, -1):
        panel("bagfish", [p + out * 0.003 * d for p in fan], out * d)


BOXES = [(x, s * y, k) for s, column in ((1, ((-4.35, 3.05, 4), (-5.2, 3.08, 3), (-6.05, 3.08, 4), (-6.9, 3.06, 2))), (-1, ((-7.25, 3.06, 3), (-8.1, 3.02, 4)))) for x, y, high in column for k in range(high)]


def fish_boxes():
    rng = random.Random(2)
    for n, (x, y, k) in enumerate(BOXES):
        mat = ("boxblue", "boxorange", "boxblue", "boxwhite")[(n * 7 + n // 3) % 4]
        with f.turned((x, y, MAIN + 0.012 + 0.265 * k), "Z", rng.uniform(-2.5, 2.5)):
            long, wide, tall, n_ = 0.40, 0.255, 0.25, 6
            ring = lambda h, g, d: [V((p.x, p.y, h)) for p in rounded([(sx * (long * g - d), sy * (wide * g - d), 0.04) for sx, sy in ((1, -1), (1, 1), (-1, 1), (-1, -1))], 3)]
            sheet(mat, [ring(0, 0.92, 0), ring(tall - 0.03, 0.985, 0), ring(tall - 0.03, 1.0, -0.012), ring(tall, 1.0, -0.012), ring(tall, 1.0, 0.012), ring(0.03, 0.92, 0.012)], (0, 0, tall * 0.5), closed=True)
            flat(mat, [V((p.x, p.y)) for p in ring(0, 0.92, 0.012)], 0.03)
            flat(mat, [V((p.x, p.y)) for p in ring(0, 0.92, 0)], 0.0, up=False)
            for sx in (-1, 1):
                f.box("void", (sx * (long * 0.968), 0, tall - 0.085), (0.012, 0.15, 0.035), 0.004, 1)
                for q in (-0.12, 0.12):
                    f.box(mat, (sx * long * 0.965, q, tall / 2 - 0.03), (0.02, 0.018, tall - 0.08), 0.004, 1)
            for sy in (-1, 1):
                for q in np.linspace(-0.27, 0.27, 4):
                    f.box(mat, (q, sy * wide * 0.965, tall / 2 - 0.01), (0.018, 0.02, tall - 0.06), 0.004, 1)
    top = [box for box in BOXES if not any(o[:2] == box[:2] and o[2] > box[2] for o in BOXES)]
    for x, y, k in top[::2]:
        for _ in range(9):
            a = rng.uniform(0, math.tau)
            fish_on_deck(V((x + rng.uniform(-0.17, 0.17), y + rng.uniform(-0.09, 0.09), MAIN + 0.265 * k + rng.uniform(0.14, 0.20))), V((math.cos(a), math.sin(a) * 0.4, rng.uniform(-0.12, 0.12))).normalized(), rng.uniform(0.26, 0.34))


def fish_on_deck(at, way, long):
    f.parts.setdefault("catch", ([], [], []))
    before = f.parts.get("bagfish")
    f.parts["bagfish"] = f.parts["catch"]
    fish(at, way, UP, long)
    if before is None:
        del f.parts["bagfish"]
    else:
        f.parts["bagfish"] = before


COLOURS["catch"] = COLOURS["bagfish"]


def deck_gear():
    rng = random.Random(8)
    for at, mat, r in (((-9.8, 2.6), "ropeblue", 0.42), ((-3.9, -2.9), "rope", 0.38), ((-10.4, -2.55), "twineorange", 0.36)):
        for layer in range(4):
            f.tube(mat, [V((at[0] + (r - 0.030 * q / math.tau) * math.cos(q), at[1] + (r - 0.030 * q / math.tau) * math.sin(q), MAIN + 0.03 + 0.042 * layer + rng.uniform(-0.004, 0.004))) for q in np.linspace(0, math.tau * 6, 110)], 0.021, 6)
    for s in SIDES:
        for x in (-4.2, -10.0):
            y = s * (breadth(x, BULWARK) - THICK - 0.22)
            for d in (-0.16, 0.16):
                f.lathe("iron", (x + d, y - s * 0.12, MAIN), (x + d, y - s * 0.12, MAIN + 0.55), [(0.10, 0), (0.075, 0.08), (0.075, 0.85), (0.10, 0.9), (0.10, 1)], 16)
        for x in (-7.8, -3.4, 5.0):
            tyre(V((x, s * (breadth(x, 1.0) + 0.17), 0.92)), s)
    for k in range(9):
        ball("float", V((-8.6 + 0.24 * (k % 3) + rng.uniform(-0.02, 0.02), -2.35 - 0.24 * (k // 3 % 2) - 0.02 * k, MAIN + 0.11 + 0.19 * (k // 6))), 0.11)
    knuckle_crane(V((-1.65, -2.75, SHELTER)))


def tyre(at, s):
    """an old lorry tyre slung over the side as a fender"""
    f.torus("black", at, (0, 1, 0), 0.34, 0.135, 30, 12, 1)
    for d in (-1, 1):
        x = at.x + 0.10 * d
        f.tube("rope", [V((x, at.y, at.z + 0.30)), V((x * 0.5 + at.x * 0.5, at.y - s * 0.02, at.z + 0.75)), V((at.x, s * (breadth(at.x, 1.95) + 0.03), 1.95)), V((at.x, s * (breadth(at.x, sheer(at.x)) + 0.02), sheer(at.x) + 0.05))], 0.014, 6)


def knuckle_crane(at):
    f.lathe("ochre", at, at + UP * 1.7, [(0.34, 0), (0.34, 0.04), (0.23, 0.06), (0.20, 0.9), (0.25, 0.92), (0.25, 1)], 24)
    elbow, tip = at + V((-0.6, 0.35, 3.35)), at + V((-2.55, 1.05, 2.05))
    shoulder = at + V((0, 0, 1.72))
    for a, b, w, h in ((shoulder, elbow, 0.20, 0.28), (elbow, tip, 0.16, 0.22)):
        way = (b - a).normalized()
        side = way.cross(UP).normalized()
        with f.wall((a + b) / 2, way, side.cross(way)):
            f.box("ochre", (0, 0, 0), ((b - a).length + 0.2, h, w), 0.03, 2)
    f.lathe("steel", elbow + V((0.05, -0.14, 0)), elbow - V((0.05, -0.14, 0)), [(0.09, 0), (0.09, 1)], 14)
    f.rod("steel", at + V((-0.14, 0.09, 1.0)), at + V((-0.42, 0.25, 2.5)), 0.045, 12)
    f.rod("ochre", at + V((-0.10, 0.06, 0.95)), at + V((-0.28, 0.17, 1.80)), 0.075, 14)
    c = block(tip - UP * 0.05, 0.24)
    f.tube("black", f.curve([shoulder + V((0.1, 0.1, 0)), elbow + V((0.12, 0.14, 0.30)), tip + V((0.2, 0.05, 0.3)), c + V((0.1, 0.1, 0.15))], 7), 0.018, 6)


def casing():
    """the deckhouse the wheelhouse stands on, with everything on its roof"""
    a, b, half = -0.6, 6.25, 2.75
    path = tidy(rounded(mirrored([(b, 2.0, 0.5), (5.2, half, 0.5), (a, half, 0.25)]), 6))
    swept("white", path, [(0, SHELTER), (0, CASING - 0.06), (0.05, CASING - 0.06), (0.05, CASING), (0.0, CASING)], ((a + b) / 2, 0, 4), flip=False)
    flat("green", path, CASING)
    for s in SIDES:
        for x in (0.4, 1.9, 3.4, 4.6):
            port((x, s * half, SHELTER + 0.86), (0, s, 0))
    watertight((a, 1.3, SHELTER), (0, -1, 0), 0.68, 1.12)
    for y in (-1.6, -0.4):
        port((a, y, SHELTER + 0.86), (-1, 0, 0))
    for y in (-1.0, 0.0, 1.0):
        port((b, y, SHELTER + 0.86), (1, 0, 0), 0.15)
    f.box("orange", (a - 0.06, 2.25, SHELTER + 0.75), (0.10, 0.62, 0.62), 0.05, 2)
    x, y = FUNNEL
    with f.wall((0, 0, 0), (1, 0, 0), UP):
        f.prism("white", [(x - 0.62, CASING), (x + 0.62, CASING), (x + 0.50, CASING + 1.75), (x - 0.62, CASING + 1.95)], -y - 0.42, -y + 0.42, 0.10, 4)
        f.prism("lettersdark", [(x - 0.632, CASING + 1.05), (x + 0.565, CASING + 1.05), (x + 0.535, CASING + 1.50), (x - 0.632, CASING + 1.50)], -y - 0.432, -y + 0.432, 0.10, 4)
    for d, r in ((-0.22, 0.13), (0.18, 0.09)):
        f.lathe("iron", (x + d, y, CASING + 1.6), (x + d - 0.05, y, CASING + 2.55), [(r, 0), (r, 1), (r * 0.8, 1), (r * 0.75, 0.6)], 18)
    for s, x in ((1, -0.05), (1, 0.95)):
        c = V((x, 1.75, CASING + 0.36))
        f.lathe("white", c - V((0, 0.55, 0)), c + V((0, 0.55, 0)), [(0.02, 0), (0.22, 0.02), (0.27, 0.10), (0.27, 0.48), (0.285, 0.49), (0.285, 0.51), (0.27, 0.52), (0.27, 0.90), (0.22, 0.98), (0.02, 1)], 26)
        for d in (-0.32, 0.32):
            f.torus("black", c + V((0, d, 0)), (0, 1, 0), 0.275, 0.010, 30, 5)
            f.box("steel", c + V((0, d, -0.31)), (0.46, 0.06, 0.12), 0.01, 1)
    for x, y in ((0.95, -1.9), (-0.15, 0.55)):
        vent(V((x, y, CASING)))
    pipe_rail([V((1.25, 2.68, CASING)), V((-0.52, 2.68, CASING)), V((-0.52, -2.68, CASING)), V((1.25, -2.68, CASING))], 0.95)
    ladder((-0.78, 0.35, SHELTER), (-0.78, 0.35, CASING + 0.9), (0, -1, 0))


def vent(at):
    path = f.curve([at, at + UP * 0.6, at + V((0.03, 0, 0.82)), at + V((0.20, 0, 0.92))], 6)
    f.tube("white", path, 0.11, 18)
    way = (path[-1] - path[-2]).normalized()
    f.lathe("white", path[-1] - way * 0.05, path[-1] + way * 0.18, [(0.11, 0), (0.17, 0.5), (0.22, 1), (0.20, 1), (0.10, 0.5)], 24)
    f.lathe("red", path[-1] + way * 0.0, path[-1] + way * 0.10, [(0.15, 0.6), (0.003, 0.5)], 24)


def wheelhouse():
    a, side, front, half, face, rake = (HOUSE[k] for k in ("aft", "side", "front", "half", "face", "rake"))
    low = CASING - 0.02
    head_face = half - (half - face) / (front - side) * (front + rake - side - 0.30)
    lows = [(a, half), (side, half), (front, face), (front, -face), (side, -half), (a, -half)]
    highs = [(a, half), (side + 0.30, half), (front + rake, head_face), (front + rake, -head_face), (side + 0.30, -half), (a, -half)]
    for i in range(6):
        p, q, P, Q = lows[(i + 1) % 6], lows[i], highs[(i + 1) % 6], highs[i]
        quad_wall((*p, low), (*q, low), (*q, SILL), (*p, SILL), (), "white", "wood", 0.06)
        ring = ((*p, SILL), (*q, SILL), (*Q, HEAD), (*P, HEAD))
        spans = {0: 3, 1: 1, 2: 3, 3: 1, 4: 3}.get(i)
        spans = [(k / spans, (k + 1) / spans) for k in range(spans)] if spans else [(0.03, 0.35), (0.65, 0.97)]
        holes = [lambda u=u, ring=ring: opening(light_between(*ring, *u)) for u in spans]
        quad_wall(*ring, holes, "white", "lining", 0.06)
        for u, U in ((q, Q),):
            f.rod("white", (*u, low), (*u, SILL), 0.045, 12)
            f.rod("white", (*u, SILL), (*U, HEAD), 0.045, 12)
    eave = [(a - 0.35, half + 0.20, 0.25), (side + 0.35, half + 0.20, 0.5), (front + rake + 0.35, head_face + 0.12, 0.3)]
    path = tidy(rounded(mirrored(eave[::-1]), 6))
    middle = ((a + front) / 2, 0, HEAD + 0.15)
    swept("white", path, [(-0.02, HEAD - 0.02), (0.0, HEAD + 0.02), (0.0, ROOF - 0.10), (-0.06, ROOF - 0.02), (-0.14, ROOF)], middle)
    flat("white", [p - m * 0.14 for p, m in zip(path, outward(path))], ROOF)
    flat("white", [p - m * 0.02 for p, m in zip(path, outward(path))], HEAD - 0.02, up=False)
    pipe_rail([V((x, s * 2.35, ROOF)) for s, x in ((1, 5.2), (1, 1.3), (-1, 1.3), (-1, 5.2))], 0.72, 1)
    for s in SIDES:
        floodlight((front + rake + 0.10, s * 0.95, ROOF + 0.18), (1, 0, -0.22), 0.15)
        floodlight((a - 0.25, s * 1.6, ROOF + 0.16), (-0.9, 0, -0.45), 0.15)
        f.box("black", (5.05, s * 2.60, ROOF + 0.20), (0.62, 0.05, 0.40), 0.01, 1)
        f.lathe("navRed" if s > 0 else "navGreen", (5.05, s * 2.72, ROOF + 0.07), (5.05, s * 2.72, ROOF + 0.29), [(0.07, 0), (0.085, 0.4), (0.07, 1)], 14)
        f.lathe("black", (5.05, s * 2.72, ROOF + 0.0), (5.05, s * 2.72, ROOF + 0.07), [(0.09, 0), (0.09, 1)], 14)
        f.torus("orange", (2.0, s * (half + 0.09), 5.17), (0, 1, 0), 0.24, 0.062, 30, 10)
        for k in range(4):
            q = math.tau * k / 4 + 0.78
            f.torus("canvas", (2.0 + 0.24 * math.cos(q), s * (half + 0.09), 5.17 + 0.24 * math.sin(q)), (-math.sin(q), 0, math.cos(q)), 0.058, 0.012, 14, 6)
    watertight((a, 0.0, CASING), (0, -1, 0), 0.62, 1.60)
    mast()


def mast():
    foot = V((2.6, 0, ROOF))
    top = 12.6
    for s in SIDES:
        f.rod("ochre", (2.0, s * 0.72, ROOF), (2.6, s * 0.16, top - 1.7), 0.065, 12, r1=0.05)
    f.rod("ochre", (3.55, 0, ROOF), (2.72, 0, top - 1.7), 0.075, 12, r1=0.055)
    f.lathe("ochre", (2.62, 0, top - 1.9), (2.62, 0, top), [(0.10, 0), (0.07, 0.3), (0.04, 1)], 14)
    for z in (8.1, 9.2, 10.2):
        t = (z - ROOF) / (top - 1.7 - ROOF)
        y, x0, x1 = lerp(0.72, 0.16, t), lerp(2.0, 2.6, t), lerp(3.55, 2.72, t)
        f.rod("ochre", (x0, -y, z), (x0, y, z), 0.030, 8)
        for s in SIDES:
            f.rod("ochre", (x0, s * y, z), (x1, 0, z), 0.030, 8)
    f.box("ochre", (3.55, 0, 8.55), (0.95, 0.70, 0.05), 0.01, 1)
    f.rod("ochre", (3.05, 0, 7.8), (3.85, 0, 8.52), 0.035, 8)
    f.lathe("white", (3.65, 0, 8.57), (3.65, 0, 8.83), [(0.17, 0), (0.20, 0.3), (0.15, 1)], 20)
    f.box("scanone", (3.65, 0, 8.93), (0.16, 1.75, 0.13), 0.05, 4)
    f.box("ochre", (3.2, 0, 9.75), (0.75, 0.40, 0.05), 0.01, 1)
    f.lathe("white", (3.35, 0, 9.77), (3.35, 0, 9.98), [(0.13, 0), (0.15, 0.3), (0.11, 1)], 20)
    f.box("scantwo", (3.35, 0, 10.06), (0.12, 1.15, 0.10), 0.04, 4)
    f.rod("ochre", (2.62, -1.35, 10.95), (2.62, 1.35, 10.95), 0.035, 10)
    for y, tall in ((-1.3, 2.1), (1.3, 2.4), (-0.75, 0.5), (0.75, 0.5)):
        f.rod("white" if tall > 1 else "steel", (2.62, y, 10.95), (2.62, y, 10.95 + tall), 0.014, 8, r1=0.006)
    for z, mat in ((12.65, "lamp"), (11.9, "navGreen"), (11.45, "lamp")):
        x = 2.62 if z > 12.6 else 2.78
        f.lathe("black", (x, 0, z - 0.05), (x, 0, z), [(0.08, 0), (0.08, 1)], 12)
        f.lathe(mat, (x, 0, z), (x, 0, z + 0.16), [(0.060, 0), (0.068, 0.5), (0.060, 1)], 14)
        f.lathe("black", (x, 0, z + 0.16), (x, 0, z + 0.20), [(0.08, 0), (0.05, 1)], 12)
    dome = V((1.75, 1.65, ROOF))
    f.lathe("white", dome, dome + UP * 1.05, [(0.12, 0), (0.12, 0.28), (0.30, 0.32), (0.33, 0.45), (0.33, 0.62), (0.29, 0.80), (0.18, 0.94), (0.004, 1)], 28)
    f.lathe("white", (1.7, -1.6, ROOF), (1.7, -1.6, ROOF + 0.55), [(0.04, 0), (0.04, 0.4), (0.15, 0.45), (0.17, 0.7), (0.10, 0.95), (0.003, 1)], 22)
    f.lathe("steel", (5.6, 0, ROOF + 0.12), (5.95, 0, ROOF + 0.12), [(0.03, 0), (0.035, 0.6), (0.07, 0.9), (0.10, 1), (0.08, 1), (0.02, 0.7)], 18)
    f.box("steel", (5.62, 0, ROOF + 0.05), (0.14, 0.12, 0.12), 0.02, 1)
    for a, b in (((2.62, 0, 12.4), (12.15, 0, 6.95)), ((2.62, 0, 12.4), (GANTRY + 0.55, 0, 8.2))):
        f.rod("wire", a, b, 0.010, 6)
    for s in SIDES:
        f.rod("wire", (2.62, s * 0.05, 11.9), (0.0, s * 2.6, CASING + 0.05), 0.010, 6)


def foredeck():
    x = 9.0
    f.box("green", (x, 0, SHELTER + 0.12), (1.2, 2.3, 0.24), 0.03, 2)
    f.box("green", (x - 0.1, 0, SHELTER + 0.62), (0.62, 0.55, 0.80), 0.08, 4)
    f.lathe("steel", (x, -1.45, SHELTER + 0.72), (x, 1.45, SHELTER + 0.72), [(0.07, 0), (0.07, 1)], 14)
    for s in SIDES:
        f.lathe("iron", (x, s * 0.42, SHELTER + 0.72), (x, s * 0.78, SHELTER + 0.72), [(0.36, 0), (0.36, 0.12), (0.22, 0.22), (0.22, 0.78), (0.36, 0.88), (0.36, 1)], 26)
        f.lathe("steel", (x, s * 1.05, SHELTER + 0.72), (x, s * 1.45, SHELTER + 0.72), [(0.23, 0), (0.15, 0.3), (0.14, 0.65), (0.22, 1)], 22)
        f.box("green", (x, s * 0.92, SHELTER + 0.52), (0.40, 0.09, 0.62), 0.02, 1)
        path = f.curve([V((x + 0.05, s * 0.60, SHELTER + 0.95)), V((x + 0.8, s * 0.72, SHELTER + 0.55)), V((x + 1.55, s * 0.95, SHELTER + 0.12))], 5)
        for a, b in zip(path, path[1:]):
            links(a, b, 0.060, "iron")
        f.lathe("iron", (x + 1.55, s * 0.95, SHELTER), (x + 1.55, s * 0.95, SHELTER + 0.16), [(0.20, 0), (0.20, 0.7), (0.13, 1), (0.10, 0.9)], 20)
        anchor(s)
        for d in (-0.17, 0.17):
            f.lathe("iron", (11.0 + d, s * 1.25, SHELTER), (11.0 + d, s * 1.25, SHELTER + 0.48), [(0.12, 0), (0.08, 0.1), (0.08, 0.82), (0.11, 0.88), (0.11, 1)], 16)
        f.tube("ropeblue", [V((11.0 + 0.27 * math.cos(q), s * 1.25 + 0.12 * math.sin(q), SHELTER + 0.10 + 0.038 * q / math.tau)) for q in np.linspace(0, math.tau * 5, 80)], 0.019, 6)
    f.box("white", (7.35, 0, SHELTER + 0.22), (1.0, 1.0, 0.44), 0.04, 2)
    f.box("green", (7.35, 0, SHELTER + 0.47), (1.1, 1.1, 0.07), 0.02, 2)
    for y in (-0.4, 0.4):
        f.rod("steel", (7.82, y, SHELTER + 0.40), (7.93, y, SHELTER + 0.52), 0.018, 8)
    pole = V((12.15, 0, SHELTER))
    f.lathe("ochre", pole, pole + UP * 3.65, [(0.10, 0), (0.09, 0.2), (0.05, 1)], 14)
    f.lathe("lamp", pole + UP * 3.65, pole + UP * 3.82, [(0.06, 0), (0.068, 0.5), (0.05, 1)], 14)
    f.lathe("black", pole + UP * 3.82, pole + UP * 3.87, [(0.08, 0), (0.05, 1)], 12)
    for s in SIDES:
        f.rod("wire", pole + UP * 3.3, V((10.4, s * (breadth(10.4, 4.6) - 0.15), sheer(10.4))), 0.008, 6)


def anchor(s):
    """a stockless anchor drawn up snug into its pocket on the bow"""
    x, z = 10.95, 3.25
    at = V((x, s * (breadth(x, z) + 0.03), z))
    e = 0.05
    along = (V((x + e, s * breadth(x + e, z), z)) - V((x - e, s * breadth(x - e, z), z))).normalized()
    up = (V((x, s * breadth(x, z + e), z + e)) - V((x, s * breadth(x, z - e), z - e))).normalized()
    right = -along * s
    with f.wall(at, right, up):
        f.lathe("iron", (0, 0.28, -0.05), (0, 0.28, 0.09), [(0.21, 0), (0.24, 0.5), (0.20, 1), (0.12, 1), (0.11, 0.2)], 26)
        f.box("iron", (0, -0.12, 0.10), (0.11, 0.80, 0.10), 0.03, 2)
        f.box("iron", (0, -0.50, 0.11), (0.62, 0.17, 0.17), 0.05, 4)
        for d in (-1, 1):
            f.prism("iron", [(d * q, y) for q, y in ((0.20, -0.52), (0.33, -0.48), (0.37, -0.10), (0.28, 0.02), (0.22, -0.16))][::d], 0.05, 0.16, 0.02, 2)


VIEWS = {
    "whole": ((25, 19, 9), (0.3, 0, 2.6), 38), "quarter": ((-25, 17, 9), (-3, 0, 2.8), 38), "side": ((0, 40, 5), (0, 0, 3.6), 40), "deck": ((-1.6, -1.2, 5.3), (-9.5, 0.3, 2.2), 22), "stern": ((-20, -3, 5.5), (-9, 0, 2.8), 34), "bow": ((21, -11, 6), (8, 0, 3.4), 36),
    "bag": ((-11.6, 5.2, 4.2), (-8.6, 0, 4.0), 32), "drum": ((-9.0, 3.4, 4.4), (-5.8, 0, 2.4), 30), "house": ((14, 9, 10.5), (3, 0, 7), 34), "under": ((-20, 9, -3.5), (-9, 0, -1.0), 34),
    "helm": ((3.05, -0.85, 6.36), (6.0, -0.45, 6.0), 19), "helmback": ((5.5, 1.4, 6.5), (2, -0.6, 5.5), 18), "aft": ((3.0, 0, 6.4), (-8, 0, 3.0), 22), "foredeck": ((6.8, 2.2, 6.0), (10.5, 0, 3.6), 26),
}
PARTS = (hull, marked, screwed, decks, gantry, otter_boards, net_drum, trawl_winch, cod_end, fish_boxes, deck_gear, casing, wheelhouse, wheelhouse_room, foredeck)


def picture_it(chosen):
    assemble("trawler", PARTS, COLOURS, {})
    use_gpu(24)
    bpy.data.materials["pane"].node_tree.nodes["Principled BSDF"].inputs["Alpha"].default_value = 0.10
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
        look(f"tr-{name}", eye, to, lens, (1300, 900), 0.0)


if __name__ == "__main__":
    mode = sys.argv[sys.argv.index("--") + 1]
    if mode == "look":
        picture_it(sys.argv[sys.argv.index("--") + 2:] or list(VIEWS))
    else:
        room.walls = {}
        bake("trawler", PARTS, mode, {}, [], COLOURS, {}, clear=("pane",))
