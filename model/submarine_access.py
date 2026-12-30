"""Builds the way between the submarine's bridge and her control room and writes /tmp/lv1/submarine-access-raw.glb and its light.
Run: blender -b --factory-startup --python submarine_access.py -- look|draft|final [views]"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from freighter import beam
from motoryacht_kit import *
from room_bake import assemble, bake, look
from room_kit import handset, room
from submarine_lines import AXIS
import submarine_room as control

SIDES, UP, AHEAD = (1, -1), V((0, 0, 1)), V((1, 0, 0))
FLOOR, TALL, AFT, FORE, PORT, STARBOARD = control.FLOOR, control.TALL, control.FORE + 0.08, 40.5, 1.3, -3.45
PASSAGE, END = 0.62, 46.5
HATCH, BORE, TRUNK, TRUNK_FOOT, TRUNK_TOP = V((39.2, 0, 0)), 0.40, 0.46, 1.62, 9.38
UPPER, UPPER_FORE, UPPER_HALF, UPPER_HOLE = -0.50, 43.6, 1.7, 0.50
HULL = 5.85
DOOR = control.DOOR
LADDER = 39.50
HINGE, LID_BAKED = V((39.61, 0, 9.645)), V((-0.86, 0, 0.50))
z = lambda h: FLOOR + h
over = lambda y: AXIS + math.sqrt(HULL ** 2 - y ** 2)
COLOURS = {**control.COLOURS, "laminate": ((0.52, 0.53, 0.49), 0.4), "stainless": ((0.58, 0.58, 0.57), 0.3, 1.0), "tread": ((0.10, 0.105, 0.11), 0.7), "sign": ((0.6, 0.6, 0.56), 0.5), "blind": ((0.18, 0.19, 0.20), 0.6), "coaming": ((0.05, 0.05, 0.052), 0.55), "lid": ((0.05, 0.05, 0.052), 0.55), "lidsteel": ((0.5, 0.5, 0.49), 0.35), "lidbrass": ((0.5, 0.35, 0.14), 0.35), "lidrubber": ((0.02, 0.02, 0.02), 0.8)}
SIGNS = ("bridge", "control", "sonar", "radio", "captain", "executive", "electronics", "ladder", "watertight", "hatch", "blow", "air", "fire", "voltage", "phone", "lockers", "quiet", "stow", "drain", "frame38", "frame40", "frame43", "frame46", "breathing", "lamp", "first", "notice", "valve", "fan", "bus", "ventilation", "escape")


def sign(name, u, v, wide=0.24, proud=0.0):
    k = SIGNS.index(name)
    x, y = (k % 2) / 2, 1 - (k // 2 + 1) / 16
    f.box("stainless", (u, v, proud + 0.0015), (wide + 0.010, wide / 4 + 0.010, 0.003), 0.001, 1)
    f.quad("sign", (u, v, proud + 0.0035), wide, wide / 4, (x + 0.002, y + 0.001, x + 0.498, y + 0.0615))
    for s in SIDES:
        f.screw("steel", u + s * (wide / 2 + 0.001), v, proud + 0.0032, 0.0032)


def facing_wall(way, at, a, b):
    """a frame on a wall that looks along `way`, with u running from `a` to `b` and v up from the deck"""
    right = V({"fore": (0, 1, 0), "aft": (0, -1, 0), "port": (-1, 0, 0), "starboard": (1, 0, 0)}[way])
    origin = V((at, (a + b) / 2, FLOOR)) if way in ("fore", "aft") else V(((a + b) / 2, at, FLOOR))
    return f.wall(origin, right, UP)


def panelled(half, tall=TALL, gap=None, low=0.0):
    """laminate boards in stainless trim over a dark kick strip; `gap` is a doorway's (u0, u1, v0, v1)"""
    def slab(mat, u0, u1, v0, v1, thick=0.05, proud=0.0):
        if u1 - u0 > 0.004 and v1 - v0 > 0.004:
            f.box(mat, ((u0 + u1) / 2, (v0 + v1) / 2, proud - thick / 2), (u1 - u0, v1 - v0, thick), 0.003, 1)

    def pieces(v0, v1):
        if gap is None or v1 <= gap[2] or v0 >= gap[3]:
            return [(-half, half, v0, v1)]
        out = [(-half, gap[0], v0, v1), (gap[1], half, v0, v1)]
        if v0 < gap[2]:
            out.append((gap[0], gap[1], v0, gap[2]))
        if v1 > gap[3]:
            out.append((gap[0], gap[1], gap[3], v1))
        return out

    for u0, u1, v0, v1 in pieces(low, tall):
        slab("laminate", u0, u1, v0, v1)
    for u0, u1, v0, v1 in pieces(low, low + 0.11):
        slab("dark", u0, u1, v0, v1, 0.02, 0.010)
    for u0, u1, v0, v1 in pieces(low + 0.985, low + 1.015):
        slab("stainless", u0, u1, v0, v1, 0.012, 0.007)
    count = max(round(2 * half / 0.92), 1)
    for k in range(count + 1):
        u = -half + 2 * half * k / count
        if gap and gap[0] - 0.08 < u < gap[1] + 0.08:
            continue
        slab("stainless", max(u - 0.016, -half), min(u + 0.016, half), low + 0.11, tall, 0.010, 0.005)
        for v in np.arange(low + 0.3, tall - 0.1, 0.42):
            f.screw("steel", min(max(u, -half + 0.012), half - 0.012), v, 0.005, 0.0045)


def lamp(x, y, high, long=0.62):
    with f.turned((x, y, high)):
        f.box("steel", (0, 0, 0.02), (long + 0.08, 0.19, 0.07), 0.015, 2)
        f.box("lamp", (0, 0, -0.016), (long, 0.135, 0.03), 0.012, 2)
        for u in np.linspace(-long * 0.4, long * 0.4, 5):
            f.tube("steel", [V((u, -0.082, -0.01)), V((u, -0.06, -0.042)), V((u, 0.06, -0.042)), V((u, 0.082, -0.01))], 0.003, 5)


def caged_lamp(u, v):
    """a round bulkhead lamp behind its guard"""
    f.lathe("steel", (u, v, 0), (u, v, 0.045), [(0.088, 0), (0.088, 0.4), (0.076, 0.9), (0.066, 1), (0.062, 0.8)], 28)
    f.lathe("lamp", (u, v, 0.030), (u, v, 0.078), [(0.062, 0), (0.060, 0.4), (0.044, 0.8), (0.002, 1)], 24)
    for t in np.linspace(0, math.pi, 3, endpoint=False):
        c, s = math.cos(t), math.sin(t)
        f.tube("steel", [(u + c * q, v + s * q, h) for q, h in ((-0.080, 0.035), (-0.066, 0.070), (-0.030, 0.092), (0, 0.096), (0.030, 0.092), (0.066, 0.070), (0.080, 0.035))], 0.0035, 6)
    f.torus("steel", (u, v, 0.072), (0, 0, 1), 0.064, 0.0035, 28, 6)


