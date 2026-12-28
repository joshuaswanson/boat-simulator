"""The dreadnought's lines, measured from the concept drawing: x forward from midships, y to port, z up from the waterline, in metres.
Run: uv run dreadnought_lines.py"""
import json
import math
from pathlib import Path

STEM, STERN, DRAUGHT, SKIRT, DECK, RIM = 32.4, -32.8, 6.4, 10.2, 14.6, 15.8
clamp = lambda v, a=0.0, b=1.0: min(max(v, a), b)
lerp = lambda a, b, t: a + (b - a) * t


def shape(z):
    """the outline at a height: its bow tip, length of round bow, half beam, length of round stern and stern tip"""
    up, deep = clamp(z / SKIRT), clamp(-z / DRAUGHT)
    slope = 1 - (1 - up) ** 1.45
    flare = 0.35 * clamp((z - SKIRT) / (RIM - SKIRT)) ** 1.5
    tuck = 1 - (1 - deep ** 3.2) ** (1 / 3.2) if deep < 1 else 1.0
    half = lerp(13.0, 10.5, slope) + flare - 4.6 * tuck
    return lerp(STEM, 24.1, slope) + flare - 9.0 * tuck, lerp(16.6, 7.6, slope), half, lerp(17.8, 8.0, slope), lerp(STERN, -31.0, slope) - flare + 7.0 * tuck


def spot(t, z, side=1):
    """a point on the plating, t running from the stem at 0 along one side to the stern at 1"""
    tip, bow, half, run, tail = shape(z)
    if t < 0.25:
        a = t * 2 * math.pi
        return tip - bow + bow * math.cos(a), side * half * math.sin(a), z
    if t > 0.75:
        a = (1 - t) * 2 * math.pi
        return tail + run - run * math.cos(a), side * half * math.sin(a), z
    return lerp(tip - bow, tail + run, (t - 0.25) * 2), side * half, z


def along(x, z):
    """the t at which the straight of the side stands at x"""
    tip, bow, _, run, tail = shape(z)
    return clamp(0.25 + 0.5 * (tip - bow - x) / (tip - bow - tail - run), 0.25, 0.75)


def breadth(x, z):
    tip, bow, half, run, tail = shape(z)
    u = max((x - tip + bow) / bow, (tail + run - x) / run, 0)
    return half * math.sqrt(max(1 - u * u, 0))


def table(columns=150, rows=28, top=RIM):
    across = [STERN + (STEM - STERN) * c / (columns - 1) for c in range(columns)]
    return {
        "stern": STERN, "length": STEM - STERN, "bottom": -DRAUGHT, "top": top, "columns": columns, "rows": rows,
        "half": [round(breadth(x, -DRAUGHT + (top + DRAUGHT) * r / (rows - 1)), 3) for r in range(rows) for x in across],
        "sheer": [round(next((z / 10 for z in range(158, 0, -2) if breadth(x, z / 10) > 0.3), 0.3), 3) for x in across],
    }


if __name__ == "__main__":
    lines = json.dumps(table(), separators=(",", ":"))
    (Path(__file__).parent / "viewer" / "dreadnought" / "lines.js").write_text(f"export const LINES = {lines}\n")
