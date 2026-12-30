"""Builds the jet ski and writes /tmp/lv1/jetski-raw.glb and /tmp/lv1/jetski_light.npy.
Run: blender -b --factory-startup --python jetski.py -- look|draft|final [views]"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from motoryacht_kit import *
from jetski_lines import STEM, STERN, breadth, chine_y, chine_z, clamp, crown, ease, floor, gunwale, hood, keel, lerp, rail_y, rail_z, spine
from room_bake import assemble, bake, look

LIME, BLACK, GREY = (0.42, 0.62, 0.02), (0.012, 0.012, 0.014), (0.10, 0.105, 0.11)
COLOURS = {
    "steel": ((0.55, 0.55, 0.54), 0.3, 1.0), "lime": (LIME, 0.2), "gloss": (BLACK, 0.15), "white": ((0.74, 0.75, 0.75), 0.25), "plastic": ((0.022, 0.022, 0.024), 0.6), "grey": (GREY, 0.4),
    "vinyl": ((0.024, 0.025, 0.027), 0.55), "panel": ((0.085, 0.09, 0.095), 0.6), "stitch": (LIME, 0.6), "mat": ((0.045, 0.047, 0.05), 0.9), "rubber": ((0.018, 0.018, 0.018), 0.75), "alloy": ((0.58, 0.59, 0.60), 0.35, 1.0),
    "void": ((0.004, 0.004, 0.004), 0.9), "tint": ((0.02, 0.022, 0.025), 0.05), "mirror": ((0.8, 0.82, 0.84), 0.03, 1.0), "red": ((0.55, 0.02, 0.012), 0.45), "letters": ((0.74, 0.75, 0.75), 0.35), "ink": (BLACK, 0.4), "limeletters": (LIME, 0.35),
    "barsplastic": ((0.022, 0.022, 0.024), 0.55), "barsgrip": ((0.018, 0.018, 0.018), 0.8), "barssteel": ((0.50, 0.50, 0.49), 0.3, 1.0), "barsred": ((0.55, 0.02, 0.012), 0.45), "barslime": (LIME, 0.35), "barsblack": ((0.02, 0.02, 0.022), 0.35),
    "nozzlealloy": ((0.45, 0.46, 0.47), 0.4, 1.0), "nozzlevoid": ((0.004, 0.004, 0.004), 0.9),
}
SIDES = (1, -1)
UP, OUT = V((0, 0, 1)), V((0, 1, 0))
STEER, STEER_AXIS = V((0.42, 0, 0.90)), V((-0.36, 0, 0.93)).normalized()
NOZZLE = V((-1.60, 0, -0.105))
STATIONS = sorted({*np.linspace(STERN, -1.0, 16), *np.linspace(-1.0, 0.2, 18), *np.linspace(0.2, 0.75, 18), *np.linspace(0.75, STEM - 0.12, 20), *np.linspace(STEM - 0.12, STEM, 7)})


def filleted(corners, steps=5):
    """an open run of (y, z, radius) corners, every one rounded into the same number of points"""
    out = [V(corners[0][:2])]
    for (ay, az, _), (y, z, r), (by, bz, _) in zip(corners, corners[1:], corners[2:]):
        p, a, b = V((y, z)), V((ay, az)), V((by, bz))
        u, v = a - p, b - p
        cut = min(r, 0.46 * u.length, 0.46 * v.length)
        s, e = p + u.normalized() * cut, p + v.normalized() * cut
        out += [s.lerp(p, t).lerp(p.lerp(e, t), t) for t in np.linspace(0, 1, steps)]
    return out + [V(corners[-1][:2])]


def grid(mat, half, xs, ref, sides=SIDES, flip=False):
    """skins both halves of a body whose `half(x)` lists (y, z) points; mat names each lengthwise band"""
    rows = [half(x) for x in xs]
    for s in sides:
        sheet(mat, [[V((x, s * row[k].x, row[k].y)) for x, row in zip(xs, rows)] for k in range(len(rows[0]))], ref, flip)


def bottom(x):
    """the wetted half section from the keel out to the rail, with two lifting strakes and a hard chine"""
    low, wide, high = keel(x), chine_y(x), chine_z(x)
    at = lambda t, drop=0.0: V((wide * t, lerp(low, high, t) - drop))
    d = 0.020 * clamp((STEM - 0.25 - x) / 0.8)
    v = [at(0), at(0.10), at(0.34), at(0.40, d), at(0.42), at(0.66), at(0.73, d), at(0.75), at(0.94), at(1.0, d * 0.9), V((wide + 0.012 * clamp((STEM - x) / 0.5), high + 0.004))]
    side = [V((breadth(x, z), z)) for z in (lerp(high, rail_z(x), t) for t in np.linspace(0.06, 1, 9))]
    return v + side


def hull():
    paint = lambda i: "gloss" if i < 10 else "white" if i < 13 else "lime"
    grid(paint, bottom, STATIONS, (0, 0, 0.25))
    for x, away in ((STERN, -1), (STEM, 1)):
        half = bottom(x)
        ring = [V((x, p.x, p.y)) for p in half] + [V((x, -p.x, p.y)) for p in half[:0:-1]]
        facing = sum(((a - ring[0]).cross(b - ring[0]).x for a, b in zip(ring[1:], ring[2:])))
        f.add("gloss" if away < 0 else "lime", ring, [list(range(len(ring)))[:: 1 if facing * away > 0 else -1]])
    along = [x for x in np.linspace(STERN, STEM, 70)]
    port = [V((x, rail_y(x) + 0.004, rail_z(x))) for x in along]
    loop = port + [V((p.x, -p.y, p.z)) for p in port[::-1]]
    f.tube("rubber", loop, 0.021, 12, closed=True)
    f.tube("grey", [p + V((0, 0.018 * math.copysign(1, p.y), 0)) for p in loop], 0.008, 8, closed=True)


def deck_section(x):
    """half the topsides from the rail in to the middle: gunwale, footwell and tunnel aft melting into the hood forward"""
    wide, top, low, high = rail_y(x), gunwale(x), floor(x), spine(x)
    well = filleted([(wide, rail_z(x), 0), (wide - 0.008, top, 0.035), (wide - 0.105, top - 0.004, 0.035), (wide - 0.140, low, 0.045), (0.212, low, 0.045), (0.178, high, 0.05), (0, high + 0.004, 0)])
    n, b = len(well), ease(0.24, 0.66, x)
    dome = []
    for k in range(n):
        t = math.sin(math.pi / 2 * (1 - k / (n - 1)))
        crease = 0.016 * ease(0.60, 0.545, t) * clamp((STEM - 0.1 - x) / 0.6) * clamp((x - 0.3) / 0.4)
        dome.append(V((wide * t, max(hood(x, t), rail_z(x)) + crease)))
    dome[0] = well[0]
    return [p.lerp(q, b) for p, q in zip(well, dome)]


def deck_z(x, y):
    """the height of the topsides at y"""
    run = sorted(((p.x, p.y) for p in deck_section(x)))
    return float(np.interp(abs(y), [p[0] for p in run], [p[1] for p in run]))


def deck_y(x, z):
    """how far out from the middle the topsides drop below z"""
    run = deck_section(x)[::-1]
    for p, q in zip(run, run[1:]):
        if q.y < z <= p.y:
            return lerp(p.x, q.x, (p.y - z) / (p.y - q.y))
    return 0.0


def deck():
    n = len(deck_section(0))

    def paint(i):
        return "gloss" if i >= n - 8 else "lime"
    grid("lime", deck_section, [x for x in STATIONS if x <= 0.62] + [0.62], (0, 0, -0.6))
    grid(paint, deck_section, [0.62] + [x for x in STATIONS if x > 0.62], (0, 0, -0.6))
    for x, away in ((STERN, -1), (STEM, 1)):
        half = deck_section(x)
        ring = [V((x, p.x, p.y)) for p in half] + [V((x, -p.x, p.y)) for p in half[-2::-1]]
        facing = sum(((a - ring[0]).cross(b - ring[0]).x for a, b in zip(ring[1:], ring[2:])))
        f.add("lime", ring, [list(range(len(ring)))[:: 1 if facing * away > 0 else -1]])


def mats():
    """grooved foam underfoot"""
    for s in SIDES:
        xs = np.linspace(-1.02, 0.30, 24)
        top = lambda x: floor(x) + 0.010 + max(ease(0.24, 0.66, x) * 0.5, 0)
        inner, outer = lambda x: 0.245, lambda x: rail_y(x) - 0.175
        sheet("mat", [[V((x, s * lerp(inner(x), outer(x), t), top(x) - 0.012 * (t in (0, 1)))) for x in xs] for t in (0, 0.03, 0.97, 1)], (0, 0, -3))
        for y in np.linspace(0.262, 0.40, 8):
            f.tube("mat", [V((x, s * y, top(x) + 0.001)) for x in xs], 0.0052, 6)
    outline = [(-1.17, 0.0), (-1.17, 0.36), (-1.24, 0.43), (-1.56, 0.45), (-1.61, 0.40), (-1.62, 0.0)]
    z = lambda x: floor(x) + 0.062
    f.prism("mat", outline + [(x, -y) for x, y in outline[-2:0:-1]], 0.150, 0.222, 0.006, 2)
    for x in np.linspace(-1.58, -1.21, 13):
        w = 0.40 if x < -1.27 else 0.36
        f.tube("mat", [V((x, y, 0.223)) for y in (-w, w)], 0.0055, 6)
    with f.wall((-1.40, 0, 0.2285), (0, -1, 0), (1, 0, 0)):
        lettering("RIPTIDE", 0.085, 0.001, "limeletters", "Arial Black.ttf", painted=True)


def saddle(x):
    """width, foot and top of the seat at x"""
    top = 0.700 - 0.030 * math.exp(-((x + 0.28) / 0.22) ** 2) + 0.085 * ease(-0.50, -0.66, x) + 0.075 * ease(-0.05, 0.28, x)
    wide = 0.158 + 0.052 * ease(0.05, -0.55, x) + 0.016 * ease(-0.55, -0.9, x)
    return wide, spine(x) - 0.03 if x > -1.08 else 0.36, top


def seat():
    ends = lambda x, a, b, r: math.sqrt(max(1 - clamp((r - min(x - a, b - x)) / r) ** 2, 0.0))
    a, b = -1.17, 0.37

    def half(x):
        wide, low, top = saddle(x)
        e = ends(x, a, b, 0.10)
        wide, top = wide * (0.62 + 0.38 * e), lerp(low, top, 0.35 + 0.65 * e)
        shape = filleted([(wide + 0.012, low, 0), (wide + 0.004, lerp(low, top, 0.34), 0.05), (wide - 0.004, lerp(low, top, 0.72), 0.05), (wide * 0.82, top - 0.014, 0.085), (wide * 0.42, top + 0.003, 0.07), (0, top + 0.003, 0)], 7)
        return shape
    xs = sorted({*np.linspace(a, a + 0.10, 10), *np.linspace(a + 0.10, b - 0.10, 44), *np.linspace(b - 0.10, b, 10)})
    n = len(half(0))
    paint = lambda i: "plastic" if i < 4 else "panel" if i < 11 else "vinyl"
    grid(paint, half, xs, (0, 0, 0.3))
    for x, away in ((a, -1), (b, 1)):
        ring_half = half(x)
        ring = [V((x, p.x, p.y)) for p in ring_half] + [V((x, -p.x, p.y)) for p in ring_half[-2::-1]]
        facing = sum(((p - ring[0]).cross(q - ring[0]).x for p, q in zip(ring[1:], ring[2:])))
        f.add("vinyl", ring, [list(range(len(ring)))[:: 1 if facing * away > 0 else -1]])
    for s in SIDES:
        for k, r in ((11, 0.0032), (4, 0.0045)):
            f.tube("stitch" if k == 11 else "rubber", [V((x, s * (half(x)[k].x + 0.0015), half(x)[k].y)) for x in xs[4:-4]], r, 6)
    for x in (-0.60, -0.10):
        f.tube("stitch", [V((x, s * p.x, p.y + 0.0015)) for s, run in ((1, half(x)[11:]), (-1, half(x)[-2:10:-1])) for p in run], 0.0026, 5)
    for x in np.linspace(-1.0, -0.68, 7):
        f.tube("vinyl", [V((x, s * p.x, p.y)) for s, run in ((1, half(x)[17:]), (-1, half(x)[-2:16:-1])) for p in run], 0.0042, 6)


def grab_rail():
    """the passenger's handhold round the back of the seat"""
    port = f.curve([V((-0.98, 0.235, 0.50)), V((-1.12, 0.238, 0.575)), V((-1.235, 0.185, 0.615)), V((-1.262, 0.0, 0.622))], 7)
    f.tube("plastic", port + [V((p.x, -p.y, p.z)) for p in port[-2::-1]], 0.017, 12)
    for s in SIDES:
        f.lathe("steel", (-0.985, s * 0.222, 0.502), (-0.985, s * 0.258, 0.502), [(0.020, 0), (0.024, 0.2), (0.024, 0.8), (0.018, 1)], 16)


