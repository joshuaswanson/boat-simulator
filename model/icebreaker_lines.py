"""The polar icebreaker's lines and deck plan: x forward from midships, y to port, z up from the waterline, in metres.
Run: uv run icebreaker_lines.py"""
import json
import math
from pathlib import Path

STEM, STERN, HALF, WATER_HALF, DRAUGHT, FOREFOOT = 60.8, -60.8, 12.75, 11.9, 9.4, 53.0
FLIGHT_DECK, MOORING_DECK, HOUSE_DECK, BOAT_DECK, BRIDGE, BRIDGE_TOP, MAST_TOP = 7.4, 4.5, 10.9, 13.8, 17.9, 20.75, 42.0
HANGAR_AFT, HOUSE_FORE, TOWER_AFT = -31.0, 23.0, 8.5
FUNNELS = ((7.2, 26.2), (-15.4, 21.8))
SCREWS = ((-49.0, 0.0, -5.6), (-41.0, 6.6, -5.0), (-41.0, -6.6, -5.0))
SCREW_RADIUS = 2.45
clamp = lambda v, a=0.0, b=1.0: min(max(v, a), b)
lerp = lambda a, b, t: a + (b - a) * t


def ease(v, a, b):
    t = clamp((v - a) / (b - a))
    return t * t * (3 - 2 * t)


def stem(z):
    """a raked icebreaking bow: a shallow ramp under water that steepens above it"""
    if z >= 0:
        return FOREFOOT + (STEM - FOREFOOT) * clamp(z / 13.2) ** 0.92
    deep = -z / DRAUGHT
    return FOREFOOT - 19.5 * deep - 5.0 * deep ** 5


def stern(z):
    """a rounded counter over the screws"""
    return lerp(-52.5, STERN, ease(z, -3.4, 4.6) ** 0.8) if z > -3.4 else lerp(-46.0, -52.5, ease(z, -DRAUGHT, -3.4))


def breadth(x, z):
    """half the beam at a station and height; round-bilged, widest a little above the water"""
    fore, aft_end = stem(z), stern(z)
    if x <= aft_end or x >= fore:
        return 0.0
    up, deep = clamp(z / 5.0), clamp(-z / DRAUGHT)
    ahead = clamp((fore - x) / lerp(lerp(33.0, 27.0, clamp(z / 12)), 30.0, deep))
    behind = clamp((x - aft_end) / lerp(lerp(33.0, 21.0, clamp((z + 3) / 8)), 40.0, deep))
    entry = (1 - (1 - ahead) ** 2.15) ** 0.86
    run = (1 - (1 - behind) ** 2.35) ** lerp(0.62, 1.0, deep)
    full = entry * run
    wide = lerp(WATER_HALF, HALF, 1 - (1 - up) ** 1.6) * full
    if deep:
        n = lerp(1.35, 2.7, clamp(full) ** 1.6)
        wide *= max(1 - deep ** n, 0) ** (1 / n)
    return wide


def deck(x):
    """the weather deck, climbing towards the bow"""
    return FLIGHT_DECK + 4.1 * ease(x, -30, 58) ** 1.15


def side_top(x):
    """the top of the plating, stepping up to a tall bulwark round the forecastle"""
    return deck(x) + 0.14 + 1.55 * ease(x, 35.5, 41.5) + 0.25 * ease(x, 42, 60)


def table(columns=190, rows=30, top=13.4):
    along = [STERN + (STEM - STERN) * c / (columns - 1) for c in range(columns)]
    return {
        "stern": STERN, "length": STEM - STERN, "bottom": -DRAUGHT, "top": top, "columns": columns, "rows": rows,
        "half": [round(breadth(x, -DRAUGHT + (top + DRAUGHT) * r / (rows - 1)), 3) for r in range(rows) for x in along],
        "sheer": [round(side_top(x), 3) for x in along],
    }


if __name__ == "__main__":
    (Path(__file__).parent / "viewer" / "icebreaker" / "lines.js").write_text(f"export const LINES = {json.dumps(table(), separators=(',', ':'))}\n")
