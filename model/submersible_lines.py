"""The research submersible's lines: x forward from midships, y to port, z up from the surfaced waterline, in metres.
Run: uv run submersible_lines.py"""
import json
import math
from pathlib import Path

STERN, STEM = -3.45, 2.86
CREW, SHELL, CABIN = (1.75, 0.0, -0.76), 1.06, 0.985
SKIDS = -2.12
VIEWPORTS = [(0, -10), (47, -14), (-47, -14), (82, -12), (-82, -12)]
LAMPS = [(2.90, y, 0.47) for y in (-0.92, -0.62, -0.32, 0.32, 0.62, 0.92)] + [(2.36, s * 1.30, -1.02) for s in (-1, 1)]
clamp = lambda v, a=0.0, b=1.0: min(max(v, a), b)
lerp = lambda a, b, t: a + (b - a) * t
signed = lambda v, p: math.copysign(abs(v) ** p, v)


def ease(a, b, x):
    t = clamp((x - a) / (b - a))
    return t * t * (3 - 2 * t)


def flow(knots):
    """a smooth curve through the knots which never overshoots them"""
    xs, ys = zip(*knots)
    rise = [(b - a) / (d - c) for a, b, c, d in zip(ys, ys[1:], xs, xs[1:])]
    slope = [rise[0]] + [0 if a * b <= 0 else 2 * a * b / (a + b) for a, b in zip(rise, rise[1:])] + [rise[-1]]

    def at(x):
        x = clamp(x, xs[0], xs[-1])
        i = max(0, min(len(xs) - 2, sum(x >= v for v in xs) - 1))
        h = xs[i + 1] - xs[i]
        t = (x - xs[i]) / h
        return (1 + 2 * t) * (1 - t) ** 2 * ys[i] + t * (1 - t) ** 2 * h * slope[i] + t * t * (3 - 2 * t) * ys[i + 1] + t * t * (t - 1) * h * slope[i + 1]
    return at


wide = flow([(-3.45, 0.34), (-3.0, 0.62), (-2.2, 1.00), (-1.1, 1.25), (0.4, 1.30), (1.6, 1.25), (2.3, 1.13), (2.86, 0.95)])
top = flow([(-3.45, -0.16), (-3.0, 0.05), (-2.0, 0.31), (-0.6, 0.42), (1.2, 0.43), (2.1, 0.39), (2.86, 0.24)])
foot = flow([(-3.45, -0.72), (-3.0, -0.98), (-2.0, -1.50), (-0.9, -1.84), (1.5, -1.88), (2.86, -1.88)])
POWER = 2 / 2.9


def section(x, angle):
    """a point round the hull at x, the angle running from the port side up over the deck"""
    c, s, high = math.cos(angle), math.sin(angle), (top(x) - foot(x)) / 2
    return wide(x) * signed(c, POWER), foot(x) + high * (1 + signed(s, POWER))


def front(angle):
    """where the fairing stops: a brow overhead, cut back at the sides to bare the crew sphere"""
    s = math.sin(angle)
    return 1.58 + 1.20 * ease(0.30, 0.93, s) - 0.14 * ease(0, 1, -s)


def breadth(x, z):
    ball = SHELL ** 2 - (x - CREW[0]) ** 2 - (z - CREW[2]) ** 2
    half = math.sqrt(ball) if ball > 0 else 0.0
    if STERN <= x <= STEM and foot(x) < z < top(x):
        s = 2 * (z - foot(x)) / (top(x) - foot(x)) - 1
        angle = math.asin(signed(s, 1 / POWER))
        if x <= front(angle):
            half = max(half, wide(x) * math.cos(angle) ** POWER)
    return half


def table(columns=100, rows=44, low=-1.9, high=0.5):
    xs = [lerp(STERN, STEM, c / (columns - 1)) for c in range(columns)]
    return {
        "stern": STERN, "length": STEM - STERN, "bottom": low, "top": high, "columns": columns, "rows": rows,
        "half": [round(breadth(x, lerp(low, high, r / (rows - 1))), 3) for r in range(rows) for x in xs], "sheer": [round(top(x), 3) for x in xs],
        "crew": [CREW[0], CREW[2]], "cabin": CABIN, "viewports": VIEWPORTS, "lamps": [[x, z, -y] for x, y, z in LAMPS], "skids": SKIDS,
    }


if __name__ == "__main__":
    out = Path(__file__).parent / "viewer" / "submersible"
    out.mkdir(exist_ok=True)
    (out / "lines.js").write_text(f"export const LINES = {json.dumps(table(), separators=(',', ':'))}\n")
