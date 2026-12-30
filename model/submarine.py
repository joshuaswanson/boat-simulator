"""Builds the missile submarine's outside with her masts raised and writes /tmp/lv1/submarine-raw.glb and its light.
Run: blender -b --factory-startup --python submarine.py -- look|draft|final [views]"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from submarine_lines import AXIS, BOW, CASING, R as RADIUS, SAIL_FORE, SAIL_HALF, SAIL_LONG, SAIL_TOP, STERN, breadth, casing, clamp, ease, foil, girth, lerp, skin, top
from freighter import beam, lettering_on
from motoryacht_kit import *
from room_bake import assemble, bake, look

COLOURS = {
    "hull": ((0.022, 0.023, 0.024), 0.7), "dome": ((0.020, 0.021, 0.022), 0.5), "sail": ((0.022, 0.023, 0.024), 0.7), "fin": ((0.022, 0.023, 0.024), 0.7), "hatch": ((0.024, 0.025, 0.026), 0.75), "gap": ((0.004, 0.004, 0.004), 0.9), "grating": ((0.05, 0.05, 0.05), 0.7),
    "steel": ((0.36, 0.36, 0.35), 0.45), "iron": ((0.030, 0.031, 0.033), 0.55), "white": ((0.62, 0.62, 0.59), 0.6), "tub": ((0.20, 0.215, 0.22), 0.55), "matting": ((0.03, 0.03, 0.03), 0.9), "rubber": ((0.018, 0.018, 0.018), 0.8), "brass": ((0.45, 0.31, 0.12), 0.35, 1.0), "cable": ((0.02, 0.02, 0.02), 0.6), "red": ((0.42, 0.03, 0.02), 0.45),
    "zinc": ((0.42, 0.43, 0.44), 0.7), "screw": ((0.30, 0.20, 0.085), 0.4, 1.0), "rudders": ((0.022, 0.023, 0.024), 0.7), "planes": ((0.022, 0.023, 0.024), 0.7), "sailplanes": ((0.022, 0.023, 0.024), 0.7),
    "scope": ((0.24, 0.25, 0.25), 0.5), "scopeglass": ((0.01, 0.012, 0.02), 0.05), "mast": ((0.24, 0.25, 0.25), 0.5), "radar": ((0.24, 0.25, 0.25), 0.5), "snorkel": ((0.05, 0.05, 0.052), 0.6), "perspex": ((0.6, 0.65, 0.65), 0.02), "dial": ((0.02, 0.02, 0.02), 0.2),
    "lamp": ((1.0, 0.86, 0.62), 0.5), "navRed": ((0.6, 0.02, 0.01), 0.3), "navGreen": ((0.02, 0.45, 0.1), 0.3), "beacon": ((0.7, 0.35, 0.03), 0.3),
}
SIDES, UP, FORE = (1, -1), V((0, 0, 1)), V((1, 0, 0))
HATCHES, PAIR = [18.6 - 4.0 * k for k in range(12)], 1.66
SCREW, BLADE = V((-83.9, 0, AXIS)), 3.05
TAIL, FLAP = -72.4, -76.4
WELL = (38.0, 39.9, 0.66, 9.55)
BRIDGE_HATCH, HATCH_RIM = (39.2, 0.0), 0.345
PLANE = V((36.4, 0, 6.9))


def deck(x, y):
    """the skin's height above a spot on the plan"""
    a, b = 0.0, 1.4
    for _ in range(26):
        m = (a + b) / 2
        a, b = (m, b) if skin(x, m)[0] < abs(y) else (a, m)
    return skin(x, a)[1]


def lean(x, y, d=0.05):
    """the skin's outward direction above a spot on the plan"""
    return V((deck(x - d, y) - deck(x + d, y), deck(x, y - d) - deck(x, y + d), 2 * d)).normalized()


def upon(x, y, forward=FORE):
    n = lean(x, y)
    right = (forward - n * forward.dot(n)).normalized()
    return f.wall((x, y, deck(x, y)), right, n.cross(right))


def hull():
    turns = sorted({round(s * t, 5) for s in SIDES for t in (*np.linspace(0, 0.42, 10), *np.linspace(0.44, 0.72, 20), *np.linspace(0.75, math.pi, 33))})[1:]
    bow = [BOW - (BOW - 62) * t ** 2 for t in np.linspace(0.004, 1, 30)]
    xs = bow + list(np.linspace(61, -36, 98)) + list(np.linspace(-37, SCREW.x + 1.1, 60))
    rows = [[V((x, *skin(x, t))) for t in turns] for x in xs]
    first = next(k for k, x in enumerate(xs) if x < 77.6)
    sheet("dome", rows[:first + 1], (70, 0, AXIS), closed=True)
    sheet("hull", rows[first:], (0, 0, AXIS), closed=True)
    f.add("dome", rows[0], [list(range(len(turns)))])
    f.lathe("gap", (77.62, 0, AXIS), (77.56, 0, AXIS), [(girth(77.6) + 0.004, 0), (girth(77.6) + 0.004, 1)], 96)


def ring(mat, r, wide, high, n=56, soft=0.02):
    f.lathe(mat, (0, 0, 0), (0, 0, 1), [(r, -0.05), (r, high - soft), (r + soft, high), (r + wide - soft, high), (r + wide, high - soft), (r + wide, -0.05)], n)


