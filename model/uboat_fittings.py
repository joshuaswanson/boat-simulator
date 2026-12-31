"""The small castings, valves, pipes, machines and belongings that fill the U-boat's rooms"""
from motoryacht_kit import *
from uboat_lines import clamp, ease, lerp

UP = V((0, 0, 1))


def swelling(mat, path, radii, sides=16, squash=None):
    """a tube whose thickness changes along its path"""
    path = [V(p) for p in path]
    ahead = [(path[min(i + 1, len(path) - 1)] - path[max(i - 1, 0)]).normalized() for i in range(len(path))]
    side, verts = ahead[0].orthogonal().normalized(), []
    for i, (p, t, r) in enumerate(zip(path, ahead, radii)):
        side = (side - t * side.dot(t)).normalized()
        over = t.cross(side)
        for k in range(sides):
            a = math.tau * k / sides
            out = (side * math.cos(a) + over * math.sin(a)) * max(r, 1e-5)
            verts.append(p + (squash(out, i / (len(path) - 1), a) if squash else out))
    faces = [[i * sides + k, i * sides + (k + 1) % sides, (i + 1) * sides + (k + 1) % sides, (i + 1) * sides + k] for i in range(len(path) - 1) for k in range(sides)]
    f.add(mat, verts, faces + [list(range(sides))[::-1], [(len(path) - 1) * sides + k for k in range(sides)]])


def hexhead(at, way, r, mat="steel"):
    at, way = V(at), V(way).normalized()
    if r < 0.0062:
        return f.lathe(mat, at, at + way * r * 0.95, [(r * 1.15, 0), (r * 1.10, 0.7), (r * 0.72, 1)], 6)
    f.lathe(mat, at, at + way * r * 0.2, [(r * 1.42, 0), (r * 1.42, 1)], 14)
    f.lathe(mat, at + way * r * 0.2, at + way * r * 0.95, [(r, 0), (r, 0.82), (r * 0.80, 1)], 6)


def nut(at, way, r, mat="steel"):
    at, way = V(at), V(way).normalized()
    f.lathe(mat, at, at + way * r * 0.9, [(r, 0), (r, 0.84), (r * 0.86, 1)] if r > 0.0058 else [(r, 0), (r * 0.92, 1)], 6)


def bolt_ring(at, way, radius, count, r, mat="steel", start=0.0):
    at, way = V(at), V(way).normalized()
    a = way.orthogonal().normalized()
    b = way.cross(a)
    for k in range(count):
        t = math.tau * k / count + start
        nut(at + (a * math.cos(t) + b * math.sin(t)) * radius, way, r, mat)


def flange(at, way, r, mat="pipe", bolts=8):
    """two bolted flanges with the packing between them"""
    at, way = V(at), V(way).normalized()
    wide, thick = r * 1.42 + 0.020, max(r * 0.30, 0.009)
    for s in (-1, 1):
        f.lathe(mat, at + way * s * 0.0012, at + way * s * (thick + 0.022), [(wide, 0), (wide, thick / (thick + 0.022) - 0.05), (wide - 0.002, thick / (thick + 0.022)), (r * 1.18 + 0.003, thick / (thick + 0.022) + 0.04), (r + 0.001, 1)], 26)
        bolt_ring(at + way * s * thick, way * s, (wide + r * 1.18) / 2, bolts, min(0.0085, 0.0045 + r * 0.05))
    f.lathe("rubber", at - way * 0.0014, at + way * 0.0014, [(wide - 0.003, 0), (wide - 0.003, 1)], 28)


def union(at, way, r, mat="brass"):
    """a screwed union: a hexagon nut between two turned collars"""
    at, way = V(at), V(way).normalized()
    long = max(r * 1.1, 0.012)
    f.lathe(mat, at - way * long * 1.5, at + way * long * 1.5, [(r, 0), (r * 1.22, 0.06), (r * 1.22, 0.94), (r, 1)], 18)
    f.lathe(mat, at - way * long * 0.8, at + way * long * 0.8, [(r * 1.42, 0), (r * 1.60, 0.10), (r * 1.60, 0.90), (r * 1.42, 1)], 6)


