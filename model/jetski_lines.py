"""The jet ski's lines: x forward from midships, y to port, z up from the waterline, in metres.
Run: uv run jetski_lines.py"""
import json
import math
from pathlib import Path

STERN, STEM = -1.66, 1.68
DECK_CELL = 0.1
clamp = lambda v, a=0.0, b=1.0: min(max(v, a), b)
lerp = lambda a, b, t: a + (b - a) * t


def ease(a, b, x):
    t = clamp((x - a) / (b - a))
    return t * t * (3 - 2 * t)


def keel(x):
    return -0.26 + 0.60 * clamp((x - 0.35) / (STEM - 0.35)) ** 2.3


def chine_y(x):
    return 0.02 + 0.50 * (1 - clamp((x + 0.10) / (STEM + 0.10)) ** 2.4)


def chine_z(x):
    return -0.08 + 0.44 * clamp((x - 0.10) / (STEM - 0.10)) ** 1.9


def rail_y(x):
    return 0.05 + 0.555 * (1 - clamp((x - 0.05) / (STEM - 0.05)) ** 2.7) - 0.035 * ease(-1.0, STERN, x)


def rail_z(x):
    return 0.18 + 0.26 * ease(-0.2, STEM, x)


def gunwale(x):
    return lerp(rail_z(x) + 0.12, 0.215, ease(-1.15, -1.50, x))


def floor(x):
    return 0.085 + 0.075 * ease(-1.05, -1.55, x)


def breadth(x, z):
    if not STERN <= x <= STEM or z < keel(x) - 1e-6:
        return 0.0
    if z < chine_z(x):
        return chine_y(x) * clamp((z - keel(x)) / max(chine_z(x) - keel(x), 0.01))
    return lerp(chine_y(x), rail_y(x), clamp((z - chine_z(x)) / max(rail_z(x) - chine_z(x), 0.02)) ** 1.25)


def crown(x):
    return 0.80 - 0.33 * clamp((x - 0.45) / (STEM - 0.45)) ** 1.7


def hood(x, share):
    """the bodywork ahead of the knees, `share` running from the middle to the edge"""
    base = min(rail_z(x) + 0.055, crown(x) - 0.012)
    return base + (crown(x) - base) * (1 - clamp(abs(share)) ** 2.1) ** 0.72


def spine(x):
    """the top of the tunnel the seat sits on"""
    return lerp(lerp(floor(x) + 0.05, 0.44, ease(-1.24, -1.10, x)), 0.74, ease(0.0, 0.40, x))


def deck_height(x, y):
    y, wide = abs(y), rail_y(x)
    if y > wide - 0.11:
        well = gunwale(x)
    elif y > 0.21:
        well = floor(x)
    else:
        well = spine(x)
    return lerp(well, hood(x, y / wide), ease(0.26, 0.62, x))


def table(columns=100, rows=28):
    bottom, top = -0.26, 0.56
    xs = [lerp(STERN, STEM, c / (columns - 1)) for c in range(columns)]
    along, across = math.ceil((STEM - STERN) / DECK_CELL) + 3, 15
    cells = [(c * DECK_CELL - DECK_CELL + STERN, (r - (across - 1) / 2) * DECK_CELL) for r in range(across) for c in range(along)]
    inside = [int(STERN < x < STEM and abs(z) < rail_y(x)) for x, z in cells]
    return {
        "stern": STERN, "length": STEM - STERN, "bottom": bottom, "top": top, "columns": columns, "rows": rows,
        "half": [round(breadth(x, lerp(bottom, top, r / (rows - 1))), 4) for r in range(rows) for x in xs], "sheer": [round(gunwale(x), 4) for x in xs],
        "keel": [round(keel(x), 4) for x in xs], "chine": [[round(chine_y(x), 4), round(chine_z(x), 4)] for x in xs],
        "deck": {"cell": DECK_CELL, "start": -DECK_CELL, "columns": along, "rows": across, "inside": inside, "top": [round(1000 * deck_height(x, z)) if held else -300 for (x, z), held in zip(cells, inside)]},
    }


if __name__ == "__main__":
    out = Path(__file__).parent / "viewer" / "jetski"
    out.mkdir(exist_ok=True)
    (out / "lines.js").write_text(f"export const LINES = {json.dumps(table(), separators=(',', ':'))}\n")
