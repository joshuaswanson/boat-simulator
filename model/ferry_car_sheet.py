"""Packs the ferry's cars onto one picture and writes them out as one model; the picture's alpha says where the paint is"""
import json
import struct
import sys
from pathlib import Path

import numpy as np
from PIL import Image

BUILT, IMAGES, OUT = Path("/tmp/lv1/cars/built"), Path("/tmp/lv1/cars/img"), Path(sys.argv[1])
SHEET, GUTTER = (4096, 2048), 6
SHARPER = {("van", "Image_0"): 0.15, ("van", "Image_6"): 0.3, ("van", "Image_20"): 0.1, ("van", "Image_23"): 0.25, ("wagon", "Image_10"): 0.25, ("suv", "Image_2"): 0.25, ("truck", "Image_5"): 0.3, ("pickup", "Image_8"): 0.35, ("van", "Image_12"): 0.42, ("hatchback", "Image_0"): 0.66, ("pickup", "Image_11"): 1.0, ("wagon", "Image_2"): 0.48, ("pack", "Image_6"): 0.75, ("suv", "Image_0"): 0.62, ("van", "Image_18"): 0.35, ("truck", "Image_1"): 0.4, ("van", "Image_3"): 0.25, ("van", "Image_9"): 0.3, ("hatchback", "Image_3"): 0.35, ("wagon", "Image_0"): 0.25}
LOW = {"inside": 0.35}
ORDER = ["sedan", "hatchback", "crossover", "suv", "wagon", "saloon", "liftback", "compact", "estate", "minivan", "pickup", "oldpickup", "van", "truck"]

smooth = lambda x, a, b: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
linear = lambda c: np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)
encoded = lambda c: np.where(c <= 0.0031308, c * 12.92, 1.055 * np.maximum(c, 1e-9) ** (1 / 2.4) - 0.055)


def painted(rgb, look, file):
    """where the coat shows, its own shading in place of its colour"""
    how = look.get("paint")
    alpha = np.zeros(rgb.shape[:2])
    if not how:
        return rgb, alpha
    value = rgb.max(2)
    if how == "all":
        main = np.median(rgb[value > 0.5], axis=0)
        covers = smooth(value, 0.45, 0.65)
    elif how == "hue":
        covers = smooth(rgb[..., 2] - rgb[..., 0], 0.05, 0.10)
        main = np.median(rgb[covers > 0.9], axis=0)
    else:
        finish = np.asarray(Image.open(IMAGES / file / f"{how}.png").convert("RGB").resize(rgb.shape[1::-1], Image.BILINEAR)) / 255.0
        coat = smooth(finish[..., 1], 0.40, 0.25) * smooth(finish[..., 2], 0.5, 0.3)
        lit = value[(coat > 0.9) & (value > 0.04)]
        level = np.percentile(lit, 75)
        main = np.median(rgb[(coat > 0.9) & (np.abs(value - level) < 0.12 * level + 0.02)], axis=0)
        way = main / np.linalg.norm(main)
        alike = (rgb @ way) / np.maximum(np.linalg.norm(rgb, axis=2), 1e-6)
        grey = main.max() - main.min() < 0.12
        covers = coat * smooth(alike, 0.90, 0.97) * (smooth(value, 0.32, 0.55) if grey and level > 0.5 else 1.0)
    shade = np.clip(linear(value) / linear(main.max()), 0, 1.15) ** 0.6
    return rgb * (1 - covers[..., None]) + encoded(0.80 * shade)[..., None] * covers[..., None], covers


def packed(tiles):
    placed, tops = {}, np.zeros(SHEET[0], int)
    for key, (w, h) in sorted(tiles.items(), key=lambda t: (-t[1][1], -t[1][0])):
        starts = np.arange(0, SHEET[0] - w + 1, 4)
        x = int(min(starts, key=lambda a: (tops[a:a + w].max(), a)))
        placed[key] = (x, int(tops[x:x + w].max()))
        tops[x:x + w] = placed[key][1] + h
    assert tops.max() <= SHEET[1], f"the sheet is full: {tops.max()}"
    print("sheet filled to", tops.max())
    return placed


