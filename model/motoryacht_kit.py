"""Surfaces, panes, decks and rails for the motor yacht."""
from forge import *
from motoryacht_lines import UPPER
from room_kit import R, between, f, pick, room


def sheet(mat, rows, ref, flip=False, closed=False):
    """skins a grid of points, facing away from `ref`; mat may name each band of rows"""
    n = len(rows[0])
    around = n if closed else n - 1
    towards = 0
    quads = []
    for i in range(len(rows) - 1):
        for k in range(around):
            a, b, c, d = rows[i][k], rows[i][(k + 1) % n], rows[i + 1][(k + 1) % n], rows[i + 1][k]
            normal = (c - a).cross(d - b)
            towards += normal.dot((a + b + c + d) / 4 - V(ref))
            quads.append((i, k))
    turn = (towards < 0) != flip
    bands = {}
    for i, k in quads:
        bands.setdefault(mat(i) if callable(mat) else mat, []).append((i, k))
    flat = [p for row in rows for p in row]
    for name, band in bands.items():
        if name is None:
            continue
        faces = []
        for i, k in band:
            q = [i * n + k, i * n + (k + 1) % n, (i + 1) * n + (k + 1) % n, (i + 1) * n + k]
            q = [v for j, v in enumerate(q) if (flat[v] - flat[q[j - 1]]).length > 1e-5]
            if len(q) > 2:
                faces.append(q[::-1] if turn else q)
        used = sorted({v for q in faces for v in q})
        at = {v: j for j, v in enumerate(used)}
        f.add(name, [flat[v] for v in used], [[at[v] for v in q] for q in faces])


def rounded(corners, steps=7):
    """a closed outline from (x, y, radius) corners"""
    out, n = [], len(corners)
    for i, (x, y, r) in enumerate(corners):
        p, a, b = V((x, y)), V(corners[i - 1][:2]), V(corners[(i + 1) % n][:2])
        u, v = (a - p).normalized(), (b - p).normalized()
        half = math.acos(max(-1, min(1, u.dot(v)))) / 2
        if r < 1e-4 or half > math.pi / 2 - 1e-3:
            out += [p] * (steps + 1)
            continue
        cut = min(r / math.tan(half), 0.48 * (a - p).length, 0.48 * (b - p).length)
        r = cut * math.tan(half)
        centre = p + (u + v).normalized() * (r / math.sin(half))
        s, e = p + u * cut - centre, p + v * cut - centre
        sweep = math.atan2(s.x * e.y - s.y * e.x, s.dot(e))
        for k in range(steps + 1):
            t = sweep * k / steps
            out.append(centre + V((s.x * math.cos(t) - s.y * math.sin(t), s.x * math.sin(t) + s.y * math.cos(t))))
    return out


def mirrored(side):
    """closes a port-side outline given from bow to stern as (x, y, r)"""
    return side + [(x, -y, r) for x, y, r in side[::-1]]


def outward(path):
    n, out = len(path), []
    middle = sum(path, V((0, 0))) / n
    area = sum(path[i - 1].x * path[i].y - path[i].x * path[i - 1].y for i in range(n))
    for i, p in enumerate(path):
        a, b = p - path[i - 1], path[(i + 1) % n] - p
        j = 1
        while a.length < 1e-6:
            j += 1
            a = p - path[i - j]
        j = 1
        while b.length < 1e-6:
            j += 1
            b = path[(i + j) % n] - p
        a, b = a.normalized(), b.normalized()
        d = (a + b).normalized()
        m = V((d.y, -d.x)) * (1 if area > 0 else -1)
        out.append(m / max(m.dot(V((a.y, -a.x)) * (1 if area > 0 else -1)), 0.5))
    return out


def flat(mat, path, z, up=True):
    """fills an outline that is symmetric about y = 0"""
    bm = bmesh.new()
    ring = []
    for p in path:
        if not ring or (V((*p, z)) - ring[-1].co).length > 1e-4:
            ring.append(bm.verts.new((p.x, p.y, z)))
    if (ring[0].co - ring[-1].co).length < 1e-4:
        bm.verts.remove(ring.pop())
    bm.faces.new(ring)
    bmesh.ops.triangulate(bm, faces=bm.faces[:], ngon_method="BEAUTY")
    bm.normal_update()
    for face in bm.faces:
        if (face.normal.z > 0) != up:
            face.normal_flip()
    f.take(mat, bm)


def swept(mat, path, profile, ref, closed=True, flip=False):
    """carries (outward, height) pairs round an outline"""
    normals = outward(path)
    sheet(mat, [[V((*(p + m * o), z)) for p, m in zip(path, normals)] for o, z in profile], ref, flip, closed)


