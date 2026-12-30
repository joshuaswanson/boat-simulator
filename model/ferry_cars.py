"""Prepares the ferry's cars: each source model at its true size, in three levels of detail, ready for `ferry_car_sheet.py`"""
import json
import math
import sys
from pathlib import Path

import bpy
import numpy as np
from mathutils import Vector as V

SOURCE, OUT = Path("/tmp/lv1/cars/glb"), Path("/tmp/lv1/cars/built")
DETAIL = {"near": {"shell": 15000, "inside": 2600, "glass": 700, "wheels": 4400}, "mid": {"shell": 4200, "glass": 200, "wheels": 900}, "far": {"shell": 1900, "glass": 150, "wheels": 420}}

WELDS = {"near": 1e-4, "mid": 0.006, "far": 0.006}


def solid(tone, rough=0.5, metal=0.0, **more):
    return {"tone": [tone] * 3 if isinstance(tone, float) else tone, "rough": rough, "metal": metal, **more}


def picture(name, rough=0.5, metal=0.0, **more):
    return {"image": name, "rough": rough, "metal": metal, **more}


PAINT, GLASS = solid(1.0, 0.2, paint=True), solid(0.02, 0.05, part="glass")
CARS = {
    "sedan": {"file": "sedan", "front": (-1, 0), "long": 4.62, "materials": {
        "solar_body": PAINT, "solar_glass": GLASS, "solar_glass_rim": solid(0.012, 0.15), "solar_headlights": picture("Image_1", 0.12, 0.2, lamp=True), "solar_bottom": picture("Image_0", 0.45), "solar_tier": picture("Image_2", 0.85), "solar_void": solid(0.028, 0.8, part="inside"), "07_-_Default": solid(0.12, 0.3)},
        "drop": ("headlight_left_solar_glass", "stoplights_solar_glass"), "wheels": ("wheels",)},
    "hatchback": {"file": "hatchback", "front": (-1, 0), "long": 4.04, "materials": {
        "GLASS": GLASS, "MODERNHATCH_body": picture("Image_0", 0.45, paint="Image_1"), "MODERNHATCH_INTERIOR": picture("Image_3", 0.8, part="inside")}, "drop": ("headlights_GLASS",), "wheels": ("wheel_",)},
    "truck": {"file": "truck", "front": (-1, 0), "long": 6.35, "materials": {
        "BODY": PAINT, "07_-_Default": solid(0.02, 0.7), "BOTTOM": picture("Image_1", 0.6), "METALL": solid(0.20, 0.45, 0.6), "GLASS": GLASS, "LIGHT": picture("Image_3", 0.2, lamp=True), "material": picture("Image_5", 0.4, 0.5), "PLASTIC": solid(0.018, 0.6), "TIRE": picture("Image_8", 0.85), "VOID": solid(0.03, 0.8, part="inside")},
        "drop": ("LIGHTS_LIGHTS_GLASS",), "wheels": ("wheel_",)},
    "van": {"file": "van", "budgets": {"far": {"shell": 3000}}, "front": (0, -1), "long": 5.90, "materials": {
        "Autre": picture("Image_12", 0.5), "Carrosserie": picture("Image_6", 0.22, paint="all"), "Carrosserie_5": picture("Image_20", 0.22, paint="all"), "Chassis": picture("Image_9", 0.6), "Chassis_2": picture("Image_23", 0.6), "Interrieur": picture("Image_3", 0.8, part="inside"), "material": picture("Image_18", 0.5, 0.2), "Phare": picture("Image_0", 0.12, 0.4, lamp=True), "Porte_2__0": solid(0.7, 0.4), "Vitre": GLASS},
        "drop": (), "wheels": ("Cylinder",)},
    "crossover": {"file": "suv", "inside_out": True, "budgets": {"near": {"shell": 26000, "inside": 7000}, "mid": {"shell": 11000}, "far": {"shell": 6000}}, "weld": 0.0025, "front": (0, -1), "long": 4.40, "materials": {
        "Jeep_Compass_mat_0": picture("Image_0", 0.15, lamp=True), "Jeep_Compass_mat_0_1": solid(0.10, 0.5), "Jeep_Compass_mat_10": solid(0.014, 0.6), "Jeep_Compass_mat_10_1": solid(0.62, 0.4), "Jeep_Compass_mat_10_3": solid(0.012, 0.25), "Jeep_Compass_mat_11": solid(0.35, 0.28, 0.9), "Jeep_Compass_mat_11_1": solid(0.70, 0.2, 0.9), "Jeep_Compass_mat_11_2": solid(0.6, 0.08, 0.9), "Jeep_Compass_mat_13": solid(0.014, 0.2), "Jeep_Compass_mat_13_1": PAINT, "Jeep_Compass_mat_16": solid(0.045, 0.8, part="inside"), "Jeep_Compass_mat_17": solid(0.026, 0.6), "Jeep_Compass_mat_18": picture("Image_2", 0.6), "Jeep_Compass_mat_18_1": solid(0.03, 0.6), "Jeep_Compass_mat_19": picture("Image_3", 0.5), "Jeep_Compass_mat_20": solid(0.02, 0.8, part="inside"), "Jeep_Compass_mat_4_2": GLASS, "Jeep_Compass_mat_4_3": GLASS, "Nissan_Teana_2005_mat_16": solid(0.022, 0.88), "Nissan_Teana_2005_mat_16_1": solid(0.022, 0.88)},
        "drop": ("Object_36",), "wheels": ("Object_10", "Object_11", "Object_33", "Object_39", "Object_40"), "exactly": True},
    "oldpickup": {"file": "pickup", "front": (-1, 0), "long": 5.02, "materials": {
        "body": PAINT, "GEN4DR_INTERIOR": picture("Image_0", 0.8, part="inside"), "Numberplates": picture("Image_11", 0.4), "RB4_StampedEuro_black": picture("Image_8", 0.6, wheel=True), "Riverside88_lights": picture("Image_6", 0.12, lamp=True), "UCB_BOTTOM": picture("Image_3", 0.5), "UCB_GLASS_CLEAN": GLASS},
        "drop": ("Engine", "suspension", "Bullbar", "rollcage", "Hood_inner"), "wheels": ("Wheel_",)},
    "wagon": {"file": "wagon", "budgets": {"far": {"shell": 3600}}, "front": (0, -1), "long": 4.55, "materials": {
        "Car_extra_parts.001": picture("Image_2", 0.4), "Car_Rim.001": picture("Image_10", 0.35, 0.6), "Glass.001": GLASS, "hull.001": picture("Image_5", 0.35, paint="hue"), "Interior.001": picture("Image_0", 0.8, part="inside"), "wheel.001": solid(0.024, 0.88)},
        "drop": (), "wheels": ("left_", "right_", "rear ")},
}
for kind, (group, body, shine, long) in {"minivan": ("minivan body", "Image_17", "Image_18", 5.05), "suv": ("SUV Body", "Image_35", "Image_36", 5.10), "pickup": ("Pickup Body", "Image_25", "Image_26", 5.55), "saloon": ("Sedan Body", "Image_27", "Image_28", 4.75), "compact": ("Compact Body", "Image_4", "Image_5", 4.05), "estate": ("Wagon Body", "Image_37", "Image_38", 4.80), "liftback": ("Hatchback Body", "Image_11", "Image_12", 4.45)}.items():
    CARS[kind] = {"file": "pack", "group": group, "long": long, "body": picture(body, 0.42, paint=shine), "drop": (), "wheels": ("Wheel_",)}
