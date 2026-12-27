"""Joins an aircraft's parts, wraps them in its painted skin, bakes contact shade, projects its markings, thins a distant copy and exports."""
from airwing_sheets import SWATCHES, layout, swatch_at
from forge import *
from mathutils.bvhtree import BVHTree

ASPECTS = {"modex": 1.2, "insignia": 2.2, "squadron": 2.2, "navy": 1.9, "tail": 1.0, "unit": 2.6, "remove": 1.25, "streamer": 11.0}
FAR = {"hornet": 6500, "hawkeye": 9000, "seahawk": 8000, "tractor": 2500, "phalanx": 3500, "cart": 1200, "crane": 4000, "covers": 900}
KEPT = 0.93
UPRIGHT = Matrix(((1, 0, 0, 0), (0, 0, -1, 0), (0, 1, 0, 0), (0, 0, 0, 1)))


def halved(verts, faces, painted):
    """splits faces along the centreline, where the mirrored skin folds"""
    bm = bmesh.new()
    flat = bm.verts.layers.float_vector.new("flat")
    made = [bm.verts.new(v) for v in verts]
    for v, p in zip(made, painted):
        v[flat] = p
    for face in faces:
        if len(set(face)) == len(face):
            try:
                bm.faces.new([made[i] for i in face])
            except ValueError:
                pass
    bmesh.ops.bisect_plane(bm, geom=[*bm.verts, *bm.edges, *bm.faces], dist=1e-5, plane_co=(0, 0, 0), plane_no=(0, 0, 1))
    bm.verts.index_update()
    out = [v.co.copy() for v in bm.verts], [[v.index for v in face.verts] for face in bm.faces], [v[flat].copy() for v in bm.verts]
    bm.free()
    return out


def surface(ob):
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    area, volume = sum(f.calc_area() for f in bm.faces), abs(bm.calc_volume())
    bm.free()
    return area, volume


def drop_specks(ob, least):
    """removes loose parts too small to see from where this copy is shown"""
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    left, specks = set(bm.verts), []
    while left:
        part, edge = [], [left.pop()]
        while edge:
            v = edge.pop()
            part.append(v)
            for e in v.link_edges:
                w = e.other_vert(v)
                if w in left:
                    left.remove(w)
                    edge.append(w)
        spans = [max(v.co[a] for v in part) - min(v.co[a] for v in part) for a in range(3)]
        if V(spans).length < least:
            specks += part
    bmesh.ops.delete(bm, geom=specks, context="VERTS")
    bm.to_mesh(ob.data)
    bm.free()


def thinned(whole, name, triangles, least):
    """the lightest copy, no lighter than `triangles`, that still keeps the craft's surface and bulk"""
    ob = whole.copy()
    ob.data = whole.data.copy()
    ob.name = ob.data.name = name
    bpy.context.scene.collection.objects.link(ob)
    drop_specks(ob, least)
    area, volume = surface(ob)
    sound = lambda: (lambda a, v: a > KEPT * area and v > KEPT * volume)(*surface(ob))
    full = ob.data
    low, high = min(1, triangles / sum(len(p.vertices) - 2 for p in full.polygons)), 1
    def at_ratio(ratio):
        ob.data = full.copy()
        ob.modifiers.new("thin", "DECIMATE").ratio = ratio
        only(ob)
        bpy.ops.object.modifier_apply(modifier="thin")
        return sound()
    if not at_ratio(low):
        for _ in range(6):
            middle = math.sqrt(low * high)
            low, high = (low, middle) if at_ratio(middle) else (middle, high)
        if not at_ratio(high):
            raise RuntimeError(f"{name} copy loses its surface")
    ob.data.name = name
    print(name.upper(), sum(len(p.vertices) - 2 for p in ob.data.polygons), "of", triangles)
    return ob