def slab(path, top, thick, margin=0.16, tread="teak", soffit="soffit", nose=0.055):
    c = sum(path, V((0, 0))) / len(path)
    ref = (c.x, c.y, top - thick / 2)
    under = top - thick
    swept("gloss", path, [(-margin, top), (-nose, top)] + [(-nose + nose * math.sin(a), top - nose + nose * math.cos(a)) for a in np.linspace(0.2, math.pi / 2, 6)] + [(0, under + 0.10), (-0.03, under + 0.03), (-0.10, under), (-0.30, under)], ref)
    inner = [p - m * margin for p, m in zip(path, outward(path))]
    flat(tread, inner, top)
    flat(soffit, [p - m * 0.30 for p, m in zip(path, outward(path))], under, up=False)


class Skin:
    """a wall lofted between two outlines, addressed by metres along the lower one and by height"""
    def __init__(self, low, high, z0, z1, closed=True):
        self.low, self.high, self.z0, self.z1, self.closed = low, high, z0, z1, closed
        ring = low + low[:1] if closed else low
        self.along = np.concatenate([[0], np.cumsum([(b - a).length for a, b in zip(ring, ring[1:])])])
        self.long = self.along[-1]

    def __call__(self, s, z):
        s = s % self.long if self.closed else min(max(s, 0), self.long)
        i = min(int(np.searchsorted(self.along, s, "right")) - 1, len(self.along) - 2)
        t = (s - self.along[i]) / max(self.along[i + 1] - self.along[i], 1e-9)
        n, h = len(self.low), (z - self.z0) / (self.z1 - self.z0)
        a, b = self.low[i].lerp(self.low[(i + 1) % n], t), self.high[i].lerp(self.high[(i + 1) % n], t)
        return V((*a.lerp(b, h), z))

    def find(self, x, y):
        """metres along to the point of the lower outline nearest (x, y)"""
        best = min(np.linspace(0, self.long, 2400), key=lambda s: (self(s, self.z0).xy - V((x, y))).length)
        return float(best)

    def wall(self, mat, ref, gaps=(), step=0.35, band=None, flip=False):
        """gaps lists (s0, s1, z0, z1) openings"""
        cuts = sorted({round(float(s), 5) for s in self.along} | {round(v % self.long, 5) for g in gaps for v in g[:2]})
        fine = []
        for a, b in zip(cuts, cuts[1:]):
            m = max(int(math.ceil((b - a) / step)), 1) if gaps else 1
            fine += [a + (b - a) * k / m for k in range(m)]
        fine.append(cuts[-1])
        z0, z1 = band or (self.z0, self.z1)
        heights = sorted({z0, z1} | {v for g in gaps for v in g[2:] if z0 < v < z1})
        inside = lambda s, z: any((s0 < s < s1 or s0 < s + self.long < s1) and z0 < z < z1 for s0, s1, z0, z1 in gaps)
        verts = [[self(min(s, self.long - 1e-6), z) for s in fine] for z in heights]
        towards = 0
        for i in range(len(heights) - 1):
            for k in range(len(fine) - 1):
                a, b, c, d = verts[i][k], verts[i][k + 1], verts[i + 1][k + 1], verts[i + 1][k]
                towards += (c - a).cross(d - b).dot((a + c) / 2 - V(ref))
        n, faces = len(fine), []
        for i in range(len(heights) - 1):
            for k in range(n - 1):
                if inside((fine[k] + fine[k + 1]) / 2, (heights[i] + heights[i + 1]) / 2):
                    continue
                q = [i * n + k, i * n + k + 1, (i + 1) * n + k + 1, (i + 1) * n + k]
                faces.append(q if (towards > 0) != flip else q[::-1])
        f.add(mat, [p for row in verts for p in row], faces)


def normal_of(surface, u, v, ref):
    e = 0.01
    n = (surface(u + e, v) - surface(u - e, v)).cross(surface(u, v + e) - surface(u, v - e)).normalized()
    return n if n.dot(surface(u, v) - V(ref)) > 0 else -n


