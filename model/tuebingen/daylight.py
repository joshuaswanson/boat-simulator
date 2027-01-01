"""How much of the sky each spot sees, half a metre, five and twelve metres over the ground, past the houses, hills and crowns about it: red, green and blue of daylight.webp, two metres to the dot."""
import sys
from pathlib import Path

import numpy as np
from PIL import Image
from scipy import ndimage

from terrain import LEVEL

OUT = Path(__file__).resolve().parents[1] / "viewer" / "tuebingen"
APART, HEIGHTS, BEARINGS = 2, (0.5, 5.0, 12.0), 24
REACHES = (1, 2, 3, 4, 6, 8, 11, 15, 21, 30, 45)
LEAVES_LET_BY = 0.55


def shrunk(field, pick):
    return pick(field.reshape(field.shape[0] // APART, APART, field.shape[1] // APART, APART), axis=(1, 3))


if __name__ == "__main__":
    here = Path(sys.argv[1])
    heights, land = np.load(here / "heights.npz"), np.load(here / "land.npz")
    ground, built = heights["ground"][::-1] - LEVEL, land["built"][::-1]
    surface = np.nan_to_num(heights["surface"][::-1] - LEVEL, nan=0.0)
    solid, leafy = np.where(built, surface, ground), np.where(built, ground, surface)
    ground, solid, leafy = shrunk(ground, np.mean), shrunk(solid, np.mean), shrunk(leafy, np.mean)
    rows, columns = np.mgrid[0:ground.shape[0], 0:ground.shape[1]].astype(np.float32)
    layers = []
    for high in HEIGHTS:
        eye, seen = ground + high, np.zeros_like(ground)
        for k in range(BEARINGS):
            bearing = 2 * np.pi * (k + 0.5) / BEARINGS
            stone, leaf = np.zeros_like(ground), np.zeros_like(ground)
            for reach in REACHES:
                at = [rows + reach * np.sin(bearing), columns + reach * np.cos(bearing)]
                for field, top in ((solid, stone), (leafy, leaf)):
                    over = ndimage.map_coordinates(field, at, order=1, mode="nearest") - eye
                    np.maximum(top, over / (reach * APART), out=top)
            clear = [1 / (1 + top ** 2) for top in (stone, np.maximum(stone, leaf))]
            seen += (LEAVES_LET_BY * clear[0] + (1 - LEAVES_LET_BY) * clear[1]) / BEARINGS
        seen = np.where(leafy > eye + 1, 0.6 * seen, seen)
        inside = solid > eye + 0.5
        near = ndimage.distance_transform_edt(inside, return_distances=False, return_indices=True)
        layers.append(ndimage.gaussian_filter(seen[tuple(near)], 0.6))
    Image.fromarray((np.stack(layers, -1) * 255).round().clip(0, 255).astype(np.uint8)).save(OUT / "daylight.webp", quality=88, method=6)
    print([round(float(layer.mean()), 2) for layer in layers], (OUT / "daylight.webp").stat().st_size)