def shroud(x):
    top = lerp(0.775, 0.955, ease(0.30, 0.50, x)) - 0.055 * ease(0.62, 0.80, x) - 0.37 * clamp((x - 0.74) / 0.62) ** 1.4
    wide = lerp(0.135, 0.205, ease(0.28, 0.55, x)) * (1 - 0.72 * clamp((x - 0.66) / 0.60) ** 1.6)
    return wide, top


def console():
    """the dark cowl that carries the steering and the instruments"""
    def half(x):
        wide, top = shroud(x)
        low = min(lerp(0.695, deck_z(x, wide + 0.020) - 0.045, ease(0.50, 0.78, x)), top - 0.004)
        foot = min(wide + 0.020, deck_y(x, low) + 0.005)
        return filleted([(foot, low, 0), (wide, lerp(low, top, 0.62), 0.05), (wide * 0.74, top, 0.05), (wide * 0.30, top + 0.012, 0.05), (0, top + 0.012, 0)], 6)
    xs = np.linspace(0.29, 1.36, 48)
    n = len(half(0.5))
    grid(lambda i: "plastic" if i < 6 else "gloss", half, xs, (0.6, 0, 0.55))
    ring_half = half(xs[0])
    ring = [V((xs[0], p.x, p.y)) for p in ring_half] + [V((xs[0], -p.x, p.y)) for p in ring_half[-2::-1]]
    facing = sum(((p - ring[0]).cross(q - ring[0]).x for p, q in zip(ring[1:], ring[2:])))
    f.add("plastic", ring, [list(range(len(ring)))[:: 1 if facing < 0 else -1]])
    for s in SIDES:
        f.tube("rubber", [V((x, s * (half(x)[0].x + 0.001), half(x)[0].y)) for x in xs if x < 0.72], 0.0055, 8)
        f.tube("stitch", [V((x, s * (half(x)[6].x + 0.002), half(x)[6].y)) for x in xs[3:-16]], 0.0034, 6)
    face = V((-0.72, 0, 0.69)).normalized()
    with f.wall((0.560, 0, 1.000), (0, -1, 0), face.cross(V((0, -1, 0)))):
        f.box("plastic", (0, 0, -0.045), (0.262, 0.150, 0.085), 0.030, 4)
        f.surround("gloss", (0, 0, 0), 0.222, 0.112, 0.014, [(-0.004, -0.004), (-0.002, 0.0035), (0.010, 0.0055), (0.017, 0.0), (0.017, -0.012)], 6)
        f.box("void", (0, 0, -0.006), (0.222, 0.112, 0.008), 0.003, 1)
    rows = []
    for t in np.linspace(0, 1, 9):
        rows.append([V((0.690 + 0.10 * (1 - (y / 0.20) ** 2) - 0.095 * t, y * (1 - 0.18 * t), 0.892 + 0.150 * t - 0.055 * (y / 0.20) ** 2 * (1 - 0.3 * t))) for y in np.linspace(-0.20, 0.20, 17)])
    sheet("tint", rows, (0.3, 0, 0.9))
    sheet("tint", [[p + V((-0.005, 0, 0)) for p in row] for row in rows], (0.3, 0, 0.9), flip=True)
    f.tube("gloss", rows[-1], 0.0045, 8)


