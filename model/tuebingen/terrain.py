"""Bakes the river, its bed, the banks and every tree from the survey's height grids."""
import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage

from survey import SOUTH, WEST

LEVEL = 317.42
BED = 1.7
# the survey filled the river in beneath its bridges: what joins it up again, bank to bank, in metres from the grid's corner
GAPS = [
    [(1248, 639), (1258, 638), (1300, 626), (1274, 591), (1262, 602), (1248, 606)],
    [(1248, 574), (1262, 578), (1274, 591), (1300, 549), (1258, 545), (1248, 547)],
    [(1410, 588), (1532, 532), (1512, 492), (1408, 530)],
    [(600, 434), (652, 460), (654, 428), (602, 404)],
]
TREE_LEAST, CROWN_LEAST = 4.0, 1.4


def outlines(buildings, shape):
    picture = Image.new("L", shape[::-1])
    pen = ImageDraw.Draw(picture)
    for building in buildings:
        for face in building["faces"]:
            if face["kind"] == "ground" and len(face["ring"]) > 2:
                pen.polygon([(x, y) for x, y, _ in face["ring"]], fill=255)
    return np.asarray(picture) > 0


def river(ground):
    joined = Image.fromarray(((ground < LEVEL + 0.75) * 255).astype(np.uint8))
    for gap in GAPS:
        ImageDraw.Draw(joined).polygon(gap, fill=255)
    low = ndimage.binary_opening(np.asarray(joined) > 0, iterations=3)
    labels, _ = ndimage.label(low)
    wet = ndimage.binary_closing(np.pad(labels == labels[440, 1750], 20, mode="edge"), iterations=8)[20:-20, 20:-20]
    return ndimage.gaussian_filter(wet.astype(float), 1.5) > 0.5


def trees(ground, surface, built):
    above = np.where(ndimage.binary_dilation(built, iterations=1), 0, surface - ground)
    smooth = ndimage.gaussian_filter(above, 1.1)
    peaks = (smooth == ndimage.maximum_filter(smooth, size=7)) & (smooth > TREE_LEAST)
    rows, columns = np.nonzero(peaks)
    marks = np.zeros(above.shape, int)
    marks[rows, columns] = np.arange(1, len(rows) + 1)
    far, (near_row, near_column) = ndimage.distance_transform_edt(marks == 0, return_indices=True)
    whose = np.where((above > 2) & (far < 9), marks[near_row, near_column], 0)
    area = np.bincount(whose.ravel(), minlength=len(rows) + 1)[1:]
    return [
        (round(float(x), 1), round(float(y), 1), round(float(above[max(y - 1, 0):y + 2, max(x - 1, 0):x + 2].max()), 1), round(float(np.sqrt(a / np.pi)), 1))
        for x, y, a in zip(columns, rows, area)
        if np.sqrt(a / np.pi) > CROWN_LEAST
    ]


if __name__ == "__main__":
    here = Path(sys.argv[1])
    heights = np.load(here / "heights.npz")
    ground, surface = heights["ground"], heights["surface"]
    built = outlines(json.loads((here / "buildings.json").read_text()), ground.shape)
    wet = river(ground)
    shore = ndimage.distance_transform_edt(wet) - ndimage.distance_transform_edt(~wet)
    found = [tree for tree in trees(ground, surface, built) if not wet[int(tree[1]), int(tree[0])]]
    np.savez_compressed(here / "land.npz", wet=wet, shore=shore.astype(np.float32), built=built)
    (here / "trees.json").write_text(json.dumps(found))
    print("river", int(wet.sum()), "m2,", len(found), "trees, tallest", max(t[2] for t in found), "m; widest", max(t[3] for t in found))
    picture = np.stack([np.where(built, 190, 40), np.where(wet, 120, 60), np.where(wet, 230, 40)], -1).astype(np.uint8)
    picture = Image.fromarray(picture)
    pen = ImageDraw.Draw(picture)
    for x, y, high, wide in found:
        pen.ellipse((x - wide, y - wide, x + wide, y + wide), outline=(90, 200 if high < 20 else 255, 60))
    picture.transpose(Image.FLIP_TOP_BOTTOM).crop((250, 100, 2000, 750)).save(here / "plan.png")