def contact_shade(ob):
    """how open each vertex is, judged from points a little way into its faces so corners buried in other parts do not blacken them"""
    mesh = ob.data
    count = lambda items, name, width, kind=np.float32: (lambda out: (items.foreach_get(name, out), out.reshape(-1, width) if width > 1 else out)[1])(np.empty(len(items) * width, kind))
    points, corner = count(mesh.vertices, "co", 3), count(mesh.loops, "vertex_index", 1, np.int32)
    centre, area, sides = count(mesh.polygons, "center", 3), count(mesh.polygons, "area", 1), count(mesh.polygons, "loop_total", 1, np.int32)
    face = np.repeat(np.arange(len(sides)), sides)
    normal = count(mesh.polygons, "normal", 3)[face]
    depths = (0.02, 0.18, 0.45)
    seat = np.concatenate([points[corner] * (1 - d) + centre[face] * d + normal * 0.0015 for d in depths])
    along = centre[face] - points[corner]
    along /= np.maximum(np.linalg.norm(along, axis=1, keepdims=True), 1e-9)
    across = np.cross(normal, along)
    along, across = np.tile(along, (len(depths), 1)), np.tile(across, (len(depths), 1))
    size = 0.0004
    spots = np.stack([seat, seat + along * size, seat + across * size], 1).reshape(-1, 3)
    probe = bpy.data.meshes.new("probe")
    probe.vertices.add(len(spots))
    probe.vertices.foreach_set("co", spots.astype(np.float32).ravel())
    probe.loops.add(len(spots))
    probe.loops.foreach_set("vertex_index", np.arange(len(spots), dtype=np.int32))
    probe.polygons.add(len(seat))
    probe.polygons.foreach_set("loop_start", np.arange(0, len(spots), 3, dtype=np.int32))
    probe.update()
    probe.materials.append(ob.data.materials[0])
    baked = probe.color_attributes.new("shade", "FLOAT_COLOR", "POINT")
    probe.color_attributes.active_color = baked
    holder = bpy.data.objects.new("probe", probe)
    scene = bpy.context.scene
    scene.collection.objects.link(holder)
    only(holder)
    scene.cycles.samples = 48
    scene.world.light_settings.distance = 1.6
    bpy.ops.object.bake(type="AO", target="VERTEX_COLORS")
    seen = np.empty(len(spots) * 4, np.float32)
    baked.data.foreach_get("color", seen)
    seen = seen.reshape(len(depths), -1, 3, 4)[..., 0].mean(2).max(0)
    weight = np.maximum(area[face] / sides[face], 1e-9)
    total, share = (np.bincount(corner, w, len(points)) for w in (seen * weight, weight))
    bpy.data.objects.remove(holder)
    return total / np.maximum(share, 1e-12)


