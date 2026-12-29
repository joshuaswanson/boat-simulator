"""Paints the tiling close-up surfaces of the yellow submarine's cabin, one a row: relief along and across, tone, polish and wear.
Run: uv run --no-project --with numpy --with scipy --with pillow yellowsub_surfaces.py out.webp"""
import sys

import numpy as np
from PIL import Image
from scipy.ndimage import distance_transform_edt, gaussian_filter, map_coordinates

N = 1024
rng = np.random.default_rng(11)
Y, X = np.mgrid[0:N, 0:N] / N
FREQ = np.fft.fftfreq(N) * N
FX, FY = np.meshgrid(FREQ, FREQ)


def unit(a):
    low, high = np.percentile(a, (0.5, 99.5))
    return np.clip((a - low) / (high - low), 0, 1)


def step(a, low, high):
    t = np.clip((a - low) / (high - low), 0, 1)
    return t * t * (3 - 2 * t)


def cloud(size, rough=1.8, stretch=(1, 1)):
    """tiling fractal noise whose largest blots are 1/size of the tile"""
    r = np.hypot(FX / stretch[0], FY / stretch[1])
    power = np.where(r > 0, 1 / np.maximum(r, size) ** rough, 0) * (r >= size * 0.6)
    return unit(np.fft.ifft2(np.fft.fft2(rng.standard_normal((N, N))) * power).real)


def soft(a, r):
    return gaussian_filter(a, r, mode="wrap")


def scratches(count, longest, width=0.7, bend=0.15, way=None):
    out = np.zeros((N, N))
    for _ in range(count):
        a = rng.uniform(0, 2 * np.pi) if way is None else way + rng.normal(0, 0.12)
        long = longest * rng.uniform(0.15, 1) ** 2
        t = np.linspace(0, 1, max(int(long * N * 1.5), 8))
        turn = a + bend * rng.normal() * t
        x, y = rng.uniform(0, N) + np.cumsum(np.cos(turn)) * long * N / len(t), rng.uniform(0, N) + np.cumsum(np.sin(turn)) * long * N / len(t)
        np.maximum.at(out, (y.astype(int) % N, x.astype(int) % N), rng.uniform(0.3, 1) * np.sin(np.pi * t) ** 0.5)
    return np.clip(soft(out, width) * width * 2.6, 0, 1)


def pits(count, small, large):
    out = np.zeros((N, N))
    tall = int(large * N) + 2
    gy, gx = np.mgrid[-tall:tall + 1, -tall:tall + 1]
    for _ in range(count):
        r = N * (small + (large - small) * rng.uniform() ** 4)
        bump = np.clip(1 - (gx ** 2 + gy ** 2) / r ** 2, 0, 1)
        y, x = rng.integers(0, N, 2)
        at = np.ix_((np.arange(-tall, tall + 1) + y) % N, (np.arange(-tall, tall + 1) + x) % N)
        out[at] = np.maximum(out[at], bump)
    return out


def finished(height, across, tone, wear, polish):
    """height in millimetres over a tile `across` millimetres wide"""
    scale = N / across
    dx, dy = (np.roll(height, -1, 1) - np.roll(height, 1, 1)) * scale / 2, (np.roll(height, -1, 0) - np.roll(height, 1, 0)) * scale / 2
    return np.concatenate([0.5 - np.clip(dx, -1, 1) / 2, 0.5 - np.clip(dy, -1, 1) / 2, *(np.clip(a, 0, 1) for a in (tone, polish, wear))], 1)


