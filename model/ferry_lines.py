"""The double-ended car ferry's lines and deck plan: x forward from midships, y to port, z up from the waterline, in metres.
Run: uv run ferry_lines.py"""
import json
import math
from pathlib import Path

END, HALF, DRAUGHT = 70.15, 13.7, 5.6
RUB, CAR_DECK, UPPER_DECK, CABIN_DECK, SUN_DECK = 1.75, 2.30, 5.30, 8.50, 11.90
HOUSE_DECK, HOUSE_TOP, FUNNEL_TOP = 14.90, 17.75, 23.2
PLATFORM, CABIN_END = 61.6, 50.5
CASING, CASING_END = (6.15, 7.75), 46.0
WING_END = 43.0
WING_TIP = 68.2
RAMP = {"foot": 30.0, "head": 6.0, "y": (7.85, 10.65)}
clamp = lambda v, a=0.0, b=1.0: min(max(v, a), b)
lerp = lambda a, b, t: a + (b - a) * t


def ease(v, a, b):
    t = clamp((v - a) / (b - a))
    return t * t * (3 - 2 * t)


def deck_edge(x):
    """half the breadth of the car deck, whose ends are blunt and round"""
    return HALF * math.sqrt(max(1 - clamp((abs(x) - 30.0) / (END - 29.2)) ** 2.6, 0))


def breadth(x, z):
    """half the beam at a station and height"""
    away = abs(x)
    if away > END:
        return 0.0
    if z >= RUB:
        return deck_edge(x)
    deep = clamp(-z / DRAUGHT)
    reach = lerp(66.5, 55.0, deep ** 0.9) + 2.6 * clamp(z / RUB) ** 2
    if away >= reach:
        wet = 0.0
    else:
        fine = clamp(away / reach)
        full = 1 - fine ** lerp(1.7, 1.15, deep)
        n = lerp(1.15, 2.0, clamp(full) ** 1.5)
        wet = 11.2 * full * max(1 - deep ** n, 0) ** (1 / n)
    if z <= 0.35:
        return wet
    return lerp(wet, deck_edge(x), ease(z, 0.35, RUB) ** 0.9)


def side_top(x):
    """the top of the plating: up to the cabin deck amidships, sweeping down to a low bulwark at each end"""
    away = abs(x)
    if away <= PLATFORM:
        return CABIN_DECK
    return lerp(CABIN_DECK, CAR_DECK + 0.12, 1 - (1 - clamp((away - PLATFORM) / (WING_TIP - PLATFORM))) ** 2.3)


def table(columns=200, rows=28, top=CABIN_DECK):
    along = [-END + 2 * END * c / (columns - 1) for c in range(columns)]
    return {
        "stern": -END, "length": 2 * END, "bottom": -DRAUGHT, "top": top, "columns": columns, "rows": rows,
        "half": [round(breadth(x, -DRAUGHT + (top + DRAUGHT) * r / (rows - 1)), 3) for r in range(rows) for x in along],
        "sheer": [round(CAR_DECK + 0.02 if abs(x) > 66 else side_top(x), 3) for x in along],
    }


def parking():
    """where the cars stand: four lanes between the casings, two either side of them and two on each upper deck"""
    spots = []
    lanes = [(y, CAR_DECK, 57.0) for y in (-4.45, -1.5, 1.5, 4.45)] + [(side * y, CAR_DECK, reach) for side in (1, -1) for y, reach in ((9.25, 50.0), (11.95, 36.5))] + [(side * y, UPPER_DECK, 41.5) for side in (1, -1) for y in (9.25, 11.95)]
    for y, level, reach in lanes:
        side = 1 if y > 0 else -1
        from_, to = -reach, reach
        gaps = []
        if abs(abs(y) - 9.25) < 0.01:
            a, b = side * RAMP["foot"], side * RAMP["head"]
            gaps.append((min(a, b) - 0.8, max(a, b) + 0.8))
        spots.append({"y": y, "level": level, "from": from_, "to": to, "gaps": gaps})
    return spots


if __name__ == "__main__":
    out = Path(__file__).parent / "viewer" / "ferry"
    out.mkdir(exist_ok=True)
    dump = lambda v: json.dumps(v, separators=(",", ":"))
    (out / "lines.js").write_text(f"export const LINES = {dump(table())}\nexport const LANES = {dump(parking())}\n")
    sunk = sum(2 * breadth(-END + 0.5 + i, -DRAUGHT + 0.1 + 0.2 * j) * 0.2 for i in range(140) for j in range(28))
    print(f"displaces {sunk * 1.025:.0f} t, wanted 6283")