def disc(mat, r, high, crown=0.0, n=56, base=-0.05):
    f.lathe(mat, (0, 0, 0), (0, 0, 1), [(r, base), (r, high - 0.02), (r - 0.02, high), *((r * t, high + crown * (1 - t * t)) for t in (0.8, 0.55, 0.3, 0.02))], n)


def painted(r, wide=0.05, high=0.007, n=72):
    """a thin painted circle"""
    at = lambda q, h, k: V((q * math.cos(math.tau * k / n), q * math.sin(math.tau * k / n), h))
    f.add("white", [at(q, h, k) for q, h in ((r, 0.0), (r, high), (r + wide, high), (r + wide, 0.0)) for k in range(n)], [[i * n + k, i * n + (k + 1) % n, (i + 1) * n + (k + 1) % n, (i + 1) * n + k][::-1] for i in range(3) for k in range(n)])


def hatches():
    for x in HATCHES:
        for side in SIDES:
            with upon(x, side * PAIR):
                disc("gap", 1.29, 0.008, 0.0, 64)
                disc("hatch", 1.24, 0.045, 0.05, 64)
                painted(1.40)
                for a in (0.35, -0.35):
                    f.box("hatch", (-1.36 * math.cos(a), 1.36 * math.sin(a) * 0.8, 0.02), (0.42, 0.20, 0.07), 0.02, 2)
                f.lathe("gap", (0.62, 0, 0.05), (0.62, 0, 0.0725), [(0.11, 0), (0.11, 1)], 18)
                f.lathe("steel", (0.62, 0, 0.05), (0.62, 0, 0.0765), [(0.055, 0), (0.05, 1)], 10)
                for a in (2.2, -2.2, 0.9, -0.9):
                    f.lathe("gap", (0.98 * math.cos(a), 0.98 * math.sin(a), 0.03), (0.98 * math.cos(a), 0.98 * math.sin(a), 0.066), [(0.045, 0), (0.045, 1)], 10)


ESCAPES = [(54.5, 0.0), (23.6, 0.0), (-31.4, 0.0), (-40.6, 0.0)]


def escape_hatches():
    for k, (x, y) in enumerate(ESCAPES):
        with upon(x, y):
            painted(1.0, 0.09)
            disc("gap", 0.50, 0.006, 0, 40)
            disc("hatch", 0.46, 0.06, 0.035, 40)
            f.box("steel", (0.0, 0.0, 0.10), (0.30, 0.05, 0.025), 0.01, 1)
            for s in SIDES:
                f.rod("steel", (0.13 * s, 0, 0.055), (0.13 * s, 0, 0.10), 0.016, 8)
            for a in np.linspace(0, math.tau, 8, endpoint=False):
                f.box("hatch", (0.70 * math.cos(a), 0.70 * math.sin(a), 0.005), (0.10, 0.10, 0.03), 0.01, 1)


def safety_track():
    """the rail a safety line clips to, broken round the hatches"""
    clear = sorted(x for x, _ in ESCAPES)
    for x0, x1 in ((-46.0, clear[0] - 1.3), (clear[0] + 1.3, clear[1] - 1.3), (clear[1] + 1.3, clear[2] - 1.3), (clear[2] + 1.3, 28.6), (43.6, clear[3] - 1.3), (clear[3] + 1.3, 65.4)):
        line = [V((x, 0, deck(x, 0) + 0.030)) for x in np.linspace(x0, x1, max(round((x1 - x0) / 0.8), 2))]
        f.tube("iron", line, 0.022, 6)
        for p in line[::2]:
            f.box("iron", p - UP * 0.022, (0.10, 0.09, 0.03), 0.006, 1)


def deck_fittings():
    for side in SIDES:
        for x in (70.0, 63.5, 47.0, 25.8, -4.6, -30.6, -47.0, -54.0):
            y = side * (2.35 if -40 < x < 40 else 1.35)
            with upon(x, y):
                f.box("gap", (0, 0, 0.0), (0.98, 0.42, 0.02), 0.006, 1)
                for s in SIDES:
                    f.rod("iron", (0.22 * s, 0, -0.02), (0.22 * s, 0, 0.17), 0.055, 14)
                f.tube("iron", [(-0.44, 0, 0.17), (-0.34, 0, 0.205), (0.34, 0, 0.205), (0.44, 0, 0.17)], 0.050, 10)
        for x in np.arange(-38, 41, 1.15):
            z = lerp(1.0, 1.62, casing(x))
            y = breadth(x, z)
            n = V((0, side * 0.2, breadth(x, z - 0.1) - breadth(x, z + 0.1))).normalized()
            with f.wall((x, side * y, z), (-side, 0, 0), n.cross(V((-side, 0, 0)))):
                f.box("gap", (0, 0, -0.03), (0.58, 0.20, 0.08), 0.035, 2)
    with upon(66.6, 0):
        f.lathe("iron", (0, 0, -0.02), (0, 0, 0.42), [(0.34, 0), (0.33, 0.12), (0.20, 0.28), (0.19, 0.68), (0.29, 0.88), (0.27, 1), (0.02, 1)], 28)
    for x in (72.6, 59.6, -51.0, -57.6):
        for side in SIDES:
            with upon(x, side * 0.95):
                f.box("gap", (0, 0, 0.0), (1.5, 0.62, 0.014), 0.004, 1)
                for u in np.linspace(-0.66, 0.66, 12):
                    f.box("grating", (u, 0, 0.006), (0.045, 0.60, 0.028), 0.006, 1)
    for x in np.arange(-26, 20, 8):
        for side in SIDES:
            with upon(x, side * 3.05):
                f.box("steel", (0, 0, 0.012), (0.22, 0.14, 0.024), 0.008, 1)
                f.tube("steel", [(-0.06, 0, 0.02), (-0.05, 0, 0.075), (0.05, 0, 0.075), (0.06, 0, 0.02)], 0.012, 6)


