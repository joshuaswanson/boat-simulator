"""The sternwheel steamboat's lines: x forward from midships, y to port, z up from the waterline, in metres.
Run: uv run steamboat_lines.py"""
import json
import math
from pathlib import Path

STERN, STEM = -18.6, 22.4
DRAUGHT, MAIN, BOILER, HURRICANE, TEXAS, PILOT = 1.35, 1.0, 4.45, 7.45, 9.85, 10.0
AXLE, WHEEL_RADIUS, WHEEL_HALF, CRANK, PITMAN = (-22.2, 2.45), 3.1, 3.7, 0.92, 7.6
STACK = (8.7, 2.35)
clamp = lambda v, a=0.0, b=1.0: min(max(v, a), b)
lerp = lambda a, b, t: a + (b - a) * t


def ease(a, b, x):
    t = clamp((x - a) / (b - a))
    return t * t * (3 - 2 * t)


def guard(x):
    """half the width of the main deck, with the guards that overhang the hull"""
    if not STERN <= x <= STEM:
        return 0.0
    return 5.9 * (1 - clamp((x - 5) / (STEM + 0.05 - 5)) ** 2.5) ** 0.62


def bottom(x):
    return -DRAUGHT + 2.15 * clamp((x - 12.5) / (STEM - 12.5)) ** 2.1 + 0.75 * ease(-12.5, STERN, x)


def breadth(x, z):
    if not STERN <= x <= STEM or z < bottom(x) - 1e-6:
        return 0.0
    if z > MAIN - 0.24:
        return guard(x)
    side = min(guard(x) * 0.985, 5.05 - 0.45 * ease(-9, STERN, x))
    bilge = clamp((z - bottom(x)) / 0.42)
    flare = lerp(0.62, 1.0, clamp((z - bottom(x)) / max(MAIN - 0.24 - bottom(x), 0.05)) ** 0.8) if x > 8 else 1.0
    return side * lerp(1.0, flare, ease(8, 17, x)) * (0.90 + 0.10 * math.sqrt(1 - (1 - bilge) ** 2))


def table(columns=170, rows=34):
    low, top = -DRAUGHT, 1.2
    xs = [lerp(STERN, STEM, c / (columns - 1)) for c in range(columns)]
    return {"stern": STERN, "length": round(STEM - STERN, 4), "bottom": low, "top": top, "columns": columns, "rows": rows,
            "half": [round(breadth(x, lerp(low, top, r / (rows - 1))), 4) for r in range(rows) for x in xs], "sheer": [MAIN + 0.12] * columns}


if __name__ == "__main__":
    made = table()
    volume = sum(2 * breadth(lerp(STERN, STEM, (i + 0.5) / 300), lerp(-DRAUGHT, 0, (k + 0.5) / 60)) for i in range(300) for k in range(60)) * (STEM - STERN) / 300 * DRAUGHT / 60
    print("floats", round(volume * 1.025), "tonnes")
    out = Path(__file__).parent / "viewer" / "steamboat"
    out.mkdir(exist_ok=True)
    (out / "lines.js").write_text(f"export const LINES = {json.dumps(made, separators=(',', ':'))}\n")
