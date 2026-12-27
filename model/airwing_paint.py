"""Paints the skins of the carrier's aircraft, tractor and close-in gun: colour (alpha holds 1 - metalness) and relief (normal x, y and roughness).
Run: uv run --no-project --with pillow --with numpy --with scipy airwing_paint.py hornet hawkeye seahawk tractor phalanx cart crane covers"""
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw
from scipy.ndimage import gaussian_filter, map_coordinates, zoom

from airwing_sheets import GAP, SWATCHES, layout, swatch_at

OUT = Path(__file__).parent / "viewer" / "airwing"
UPPER, LOWER, PALE = (0.205, 0.232, 0.250), (0.330, 0.362, 0.372), (0.400, 0.420, 0.412)
FINE = 2


class Sheet:
    """one view of the craft, drawn in metres"""

    def __init__(self, span, scale, rng, base):
        (self.a0, a1), (self.b0, self.b1) = span
        self.scale, self.rng = scale, rng
        self.w, self.h = int((a1 - self.a0) * scale), int((self.b1 - self.b0) * scale)
        self.tone = np.ones((self.h, self.w, 3), np.float32) * np.array(base, np.float32)
        self.height, self.dirt, self.gloss = (np.zeros((self.h, self.w), np.float32) for _ in range(3))
        self.upright = True

    def at(self, a, b):
        return ((a - self.a0) * self.scale, ((self.b1 - b) if self.upright else (b - self.b0)) * self.scale)

    def mask(self, draw, soft=0):
        k = FINE
        image = Image.new("L", (self.w * k, self.h * k))
        draw(ImageDraw.Draw(image), lambda a, b: tuple(k * v for v in self.at(a, b)), self.scale * k)
        out = np.asarray(image.resize((self.w, self.h), Image.BOX), np.float32) / 255
        return gaussian_filter(out, soft * self.scale) if soft else out

    def noise(self, along, across, octaves=4):
        """patches roughly `along` by `across` metres"""
        total, weight = np.zeros((self.h, self.w), np.float32), 0
        for o in range(octaves):
            ny, nx = max(2, int(self.h / self.scale / across * 2 ** o)) + 3, max(2, int(self.w / self.scale / along * 2 ** o)) + 3
            if nx > self.w / 2 or ny > self.h / 2:
                break
            total += zoom(self.rng.random((ny, nx)).astype(np.float32), (self.h / ny, self.w / nx), order=1, grid_mode=True, mode="nearest")[: self.h, : self.w] * 0.55 ** o
            weight += 0.55 ** o
        return total / weight

    def tint(self, mask, colour, amount=1.0):
        m = (mask * amount)[..., None]
        self.tone[:] = self.tone * (1 - m) + np.array(colour, np.float32) * m

    def seams(self, lines, wide=0.006, deep=1.0, dirt=0.30):
        """gaps between panels: a shallow groove, a thin dark line and a little grime beside it"""
        def draw(g, at, k):
            for line in lines:
                g.line([at(*p) for p in line], fill=255, width=max(1, round(wide * k)), joint="curve")
        cut = self.mask(draw)
        self.height -= cut * deep
        self.tone *= (1 - 0.38 * cut)[..., None]
        self.dirt += dirt * np.clip(gaussian_filter(cut, 0.012 * self.scale) * 2.2, 0, 1) * self.noise(0.5, 0.5, 3) * 1.6

    def fasteners(self, lines, pitch=0.045, size=0.0052, off=0.022, raised=False):
        spots = []
        for line in lines:
            for (a0, b0), (a1, b1) in zip(line, line[1:]):
                long = np.hypot(a1 - a0, b1 - b0)
                if long < pitch * 2:
                    continue
                n = int(long / pitch)
                da, db = (a1 - a0) / long, (b1 - b0) / long
                for k in range(n):
                    t = (k + 0.5) / n
                    for side in (-1, 1):
                        spots.append((a0 + (a1 - a0) * t - db * off * side, b0 + (b1 - b0) * t + da * off * side))
        def draw(g, at, k):
            r = size * k
            for a, b in spots:
                x, y = at(a, b)
                g.ellipse([x - r, y - r, x + r, y + r], fill=255)
        dots = self.mask(draw)
        keep = 0.35 + 0.65 * self.noise(0.7, 0.7, 2)
        self.height += dots * (0.7 if raised else -0.35)
        self.tone *= (1 - 0.20 * dots * keep)[..., None]
        return spots

    def hatch(self, a, b, wide, tall, round_by=0.03, tone=0.0, bolts=True):
        def ring(grow):
            def draw(g, at, k):
                x0, y0 = at(a - wide / 2 - grow, b)
                x1 = at(a + wide / 2 + grow, b)[0]
                g.rounded_rectangle([x0, y0 - (tall / 2 + grow) * k, x1, y0 + (tall / 2 + grow) * k], radius=(round_by + grow) * k, fill=255)
            return self.mask(draw)
        inner, outer = ring(0), ring(0.0055)
        gap = outer - inner
        self.height -= gap
        self.tone *= (1 - 0.50 * gap)[..., None]
        self.tone *= (1 + tone * inner)[..., None]
        self.gloss += inner * tone
        self.dirt += 0.35 * np.clip(gaussian_filter(gap, 0.010 * self.scale) * 2, 0, 1) * (1 - inner * 0.6)
        if bolts:
            u, v = wide / 2 - 0.02, tall / 2 - 0.02
            self.fasteners([[(a - u, b - v), (a + u, b - v), (a + u, b + v), (a - u, b + v), (a - u, b - v)]], 0.055, 0.0055, 0.0001)

    def patches(self, count, size=(0.05, 0.35), strength=0.14):
        """brushed and sprayed touch-ups over worn spots, each a slightly different mix of grey"""
        rng = self.rng
        ragged = self.noise(0.10, 0.10, 3)
        for _ in range(count):
            a, b = rng.uniform(self.a0, self.a0 + self.w / self.scale), rng.uniform(self.b0, self.b1)
            wide, tall = np.exp(rng.uniform(np.log(size[0]), np.log(size[1]), 2)) * (1.4, 0.7)
            x, y = self.at(a, b)
            pad = 0.08 * self.scale
            x0, x1 = (int(np.clip(v, 0, self.w)) for v in (x - wide / 2 * self.scale - pad, x + wide / 2 * self.scale + pad))
            y0, y1 = (int(np.clip(v, 0, self.h)) for v in (y - tall / 2 * self.scale - pad, y + tall / 2 * self.scale + pad))
            if x1 - x0 < 4 or y1 - y0 < 4:
                continue
            yy, xx = np.mgrid[y0:y1, x0:x1].astype(np.float32)
            away = np.maximum(np.abs(xx - x) - wide / 2 * self.scale, np.abs(yy - y) - tall / 2 * self.scale) / self.scale
            soft = rng.choice([0.006, 0.02, 0.045])
            m = np.clip(0.5 - (away + 0.05 * (ragged[y0:y1, x0:x1] - 0.5)) / soft, 0, 1) * rng.uniform(0.35, 1)
            self.tone[y0:y1, x0:x1] *= (1 + m * rng.normal(0.01, strength * 0.6))[..., None]
            self.gloss[y0:y1, x0:x1] += m * rng.uniform(-0.10, 0.10)

    def smears(self, spots, reach=(0.08, 0.5), wide=0.008, strength=0.5, down=False):
        """stains drawn out from a spot, aft with the airflow or down with the rain"""
        rng = self.rng
        for a, b in spots:
            x, y = self.at(a, b)
            long, half = rng.uniform(*reach) * self.scale, max(1.0, wide * rng.uniform(0.6, 1.8) * self.scale)
            pad = int(3 * half) + 1
            if down:
                x0, x1, y0, y1 = x - pad, x + pad, y, y + long
            else:
                x0, x1, y0, y1 = x - long, x, y - pad, y + pad
            x0, x1, y0, y1 = int(max(x0, 0)), int(min(x1, self.w)), int(max(y0, 0)), int(min(y1, self.h))
            if x1 - x0 < 2 or y1 - y0 < 2:
                continue
            yy, xx = np.mgrid[y0:y1, x0:x1].astype(np.float32)
            run, off = ((yy - y) / long, xx - x) if down else ((x - xx) / long, yy - y)
            self.dirt[y0:y1, x0:x1] += rng.uniform(0.3, 1) * strength * np.exp(-(off / (half * (1 + 1.2 * run))) ** 2) * np.clip(1 - run, 0, 1) ** 1.6

    def stencils(self, count):
        """blocks of maintenance lettering too small to read from the deck"""
        rng = self.rng
        def draw(g, at, k):
            for _ in range(count):
                a, b = rng.uniform(self.a0, self.a0 + self.w / self.scale), rng.uniform(self.b0, self.b1)
                for row in range(rng.integers(1, 4)):
                    u = a
                    for _ in range(rng.integers(2, 6)):
                        long = rng.uniform(0.012, 0.045)
                        x, y = at(u, b - 0.017 * row)
                        for i in range(int(long / 0.0075)):
                            q = x + i * 0.0075 * k
                            g.rectangle([q, y - 0.0050 * k, q + 0.0042 * k, y + 0.0050 * k], fill=int(rng.uniform(120, 255)))
                        u += long + 0.012
        self.tone *= (1 - 0.42 * self.mask(draw))[..., None]

    def weather(self, mottle=0.07, streaks=0.30, salt=0.12):
        rng = self.rng
        broad, fine = self.noise(1.6, 0.9, 5), self.noise(0.05, 0.05, 2)
        drawn = self.noise(0.9, 0.035, 3) if not self.upright else 0.55 * self.noise(0.9, 0.035, 3) + 0.45 * self.noise(0.045, 0.7, 3)
        self.tone *= (1 + mottle * (broad - 0.5) * 2 + 0.03 * (fine - 0.5))[..., None]
        self.dirt += streaks * np.clip(drawn * 2.4 - 1.25, 0, 1) * np.clip(broad * 2 - 0.55, 0, 1)
        self.tint(np.clip(self.noise(0.35, 0.35, 5) * 2.6 - 1.62, 0, 1), (0.46, 0.48, 0.48), salt)
        self.height += 0.05 * fine
        self.dirt = np.clip(self.dirt, 0, 1)
        self.tint(self.dirt, (0.060, 0.058, 0.055), 0.62)
        self.gloss += 0.22 * self.dirt + 0.10 * (broad - 0.5)

    def chips(self, line, spread=0.02, count=300, colour=(0.52, 0.53, 0.52), strength=0.8):
        rng = self.rng
        def draw(g, at, k):
            for _ in range(count):
                i = rng.integers(0, len(line) - 1)
                t = rng.random()
                a, b = (line[i][j] * (1 - t) + line[i + 1][j] * t for j in (0, 1))
                x, y = at(a + rng.exponential(spread) * rng.choice([-1, 1]), b + rng.normal(0, spread * 0.4))
                r = rng.exponential(0.0035) * k + 0.6
                g.polygon([(x + r * rng.uniform(0.5, 1.5) * np.cos(q), y + r * rng.uniform(0.5, 1.5) * np.sin(q)) for q in np.linspace(0, 6.28, 7)[:-1]], fill=255)
        self.tint(self.mask(draw), colour, strength)


