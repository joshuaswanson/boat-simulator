"""Reads every building near the river out of the survey's CityGML: walls, roofs, ground, height and name."""
import json
import re
import sys
import xml.etree.ElementTree as ET
from pathlib import Path

from survey import EAST, NORTH, SOUTH, WEST, tiles

KINDS = {"RoofSurface": "roof", "WallSurface": "wall", "GroundSurface": "ground"}


def local(tag):
    return tag.rsplit("}", 1)[-1]


def ring(element):
    for child in element.iter():
        if local(child.tag) == "posList":
            values = [float(v) for v in child.text.split()]
            points = [[round(values[i] - WEST, 2), round(values[i + 1] - SOUTH, 2), round(values[i + 2], 2)] for i in range(0, len(values), 3)]
            return points[:-1] if points[0] == points[-1] else points
    return []


def read(raw):
    for member in ET.fromstring(raw):
        if local(member.tag) != "cityObjectMember":
            continue
        for building in member:
            faces, names, shape, use = [], [], None, None
            for element in building.iter():
                kind = local(element.tag)
                if kind in KINDS:
                    faces += [{"kind": KINDS[kind], "ring": ring(polygon)} for polygon in element.iter() if local(polygon.tag) == "Polygon"]
                elif kind == "name" and element.text and element.text.strip():
                    names.append(element.text.strip())
                elif kind == "roofType":
                    shape = shape or element.text
                elif kind == "function":
                    use = use or element.text
            if faces:
                yield {"name": names, "shape": shape, "use": use, "faces": faces}


if __name__ == "__main__":
    wide, high, found = EAST - WEST, NORTH - SOUTH, []
    for east, north, raw in tiles("lod2", ".gml"):
        for building in read(raw):
            points = [p for face in building["faces"] for p in face["ring"]]
            x, y = (sum(p[k] for p in points) / len(points) for k in (0, 1))
            if 0 <= x < wide and 0 <= y < high:
                found.append(building)
    Path(sys.argv[1]).write_text(json.dumps(found))
    print(len(found), "buildings", sum(len(b["faces"]) for b in found), "faces")