def storage_lid():
    """the shut line, latch and vents of the hatch in the bow"""
    top = lambda x, y: hood(x, y / rail_y(x)) + 0.016 * ease(0.60, 0.545, abs(y) / rail_y(x)) * clamp((STEM - 0.1 - x) / 0.6) * clamp((x - 0.3) / 0.4)
    for s in SIDES:
        line = [V((x, s * rail_y(x) * 0.575, top(x, rail_y(x) * 0.575) + 0.001)) for x in np.linspace(0.72, 1.46, 40)]
        f.tube("rubber", line, 0.0035, 6)
        for k in range(4):
            x = 0.80 + 0.062 * k
            y = rail_y(x) * 0.72
            a, b = V((x, s * y, top(x, y) + 0.003)), V((x + 0.075, s * (y + 0.055), top(x + 0.075, y + 0.055) + 0.003))
            f.rod("void", a, b, 0.0085, 8)
    x = 1.46
    f.tube("rubber", [V((x, y, top(x, y) + 0.001)) for y in np.linspace(-rail_y(x) * 0.575, rail_y(x) * 0.575, 21)], 0.0035, 6)
    at = V((1.545, 0, top(1.545, 0)))
    f.torus("steel", at + V((0.0, 0, 0.008)), (0, 1, 0), 0.028, 0.0065, 24, 8)
    f.box("steel", at + V((0, 0, 0.0)), (0.075, 0.034, 0.008), 0.003, 2)