def paint():
    """gloss enamel brushed by hand over old coats on steel, 600 mm"""
    peel, broad, fine = cloud(90, 2.4), cloud(3, 1.7), cloud(30, 1.4)
    brush = cloud(5, 1.05, (1, 26))
    under = soft(pits(170, 0.004, 0.02), 1.2)
    edge = cloud(9, 1.45) + 0.35 * cloud(60, 1.2)
    chipped = step(edge, 1.105, 1.112)
    lip = np.clip(soft(chipped, 1.2) * 2, 0, 1) * (1 - chipped)
    dust = (pits(260, 0.0008, 0.0022) > 0.2).astype(float)
    nicks = scratches(210, 0.10, 0.6)
    height = 0.10 * peel + 0.16 * brush + 0.5 * broad - 0.22 * chipped + 0.06 * lip + 0.10 * soft(dust, 0.8) - 0.03 * nicks + 0.22 * under
    tone = 0.5 + 0.18 * (broad - 0.5) + 0.12 * (brush - 0.5) + 0.10 * (fine - 0.5) - 0.12 * soft(chipped, 5) + 0.10 * nicks - 0.10 * dust
    return finished(height, 600, tone, chipped, 0.40 + 0.35 * (fine - 0.5) + 0.28 * (broad - 0.5) + 0.35 * nicks + 0.18 * brush)


def boards():
    """painted deck boards trodden back to the timber, eight to a tile of 1280 mm, running along x"""
    count = 8
    row = np.floor(Y * count).astype(int)
    within = Y * count - row
    own = rng.uniform(size=(count, 3))
    grain_, tone_ = np.zeros((N, N)), np.zeros((N, N))
    butt = np.full((N, N), 1.0)
    for k in range(count):
        here = row == k
        lines = cloud(4, 1.15, (0.35, 22))
        wander = 5 * (cloud(2, 2.2) - 0.5)
        rings = 0.5 + 0.5 * np.sin((within * 9 + wander + own[k, 0] * 9 + 1.4 * np.exp(-((X - own[k, 1]) / 0.09) ** 2 - ((within - 0.5) / 0.4) ** 2)) * 2 * np.pi)
        grain_[here] = (0.62 * lines + 0.38 * rings)[here]
        tone_[here] = own[k, 2]
        d = np.abs((X - own[k, 0] + 0.5) % 1 - 0.5) * N
        butt[here] = d[here]
    side = np.minimum(within, 1 - within) * N / count
    gap = np.minimum(side, butt)
    joint, rounded = 1 - step(gap, 1.2, 2.6), np.clip(gap / 7, 0, 1) ** 0.5
    nails = np.zeros((N, N))
    for k in range(count):
        for x0 in (own[k, 0] + 0.02, own[k, 0] - 0.02, own[k, 0] + 0.5):
            for w in (0.22, 0.78):
                d = np.hypot((X - x0 + 0.5) % 1 - 0.5, Y - (k + w) / count) * N
                nails = np.maximum(nails, 1 - step(d, 3.0, 4.2))
    trod = 0.50 * cloud(3, 1.6) + 0.24 * cloud(24, 1.2) + 0.26 * grain_ + 0.14 * (1 - rounded) + 0.05 * tone_
    scored = scratches(420, 0.20, 0.7, 0.10, 0.25)
    bare = np.clip(step(trod, 0.66, 0.70) + 0.6 * scored, 0, 1)
    height = 0.45 * rounded + 0.30 * grain_ * (0.35 + 0.65 * bare) - 0.16 * bare - 0.5 * joint - 0.12 * scored + 0.10 * nails * (0.5 - nails) + 0.05 * cloud(100, 2)
    tone = 0.52 + 0.14 * (tone_ - 0.5) + 0.34 * (grain_ - 0.5) * (0.25 + 0.75 * bare) + 0.16 * (cloud(5, 1.5) - 0.5) - 0.5 * joint - 0.22 * (1 - rounded) - 0.18 * nails
    return finished(height, 1280, tone, bare, 0.42 + 0.35 * bare + 0.30 * (cloud(6, 1.4) - 0.5) + 0.2 * joint)


