"""Draws the wheelhouse's walnut veneer into viewer/bridge/. Run: uv run --no-project --with pillow --with numpy walnut_texture.py"""
import numpy as np
from PIL import Image

from bridge_surfaces import S, noise, surface

x, y = np.meshgrid(np.arange(S) / S, np.arange(S) / S)
warp = noise(S, 2, 4, (1, 2)) * 0.30 + noise(S, 5, 3, (0.6, 1.4)) * 0.05
rings = (y + warp) * 9
figure = 0.5 + 0.5 * np.sin(2 * np.pi * rings + 3 * noise(S, 3, 3))
fine = noise(S, 40, 3, (0.10, 4.0))
pores = np.clip(noise(S, 64, 2, (0.10, 3.0)) * 2.6 - 1.75, 0, 1)
tone = 0.62 + 0.24 * figure + 0.26 * (fine - 0.5) + 0.20 * (noise(S, 3, 3, (0.5, 1.5)) - 0.5)
light, dark = np.array([0.56, 0.36, 0.215]), np.array([0.215, 0.115, 0.062])
colour = dark + (light - dark) * np.clip(tone, 0, 1)[..., None]
colour *= (1 - 0.45 * pores)[..., None]
surface("walnut", colour, 0.42 + 0.10 * fine + 0.25 * pores, -pores * 0.5, 0.8)
