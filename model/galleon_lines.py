"""The pirate ship's lines, after the big three-masted raiders of about 1715: x forward from midships, y to port, z up from the waterline, in metres.
Run: uv run galleon_lines.py"""
import json
import math
from pathlib import Path

DRAUGHT, BEAM, TOP = 4.1, 5.15, 10.6
WAIST, FORECASTLE, QUARTER, POOP = 3.0, 5.0, 5.15, 7.3
FORE_BREAK, QUARTER_BREAK, POOP_BREAK = 8.6, -4.6, -11.4
clamp = lambda v, a=0.0, b=1.0: min(max(v, a), b)
lerp = lambda a, b, t: a + (b - a) * t


def smooth(v, a, b):
    t = clamp((v - a) / (b - a))
    return t * t * (3 - 2 * t)


def spring(x):
    """how far the decks and rails rise towards the ends"""
    return 0.0042 * x * x if x > 0 else 0.0032 * x * x


def deck(x):
    return spring(x) + (FORECASTLE if x > FORE_BREAK else POOP if x < POOP_BREAK else QUARTER if x < QUARTER_BREAK else WAIST)


def stem(z):
    return 16.3 + 0.24 * z if z > 0 else 16.3 - 4.2 * (-z / DRAUGHT) ** 2.4


def post(z):
    return -15.6 - 0.10 * clamp(z, -4.1, 2.4) - 0.36 * max(z - 2.4, 0)


def half(x, z):
    front, back = stem(z), post(z)
    if x >= front or x < back - 1e-6:
        return 0.0
    low = clamp((z + DRAUGHT) / 4.9)
    wide = BEAM * (1 - (1 - low) ** 2.7) ** (1 / 1.9) if z < 0.8 else BEAM - 1.05 * clamp((z - 0.8) / 5.4) ** 1.25 - 0.05 * max(z - 6.2, 0)
    if x > 1:
        t, full = (x - 1) / (front - 1), lerp(1.9, 3.3, smooth(z, -3, 5))
        wide *= max(1 - t ** full, 0) ** 0.80
    elif x < -3:
        t, keep = (-3 - x) / (-3 - back), 0.035 + 0.665 * smooth(z, -0.9, 3.0)
        wide *= 1 - (1 - keep) * t ** 2.1
    return wide


def table(columns=150, rows=30):
    stern = post(TOP)
    length = stem(TOP) - stern
    xs, top = [stern + length * c / (columns - 1) for c in range(columns)], lambda x: deck(x) + 1.05
    return {
        "stern": round(stern, 3), "length": round(length, 3), "bottom": -DRAUGHT, "top": TOP, "columns": columns, "rows": rows,
        "half": [round(half(x, -DRAUGHT + (TOP + DRAUGHT) * r / (rows - 1)), 3) for r in range(rows) for x in xs], "sheer": [round(top(x), 3) for x in xs],
    }


if __name__ == "__main__":
    (Path(__file__).parent / "viewer" / "galleon" / "lines.js").write_text(f"export const LINES = {json.dumps(table(), separators=(',', ':'))}\n")