def valve(p, way, r, mat):
    """a stop valve with its handwheel standing off along `way`"""
    p, way = V(p), V(way).normalized()
    f.lathe("brass", p, p + way * 0.10, [(0.030, 0), (0.032, 0.35), (0.018, 0.6), (0.012, 1)], 16)
    hub = p + way * 0.105
    f.torus(mat, hub, way, r, 0.0075, 28, 8)
    side = way.orthogonal().normalized()
    for k in range(3):
        spoke = Matrix.Rotation(k * math.tau / 3, 3, way) @ side
        f.tube(mat, [hub, hub + spoke * r], 0.005, 6)
    f.rod("steel", hub - way * 0.01, hub + way * 0.012, 0.010, 10)


def extinguisher(u, v):
    f.lathe("red", (u, v - 0.25, 0.095), (u, v + 0.27, 0.095), [(0.045, 0), (0.070, 0.05), (0.070, 0.82), (0.045, 0.94), (0.024, 1)], 28)
    f.rod("brass", (u, v + 0.27, 0.095), (u, v + 0.33, 0.095), 0.022, 14)
    f.box("steel", (u + 0.035, v + 0.345, 0.095), (0.13, 0.014, 0.024), 0.004, 1)
    f.cable("rubber", [(u - 0.02, v + 0.30, 0.105), (u - 0.10, v + 0.25, 0.135), (u - 0.10, v, 0.145), (u - 0.09, v - 0.18, 0.135)], 0.011, 8, 10)
    for h in (-0.12, 0.13):
        f.torus("steel", (u, v + h, 0.095), (0, 1, 0), 0.0725, 0.005, 32, 6)
        f.box("steel", (u, v + h, 0.012), (0.10, 0.03, 0.024), 0.003, 1)


def battle_lantern(u, v):
    f.box("yellow", (u, v, 0.08), (0.17, 0.15, 0.15), 0.02, 4)
    f.lathe("yellow", (u, v, 0.15), (u, v, 0.20), [(0.062, 0), (0.078, 0.8), (0.078, 1), (0.066, 0.7), (0.002, 0.4)], 28)
    f.lathe("glass", (u, v, 0.170), (u, v, 0.188), [(0.068, 0), (0.040, 0.8), (0.001, 1)], 28)
    f.tube("steel", f.curve([(u - 0.09, v, 0.09), (u - 0.08, v + 0.11, 0.09), (u, v + 0.13, 0.09), (u + 0.08, v + 0.11, 0.09), (u + 0.09, v, 0.09)], 6), 0.005, 8)


def switchbox(u, v, w, h, deep=0.12, mat="grey", lever=True):
    """a breaker box with its throw handle, lamps and conduit running up"""
    f.box(mat, (u, v, deep / 2), (w, h, deep), 0.010, 2)
    f.box(mat, (u, v, deep + 0.004), (w - 0.03, h - 0.03, 0.010), 0.004, 2)
    for s in SIDES:
        for t in SIDES:
            f.hexbolt("steel", u + s * (w / 2 - 0.028), v + t * (h / 2 - 0.028), deep + 0.008, 0.006)
    if lever:
        f.rod("steel", (u + w * 0.5, v, deep * 0.5), (u + w * 0.5 + 0.03, v, deep * 0.5), 0.016, 12)
        f.box("red", (u + w * 0.5 + 0.028, v + 0.05, deep * 0.5), (0.014, 0.12, 0.022), 0.005, 2)
    for k, colour in enumerate(("litGreen", "litRed")):
        f.lathe("steel", (u - 0.02 + 0.04 * k, v + h * 0.25, deep + 0.008), (u - 0.02 + 0.04 * k, v + h * 0.25, deep + 0.014), [(0.013, 0), (0.012, 1)], 14)
        f.lathe(colour, (u - 0.02 + 0.04 * k, v + h * 0.25, deep + 0.012), (u - 0.02 + 0.04 * k, v + h * 0.25, deep + 0.026), [(0.0095, 0), (0.008, 0.7), (0.001, 1)], 14)
    for k in range(max(int(w / 0.11), 1)):
        x = u - w / 2 + 0.05 + 0.10 * k
        f.rod("steel", (x, v + h / 2, deep * 0.45), (x, v + h / 2 + 0.03, deep * 0.45), 0.017, 6)
        f.tube("cable", [(x, v + h / 2 + 0.02, deep * 0.45), (x, v + h / 2 + 0.10, 0.03), (x, TALL, 0.03)], 0.011, 8)


def breathing_manifold(u, v):
    """the row of couplings where the crew plug in their air masks"""
    f.rod("blue", (u - 0.22, v, 0.05), (u + 0.22, v, 0.05), 0.022, 16)
    f.tube("blue", [(u + 0.16, v, 0.05), (u + 0.16, TALL, 0.05)], 0.012, 10)
    for k in range(4):
        x = u - 0.165 + 0.11 * k
        f.rod("brass", (x, v, 0.05), (x, v - 0.075, 0.06), 0.012, 12)
        f.lathe("steel", (x, v - 0.07, 0.06), (x, v - 0.115, 0.064), [(0.017, 0), (0.019, 0.3), (0.019, 0.8), (0.014, 1)], 16)
    sign("breathing", u, v + 0.075, 0.26)


def ladder_way(foot, head, breadth_=0.38):
    for s in SIDES:
        f.tube("stainless", [V((LADDER, s * breadth_ / 2, foot)), V((LADDER, s * breadth_ / 2, head))], 0.019, 14)
    for h in np.arange(foot + 0.28, head - 0.05, 0.30):
        f.rod("stainless", (LADDER, -breadth_ / 2, h), (LADDER, breadth_ / 2, h), 0.0145, 14)
        for k in range(9):
            y = -0.13 + 0.0325 * k
            f.torus("tread", (LADDER, y, h), (0, 1, 0), 0.0150, 0.0016, 10, 4)


def round_wall(mat, r, rows, sides=56):
    """the inside of an upright tube"""
    around = [(math.cos(k * math.tau / sides), math.sin(k * math.tau / sides)) for k in range(sides)]
    sheet(mat, [[HATCH + V((r * c, r * s, h)) for c, s in around] for h in rows], HATCH + UP * (rows[0] + rows[-1]) / 2, flip=True, closed=True)


def washer(mat, inner, outer, h, up, sides=56):
    a = [(math.cos(k * math.tau / sides), math.sin(k * math.tau / sides)) for k in range(sides)]
    rows = [[HATCH + V((r * c, r * s, h)) for c, s in a] for r in (inner, outer)]
    sheet(mat, rows, HATCH + UP * (h + (-1 if up else 1)), closed=True)


def on_the_trunk(degrees, h):
    """a frame on the trunk's wall looking at its axis; 0 is forward and 90 to port"""
    a = math.radians(degrees)
    out = V((math.cos(a), math.sin(a), 0))
    return f.wall(HATCH + out * TRUNK + UP * h, UP.cross(-out), UP)