def round_the_belly(x, turn, forward=FORE):
    y, z = skin(x, turn)
    out = V((0, math.sin(turn), math.cos(turn)))
    slope = V((1, 0, 0)) * (girth(x - 0.1) - girth(x + 0.1)) / 0.2
    n = (out + slope).normalized()
    right = (forward - n * forward.dot(n)).normalized()
    return f.wall((x, y, z), right, n.cross(right))


def belly():
    """tube doors, intakes, the towed array's fairing and the zincs"""
    for side in SIDES:
        for x, t in ((66.2, 1.42), (66.2, 1.92)):
            with round_the_belly(x, side * t):
                path = rounded([(-1.9, -0.42, 0.40), (1.9, -0.42, 0.40), (1.9, 0.42, 0.40), (-1.9, 0.42, 0.40)], 6)
                f.tube("gap", [V((p.x, p.y, -0.018)) for p in path], 0.030, 6, closed=True)
        for x, t in ((-28.0, 2.05), (-33.5, 2.05), (-40.5, 1.9)):
            with round_the_belly(x, side * t):
                f.box("gap", (0, 0, -0.01), (1.9, 0.95, 0.06), 0.02, 2)
                for u in np.linspace(-0.82, 0.82, 11):
                    f.box("grating", (u, 0, 0.018), (0.05, 0.93, 0.05), 0.01, 1)
                f.surround("iron", (0, 0, 0), 1.9, 0.95, 0.08, [(-0.02, -0.02), (0, 0.05), (0.05, 0.06), (0.11, 0.0)], 4)
        for x in np.arange(-79.0, -48, 3.1):
            for t in (0.95, 2.25):
                with round_the_belly(x, side * t):
                    f.box("zinc", (0, 0, 0.03), (0.62, 0.16, 0.07), 0.025, 2)
        for x0, x1 in ((34.0, 50.0), (12.0, 28.0), (-22.0, -6.0)):
            rows = []
            for t in np.linspace(1.50, 1.74, 9):
                swell_ = 0.10 * min(1, 4.5 * (1 - abs(t - 1.62) / 0.12)) if abs(t - 1.62) < 0.1199 else -0.01
                rows.append([V((x, side * math.sin(t) * (RADIUS + swell_ * clamp(min(x - x0, x1 - x) / 0.5)), AXIS + math.cos(t) * (RADIUS + swell_ * clamp(min(x - x0, x1 - x) / 0.5)))) for x in np.linspace(x0, x1, 25)])
            sheet("dome", rows, (0, 0, AXIS))
    pipe = [V((x, *[c * (girth(x) + 0.17) / max(girth(x), 0.1) if i == 0 else AXIS + (c - AXIS) * (girth(x) + 0.17) / max(girth(x), 0.1) for i, c in enumerate(skin(x, -0.98))])) for x in np.linspace(24, TAIL + 1.5, 70)]
    f.tube("hull", [pipe[0] + V((1.4, 0.35, -0.22)), pipe[0] + V((0.6, 0.12, -0.08)), *pipe], 0.20, 14)
    f.tube("gap", [pipe[-1] + V((0.02, 0, 0)), pipe[-1] - V((0.05, 0, 0))], 0.13, 12)


def fin(mat, root, tip, thick, out, rows=9, caps=True, cut=(0.0, 1.0), n=15):
    """a tapering streamlined blade; root and tip are (leading edge, chord), `cut` keeps a share of the chord"""
    (a, ca), (b, cb) = root, tip
    across, grid = FORE.cross(out).normalized(), []
    ts = [cut[0] + (cut[1] - cut[0]) * (1 - math.cos(math.pi * k / (n - 1))) / 2 for k in range(n)]
    for s in np.linspace(0, 1, rows):
        lead, chord, wide = V(a).lerp(V(b), s), lerp(ca, cb, s), thick * lerp(1, 0.62, s)
        edge = lambda t, d: lead - FORE * (chord * t) + across * (d * wide * max(foil(t), 0.02))
        grid.append([edge(t, 1) for t in ts] + [edge(t, -1) for t in ts[::-1]])
    if caps:
        last = grid[-1]
        middle = [(p + q) / 2 for p, q in zip(last, last[::-1])]
        for h, w in ((0.035, 0.85), (0.055, 0.5), (0.06, 0.05)):
            grid.append([m + (p - m) * w + out * h for p, m in zip(last, middle)])
    middle = (V(a) + V(b)) / 2 - FORE * ((ca + cb) / 4 * (cut[0] + cut[1]))
    sheet(mat, grid, middle, closed=True)


