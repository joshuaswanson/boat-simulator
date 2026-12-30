"""The North Sea stern trawler's lines: x forward from midships, y to port, z up from the waterline, in metres.
Run: uv run trawler_lines.py"""
import json
import math
from pathlib import Path

STERN, STEM, KEEL, TOP = -12.4, 13.6, -2.9, 5.0
MAIN, SHELTER, BULWARK, BREAK = 1.05, 3.30, 2.38, -1.4
CASING, SILL, HEAD, ROOF = 4.70, 5.65, 6.60, 6.95
HOUSE = {"aft": 1.4, "side": 5.2, "front": 6.0, "half": 2.45, "face": 1.55, "rake": 0.35}
DRUM, GANTRY, WINCH, BAG = (-6.0, 2.62), -11.2, (-3.1, 1.95), (-9.0, 6.55)
clamp = lambda v, a=0.0, b=1.0: min(max(v, a), b)
lerp = lambda a, b, t: a + (b - a) * t


def ease(a, b, x):
    t = clamp((x - a) / (b - a))
    return t * t * (3 - 2 * t)


def stem_at(z):
    return 12.15 + 0.29 * z if z > 0 else 12.15 - 1.9 * (-z / 2.9) ** 2.2


def bottom(x):
    if x > 12.15:
        return (x - 12.15) / 0.29
    if x > 10.25:
        return -2.9 * ((12.15 - x) / 1.9) ** (1 / 2.2)
    return KEEL + 2.45 * ease(-5.5, STERN - 0.8, x)


def sheer(x):
    return lerp(BULWARK, SHELTER + 0.14, ease(-2.9, -1.5, x)) + 1.12 * ease(6.4, 8.6, x) + 0.42 * clamp((x - 8) / 5.6) ** 1.6


def breadth(x, z):
    if not STERN <= x <= stem_at(z) or z < bottom(x) - 1e-6:
        return 0.0
    high = clamp((z + 0.6) / 5.0)
    run = clamp((x - lerp(-1.5, 3.2, high)) / (stem_at(z) - lerp(-1.5, 3.2, high)))
    fore = (1 - run ** lerp(1.65, 2.5, high)) ** lerp(0.95, 0.70, high)
    aft = 1 - 0.07 * ease(-6, STERN, x)
    up = clamp((z - bottom(x)) / (lerp(2.3, 1.5, ease(-5, -11, x)) if x < 4 else 2.3))
    return 4.0 * fore * aft * (1 - (1 - up) ** 2.3) ** 0.62


def table(columns=150, rows=46):
    xs = [lerp(STERN, STEM, c / (columns - 1)) for c in range(columns)]
    return {"stern": STERN, "length": round(STEM - STERN, 4), "bottom": KEEL, "top": TOP, "columns": columns, "rows": rows,
            "half": [round(breadth(x, lerp(KEEL, TOP, r / (rows - 1))), 4) for r in range(rows) for x in xs], "sheer": [round(sheer(x), 3) for x in xs]}


if __name__ == "__main__":
    n, m = 300, 60
    cell = (STEM - STERN) / n * -KEEL / m
    volume = sum(2 * breadth(lerp(STERN, STEM, (i + 0.5) / n), lerp(KEEL, 0, (k + 0.5) / m)) for i in range(n) for k in range(m)) * cell
    plane = sum(2 * breadth(lerp(STERN, STEM, (i + 0.5) / n), 0) for i in range(n)) * (STEM - STERN) / n
    print("floats", round(volume * 1.025), "tonnes, waterplane", round(plane))
    out = Path(__file__).parent / "viewer" / "trawler"
    out.mkdir(exist_ok=True)
    (out / "lines.js").write_text(f"export const LINES = {json.dumps(table(), separators=(',', ':'))}\n")
