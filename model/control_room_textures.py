"""Draws the rig control room's labels, papers, dials and wall panels. Run: uv run --no-project --with pillow --with numpy control_room_textures.py"""
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

from control_room_plan import GAS, TANKS
from room_atlas import Atlas, font

OUT = Path(__file__).parent / "viewer" / "control-room"
OUT.mkdir(exist_ok=True)
rng = np.random.default_rng(23)
atlas = Atlas(rng)

LABELS = ["DRILL FLOOR", "ENGINE CONTROL", "CRANE NO 1", "PA / GA", "GENERAL ALARM", "FIRE PUMP A", "FIRE PUMP B", "THRUSTER 1", "THRUSTER 5", "BILGE ALARM", "HELIDECK LTS", "FOG HORN", "NAV AIDS", "AIR HANDLING", "230V 50HZ", "UPS A", "UPS B", "CENTRAL\nCONTROL ROOM", "JB 7731-04", "WIPER 6", "DIMMER", "ACKNOWLEDGE", "SILENCE", "LAMP TEST", "WATERTIGHT\nDOORS", "ESD 1\nPROCESS", "ESD 2\nRIG FLOOR", "ABANDON\nPLATFORM", "SEA WATER", "RESET", "DP ALERT", "RADIO ROOM", "COFFEE"]
for i, text in enumerate(LABELS):
    red = any(w in text for w in ("ALARM", "ESD", "ABANDON", "FIRE"))
    atlas.engraved(f"label{i}", text, *([(150, 22, 16), (240, 238, 230)] if red else [(226, 224, 214), (20, 20, 20)] if i % 3 else []))

atlas.paper("watchbill", 340, 440, "SHIFT ROTA", 18)
atlas.paper("frequencies", 300, 390, "RADIO CHANNELS", 14, 3)
atlas.paper("checklist", 300, 390, "HEAVY WEATHER CHECK LIST", 16, 2, (236, 226, 178))
atlas.paper("sheet", 320, 420, "DP 6-HOUR CHECK", 20, 2)
atlas.paper("permit", 300, 400, "PERMIT TO WORK", 15, 2, (196, 214, 226))
atlas.dial("dial0", "WIND KNOTS", ["0", "20", "40", "60", "80", "100"], (-130, 130), -72)
atlas.dial("dial1", "BAROMETER hPa", ["940", "960", "980", "1000", "1020", "1040"], (-130, 130), 40, 300, (232, 231, 224), (24, 24, 26))
atlas.dial("clock", "", ["12", "1", "2", "3", "4", "5", "6", "7", "8", "9", "10", "11", ""], (0, 360), 74, 300, (238, 238, 234), (20, 20, 22))

W, H = 1300, 600
mimic = Image.new("RGB", (W, H), (206, 209, 205))
g = ImageDraw.Draw(mimic)
spot = lambda u, v: (W * u, H * (1 - v))
g.text((W / 2, 30), "BALLAST SYSTEM", font=font(30), fill=(24, 28, 30), anchor="mm")
for side in (0.24, 0.76):
    x0, y0 = spot(0.07, side + 0.15)
    x1, y1 = spot(0.93, side - 0.15)
    g.rounded_rectangle([x0, y0, x1, y1], 46, fill=(188, 198, 202), outline=(40, 46, 50), width=4)
for n, (u, v) in enumerate(TANKS):
    x, y = spot(u, v)
    g.rectangle([x - 72, y - 46, x + 72, y + 46], fill=(150, 184, 204), outline=(40, 46, 50), width=3)
    g.text((x, y - 28), f"{'S' if v < 0.5 else 'P'}{n % 6 + 1}", font=font(21), fill=(20, 28, 34), anchor="mm")
    toward = H * 0.5
    g.line([(x, y + (46 if v > 0.5 else -46)), (x, toward)], fill=(26, 92, 58), width=7)
for v in (0.47, 0.53):
    g.line([spot(0.1, v), spot(0.93, v)], fill=(26, 92, 58), width=8)
for u in (0.40, 0.60):
    x, y = spot(u, 0.5)
    g.ellipse([x - 30, y - 30, x + 30, y + 30], fill=(206, 209, 205), outline=(26, 92, 58), width=6)
    g.polygon([(x - 12, y - 17), (x + 20, y), (x - 12, y + 17)], fill=(26, 92, 58))
atlas.place("mimic", mimic)

