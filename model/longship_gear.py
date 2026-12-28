"""Builds what lies loose aboard the longship and writes viewer/longship/gear.js and /tmp/lv1/longship-gear-raw.glb.
Run: blender -b --factory-startup --python longship_gear.py"""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from longship import COLOURS, FRAMES, MAST_X, PORTS, SHEET, STARBOARD, across, board, deck_at, landing, loft, skin_of
from longship_lines import STRAKES, clamp, edge, lerp, section
from motoryacht_kit import *

LINDEN = ((0.30, 0.20, 0.11), 0.7)
COLOURS |= {"yellow": LINDEN, "black": LINDEN, "lime": LINDEN, "hide": ((0.30, 0.22, 0.14), 0.8), "chest": ((0.16, 0.09, 0.047), 0.6), "cloth": ((0.6, 0.55, 0.45), 0.9)}
RADIUS, BURIED = 0.47, 0.35


def shield(face):
    edges = [-RADIUS + 2 * RADIUS * k / 7 + (0 if k in (0, 7) else R.uniform(-0.012, 0.012)) for k in range(8)]
    for a, b in zip(edges, edges[1:]):
        a, b = a + 0.0009, b - 0.0009
        ys = np.linspace(a, b, 5)
        reach = [math.sqrt(max(RADIUS ** 2 - y * y, 0.0004)) for y in ys]
        rim = [(x, y) for x, y in zip(reach, ys)] + [(-x, y) for x, y in zip(reach[::-1], ys[::-1])]
        n, off = len(rim), (R.random() * 20 - 10, R.random() * 6)
        lift = R.uniform(-0.0006, 0.0006)
        flat_ = lambda loop: [((off[0] + rim[i][0]) / SHEET + 0.5, (off[1] + rim[i][1]) / SHEET + 0.5) for i in loop]
        front, back = [V((x, y, 0.0045 + lift)) for x, y in rim], [V((x, y, -0.0045)) for x, y in rim]
        loop = list(range(n))
        f.add(face, front, [loop], [flat_(loop)])
        f.add("lime", back, [loop[::-1]], [flat_(loop[::-1])])
        f.add("lime", front + back, [[(i + 1) % n, i, n + i, n + (i + 1) % n] for i in loop])
    f.lathe("iron", (0, 0, 0.004), (0, 0, 0.074), [(0.100, 0), (0.098, 0.04), (0.078, 0.07), (0.076, 0.25), (0.071, 0.50), (0.055, 0.78), (0.028, 0.95), (0.004, 1)], 32)
    for k in range(4):
        a = math.tau * (k + 0.5) / 4
        f.lathe("iron", (0.088 * math.cos(a), 0.088 * math.sin(a), 0.006), (0.088 * math.cos(a), 0.088 * math.sin(a), 0.0125), [(0.010, 0), (0.008, 0.6), (0.002, 1)], 8)
    f.torus("hide", (0, 0, 0), (0, 0, 1), RADIUS, 0.0082, 72, 8)
    for k in range(44):
        a = math.tau * k / 44
        c, s = math.cos(a), math.sin(a)
        f.rod("hide", (0.450 * c, 0.450 * s, 0.0052), (0.474 * c, 0.474 * s, 0.0072), 0.0022, 5)
    board("chest", (-0.43, 0, -0.016), (0.43, 0, -0.016), 0.034, 0.022, edge_=0.006)