WHEEL_PICTURES = {}


def corners(o, matrix):
    mesh = o.data
    mesh.calc_loop_triangles()
    tris, loops = np.empty(len(mesh.loop_triangles) * 3, int), np.empty(len(mesh.loop_triangles) * 3, int)
    mesh.loop_triangles.foreach_get("vertices", tris)
    mesh.loop_triangles.foreach_get("loops", loops)
    points, normals, uvs = np.empty(len(mesh.vertices) * 3), np.empty(len(mesh.loops) * 3), np.zeros(len(mesh.loops) * 2)
    mesh.vertices.foreach_get("co", points)
    mesh.corner_normals.foreach_get("vector", normals)
    if mesh.uv_layers.active:
        mesh.uv_layers.active.data.foreach_get("uv", uvs)
    m = np.array(matrix)
    points = points.reshape(-1, 3)[tris] @ m[:3, :3].T + m[:3, 3]
    normals = normals.reshape(-1, 3)[loops] @ np.linalg.inv(m[:3, :3])
    if np.linalg.det(m[:3, :3]) < 0:
        order = np.arange(len(tris)).reshape(-1, 3)[:, ::-1].ravel()
        points, normals, loops = points[order], normals[order], loops[order]
    return points, normals / np.maximum(np.linalg.norm(normals, axis=1, keepdims=True), 1e-9), uvs.reshape(-1, 2)[loops]


