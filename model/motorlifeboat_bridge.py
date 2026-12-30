"""The motor lifeboat's enclosed bridge, the open bridge above it and the mast platform."""
from motorlifeboat_kit import *

FACE = (V((-1.86, 0, 3.42)), V((-1.34, 0, 4.00)))
RISE = (FACE[1] - FACE[0]).normalized()
STARBOARD_STATION, CENTRE, WAY_DOWN, PORT_STATION = (-1.10, -0.42), (-0.42, 0.06), (0.06, 0.66), (0.66, 1.10)
CELL = {"radar": (0, 0.5, 0.5, 1), "port": (0.5, 0.75, 1, 1), "starboard": (0.5, 0.5, 1, 0.75), "pilot": (0, 0.25, 0.5, 0.5), "depth": (0.5, 0.25, 1, 0.5), "radio": (0, 0, 0.5, 0.25), "chart": (0.5, 0, 1, 0.25)}


def corners(s):
    low = [V((x, s * y, z)) for x, y, z in ((BRIDGE_AFT, 1.32, HOUSE_TOP), (0.50, 1.30, HOUSE_TOP), (1.04, 0.80, 2.72), (1.20, 0, 2.79))]
    high = [V((x, s * y, z)) for x, y, z in ((BRIDGE_AFT, 1.26, EAVE), (0.66, 1.24, EAVE), (1.18, 0.78, EAVE), (1.36, 0, EAVE))]
    eaves = [V((x, s * y, z)) for x, y, z in ((BRIDGE_AFT, 1.36, EAVE + 0.02), (0.74, 1.35, EAVE + 0.02), (1.38, 0.88, EAVE + 0.02), (1.60, 0, EAVE + 0.035))]
    return low, high, eaves


def glazed(a, b, c, d, left, right, under, over):
    """a wall with one window that keeps its own margins, whatever the slant of the posts"""
    long, tall = (b - a).normalized(), None
    up = (c + d) / 2 - (a + b) / 2
    up = (up - long * up.dot(long)).normalized()
    p = [V(((q - a).dot(long), (q - a).dot(up))) for q in (a, b, c, d)]
    at = lambda u, v: p[0].lerp(p[3], v).lerp(p[1].lerp(p[2], v), u)
    wide, high = (b - a).length, p[3].y
    ring = [at(left / wide, under / high), at(1 - right / wide, under / high), at(1 - right / wide, 1 - over / high), at(left / wide, 1 - over / high)]
    quad_wall(a, b, c, d, [lambda: window([tuple(q) for q in ring], 0.06)])


