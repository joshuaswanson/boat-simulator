"""The place from the air, as one picture half a metre to the dot, its first row in the north: aerial.py TIFS OUT.png"""
import sys
from pathlib import Path

from PIL import Image

from survey import EAST, NORTH, SOUTH, WEST

Image.MAX_IMAGE_PIXELS = None
DOTS = 2
KILOMETRE = 1000

if __name__ == "__main__":
    whole = Image.new("RGB", ((EAST - WEST) * DOTS, (NORTH - SOUTH) * DOTS))
    for path in sorted(Path(sys.argv[1]).glob("*.tif")):
        east, north = (int(part) * KILOMETRE for part in path.stem.split("_")[2:4])
        picture = Image.open(path).convert("RGB").resize((KILOMETRE * DOTS,) * 2, Image.Resampling.BOX)
        whole.paste(picture, ((east - WEST) * DOTS, (NORTH - north - KILOMETRE) * DOTS))
    whole.save(sys.argv[2])