def creased(points, limit=0.62):
    """corner normals averaged over the faces that meet at less than the crease angle"""
    tri = points.reshape(-1, 3, 3)
    face = np.cross(tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0])
    way = face / np.maximum(np.linalg.norm(face, axis=1, keepdims=True), 1e-12)
    _, at = np.unique(np.round(points / 2e-4).astype(np.int64), axis=0, return_inverse=True)
    at = at.ravel()
    order = np.argsort(at, kind="stable")
    bounds = np.flatnonzero(np.r_[True, np.diff(at[order]) > 0, True])
    out = np.empty_like(points)
    for a, b in zip(bounds[:-1], bounds[1:]):
        who = order[a:b]
        w = way[who // 3]
        out[who] = ((w @ w.T > math.cos(limit)).astype(float)) @ face[who // 3]
    return out / np.maximum(np.linalg.norm(out, axis=1, keepdims=True), 1e-12)


def thinned(points, uvs, kinds, wanted, weld):
    count = len(points) // 3
    if count <= wanted:
        return points, uvs, kinds
    _, near, at = np.unique(np.round(points / weld).astype(np.int64), axis=0, return_index=True, return_inverse=True)
    at = at.ravel()
    faces = at.reshape(-1, 3)
    keep = (faces[:, 0] != faces[:, 1]) & (faces[:, 1] != faces[:, 2]) & (faces[:, 0] != faces[:, 2])
    mesh = bpy.data.meshes.new("thin")
    mesh.from_pydata(points[near].tolist(), [], faces[keep].tolist())
    for k in sorted(set(kinds.tolist())):
        mesh.materials.append(bpy.data.materials.new(str(k)))
    index = {k: i for i, k in enumerate(sorted(set(kinds.tolist())))}
    layer = mesh.uv_layers.new(name="uv")
    if len(mesh.loops) == keep.sum() * 3:
        layer.data.foreach_set("uv", uvs.reshape(-1, 3, 2)[keep].ravel())
        mesh.polygons.foreach_set("material_index", [index[k] for k in kinds[keep]])
    o = bpy.data.objects.new("thin", mesh)
    bpy.context.scene.collection.objects.link(o)
    d = o.modifiers.new("d", "DECIMATE")
    d.ratio = wanted / count
    d.use_collapse_triangulate = True
    thin = bpy.data.objects.new("done", bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get())))
    p, _, uv = corners(thin, np.eye(4))
    named = [int(m.name.split(".")[0]) for m in thin.data.materials]
    found = np.empty(len(thin.data.loop_triangles), int)
    thin.data.loop_triangles.foreach_get("material_index", found)
    bpy.data.objects.remove(o)
    return p, uv, np.array(named)[found]


def shared(points, uvs, kinds, wanted, weld):
    """each surface thinned by itself, with triangles in keeping with its size"""
    if len(kinds) <= wanted:
        return points, uvs, kinds
    tri = points.reshape(-1, 3, 3)
    area = np.linalg.norm(np.cross(tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0]), axis=1)
    names = sorted(set(kinds.tolist()))
    has = np.array([(kinds == k).sum() for k in names], float)
    weight, given = np.array([area[kinds == k].sum() for k in names]) ** 0.7, np.zeros(len(names))
    for _ in range(12):
        open_ = given < has
        given = np.minimum(has, given + (wanted - given.sum()) * weight * open_ / max((weight * open_).sum(), 1e-9))
    pieces = [thinned(points[np.repeat(kinds == k, 3)], uvs[np.repeat(kinds == k, 3)], kinds[kinds == k], int(max(n, 8)), weld) for k, n in zip(names, given)]
    return tuple(np.concatenate(x) for x in zip(*pieces))


