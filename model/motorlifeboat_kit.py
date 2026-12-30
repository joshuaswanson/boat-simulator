"""Plated walls, windows and small aluminium fittings for the motor lifeboat."""
from motoryacht_kit import *
from motorlifeboat_lines import *

SIDES = (1, -1)
UP, FORE, PORT = V((0, 0, 1)), V((1, 0, 0)), V((0, 1, 0))
SKIN = 0.045


def bead(*points, r=0.0055):
    """a run of weld laid over a seam"""
    for a, b in zip(points, points[1:]):
        f.rod("weld", a, b, r, 6, 0.001)


def poly(mat, points, ref):
    """one flat plate facing away from ref"""
    points = [V(p) for p in points]
    middle = sum(points, V((0, 0, 0))) / len(points)
    panel(mat, points, middle - V(ref))


def outline(corners, r=0.05, steps=6):
    return [V((p.x, p.y)) for p in rounded([(x, y, r) for x, y in corners], steps)]


def tidy(ring):
    out = []
    for p in ring:
        if not out or (p - out[-1]).length > 1e-4:
            out.append(p)
    if (out[0] - out[-1]).length < 1e-4:
        out.pop()
    return out


def window(corners, r=0.055, bolts=0.085, glass="glass", deep=SKIN):
    """a pane bolted into the current wall; returns the hole it needs"""
    hole = tidy(outline(corners, r))
    middle = sum(hole, V((0, 0))) / len(hole)
    swept("alloy", hole, [(0.0, -deep), (0.0, 0.009)], (*middle, -deep / 2), flip=True)
    swept("frame", hole, [(0.0, 0.009), (0.045, 0.009)], (*middle, -9))
    swept("frame", hole, [(0.045, 0.009), (0.045, -0.002)], (*middle, 0))
    swept("seal", hole, [(-0.016, -0.010), (0.0, -0.004)], (*middle, -9))
    swept("seal", hole, [(-0.016, -0.034), (0.0, -0.038)], (*middle, 9))
    flat(glass, hole, -0.012)
    if bolts:
        ring = [p + m * 0.0245 for p, m in zip(hole, outward(hole))]
        long = np.cumsum([0] + [(b - a).length for a, b in zip(ring, ring[1:] + ring[:1])])
        count = round(long[-1] / bolts)
        for k in range(count):
            d = long[-1] * k / count
            i = min(int(np.searchsorted(long, d, "right")) - 1, len(ring) - 1)
            p = ring[i].lerp(ring[(i + 1) % len(ring)], (d - long[i]) / max(long[i + 1] - long[i], 1e-6))
            f.lathe("steel", (p.x, p.y, 0.008), (p.x, p.y, 0.0145), [(0.0075, 0), (0.0068, 0.55), (0.003, 1)], 7)
    return [(p.x, p.y) for p in hole]


def quad_wall(low_left, low_right, high_right, high_left, holes=(), mat="plate", lining="lining", thick=SKIN):
    """a flat wall seen from outside, given its corners; holes draws each window in metres along and up"""
    a, b, c, d = map(V, (low_left, low_right, high_right, high_left))
    right = (b - a).normalized()
    up = ((c + d) / 2 - (a + b) / 2)
    up = (up - right * up.dot(right)).normalized()
    flat_ = lambda p: ((p - a).dot(right), (p - a).dot(up))
    with f.wall(a, right, up):
        cut = [hole() for hole in holes]
        ring = [flat_(p) for p in (a, b, c, d)]
        plate(mat, ring, 0, cut)
        if lining:
            plate(lining, ring, -thick, cut, up=False)


def handrail(points, r=0.019, feet=(), mat="tube", bend=0.09):
    """a bent pipe with a flange where it meets the deck"""
    points, path = [V(p) for p in points], []
    path.append(points[0])
    for a, b, c in zip(points, points[1:], points[2:]):
        into, away = a - b, c - b
        cut = min(bend, into.length * 0.45, away.length * 0.45)
        into, away = into.normalized() * cut, away.normalized() * cut
        path += [b + into * (1 - t) ** 2 + away * t ** 2 for t in np.linspace(0, 1, 7)]
    path.append(points[-1])
    f.tube(mat, path, r, 12)
    for foot in feet:
        foot = V(foot)
        f.lathe("weld", foot - UP * 0.002, foot + UP * 0.014, [(r + 0.010, 0), (r + 0.007, 0.5), (r, 1)], 14)