def tail():
    r0, r1 = girth(TAIL) - 0.5, girth(FLAP) - 0.6
    lead = lambda out, s, tip, swept: (V((TAIL + 0.6 - swept * s, 0, AXIS)) + out * lerp(r1, tip, s))
    for out, tip, mat, sweep, chord in ((UP, 8.0, "rudders", 1.5, (8.4, 5.4)), (-UP, 6.9, "rudders", 1.5, (8.4, 5.6)), (V((0, 1, 0)), 7.6, "planes", 1.9, (8.4, 5.0)), (V((0, -1, 0)), 7.6, "planes", 1.9, (8.4, 5.0))):
        a, b = lead(out, 0, tip, sweep), lead(out, 1, tip, sweep)
        hinge = [(TAIL + 0.6 - FLAP) / chord[0], (TAIL + 0.6 - sweep - FLAP) / chord[1]]
        fixed = V((0, 0, 0))
        thick = 0.42
        across = FORE.cross(out).normalized()

        def section(s, x):
            c, l = lerp(*chord, s), TAIL + 0.6 - sweep * s
            return thick * lerp(1, 0.62, s) * max(foil((l - x) / c), 0.02)

        def blade(name, ahead, astern, s0, round_nose=False):
            grid = []
            for s in np.linspace(s0, 1, 10):
                x0, x1 = ahead(s), astern(s)
                xs = [x0 + (x1 - x0) * (1 - math.cos(math.pi * k / 13)) / 2 for k in range(14)]
                wide = [section(s, x) * (math.sqrt(clamp((x0 - x) / 0.30)) * 0.97 + 0.03 if round_nose else 1) for x in xs]
                at = V((0, 0, AXIS)) + out * lerp(r1, tip, s)
                grid.append([at + FORE * x + across * w for x, w in zip(xs, wide)] + [at + FORE * x - across * w for x, w in zip(xs[::-1], wide[::-1])])
            for end, sign in ((grid[-1], 1), (grid[0], -1)):
                middle = [(p + q) / 2 for p, q in zip(end, end[::-1])]
                caps = [[m + (p - m) * w + out * (h * sign) for p, m in zip(end, middle)] for h, w in ((0.04, 0.8), (0.06, 0.03))]
                grid = grid + caps if sign == 1 else caps[::-1] + grid
            sheet(name, grid, V((0, 0, AXIS)) + out * ((r1 + tip) / 2) + FORE * ((ahead(0.5) + astern(0.5)) / 2), closed=True)

        blade("fin", lambda s: TAIL + 0.6 - sweep * s, lambda s: FLAP + 0.02, 0.0)
        blade(mat, lambda s: FLAP - 0.03, lambda s: TAIL + 0.6 - sweep * s - lerp(*chord, s), 0.17, True)
        if mat == "planes":
            centre = V((TAIL - 3.6, 0, AXIS)) + out * (tip + 0.06)
            with f.wall(centre, FORE, UP):
                f.prism("fin", rounded([(-2.6, -1.35, 0.5), (1.4, -1.35, 0.9), (2.5, -0.2, 0.4), (2.5, 0.2, 0.4), (1.4, 1.35, 0.9), (-2.6, 1.35, 0.5)], 6), -0.055, 0.055, 0.03, 2)
    p = V((TAIL - 1.6, 0, AXIS + 8.05))
    f.lathe("iron", p, p + UP * 0.16, [(0.09, 0), (0.08, 1)], 14)
    f.lathe("lamp", p + UP * 0.16, p + UP * 0.32, [(0.07, 0), (0.08, 0.5), (0.03, 1)], 14)


def screw():
    """seven swept, skewed blades"""
    f.lathe("screw", SCREW + FORE * 1.15, SCREW - FORE * 1.6, [(0.66, 0), (0.70, 0.05), (0.72, 0.35), (0.66, 0.6), (0.50, 0.78), (0.28, 0.92), (0.02, 1)], 40)
    for k in range(7):
        a0, grid = math.tau * k / 7, []
        for t in np.linspace(0.20, 1.0, 17):
            r = BLADE * t
            chord = 1.18 * max(math.sin(math.pi * clamp(0.16 + 0.80 * t)), 0) ** 0.75 * (1 - 0.35 * ease(t, 0.85, 1.0)) + 0.04
            pitch, skew, thick = math.atan2(0.85, 2.1 * t), 0.95 * ((t - 0.2) / 0.8) ** 1.7, lerp(0.16, 0.018, t ** 0.7)
            ts = [(1 - math.cos(math.pi * j / 10)) / 2 for j in range(11)]

            def spot(s, d):
                u, h = (s - 0.5) * chord, d * thick * max(foil(s), 0.04) + 0.05 * chord * (1 - (2 * s - 1) ** 2)
                along, round_ = u * math.sin(pitch) + h * math.cos(pitch), u * math.cos(pitch) - h * math.sin(pitch)
                a = a0 + skew + round_ / r
                return SCREW + V((-along - 0.42 * ((t - 0.2) / 0.8) ** 1.6, r * math.cos(a), r * math.sin(a)))

            grid.append([spot(s, 1) for s in ts] + [spot(s, -1) for s in ts[::-1][1:-1]])
        end = sum(grid[-1], V((0, 0, 0))) / len(grid[-1])
        grid.append([p.lerp(end, 0.94) for p in grid[-1]])
        sheet("screw", grid, sum((p for row in grid for p in row), V((0, 0, 0))) / (len(grid) * len(grid[0])), closed=True)


def sail_half(x, z=5.0):
    t = clamp((SAIL_FORE - x) / SAIL_LONG)
    return SAIL_HALF * foil(t)


