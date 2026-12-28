"""Draws the yacht furniture's woven canvas, terry towelling and oiled teak into viewer/motoryacht/. Run: uv run --no-project --with pillow --with numpy fabric_texture.py"""
import numpy as np

from bridge_surfaces import S, noise, rng, surface

x, y = np.meshgrid(np.arange(S) / S, np.arange(S) / S)
THREADS = 96


def thread(along, across, count, seed):
    """rounded yarns running along one axis, each with its own shade, weight and slubs"""
    own = np.random.default_rng(seed)
    wobble = (noise(S, 6, 3) - 0.5) * 0.5
    lane = across * count + wobble
    n = np.floor(lane).astype(int) % count
    slub = noise(S, 5, 2, (1, 1))
    wide = 0.92 + 0.16 * own.random(count)[n] + 0.14 * (slub - 0.5)
    round_ = np.sqrt(np.clip(1 - ((lane % 1 - 0.5) * 2 / wide) ** 2, 0, 1))
    twist = 0.5 + 0.5 * np.sin(2 * np.pi * (along * count * 1.5 + (lane % 1) * 1.3 + own.random(count)[n]))
    return round_ * (0.93 + 0.07 * twist), own.random(count)[n], n


warp, warp_tone, i = thread(y, x, THREADS, 3)
weft, weft_tone, j = thread(x, y, THREADS, 4)
over = np.cos(np.pi * (x * THREADS)) * np.cos(np.pi * (y * THREADS))
warp_up = ((i + j) % 2) * 1.0
bow = np.abs(np.sin(np.pi * x * THREADS)), np.abs(np.sin(np.pi * y * THREADS))
height = np.maximum(warp * (0.45 + 0.55 * np.where(warp_up > 0, bow[1], 0.35 * (1 - bow[1]))), weft * (0.45 + 0.55 * np.where(warp_up > 0, 0.35 * (1 - bow[0]), bow[0])))
shade = np.where(warp_up > 0, warp_tone, weft_tone)
fuzz = noise(S, 128, 2)
tone = 0.60 + 0.34 * height + 0.09 * (shade - 0.5) + 0.05 * (fuzz - 0.5) + 0.05 * (noise(S, 4, 3) - 0.5)
surface("../motoryacht/canvas", tone, 0.86 + 0.12 * (1 - height), height + 0.08 * fuzz, 1.6)

loops = np.zeros((S, S))
for _ in range(30000):
    cx, cy, a, long = rng.random() * S, rng.random() * S, rng.random() * np.pi, 9 + 8 * rng.random()
    reach = 16
    gx, gy = np.meshgrid(np.arange(-reach, reach), np.arange(-reach, reach))
    u, v = gx * np.cos(a) + gy * np.sin(a), -gx * np.sin(a) + gy * np.cos(a)
    ring = np.exp(-((np.hypot(u / long, v / 5.5) - 0.62) / 0.20) ** 2) * (0.55 + 0.45 * rng.random())
    px, py = (gx + int(cx)) % S, (gy + int(cy)) % S
    loops[py, px] = np.maximum(loops[py, px], ring)
surface("../motoryacht/terry", 0.66 + 0.32 * loops + 0.05 * (noise(S, 5, 3) - 0.5), 0.92 + 0.06 * (1 - loops), loops * 1.2, 1.7)

bend = noise(S, 2, 4, (0.6, 2)) * 0.16
rings = 0.5 + 0.5 * np.sin(2 * np.pi * ((y + bend) * 13 + 2.0 * noise(S, 2, 2, (0.5, 2))))
fine = noise(S, 48, 3, (0.08, 5.0))
pores = np.clip(noise(S, 72, 2, (0.09, 3.6)) * 2.8 - 1.8, 0, 1)
warmth = np.clip(0.46 + 0.26 * rings + 0.38 * (fine - 0.5) + 0.22 * (noise(S, 3, 3, (0.5, 1.5)) - 0.5), 0, 1)
light, dark = np.array([0.80, 0.565, 0.35]), np.array([0.46, 0.275, 0.145])
colour = (dark + (light - dark) * warmth[..., None]) * (1 - 0.42 * pores)[..., None]
surface("../motoryacht/oiled-teak", colour, 0.46 + 0.14 * fine + 0.22 * pores, -pores * 0.6 + 0.12 * fine, 0.9)
