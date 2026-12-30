"""Plating, rails, windows, wire and netting shared by the trawler's hull, deck gear and wheelhouse"""
from motorlifeboat_kit import SIDES, UP, handrail, outline, quad_wall, tidy
from motoryacht_kit import *

FORE = V((1, 0, 0))


def starboard_or_port(side):
    """the rightward direction of a wall that faces out to that side"""
    return V((-side, 0, 0))


def grid(mat, rows, out, keep=None):
    """a sheet of points facing along out(point), leaving open the cells keep() refuses"""
    n = len(rows[0])
    points, faces = [V(p) for row in rows for p in row], []
    for i in range(len(rows) - 1):
        for k in range(n - 1):
            q = [i * n + k, i * n + k + 1, (i + 1) * n + k + 1, (i + 1) * n + k]
            q = [v for j, v in enumerate(q) if (points[v] - points[q[j - 1]]).length > 1e-5]
            if len(q) < 3 or (keep and not keep(sum((points[v] for v in q), V((0, 0, 0))) / len(q))):
                continue
            normal = sum(((points[a] - points[q[0]]).cross(points[b] - points[q[0]]) for a, b in zip(q[1:], q[2:])), V((0, 0, 0)))
            middle = sum((points[v] for v in q), V((0, 0, 0))) / len(q)
            faces.append(q if normal.dot(V(out(middle))) > 0 else q[::-1])
    f.add(mat, points, faces)


def pipe_rail(path, tall=1.0, bars=2, every=1.3, mat="railing", r=0.021):
    path = [V(p) for p in path]
    long = np.cumsum([0] + [(b - a).length for a, b in zip(path, path[1:])])
    count = max(round(long[-1] / every), 1)
    for k in range(count + 1):
        d = long[-1] * k / count
        i = min(int(np.searchsorted(long, d, "right")) - 1, len(path) - 2)
        foot = path[i].lerp(path[i + 1], (d - long[i]) / max(long[i + 1] - long[i], 1e-9))
        f.rod(mat, foot, foot + UP * tall, r, 10, 0.001)
        f.lathe(mat, foot, foot + UP * 0.03, [(r + 0.022, 0), (r + 0.022, 0.4), (r, 1)], 12)
    for k in range(1, bars + 2):
        f.tube(mat, [p + UP * tall * k / (bars + 1) for p in path], r if k == bars + 1 else r * 0.75, 10)


def ladder(foot, top, right, wide=0.40, mat="railing"):
    foot, top, right = V(foot), V(top), V(right).normalized()
    for s in SIDES:
        f.rod(mat, foot + right * s * wide / 2, top + right * s * wide / 2, 0.020, 10)
    count = round((top - foot).length / 0.30)
    for k in range(1, count):
        p = foot.lerp(top, k / count)
        f.rod(mat, p - right * wide / 2, p + right * wide / 2, 0.013, 8)


def opening(corners, r=0.07, deep=0.06):
    """a window clamped in its rubber; returns the hole the wall needs"""
    hole = tidy(outline(corners, r))
    middle = sum(hole, V((0, 0))) / len(hole)
    swept("black", hole, [(0.0, -deep), (0.0, 0.012)], (*middle, -deep / 2), flip=True)
    swept("black", hole, [(-0.012, 0.012), (0.035, 0.012), (0.040, 0.0)], (*middle, -9))
    swept("lining", hole, [(0.0, -deep - 0.002), (0.05, -deep - 0.012), (0.05, -deep)], (*middle, 9))
    flat("pane", hole, -0.014)
    flat("pane", hole, -0.020, up=False)
    return [(p.x, p.y) for p in hole]


def port(at, out, r=0.17):
    """a round light with a heavy bolted rim"""
    at, out = V(at), V(out).normalized()
    f.lathe("steel", at - out * 0.02, at + out * 0.045, [(r + 0.055, 0), (r + 0.055, 0.5), (r + 0.040, 1), (r, 1), (r, 0.4)], 28)
    f.lathe("glass", at, at + out * 0.018, [(r, 0), (r, 0.9), (0.002, 1)], 28)
    right = out.cross(UP).normalized()
    for k in range(8):
        a = math.tau * k / 8
        p = at + (right * math.cos(a) + UP * math.sin(a)) * (r + 0.028)
        f.lathe("steel", p + out * 0.04, p + out * 0.058, [(0.014, 0), (0.014, 0.7), (0.006, 1)], 6)


