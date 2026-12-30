"""The Tübingen punt's lines: x forward from midships, y to port, z up from the waterline, in metres.
Run: uv run stocherkahn_lines.py"""
import json
import math
from pathlib import Path

STERN, STEM = -4.95, 4.95
PLANK, RIB, RAIL = 0.022, 0.05, 0.030
PLATFORM, STEP, FOREDECK = -3.45, 3.52, 4.08
SEATS = [-2.55 + 0.70 * i for i in range(9)]
BACKREST = {"long": 1.18, "wide": 0.19, "thick": 0.024}
POLE = 6.6
DECK_CELL = 0.15
clamp = lambda v, a=0.0, b=1.0: min(max(v, a), b)
lerp = lambda a, b, t: a + (b - a) * t


def keel(x):
    return -0.10 + (0.40 * clamp((x - 2.0) / (STEM - 2.0)) ** 2.1 if x > 0 else 0.27 * clamp((-2.2 - x) / (-2.2 - STERN)) ** 2.0)


def sheer(x):
    return 0.42 + (0.29 * clamp((x - 0.8) / (STEM - 0.8)) ** 2.2 if x > 0 else 0.15 * clamp((-1.0 - x) / (-1.0 - STERN)) ** 2.0)


def across(x, middle, bow, stern):
    tip = bow if x > 0 else stern
    return tip + (middle - tip) * (1 - clamp(abs(x) / STEM) ** 2.3)


def wide(x):
    return across(x, 0.80, 0.15, 0.27)


def bottom(x):
    return across(x, 0.56, 0.09, 0.20)


def breadth(x, z):
    """the sides are single straight boards leaning outward"""
    if not STERN <= x <= STEM or z < keel(x) - 1e-6:
        return 0.0
    return lerp(bottom(x), wide(x), clamp((z - keel(x)) / (sheer(x) - keel(x))))


def sole(x):
    return keel(x) + 0.092


def rail_top(x):
    return sheer(x) - 0.14


def rail_out(x):
    return breadth(x, rail_top(x) - 0.03) - PLANK - RIB


def backrest(x, side):
    """foot, direction up the board, and the facing of a backrest wedged between the seat rail and the side"""
    low, high = (rail_out(x) + 0.016, rail_top(x)), (wide(x) - PLANK - 0.018, sheer(x))
    lean = math.atan2(high[0] - low[0], high[1] - low[1])
    foot = keel(x) + 0.032
    y = low[0] - math.tan(lean) * (low[1] - foot)
    return (x, side * y, foot), (0.0, side * math.sin(lean), math.cos(lean)), (0.0, side * math.cos(lean), -math.sin(lean))


def deck_height(x, y):
    if abs(y) + DECK_CELL > wide(x) - 0.02:
        return sheer(x) + 0.03
    if x < PLATFORM or x > FOREDECK:
        return sheer(x) - 0.02
    return keel(x) + 0.17 if x > STEP else sole(x)


def table(columns=110, rows=30):
    low, top = -0.10, 0.90
    xs = [lerp(STERN, STEM, c / (columns - 1)) for c in range(columns)]
    along, rows_across = math.ceil((STEM - STERN) / DECK_CELL) + 3, 13
    cells = [(c * DECK_CELL - DECK_CELL + STERN, (r - (rows_across - 1) / 2) * DECK_CELL) for r in range(rows_across) for c in range(along)]
    inside = [int(STERN + 0.15 < x < STEM - 0.15 and abs(z) < wide(x)) for x, z in cells]
    spin = lambda p: [round(p[0], 4), round(p[2], 4), round(-p[1], 4)]
    return {
        "stern": STERN, "length": STEM - STERN, "bottom": low, "top": top, "columns": columns, "rows": rows,
        "half": [round(breadth(x, lerp(low, top, r / (rows - 1))), 4) for r in range(rows) for x in xs], "sheer": [round(sheer(x), 4) for x in xs],
        "backrests": [[spin(v) for v in backrest(x, side)[1:]] for x in SEATS for side in (-1, 1)],
        "deck": {"cell": DECK_CELL, "start": -DECK_CELL, "columns": along, "rows": rows_across, "inside": inside, "top": [round(1000 * deck_height(x, -z)) if held else -300 for (x, z), held in zip(cells, inside)]},
    }


if __name__ == "__main__":
    n = 300
    sunk = sum(2 * breadth(lerp(STERN, STEM, (i + 0.5) / n), lerp(-0.1, 0, (k + 0.5) / 20)) for i in range(n) for k in range(20)) * (STEM - STERN) / n * 0.1 / 20
    holds = sum(2 * breadth(lerp(STERN, STEM, (i + 0.5) / n), lerp(-0.1, 0.42, (k + 0.5) / 40)) for i in range(n) for k in range(40)) * (STEM - STERN) / n * 0.52 / 40
    print(f"displaces {sunk * 1000:.0f} kg, swamps with {(holds - sunk) * 1000:.0f} kg more, beam {2 * wide(0):.2f} m")
    out = Path(__file__).parent / "viewer" / "stocherkahn"
    out.mkdir(exist_ok=True)
    (out / "lines.js").write_text(f"export const LINES = {json.dumps(table(), separators=(',', ':'))}\n")
