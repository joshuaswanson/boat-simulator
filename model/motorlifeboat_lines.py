"""The 47-foot motor lifeboat's lines: x forward from midships, y to port, z up from the waterline, in metres.
Measured from the outboard profile in the operator's handbook, COMDTINST M16114.25A.
Run: uv run --no-project --with numpy motorlifeboat_lines.py"""
import json
import math
from pathlib import Path

STERN, STEM, KEEL, TOP, BOTTOM = -7.25, 7.35, -0.71, 2.20, -0.75
CHAMBER, CHAMBER_TOP, QUARTER = -6.10, 2.10, 0.42
HOUSE_AFT, HOUSE_FORE, HOUSE_TOP, SOLE = -4.17, 2.38, 2.68, 2.66
BRIDGE_AFT, EAVE, CREST = -1.87, 3.36, (-1.07, 3.83)
RECESS = {"floor": 0.66, "inner": 1.42, "aft": (-2.85, -3.47), "fore": (-1.29, -0.89)}
PLATFORM = {"aft": -4.30, "fore": -2.80, "low": 4.61, "high": 4.95, "wide": 1.10}
clamp = lambda v, a=0.0, b=1.0: min(max(v, a), b)
lerp = lambda a, b, t: a + (b - a) * t


def ease(a, b, x):
    t = clamp((x - a) / (b - a))
    return t * t * (3 - 2 * t)


def stem_at(z):
    return 6.64 + 0.48 * (z - 0.55) if z > 0.55 else 2.3 + 4.34 * clamp((z - KEEL) / 1.26) ** (1 / 4.0)


def keel(x):
    return KEEL if x <= 2.3 else KEEL + 1.26 * ((x - 2.3) / 4.34) ** 4.0 if x < 6.64 else 0.55 + (x - 6.64) / 0.48


def sheer(x):
    soft = lambda a, w: max(x - a, 0) + w * math.log1p(math.exp(-abs(x - a) / w))
    return 1.34 + 0.235 * soft(0.25, 0.07) - 0.195 * soft(2.40, 0.07)


def quarter(x):
    """how far the rounded corners of the stern come in"""
    return QUARTER * (1 - math.sqrt(1 - clamp((STERN + QUARTER - x) / QUARTER) ** 2))


def chine(x):
    along = clamp((x - 0.6) / 6.04)
    return (1.86 + 0.07 * ease(STERN, -2, x)) * max(1 - along ** 2.5, 0) ** 0.72 - quarter(x), -0.12 + 0.0865 * max(x + 1.10, 0)


def edge(x):
    along = clamp(x / STEM)
    return (2.13 - 0.10 * ease(-3.5, STERN, x)) * max(1 - along ** 2.5, 0) ** 0.62 - quarter(x)


def knuckle(x):
    return sheer(x) * (1 - 0.19 * ease(0.2, 3.0, x))


def in_recess(x, z):
    if z <= RECESS["floor"]:
        return False
    t = clamp((z - RECESS["floor"]) / (1.34 - RECESS["floor"]))
    return lerp(*RECESS["aft"], t) < x < lerp(*RECESS["fore"], t)


def shell(x, z):
    """half the hull's breadth, as though the recesses were plated over"""
    if x < STERN or x > stem_at(z) or z < keel(x):
        return 0.0
    wide, low = chine(x)
    if x >= 6.6:
        return edge(x) * clamp((z - keel(x)) / max(knuckle(x) - keel(x), 1e-3)) ** 0.8
    if z < low:
        return wide * clamp((z - keel(x)) / max(low - keel(x), 1e-3))
    return lerp(wide, edge(x), clamp((z - low) / (knuckle(x) - low)))


def breadth(x, z):
    return min(shell(x, z), RECESS["inner"]) if in_recess(x, z) else shell(x, z)