def clip(at, way, wall, r, mat="steel"):
    """a strap holding a pipe to what lies `wall`-ward of it"""
    at, way, wall = V(at), V(way).normalized(), V(wall).normalized()
    f.lathe(mat, at - way * 0.011, at + way * 0.011, [(r + 0.0004, 0), (r + 0.0035, 0.05), (r + 0.0035, 0.95), (r + 0.0004, 1)], 18)
    aside = way.cross(wall)
    with f.wall(at + wall * (r + 0.001), way, aside):
        f.box(mat, (0, 0, 0), (0.022, 2 * r + 0.052, 0.005), 0.0015, 1)
    for s in (-1, 1):
        hexhead(at + wall * (r - 0.002) + aside * s * (r + 0.015), -wall, 0.0048)


def run(points, r, mat="pipe", joints="flange", bend=2.4, ends=True, every=None):
    """a run of pipe with swept bends, jointed where fitters would joint it"""
    points = [V(p) for p in points]
    path, places = [points[0]], []
    for a, p, b in zip(points, points[1:], points[2:]):
        u, v = (a - p).normalized(), (b - p).normalized()
        half = math.acos(clamp(u.dot(v), -1, 1)) / 2
        if half > 1.54:
            path.append(p)
            continue
        cut = min(bend * r / math.tan(half), 0.46 * (a - p).length, 0.46 * (b - p).length)
        radius = cut * math.tan(half)
        c = p + (u + v).normalized() * (radius / math.sin(half))
        s, e = p + u * cut - c, p + v * cut - c
        sweep = s.angle(e)
        path += [c + (s * math.sin(sweep * (1 - t)) + e * math.sin(sweep * t)) / math.sin(sweep) for t in np.linspace(0, 1, 13)]
        if joints and (a - p).length > cut + 3 * r:
            places.append((p + u * (cut + r * 0.6), u))
        if joints and (b - p).length > cut + 3 * r:
            places.append((p + v * (cut + r * 0.6), v))
    path.append(points[-1])
    f.tube(mat, path, r, 26 if r > 0.03 else 14)
    if ends:
        places += [(points[0], points[1] - points[0]), (points[-1], points[-2] - points[-1])]
    if every:
        for a, b in zip(points, points[1:]):
            many = int((b - a).length / every)
            places += [(a.lerp(b, (k + 0.5) / many), b - a) for k in range(many)]
    for at, way in places if joints else ():
        (flange if joints == "flange" else union)(at, way, r, mat if joints == "flange" else "brass")


def wheel(mat, hub, way, r, spokes=5, turn=0.0):
    """a cast handwheel: round rim, dished tapering spokes, a boss and its nut"""
    hub, way = V(hub), V(way).normalized()
    a = way.orthogonal().normalized()
    b = way.cross(a)
    thick = r * 0.105 + 0.0015
    f.torus(mat, hub + way * r * 0.10, way, r, thick, 40 if r > 0.05 else 28, 9 if r > 0.05 else 7)
    for k in range(spokes):
        t = math.tau * k / spokes + turn
        out = a * math.cos(t) + b * math.sin(t)
        path = [hub + out * r * s + way * r * 0.10 * s * s for s in (0.14, 0.30, 0.55, 0.80, 0.96)]
        swelling(mat, path, [thick * q for q in (1.25, 0.86, 0.68, 0.70, 1.0)], 7)
    f.lathe(mat, hub - way * r * 0.13, hub + way * r * 0.13, [(r * 0.20, 0), (r * 0.25, 0.12), (r * 0.25, 0.80), (r * 0.21, 1)], 22)
    f.lathe("steel", hub + way * r * 0.13, hub + way * (r * 0.13 + 0.003), [(r * 0.17, 0), (r * 0.17, 1)], 18)
    nut(hub + way * (r * 0.13 + 0.003), way, max(r * 0.115, 0.006), "brass")
    f.rod("steel", hub, hub + way * (r * 0.13 + 0.012), max(r * 0.055, 0.003), 10)


