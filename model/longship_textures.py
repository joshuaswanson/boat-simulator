"""Draws the longship's tarred oak, weathered pine and wool twill into viewer/longship/. Run: uv run --no-project --with pillow --with numpy longship_textures.py"""
import numpy as np

from bridge_surfaces import S, noise, surface

x, y = np.meshgrid(np.arange(S) / S, np.arange(S) / S)
mix = lambda a, b, t: np.array(a) + (np.array(b) - np.array(a)) * np.clip(t, 0, 1)[..., None]


def wood(rings, wander, knots):
    bend = noise(S, 2, 4, (1, 2)) * wander
    at = (y + bend) * rings
    for kx, ky, r in knots:
        dx, dy = (x - kx + 0.5) % 1 - 0.5, (y - ky + 0.5) % 1 - 0.5
        near = np.exp(-(dx * dx / (6 * r * r) + dy * dy / (r * r)))
        at = at + near * np.sign(dy) * rings * r * 0.9
    late = (0.5 + 0.5 * np.sin(2 * np.pi * np.round(rings) / rings * at + 2.4 * noise(S, 3, 3, (1, 2)))) ** 1.6
    return late, noise(S, 60, 3, (0.07, 4.0)), np.clip(noise(S, 90, 2, (0.10, 2.6)) * 3.0 - 1.95, 0, 1)


late, fine, pores = wood(11, 0.24, [])
flecks = np.clip(noise(S, 34, 2, (0.35, 2.2)) * 3.2 - 2.15, 0, 1)
splits = np.clip(noise(S, 14, 2, (0.09, 3.0)) * 9 - 7.0, 0, 1)
adze = noise(S, 7, 2, (1.4, 1.2))
tar = np.clip(noise(S, 4, 5) * 1.7 - 0.35, 0, 1)
tone = 0.44 + 0.22 * late + 0.40 * (fine - 0.5) + 0.12 * flecks + 0.24 * (adze - 0.5) - 0.24 * tar
colour = mix((0.165, 0.105, 0.070), (0.505, 0.345, 0.225), tone) * (1 - 0.40 * pores)[..., None] * (1 - 0.42 * splits)[..., None]
surface("../longship/oak", colour, 0.72 - 0.26 * tar + 0.10 * (fine - 0.5) + 0.12 * pores, adze * 2.4 + 0.30 * late + 0.22 * fine - 0.5 * pores - 1.6 * splits, 1.1)

late, fine, pores = wood(8, 0.20, [(0.22, 0.30, 0.018), (0.71, 0.74, 0.024), (0.55, 0.12, 0.012)])
grey, splits = np.clip(noise(S, 3, 5) * 1.5 - 0.3, 0, 1), np.clip(noise(S, 12, 2, (0.09, 3.2)) * 9 - 6.6, 0, 1)
warm, worn = mix((0.66, 0.50, 0.325), (0.455, 0.305, 0.175), 0.72 * late + 0.6 * (fine - 0.5) + 0.12), mix((0.60, 0.545, 0.465), (0.42, 0.365, 0.30), 0.66 * late + 0.7 * (fine - 0.5) + 0.12)
colour = warm + (worn - warm) * (0.30 + 0.60 * grey)[..., None]
surface("../longship/pine", colour * (1 - 0.72 * splits)[..., None], 0.78 + 0.10 * (fine - 0.5) - 0.06 * late, 0.55 * late + 0.25 * fine - 1.6 * splits + 1.0 * noise(S, 6, 2), 1.0)

THREADS = 96
own = np.random.default_rng(5)
wobble = (noise(S, 9, 3) - 0.5) * 0.35, (noise(S, 9, 3) - 0.5) * 0.35
i, j = x * THREADS + wobble[0], y * THREADS + wobble[1]
n, m = np.floor(i).astype(int), np.floor(j).astype(int)
warp_up = (n + m) % 4 < 2
rounded = lambda at: np.sqrt(np.clip(1 - ((at % 1 - 0.5) * 1.9) ** 2, 0, 1))
twist = lambda along, across: 0.5 + 0.5 * np.sin(2 * np.pi * (along * 1.2 + (across % 1) * 1.4))
height = np.where(warp_up, rounded(i) * (0.82 + 0.18 * twist(j, i)), rounded(j) * (0.70 + 0.18 * twist(i, j)))
shade = np.where(warp_up, own.random(THREADS)[n % THREADS], own.random(THREADS)[m % THREADS])
hairs = np.clip(noise(S, 140, 2, (1.0, 0.35)) * 2.4 - 1.2, 0, 1)
tone = 0.66 + 0.24 * height + 0.13 * (shade - 0.5) + 0.06 * hairs + 0.07 * (noise(S, 5, 4) - 0.5)
surface("../longship/wool", tone, 0.88 + 0.08 * (1 - height), height + 0.35 * hairs, 1.5)