def mirrors():
    for s in SIDES:
        foot = V((0.80, s * 0.335, hood(0.80, 0.335 / rail_y(0.80)) - 0.012))
        head = V((0.735, s * 0.455, 0.815))
        f.tube("gloss", f.curve([foot, foot.lerp(head, 0.45) + V((0.02, -s * 0.012, 0.015)), head], 7), 0.021, 12)
        facing = V((-0.985, -s * 0.15, 0.06)).normalized()
        right = UP.cross(facing).normalized()
        with f.wall(head + V((0.0, 0, 0.022)), right, facing.cross(right)):
            outline = [p for p, _ in f.rounded_path(0.190, 0.098, 0.040, 7)]
            for k, (z, grow) in enumerate([(-0.004 - 0.074 * math.sin(a), max(math.cos(a), 0.05) ** 0.55) for a in np.linspace(0, math.pi / 2, 9)]):
                if k:
                    sheet("lime", [[V((p.x * g, p.y * g, zz)) for p in outline] for zz, g in ((before, grown), (z, grow))], (0, 0, -0.02), closed=True)
                before, grown = z, grow
            f.add("lime", [V((p.x * grown, p.y * grown, before)) for p in outline], [list(range(len(outline)))[::-1]])
            f.surround("gloss", (0, 0, 0), 0.190, 0.098, 0.040, [(-0.010, -0.005), (-0.009, 0.002), (-0.002, 0.002), (0.002, -0.005)], 7)
            f.add("mirror", [V((p.x * 0.93, p.y * 0.87, -0.002)) for p in outline], [list(range(len(outline)))])


