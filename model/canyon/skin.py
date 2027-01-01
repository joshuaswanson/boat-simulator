"""Packs two scanned cliffs for the canyon's walls: uv run --with numpy --with pillow python model/canyon/skin.py SCANS OUT"""
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter

scans, out = Path(sys.argv[1]), Path(sys.argv[2])


def read(name, kind, size, mode):
    return Image.open(scans / f"{name}_{kind}.jpg").convert(mode).resize((size, size), Image.LANCZOS)


def levelled(picture):
    """Takes out the slow changes across a scan, which would show as a pattern where it repeats."""
    size, seen = picture.width, np.asarray(picture, float)
    tiled = np.tile(seen, (3, 3, 1) if seen.ndim == 3 else (3, 3)).astype(np.uint8)
    slow = np.asarray(Image.fromarray(tiled).filter(ImageFilter.GaussianBlur(size / 7)), float)[size : 2 * size, size : 2 * size]
    return seen - slow


for name, short, size in (("cliff_side", "near", 2048), ("marble_cliff_06", "far", 1024)):
    hue = np.clip(levelled(read(name, "Diffuse", size, "RGB")) * 1.25 + 128, 0, 255)
    Image.fromarray(hue.astype(np.uint8)).save(out / f"{short}-hue.webp", quality=82, method=6)
    lean = np.asarray(read(name, "nor_gl", size, "RGB"), float)
    high = levelled(read(name, "Displacement", size, "L"))
    high = np.clip(128 + high * 42 / high.std(), 0, 255)
    Image.fromarray(np.dstack([lean[..., 0], lean[..., 1], high]).astype(np.uint8)).save(out / f"{short}-form.webp", quality=88, method=6)