def sail():
    ts = [t ** 2 for t in np.linspace(0, 0.55, 15)] + list(np.linspace(0.34, 1, 20))
    well = [(SAIL_FORE - x) / SAIL_LONG for x in (WELL[1], WELL[0])]
    ts = sorted([t for t in ts if all(abs(t - w) > 0.012 for w in well)] + well)
    xs = [SAIL_FORE - SAIL_LONG * t for t in ts]

    def outline(z):
        flare = 0.55 * math.exp(-max(z - 2.7, 0) / 0.34)
        inset = 0.0 if z < SAIL_TOP - 0.24 else 0.24 - math.sqrt(max(0.24 ** 2 - (z - SAIL_TOP + 0.24) ** 2, 0))
        out = []
        for x, t in zip(xs, ts):
            w = SAIL_HALF * foil(t) + flare * min(1, 3.2 * math.sqrt(t) + 0.05)
            w = max(w - inset * min(1, 4 * math.sqrt(t)), 0.012)
            ends = flare * 1.2 * (1 - t) ** 6 - flare * 1.6 * t ** 8 - inset * 0.8 * (1 - t) ** 8 + inset * t ** 8
            out.append(V((x + ends, w, z)))
        return out

    zs = [1.9, 2.4, 2.7, 2.85, 3.0, 3.2, 3.5, 4.0] + list(np.linspace(5, SAIL_TOP - 0.24, 7)) + [SAIL_TOP - 0.24 * (1 - math.sin(a)) for a in np.linspace(0.3, math.pi / 2, 5)]
    rows = []
    for z in zs:
        one = outline(z)
        rows.append(one + [V((p.x, -p.y, p.z)) for p in one[::-1]])
    sheet("sail", rows, (36, 0, 6), closed=True)
    edge = outline(SAIL_TOP)
    for (p, a), (q, b) in zip(zip(edge, ts), zip(edge[1:], ts[1:])):
        inside = a >= well[0] - 1e-6 and b <= well[1] + 1e-6
        for side in SIDES:
            low = WELL[2] if inside else 0.0
            quad = [V((p.x, side * p.y, SAIL_TOP)), V((q.x, side * q.y, SAIL_TOP)), V((q.x, side * min(low, q.y), SAIL_TOP)), V((p.x, side * min(low, p.y), SAIL_TOP))]
            f.add("sail", quad, [[0, 1, 2, 3][::side]])
    for side in SIDES:
        for x, z in ((40.0, 4.2),):
            w = sail_half(x)
            slope = (V((x - 0.2, side * sail_half(x - 0.2), 0)) - V((x + 0.2, side * sail_half(x + 0.2), 0))).normalized() * -side
            with f.wall((x - 1.2, side * sail_half(x - 1.2), 4.15), slope, UP):
                path = rounded([(-0.38, -0.95, 0.16), (0.38, -0.95, 0.16), (0.38, 0.95, 0.16), (-0.38, 0.95, 0.16)], 5)
                f.tube("gap", [V((p.x, p.y, 0.0)) for p in path], 0.014, 6, closed=True)
                f.box("gap", (0.24, 0, 0.0), (0.05, 0.22, 0.02), 0.008, 1)
        ladder(33.4, side)


def sail_side(x, z):
    t = clamp((SAIL_FORE - x) / SAIL_LONG)
    return sail_half(x) + 0.55 * math.exp(-max(z - 2.7, 0) / 0.34) * min(1, 3.2 * math.sqrt(t) + 0.05)


def ladder(x, side, wide=0.42, proud=0.17):
    """a fixed ladder from the casing to the top of the sail, its rails turned over the edge as handholds"""
    foot, crown = deck(x, sail_side(x, 2.7)) + 0.02, SAIL_TOP + 0.86
    for s in SIDES:
        at = x + s * wide / 2
        stand = lambda z: V((at, side * (sail_side(at, z) + proud), z))
        climb = [stand(z) for z in (foot, *np.arange(3.0, 4.2, 0.2), *np.arange(4.6, SAIL_TOP, 0.8), SAIL_TOP - 0.1, crown - 0.16)]
        over = [V((at, side * (sail_side(at, crown) + proud - d), crown - h)) for d, h in ((0.17 - 0.17 * math.cos(t) if t < math.pi / 2 else 0.40 - 0.17 * math.cos(t), 0.17 - 0.17 * math.sin(t)) for t in np.linspace(0.2, math.pi, 12))]
        landing = V((at, side * (sail_side(at, crown) + proud - 0.57), SAIL_TOP))
        f.tube("iron", [*climb, *over, landing], 0.024, 10)
        f.lathe("iron", landing, landing + UP * 0.03, [(0.060, 0), (0.055, 1), (0.01, 1)], 16)
        f.lathe("iron", stand(foot) - UP * 0.03, stand(foot) + UP * 0.02, [(0.060, 0), (0.055, 1), (0.01, 1)], 16)
        for z in np.arange(3.9, SAIL_TOP - 0.2, 1.24):
            root = V((at, side * (sail_side(at, z) - 0.01), z))
            out = (stand(z) - root).normalized()
            f.rod("iron", root, stand(z), 0.017, 10)
            f.lathe("iron", root, root + out * 0.026, [(0.055, 0), (0.050, 0.8), (0.018, 1)], 16)
    for z in np.arange(foot + 0.30, SAIL_TOP + 0.02, 0.30):
        ends = [V((x + s * wide / 2, side * (sail_side(x + s * wide / 2, z) + proud), z)) for s in SIDES]
        f.rod("steel", *ends, 0.0165, 12)