def bars():
    """the handlebar with its grips, levers and lanyard, on the steering axis"""
    axis, ahead = STEER_AXIS, STEER_AXIS.cross(OUT) * -1
    at = lambda fore, y, up: STEER + ahead * fore + OUT * y + axis * up
    f.lathe("barsplastic", at(0, 0, -0.10), at(0, 0, 0.055), [(0.062, 0), (0.058, 0.5), (0.044, 0.9), (0.036, 1)], 24)
    port = f.curve([at(0, 0, 0.070), at(0, 0.075, 0.072), at(-0.004, 0.160, 0.102), at(-0.022, 0.250, 0.116), at(-0.060, 0.400, 0.110)], 8)
    run = port[::-1] + [V((p.x, -p.y, p.z)) for p in port[1:]]
    f.tube("barssteel", run, 0.0115, 14)
    with f.wall(at(0, 0, 0.088), (0, -1, 0), ahead):
        f.box("barsplastic", (0, 0, 0), (0.175, 0.082, 0.052), 0.024, 4)
        f.box("barsblack", (0, 0, 0.026), (0.120, 0.046, 0.008), 0.004, 2)
        f.quad("barslime", (0, 0, 0.0304), 0.085, 0.006)
        for x in (-0.066, 0.066):
            f.hexbolt("barssteel", x, 0.0, 0.024, 0.006)
    for s in SIDES:
        a, b = at(-0.024, s * 0.262, 0.116), at(-0.060, s * 0.400, 0.110)
        way = (b - a).normalized()
        long = (b - a).length
        f.lathe("barsgrip", a, b, [(0.0215, 0), (0.0215, 0.05), (0.0165, 0.08)] + [(0.0168 + 0.0016 * (k % 2), 0.10 + 0.80 * k / 26) for k in range(27)] + [(0.0165, 0.92), (0.0205, 0.95), (0.0205, 0.99), (0.014, 1)], 20)
        f.lathe("barsblack", b, b + way * 0.012, [(0.0175, 0), (0.0175, 0.6), (0.010, 1)], 18)
        c = a - way * 0.034
        f.lathe("barsplastic", c - way * 0.034, c + way * 0.030, [(0.020, 0), (0.029, 0.12), (0.029, 0.86), (0.022, 1)], 22)
        pivot = c + ahead * 0.032
        f.lathe("barssteel", pivot - axis * 0.018, pivot + axis * 0.018, [(0.008, 0), (0.008, 1)], 12)
        f.tube("barsblack", f.curve([pivot, pivot + way * 0.040 + ahead * 0.024, pivot + way * 0.090 + ahead * 0.020, pivot + way * (0.128 if s < 0 else 0.112) + ahead * 0.026], 6), 0.0068, 10)
        for k, mat in enumerate(("barsred", "barslime") if s > 0 else ("barslime", "barslime")):
            spot = c + way * (-0.014 + 0.026 * k) - ahead * 0.020 + axis * 0.021
            f.lathe(mat, spot, spot + (axis - ahead).normalized() * 0.011, [(0.0085, 0), (0.0085, 0.7), (0.006, 1)], 14)
        f.cable("barsplastic", [c + ahead * 0.024, c + ahead * 0.055 - way * 0.05, at(0.060, s * 0.090, 0.040), at(0.050, s * 0.030, -0.070)], 0.0052, 8, 8)
    post = at(-0.030, 0.196, 0.090)
    f.lathe("barsred", post, post - ahead * 0.030 + axis * 0.010, [(0.014, 0), (0.017, 0.3), (0.017, 0.8), (0.011, 1)], 16)
    f.coil("barsred", [post - ahead * 0.030, post - ahead * 0.055 - axis * 0.06, at(-0.075, 0.115, -0.020), at(-0.050, 0.055, 0.020)], 0.0026, 0.0095, 26)