def frames(rng, xs, low, high, splits, skip=0.36):
    """panel edges: hoops at each frame joined by stringers that change level from bay to bay"""
    lines = []
    for x in xs:
        lines.append([(x, low), (x, high)])
    for a, b in zip(xs, xs[1:]):
        for y in splits:
            if rng.random() > skip:
                y1 = y + rng.normal(0, 0.035)
                lines.append([(a, y1), (b, y1)])
        if rng.random() < 0.6:
            m = (a + b) / 2 + rng.normal(0, 0.05)
            y0 = rng.integers(0, max(1, len(splits) - 1))
            lines.append([(m, splits[y0]), (m, splits[min(y0 + 1, len(splits) - 1)])])
    return lines


def panel(lead0, trail0, lead1, trail1, spars, ribs):
    mix = lambda p, q, t: tuple(p[i] * (1 - t) + q[i] * t for i in (0, 1))
    lines = [[mix(mix(lead0, trail0, s), mix(lead1, trail1, s), t) for t in np.linspace(0, 1, 9)] for s in spars]
    for t, s0, s1 in ribs:
        a, b = mix(lead0, lead1, t), mix(trail0, trail1, t)
        lines.append([mix(a, b, s0), mix(a, b, s1)])
    return lines


def ribbed(rng, count, spars):
    return [(t, s0, s1) for s0, s1 in zip(spars, spars[1:]) for t in np.clip(np.linspace(0.06, 0.94, count) + rng.normal(0, 0.012, count), 0.02, 0.98) if rng.random() > 0.28]


