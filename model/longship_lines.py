"""The Gokstad ship's lines: x forward from midships, y to port, z up from the waterline, in metres. Writes viewer/longship/lines.js"""
import json
from bisect import bisect_right
from pathlib import Path

STRAKES, KEEL, HALF_LENGTH, THICK, LAP = 16, -0.90, 11.9, 0.026, 0.03
MIDSHIP = [(0.070, -0.62), (0.165, -0.505), (0.42, -0.430), (0.70, -0.380), (0.98, -0.335), (1.25, -0.285), (1.51, -0.225), (1.75, -0.150), (1.96, -0.055), (2.13, 0.060), (2.275, 0.205), (2.37, 0.350), (2.435, 0.500), (2.485, 0.660), (2.525, 0.860), (2.545, 0.985), (2.55, 1.10)]
STEM = [(0.0, -0.900), (4.0, -0.895), (7.2, -0.870), (8.6, -0.790), (9.7, -0.560), (10.55, -0.120), (11.15, 0.520), (11.55, 1.300), (11.78, 2.150), (11.88, 3.000), (11.90, 3.600)]
SHOULDER = 0.15
lerp = lambda a, b, t: a + (b - a) * t
clamp = lambda v, a=0.0, b=1.0: min(max(v, a), b)


def spline(points, steps=24):
    pts = [tuple(2 * a - b for a, b in zip(points[0], points[1])), *points, tuple(2 * a - b for a, b in zip(points[-1], points[-2]))]
    out = []
    for a, b, c, d in zip(pts, pts[1:], pts[2:], pts[3:]):
        for t in (k / steps for k in range(steps)):
            out.append(tuple(0.5 * (2 * q + (r - p) * t + (2 * p - 5 * q + 4 * r - s) * t * t + (3 * q - p - 3 * r + s) * t ** 3) for p, q, r, s in zip(a, b, c, d)))
    return out + [points[-1]]


PROFILE = spline(STEM)


def between(rows, v, key, want):
    i = clamp(bisect_right([row[key] for row in rows], v), 1, len(rows) - 1)
    a, b = rows[i - 1], rows[i]
    return lerp(a[want], b[want], clamp((v - a[key]) / max(b[key] - a[key], 1e-9)))


stem_at = lambda z: between(PROFILE, z, 1, 0)
keel_at = lambda x: between(PROFILE, abs(x), 0, 1)


def landing(k):
    """where the edge between strakes meets the stem"""
    z = lerp(-0.60, 2.72, (k / STRAKES) ** 1.22)
    return stem_at(z) - SHOULDER, z


def edge(k, t):
    """the line where strake k lands on the one below it; t runs from stern to bow, -1 to 1"""
    (y, z), (long, rise), a, h = MIDSHIP[k], landing(k), min(abs(t), 1), k / STRAKES
    full, sharp = lerp(1.9, 2.75, h), lerp(1.35, 1.0, h)
    return long * t, 0.05 + (y - 0.05) * (1 - a ** full) ** sharp, z + (rise - z) * a ** lerp(5.5, 2.7, h)


def section(x):
    return [edge(k, clamp(x / landing(k)[0], -1, 1)) for k in range(STRAKES + 1)]


def breadth(x, z):
    ring = [(y, up) for (at, y, up) in section(x) if abs(at - x) < 1e-6]
    if not ring or abs(x) > stem_at(z) or z < keel_at(x):
        return 0.0
    if z <= ring[0][1]:
        return 0.05
    return (ring[-1][0] if z >= ring[-1][1] else between(ring, z, 1, 0)) + 0.6 * THICK


sheer = lambda x: edge(STRAKES, clamp(x / landing(STRAKES)[0], -1, 1))[2]


def table(columns=140, rows=32, top=2.9):
    xs = [-HALF_LENGTH + 2 * HALF_LENGTH * c / (columns - 1) for c in range(columns)]
    return {
        "stern": -HALF_LENGTH, "length": 2 * HALF_LENGTH, "bottom": KEEL, "top": top, "columns": columns, "rows": rows,
        "half": [round(breadth(x, KEEL + (top - KEEL) * r / (rows - 1)), 4) for r in range(rows) for x in xs], "sheer": [round(sheer(x), 4) for x in xs],
    }


if __name__ == "__main__":
    out = Path(__file__).parent / "viewer" / "longship"
    out.mkdir(exist_ok=True)
    (out / "lines.js").write_text(f"export const LINES = {json.dumps(table(), separators=(',', ':'))}\n")
    sunk = sum(2 * breadth(-12 + 0.1 * i, KEEL + 0.03 * j) * 0.1 * 0.03 for i in range(241) for j in range(30))
    print(f"displaces {sunk * 1.025:.1f} t, beam {2 * MIDSHIP[-1][0]:.2f} m, depth {MIDSHIP[-1][1] - KEEL:.2f} m, sheer ends {sheer(11.6):.2f} m")