def trunk():
    """the wet-painted tube down through the sail, from the bridge hatch to the pressure hull"""
    round_wall("liner", TRUNK, [TRUNK_FOOT, *np.arange(2.4, TRUNK_TOP, 0.8), TRUNK_TOP])
    round_wall("steel", 0.345, [TRUNK_TOP, 9.55])
    washer("frame", 0.345, TRUNK + 0.01, TRUNK_TOP, False)
    round_wall("frame", BORE, [over(BORE) - 0.10, TRUNK_FOOT])
    washer("frame", BORE, TRUNK + 0.01, TRUNK_FOOT, True)
    f.torus("rubber", HATCH + UP * (TRUNK_TOP + 0.02), UP, 0.348, 0.008, 56, 8)
    for k in range(20):
        a = math.tau * (k + 0.5) / 20
        at = HATCH + V((0.430 * math.cos(a), 0.430 * math.sin(a), TRUNK_FOOT))
        f.rod("steel", at, at + UP * 0.018, 0.012, 6, 0.002)
    for h in np.arange(2.45, TRUNK_TOP - 0.2, 0.98):
        f.torus("frame", HATCH + UP * h, UP, TRUNK - 0.004, 0.017, 56, 8)
    ladder_way(-3.0, 9.22)
    for h in np.arange(2.2, 9.2, 1.4):
        for s in SIDES:
            f.rod("stainless", (LADDER, s * 0.19, h), (HATCH.x + math.sqrt(TRUNK ** 2 - 0.19 ** 2), s * 0.19, h), 0.012, 10)
    for h in (8.45, 6.45, 4.45, 2.75):
        with on_the_trunk(128, h):
            f.box("steel", (0, 0, 0.006), (0.19, 0.19, 0.02), 0.006, 1)
            caged_lamp(0, 0)
    run = lambda degrees, r, mat, off: f.tube(mat, [HATCH + V((math.cos(math.radians(degrees)), math.sin(math.radians(degrees)), 0)) * (TRUNK - off) + UP * h for h in np.linspace(TRUNK_FOOT, TRUNK_TOP, 14)], r, 10)
    for degrees, r, mat, off in ((58, 0.020, "blue", 0.030), (67, 0.013, "steel", 0.022), (74, 0.013, "steel", 0.022), (-62, 0.024, "pipe", 0.034), (-74, 0.011, "cable", 0.018), (-79, 0.009, "cable", 0.016), (-84, 0.011, "cable", 0.018), (-89, 0.008, "cable", 0.015), (-94, 0.010, "cable", 0.017)):
        run(degrees, r, mat, off)
    for h in np.arange(2.0, 9.2, 0.62):
        with on_the_trunk(-84, h):
            f.box("steel", (0.0, 0, 0.026), (0.21, 0.020, 0.006), 0.002, 1)
        for degrees in (58, -62):
            with on_the_trunk(degrees, h + 0.2):
                f.box("steel", (0, 0, 0.028), (0.062, 0.022, 0.056), 0.004, 1)
    for degrees, h, mat in ((58, 3.6, "blue"), (-62, 5.3, "green"), (58, 7.4, "red")):
        way = -V((math.cos(math.radians(degrees)), math.sin(math.radians(degrees)), 0))
        valve(HATCH - way * (TRUNK - 0.03) + UP * h, way.lerp(V((0, 0, -1)), 0.35), 0.042, mat)
    for degrees, h, name in ((165, 7.9, "hatch"), (165, 2.15, "watertight"), (-125, 5.9, "drain"), (170, 5.2, "ladder")):
        with on_the_trunk(degrees, h):
            sign(name, 0, 0, 0.20, 0.012)
    with on_the_trunk(-128, 7.75):
        f.box("grey", (0, 0, 0.032), (0.13, 0.20, 0.05), 0.010, 2)
        with f.wall((0, -0.005, 0.058), (0, 1, 0), (-1, 0, 0)):
            handset("plastic", 0.8)
        f.coil("plastic", [(0, -0.07, 0.075), (0.02, -0.30, 0.04), (0.05, -0.32, 0.03), (0.05, -0.08, 0.04)], turns=36)


def hull_hatch():
    """the pressure hull's own hatch, its thick lid latched back to port"""
    foot = over(BORE) - 0.10
    rim = [[HATCH + V((r * math.cos(k * math.tau / 56), r * math.sin(k * math.tau / 56), h)) for k in range(56)] for r, h in ((BORE, foot), (BORE + 0.095, foot), (BORE + 0.095, foot + 0.22))]
    sheet("frame", rim, HATCH + UP * (foot + 0.5), closed=True)
    for k in range(10):
        a = math.tau * (k + 0.5) / 10
        at = HATCH + V(((BORE + 0.048) * math.cos(a), (BORE + 0.048) * math.sin(a), foot))
        f.rod("steel", at - UP * 0.022, at, 0.013, 6, 0.002)
    hinge = V((HATCH.x, BORE + 0.125, foot - 0.02))
    for s in SIDES:
        f.box("frame", hinge + V((s * 0.13, 0.0, 0.03)), (0.045, 0.09, 0.12), 0.010, 2)
        f.box("frame", hinge + V((s * 0.13, 0.03, -0.10)), (0.045, 0.05, 0.22), 0.010, 2)
    f.rod("steel", hinge + V((-0.19, 0, 0)), hinge + V((0.19, 0, 0)), 0.017, 16)
    c = hinge + V((0, 0.035, -0.48))
    f.lathe("liner", c + V((0, 0.060, 0)), c + V((0, -0.045, 0)), [(0.38, 0), (0.425, 0.12), (0.425, 0.72), (0.405, 0.80), (0.395, 0.80), (0.385, 1), (0.02, 1.0)], 56)
    f.torus("rubber", c + V((0, -0.030, 0)), (0, 1, 0), 0.410, 0.009, 56, 8)
    with f.wall(c + V((0, -0.047, 0)), (1, 0, 0), UP):
        f.lathe("steel", (0, 0, 0), (0, 0, 0.045), [(0.050, 0), (0.046, 0.6), (0.030, 1)], 24)
        f.torus("brass", (0, 0, 0.062), (0, 0, 1), 0.135, 0.0115, 44, 10)
        for k in range(4):
            a = math.tau * k / 4 + 0.4
            f.tube("brass", [(0.02 * math.cos(a), 0.02 * math.sin(a), 0.045), (0.135 * math.cos(a), 0.135 * math.sin(a), 0.062)], 0.009, 8)
        for k in range(6):
            a = math.tau * (k + 0.5) / 6
            p, q = V((0.055 * math.cos(a), 0.055 * math.sin(a), 0.018)), V((0.360 * math.cos(a), 0.360 * math.sin(a), 0.018))
            f.rod("steel", p, q, 0.013, 12)
            f.box("steel", q * 0.93 + V((0, 0, 0.001)), (0.055, 0.055, 0.034), 0.008, 2)
    f.tube("steel", [c + V((0.10, -0.03, -0.41)), c + V((0.10, 0.10, -0.43)), V((HATCH.x + 0.10, 1.12, c.z - 0.43))], 0.009, 8)