def hornet(s, rng):
    side, top, bottom = s["side"], s["top"], s["bottom"]
    spine = side.mask(lambda g, at, k: g.polygon([at(*p) for p in ((9.4, 1.99), (8.5, 2.10), (7.8, 2.22), (7.0, 2.33), (6.2, 2.44), (5.0, 2.55), (1.2, 2.60), (-3.0, 2.56), (-7.6, 2.46), (-7.6, 2.98), (-2.6, 3.05), (2.0, 3.6), (9.4, 3.6))], fill=255), 0.012)
    side.tint(spine, UPPER)
    xs = [7.35, 6.72, 6.02, 5.3, 4.62, 3.86, 3.1, 2.42, 1.7, 0.92, 0.1, -0.75, -1.6, -2.5, -3.4, -4.3, -5.2, -6.05, -6.9]
    body = frames(rng, xs, 1.45, 3.05, (1.62, 1.86, 2.12, 2.36, 2.58))
    fin = panel((-2.95, 2.80), (-6.05, 2.60), (-5.30, 5.02), (-6.75, 4.95), (0.14, 0.32, 0.50, 0.66), ribbed(rng, 6, (0, 0.14, 0.32, 0.50, 0.66)))
    side.seams(body + fin)
    dots = side.fasteners(body[::2] + fin)
    side.tint(side.mask(lambda g, at, k: g.polygon([at(*p) for p in ((9.4, 1.0), (7.35, 1.0), (7.35, 3.2), (9.4, 3.2))], fill=255)), (0.262, 0.285, 0.296), 0.75)
    for sheet in (top, bottom):
        sheet.tint(sheet.mask(lambda g, at, k: g.rectangle([*sorted((at(7.35, 0)[0], at(9.4, 0)[0]))[:1], 0, at(9.4, 0)[0], sheet.h * k], fill=255)), (0.262, 0.285, 0.296), 0.75)
    for a, b, w, h in ((6.38, 2.02, 0.42, 0.26), (5.66, 1.98, 0.40, 0.30), (4.95, 2.02, 0.36, 0.24), (4.24, 1.90, 0.50, 0.28), (3.48, 2.30, 0.30, 0.18), (2.06, 1.72, 0.46, 0.24), (1.3, 2.16, 0.40, 0.26), (0.5, 1.74, 0.52, 0.30), (-0.3, 2.18, 0.46, 0.24), (-1.15, 1.76, 0.44, 0.30), (-2.05, 2.02, 0.56, 0.36), (-2.95, 1.78, 0.44, 0.24), (-3.85, 2.16, 0.52, 0.34), (-4.75, 1.86, 0.48, 0.28), (-5.62, 2.20, 0.44, 0.30), (-6.4, 1.98, 0.34, 0.22), (-5.0, 3.35, 0.34, 0.22), (-5.55, 4.0, 0.26, 0.18)):
        side.hatch(a, b, w, h, 0.035, rng.normal(0.01, 0.05))
    for a, b in ((6.0, 2.34), (2.8, 2.05), (-0.75, 1.92), (-3.4, 2.4), (4.6, 2.30)):
        side.hatch(a, b, 0.13, 0.13, 0.064, 0.05)
    side.tint(side.mask(lambda g, at, k: [g.rectangle([*at(4.95 + 0.05 * i, 2.52), *at(4.975 + 0.05 * i, 2.47)], fill=255) for i in range(3)]), (0.40, 0.29, 0.05), 0.6)
    side.tint(side.mask(lambda g, at, k: g.polygon([at(*p) for p in ((4.62, 2.66), (4.42, 2.66), (4.52, 2.49))], fill=255)), (0.42, 0.055, 0.040), 0.85)
    side.tint(side.mask(lambda g, at, k: g.polygon([at(*p) for p in ((4.575, 2.635), (4.465, 2.635), (4.52, 2.545))], fill=255)), (0.55, 0.55, 0.53), 0.85)
    side.smears([dots[i] for i in rng.integers(0, len(dots), 420)], (0.05, 0.32), 0.006, 0.26)
    side.smears([(rng.uniform(-6.5, 3), rng.uniform(1.5, 2.5)) for _ in range(90)], (0.12, 0.5), 0.010, 0.34, down=True)
    side.dirt += 0.55 * side.mask(lambda g, at, k: g.polygon([at(*p) for p in ((-5.9, 1.6), (-7.2, 1.6), (-7.2, 2.95), (-5.9, 2.75))], fill=255), 0.28)
    side.dirt += 0.35 * side.mask(lambda g, at, k: g.polygon([at(*p) for p in ((-0.2, 1.45), (-3.4, 1.45), (-3.0, 1.75), (-0.1, 1.72))], fill=255), 0.10)
    side.patches(520)

    root, fold, tip = 1.42, 4.52, 6.38
    for sheet, tone in ((top, UPPER), (bottom, LOWER)):
        sheet.tint(np.ones((sheet.h, sheet.w), np.float32), tone)
        spars = (0.13, 0.27, 0.42, 0.58, 0.735)
        inner = ((1.42, root), (-3.72, root), (-0.62, fold), (-3.46, fold))
        outer = ((-0.36, fold), (-3.46, fold), (-1.70, tip), (-3.32, tip))
        tail = ((-5.85, 1.22), (-8.10, 1.24), (-7.82, 3.52), (-9.12, 3.52))
        wing = panel(*inner, spars, ribbed(rng, 6, spars)) + panel(*outer, spars, ribbed(rng, 4, spars)) + panel(*tail, (0.12, 0.40, 0.66), ribbed(rng, 5, (0.12, 0.40, 0.66)))
        body = frames(rng, [7.35, 6.6, 5.7, 4.7, 3.7, 2.9, 2.0, 1.0, 0.0, -1.0, -2.0, -3.0, -4.0, -5.0, -6.0, -6.9], 0, 1.38, (0.30, 0.58, 0.86, 1.14))
        lex = [[(5.6, 0.62), (1.4, 1.46)], [(3.4, 0.9), (3.4, 1.3)], [(2.4, 0.9), (2.4, 1.42)], [(1.4, 0.9), (1.4, 1.62)]]
        sheet.seams(wing + body + lex)
        dots = sheet.fasteners(wing + body[::2] + lex)
        for _ in range(26):
            t, u = rng.uniform(0.08, 0.92), rng.uniform(0.2, 0.66)
            p = [(1 - t) * ((1 - u) * inner[0][i] + u * inner[1][i]) + t * ((1 - u) * inner[2][i] + u * inner[3][i]) for i in (0, 1)]
            sheet.hatch(*p, rng.uniform(0.12, 0.36), rng.uniform(0.10, 0.22), 0.03, rng.normal(0, 0.05))
        for _ in range(22):
            sheet.hatch(rng.uniform(-6.6, 6.8), rng.uniform(0.15, 1.2), rng.uniform(0.16, 0.42), rng.uniform(0.12, 0.26), 0.03, rng.normal(0, 0.05))
        sheet.smears([dots[i] for i in rng.integers(0, len(dots), 900)], (0.06, 0.45), 0.007, 0.30)
        hinge = [((1 - t) * -2.36 + t * -2.70, (1 - t) * root + t * fold) for t in rng.random(70)]
        sheet.smears(hinge, (0.10, 0.6), 0.011, 0.5)
        sheet.patches(700)
        for a, b in ((inner[0], inner[2]), (outer[0], outer[2]), (tail[0], tail[2])):
            sheet.chips([a, b], 0.022, 130, (0.40, 0.42, 0.42), 0.6)
        sheet.dirt += 0.5 * sheet.mask(lambda g, at, k: g.polygon([at(*p) for p in ((-5.8, 0), (-7.4, 0), (-7.4, 1.2), (-5.8, 1.1))], fill=255), 0.30)
    walk = top.mask(lambda g, at, k: g.polygon([at(*p) for p in ((4.9, 0.55), (1.3, 1.36), (-1.4, 1.40), (-1.4, 0.75), (1.0, 0.62), (4.9, 0.48))], fill=255), 0.10)
    top.dirt += 0.75 * walk * np.clip(top.noise(0.22, 0.14, 4) * 2.2 - 0.62, 0, 1)
    top.tint(top.mask(lambda g, at, k: g.line([at(*p) for p in ((4.8, 0.88), (1.3, 1.56), (-1.55, 1.62), (-1.55, 1.42))], fill=255, width=round(0.018 * k))), (0.10, 0.11, 0.12), 0.7)
    bottom.dirt += 0.45 * bottom.mask(lambda g, at, k: g.polygon([at(*p) for p in ((1.2, 0), (-4.5, 0), (-4.5, 1.1), (1.2, 1.1))], fill=255), 0.35) * bottom.noise(0.6, 0.16, 4) * 1.6
    for sheet in s.values():
        sheet.stencils(110)
        sheet.weather()