def cockpit():
    """the open watch position in the top of the sail"""
    x1, x0, half, floor_ = WELL[1], WELL[0], WELL[2], WELL[3]
    c = V(((x0 + x1) / 2, 0, 0))
    walls = [V((x0, -half, 0)), V((x1, -half, 0)), V((x1, half, 0)), V((x0, half, 0))]
    for a, b in zip(walls, walls[1:] + walls[:1]):
        f.add("tub", [a + UP * floor_, b + UP * floor_, b + UP * SAIL_TOP, a + UP * SAIL_TOP], [[3, 2, 1, 0]])
    plate("iron", [(p.x, p.y) for p in walls], floor_, [circle(*BRIDGE_HATCH, HATCH_RIM, 56)])
    clear = HATCH_RIM + 0.10
    def spans(off, low, high, about=0.0):
        near = math.sqrt(max(clear ** 2 - off ** 2, 0))
        return [(a, b) for a, b in (((low, about - near), (about + near, high)) if near else ((low, high),)) if b - a > 0.05]
    for x in np.arange(x0 + 0.05, x1, 0.075):
        for a, b in spans(x - BRIDGE_HATCH[0], 0.02 - half, half - 0.02):
            f.box("matting", (x, (a + b) / 2, floor_ + 0.02), (0.035, b - a, 0.03), 0.008, 1)
    for y in np.arange(-half + 0.1, half, 0.24):
        for a, b in spans(y, x0 + 0.02, x1 - 0.02, BRIDGE_HATCH[0]):
            f.box("matting", ((a + b) / 2, y, floor_ + 0.012), (b - a, 0.03, 0.022), 0.006, 1)
    f.torus("matting", (*BRIDGE_HATCH, floor_ + 0.018), UP, clear, 0.016, 56, 8)
    for s in SIDES:
        for x in np.arange(x0 + 0.24, x1, 0.47):
            f.box("tub", (x, s * (half - 0.03), (floor_ + SAIL_TOP) / 2 - 0.05), (0.05, 0.06, SAIL_TOP - floor_ - 0.1), 0.012, 1)
        f.box("tub", (c.x, s * (half - 0.04), floor_ + 0.72), (x1 - x0 - 0.02, 0.09, 0.045), 0.012, 2)
    lip = rounded([(x0, -half, 0.10), (x1, -half, 0.10), (x1, half, 0.10), (x0, half, 0.10)], 6)
    f.tube("rubber", [V((p.x, p.y, SAIL_TOP + 0.012)) for p in lip], 0.034, 8, closed=True)
    fore = x1 + 0.10
    screen = lambda y, h: V((fore + 0.40 - 0.34 * h - 0.62 * (abs(y) / 0.86) ** 2.2, y, SAIL_TOP + h))
    ys = np.linspace(-0.86, 0.86, 19)
    sheet("perspex", [[screen(y, h) for y in ys] for h in (0.03, 0.12, 0.21, 0.30)], (fore - 3, 0, SAIL_TOP))
    f.tube("rubber", [screen(y, 0.02) for y in ys], 0.018, 6)
    f.tube("steel", [screen(-0.86, 0.02), *[screen(y, 0.31) for y in ys], screen(0.86, 0.02)], 0.012, 8)
    for y in (-0.42, 0.42):
        f.tube("steel", [screen(y, h) for h in (0.02, 0.15, 0.31)], 0.009, 6)
    p = V((x1 - 0.14, 0.0, SAIL_TOP - 0.10))
    f.box("iron", p - UP * 0.10, (0.26, 0.52, 0.20), 0.03, 2)
    with f.wall(p + V((-0.02, 0, 0.012)), (0, -1, 0), V((0.94, 0, 0.34))):
        f.lathe("iron", (0, 0, -0.03), (0, 0, 0.03), [(0.115, 0), (0.115, 0.8), (0.100, 1), (0.092, 1), (0.092, 0.7)], 36)
        around = [(math.cos(t), math.sin(t)) for t in np.linspace(0, math.tau, 40, endpoint=False)]
        f.add("dial", [V((0.094 * a, 0.094 * b, 0.013)) for a, b in around], [list(range(40))], [[(0.5 + 0.49 * a, 0.5 + 0.49 * b) for a, b in around]])
        for s in SIDES:
            f.lathe("rubber", (0.19 * s, 0.02, 0), (0.19 * s, 0.02, 0.035), [(0.026, 0), (0.024, 0.8), (0.016, 1)], 16)
            f.rod("red" if s > 0 else "brass", (0.19 * s, -0.055, 0), (0.19 * s, -0.055, 0.02), 0.011, 10)
    f.box("iron", (x1 - 0.05, -0.44, SAIL_TOP - 0.36), (0.10, 0.18, 0.28), 0.02, 2)
    f.cable("cable", [(x1 - 0.10, -0.44, SAIL_TOP - 0.46), (x1 - 0.20, -0.42, SAIL_TOP - 0.72), (x1 - 0.13, -0.30, SAIL_TOP - 0.80), (x1 - 0.09, -0.24, SAIL_TOP - 0.36)], 0.009, 6, 8)
    f.box("rubber", (x1 - 0.10, -0.26, SAIL_TOP - 0.33), (0.045, 0.055, 0.20), 0.018, 2)
    rail = 1.02
    posts = [(x0 - 0.18, 0.92), (x0 - 1.05, 0.92), (x0 - 1.9, 0.86)]
    for s in SIDES:
        pts = [V((x, s * y, SAIL_TOP)) for x, y in posts]
        for p in pts:
            f.tube("steel", [p, p + UP * rail], 0.018, 8)
            f.lathe("iron", p, p + UP * 0.03, [(0.045, 0), (0.04, 1)], 12)
        for h in (0.52, rail):
            f.tube("steel", [p + UP * h for p in pts], 0.014 if h < 1 else 0.018, 8)
    f.tube("steel", [V((posts[-1][0], y, SAIL_TOP + rail)) for y in (-posts[-1][1], posts[-1][1])], 0.018, 8)