def cabin():
    crest = V((CREST[0], 0, CREST[1]))
    for s in SIDES:
        low, high, eaves = corners(s)
        panes = [[(-1.17, 3.29), (-0.87, 3.29), (-0.89, 2.79), (-1.02, 2.79)], [(-0.74, 3.29), (-0.18, 3.29), (-0.18, 2.78), (-0.74, 2.78)], [(-0.07, 3.29), (0.545, 3.29), (0.445, 2.78), (-0.07, 2.78)]]
        along = (lambda x: 0.50 - x) if s > 0 else (lambda x: x - BRIDGE_AFT)
        holes = [lambda pane=pane, k=k: window([(along(x), z - HOUSE_TOP) for x, z in pane], 0.045 if k == 0 else 0.07) for k, pane in enumerate(panes)]
        quad_wall(*((low[1], low[0], high[0], high[1]) if s > 0 else (low[0], low[1], high[1], high[0])), holes)
        corner, front = ((low[2], low[1], high[1], high[2]), (low[3], low[2], high[2], high[3]))
        if s < 0:
            corner, front = ((b, a, d, c) for a, b, c, d in (corner, front))
        glazed(*corner, 0.075, 0.075, 0.075, 0.07)
        glazed(*front, 0.045 if s > 0 else 0.075, 0.075 if s > 0 else 0.045, 0.075, 0.07)
        bead(low[1], high[1])
        bead(low[2], high[2])
        bead(*low)
        bead(low[0], high[0])
        top = V((crest.x, s * 1.08, crest.z))
        under = [p - UP * 0.028 for p in eaves]
        sheet("plate", [eaves, under], (0, 0, EAVE))
        sheet("plate", [under, [p - UP * 0.002 for p in high]], (0, 0, 9))
        poly("plate", [top, eaves[2], eaves[3], crest], (0, 0, 0))
        poly("plate", [top, eaves[1], eaves[2]], (0, 0, 2))
        poly("plate", [top, eaves[0], eaves[1]], (0, 0, 2))
        bead(top, eaves[2])
        bead(top, eaves[1])
        bead(eaves[0], top)
        poly("plate", [eaves[0], V((BRIDGE_AFT, s * 1.10, 3.42)), V((BRIDGE_AFT, s * 1.10, HOUSE_TOP)), V((BRIDGE_AFT, s * 1.32, HOUSE_TOP))], (0, 0, 3))
        poly("plate", [eaves[0], top, V((BRIDGE_AFT, s * 1.10, 3.42))], (0, s * 0.5, 2.6))
        for a, b, c, d in ((corner[0], corner[1], corner[2], corner[3]), front):
            foot, tip = a.lerp(b, 0.5).lerp(c.lerp(d, 0.5), 0.045), a.lerp(b, 0.36).lerp(d.lerp(c, 0.36), 0.74)
            out = (b - a).cross(d - a).normalized()
            f.lathe("black", foot, foot + out * 0.045, [(0.022, 0), (0.022, 0.7), (0.014, 1)], 16)
            f.rod("black", foot + out * 0.036, foot.lerp(tip, 0.66) + out * 0.036, 0.0065, 8)
            f.box("black", foot.lerp(tip, 0.04) + out * 0.034, (0.03, 0.03, 0.02), 0.004, 1)
            strip("black", [foot.lerp(tip, 0.34) + out * 0.010, tip + out * 0.010], 0.012, 0.022, out, 0.003)
        nav = V((0.10, s * 1.22, 3.60))
        f.box("black", nav + V((0, 0, -0.03)), (0.24, 0.10, 0.12), 0.01, 2)
        f.box("black", nav + V((-0.10, s * 0.055, 0.0)), (0.04, 0.13, 0.17), 0.006, 2)
        f.lathe("navRed" if s > 0 else "navGreen", nav + V((0.0, s * 0.058, -0.035)), nav + V((0.0, s * 0.058, 0.055)), [(0.040, 0), (0.044, 0.2), (0.044, 0.8), (0.036, 1)], 20)
    middle_low, middle_high = V((1.20, 0, 2.79)), V((1.36, 0, EAVE))
    f.rod("plate", middle_low + V((0.004, 0, 0)), middle_high + V((0.004, 0, 0)), 0.030, 14)
    deck_, roof = 1.42, 3.335
    inner = [V((x, y)) for x, y in ((-1.24, 1.27), (0.48, 1.25), (1.02, 0.76), (1.15, 0), (1.02, -0.76), (0.48, -1.25), (-1.24, -1.27))]
    flat("lining", [V((p.x + (0.12 if p.x > 0 else 0), p.y * 0.965)) for p in inner], roof, up=False)
    f.box("grip", (-0.33, 0, deck_), (1.86, 2.5, 0.02), 0.004, 1)
    for s in SIDES:
        poly("lining", [(-1.24, s * 1.275, deck_), (0.6, s * 1.265, deck_), (0.6, s * 1.265, HOUSE_TOP), (-1.24, s * 1.275, HOUSE_TOP)], (0, s * 9, 2))
    poly("lining", [(-1.24, 1.28, deck_), (-1.24, -1.28, deck_), (-1.24, -1.24, roof), (-1.24, 1.24, roof)], (-9, 0, 2))
    with f.wall((-1.24, 0.36, 2.38), (0, 1, 0), UP):
        dogged_hatch(0.56, 1.5, 0.10)
    with f.wall((0, 1.18, 0), FORE, UP):
        f.prism("console", [(0.66, 2.60), (0.40, 2.30), (0.40, 2.18), (0.55, 1.42), (0.66, 1.42)], 0.0, 2.36, 0.018, 3)
    with f.wall((0, 0.74, 0), FORE, UP):
        f.prism("console", [(1.02, 2.66), (0.64, 2.60), (0.64, 1.42), (1.02, 1.42)], 0.0, 1.48, 0.012, 2)
    slope, lift = V((0.32, 0, 0.36)).normalized(), V((0.40, 0, 2.30))
    with f.wall(lift, (0, -1, 0), slope):
        for u, v, w, h, cell in ((-0.06, 0.24, 0.42, 0.30, "radar"), (-0.66, 0.31, 0.26, 0.14, "depth"), (-0.66, 0.13, 0.26, 0.14, "pilot"), (0.42, 0.28, 0.22, 0.17, "radio"), (0.80, 0.28, 0.26, 0.13, "port"), (0.80, 0.12, 0.26, 0.13, "starboard")):
            display(u, v, w, h, cell)
        for k in range(8):
            button(0.33 + 0.045 * k, 0.09, "white", 0.010)
    for s in SIDES:
        seat = V((-0.28, s * 0.52, 2.06))
        f.lathe("steel", (seat.x, seat.y, deck_), seat - UP * 0.055, [(0.15, 0), (0.15, 0.03), (0.06, 0.06), (0.055, 1)], 24)
        cushioned(seat, 0.50)
        cushioned(V((-1.05, s * 0.86, 1.95)), 0.42)


def cushioned(seat, wide):
    f.box("vinyl", seat, (0.48, wide, 0.13), 0.05, 4)
    with f.turned(seat + V((-0.24, 0, 0.36)), "Y", -9):
        f.box("vinyl", (0, 0, 0), (0.11, wide * 0.96, 0.62), 0.05, 4)
        f.box("vinyl", (0.01, 0, 0.36), (0.10, wide * 0.55, 0.16), 0.045, 4)
    for s in SIDES:
        f.box("vinyl", seat + V((-0.02, s * (wide / 2 + 0.03), 0.20)), (0.32, 0.055, 0.05), 0.02, 2)
        f.rod("steel", seat + V((-0.14, s * (wide / 2 + 0.03), -0.02)), seat + V((-0.14, s * (wide / 2 + 0.03), 0.19)), 0.013, 10)
        f.rod("steel", seat + V((-0.14, s * (wide / 2 + 0.043), -0.02)), seat + V((-0.14, s * (wide / 2 - 0.04), -0.02)), 0.013, 10)


def display(u, v, w, h, cell, deep=0.028):
    f.box("black", (u, v, deep / 2), (w, h, deep), 0.010, 2)
    keys = 0.17 * w
    f.quad("display", (u - keys / 2, v, deep + 0.0012), w * 0.93 - keys, h * 0.80, CELL[cell])
    for k in range(5):
        f.box("steel", (u + w / 2 - keys * 0.52, v + h * (0.30 - 0.15 * k), deep), (keys * 0.55, h * 0.075, 0.006), 0.001, 1)