def hawkeye(s, rng):
    side, top, bottom, front, dome = (s[k] for k in ("side", "top", "bottom", "front", "dome"))
    for sheet in s.values():
        sheet.tint(np.ones((sheet.h, sheet.w), np.float32), PALE)
    top.tint(top.mask(lambda g, at, k: g.polygon([at(*p) for p in ((8.62, 0), (8.62, 0.16), (8.35, 0.34), (7.9, 0.46), (7.2, 0.52), (7.0, 0))], fill=255), 0.004), (0.035, 0.036, 0.038))
    body = frames(rng, [8.2, 7.6, 6.9, 6.3, 5.45, 4.45, 3.6, 2.8, 1.9, 1.0, 0.1, -0.8, -1.7, -2.6, -3.5, -4.5, -5.5, -6.5, -7.5], 1.2, 3.9, (1.5, 1.85, 2.2, 2.55, 2.9, 3.25))
    wing = panel((1.25, 2.02), (1.25, 4.46), (-7.35, 3.02), (-7.35, 4.40), (0.12, 0.30, 0.50, 0.70), ribbed(rng, 11, (0.12, 0.30, 0.50, 0.70)))
    side.seams(body + wing)
    dots = side.fasteners(body[::2] + wing, 0.055, 0.006)
    red = lambda g, at, k: g.rectangle([*at(4.71, 4.1), *at(4.81, 1.0)], fill=255)
    side.tint(side.mask(red), (0.40, 0.030, 0.022), 0.9)
    for a, b, w, h in ((3.2, 2.0, 0.6, 0.4), (2.1, 1.86, 0.5, 0.34), (0.9, 2.1, 0.6, 0.4), (-0.4, 1.9, 0.5, 0.36), (-2.1, 2.2, 0.6, 0.4), (7.2, 1.9, 0.5, 0.4), (3.3, 3.1, 0.62, 0.42), (1.5, 3.15, 0.7, 0.44), (0.2, 3.2, 0.5, 0.34), (6.2, 1.72, 0.44, 0.3)):
        side.hatch(a, b, w, h, 0.05, rng.normal(0, 0.05))
    side.smears([dots[i] for i in rng.integers(0, len(dots), 500)], (0.06, 0.4), 0.008, 0.28)
    side.smears([(rng.uniform(-6, 6), rng.uniform(1.6, 3.6)) for _ in range(140)], (0.15, 0.7), 0.011, 0.34, down=True)
    side.dirt += 0.75 * side.mask(lambda g, at, k: g.polygon([at(*p) for p in ((-1.8, 3.6), (-6.5, 3.75), (-6.5, 3.1), (-1.8, 3.1))], fill=255), 0.16) * side.noise(0.9, 0.12, 4) * 1.6
    side.patches(420, (0.06, 0.5))
    for sheet in (top, bottom):
        spars = (0.13, 0.32, 0.52, 0.70)
        wing = panel((1.72, 0), (-1.72, 0), (1.55, 3.95), (-1.62, 3.95), spars, ribbed(rng, 7, spars)) + panel((-6.75, 0), (-8.45, 0), (-7.15, 3.86), (-8.50, 3.86), (0.16, 0.44, 0.68), ribbed(rng, 7, (0.16, 0.44, 0.68)))
        body = frames(rng, [8.2, 7.2, 6.3, 5.3, 4.3, 3.3, 2.4, -2.2, -3.2, -4.2, -5.2, -6.2], 0, 1.05, (0.32, 0.62, 0.9))
        sheet.seams(wing + body)
        dots = sheet.fasteners(wing + body[::2], 0.055, 0.006)
        sheet.smears([dots[i] for i in rng.integers(0, len(dots), 600)], (0.06, 0.45), 0.008, 0.32)
        sheet.patches(340, (0.06, 0.45))
    ribs = [[(-4, b), (4, b)] for b in np.arange(0.42, 3.6, 0.56)]
    hoops = [[(r * np.cos(t), r * np.sin(t)) for t in np.linspace(0, np.pi, 80)] for r in (0.5, 3.36)]
    dome.seams(ribs + hoops + [[(x, 0), (x, 3.6)] for x in (-1.1, 1.1)], 0.008)
    dome.fasteners(ribs + hoops, 0.07, 0.007)
    dome.patches(150, (0.08, 0.5))
    front.patches(60)
    for sheet in s.values():
        sheet.stencils(70)
        sheet.weather(0.06, 0.28)


