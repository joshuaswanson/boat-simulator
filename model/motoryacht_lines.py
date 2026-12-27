"""The motor yacht's lines: x forward from midships, y to port, z up from the waterline, in metres."""
import json
import math
from pathlib import Path

STEM, STERN, HALF, DRAUGHT = 25.0, -24.8, 4.5, 2.5
PLATFORM, MAIN, FORE, UPPER, SUN, HARDTOP = 0.60, 2.35, 4.55, 5.05, 7.65, 10.0
clamp = lambda v, a=0.0, b=1.0: min(max(v, a), b)
lerp = lambda a, b, t: a + (b - a) * t


def ease(v, a, b):
    t = clamp((v - a) / (b - a))
    return t * t * (3 - 2 * t)


def stem(z):
    return 21.2 + 0.66 * z if z >= 0 else 21.2 - 4.2 * (-z / DRAUGHT) ** 2.2


def keel(x):
    return -DRAUGHT + 1.75 * clamp((-4 - x) / 21) ** 1.6


def breadth(x, z):
    """half the beam at a station and height"""
    up = clamp(z / 5.2)
    t = clamp((stem(z) - x) / lerp(21, 15.5, up ** 0.8))
    entry = (1 - (1 - t) ** lerp(1.75, 2.5, up ** 0.9)) ** lerp(1.0, 0.82, up)
    aft = clamp((-6 - x) / 19)
    wide = lerp(4.22, HALF, ease(z, -0.2, 2.6)) - 0.42 * aft ** 2
    corner = clamp((STERN + 1.1 - x) / 1.1)
    wide -= 1.1 * (1 - math.sqrt(max(1 - corner ** 2, 0)))
    if z < 0:
        wide *= max(1 - (z / keel(x)) ** 2.8, 0) ** 0.72 if z > keel(x) else 0
    return max(wide * entry, 0)


def sheer(x):
    if x < -18.6:
        return lerp(0.72, 3.3, ease(x, -23.9, -18.6))
    return 3.3 + 1.65 * ease(x, -7.5, 0.5) + 0.8 * ease(x, 8, 27) ** 1.1


def table(columns=140, rows=24, top=5.8):
    return {
        "stern": STERN, "length": STEM - STERN, "bottom": -DRAUGHT, "top": top, "columns": columns, "rows": rows,
        "half": [round(breadth(STERN + (STEM - STERN) * c / (columns - 1), -DRAUGHT + (top + DRAUGHT) * r / (rows - 1)), 4) for r in range(rows) for c in range(columns)],
        "sheer": [round(sheer(STERN + (STEM - STERN) * c / (columns - 1)), 4) for c in range(columns)],
    }


if __name__ == "__main__":
    lines = json.dumps(table(), separators=(",", ":"))
    (Path(__file__).parent / "viewer" / "motoryacht" / "lines.js").write_text(f"export const LINES = {lines}\n")