def valve(at, along, stem, r, wheel_r, mat, body="brass", tall=None, turn=0.0, joined=True):
    """a globe valve in a pipe of radius r: bellied body, bolted bonnet, yoke, screwed spindle and wheel"""
    at, along, stem = V(at), V(along).normalized(), V(stem).normalized()
    big = r * 1.55 + 0.006
    tall = tall or big + 0.075 + wheel_r * 0.42
    f.lathe(body, at - along * big * 1.35, at + along * big * 1.35, [(r * 1.12, 0), (r * 1.15, 0.10)] + [(r * 0.5 + (big - r * 0.5) * math.sin(math.pi * t) ** 0.62, 0.10 + 0.80 * t) for t in np.linspace(0.14, 0.86, 8)] + [(r * 1.15, 0.90), (r * 1.12, 1)], 22)
    if joined:
        for s in (-1, 1):
            flange(at + along * s * (big * 1.35 + 0.004), along, r, body, 6)
    neck = big * 0.80
    f.lathe(body, at + stem * big * 0.4, at + stem * (big + 0.016), [(neck, 0), (neck, 0.62), (neck * 1.42, 0.66), (neck * 1.42, 1)], 24)
    lip = at + stem * (big + 0.017)
    f.lathe(body, lip, lip + stem * 0.030, [(neck * 1.42, 0), (neck * 1.42, 0.30), (neck * 0.80, 0.36), (neck * 0.62, 0.72), (neck * 0.56, 1)], 24)
    bolt_ring(lip + stem * 0.009, stem, neck * 1.16, 6, 0.0052)
    gland = lip + stem * 0.030
    f.lathe("brass", gland, gland + stem * 0.013, [(neck * 0.46, 0), (neck * 0.52, 0.1), (neck * 0.52, 0.9), (neck * 0.42, 1)], 6)
    top = at + stem * tall
    a = along
    bridge = gland + stem * max((top - gland).length * 0.62, 0.018)
    for s in (-1, 1):
        f.rod(body, lip + stem * 0.008 + a * s * neck * 0.74, bridge + a * s * neck * 0.66, 0.0050, 9)
    f.lathe(body, bridge - a * neck * 0.86, bridge + a * neck * 0.86, [(0.004, 0), (0.0085, 0.08), (0.011, 0.5), (0.0085, 0.92), (0.004, 1)], 12)
    turns = np.linspace(0, 1, 13)
    f.lathe("steel", gland, top + stem * 0.004, [(max(0.0072, wheel_r * 0.075) * (1 if k % 2 else 0.84), t) for k, t in enumerate(turns)], 8)
    wheel(mat, top, stem, wheel_r, 5 if wheel_r < 0.10 else 6, turn)
    return top


def handled_wheel(mat, at, way, r=0.09, stem=0.12, spokes=5, foot="grey", turn=0.0):
    """a wheel on a stubby pedestal of its own"""
    at, way = V(at), V(way).normalized()
    f.lathe(foot, at - way * 0.02, at + way * stem * 0.80, [(r * 0.50, 0), (r * 0.50, 0.30), (r * 0.47, 0.34), (r * 0.30, 0.40), (r * 0.25, 0.52), (r * 0.24, 0.82), (r * 0.19, 0.94), (r * 0.15, 1)], 26)
    if r > 0.07:
        bolt_ring(at + way * ((stem * 0.80 + 0.02) * 0.30 - 0.021), way, r * 0.40, 6, 0.0058)
    f.rod("steel", at + way * stem * 0.6, at + way * stem, r * 0.085, 12)
    wheel(mat, at + way * stem, way, r, spokes, turn)


def nameplate(u, v, w, h, up, mat="brass"):
    """an engraved plate held by two screws, in the frame of a panel"""
    f.box(mat, (u, v, up + 0.0008), (w, h, 0.0022), 0.0008, 1)
    for k in range(max(int(h / 0.011), 1)):
        long = w * (0.62 if k % 2 else 0.74)
        f.box("dark", (u, v + h / 2 - 0.0065 - 0.0105 * k, up + 0.0020), (long * (0.8 if k else 1), 0.0034, 0.0004), 0.0001, 1)
    for s in (-1, 1):
        f.lathe("steel", (u + s * (w / 2 - 0.005), v, up + 0.0015), (u + s * (w / 2 - 0.005), v, up + 0.0033), [(0.0030, 0), (0.0026, 1)], 8)


