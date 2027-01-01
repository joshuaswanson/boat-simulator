"""Packs what the game loads: the ground with its river bed, the buildings, and the trees. East is x, south is z, in metres from the north-west corner; heights are above the river."""
import json
import struct
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage

from stonework import level_to, walls
from terrain import BED, LEVEL

OUT = Path(__file__).resolve().parents[1] / "viewer" / "tuebingen"
LOWEST, STEP = -4.0, 0.002
BRIDGE_USES = ("53001",)


def packed(values):
    """heights as two bytes, for a picture that keeps every one exactly"""
    whole = np.clip(np.round((values - LOWEST) / STEP), 0, 65535).astype(np.uint16)
    return whole >> 8, whole & 255


def bed(ground, shore):
    """shelves off from the banks to an even bottom; the survey saw only the water's face"""
    deep = BED * np.clip(shore / 4.5, 0, 1) ** 0.7
    return np.where(shore > 0, -deep, np.maximum(ground - LEVEL, 0.05))


def inside(building, rows, columns):
    return all(0 <= x < columns and 0 < y <= rows for face in building["faces"] for x, y, _ in face["ring"])


def roof_colour(building, rows, aerial, dots):
    """the middling colour its roofs have from the air"""
    rings = [[(x * dots, (rows - y) * dots) for x, y, _ in face["ring"]] for face in building["faces"] if face["kind"] == "roof"]
    across, down = [[p[k] for ring in rings for p in ring] for k in (0, 1)]
    left, top = int(min(across)), int(min(down))
    mask = Image.new("1", (int(max(across)) - left + 2, int(max(down)) - top + 2))
    for ring in rings:
        ImageDraw.Draw(mask).polygon([(x - left, y - top) for x, y in ring], fill=1)
    on = aerial[top:top + mask.height, left:left + mask.width]
    seen = on[np.asarray(mask)[:on.shape[0], :on.shape[1]]]
    return [int(v) for v in np.percentile(seen, 55, axis=0)] if len(seen) else [140, 110, 95]


def without_shadows(aerial, built, dots):
    """the ground alone: whatever lies in shade or under a roof takes the colour of the open ground around it"""
    seen = aerial.astype(np.float32)
    red, green, blue = (ndimage.gaussian_filter(seen[..., k], 1.5) for k in range(3))
    open_ground = (red + green + blue > 300) & (blue < 1.02 * np.maximum(red, green)) & ~ndimage.binary_dilation(np.kron(built, np.ones((dots, dots), bool)), iterations=3)
    kept = ndimage.gaussian_filter(ndimage.binary_erosion(open_ground, iterations=2).astype(np.float32), 1.2)
    filled = np.zeros_like(seen)
    for k in range(3):
        for far, trust in ((40, 1e-3), (14, 0.05), (5, 0.15)):
            share = ndimage.gaussian_filter(kept, far)
            near = ndimage.gaussian_filter(seen[..., k] * kept, far) / np.maximum(share, 1e-5)
            sure = np.clip(share / trust, 0, 1)
            filled[..., k] = filled[..., k] * (1 - sure) + near * sure
    clean = seen * kept[..., None] + filled * (1 - kept[..., None])
    green = np.clip((clean[..., 1] - np.maximum(clean[..., 0], clean[..., 2])) / 14, 0, 1)[..., None]
    return np.clip(clean * (1 - green * np.array([0.06, 0.0, 0.24])), 0, 255).astype(np.uint8)


def write_buildings(buildings, rows, aerial, dots):
    body = bytearray(struct.pack("<I", len(buildings)))
    for building in buildings:
        faces = [face for face in building["faces"] if face["kind"] != "ground" and len(face["ring"]) > 2]
        foot = min(p[2] for face in building["faces"] for p in face["ring"]) - LEVEL
        body += struct.pack("<hHBBBx", round(foot * 100), len(faces), *roof_colour(building, rows, aerial, dots))
        for face in faces:
            body += struct.pack("<BB", 0 if face["kind"] == "wall" else 1, min(len(face["ring"]), 255))
            for x, y, z in face["ring"][:255]:
                body += struct.pack("<HHh", round(x * 30), round((rows - y) * 30), round((z - LEVEL) * 100))
    return bytes(body)


if __name__ == "__main__":
    here = Path(sys.argv[1])
    OUT.mkdir(exist_ok=True)
    heights, land = np.load(here / "heights.npz"), np.load(here / "land.npz")
    ground, shore = heights["ground"], land["shore"]
    rows = ground.shape[0]
    lines = walls(ground[::-1] - LEVEL, land["wet"][::-1])
    banks = bed(ground, shore)
    near_water = np.clip((9 - np.abs(shore)) / 4, 0, 1)
    banks = banks * (1 - near_water) + ndimage.gaussian_filter(banks, 1.3) * near_water
    banks = np.where(shore > 0, np.minimum(banks, -0.12), np.maximum(banks, 0.05))
    high, low = packed(level_to(banks[::-1], lines)[::-1])
    near = np.clip(np.round((shore + 32) * 4), 0, 255)
    Image.fromarray(np.stack([high, low, near], -1).astype(np.uint8)[::-1]).save(OUT / "land.webp", lossless=True, method=6)
    buildings = json.loads((here / "buildings.json").read_text())
    houses = [b for b in buildings if not (b["use"] or "").startswith(BRIDGE_USES) and inside(b, *ground.shape)]
    aerial = Image.open(here / "aerial.png").convert("RGB")
    Image.fromarray(without_shadows(np.asarray(aerial), land["built"][::-1], aerial.height // rows)).save(OUT / "ground.webp", quality=74, method=4)
    (OUT / "buildings.bin").write_bytes(write_buildings(houses, rows, np.asarray(aerial), aerial.height // rows))
    trees = json.loads((here / "trees.json").read_text())
    stands = [ground[int(y), int(x)] - LEVEL for x, y, _, _ in trees]
    np.array([[x * 30, (rows - y) * 30, foot * 100 + 1000, tall * 100, wide * 100] for (x, y, tall, wide), foot in zip(trees, stands)]).round().astype("<u2").tofile(OUT / "trees.bin")
    for made in sorted(OUT.iterdir()):
        print(made.name, round(made.stat().st_size / 1e6, 2), "MB")