def collar(x, y, r):
    f.lathe("gap", (x, y, SAIL_TOP), (x, y, SAIL_TOP + 0.006), [(r + 0.06, 0), (r + 0.06, 1)], 32)
    f.torus("iron", (x, y, SAIL_TOP + 0.006), UP, r + 0.075, 0.022, 36, 8)


def masts():
    low = 1.6
    x, y = 35.45, 0.42
    collar(x, y, 0.13)
    f.lathe("scope", (x, y, low), (x, y, 16.9), [(0.125, 0), (0.125, 0.74), (0.120, 0.745), (0.085, 0.80), (0.082, 0.97), (0.095, 0.985), (0.095, 1)], 28)
    f.lathe("scope", (x, y, 16.9), (x, y, 17.62), [(0.12, 0), (0.14, 0.06), (0.14, 0.72), (0.12, 0.88), (0.06, 1), (0.02, 1)], 28)
    f.box("scope", (x + 0.11, y, 17.24), (0.14, 0.20, 0.30), 0.03, 2)
    f.box("scopeglass", (x + 0.172, y, 17.25), (0.02, 0.145, 0.20), 0.008, 2)
    x, y = 34.75, -0.40
    collar(x, y, 0.15)
    f.lathe("mast", (x, y, low), (x, y, 15.6), [(0.15, 0), (0.15, 0.72), (0.13, 0.73), (0.10, 0.76), (0.10, 1)], 26)
    f.lathe("mast", (x, y, 15.6), (x, y, 16.3), [(0.16, 0), (0.19, 0.08), (0.19, 0.8), (0.14, 0.95), (0.02, 1)], 26)
    f.lathe("mast", (x, y, 16.3), (x, y, 17.5), [(0.022, 0), (0.014, 1)], 8)
    for a in np.linspace(0, math.tau, 8, endpoint=False):
        f.box("mast", (x + 0.19 * math.cos(a), y + 0.19 * math.sin(a), 15.95), (0.05, 0.05, 0.34), 0.015, 1)
    x, y = 36.62, -0.28
    collar(x, y, 0.11)
    f.lathe("radar", (x, y, low), (x, y, 14.2), [(0.11, 0), (0.11, 0.8), (0.085, 0.82), (0.085, 1)], 22)
    f.lathe("radar", (x, y, 14.2), (x, y, 14.42), [(0.16, 0), (0.16, 0.7), (0.10, 1)], 22)
    for s in SIDES:
        f.rod("radar", (x + 0.0, y, 14.42), (x, y, 14.56), 0.05, 12)
    with f.wall((x, y, 14.62), (0, 1, 0), UP):
        f.box("radar", (0, 0, 0.02), (1.55, 0.13, 0.17), 0.05, 2)
        f.box("radar", (0, 0, 0.11), (1.48, 0.09, 0.012), 0.005, 1)
    with f.wall((33.75, 0, low), FORE, (0, 1, 0)):
        shape = lambda k: [V((0.52 * k * math.cos(a), 0.25 * k * math.sin(a))) for a in np.linspace(0, math.tau, 28, endpoint=False)]
        f.prism("snorkel", shape(1.0), 0, 13.4 - low, 0.03, 2)
        f.prism("snorkel", [p + V((0.03, 0)) for p in shape(1.18)], 13.0 - low, 13.95 - low, 0.10, 3)
    for h in (13.25, 13.45, 13.65):
        f.tube("snorkel", [V((33.78 + 0.625 * math.cos(a), 0.303 * math.sin(a), h)) for a in np.linspace(0, math.tau, 32, endpoint=False)], 0.022, 6, closed=True)
    f.tube("gap", [V((33.75 + 0.56 * math.cos(a), 0.29 * math.sin(a), SAIL_TOP + 0.004)) for a in np.linspace(0, math.tau, 32, endpoint=False)], 0.03, 6, closed=True)
    x, y = 32.6, 0.0
    f.lathe("iron", (x, y, SAIL_TOP - 0.02), (x, y, 14.6), [(0.05, 0), (0.045, 0.5), (0.030, 0.9), (0.028, 1)], 14)
    f.tube("iron", [V((x, -0.42, 13.2)), V((x, 0.42, 13.2))], 0.018, 8)
    for s in SIDES:
        f.lathe("iron", (x, 0.42 * s, 13.18), (x, 0.42 * s, 13.32), [(0.05, 0), (0.05, 1)], 12)
        f.tube("cable", [V((x, 0.42 * s, 13.2)), V((x + 1.0, 0.75 * s, SAIL_TOP + 1.0))], 0.004, 4)
    f.lathe("lamp", (x + 0.10, 0, 13.6), (x + 0.10, 0, 13.82), [(0.06, 0), (0.075, 0.4), (0.03, 1)], 14)
    f.box("iron", (x + 0.05, 0, 13.58), (0.20, 0.13, 0.04), 0.01, 1)
    f.lathe("beacon", (x, 0, 14.6), (x, 0, 14.80), [(0.055, 0), (0.07, 0.4), (0.03, 1)], 14)
    for s, mat in ((1, "navRed"), (-1, "navGreen")):
        y = s * (sail_half(38.6) - 0.0)
        f.box("iron", (38.6, y, 9.9), (0.34, 0.10, 0.20), 0.04, 2)
        f.lathe(mat, (38.62, y + 0.03 * s, 9.84), (38.62, y + 0.03 * s, 9.98), [(0.055, 0), (0.06, 0.5), (0.05, 1)], 14)


