"""The airboat's lines: x forward from midships, y to port, z up from the waterline, in metres.
Run: uv run airboat_lines.py"""
import json
from pathlib import Path

STERN, STEM, BOTTOM, RAIL, TOP = -2.70, 2.75, -0.10, 0.44, 0.68
RISES_FROM, FLOOR = 0.95, 0.03
clamp = lambda v, a=0.0, b=1.0: min(max(v, a), b)
lerp = lambda a, b, t: a + (b - a) * t


def ease(a, b, x):
    t = clamp((x - a) / (b - a))
    return t * t * (3 - 2 * t)


def keel(x):
    return BOTTOM + 0.60 * clamp((x - RISES_FROM) / (STEM - RISES_FROM)) ** 1.85


def gunwale(x):
    return RAIL + (TOP - 0.02 - RAIL) * ease(0.4, STEM, x)


def chine(x):
    return 1.03 - 0.13 * ease(0.6, STEM, x) - 0.02 * ease(-1.0, STERN, x)


def flare(x):
    return 0.13 - 0.06 * ease(1.2, STEM, x)


def breadth(x, z):
    if not STERN <= x <= STEM or z < keel(x) - 1e-6:
        return 0.0
    return chine(x) + flare(x) * clamp((z - keel(x)) / max(gunwale(x) - keel(x), 0.05))


def table(columns=110, rows=28):
    xs = [lerp(STERN, STEM, c / (columns - 1)) for c in range(columns)]
    return {
        "stern": STERN, "length": STEM - STERN, "bottom": BOTTOM, "top": TOP, "columns": columns, "rows": rows,
        "half": [round(breadth(x, lerp(BOTTOM, TOP, r / (rows - 1))), 4) for r in range(rows) for x in xs], "sheer": [round(gunwale(x), 4) for x in xs],
    }


if __name__ == "__main__":
    out = Path(__file__).parent / "viewer" / "airboat"
    out.mkdir(exist_ok=True)
    (out / "lines.js").write_text(f"export const LINES = {json.dumps(table(), separators=(',', ':'))}\n")