def panel(u, v, w, h, back, front, mat="grey", r=0.014, screws=True):
    """a pressed instrument board with a rolled edge, screwed to its frame"""
    f.box(mat, (u, v, (back + front) / 2), (w, h, front - back), r, 4)
    f.surround(mat, (u, v, front - 0.0002), w - 0.030, h - 0.030, 0.016, [(0.004, 0), (0.003, 0.003), (-0.003, 0.003), (-0.004, 0)], 6)
    if not screws:
        return
    for p in (-1, 1):
        for q in np.linspace(-1, 1, max(2, round(h / 0.24) + 1)):
            at = V((u + p * (w / 2 - 0.0085), v + q * (h / 2 - 0.030), front - 0.0004))
            f.lathe("steel", at, at + V((0, 0, 0.0034)), [(0.0062, 0), (0.0060, 0.5), (0.0038, 1)], 12)
            f.box("dark", at + V((0, 0, 0.0034)), (0.0086, 0.0014, 0.0006), 0.0002, 1)


def cabinet(u, v, w, h, deep, mat="grey", louvres=0, turn=1):
    """a steel box with a hinged door, a latch and a plate"""
    f.box(mat, (u, v, deep / 2 - 0.006), (w, h, deep), 0.010, 4)
    f.box(mat, (u, v, deep + 0.001), (w - 0.026, h - 0.026, 0.016), 0.0065, 4)
    for q in (-0.32, 0.32):
        f.rod("steel", (u - turn * (w / 2 - 0.007), v + q * h - 0.022, deep + 0.004), (u - turn * (w / 2 - 0.007), v + q * h + 0.022, deep + 0.004), 0.0058, 10)
    f.lathe("steel", (u + turn * (w / 2 - 0.036), v, deep + 0.008), (u + turn * (w / 2 - 0.036), v, deep + 0.021), [(0.013, 0), (0.013, 0.5), (0.008, 0.6), (0.008, 1)], 16)
    f.box("steel", (u + turn * (w / 2 - 0.036), v - 0.012, deep + 0.022), (0.010, 0.046, 0.008), 0.003, 2)
    for k in range(louvres):
        f.lathe(mat, (u - w * 0.27, v - h * 0.30 + 0.021 * k, deep + 0.007), (u + w * 0.27, v - h * 0.30 + 0.021 * k, deep + 0.007), [(0.001, 0), (0.0066, 0.03), (0.0066, 0.97), (0.001, 1)], 10)
        f.box("dark", (u, v - h * 0.30 + 0.021 * k - 0.0080, deep + 0.0092), (w * 0.52, 0.0030, 0.0012), 0.0004, 1)
    nameplate(u, v + h * 0.33, min(w * 0.46, 0.12), 0.030, deep + 0.009)


def gland(at, way, r, mat="brass"):
    """where a cable enters a box"""
    at, way = V(at), V(way).normalized()
    f.lathe(mat, at, at + way * 0.030, [(r * 2.1, 0), (r * 2.1, 0.45), (r * 1.6, 0.50), (r * 1.6, 0.86), (r * 1.1, 1)], 6 if r < 0.008 else 12)


