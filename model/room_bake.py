"""Joins a room's parts, unwraps it, bakes daylight and lamplight apart and exports it, for bridge.py and control_room.py"""
import sys

from bpy_extras.mesh_utils import mesh_linked_uv_islands

from room_kit import *


def look(name, eye, to, lens=24, size=(1500, 940), exposure=0.9, shift=(0, 0)):
    scene = bpy.context.scene
    camera = bpy.data.objects.new(name, bpy.data.cameras.new(name))
    scene.collection.objects.link(camera)
    camera.data.sensor_width, camera.data.lens, camera.data.clip_start = 36, lens, 0.02
    camera.data.shift_x, camera.data.shift_y = shift
    camera.location = eye
    camera.rotation_euler = (V(to) - V(eye)).to_track_quat("-Z", "Y").to_euler()
    scene.camera = camera
    scene.render.resolution_x, scene.render.resolution_y = size
    scene.view_settings.exposure = exposure
    scene.render.filepath = f"/tmp/lv1/P/{name}.png"
    bpy.ops.render.render(write_still=True)


def set_free(whole, name, hub, axis):
    """parts the material called `name` from the room and seats it on its own pivot"""
    only(whole)
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="DESELECT")
    bpy.ops.object.mode_set(mode="OBJECT")
    turning = whole.data.materials.find(name)
    for poly in whole.data.polygons:
        poly.select = poly.material_index == turning
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.separate(type="SELECTED")
    bpy.ops.object.mode_set(mode="OBJECT")
    part = next(ob for ob in bpy.context.selected_objects if ob is not whole)
    part.name = part.data.name = name
    settle = Matrix.Translation(hub) @ V((1, 0, 0)).rotation_difference(-axis).to_matrix().to_4x4()
    part.data.transform(settle.inverted())
    part.matrix_world = settle
    return part


def unwrap(whole, longest=0.26):
    """lays the room out for its light, squeezing the long smooth runs so that small fittings get the texels"""
    only(whole)
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.smart_project(angle_limit=math.radians(60), island_margin=0.0003, area_weight=0.0, margin_method="ADD")
    bpy.ops.object.mode_set(mode="OBJECT")
    mesh, layer = whole.data, whole.data.uv_layers.active
    spots = np.empty(len(mesh.loops) * 2, np.float32)
    layer.uv.foreach_get("vector", spots)
    spots = spots.reshape(-1, 2)
    for island in mesh_linked_uv_islands(mesh):
        loops = np.concatenate([mesh.polygons[p].loop_indices for p in island])
        low = spots[loops].min(axis=0)
        spots[loops] = low + (spots[loops] - low) * np.minimum(1, longest / np.maximum(np.ptp(spots[loops], axis=0), 1e-9))
    layer.uv.foreach_set("vector", spots.ravel())
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.select_all(action="SELECT")
    bpy.ops.uv.pack_islands(rotate=True, rotate_method="CARDINAL", scale=True, margin_method="ADD", margin=0.0004, shape_method="AABB")
    bpy.ops.object.mode_set(mode="OBJECT")
    after = np.empty(len(mesh.loops) * 2, np.float32)
    mesh.uv_layers["light"].uv.foreach_get("vector", after)
    step = lambda uv: np.linalg.norm(uv.reshape(-1, 2)[1:] - uv.reshape(-1, 2)[:-1], axis=1)
    print("UNWRAP grew", np.median(step(after) / np.maximum(step(spots), 1e-9)))


