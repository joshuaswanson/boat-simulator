"""A sheet of labels, papers and dials for a room's fittings, with where each one lies."""
import json

import numpy as np
from PIL import Image, ImageDraw, ImageFont

ATLAS = 2048
fonts = {w: next(i for i in range(12) if ImageFont.truetype("/System/Library/Fonts/HelveticaNeue.ttc", 10, index=i).getname()[1] == w) for w in ("Regular", "Bold", "Condensed Bold")}
font = lambda size, weight="Bold": ImageFont.truetype("/System/Library/Fonts/HelveticaNeue.ttc", int(size), index=fonts[weight])


class Atlas:
    def __init__(self, rng):
        self.rng, self.sheet = rng, Image.new("RGB", (ATLAS, ATLAS), (128, 128, 128))
        self.where, self.cursor = {}, [6, 6, 0]

    def place(self, name, picture):
        w, h = picture.size
        if self.cursor[0] + w + 6 > ATLAS:
            self.cursor[:] = [6, self.cursor[1] + self.cursor[2] + 8, 0]
        self.sheet.paste(picture, (self.cursor[0], self.cursor[1]))
        self.where[name] = [self.cursor[0] / ATLAS, 1 - (self.cursor[1] + h) / ATLAS, (self.cursor[0] + w) / ATLAS, 1 - self.cursor[1] / ATLAS]
        self.cursor[0] += w + 8
        self.cursor[2] = max(self.cursor[2], h)

    def engraved(self, name, text, back=(18, 18, 19), ink=(226, 226, 220), size=26):
        lines = text.split("\n")
        f = font(size, "Condensed Bold")
        w, h = int(max(f.getlength(t) for t in lines)) + 28, int(len(lines) * size * 1.12) + 16
        p = Image.new("RGB", (w, h), back)
        g = ImageDraw.Draw(p)
        for i, t in enumerate(lines):
            g.text((w / 2, 8 + size * 1.12 * (i + 0.5)), t, font=f, fill=ink, anchor="mm")
        self.place(name, p)

    def paper(self, name, w, h, title, rows, columns=4, tint=(232, 230, 220)):
        p = Image.new("RGB", (w, h), tint)
        g = ImageDraw.Draw(p)
        g.text((w / 2, h * 0.055), title, font=font(h * 0.036), fill=(25, 25, 28), anchor="mm")
        top = h * 0.11
        for r in range(rows + 1):
            yy = top + (h * 0.84) * r / rows
            g.line([(w * 0.06, yy), (w * 0.94, yy)], fill=(90, 92, 96), width=2)
            if r == rows:
                continue
            for c in range(columns):
                xx = w * (0.075 + 0.88 * c / columns)
                if self.rng.random() < 0.84:
                    g.text((xx, yy + h * 0.42 / rows), "".join(self.rng.choice(list("ABCDEFGHIKLMNOPRSTUVW 0123456789"), self.rng.integers(3, 9))), font=font(min(h * 0.44 / rows, 17), "Regular"), fill=(40, 42, 52) if self.rng.random() < 0.8 else (30, 50, 130), anchor="lm")
        for c in range(columns + 1):
            g.line([(w * (0.06 + 0.88 * c / columns), top), (w * (0.06 + 0.88 * c / columns), h * 0.95)], fill=(90, 92, 96), width=2)
        self.place(name, p)

    def dial(self, name, title, marks, sweep, needle, size=300, back=(14, 15, 16), ink=(230, 230, 222), minor=5):
        big = size * 3
        p = Image.new("RGB", (big, big), back)
        g = ImageDraw.Draw(p)
        spot = lambda t, r: (big / 2 + r * big * np.sin(t), big / 2 - r * big * np.cos(t))
        n = (len(marks) - 1) * minor
        for k in range(n + 1):
            t = np.radians(sweep[0] + (sweep[1] - sweep[0]) * k / n)
            g.line([spot(t, 0.455), spot(t, 0.40 if k % minor == 0 else 0.43)], fill=ink, width=9 if k % minor == 0 else 4)
            if k % minor == 0:
                g.text(spot(t, 0.335), marks[k // minor], font=font(big * 0.066), fill=ink, anchor="mm")
        g.text((big / 2, big * 0.64), title, font=font(big * 0.045), fill=ink, anchor="mm")
        t = np.radians(needle)
        g.polygon([spot(t, 0.41), spot(t + 1.57, 0.016), spot(t + 3.14, 0.09), spot(t - 1.57, 0.016)], fill=(236, 120, 30))
        g.ellipse([big * 0.465, big * 0.465, big * 0.535, big * 0.535], fill=(60, 60, 62))
        self.place(name, p.resize((size, size), Image.LANCZOS))

    def save(self, picture, index, labels):
        self.sheet.save(picture, quality=94, method=6)
        index.write_text(json.dumps({"labels": labels, "where": self.where}))