def machine(x, y, high, long):
    """an electric motor with cast fins driving a centrifugal pump, both bolted to one bed; returns the pump's outlet"""
    c = lambda along, up=0.0, aside=0.0: V((x + along, y + aside, high + up))
    a, b, r = -long / 2, long * 0.08, 0.196
    f.lathe("machine", c(a), c(b), [(0.045, 0), (0.060, 0.004), (0.150, 0.020), (0.186, 0.055), (0.200, 0.10), (0.214, 0.105), (0.214, 0.150), (r, 0.155), (r, 0.845), (0.214, 0.85), (0.214, 0.895), (0.200, 0.90), (0.186, 0.945), (0.150, 0.98), (0.060, 0.996), (0.045, 1)], 52)
    middle, body = (a + b) / 2, (b - a) * 0.66
    for k in range(34):
        t = math.tau * k / 34
        if abs(math.atan2(math.sin(t - math.pi / 2), math.cos(t - math.pi / 2))) < 0.42 or math.sin(t) < -0.80:
            continue
        out = V((0, math.cos(t), math.sin(t)))
        with f.wall(c(middle) + out * (r + 0.010), V((1, 0, 0)), V((1, 0, 0)).cross(-out) * -1):
            f.box("machine", (0, 0, 0), (body, 0.0075, 0.030), 0.0034, 2)
    for end, way in ((a, -1), (b, 1)):
        for k in range(12):
            t = math.tau * (k + 0.5) / 12
            out = V((0, math.cos(t), math.sin(t)))
            p = c(end + way * -0.014 * (b - a) / 0.5) + out * 0.112
            with f.wall(p + V((way * 0.0035, 0, 0)), out, V((way, 0, 0)).cross(out)):
                f.box("dark", (0, 0, 0), (0.052, 0.020, 0.009), 0.004, 2)
        bolt_ring(c(end + (-way) * (b - a) * 0.105 + way * 0.006), V((way, 0, 0)), 0.206, 6, 0.0070)
    f.box("machine", c(middle, 0.222), (0.17, 0.13, 0.075), 0.012, 4)
    f.box("machine", c(middle, 0.262), (0.182, 0.142, 0.010), 0.004, 2)
    for u in (-1, 1):
        for v in (-1, 1):
            hexhead(c(middle + u * 0.078, 0.267, v * 0.058), UP, 0.0050)
    f.torus("steel", c(middle - 0.135, 0.236), V((0, 1, 0)), 0.024, 0.0072, 26, 10)
    f.lathe("steel", c(middle - 0.135, 0.190), c(middle - 0.135, 0.216), [(0.020, 0), (0.020, 0.6), (0.011, 1)], 16)
    with f.wall(c(middle, 0.030, -r - 0.026), V((1, 0, 0)), UP):
        nameplate(0, 0, 0.115, 0.062, 0.0)
    for u in (a + 0.10, b - 0.10):
        for v in (-1, 1):
            f.box("machine", c(u, -0.196, v * 0.135), (0.075, 0.13, 0.060), 0.010, 2)
            f.box("machine", c(u, -0.222, v * 0.160), (0.080, 0.090, 0.022), 0.006, 2)
            hexhead(c(u, -0.211, v * 0.182), UP, 0.0095)
    joint = b + long * 0.075
    f.rod("steel", c(b - 0.01), c(joint + 0.10), 0.022, 20)
    for k in (-1, 1):
        f.lathe("steel", c(joint + k * 0.003), c(joint + k * 0.034), [(0.066, 0), (0.068, 0.05), (0.068, 0.42), (0.040, 0.50), (0.038, 1)], 34)
    bolt_ring(c(joint + 0.017), V((1, 0, 0)), 0.053, 6, 0.0062)
    p = long * 0.36
    f.lathe("pipe", c(p - 0.150), c(p + 0.150), [(0.042, 0), (0.058, 0.04), (0.062, 0.16), (0.110, 0.20), (0.196, 0.225), (0.222, 0.24), (0.222, 0.285), (0.205, 0.30)] + [(0.176 + 0.062 * math.sin(math.pi * t) ** 0.55, 0.30 + 0.40 * t) for t in np.linspace(0.04, 0.96, 13)] + [(0.205, 0.70), (0.222, 0.715), (0.222, 0.76), (0.196, 0.775), (0.120, 0.80), (0.088, 0.84), (0.080, 1)], 52)
    for way in (-1, 1):
        bolt_ring(c(p + way * 0.081), V((way, 0, 0)), 0.207, 14, 0.0072)
    flange(c(p + 0.158), V((1, 0, 0)), 0.062)
    f.tube("pipe", [c(p, -0.02, 0.0), c(p, 0.15), c(p, 0.29)], 0.062, 28)
    for v in (-1, 1):
        f.box("pipe", c(p, -0.205, v * 0.105), (0.085, 0.125, 0.036), 0.010, 2)
        hexhead(c(p, -0.226, v * 0.146), UP, 0.0095)
        f.box("pipe", c(p, -0.232, v * 0.135), (0.090, 0.075, 0.020), 0.006, 2)
    f.lathe("brass", c(p - 0.05, 0.225), c(p - 0.05, 0.285), [(0.010, 0), (0.010, 0.4), (0.018, 0.45), (0.018, 0.9), (0.012, 1)], 14)
    return c(p, 0.29)


