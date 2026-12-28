"""The longship's dragon prow and scrolled stern, each cut from one block: solids are melted together, gouged and skinned"""
import numpy as np
import openvdb

from longship_lines import spline

VOXEL = 0.015


class Block:
    """distances from every point of a block of wood to what is carved from it; y is mirrored"""

    def __init__(self, x, z, half):
        self.low = np.array([x[0], 0, z[0]], float)
        self.x, self.y, self.z = (np.arange(a, b + VOXEL, VOXEL) for a, b in (x, (0, half), z))
        self.X, self.Z = np.meshgrid(self.x, self.z, indexing="ij")
        self.solid = np.full((len(self.x), len(self.y), len(self.z)), 9.0, np.float32)

    def trunk(self, rows, steps=22):
        """a limb in the ship's middle plane through (x, z, half breadth, half depth, wedge): a wedge thins it towards its outer side"""
        p = np.array(spline([(*row, 0)[:5] for row in rows], steps))
        at, deep = p[:, :2], np.maximum(p[:, 3], 0.01)
        run = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(at, axis=0).T))])
        t = np.gradient(at, axis=0)
        t /= np.hypot(*t.T)[:, None]
        near = ((self.X[..., None] - at[:, 0]) ** 2 + (self.Z[..., None] - at[:, 1]) ** 2).argmin(-1)
        dx, dz = self.X - at[near, 0], self.Z - at[near, 1]
        along, off = dx * t[near, 0] + dz * t[near, 1], dx * t[near, 1] - dz * t[near, 0]
        beyond = np.where((near == 0) | (near == len(p) - 1), np.abs(along), 0)
        side = np.sign(self.x.mean())
        arc = run[near] + along
        w, h, wedge = (np.interp(arc, run, p[:, i]) for i in (2, 3, 4))
        broad = np.maximum(w * (1 - wedge * np.clip(side * off / h, -1, 1)), 0.01)
        return {"arc": arc, "off": off * side, "beyond": beyond, "w": broad, "h": np.maximum(h, 0.01), "spine": at, "way": t, "run": run, "deep": deep, "side": side}

    def round(self, limb, square=2.4):
        w, h, y = limb["w"][:, None], limb["h"][:, None], self.y[None, :, None]
        least = np.minimum(w, h)
        flat = (np.abs(limb["off"][:, None]) / h) ** square + (np.abs(limb["beyond"][:, None]) / least) ** square
        return ((flat + (y / w) ** square) ** (1 / square) - 1) * least

    def tapered(self, rows, steps=10):
        """a horn or tooth through (x, y, z, radius)"""
        best = np.full(self.solid.shape, 9.0, np.float32)
        x, y, z = self.x[:, None, None], self.y[None, :, None], self.z[None, None, :]
        for a in np.array(spline(rows, steps)):
            best = np.minimum(best, np.sqrt((x - a[0]) ** 2 + (y - a[1]) ** 2 + (z - a[2]) ** 2) - a[3])
        return best

    def ball(self, centre, radii, tilt=0.0):
        x, y, z = (v - c for v, c in zip((self.x[:, None, None], self.y[None, :, None], self.z[None, None, :]), centre))
        c, s = np.cos(tilt), np.sin(tilt)
        return (np.sqrt(((x * c + z * s) / radii[0]) ** 2 + (y / radii[1]) ** 2 + ((z * c - x * s) / radii[2]) ** 2) - 1) * min(radii)

    def add(self, shape, melt=0.06):
        k = np.maximum(melt - np.abs(self.solid - shape), 0) / melt
        self.solid = np.minimum(self.solid, shape) - k * k * melt / 4

    def cut(self, shape, melt=0.02):
        k = np.maximum(melt - np.abs(self.solid + shape), 0) / melt
        self.solid = np.maximum(self.solid, -shape) + k * k * melt / 4

    def gouge(self, distance, wide, deep):
        """a V-shaped groove along the line where the distance is nought"""
        self.solid = self.solid + deep * np.maximum(1 - np.abs(distance) / wide, 0)

    def flutes(self, limb, lines, first, last, wide=0.050, deep=0.038):
        """long grooves that carry the run of the planking up the timber"""
        fade = np.clip((limb["arc"] - first) / 0.35, 0, 1) * np.clip((last - limb["arc"]) / 0.35, 0, 1)
        for line in lines:
            self.gouge(((limb["off"] / limb["h"] - line) * limb["h"])[:, None], wide, deep * fade[:, None])

    def skin(self, limb):
        whole = np.concatenate([self.solid[:, :0:-1], self.solid], axis=1)
        grid = openvdb.FloatGrid(1.0)
        grid.copyFromArray(np.minimum(whole, 1.0).astype(np.float32))
        points, quads = grid.convertToQuads(isovalue=0.0)
        points = points * VOXEL + self.low - np.array([0, VOXEL * (len(self.y) - 1), 0])
        corners = points[quads]
        if (np.cross(corners[:, 2] - corners[:, 0], corners[:, 3] - corners[:, 1]) * corners.mean(1)).sum() < 0:
            quads = quads[:, ::-1]
        return points, quads, lambda corners: self.grain(limb, corners)

    def grain(self, limb, corners):
        """metres along and across the timber at each corner of each face"""
        normal = np.cross(corners[:, 1] - corners[:, 0], corners[:, 2] - corners[:, 0])
        i, k = (np.clip(np.rint((corners[..., a] - self.low[a]) / VOXEL).astype(int), 0, n - 1) for a, n in ((0, len(self.x)), (2, len(self.z))))
        broad = np.abs(normal[:, 1]) > 0.6 * np.linalg.norm(normal, axis=1)
        return np.stack([limb["arc"][i, k], np.where(broad[:, None], limb["off"][i, k], corners[..., 1] + 1.5)], -1)