def bridge_hatch():
    """the bridge's own hatch: its coaming, and the lid baked standing clear of it"""
    rows = [[HATCH + V((r * math.cos(k * math.tau / 56), r * math.sin(k * math.tau / 56), h)) for k in range(56)] for r, h in ((0.345, 9.54), (0.345, 9.622), (0.352, 9.630), (0.376, 9.630), (0.386, 9.620), (0.386, 9.54))]
    sheet("coaming", rows[:2], HATCH + UP * 9.58, flip=True, closed=True)
    sheet("coaming", rows[1:5], HATCH + UP * 9.0, closed=True)
    sheet("coaming", rows[4:], HATCH + UP * 9.58, closed=True)
    for s in SIDES:
        f.box("coaming", (HINGE.x + 0.015, s * 0.10, 9.595), (0.06, 0.035, 0.115), 0.008, 2)
    for a in (110, 180, 250):
        p = HATCH + V((0.405 * math.cos(math.radians(a)), 0.405 * math.sin(math.radians(a)), 9.60))
        f.box("coaming", p, (0.05, 0.05, 0.05), 0.008, 2)
    c = HATCH + LID_BAKED + UP * 9.636
    f.lathe("lid", c, c + UP * 0.05, [(0.340, 0), (0.384, 0), (0.390, 0.12), (0.390, 0.55), (0.365, 0.80), (0.20, 1.0), (0.001, 1.0)], 56)
    f.torus("lidrubber", c, UP, 0.363, 0.008, 56, 8)
    f.lathe("lid", c + UP * 0.004, c - UP * 0.028, [(0.330, 0), (0.330, 0.7), (0.318, 1), (0.001, 1)], 56)
    h = HINGE + LID_BAKED
    f.rod("lidsteel", h + V((0, -0.15, 0)), h + V((0, 0.15, 0)), 0.014, 16)
    for s in SIDES:
        f.box("lid", h + V((-0.055, s * 0.055, 0.012)), (0.13, 0.045, 0.036), 0.008, 2)
    f.tube("lidsteel", [c + V((-0.26, -0.07, 0.036)), c + V((-0.26, -0.07, 0.085)), c + V((-0.26, 0.07, 0.085)), c + V((-0.26, 0.07, 0.036))], 0.009, 10)
    below = c - UP * 0.028
    f.lathe("lidsteel", below, below - UP * 0.075, [(0.045, 0), (0.040, 0.3), (0.018, 0.5), (0.016, 1)], 20)
    f.torus("lidbrass", below - UP * 0.070, UP, 0.115, 0.010, 40, 10)
    for k in range(4):
        a = math.tau * k / 4 + 0.4
        f.tube("lidbrass", [below + V((0, 0, -0.062)), below + V((0.115 * math.cos(a), 0.115 * math.sin(a), -0.070))], 0.007, 8)
    for k in range(3):
        a = math.tau * k / 3 + math.pi
        way = V((math.cos(a), math.sin(a), 0))
        f.rod("lidsteel", below + way * 0.04 - UP * 0.012, below + way * 0.315 - UP * 0.012, 0.011, 12)
        f.box("lidsteel", below + way * 0.24 - UP * 0.010, (0.045, 0.045, 0.026), 0.006, 2)


def blinds():
    """stand in for the tub and the control room while the light is baked"""
    tub = [[V((x, y, h)) for x, y in ((38.0, -0.66), (39.9, -0.66), (39.9, 0.66), (38.0, 0.66))] for h in (9.55, 10.8)]
    sheet("blind", tub, (38.95, 0, 10.0), flip=True, closed=True)
    plate("blind", [(38.0, -0.66), (39.9, -0.66), (39.9, 0.66), (38.0, 0.66)], 9.545, [circle(HATCH.x, 0, 0.36, 56)])
    f.box("blind", (control.FORE - 0.25, DOOR[0], z(DOOR[3] / 2)), (0.02, DOOR[1] + 0.9, DOOR[3] + 0.9), 0.001, 1)


def cabinet(u, w, tall):
    """an electronics rack of drawers behind lifting handles"""
    f.box("desk", (u, tall / 2, 0.24), (w - 0.006, tall, 0.48), 0.010, 2)
    v = 0.10
    while v < tall - 0.10:
        h = min(R.choice((0.13, 0.18, 0.27, 0.36)), tall - 0.04 - v)
        if h < 0.10:
            break
        with f.wall((u, v + h / 2, 0.484), (1, 0, 0), (0, 1, 0)):
            style = R.randrange(4)
            if style == 0 and h > 0.15:
                control.bank(0, 0, w - 0.05, h - 0.012)
            else:
                control.panel(0, 0, w - 0.05, h - 0.012, R.choice(("bench", "desk", "bench", "grey")))
                if style == 1:
                    for k in range(int((h - 0.05) / 0.017)):
                        f.box("dark", (0.04, -h / 2 + 0.035 + 0.017 * k, 0.005), (w * 0.55, 0.008, 0.004), 0.001, 1)
                elif style == 2:
                    for k in range(6):
                        control.lampholder(-w * 0.28 + 0.045 * k, h * 0.12, R.choice(("litGreen", "litGreen", "litAmber", "litWhite")))
                    control.knob(w * 0.24, 0, 0.020)
                else:
                    f.box("dark", (-0.03, 0, 0.005), (w * 0.42, h * 0.5, 0.006), 0.003, 1)
                    control.toggle(w * 0.24, 0.0)
                    control.toggle(w * 0.31, 0.0)
            for s in SIDES:
                x, d = s * (w / 2 - 0.050), min(h * 0.32, 0.06)
                f.tube("stainless", [(x, -d, 0.004), (x, -d, 0.036), (x, d, 0.036), (x, d, 0.004)], 0.0055, 8)
        v += h