W, H = 760, 700
gas = Image.new("RGB", (W, H), (58, 62, 66))
g = ImageDraw.Draw(gas)
g.text((W / 2, 30), "FIRE AND GAS", font=font(30), fill=(232, 232, 226), anchor="mm")
zones = ["DRILL FLOOR", "SHAKERS", "MUD PITS", "MUD PUMPS", "CEMENT", "ENGINE RM 1", "ENGINE RM 2", "PONTOON P", "PONTOON S", "QUARTERS", "HELIDECK", "GALLEY"]
for c, name in enumerate(("FIRE", "GAS", "H2S", "FAULT", "INHIBIT")):
    g.text((W * GAS["x"][c], 74), name, font=font(20, "Condensed Bold"), fill=(232, 232, 226), anchor="mm")
for r, name in enumerate(zones):
    y = H * (1 - GAS["y"][r])
    g.rectangle([18, y - 22, W - 18, y + 22], fill=(72, 77, 81) if r % 2 else (66, 70, 74))
    g.text((32, y), name, font=font(23, "Condensed Bold"), fill=(232, 232, 226), anchor="lm")
atlas.place("gas", gas)

W, H = 900, 560
board = Image.new("RGB", (W, H), (240, 241, 239))
g = ImageDraw.Draw(board)
hand = lambda x, y, text, size, ink: g.text((x, y), text, font=font(size, "Regular"), fill=ink)
for k, (text, ink) in enumerate([("WELL 34/7-B2   DAY 41", (30, 60, 140)), ("Wind  NW backing W, 9 by 18:00", (30, 34, 40)), ("Riser tension 820 t", (30, 34, 40)), ("Offset limit 12 m yellow / 20 m red", (170, 40, 30)), ("Supply boat: standing off", (30, 34, 40)), ("Crane 2 out of service", (170, 40, 30)), ("Thr 5 back on line 04:40", (20, 110, 60))]):
    hand(40 + rng.integers(0, 10), 34 + 70 * k, text, 36 if k else 44, ink)
g.line([(40, 92), (560, 96)], fill=(30, 60, 140), width=4)
g.ellipse([640, 180, 840, 380], outline=(20, 110, 60), width=5)
g.ellipse([690, 230, 790, 330], outline=(170, 40, 30), width=5)
g.line([(740, 280), (806, 214)], fill=(30, 34, 40), width=5)
haze = np.asarray(board, np.float32) - 9 * np.asarray(Image.fromarray((rng.random((9, 14)) * 255).astype(np.uint8)).resize((W, H), Image.BICUBIC), np.float32)[..., None] / 255
atlas.place("board", Image.fromarray(np.clip(haze, 0, 255).astype(np.uint8)))

W, H = 1000, 620
yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
bed = 0.0016 * xx + 0.5 * np.sin(xx * 0.0071 + 0.6) * np.cos(yy * 0.0093) + 0.22 * np.sin(xx * 0.019 + yy * 0.013) + 0.0011 * yy
tone = np.dstack([232 - 44 * bed, 240 - 24 * bed, 244 - 12 * bed])
near = np.abs((bed * 11) % 1 - 0.5)
tone = np.where((near < 0.045)[..., None], (112, 134, 150), tone)
chart = Image.fromarray(np.clip(tone, 0, 255).astype(np.uint8)).filter(ImageFilter.SMOOTH)
g = ImageDraw.Draw(chart)
centre = (520, 320)
for r, ink in ((60, (178, 40, 32)), (120, (196, 140, 20)), (230, (40, 120, 70))):
    g.ellipse([centre[0] - r, centre[1] - r, centre[0] + r, centre[1] + r], outline=ink, width=3)
for end in ((40, 90), (960, 560), (820, 20)):
    g.line([centre, end], fill=(178, 40, 128), width=4)
for _ in range(240):
    x, y = rng.integers(24, W - 24), rng.integers(24, H - 24)
    g.text((x, y), str(int(310 + 40 * bed[y, x] + rng.integers(0, 6))), font=font(12, "Regular"), fill=(60, 70, 86), anchor="mm")
g.rectangle([700, 470, 980, 600], fill=(244, 244, 238), outline=(40, 44, 50), width=3)
g.text((840, 500), "FIELD LAYOUT", font=font(24), fill=(24, 28, 32), anchor="mm")
g.text((840, 540), "WELL 34/7-B2   1 : 5000", font=font(17, "Regular"), fill=(24, 28, 32), anchor="mm")
g.rectangle([0, 0, W - 1, H - 1], outline=(60, 62, 70), width=9)
atlas.place("chart", chart)
atlas.save(OUT / "decals.webp", Path(__file__).parent / "control_room_decals.json", len(LABELS))