def gather(name, car):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=str(SOURCE / f"{car['file']}.glb"))
    bpy.context.view_layer.update()
    meshes = [o for o in bpy.data.objects if o.type == "MESH"]
    materials = dict(car.get("materials", {}))
    if "group" in car:
        body = [o for o in meshes if o.name.startswith(car["group"])]
        middle = np.mean([np.array(o.matrix_world @ V(c)) for o in body for c in o.bound_box], axis=0)
        wheels = [o for o in meshes if o.name.startswith("Wheel_") and np.linalg.norm((np.mean([np.array(o.matrix_world @ V(c)) for c in o.bound_box], axis=0) - middle)[:2]) < 2.4]
        meshes = body + wheels
        for o in meshes:
            material = o.data.materials[0].name
            if material.startswith("Body"):
                materials[material] = car["body"]
            elif material.startswith("Glass"):
                materials[material] = GLASS
            elif material.startswith("Optics"):
                materials[material] = picture("Image_6", 0.12, lamp=True)
            else:
                node = next(n for n in o.data.materials[0].node_tree.nodes if n.type == "BSDF_PRINCIPLED").inputs["Base Color"].links[0].from_node
                while node.type != "TEX_IMAGE":
                    node = next(i for i in node.inputs if i.is_linked).links[0].from_node
                materials[material] = picture(node.image.name, 0.5, 0.25)
        spread = np.concatenate([corners(o, o.matrix_world)[0] for o in body])[:, :2]
        spread -= spread.mean(0)
        front = np.linalg.eigh(spread.T @ spread)[1][:, 1]
        front = front * -np.sign(np.dot(front, middle[:2]))
    else:
        front = np.array(car["front"], float)
    turn = np.array([[front[0], front[1], 0], [0, 0, 1], [front[1], -front[0], 0]])
    parts, looks = {"shell": [], "inside": [], "glass": [], "wheels": []}, []
    for o in meshes:
        match = (lambda names: o.name.split(".")[0] in names or any(o.name.split("_Jeep")[0] == n for n in names)) if car.get("exactly") else (lambda names: any(o.name.startswith(n) for n in names))
        if match(car["drop"]) or o.data.materials[0] is None or o.data.materials[0].name not in materials:
            if o.data.materials[0] is not None and not match(car["drop"]):
                print("UNKNOWN", name, o.name, o.data.materials[0].name)
            continue
        look = materials[o.data.materials[0].name]
        points, normals, uvs = corners(o, o.matrix_world)
        if car.get("inside_out") and look.get("part") != "glass" and not match(car["wheels"]):
            order = np.arange(len(points)).reshape(-1, 3)[:, ::-1].ravel()
            points, normals, uvs = points[order], -normals[order], uvs[order]
        if look not in looks:
            looks.append(look)
        part = "wheels" if match(car["wheels"]) else look.get("part", "shell")
        parts[part].append((points @ turn.T, normals @ turn.T, uvs, np.full(len(points) // 3, looks.index(look))))
    parts = {k: [np.concatenate(x) for x in zip(*v)] for k, v in parts.items() if v}
    shell = np.concatenate([parts["shell"][0], parts["wheels"][0]])
    low, high = np.percentile(shell, 0.02, axis=0), np.percentile(shell, 99.98, axis=0)
    size = car["long"] / (high[0] - low[0])
    ground = parts["wheels"][0][:, 1].min()
    centre = np.array([(low[0] + high[0]) / 2, ground, (low[2] + high[2]) / 2])
    for part in parts.values():
        part[0] = (part[0] - centre) * size
    print("CAR", name, "size", [round(float(x), 2) for x in (high - low) * size], "tris", {k: len(v[0]) // 3 for k, v in parts.items()})
    return parts, looks


def build(name):
    parts, looks = gather(name, CARS[name])
    out, index = {}, {"looks": looks, "file": CARS[name]["file"]}
    for level, budget in DETAIL.items():
        for part, most in budget.items():
            if part not in parts:
                continue
            points, normals, uvs, kinds = parts[part]
            most = CARS[name].get("budgets", {}).get(level, {}).get(part, most)
            p, u, k = shared(points, uvs, kinds, most, min(WELDS[level], CARS[name].get("weld", 1)))
            p = np.clip(p, points.min(0), points.max(0))
            n = normals if len(p) == len(points) else creased(p)
            for key, value in (("p", p), ("n", n), ("u", u), ("k", k)):
                out[f"{level}-{part}-{key}"] = value
    OUT.mkdir(exist_ok=True)
    np.savez(OUT / f"{name}.npz", **out)
    (OUT / f"{name}.json").write_text(json.dumps(index))


for name in sys.argv[sys.argv.index("--") + 1:]:
    build(name)
