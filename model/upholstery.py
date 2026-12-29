"""Stitched leather and webbing for seats: plump cushions with pleats, piping, thread and belts."""
import math

import numpy as np
from mathutils import noise

from motoryacht_kit import V, f, sheet


class Cushion:
    """a stuffed cover over a rounded rectangle; `place` bends (across, along, height) into the seat"""

    def __init__(self, wide, long, thick, place=lambda x, y, h: V((x, y, h)), pleats=0, panel=(0.62, 0.70), sag=0.0, taper=0.0, seed=0.0, corner=0.07, crease=0.0016):
        self.__dict__.update(wide=wide, long=long, thick=thick, place=place, pleats=pleats, panel=panel, sag=sag, taper=taper, seed=seed, corner=corner, crease=crease)

    def flat(self, a, b):
        m = max(abs(a), abs(b), 1e-6)
        hx, hy = self.wide / 2, self.long / 2
        x, y = a / m * hx, b / m * hy
        cx, cy = hx - self.corner, hy - self.corner
        ox, oy = abs(x) - cx, abs(y) - cy
        if ox > 0 and oy > 0:
            far = self.corner / math.hypot(ox, oy)
            round_ = m ** 9
            x, y = math.copysign(cx + ox * (1 + (far - 1) * round_), x), math.copysign(cy + oy * (1 + (far - 1) * round_), y)
        y *= m
        return x * m * (1 - self.taper * (y / hy + 1) / 2), y

    def within(self, x, y):
        """the cover's own coordinates for a flat spot"""
        a, b = x / (self.wide / 2), y / (self.long / 2)
        for _ in range(12):
            fx, fy = self.flat(a, b)
            a, b = a + (x - fx) / (self.wide / 2), b + (y - fy) / (self.long / 2)
        return max(-0.97, min(0.97, a)), max(-0.97, min(0.97, b))

    def strap(self, mat, path, wide=0.046, lift=0.0035, thick=0.0022, ends=None):
        """webbing pulled taut over the cover along flat (across, along) spots, bridging its pleats"""
        spots = f.curve([V((x, y, 0)) for x, y in path], 6)
        rows = []
        for i, p in enumerate(spots):
            way = (spots[min(i + 1, len(spots) - 1)] - spots[max(i - 1, 0)]).normalized()
            side = V((-way.y, way.x, 0))
            level = lambda q: max(self.height(*self.within(q.x + dx, q.y + dy)) for dx, dy in ((0, 0), (0.012, 0), (-0.012, 0), (0, 0.012), (0, -0.012)))
            edge = [p + side * wide * t for t in (-0.5, -0.25, 0, 0.25, 0.5)]
            hs = [level(q) for q in edge]
            top = [self.place(q.x, q.y, max(h, sum(hs) / 5) + lift + thick) for q, h in zip(edge, hs)]
            low = [self.place(q.x, q.y, max(h, sum(hs) / 5) + lift) for q, h in zip(edge, hs)]
            rows.append(top + low[::-1])
        middle = lambda row: sum(row, V((0, 0, 0))) / len(row)
        for a, b in zip(rows, rows[1:]):
            sheet(mat, [a, b], (middle(a) + middle(b)) / 2, closed=True)
        return [middle(row[:5]) for row in rows]

    def height(self, a, b):
        full = max(1 - abs(a) ** 7, 0) ** 0.5 * max(1 - abs(b) ** 7, 0) ** 0.5
        x, y = self.flat(a, b)
        h = self.thick * full
        pa, pb = self.panel
        if self.pleats:
            inside = min(1, max(0, (pa - abs(a)) / 0.03)) * min(1, max(0, (pb - abs(b)) / 0.03))
            lane = (a / pa + 1) / 2 * self.pleats
            puff = math.sqrt(max(1 - (2 * (lane % 1) - 1) ** 2, 0))
            h -= inside * 0.013 * (1 - puff)
            seam = min(abs(abs(a) - pa) * self.wide / 2 if abs(b) < pb else 9, abs(abs(b) - pb) * self.long / 2 if abs(a) < pa else 9)
            h -= 0.012 * math.exp(-(seam / 0.007) ** 2)
        h -= self.sag * math.exp(-(a * a + b * b) / 0.42)
        edge = max(abs(a), abs(b))
        along = y if abs(a) > abs(b) else x
        pull = max(0, (edge - 0.60) / 0.40) * (1 - edge ** 12)
        h += self.crease * 2.6 * pull * noise.noise(V((along * 46, self.seed, edge * 1.4)))
        h += self.crease * (noise.noise(V((x * 11, y * 11, self.seed))) + 0.6 * noise.noise(V((x * 29, y * 17, self.seed + 4))))
        return h

    def on(self, a, b, lift=0.0):
        return self.place(*self.flat(a, b), self.height(a, b) + lift)

    def cover(self, mat, ref, across=54, along=34):
        eased = lambda n: [math.copysign(1 - (1 - abs(t)) ** 1.5, t) for t in np.linspace(-1, 1, n)]
        sheet(mat, [[self.on(a, b) for a in eased(across)] for b in eased(along)], ref)
        return self

    def rim(self, share=1.0, lift=0.0, n=30):
        side = np.linspace(-share, share, n)
        loop = [(t, -share) for t in side[:-1]] + [(share, t) for t in side[:-1]] + [(-t, share) for t in side[:-1]] + [(-share, -t) for t in side[:-1]]
        return [self.on(a, b, lift) for a, b in loop]

    def piping(self, mat="welt", r=0.0045):
        f.tube(mat, self.rim(1.0, 0.0), r, 8, closed=True)

    def thread(self, inset=0.045, mat="thread"):
        a, b = self.panel[0] + inset, self.panel[1] + inset
        side = np.linspace(-1, 1, 60)
        loop = [(t * a, -b) for t in side] + [(a, t * b) for t in side] + [(-t * a, b) for t in side] + [(-a, -t * b) for t in side]
        stitches([self.on(*p, 0.0004) for p in loop], mat)


