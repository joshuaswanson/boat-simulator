"""Packs the photographed surfaces into two sheets of square tiles: colour, and slope with roughness, or with height for those that are heaped."""
from pathlib import Path

import numpy as np
from PIL import Image
from scipy import ndimage

FROM, OUT = Path(__file__).parents[2] / 'photos/venice-surfaces', Path(__file__).parents[1] / 'viewer/venice'
SIDE = 1024
ORDER = ['plastered_wall_04', 'worn_plaster_wall', 'brick_wall_006', 'medieval_blocks_02', 'clay_roof_tiles_02', 'marble_01', 'weathered_planks', 'plaster_brick_01', 'brick_gravel', 'rubble']
HEAPED = {'brick_gravel', 'rubble'}
TINTED = {'plastered_wall_04', 'worn_plaster_wall', 'marble_01', 'weathered_planks'}

colours, slopes = [], []
for name in ORDER:
    seen, normal, arm = (np.asarray(Image.open(FROM / f'{name}-{k}.jpg').convert('RGB').resize((SIDE, SIDE), Image.LANCZOS), np.float32) / 255 for k in ('Diffuse', 'nor_gl', 'arm'))
    light = np.where(seen < 0.04045, seen / 12.92, ((seen + 0.055) / 1.055) ** 2.4)
    light *= (0.55 + 0.45 * arm[:, :, :1])
    print(name, 'mean', light.mean((0, 1)).round(3), 'rough', arm[:, :, 1].mean().round(2))
    if name in TINTED:
        wide = ndimage.gaussian_filter(light, (90, 90, 0), mode='wrap')
        light = 0.5 * light / wide
    light = np.clip(light, 0, 1)
    third = arm[:, :, 1]
    if name in HEAPED:
        third = np.asarray(Image.open(FROM / f'{name}-Displacement.jpg').convert('L').resize((SIDE, SIDE), Image.LANCZOS), np.float32) / 255
        low, high = np.percentile(third, [1, 99])
        third = np.clip((third - low) / (high - low), 0, 1)
    colours.append(np.where(light < 0.0031308, light * 12.92, 1.055 * light ** (1 / 2.4) - 0.055))
    slopes.append(np.stack([normal[:, :, 0], normal[:, :, 1], third], -1))
for name, layers, quality in (('colour', colours, 86), ('slope', slopes, 82)):
    layers = layers + [np.zeros_like(layers[0])] * (-len(layers) % 4)
    sheet = np.concatenate([np.concatenate(layers[k:k + 4], 1) for k in range(0, len(layers), 4)], 0)
    Image.fromarray((sheet * 255).round().astype(np.uint8)).save(OUT / f'{name}.webp', quality=quality, method=6)
    print(name, (OUT / f'{name}.webp').stat().st_size)