def button(u, v, mat, r=0.013):
    f.lathe("steel", (u, v, 0), (u, v, 0.006), [(r * 1.35, 0), (r * 1.35, 0.6), (r * 1.1, 1)], 16)
    f.lathe(mat, (u, v, 0.004), (u, v, 0.018), [(r, 0), (r, 0.6), (r * 0.6, 1)], 16)


def rudder_dial(u, v, r=0.052):
    f.box("black", (u, v, 0.010), (r * 2.5, r * 2.5, 0.022), 0.008, 2)
    f.lathe("dial", (u, v, 0.020), (u, v, 0.024), [(r, 0), (r, 1)], 36)
    for k in range(-4, 5):
        a = math.radians(-90 + 26 * k)
        out = V((math.cos(a), math.sin(a), 0))
        f.rod("black", V((u, v, 0.0244)) + out * r * (0.70 if k % 2 else 0.60), V((u, v, 0.0244)) + out * r * 0.90, 0.0014, 5)
    f.rod("needle", (u, v + r * 0.25, 0.027), (u, v - r * 0.82, 0.027), 0.0016, 6)
    f.lathe("black", (u, v, 0.022), (u, v, 0.031), [(0.007, 0), (0.005, 1)], 12)


def tachometer(u, v, r=0.043):
    f.lathe("black", (u, v, 0), (u, v, 0.016), [(r * 1.18, 0), (r * 1.18, 0.7), (r * 1.05, 1)], 32)
    f.lathe("dial", (u, v, 0.015), (u, v, 0.0175), [(r * 0.92, 0), (r * 0.92, 1)], 32)
    f.box("black", (u, v + 0.004, 0.018), (r * 1.1, r * 0.42, 0.002), 0.0008, 1)


def throttles(u, v):
    for k, name in ((-1, "throttleport"), (1, "throttlestar")):
        for d in (-0.024, 0.024):
            with f.wall((u + k * 0.052 + d, v, 0.0), (0, 1, 0), (0, 0, 1)):
                f.prism("alloy", [(0.105 * math.cos(a), 0.092 * math.sin(a)) for a in np.linspace(0, math.pi, 22)], -0.011, 0.011, 0.005, 2)
        f.box("alloy", (u + k * 0.052, v, 0.010), (0.092, 0.225, 0.022), 0.006, 2)
        base, knob = V((u + k * 0.052, v, 0.02)), V((u + k * 0.052, v + 0.01, 0.142))
        moves = LEVERS.setdefault(name, f.at @ base) == f.at @ base
        f.rod("steel", base, knob, 0.0055, 10)
        f.lathe(name if moves else "red", knob - UP * 0.010, knob + UP * 0.034, [(0.010, 0), (0.022, 0.2), (0.025, 0.5), (0.020, 0.82), (0.003, 1)], 24)


LEVERS, WHEEL = {}, {}