def seahawk(s, rng):
    side, top, bottom, front = (s[k] for k in ("side", "top", "bottom", "front"))
    side.tint(side.mask(lambda g, at, k: g.polygon([at(*p) for p in ((5.4, 1.58), (4.4, 1.62), (4.15, 1.74), (3.75, 1.90), (3.25, 2.10), (2.6, 2.24), (-2.4, 2.24), (-4.6, 2.32), (-10.6, 2.62), (-10.6, 5.2), (5.4, 5.2))], fill=255), 0.03), UPPER)
    top.tint(np.ones((top.h, top.w), np.float32), UPPER)
    body = frames(rng, [4.1, 3.55, 2.98, 2.05, 1.0, 0.0, -0.75, -1.5, -2.2, -2.95, -3.7, -4.5, -5.3, -6.1, -6.9, -7.7], 0.85, 3.4, (1.1, 1.4, 1.72, 2.08, 2.42, 2.72, 3.05))
    fin = panel((-7.75, 2.55), (-9.35, 2.50), (-9.35, 4.55), (-10.12, 4.50), (0.16, 0.46, 0.74), ribbed(rng, 6, (0.16, 0.46, 0.74)))
    side.seams(body + fin)
    dots = side.fasteners(body + fin, 0.042, 0.0062, raised=True)
    for a, b, w, h in ((2.6, 1.25, 0.5, 0.3), (-0.5, 1.4, 0.5, 0.36), (-1.9, 1.35, 0.5, 0.4), (-2.6, 2.3, 0.44, 0.34), (-3.4, 2.3, 0.5, 0.3), (-4.9, 2.2, 0.44, 0.24), (-6.4, 2.45, 0.4, 0.22), (0.4, 2.98, 0.66, 0.32), (-0.8, 2.95, 0.6, 0.32), (-1.8, 2.92, 0.5, 0.3), (3.3, 1.8, 0.24, 0.16)):
        side.hatch(a, b, w, h, 0.035, rng.normal(0, 0.05))
    side.smears([dots[i] for i in rng.integers(0, len(dots), 420)], (0.05, 0.3), 0.007, 0.28)
    side.smears([(rng.uniform(-7, 4), rng.uniform(1.1, 3.0)) for _ in range(170)], (0.12, 0.6), 0.010, 0.38, down=True)
    side.dirt += 0.95 * side.mask(lambda g, at, k: g.polygon([at(*p) for p in ((-2.3, 3.1), (-4.0, 3.05), (-7.4, 2.95), (-7.4, 2.35), (-4.4, 2.2), (-2.6, 2.6))], fill=255), 0.26) * np.clip(side.noise(1.4, 0.22, 4) * 1.9 - 0.25, 0, 1)
    side.patches(460)
    for sheet in (top, bottom):
        body = frames(rng, [4.0, 3.0, 2.0, 1.0, 0.0, -1.0, -2.0, -3.0, -4.0, -5.0, -6.0, -7.0], 0, 1.1, (0.28, 0.56, 0.84))
        tail = panel((-8.10, 0.1), (-9.20, 0.1), (-8.20, 2.18), (-9.16, 2.18), (0.2, 0.6), ribbed(rng, 5, (0, 0.2, 0.6, 1)))
        sheet.seams(body + tail)
        dots = sheet.fasteners(body + tail, 0.042, 0.0062, raised=True)
        for _ in range(16):
            sheet.hatch(rng.uniform(-3, 2.4), rng.uniform(0.15, 0.9), rng.uniform(0.2, 0.5), rng.uniform(0.14, 0.3), 0.03, rng.normal(0, 0.05))
        sheet.smears([dots[i] for i in rng.integers(0, len(dots), 400)], (0.06, 0.4), 0.008, 0.32)
        sheet.patches(240)
    top.dirt += 0.7 * top.mask(lambda g, at, k: g.polygon([at(*p) for p in ((-2.2, 0), (-7.5, 0), (-7.5, 0.4), (-2.2, 1.2))], fill=255), 0.25) * top.noise(1.2, 0.2, 4) * 1.5
    front.tint(front.mask(lambda g, at, k: g.rectangle([*at(0, 5.2), *at(2.4, 1.61)], fill=255), 0.02), UPPER)
    front.patches(40)
    for sheet in s.values():
        sheet.stencils(60)
        sheet.weather(0.07, 0.32)


