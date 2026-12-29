"""The yellow submarine's lines: x forward from midships, y to port, z up from the surfaced waterline, in metres.
Run: uv run yellowsub_lines.py"""
import json
import math
from pathlib import Path

R, FORE_END, AFT_END = 3.0, 8.6, -9.0
WINDOW_X, WINDOW_R = 7.72, 1.52
PORTS, PORT_R, PORT_Z = (5.0, 2.2, -0.6, -3.4), 0.56, 0.80
TOWER = (-0.35, 1.55, 1.02, 2.35, 4.55)
clamp = lambda v, a=0.0, b=1.0: min(max(v, a), b)
lerp = lambda a, b, t: a + (b - a) * t


def ease(v, a, b):
    t = clamp((v - a) / (b - a))
    return t * t * (3 - 2 * t)


def axis(x):
    return -0.38 + 0.62 * clamp((x - 0.5) / 7.5, 0, 2) ** 2 + 0.95 * clamp((-1 - x) / 8, 0, 2) ** 2


def girth(x):
    if x > 1:
        return R * max(1 - ((x - 1) / (FORE_END - 1)) ** 2.6, 0) ** (1 / 2.1)
    if x < -0.5:
        u = clamp((-0.5 - x) / (-0.5 - AFT_END))
        return R * (1 - u ** 1.9) + 0.40 * u ** 1.2
    return R


def skin(x, turn, off=0.0):
    """the point `turn` radians round from straight up, `off` metres outside the plating"""
    r = girth(x) + off
    return x, r * math.sin(turn), axis(x) + r * math.cos(turn)


def normal(x, turn):
    d = 0.02
    slope = (girth(x + d) - girth(x - d)) / (2 * d) + (axis(x + d) - axis(x - d)) / (2 * d) * math.cos(turn)
    n = math.sqrt(1 + slope ** 2)
    return -slope / n, math.sin(turn) / n, math.cos(turn) / n


def port_turn(x):
    return math.acos(clamp((PORT_Z - axis(x)) / girth(x), -1, 1))


def breadth(x, z):
    r = girth(x)
    return math.sqrt(max(r * r - (z - axis(x)) ** 2, 0)) if AFT_END < x < FORE_END else 0.0


def table(columns=120, rows=36, low=-3.4, high=2.75):
    along = [AFT_END + (FORE_END - AFT_END) * c / (columns - 1) for c in range(columns)]
    return {
        "stern": AFT_END, "length": FORE_END - AFT_END, "bottom": low, "top": high, "columns": columns, "rows": rows,
        "half": [round(breadth(x, low + (high - low) * r / (rows - 1)), 4) for r in range(rows) for x in along], "sheer": [round(axis(x) + girth(x), 4) for x in along],
    }


if __name__ == "__main__":
    (Path(__file__).parent / "viewer" / "yellowsub" / "lines.js").write_text(f"export const LINES = {json.dumps(table(), separators=(',', ':'))}\n")
