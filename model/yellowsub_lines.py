"""The yellow submarine's lines, traced from her side view and inflated: x forward from midships, y to port, z up from the surfaced waterline, in metres.
Run: uv run --with numpy yellowsub_lines.py"""
import json
import math
from pathlib import Path

import numpy as np

SCALE, MIDSHIPS, WATERLINE = 0.0238, 486, 420
at = lambda u, v: ((u - MIDSHIPS) * SCALE, (WATERLINE - v) * SCALE)
clamp = lambda v, a=0.0, b=1.0: min(max(v, a), b)
lerp = lambda a, b, t: a + (b - a) * t
POD = [(395, 378), (430, 340), (520, 322), (620, 316), (720, 313), (810, 311), (862, 316), (893, 332), (907, 355), (900, 378), (880, 395), (861, 410), (852, 440), (834, 470), (795, 494), (720, 507), (640, 513), (560, 513), (480, 508), (420, 495), (375, 476), (347, 452), (340, 428), (350, 405), (370, 390)]
AFT = [(470, 322), (380, 318), (310, 318), (255, 317), (216, 311), (180, 289), (152, 266), (127, 254), (96, 251), (76, 257), (68, 266), (84, 270), (112, 268), (128, 274), (135, 296), (136, 320), (135, 346), (126, 368), (104, 374), (80, 373), (66, 380), (76, 388), (110, 390), (150, 389), (180, 391), (196, 401), (203, 422), (212, 440), (250, 448), (310, 452), (380, 462), (470, 450), (490, 400)]
TOWER = [(400, 340), (433, 318), (447, 300), (453, 262), (457, 230), (466, 218), (486, 215), (530, 215), (574, 215), (590, 219), (604, 238), (616, 262), (630, 279), (655, 286), (692, 289), (725, 296), (765, 306), (815, 316), (850, 330), (820, 350), (720, 368), (600, 390), (480, 390), (420, 370)]
SADDLE = [(379, 300), (381, 330), (386, 352), (394, 368), (408, 378), (440, 381), (500, 381), (542, 380), (562, 374), (580, 357), (596, 338), (612, 327), (635, 322), (700, 320), (770, 319), (806, 318), (820, 313), (826, 300)]
COLLAR = [(405, 377), (386, 383), (366, 395), (351, 412), (345, 433), (348, 454), (362, 470), (384, 482), (410, 494)]
PORTS, PORT_R = [at(u, 358) for u in (614, 660, 706, 752)] + [at(u, 412) for u in (436, 482, 528, 574)], 0.36
WINDOW = (7.3, 1.05, 1.05)
SCREWS = (-7.62, 1.22, -0.42)
HINGE = at(134, 320)
FLOOR, AFTER, LINING = -0.35, -3.0, 0.55
CELL, WEST, FOOT, COLUMNS, ROWS = 0.04, -10.8, -3.0, 540, 220


def closed_curve(points, steps=10):
    p = np.array(points, float)
    a, b, c, d = np.roll(p, 1, 0), p, np.roll(p, -1, 0), np.roll(p, -2, 0)
    t = np.linspace(0, 1, steps, endpoint=False)[None, :, None]
    a, b, c, d = (q[:, None] for q in (a, b, c, d))
    return (0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t ** 2 + (3 * b - a - 3 * c + d) * t ** 3)).reshape(-1, 2)


def open_curve(points, count):
    p = np.array([points[0], *points, points[-1]], float)
    out = []
    for a, b, c, d in zip(p, p[1:], p[2:], p[3:]):
        out += [0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t ** 2 + (3 * b - a - 3 * c + d) * t ** 3) for t in np.linspace(0, 1, 24, endpoint=False)]
    out = np.array(out + [p[-1]])
    long = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(out, axis=0), axis=1))])
    s = np.linspace(0, long[-1], count)
    return np.stack([np.interp(s, long, out[:, 0]), np.interp(s, long, out[:, 1])], 1)


metres = lambda points: np.array([at(u, v) for u, v in points])


def within(outline, x, z):
    a, b = outline, np.roll(outline, -1, 0)
    inside = np.zeros(np.shape(x), bool)
    for (x0, z0), (x1, z1) in zip(a, b):
        if z0 != z1:
            inside ^= ((z0 > z) != (z1 > z)) & (x < (x1 - x0) * (z - z0) / (z1 - z0) + x0)
    return inside


def depth_inside(outline, x, z):
    nearest = np.full(x.shape, 1e9)
    for a, b in zip(outline, np.roll(outline, -1, 0)):
        d = b - a
        t = np.clip(((x - a[0]) * d[0] + (z - a[1]) * d[1]) / max(d @ d, 1e-12), 0, 1)
        nearest = np.minimum(nearest, (x - a[0] - t * d[0]) ** 2 + (z - a[1] - t * d[1]) ** 2)
    return np.sqrt(nearest) * np.where(within(outline, x, z), 1, -1)