def bottle(mat, foot, tall, r, cap="brass", band=None):
    """a seamless gas bottle with its cock"""
    foot = V(foot)
    dome = [(r * math.cos(t) ** 0.80 + 0.0135 * (1 - math.cos(t)), (tall - r * 1.15 + r * 0.95 * math.sin(t)) / tall) for t in np.linspace(0, math.pi / 2 * 0.985, 10)]
    f.lathe(mat, foot, foot + UP * tall, [(r * 0.55, 0), (r * 0.86, 0.008), (r * 0.97, 0.025), (r, 0.055), *dome, (0.0145, 1)], 36)
    if band:
        f.lathe(band, foot + UP * (tall - r * 1.75), foot + UP * (tall - r * 1.35), [(r + 0.0002, 0), (r + 0.0012, 0.02), (r + 0.0012, 0.98), (r + 0.0002, 1)], 36)
    neck = foot + UP * tall
    f.lathe(cap, neck - UP * 0.012, neck + UP * 0.050, [(0.019, 0), (0.019, 0.26), (0.013, 0.32), (0.013, 0.8), (0.009, 1)], 16)
    f.lathe(cap, neck + UP * 0.022, neck + V((0, -0.036, 0.022)), [(0.008, 0), (0.008, 0.6), (0.012, 0.65), (0.012, 1)], 12)
    wheel("dark", neck + UP * 0.056, UP, 0.023, 4)


def book(mat, at, wide, deep, tall, lean=0.0):
    """a bound volume: rounded spine with raised bands, boards, and the pages showing at the top; its spine faces -y"""
    with f.frame(Matrix.Translation(V(at)) @ Matrix.Rotation(lean, 4, "Y")):
        w = wide / 2
        spine = [(-w * math.cos(t), -deep / 2 - 0.0045 * math.sin(t)) for t in np.linspace(0, math.pi, 9)]
        inner = [((w - 0.0022) * math.cos(t), -deep / 2 + 0.0030) for t in np.linspace(0, math.pi, 3)]
        f.prism(mat, spine + [(w, deep / 2), (w - 0.0022, deep / 2), (w - 0.0022, -deep / 2 + 0.003), (-w + 0.0022, -deep / 2 + 0.003), (-w + 0.0022, deep / 2), (-w, deep / 2)], 0, tall, 0.0006, 1)
        f.box("paper", (0, 0.0005, tall / 2), (wide - 0.0050, deep - 0.008, tall - 0.009), 0.0012, 1)
        for h in (0.13, 0.32, 0.68, 0.87):
            ridge = [(x * 1.02, y - 0.0012) for x, y in spine]
            f.prism("gilt" if h in (0.13, 0.87) else mat, ridge + [(w * 0.98, -deep / 2 + 0.001), (-w * 0.98, -deep / 2 + 0.001)], tall * h, tall * h + 0.0035, 0, 1)
        f.box("gilt", (0, -deep / 2 - 0.0046, tall * 0.76), (wide * 0.44, 0.0009, tall * 0.055), 0.0003, 1)