def tractor(s, rng):
    side, top, bottom, front = (s[k] for k in ("side", "top", "bottom", "front"))
    white, black, rust = (0.640, 0.640, 0.610), (0.040, 0.040, 0.040), (0.120, 0.045, 0.018)
    for sheet in s.values():
        sheet.tint(np.ones((sheet.h, sheet.w), np.float32), white)
    treads = ((0.27, 2.07, 0.80), (-2.13, -0.57, 0.88), (-0.54, 0.30, 0.90))
    pads = top.mask(lambda g, at, k: [g.rectangle([*at(x0, 0), *at(x1, z)], fill=255) for x0, x1, z in treads])
    bonnet = side.mask(lambda g, at, k: [g.rectangle([*at(0.28, 1.6), *at(2.06, 1.03)], fill=255), g.rectangle([*at(-2.12, 1.6), *at(-0.56, 1.104)], fill=255)])
    for sheet, dark in ((top, pads), (side, bonnet)):
        grit = gaussian_filter(rng.random((sheet.h, sheet.w)).astype(np.float32), 0.8)
        grit = (grit - grit.mean()) / grit.std()
        trodden = np.clip(sheet.noise(0.30, 0.22, 4) * 2.6 - 1.0, 0, 1)
        sheet.tint(dark, (0.034, 0.034, 0.035))
        sheet.tint(dark * trodden, (0.120, 0.116, 0.108), 0.62)
        sheet.tone *= (1 + 0.16 * dark * grit)[..., None]
        sheet.height += 0.55 * dark * grit
        sheet.gloss += 0.30 * dark * (1 - 0.6 * trodden)
    top.seams([[(1.22, 0), (1.22, 0.78)], [(0.62, 0), (0.62, 0.78)], [(-1.35, 0), (-1.35, 0.86)]], 0.006, dirt=0)
    top.fasteners([[(2.0, 0.76), (0.32, 0.76)], [(-0.62, 0.84), (-2.08, 0.84)], [(1.22, 0.04), (1.22, 0.74)]], 0.12, 0.008, 0.02, raised=True)
    def chevrons(g, at, k):
        for i in range(-3, 14):
            u = i * 0.17
            g.polygon([at(u, 0.20), at(u + 0.085, 0.20), at(u + 0.085 + 0.18, 0.50), at(u + 0.18, 0.50)], fill=255)
    front.tint(front.mask(chevrons) * front.mask(lambda g, at, k: g.rectangle([*at(0, 0.485), *at(1.1, 0.215)], fill=255)), black)
    side.seams([[(1.98, 0.99), (0.36, 1.02)], [(0.62, 0.46), (0.62, 1.0)], [(-0.58, 0.42), (-0.58, 1.08)]], 0.005)
    side.fasteners([[(1.95, 0.94), (0.40, 0.96)], [(-0.62, 1.04), (-2.1, 1.04)]], 0.13, 0.008, 0.0001, raised=True)
    side.tint(side.mask(lambda g, at, k: g.rectangle([*at(-2.4, 0.44), *at(2.4, 0.405)], fill=255)), (0.42, 0.29, 0.03), 0.75)
    for sheet in (side, front):
        low = np.linspace(1.6, 0, sheet.h, dtype=np.float32)[:, None] * np.ones((1, sheet.w), np.float32)
        spatter = sheet.noise(0.10, 0.10, 5)
        sheet.dirt += np.clip((0.86 - low) * 1.5, 0, 1) * np.clip(spatter * 2.3 - 0.72, 0, 1)
        sheet.smears([(rng.uniform(-2.3, 2.3), rng.uniform(0.6, 1.1)) for _ in range(150)], (0.06, 0.4), 0.006, 0.42, down=True)
        worn = np.clip(sheet.noise(0.05, 0.05, 4) * 7 - 5.15, 0, 1) * np.clip(sheet.noise(0.6, 0.5, 3) * 3 - 1.1, 0, 1)
        sheet.tint(worn, rust, 0.85)
        sheet.height -= 0.6 * worn
        sheet.patches(70, (0.04, 0.25), 0.10)
    side.chips([(1.98, 0.99), (0.36, 1.02)], 0.03, 160, rust)
    side.chips([(-0.52, 1.09), (-2.14, 1.09)], 0.03, 200, rust)
    side.chips([(0.32, 0.5), (0.32, 0.98)], 0.012, 90, rust)
    front.chips([(0, 0.5), (0.95, 0.5)], 0.03, 160, rust)
    front.chips([(0, 0.21), (0.95, 0.21)], 0.03, 160, rust)
    top.patches(60)
    for sheet in s.values():
        sheet.weather(0.05, 0.38 if sheet.upright else 0.0, 0)