cars = {name: (np.load(BUILT / f"{name}.npz"), json.loads((BUILT / f"{name}.json").read_text())) for name in ORDER}
used, turned = {}, {}
for name, (arrays, index) in cars.items():
    for key in arrays.files:
        if not key.endswith("-u"):
            continue
        uvs, kinds = arrays[key].reshape(-1, 3, 2).copy(), arrays[key[:-1] + "k"]
        uvs[..., 1] = 1 - uvs[..., 1]
        uvs -= np.floor(uvs.mean(1, keepdims=True))
        uvs = np.clip(uvs, 0, 1)
        turned[name, key] = uvs
        for k, look in enumerate(index["looks"]):
            if "image" in look and (kinds == k).any():
                at, box = (index["file"], look["image"]), uvs[kinds == k].reshape(-1, 2)
                low, high, was, small = *(used[at][:2] if at in used else (box.min(0), box.max(0))), look, look.get("part") == "inside"
                used[at] = (np.minimum(low, box.min(0)), np.maximum(high, box.max(0)), look, small)

pictures, tones = {}, {}
for (file, image), (low, high, look, small) in used.items():
    whole = Image.open(IMAGES / file / f"{image}.png").convert("RGB")
    size = np.array(whole.size)
    scale = SHARPER.get((file, image), LOW["inside"] if small else 0.35 if file == "pack" and not look.get("paint") else 0.5 if size[0] >= 1024 else 0.7)
    a, b = np.floor(low * size).astype(int), np.ceil(high * size).astype(int)
    rgb, covers = painted(np.asarray(whole) / 255.0, look, file)
    want = np.maximum(((b - a) * scale).astype(int), 4)
    pictures[file, image] = (np.dstack([np.asarray(Image.fromarray((layer[a[1]:b[1], a[0]:b[0]] * 255 + 0.5).astype(np.uint8)).resize(tuple(want), Image.LANCZOS)) for layer in (rgb, covers)]), a / size, b / size)
for name, (_, index) in cars.items():
    for look in index["looks"]:
        if "tone" in look:
            tones[tuple(look["tone"]), bool(look.get("paint"))] = None

tiles = {("p", *k): (v[0].shape[1] + 2 * GUTTER, v[0].shape[0] + 2 * GUTTER) for k, v in pictures.items()} | {("t", *k): (16, 16) for k in tones}
places, sheet = packed(tiles), np.zeros((SHEET[1], SHEET[0], 4), np.uint8)
for key, (x, y) in places.items():
    if key[0] == "p":
        block = np.pad(pictures[key[1:]][0], ((GUTTER, GUTTER), (GUTTER, GUTTER), (0, 0)), "edge")
    else:
        tone = 0.80 * np.ones(3) if key[2] else np.array(key[1])
        block = np.full((16, 16, 4), np.r_[np.round(encoded(tone) * 255), 255 if key[2] else 0], np.uint8)
    sheet[y:y + block.shape[0], x:x + block.shape[1]] = block
