"""The landing craft's lines: x forward from midships, y to port, z up from the waterline, in metres.
Run: uv run landingcraft_lines.py"""
import json
from pathlib import Path

STERN, HEADLOG, RAKE = -5.50, 4.95, 0.26
HINGE, RAMP_TOP, TOP, BOTTOM = 0.36, 2.02, 1.50, -0.62
FLOOR, SOLE, STAND, BOX, AFTERDECK = -0.10, 0.30, 0.42, 1.10, 1.12
BULKHEAD, BOX_AFT, COCKPIT_AFT, WELL_FORE = -0.45, -2.35, -3.55, 4.86
BOX_WIDE, TUB, COAMING = 0.70, (-4.32, 0.70, 0.40), 0.24
clamp = lambda v, a=0.0, b=1.0: min(max(v, a), b)
lerp = lambda a, b, t: a + (b - a) * t


def ease(a, b, x):
    t = clamp((x - a) / (b - a))
    return t * t * (3 - 2 * t)


bow = lambda z: HEADLOG + RAKE * z
share = lambda x, z: clamp((x - STERN) / (bow(z) - STERN))


def keel(s):
    return -0.44 - 0.13 * ease(0.0, 0.55, s) + 0.60 * clamp((s - 0.52) / 0.48) ** 2.3


def chine(s):
    return 1.36 + 0.07 * ease(0, 0.35, s) - 0.11 * ease(0.6, 1, s), -0.20 + 0.03 * ease(0, 0.5, s) + 0.31 * clamp((s - 0.5) / 0.5) ** 2.0


def edge(s):
    return 1.50 + 0.15 * ease(0, 0.42, s) - 0.17 * ease(0.62, 1, s)


def sheer(s):
    return 1.10 + 0.34 * clamp((s - 0.30) / 0.70) ** 1.7


def side(s, z):
    wide, low = chine(s)
    t = clamp((z - low) / (sheer(s) - low))
    return lerp(wide, edge(s), t) + 0.035 * 4 * t * (1 - t)


def inner(x):
    return 1.195 - 0.05 * ease(3.6, WELL_FORE, x)


def floor_at(x):
    return FLOOR + 0.27 * ease(2.0, 4.9, x)


def breadth(x, z):
    if x < STERN or x > bow(z):
        return 0.0
    s = share(x, z)
    wide, low = chine(s)
    if z < keel(s):
        return 0.0
    return wide * clamp((z - keel(s)) / (low - keel(s))) ** 0.9 if z < low else side(s, z)


def table(columns=120, rows=36):
    length = bow(TOP) - STERN
    xs = [STERN + length * c / (columns - 1) for c in range(columns)]
    return {
        "stern": STERN, "length": round(length, 4), "bottom": BOTTOM, "top": TOP, "columns": columns, "rows": rows,
        "half": [round(breadth(x, lerp(BOTTOM, TOP, r / (rows - 1))), 4) for r in range(rows) for x in xs], "sheer": [round(sheer(share(x, 1.3)), 4) for x in xs],
    }


if __name__ == "__main__":
    out = Path(__file__).parent / "viewer" / "landingcraft"
    out.mkdir(exist_ok=True)
    (out / "lines.js").write_text(f"export const LINES = {json.dumps(table(), separators=(',', ':'))}\n")
    sunk = sum(2 * breadth(STERN + 0.05 * i, BOTTOM + 0.02 * j) * 0.05 * 0.02 for i in range(220) for j in range(31))
    area = sum(2 * breadth(STERN + 0.05 * i, 0) * 0.05 for i in range(220))
    print(f"displaces {sunk * 1.025:.2f} t, waterplane {area:.1f} m2, beam {2 * max(edge(k / 50) for k in range(51)):.2f} m, length {bow(RAMP_TOP) - STERN:.2f} m")
