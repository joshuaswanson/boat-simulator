"""Stores baked light as cube-root greyscale images. Run: uv run --no-project --with pillow --with numpy light_maps.py LIGHT.npy OUT_FOLDER NAME…"""
import sys
from pathlib import Path

import numpy as np
from PIL import Image

BRIGHTEST = 0.5
light, out = np.load(sys.argv[1]).astype(np.float32), Path(sys.argv[2])
for k, name in enumerate(sys.argv[3:]):
    Image.fromarray((np.cbrt(np.clip(light[..., k] / BRIGHTEST, 0, 1)) * 255 + 0.5).astype(np.uint8)).save(out / f"{name}.webp", quality=90, method=6)