def finish(c, name, kind, look, kit):
    size, scale, placed, sheets = layout(kind)

    def lay(sheet, a, b):
        (a0, _), (b0, b1) = sheets[sheet]
        x, y = placed[sheet]
        across, down = x + (a - a0) * scale, y + ((b1 - b) if sheet in ("side", "front") else (b - b0)) * scale
        return across / size, 1 - down / size

    made = {}
    for mat, (verts, faces, _) in c.parts.items():
        painted = c.painted[mat]
        if mat == "skin":
            verts, faces, painted = halved(verts, faces, painted)
        mesh = bpy.data.meshes.new(mat)
        mesh.from_pydata([UPRIGHT @ v for v in verts], [], faces)
        ob = bpy.data.objects.new(mat, mesh)
        bpy.context.scene.collection.objects.link(ob)
        layer = mesh.uv_layers.new(name="skin")
        colour, rough, metal = SWATCHES.get(mat, ((0.30, 0.325, 0.34), 0.5, 0))
        mesh.materials.append(material("clear", (0.03, 0.035, 0.03), 0.05) if mat == "clear" else material(mat if look else "craft", colour, rough, metal))
        if mat in SWATCHES:
            u = swatch_at(mat, size) / size
            for loop in layer.data:
                loop.uv = (u, 1 - 0.5 * min(64, size / len(SWATCHES)) / size)
        elif mat != "clear":
            for poly in mesh.polygons:
                ids = [mesh.loops[i].vertex_index for i in poly.loop_indices]
                p = [painted[i] for i in ids]
                n = sum(((p[i] - p[0]).cross(p[i + 1] - p[0]) for i in range(1, len(p) - 1)), V((0, 0, 0)))
                n = n.normalized() if n.length > 1e-12 else V((0, 1, 0))
                if mat == "dome":
                    sheet, pick = "dome", lambda q: (q.x + 0.3, abs(q.z))
                elif "front" in sheets and abs(n.x) > 0.72:
                    sheet, pick = "front", lambda q: (abs(q.z), q.y)
                elif abs(n.y) > 0.60:
                    sheet, pick = "top" if n.y > 0 else "bottom", lambda q: (q.x, abs(q.z))
                else:
                    sheet, pick = "side", lambda q: (q.x, q.y)
                for loop, q in zip(poly.loop_indices, p):
                    layer.data[loop].uv = lay(sheet, *pick(q))
        made[mat] = ob

    glass = made.pop("clear", None)
    trees = [BVHTree.FromPolygons(c.parts[m][0], c.parts[m][1]) for m in ("skin", "dome") if m in c.parts]
    marks = []
    for n, (mark, centre, along, up, tall) in enumerate(c.marks):
        wide, away = tall * ASPECTS[mark], along.cross(up).normalized()
        nx, ny = 16, 8
        verts, uvs = [], []
        for j in range(ny + 1):
            for i in range(nx + 1):
                u, v = i / nx, j / ny
                p = centre + along * (u - 0.5) * wide + up * (v - 0.5) * tall
                hits = [h for h in (t.ray_cast(p, -away) for t in trees) if h[0] is not None]
                if not hits:
                    verts.append(None)
                else:
                    spot, normal, _, _ = min(hits, key=lambda h: h[3])
                    verts.append(spot + away * 0.006 + (normal if normal.dot(away) > 0 else -normal) * 0.004)
                uvs.append((u, v))
        faces = [f for f in ([j * (nx + 1) + i, j * (nx + 1) + i + 1, (j + 1) * (nx + 1) + i + 1, (j + 1) * (nx + 1) + i] for j in range(ny) for i in range(nx)) if all(verts[k] is not None for k in f) and max((verts[a] - verts[b]).length for a in f for b in f) < max(4 * tall / ny, 2 * wide / nx)]
        if not faces:
            print("NO SURFACE UNDER", mark, tuple(centre))
            continue
        mesh = bpy.data.meshes.new(f"mark-{mark}")
        mesh.from_pydata([UPRIGHT @ (p or centre) for p in verts], [], faces)
        layer = mesh.uv_layers.new(name="skin")
        for loop in mesh.loops:
            layer.data[loop.index].uv = uvs[loop.vertex_index]
        mesh.materials.append(material("mark", (0.03, 0.035, 0.04), 0.5))
        ob = bpy.data.objects.new(f"mark-{mark}-{n}", mesh)
        bpy.context.scene.collection.objects.link(ob)
        only(ob)
        bpy.ops.object.mode_set(mode="EDIT")
        bpy.ops.mesh.delete_loose()
        bpy.ops.object.mode_set(mode="OBJECT")
        ob.data.shade_smooth()
        marks.append(ob)

    for mat, ob in made.items():
        print(mat, sum(len(p.vertices) - 2 for p in ob.data.polygons), end="; ")
    whole = join(list(made.values()), "near")
    smooth(whole, 34)
    if glass:
        glass.name = glass.data.name = "glass"
        smooth(glass, 60)
    print("\nTRIANGLES", sum(len(p.vertices) - 2 for p in whole.data.polygons))

    use_gpu(48)
    scene = bpy.context.scene
    world = bpy.data.worlds.new("sky")
    scene.world = world
    world.use_nodes = True
    world.node_tree.nodes["Background"].inputs["Color"].default_value = (0.75, 0.85, 1, 1)
    bpy.ops.mesh.primitive_plane_add(size=80)
    ground = bpy.context.object
    ground.data.materials.append(material("ground", (0.06, 0.06, 0.062), 0.85))

    if look:
        sun = bpy.data.objects.new("sun", bpy.data.lights.new("sun", "SUN"))
        sun.data.energy, sun.data.angle, sun.rotation_euler = 4, 0.01, (0.7, 0.35, 0.6)
        scene.collection.objects.link(sun)
        scene.view_settings.exposure = 0.3
        reach = {"hornet": 13, "hawkeye": 14, "seahawk": 12, "tractor": 3.6, "phalanx": 4.6, "cart": 2.6, "crane": 9}[kind]
        high = {"tractor": 0.65, "phalanx": 2.2, "cart": 0.6}.get(kind, 2.4)
        shots = [((0.80, 0.33, 0.62), 0), ((-0.72, 0.42, 0.66), 0), ((0.30, 0.13, 0.95), 0), ((0.42, 0.95, -0.30), 0)]
        for k, ((x, y, z), _) in enumerate(shots):
            camera = bpy.data.objects.new("camera", bpy.data.cameras.new("camera"))
            scene.collection.objects.link(camera)
            camera.data.lens = 34
            eye, to = UPRIGHT @ V((x * reach, high + y * reach * 0.8, z * reach)), UPRIGHT @ V((-0.2, high * 0.9, 0))
            camera.location, camera.rotation_euler = eye, (to - eye).to_track_quat("-Z", "Y").to_euler()
            scene.camera = camera
            scene.render.resolution_x, scene.render.resolution_y = 1200, 750
            scene.render.filepath = f"/tmp/lv1/P/{name}{k + 1}.png"
            bpy.ops.render.render(write_still=True)
        return

    if glass:
        glass.hide_render = True
    for ob in marks:
        ob.hide_render = True
    values = contact_shade(whole)
    shade = whole.data.color_attributes.new("shade", "FLOAT_COLOR", "POINT")
    whole.data.color_attributes.active_color = shade
    shade.data.foreach_set("color", np.column_stack([values] * 3 + [np.ones_like(values)]).astype(np.float32).ravel())
    print("SHADE", np.percentile(values, [5, 50, 95]))
    fine = sum(len(p.vertices) - 2 for p in whole.data.polygons)
    copies = [thinned(whole, "mid", min(max(6 * FAR[kind], 30000), fine * 0.55), 0.03), thinned(whole, "far", FAR[kind], 0.16)]
    only(whole, *copies, *([glass] if glass else []), *marks)
    bpy.ops.export_scene.gltf(filepath=f"/tmp/lv1/{name}-raw.glb", export_format="GLB", export_yup=True, use_selection=True, export_image_format="NONE", export_vertex_color="ACTIVE", export_all_vertex_colors=False)
    print("DONE")