def consoles():
    """two steering stations and a console between them, with the hatch down to the cabin beside it"""
    shape = [(FACE[0].x, SOLE), (FACE[0].x, FACE[0].z), (FACE[1].x, FACE[1].z), (-1.22, 4.015), (CREST[0], CREST[1] + 0.005), (-1.10, 3.77), (-1.28, 3.40), (-1.28, SOLE)]
    for (a, b), mat in ((STARBOARD_STATION, "alloy"), (CENTRE, "alloy"), (PORT_STATION, "alloy")):
        with f.wall((0, b, 0), FORE, UP):
            f.prism(mat, shape, 0.002, b - a - 0.002, 0.006, 2)
    facing = lambda y: f.wall((FACE[0].x, y, FACE[0].z), (0, -1, 0), RISE)
    long = (FACE[1] - FACE[0]).length
    for a, b in (STARBOARD_STATION, CENTRE, PORT_STATION):
        with facing(b):
            f.box("console", ((b - a) / 2, long / 2, 0.004), (b - a - 0.05, long - 0.05, 0.014), 0.006, 2)
            for u in (0.045, b - a - 0.045):
                for v in np.linspace(0.05, long - 0.05, 6):
                    f.screw("steel", u, v, 0.011, 0.005)
    with facing(STARBOARD_STATION[1]):
        with f.turned((0, 0, 0.011)):
            f.box("console", (0.24, 0.645, 0.025), (0.40, 0.20, 0.05), 0.02, 4)
            f.surround("steel", (0.24, 0.645, 0.052), 0.37, 0.17, 0.03, [(-0.008, 0), (-0.008, 0.006), (0.008, 0.006), (0.008, 0)])
            f.quad("lexan", (0.24, 0.645, 0.056), 0.36, 0.16)
            f.quad("display", (0.27, 0.645, 0.0515), 0.17, 0.09, CELL["radio"])
            display(0.205, 0.465, 0.20, 0.115, "pilot")
            display(0.415, 0.465, 0.15, 0.115, "depth")
            rudder_dial(0.575, 0.60)
            f.box("black", (0.575, 0.465, 0.006), (0.12, 0.085, 0.014), 0.004, 2)
            for k in range(4):
                for j in (0, 1):
                    button(0.535 + 0.027 * k, 0.447 + 0.034 * j, "red" if (k + j) % 3 == 0 else "white", 0.0065)
            for u in (0.545, 0.605):
                button(u, 0.360, "green", 0.014)
                button(u, 0.310, "red", 0.014)
            for k in range(7):
                f.box("white", (0.07, 0.18 + 0.045 * k, 0.007), (0.020, 0.028, 0.018), 0.003, 1)
            f.lathe("steel", (0.07, 0.53, 0), (0.07, 0.53, 0.012), [(0.02, 0), (0.02, 0.5), (0.014, 1)], 16)
            throttles(0.575, 0.150)
            helm = V((0.27, 0.235, 0.0))
            f.lathe("black", helm, helm + UP * 0.085, [(0.085, 0), (0.080, 0.35), (0.045, 0.6), (0.036, 1)], 32)
            f.rod("steel", helm + UP * 0.08, helm + UP * 0.150, 0.016, 16)
            hub = helm + UP * 0.150
            WHEEL["wheel"] = f.at @ hub, (f.at.to_3x3() @ UP).normalized()
            f.torus("wheel", hub + UP * 0.012, (0, 0, 1), 0.232, 0.0135, 84, 14)
            f.lathe("wheel", hub - UP * 0.016, hub + UP * 0.040, [(0.034, 0), (0.038, 0.2), (0.038, 0.7), (0.028, 0.9), (0.012, 1)], 32)
            for k in range(5):
                a = math.tau * k / 5 + math.pi / 2
                out = V((math.cos(a), math.sin(a), 0))
                f.tube("wheel", [hub + out * 0.028 + UP * 0.006, hub + out * 0.12 + UP * 0.004, hub + out * 0.226 + UP * 0.012], 0.0088, 12)
    compass = V((-1.26, -0.66, 4.015))
    f.lathe("polish", compass, compass + UP * 0.19, [(0.075, 0), (0.078, 0.10), (0.066, 0.18), (0.070, 0.40), (0.069, 0.62), (0.058, 0.80), (0.036, 0.94), (0.003, 1)], 40)
    with f.wall(compass + V((-0.062, 0, 0.115)), (0, -1, 0), (0.25, 0, 1)):
        f.lathe("black", (0, 0, 0), (0, 0, 0.018), [(0.034, 0), (0.034, 0.6), (0.030, 1)], 28)
        f.lathe("dial", (0, 0, 0.016), (0, 0, 0.0185), [(0.026, 0), (0.026, 1)], 28)
    with facing(CENTRE[1]):
        with f.turned((0, 0, 0.011)):
            display(0.24, 0.60, 0.40, 0.29, "radar", 0.04)
            display(0.285, 0.355, 0.27, 0.135, "port")
            display(0.285, 0.205, 0.27, 0.135, "starboard")
            for k, mat in enumerate(("red", "amber", "red", "white")):
                button(0.055, 0.40 - 0.036 * k, mat, 0.008)
            for v in (0.40, 0.31):
                f.lathe("steel", (0.110, v, 0), (0.110, v, 0.018), [(0.017, 0), (0.017, 0.6), (0.012, 1)], 16)
                f.tube("red", [V((0.110 + 0.024 * math.cos(a), v + 0.013 * math.sin(a), 0.026)) for a in np.linspace(0, math.tau, 14, endpoint=False)], 0.005, 8, closed=True)
            for u, mat in ((0.055, "white"), (0.115, "black")):
                f.box(mat, (u, 0.205, 0.020), (0.045, 0.082, 0.032), 0.012, 4)
                f.cable("cable", [(u, 0.165, 0.016), (u + 0.004, 0.10, 0.030), (u + 0.02, 0.045, 0.020), (u + 0.05, 0.03, 0.004)], 0.0045, 6, 6)
            for u in (0.14, 0.34):
                f.box("black", (u, 0.072, 0.012), (0.13, 0.10, 0.022), 0.006, 2)
                for k in range(6):
                    f.box("console", (u, 0.036 + 0.0145 * k, 0.0235), (0.10, 0.005, 0.003), 0.001, 1)
    with facing(PORT_STATION[1]):
        with f.turned((0, 0, 0.011)):
            tachometer(0.115, 0.66)
            tachometer(0.275, 0.66)
            rudder_dial(0.10, 0.50)
            button(0.195, 0.59, "steel", 0.012)
            for u in (0.24, 0.31):
                button(u, 0.50, "green", 0.014)
                button(u, 0.45, "red", 0.014)
            f.box("black", (0.10, 0.375, 0.006), (0.13, 0.08, 0.014), 0.004, 2)
            for k in range(4):
                button(0.055 + 0.030 * k, 0.375, "white" if k else "red", 0.0065)
            throttles(0.255, 0.245)
            f.lathe("black", (0.10, 0.22, 0), (0.10, 0.22, 0.05), [(0.028, 0), (0.024, 0.4), (0.010, 0.6), (0.010, 1)], 18)
            f.lathe("black", (0.10, 0.22, 0.045), (0.10, 0.22, 0.10), [(0.012, 0), (0.017, 0.3), (0.017, 0.8), (0.010, 1)], 18)
    a, b = WAY_DOWN
    door = -1.40
    poly("plate", [(door, a, SOLE), (door, b, SOLE), (door + 0.20, b, 3.90), (door + 0.20, a, 3.90)], (9, 0, 3))
    poly("plate", [(door + 0.20, a, 3.90), (door + 0.20, b, 3.90), (CREST[0], b, CREST[1] + 0.004), (CREST[0], a, CREST[1] + 0.004)], (0, 0, 0))
    tilt = V((0.20, 0, 1.24)).normalized()
    with f.wall(V((door + 0.095, (a + b) / 2, 3.26)), (0, -1, 0), tilt):
        dogged_hatch(0.50, 1.02, 0.09)
        f.lathe("seal", (0, 0.27, 0.036), (0, 0.27, 0.046), [(0.095, 0), (0.095, 1)], 28)
        f.lathe("glass", (0, 0.27, 0.044), (0, 0.27, 0.049), [(0.080, 0), (0.080, 1)], 28)
    for s in SIDES:
        low, high = V((-1.672, s * 1.098, 3.585)), V((-1.360, s * 1.098, 3.925))
        out = V((0, s, 0))
        handrail([low, low + out * 0.062, high + out * 0.062, high], 0.016, bend=0.045)
        for p in (low, high):
            f.lathe("weld", p, p + out * 0.016, [(0.031, 0), (0.031, 0.45), (0.021, 0.8), (0.016, 1)], 20)
    windscreen()