def pane(surface, u0, u1, v0, v1, r, mat, ref, proud=0.012, trim=None, thick=0.012, lean=0.0, step=0.22):
    """a rounded panel lying on a surface; lean slants its ends"""
    r = min(r, (v1 - v0) / 2 - 1e-3, (u1 - u0) / 2 - 1e-3)
    us = [u0 + r - r * math.cos(a) for a in np.linspace(0, math.pi / 2, 7)]
    n = max(int((u1 - u0 - 2 * r) / step), 1)
    us += [u0 + r + (u1 - u0 - 2 * r) * k / n for k in range(1, n)]
    us += [u1 - r + r * math.sin(a) for a in np.linspace(0, math.pi / 2, 7)]
    low, high = [], []
    for u in us:
        d = max(u0 + r - u, u - u1 + r, 0)
        cut = r - math.sqrt(max(r * r - d * d, 0))
        for row, v in ((low, v0 + cut), (high, v1 - cut)):
            at = u + lean * (v - (v0 + v1) / 2)
            row.append((at, v))
    lift = lambda uv, d: surface(*uv) + normal_of(surface, *uv, ref) * d
    sheet(mat, [[lift(p, proud) for p in low], [V(lift(((a[0] + b[0]) / 2, (a[1] + b[1]) / 2), proud)) for a, b in zip(low, high)], [lift(p, proud) for p in high]], ref)
    loop = low + high[::-1]
    middle = sum((lift(p, 0) for p in loop), V((0, 0, 0))) / len(loop)
    sheet(trim or mat, [[lift(p, proud) for p in loop], [lift(p, -0.01) for p in loop]], middle, closed=True)
    if trim:
        ring = []
        for p in loop:
            q = lift(p, proud)
            if not ring or (q - ring[-1]).length > 1e-3:
                ring.append(q)
        if (ring[0] - ring[-1]).length < 1e-3:
            ring.pop()
        f.tube(trim, ring, thick, 6, closed=True)


def rail(path, tall=1.05, wires=3, cap="steel", glazed=False, every=1.35, lean=0.0, ends=True):
    """stanchions, wires or glass and a top rail along a line of deck points"""
    pts = [V(p) for p in path]
    long = np.concatenate([[0], np.cumsum([(b - a).length for a, b in zip(pts, pts[1:])])])

    def at(s):
        i = min(max(int(np.searchsorted(long, s, "right")) - 1, 0), len(pts) - 2)
        return pts[i].lerp(pts[i + 1], (s - long[i]) / max(long[i + 1] - long[i], 1e-9))
    up = V((0, 0, 1))
    n = max(round(long[-1] / every), 1)
    posts = [at(long[-1] * k / n) for k in range(n + 1)]
    for p in posts:
        f.lathe("steel", p, p + up * 0.02, [(0.045, 0), (0.045, 0.5), (0.03, 1)], 16)
        f.rod("steel", p, p + up * tall, 0.019, 12, 0.001)
    lift = lambda h: [p + up * h for p in pts]
    f.tube(cap, lift(tall), 0.026 if cap == "steel" else 0.036, 12)
    if glazed:
        for k in range(n):
            a, b = long[-1] * k / n + 0.05, long[-1] * (k + 1) / n - 0.05
            m = max(int((b - a) / 0.3), 1)
            line = [at(a + (b - a) * j / m) for j in range(m + 1)]
            for d in (-1, 1):
                off = [(line[min(j + 1, m)] - line[max(j - 1, 0)]).normalized().cross(up) * (0.006 * d) for j in range(m + 1)]
                c = sum(line, V((0, 0, 0))) / len(line)
                sheet("clear", [[p + o + up * 0.09 for p, o in zip(line, off)], [p + o + up * (tall - 0.06) for p, o in zip(line, off)]], c - off[0] * 50)
    else:
        for k in range(1, wires + 1):
            f.tube("steel", lift(tall * k / (wires + 1)), 0.0075, 6)


def cushion(x, y, z, long, wide, tall, mat="cushion", r=0.06, turn=0):
    with f.turned((x, y, z), "Z", turn):
        f.box(mat, (0, 0, tall / 2), (long, wide, tall), r, 4)
        for s in (-1, 1):
            f.tube("piping", [V((sx * (long / 2 - r * 0.45), sy * (wide / 2 - r * 0.45), tall / 2 + s * (tall / 2 - r * 0.45))) for sx, sy in ((-1, -1), (1, -1), (1, 1), (-1, 1))], 0.004, 5, closed=True)


def strip(mat, points, wide, thick, face, bevel=0.004):
    """a flat bar bent along a line, `face` pointing out of its broad side"""
    rows = []
    for i, p in enumerate(points):
        along = (points[min(i + 1, len(points) - 1)] - points[max(i - 1, 0)]).normalized()
        n = V(face(p) if callable(face) else face)
        n = (n - along * n.dot(along)).normalized()
        across = along.cross(n)
        w, t, b = wide / 2, thick, min(bevel, wide * 0.4, thick * 0.8)
        rows.append([p + across * u + n * h for u, h in ((-w, 0), (-w, t - b), (-w + b, t), (w - b, t), (w, t - b), (w, 0))])
    n = len(rows[0])
    verts = [q for row in rows for q in row]
    faces = [[i * n + k, i * n + (k + 1) % n, (i + 1) * n + (k + 1) % n, (i + 1) * n + k] for i in range(len(rows) - 1) for k in range(n)]
    faces += [list(range(n))[::-1], [(len(rows) - 1) * n + k for k in range(n)]]
    bm = bmesh.new()
    made = [bm.verts.new(v) for v in verts]
    for q in faces:
        bm.faces.new([made[k] for k in q])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    f.take(mat, bm)