def above(x, z):
    """half the breadth of everything sealed that stands on the deck"""
    if x < CHAMBER and z < CHAMBER_TOP:
        return edge(x)
    if HOUSE_AFT < x < HOUSE_FORE - 0.35 * (z - 1.86) and z < HOUSE_TOP:
        return min(1.42 - 0.07 * (z - 1.34), 1.42 - 0.62 * clamp((x - 1.6) / 0.75))
    if BRIDGE_AFT < x < 1.15 + 0.2 * (z - 2.7) and HOUSE_TOP <= z < EAVE:
        return 1.28 - 0.48 * clamp((x - 0.55) / 0.6)
    if BRIDGE_AFT < x and EAVE <= z < CREST[1] - 0.20 * max(x - CREST[0], 0):
        return lerp(1.30, 0.95, (z - EAVE) / 0.47)
    if PLATFORM["aft"] < x < PLATFORM["fore"] and PLATFORM["low"] < z < PLATFORM["high"]:
        return PLATFORM["wide"]
    return 0.0


def sealed(x, z):
    return breadth(x, z) if z <= sheer(x) else above(x, z)


def table(columns=140, rows=42):
    xs = [STERN + (STEM - STERN) * c / (columns - 1) for c in range(columns)]
    return {
        "stern": STERN, "length": round(STEM - STERN, 4), "bottom": BOTTOM, "top": TOP, "columns": columns, "rows": rows,
        "half": [round(breadth(x, lerp(BOTTOM, TOP, r / (rows - 1))), 4) for r in range(rows) for x in xs], "sheer": [round(sheer(x), 4) for x in xs],
    }


def chambers(long=0.73, tall=0.19, fine=4):
    """the sealed volume as blocks: x, z, half breadth, share of the block that is hull"""
    blocks = []
    for i in range(round((STEM - STERN) / long)):
        for j in range(round((PLATFORM["high"] - BOTTOM) / tall)):
            x, z = STERN + long * (i + 0.5), BOTTOM + tall * (j + 0.5)
            halves = [sealed(x + long * ((a + 0.5) / fine - 0.5), z + tall * ((b + 0.5) / fine - 0.5)) for a in range(fine) for b in range(fine)]
            half, share = max(halves), sum(halves) / len(halves)
            if share > 0.04:
                blocks.append([round(x, 3), round(z, 3), round(half, 3), round(share / half, 3)])
    return {"long": long, "tall": tall, "blocks": blocks}


def righting(room, mass, heart):
    """the lever, in metres, that turns her upright again from each angle of heel in still water"""
    import numpy as np
    strips = 9
    points = np.array([(half * ((k + 0.5) / strips * 2 - 1), z, room["long"] * room["tall"] * 2 * half * share / strips) for _, z, half, share in room["blocks"] for k in range(strips)])
    levers = {}
    for angle in range(0, 181, 15):
        c, s = math.cos(math.radians(angle)), math.sin(math.radians(angle))
        across, high = points[:, 0] * c - (points[:, 1] - heart) * s, points[:, 0] * s + (points[:, 1] - heart) * c
        low, top = -6.0, 6.0
        for _ in range(40):
            level = (low + top) / 2
            sunk = points[:, 2] * np.clip((level - high) / room["tall"] + 0.5, 0, 1)
            low, top = (level, top) if sunk.sum() * 1025 < mass else (low, level)
        levers[angle] = -float((sunk * across).sum() / sunk.sum())
    return levers


if __name__ == "__main__":
    out = Path(__file__).parent / "viewer" / "motorlifeboat"
    out.mkdir(exist_ok=True)
    room = chambers()
    (out / "lines.js").write_text(f"export const LINES = {json.dumps(table(), separators=(',', ':'))}\nexport const CHAMBERS = {json.dumps(room, separators=(',', ':'))}\n")
    size = lambda blocks: sum(room["long"] * room["tall"] * 2 * half * share for _, _, half, share in blocks)
    afloat = [b for b in room["blocks"] if b[1] < 0]
    print(f"{len(room['blocks'])} blocks, {size(room['blocks']):.1f} m3 sealed, displaces {size(afloat) * 1.025:.2f} t, balanced at x {sum(b[0] * b[2] * b[3] for b in afloat) / sum(b[2] * b[3] for b in afloat):.2f}")
    for heart in (0.3, 0.5, 0.7, 0.9):
        print(heart, {a: round(v, 2) for a, v in righting(room, 18400, heart).items()})