def drive():
    """the pump tunnel, ride plate, steering nozzle and reversing bucket at the stern, and the grate beneath"""
    f.box("plastic", (STERN + 0.004, 0, -0.085), (0.030, 0.40, 0.225), 0.012, 4)
    f.box("void", (STERN - 0.0125, 0, -0.095), (0.004, 0.30, 0.175), 0.001, 1)
    f.box("alloy", (STERN - 0.02, 0, -0.205), (0.24, 0.29, 0.012), 0.004, 2)
    f.lathe("alloy", (STERN + 0.02, 0, NOZZLE.z), (STERN - 0.055, 0, NOZZLE.z), [(0.088, 0), (0.084, 0.5), (0.072, 1)], 32)
    p = V((STERN - 0.045, 0, NOZZLE.z))
    f.lathe("nozzlealloy", p, p - V((0.120, 0, 0)), [(0.080, 0), (0.079, 0.35), (0.060, 0.92), (0.056, 1), (0.047, 1), (0.050, 0.6)], 32)
    f.lathe("nozzlevoid", p - V((0.030, 0, 0)), p - V((0.034, 0, 0)), [(0.052, 0), (0.052, 1)], 24)
    for d in (1, -1):
        f.lathe("nozzlealloy", p + V((-0.022, 0, d * 0.076)), p + V((-0.022, 0, d * 0.096)), [(0.015, 0), (0.015, 0.7), (0.009, 1)], 14)
    f.tube("nozzlealloy", [p + V((-0.04, 0.066, 0.0)), p + V((-0.03, 0.105, 0.0))], 0.008, 10)
    f.cable("rubber", [p + V((-0.03, 0.105, 0.0)), p + V((0.01, 0.115, 0.0)), p + V((0.05, 0.112, 0.005))], 0.006, 6, 8)
    spout = V((STERN - 0.052, 0.165, 0.0))
    f.lathe("steel", V((STERN + 0.006, spout.y, 0.030)), V((STERN - 0.014, spout.y, 0.030)), [(0.038, 0), (0.038, 0.7), (0.034, 1), (0.018, 1)], 32)
    for k in range(4):
        a = math.tau * (k + 0.5) / 4
        f.lathe("steel", V((STERN - 0.013, spout.y + 0.028 * math.cos(a), 0.030 + 0.028 * math.sin(a))), V((STERN - 0.018, spout.y + 0.028 * math.cos(a), 0.030 + 0.028 * math.sin(a))), [(0.005, 0), (0.005, 0.6), (0.002, 1)], 6)
    f.tube("steel", f.curve([V((STERN, spout.y, 0.030)), V((STERN - 0.030, spout.y, 0.030)), V((STERN - 0.049, spout.y, 0.046)), V((STERN - 0.052, spout.y, 0.075)), spout + V((0, 0, 0.255))], 10), 0.0165, 24)
    f.box("steel", V((STERN - 0.022, spout.y, 0.165)), (0.050, 0.020, 0.022), 0.003, 2)
    f.lathe("steel", spout + V((0, 0, 0.153)), spout + V((0, 0, 0.177)), [(0.0215, 0), (0.0225, 0.2), (0.0225, 0.8), (0.0215, 1)], 28)
    f.lathe("rubber", spout + V((0, 0, 0.238)), spout + V((0, 0, 0.312)), [(0.0205, 0), (0.0245, 0.06), (0.0245, 0.34), (0.0215, 0.42), (0.0150, 0.94), (0.0135, 1), (0.0085, 1), (0.0085, 0.80), (0.0, 0.80)], 32)
    f.torus("steel", spout + V((0, 0, 0.266)), UP, 0.0245, 0.0022, 32, 8)
    rows = [[p + V((-0.055 - 0.105 * math.cos(a) * math.cos(b), 0.112 * math.sin(b), 0.125 + 0.105 * math.sin(a) * math.cos(b) - 0.02)) for b in np.linspace(-1.35, 1.35, 13)] for a in np.linspace(-0.25, 1.35, 11)]
    sheet("grey", rows, p + V((0.0, 0, 0.06)))
    sheet("grey", [[q.lerp(p + V((-0.055, 0, 0.10)), 0.07) for q in row] for row in rows], p + V((0.0, 0, 0.06)), flip=True)
    for s in SIDES:
        f.tube("grey", [p + V((-0.060, s * 0.108, 0.115)), p + V((0.0, s * 0.112, 0.04)), p + V((0.045, s * 0.112, 0.03))], 0.010, 10)
        f.box("grey", (STERN - 0.028, s * 0.36, -0.105), (0.085, 0.165, 0.010), 0.004, 2)
        f.tube("steel", [V((STERN - 0.002, s * 0.36, -0.035)), V((STERN - 0.055, s * 0.36, -0.098))], 0.007, 8)
        f.lathe("steel", (STERN + 0.004, s * 0.445, 0.045), (STERN - 0.012, s * 0.445, 0.045), [(0.022, 0), (0.022, 0.6), (0.012, 1)], 18)
        f.lathe("void", (STERN - 0.0115, s * 0.445, 0.045), (STERN - 0.0125, s * 0.445, 0.045), [(0.010, 0), (0.010, 1)], 14)
        for d in (-0.030, 0.030):
            f.tube("steel", [V((STERN + 0.005, s * 0.27 + d, 0.085)), V((STERN - 0.032, s * 0.27 + d, 0.085))], 0.0065, 8)
        f.tube("steel", [V((STERN - 0.032, s * 0.27 - 0.030, 0.085)), V((STERN - 0.032, s * 0.27 + 0.030, 0.085))], 0.0065, 8)
    step = f.curve([V((STERN + 0.01, 0.20, -0.004)), V((STERN - 0.075, 0.19, -0.010)), V((STERN - 0.105, 0.14, -0.012)), V((STERN - 0.110, 0.0, -0.012))], 6)
    f.tube("steel", step + [V((q.x, -q.y, q.z)) for q in step[-2::-1]], 0.0105, 12)
    f.box("mat", (STERN - 0.110, 0, 0.0), (0.040, 0.20, 0.010), 0.004, 2)
    f.box("void", (-0.72, 0, keel(-0.72) + 0.012), (0.62, 0.150, 0.034), 0.010, 2)
    for y in np.linspace(-0.060, 0.060, 6):
        f.rod("alloy", (-0.42, y, keel(-0.5) - 0.002), (-1.02, y, keel(-1.0) - 0.008), 0.0055, 8)


