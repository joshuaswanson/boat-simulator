"""The pedal boat's lines: x forward from midships, y to port, z up from the waterline, in metres.
Run: uv run pedalboat_lines.py"""
import json
import math
from pathlib import Path

STERN, STEM, TAIL = -0.92, 1.42, -1.62
BEAM, SLOT, RUB = 0.76, 0.43, 0.15
AXLE, REACH = (-1.32, 0.20), 0.36
CRANK, THROW = (0.52, 0.255), 0.115
WELL = {"aft": 0.02, "fore": 0.92, "inner": 0.125, "outer": 0.635, "sole": 0.045}
SHELF = 0.27
DECK_CELL = 0.09
clamp = lambda v, a=0.0, b=1.0: min(max(v, a), b)
lerp = lambda a, b, t: a + (b - a) * t


def ease(a, b, x):
    t = clamp((x - a) / (b - a))
    return t * t * (3 - 2 * t)


def lift(x):
    return 0.34 * clamp((x - 0.25) / (STEM - 0.25)) ** 2.3


def keel(x):
    return -0.20 + lift(x)


def rub(x):
    return RUB + 0.42 * lift(x)


def sheer(x):
    return 0.35 + 0.10 * ease(0.1, STEM, x)


def wide(x):
    return BEAM * (1 - clamp((x - 0.35) / (STEM - 0.35)) ** 2.7) ** 0.62


def breadth(x, z):
    if not TAIL <= x <= STEM or z < keel(x) - 1e-6:
        return 0.0
    if z < rub(x):
        t = clamp((z - keel(x)) / max(rub(x) - keel(x), 0.01))
        return wide(x) * (0.80 + 0.20 * t ** 0.55)
    return wide(x) * (1 - 0.045 * clamp((z - rub(x)) / (sheer(x) - rub(x))) ** 1.4)


def deck_height(x, y):
    """the top moulding: two footwells either side of a console, a shelf for the seats and a crowned foredeck"""
    a, edge = abs(y), breadth(x, sheer(x))
    share = clamp(a / max(edge, 0.01))
    crown = sheer(x) + 0.055 * (1 - share ** 2.4) * ease(STEM, STEM - 0.26, x)
    console = lerp(SHELF + 0.03, 0.42, ease(-0.12, 0.10, x))
    outer = min(WELL["outer"], edge - 0.09)
    low = lerp(SHELF, WELL["sole"], ease(WELL["aft"] + 0.05, WELL["aft"] - 0.01 + 0.09, x))
    well = lerp(console, low, ease(WELL["inner"] - 0.03, WELL["inner"] + 0.03, a))
    well = lerp(well, sheer(x) + 0.012, ease(outer - 0.015, outer + 0.045, a))
    foredeck = ease(WELL["fore"] - 0.17, WELL["fore"] + 0.03, x)
    aft = 1 - ease(-0.86, -0.80, x)
    return lerp(lerp(well, max(crown, lerp(well, crown, foredeck)), foredeck), sheer(x) + 0.012, aft)


def table(columns=90, rows=28):
    bottom, top = -0.20, 0.52
    xs = [lerp(STERN, STEM, c / (columns - 1)) for c in range(columns)]
    along, across = math.ceil((STEM - STERN) / DECK_CELL) + 3, 19
    cells = [(c * DECK_CELL - DECK_CELL + STERN, (r - (across - 1) / 2) * DECK_CELL) for r in range(across) for c in range(along)]
    inside = [int(STERN < x < STEM - 0.02 and abs(z) < breadth(x, sheer(x)) - 0.01) for x, z in cells]
    return {
        "stern": STERN, "length": STEM - STERN, "tail": TAIL, "slot": SLOT, "bottom": bottom, "top": top, "columns": columns, "rows": rows,
        "half": [round(breadth(x, lerp(bottom, top, r / (rows - 1))), 4) for r in range(rows) for x in xs], "sheer": [round(sheer(x), 4) for x in xs],
        "axle": AXLE, "reach": REACH, "crank": CRANK, "throw": THROW,
        "deck": {"cell": DECK_CELL, "start": -DECK_CELL, "columns": along, "rows": across, "inside": inside, "top": [round(1000 * deck_height(x, z)) if held else -300 for (x, z), held in zip(cells, inside)]},
    }


if __name__ == "__main__":
    out = Path(__file__).parent / "viewer" / "pedalboat"
    out.mkdir(exist_ok=True)
    (out / "lines.js").write_text(f"export const LINES = {json.dumps(table(), separators=(',', ':'))}\n")
