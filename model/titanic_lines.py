"""Titanic's lines: x forward from midships, y to port, z up from the load waterline, in metres.
Deck heights are those of the British inquiry; sheer, stem and counter are measured from the builder's 1911 profile.
Run: uv run titanic_lines.py"""
import json
from pathlib import Path

STEM, STERN, HALF, DRAUGHT, POST = 134.53, -134.53, 14.1, 10.54, -125.6
F, E, D, C, B, A, BOAT = 0.76, 3.35, 6.10, 9.30, 12.04, 14.78, 17.68
clamp = lambda v, a=0.0, b=1.0: min(max(v, a), b)
lerp = lambda a, b, t: a + (b - a) * t


def ease(v, a, b):
    t = clamp((v - a) / (b - a))
    return t * t * (3 - 2 * t)


def sheer(x):
    return 3.75 * (max(x, 0) / 134.5) ** 2.8 + 1.95 * (max(-x, 0) / 134.5) ** 1.7


def stem(z):
    deep = clamp(-z / DRAUGHT)
    return 133.6 + 0.92 * clamp(z / 16.5) - 1.2 * deep - 14 * deep ** 7


def stern(z):
    return lerp(POST, STERN, clamp((z - 5.9) / 7.7) ** 0.72)


def breadth(x, z):
    """half the beam at a station and height"""
    up, deep, over = clamp(z / 12), clamp(-z / DRAUGHT), ease(z, 1, 11)
    fore, aft = clamp((stem(z) - x) / lerp(lerp(92, 60, up), 108, deep)), clamp((x - stern(z)) / lerp(lerp(80, 40, over), 100, deep))
    entry, run = 1 - (1 - fore) ** lerp(1.85, 2.25, up), (1 - (1 - aft) ** lerp(1.75, 2.7, over)) ** lerp(1, 0.60, ease(z, 4, 11))
    full = entry * run
    wide = HALF * full
    if deep:
        n = lerp(1.35, 7.5, full ** 2)
        wide *= (1 - deep ** n) ** (1 / n)
        if POST < x < stem(z) - 0.4 and deep < 0.995:
            deadwood = 0.32 + 0.4 * max(x + 117, 0) + 20 * ease(z, -2.8, -0.4)
            wide = min(max(wide, 0.27), deadwood)
    return wide


def table(columns=180, rows=26, top=13.6):
    along = [STERN + 2 * STEM * c / (columns - 1) for c in range(columns)]
    return {
        "stern": STERN, "length": 2 * STEM, "bottom": -DRAUGHT, "top": top, "columns": columns, "rows": rows,
        "half": [round(breadth(x, -DRAUGHT + (top + DRAUGHT) * r / (rows - 1)), 3) for r in range(rows) for x in along],
        "sheer": [round((B if x > 94.2 or x < -102 else C if x > 79.2 or x < -85.9 else A) + sheer(x), 3) for x in along],
    }


if __name__ == "__main__":
    lines = json.dumps(table(), separators=(",", ":"))
    (Path(__file__).parent / "viewer" / "titanic" / "lines.js").write_text(f"export const LINES = {lines}\n")
