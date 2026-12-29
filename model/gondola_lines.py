"""The gondola's lines: x forward from midships, y to port, z up from the waterline, in metres.
Run: uv run gondola_lines.py"""
import json
import math
from pathlib import Path

STERN, STEM = -5.42, 5.42
WELL = (-1.95, 2.55)
DECK_CELL = 0.15
clamp = lambda v, a=0.0, b=1.0: min(max(v, a), b)
lerp = lambda a, b, t: a + (b - a) * t


def ease(a, b, x):
    t = clamp((x - a) / (b - a))
    return t * t * (3 - 2 * t)


def keel(x):
    return -0.22 + (0.92 * clamp((x - 0.4) / (STEM - 0.4)) ** 2.6 if x > 0 else 1.08 * clamp((-0.2 - x) / (-0.2 - STERN)) ** 2.5)


def sheer(x):
    return 0.42 + (0.64 * clamp((x - 0.2) / (STEM - 0.2)) ** 2.5 if x > 0 else 0.84 * clamp((-0.4 - x) / (-0.4 - STERN)) ** 2.4)


def wide(x):
    return 0.018 + 0.692 * (1 - clamp(abs(x + 0.25) / (STEM + (0.25 if x > -0.25 else -0.25))) ** 2.25) ** 0.95


def bottom(x):
    return 0.012 + 0.43 * (1 - clamp(abs(x + 0.15) / (STEM + (0.15 if x > -0.15 else -0.15))) ** 2.1)


def middle(x):
    """how far the crooked centreline lies to port: the ends curl to starboard to hold the hull straight against its one oar"""
    return -0.22 * clamp((abs(x) - 2.4) / (STEM - 2.4)) ** 1.9


def breadth(x, z):
    if not STERN <= x <= STEM or z < keel(x) - 1e-6:
        return 0.0
    return lerp(bottom(x), wide(x), clamp((z - keel(x)) / max(sheer(x) - keel(x), 0.02)) ** 0.88)


def sole(x):
    return max(keel(x) + 0.055, -0.13)


def decked(x):
    return not WELL[0] < x < WELL[1]


def deck_height(x, y):
    off, half = abs(y - middle(x)), wide(x)
    if decked(x):
        return sheer(x) + 0.02 + 0.10 * half * (1 - clamp(off / half) ** 2)
    return sheer(x) + 0.11 if off + DECK_CELL > half - 0.02 else sole(x)


def table(columns=110, rows=30):
    low, top = -0.22, 1.28
    xs = [lerp(STERN, STEM, c / (columns - 1)) for c in range(columns)]
    along, across = math.ceil((STEM - STERN) / DECK_CELL) + 3, 13
    cells = [(c * DECK_CELL - DECK_CELL + STERN, (r - (across - 1) / 2) * DECK_CELL) for r in range(across) for c in range(along)]
    inside = [int(STERN + 0.2 < x < STEM - 0.2 and abs(-z - middle(x)) < wide(x)) for x, z in cells]
    return {
        "stern": STERN, "length": STEM - STERN, "bottom": low, "top": top, "columns": columns, "rows": rows,
        "half": [round(breadth(x, lerp(low, top, r / (rows - 1))), 4) for r in range(rows) for x in xs], "sheer": [round(sheer(x) + 0.03, 4) for x in xs],
        "lamp": [4.05, round(sheer(4.05) + 0.028 + 0.13 * wide(4.05) + 0.178, 3), round(-middle(4.05), 3)],
        "deck": {"cell": DECK_CELL, "start": -DECK_CELL, "columns": along, "rows": across, "inside": inside, "top": [round(1000 * deck_height(x, -z)) if held else -300 for (x, z), held in zip(cells, inside)]},
    }


if __name__ == "__main__":
    out = Path(__file__).parent / "viewer" / "gondola"
    out.mkdir(exist_ok=True)
    (out / "lines.js").write_text(f"export const LINES = {json.dumps(table(), separators=(',', ':'))}\n")