def salami(top, long, r, mat="salami", sway=0.0):
    """a cured sausage tied up in string"""
    top = V(top)
    path = [top + V((sway * math.sin(2.2 * t), 0.35 * sway * math.sin(3 * t), -long * t)) for t in np.linspace(0, 1, 24)]
    swell = lambda t: r * clamp(math.sin(math.pi * clamp(0.02 + 0.96 * t, 0, 1)), 0, 1) ** 0.30
    swelling(mat, path, [swell(t) * (1 + 0.035 * math.sin(41 * t)) for t in np.linspace(0, 1, 24)], 20)
    for k in range(2, 23, 3):
        t = k / 23
        f.torus("string", path[k], path[k] - path[k - 1], swell(t) * 1.012, 0.0013, 22, 5)
    for a in (0, math.pi / 2, math.pi, 1.5 * math.pi):
        f.tube("string", [p + V((math.cos(a), math.sin(a), 0)) * (swell(i / 23) * 1.014) for i, p in enumerate(path)], 0.0011, 5)
    f.lathe("string", path[0] + UP * 0.016, path[0] - UP * 0.006, [(0.002, 0), (0.0055, 0.4), (0.0035, 0.7), (0.008, 1)], 10)
    f.lathe(mat, path[-1], path[-1] - UP * 0.018, [(0.007, 0), (0.0035, 0.5), (0.008, 1)], 10)


def coat(hook, away, seed):
    """an oilskin hanging by its collar, sleeves limp at its sides; `away` points off the wall"""
    hook, away = V(hook), V(away).normalized()
    side = UP.cross(away)
    rows = []
    for t in np.linspace(0, 1, 30):
        wide = lerp(0.045, 0.185, ease(t, 0.0, 0.15)) + 0.055 * t
        deep = lerp(0.030, 0.070, ease(t, 0.0, 0.18)) + 0.020 * t
        row = []
        for a in np.linspace(0, math.tau, 72, endpoint=False):
            folds = ease(t, 0.10, 0.55) * (0.15 * math.sin(5 * a + seed + 1.2 * t) + 0.09 * math.sin(11 * a + 2.3 * seed - 2 * t) + 0.03 * math.sin(19 * a + seed))
            c, s = math.cos(a), math.sin(a)
            front = 0.010 * math.exp(-((a - math.pi / 2) / 0.09) ** 2)
            row.append(hook + side * wide * c * (1 + 0.5 * folds) + away * (deep * s * (1 + 1.5 * folds) + front + 0.045) - UP * (1.00 * t + 0.02 * math.sin(3 * a + seed) * t + 0.055 * abs(c) ** 2 * ease(t, 0, 0.12)))
        rows.append(row)
    sheet("oilskin", rows, hook - UP * 0.5 + away * 0.045, closed=True)
    for s in (-1, 1):
        path = f.curve([hook + side * s * u + away * d - UP * h for u, d, h in ((0.075, 0.045, 0.075), (0.145, 0.048, 0.105), (0.192, 0.055, 0.175), (0.216, 0.066, 0.300), (0.222 + 0.010 * math.sin(seed), 0.082, 0.460), (0.212, 0.092, 0.620), (0.208, 0.088, 0.735))], 5)
        swelling("oilskin", path, [lerp(0.040, 0.066, ease(t, 0, 0.22)) * lerp(1, 0.80, t) * (1 + 0.045 * math.sin(31 * t + seed)) for t in np.linspace(0, 1, len(path))], 30, lambda out, t, a: out * (1 + 0.09 * math.sin(3 * a + 11 * t + seed) + 0.04 * math.sin(7 * a - 14 * t)))
        f.lathe("dark", path[-1] + UP * 0.006, path[-1] - UP * 0.001, [(0.044, 0), (0.044, 1)], 20)
    for k in range(5):
        f.lathe("dark", hook + away * (0.045 + 0.074 + 0.022 * (0.2 + 0.15 * k)) - UP * (0.20 + 0.15 * k), hook + away * (0.045 + 0.090 + 0.022 * (0.2 + 0.15 * k)) - UP * (0.20 + 0.15 * k), [(0.011, 0), (0.011, 0.7), (0.007, 1)], 12)
    hoop_ = [[hook + away * (0.045 + d * 0.72 * math.sin(a)) + side * d * math.cos(a) + UP * (h - 0.030 * ease(math.sin(a), 0.2, 1.0)) for a in np.linspace(0, math.tau, 40, endpoint=False)] for d, h in ((0.044, -0.030), (0.043, 0.002), (0.047, 0.010), (0.056, 0.002), (0.074, -0.038), (0.078, -0.052), (0.074, -0.054), (0.058, -0.040))]
    sheet("oilskin", hoop_, hook + away * 0.045 - UP * 0.03, closed=True)
    f.tube("brass", f.curve([hook + V((0, 0, 0.055)) - away * 0.14, hook + V((0, 0, 0.05)) - away * 0.03, hook + V((0, 0, 0.045)) + away * 0.02, hook + away * 0.050 + V((0, 0, 0.005)), hook + away * 0.075 + V((0, 0, 0.045))], 6), 0.0055, 10)


