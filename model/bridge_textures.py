"""Draws the carrier bridge's tiling surfaces and its atlas of labels, papers and dials. Run: uv run --no-project --with pillow --with numpy bridge_textures.py"""
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

from room_atlas import Atlas, font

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


S = 1024
orange_peel, brushed, broad = noise(S, 128, 2), noise(S, 24, 4, (0.25, 6)), noise(S, 5, 5)
scuffs = np.clip(noise(S, 6, 5, (1, 7)) * 1.9 - 1.18, 0, 1) * np.clip(noise(S, 9, 3) * 2 - 0.8, 0, 1)
chips = noise(S, 26, 4) > 0.87
paint = 0.93 + 0.07 * broad - 0.20 * scuffs
paint = np.where(chips, paint * 0.80, paint)
surface("paint", paint, 0.40 + 0.22 * broad + 0.18 * scuffs, orange_peel * 0.6 + brushed * 0.5 - chips * 0.5, 1.6)

grid = 16
x, y = np.meshgrid((np.arange(S) + 0.5) / S * grid, (np.arange(S) + 0.5) / S * grid)
stagger = (y.astype(int) % 2) * 0.5
d = np.hypot((x + stagger) % 1 - 0.5, y % 1 - 0.5)
hole = np.clip((0.27 - d) / 0.04 + 0.5, 0, 1)
dent = np.clip((0.36 - d) / 0.12, 0, 1)
surface("perforated", (0.95 + 0.05 * broad) * (1 - 0.93 * hole), 0.42 + 0.2 * broad + 0.35 * hole, -dent * 6 + orange_peel * 0.4, 0.5)

floor = np.empty((S, S, 3))
floor[:] = (0.040, 0.085, 0.150)
floor *= (0.8 + 0.4 * noise(S, 60, 3))[..., None]
canvas = Image.fromarray((floor * 255).astype(np.uint8))
g = ImageDraw.Draw(canvas)
for k in range(15000):
    cx, cy, r = rng.random() * S, rng.random() * S, rng.gamma(2.0, 0.6) + 0.4
    hue = [(112, 126, 140), (54, 78, 108), (17, 26, 40), (78, 96, 116)][rng.choice(4, p=[0.2, 0.38, 0.28, 0.14])]
    shape = [(cx + r * (0.6 + 0.7 * rng.random()) * np.cos(a), cy + r * (0.6 + 0.7 * rng.random()) * np.sin(a)) for a in np.linspace(0, 2 * np.pi, 7)[:-1]]
    for ox in (-S, 0, S):
        for oy in (-S, 0, S):
            if -20 < cx + ox < S + 20 and -20 < cy + oy < S + 20:
                g.polygon([(px + ox, py + oy) for px, py in shape], fill=hue)
floor = np.asarray(canvas) / 255
scratch = np.clip(noise(S, 7, 4, (1, 5)) * 1.7 - 1.0, 0, 1)
surface("floor", floor * (0.90 + 0.15 * broad)[..., None] + 0.03 * scratch[..., None], 0.20 + 0.22 * broad + 0.30 * scratch, orange_peel * 0.25 + broad, 0.6)

ribs = 0.5 + 0.5 * np.clip(np.sin(x * 2 * np.pi * 2) * 2.4, -1, 1)
surface("rubber", 0.8 + 0.2 * noise(S, 90, 3) + 0.10 * scuffs, 0.68 + 0.2 * broad, ribs * 9 + noise(S, 200, 2) * 0.7, 0.6)

pts = rng.random((1500, 2))
near = np.full((S, S), 9.0)
second = near.copy()
gy, gx = np.mgrid[0:S, 0:S] / S
for px, py in pts:
    span = 0.06
    ix, iy = np.arange(int((px - span) * S), int((px + span) * S)) % S, np.arange(int((py - span) * S), int((py + span) * S)) % S
    block = np.ix_(iy, ix)
    dx, dy = np.abs(gx[block] - px), np.abs(gy[block] - py)
    dist = np.hypot(np.minimum(dx, 1 - dx), np.minimum(dy, 1 - dy))
    a, b = near[block], second[block]
    second[block] = np.where(dist < a, a, np.minimum(b, dist))
    near[block] = np.minimum(a, dist)
crease = np.clip((second - near) * 130, 0, 1)
surface("leather", 0.72 + 0.28 * crease - 0.08 * scuffs, 0.55 - 0.16 * crease + 0.15 * broad, crease * 2.2 + noise(S, 160, 2) * 0.5, 0.9)
surface("plastic", 0.92 + 0.08 * noise(S, 200, 2), 0.50 + 0.12 * broad + 0.2 * scuffs, noise(S, 256, 1), 1.1)
surface("metal", 0.86 + 0.14 * brushed, 0.24 + 0.22 * brushed + 0.25 * scuffs, brushed, 0.9)

