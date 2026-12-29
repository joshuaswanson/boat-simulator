"""Builds the castaway's raft and writes /tmp/lv1/raft-raw.glb and /tmp/lv1/raft_light.npy.
Run: blender -b --factory-startup --python raft.py -- look|draft|final [views]"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from motoryacht_kit import *
from room_bake import assemble, bake, look

COLOURS = {
    "log": ((0.30, 0.25, 0.20), 0.85), "pole": ((0.34, 0.29, 0.23), 0.8), "spar": ((0.31, 0.26, 0.20), 0.8), "cut": ((0.55, 0.42, 0.27), 0.85), "lash": ((0.095, 0.060, 0.036), 0.95), "sparlash": ((0.095, 0.060, 0.036), 0.95), "cord": ((0.25, 0.17, 0.10), 0.95),
    "canvas": ((0.52, 0.43, 0.30), 0.9), "board": ((0.40, 0.31, 0.21), 0.85), "iron": ((0.10, 0.07, 0.05), 0.7), "wire": ((0.16, 0.13, 0.11), 0.5), "tin": ((0.09, 0.20, 0.24), 0.5), "glass": ((0.75, 0.78, 0.74), 0.1), "flame": ((1.0, 0.6, 0.2), 0.5), "leaf": ((0.30, 0.20, 0.10), 0.9), "husk": ((0.20, 0.115, 0.055), 0.95), "shell": ((0.11, 0.060, 0.032), 0.6), "meat": ((0.80, 0.76, 0.66), 0.6), 
    "stump": ((0.27, 0.22, 0.17), 0.85), "oarport": ((0.36, 0.29, 0.21), 0.75), "oarstar": ((0.36, 0.29, 0.21), 0.75), "bladeport": ((0.62, 0.47, 0.24), 0.7), "bladestar": ((0.62, 0.47, 0.24), 0.7),
}
SIDES = (1, -1)
UP = V((0, 0, 1))
rng = random.Random(7)
lerp = lambda a, b, t: a + (b - a) * t
BEAMS = (-1.72, -0.92, -0.05, 0.85, 1.62)
BEAM_AT, DECK, SAIL_X = 0.235, 0.345, 1.22
THOLE, OAR = V((-0.92, 1.36, 0.83)), (1.02, 2.45)
LANTERN = V((0.52, -1.30, 1.46))
HEAD, FOOT, HEAD_HALF, FOOT_HALF = 2.28, 0.98, 0.98, 0.92


def rough(k, t, seed):
    return 0.5 * math.sin(3 * k + 5.1 * t + seed) + 0.3 * math.sin(5 * k - 9.7 * t + 1.7 * seed) + 0.2 * math.sin(2 * k + 21 * t + 2.3 * seed)


def timber(mat, points, r0, r1, sides=14, knots=2, steps=8, ends="hewn", gnarl=0.07):
    """a crooked trunk through `points`, thinning from r0 to r1, its grain laid along the texture"""
    path = f.curve(points, steps)
    far = [0.0]
    for a, b in zip(path, path[1:]):
        far.append(far[-1] + (b - a).length)
    seed, shift, n = rng.uniform(0, 90), rng.uniform(0, 0.55), len(path)
    lumps = [(rng.uniform(0.1, 0.9) * far[-1], rng.uniform(0, math.tau), rng.uniform(0.16, 0.36)) for _ in range(knots)]
    side, rows, at = (path[1] - path[0]).orthogonal().normalized(), [], []

    def ring(p, along, r, t, swell=1.0):
        over = along.cross(side)
        out = []
        for k in range(sides):
            a = math.tau * k / sides
            bump = sum(h * math.exp(-((t - at_) / (1.5 * r0)) ** 2 - ((math.atan2(math.sin(a - w), math.cos(a - w))) / 0.55) ** 2) for at_, w, h in lumps)
            out.append(p + (side * math.cos(a) + over * math.sin(a)) * r * swell * (1 + gnarl * rough(a, t / max(r0, 0.05) * 0.14, seed) + bump))
        return out

    for i, p in enumerate(path):
        along = (path[min(i + 1, n - 1)] - path[max(i - 1, 0)]).normalized()
        side = (side - along * side.dot(along)).normalized()
        r = lerp(r0, r1, far[i] / far[-1])
        if i == 0 and ends == "hewn":
            rows.append(ring(p - along * r * 0.35, along, r * 0.55, far[i]))
            at.append(far[i] - r * 0.5)
        rows.append(ring(p, along, r, far[i]))
        at.append(far[i])
        if i == n - 1 and ends == "hewn":
            rows.append(ring(p + along * r * 0.35, along, r * 0.55, far[i]))
            at.append(far[i] + r * 0.5)
    verts = [p for row in rows for p in row]
    faces, uvs = [], []
    for i in range(len(rows) - 1):
        for k in range(sides):
            j = (k + 1) % sides
            faces.append([i * sides + k, i * sides + j, (i + 1) * sides + j, (i + 1) * sides + k])
            uvs.append([(k / sides, shift + at[i] / 16), ((k + 1) / sides, shift + at[i] / 16), ((k + 1) / sides, shift + at[i + 1] / 16), (k / sides, shift + at[i + 1] / 16)])
    f.add(mat, verts, faces, uvs)
    for row, flip in ((rows[0], True), (rows[-1], False)):
        order = list(range(sides))[::-1] if flip else list(range(sides))
        f.add("cut" if ends == "hewn" and mat in ("log", "pole") else mat, row, [order], [[(0.5 + 0.5 * math.cos(math.tau * k / sides), 0.5 + 0.5 * math.sin(math.tau * k / sides)) for k in order]])
    return path


def bind(mat, centre, a, b, ra, rb, gap, turns=3, r=0.0075):
    """square lashing: turns taken alternately about both spars where they cross"""
    centre, a, b = V(centre), V(a).normalized(), V(b).normalized()
    n = a.cross(b).normalized()
    if n.z < 0:
        n = -n
    for spar, other, r_s, r_o, lift in ((a, b, ra, rb, 1), (b, a, rb, ra, -1)):
        across = n.cross(spar).normalized()
        for k in range(turns):
            for s in SIDES:
                off = s * (r_o + r * 1.1 + 2.05 * r * k)
                wide, tall = r_s + r * 0.6, (ra + rb + abs(gap)) / 2 + r
                ring = []
                for m in range(16):
                    t = math.tau * m / 16
                    c, d = math.cos(t), math.sin(t)
                    ring.append(centre + spar * (off + 0.006 * math.sin(2 * t + k)) + across * wide * math.copysign(abs(c) ** 0.7, c) + n * tall * math.copysign(abs(d) ** 0.7, d))
                f.tube(mat, ring, r, 6, closed=True)
    for _ in range(2):
        way = (a * rng.uniform(-1, 1) + b * rng.uniform(-1, 1)).normalized()
        start = centre + n * ((ra + rb) / 2 + 0.01) + way * 0.03
        f.cable(mat, [start, start + way * 0.05 + n * 0.02, start + way * 0.10 - n * 0.01, start + way * rng.uniform(0.13, 0.20) - UP * rng.uniform(0.03, 0.10)], r * 0.7, 4, 5)


def wrap(mat, a, b, r, turns, thick=0.0075):
    """cord wound close about a spar"""
    a, b = V(a), V(b)
    axis = (b - a).normalized()
    side = axis.orthogonal().normalized()
    over = axis.cross(side)
    f.tube(mat, [a.lerp(b, k / (turns * 12)) + (side * math.cos(math.tau * k / 12) + over * math.sin(math.tau * k / 12)) * (r + thick * 0.8) for k in range(turns * 12 + 1)], thick, 6)


def logs():
    for s in SIDES:
        timber("log", [(-2.55, s * 1.20, -0.03), (-1.6, s * 1.25, 0.00), (-0.5, s * 1.22, 0.02), (0.7, s * 1.27, 0.00), (1.8, s * 1.20, 0.03), (2.45, s * 1.10, 0.12), (2.85, s * 1.02, 0.30)], 0.185, 0.125, 24, 5, 9)
    for y, a, b, r in ((0.62, -2.2, 2.35, 0.135), (0.02, -2.35, 2.15, 0.145), (-0.60, -2.15, 2.45, 0.130)):
        timber("log", [(a, y + 0.03, -0.01), (lerp(a, b, 0.35), y - 0.03, 0.02), (lerp(a, b, 0.7), y + 0.03, 0.01), (b, y - 0.02, 0.05)], r, r * 0.8, 20, 4, 9)


def beam_line(x):
    k = BEAMS.index(x)
    lean = (0.05, -0.04, 0.03, -0.05, 0.04)[k]
    return lambda y: V((x + lean * y, y, BEAM_AT + 0.006 * math.sin(3 * y + k)))


def beams():
    for x in BEAMS:
        at = beam_line(x)
        ends = 1.58 + rng.uniform(0, 0.22), -1.56 - rng.uniform(0, 0.22)
        timber("pole", [at(y) for y in np.linspace(*ends, 6)], 0.062, 0.050, 14, 3)
        for y, r in ((1.235, 0.165), (0.61, 0.12), (0.0, 0.13), (-0.60, 0.115), (-1.235, 0.165)):
            p = at(y)
            bind("lash", (p.x, y, 0.125 if abs(y) > 1 else 0.12), (1, 0, 0), (0.0, 1, 0), r, 0.058, 0, 3, 0.0085)


def deck():
    y, k = 1.06, 0
    while y > -1.08:
        r = rng.uniform(0.030, 0.056)
        a, b = -1.88 - rng.uniform(0, 0.42), 1.74 + rng.uniform(0, 0.62)
        if k % 5 == 3:
            b = rng.uniform(0.98, 1.10)
        skew, sway, turn = rng.uniform(-0.09, 0.09), rng.uniform(0.010, 0.034), rng.uniform(0, 6)
        line = [V((lerp(a, b, t), y + skew * (t - 0.5) + sway * math.sin(rng.uniform(5, 8) * t + turn), DECK + r - 0.045 + (0.012 * math.sin(5 * t + 2 * k)))) for t in np.linspace(0, 1, 6)]
        thick_aft = rng.random() < 0.5
        timber("pole", line, *((r, r * 0.78) if thick_aft else (r * 0.78, r)), 12, rng.randint(1, 4))
        for x in BEAMS:
            if a + 0.05 < x < b - 0.05:
                t = (x - a) / (b - a)
                p = min(line, key=lambda q: abs(q.x - x)).y
                bind("lash", (beam_line(x)(p).x, p, (BEAM_AT + DECK + r - 0.045) / 2), (1, 0, 0), (0, 1, 0), r, 0.056, (DECK + r - 0.045 - BEAM_AT) - r - 0.056, 2, 0.0065)
        y -= 2 * r + rng.uniform(0.012, 0.040)
        k += 1
    timber("pole", [(-1.78, 1.52, 0.465), (-1.74, 0.5, 0.475), (-1.77, -0.4, 0.470), (-1.72, -1.50, 0.465)], 0.052, 0.044, 12, 3)
    for y in (1.20, 0.55, -0.15, -0.72, -1.20):
        bind("lash", (-1.75, y, 0.435), (1, 0, 0), (0, 1, 0), 0.045, 0.050, 0.0, 3)
    for s in SIDES:
        timber("pole", [(-2.0, s * 1.30, 0.345), (-0.6, s * 1.34, 0.350), (0.8, s * 1.31, 0.345), (1.95, s * 1.22, 0.36)], 0.050, 0.040, 12, 3)
        for x in BEAMS:
            bind("lash", (beam_line(x)(s * 1.32).x, s * 1.32, 0.292), (1, 0, 0), (0, 1, 0), 0.048, 0.054, 0.0, 3)


def tholes():
    for s in SIDES:
        foot = V((THOLE.x + 0.04, s * 1.40, 0.05))
        crotch = V((THOLE.x, s * THOLE.y, THOLE.z - 0.075))
        timber("pole", [foot, foot.lerp(crotch, 0.5) + V((0.015, 0, 0)), crotch], 0.050, 0.040, 12, 2)
        for d in SIDES:
            timber("pole", [crotch - V((0, 0, 0.03)), crotch + V((d * 0.055, 0, 0.055)), crotch + V((d * 0.075, 0, 0.165))], 0.030, 0.019, 10, 0)
        bind("lash", (THOLE.x + 0.01, s * 1.37, 0.345), (1, 0, 0), (0, 0, 1), 0.048, 0.045, 0.0, 4)
        wrap("lash", crotch - V((0, 0, 0.10)), crotch - V((0, 0, 0.01)), 0.041, 6)


def oars():
    """each oar lies along y through its thole, blade outboard"""
    inboard, outboard = OAR
    for s, loom, blade in ((1, "oarport", "bladeport"), (-1, "oarstar", "bladestar")):
        at = lambda d, dx=0, dz=0: V((THOLE.x + dx, s * (THOLE.y + d), THOLE.z + dz))
        timber(loom, [at(-inboard), at(-0.4, 0.008), at(0.5, -0.008, 0.01), at(1.4, 0.006), at(outboard - 0.12)], 0.021, 0.027, 12, 2, 8, "plain")
        wide = lambda t: 0.032 + 0.070 * min(t / 0.35, 1) ** 0.7 * (1 - 0.30 * max(t - 0.75, 0) / 0.25)
        rows = []
        for t in np.linspace(0, 1, 15):
            y, w = 1.72 + 0.73 * t, wide(t)
            thick = lerp(0.016, 0.007, t)
            rows.append([at(y, dx, dz) for dx, dz in ((-w, 0), (-w * 0.7, thick * 0.8), (0, thick), (w * 0.7, thick * 0.8), (w, 0), (w * 0.7, -thick * 0.8), (0, -thick), (-w * 0.7, -thick * 0.8))])
        verts = [p for row in rows for p in row]
        turn = (lambda q: q) if s > 0 else (lambda q: q[::-1])
        faces = [turn([i * 8 + k, i * 8 + (k + 1) % 8, (i + 1) * 8 + (k + 1) % 8, (i + 1) * 8 + k]) for i in range(14) for k in range(8)] + [turn(list(range(8))[::-1]), turn([14 * 8 + k for k in range(8)])]
        f.add(blade, verts, faces, [[(verts[v].x * 2 % 1 * 0.1, abs(verts[v].y) / 16) for v in q] for q in faces])
        for d in (1.76, 1.90, 2.06):
            wrap(loom, at(d), at(d + 0.05), 0.040, 4, 0.006)
        wrap(loom, at(-0.08), at(0.10), 0.0245, 11, 0.0065)
        wrap(loom, at(-inboard + 0.02), at(-inboard + 0.20), 0.0215, 14, 0.005)




def bellied(u, v):
    """where the canvas hangs, from yard to boom, filled by the wind"""
    fill = (1 - abs(u) ** 2.4) * math.sin(math.pi * (0.10 + 0.86 * (1 - v)))
    crease = 0.010 * math.sin(17 * u + 2.5 * math.sin(3 * v)) * (0.25 + v ** 3) + 0.006 * math.sin(9 * v + 6 * u)
    half = lerp(FOOT_HALF, HEAD_HALF, v) - 0.05 * math.sin(math.pi * v) * abs(u)
    return V((SAIL_X + 0.075 + 0.26 * fill + crease, u * half, lerp(FOOT, HEAD, v) - 0.035 * (1 - abs(u) ** 2) * (1 - v)))


def sail():
    """a square of patched canvas between a yard and a boom, on one crooked mast"""
    timber("spar", [V((SAIL_X, 0, 0.16)), V((SAIL_X + 0.03, 0.02, 0.9)), V((SAIL_X - 0.02, -0.02, 1.8)), V((SAIL_X, 0, HEAD + 0.34))], 0.052, 0.034, 14, 4)
    for z, half in ((HEAD + 0.045, HEAD_HALF + 0.14), (FOOT - 0.045, FOOT_HALF + 0.14)):
        timber("spar", [V((SAIL_X + 0.082, -half, z + 0.015)), V((SAIL_X + 0.082, 0, z)), V((SAIL_X + 0.082, half, z - 0.012))], 0.032, 0.024, 12, 3)
        bind("sparlash", (SAIL_X + 0.041, 0, z), (0, 1, 0), (0, 0, 1), 0.032, 0.044, 0.0, 3, 0.0065)
    us, vs = np.linspace(-1, 1, 61), np.linspace(0, 1, 61)
    n = len(us)
    for face in SIDES:
        verts = [bellied(u, v) + V((0.0015 * face, 0, 0)) for v in vs for u in us]
        quads = [[j * n + i, j * n + i + 1, (j + 1) * n + i + 1, (j + 1) * n + i][::face] for j in range(n - 1) for i in range(n - 1)]
        f.add("canvas", verts, quads, [[(us[i % n] / 2 + 0.5, vs[i // n]) for i in q] for q in quads])
    rim = [(u, 0) for u in us] + [(1, v) for v in vs[1:]] + [(u, 1) for u in us[::-1][1:]] + [(-1, v) for v in vs[::-1][1:-1]]
    f.tube("sparlash", [bellied(u, v) for u, v in rim], 0.0065, 6, closed=True)
    for v, z, count in ((1, HEAD + 0.045, 11), (0, FOOT - 0.045, 9)):
        for k in range(count):
            at = bellied(-0.95 + 1.9 * k / (count - 1), v)
            y = at.y
            ring = [V((SAIL_X + 0.082 + 0.040 * math.cos(a), y + 0.008 * math.sin(2 * a + k), z + 0.040 * math.sin(a))) for a in np.linspace(0, math.tau, 14, endpoint=False)]
            f.tube("sparlash", ring, 0.0055, 6, closed=True)
            f.cable("sparlash", [V((SAIL_X + 0.082, y, z + (0.036 if v == 0 else -0.036))), at], 0.005, 3, 5)
    top = V((SAIL_X, 0, HEAD + 0.27))
    wrap("sparlash", top - V((0, 0, 0.05)), top + V((0, 0, 0.03)), 0.036, 5)
    for s in SIDES:
        for a, b in ((top, V((-0.92, s * 1.20, DECK + 0.03))), (V((SAIL_X + 0.082, s * (FOOT_HALF + 0.08), FOOT - 0.045)), V((0.85, s * 1.24, DECK + 0.03)))):
            sag = 0.02 * (b - a).length
            f.cable("sparlash", [a.lerp(b, t) - V((0, 0, sag * 4 * t * (1 - t))) for t in (0, 0.25, 0.5, 0.75, 1)], 0.0065, 6, 6)
            wrap("lash", b - V((0, 0.03, 0.03)), b + V((0, 0.03, -0.03)), 0.030, 4)


def lantern():
    """a storm lantern swinging from an iron hook on a crooked post"""
    h = LANTERN
    foot = V((h.x + 0.22, h.y - 0.02, 0.02))
    head = V((h.x + 0.20, h.y, h.z + 0.10))
    timber("stump", [foot, foot.lerp(head, 0.35) + V((0.05, -0.02, 0)), foot.lerp(head, 0.75) + V((-0.03, 0.01, 0)), head], 0.062, 0.042, 16, 4, 8, "hewn", 0.12)
    bind("lash", (foot.x - 0.02, h.y, 0.35), (1, 0, 0), (0, 0, 1), 0.050, 0.060, 0.0, 4, 0.008)
    timber("pole", [foot + V((0.02, 0, 0.10)), V((h.x + 0.55, h.y + 0.01, 0.30)), V((h.x + 0.98, h.y + 0.05, 0.36))], 0.034, 0.024, 10, 1)
    f.cable("iron", [head - V((0.0, 0, 0.16)), head - V((0.052, 0, 0.12)), head + V((-0.06, 0, -0.02)), h + V((0.04, 0, 0.035)), h + V((0.0, 0, -0.008)), h + V((-0.026, 0, 0.012)), h + V((-0.030, 0, 0.034))], 0.0065, 8, 8)
    wrap("lash", head - V((0, 0, 0.17)), head - V((0, 0, 0.09)), 0.054, 5)
    low = lambda d: h - V((0, 0, d))
    f.tube("wire", [low(0.012) + V((0, 0.075 * math.sin(a), 0.075 * math.cos(a) - 0.070)) for a in np.linspace(-1.95, 1.95, 24)], 0.0028, 6)
    f.lathe("tin", low(0.150), low(0.055), [(0.050, 0), (0.052, 0.08), (0.046, 0.16), (0.034, 0.42), (0.030, 0.46), (0.030, 0.72), (0.036, 0.78), (0.022, 0.96), (0.004, 1)], 28)
    f.lathe("glass", low(0.262), low(0.146), [(0.030, 0), (0.044, 0.22), (0.047, 0.45), (0.040, 0.75), (0.031, 1)], 28)
    f.lathe("tin", low(0.340), low(0.258), [(0.050, 0), (0.058, 0.05), (0.060, 0.14), (0.060, 0.62), (0.055, 0.74), (0.030, 0.90), (0.028, 1)], 28)
    f.lathe("flame", low(0.250), low(0.200), [(0.004, 0), (0.008, 0.25), (0.0065, 0.55), (0.001, 1)], 12)
    for s in SIDES:
        f.tube("wire", [low(d) + V((0, s * y, 0)) for d, y in ((0.300, 0.060), (0.285, 0.072), (0.210, 0.074), (0.130, 0.072), (0.085, 0.060), (0.075, 0.030))], 0.0042, 7)
    for d, r in ((0.232, 0.050), (0.180, 0.0475)):
        f.torus("wire", low(d), (0, 0, 1), r, 0.0020, 32, 6)


def stores():
    """a slatted crate, coconuts in a net, a coil of bark rope and bedding of dead palm leaf"""
    with f.turned((0.62, 0.42, DECK + 0.055), "Z", 14):
        for z in (0.045, 0.135, 0.225):
            for s in SIDES:
                f.box("board", (0, s * 0.165, z), (0.46, 0.016, 0.082), 0.003, 2)
                f.box("board", (s * 0.222, 0, z), (0.016, 0.312, 0.082), 0.003, 2)
        for k in range(4):
            f.box("board", (0, -0.129 + 0.086 * k, 0.274 + 0.002 * (k % 2)), (0.47, 0.080, 0.015), 0.003, 2)
        for a in SIDES:
            for b in SIDES:
                f.box("board", (a * 0.198, b * 0.145, 0.133), (0.030, 0.024, 0.262), 0.003, 2)
            f.cable("cord", [V((a * 0.232, -0.06, 0.20)), V((a * 0.262, -0.035, 0.165)), V((a * 0.268, 0.0, 0.155)), V((a * 0.262, 0.035, 0.165)), V((a * 0.232, 0.06, 0.20))], 0.0085, 6, 8)
    heap = [(0.0, 0.0, 0.085), (0.17, 0.05, 0.085), (0.05, 0.18, 0.085), (0.21, 0.21, 0.085), (0.11, 0.10, 0.215), (-0.14, 0.13, 0.085)]
    for x, y, h in heap:
        c = V((0.42 + x, -0.72 + y, DECK + 0.045 + h))
        axis = V((rng.uniform(-1, 1), rng.uniform(-1, 1), rng.uniform(-0.6, 0.6))).normalized()
        f.lathe("husk", c - axis * 0.098, c + axis * 0.098, [(0.010, 0), (0.036, 0.05), (0.062, 0.18), (0.080, 0.42), (0.079, 0.60), (0.062, 0.82), (0.035, 0.95), (0.012, 1)], 22)
    centres = [V((0.42 + x, -0.72 + y, DECK + 0.045 + h)) for x, y, h in heap]
    core = V((0.47, -0.60, DECK + 0.045))
    normals = [V((math.cos(a) * math.cos(b), math.sin(a) * math.cos(b), math.sin(b))) for a in np.linspace(0, math.tau, 36, endpoint=False) for b in np.linspace(0, math.pi / 2, 12)]
    reach = [max((c - core).dot(n) for c in centres) + 0.086 for n in normals]

    def drape(a, b):
        way = V((math.cos(a) * math.cos(b), math.sin(a) * math.cos(b), math.sin(b)))
        return core + way * min(h / way.dot(n) for n, h in zip(normals, reach) if way.dot(n) > 0.05)

    count, tiers = 14, np.radians([4, 22, 40, 58, 74])
    for k in range(count):
        for twist in SIDES:
            f.cable("cord", [drape(math.tau * (k + twist * 0.5 * t) / count, b) for t, b in enumerate(tiers)] + [drape(0, math.pi / 2) + V((0, 0, 0.02))], 0.0045, 5, 5)
    wrap("cord", drape(0, math.pi / 2), drape(0, math.pi / 2) + V((0, 0, 0.05)), 0.012, 5)
    f.tube("cord", [drape(math.tau * k / 40, 0.05) for k in range(40)], 0.007, 6, closed=True)
    for k in range(5):
        for turn in range(2):
            f.torus("cord", V((-0.55 + 0.01 * k, 0.72, DECK + 0.065 + 0.024 * k)), (0.05 * math.sin(3 * k), 0.05 * math.cos(2 * k), 1), 0.17 - 0.03 * turn - 0.008 * (k % 2), 0.0125, 44, 8)
    for x, y in ((-0.72, 0.28), (-1.12, -0.62)):
        c = V((x, y, DECK + 0.050))
        profile = [(0.022, 0), (0.044, 0.12), (0.060, 0.45), (0.066, 1.0), (0.058, 1.0), (0.050, 0.45), (0.030, 0.22), (0.005, 0.19)]
        f.lathe("shell", c, c + UP * 0.062, profile, 24)
    for k in range(120):
        a = rng.uniform(0, math.tau)
        r = rng.uniform(0, 1) ** 0.5
        c = V((0.02 + 0.52 * r * math.cos(a), 0.12 + 0.40 * r * math.sin(a), DECK + 0.050 + rng.uniform(0.0, 0.035) * (1.3 - r)))
        t, long, wide = rng.gauss(0.5, 0.7), rng.uniform(0.22, 0.46), rng.uniform(0.007, 0.016)
        way, side = V((math.cos(t), math.sin(t), 0)), V((-math.sin(t), math.cos(t), 0))
        rows = [[c + way * long * (q - 0.5) + side * d * wide * (1 - abs(2 * q - 1) ** 3) + UP * (0.018 * math.sin(math.pi * q) + 0.004 * (1 - abs(d))) for d in (-1, 0, 1)] for q in np.linspace(0, 1, 6)]
        verts = [p for row in rows for p in row]
        quads = [[i * 3 + q, (i + 1) * 3 + q, (i + 1) * 3 + q + 1, i * 3 + q + 1] for i in range(5) for q in range(2)]
        f.add("leaf", verts, quads)
        f.add("leaf", verts, [q[::-1] for q in quads])


VIEWS = {
    "quarter": ((-5.2, 3.6, 3.0), (0.1, 0, 0.7), 42), "bow": ((5.2, -3.4, 2.4), (0.2, 0, 0.8), 42), "seat": ((-1.75, 0, 1.24), (0.8, -0.1, 0.95), 24), "lantern": ((-0.20, -0.86, 1.46), (0.52, -1.30, 1.28), 50), "sail": ((-1.6, 0.9, 1.7), (1.3, 0, 1.25), 34), "deck": ((-0.9, 1.7, 1.7), (0.4, 0, 0.35), 32), "top": ((-0.01, 0, 8), (0, 0, 0), 50),
}
PARTS = (logs, beams, deck, tholes, oars, sail, lantern, stores)


def picture_it(chosen):
    assemble("raft", PARTS, COLOURS, {})
    use_gpu(24)
    scene = bpy.context.scene
    scene.view_settings.view_transform = "AgX"
    scene.world = bpy.data.worlds.new("sky")
    scene.world.use_nodes = True
    scene.world.node_tree.nodes["Background"].inputs[0].default_value = (0.55, 0.70, 0.88, 1)
    scene.world.node_tree.nodes["Background"].inputs[1].default_value = 0.8
    sun = bpy.data.objects.new("sun", bpy.data.lights.new("sun", "SUN"))
    sun.data.energy, sun.data.angle, sun.rotation_euler = 4.5, 0.01, (-0.75, -0.45, 0.25)
    scene.collection.objects.link(sun)
    bpy.ops.mesh.primitive_plane_add(size=300)
    bpy.context.object.data.materials.append(material("sea", (0.02, 0.06, 0.08), 0.15))
    for name in chosen:
        eye, to, lens = VIEWS[name]
        look(f"rf-{name}", eye, to, lens, (1300, 900), 0.4)


if __name__ == "__main__":
    mode = sys.argv[sys.argv.index("--") + 1]
    if mode == "look":
        picture_it(sys.argv[sys.argv.index("--") + 2:] or list(VIEWS))
    else:
        room.walls = {}
        bake("raft", PARTS, mode, {}, [], COLOURS, {})