def telephone(u, v):
    """a wall telephone with its receiver on the cradle"""
    f.box("dark", (u, v, 0.034), (0.150, 0.215, 0.080), 0.018, 4)
    for k in range(5):
        f.torus("dark", (u, v - 0.045, 0.076), (0, 0, 1), 0.008 + 0.008 * k, 0.0022, 26, 6)
    for s in (-1, 1):
        f.box("steel", (u + s * 0.052, v + 0.070, 0.085), (0.014, 0.016, 0.034), 0.004, 2)
    grip = [V((u + 0.086 * t, v + 0.074 + 0.006 * (1 - t * t), 0.112 + 0.016 * (1 - t * t))) for t in np.linspace(-1, 1, 15)]
    swelling("dark", grip, [0.0125 + 0.004 * abs(t) ** 3 for t in np.linspace(-1, 1, 15)], 16)
    for s in (-1, 1):
        f.lathe("dark", (u + s * 0.086, v + 0.074, 0.118), (u + s * 0.086, v + 0.074, 0.082), [(0.012, 0), (0.021, 0.22), (0.027, 0.6), (0.027, 0.92), (0.022, 1)], 24)
    f.coil("cable", [V((u - 0.086, v + 0.055, 0.10)), V((u - 0.112, v - 0.05, 0.075)), V((u - 0.090, v - 0.150, 0.050)), V((u - 0.030, v - 0.110, 0.040))], 0.0026, 0.0085, 30, 5, 8)


def extinguisher(foot, away, tall=0.46):
    foot, away = V(foot), V(away).normalized()
    f.lathe("red", foot, foot + UP * tall, [(0.050, 0), (0.060, 0.012), (0.063, 0.03), (0.063, 0.80), (0.058, 0.87), (0.044, 0.93), (0.024, 0.965), (0.020, 1)], 36)
    head = foot + UP * tall
    f.lathe("brass", head - UP * 0.004, head + UP * 0.048, [(0.026, 0), (0.026, 0.4), (0.017, 0.48), (0.017, 0.86), (0.010, 1)], 18)
    f.lathe("steel", head + UP * 0.048, head + UP * 0.066, [(0.017, 0), (0.021, 0.5), (0.013, 1)], 16)
    side = UP.cross(away)
    hose = f.curve([head + UP * 0.022 + side * 0.012, head + UP * 0.026 + side * 0.055, head + side * 0.088 - UP * 0.10, head + side * 0.074 - UP * 0.24], 8)
    f.tube("rubber", hose, 0.0075, 12)
    f.lathe("dark", hose[-1], hose[-1] - UP * 0.075, [(0.009, 0), (0.010, 0.2), (0.0155, 1)], 16)
    for h in (0.24, 0.74):
        f.lathe("steel", foot + UP * (tall * h - 0.010), foot + UP * (tall * h + 0.010), [(0.0634, 0), (0.0655, 0.06), (0.0655, 0.94), (0.0634, 1)], 36)
        with f.wall(foot + UP * tall * h - away * 0.070, side, UP):
            f.box("steel", (0, 0, 0), (0.030, 0.020, 0.026), 0.003, 1)
    with f.wall(foot + UP * tall * 0.52 + away * 0.0632, -side if side.cross(UP).dot(away) < 0 else side, UP):
        f.box("bone", (0, 0, 0), (0.052, 0.086, 0.0016), 0.0005, 1)
        for k in range(5):
            f.box("dark", (0, 0.028 - 0.013 * k, 0.0011), (0.036, 0.0036, 0.0005), 0.0001, 1)
