"""Sews cushions, pillows and towels: flat panels of cloth, stuffed and settled by Blender's cloth solver"""
import bmesh
import bpy
from mathutils import Vector as V, noise

FRAMES = 46


def panel_box(long, wide, tall, cell):
    """a closed box of cloth whose uv is the flat panel in metres, and the welted seams between its panels"""
    bm = bmesh.new()
    uv = bm.loops.layers.uv.new("surface")
    found = {}

    def vert(p):
        key = tuple(round(c, 5) for c in p)
        return found.setdefault(key, None) or found.__setitem__(key, bm.verts.new(p)) or found[key]
    nx, ny, nz = (max(round(d / cell), 2) for d in (long, wide, tall))
    x, y, z = long / 2, wide / 2, tall / 2
    sides = [
        (nx, ny, lambda a, b: (a * x, b * y, z), long, wide, (0, 0)), (ny, nx, lambda a, b: (b * x, a * y, -z), wide, long, (0.31, 0.17)),
        (nx, nz, lambda a, b: (a * x, -y, b * z), long, tall, (0.07, 0.43)), (nz, nx, lambda a, b: (b * x, y, a * z), tall, long, (0.53, 0.29)),
        (ny, nz, lambda a, b: (x, a * y, b * z), wide, tall, (0.11, 0.61)), (nz, ny, lambda a, b: (-x, b * y, a * z), tall, wide, (0.71, 0.05)),
    ]
    for n, m, at, u, v, (du, dv) in sides:
        for i in range(n):
            for j in range(m):
                corners = [(i, j), (i + 1, j), (i + 1, j + 1), (i, j + 1)]
                face = bm.faces.new([vert(at(2 * a / n - 1, 2 * b / m - 1)) for a, b in corners])
                for loop, (a, b) in zip(face.loops, corners):
                    loop[uv].uv = (u * a / n + du, v * b / m + dv)
    bm.verts.index_update()
    ring = lambda s: [found[tuple(round(c, 5) for c in p)].index for p in [(x * (2 * i / nx - 1), -y, s * z) for i in range(nx)] + [(x, y * (2 * j / ny - 1), s * z) for j in range(ny)] + [(-x * (2 * i / nx - 1), y, s * z) for i in range(nx)] + [(-x, -y * (2 * j / ny - 1), s * z) for j in range(ny)]]
    return bm, [ring(1), ring(-1)]


def panel_pair(long, wide, cell):
    """two flat squares of cloth sewn edge to edge"""
    bm = bmesh.new()
    uv = bm.loops.layers.uv.new("surface")
    nx, ny = round(long / cell), round(wide / cell)
    edge = lambda i, j: i in (0, nx) or j in (0, ny)
    at = lambda i, j, s: (long * (i / nx - 0.5), wide * (j / ny - 0.5), 0 if edge(i, j) else s * 0.012)
    grid = {}
    for i in range(nx + 1):
        for j in range(ny + 1):
            grid[i, j, 1] = bm.verts.new(at(i, j, 1))
            grid[i, j, -1] = grid[i, j, 1] if edge(i, j) else bm.verts.new(at(i, j, -1))
    for s in (1, -1):
        for i in range(nx):
            for j in range(ny):
                corners = [(i, j), (i + 1, j), (i + 1, j + 1), (i, j + 1)][::s]
                face = bm.faces.new([grid[a, b, s] for a, b in corners])
                for loop, (a, b) in zip(face.loops, corners):
                    loop[uv].uv = (long * a / nx, wide * b / ny + (0 if s > 0 else 0.37))
    bm.verts.index_update()
    ring = [(i, 0) for i in range(nx)] + [(nx, j) for j in range(ny)] + [(i, ny) for i in range(nx, 0, -1)] + [(0, j) for j in range(ny, 0, -1)]
    return bm, [[grid[a, b, 1].index for a, b in ring]]


def stuffed(name, bm, seams, pressure, foam, gather, seed, mass=0.35, bend=0.6):
    """foam holds the cloth to its panels' shape (0 for feather filling); gather shortens the seams, which is what puckers them"""
    mesh = bpy.data.meshes.new(name)
    for v in bm.verts:
        v.co += noise.noise_vector(v.co * 9 + V((seed, 0, 0))) * 0.0025
    bm.to_mesh(mesh)
    bm.free()
    ob = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(ob)
    sewn = {i for ring in seams for i in ring}
    tight, held = ob.vertex_groups.new(name="tight"), ob.vertex_groups.new(name="held")
    tight.add(list(sewn), 1, "REPLACE")
    held.add(range(len(mesh.vertices)), foam, "REPLACE")
    cloth = ob.modifiers.new("cloth", "CLOTH")
    s = cloth.settings
    s.quality, s.mass, s.air_damping = 10, mass, 4
    s.tension_stiffness = s.compression_stiffness = 22
    s.shear_stiffness, s.bending_stiffness = 6, bend
    s.use_pressure, s.uniform_pressure_force = True, pressure
    s.vertex_group_shrink, s.shrink_min, s.shrink_max = "tight", 0, gather
    if foam:
        s.vertex_group_mass, s.pin_stiffness = "held", 0.9
    s.effector_weights.gravity = 0
    cloth.collision_settings.use_collision = False
    cloth.point_cache.frame_start, cloth.point_cache.frame_end = 1, FRAMES
    scene = bpy.context.scene
    for frame in range(1, FRAMES + 1):
        scene.frame_set(frame)
    done = bpy.data.meshes.new_from_object(ob.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    done["seams"] = [i for ring in seams for i in (*ring, -1)]
    bpy.data.objects.remove(ob)
    scene.frame_set(1)
    return done


def box_cushion(name, long, wide, tall, seed=0, cell=0.022, pressure=0.9, foam=0.16, gather=0.025):
    bm, seams = panel_box(long, wide, tall, cell)
    return stuffed(name, bm, seams, pressure, foam, gather, seed)


def pillow(name, long, wide, seed=0, cell=0.013, pressure=1.7, gather=0.02):
    bm, seams = panel_pair(long, wide, cell)
    return stuffed(name, bm, seams, pressure, 0, gather, seed, bend=0.25)