OUT.mkdir(exist_ok=True)
Image.fromarray(sheet[..., :3]).save(OUT / "cars.webp", quality=86, method=6)
Image.fromarray(sheet[..., 3]).resize((SHEET[0] // 2, SHEET[1] // 2), Image.BOX).save(OUT / "cars-paint.webp", quality=80, method=6)

blob, views, accessors, meshes, nodes = bytearray(), [], [], [], []


def store(array, kind, target, **more):
    while len(blob) % 4:
        blob.append(0)
    views.append({"buffer": 0, "byteOffset": len(blob), "byteLength": array.nbytes, "target": target})
    blob.extend(array.tobytes())
    accessors.append({"bufferView": len(views) - 1, "componentType": {np.dtype("f4"): 5126, np.dtype("u4"): 5125, np.dtype("u1"): 5121}[array.dtype], "count": len(array), "type": kind, **more})
    return len(accessors) - 1


def gathered(name, level, parts):
    arrays, index = cars[name]
    out = []
    for part in parts:
        stem = f"{level}-{part}"
        if f"{stem}-p" not in arrays:
            continue
        uvs, kinds = turned[name, f"{stem}-u"], arrays[f"{stem}-k"]
        placed, finish = np.zeros_like(uvs), np.zeros((*uvs.shape[:2], 4))
        for k, look in enumerate(index["looks"]):
            mine = kinds == k
            if not mine.any():
                continue
            if "image" in look:
                key = ("p", index["file"], look["image"])
                block, low, high = pictures[index["file"], look["image"]]
                inside = np.clip((uvs[mine] - low) / np.maximum(high - low, 1e-6), 0, 1) * np.array(block.shape[1::-1]) + GUTTER
            else:
                key, inside = ("t", tuple(look["tone"]), bool(look.get("paint"))), 8.0
            placed[mine] = (np.array(places[key]) + inside) / np.array(SHEET)
            finish[mine] = [look["rough"], look["metal"], 1.0 if part == "glass" else 0.7 if look.get("lamp") else 0.35 if part == "inside" else 0.2 if part == "wheels" else 0.0, 1.0]
        out.append((arrays[f"{stem}-p"], arrays[f"{stem}-n"], placed.reshape(-1, 2), np.repeat(finish.reshape(-1, 4), 1, 0)))
    if not out:
        return None
    p, n, u, c = (np.concatenate(x) for x in zip(*out))
    rows = np.hstack([np.round(p, 4), np.round(n, 2), np.round(u, 5), np.round(c, 2)]).astype(np.float32)
    _, first, index_ = np.unique(rows, axis=0, return_index=True, return_inverse=True)
    n = n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9)
    return p[first].astype("f4"), n[first].astype("f4"), u[first].astype("f4"), np.round(c[first] * 255).astype("u1"), index_.ravel().astype("u4")


for name in ORDER:
    for label, level, parts in (("near", "near", ("shell", "inside")), ("near-glass", "near", ("glass",)), ("near-wheels", "near", ("wheels",)), ("mid", "mid", ("shell", "glass")), ("mid-wheels", "mid", ("wheels",)), ("far", "far", ("shell", "glass", "wheels"))):
        found = gathered(name, level, parts)
        if not found:
            continue
        p, n, u, c, i = found
        meshes.append({"name": f"{name}-{label}", "primitives": [{"attributes": {"POSITION": store(p, "VEC3", 34962, min=p.min(0).tolist(), max=p.max(0).tolist()), "NORMAL": store(n, "VEC3", 34962), "TEXCOORD_0": store(u, "VEC2", 34962), "COLOR_0": store(c, "VEC4", 34962, normalized=True)}, "indices": store(i, "SCALAR", 34963)}]})
        nodes.append({"name": f"{name}-{label}", "mesh": len(meshes) - 1})
        if label == "near":
            shell = np.concatenate([cars[name][0]["near-shell-p"], cars[name][0]["near-wheels-p"]])
            print(name, np.round(np.percentile(shell, 99.98, 0) - np.percentile(shell, 0.02, 0), 2))
while len(blob) % 4:
    blob.append(0)
text = json.dumps({"asset": {"version": "2.0"}, "scene": 0, "scenes": [{"nodes": list(range(len(nodes)))}], "nodes": nodes, "meshes": meshes, "accessors": accessors, "bufferViews": views, "buffers": [{"byteLength": len(blob)}]}).encode()
text += b" " * (-len(text) % 4)
Path("/tmp/lv1/ferry-cars-raw.glb").write_bytes(struct.pack("<4sII", b"glTF", 2, 28 + len(text) + len(blob)) + struct.pack("<I4s", len(text), b"JSON") + text + struct.pack("<I4s", len(blob), b"BIN\0") + bytes(blob))
print("TRIANGLES", {level: sum(len(cars[n][0][k]) for n in ORDER for k in cars[n][0].files if k.startswith(level) and k.endswith("-k")) // len(ORDER) for level in ("near", "mid", "far")})
