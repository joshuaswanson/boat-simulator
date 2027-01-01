"""The loops boats follow, kept to the middle of the water: round the island and out past the main bridge, and for those whose masts cannot go beneath it, up and down whichever water they are on: the broad reach to its east, or one of the arms beside the island."""
import json
import sys
from pathlib import Path

import numpy as np

ROUND_THE_ISLAND = [(400, 680), (480, 625), (580, 587), (700, 530), (850, 475), (1000, 432), (1120, 393), (1210, 377), (1270, 390), (1430, 440), (1530, 485), (1650, 530), (1900, 550), (1940, 562),
           (1900, 575), (1650, 555), (1530, 505), (1430, 460), (1310, 435), (1260, 438), (1150, 468), (1000, 513), (850, 565), (700, 620), (600, 655), (500, 680), (430, 700), (380, 712)]
THE_REACH = [(1322, 412), (1430, 436), (1530, 482), (1650, 528), (1800, 540), (1900, 548), (1935, 562), (1900, 576), (1800, 560), (1650, 556), (1530, 508), (1430, 464), (1335, 440), (1312, 426)]
APART, KEEPS_OFF = 4.0, 9.0
ARMS, TO_THE_SIDE = (690, 1200), 5.5


def spaced(points, apart):
    points = np.vstack([points, points[:1]])
    along = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(points, axis=0).T))])
    at = np.linspace(0, along[-1], round(along[-1] / apart), endpoint=False)
    return np.stack([np.interp(at, along, points[:, k]) for k in (0, 1)], 1)


def settled(corners, shore, turns):
    east, south = np.gradient(shore, axis=1), np.gradient(shore, axis=0)
    lane = spaced(np.array(corners, float), APART)
    for _ in range(turns):
        x, z = np.clip(np.round(lane).astype(int), 0, np.array(shore.shape[::-1]) - 1).T
        push = np.clip(KEEPS_OFF - shore[z, x], 0, 4)[:, None] * np.stack([east[z, x], south[z, x]], 1)
        smooth = (np.roll(lane, 1, 0) + np.roll(lane, -1, 0)) / 2 - lane
        lane = spaced(lane + 0.35 * push + 0.45 * smooth, APART)
    x, z = np.round(lane).astype(int).T
    print(len(lane), "places,", round(len(lane) * APART), "m round; nearest the bank comes", round(float(shore[z, x].min()), 1), "m")
    return [[round(float(v), 1) for v in p] for p in lane]


def there_and_back(way):
    """up one side of the middle and down the other"""
    forth = np.gradient(way, axis=0)
    aside = np.stack([-forth[:, 1], forth[:, 0]], 1) / np.hypot(*forth.T)[:, None] * TO_THE_SIDE
    return [[round(float(v), 1) for v in p] for p in spaced(np.vstack([way + aside, (way - aside)[::-1]]), APART)]


if __name__ == "__main__":
    here, out = Path(sys.argv[1]), Path(sys.argv[2])
    shore = np.load(here / "land.npz")["shore"][::-1]
    low = settled(ROUND_THE_ISLAND, shore, 400)
    arms = [p for p in low if ARMS[0] < p[0] < ARMS[1]]
    turns = next(k for k in range(1, len(arms)) if arms[k][0] < arms[k - 1][0])
    north, south = np.array(arms[:turns]), np.array(arms[turns:])
    out.write_text(json.dumps({"low": low, "tall": [settled(THE_REACH, shore, 30), there_and_back(north), there_and_back(south)]}, separators=(",", ":")))
