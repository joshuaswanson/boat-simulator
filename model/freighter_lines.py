"""The container ship's lines and stowage plan: x forward from midships, y to port, z up from the load waterline, in metres.
Run: uv run freighter_lines.py"""
import json
import math
from pathlib import Path

STEM, STERN, HALF, DRAUGHT, POST = 104.0, -104.0, 16.3, 10.6, -93.5
DECK, FORECASTLE, BREAK, HATCH = 8.6, 11.6, 84.0, 10.9
LONG, WIDE, TALL, ACROSS = 12.192, 2.438, 2.591, 2.51
ROWS = 13
BAYS = [(-79.5, 4, 13), (-65.7, 5, 13), *((-36.3 + 13.8 * k, tiers, rows) for k, (tiers, rows) in enumerate(((6, 13), (6, 13), (6, 13), (5, 13), (6, 13), (5, 13), (5, 13), (4, 13), (3, 11))))]
HOUSE_AFT, HOUSE_FORE, HOUSE_HALF, STOREY, BRIDGE = -52.0, -44.0, 13.0, 2.75, 30.6
clamp = lambda v, a=0.0, b=1.0: min(max(v, a), b)
lerp = lambda a, b, t: a + (b - a) * t


def ease(v, a, b):
    t = clamp((v - a) / (b - a))
    return t * t * (3 - 2 * t)


def bulb(z):
    return 101.5 - 6.0 * (1 - math.sqrt(max(1 - ((z + 6.4) / 3.4) ** 2, 0))) if abs(z + 6.4) < 3.4 else 0.0


def stem(z):
    bare = 95.2 + 8.8 * clamp(z / 12.8) ** 1.25 - 1.2 * clamp(-z / 3) - 9 * clamp((-z - 6) / 4.6) ** 3
    return max(bare, bulb(z))


def stern(z):
    return lerp(POST, STERN, ease(z, -2.2, 3.6) ** 0.9)


def breadth(x, z):
    """half the beam at a station and height"""
    up, deep, over = clamp(z / DECK), clamp(-z / DRAUGHT), ease(z, -1.5, 6.5)
    bare = min(stem(z), 95.2 + 8.8 * clamp(z / 12.8) ** 1.25)
    fore, aft = clamp((bare - x) / lerp(lerp(58, 25, up ** 0.8), 66, deep)), clamp((x - stern(z)) / lerp(lerp(62, 40, over), 66, deep))
    entry, run = 1 - (1 - fore) ** lerp(1.9, 2.3, up), lerp((1 - (1 - aft) ** 2.1), 1 - 0.10 * (1 - aft) ** 2.4, over)
    if x < stern(z) or x > stem(z):
        return 0.0
    full = entry * run
    wide = HALF * full
    if deep:
        n = lerp(1.5, 8.0, clamp(full) ** 2)
        wide *= max(1 - deep ** n, 0) ** (1 / n)
    nose = 1 - ((x - 91.5) / 10.0) ** 2 - ((z + 6.4) / 3.4) ** 2 if x > 91.5 else (1 - ((z + 6.4) / 3.4) ** 2 if x > 80 else 0)
    if nose > 0:
        wide = max(wide, 2.3 * math.sqrt(nose))
    return wide


def side_top(x):
    """the top of the plating: the main deck's edge, sweeping up to the forecastle's bulwark"""
    return DECK + 0.18 + (FORECASTLE + 1.0 - DECK) * ease(x, BREAK - 4.5, BREAK + 0.5)


def table(columns=190, rows=28, top=12.8):
    along = [STERN + (STEM - STERN) * c / (columns - 1) for c in range(columns)]
    return {
        "stern": STERN, "length": STEM - STERN, "bottom": -DRAUGHT, "top": top, "columns": columns, "rows": rows,
        "half": [round(breadth(x, -DRAUGHT + (top + DRAUGHT) * r / (rows - 1)), 3) for r in range(rows) for x in along],
        "sheer": [round(side_top(x), 3) for x in along],
    }


if __name__ == "__main__":
    dump = lambda v: json.dumps(v, separators=(",", ":"))
    stowage = {"bays": [[round(x, 3), tiers, rows] for x, tiers, rows in BAYS], "rows": ROWS, "long": LONG, "wide": WIDE, "tall": TALL, "across": ACROSS, "hatch": HATCH}
    (Path(__file__).parent / "viewer" / "freighter" / "lines.js").write_text(f"export const LINES = {dump(table())}\nexport const STOWAGE = {dump(stowage)}\n")
