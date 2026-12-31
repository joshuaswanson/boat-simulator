"""Shared modelling and light baking for the carrier's hand-built parts."""
import math
import random
from contextlib import contextmanager

import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Vector

V = Vector
REPEATS = 128


def template(segments):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=4)
    bmesh.ops.bevel(bm, geom=bm.edges[:] + bm.verts[:], offset=1, segments=segments, profile=0.5, affect="EDGES", clamp_overlap=False)
    verts = [(V([math.copysign(1, c) for c in v.co]), v.co - V([math.copysign(1, c) for c in v.co])) for v in bm.verts]
    index = {v: i for i, v in enumerate(bm.verts)}
    faces = [[index[v] for v in f.verts] for f in bm.faces]
    bm.free()
    return verts, faces


class Forge:
    def __init__(self, seed=1):
        self.parts, self.at, self.rng = {}, Matrix.Identity(4), random.Random(seed)
        self.rounded = {n: template(n) for n in (1, 2, 3, 4)}

    @contextmanager
    def frame(self, matrix):
        before, self.at = self.at, self.at @ matrix
        yield
        self.at = before

    def wall(self, origin, right, up):
        right, up = V(right).normalized(), V(up).normalized()
        out = right.cross(up)
        m = Matrix((right, up, out)).transposed().to_4x4()
        m.translation = V(origin)
        return self.frame(m)

    def turned(self, origin, axis="Z", degrees=0):
        return self.frame(Matrix.Translation(V(origin)) @ Matrix.Rotation(math.radians(degrees), 4, axis))

    def add(self, mat, verts, faces, uvs=None):
        part = self.parts.setdefault(mat, ([], [], []))
        base = len(part[0])
        part[0].extend(self.at @ V(v) for v in verts)
        part[1].extend([base + i for i in f] for f in faces)
        part[2].extend(uvs if uvs else [None] * len(faces))

    def box(self, mat, centre, size, r=0.004, segments=2):
        half = V(size) / 2
        r = min(r, *(h * 0.98 for h in half))
        verts, faces = self.rounded[segments]
        c = V(centre)
        self.add(mat, [c + V(s[i] * (half[i] - r) + d[i] * r for i in range(3)) for s, d in verts], faces)

    def lathe(self, mat, a, b, profile, sides=20):
        """profile lists (radius, distance along a->b as a share)"""
        a, b = V(a), V(b)
        axis = (b - a).normalized()
        side = axis.orthogonal().normalized()
        over = axis.cross(side)
        rows = [[a.lerp(b, t) + (side * math.cos(k * math.tau / sides) + over * math.sin(k * math.tau / sides)) * max(r, 1e-5) for k in range(sides)] for r, t in profile]
        verts = [p for row in rows for p in row]
        faces = [[i * sides + k, i * sides + (k + 1) % sides, (i + 1) * sides + (k + 1) % sides, (i + 1) * sides + k] for i in range(len(rows) - 1) for k in range(sides)]
        faces += [list(range(sides))[::-1], [(len(rows) - 1) * sides + k for k in range(sides)]]
        self.add(mat, verts, faces)

    def rod(self, mat, a, b, r, sides=16, round_=None, r1=None):
        long = max((V(b) - V(a)).length, 1e-6)
        e = min(round_ if round_ is not None else r * 0.18, long * 0.45, r * 0.9)
        r1 = r if r1 is None else r1
        if r < 0.03:
            return self.lathe(mat, a, b, [(r - e, 0), (r, e / long), (r1, 1 - e / long), (r1 - e, 1)], sides)
        self.lathe(mat, a, b, [(r - e, 0), (r - 0.3 * e, 0.3 * e / long), (r, e / long), (r1, 1 - e / long), (r1 - 0.3 * e, 1 - 0.3 * e / long), (r1 - e, 1)], sides)

    def tube(self, mat, path, r, sides=8, closed=False, ends=True):
        path = [V(p) for p in path]
        n = len(path)
        ahead = lambda i: ((path[(i + 1) % n] if closed or i < n - 1 else path[i]) - (path[i - 1] if closed or i else path[i])).normalized()
        side, verts = ahead(0).orthogonal().normalized(), []
        for i, p in enumerate(path):
            t = ahead(i)
            side = (side - t * side.dot(t)).normalized()
            over = t.cross(side)
            verts += [p + (side * math.cos(k * math.tau / sides) + over * math.sin(k * math.tau / sides)) * r for k in range(sides)]
        spans = n if closed else n - 1
        shift = 0
        if closed:
            first, last = verts[0], verts[(n - 1) * sides:]
            shift = min(range(sides), key=lambda k: (last[k] - first).length)
        faces = []
        for i in range(spans):
            j, s = (i + 1) % n, shift if closed and i == spans - 1 else 0
            faces += [[i * sides + (k + s) % sides, i * sides + (k + 1 + s) % sides, j * sides + (k + 1) % sides, j * sides + k] for k in range(sides)]
        if ends and not closed:
            faces += [list(range(sides))[::-1], [(n - 1) * sides + k for k in range(sides)]]
        self.add(mat, verts, faces)

    def curve(self, points, steps=8):
        pts = [V(p) for p in points]
        pts = [pts[0] * 2 - pts[1], *pts, pts[-1] * 2 - pts[-2]]
        out = []
        for a, b, c, d in zip(pts, pts[1:], pts[2:], pts[3:]):
            out += [0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3) for t in (k / steps for k in range(steps))]
        return out + [pts[-2]]

    def cable(self, mat, points, r=0.005, steps=5, sides=6):
        self.tube(mat, self.curve(points, steps), r, sides)

    def coil(self, mat, points, r=0.0032, radius=0.012, turns=34, sides=5, round_=7):
        spine = self.curve(points, 14)
        long = np.cumsum([0] + [(b - a).length for a, b in zip(spine, spine[1:])])
        path, count = [], turns * round_
        for k in range(count + 1):
            d = long[-1] * k / count
            i = min(int(np.searchsorted(long, d, "right")) - 1, len(spine) - 2)
            p, t = spine[i].lerp(spine[i + 1], (d - long[i]) / max(long[i + 1] - long[i], 1e-6)), (spine[i + 1] - spine[i]).normalized()
            s = t.cross(V((0.31, 0.77, 0.55))).normalized()
            a = k / round_ * math.tau
            path.append(p + (s * math.cos(a) + t.cross(s) * math.sin(a)) * radius)
        self.tube(mat, path, r, sides)

    def torus(self, mat, centre, axis, radius, r, segments=40, sides=12, squash=1):
        c, axis = V(centre), V(axis).normalized()
        s = axis.orthogonal().normalized()
        o = axis.cross(s)
        self.tube(mat, [c + (s * math.cos(k * math.tau / segments) + o * math.sin(k * math.tau / segments) * squash) * radius for k in range(segments)], r, sides, closed=True)

    def prism(self, mat, outline, z0, z1, bevel=0.006, segments=2):
        """outline of (x, y), extruded along local z"""
        bm = bmesh.new()
        ring = [bm.verts.new((x, y, z0)) for x, y in outline]
        face = bm.faces.new(ring)
        top = bmesh.ops.extrude_face_region(bm, geom=[face])
        for v in top["geom"]:
            if isinstance(v, bmesh.types.BMVert):
                v.co.z = z1
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        if bevel:
            bmesh.ops.bevel(bm, geom=bm.edges[:], offset=bevel, segments=segments, profile=0.5, affect="EDGES", clamp_overlap=True)
        self.take(mat, bm)

    def take(self, mat, bm):
        bm.verts.index_update()
        self.add(mat, [v.co.copy() for v in bm.verts], [[v.index for v in f.verts] for f in bm.faces])
        bm.free()

    def rounded_path(self, w, h, r, corner=6):
        out = []
        for cx, cy, start in ((w / 2 - r, h / 2 - r, 0), (r - w / 2, h / 2 - r, 90), (r - w / 2, r - h / 2, 180), (w / 2 - r, r - h / 2, 270)):
            for k in range(corner + 1):
                a = math.radians(start + 90 * k / corner)
                out.append((V((cx + r * math.cos(a), cy + r * math.sin(a), 0)), V((math.cos(a), math.sin(a), 0))))
        return out

    def surround(self, mat, centre, w, h, r, profile, corner=6):
        """sweeps (outward, height) pairs round a rounded rectangle"""
        path, c = self.rounded_path(w, h, r, corner), V(centre)
        n, m = len(path), len(profile)
        verts = [c + p + d * o + V((0, 0, z)) for p, d in path for o, z in profile]
        self.add(mat, verts, [[i * m + k + 1, (i + 1) % n * m + k + 1, (i + 1) % n * m + k, i * m + k] for i in range(n) for k in range(m - 1)])

    def quad(self, mat, centre, w, h, uv=(0, 0, 1, 1)):
        x, y, z = centre
        self.add(mat, [(x - w / 2, y - h / 2, z), (x + w / 2, y - h / 2, z), (x + w / 2, y + h / 2, z), (x - w / 2, y + h / 2, z)], [[0, 1, 2, 3]], [[(uv[0], uv[1]), (uv[2], uv[1]), (uv[2], uv[3]), (uv[0], uv[3])]])

    def screw(self, mat, x, y, z, r=0.005):
        self.lathe(mat, (x, y, z - 0.001), (x, y, z + r * 0.55), [(r, 0), (r, 0.5), (r * 0.6, 1)], 8)

    def hexbolt(self, mat, x, y, z, r=0.008):
        self.rod("steel", (x, y, z), (x, y, z + r * 0.25), r * 1.45, 12)
        self.rod(mat, (x, y, z + r * 0.2), (x, y, z + r * 1.05), r, 6, r * 0.12)

    def objects(self, colours, tiles, split=()):
        made = {}
        for mat, (verts, faces, uvs) in self.parts.items():
            mesh = bpy.data.meshes.new(mat)
            mesh.from_pydata(verts, [], faces)
            mesh.materials.append(material(mat, *colours[mat]))
            layer, tile = mesh.uv_layers.new(name="surface"), tiles.get(mat, 1) * REPEATS
            normals = [None] * len(mesh.polygons)
            for poly, given in zip(mesh.polygons, uvs):
                n = poly.normal
                a = max(range(3), key=lambda i: abs(n[i]))
                for k, loop in enumerate(poly.loop_indices):
                    if given:
                        layer.data[loop].uv = given[k]
                    else:
                        p = mesh.vertices[mesh.loops[loop].vertex_index].co
                        layer.data[loop].uv = ((p.y, p.z), (p.x, p.z), (p.x, p.y))[a][0] / tile + 0.5, ((p.y, p.z), (p.x, p.z), (p.x, p.y))[a][1] / tile + 0.5
            ob = bpy.data.objects.new(mat, mesh)
            bpy.context.scene.collection.objects.link(ob)
            made[mat] = ob
        return made