def stitches(path, mat="thread", length=0.0062, gap=0.0028, r=0.0009):
    """a line of sewn thread, each stitch dipping into the hide at both ends"""
    left, stitch = 0.0, []
    for p, q in zip(path, path[1:]):
        run = (q - p).length
        while left < run:
            stitch.append((p.lerp(q, left / run), (q - p).normalized()))
            left += length + gap
        left -= run
    for at, way in stitch:
        side = way.orthogonal().normalized()
        over = way.cross(side)
        middle = [at + way * length / 2 + side * r, at + way * length / 2 + over * r, at + way * length / 2 - side * r, at + way * length / 2 - over * r]
        f.add(mat, [at, *middle, at + way * length], [[0, 2, 1], [0, 3, 2], [0, 4, 3], [0, 1, 4], [5, 1, 2], [5, 2, 3], [5, 3, 4], [5, 4, 1]])


def boxing(mat, cushion, depth, ref):
    """the upright band below a cushion's piping"""
    top = cushion.rim(1.0)
    low = [cushion.place(*xy, -depth) for xy in (cushion.flat(a, b) for a, b in loop_of(1.0))]
    mid = [p.lerp(q, 0.5) + (p.lerp(q, 0.5) - V(ref)).normalized() * 0.006 for p, q in zip(top, low)]
    sheet(mat, [top, mid, low], ref, closed=True)
    f.tube("welt", low, 0.0045, 8, closed=True)


def loop_of(share, n=30):
    side = np.linspace(-share, share, n)
    return [(t, -share) for t in side[:-1]] + [(share, t) for t in side[:-1]] + [(-t, share) for t in side[:-1]] + [(-share, -t) for t in side[:-1]]


def ribbon(mat, path, across, wide=0.046, thick=0.0022):
    """a strap laid along a path; `across` is its width direction, one for all or one a point"""
    path = [V(p) for p in path]
    ways = across if isinstance(across, list) else [V(across)] * len(path)
    rows = []
    for i, (p, w) in enumerate(zip(path, ways)):
        way = (path[min(i + 1, len(path) - 1)] - path[max(i - 1, 0)]).normalized()
        w = (w - way * w.dot(way)).normalized()
        n = way.cross(w) * thick / 2
        s = w * wide / 2
        rows.append([p - s, p - s * 0.94 + n, p + s * 0.94 + n, p + s, p + s * 0.94 - n, p - s * 0.94 - n])
    centre = lambda row: sum(row, V((0, 0, 0))) / 6
    for a, b in zip(rows, rows[1:]):
        sheet(mat, [a, b], (centre(a) + centre(b)) / 2, closed=True)