def sponsons():
    for s in SIDES:
        xs = np.linspace(-1.48, -0.72, 26)
        z = 0.012
        rows = []
        for o, h in ((0.0, 0.036), (0.022, 0.034), (0.038, 0.012), (0.040, -0.020), (0.026, -0.036), (0.0, -0.030)):
            rows.append([V((x, s * (breadth(x, z + h * 0.6) + o * math.sqrt(max(math.sin(math.pi * clamp((x + 1.48) / 0.76)), 0)) - 0.002), z + h)) for x in xs])
        sheet("plastic", rows, (-1.1, s * 0.4, z))
        for x in (-1.32, -0.88):
            with f.wall((x, s * (breadth(x, z) + 0.036), z - 0.002), (-s, 0, 0), UP):
                f.hexbolt("steel", 0, 0, 0, 0.007)


def graphics():
    """decals on the topsides and the registration under the bow"""
    for s in SIDES:
        at = lambda x, z, out=0.0024: V((x, s * (breadth(x, z) + out), z))
        across = lambda x, t: lerp(chine_z(x), rail_z(x), t)
        for mat, x0, x1, low, high in (("ink", -1.58, 0.30, lambda t: 0.34, lambda t: 0.50 + 0.22 * t), ("white", -0.52, 0.72, lambda t: 0.66 + 0.08 * t, lambda t: 0.69 + 0.17 * t)):
            xs = np.linspace(x0, x1, 40)
            share = lambda x: (x - x0) / (x1 - x0)
            sheet(mat, [[at(x + 0.10 * r, across(x, lerp(low(share(x)), high(share(x)), r)), 0.0026) for x in xs] for r in np.linspace(0, 1, 5)], (0, 0, 0.1))
        x, z = 1.02, across(1.02, 0.56)
        fore = (at(x + 0.15, z + 0.018) - at(x - 0.15, z - 0.018)).normalized()
        up = (at(x, z + 0.04) - at(x, z - 0.04)).normalized()
        with f.wall(at(x, z, 0.006), -fore if s > 0 else fore, up):
            placed = len(f.parts["ink"][0])
            lettering("FL 7294 RT", 0.072, 0.001, "ink", "Arial Black.ttf", painted=True)
        for p in f.parts["ink"][0][placed:]:
            p.y = s * (breadth(p.x, p.z) + 0.003)
    for s in SIDES:
        x, z = -0.34, 0.33
        side = V((0, s, 0.075)).normalized()
        with f.wall((x, s * 0.1935, z), (-s, 0, 0), side.cross(V((-s, 0, 0)))):
            lettering("RIPTIDE 300", 0.085, 0.001, "ink", "Arial Black.ttf", painted=True)