def yellow_gear(s, rng):
    paintwork, rust, black = (0.560, 0.350, 0.022), (0.110, 0.042, 0.016), (0.040, 0.040, 0.040)
    for name, sheet in s.items():
        sheet.tint(np.ones((sheet.h, sheet.w), np.float32), paintwork)
        fade = np.clip(sheet.noise(0.8, 0.6, 4) * 2.2 - 0.8, 0, 1)
        sheet.tint(fade, (0.600, 0.430, 0.090), 0.35)
        worn = np.clip(sheet.noise(0.06, 0.06, 4) * 7 - 4.95, 0, 1) * np.clip(sheet.noise(0.6, 0.5, 3) * 3 - 1.05, 0, 1)
        sheet.tint(worn, rust, 0.9)
        sheet.height -= 0.6 * worn
        sheet.patches(90, (0.05, 0.35), 0.12)
        if sheet.upright:
            sheet.smears([(rng.uniform(sheet.a0, sheet.a0 + sheet.w / sheet.scale), rng.uniform(0.4, 3.0)) for _ in range(260)], (0.08, 0.6), 0.008, 0.45, down=True)
            low = np.linspace(sheet.b1, 0, sheet.h, dtype=np.float32)[:, None]
            sheet.dirt += np.clip((1.1 - low) * 1.1, 0, 1) * np.clip(sheet.noise(0.14, 0.14, 5) * 2.2 - 0.75, 0, 1)


def cart(s, rng):
    yellow_gear(s, rng)
    s["top"].chips([(-1.28, 0.42), (1.28, 0.42)], 0.03, 260, (0.13, 0.11, 0.10))
    s["side"].chips([(-1.28, 0.50), (1.28, 0.50)], 0.03, 260, (0.13, 0.11, 0.10))
    for sheet in s.values():
        sheet.weather(0.05, 0.4, 0)


def crane(s, rng):
    yellow_gear(s, rng)
    side, front = s["side"], s["front"]
    def stripes(g, at, k):
        for i in range(-3, 14):
            u = i * 0.30
            g.polygon([at(u, 0.6), at(u + 0.15, 0.6), at(u + 0.15 + 0.5, 1.1), at(u + 0.5, 1.1)], fill=255)
    front.tint(front.mask(stripes) * front.mask(lambda g, at, k: g.rectangle([*at(0, 1.05), *at(1.7, 0.67)], fill=255)), (0.040, 0.040, 0.040))
    side.fasteners([[(-3.8, 2.66), (-0.7, 2.66)], [(-3.8, 1.58), (-0.7, 1.58)], [(-1.7, 1.50), (1.7, 1.50)]], 0.14, 0.012, 0.0001, raised=True)
    for y in (1.54, 2.70, 0.78):
        side.chips([(-3.9, y), (1.7, y)], 0.03, 260, (0.11, 0.042, 0.016))
    for sheet in s.values():
        sheet.weather(0.05, 0.4, 0)


def phalanx(s, rng):
    side, top, bottom, front = (s[k] for k in ("side", "top", "bottom", "front"))
    haze, white, rust = (0.300, 0.325, 0.340), (0.600, 0.605, 0.585), (0.150, 0.055, 0.020)
    for sheet in s.values():
        sheet.tint(np.ones((sheet.h, sheet.w), np.float32), haze)
    side.tint(side.mask(lambda g, at, k: g.polygon([at(*p) for p in ((-1.9, 1.84), (2.9, 2.59), (2.9, 4.9), (-1.9, 4.9))], fill=255)), white)
    front.tint(front.mask(lambda g, at, k: g.rectangle([*at(0, 4.9), *at(1.5, 2.14)], fill=255)), white)
    top.tint(np.ones((top.h, top.w), np.float32), (0.42, 0.44, 0.44))
    tilt = lambda y: [(-1.0, y - 0.17), (1.0, y + 0.146)]
    side.seams([tilt(3.05), tilt(3.55), [(-0.32, 2.2), (-0.50, 3.4)]], 0.006)
    side.fasteners([tilt(3.55)], 0.09, 0.008, 0.02)
    front.seams([[(0, 2.94), (1.5, 2.94)]], 0.006)
    side.hatch(-0.22, 2.66, 0.34, 0.28, 0.03, 0.02)
    side.hatch(0.16, 1.24, 0.26, 0.22, 0.03, 0.02)
    front.hatch(0.0, 2.6, 0.4, 0.3, 0.03, 0.02)
    for sheet in (side, front):
        sheet.smears([(rng.uniform(-1.3, 1.3), rng.uniform(0.5, 4.0)) for _ in range(260)], (0.08, 0.7), 0.006, 0.40, down=True)
        worn = np.clip(sheet.noise(0.05, 0.05, 4) * 7 - 5.3, 0, 1) * np.clip(sheet.noise(0.5, 0.5, 3) * 3 - 1.3, 0, 1)
        sheet.tint(worn, rust, 0.8)
        sheet.patches(90, (0.05, 0.3))
        for y in (0.06, 0.62, 0.99):
            sheet.chips([(-1.1, y), (1.1, y)], 0.03, 130, rust)
    for sheet in s.values():
        sheet.stencils(14)
        sheet.weather(0.05, 0.34, 0.05)