def wallpaper():
    """embossed paper gone brittle over boards, 700 mm"""
    weft, warp = cloud(60, 0.9, (14, 1)), cloud(60, 0.9, (1, 14))
    fibre = scratches(2600, 0.012, 0.6, 1.2)
    weave = 0.5 + 0.25 * np.sin(X * N * 2 * np.pi / 8 + 1.2 * weft) + 0.25 * np.sin(Y * N * 2 * np.pi / 8 + 1.2 * warp)
    blisters = soft(pits(26, 0.012, 0.05), 6)
    wrinkle = np.exp(-((cloud(3, 2.3) - 0.5) / 0.012) ** 2) * step(cloud(3, 2), 0.55, 0.75)
    stain_, ring = cloud(3, 1.9), 0
    for level in (0.62, 0.74):
        ring = ring + np.exp(-((stain_ - level) / 0.012) ** 2) * 0.5
    stained = step(stain_, 0.60, 0.66)
    rubbed = step(0.55 * cloud(5, 1.4) + 0.45 * cloud(70, 1.0), 0.70, 0.80)
    height = 0.10 * weave + 0.05 * fibre + 0.75 * blisters + 0.28 * wrinkle + 0.05 * cloud(40, 1.4)
    tone = 0.55 + 0.10 * (weave - 0.5) + 0.10 * (cloud(4, 1.6) - 0.5) + 0.10 * (fibre - 0.3) - 0.05 * stained - 0.08 * ring - 0.10 * wrinkle + 0.06 * (cloud(80, 1) - 0.5)
    return finished(height, 700, tone, rubbed, 0.6 + 0.2 * (fibre - 0.5) - 0.08 * stained)


def brass():
    """rolled brass, rubbed bright and tarnishing again, 400 mm"""
    drawn = cloud(3, 0.75, (1, 60))
    spots = soft(pits(420, 0.001, 0.010), 1.0)
    tarnish = np.clip(0.65 * step(cloud(3, 1.7) * 0.6 + cloud(20, 1.3) * 0.4, 0.46, 0.68) + 0.7 * spots, 0, 1)
    hair, dents = scratches(900, 0.12, 0.55), soft(pits(50, 0.004, 0.02), 3)
    prints = np.zeros((N, N))
    for _ in range(16):
        x0, y0, a, r = rng.uniform(), rng.uniform(), rng.uniform(0, np.pi), rng.uniform(0.020, 0.028)
        dx, dy = (X - x0 + 0.5) % 1 - 0.5, (Y - y0 + 0.5) % 1 - 0.5
        u, v = dx * np.cos(a) + dy * np.sin(a), dy * np.cos(a) - dx * np.sin(a)
        whorl = 0.5 + 0.5 * np.sin(np.hypot(u, v * 0.8 + 0.006) * N * 1.15)
        prints = np.maximum(prints, whorl * step(1 - np.hypot(u / r, v / (1.4 * r)), 0.0, 0.3))
    height = 0.020 * drawn - 0.035 * hair - 0.35 * dents - 0.04 * spots + 0.02 * cloud(60, 1.6)
    return finished(height, 400, 0.58 + 0.10 * (drawn - 0.5) + 0.16 * hair + 0.12 * (cloud(5, 1.5) - 0.5), tarnish, 0.30 + 0.20 * (drawn - 0.5) + 0.45 * tarnish + 0.25 * hair + 0.35 * prints)


def casting():
    """sand-cast iron under thick paint, oily where the hands and drips go, 500 mm"""
    sand, lumps, broad = cloud(55, 1.25), cloud(8, 2.2), cloud(3, 1.8)
    blow = soft(pits(230, 0.0015, 0.008), 0.9)
    edge = cloud(12, 1.4) + 0.4 * cloud(70, 1.1)
    chipped = step(edge, 1.10, 1.115)
    runs = step(cloud(4, 1.5, (5, 0.5)), 0.62, 0.86) * cloud(12, 1.3, (4, 0.6))
    height = 0.34 * sand + 1.0 * lumps - 0.30 * blow - 0.26 * chipped + 0.05 * cloud(150, 1)
    tone = 0.5 + 0.20 * (sand - 0.5) + 0.14 * (broad - 0.5) - 0.42 * runs - 0.20 * blow
    return finished(height, 500, tone, chipped, 0.50 + 0.30 * (sand - 0.5) - 0.30 * runs + 0.2 * (broad - 0.5))


sheets = np.concatenate([make() for make in (paint, boards, wallpaper, brass, casting)])
Image.fromarray((sheets * 255 + 0.5).astype(np.uint8)).convert("RGB").save(sys.argv[1], quality=int(sys.argv[2]) if len(sys.argv) > 2 else 80, method=6)
