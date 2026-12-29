"""The dreadnought's lines, measured from the concept drawing: x forward from midships, y to port, z up from the waterline, in metres.
Run: uv run dreadnought_lines.py"""
import json
import math
from pathlib import Path

DRAUGHT, SKIRT, DECK, RIM, TAFFRAIL, AFTER_DECK = 6.4, 10.2, 14.3, 15.3, 10.9, 9.9
LEVELS = (0.0, 2.0, 3.6, 5.5, 7.6, 10.2, 12.0, RIM)
SHAPE = {
    "tip": (33.0, 32.6, 32.0, 30.9, 29.3, 27.2, 26.5, 26.4), "bow": (15.0, 14.6, 14.0, 13.0, 11.6, 9.4, 8.6, 8.4), "half": (13.5, 13.5, 13.3, 12.9, 12.1, 10.3, 9.6, 9.5),
    "run": (18.0, 17.0, 15.6, 13.4, 10.6, 7.0, 6.2, 6.0), "tail": (-33.4, -33.0, -32.2, -30.7, -28.5, -25.9, -25.4, -25.4), "square": (2.0, 2.0, 2.05, 2.1, 2.2, 2.35, 2.45, 2.5),
}
STEM, STERN = SHAPE["tip"][0], -33.9
PLATFORM = (-26.6, 7.4, 33.9 - 26.6)
clamp = lambda v, a=0.0, b=1.0: min(max(v, a), b)
lerp = lambda a, b, t: a + (b - a) * t


def eased(values, z):
    """a smooth curve through the values at LEVELS that never overshoots them"""
    if z <= LEVELS[0]:
        return values[0]
    if z >= LEVELS[-1]:
        return values[-1]
    k = next(i for i in range(len(LEVELS) - 1) if z <= LEVELS[i + 1])
    rate = lambda i: (values[i + 1] - values[i]) / (LEVELS[i + 1] - LEVELS[i])
    slope = lambda i: 0.0 if i in (0, len(LEVELS) - 1) or rate(i - 1) * rate(i) <= 0 else 2 / (1 / rate(i - 1) + 1 / rate(i))
    h = LEVELS[k + 1] - LEVELS[k]
    t = (z - LEVELS[k]) / h
    return (1 + 2 * t) * (1 - t) ** 2 * values[k] + t * (1 - t) ** 2 * h * slope(k) + t * t * (3 - 2 * t) * values[k + 1] + t * t * (t - 1) * h * slope(k + 1)


def shape(z):
    """the outline at a height: its bow tip, length of round bow, half beam, length of round stern, stern tip and squareness"""
    tip, bow, half, run, tail, square = (eased(SHAPE[name], z) for name in ("tip", "bow", "half", "run", "tail", "square"))
    deep = clamp(-z / DRAUGHT)
    tuck = 1 - (1 - deep ** 3.2) ** (1 / 3.2) if deep < 1 else 1.0
    return tip - 9.0 * tuck, bow, half - 4.6 * tuck, run, tail + 7.0 * tuck, square


def spot(t, z, side=1):
    """a point on the plating, t running from the stem at 0 along one side to the stern at 1"""
    tip, bow, half, run, tail, square = shape(z)
    if 0.25 <= t <= 0.75:
        return lerp(tip - bow, tail + run, (t - 0.25) * 2), side * half, z
    a = (t if t < 0.25 else 1 - t) * 2 * math.pi
    c, s = max(math.cos(a), 0.0) ** (2 / square), max(math.sin(a), 0.0) ** (2 / square)
    return (tip - bow + bow * c if t < 0.25 else tail + run - run * c), side * half * s, z


def along(x, z):
    """the t at which the side stands at x"""
    low, high = 0.0, 1.0
    for _ in range(40):
        middle = (low + high) / 2
        low, high = (middle, high) if spot(middle, z)[0] > x else (low, middle)
    return low


def breadth(x, z):
    tip, bow, half, run, tail, square = shape(z)
    u = max((x - tip + bow) / bow, (tail + run - x) / run, 0)
    return half * max(1 - u ** square, 0) ** (1 / square)


def platform(z, inset=0.0, n=30):
    """the outline of the after gun's own platform from its port shoulder round the stern to starboard"""
    centre, half, reach = PLATFORM
    fit = lerp(0.62, 1.0, clamp((z - 2.6) / 6.4) ** 0.6)
    half, reach = half * fit - inset, reach * fit - inset
    port = [(centre + reach * -max(math.sin(a), 0) ** 0.85, half * max(math.cos(a), 0) ** 0.85) for a in (math.pi / 2 * k / n for k in range(n + 1))]
    ring = [(-22.5, half), *port]
    return ring + [(x, -y) for x, y in ring[-2::-1]]


def platform_breadth(x, z):
    if not 2.6 <= z <= TAFFRAIL or x > -25:
        return 0.0
    port = platform(z)[:32]
    return next((lerp(a[1], b[1], (x - a[0]) / (b[0] - a[0])) for a, b in zip(port, port[1:]) if b[0] <= x <= a[0] and a[0] > b[0]), 0.0)


def table(columns=170, rows=32, top=RIM):
    across = [STERN + (STEM - STERN) * c / (columns - 1) for c in range(columns)]
    wide = lambda x, z: max(breadth(x, z), platform_breadth(x, z))
    return {
        "stern": STERN, "length": STEM - STERN, "bottom": -DRAUGHT, "top": top, "columns": columns, "rows": rows,
        "half": [round(wide(x, -DRAUGHT + (top + DRAUGHT) * r / (rows - 1)), 3) for r in range(rows) for x in across],
        "sheer": [round(next((z / 10 for z in range(int(top * 10), 0, -2) if wide(x, z / 10) > 0.3), 0.3), 3) for x in across],
    }


if __name__ == "__main__":
    lines = json.dumps(table(), separators=(",", ":"))
    (Path(__file__).parent / "viewer" / "dreadnought" / "lines.js").write_text(f"export const LINES = {lines}\n")
