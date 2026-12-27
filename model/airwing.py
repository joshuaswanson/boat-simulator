"""Builds one of the carrier's aircraft or its deck tractor and writes viewer/airwing/. x runs forward, y up from the wheels, z to starboard.
Run: blender -b --factory-startup --python airwing.py -- hornet|hornet-spread|hawkeye|seahawk|phalanx|tractor|cart|crane [look], then npm --prefix pack run airwing"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from airwing_sheets import SWATCHES, layout, swatch_at
from forge import *
from mathutils.bvhtree import BVHTree

ARGS = sys.argv[sys.argv.index("--") + 1:]
NAME, LOOK = ARGS[0], "look" in ARGS
KIND = NAME.split("-")[0]
SIZE, SCALE, PLACED, SHEETS = layout(KIND)
UPRIGHT = Matrix(((1, 0, 0, 0), (0, 0, -1, 0), (0, 1, 0, 0), (0, 0, 0, 1)))
tau, cos, sin, pi = math.tau, math.cos, math.sin, math.pi
lerp = lambda a, b, t: a + (b - a) * t


def bend(v, power):
    return math.copysign(abs(v) ** power, v)


class Craft(Forge):
    def __init__(self, seed):
        super().__init__(seed)
        self.flat, self.painted, self.marks = Matrix.Identity(4), {}, []

    @contextmanager
    def folded(self, matrix):
        """moves the metal but leaves its paint where it lies when unfolded"""
        before = self.at
        self.at = before @ matrix
        self.flat = before
        self.moved = True
        yield
        self.at, self.moved = before, False

    moved = False

    def add(self, mat, verts, faces, uvs=None):
        base = len(self.parts.get(mat, ([],))[0])
        super().add(mat, verts, faces, uvs)
        flat = self.painted.setdefault(mat, [])
        flat += [self.flat @ V(v) for v in verts] if self.moved else self.parts[mat][0][base:]

    def grown(self, rows, sides=56, steps=0.12, rake=None):
        """a closed body through (x, y, z, wide, up, down, square) sections, smoothly interpolated"""
        rows = [tuple(r) + (r[4], 1.0)[len(r) - 5:] if len(r) < 7 else tuple(r) for r in rows]
        dense = [rows[0]]
        padded = [rows[0], *rows, rows[-1]]
        for a, b, c, d in zip(padded, padded[1:], padded[2:], padded[3:]):
            n = max(1, round(abs(c[0] - b[0]) / steps))
            for k in range(1, n + 1):
                t = k / n
                h = lambda i: (2 * t ** 3 - 3 * t * t + 1) * b[i] + (-2 * t ** 3 + 3 * t * t) * c[i] + (t ** 3 - 2 * t * t + t) * slope(a, b, c, i) * (c[0] - b[0]) + (t ** 3 - t * t) * slope(b, c, d, i) * (c[0] - b[0])
                dense.append((lerp(b[0], c[0], t), *(max(h(i), 0.002) if i in (3, 4, 5) else h(i) for i in range(1, 7))))
        verts = []
        for x, y, z, w, up, down, sq in dense:
            for k in range(sides):
                a = tau * k / sides
                c, s = bend(cos(a), sq), bend(sin(a), sq)
                py = y + (up if s > 0 else down) * s
                verts.append((x + (rake(x, py) if rake else 0), py, z + w * c))
        n = len(dense)
        faces = [[i * sides + k, i * sides + (k + 1) % sides, (i + 1) * sides + (k + 1) % sides, (i + 1) * sides + k] for i in range(n - 1) for k in range(sides)]
        return verts, faces + [list(range(sides))[::-1], [(n - 1) * sides + k for k in range(sides)]]

    def body(self, mat, rows, sides=48, steps=0.12, rake=None):
        self.add(mat, *self.grown(rows, sides, steps, rake))

    def blade(self, mat, lead0, trail0, lead1, trail1, thick=(0.05, 0.05), chord=(0, 1), span=(0, 1), turn=0, rows=9, points=12, tip=True, edge=0.005, least=0.0):
        """an aerofoil panel; chord and span pick out a part of it, turn swings that part about its front edge"""
        lead0, trail0, lead1, trail1 = map(V, (lead0, trail0, lead1, trail1))
        out = (lead1 - lead0).normalized()
        up = (trail0 - lead0).cross(out).normalized()
        a, b = chord
        shape = lambda u: 5 * (0.2969 * math.sqrt(max(u, 0)) - 0.1260 * u - 0.3516 * u * u + 0.2843 * u ** 3 - 0.1036 * u ** 4)
        us = [a + (b - a) * (1 - cos(pi / 2 * k / points)) if a == 0 else lerp(a, b, k / points) for k in range(points + 1)]
        spans = [lerp(span[0], span[1], k / rows) for k in range(rows + 1)]
        verts, ring = [], 0
        ends = [(s, 1) for s in spans]
        if tip:
            ends = [(span[0], 0.55), *ends, (span[1], 0.55)] if span[0] > 0 else [*ends, (span[1], 0.55)]
        for n, (s, squash) in enumerate(ends):
            lead, trail = lead0.lerp(lead1, s), trail0.lerp(trail1, s)
            long, t = (trail - lead).length, lerp(thick[0], thick[1], s)
            half = lambda u: max(long * t * shape(u), least) + edge
            puff = 0
            if squash < 1:
                puff = (1 if n else -1) * half(0.35) * 0.45
            section = [(u, half(u) * squash) for u in us]
            if a > 0:
                r = half(a)
                section = [(a - r * 0.55 * sin(pi / 2 * k / 4) / long, r * cos(pi / 2 * k / 4) * squash) for k in (4, 3, 2, 1)] + section
            row = [lead.lerp(trail, u) + up * h for u, h in section] + [lead.lerp(trail, u) - up * h for u, h in section[::-1]]
            if turn:
                hinge, spin = lead.lerp(trail, a), Matrix.Rotation(math.radians(turn), 3, (lead1.lerp(trail1, a) - lead0.lerp(trail0, a)).normalized())
                row = [hinge + spin @ (p - hinge) for p in row]
            row = [p + out * puff for p in row]
            ring = len(row)
            verts += row
        n = len(ends)
        faces = [[i * ring + k, i * ring + (k + 1) % ring, (i + 1) * ring + (k + 1) % ring, (i + 1) * ring + k] for i in range(n - 1) for k in range(ring)]
        m = ring // 2
        for i in (0, n - 1):
            faces += [[i * ring + k, i * ring + k + 1, i * ring + ring - 2 - k, i * ring + ring - 1 - k][:: 1 if i == 0 else -1] for k in range(m - 1)]
        self.add(mat, verts, faces)

    def clay(self, solids, cuts=(), voxel=0.02, smoothing=5, faces=30000, mat="skin"):
        """fuses solids into one skin with soft fillets, then cuts openings"""
        bm, scraps = bmesh.new(), []
        for verts, polys in solids:
            made = [bm.verts.new(self.at @ V(v)) for v in verts]
            for p in polys:
                bm.faces.new([made[i] for i in p])
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        ob = solid(bm)
        remesh = ob.modifiers.new("fuse", "REMESH")
        remesh.mode, remesh.voxel_size, remesh.adaptivity = "VOXEL", voxel, 0
        ease = ob.modifiers.new("ease", "SMOOTH")
        ease.factor, ease.iterations = 0.5, smoothing
        for verts, polys in cuts:
            bm = bmesh.new()
            made = [bm.verts.new(self.at @ V(v)) for v in verts]
            for p in polys:
                bm.faces.new([made[i] for i in p])
            bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
            tool = solid(bm)
            scraps.append(tool)
            cut = ob.modifiers.new("cut", "BOOLEAN")
            cut.operation, cut.object, cut.solver = "DIFFERENCE", tool, "EXACT"
        thin = ob.modifiers.new("thin", "DECIMATE")
        bpy.context.view_layer.update()
        thin.ratio = min(1, faces / max(sum(len(p.vertices) - 2 for p in bpy.data.meshes.new_from_object(ob.evaluated_get(bpy.context.evaluated_depsgraph_get())).polygons), 1))
        bpy.context.view_layer.update()
        mesh = bpy.data.meshes.new_from_object(ob.evaluated_get(bpy.context.evaluated_depsgraph_get()))
        points, polys = [v.co.copy() for v in mesh.vertices], [list(p.vertices) for p in mesh.polygons]
        self.add(mat, points, polys)
        for scrap in (ob, *scraps):
            bpy.data.objects.remove(scrap)
        return BVHTree.FromPolygons(points, polys)

    def pane(self, onto, corners, way, mat="glass", lift=0.005, frame="frame", border=0.016, soft=0.22, cells=14):
        """a sheet of glass or panel that follows a body, seen along way through four corners"""
        a, b, d, e = map(V, corners)
        way = V(way).normalized()
        m, hits = cells + 1, []
        for j in range(m):
            for i in range(m):
                u, v = 2 * i / cells - 1, 2 * j / cells - 1
                u, v = u * math.sqrt(1 - soft * v * v / 2), v * math.sqrt(1 - soft * u * u / 2)
                p = a.lerp(b, u / 2 + 0.5).lerp(e.lerp(d, u / 2 + 0.5), v / 2 + 0.5)
                spot, n, _, _ = onto.ray_cast(p - way * 3, way)
                if spot is None:
                    spot, n, _, _ = onto.find_nearest(p)
                n = n if n.dot(way) < 0 else -n
                hits.append(spot + n * lift)
        faces = [[j * m + i, j * m + i + 1, (j + 1) * m + i + 1, (j + 1) * m + i] for j in range(cells) for i in range(cells)]
        across = (hits[1] - hits[0]).cross(hits[m] - hits[0])
        if across.dot(way) > 0:
            faces = [f[::-1] for f in faces]
        self.add(mat, hits, faces)
        if frame:
            rim = [hits[i] for i in range(cells)] + [hits[j * m + cells] for j in range(cells)] + [hits[cells * m + i] for i in range(cells, 0, -1)] + [hits[j * m] for j in range(cells, 0, -1)]
            self.tube(frame, rim, border, 6, closed=True)

    def tyre(self, x, y, z, radius, wide, face=1, hub=0.58, bolts=8):
        """axle along z, its dished side towards face"""
        a, b = (x, y, z - wide / 2), (x, y, z + wide / 2)
        r = radius
        tread = [(r * 0.62, 0.10), (r * 0.80, 0.0), (r * 0.90, 0.03), (r * 0.965, 0.12), (r * 0.985, 0.2)]
        for g in (0.30, 0.50, 0.70):
            tread += [(r, g - 0.045), (r * 0.972, g - 0.035), (r * 0.972, g + 0.035), (r, g + 0.045)]
        tread += [(r * 0.985, 0.8), (r * 0.965, 0.88), (r * 0.90, 0.97), (r * 0.80, 1.0), (r * 0.62, 0.90)]
        self.lathe("tyre", a, b, tread, 40)
        h = r * hub * 1.12
        for s in (-1, 1):
            p = V((x, y, z + s * wide * 0.30))
            q = V((x, y, z + s * wide * 0.44))
            if s == face:
                self.lathe("hub", p, q, [(h, 0), (h, 0.92), (h * 0.95, 1), (h * 0.86, 0.94), (h * 0.80, 0.35), (h * 0.50, 0.30), (h * 0.42, 0.80), (h * 0.30, 0.98), (0.002, 1.0)], 36)
            else:
                self.lathe("dark", p, q, [(h, 0), (h, 1), (h * 0.6, 1.0), (0.002, 1.0)], 30)
        for k in range(bolts):
            t = tau * k / bolts
            base = V((x + h * 0.64 * cos(t), y + h * 0.64 * sin(t), z + face * wide * 0.33))
            self.rod("steel", base, base + V((0, 0, face * r * 0.05)), r * 0.036, 6, 0)
            t += tau / bolts / 2
            hole = V((x + h * 0.64 * cos(t), y + h * 0.64 * sin(t), z + face * wide * 0.335))
            self.rod("black", hole, hole + V((0, 0, face * 0.003)), h * 0.10, 12, 0)

    def lashing(self, p, q):
        p, q = V(p), V(q)
        out, n = (q - p).normalized(), max(3, int((q - p).length / 0.062))
        side = out.cross(V((0, 1, 0))).normalized()
        for k in range(n):
            c = p.lerp(q, (k + 0.5) / n) - V((0, 0.05 * sin(pi * (k + 0.5) / n), 0))
            across = side if k % 2 else side.cross(out)
            self.tube("chain", [c + out * 0.040 * cos(t) + across * 0.019 * sin(t) for t in (tau * j / 8 for j in range(8))], 0.0065, 4, closed=True)
        self.box("chain", q + V((0, 0.012, 0)), (0.10, 0.03, 0.05), 0.008, 1)

    def mark(self, name, centre, along, up, tall):
        self.marks.append((name, V(centre), V(along).normalized(), V(up).normalized(), tall))


def slope(a, b, c, i):
    return (c[i] - a[i]) / (c[0] - a[0]) if abs(c[0] - a[0]) > 1e-6 else 0


def solid(bm):
    mesh = bpy.data.meshes.new("solid")
    bm.to_mesh(mesh)
    bm.free()
    ob = bpy.data.objects.new("solid", mesh)
    bpy.context.scene.collection.objects.link(ob)
    return ob


bpy.ops.wm.read_factory_settings(use_empty=True)
c = Craft(5)


def missile(nose, long, r, fins, seeker="glass", mat="missile", bands=(0.24,), roll=pi / 4):
    x, y, z = nose
    c.body(seeker, [(x, y, z, 0.004, 0.004), (x - r * 0.35, y, z, r * 0.52, r * 0.52), (x - r * 1.1, y, z, r * 0.80, r * 0.80), (x - r * 2.2, y, z, r * 0.97, r * 0.97)], 20, 0.02)
    c.rod(mat, (x - r * 2.1, y, z), (x - long, y, z), r, 22, 0.004)
    c.rod("hole", (x - long - 0.002, y, z), (x - long + 0.03, y, z), r * 0.72, 18, 0)
    for b in bands:
        c.rod("band", (x - long * b, y, z), (x - long * b - 0.035, y, z), r + 0.0015, 22, 0)
    for f in (0.35, 0.62):
        c.torus("dark", (x - long * f, y, z), (1, 0, 0), r + 0.0005, 0.0018, 22, 4)
    for d, root, tip, reach, sweep in fins:
        for k in range(4):
            t = roll + k * pi / 2
            way = V((0, sin(t), cos(t)))
            at = V((x - d, y, z))
            c.blade(mat, at + way * r * 0.9, at + way * r * 0.9 - V((root, 0, 0)), at + way * reach - V((sweep, 0, 0)), at + way * reach - V((sweep + tip, 0, 0)), (0.05, 0.06), rows=1, points=4, edge=0.002)


def seat(x, y, high=1.12):
    with c.frame(Matrix.Translation(V((x, y, 0))) @ Matrix.Rotation(math.radians(17), 4, "Z")):
        c.box("dark", (-0.16, 0.50, 0), (0.12, 1.02, 0.42), 0.02)
        for s in (-1, 1):
            c.box("dark", (-0.07, 0.55, s * 0.225), (0.20, 0.94, 0.022), 0.008)
            c.rod("steel", (-0.23, -0.1, s * 0.14), (-0.23, high, s * 0.14), 0.026, 12)
        c.box("olive", (0.11, 0.02, 0), (0.44, 0.12, 0.40), 0.035, 4)
        c.box("olive", (-0.075, 0.38, 0), (0.09, 0.60, 0.36), 0.035, 4)
        c.box("dark", (-0.10, high - 0.24, 0), (0.17, 0.30, 0.36), 0.04, 4)
        c.box("olive", (-0.01, high - 0.25, 0), (0.05, 0.22, 0.26), 0.02, 4)
        for s in (-1, 1):
            c.box("strap", (-0.028, 0.42, s * 0.095), (0.012, 0.48, 0.045), 0.004, 1)
            c.box("strap", (0.12, 0.085, s * 0.10), (0.30, 0.012, 0.045), 0.004, 1)
        c.torus("yellow", (0.32, 0.10, 0), (1, 0.4, 0), 0.055, 0.011, 24, 8)
        c.box("steel", (-0.01, 0.30, 0), (0.02, 0.07, 0.07), 0.01)
        for k in range(5):
            c.box("yellow" if k % 2 else "black", (-0.08, high - 0.075, -0.12 + 0.06 * k), (0.12, 0.016, 0.058), 0.004, 1)


def shell(mat, rows, steps=0.10, sides=30, wrap=pi):
    verts = []
    dense = []
    for a, b in zip(rows, rows[1:]):
        n = max(1, round(abs(a[0] - b[0]) / steps))
        dense += [(a, b, k / n) for k in range(n)]
    dense.append((rows[-1], rows[-1], 0))
    curve = lambda x: [float(np.interp(-x, [-r[0] for r in rows], [r[i] for r in rows])) for i in (1, 2, 3)]
    xs = [lerp(a[0], b[0], t) for a, b, t in dense]
    soft = [np.mean([curve(min(max(x + d, rows[-1][0]), rows[0][0])) for d in (-0.16, -0.08, 0, 0.08, 0.16)], axis=0) for x in xs]
    for x, (y, w, up) in zip(xs, soft):
        verts += [(x, y + up * bend(sin(t), 0.92), w * cos(t)) for t in (wrap * k / sides for k in range(sides + 1))]
    m = sides + 1
    c.add(mat, verts, [[i * m + k, i * m + k + 1, (i + 1) * m + k + 1, (i + 1) * m + k] for i in range(len(xs) - 1) for k in range(sides)])
    return lambda x, t: (lambda r: (x, r[0] + r[2] * bend(sin(t), 0.92), r[1] * cos(t)))(np.mean([curve(min(max(x + d, rows[-1][0]), rows[0][0])) for d in (-0.16, -0.08, 0, 0.08, 0.16)], axis=0))


def nozzle(x, y, z):
    n, sides = 14, 14 * 6
    def ring(px, r, lap):
        return [(px, y + (r + lap * (1 if (k % 6) < 4 else -0.7) * (1 - 0.35 * abs(((k % 6) - 1.5) / 2.5))) * sin(tau * k / sides), z + (r + lap * (1 if (k % 6) < 4 else -0.7)) * cos(tau * k / sides)) for k in range(sides)]
    def skin(mat, rows, pick=None, flip=False):
        verts = [p for row in rows for p in row]
        for m, wanted in ((mat, 0), (pick or mat, 1)):
            faces = [[i * sides + k, i * sides + (k + 1) % sides, (i + 1) * sides + (k + 1) % sides, (i + 1) * sides + k][:: 1 if flip else -1] for i in range(len(rows) - 1) for k in range(sides) if (k % 6 >= 4) == bool(wanted)]
            c.add(m, verts, faces)
    skin("petal", [ring(x, 0.555, 0.002), ring(x - 0.10, 0.56, 0.010), ring(x - 0.45, 0.548, 0.012), ring(x - 0.60, 0.540, 0.012)], "petal2", True)
    skin("petal2", [ring(x - 0.60, 0.532, 0.006), ring(x - 0.95, 0.480, 0.010), ring(x - 1.32, 0.412, 0.009), ring(x - 1.34, 0.402, 0.006)], "petal", True)
    skin("ceramic", [ring(x - 1.34, 0.402, 0.004), ring(x - 0.8, 0.375, 0.003), ring(x - 0.2, 0.44, 0.002)], "petal2")
    skin("hole", [ring(x - 0.2, 0.44, 0.002), ring(x + 0.4, 0.44, 0)])
    c.rod("hole", (x + 0.35, y, z), (x + 0.30, y, z), 0.45, 36, 0)
    for r in (0.13, 0.24, 0.35):
        c.torus("petal2", (x + 0.02, y, z), (1, 0, 0), r, 0.013, 48, 6)
    for k in range(12):
        t = tau * k / 12
        c.rod("petal2", (x + 0.02, y + 0.06 * sin(t), z + 0.06 * cos(t)), (x + 0.02, y + 0.43 * sin(t), z + 0.43 * cos(t)), 0.009, 6, 0)


def door(points, thick, outward, hinge=None):
    """a curved gear door through an outline of points"""
    pts = [V(p) for p in points]
    n = V(outward).normalized()
    m = len(pts)
    inset = sum(pts, V((0, 0, 0))) / m
    rows = [[inset.lerp(p, 0.97) + n * thick for p in pts], [p + n * thick * 0.7 for p in pts], [p - n * thick * 0.7 for p in pts], [inset.lerp(p, 0.97) - n * thick for p in pts]]
    c.add("light", [p for row in rows for p in row], [list(range(m)), [3 * m + k for k in range(m)][::-1]] + [[i * m + (k + 1) % m, i * m + k, (i + 1) * m + k, (i + 1) * m + (k + 1) % m] for i in range(3) for k in range(m)])


def hornet(spread):
    raked = lambda x, y: 0.42 * (y - 1.92) * max(0, min(1, (x - 0.6) / 1.4))
    fuselage = c.grown([
        (9.28, 2.02, 0, 0.004, 0.004), (9.20, 2.022, 0, 0.055, 0.055), (8.95, 2.035, 0, 0.125, 0.125), (8.5, 2.06, 0, 0.225, 0.225, 0.225), (7.8, 2.11, 0, 0.345, 0.365, 0.345), (7.05, 2.17, 0, 0.455, 0.505, 0.445), (6.2, 2.23, 0, 0.555, 0.66, 0.53, 0.97),
        (5.2, 2.29, 0, 0.645, 0.76, 0.59, 0.93), (4.1, 2.33, 0, 0.71, 0.82, 0.64, 0.88), (2.9, 2.36, 0, 0.77, 0.88, 0.67, 0.82), (1.6, 2.37, 0, 0.86, 0.93, 0.69, 0.76), (0, 2.36, 0, 1.0, 0.90, 0.72, 0.70), (-2, 2.34, 0, 1.10, 0.78, 0.74, 0.66),
        (-4, 2.32, 0, 1.10, 0.62, 0.71, 0.64), (-6, 2.30, 0, 0.98, 0.42, 0.58, 0.62), (-7.0, 2.28, 0, 0.62, 0.26, 0.40, 0.62), (-7.7, 2.27, 0, 0.22, 0.09, 0.16, 0.7)], 72, 0.10)
    spine = c.grown([(2.3, 3.10, 0, 0.26, 0.26, 0.4), (1.6, 3.10, 0, 0.315, 0.37, 0.4), (0.4, 3.04, 0, 0.38, 0.36, 0.4), (-1.6, 2.92, 0, 0.44, 0.27, 0.4), (-3.8, 2.72, 0, 0.44, 0.18, 0.3), (-5.6, 2.55, 0, 0.32, 0.09, 0.2)], 40)
    solids, cuts = [fuselage, spine], []
    for s in (-1, 1):
        duct = lambda fat: [(x, y, s * z, w * fat, u * fat, d * fat, q) for x, y, z, w, u, d, q in ((2.35, 1.92, 1.23, 0.375, 0.545, 0.545, 0.30), (1.2, 1.94, 1.21, 0.43, 0.585, 0.565, 0.32), (-0.4, 1.97, 1.17, 0.52, 0.61, 0.575, 0.42), (-2.0, 2.02, 1.08, 0.59, 0.63, 0.59, 0.58), (-3.6, 2.09, 0.92, 0.625, 0.635, 0.60, 0.75), (-5.2, 2.17, 0.77, 0.625, 0.625, 0.61, 0.9), (-6.4, 2.23, 0.69, 0.595, 0.595, 0.59, 1.0), (-6.95, 2.24, 0.68, 0.57, 0.57, 0.57, 1.0))]
        solids.append(c.grown(duct(1), 56, 0.1, raked))
        inner = [(3.1, 1.92, s * 1.23, 0.330, 0.500, 0.500, 0.27), (2.3, 1.92, s * 1.23, 0.330, 0.500, 0.500, 0.27), (1.2, 1.94, s * 1.19, 0.34, 0.47, 0.46, 0.4), (-0.4, 1.99, s * 1.05, 0.38, 0.40, 0.40, 0.8)]
        cuts.append(c.grown(inner, 48, 0.15, raked))
        cuts.append(c.grown([(-6.6, 2.24, s * 0.68, 0.53, 0.53), (-7.4, 2.24, s * 0.68, 0.53, 0.53)], 40, 0.4))
        solids.append(c.grown([(0.9, 2.78, s * 1.30, 0.05, 0.03), (0.0, 2.75, s * 1.35, 0.42, 0.10), (-2.2, 2.72, s * 1.32, 0.50, 0.12), (-4.6, 2.66, s * 1.10, 0.30, 0.13), (-6.2, 2.62, s * 0.98, 0.10, 0.06)], 28))
    c.clay(solids, cuts, 0.019, 6, 46000)

    canopy = [(6.18, 2.87, 0.05, 0.02), (5.9, 2.885, 0.24, 0.16), (5.5, 2.92, 0.345, 0.355), (5.0, 2.965, 0.405, 0.555), (4.4, 3.015, 0.435, 0.70), (3.7, 3.065, 0.425, 0.735), (3.0, 3.105, 0.385, 0.64), (2.3, 3.13, 0.325, 0.485), (1.75, 3.14, 0.28, 0.355)]
    edge = shell("clear", canopy)
    c.add("black", *c.grown([(6.0, 2.70, 0, 0.12, 0.05), (5.6, 2.74, 0, 0.32, 0.12), (4.4, 2.80, 0, 0.41, 0.13), (3.0, 2.86, 0, 0.37, 0.14), (1.9, 2.92, 0, 0.27, 0.13)], 28))
    for x, lean, r in ((5.02, -0.10, 0.026), (4.94, -0.10, 0.020), (1.80, 0, 0.034)):
        c.tube("frame", [V(edge(x + lean * sin(t), t)) * 1.0 + V((0, 0.006 * sin(t), 0.006 * cos(t))) for t in (pi * k / 28 for k in range(29))], r, 8)
    for s in (0, pi):
        c.tube("frame", [V(edge(x, s)) + V((0, 0.004, 0.012 * cos(s))) for x in np.linspace(6.1, 1.8, 40)], 0.027, 8)
        c.tube("rubber", [V(edge(x, s)) + V((0, 0.032, 0.004 * cos(s))) for x in np.linspace(6.05, 1.85, 40)], 0.009, 6)
    c.body("black", [(5.55, 2.86, 0, 0.24, 0.16), (5.2, 2.90, 0, 0.34, 0.26), (4.92, 2.92, 0, 0.36, 0.28)], 32)
    c.box("dark", (4.90, 2.95, 0), (0.05, 0.42, 0.60), 0.02)
    for z in (-0.18, 0, 0.18):
        c.box("glass", (4.872, 2.99, z), (0.01, 0.14, 0.14), 0.004)
    c.box("dark", (5.02, 3.20, 0), (0.24, 0.10, 0.16), 0.02)
    with c.turned((5.08, 3.33, 0), "Z", 28):
        c.box("glass", (0, 0, 0), (0.008, 0.20, 0.17), 0.003, 1)
        for s in (-1, 1):
            c.box("dark", (0, -0.01, s * 0.092), (0.03, 0.20, 0.012), 0.004, 1)
    seat(4.02, 2.62)
    c.box("dark", (3.15, 2.98, 0), (0.75, 0.24, 0.50), 0.04)
    c.box("black", (2.55, 3.05, 0), (0.6, 0.18, 0.42), 0.04)
    for s in (-1, 1):
        c.box("dark", (4.45, 2.92, s * 0.32), (0.95, 0.12, 0.13), 0.02)
        for k in range(6):
            c.box("hub" if k % 3 == 0 else "black", (4.1 + 0.13 * k, 2.985, s * 0.32), (0.04, 0.02, 0.04), 0.004, 1)

    root, fold, tip = 1.42, 4.52, 6.38
    lead, trail = (1.42, 2.735, root), (-3.72, 2.715, root)
    foldlead, foldtrail = (-0.62, 2.69, fold), (-3.46, 2.675, fold)
    droop = 24 if spread else 9
    for s in (-1, 1):
        o = lambda p: (p[0], p[1], s * p[2])
        c.blade("skin", o((6.05, 2.70, 0.40)), o((-1.6, 2.72, 0.55)), o((1.35, 2.735, 1.72)), o((-1.6, 2.735, 1.78)), (0.010, 0.016), rows=14, points=16, edge=0.012)
        with c.frame(Matrix.Identity(4)):
            wing = (o(lead), o(trail), o(foldlead), o(foldtrail))
            t = (0.052, 0.050)
            c.blade("skin", *wing, t, (0.13, 0.735), (0, 1), rows=16)
            c.blade("skin", *wing, t, (0, 0.128), (0.05, 0.995), -s * (15 if spread else 4), rows=10)
            c.blade("skin", *wing, t, (0.745, 1), (0.03, 0.985), s * droop, rows=12)
            for k, span in enumerate((0.22, 0.68)):
                p = V(wing[0]).lerp(V(wing[2]), span).lerp(V(wing[1]).lerp(V(wing[3]), span), 0.80)
                c.body("skin", [(p.x + 0.75, p.y - 0.10, p.z, 0.01, 0.01), (p.x + 0.4, p.y - 0.14, p.z, 0.05, 0.06), (p.x - 0.2, p.y - 0.17, p.z, 0.055, 0.07), (p.x - 0.75, p.y - 0.22, p.z, 0.01, 0.01)], 16)
        lead1, trail1 = (-0.36, 2.69, fold + 0.02), (-3.46, 2.675, fold + 0.02)
        tip0, tip1 = (-1.70, 2.655, tip), (-3.32, 2.65, tip)
        hinge = V((0, 2.78, s * fold))
        swing = Matrix.Identity(4) if spread else Matrix.Translation(hinge) @ Matrix.Rotation(-s * math.radians(99), 4, "X") @ Matrix.Translation(-hinge)
        with c.folded(swing):
            outer = (o(lead1), o(trail1), o(tip0), o(tip1))
            t = (0.050, 0.046)
            c.blade("skin", *outer, t, (0.14, 0.72), (0, 1), rows=9)
            c.blade("skin", *outer, t, (0, 0.135), (0.02, 0.98), -s * (15 if spread else 4), rows=7)
            c.blade("skin", *outer, t, (0.73, 1), (0.03, 0.90), s * droop, rows=7)
            c.rod("light", (-0.9, 2.65, s * (tip + 0.075)), (-3.75, 2.65, s * (tip + 0.075)), 0.050, 16, 0.012)
            c.box("light", (-2.3, 2.65, s * (tip + 0.13)), (2.35, 0.055, 0.06), 0.012)
            missile((-0.62, 2.65, s * (tip + 0.245)), 3.02, 0.0635, [(0.42, 0.17, 0.08, 0.14, 0.07), (2.55, 0.36, 0.20, 0.235, 0.20)])
            c.box("lampred" if s < 0 else "lampgreen", (-1.25, 2.66, s * (tip + 0.03)), (0.14, 0.04, 0.05), 0.015)
        for x in np.linspace(-0.85, -3.1, 9):
            c.box("steel", (x, 2.70, s * (fold + 0.005)), (0.10, 0.13, 0.10), 0.018)
            c.rod("chrome", (x - 0.07, 2.755, s * (fold + 0.01)), (x + 0.07, 2.755, s * (fold + 0.01)), 0.020, 12)
        if not spread:
            c.box("dark", (-1.98, 2.685, s * (fold + 0.012)), (2.5, 0.085, 0.012), 0.004, 1)
            for k in range(7):
                c.cable("rubber" if k % 2 else "hydraulic", [(-1.1 - 0.28 * k, 2.66, s * (fold - 0.02)), (-1.13 - 0.28 * k, 2.71, s * (fold + 0.07)), (-1.15 - 0.28 * k, 2.83, s * (fold + 0.05))], 0.010)

        a, b, d, e = (-2.95, 2.80, s * 1.10), (-6.05, 2.60, s * 1.13), (-5.30, 5.02, s * 2.00), (-6.75, 4.95, s * 1.98)
        t = (0.055, 0.052)
        c.blade("skin", a, b, d, e, t, (0, 0.665), (0, 1), rows=16)
        c.blade("skin", a, b, d, e, t, (0.665, 1), (0.665, 1), rows=6)
        c.blade("skin", a, b, d, e, t, (0.675, 1), (0.10, 0.655), -s * (0 if spread else 5), rows=10)
        c.blade("skin", a, b, d, e, t, (0.665, 1), (0, 0.09), rows=2)
        for k, f in enumerate((0.78, 0.86, 0.94)):
            p = V(b).lerp(V(e), f)
            c.rod("frame", p + V((0.35, 0, 0)), p - V((0.24, 0.01, 0)), 0.036 - 0.004 * k, 14, 0.016)
        p = V(a).lerp(V(d), 0.86)
        c.rod("frame", p + V((0.10, -0.02, 0)), p - V((0.5, 0.05, 0)), 0.033, 14, 0.018)
        c.body("skin", [(-5.0, 2.62, s * 1.08, 0.10, 0.10), (-6.3, 2.48, s * 1.12, 0.17, 0.17), (-7.2, 2.33, s * 1.14, 0.17, 0.17), (-7.9, 2.24, s * 1.13, 0.08, 0.08)], 24)
        c.blade("skin", (-5.85, 2.16, s * 1.22), (-8.10, 2.15, s * 1.24), (-7.82, 2.06, s * 3.52), (-9.12, 2.06, s * 3.52), (0.055, 0.045), turn=0, rows=14, points=14)
        nozzle(-6.93, 2.245, s * 0.68)

        def pylon(x0, x1, z, low):
            top = 2.62
            c.blade("skin", (x0, top, s * z), (x1, top, s * z), (x0 - 0.35, low, s * z), (x1 + 0.10, low, s * z), (0.052, 0.062), rows=4, points=10)
        def tank(x, y, z):
            c.body("skin", [(x + 2.62, y, z, 0.006, 0.006), (x + 2.45, y, z, 0.075, 0.075), (x + 1.95, y, z, 0.205, 0.205), (x + 1.2, y, z, 0.31, 0.31), (x + 0.3, y, z, 0.345, 0.345), (x - 0.7, y, z, 0.34, 0.34), (x - 1.7, y, z, 0.245, 0.245), (x - 2.5, y, z, 0.105, 0.105), (x - 2.85, y, z, 0.02, 0.02)], 40)
            for k in (-0.55, 0.62):
                c.torus("frame", (x + k, y, z), (1, 0, 0), 0.343, 0.006, 48, 6)
        pylon(0.95, -1.75, 2.62, 1.72)
        tank(-0.35, 1.38, s * 2.62)
        pylon(0.15, -2.2, 3.72, 2.12)
        c.box("light", (-0.95, 2.07, s * 3.72), (2.3, 0.10, 0.11), 0.02)
        missile((0.85, 1.93, s * 3.72), 3.66, 0.089, [(1.62, 0.36, 0.05, 0.265, 0.30), (3.30, 0.33, 0.14, 0.26, 0.20)], "missile", bands=(0.33, 0.52))
        missile((1.05, 1.50, s * 1.60), 3.66, 0.089, [(1.62, 0.36, 0.05, 0.265, 0.30), (3.30, 0.33, 0.14, 0.26, 0.20)], "missile", bands=(0.33, 0.52))
        if not spread:
            c.body("cover", [(2.40, 1.92, s * 1.23, 0.33, 0.50, 0.50, 0.27), (2.46, 1.92, s * 1.23, 0.335, 0.505, 0.505, 0.27), (2.54, 1.92, s * 1.23, 0.31, 0.48, 0.48, 0.3)], 48, 0.03, raked)
            c.box("strap", (2.60 + 0.42 * (-0.25), 1.67, s * 1.23), (0.012, 0.05, 0.34), 0.004, 1)
            c.box("cover", (2.44, 1.32, s * 1.24), (0.006, 0.42, 0.07), 0.002, 1)
            c.lathe("cover", (-8.29, 2.245, s * 0.68), (-8.36, 2.245, s * 0.68), [(0.41, 0), (0.425, 0.3), (0.41, 0.8), (0.34, 1)], 44)

        hub = V((-0.98, 0.40, s * 1.62))
        c.rod("strut", (-0.10, 1.75, s * 1.12), (-0.42, 0.98, s * 1.42), 0.105, 24)
        c.rod("strut", (-0.42, 1.05, s * 1.40), (-0.98, 0.42, s * 1.46), 0.080, 22, 0.02)
        c.rod("chrome", (-1.45, 1.55, s * 1.18), (-0.98, 0.72, s * 1.44), 0.036, 18)
        c.rod("strut", (-1.62, 1.72, s * 1.16), (-1.30, 1.22, s * 1.29), 0.060, 20)
        c.rod("strut", (-0.05, 1.32, s * 1.26), (0.65, 1.72, s * 1.12), 0.040, 16)
        c.rod("steel", (hub.x, hub.y, s * 1.40), (hub.x, hub.y, s * 1.72), 0.055, 18)
        c.rod("petal", (hub.x, hub.y, s * 1.44), (hub.x, hub.y, s * 1.60), 0.19, 28)
        c.tyre(hub.x, hub.y, hub.z, 0.395, 0.285, s, bolts=9)
        c.cable("rubber", [(-0.15, 1.70, s * 1.22), (-0.35, 1.15, s * 1.50), (-0.75, 0.72, s * 1.54), (-0.95, 0.55, s * 1.46)], 0.012)
        c.cable("hydraulic", [(-0.10, 1.70, s * 1.16), (-0.42, 1.0, s * 1.53), (-0.85, 0.58, s * 1.52)], 0.008)
        door([(0.70, 1.62, s * 1.72), (0.62, 1.05, s * 1.92), (-0.35, 0.98, s * 1.95), (-0.55, 1.62, s * 1.72)], 0.018, (0, 0.33, s))
        door([(-0.75, 1.50, s * 0.62), (-0.80, 0.92, s * 0.66), (-1.95, 0.98, s * 0.66), (-2.05, 1.50, s * 0.62)], 0.016, (0, 0.05, s))
        for p, q in (((-0.7, 0.66, s * 1.46), (0.75, 0.0, s * 2.95)), ((-1.1, 0.66, s * 1.46), (-2.55, 0.0, s * 2.75))):
            c.lashing(p, q)
        c.box("greenstrip", (6.75, 2.36, s * 0.497), (0.62, 0.05, 0.008), 0.003, 1)
        c.rod("frame", (7.30, 2.10, s * 0.42), (7.36, 2.02, s * 0.60), 0.022, 14)
        c.rod("steel", (7.34, 2.02, s * 0.60), (7.68, 2.0, s * 0.605), 0.012, 12, r1=0.007)
        c.rod("steel", (6.72, 1.93, s * 0.47), (6.74, 1.90, s * 0.60), 0.012, 10)
        c.rod("steel", (6.62, 1.90, s * 0.60), (6.84, 1.90, s * 0.60), 0.016, 10, r1=0.004)
        for x, y, z in ((3.2, 1.66, 0.40), (-3.3, 1.52, 0.66)):
            c.box("light", (x, y, s * z), (0.16, 0.03, 0.10), 0.012)
        c.body("skin", [(-2.7, 2.90, s * 0.55, 0.03, 0.02), (-3.0, 2.90, s * 0.55, 0.11, 0.05), (-3.5, 2.84, s * 0.55, 0.12, 0.05), (-3.9, 2.78, s * 0.55, 0.05, 0.02)], 18)
        a = V((-7.9, 2.24, s * 1.13))
        c.rod("lens", a, a - V((0.05, 0, 0)), 0.035, 14)

    c.body("skin", [(2.35, 1.10, 0, 0.006, 0.006), (2.18, 1.10, 0, 0.075, 0.075), (1.68, 1.10, 0, 0.205, 0.205), (0.93, 1.10, 0, 0.31, 0.31), (0.03, 1.10, 0, 0.345, 0.345), (-0.97, 1.10, 0, 0.34, 0.34), (-1.97, 1.10, 0, 0.245, 0.245), (-2.77, 1.10, 0, 0.105, 0.105), (-3.1, 1.10, 0, 0.02, 0.02)], 40)
    c.blade("skin", (1.0, 1.72, 0), (-1.5, 1.72, 0), (0.85, 1.38, 0), (-1.4, 1.38, 0), (0.05, 0.055), rows=2)

    c.rod("strut", (4.55, 1.95, 0), (4.62, 0.98, 0), 0.092, 26)
    c.rod("strut", (4.605, 1.12, 0), (4.625, 0.92, 0), 0.112, 26)
    c.rod("chrome", (4.62, 0.95, 0), (4.66, 0.44, 0), 0.062, 22)
    c.rod("strut", (4.65, 0.56, 0), (4.665, 0.26, 0), 0.082, 22)
    c.rod("steel", (4.66, 0.305, -0.20), (4.66, 0.305, 0.20), 0.050, 18)
    for y0, y1 in ((0.95, 0.70), (0.45, 0.70)):
        for s in (-1, 1):
            c.rod("strut", (4.56, y0, s * 0.045), (4.38, y1, s * 0.028), 0.017, 10)
    c.rod("steel", (4.38, 0.70, -0.05), (4.38, 0.70, 0.05), 0.020, 12)
    for s in (-1, 1):
        c.rod("strut", (3.55, 1.80, s * 0.26), (4.56, 1.02, s * 0.09), 0.032, 14)
        c.tyre(4.66, 0.305, s * 0.185, 0.282, 0.168, s, bolts=6)
        if spread:
            c.rod("steel", (4.74, 0.42, s * 0.055), (5.62, 0.14, s * 0.035), 0.024, 12)
        else:
            c.rod("steel", (4.74, 0.42, s * 0.055), (5.42, 0.62, s * 0.035), 0.024, 12)
        door([(5.75, 1.70, s * 0.40), (5.70, 1.18, s * 0.50), (4.85, 1.10, s * 0.52), (4.72, 1.72, s * 0.40)], 0.014, (0, 0.15, s))
        c.lashing((4.62, 0.62, s * 0.09), (5.3, 0.0, s * 1.7))
    end = (5.62, 0.14, 0) if spread else (5.42, 0.62, 0)
    c.box("steel", end, (0.13, 0.07, 0.15), 0.02)
    door([(4.90, 0.98, -0.16), (4.90, 0.56, -0.16), (4.90, 0.56, 0.16), (4.90, 0.98, 0.16)], 0.012, (1, 0, 0))
    c.rod("frame", (4.80, 1.14, 0), (4.90, 1.14, 0), 0.075, 22)
    c.rod("lens", (4.885, 1.14, 0), (4.905, 1.14, 0), 0.062, 22)
    for k, m in enumerate(("lampred", "yellow", "lampgreen")):
        c.rod(m, (4.74, 1.26, -0.05 + 0.05 * k), (4.765, 1.26, -0.05 + 0.05 * k), 0.018, 12)
    c.cable("rubber", [(4.50, 1.90, 0.08), (4.50, 1.30, 0.13), (4.53, 0.80, 0.10), (4.60, 0.45, 0.09)], 0.011)
    c.cable("hydraulic", [(4.48, 1.90, -0.07), (4.49, 1.25, -0.13), (4.52, 0.78, -0.10), (4.60, 0.42, -0.09)], 0.008)

    c.rod("petal", (-3.95, 1.60, 0), (-7.35, 1.47, 0), 0.046, 18)
    for k in range(9):
        c.rod("white" if k % 2 else "black", (-4.3 - 0.33 * k, 1.587 - 0.0126 * k, 0), (-4.63 - 0.33 * k, 1.574 - 0.0126 * k, 0), 0.0475, 18, 0)
    c.box("steel", (-7.45, 1.445, 0), (0.30, 0.10, 0.17), 0.03)
    c.box("steel", (-7.62, 1.39, 0), (0.10, 0.16, 0.12), 0.03)
    for x, y, h, l in ((-0.75, 3.20, 0.24, 0.26), (3.05, 1.70, -0.24, 0.24), (6.55, 1.72, -0.17, 0.16), (-2.9, 1.58, -0.18, 0.2)):
        c.blade("frame", (x, y, 0), (x - l, y, 0), (x - l * 0.55, y + h, 0), (x - l * 0.98, y + h, 0), (0.09, 0.09), rows=2, points=6, edge=0.002)
    c.rod("lampred", (0.55, 3.39, 0), (0.55, 3.45, 0), 0.045, 18, 0.02)
    c.body("black", [(8.05, 2.44, 0, 0.012, 0.012), (7.9, 2.458, 0, 0.055, 0.018), (7.5, 2.52, 0, 0.055, 0.018), (7.36, 2.545, 0, 0.012, 0.012)], 16)
    for s in (-1, 1):
        c.box("hole", (7.32, 2.60, s * 0.13), (0.30, 0.012, 0.045), 0.005, 1)

    for s in (-1, 1):
        along = (s, 0, 0)
        c.mark("modex", (6.42, 2.32, s * 3), along, (0, 1, 0), 0.36)
        c.mark("insignia", (3.72, 2.18, s * 3), along, (0, 1, 0), 0.44)
        c.mark("squadron", (-0.2, 3.02, s * 3), along, (0, 1, 0), 0.20)
        c.mark("navy", (-4.55, 2.18, s * 3), along, (0, 1, 0), 0.26)
        c.mark("tail", (-5.05, 4.12, s * 4), along, (0, 1, 0), 0.62)
        c.mark("modex", (-5.92, 4.78, s * 4), along, (0, 1, 0), 0.17)
        c.mark("modex", (-1.8, 6, s * 3.2), (0, 0, 1), (1, 0, 0), 0.5)
    if spread:
        c.mark("insignia", (-1.95, 6, -5.3), (0, 0, 1), (1, 0, 0), 0.66)


def tractor():
    side = 0.92
    f = c
    hoodline = [(2.12, 0.50), (2.16, 0.62), (2.13, 1.02), (2.02, 1.10), (0.30, 1.14), (0.22, 1.12), (0.22, 0.50)]
    with c.frame(Matrix.Identity(4)):
        nose = [(2.13, 0.44), (2.13, 0.98), (2.06, 1.03), (0.34, 1.06), (0.28, 1.02), (0.28, 0.44)]
        c.prism("skin", nose, -0.80, 0.80, 0.022, 3)
        c.prism("skin", [(2.05, 1.02), (2.00, 1.13), (0.36, 1.165), (0.29, 1.15), (0.29, 1.03)], -0.79, 0.79, 0.035, 4)
        arch = lambda cx, r, x0, x1, top, base: [(x0, base), (x0, top), (x1, top), (x1, base), *[(cx + r * cos(t), max(0.44 + r * sin(t), base)) for t in np.linspace(0, pi, 15)]]
        for s in (-1, 1):
            z0, z1 = sorted((s * 0.70, s * side))
            c.prism("skin", [(2.06, 0.44), (2.06, 0.93), (1.98, 0.99), (0.36, 1.02), (0.30, 0.98), (0.30, 0.44), *[(1.20 + 0.47 * cos(t), 0.40 + 0.47 * sin(t)) for t in np.linspace(pi, 0, 17)]], z0, z1, 0.016, 2)
            c.prism("skin", [(-0.50, 0.40), (-0.50, 1.04), (-0.56, 1.10), (-2.12, 1.10), (-2.18, 1.04), (-2.18, 0.40), (-1.80, 0.40), *[(-1.20 + 0.60 * cos(t), 0.47 + 0.60 * sin(t)) for t in np.linspace(pi, 0, 19)]], z0, z1, 0.016, 2)
        c.prism("skin", [(-0.50, 0.36), (-0.50, 1.06), (-0.54, 1.10), (-2.12, 1.10), (-2.18, 1.04), (-2.18, 0.36)], -0.72, 0.72, 0.02, 3)
    c.box("skin", (-1.35, 1.108, 0), (1.52, 0.014, 1.72), 0.004)
    c.box("dark", (-0.1, 0.42, 0), (4.0, 0.16, 1.10), 0.02)
    c.box("deckblack", (-0.11, 0.50, 0.42), (0.80, 0.03, 0.98), 0.006)
    c.box("skin", (-0.11, 0.75, -0.42), (0.82, 0.62, 0.94), 0.02)
    c.box("skin", (-0.11, 1.066, -0.42), (0.80, 0.014, 0.90), 0.004)
    c.box("olive", (-0.30, 0.74, 0.40), (0.44, 0.10, 0.48), 0.035, 4)
    c.box("dark", (-0.30, 0.61, 0.40), (0.40, 0.18, 0.44), 0.02)
    c.box("olive", (-0.485, 0.98, 0.40), (0.09, 0.40, 0.48), 0.035, 4)
    c.box("strap", (-0.28, 0.797, 0.33), (0.36, 0.010, 0.05), 0.003, 1)
    c.prism("dark", [(0.28, 0.66), (0.28, 1.08), (0.20, 1.10), (0.10, 0.92), (0.16, 0.66)], 0.04, 0.86, 0.012, 2)
    with c.turned((0.150, 1.005, 0.44), "Z", 28):
        for k, z in enumerate((-0.26, -0.14, -0.02, 0.10, 0.24)):
            c.rod("steel", (-0.012, 0, z), (0.006, 0, z), 0.043, 24)
            c.rod("black", (-0.015, 0, z), (0, 0, z), 0.036, 24)
            c.box("white", (-0.0165, 0.010, z), (0.002, 0.030, 0.004), 0.0005, 1)
        for k in range(8):
            c.rod("steel" if k % 3 else "lampred", (-0.03, -0.085, -0.27 + 0.075 * k), (0, -0.085, -0.27 + 0.075 * k), 0.009, 10)
    hub, axis = V((-0.085, 1.06, 0.40)), V((-0.80, 0.60, 0)).normalized()
    c.rod("dark", (0.18, 0.86, 0.40), hub, 0.024, 16)
    c.torus("black", hub, axis, 0.185, 0.0135, 56, 12)
    c.rod("black", hub - axis * 0.03, hub + axis * 0.015, 0.040, 22, 0.01)
    for t in (90, 210, 330):
        q = V((0, 0, 1)) * cos(math.radians(t)) + axis.cross(V((0, 0, 1))) * sin(math.radians(t))
        c.rod("steel", hub, hub + q * 0.18, 0.009, 10)
    for z in (0.26, 0.55):
        c.box("rubber", (0.11, 0.60, z), (0.03, 0.12, 0.08), 0.008)
    c.rod("steel", (0.02, 0.52, 0.10), (-0.06, 0.94, 0.09), 0.009, 10)
    c.rod("black", (-0.055, 0.92, 0.09), (-0.068, 0.985, 0.088), 0.022, 16, 0.012)

    front = 2.135
    with c.wall((front, 0, 0), (0, 0, -1), (0, 1, 0)):
        c.box("hole", (0, 0.735, 0.002), (1.16, 0.40, 0.012), 0.006)
        for k in range(8):
            c.box("skin", (0, 0.565 + 0.049 * k, 0.018), (1.16, 0.026, 0.034), 0.008)
        for u in (-0.59, 0.59):
            c.box("skin", (u, 0.735, 0.014), (0.03, 0.44, 0.04), 0.008)
        for s in (-1, 1):
            u = s * 0.70
            c.rod("dark", (u, 0.80, 0), (u, 0.80, 0.035), 0.088, 30, 0.008)
            c.lathe("steel", (u, 0.80, 0.03), (u, 0.80, 0.045), [(0.086, 0), (0.086, 0.7), (0.074, 1), (0.070, 0.6)], 30)
            c.lathe("lens", (u, 0.80, 0.025), (u, 0.80, 0.055), [(0.072, 0), (0.062, 0.5), (0.034, 0.9), (0.002, 1)], 28)
            c.rod("orange", (u, 0.645, 0), (u, 0.645, 0.03), 0.034, 20)
            c.tube("cover", c.curve([(s * 0.86, 0.56, 0.02), (s * 0.86, 0.56, 0.09), (s * 0.86, 0.66, 0.11), (s * 0.86, 0.68, 0.03)], 6), 0.017, 12)
        c.box("cover", (0, 0.42, 0.10), (0.16, 0.05, 0.14), 0.014)
        c.box("cover", (0, 0.33, 0.10), (0.16, 0.04, 0.14), 0.014)
        c.rod("steel", (0, 0.27, 0.13), (0, 0.50, 0.13), 0.022, 16)
        c.torus("steel", (0, 0.525, 0.13), (0, 0, 1), 0.026, 0.007, 20, 8)
    c.prism("skin", [(2.02, 0.20), (2.20, 0.20), (2.24, 0.24), (2.24, 0.46), (2.20, 0.50), (2.02, 0.50)], -0.95, 0.95, 0.014, 3)
    for s in (-1, 1):
        z0, z1 = sorted((s * 0.90, s * 0.95))
        c.prism("skin", [(2.22, 0.20), (2.22, 0.50), (1.62, 0.50), (1.70, 0.22)], z0, z1, 0.010, 2)
    with c.wall((1.95, 1.11, 0), (0, 0, -1), (-0.10, 1, 0)):
        for u in (-0.36, 0.36):
            c.box("skin", (u, -0.008, 0.052), (0.60, 0.085, 0.02), 0.006)
            c.box("hole", (u, -0.008, 0.062), (0.55, 0.055, 0.006), 0.002, 1)
            for k in range(28):
                x = u - 0.27 + 0.02 * k
                for d in (-1, 1):
                    c.rod("steel", (x - d * 0.012, -0.034, 0.066), (x + d * 0.012, 0.018, 0.066), 0.0022, 4, 0)
    for s in (-1, 1):
        c.box("yellow", (1.90, 1.148, s * 0.74), (0.13, 0.012, 0.05), 0.003, 1)
        c.box("yellow", (0.40, 1.166, s * 0.70), (0.05, 0.010, 0.12), 0.003, 1)
        c.box("hole", (0.86, 1.09, s * 0.792), (0.42, 0.075, 0.006), 0.002, 1)
        for k in range(9):
            c.box("skin", (0.68 + 0.045 * k, 1.09, s * 0.797), (0.016, 0.075, 0.010), 0.003, 1)
        c.tyre(1.20, 0.385, s * 0.80, 0.385, 0.25, s, bolts=8)
        c.tyre(-1.20, 0.47, s * 0.77, 0.47, 0.32, s, hub=0.55, bolts=10)
        for cx, r in ((1.20, 0.385), (-1.20, 0.47)):
            wide = 0.25 if r < 0.4 else 0.32
            zc = s * (0.80 if r < 0.4 else 0.77)
            for k in range(34):
                t = tau * k / 34
                with c.frame(Matrix.Translation(V((cx, r, zc))) @ Matrix.Rotation(t, 4, "Z")):
                    for e in (-1, 1):
                        c.box("tyre", (r + 0.004, 0.010 * e, e * wide * 0.27), (0.018, 0.036, wide * 0.42), 0.004, 1)
        for x, y in ((0.05, 0.505), (-0.36, 0.505)):
            c.box("steel", (x, y, s * 0.90), (0.20, 0.02, 0.06), 0.004, 1)
        for x in (0.36, -0.62, -2.05):
            c.box("steel", (x, 0.96, s * 0.928), (0.09, 0.05, 0.012), 0.004)
            c.tube("steel", c.curve([(x - 0.03, 0.96, s * 0.93), (x - 0.03, 0.92, s * 0.955), (x + 0.03, 0.92, s * 0.955), (x + 0.03, 0.96, s * 0.93)], 5), 0.007, 8)
        c.box("skin", (-1.80, 0.80, s * 0.928), (0.50, 0.44, 0.018), 0.008)
        for y in (0.65, 0.95):
            c.rod("steel", (-2.00, y - 0.03, s * 0.94), (-2.00, y + 0.03, s * 0.94), 0.010, 10)
        c.box("steel", (-1.62, 0.80, s * 0.942), (0.05, 0.08, 0.016), 0.005)
        c.rod("lampred", (-2.18, 0.90, s * 0.78), (-2.20, 0.90, s * 0.78), 0.050, 22, 0.008)
        c.rod("orange", (-2.18, 0.76, s * 0.78), (-2.20, 0.76, s * 0.78), 0.036, 20, 0.008)
        c.box("yellow", (-2.0, 1.118, s * 0.80), (0.24, 0.010, 0.05), 0.003, 1)
        c.tube("steel", c.curve([(-0.66, 1.10, s * 0.82), (-0.66, 1.20, s * 0.82), (-0.96, 1.20, s * 0.82), (-0.96, 1.10, s * 0.82)], 6), 0.013, 10)
    c.prism("skin", [(-2.14, 0.24), (-2.14, 0.52), (-2.30, 0.52), (-2.34, 0.48), (-2.34, 0.28), (-2.30, 0.24)], -0.92, 0.92, 0.014, 3)
    c.box("steel", (-2.38, 0.46, 0), (0.16, 0.05, 0.22), 0.012)
    c.box("steel", (-2.38, 0.33, 0), (0.16, 0.05, 0.22), 0.012)
    c.rod("steel", (-2.40, 0.27, 0), (-2.40, 0.56, 0), 0.024, 16)
    c.box("orange", (-1.15, 1.17, -0.42), (0.52, 0.10, 0.14), 0.02)
    c.box("orange", (-1.05, 1.17, -0.62), (0.52, 0.10, 0.14), 0.02)
    for k in range(2):
        c.tube("chain", c.curve([(-1.38 + 0.52 * k, 1.21, -0.42 - 0.2 * k), (-1.45 + 0.52 * k, 1.26, -0.42), (-1.40, 1.24, -0.30)], 6), 0.010, 8)
    for row in range(3):
        path = c.curve([(-1.75 + 0.12 * row, 1.135 + 0.03 * row, 0.62), (-1.35, 1.14 + 0.03 * row, 0.30 + 0.12 * row), (-0.95 + 0.1 * row, 1.14 + 0.03 * row, 0.66), (-0.72, 1.14, 0.25 + 0.1 * row)], 9)
        for p, q in zip(path, path[1:]):
            way = (q - p).normalized()
            m = p.lerp(q, 0.5)
            s1 = way.cross(V((0, 1, 0))).normalized()
            for h, ax in ((0.25, s1), (0.75, V((0, 1, 0)))):
                cc = p.lerp(q, h)
                c.tube("chain", [cc + way * 0.040 * cos(t) + ax * 0.018 * sin(t) for t in (tau * j / 8 for j in range(8))], 0.0062, 4, closed=True)
    c.rod("cover", (-1.93, 1.20, 0.30), (-1.93, 1.20, 0.78), 0.085, 28, 0.03)
    c.rod("brass", (-1.93, 1.20, 0.78), (-1.93, 1.20, 0.86), 0.025, 14)
    c.rod("dark", (0.60, 1.14, -0.70), (0.60, 1.34, -0.70), 0.034, 18)
    c.box("steel", (0.60, 1.35, -0.70), (0.10, 0.012, 0.09), 0.004)
    c.rod("orange", (-0.60, 1.10, -0.80), (-0.60, 1.20, -0.80), 0.050, 22, 0.02)
    for s in (-1, 1):
        c.mark("unit", (0.98, 0.93, s * 2), (s, 0, 0), (0, 1, 0), 0.085)


if __name__ == "__main__":
    if KIND in ("cart", "crane"):
        import airwing_carts
        getattr(airwing_carts, KIND)(c, sys.modules[__name__])
    elif KIND not in ("hornet", "tractor"):
        import airwing_props
        getattr(airwing_props, KIND)(c, sys.modules[__name__])
    elif KIND == "hornet":
        hornet("spread" in NAME)
    else:
        tractor()

    from airwing_finish import finish
    finish(c, NAME, KIND, LOOK, sys.modules[__name__])
