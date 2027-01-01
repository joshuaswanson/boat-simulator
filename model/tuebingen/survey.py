"""Cuts the stretch of the Neckar round the island out of the state survey: ground, surface and buildings on one 1 m grid."""
import io
import sys
import zipfile
from pathlib import Path

import numpy as np
from PIL import Image

SOURCE = Path(__file__).resolve().parents[2] / "photos" / "tuebingen"
WEST, SOUTH, EAST, NORTH = 503000, 5373400, 505000, 5374400


def tiles(kind, ending):
    for archive in sorted((SOURCE / kind).glob("*.zip")):
        with zipfile.ZipFile(archive) as bundle:
            for name in bundle.namelist():
                if name.endswith(ending):
                    east, north = (int(part) * 1000 for part in Path(name).name.split("_")[2:4])
                    if east < EAST and east + 1000 > WEST and north < NORTH and north + 1000 > SOUTH:
                        yield east, north, bundle.read(name)


def empty():
    return np.full((NORTH - SOUTH, EAST - WEST), np.nan, np.float32)


def place(grid, east, north, values):
    """`values` has north at the top; the grid has south in row 0"""
    values = values[::-1]
    x0, x1 = max(east, WEST), min(east + 1000, EAST)
    y0, y1 = max(north, SOUTH), min(north + 1000, NORTH)
    grid[y0 - SOUTH:y1 - SOUTH, x0 - WEST:x1 - WEST] = values[y0 - north:y1 - north, x0 - east:x1 - east]


def ground():
    grid = empty()
    for east, north, raw in tiles("dgm1", ".xyz"):
        points = np.array(raw.split(), np.float64).reshape(-1, 3)
        column, row = np.floor(points[:, 0] - WEST).astype(int), np.floor(points[:, 1] - SOUTH).astype(int)
        inside = (column >= 0) & (column < grid.shape[1]) & (row >= 0) & (row < grid.shape[0])
        grid[row[inside], column[inside]] = points[inside, 2]
    return grid


def surface():
    grid = empty()
    for east, north, raw in tiles("dom1", ".tif"):
        place(grid, east, north, np.asarray(Image.open(io.BytesIO(raw)), np.float32))
    return grid


if __name__ == "__main__":
    out = Path(sys.argv[1])
    np.savez_compressed(out / "heights.npz", ground=ground(), surface=surface())