def chest():
    long, wide, high = 0.92, 0.30, 0.38
    for y, tilt in ((-wide / 2, 0.02), (wide / 2, -0.02)):
        for k in range(2):
            z = 0.045 + 0.155 * (k + 0.5)
            board("chest", (-long / 2 + 0.02, y + tilt * (z / high), z), (long / 2 - 0.02, y + tilt * (z / high), z), 0.153, 0.021, (0, 1 if y > 0 else -1, 0))
    for x in (-long / 2 + 0.05, long / 2 - 0.05):
        board("chest", (x, 0, 0.0), (x, 0, high - 0.03), wide - 0.02, 0.024, (1 if x > 0 else -1, 0, 0))
    board("chest", (-long / 2 + 0.05, 0, 0.055), (long / 2 - 0.05, 0, 0.055), wide - 0.03, 0.018)
    rows = []
    for x in (-long / 2, long / 2):
        rows.append([V((x, y, high - 0.035 + 0.040 * (1 - (y / 0.17) ** 2) + t)) for y, t in [(v, 0.018) for v in np.linspace(-0.172, 0.172, 9)] + [(v, 0) for v in np.linspace(0.172, -0.172, 9)]])
    skin_of("chest", rows, (0, 0, high - 0.02), closed=True)
    for ring in rows:
        skin_of("chest", [ring, [sum(ring, V((0, 0, 0))) / len(ring)] * len(ring)], (0, 0, high - 0.02), closed=True)
    for x in (-0.30, 0.30):
        f.tube("iron", [V((x, y, high - 0.014 + 0.040 * (1 - (y / 0.17) ** 2))) for y in np.linspace(-0.172, 0.172, 9)], 0.0065, 6)
        for y in (-1, 1):
            f.box("iron", (x, y * 0.162, high - 0.10), (0.028, 0.005, 0.15), 0.002, 1)
            for z in (0.09, 0.03):
                f.lathe("iron", (x, y * 0.163, high - z - 0.03), (x, y * 0.169, high - z - 0.03), [(0.007, 0), (0.005, 0.6), (0.001, 1)], 6)
    f.box("iron", (0, -0.164, high - 0.095), (0.105, 0.007, 0.095), 0.004, 1)
    f.box("iron", (0, -0.169, high - 0.07), (0.022, 0.008, 0.11), 0.003, 1)


def cask():
    n, high, r = 15, 0.62, lambda t: 0.215 + 0.05 * math.sin(math.pi * t)
    for k in range(n):
        a0, a1 = math.tau * k / n + 0.005, math.tau * (k + 1) / n - 0.005
        rows = []
        for t in np.linspace(0, 1, 8):
            ring = [V((math.cos(a) * r(t), math.sin(a) * r(t), high * t)) for a in np.linspace(a0, a1, 4)]
            rows.append(ring + [V((p.x * 0.92, p.y * 0.92, p.z)) for p in ring[::-1]])
        mid = (a0 + a1) / 2
        skin_of("chest", rows, lambda c: V((math.cos(mid) * 0.22, math.sin(mid) * 0.22, c.z)), closed=True)
    for z in (0.035, high - 0.035):
        f.lathe("chest", (0, 0, z - 0.01), (0, 0, z + 0.01), [(0.0, 0), (0.205, 0.01), (0.205, 0.99), (0.0, 1)], 30)
    for z in (0.06, 0.13, 0.20, high - 0.20, high - 0.13, high - 0.06):
        f.torus("hide", (0, 0, z), (0, 0, 1), r(z / high) + 0.004, 0.0095, 40, 6)


def bucket():
    n, high = 12, 0.27
    for k in range(n):
        a0, a1 = math.tau * k / n + 0.006, math.tau * (k + 1) / n - 0.006
        rows = []
        for t in (0, 0.5, 1):
            ring = [V((math.cos(a) * (0.135 + 0.018 * t), math.sin(a) * (0.135 + 0.018 * t), high * t)) for a in np.linspace(a0, a1, 4)]
            rows.append(ring + [V((p.x * 0.90, p.y * 0.90, p.z)) for p in ring[::-1]])
        mid = (a0 + a1) / 2
        skin_of("chest", rows, lambda c: V((math.cos(mid) * 0.135, math.sin(mid) * 0.135, c.z)), closed=True)
    f.lathe("chest", (0, 0, 0.02), (0, 0, 0.035), [(0.0, 0), (0.127, 0.01), (0.127, 0.99), (0.0, 1)], 24)
    for z in (0.05, high - 0.04):
        f.torus("iron", (0, 0, z), (0, 0, 1), 0.139 + 0.018 * z / high, 0.006, 32, 6)
    f.tube("rope", [V((0.156 * math.cos(a), 0.02, high - 0.02 + 0.13 * math.sin(a))) for a in np.linspace(0, math.pi, 16)], 0.0085, 7)


def bundle():
    """a sleeping bag of hide and wool, rolled and lashed"""
    n, rows = 30, []
    for x in np.linspace(-0.36, 0.36, 16):
        end = 1 - 0.35 * (abs(x) / 0.36) ** 8
        rows.append([V((x, (0.15 + 0.012 * math.sin(3 * a + x * 9) + 0.008 * math.sin(7 * a - x * 14)) * end * math.cos(a), 0.14 + (0.135 + 0.010 * math.sin(2 * a - x * 11)) * end * math.sin(a))) for a in np.linspace(0, math.tau, n, endpoint=False)])
    skin_of("cloth", rows, lambda c: V((c.x, 0, 0.14)), closed=True)
    for ring in (rows[0], rows[-1]):
        c = sum(ring, V((0, 0, 0))) / n
        skin_of("cloth", [[c.lerp(p, s) + V(((1 - s) * 0.012 * (1 if c.x > 0 else -1), 0, 0)) for p in ring] for s in (1, 0.7, 0.4, 0.05)], (0, 0, 0.14), closed=True)
    for x in (-0.2, 0.2):
        f.tube("rope", [V((x, 0.157 * math.cos(a), 0.14 + 0.142 * math.sin(a))) for a in np.linspace(0, math.tau, 28, endpoint=False)], 0.0075, 7, closed=True)