def material(name, colour, rough=0.5, metal=0.0, glow=0.0):
    m = bpy.data.materials.get(name)
    if m:
        return m
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = (*colour, 1)
    b.inputs["Roughness"].default_value = rough
    b.inputs["Metallic"].default_value = metal
    b.inputs["Emission Color"].default_value = (*colour, 1)
    b.inputs["Emission Strength"].default_value = glow
    return m


def only(*obs):
    bpy.ops.object.select_all(action="DESELECT")
    for ob in obs:
        ob.select_set(True)
    bpy.context.view_layer.objects.active = obs[0]


def join(obs, name):
    only(*obs)
    bpy.ops.object.join()
    ob = obs[0]
    ob.name = ob.data.name = name
    return ob


def smooth(ob, degrees=38):
    only(ob)
    bpy.ops.object.shade_smooth_by_angle(angle=math.radians(degrees))
    weigh = ob.modifiers.new("weigh", "WEIGHTED_NORMAL")
    weigh.keep_sharp = True
    weigh.weight = 60
    bpy.ops.object.modifier_apply(modifier="weigh")


def denoised(pixels, name):
    """runs baked light through Cycles' own denoiser"""
    high, wide = pixels.shape[:2]
    image = bpy.data.images.new(name, wide, high, float_buffer=True)
    image.colorspace_settings.name = "Non-Color"
    image.pixels.foreach_set(pixels.astype(np.float32).ravel())
    image.update()
    scene = bpy.data.scenes.new(name)
    scene.camera = bpy.data.objects.new(name, bpy.data.cameras.new(name))
    scene.collection.objects.link(scene.camera)
    scene.render.engine = "BLENDER_WORKBENCH"
    scene.render.resolution_x, scene.render.resolution_y = wide, high
    scene.view_settings.view_transform = "Raw"
    tree = bpy.data.node_groups.new(name, "CompositorNodeTree")
    tree.interface.new_socket("Image", in_out="OUTPUT", socket_type="NodeSocketColor")
    source, clean, out = tree.nodes.new("CompositorNodeImage"), tree.nodes.new("CompositorNodeDenoise"), tree.nodes.new("NodeGroupOutput")
    source.image = image
    tree.links.new(source.outputs["Image"], clean.inputs["Image"])
    tree.links.new(clean.outputs["Image"], out.inputs[0])
    scene.compositing_node_group = tree
    scene.render.image_settings.file_format = "OPEN_EXR"
    scene.render.image_settings.color_depth = "32"
    scene.render.filepath = f"/tmp/lv1/{name}.exr"
    bpy.ops.render.render(write_still=True, scene=scene.name)
    done = bpy.data.images.load(scene.render.filepath)
    result = np.empty(wide * high * 4, np.float32)
    done.pixels.foreach_get(result)
    return result.reshape(high, wide, 4)


def use_gpu(samples):
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    prefs = bpy.context.preferences.addons["cycles"].preferences
    prefs.compute_device_type = "METAL"
    prefs.get_devices()
    for d in prefs.devices:
        d.use = d.type == "METAL"
    scene.cycles.device = "GPU"
    scene.cycles.samples = samples
    scene.cycles.use_denoising = True
    scene.cycles.max_bounces = 8
    scene.cycles.diffuse_bounces = 7