def blurred(field, sigma):
    reach = int(3 * sigma) + 1
    kernel = np.exp(-0.5 * (np.arange(-reach, reach + 1) / sigma) ** 2)
    kernel /= kernel.sum()
    padded = np.pad(field, reach, mode="edge")
    padded = np.apply_along_axis(lambda row: np.convolve(row, kernel, "valid"), 1, padded)
    return np.apply_along_axis(lambda row: np.convolve(row, kernel, "valid"), 0, padded)


def swollen(points, half, plump, x, z, softness):
    p = np.minimum(depth_inside(closed_curve(metres(points)), x, z) / plump, 1)
    return blurred(half ** 2 * (2 * p - p * p), softness)


def merged(a, b, k):
    h = np.maximum(k - np.abs(a - b), 0) / k
    return np.maximum(a, b) + h * h * k / 4


def inflate():
    """half breadth squared over the side view, running below nought outside it"""
    x, z = np.meshgrid(WEST + CELL * np.arange(COLUMNS), FOOT + CELL * np.arange(ROWS))
    ease = lambda v, a, b: np.clip((v - a) / (b - a), 0, 1) ** 2 * (3 - 2 * np.clip((v - a) / (b - a), 0, 1))
    pod = swollen(POD, (2.95 - 0.95 * ease(z, -0.5, 2.7)) * (1 - 0.42 * ease(x, 4.0, 10.4)), 2.0, x, z, 5.5)
    aft = swollen(AFT, np.interp(x, [-10, -9, -8, -7, -5, -2.5], [0.26, 0.36, 0.85, 1.55, 2.0, 2.2]) * (1 - 0.42 * ease(z, 0.0, 2.6)), np.interp(x, [-9, -8, -5], [0.30, 0.55, 1.45]), x, z, 1.8)
    tower = swollen(TOWER, (1.52 - 0.42 * ease(z, 2.2, 5.0)) * (1 - 0.55 * ease(x, 4.2, 8.4)), 0.62, x, z, 2.4)
    return merged(merged(pod, aft, 0.25), tower, 1.1)


FIELD = inflate()


def cubic(t):
    return np.stack([(1 - t) ** 3, 3 * t ** 3 - 6 * t ** 2 + 4, -3 * t ** 3 + 3 * t ** 2 + 3 * t + 1, t ** 3]) / 6


def sampled(x, z):
    """the smoothed field and its slopes along x and z"""
    x, z = np.atleast_1d(np.asarray(x, float)), np.atleast_1d(np.asarray(z, float))
    u, v = np.clip((x - WEST) / CELL, 1, COLUMNS - 3.001), np.clip((z - FOOT) / CELL, 1, ROWS - 3.001)
    i, j = u.astype(int), v.astype(int)
    slope = lambda t: np.stack([-(1 - t) ** 2, 3 * t ** 2 - 4 * t, -3 * t ** 2 + 2 * t + 1, t ** 2]) / 2
    a, b, da, db = cubic(u - i), cubic(v - j), slope(u - i), slope(v - j)
    patch = np.stack([np.stack([FIELD[j + r - 1, i + c - 1] for c in range(4)]) for r in range(4)])
    mix = lambda p, q: np.einsum("rcn,rn,cn->n", patch, q, p)
    return mix(a, b), mix(da, b) / CELL, mix(a, db) / CELL


def breadth(x, z, lost=0.0):
    return math.sqrt(max(float(sampled(x, z)[0][0]) - lost, 0.0))


def skin(x, z, side=1, off=0.0, lost=0.0):
    """the point on the plating at this place in the side view"""
    y = breadth(x, z, lost)
    n = normal(x, z, side, lost)
    return x + n[0] * off, side * y + n[1] * off, z + n[2] * off


def normal(x, z, side=1, lost=0.0):
    _, dx, dz = (float(v[0]) for v in sampled(x, z))
    y = max(breadth(x, z, lost), 0.02)
    long = math.sqrt(dx * dx + 4 * y * y + dz * dz)
    return -dx / long, side * 2 * y / long, -dz / long


def edge(x, up, start, lost=0.0):
    """how far up or down the side view runs from `start`"""
    z, step = start, 0.02 if up else -0.02
    while sampled(x, z)[0][0] > lost and abs(z) < 7:
        z += step
    a, b = z - step, z
    for _ in range(18):
        m = (a + b) / 2
        a, b = (m, b) if sampled(x, m)[0][0] > lost else (a, m)
    return a


def table(columns=120, rows=60, low=-2.6, high=5.3):
    along = np.linspace(-10.2, 10.2, columns)
    half = [np.sqrt(np.maximum(sampled(along, np.full(columns, low + (high - low) * r / (rows - 1)))[0], 0)) for r in range(rows)]
    tops = [edge(float(x), True, start, 0.0) if sampled(float(x), start)[0][0] > 0 else 0.0 for x, start in ((x, 1.0 if x > -9.0 else 0.0) for x in along)]
    return {
        "stern": -10.2, "length": 20.4, "bottom": low, "top": high, "columns": columns, "rows": rows,
        "half": [round(float(v), 3) for row in half for v in row], "sheer": [round(v, 3) for v in tops],
    }


if __name__ == "__main__":
    (Path(__file__).parent / "viewer" / "yellowsub" / "lines.js").write_text(f"export const LINES = {json.dumps(table(), separators=(',', ':'))}\n")
