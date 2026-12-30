"""The propulsion pedestals beside the ferry's helm, one for the screws at each end. Drawn facing the helm: x to starboard, y up, z aft."""
import freighter_bridge as standard
from ferry_stairs import RIGHT, RISING, ring, written
from motoryacht_kit import *

HUB, DRUM, HALF, SLOT = V((0, 0.965, -0.055)), 0.128, 0.086, 0.017
AHEAD, DEGREES_A_NOTCH, NOTCHES = -20, 9.5, 5
LEVER = 0.300


def around(degrees, r):
    """a frame lying on the drum, `degrees` from its crown toward the helmsman"""
    a = math.radians(degrees)
    return f.wall(HUB + V((0, math.cos(a), math.sin(a))) * r, RIGHT, (0, math.sin(a), -math.cos(a)))


def dial(cell, u, v, r):
    f.lathe("chrome", (u, v, 0), (u, v, 0.014), [(r * 1.18, 0), (r * 1.18, 0.55), (r * 1.10, 1), (r * 1.01, 1), (r * 0.99, 0.35)], 40)
    a, b, c, d = standard.CELLS[cell]
    rim = [(math.cos(t), math.sin(t)) for t in np.linspace(0, math.tau, 40, endpoint=False)]
    f.add("facing", [V((u + r * p, v + r * q, 0.0065)) for p, q in rim], [list(range(40))], [[((a + c) / 2 + p * (c - a) / 2, (b + d) / 2 + q * (d - b) / 2) for p, q in rim]])


def cabinet():
    f.box("rubber", (0, 0.035, 0), (0.33, 0.07, 0.40), 0.008, 1)
    with f.wall((0.18, 0, 0), (0, 0, 1), RISING):
        f.prism("bench", [(-0.215, 0.06), (0.215, 0.06), (0.235, 0.80), (0.215, 0.83), (0.060, 0.965), (-0.200, 0.965), (-0.215, 0.95)], 0.0, 0.36, 0.012, 3)
    with f.wall((0, 0.44, 0.2255), RIGHT, V((0, 0.74, 0.02))):
        f.surround("steel", (0, -0.03, 0), 0.27, 0.60, 0.018, [(-0.004, 0.002), (-0.004, 0.005), (0, 0.005), (0, 0.0)], 4)
        f.box("desk", (0, -0.03, 0.001), (0.262, 0.592, 0.008), 0.003, 1)
        for v in np.linspace(-0.27, -0.16, 6):
            f.box("rubber", (0, v, 0.0052), (0.18, 0.009, 0.004), 0.0018, 1)
        f.lathe("chrome", (0.105, 0.10, 0.004), (0.105, 0.10, 0.012), [(0.013, 0), (0.013, 0.7), (0.010, 1)], 18)
        f.box("dark", (0.105, 0.10, 0.012), (0.003, 0.012, 0.002), 0.0005, 1)
        for x in (-0.118, 0.118):
            for y in (-0.31, 0.25):
                f.screw("steel", x, y, 0.005, 0.0045)


def fascia(end):
    face = V((0, 0.135, -0.155)).normalized()
    with f.wall((0, 0.8975, 0.1375), RIGHT, face):
        f.prism("dark", ring(0.325, 0.165, 0.012), -0.004, 0.004, 0.0015, 1)
        dial("engine", -0.092, 0.008, 0.050)
        with f.wall((0.068, 0.058, 0), RIGHT, RISING):
            f.prism("steel", ring(0.150, 0.026, 0.004), 0.003, 0.0055, 0.0008, 1)
            written(f"No. {end} END", 0, 0, 0.0056, 0.0165, "dark")
        for k, mat in enumerate(("litGreen", "litAmber", "keys")):
            x = 0.012 + 0.034 * k
            f.surround("steel", (x, 0.012, 0), 0.024, 0.024, 0.004, [(0, 0.003), (0, 0.009), (0.003, 0.009), (0.004, 0.003)], 3)
            f.box(mat, (x, 0.012, 0.007), (0.0225, 0.0225, 0.008), 0.003, 2)
        for k in range(3):
            f.lathe("chrome", (0.012 + 0.034 * k, -0.030, 0.003), (0.012 + 0.034 * k, -0.030, 0.012), [(0.008, 0), (0.008, 0.5), (0.0055, 0.6), (0.0055, 1)], 6)
            f.rod("chrome", (0.012 + 0.034 * k, -0.030, 0.010), (0.012 + 0.034 * k, -0.030 + (0.007 if k else -0.007), 0.031), 0.0028, 10, 0.001, 0.0040)
        f.lathe("yellow", (0.128, -0.012, 0.003), (0.128, -0.012, 0.007), [(0.026, 0), (0.026, 0.8), (0.025, 1)], 36)
        f.lathe("steel", (0.128, -0.012, 0.007), (0.128, -0.012, 0.016), [(0.016, 0), (0.016, 1)], 28)
        f.lathe("red", (0.128, -0.012, 0.015), (0.128, -0.012, 0.031), [(0.0165, 0), (0.0205, 0.20), (0.0205, 0.62), (0.017, 0.86), (0.008, 1)], 32)
        for x in (-0.152, 0.152):
            for y in (-0.072, 0.072):
                f.screw("steel", x, y, 0.004, 0.0045)