def windscreen():
    """clear panels standing in an arc across the roof, each joint stayed by a gusset"""
    roof = lambda x: CREST[1] - 0.196 * (x - CREST[0])
    ring = [V((x, y, 0)) for x, y in ((-0.86, 0.98), (-0.66, 0.52), (-0.60, 0.0), (-0.66, -0.52), (-0.86, -0.98))]
    foot = [V((p.x, p.y, roof(p.x) + 0.012)) for p in ring]
    head = [V((p.x - 0.09, p.y * 0.99, roof(p.x) + 0.35)) for p in ring]
    for a, b, c, d in zip(foot, foot[1:], head[1:], head):
        out = (b - a).cross(d - a).normalized()
        out = out if out.x > 0 else -out
        for way in (1, -1):
            poly("lexan", [p + out * 0.004 * way for p in (a, b, c, d)], (a + c) / 2 - out * way)
        f.tube("alloy", [d, d.lerp(c, 0.5), c], 0.008, 8)
        f.tube("alloy", [a, a.lerp(b, 0.5), b], 0.012, 8)
    for a, d in zip(foot, head):
        front = V((a.x + 0.21, a.y, roof(a.x + 0.21)))
        with f.wall((0, a.y, 0), FORE, UP):
            shape = [(a.x, a.z), (front.x, front.z), (front.x - 0.02, front.z + 0.02), (d.x + 0.018, d.z), (d.x, d.z)]
            hole = [(a.x + 0.012 + 0.0, a.z + 0.035), (a.x + 0.135, a.z + 0.012), (d.x + 0.045, d.z - 0.10), (d.x + 0.036, d.z - 0.10)]
            for z, way in ((0.005, True), (-0.005, False)):
                plate("alloy", shape, z, [hole], up=way)
        f.tube("alloy", [front, front.lerp(d, 0.5), d], 0.0075, 8)


def helm_chair(x, y):
    base = V((x, y, SOLE))
    f.lathe("alloy", base, base + UP * 0.79, [(0.17, 0), (0.17, 0.018), (0.075, 0.05), (0.068, 0.5), (0.060, 0.52), (0.060, 1)], 32)
    f.lathe("steel", base + UP * 0.36, base + UP * 0.42, [(0.078, 0), (0.085, 0.3), (0.085, 0.7), (0.078, 1)], 28)
    seat = base + UP * 0.80
    f.box("alloy", seat, (0.46, 0.47, 0.025), 0.008, 2)
    f.box("vinyl", seat + UP * 0.06, (0.46, 0.48, 0.10), 0.040, 4)
    with f.turned(seat + V((-0.25, 0, 0.42)), "Y", -10):
        f.box("alloy", (-0.045, 0, -0.03), (0.018, 0.44, 0.70), 0.007, 2)
        f.box("vinyl", (0.01, 0, 0.0), (0.085, 0.45, 0.66), 0.038, 4)
        for s in SIDES:
            f.box("vinyl", (0.05, s * 0.21, -0.02), (0.13, 0.055, 0.50), 0.025, 4)
    for s in SIDES:
        f.tube("tube", f.curve([seat + V((-0.20, s * 0.265, 0.20)), seat + V((0.05, s * 0.265, 0.21)), seat + V((0.18, s * 0.265, 0.16)), seat + V((0.20, s * 0.258, 0.02)), seat + V((0.19, s * 0.215, 0.0))], 6), 0.014, 10)
        strap = [seat + V((-0.18, s * 0.20, 0.125)), seat + V((0.0, s * 0.13, 0.135)), seat + V((0.10, s * 0.05, 0.128))]
        strip("black", strap, 0.045, 0.004, UP, 0.001)
    f.tube("tube", [base + V((0.13, -0.17, 0.30)), base + V((0.27, -0.17, 0.27)), base + V((0.27, 0.17, 0.27)), base + V((0.13, 0.17, 0.30))], 0.014, 10)
    for s in SIDES:
        f.rod("tube", base + V((0.04, 0, 0.32)), base + V((0.14, s * 0.17, 0.30)), 0.012, 10)


def jump_seat(x, y):
    base = V((x, y, SOLE))
    f.box("alloy", base + V((-0.10, 0, 0.44)), (0.05, 0.36, 0.86), 0.012, 2)
    f.box("vinyl", base + V((-0.05, 0, 0.66)), (0.06, 0.34, 0.36), 0.025, 4)
    f.box("vinyl", base + V((-0.045, 0, 0.27)), (0.07, 0.34, 0.30), 0.025, 4)
    f.box("alloy", base + V((-0.08, 0, 0.012)), (0.16, 0.36, 0.024), 0.006, 2)


