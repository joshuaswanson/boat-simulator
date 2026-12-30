"""Clears the noise from baked light along each surface, never mixing in the surfaces packed beside it. Run: uv run --no-project --with pillow --with numpy light_smooth.py RAW.glb LIGHT.npy OUT.npy"""
import json
import struct
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw

ROUNDS, TELLS_APART = 60, 0.22
KINDS, WIDTHS = {5126: np.float32, 5125: np.uint32, 5123: np.uint16}, {"SCALAR": 1, "VEC2": 2, "VEC3": 3}


def triangles(path):
    """every triangle's light-map corners, numbered by the unbroken surface it belongs to"""
    data = Path(path).read_bytes()
    long = struct.unpack("<I", data[12:16])[0]
    told, body = json.loads(data[20:20 + long]), data[28 + long:]

    def read(index):
        accessor = told["accessors"][index]
        view, wide = told["bufferViews"][accessor["bufferView"]], WIDTHS[accessor["type"]]
        return np.frombuffer(body, KINDS[accessor["componentType"]], accessor["count"] * wide, view.get("byteOffset", 0) + accessor.get("byteOffset", 0)).reshape(-1, wide)

    first = 1
    for mesh in told["meshes"]:
        for part in mesh["primitives"]:
            spots, faces = read(part["attributes"]["TEXCOORD_1"]), read(part["indices"]).reshape(-1, 3).astype(np.int64)
            surface = np.arange(len(spots))
            while True:
                lowest = surface[faces].min(axis=1)
                before = surface.copy()
                for k in range(3):
                    np.minimum.at(surface, faces[:, k], lowest)
                surface = surface[surface]
                if (surface == before).all():
                    break
            yield spots[faces], first + surface[faces[:, 0]]
            first += len(spots)


def surfaces(path, size):
    image = Image.new("I", (size, size), 0)
    draw = ImageDraw.Draw(image)
    for corners, owners in triangles(path):
        for (a, b, c), owner in zip((corners * size - 0.5).tolist(), owners.tolist()):
            draw.polygon((*a, *b, *c), fill=owner)
    return np.asarray(image)


def smoothed(light, owner):
    near = [(step, axis, (np.roll(owner, step, axis) == owner) & (owner > 0)) for step, axis in ((1, 0), (-1, 0), (1, 1), (-1, 1))]
    seen = np.cbrt(light)
    for _ in range(ROUNDS):
        total, weight = seen.copy(), np.ones_like(seen)
        for step, axis, same in near:
            beside = np.roll(seen, step, axis)
            alike = same / (1 + ((beside - seen) / (TELLS_APART * (seen + beside) / 2 + 1e-4)) ** 4)
            total += beside * alike
            weight += alike
        seen = total / weight
    return seen ** 3


if __name__ == "__main__":
    raw, source, out = sys.argv[1:]
    light = np.load(source).astype(np.float32)
    owner = surfaces(raw, light.shape[0])
    np.save(out, np.dstack([smoothed(light[..., k], owner) if light[..., k].any() else light[..., k] for k in range(light.shape[2])]).astype(np.float16))