def covers(s, rng):
    cloth = (0.300, 0.026, 0.018)
    for name, sheet in s.items():
        sheet.tint(np.ones((sheet.h, sheet.w), np.float32), cloth)
        sheet.tint(np.clip(sheet.noise(0.5, 0.35, 4) * 2.6 - 0.95, 0, 1), (0.40, 0.085, 0.060), 0.55)
        yy, xx = np.mgrid[0:sheet.h, 0:sheet.w]
        weave = ((xx + yy) % 4 < 2).astype(np.float32)
        sheet.height += 0.16 * weave + 0.9 * sheet.noise(0.10, 0.10, 3)
        sheet.tone *= (0.95 + 0.07 * weave)[..., None]
        sheet.gloss += 0.30
        sheet.smears([(rng.uniform(sheet.a0, 1.6), rng.uniform(0.1, 2.5)) for _ in range(70)], (0.08, 0.4), 0.010, 0.35, down=True)
    front = s["front"]
    ring = lambda r: [(0.68 + r * np.cos(t), 0.80 + r * np.sin(t)) for t in np.linspace(0, 2 * np.pi, 73)]
    front.seams([ring(0.405), ring(0.417), [(0.92, 1.48), (1.54, 1.48), (1.54, 2.42), (0.92, 2.42), (0.92, 1.48)]], 0.004, 1.0, 0.5)
    front.tint(front.mask(lambda g, at, k: g.ellipse([*at(0.36, 0.65), *at(0.98, 0.37)], fill=255), 0.09), (0.045, 0.035, 0.032), 0.5)
    for sheet in s.values():
        sheet.weather(0.10, 0.35, 0.10)


def slope(height, strength):
    dx, dy = (np.roll(height, -1, 1) - np.roll(height, 1, 1)) * strength, (np.roll(height, -1, 0) - np.roll(height, 1, 0)) * strength
    n = np.dstack([-dx, dy, np.ones_like(dx)])
    return n / np.linalg.norm(n, axis=2, keepdims=True) * 0.5 + 0.5


def encoded(linear):
    linear = np.clip(linear, 0, 1)
    return np.where(linear < 0.0031308, linear * 12.92, 1.055 * linear ** (1 / 2.4) - 0.055)


def paint(kind):
    size, scale, placed, sheets = layout(kind)
    rng = np.random.default_rng(list(SWATCHES).index("tyre") + len(kind) * 17)
    drawn = {name: Sheet(span, scale, rng, LOWER) for name, span in sheets.items()}
    for name, sheet in drawn.items():
        sheet.upright = name in ("side", "front")
    globals()[kind](drawn, rng)
    colour, relief = np.ones((size, size, 4), np.float32) * 0.3, np.ones((size, size, 3), np.float32) * 0.5
    colour[..., 3] = 1
    for name, (x, y) in placed.items():
        sheet = drawn[name]
        pad = GAP // 2
        there = (slice(y - pad, y + sheet.h + pad), slice(x - pad, x + sheet.w + pad))
        spread = lambda m: np.pad(m, ((pad, pad), (pad, pad)) + ((0, 0),) * (m.ndim - 2), mode="edge")
        colour[there][..., :3] = spread(sheet.tone)[: colour[there].shape[0], : colour[there].shape[1]]
        n = slope(sheet.height, 0.55)
        n[..., 2] = np.clip(0.50 + sheet.gloss, 0.22, 0.95)
        relief[there] = spread(n)[: relief[there].shape[0], : relief[there].shape[1]]
    tile = int(min(64, size / len(SWATCHES)))
    grain = gaussian_filter(rng.random((tile, tile)), 1.5)
    grain = (grain - grain.mean()) / grain.std()
    for name, (tone, rough, metal) in SWATCHES.items():
        x = int(swatch_at(name, size) - tile / 2)
        cell = (slice(0, tile), slice(x, x + tile))
        colour[cell][..., :3], colour[cell][..., 3] = np.array(tone), 1 - metal
        relief[cell] = (0.5, 0.5, rough)
    colour[..., :3] = encoded(colour[..., :3])
    OUT.mkdir(exist_ok=True)
    for suffix, pixels in (("colour", colour), ("relief", relief)):
        image = Image.fromarray((np.clip(pixels, 0, 1) * 255 + 0.5).astype(np.uint8))
        image.save(OUT / f"{kind}-{suffix}.webp", quality=95, method=5, exact=True)
        image.resize((size // 2, size // 2), Image.LANCZOS if suffix == "relief" else Image.BOX).save(OUT / f"{kind}-{suffix}-half.webp", quality=93, method=5, exact=True)
    print(kind, "painted")


for kind in sys.argv[1:]:
    paint(kind)