def upper_level():
    """the electronics flat under the crown of the hull, which the ladder passes through"""
    deck = [(AFT, -UPPER_HALF), (UPPER_FORE, -UPPER_HALF), (UPPER_FORE, UPPER_HALF), (AFT, UPPER_HALF)]
    plate("floor", deck, UPPER, [circle(HATCH.x, 0, UPPER_HOLE, 48)])
    ys = lambda a, b: np.linspace(a, b, 9)
    arch = lambda a, b, x0, x1: sheet("liner", [[V((x, y, over(y))) for x in (x0, x1)] for y in ys(a, b)], (41, 0, 0), flip=True)
    arch(-UPPER_HALF, -0.52, AFT, UPPER_FORE)
    arch(0.52, UPPER_HALF, AFT, UPPER_FORE)
    arch(-0.52, 0.52, 39.74, UPPER_FORE)
    plate("liner", [(AFT, -0.54), (39.76, -0.54), (39.76, 0.54), (AFT, 0.54)], over(0.52), [circle(HATCH.x, 0, BORE + 0.05, 48)], up=False)
    for side in SIDES:
        with f.wall((0, side * UPPER_HALF, UPPER), (side, 0, 0), UP):
            f.box("liner", (side * (AFT + UPPER_FORE) / 2, 0.85, -0.02), (UPPER_FORE - AFT, 1.72, 0.04), 0.002, 1)
    for x, way in ((AFT, 1), (UPPER_FORE, -1)):
        f.box("liner", (x - way * 0.02, 0, (UPPER + 1.47) / 2), (0.04, 2 * UPPER_HALF, 1.47 - UPPER), 0.002, 1)
    for x in (39.80, 40.72, 41.64, 42.56, 43.48):
        crown = [V((x, y, over(y) - 0.045)) for y in np.linspace(-UPPER_HALF, UPPER_HALF, 19)]
        strip("frame", crown, 0.012, 0.09, lambda p: V((0, -p.y, AXIS - p.z)))
        f.tube("frame", [p + (V((0, 0, AXIS)) + AHEAD * p.x - p).normalized() * 0.055 for p in crown], 0.026, 8)
    round_wall("steel", UPPER_HOLE, [z(TALL), UPPER + 0.05])
    around = [V((HATCH.x + UPPER_HOLE * math.cos(t), UPPER_HOLE * math.sin(t), UPPER + 0.045)) for t in np.linspace(0, math.tau, 56, endpoint=False)]
    f.tube("yellow", around, 0.016, 10, closed=True)
    for s in SIDES:
        posts = [V((x, s * 0.60, UPPER)) for x in (38.80, 39.74)]
        for p in posts:
            f.tube("stainless", [p, p + UP * 0.92], 0.019, 12)
            f.lathe("steel", p, p + UP * 0.02, [(0.045, 0), (0.040, 1)], 16)
        for h in (0.48, 0.92):
            f.tube("stainless", [p + UP * h for p in posts], 0.017, 12)
    for side in SIDES:
        with f.wall((0, side * (UPPER_HALF - 0.01), UPPER), (side, 0, 0), UP):
            for k in range(6):
                cabinet(side * (40.30 + 0.60 * k), 0.60, 1.42)
            for k in range(5):
                u = side * (38.86 + 0.13 * k)
                f.tube(("pipe", "blue", "steel", "green", "pipe")[k], [(u, 0, 0.06), (u, 1.66, 0.06)], 0.018, 10)
                f.box("steel", (u, 0.50, 0.035), (0.055, 0.024, 0.06), 0.004, 1)
                f.box("steel", (u, 1.35, 0.035), (0.055, 0.024, 0.06), 0.004, 1)
                valve((u, 0.80 + 0.17 * (k % 2), 0.065), (0, 0, 1), 0.040, ("red", "blue", "green")[k % 3])
    with f.wall((UPPER_FORE - 0.02, 0, UPPER), (0, -1, 0), UP):
        for u in (-0.62, 0, 0.62):
            f.box("grey", (u, 0.75, 0.14), (0.58, 1.30, 0.28), 0.02, 2)
            f.lathe("dark", (u, 1.02, 0.28), (u, 1.02, 0.30), [(0.21, 0), (0.20, 1)], 40)
            for r in (0.06, 0.10, 0.14, 0.18):
                f.torus("steel", (u, 1.02, 0.315), (0, 0, 1), r, 0.004, 40, 6)
            for k in range(4):
                a = math.pi * k / 4
                f.rod("steel", (u - 0.19 * math.cos(a), 1.02 - 0.19 * math.sin(a), 0.309), (u + 0.19 * math.cos(a), 1.02 + 0.19 * math.sin(a), 0.309), 0.004, 6)
            sign("fan", u, 0.62, 0.22, 0.281)
    for y, h, r, mat in ((-0.42, 1.24, 0.045, "lagging"), (-0.28, 1.30, 0.022, "steel"), (0.30, 1.28, 0.034, "pipe"), (0.42, 1.24, 0.026, "blue"), (0.72, 1.17, 0.050, "lagging"), (-0.74, 1.17, 0.038, "pipe")):
        f.tube(mat, [V((x, y, h)) for x in (39.82, 41.0, 42.2, UPPER_FORE)], r, 12)
        for x in np.arange(40.1, UPPER_FORE, 0.92):
            f.lathe("steel", (x - 0.014, y, h), (x + 0.014, y, h), [(r + 0.006, 0), (r + 0.006, 1)], 14)
    for x in (40.75, 42.55):
        lamp(x, 0.0, 1.33, 0.70)
    lamp(39.32, 0.98, 0.98, 0.50)
    with f.wall((AFT, 0, UPPER), (0, 1, 0), UP):
        sign("electronics", 0, 1.45, 0.42, 0.004)
        for u in (-0.98, 0.98):
            switchbox_small(u, 0.86)


def switchbox_small(u, v):
    f.box("grey", (u, v, 0.05), (0.26, 0.36, 0.10), 0.010, 2)
    for r in range(4):
        for c in range(2):
            f.box("keys", (u - 0.05 + 0.10 * c, v - 0.10 + 0.07 * r, 0.104), (0.05, 0.030, 0.012), 0.003, 1)
    sign("bus", u, v + 0.145, 0.16, 0.101)


def decks():
    outline = [(AFT, STARBOARD), (FORE, STARBOARD), (FORE, -PASSAGE), (END, -PASSAGE), (END, PASSAGE), (FORE, PASSAGE), (FORE, PORT), (AFT, PORT)]
    plate("floor", outline, FLOOR + 0.002)
    plate("ceiling", outline, z(TALL), [circle(HATCH.x, 0, UPPER_HOLE, 48)], up=False)
    rim = lambda r: [HATCH + V((r * math.cos(k * math.tau / 56), r * math.sin(k * math.tau / 56), 0)) for k in range(56)]
    f.tube("yellow", [p + UP * (z(TALL) - 0.004) for p in rim(UPPER_HOLE + 0.012)], 0.018, 10, closed=True)
    f.box("tread", (39.16, 0, z(0.008)), (0.66, 0.70, 0.014), 0.004, 1)
    for x in np.arange(38.88, 39.46, 0.055):
        f.box("dark", (x, 0, z(0.017)), (0.018, 0.64, 0.006), 0.002, 1)
    x, y0, y1, v1 = control.FORE + 0.04, DOOR[0] - DOOR[1] / 2, DOOR[0] + DOOR[1] / 2, DOOR[3]
    f.box("steel", (x, DOOR[0], z(DOOR[2] / 2)), (0.10, DOOR[1] + 0.04, DOOR[2]), 0.012, 2)
    f.box("tread", (x, DOOR[0], z(DOOR[2] + 0.004)), (0.085, DOOR[1] - 0.06, 0.010), 0.003, 1)


def corners():
    """metal angles over the passage's outer corners, and the sign on the control room's side of the door"""
    for s in SIDES:
        f.box("stainless", (FORE + 0.034, s * (PASSAGE - 0.003), z(TALL / 2)), (0.084, 0.014, TALL), 0.003, 1)
        f.box("stainless", (FORE - 0.003, s * (PASSAGE + 0.034), z(TALL / 2)), (0.014, 0.084, TALL), 0.003, 1)


def ladder_foot():
    for s in SIDES:
        f.box("steel", (LADDER, s * 0.19, z(0.012)), (0.12, 0.09, 0.024), 0.006, 1)
        f.lathe("stainless", (LADDER, s * 0.19, z(0.02)), (LADDER, s * 0.19, z(0.09)), [(0.030, 0), (0.030, 0.8), (0.022, 1)], 18)
        for h in (z(TALL) + 0.03, UPPER - 0.03):
            f.rod("stainless", (LADDER, s * 0.19, h), (HATCH.x + math.sqrt(UPPER_HOLE ** 2 - 0.19 ** 2), s * 0.19, h), 0.012, 10)