def drop_unlit(whole, light, outdoors, dimmest=2e-6):
    """deletes the faces that no lamp reaches, which nobody indoors can see either, but keeps the materials that also show `outdoors`"""
    mesh, size = whole.data, light.shape[0]
    spots = np.empty(len(mesh.loops) * 2, np.float32)
    mesh.uv_layers["light"].uv.foreach_get("vector", spots)
    spots = spots.reshape(-1, 2)
    first, count = np.empty(len(mesh.polygons), np.int32), np.empty(len(mesh.polygons), np.int32)
    mesh.polygons.foreach_get("loop_start", first)
    mesh.polygons.foreach_get("loop_total", count)
    owner = np.repeat(np.arange(len(first)), count)
    middle = np.stack([np.bincount(owner, spots[:, k]) / count for k in (0, 1)], axis=1)
    after = np.arange(len(spots)) + 1
    after[first + count - 1] = first
    texels = np.abs(np.bincount(owner, spots[:, 0] * spots[after, 1] - spots[after, 0] * spots[:, 1])) / 2 * size ** 2
    around = light
    for step, axis in ((1, 0), (-1, 0), (1, 1), (-1, 1)):
        around = np.maximum(around, np.roll(around, step, axis))

    def brightest_of(light):
        """looks at about four spots for every texel a face covers"""
        many = np.ceil(4 * np.repeat(texels / count, count)).astype(np.int64) + 3
        corner = np.repeat(np.arange(len(many)), many)
        turn = np.arange(len(corner)) - np.repeat(np.cumsum(many) - many, many)
        u, v = np.sqrt((turn * 0.7548776662 + 0.5) % 1)[:, None], ((turn * 0.5698402910 + 0.5) % 1)[:, None]
        edge = spots[corner] * (1 - v) + spots[after[corner]] * v
        at = np.clip(((middle[owner[corner]] * (1 - u) + edge * u) * size).astype(int), 0, size - 1)
        out = np.zeros(len(first))
        np.maximum.at(out, owner[corner], light[size - 1 - at[:, 1], at[:, 0]])
        return out

    small = texels < 12
    spared = np.array([slot.material.name in outdoors for slot in whole.material_slots])
    wears = np.empty(len(first), np.int32)
    mesh.polygons.foreach_get("material_index", wears)
    lit, doubtful = spared[wears] | (brightest_of(light) >= dimmest), small & (brightest_of(around) >= dimmest)
    bm = bmesh.new()
    bm.from_mesh(mesh)
    bm.faces.ensure_lookup_table()
    beside_lit = {face.index for k in np.flatnonzero(lit) for v in bm.faces[k].verts for face in v.link_faces if small[face.index]}
    unlit = [face for face in bm.faces if not lit[face.index] and not doubtful[face.index] and face.index not in beside_lit]
    print("UNLIT", len(unlit), "of", len(first), "holding", round(sum(texels[face.index] for face in unlit) / texels.sum(), 2), "of the picture")
    bmesh.ops.delete(bm, geom=unlit, context="FACES")
    bm.to_mesh(mesh)
    bm.free()
    mesh.uv_layers.active = mesh.uv_layers["light"]


def assemble(name, parts, colours=COLOURS, tiles=TILES):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    for part in parts:
        before = sum(len(x) - 2 for p in f.parts.values() for x in p[1])
        part()
        print(part.__name__, sum(len(x) - 2 for p in f.parts.values() for x in p[1]) - before)
    whole = join(list(f.objects(colours, tiles).values()), name)
    smooth(whole)
    print("TRIANGLES", sum(len(p.vertices) - 2 for p in whole.data.polygons))
    return whole


def scout(whole, size=2048):
    """a quick bake of the lamps alone, to learn which faces are ever lit"""
    image = bpy.data.images.new("scout", size, size, float_buffer=True)
    for slot in whole.material_slots:
        nodes = slot.material.node_tree.nodes
        node = nodes.new("ShaderNodeTexImage")
        node.name, node.image = "bake", image
        nodes.active = node
    lamp = bpy.data.materials["lamp"].node_tree.nodes["Principled BSDF"].inputs["Emission Strength"]
    lamp.default_value, bpy.context.scene.cycles.samples = 5, 48
    only(whole)
    bpy.ops.object.bake(type="DIFFUSE", pass_filter={"DIRECT", "INDIRECT"}, margin=2, margin_type="EXTEND")
    lamp.default_value = 0
    out = np.empty(size * size * 4, np.float32)
    image.pixels.foreach_get(out)
    return out.reshape(size, size, 4)[::-1, :, :3].max(axis=2)