def post(low, high, r=0.019, mat="tube"):
    f.rod(mat, low, high, r, 12, 0.001)
    low = V(low)
    f.lathe("weld", low - UP * 0.002, low + UP * 0.014, [(r + 0.010, 0), (r + 0.007, 0.5), (r, 1)], 14)


def dee(at, hang=V((0, 0, -1)), along=FORE, r=0.030):
    """a safety ring hanging from a rail"""
    at, side = V(at), V(along).normalized()
    bow = [at + side * r * math.cos(a) + hang * (0.018 + r * math.sin(a)) for a in np.linspace(0, math.pi, 12)]
    f.tube("steel", [bow[0] - hang * 0.030, *bow, bow[-1] - hang * 0.030], 0.0055, 8)


def bitts(x, y, z, turn=0.0):
    """a pair of splayed posts with flat heads"""
    with f.turned((x, y, z), "Z", turn):
        f.box("alloy", (0, 0, 0.004), (0.46, 0.15, 0.012), 0.004, 1)
        for way in (-1, 1):
            foot, head = V((way * 0.115, 0, 0.006)), V((way * 0.165, 0, 0.215))
            f.rod("polish", foot, head, 0.044, 24, 0.004)
            f.lathe("weld", foot, foot + UP * 0.016, [(0.054, 0), (0.050, 0.5), (0.043, 1)], 20)
            f.box("alloy", head + V((way * 0.012, 0, 0.004)), (0.150, 0.105, 0.012), 0.004, 2)


def chock(x, y, z, turn=0.0):
    with f.turned((x, y, z), "Z", turn):
        loop = [V((0.150 * math.copysign(abs(math.cos(a)) ** 0.55, math.cos(a)), 0, 0.055 + 0.042 * math.copysign(abs(math.sin(a)) ** 0.8, math.sin(a)))) for a in np.linspace(0, math.tau, 30, endpoint=False)]
        f.tube("polish", loop, 0.019, 12, closed=True)
        f.box("alloy", (0, 0, 0.006), (0.42, 0.07, 0.014), 0.005, 2)


def dogged_hatch(w, h, r=0.05, handle=True):
    """a watertight cover on the current wall, with its hinges and lever"""
    body = tidy(outline([(-w / 2, -h / 2), (w / 2, -h / 2), (w / 2, h / 2), (-w / 2, h / 2)], r))
    c = (0, 0, 0)
    swept("alloy", body, [(0.018, 0.0), (0.018, 0.012), (0.004, 0.014)], c)
    swept("seal", body, [(0.004, 0.012), (0.004, 0.018)], c)
    swept("plate", body, [(0.0, 0.016), (0.0, 0.034), (-0.006, 0.038)], c)
    flat("plate", [p - m * 0.006 for p, m in zip(body, outward(body))], 0.038)
    for y in (-h * 0.28, h * 0.28):
        f.box("alloy", (-w / 2 + 0.005, y, 0.036), (0.085, 0.05, 0.016), 0.005, 2)
        f.rod("steel", (-w / 2 - 0.024, y - 0.034, 0.030), (-w / 2 - 0.024, y + 0.034, 0.030), 0.011, 12)
    if handle:
        x = w / 2 - 0.075
        f.lathe("steel", (x, 0, 0.036), (x, 0, 0.068), [(0.026, 0), (0.026, 0.4), (0.016, 0.5), (0.016, 1)], 18)
        f.tube("polish", [V((x, 0, 0.062)), V((x, -0.05, 0.070)), V((x, -min(0.15, h * 0.4), 0.074))], 0.0095, 10)


def lamp_box(at, way, r=0.058, glow="lamp"):
    """a round floodlight in its yoke"""
    at, way = V(at), V(way).normalized()
    f.lathe("alloy", at - way * r * 0.95, at + way * r * 0.55, [(r * 0.35, 0), (r * 0.78, 0.12), (r * 0.98, 0.5), (r * 1.05, 0.82), (r * 1.05, 1)], 24)
    f.lathe(glow, at + way * r * 0.50, at + way * r * 0.62, [(r * 0.93, 0), (r * 0.9, 0.6), (r * 0.6, 1)], 24)
    f.rod("steel", at - UP * 0.112, at - UP * r * 0.8, 0.010, 10)
    f.lathe("steel", at - UP * 0.112, at - UP * 0.082, [(0.026, 0), (0.026, 0.25), (0.012, 0.4), (0.012, 1)], 16)