def sail_planes():
    for side in SIDES:
        out = V((0, side, 0))
        root = sail_half(PLANE.x) - 0.10
        f.lathe("sail", PLANE + out * (root - 0.05), PLANE + out * (root + 0.16), [(0.62, 0), (0.62, 0.4), (0.50, 1)], 32)
        fin("sailplanes", (PLANE + out * (root + 0.13) + FORE * 1.15, 3.1), (PLANE + out * 6.7 + FORE * 0.72, 1.95), 0.24, out, 10)


def marks():
    """draught figures at the bow and on the rudder"""
    for side in SIDES:
        for k, n in enumerate(range(28, 38, 2)):
            z = AXIS - RADIUS + (n - 26.6) * 0.3048 + 8.8
            if z > 0.9:
                continue
            for x, name in ((69.0, str(n)), (-52.0, str(n))):
                a = max(math.acos(clamp((z - AXIS) / girth(x), -1, 1)), 0.02)
                y = girth(x) * math.sin(a)
                n_ = V(((girth(x - 0.1) - girth(x + 0.1)) / 0.2, side * math.sin(a), math.cos(a))).normalized()
                right = (V((-side, 0, 0)) - n_ * n_.x * -side).normalized()
                lettering_on("white", name, V((x, side * y, z)) + n_ * 0.006, right, n_.cross(right), 0.22, 0.004, "Arial Bold.ttf")
        for n in range(6):
            z = 0.4 + 0.5 * n
            w = 0.42 * lerp(1, 0.62, 0.7) * 0.97
            lettering_on("white", str(28 + 2 * n), V((TAIL - 1.75, side * (w + 0.012), z)), (-side, 0, 0), UP, 0.20, 0.006, "Arial Bold.ttf")


VIEWS = {
    "whole": ((150, 130, 46), (0, 0, 0), 40), "bow": ((118, 34, 14), (62, 0, 0), 40), "sail": ((60, 17, 14.5), (36, 0, 7), 32), "sailaft": ((18, 9, 15), (36, 0, 9), 32), "ladder": ((29.5, 11.0, 8.2), (33.4, 1.3, 7.0), 40), "ladderfoot": ((31.6, 5.0, 4.6), (33.4, 1.8, 3.6), 32), "laddertop": ((31.2, 4.2, 12.6), (33.4, 1.0, 10.9), 32), "cockpit": ((36.6, 0.25, 12.9), (39.6, 0, 10.4), 20), "deck": ((27, 2.6, 7.5), (0, 0, 2.6), 26), "hatch": ((22, 3.6, 5.2), (18, 0.6, 2.9), 28),
    "stern": ((-100, 14, 4), (-76, 0, AXIS), 34), "screw": ((-93, 5, -2), (-83, 0, AXIS), 34), "belly": ((70, 26, -16), (40, 0, -5), 34), "after": ((-96, 40, 16), (-40, 0, 0), 36), "side": ((0, 190, 4), (0, 0, 0), 36), "eye": ((38.75, 0, 11.38), (60, 0, 9.0), 22),
}
PARTS = (hull, hatches, escape_hatches, safety_track, deck_fittings, belly, tail, screw, sail, cockpit, masts, sail_planes, marks)


def picture_it(names, sea=True):
    assemble("submarine", PARTS, COLOURS, {})
    use_gpu(24)
    scene = bpy.context.scene
    scene.view_settings.view_transform = "AgX"
    scene.world = bpy.data.worlds.new("sky")
    scene.world.use_nodes = True
    scene.world.node_tree.nodes["Background"].inputs[0].default_value = (0.60, 0.72, 0.88, 1)
    scene.world.node_tree.nodes["Background"].inputs[1].default_value = 1.6
    sun = bpy.data.objects.new("sun", bpy.data.lights.new("sun", "SUN"))
    sun.data.energy, sun.data.angle, sun.rotation_euler = 6, 0.01, (-0.75, 0.45, 0.25)
    scene.collection.objects.link(sun)
    for name in names:
        look(f"su-{name}", *VIEWS[name], (1200, 760), 0.2)


if __name__ == "__main__":
    mode = sys.argv[sys.argv.index("--") + 1]
    if mode == "look":
        picture_it(sys.argv[sys.argv.index("--") + 2:] or list(VIEWS))
    else:
        room.walls = {}
        bake("submarine", PARTS, mode, {}, [], COLOURS, {})