def plate(mat, outline, z, holes=(), up=True):
    """a level sheet with round holes cut through it"""
    bm = bmesh.new()
    edges = []
    for ring in (outline, *holes):
        made = [bm.verts.new((x, y, z)) for x, y in ring]
        edges += [bm.edges.new((a, b)) for a, b in zip(made, made[1:] + made[:1])]
    bmesh.ops.triangle_fill(bm, use_beauty=True, use_dissolve=False, edges=edges)
    bm.normal_update()
    for face in bm.faces:
        if (face.normal.z > 0) != up:
            face.normal_flip()
    f.take(mat, bm)


def panel(mat, points, facing):
    """one flat sheet seen from the side `facing` points to"""
    normal = sum(((a - points[0]).cross(b - points[0]) for a, b in zip(points[1:], points[2:])), V((0, 0, 0)))
    f.add(mat, points if normal.dot(V(facing)) > 0 else points[::-1], [list(range(len(points)))])


def circle(x, y, r, n=40):
    return [(x + r * math.cos(k * math.tau / n), y + r * math.sin(k * math.tau / n)) for k in range(n)]


def lettering(text, high, thick, mat, face="Georgia.ttf", mirrored=False, painted=False):
    """raised letters centred on the current frame's origin, reading along local x"""
    curve = bpy.data.curves.new("letters", "FONT")
    curve.body, curve.size, curve.extrude, curve.bevel_depth, curve.bevel_resolution = text, high, thick, thick * 0.35, 1
    if painted:
        curve.extrude, curve.bevel_depth = 0, 0
    curve.align_x, curve.align_y, curve.resolution_u, curve.space_character = "CENTER", "CENTER", 2 if painted else 5, 1.14
    curve.font = bpy.data.fonts.load(f"/System/Library/Fonts/Supplemental/{face}", check_existing=True)
    ob = bpy.data.objects.new("letters", curve)
    bpy.context.scene.collection.objects.link(ob)
    mesh = bpy.data.meshes.new_from_object(ob.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    way = -1 if mirrored else 1
    f.add(mat, [V((v.co.x * way, v.co.y, v.co.z)) for v in mesh.vertices], [list(p.vertices)[::way] for p in mesh.polygons])
    bpy.data.objects.remove(ob)


UPPER_TOP = 7.42
WHEELHOUSE = {"sill": 1.02, "head": 2.08, "aft": 4.3}
KNUCKLES = ((9.6, 1.9), (8.3, 3.05))


def wheelhouse(aft=None, inset=0.0, z=0.0):
    """the upper house, or only its wheelhouse when `aft` closes it off, with its glazing seams in metres along"""
    slope = lambda a, b: a[1] + (b[1] - a[1]) * ((aft or b[0]) - a[0]) / (b[0] - a[0])
    ends = ((-10.0, 3.30), (-9.5, 3.12)) if aft is None else ((aft, slope(KNUCKLES[1], (-10.0, 3.30))), (aft, slope((6.5, 2.80), (-9.5, 3.12))))
    r = 0.45 if aft is None else 0.02
    low = rounded(mirrored([(*KNUCKLES[0], 0.10), (*KNUCKLES[1], 0.35), (*ends[0], r)]))
    high = rounded(mirrored([(7.4, 1.75, 0.10), (6.5, 2.80, 0.35), (*ends[1], r)]))
    if inset:
        low, high = ([p - m * inset for p, m in zip(path, outward(path))] for path in (low, high))
    skin = Skin(low, high, z, z + UPPER_TOP - UPPER)
    at = lambda x, y: skin.find(x, y)
    port, starboard = at(WHEELHOUSE["aft"], 3.1), at(WHEELHOUSE["aft"], -3.1) - skin.long
    shoulder, corner = at(*KNUCKLES[1]), at(*KNUCKLES[0])
    left, bend = at(KNUCKLES[1][0], -KNUCKLES[1][1]) - skin.long, at(KNUCKLES[0][0], -KNUCKLES[0][1]) - skin.long
    middle = [v if v < skin.long / 2 else v - skin.long for v in (at(9.6, 0.6333), at(9.6, -0.6333))]
    seams = sorted([port, (port + shoulder) / 2, shoulder, corner, *middle, bend, left, (left + starboard) / 2, starboard])
    return skin, seams