KINDS = {
    "shieldYellow": {"make": lambda: shield("yellow"), "mass": 5.0, "area": 0.69, "grip": 1500, "hung": True, "floats": 1.9, "friction": 0.5, "solids": [((0, 0, 0.004), (0.88, 0.88, 0.03))]},
    "shieldBlack": {"make": lambda: shield("black"), "mass": 5.0, "area": 0.69, "grip": 1500, "hung": True, "floats": 1.9, "friction": 0.5, "solids": [((0, 0, 0.004), (0.88, 0.88, 0.03))]},
    "chest": {"make": chest, "mass": 34.0, "area": 0.36, "grip": 150, "floats": 1.35, "friction": 0.52, "solids": [((0, 0, 0.20), (0.92, 0.34, 0.40))]},
    "cask": {"make": cask, "mass": 62.0, "area": 0.31, "grip": 240, "floats": 1.25, "friction": 0.5, "solids": [((0, 0, 0.31), (0.46, 0.46, 0.62))]},
    "bucket": {"make": bucket, "mass": 3.2, "area": 0.08, "grip": 14, "floats": 2.2, "friction": 0.5, "solids": [((0, 0, 0.14), (0.27, 0.27, 0.28))]},
    "bundle": {"make": bundle, "mass": 9.0, "area": 0.21, "grip": 35, "floats": 1.6, "friction": 0.65, "solids": [((0, 0, 0.14), (0.72, 0.29, 0.27))]},
}


def hung_shields():
    out = []
    first = PORTS[0] - 0.03
    for side in (-1, 1):
        for n in range(32):
            x = first + 0.49 * n
            z = edge(STRAKES, x / landing(STRAKES)[0])[2] - 0.17
            a, b = across(x - 0.05, z, side), across(x + 0.05, z, side)
            up = across(x, z + 0.15, side) - across(x, z - 0.15, side)
            along = (b - a).normalized()
            out_ = along.cross(up.normalized()) * side
            out_ = out_ if out_.y * side > 0 else -out_
            out_ = (out_ + along * -0.060).normalized()
            spin = R.uniform(-0.06, 0.06)
            east = up.normalized().cross(out_).normalized()
            turned = Matrix((east, out_.cross(east), out_)).transposed() @ Matrix.Rotation(spin + math.pi / 2, 3, "Z")
            out.append(("shieldYellow" if n % 2 == 0 else "shieldBlack", across(x, z, side) + out_ * 0.066, turned.to_quaternion()))
    return out


def stowed():
    things = hung_shields()
    place = lambda name, x, y, turn: things.append((name, V((x, y, deck_at(x) - 0.012 + 0.014)), Matrix.Rotation(turn, 3, "Z").to_quaternion()))
    for i, x in enumerate(FRAMES[2:-2]):
        x += 0.49
        if abs(x - MAST_X) < 1.2 or i % 2 and abs(x) > 5:
            continue
        for side in (-1, 1):
            if R.random() < 0.72:
                place("chest", x + R.uniform(-0.02, 0.02), side * (across(x, deck_at(x), 1).y - 0.62 + R.uniform(-0.03, 0.03)), R.uniform(-0.05, 0.05) + (math.pi if side > 0 else 0))
    for x, y in ((2.35, 0.50), (2.40, -0.12), (1.80, -0.78)):
        place("cask", x, y, R.random() * 6)
    for x, y in ((-3.2, 0.45), (5.9, -0.50), (-7.2, 0.72)):
        place("bucket", x, y, R.random() * 6)
    for x, y, a in ((6.75, 0.55, 0.3), (6.70, -0.20, 1.4), (7.45, 0.25, 0.1), (-5.2, 0.60, 0.2), (-5.35, -0.15, 1.7), (-4.2, -0.75, 0.1)):
        place("bundle", x, y, a)
    return things