def quadrant():
    """the drum the lever swings over, engraved with its orders"""
    f.box("dark", HUB - V((0, 0.0, 0)), (2 * HALF + 0.030, 0.050, 2 * DRUM + 0.040), 0.012, 2)
    for s in (-1, 1):
        a, b = HUB + V((s * SLOT, 0, 0)), HUB + V((s * HALF, 0, 0))
        f.lathe("plastic", a, b, [(DRUM - 0.006, 0), (DRUM - 0.002, 0.04), (DRUM, 0.12), (DRUM, 0.90), (DRUM - 0.004, 1)], 72)
        f.lathe("chrome", b - V((s * 0.004, 0, 0)), b + V((s * 0.012, 0, 0)), [(DRUM + 0.002, 0), (DRUM + 0.004, 0.25), (DRUM + 0.002, 0.65), (DRUM - 0.008, 1)], 72)
        f.lathe("bench", b, b + V((s * 0.0135, 0, 0)), [(DRUM - 0.010, 0), (DRUM - 0.010, 0.94), (DRUM - 0.014, 1)], 60)
        f.lathe("chrome", b + V((s * 0.010, 0, 0)), b + V((s * 0.024, 0, 0)), [(0.034, 0), (0.034, 0.6), (0.026, 1)], 32)
    f.lathe("rubber", HUB - V((SLOT, 0, 0)), HUB + V((SLOT, 0, 0)), [(DRUM - 0.010, 0), (DRUM - 0.010, 1)], 60)
    for n in range(-2 * NOTCHES, 2 * NOTCHES + 1):
        whole = n % 2 == 0
        with around(n * DEGREES_A_NOTCH / 2, DRUM):
            for s in (-1, 1):
                long = 0.020 if whole else 0.011
                f.box("letters", (s * (SLOT + 0.004 + long / 2), 0, 0), (long, 0.0022 if whole else 0.0013, 0.0012), 0.0004, 1)
                if whole:
                    written(str(abs(n)) if n else "0", s * 0.058, 0, 0.0003, 0.0165)
    for degrees, order in ((-64, "AHEAD"), (64, "ASTERN")):
        with around(degrees, DRUM):
            for s in (-1, 1):
                written(order, s * 0.0515, 0, 0.0003, 0.0118)


def lever(mat, glow):
    a = math.radians(AHEAD)
    up = V((0, math.cos(a), math.sin(a)))
    with f.wall(HUB, RIGHT, up):
        f.box("rubber", (0, DRUM + 0.002, 0), (0.026, 0.018, 0.036), 0.006, 2)
        with f.wall((-0.0065, 0, 0), (0, 0, 1), RISING):
            f.prism("wheelsteel", [(-0.0155, 0.10), (0.0155, 0.10), (0.0125, 0.20), (0.0095, LEVER - 0.012), (-0.0095, LEVER - 0.012), (-0.0125, 0.20)], -0.013, 0.0, 0.0022, 2)
        f.lathe("chrome", (0, LEVER - 0.034, 0), (0, LEVER - 0.010, 0), [(0.013, 0), (0.0165, 0.25), (0.0165, 0.75), (0.013, 1)], 28)
        grip = [(0.016, 0), (0.0195, 0.03), (0.0215, 0.12), (0.0205, 0.24), (0.0222, 0.38), (0.0232, 0.5), (0.0222, 0.62), (0.0205, 0.76), (0.0215, 0.88), (0.0195, 0.97), (0.016, 1)]
        f.lathe("rubber", (-0.060, LEVER + 0.008, 0), (0.060, LEVER + 0.008, 0), grip, 40)
        for x in np.linspace(-0.042, 0.042, 9):
            if abs(x) > 0.012:
                f.torus("plastic", (x, LEVER + 0.008, 0), (1, 0, 0), 0.0212, 0.0013, 36, 6)
        for s in (-1, 1):
            f.lathe("chrome", (s * 0.059, LEVER + 0.008, 0), (s * 0.066, LEVER + 0.008, 0), [(0.0205, 0), (0.0225, 0.2), (0.0225, 0.8), (0.0205, 1)], 40)
            f.lathe(mat, (s * 0.066, LEVER + 0.008, 0), (s * 0.084, LEVER + 0.008, 0), [(0.0207 * math.cos(t) ** 0.75, 0.12 + 0.88 * math.sin(t)) for t in np.linspace(0, math.pi / 2 - 0.02, 16)], 48)
        f.lathe("chrome", (0, LEVER + 0.026, 0.004), (0, LEVER + 0.0345, 0.005), [(0.0125, 0), (0.0125, 0.7), (0.0110, 1)], 28)
        f.lathe(glow, (0, LEVER + 0.030, 0.004), (0, LEVER + 0.0375, 0.005), [(0.0088, 0), (0.0088, 0.45), (0.0083, 0.70), (0.0068, 0.88), (0.0040, 0.98), (0.0005, 1)], 28)


def pedestal(foot, end, mat, glow):
    with f.wall(foot, (0, -1, 0), (0, 0, 1)):
        cabinet()
        fascia(end)
        quadrant()
        lever(mat, glow)