def watertight(origin, right, wide=0.72, tall=1.68, mat="white"):
    """a steel door in its coaming, with six dogs and a round light; the sill stands at the origin"""
    with f.wall(origin, right, UP):
        c = (0, tall / 2 + 0.10, 0)
        f.surround(mat, (c[0], c[1], 0.0), wide, tall, 0.16, [(0.0, 0.0), (0.0, 0.055), (0.055, 0.055), (0.065, 0.0)], 6)
        ring = tidy(outline([(-wide / 2, 0.10), (wide / 2, 0.10), (wide / 2, 0.10 + tall), (-wide / 2, 0.10 + tall)], 0.16))
        flat(mat, [p for p in ring], 0.040)
        for x in (-1, 1):
            for y in (0.42, 0.95, 1.50):
                f.rod("steel", (x * (wide / 2 - 0.02), y, 0.045), (x * (wide / 2 - 0.02), y, 0.085), 0.020, 10)
                with f.turned((x * (wide / 2 - 0.02), y, 0.078), "Z", 25 * x):
                    f.box("steel", (-x * 0.055, 0, 0), (0.15, 0.026, 0.016), 0.005, 1)
        f.lathe("steel", (0, 1.34, 0.038), (0, 1.34, 0.066), [(0.155, 0), (0.155, 0.7), (0.145, 1), (0.115, 1), (0.115, 0.3)], 24)
        f.lathe("glass", (0, 1.34, 0.036), (0, 1.34, 0.048), [(0.116, 0), (0.116, 0.9), (0.002, 1)], 24)


def floodlight(at, way, r=0.13):
    at, way = V(at), V(way).normalized()
    f.lathe("steel", at - way * r, at + way * r * 0.5, [(r * 0.4, 0), (r * 0.85, 0.2), (r * 1.08, 0.85), (r * 1.08, 1)], 20)
    f.lathe("flood", at + way * r * 0.44, at + way * r * 0.56, [(r, 0), (r * 0.9, 0.7), (0.002, 1)], 20)


def block(at, r=0.17, swivel=True, mat="ochre"):
    """a hanging sheave between two cheeks; `at` is the eye it hangs from"""
    at = V(at)
    if swivel:
        f.torus("steel", at - UP * 0.05, (1, 0, 0), 0.055, 0.017, 16, 6)
    c = at - UP * (0.12 + r)
    for y in (-0.055, 0.055):
        f.lathe(mat, c + V((0, y - 0.012, 0)), c + V((0, y + 0.012, 0)), [(r * 1.08, 0), (r * 1.08, 1)], 20)
        f.box(mat, c + V((0, y, r * 0.7)), (r * 0.9, 0.024, r * 1.0), 0.008, 1)
    f.lathe("steel", c + V((0, -0.04, 0)), c + V((0, 0.04, 0)), [(r, 0), (r * 0.82, 0.3), (r * 0.82, 0.7), (r, 1)], 20)
    f.lathe("steel", c + V((0, -0.09, 0)), c + V((0, 0.09, 0)), [(0.035, 0), (0.035, 1)], 8)
    return c


def lettered(mat, text, high, place, face="Arial Bold.ttf", spread=1.08):
    """flat letters whose outlines are laid point by point where place(along, up) says"""
    curve = bpy.data.curves.new("letters", "FONT")
    curve.body, curve.size, curve.extrude, curve.resolution_u, curve.space_character = text, high, 0, 5, spread
    curve.align_x, curve.align_y = "CENTER", "CENTER"
    curve.font = bpy.data.fonts.load(f"/System/Library/Fonts/Supplemental/{face}", check_existing=True)
    ob = bpy.data.objects.new("letters", curve)
    bpy.context.scene.collection.objects.link(ob)
    mesh = bpy.data.meshes.new_from_object(ob.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    f.add(mat, [place(v.co.x, v.co.y) for v in mesh.vertices], [list(p.vertices) for p in mesh.polygons])
    bpy.data.objects.remove(ob)


def ball(mat, at, r, axis=UP):
    axis = V(axis).normalized() * r
    f.lathe(mat, V(at) - axis, V(at) + axis, [(2 * r * math.sqrt(q * (1 - q)), q) for q in (0.5 - 0.5 * math.cos(a) for a in np.linspace(0.06, math.pi - 0.06, 13))], 18)


def gusset(mat, corners, across, thick=0.024):
    """a flat bracket cut from plate"""
    d = V(across).normalized() * thick / 2
    n = len(corners)
    bm = bmesh.new()
    made = [bm.verts.new(V(p) + e) for e in (d, -d) for p in corners]
    for q in [list(range(n)), list(range(n, 2 * n))[::-1]] + [[k, k + n, (k + 1) % n + n, (k + 1) % n] for k in range(n)]:
        bm.faces.new([made[k] for k in q])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    f.take(mat, bm)


def light_between(p, q, Q, P, u0, u1, low=0.05, high=0.06, gap=0.05):
    """the corners of a window filling the span u0..u1 of a four-sided wall, in metres along and up it"""
    p, q, Q, P = (V(v) for v in (p, q, Q, P))
    right = (q - p).normalized()
    up = (P + Q - p - q) / 2
    up = (up - right * up.dot(right)).normalized()
    at = lambda v: ((v - p).dot(right), (v - p).dot(up))
    (qx, _), (Qx, _), (Px, top) = at(q), at(Q), at(P)

    def spot(u, y, shift):
        t = y / top
        left, wide = Px * t, qx + (Qx - qx) * t - Px * t
        return left + wide * u + shift, y
    return [spot(u0, low, gap), spot(u1, low, -gap), spot(u1, top - high, -gap), spot(u0, top - high, gap)]
