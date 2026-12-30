"""A great double-hulled voyaging canoe's lines: x forward from midships, y to port of one hull's own keel, z up from the waterline, in metres.
Run: uv run vaka_lines.py"""
import json
from pathlib import Path

HALF, APART, KEEL, WIDE, TOP = 10.8, 2.35, -0.74, 0.60, 3.1
DECK, AFT, FORE, SIDE = 1.40, -7.45, 6.95, 2.02
BEAM_Z, BEAM_R = 1.265, 0.088
BEAMS = [-7.0 + 1.7 * i for i in range(9)]
MASTS = {"fore": {"x": 3.35, "top": 10.7}, "aft": {"x": -3.95, "top": 9.3}}
HUT = {"aft": -3.25, "fore": -0.25, "half": 1.34, "wall": 0.74, "ridge": 1.32}
STEER = (-7.42, 0.0, 1.66)
clamp = lambda v, a=0.0, b=1.0: min(max(v, a), b)
lerp = lambda a, b, t: a + (b - a) * t
end = lambda x: clamp(abs(x) / HALF)


def keel(x):
    return KEEL + (3.35 if x > 0 else 3.6) * end(x) ** 7


def sheer(x):
    return 1.05 + (1.70 if x > 0 else 1.95) * end(x) ** 5


def breadth(x, z):
    low, high = keel(x), sheer(x)
    if abs(x) > HALF or z < low:
        return 0.0
    up = clamp((z - low) / (high - low))
    return WIDE * (1 - end(x) ** 3.0) ** 0.8 * (1 - (1 - up) ** 2.5) ** 0.58 * (0.90 + 0.10 * up)


def table(columns=140, rows=36):
    xs = [lerp(-HALF, HALF, c / (columns - 1)) for c in range(columns)]
    return {"stern": -HALF, "length": 2 * HALF, "bottom": KEEL, "top": TOP, "columns": columns, "rows": rows,
            "half": [round(breadth(x, lerp(KEEL, TOP, r / (rows - 1))), 4) for r in range(rows) for x in xs], "sheer": [round(sheer(x), 3) for x in xs]}


if __name__ == "__main__":
    n, m = 300, 60
    volume = sum(4 * breadth(lerp(-HALF, HALF, (i + 0.5) / n), lerp(KEEL, 0, (k + 0.5) / m)) for i in range(n) for k in range(m)) * 2 * HALF / n * -KEEL / m
    whole = sum(4 * breadth(lerp(-HALF, HALF, (i + 0.5) / n), lerp(KEEL, 1.05, (k + 0.5) / m)) for i in range(n) for k in range(m)) * 2 * HALF / n * (1.05 - KEEL) / m
    plane = sum(4 * breadth(lerp(-HALF, HALF, (i + 0.5) / n), 0) for i in range(n)) * 2 * HALF / n
    print(f"floats {volume * 1.025:.1f} t, waterplane {plane:.1f} m2, holds {(whole - volume) * 1.025:.1f} t more before the gunwales go under")
    out = Path(__file__).parent / "viewer" / "vaka"
    out.mkdir(exist_ok=True)
    (out / "lines.js").write_text(f"export const LINES = {json.dumps(table(), separators=(',', ':'))}\n")