def ring_buoy(x, s):
    centre = V((x, s * 1.355, 3.14))
    radius, r = 0.295, 0.068
    f.torus("orange", centre, PORT, radius, r, 64, 16)
    for k in range(4):
        a = math.tau * (k + 0.5) / 4
        out, on = V((math.cos(a), 0, math.sin(a))), V((-math.sin(a), 0, math.cos(a)))
        for w in (-0.016, 0.0, 0.016):
            f.tube("white", [centre + out * radius + on * w * 1.6 + (out * math.cos(b) + PORT * math.sin(b)) * (r + 0.0025) for b in np.linspace(0, math.tau, 18, endpoint=False)], 0.0145, 6, closed=True)
    grab = [centre + (V((math.cos(a), 0, math.sin(a)))) * (radius + r + 0.012 + 0.035 * abs(math.sin(2 * a + math.pi / 2 + math.pi / 2))) for a in np.linspace(0, math.tau, 48, endpoint=False)]
    f.tube("rope", grab, 0.0065, 6, closed=True)
    f.box("alloy", centre - PORT * s * 0.075 + UP * 0.02, (0.74, 0.012, 0.055), 0.004, 1)
    f.box("alloy", centre - PORT * s * 0.075, (0.055, 0.018, 0.74), 0.004, 1)
    for way in SIDES:
        f.tube("alloy", [centre + V((0, -s * 0.075, way * 0.36)), centre + V((0, s * 0.02, way * 0.385)), centre + V((0, s * 0.075, way * 0.36))], 0.010, 8)


def marker_light(x, s):
    """the floating light thrown with the ring buoy, stowed lens down in its bracket and tied to the ring"""
    y, head = s * 1.375, 3.17
    at = V((x, y, head))
    f.lathe("orange", at, at - UP * 0.21, [(0.001, 0), (0.030, 0), (0.040, 0.04), (0.040, 0.52), (0.066, 0.60), (0.066, 0.90), (0.058, 1), (0.001, 1)], 32)
    f.lathe("white", at - UP * 0.208, at - UP * 0.226, [(0.046, 0), (0.046, 1), (0.001, 1)], 28)
    f.lathe("radar", at - UP * 0.224, at - UP * 0.315, [(0.040, 0), (0.040, 0.50), (0.034, 0.78), (0.020, 0.95), (0.001, 1)], 28)
    f.torus("polish", at + UP * 0.016, FORE, 0.018, 0.004, 20, 8)
    f.box("alloy", (x, s * 1.312, 3.06), (0.050, 0.010, 0.26), 0.003, 1)
    for z in (3.14, 3.075):
        f.torus("alloy", (x, y, z), UP, 0.043, 0.006, 32, 8)
        f.rod("alloy", (x, s * 1.312, z), (x, y - s * 0.040, z), 0.008, 10)
    f.torus("alloy", (x, s * 1.285, 3.14), FORE, 0.018, 0.007, 20, 8)
    f.rod("alloy", (x, s * 1.285 + s * 0.015, 3.14), (x, s * 1.312, 3.14), 0.010, 10)
    f.tube("rope", f.curve([V((x, y, head + 0.030)), V((x - 0.05, y + s * 0.01, head + 0.02)), V((x - 0.13, y + s * 0.01, head - 0.13)), V((-2.62 + 0.40, s * 1.375, 3.10)), V((-2.62 + 0.372, s * 1.360, 3.16))], 8), 0.0055, 6)


def open_bridge():
    aft, fore, wide = HOUSE_AFT, BRIDGE_AFT, 1.32
    poly("deck", [(aft, wide, SOLE + 0.012), (fore + 0.5, wide, SOLE + 0.012), (fore + 0.5, -wide, SOLE + 0.012), (aft, -wide, SOLE + 0.012)], (-3, 0, 0))
    for s in SIDES:
        for a, b in ((-4.10, -3.42), (-3.36, -2.66), (-2.60, -1.92)):
            middle = (a + b) / 2, s * 0.63
            corners_ = tidy(rounded([(a, s * 0.03, 0.04), (b, s * 0.03, 0.04), (b, s * 1.23, 0.04), (a, s * 1.23, 0.04)], 4))
            f.prism("grip", [(p.x, p.y) for p in corners_], SOLE + 0.011, SOLE + 0.017, 0.0, 1)
        f.box("alloy", ((aft + fore) / 2, s * (wide - 0.012), SOLE + 0.045), (fore - aft, 0.022, 0.09), 0.006, 2)
        line = lambda h: [(fore + 0.02, s * 1.285, h), (aft + 0.06, s * 1.285, h)]
        handrail([(fore + 0.11, s * 1.285, 3.440), (fore + 0.11, s * 1.285, 3.62), (aft + 0.05, s * 1.285, 3.62), (aft + 0.05, s * 0.42, 3.62), (aft + 0.05, s * 0.42, SOLE + 0.02)], 0.020, [(fore + 0.11, s * 1.285, 3.446), (aft + 0.05, s * 0.42, SOLE + 0.012)], bend=0.12)
        for h in (3.14,):
            handrail([*line(h)[:1], (aft + 0.05, s * 1.285, h), (aft + 0.05, s * 0.42, h)], 0.015, bend=0.12)
        for x in (-2.32, -3.55):
            post((x, s * 1.285, SOLE + 0.012), (x, s * 1.285, 3.62), 0.017)
        post((aft + 0.05, s * 0.92, SOLE + 0.012), (aft + 0.05, s * 0.92, 3.62), 0.017)
        for x in (-3.8, -2.9, -2.1):
            dee((x, s * 1.285, 3.60))
        ring_buoy(-2.62, s)
        f.rod("tube", (-3.20, s * 1.395, 2.545), (-1.98, s * 1.395, 2.545), 0.014, 12)
        f.lathe("polish", (-1.98, s * 1.395, 2.545), (-1.80, s * 1.395, 2.535), [(0.016, 0), (0.017, 0.5), (0.010, 0.8), (0.003, 1)], 12)
        f.tube("polish", [V((-1.92, s * 1.395, 2.54)), V((-1.87, s * 1.395, 2.49)), V((-1.91, s * 1.395, 2.465))], 0.007, 8)
        for x in (-3.05, -2.15):
            f.box("alloy", (x, s * 1.365, 2.545), (0.04, 0.08, 0.05), 0.006, 2)
        marker_light(-2.03, s)
        helm_chair(-2.62, s * 0.76)
    for y in (0.48, 0.98):
        jump_seat(-3.62, y)
    for s in SIDES:
        a, b = V((aft - 0.92, s * 0.29, sheer(-5) + 0.01)), V((aft + 0.03, s * 0.29, SOLE - 0.01))
        with f.wall((0, s * 0.29, 0), FORE, UP):
            f.prism("alloy", [(a.x, a.z), (a.x + 0.14, a.z), (b.x, b.z - 0.16), (b.x, b.z)], -0.006, 0.006, 0.002, 1)
        handrail([(a.x + 0.06, a.y + s * 0.03, a.z), (a.x + 0.03, a.y + s * 0.03, a.z + 0.72), (aft + 0.03, a.y + s * 0.10, 3.52)], 0.016, [(a.x + 0.06, a.y + s * 0.03, a.z)])
    for k in range(1, 6):
        t = k / 6
        x, z = lerp(aft - 0.85, aft - 0.02, t), lerp(sheer(-5), SOLE, t)
        f.box("alloy", (x, 0, z - 0.012), (0.19, 0.576, 0.024), 0.004, 1)
        f.box("grip", (x, 0, z + 0.002), (0.165, 0.52, 0.006), 0.002, 1)


