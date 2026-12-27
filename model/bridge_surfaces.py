"""Noise, relief and saving shared by the scripts that draw the rooms' tiling surfaces."""
from pathlib import Path

import numpy as np
from PIL import Image

S = 1024
OUT = Path(__file__).parent / "viewer" / "bridge"
rng = np.random.default_rng(7)


def noise(size, cells, octaves=4, stretch=(1, 1)):
    total, weight = np.zeros((size, size)), 0
    for o in range(octaves):
        nx, ny = max(1, int(cells * stretch[0] * 2 ** o)), max(1, int(cells * stretch[1] * 2 ** o))
        if max(nx, ny) > size:
            break
        g = rng.random((ny, nx))
        x, y = np.meshgrid(np.arange(size) / size * nx, np.arange(size) / size * ny)
        i, j = x.astype(int), y.astype(int)
        u, v = x - i, y - j
        u, v = u * u * (3 - 2 * u), v * v * (3 - 2 * v)
        a = g[j % ny, i % nx] * (1 - u) + g[j % ny, (i + 1) % nx] * u
        b = g[(j + 1) % ny, i % nx] * (1 - u) + g[(j + 1) % ny, (i + 1) % nx] * u
        total += (a * (1 - v) + b * v) * 0.5 ** o
        weight += 0.5 ** o
    return total / weight


def normal(height, strength):
    dx, dy = (np.roll(height, -1, 1) - np.roll(height, 1, 1)) * strength, (np.roll(height, -1, 0) - np.roll(height, 1, 0)) * strength
    n = np.dstack([-dx, dy, np.ones_like(dx)])
    return n / np.linalg.norm(n, axis=2, keepdims=True) * 0.5 + 0.5


def save(name, data, quality=92):
    Image.fromarray((np.clip(data, 0, 1) * 255).astype(np.uint8)).save(OUT / f"{name}.webp", quality=quality, method=6)


def surface(name, tone, rough, height, strength, tint=(1, 1, 1)):
    """tone goes to colour; normal x and y share a map with roughness in blue"""
    save(f"{name}-colour", np.dstack([tone * t for t in tint]) if tone.ndim == 2 else tone)
    n = normal(height, strength)
    save(f"{name}-relief", np.dstack([n[..., 0], n[..., 1], rough]), 95)