def mane(block, limb, first, every, count):
    """blunt teeth down the back of the neck, left standing from the same timber"""
    for k in range(count):
        i = np.searchsorted(limb["run"], first + every * k)
        way, size = limb["way"][i], 0.72 + 0.28 * np.sin(np.pi * (k + 0.5) / count)
        out = np.array([-way[1], way[0]]) * limb["side"]
        root = limb["spine"][i] + out * (limb["deep"][i] - 0.05)
        path = [(0, 0, 0.125), (0.10, -0.04, 0.090), (0.19, -0.14, 0.030)]
        block.add(block.tapered([((root + out * o * size + way * a * size)[0], 0, (root + out * o * size + way * a * size)[1], r * size) for o, a, r in path]), 0.05)


FOOT = [(11.15, 0.52, 0.030, 0.05, 0), (11.38, 1.10, 0.050, 0.14, 0.2), (11.52, 1.75, 0.085, 0.27, 0.6), (11.42, 2.50, 0.262, 0.555, 0.84), (11.42, 3.10, 0.285, 0.55, 0.58)]


def dragon():
    block = Block((10.2, 14.0), (0.4, 7.0), 0.75)
    neck = block.trunk([*FOOT, (11.45, 3.70, 0.285, 0.47, 0.32), (11.40, 4.30, 0.275, 0.40, 0.15), (11.42, 4.90, 0.265, 0.36), (11.62, 5.42, 0.27, 0.35), (12.00, 5.78, 0.28, 0.33), (12.38, 5.87, 0.27, 0.26)])
    block.add(block.round(neck, 2.6))
    skull = block.trunk([(12.02, 5.92, 0.29, 0.29), (12.40, 5.99, 0.305, 0.255), (12.78, 5.97, 0.245, 0.185), (13.14, 5.92, 0.205, 0.150), (13.48, 5.93, 0.200, 0.155), (13.70, 5.96, 0.150, 0.115)])
    block.add(block.round(skull, 3.6), 0.08)
    jaw = block.trunk([(12.06, 5.66, 0.25, 0.24), (12.42, 5.45, 0.235, 0.155), (12.80, 5.25, 0.190, 0.105), (13.14, 5.13, 0.160, 0.090), (13.40, 5.14, 0.115, 0.070)])
    block.add(block.round(jaw, 3.6), 0.07)
    gullet = block.trunk([(12.40, 5.70, 0.50, 0.030), (12.75, 5.63, 0.50, 0.105), (13.10, 5.54, 0.50, 0.185), (13.75, 5.46, 0.50, 0.31)])
    block.cut(block.round(gullet, 4), 0.03)
    brow = [(12.16, 0.225, 6.16, 0.075), (12.44, 0.275, 6.225, 0.085), (12.70, 0.245, 6.150, 0.070), (12.94, 0.150, 6.045, 0.035)]
    block.add(block.tapered(brow, 14), 0.035)
    block.cut(block.ball((12.61, 0.350, 6.030), (0.200, 0.110, 0.090), -0.30), 0.02)
    block.add(block.ball((12.60, 0.238, 6.030), (0.125, 0.080, 0.058), -0.30), 0.006)
    block.add(block.ball((13.52, 0.115, 6.075), (0.135, 0.085, 0.070), 0.25), 0.04)
    block.cut(block.tapered([(13.50, 0.215, 6.085, 0.022), (13.57, 0.205, 6.10, 0.034), (13.62, 0.175, 6.075, 0.024)]), 0.015)
    horn = [(12.26, 0.16, 6.10, 0.130), (11.96, 0.26, 6.30, 0.118), (11.60, 0.325, 6.40, 0.096), (11.27, 0.325, 6.54, 0.066), (11.08, 0.29, 6.75, 0.024)]
    block.add(block.tapered(horn, 16), 0.05)
    for x, high, r in ((12.88, 0.12, 0.046), (13.08, 0.14, 0.048), (13.32, 0.25, 0.060), (13.54, 0.14, 0.046)):
        block.add(block.tapered([(x, 0.135, 5.85, r), (x + 0.01, 0.140, 5.79 - high * 0.45, r * 0.70), (x - 0.015, 0.135, 5.79 - high, 0.014)]), 0.012)
    for x, z, high, r in ((12.80, 5.32, 0.12, 0.043), (13.00, 5.25, 0.13, 0.045), (13.22, 5.20, 0.23, 0.054)):
        block.add(block.tapered([(x, 0.110, z - 0.03, r), (x + 0.01, 0.115, z + high * 0.5, r * 0.68), (x - 0.015, 0.110, z + high, 0.014)]), 0.012)
    for limb, line in ((skull, 0.50), (jaw, -0.35)):
        block.flutes(limb, (line,), 0.62 if limb is skull else 0.45, 1.75, 0.030, 0.018)
    mane(block, neck, 2.75, 0.43, 8)
    block.flutes(neck, (-0.45, 0.02, 0.50), 1.6, 5.55)
    dx, dz = block.X - 12.17, block.Z - 5.70
    far, turn, pitch = np.hypot(dx, dz), np.arctan2(dz, dx), 0.105
    ring = np.abs((far / pitch - turn / (2 * np.pi)) % 1 - 0.5) * pitch
    block.gouge(ring[:, None], 0.030, 0.034 * np.clip((0.245 - far) / 0.05, 0, 1)[:, None] * (block.y > 0.12)[None, :, None])
    return block.skin(neck)


def scroll():
    block = Block((-12.9, -10.1), (0.4, 6.8), 0.75)
    centre = np.array((-11.32, 5.52))
    wound = [(-2.75 - 2 * np.pi * 1.42 * t, 0.86 - 0.66 * t ** 0.85, t) for t in np.linspace(0, 1, 17)]
    post = block.trunk([*((-x, *rest) for x, *rest in FOOT), (-11.62, 3.70, 0.285, 0.45, 0.32), (-11.90, 4.30, 0.275, 0.37, 0.12),
                        *((*(centre + r * np.array((np.cos(a), np.sin(a)))), 0.265 - 0.065 * t, 0.305 - 0.205 * t, 0) for a, r, t in wound)])
    block.add(block.round(post, 2.6))
    block.add(block.ball((centre[0], 0, centre[1]), (0.18, 0.26, 0.18)), 0.03)
    block.flutes(post, (-0.42, 0.42), 1.6, 9.6)
    return block.skin(post)