def write_plan():
    out = lambda v: [round(v[0], 4), round(v[2], 4), round(-v[1], 4)]
    size = lambda v: [round(v[0] / 2, 4), round(v[2] / 2, 4), round(v[1] / 2, 4)]
    kinds = {name: {**{k: v for k, v in kind.items() if k not in ("make", "solids")}, "solids": [[out(c), size(s)] for c, s in kind["solids"]]} for name, kind in KINDS.items()}
    layout = [[name, *out(p), *(round(c, 5) for c in (q.x, q.z, -q.y, q.w))] for name, p, q in stowed()]
    solids, square = [], lambda x0, x1, half: [[round(x0, 3), round(-half, 3)], [round(x1, 3), round(-half, 3)], [round(x1, 3), round(half, 3)], [round(x0, 3), round(half, 3)]]
    for a, b in zip(FRAMES, FRAMES[1:]):
        for k in range(2):
            x0, x1 = lerp(a, b, k / 2), lerp(a, b, (k + 1) / 2)
            solids.append([-0.9, round(deck_at((x0 + x1) / 2), 4), square(x0, x1, across((x0 + x1) / 2, deck_at((x0 + x1) / 2)).y + 0.1)])
    end = round(deck_at(FRAMES[-1]) + 0.253, 4)
    for sign in (-1, 1):
        solids.append([-0.9, end, square(*sorted((sign * 8.92, sign * 10.74)), 1.3)])
    for x in (-6.3, -1.35, 4.6):
        solids.append([round(deck_at(x) - 0.1, 3), round(deck_at(x) + 2.1, 3), square(x - 0.08, x + 0.08, 0.08)])
    solids.append([0.1, 11.0, square(MAST_X - 0.15, MAST_X + 0.15, 0.15)])
    solids.append([0.1, 0.47, [[round(x, 2), y] for x, y in ((-1.9, 0.1), (-0.7, 0.33), (0.3, 0.46), (1.0, 0.44), (2.0, 0.24), (2.7, 0.05), (2.7, -0.05), (2.0, -0.24), (1.0, -0.44), (0.3, -0.46), (-0.7, -0.33), (-1.9, -0.1))]])
    fences = []
    for side in (-1, 1):
        line = []
        for t in np.linspace(-0.97, 0.97, 27):
            _, y, z = edge(STRAKES, t)
            x = t * landing(STRAKES)[0]
            low = across(x, min(deck_at(x) + 0.25, z), 1, 0.06).y
            line.append([round(x, 3), round(-side * low, 3), round(z + 0.05, 3)])
        fences.append([-0.2, line])
    (Path(__file__).parent / "viewer" / "longship" / "gear.js").write_text("".join(f"export const {k} = {json.dumps(v, separators=(',', ':'))}\n" for k, v in (("KINDS", kinds), ("LAYOUT", layout), ("PLAN", {"solids": solids, "fences": fences}))))
    print("THINGS", len(layout))


write_plan()
bpy.ops.wm.read_factory_settings(use_empty=True)
made = []
for name, kind in KINDS.items():
    f.parts.clear()
    kind["make"]()
    pieces = list(f.objects(COLOURS, {k: SHEET / 128 for k in COLOURS}).values())
    for ob in pieces:
        smooth(ob, 35)
    whole = join(pieces, name)
    shade = whole.data.color_attributes.new("shade", "BYTE_COLOR", "CORNER")
    whole.data.color_attributes.active_color = shade
    made.append(whole)
    print("KIND", name, sum(len(p.vertices) - 2 for p in whole.data.polygons), [round(c, 3) for c in whole.dimensions])
use_gpu(64)
bpy.context.scene.world = bpy.data.worlds.new("sky")
bpy.context.scene.world.light_settings.distance = 0.5
for ob in made:
    for other in made:
        other.hide_render = other is not ob
    only(ob)
    bpy.ops.object.bake(type="AO", target="VERTEX_COLORS")
    shades, open_ = ob.data.color_attributes["shade"].data, [slot.material.name in ("yellow", "black", "lime") for slot in ob.material_slots]
    for poly in ob.data.polygons:
        for loop in poly.loop_indices:
            shades[loop].color = [1.0 if open_[poly.material_index] else BURIED + (1 - BURIED) * shades[loop].color[0]] * 3 + [1]
only(*made)
bpy.ops.export_scene.gltf(filepath="/tmp/lv1/longship-gear-raw.glb", export_format="GLB", export_yup=True, use_selection=True, export_materials="EXPORT", export_image_format="NONE", export_vertex_color="ACTIVE")