def landing_walls():
    span = lambda a, b: abs(b - a) / 2
    middle = (STARBOARD + PORT) / 2
    at = lambda y: y - middle
    with facing_wall("fore", AFT, STARBOARD, PORT):
        half = span(STARBOARD, PORT)
        panelled(half, gap=(at(DOOR[0]) - DOOR[1] / 2, at(DOOR[0]) + DOOR[1] / 2, 0.0, DOOR[3]))
        with f.turned((at(DOOR[0]), (DOOR[2] + DOOR[3]) / 2, 0)):
            f.surround("frame", (0, 0, 0), DOOR[1] - 0.06, DOOR[3] - DOOR[2] - 0.06, 0.10, [(0.0, -0.040), (0.0, 0.026), (0.008, 0.034), (0.082, 0.034), (0.090, 0.026), (0.090, 0.0)], 10)
        sign("control", at(DOOR[0]), DOOR[3] + 0.14, 0.44, 0.004)
        switchbox(at(-1.72), 1.42, 0.46, 0.62)
        sign("bus", at(-1.72), 1.02, 0.24, 0.004)
        switchbox(at(-1.20), 1.52, 0.30, 0.42, 0.10, "bench")
        control.telephone_set(at(-1.20), 1.05)
        sign("phone", at(-1.20), 1.235, 0.15, 0.062)
        extinguisher(at(-1.72), 0.52)
        sign("fire", at(-1.98), 0.95, 0.20, 0.004)
        breathing_manifold(at(0.86), 1.72)
        sign("frame38", at(0.0), 2.24, 0.26, 0.004)
        for k, mat in enumerate(("pipe", "steel", "blue", "steel")):
            u = at(-0.86 + 0.10 * k)
            f.tube(mat, [(u, 0, 0.05), (u, TALL, 0.05)], 0.016, 10)
            for v in (0.35, 1.15, 1.95):
                f.box("steel", (u, v, 0.03), (0.05, 0.022, 0.055), 0.005, 1)
            valve((u, 0.72 + 0.17 * (k % 2), 0.055), (0, 0, 1), 0.038, ("red", "green", "blue")[k % 3])
    with facing_wall("starboard", PORT, AFT, FORE):
        panelled(span(AFT, FORE))
        f.box("red", (-0.42, 1.10, 0.10), (0.62, 0.86, 0.20), 0.014, 2)
        f.box("red", (-0.42, 1.10, 0.206), (0.56, 0.80, 0.014), 0.006, 2)
        f.tube("steel", [(-0.18, 1.02, 0.212), (-0.18, 1.02, 0.245), (-0.18, 1.18, 0.245), (-0.18, 1.18, 0.212)], 0.007, 8)
        sign("lockers", -0.42, 1.36, 0.36, 0.214)
        for s in SIDES:
            f.box("steel", (-0.71, 1.10 + 0.28 * s, 0.206), (0.03, 0.09, 0.020), 0.005, 1)
        f.lathe("brass", (0.42, 1.70, 0), (0.42, 1.70, 0.04), [(0.12, 0), (0.12, 0.7), (0.105, 1), (0.098, 0.7), (0.002, 0.65)], 40)
        with f.turned((0.42, 1.70, 0.028)):
            f.lathe("bone", (0, 0, 0), (0, 0, 0.002), [(0.098, 0), (0.098, 1)], 40)
            for k in range(12):
                a = math.tau * k / 12
                with f.turned((0.084 * math.sin(a), 0.084 * math.cos(a), 0.0025), "Z", -math.degrees(a)):
                    f.box("dark", (0, 0, 0), (0.005 if k % 3 else 0.009, 0.016, 0.001), 0.0003, 1)
            for a, long, wide in ((math.radians(312), 0.050, 0.008), (math.radians(145), 0.074, 0.005)):
                with f.turned((0, 0, 0.0045), "Z", -math.degrees(a)):
                    f.box("dark", (0, long / 2 - 0.008, 0), (wide, long + 0.016, 0.0014), 0.0004, 1)
            f.rod("brass", (0, 0, 0.002), (0, 0, 0.008), 0.006, 12)
        f.box("timber", (0.42, 1.20, 0.012), (0.66, 0.50, 0.024), 0.006, 1)
        f.box("bone", (0.42, 1.20, 0.022), (0.61, 0.45, 0.010), 0.002, 1)
        for x, y, w, h in ((0.24, 1.27, 0.16, 0.21), (0.44, 1.25, 0.15, 0.20), (0.62, 1.29, 0.14, 0.18), (0.30, 1.05, 0.18, 0.12), (0.55, 1.06, 0.20, 0.14)):
            with f.turned((x, y, 0.0285), "Z", R.uniform(-2.5, 2.5)):
                f.box("bone", (0, 0, 0), (w, h, 0.001), 0.0003, 1)
                f.box("dark", (0, h / 2 - 0.030, 0.0008), (w * 0.55, 0.006, 0.0004), 0.0001, 1)
                for k in range(int((h - 0.06) / 0.0105)):
                    long = w * R.uniform(0.45, 0.80)
                    f.box("dark", (long / 2 - w * 0.40, h / 2 - 0.047 - 0.0105 * k, 0.0008), (long, 0.0024, 0.0004), 0.0001, 1)
                f.lathe("red", (0, h / 2 - 0.012, 0), (0, h / 2 - 0.012, 0.010), [(0.005, 0), (0.003, 0.5), (0.005, 1)], 10)
        sign("notice", 0.42, 1.485, 0.24, 0.004)
    with facing_wall("port", STARBOARD, AFT, FORE):
        panelled(span(AFT, FORE))
        reel = -0.45
        f.lathe("red", (reel, 1.18, 0.03), (reel, 1.18, 0.20), [(0.30, 0), (0.30, 0.08), (0.10, 0.10), (0.10, 0.90), (0.30, 0.92), (0.30, 1), (0.02, 1)], 44)
        for k in range(5):
            f.torus("lagging", (reel, 1.18, 0.052 + 0.030 * k), (0, 0, 1), 0.245 + 0.010 * (k % 2), 0.0165, 44, 8)
        f.tube("lagging", f.curve([(reel + 0.255, 1.18, 0.11), (reel + 0.262, 0.95, 0.11), (reel + 0.25, 0.72, 0.09), (reel + 0.19, 0.60, 0.08)], 8), 0.0165, 10)
        f.lathe("brass", (reel + 0.19, 0.61, 0.08), (reel + 0.12, 0.44, 0.08), [(0.020, 0), (0.024, 0.2), (0.016, 0.5), (0.012, 0.9), (0.016, 1)], 18)
        f.lathe("steel", (reel, 1.18, 0.20), (reel, 1.18, 0.235), [(0.045, 0), (0.035, 1)], 18)
        sign("fire", reel, 1.62, 0.32, 0.004)
        breathing_manifold(reel - 0.05, 1.80)


