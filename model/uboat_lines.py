"""The Type VIIC U-boat's lines, read off the builder's general plan: x forward from midships, y to port, z up from the surfaced waterline, in metres.
Run: uv run uboat_lines.py"""
import json
import math
from bisect import bisect_right
from pathlib import Path

BOW, STERN = 33.55, -33.55
KEEL, KEEL_ENDS = -4.74, (-18.7, -17.6, 14.7, 19.4)
TANKS, TANK_FULL = (-16.2, 15.9), 3.1
BRIDGE, RAMPART = 2.86, 4.41
clamp = lambda v, a=0.0, b=1.0: min(max(v, a), b)
lerp = lambda a, b, t: a + (b - a) * t


def ease(v, a, b):
    t = clamp((v - a) / (b - a))
    return t * t * (3 - 2 * t)


def fair(points):
    """a smooth curve through (x, value) points that never overshoots them"""
    xs, ys = zip(*sorted(points))
    slopes = [(ys[i + 1] - ys[i]) / (xs[i + 1] - xs[i]) for i in range(len(xs) - 1)]
    ends = [slopes[0], *(0 if a * b <= 0 else 2 / (1 / a + 1 / b) for a, b in zip(slopes, slopes[1:])), slopes[-1]]

    def at(x):
        i = min(max(bisect_right(xs, x) - 1, 0), len(xs) - 2)
        h = xs[i + 1] - xs[i]
        t = clamp((x - xs[i]) / h)
        return ys[i] * (1 + 2 * t) * (1 - t) ** 2 + ends[i] * h * t * (1 - t) ** 2 + ys[i + 1] * t * t * (3 - 2 * t) + ends[i + 1] * h * t * t * (t - 1)
    return at


deck = fair([(-33.55, 0.42), (-33.1, 0.49), (-30.0, 0.69), (-24.1, 0.95), (-17.0, 1.06), (-8.0, 1.07), (8.0, 1.07), (15.0, 1.12), (22.0, 1.27), (28.0, 1.41), (33.55, 1.52)])
walkway = fair([(-33.55, 0.02), (-32.6, 0.34), (-31.0, 0.66), (-28.5, 0.88), (-24.3, 1.0), (-16.0, 1.10), (-10.0, 1.24), (-4.0, 1.46), (0.0, 1.68), (4.7, 1.83), (7.6, 1.93), (10.4, 1.52), (13.4, 1.06), (19.2, 0.90), (25.0, 0.74), (29.4, 0.47), (31.6, 0.25), (33.55, 0.03)])
girth = fair([(-33.55, 0.03), (-32.6, 0.38), (-31.0, 0.74), (-28.5, 1.02), (-26.8, 1.23), (-20.4, 1.82), (-16.0, 2.08), (-9.0, 2.30), (0.0, 2.35), (6.0, 2.33), (11.0, 2.22), (15.9, 2.05), (19.2, 1.84), (25.0, 1.41), (29.4, 0.83), (31.6, 0.40), (33.0, 0.13), (33.55, 0.03)])
belly = fair([(-33.55, -0.10), (-33.2, -0.62), (-32.7, -0.80), (-30.5, -1.32), (-27.5, -1.62), (-25.0, -1.98), (-23.0, -2.62), (-20.2, -3.29), (-18.6, -3.57), (-14.0, -3.98), (-8.0, -4.18), (6.0, -4.19), (12.0, -4.08), (17.0, -3.86), (21.4, -3.52), (24.6, -3.18), (28.1, -2.90), (29.4, -2.70), (30.7, -2.23), (31.9, -1.30), (32.8, -0.19), (33.3, 0.55), (33.55, 1.05)])
waist = fair([(-33.55, 0.14), (-31.5, -0.35), (-28.5, -0.75), (-24.0, -1.25), (-18.0, -1.66), (-10.0, -1.85), (6.0, -1.87), (14.0, -1.74), (21.0, -1.48), (27.0, -1.02), (30.0, -0.52), (32.0, 0.10), (33.0, 0.72), (33.55, 1.28)])


def tangent(x):
    """the angle, down from straight up, at which the casing's side runs onto the round hull"""
    b, h, p, q = girth(x), waist(x) - belly(x), walkway(x), deck(x) - waist(x)
    u, v = p / b, q / h
    far = math.hypot(u, v)
    return math.atan2(u, v) + (math.acos(1 / far) if far > 1 else 0)


def section(x, down=9, round_=30):
    """half a cross-section, from the deck's edge down the casing and round the hull to the keel, as (y, z)"""
    b, w, h = girth(x), waist(x), waist(x) - belly(x)
    a = min(tangent(x), math.pi - 0.05)
    foot = (b * math.sin(a), w + h * math.cos(a))
    edge = (walkway(x), deck(x))
    return [(lerp(edge[0], foot[0], k / down), lerp(edge[1], foot[1], k / down)) for k in range(down)] + [(b * math.sin(t), w + h * math.cos(t)) for t in (a + (math.pi - a) * k / round_ for k in range(round_ + 1))]


