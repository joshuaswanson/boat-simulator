"""Draws the motor yacht's wheelhouse labels, papers, dials and chart. Run: uv run --no-project --with pillow --with numpy wheelhouse_textures.py"""
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

from room_atlas import Atlas, font

OUT = Path(__file__).parent / "viewer" / "wheelhouse"
OUT.mkdir(exist_ok=True)
rng = np.random.default_rng(31)
atlas = Atlas(rng)

LABELS = ["NAV LIGHTS", "ANCHOR LIGHT", "HORN", "WIPERS", "SCREEN WASH", "DEMIST", "DECK LIGHTS", "UNDERWATER LTS", "SEARCHLIGHT", "BOW THRUSTER", "STERN THRUSTER", "STABILISERS", "WINDLASS P", "WINDLASS S", "DIMMER", "SILENCE", "ACKNOWLEDGE", "GENERAL ALARM", "FIRE PUMP", "ENGINE STOP", "TAKE COMMAND", "AUTOPILOT", "VHF 1", "VHF 2"]
for i, text in enumerate(LABELS):
    red = any(w in text for w in ("ALARM", "FIRE", "STOP"))
    atlas.engraved(f"label{i}", text, *([(140, 20, 16), (240, 238, 230)] if red else [(14, 15, 17), (222, 222, 216)]))
atlas.paper("watchbill", 340, 440, "WATCH LIST", 14)
atlas.paper("checklist", 300, 390, "DEPARTURE CHECK LIST", 16, 2, (238, 236, 226))
atlas.paper("frequencies", 300, 390, "RADIO CHANNELS", 14, 3)
atlas.dial("clock", "", ["12", "1", "2", "3", "4", "5", "6", "7", "8", "9", "10", "11", ""], (0, 360), 74, 300, (240, 238, 230), (20, 20, 22))
atlas.dial("barometer", "hPa", ["960", "980", "1000", "1020", "1040"], (-130, 130), 25, 300, (240, 238, 230), (20, 20, 22))

W, H = 1000, 640
yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
bed = 0.55 * np.sin(xx * 0.0062 + 0.9) * np.cos(yy * 0.0081 - 0.4) + 0.24 * np.sin(xx * 0.017 - yy * 0.012) + 0.10 * np.sin(xx * 0.041 + yy * 0.033) + 0.0011 * (xx - 420)
tone = np.where((bed > 0.62)[..., None], (244, 224, 160), np.where((bed > 0.48)[..., None], (178, 206, 160), np.where((bed > 0.25)[..., None], (168, 208, 230), np.where((bed > 0)[..., None], (208, 230, 240), (244, 246, 244)))))
edge = np.minimum.reduce([np.abs(bed - v) for v in (0.0, 0.25, 0.48, 0.62)]) < 0.006
chart = Image.fromarray(np.where(edge[..., None], (70, 84, 100), tone).astype(np.uint8)).filter(ImageFilter.SMOOTH)
g = ImageDraw.Draw(chart)
for _ in range(330):
    x, y = rng.integers(20, W - 20), rng.integers(20, H - 20)
    if bed[y, x] < 0.44:
        g.text((x, y), str(int(4 + 190 * max(0.5 - bed[y, x], 0) ** 1.6)), font=font(12, "Regular"), fill=(60, 70, 86), anchor="mm")
g.line([(60, 590), (240, 430), (330, 250), (300, 60)], fill=(40, 44, 50), width=3)
for x, y in ((240, 430), (330, 250)):
    g.ellipse([x - 8, y - 8, x + 8, y + 8], outline=(178, 40, 128), width=3)
for r in (60, 84):
    g.ellipse([820 - r, 500 - r, 820 + r, 500 + r], outline=(178, 40, 128), width=2)
for k in range(36):
    a = np.radians(10 * k)
    g.line([(820 + 72 * np.sin(a), 500 - 72 * np.cos(a)), (820 + 84 * np.sin(a), 500 - 84 * np.cos(a))], fill=(178, 40, 128), width=2)
g.rectangle([0, 0, W - 1, H - 1], outline=(60, 62, 70), width=8)
atlas.place("chart", chart)
atlas.save(OUT / "decals.webp", Path(__file__).parent / "wheelhouse_decals.json", len(LABELS))