def passage_door(u, name, leaf=0.68, hung=1):
    """a joiner door in its frame, with kick plate, vent, lever and name plate"""
    c, h = (u, 0.98, 0), 1.86
    f.surround("stainless", c, leaf + 0.02, h + 0.02, 0.05, [(0.0, 0.0), (0.0, 0.028), (0.006, 0.034), (0.052, 0.034), (0.058, 0.028), (0.058, 0.0)], 6)
    f.box("timber", (u, 0.98, 0.006), (leaf, h, 0.022), 0.004, 2)
    f.box("stainless", (u, 0.20, 0.018), (leaf - 0.05, 0.24, 0.003), 0.001, 1)
    f.box("dark", (u, 0.50, 0.018), (leaf * 0.62, 0.20, 0.004), 0.002, 1)
    for k in range(8):
        with f.turned((u, 0.42 + 0.023 * k, 0.022), "X", 32):
            f.box("stainless", (0, 0, 0), (leaf * 0.60, 0.018, 0.0025), 0.0008, 1)
    x = u + hung * (leaf / 2 - 0.065)
    f.box("stainless", (x, 1.02, 0.019), (0.045, 0.17, 0.004), 0.002, 1)
    f.rod("stainless", (x, 1.04, 0.018), (x, 1.04, 0.062), 0.010, 14)
    f.tube("stainless", [(x, 1.04, 0.060), (x - hung * 0.03, 1.04, 0.064), (x - hung * 0.115, 1.038, 0.060)], 0.0095, 12)
    f.lathe("brass", (x, 0.965, 0.020), (x, 0.965, 0.026), [(0.012, 0), (0.011, 1)], 16)
    for v in (0.30, 1.00, 1.70):
        f.rod("stainless", (u - hung * (leaf / 2 + 0.004), v - 0.05, 0.030), (u - hung * (leaf / 2 + 0.004), v + 0.05, 0.030), 0.008, 12)
    sign(name, u, 1.56, 0.34, 0.017)


def fore_walls():
    with facing_wall("aft", FORE, PASSAGE, PORT):
        panelled((PORT - PASSAGE) / 2)
        extinguisher(0.0, 0.62)
        sign("first", 0, 1.86, 0.28, 0.004)
        f.box("white", (0, 1.52, 0.07), (0.42, 0.34, 0.14), 0.014, 2)
        f.box("green", (0, 1.52, 0.141), (0.16, 0.045, 0.003), 0.001, 1)
        f.box("green", (0, 1.52, 0.141), (0.045, 0.16, 0.003), 0.001, 1)
        f.box("steel", (0.17, 1.52, 0.146), (0.03, 0.06, 0.014), 0.004, 1)
    with facing_wall("aft", FORE, STARBOARD, -PASSAGE):
        half = (-PASSAGE - STARBOARD) / 2
        panelled(half)
        passage_door(0.62, "sonar")
        for k in range(3):
            u = -1.04 + 0.44 * k
            f.box("desk", (u, 0.98, 0.20), (0.43, 1.84, 0.40), 0.010, 2)
            f.box("desk", (u, 0.98, 0.404), (0.39, 1.78, 0.016), 0.006, 2)
            for j in range(5):
                f.box("dark", (u, 1.62 + 0.026 * j, 0.413), (0.22, 0.008, 0.004), 0.001, 1)
            f.box("steel", (u + 0.15, 1.02, 0.418), (0.022, 0.12, 0.022), 0.006, 2)
            f.box("brass", (u + 0.15, 0.925, 0.424), (0.032, 0.036, 0.016), 0.004, 2)
            f.torus("steel", (u + 0.15, 0.952, 0.424), (0, 0, 1), 0.012, 0.003, 14, 6)
        sign("stow", -0.60, 2.02, 0.30, 0.004)


def corridor():
    middle, half = (FORE + END) / 2, (END - FORE) / 2
    for way, side, doors_ in (("starboard", PASSAGE, ((41.55, "captain"), (43.75, "radio"))), ("port", -PASSAGE, ((42.65, "executive"), (45.05, "electronics")))):
        turn = 1 if way == "starboard" else -1
        at = lambda x: turn * (x - middle)
        with facing_wall(way, side, FORE, END):
            panelled(half)
            for x, name in doors_:
                passage_door(at(x), name, hung=turn)
            rail = [(at(a), at(b)) for a, b in (((42.10, 43.22), (44.30, 46.30)) if turn > 0 else ((40.70, 42.15), (43.20, 44.55)))]
            for a, b in rail:
                f.tube("stainless", [(a, 0.93, 0.012), (a, 0.93, 0.065), (b, 0.93, 0.065), (b, 0.93, 0.012)], 0.016, 12)
            if turn > 0:
                extinguisher(at(42.70), 0.42)
                battle_lantern(at(44.62), 1.62)
                breathing_manifold(at(45.45), 1.72)
                sign("quiet", at(42.70), 1.52, 0.36, 0.004)
            else:
                battle_lantern(at(41.35), 1.62)
                switchbox(at(43.80), 1.50, 0.34, 0.44, 0.09)
                sign("voltage", at(43.80), 1.18, 0.24, 0.004)
                breathing_manifold(at(41.85), 1.72)
    with facing_wall("aft", END, -PASSAGE, PASSAGE):
        f.box("frame", (0, TALL / 2, -0.03), (2 * PASSAGE, TALL, 0.06), 0.002, 1)
        w, h, r, c = 0.66, 1.62, 0.24, (0, 1.05, 0)
        f.surround("steel", c, w + 0.04, h + 0.04, r, [(0, 0), (0, 0.075), (0.012, 0.082), (0.034, 0.082), (0.044, 0.070), (0.050, 0.0)], 10)
        f.surround("rubber", c, w, h, r, [(-0.010, 0.030), (0.0, 0.060), (0.018, 0.062), (0.022, 0.03)], 10)
        path = [(p.x + c[0], p.y + c[1]) for p, _ in f.rounded_path(w, h, r, 10)]
        f.prism("liner", path, 0.020, 0.058, 0.010, 2)
        for v in (0.55, 1.05, 1.55):
            f.box("liner", (0, v, 0.066), (w - 0.12, 0.055, 0.030), 0.010, 2)
        f.torus("steel", (0, 1.05, 0.150), (0, 0, 1), 0.15, 0.011, 44, 10)
        f.rod("steel", (0, 1.05, 0.06), (0, 1.05, 0.160), 0.020, 16)
        for k in range(4):
            a = math.tau * k / 4 + 0.3
            f.tube("steel", [(0, 1.05, 0.150), (0.15 * math.cos(a), 1.05 + 0.15 * math.sin(a), 0.150)], 0.008, 8)
        for v in (0.45, 1.05, 1.65):
            for s in SIDES:
                f.box("steel", (s * (w / 2 + 0.02), v, 0.094), (0.13, 0.034, 0.024), 0.007, 2)
                f.rod("steel", (s * (w / 2 + 0.05), v, 0.05), (s * (w / 2 + 0.05), v, 0.115), 0.015, 14)
        sign("watertight", 0, 1.97, 0.36, 0.004)
        sign("frame46", 0, 2.10, 0.26, 0.004)