def tank(x):
    """how full the saddle tank is at a station, 0 beyond its pointed ends"""
    a, b = TANKS
    if not a < x < b:
        return 0.0
    middle = 0.5
    away = abs(x - middle) / ((b - middle) if x > middle else (middle - a))
    return (1 - away ** 2.3) ** 0.72


def blister(x, n=20):
    """the saddle tank's outer skin from its top round to where it rejoins the hull, as (y, z)"""
    full = tank(x)
    b, w, h = girth(x), waist(x), waist(x) - belly(x)
    out = lerp(b, TANK_FULL, full) - b
    on_hull = lambda a, d: (b * math.sin(a) + d * math.sin(a), w + h * math.cos(a) + d * math.cos(a))
    top, foot = 0.62, 1.70
    points = []
    for k in range(n + 1):
        t = k / n
        a = lerp(top, foot, t)
        swell = math.sin(math.pi * t ** 0.92) ** 0.62 if 0 < t < 1 else 0
        points.append(on_hull(a, out * 1.04 * swell - 0.05 * (1 - full) - (0.02 if 0 < k < n else 0.10)))
    return points


def keel_depth(x):
    a, b, c, d = KEEL_ENDS
    if x <= a or x >= d:
        return belly(x)
    return lerp(belly(x) + 0.05, KEEL, clamp((x - a) / (b - a)) if x < b else 1 - ease(x, c, d) if x > c else 1)


def keel_half(x):
    return 0.42 * ease(x, KEEL_ENDS[0], -14) * (1 - 0.75 * ease(x, 10, KEEL_ENDS[3])) + 0.05


def crossing(points, z):
    """the widest a run of (y, z) points reaches at a height"""
    best = 0.0
    for (y0, z0), (y1, z1) in zip(points, points[1:]):
        if min(z0, z1) <= z <= max(z0, z1) and z0 != z1:
            best = max(best, lerp(y0, y1, (z - z0) / (z1 - z0)))
    return best


def breadth(x, z):
    """half the beam at a station and height"""
    if not STERN < x < BOW or z > deck(x):
        return 0.0
    best = crossing(section(x), z)
    if tank(x) > 0.02:
        best = max(best, crossing(blister(x, 40), z))
    if keel_depth(x) < z < belly(x) + 0.4:
        best = max(best, keel_half(x))
    return best


def tower(high):
    """half the conning tower's plan at a height as (x, half breadth) from stem to stern"""
    up = clamp((high - 1.07) / (RAMPART - 1.07))
    nose, tail = lerp(5.02, 4.86, up), -2.02
    along = fair([(0.05, 0.44), (0.12, 0.70), (0.22, 0.93), (0.34, 1.07), (0.46, 1.10), (0.60, 0.98), (0.74, 0.76), (0.88, 0.55), (0.97, 0.36), (1.0, 0.0)])
    fat = lambda t: 0.44 * math.sqrt(t / 0.05) if t < 0.05 else along(t)
    return [(lerp(nose, tail, t), fat(t)) for t in (*(0.05 * (k / 9) ** 2 for k in range(10)), 0.07, 0.10, 0.14, 0.18, 0.23, 0.28, 0.34, 0.40, 0.46, 0.52, 0.58, 0.64, 0.70, 0.76, 0.82, 0.88, 0.93, 0.97, 0.99, 1)]


def tower_half(x):
    rows = tower(BRIDGE)
    for (x0, y0), (x1, y1) in zip(rows, rows[1:]):
        if x1 <= x <= x0:
            return lerp(y0, y1, (x - x0) / (x1 - x0))
    return 0.0


def table(columns=190, rows=32, high=1.56):
    along = [STERN + (BOW - STERN) * c / (columns - 1) for c in range(columns)]
    return {
        "stern": STERN, "length": BOW - STERN, "bottom": KEEL, "top": high, "columns": columns, "rows": rows,
        "half": [round(breadth(x, KEEL + (high - KEEL) * r / (rows - 1)), 3) for r in range(rows) for x in along],
        "sheer": [round(deck(x), 3) for x in along],
    }


if __name__ == "__main__":
    out = Path(__file__).parent / "viewer" / "uboat"
    out.mkdir(exist_ok=True)
    (out / "lines.js").write_text(f"export const LINES = {json.dumps(table(), separators=(',', ':'))}\n")
    volume = sum(2 * breadth(-33.5 + 0.25 * i, -4.7 + 0.1 * k) * 0.025 for i in range(269) for k in range(47))
    print(f"{volume:.0f} m3 below the surfaced waterline")
