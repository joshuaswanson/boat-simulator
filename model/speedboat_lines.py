"""The speedboat's lines: x forward from midships, y to port, z up from the waterline, in metres.
Run: uv run speedboat_lines.py"""
import json
import math
from pathlib import Path

STERN, STEM = -2.90, 3.20
CELL = 0.14
WELL_AFT, WELL_ROUND, WELL_FORE = -1.76, 2.05, 2.56
SOLE, BOW_SOLE, BENCH, BOW_BENCH, HATCH, BRIDGE = 0.10, 0.25, 0.50, 0.58, 0.80, 0.90
CONSOLE = (0.22, 0.98)
AISLE = 0.30
clamp = lambda v, a=0.0, b=1.0: min(max(v, a), b)
lerp = lambda a, b, t: a + (b - a) * t


def ease(a, b, x):
    t = clamp((x - a) / (b - a))
    return t * t * (3 - 2 * t)


def keel(x):
    return -0.40 + 1.24 * clamp((x - 0.55) / (STEM - 0.55)) ** 2.7


def chine_y(x):
    return 0.012 + 1.008 * (1 - clamp((x - 0.1) / (STEM - 0.1)) ** 2.5)


def chine_z(x):
    return -0.03 + 0.90 * clamp((x + 0.3) / (STEM + 0.3)) ** 2.4


def rail_y(x):
    return 0.022 + 1.208 * (1 - clamp((x - 0.1) / (STEM - 0.1)) ** 3.0) - 0.07 * ease(-1.2, STERN, x)


def rail_z(x):
    return 0.70 + 0.27 * ease(-1.6, STEM + 0.6, x)


def crown(x):
    """the top of the gunwale"""
    return rail_z(x) + 0.075


def breadth(x, z):
    if not STERN <= x <= STEM or z < keel(x) - 1e-6:
        return 0.0
    if z < chine_z(x):
        return chine_y(x) * clamp((z - keel(x)) / max(chine_z(x) - keel(x), 0.01))
    t = clamp((z - chine_z(x)) / max(rail_z(x) - chine_z(x), 0.02))
    return lerp(chine_y(x), rail_y(x), t ** lerp(0.8, 1.35, ease(0.2, 2.4, x)))


def well_y(x):
    """half the width of the opening in the deck"""
    if not WELL_AFT <= x <= WELL_FORE:
        return 0.0
    wide = rail_y(min(x, WELL_ROUND)) - 0.175
    return wide * math.sqrt(max(1 - clamp((x - WELL_ROUND) / (WELL_FORE - WELL_ROUND)) ** 2.4, 0)) if x > WELL_ROUND else wide


def inside_y(x, z):
    """how far out the liner can reach without touching the hull around it"""
    return max(min(well_y(x), breadth(x, z) - 0.045), 0.0)


def aisle_y(x):
    """half the width of the footwell between the seats in the bow"""
    return 0.36 * math.sqrt(max(1 - clamp((x - 1.45) / 0.62) ** 2.2, 0)) if x > 1.45 else 0.36


def deck_height(x, y):
    y = abs(y)
    if x < WELL_AFT + 0.05:
        return HATCH
    if y > well_y(x):
        return crown(x)
    if x < -1.18:
        return BENCH
    if CONSOLE[0] + 0.08 < x < CONSOLE[1] and y > AISLE:
        return BRIDGE
    if x >= CONSOLE[1] and y > aisle_y(x):
        return BOW_BENCH
    return BOW_SOLE if x >= CONSOLE[1] else SOLE


def table(columns=110, rows=30):
    bottom, top = -0.40, 1.00
    xs = [lerp(STERN, STEM, c / (columns - 1)) for c in range(columns)]
    along, across = math.ceil((STEM - STERN) / CELL) + 3, 21
    cells = [(c * CELL - CELL + STERN, (r - (across - 1) / 2) * CELL) for r in range(across) for c in range(along)]
    inside = [int(STERN < x < STEM and abs(z) < rail_y(x)) for x, z in cells]
    return {
        "stern": STERN, "length": round(STEM - STERN, 4), "bottom": bottom, "top": top, "columns": columns, "rows": rows,
        "half": [round(breadth(x, lerp(bottom, top, r / (rows - 1))), 4) for r in range(rows) for x in xs], "sheer": [round(crown(x), 4) for x in xs],
        "keel": [round(keel(x), 4) for x in xs], "chine": [[round(chine_y(x), 4), round(chine_z(x), 4)] for x in xs],
        "deck": {"cell": CELL, "start": -CELL, "columns": along, "rows": across, "inside": inside, "top": [round(1000 * deck_height(x, z)) if held else -300 for (x, z), held in zip(cells, inside)]},
    }


if __name__ == "__main__":
    made = table()
    volume = sum(2 * breadth(lerp(STERN, STEM, (i + 0.5) / 200), lerp(-0.4, 0, (k + 0.5) / 40)) for i in range(200) for k in range(40)) * (STEM - STERN) / 200 * 0.4 / 40
    print("floats", round(volume * 1025), "kg")
    out = Path(__file__).parent / "viewer" / "speedboat"
    out.mkdir(exist_ok=True)
    (out / "lines.js").write_text(f"export const LINES = {json.dumps(made, separators=(',', ':'))}\n")
