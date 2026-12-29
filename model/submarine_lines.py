"""The missile submarine's lines: x forward from midships, y to port, z up from the surfaced waterline, in metres.
Run: uv run submarine_lines.py"""
import json
import math
from pathlib import Path

BOW, STERN, AXIS, R = 85.3, -85.3, -4.4, 6.4
SHOULDER, TAPER = 62.0, -36.0
CASING = (48.0, -46.0)
SAIL_FORE, SAIL_LONG, SAIL_HALF, SAIL_TOP = 42.0, 12.0, 1.62, 10.8
clamp = lambda v, a=0.0, b=1.0: min(max(v, a), b)
lerp = lambda a, b, t: a + (b - a) * t


def ease(v, a, b):
    t = clamp((v - a) / (b - a))
    return t * t * (3 - 2 * t)


def girth(x):
    """the round hull's radius at a station"""
    if x > SHOULDER:
        return R * max(1 - ((x - SHOULDER) / (BOW - SHOULDER)) ** 2.2, 0) ** (1 / 2.1)
    if x < TAPER:
        return max(R * (1 - ((TAPER - x) / 48.0) ** 1.85), 0.62)
    return R


def casing(x):
    """how fully the flat-topped casing stands above the round hull"""
    return ease(x, CASING[1], CASING[1] + 22) * ease(x, CASING[0], CASING[0] - 9)


def reach(x, turn):
    """distance from the axis to the skin, `turn` radians round from straight up"""
    r, full = girth(x), casing(x)
    if full <= 0 or abs(turn) > 1.2:
        return r
    side, up = abs(math.sin(turn)) / 3.78, math.cos(turn) / (R + lerp(-0.4, 0.95, full))
    flat = (side ** 15 + up ** 15) ** (-1 / 15)
    k = 0.12
    return max(r, flat) + k * math.exp(-abs(r - flat) / k) * 0.5 * full


def skin(x, turn):
    r = reach(x, turn)
    return r * math.sin(turn), AXIS + r * math.cos(turn)


def top(x):
    return AXIS + reach(x, 0)


def breadth(x, z):
    """half the beam at a station and height"""
    if not STERN < x < BOW or z >= top(x) or z <= AXIS - girth(x):
        return 0.0
    if z < AXIS + 2:
        return math.sqrt(max(girth(x) ** 2 - (z - AXIS) ** 2, 0))
    a, b = 0.0, 1.6
    for _ in range(30):
        m = (a + b) / 2
        a, b = (m, b) if skin(x, m)[1] > z else (a, m)
    return skin(x, a)[0]


def foil(t):
    """a streamlined section's half thickness, 1 at its widest"""
    t = clamp(t)
    return max(5 * 1.9996 * (0.2969 * math.sqrt(t) - 0.1260 * t - 0.3516 * t ** 2 + 0.2843 * t ** 3 - 0.1036 * t ** 4), 0)


def table(columns=190, rows=30, high=3.4):
    low, along = AXIS - R, [STERN + (BOW - STERN) * c / (columns - 1) for c in range(columns)]
    return {
        "stern": STERN, "length": BOW - STERN, "bottom": low, "top": high, "columns": columns, "rows": rows,
        "half": [round(breadth(x, low + (high - low) * r / (rows - 1)), 3) for r in range(rows) for x in along],
        "sheer": [round(top(x) if 0 < c < columns - 1 else AXIS, 3) for c, x in enumerate(along)],
    }


if __name__ == "__main__":
    (Path(__file__).parent / "viewer" / "submarine" / "lines.js").write_text(f"export const LINES = {json.dumps(table(), separators=(',', ':'))}\n")
