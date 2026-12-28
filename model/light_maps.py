"""Stores baked light as cube-root greyscale images. Run: uv run --no-project --with pillow --with numpy light_maps.py LIGHT.npy OUT_FOLDER NAME[:BRIGHTEST[:SHRINK]]…"""
import sys
from pathlib import Path

import numpy as np
from PIL import Image

EMPTY, SPREAD = 1e-4, 10


def spread(light):
    """carries each island's light out over the unused texels round it, so that filtering never mixes in black"""
    light, known = light.copy(), light > EMPTY
    for _ in range(SPREAD):
        total, count = np.zeros_like(light), np.zeros_like(light)
        for step, axis in ((1, 0), (-1, 0), (1, 1), (-1, 1)):
            near = np.roll(known, step, axis)
            total += np.roll(light, step, axis) * near
            count += near
        fresh = ~known & (count > 0)
        light[fresh] = total[fresh] / count[fresh]
        known |= fresh
    return light


light, out = np.load(sys.argv[1]).astype(np.float32), Path(sys.argv[2])
for k, wanted in enumerate(sys.argv[3:]):
    name, brightest, shrink = (wanted.split(":") + ["", ""])[:3]
    shrink = int(shrink or 1)
    layer = spread(light[..., k])
    layer = layer.reshape(layer.shape[0] // shrink, shrink, -1, shrink).mean(axis=(1, 3))
    Image.fromarray((np.cbrt(np.clip(layer / float(brightest or 0.5), 0, 1)) * 255 + 0.5).astype(np.uint8)).save(out / f"{name}.webp", quality=90 if shrink == 1 else 96, method=6)
