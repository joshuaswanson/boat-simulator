"""Clears the noise from baked light along each surface, following it over the seams of its unwrapping and never mixing in the surfaces packed beside it. Run: uv run --no-project --with pillow --with numpy light_smooth.py RAW.glb LIGHT.npy OUT.npy"""
import json
import struct
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw

ROUNDS, TELLS_APART, SAME_WAY, INSIDE, TOUCHING, SEAMS_PULL, OFF_THE_GRID = 90, 0.22, 0.75, 0.6, 0.5, 4, (0.0000237, 0.0000737)
KINDS, WIDTHS = {5126: np.float32, 5125: np.uint32, 5123: np.uint16}, {"SCALAR": 1, "VEC2": 2, "VEC3": 3}


def triangles(path):
    """every triangle's light-map corners, the unbroken surface it belongs to, and its corners and normals in space"""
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
            yield spots[faces], first + surface[faces[:, 0]], read(part["attributes"]["POSITION"])[faces], read(part["attributes"]["NORMAL"])[faces]
            first += len(spots)


def shared_edges(places, ways, nudge):
    """the edges where two triangles meet and the shape runs on smoothly: each side's triangle, and its corners in matching order"""
    _, corner = np.unique(np.round(places.reshape(-1, 3) + nudge, 4), axis=0, return_inverse=True)
    corner, many = corner.reshape(-1, 3).astype(np.int64), int(corner.max()) + 1
    face, start = np.repeat(np.arange(len(places)), 3), np.tile(np.arange(3), len(places))
    end = (start + 1) % 3
    turned = corner[face, start] > corner[face, end]
    start, end = np.where(turned, end, start), np.where(turned, start, end)
    edge = corner[face, start] * many + corner[face, end]
    order = np.argsort(edge, kind="stable")
    met = np.flatnonzero(edge[order][1:] == edge[order][:-1])
    one, two = order[met], order[met + 1]
    facing = ways[face, start] + ways[face, end]
    facing /= np.maximum(np.linalg.norm(facing, axis=1, keepdims=True), 1e-9)
    smooth = (facing[one] * facing[two]).sum(1) > SAME_WAY
    return [(face[k], start[k], end[k]) for k in (one[smooth], two[smooth])]


def joined(owners, one, two):
    """renumbers surfaces so that each pair of triangles listed belongs to the same one"""
    names, owner = np.unique(owners, return_inverse=True)
    a, b, lowest = owner[one], owner[two], np.arange(len(names))
    while (lowest[a] != lowest[b]).any():
        least = np.minimum(lowest[a], lowest[b])
        np.minimum.at(lowest, a, least)
        np.minimum.at(lowest, b, least)
        lowest = lowest[lowest]
    return names[lowest[owner]]


def along_edges(spots, owners, owner, one, two):
    """pairs of texels that lie either side of each edge"""
    steps = np.ceil(np.maximum(*(np.linalg.norm(spots[face, start] - spots[face, end], axis=1) for face, start, end in (one, two)))).astype(int) + 1
    which = np.repeat(np.arange(len(steps)), steps)
    along = ((np.arange(len(which)) - np.repeat(np.cumsum(steps) - steps, steps) + 0.5) / steps[which])[:, None]

    def texels(side):
        face, start, end = (part[which] for part in side)
        run = spots[face, end] - spots[face, start]
        at = spots[face, start] + run * along
        inward = np.stack([-run[:, 1], run[:, 0]], axis=1) / np.maximum(np.linalg.norm(run, axis=1, keepdims=True), 1e-9)
        inward *= np.sign((inward * (spots[face].mean(1) - at)).sum(1, keepdims=True))
        column, row = np.clip(np.rint(at + inward * INSIDE), 0, len(owner) - 1).astype(int).T
        return row, column, owner[row, column] == owners[face]

    (r1, c1, sure1), (r2, c2, sure2) = texels(one), texels(two)
    return np.stack([r1, c1, r2, c2], axis=1)[sure1 & sure2]


def surfaces(path, size):
    """which surface every texel shows, and pairs of texels that meet where the unwrapping has cut a smooth shape"""
    spots, owners, places, ways = (np.concatenate(kind) for kind in zip(*triangles(path)))
    spots = spots.astype(np.float64) * size - 0.5
    cuts = []
    for one, two in (shared_edges(places, ways, nudge) for nudge in OFF_THE_GRID):
        gap = sum(np.abs(spots[one[0], one[k]] - spots[two[0], two[k]]).max(1) for k in (1, 2))
        owners = joined(owners, one[0][gap < TOUCHING], two[0][gap < TOUCHING])
        cuts.append([tuple(part[gap >= TOUCHING] for part in side) for side in (one, two)])
    image = Image.new("I", (size, size), 0)
    draw = ImageDraw.Draw(image)
    for (a, b, c), whose in zip(spots.tolist(), owners.tolist()):
        draw.polygon((*a, *b, *c), fill=whose)
    owner = np.asarray(image)
    links = np.concatenate([along_edges(spots, owners, owner, *cut) for cut in cuts])
    links = np.unique(np.concatenate([links, links[:, [2, 3, 0, 1]]]), axis=0)
    return owner, (links[:, 0], links[:, 1]), (links[:, 2], links[:, 3])


def smoothed(light, owner, here, there):
    near = [(step, axis, (np.roll(owner, step, axis) == owner) & (owner > 0)) for step, axis in ((1, 0), (-1, 0), (1, 1), (-1, 1))]
    seen = np.cbrt(light)
    for _ in range(ROUNDS):
        total, weight = seen.copy(), np.ones_like(seen)
        for step, axis, same in near:
            beside = np.roll(seen, step, axis)
            alike = same / (1 + ((beside - seen) / (TELLS_APART * (seen + beside) / 2 + 1e-4)) ** 4)
            total += beside * alike
            weight += alike
        np.add.at(total, here, SEAMS_PULL * seen[there])
        np.add.at(weight, here, SEAMS_PULL)
        seen = total / weight
    return seen ** 3


if __name__ == "__main__":
    raw, source, out = sys.argv[1:]
    light = np.load(source).astype(np.float32)
    met = surfaces(raw, light.shape[0])
    np.save(out, np.dstack([smoothed(light[..., k], *met) if light[..., k].any() else light[..., k] for k in range(light.shape[2])]).astype(np.float16))