VIEWS = {
    "whole": ((3.6, 3.2, 1.7), (0, 0, 0.34), 44), "quarter": ((-3.6, 2.9, 1.7), (-0.1, 0, 0.34), 44), "side": ((0, 5.6, 0.8), (0, 0, 0.36), 50), "bow": ((3.3, -1.3, 1.0), (0.7, 0, 0.48), 48), "astern": ((-3.4, -0.7, 0.75), (-1.2, 0, 0.18), 50),
    "helm": ((-0.35, 0, 1.42), (1.2, 0, 0.80), 22), "cockpit": ((-1.0, -0.75, 1.65), (0.35, 0, 0.84), 40), "top": ((0.0, 0.3, 4.3), (0, 0, 0.2), 42), "well": ((-1.35, 1.35, 1.05), (-0.25, 0.2, 0.3), 36), "under": ((-2.2, 2.2, -1.4), (-0.2, 0, -0.1), 42),
}
PARTS = (hull, deck, mats, seat, grab_rail, console, storage_lid, mirrors, bars, drive, sponsons, graphics)


def picture_it(chosen):
    assemble("jetski", PARTS, COLOURS, {})
    use_gpu(32)
    scene = bpy.context.scene
    scene.view_settings.view_transform = "AgX"
    scene.world = bpy.data.worlds.new("sky")
    scene.world.use_nodes = True
    scene.world.node_tree.nodes["Background"].inputs[0].default_value = (0.55, 0.70, 0.88, 1)
    scene.world.node_tree.nodes["Background"].inputs[1].default_value = 0.8
    sun = bpy.data.objects.new("sun", bpy.data.lights.new("sun", "SUN"))
    sun.data.energy, sun.data.angle, sun.rotation_euler = 4.5, 0.01, (-0.75, 0.45, 0.25)
    scene.collection.objects.link(sun)
    for name in chosen:
        eye, to, lens = VIEWS[name]
        look(f"js-{name}", eye, to, lens, (1300, 900), 0.2)


if __name__ == "__main__":
    mode = sys.argv[sys.argv.index("--") + 1]
    if mode == "look":
        picture_it(sys.argv[sys.argv.index("--") + 2:] or list(VIEWS))
    else:
        room.walls = {}
        bake("jetski", PARTS, mode, {}, [], COLOURS, {})