def mast():
    aft, fore, low, high, wide = (PLATFORM[k] for k in ("aft", "fore", "low", "high", "wide"))
    bottom = [V((x, y, low)) for x, y in ((aft, wide), (fore, wide), (fore, -wide), (aft, -wide))]
    top = [V((x, y, high)) for x, y in ((aft, wide - 0.07), (fore - 0.05, wide - 0.07), (fore - 0.05, -wide + 0.07), (aft, -wide + 0.07))]
    middle = (-3.5, 0, 4.78)
    sheet("plate", [bottom, top], middle, closed=True)
    poly("plate", bottom, middle)
    poly("plate", top, middle)
    bead(*bottom, bottom[0])
    bead(*top, top[0])
    for s in SIDES:
        for foot, head, r in (((-3.02, 1.285, SOLE + 0.012), (-2.98, 0.98, low), 0.036), ((aft + 0.05, 0.42, SOLE + 0.012), (aft + 0.16, 0.42, low), 0.032)):
            foot, head = V((foot[0], s * foot[1], foot[2])), V((head[0], s * head[1], head[2]))
            f.rod("tube", foot, head, r, 20, 0.002)
            for p, d in ((foot, 1), (foot.lerp(head, 0.52), 1), (head, -1)):
                f.lathe("alloy", p - UP * 0.010 * d, p + UP * 0.016 * d, [(r * 1.9, 0), (r * 1.9, 0.7), (r * 1.2, 1)], 22)
        lamp_box((aft + 0.10, s * 0.86, high + 0.09), (-1, s * 0.15, -0.35), 0.062)
    lamp_box((fore - 0.02, 0.62, high + 0.09), (1, 0, -0.18), 0.070)
    lamp_box((aft + 0.22, -0.22, high + 0.10), (-1, 0, -0.30), 0.058)
    blue = V((fore - 0.24, 0.52, high))
    f.lathe("black", blue, blue + UP * 0.05, [(0.085, 0), (0.085, 0.8), (0.075, 1)], 28)
    f.lathe("bluelamp", blue + UP * 0.045, blue + UP * 0.19, [(0.072, 0), (0.074, 0.3), (0.070, 0.7), (0.048, 0.92), (0.004, 1)], 32)
    speaker = V((fore - 0.10, 0.22, high + 0.11))
    f.lathe("white", speaker - FORE * 0.10, speaker + FORE * 0.11, [(0.040, 0), (0.042, 0.35), (0.055, 0.62), (0.105, 1)], 28)
    f.lathe("black", speaker + FORE * 0.02, speaker + FORE * 0.104, [(0.020, 0), (0.101, 1)], 28)
    f.box("white", speaker - UP * 0.07 - FORE * 0.03, (0.05, 0.05, 0.08), 0.008, 2)
    drum = V((-3.30, -0.12, high))
    f.box("white", drum + UP * 0.103, (0.34, 0.27, 0.214), 0.06, 4)
    f.lathe("white", drum + UP * 0.20, drum + UP * 0.31, [(0.085, 0), (0.080, 0.5), (0.062, 0.8), (0.055, 1)], 28)
    f.box("radar", drum + UP * 0.345, (0.115, 1.22, 0.082), 0.030, 4)
    f.box("letters", drum + UP * 0.345 + FORE * 0.0575, (0.004, 0.30, 0.030), 0.001, 1)
    horn = V((-3.68, -0.55, high + 0.13))
    for d, long in ((0.0, 0.34), (0.11, 0.26)):
        a = horn + PORT * d
        f.lathe("bronze", a, a + FORE * long, [(0.028, 0), (0.026, 0.12), (0.013, 0.2), (0.016, 0.7), (0.030, 0.9), (0.052, 1)], 24)
    f.box("alloy", horn + V((0.03, 0.055, -0.07)), (0.07, 0.18, 0.12), 0.010, 2)
    gps = V((-3.95, -0.80, high))
    f.rod("white", gps, gps + UP * 0.34, 0.013, 12)
    f.lathe("white", gps + UP * 0.33, gps + UP * 0.42, [(0.020, 0), (0.052, 0.25), (0.056, 0.55), (0.040, 0.85), (0.004, 1)], 28)
    f.box("white", (-3.92, 0.50, high + 0.14), (0.20, 0.26, 0.28), 0.016, 2)
    for k in range(3):
        f.cable("cable", [(-3.92, 0.45 + 0.05 * k, high + 0.02), (-4.05, 0.30 + 0.03 * k, high + 0.03), (-4.17, 0.05 + 0.012 * k, high + 0.05), (-4.20, 0.012 * k - 0.01, high + 0.5)], 0.007, 6, 6)
    foot, head = V((aft + 0.07, 0, high)), V((aft + 0.07, 0, 6.82))
    f.box("alloy", (foot + head) / 2, (0.085, 0.075, (head - foot).length), 0.014, 2)
    with f.wall((0, 0, 0), FORE, UP):
        f.prism("alloy", [(aft + 0.10, high), (aft + 0.56, high), (aft + 0.10, high + 0.20)], -0.006, 0.006, 0.002, 1)
        f.prism("alloy", [(aft + 0.03, high - 0.30), (aft - 0.03, high - 0.30), (aft - 0.03, high + 0.22), (aft + 0.03, high + 0.30)], -0.03, 0.03, 0.004, 1)

    def nav(z, way, glow, wide_=0.058):
        p = V((foot.x + way * 0.13, 0, z))
        f.box("alloy", p + V((-way * 0.03, 0, -0.062)), (0.20, 0.13, 0.010), 0.003, 1)
        f.lathe("black", p - UP * 0.055, p - UP * 0.030, [(wide_, 0), (wide_, 1)], 22)
        f.lathe(glow, p - UP * 0.032, p + UP * 0.034, [(wide_ * 0.86, 0), (wide_ * 0.92, 0.5), (wide_ * 0.86, 1)], 22)
        f.lathe("black", p + UP * 0.032, p + UP * 0.056, [(wide_, 0), (wide_, 0.6), (wide_ * 0.7, 1)], 22)
        f.box("black", p - V((way * 0.048, 0, 0)), (0.016, 0.11, 0.11), 0.004, 1)
    nav(6.66, 1, "lamp")
    nav(5.66, 1, "lamp")
    nav(6.54, -1, "amber")
    nav(5.54, -1, "amber")
    nav(5.40, -1, "lamp")
    tip = head + V((0.04, 0, 0))
    f.lathe("black", tip, tip + UP * 0.04, [(0.05, 0), (0.05, 1)], 20)
    f.lathe("lamp", tip + UP * 0.038, tip + UP * 0.11, [(0.042, 0), (0.045, 0.5), (0.042, 1)], 20)
    f.lathe("black", tip + UP * 0.108, tip + UP * 0.14, [(0.05, 0), (0.05, 0.6), (0.03, 1)], 20)
    search = V((foot.x - 0.16, 0.16, 6.10))
    f.box("alloy", (foot.x - 0.10, 0.10, 5.91), (0.24, 0.26, 0.012), 0.004, 1)
    f.lathe("white", search - UP * 0.186, search - UP * 0.07, [(0.055, 0), (0.055, 0.5), (0.040, 0.7), (0.040, 1)], 24)
    f.lathe("white", search - FORE * 0.10, search + FORE * 0.12, [(0.060, 0), (0.088, 0.12), (0.092, 0.6), (0.095, 1)], 30)
    f.lathe("lamp", search + FORE * 0.112, search + FORE * 0.126, [(0.084, 0), (0.080, 1)], 30)
    gaff = V((foot.x - 0.62, 0, 6.18))
    f.rod("tube", (foot.x, 0, 5.62), gaff, 0.013, 12)
    f.rod("tube", (foot.x, 0, 6.14), gaff + V((0.02, 0, -0.03)), 0.007, 8)
    yard = V((foot.x - 0.20, 0, 7.52))
    f.tube("tube", [V((foot.x, 0, 6.70)), V((foot.x - 0.20, 0, 6.66)), V((foot.x - 0.20, 0, 7.0)), yard], 0.016, 12)
    f.rod("tube", (foot.x + 0.02, 0, 6.80), (foot.x - 0.20, 0, 7.16), 0.012, 10)
    f.lathe("bronze", yard - UP * 0.05, yard + UP * 0.06, [(0.045, 0), (0.050, 0.5), (0.030, 1)], 20)
    for x, y in ((0.20, 0), (-0.20, 0), (0, 0.20), (0, -0.20)):
        p = yard + V((x, y, 0))
        f.rod("tube", yard, p, 0.010, 10)
        f.rod("white", p - UP * 0.45, p + UP * 0.46, 0.006, 8)
    f.rod("white", yard, yard + UP * 0.46, 0.006, 8)
    whips = ((V((-3.82, 1.33, 2.72)), V((-3.90, 1.36, 8.50)), 0.020, 0.005), (V((-3.02, -1.33, 3.10)), V((-3.04, -1.34, 6.15)), 0.014, 0.004), (V((-4.06, -0.42, 4.95)), V((-4.10, -0.42, 7.30)), 0.013, 0.004))
    for a, b, r, r1 in whips:
        f.rod("white", a, b, r, 12, 0.002, r1)
        f.lathe("black", a - UP * 0.02, a + UP * 0.16, [(r * 1.6, 0), (r * 1.7, 0.6), (r * 1.1, 1)], 16)
    for a, z in ((whips[0][0], 3.62), (whips[0][0], SOLE + 0.10), (whips[1][0], 3.62)):
        f.box("alloy", (a.x, a.y * 0.982, z), (0.05, 0.10, 0.035), 0.006, 1)
    f.rod("wire", (foot.x, 0.03, 5.0), (-5.6, 0.0, sheer(-5.6) + 0.70), 0.004, 6)
