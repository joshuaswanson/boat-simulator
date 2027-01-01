"""The river wall under the old town, and the bridges, as lines the game builds them along. East is x, south is z, heights are above the river."""
import json
import sys
from pathlib import Path

import numpy as np
from scipy import ndimage

from terrain import LEVEL

WALLS = [(1124, 1436)]
UNDER_THE_BRIDGE = (1244, 1304)
LOOKS, BEHIND = 9, 0.9
MAIN_BRIDGE = (1287.5, 413.5)


def walls(ground, wet):
    """where the bank climbs most steeply, x by x, as [x, z, foot, top]"""
    made = []
    for west, east in WALLS:
        line = []
        for x in range(west, east, 2):
            edge = np.nonzero(wet[:, x])[0][0]
            rise = [ground[edge - k - 1, x] - ground[edge - k + 1, x] for k in range(1, LOOKS)]
            k = int(np.argmax(rise)) + 1
            line.append([x, edge - k + 0.5, ground[edge - k + 1, x], ground[max(edge - k - 2, 0), x]])
        line = np.array(line, float)
        under = (line[:, 0] > UNDER_THE_BRIDGE[0]) & (line[:, 0] < UNDER_THE_BRIDGE[1])
        for k in (1, 2, 3):
            line[under, k] = np.interp(line[under, 0], line[~under, 0], line[~under, k])
        line[:, 1] = ndimage.gaussian_filter1d(ndimage.median_filter(line[:, 1], 7), 1.5)
        line[:, 2] = ndimage.gaussian_filter1d(ndimage.minimum_filter1d(line[:, 2], 5), 2)
        line[:, 3] = ndimage.gaussian_filter1d(ndimage.median_filter(line[:, 3], 7), 2.5)
        made.append(line)
    return made


def level_to(ground, lines):
    """squares the bank off against each wall, so that the ground neither leans out before it nor falls away behind"""
    ground = ground.copy()
    for line in lines:
        for x in range(int(line[0, 0]), int(line[-1, 0]) + 1):
            z, foot, top = (np.interp(x, line[:, 0], line[:, k]) for k in (1, 2, 3))
            for row in range(int(z) - 5, int(z) + LOOKS):
                middle = row + 0.5
                if middle < z - BEHIND:
                    ground[row, x] = max(ground[row, x], top)
                else:
                    ground[row, x] = min(ground[row, x], foot)
    return ground


def bridges(buildings, wet, rows):
    made = []
    for building in buildings:
        if not (building["use"] or "").startswith("53001"):
            continue
        points = np.array([p for face in building["faces"] if face["kind"] == "roof" for p in face["ring"]])
        points[:, 1], points[:, 2] = rows - points[:, 1], points[:, 2] - LEVEL
        middle = points[:, :2].mean(0)
        way = np.linalg.svd(points[:, :2] - middle, full_matrices=False)[2][0]
        along, across = (points[:, :2] - middle) @ way, (points[:, :2] - middle) @ np.array([-way[1], way[0]])
        at = np.linspace(along.min(), along.max(), 25)
        places = middle + at[:, None] * way
        inside = (places >= 0).all(1) & (places[:, 0] < wet.shape[1]) & (places[:, 1] < rows)
        if not inside.any() or wet[places[inside, 1].astype(int), places[inside, 0].astype(int)].sum() < 3:
            continue
        slope = np.polyfit(along, points[:, 2], 2)
        side = [float(np.polyval(np.polyfit(along[on], across[on], 1), 0)) for on in (across > np.median(across), across <= np.median(across))]
        on_water = [bool(ok and wet[int(p[1]), int(p[0])]) for p, ok in zip(places, inside)]
        main = np.hypot(*(middle - MAIN_BRIDGE)) < 12
        changes = [(k - 0.5) / 24 for k in range(1, 25) if on_water[k] != on_water[k - 1]]
        made.append({
            "main": bool(main), "piers": [0.015, 0.47 if places[0, 1] < places[-1, 1] else 0.53, 0.985] if main else [0, *[round(t, 3) for t in changes if 0.06 < t < 0.94], 1],
            "name": next((name for name in building["name"] if not name.startswith("DEB")), ""), "wide": round(abs(side[0] - side[1]), 1),
            "line": [[round(float(v), 2) for v in (*p, np.polyval(slope, a))] for p, a in zip(places, at)],
        })
    return made


if __name__ == "__main__":
    here, out = Path(sys.argv[1]), Path(sys.argv[2])
    ground, wet = np.load(here / "heights.npz")["ground"][::-1] - LEVEL, np.load(here / "land.npz")["wet"][::-1]
    lines, crossings = walls(ground, wet), bridges(json.loads((here / "buildings.json").read_text()), wet, ground.shape[0])
    out.write_text(json.dumps({"walls": [[[round(float(v), 2) for v in p] for p in line] for line in lines], "bridges": crossings}, separators=(",", ":")))
    for bridge in crossings:
        line = bridge["line"]
        print(bridge["name"] or "-", "wide", bridge["wide"], "from", line[0], "to", line[-1], "piers", bridge["piers"])
    for line in lines:
        print("wall", line[::12].round(1).tolist())
