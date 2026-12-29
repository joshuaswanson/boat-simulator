"""Bakes the seamless mineral crust of the vent chimneys: red and green its slope, blue how far it stands above its surroundings.
Run: uv run --no-project --with numpy --with scipy --with pillow vent_crust.py"""
from pathlib import Path

import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter, zoom
from scipy.spatial import cKDTree

SIZE, STEEP = 1024, 7.0
rng = np.random.default_rng(8)
across, down = np.meshgrid((np.arange(SIZE) + 0.5) / SIZE, (np.arange(SIZE) + 0.5) / SIZE)


def drift(cells):
    """smooth noise which wraps round, spread over 0 to 1"""
    field = gaussian_filter(rng.standard_normal((SIZE, SIZE)), SIZE / cells / 2.2, mode="wrap")
    order = (field - field.mean()) / field.std()
    return 1 / (1 + np.exp(-1.7 * order))


def knobs(cells, warp):
    """rounded lumps of uneven size crowded against each other"""
    count = cells * cells
    seeds, size = rng.random((count, 2)), 0.6 + 0.8 * rng.random(count) ** 2
    x = (across + warp / cells * (drift(cells * 0.6) - 0.5)) % 1
    y = (down + warp / cells * (drift(cells * 0.6) - 0.5)) % 1
    far, which = cKDTree(seeds, boxsize=1).query(np.stack([x, y], -1).reshape(-1, 2), k=6, workers=4)
    return np.sqrt(np.clip(1 - ((far * cells / size[which]).min(1) / 1.35) ** 2, 0, 1)).reshape(SIZE, SIZE)


def spread(field):
    low, high = np.percentile(field, (0.5, 99.5))
    return np.clip((field - low) / (high - low), 0, 1)


patchy, broken = drift(7), drift(16)
torn = sum(np.abs(drift(c) - 0.5) * 2 * share for c, share in ((6, 0.40), (13, 0.27), (29, 0.18), (61, 0.10), (130, 0.05)))
height = 0.34 * torn + 0.34 * knobs(9, 1.0) * (0.5 + patchy) + 0.32 * knobs(21, 1.0) * (0.35 + broken) + 0.20 * knobs(47, 0.9) * (0.4 + drift(12)) + 0.10 * knobs(110, 0.8) + 0.04 * drift(300)
height = spread(height)
slope = [(np.roll(height, -1, axis) - np.roll(height, 1, axis)) * SIZE / 2 / STEEP / 6 for axis in (1, 0)]
lie = spread(height - gaussian_filter(height, 42, mode="wrap"))
encoded = np.stack([0.5 - 0.5 * np.clip(slope[0], -1, 1), 0.5 - 0.5 * np.clip(slope[1], -1, 1), lie], -1)
Image.fromarray((encoded * 255 + 0.5).astype(np.uint8)).save(Path(__file__).parent / "viewer/submersible/crust.webp", quality=90, method=6)
