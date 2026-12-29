"""Charts how far every spot of the dreadnought's after deck lies from whatever stands on it, for the mines that roll about there.
Run: blender -b --factory-startup --python dreadnought_deck.py"""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from dreadnought import *
from mathutils.bvhtree import BVHTree

X0, X1, HALF, CELL = -28.0, -6.0, 11.0, 0.25
LEVELS = (0.35, 0.65, 0.95, 1.25, 1.55)

whole = assemble("dreadnought", PARTS, COLOURS, {})
tree = BVHTree.FromPolygons([v.co for v in whole.data.vertices], [tuple(p.vertices) for p in whole.data.polygons])
columns, rows = round((X1 - X0) / CELL) + 1, round(2 * HALF / CELL) + 1
field = []
for r in range(rows):
    for c in range(columns):
        x, z = X0 + CELL * c, -HALF + CELL * r
        nearest = 4.0
        for h in LEVELS:
            at = V((x, -z, DECK + h))
            for k in range(24):
                a = math.tau * k / 24
                hit = tree.ray_cast(at, V((math.cos(a), math.sin(a), 0)), 4.0)
                if hit[0] is not None:
                    nearest = min(nearest, hit[3])
        on_deck = breadth(x, DECK) > abs(z) and tree.ray_cast(V((x, -z, DECK + 0.3)), V((0, 0, -1)), 0.5)[0] is not None
        field.append(round(nearest, 2) if on_deck else -1)
out = {"x": X0, "z": -HALF, "cell": CELL, "columns": columns, "rows": rows, "clear": field}
(Path(__file__).parent / "viewer" / "dreadnought" / "afterdeck.js").write_text(f"export const AFTERDECK = {json.dumps(out, separators=(',', ':'))}\n")
for r in range(0, rows, 3):
    print("".join(" " if (v := field[r * columns + c]) < 0 else "#" if v < 0.3 else "+" if v < 0.95 else "." for c in range(0, columns, 1)))
