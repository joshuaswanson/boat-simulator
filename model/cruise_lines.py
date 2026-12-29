"""The cruise ship's lines and deck plan: x forward from midships, y to port, z up from the waterline, in metres.
Run: uv run cruise_lines.py"""
import json
import math
from pathlib import Path

STEM, STERN, HALF, DRAUGHT, POST = 152.0, -150.0, 18.6, 8.4, -136.0
FOREDECK, BULWARK, PROMENADE, CABINS, STOREY, FLOORS = 15.2, 16.4, 11.4, 17.4, 2.85, 8
LIDO = CABINS + STOREY * FLOORS
SUN = LIDO + 3.4
RECESS = (-92.0, 70.0)
SHOULDER, BRIDGE_FLOOR = 84.0, CABINS + STOREY * 4
BULB, BULB_R = -4.6, 3.1
clamp = lambda v, a=0.0, b=1.0: min(max(v, a), b)
lerp = lambda a, b, t: a + (b - a) * t
level = lambda k: CABINS + STOREY * k


def ease(v, a, b):
    t = clamp((v - a) / (b - a))
    return t * t * (3 - 2 * t)


def bare_stem(z):
    return 138.0 + 14.0 * clamp(z / BULWARK) ** 1.35 - 1.5 * clamp(-z / 3) - 7 * clamp((-z - 5) / 3.4) ** 3


def stem(z):
    nose = 147.0 - 6.0 * (1 - math.sqrt(max(1 - ((z - BULB) / BULB_R) ** 2, 0))) if abs(z - BULB) < BULB_R else 0
    return max(bare_stem(z), nose)


def stern(z):
    return lerp(POST, STERN, ease(z, -3.4, 2.4) ** 0.8) + 0.10 * max(z - 3, 0)


def breadth(x, z):
    """half the beam at a station and height"""
    if x < stern(z) or x > stem(z):
        return 0.0
    up, deep, over = clamp(z / FOREDECK), clamp(-z / DRAUGHT), ease(z, -2.0, 5.0)
    fore = clamp((bare_stem(z) - x) / lerp(lerp(72, 40, up ** 0.8), 82, deep))
    aft = clamp((x - stern(z)) / lerp(lerp(70, 34, over), 74, deep))
    entry, run = 1 - (1 - fore) ** lerp(1.75, 2.35, up), lerp(1 - (1 - aft) ** 2.1, 1 - 0.13 * (1 - aft) ** 2.6, over)
    full = entry * run
    wide = HALF * full
    if deep:
        n = lerp(1.5, 8.0, clamp(full) ** 2)
        wide *= max(1 - deep ** n, 0) ** (1 / n)
    nose = 1 - (max(x - 136.0, 0) / 11.0) ** 2 - ((z - BULB) / BULB_R) ** 2 if x > 122 else 0
    return max(wide, 2.2 * math.sqrt(nose) * ease(x, 122, 134)) if nose > 0 else wide


def front(z):
    """how far forward the superstructure's raked face stands at a height"""
    return 112.0 - 0.36 * (z - FOREDECK)


def shoulder(x, z):
    """half the superstructure's breadth where it rounds into its front"""
    if x <= SHOULDER:
        return HALF
    return HALF * max(1 - ((x - SHOULDER) / (front(z) - SHOULDER)) ** 2.5, 0) ** (1 / 2.5)


def side_top(x):
    """the top of the hull's own plating"""
    if x < RECESS[0] - 4 or RECESS[1] + 4 < x < 100:
        return CABINS
    if x > 106:
        return BULWARK
    if x >= 100:
        return lerp(CABINS, BULWARK, ease(x, 100, 106))
    return PROMENADE + (CABINS - PROMENADE) * max(1 - ease(x, RECESS[0] - 4, RECESS[0]), ease(x, RECESS[1], RECESS[1] + 4))


def table(columns=220, rows=30, top=CABINS):
    along = [STERN + (STEM - STERN) * c / (columns - 1) for c in range(columns)]
    return {
        "stern": STERN, "length": STEM - STERN, "bottom": -DRAUGHT, "top": top, "columns": columns, "rows": rows,
        "half": [round(breadth(x, -DRAUGHT + (top + DRAUGHT) * r / (rows - 1)), 3) for r in range(rows) for x in along],
        "sheer": [round(side_top(x), 3) for x in along],
    }


if __name__ == "__main__":
    out = Path(__file__).parent / "viewer" / "cruise"
    out.mkdir(exist_ok=True)
    (out / "lines.js").write_text(f"export const LINES = {json.dumps(table(), separators=(',', ':'))}\n")
    sunk = sum(2 * breadth(STERN + i, -DRAUGHT + 0.2 * j) * 0.2 for i in range(302) for j in range(42))
    print(f"displaces {sunk * 1.025:.0f} t, block {sunk / (276 * 37.2 * DRAUGHT):.2f}, lido {LIDO:.2f}, sun {SUN:.2f}")