def overhead():
    """pipes, ducting, cable and lamps under the passage ceiling"""
    long = [(-0.50, 2.32, 0.042, "lagging"), (-0.40, 2.35, 0.018, "steel"), (0.40, 2.34, 0.030, "pipe"), (0.49, 2.35, 0.020, "blue"), (0.55, 2.30, 0.024, "green")]
    for y, h, r, mat in long:
        f.tube(mat, [V((x, y, z(h))) for x in (40.0 if abs(y) < 0.53 else FORE, 42.0, 44.0, END)], r, 12)
        for x in np.arange(40.9, END, 1.05):
            f.lathe("steel", (x - 0.014, y, z(h)), (x + 0.014, y, z(h)), [(r + 0.006, 0), (r + 0.006, 1)], 14)
    for x, r, mat in ((40.30, 0.045, "pipe"), (40.18, 0.022, "blue"), (40.08, 0.030, "lagging"), (38.86, 0.040, "lagging"), (38.97, 0.020, "steel")):
        ends = (STARBOARD, PORT)
        gaps = [(ends[0], -0.56), (0.56, ends[1])] if x < 39.8 else [ends]
        for a, b in gaps:
            f.tube(mat, [V((x, y, z(2.33))) for y in np.linspace(a, b, 4)], r, 12)
            for y in np.arange(a + 0.3, b, 0.85):
                f.lathe("steel", (x, y - 0.014, z(2.33)), (x, y + 0.014, z(2.33)), [(r + 0.006, 0), (r + 0.006, 1)], 14)
    f.box("duct", (39.62, -2.12, z(2.27)), (0.34, 2.60, 0.24), 0.03, 2)
    for y in (-3.2, -2.5, -1.8, -1.1):
        f.box("duct", (39.62, y, z(2.27)), (0.38, 0.05, 0.28), 0.008, 1)
    for y in (-2.85, -1.45):
        f.box("dark", (39.62, y, z(2.146)), (0.24, 0.36, 0.012), 0.004, 1)
        for u in np.linspace(-0.14, 0.14, 7):
            f.box("steel", (39.62, y + u, z(2.138)), (0.22, 0.020, 0.010), 0.003, 1)
    for x in (41.45, 43.35, 45.25):
        lamp(x, 0.0, z(2.33))
    for y in (-0.95, -2.15, -3.05):
        with f.turned((39.24, y, z(2.32)), "Z", 90):
            lamp(0, 0, 0, 0.55)
    with f.turned((39.6, 0.93, z(2.32)), "Z", 0):
        lamp(0, 0, 0, 0.62)
    for y, x in ((-1.6, 40.30), (0.95, 40.08)):
        valve(V((x, y, z(2.31))), (0, 0, -1), 0.065, "red" if y < 0 else "blue")


def open_door():
    """the control room's door, latched back against the passage"""
    y, x0, w, h = DOOR[0] - DOOR[1] / 2 - 0.055, AFT + 0.05, DOOR[1] - 0.03, DOOR[3] - DOOR[2] - 0.05
    with f.wall((x0 + w / 2, y, z(DOOR[2] + 0.02 + h / 2)), (-1, 0, 0), UP):
        path = [(p.x, p.y) for p, _ in f.rounded_path(w, h, 0.10, 8)]
        f.prism("liner", path, -0.022, 0.022, 0.008, 2)
        f.surround("rubber", (0, 0, 0), w - 0.05, h - 0.05, 0.09, [(-0.006, 0.020), (0.0, 0.030), (0.010, 0.030), (0.014, 0.020)], 8)
        for v in (-0.55, 0.0, 0.55):
            f.box("liner", (0, v, 0.030), (w - 0.14, 0.045, 0.022), 0.007, 2)
        f.lathe("steel", (-w / 2 + 0.09, 0.10, 0.02), (-w / 2 + 0.09, 0.10, 0.07), [(0.028, 0), (0.022, 1)], 16)
        f.box("steel", (-w / 2 + 0.15, 0.10, 0.075), (0.19, 0.030, 0.020), 0.008, 2)
        sign("control", 0, 0.32, 0.36, 0.024)
        for v in (-0.62, 0.62):
            f.rod("steel", (w / 2 + 0.012, v - 0.07, 0.0), (w / 2 + 0.012, v + 0.07, 0.0), 0.016, 14)
    hook = V((x0 + w - 0.10, y, z(1.86)))
    f.tube("steel", [hook + V((0, -0.022, 0)), hook + V((0, -0.06, 0.012)), V((hook.x, STARBOARD + 0.04, hook.z + 0.012)), V((hook.x, STARBOARD, hook.z))], 0.008, 10)
    f.box("steel", (hook.x, STARBOARD + 0.006, hook.z), (0.07, 0.012, 0.07), 0.004, 1)


PARTS = (bridge_hatch, blinds, trunk, hull_hatch, upper_level, decks, corners, ladder_foot, landing_walls, fore_walls, corridor, overhead, open_door)
VIEWS = {
    "trunkdown": ((39.04, 0, 9.0), (39.30, 0, 2.0), 17), "trunkup": ((39.04, 0, 3.0), (39.25, 0, 9.5), 17), "trunk": ((39.04, 0, 6.2), (39.8, 0.35, 5.4), 17), "upper": ((39.04, 0, 0.75), (43.6, -0.25, 0.25), 18), "upperside": ((39.04, 0, 0.75), (40.4, 1.7, 0.2), 18),
    "landing": ((39.04, 0, -1.33), (42.0, 0.0, -1.7), 18), "turn": ((39.2, 0.1, -1.33), (39.5, -3.0, -1.6), 18), "door": ((39.5, -2.35, -1.33), (37.0, -2.55, -1.6), 18), "bridge": ((38.75, 0, 11.38), (39.3, 0, 9.6), 20), "hatchup": ((39.04, 0, 8.6), (39.12, 0, 9.6), 18), "racks": ((41.2, 0.2, 0.7), (41.9, -1.7, 0.2), 18), "back": ((39.4, -2.9, -1.33), (39.5, 1.0, -1.7), 18), "passage": ((40.7, 0, -1.33), (46.5, 0, -1.7), 20),
}


def picture_it(names):
    assemble("submarine-access", PARTS, COLOURS, {})
    use_gpu(48)
    scene = bpy.context.scene
    scene.view_settings.view_transform = "AgX"
    scene.world = bpy.data.worlds.new("sky")
    bpy.data.materials["lamp"].node_tree.nodes["Principled BSDF"].inputs["Emission Strength"].default_value = 14
    for name in names:
        look(f"sa-{name}", *VIEWS[name], (900, 600), 0.4)


if __name__ == "__main__":
    mode = sys.argv[sys.argv.index("--") + 1]
    if mode == "look":
        picture_it(sys.argv[sys.argv.index("--") + 2:] or list(VIEWS))
    else:
        room.walls = {}
        bake("submarine-access", PARTS, mode, {}, [], COLOURS, {}, samples=200, outdoors=("coaming", "lid", "lidsteel", "lidbrass", "lidrubber"))