atlas = Atlas(rng)
LABELS = ["1JV", "21MC", "SOUND POWERED\nTELEPHONE", "COLLISION\nALARM", "GENERAL ALARM", "CHEMICAL ALARM", "FLIGHT CRASH", "NAV LIGHTS", "MASTHEAD", "STERN LT", "WHISTLE", "ANCHOR LT", "DECK EDGE", "440V 60HZ", "115V 60HZ", "JB 4-61-2", "JB 4-61-7", "PILOTHOUSE\n09-157-0-C", "WINDOW HEAT", "WIPER NO 3", "GYRO REPEATER", "RUDDER ANGLE", "STEERING\nCONTROL", "DIMMER", "RED LIGHTING", "SPEAKER 3", "FAN", "IC PANEL 2", "TEST", "RESET"]
for i, text in enumerate(LABELS):
    atlas.engraved(f"label{i}", text, *([(226, 224, 214), (20, 20, 20)] if i % 5 == 3 else [(150, 22, 16), (240, 238, 230)] if "ALARM" in text or "CRASH" in text else []))


atlas.paper("watchbill", 340, 440, "WATCH BILL", 18)
atlas.paper("frequencies", 300, 390, "BRIDGE TO BRIDGE", 14, 3)
atlas.paper("checklist", 300, 390, "HEAVY WEATHER CHECK LIST", 16, 2, (236, 226, 178))
atlas.paper("sheet", 320, 420, "SHIP CHARACTERISTICS", 20, 2)


atlas.dial("dial0", "RUDDER ANGLE", ["35", "20", "10", "0", "10", "20", "35"], (-120, 120), 0)
atlas.dial("dial1", "SHAFT RPM", ["0", "40", "80", "120", "160", "200"], (-130, 130), -20)
atlas.dial("dial2", "WIND KNOTS", ["0", "20", "40", "60", "80", "100"], (-130, 130), -72)
atlas.dial("dial3", "SPEED KNOTS", ["0", "10", "20", "30", "40"], (-130, 130), -10)
atlas.dial("clock", "ZULU", ["24", "2", "4", "6", "8", "10", "12", "14", "16", "18", "20", "22", "24"], (0, 360), 214, 300, (228, 228, 220), (20, 20, 22))

W, H = 1000, 700
land = noise(1024, 3, 6)[:H, :W] + np.linspace(-0.10, 0.22, W)
depth = np.dstack([np.where(land > 0.62, c[0], np.where(land > 0.55, c[1], c[2])) for c in ((222, 178, 232), (206, 204, 238), (150, 224, 242))]).astype(np.uint8)
chart = Image.fromarray(depth)
g = ImageDraw.Draw(chart)
contour = np.asarray(Image.fromarray(((land * 26).astype(int) % 2 * 255).astype(np.uint8)).filter(ImageFilter.FIND_EDGES))
ink = np.asarray(chart).copy()
ink[contour > 90] = (110, 118, 140)
chart = Image.fromarray(ink)
g = ImageDraw.Draw(chart)
for k in range(520):
    px, py = rng.integers(20, W - 20), rng.integers(20, H - 20)
    if land[py, px] < 0.61:
        g.text((px, py), str(rng.integers(6, 240)), font=font(11, "Regular"), fill=(66, 68, 84), anchor="mm")
for k in range(1, 8):
    g.line([(W * k / 8, 0), (W * k / 8, H)], fill=(96, 98, 110), width=1)
    g.line([(0, H * k / 6), (W, H * k / 6)], fill=(96, 98, 110), width=1)
for r in (92, 70):
    g.ellipse([300 - r, 470 - r, 300 + r, 470 + r], outline=(176, 44, 128), width=2)
for k in range(72):
    a = np.radians(5 * k)
    g.line([(300 + 92 * np.sin(a), 470 - 92 * np.cos(a)), (300 + (80 if k % 6 else 74) * np.sin(a), 470 - (80 if k % 6 else 74) * np.cos(a))], fill=(176, 44, 128), width=1)
track = [(60, 610), (240, 520), (420, 380), (640, 300), (880, 120)]
g.line(track, fill=(40, 42, 60), width=3)
for px, py in track:
    g.ellipse([px - 7, py - 7, px + 7, py + 7], outline=(40, 42, 60), width=2)
g.rectangle([0, 0, W - 1, H - 1], outline=(60, 62, 70), width=9)
atlas.place("chart", chart)
atlas.save(OUT / "decals.webp", Path(__file__).parent / "bridge_decals.json", len(LABELS))
