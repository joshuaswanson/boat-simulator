"""The sea kayak's lines: x forward from midships, y to port, z up from the waterline, in metres.
Run: uv run kayak_lines.py"""
import json
import math
from pathlib import Path

STERN, STEM = -2.56, 2.56
BEAM = 0.282
AFT_BULKHEAD, FORE_BULKHEAD = -0.72, 1.02
COCKPIT = {"aft": -0.62, "middle": -0.33, "fore": 0.25, "half": 0.205}
RIM = 0.026
SEAT = {"x": -0.30, "z": -0.035}
HATCHES = {"fore": (1.42, 0.0, 0.120, 0.120), "day": (-0.905, 0.055, 0.098, 0.098), "aft": (-1.50, 0.0, 0.225, 0.135)}
COMPASS = 1.16
DECK_CELL = 0.07
clamp = lambda v, a=0.0, b=1.0: min(max(v, a), b)
lerp = lambda a, b, t: a + (b - a) * t


def ease(a, b, x):
    t = clamp((x - a) / (b - a))
    return t * t * (3 - 2 * t)


def keel(x):
    return -0.112 + (0.425 * clamp((x - 1.2) / (STEM - 1.2)) ** 3.0 if x > 0 else 0.385 * clamp((-1.3 - x) / (-1.3 - STERN)) ** 3.0)


def sheer(x):
    return 0.150 + (0.180 * clamp((x - 0.2) / (STEM - 0.2)) ** 2.2 if x > 0.2 else 0.135 * clamp((-0.6 - x) / (-0.6 - STERN)) ** 2.0 if x < -0.6 else 0.0)


def wide(x):
    u = clamp(abs(x + 0.08) / (STEM + 0.08 if x > -0.08 else -0.08 - STERN))
    return 0.004 + (BEAM - 0.004) * (1 - u ** 2.05)


def fullness(x, t):
    """how far out the section has come at a share t of the way up from keel to seam"""
    t, u = clamp(t), clamp(abs(x) / STEM) ** 1.6
    return lerp((1 - (1 - t) ** 2.7) ** 0.64, 0.5 * t + 0.5 * t ** 0.8, u)


def breadth(x, z):
    if not STERN <= x <= STEM or z < keel(x) - 1e-6:
        return 0.0
    return wide(x) * fullness(x, (z - keel(x)) / max(sheer(x) - keel(x), 1e-4))


def opening(x):
    """half the width of the cockpit's mouth"""
    aft, middle, fore, half = (COCKPIT[k] for k in ("aft", "middle", "fore", "half"))
    if not aft < x < fore:
        return 0.0
    return half * (1 - ((middle - x) / (middle - aft)) ** 2) ** 0.5 if x < middle else half * (1 - ((x - middle) / (fore - middle)) ** 2.2) ** 0.62


def rim(x):
    """the height of the coaming, which rises towards the knees"""
    return lerp(0.212, 0.318, clamp((x - COCKPIT["aft"]) / (COCKPIT["fore"] - COCKPIT["aft"])) ** 1.25)


def crowned(x, y):
    crown = 0.135 * (1 - clamp((x - 0.2) / (STEM - 0.2))) ** 1.05 if x > 0.2 else lerp(0.040, 0.135, ease(-0.45, 0.2, x)) if x > -0.6 else 0.040 * (1 - clamp((-0.6 - x) / (-0.6 - STERN)) ** 2)
    share = clamp(abs(y) / max(wide(x), 1e-4))
    return sheer(x) + crown * (1 - share ** lerp(2.2, 1.45, ease(-0.3, 0.6, x)))


def deck(x, y):
    height = crowned(x, y)
    for at, aside, long, across in HATCHES.values():
        away = math.hypot((x - at) / long, (y - aside) / across)
        slope = (crowned(at + 0.1, aside) - crowned(at - 0.1, aside)) / 0.2
        height = lerp(crowned(at, aside + 0.8 * across) + slope * (x - at), height, ease(1.08, 1.55, away))
    return min(height, rim(x) - 0.022) if abs(y) < opening(x) + 0.05 and COCKPIT["aft"] - 0.04 < x < COCKPIT["fore"] + 0.03 else height


def sole(x):
    return max(keel(x) + 0.045, SEAT["z"] if abs(x - SEAT["x"]) < 0.16 else -1)


def deck_height(x, y):
    """what water lands on: the crowned deck, the coaming standing up round the cockpit and the floor inside it"""
    if abs(y) < opening(x) - 0.4 * DECK_CELL:
        return sole(x)
    reach = 0.75 * DECK_CELL
    if any(opening(x + d) > abs(y) - reach for d in (-reach, 0, reach)):
        return rim(clamp(x, COCKPIT["aft"], COCKPIT["fore"]))
    return deck(x, y)


def table(columns=120, rows=30):
    low, top = -0.115, 0.42
    xs = [lerp(STERN, STEM, c / (columns - 1)) for c in range(columns)]
    along, across = math.ceil((STEM - STERN) / DECK_CELL) + 3, 11
    cells = [(c * DECK_CELL - DECK_CELL + STERN, (r - (across - 1) / 2) * DECK_CELL) for r in range(across) for c in range(along)]
    inside = [int(STERN + 0.05 < x < STEM - 0.05 and abs(z) < max(wide(x) - 0.008, 0.012)) for x, z in cells]
    return {
        "stern": STERN, "length": STEM - STERN, "bottom": low, "top": top, "columns": columns, "rows": rows,
        "half": [round(breadth(x, lerp(low, top, r / (rows - 1))), 4) for r in range(rows) for x in xs], "sheer": [round(sheer(x), 4) for x in xs],
        "stock": STERN - 0.035, "yoke": [0.050, round(sheer(STERN) + 0.031, 4)], "cable": [-2.20, round(deck(-2.20, 0.45 * wide(-2.20)) + 0.0118, 4), round(0.45 * wide(-2.20), 4)], "card": COMPASS, "rest": [0.08, round(rim(0.08) + 0.0195, 4)],
        "cockpit": [int(abs(z) < opening(x) - 0.4 * DECK_CELL) for x, z in cells],
        "deck": {"cell": DECK_CELL, "start": -DECK_CELL, "columns": along, "rows": across, "inside": inside, "top": [round(1000 * deck_height(x, -z)) if held else -300 for (x, z), held in zip(cells, inside)]},
    }


if __name__ == "__main__":
    n = 300
    sunk = sum(2 * breadth(lerp(STERN, STEM, (i + 0.5) / n), lerp(-0.112, 0, (k + 0.5) / 20)) for i in range(n) for k in range(20)) * (STEM - STERN) / n * 0.112 / 20
    print(f"displaces {sunk * 1025:.0f} kg, beam {2 * wide(-0.08):.2f} m, half breadth afloat {breadth(0, 0):.3f} m")
    out = Path(__file__).parent / "viewer" / "kayak"
    out.mkdir(exist_ok=True)
    (out / "lines.js").write_text(f"export const LINES = {json.dumps(table(), separators=(',', ':'))}\n")