def bake(name, parts, mode, moving, views, colours=COLOURS, tiles=TILES, samples=160, clear=(), outdoors=None, daylit=True, packed_tight=False):
    whole = assemble(name, parts, colours, tiles)
    if mode == "count":
        return
    for pane in clear:
        bpy.data.materials[pane].node_tree.nodes["Principled BSDF"].inputs["Alpha"].default_value = 0

    world = bpy.data.worlds.new("sky")
    bpy.context.scene.world = world
    world.use_nodes = True
    nodes, links = world.node_tree.nodes, world.node_tree.links
    where, split, ramp = nodes.new("ShaderNodeTexCoord"), nodes.new("ShaderNodeSeparateXYZ"), nodes.new("ShaderNodeMapRange")
    links.new(where.outputs["Generated"], split.inputs[0])
    links.new(split.outputs["Z"], ramp.inputs["Value"])
    ramp.inputs["From Min"].default_value, ramp.inputs["From Max"].default_value = -0.04, 0.06
    ramp.inputs["To Min"].default_value, ramp.inputs["To Max"].default_value = 0.30, 1.0
    sky = nodes["Background"]
    links.new(ramp.outputs[0], sky.inputs["Strength"])
    use_gpu(48)
    scene = bpy.context.scene
    scene.view_settings.view_transform = "AgX"
    if mode == "unwrap":
        whole.data.uv_layers.active = whole.data.uv_layers.new(name="light")
        return unwrap(whole)
    if mode == "look":
        ramp.inputs["To Min"].default_value, ramp.inputs["To Max"].default_value = 5, 16
        bpy.data.materials["lamp"].node_tree.nodes["Principled BSDF"].inputs["Emission Strength"].default_value = 30
        for n, (eye, way, lens) in enumerate(views):
            look(f"{name}{n + 1}", eye, V(eye) + V(way), lens)
        return

    light = whole.data.uv_layers.new(name="light")
    whole.data.uv_layers.active = light
    unwrap(whole)
    if outdoors is not None:
        for slot in whole.material_slots:
            slot.material.node_tree.nodes["Principled BSDF"].inputs["Metallic"].default_value = 0
        ramp.inputs["To Min"].default_value = ramp.inputs["To Max"].default_value = 0
        drop_unlit(whole, scout(whole), outdoors)
        unwrap(whole)
    loose = [set_free(whole, name, *seat) for name, seat in moving.items()]
    only(whole, *loose)
    bpy.context.view_layer.objects.active = whole
    for origin, right, up, long, windows in room.walls.values():
        right, up = V(right), V(up)
        for u, w in windows:
            light = bpy.data.lights.new("portal", "AREA")
            light.shape, light.size, light.size_y = "RECTANGLE", w, room.top - room.low
            light.cycles.is_portal = True
            ob = bpy.data.objects.new("portal", light)
            out = right.cross(up)
            turn = Matrix((right, up, out)).transposed().to_4x4()
            turn = turn @ Matrix.Rotation(math.pi, 4, "Y")
            turn.translation = V(origin) + right * u + up * (room.top + room.low) / 2 - out * 0.1
            ob.matrix_world = turn
            scene.collection.objects.link(ob)
    size = 4096 if mode == "final" else 2048
    scene.cycles.samples = samples if mode == "final" else 64

    def baked(kind):
        image = bpy.data.images.new(kind, size, size, float_buffer=True)
        for ob in (whole, *loose):
            for slot in ob.material_slots:
                if slot.material is None:
                    continue
                nodes = slot.material.node_tree.nodes
                node = nodes.get("bake") or nodes.new("ShaderNodeTexImage")
                node.name, node.image = "bake", image
                nodes.active = node
        bpy.ops.object.bake(type="DIFFUSE", pass_filter={"DIRECT", "INDIRECT"}, margin=5, margin_type="EXTEND")
        out = np.empty(size * size * 4, np.float32)
        image.pixels.foreach_get(out)
        pixels = out.reshape(size, size, 4)
        return (pixels if packed_tight else denoised(pixels, f"clean-{kind}"))[::-1, :, :3].mean(axis=2)

    ramp.inputs["To Min"].default_value, ramp.inputs["To Max"].default_value = 0.3, 1.0
    daylight = baked("day") if daylit else np.zeros((size, size), np.float32)
    lamplight = np.zeros_like(daylight)
    if "lamp" in bpy.data.materials:
        links.remove(sky.inputs["Strength"].links[0])
        sky.inputs["Strength"].default_value = 0
        bpy.data.materials["lamp"].node_tree.nodes["Principled BSDF"].inputs["Emission Strength"].default_value = 5
        lamplight = baked("lamps")
    print("LIGHT", np.percentile(daylight, [50, 90, 99]), np.percentile(lamplight, [50, 90, 99]))
    np.save(f"/tmp/lv1/{name}_light.npy", np.dstack([daylight, lamplight]).astype(np.float16))
    whole.data.uv_layers.active = whole.data.uv_layers["surface"]
    only(whole, *loose)
    bpy.ops.export_scene.gltf(filepath=f"/tmp/lv1/{name}-raw.glb", export_format="GLB", export_yup=True, use_selection=True, export_materials="EXPORT", export_image_format="NONE")
    print("DONE")
