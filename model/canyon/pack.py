"""Packs the simulated rivers, calmest first, into viewer/canyon/river.bin.gz: a strip of 0.5 m cells that follows the channel.

The last argument is the list of rocks that river.c prints. It is run as `river FLOW SECONDS OUT ROUGHNESS`, with 16 240 .02, 30 240 .006, 60 240 .0011, 190 200 .0009 and 330 200 .0006."""
import gzip, pathlib, sys
import numpy as np

ACROSS, ALONG, DEEP = 1536, 384, 128
runs = [np.fromfile(path, np.float32).reshape(4, ALONG, ACROSS) for path in sys.argv[1:-1]]
x = (np.arange(ACROSS) + 0.5) * 0.5
t = 2 * np.pi * x / 768
first = np.round((96 + 30 * np.sin(t) + 11 * np.sin(2 * t + 1.1) + 5 * np.sin(5 * t + 0.4)) * 2).astype(int) - DEEP // 2
rows = first[None, :] + np.arange(DEEP)[:, None]
strip = lambda field: np.take_along_axis(field, rows, axis=0)

def spread(values, known):
    """carries what is known outwards over the dry cells beside it"""
    values, known = np.where(known, values, 0.0), known.copy()
    for _ in range(DEEP):
        if known.all(): break
        total, count = np.zeros_like(values), np.zeros_like(values)
        for shift, axis in ((1, 0), (-1, 0), (1, 1), (-1, 1)):
            near = np.roll(known, shift, axis)
            if axis == 0: near[0 if shift == 1 else -1] = False
            else: near[:, 0 if shift == 1 else -1] = False
            total += np.where(near, np.roll(values, shift, axis), 0); count += near
        grown = ~known & (count > 0)
        values[grown] = total[grown] / count[grown]; known |= grown
    return values

bed = strip(runs[0][0])
layers = [np.round(np.clip(bed, -25, 40) * 800).astype('<i2')]
G = 9.81

def smoothed(values, metres):
    reach = int(metres * 6); along = np.arange(-reach, reach + 1) * 0.5
    weight = np.exp(-(along / metres) ** 2); weight /= weight.sum()
    return sum(w * np.roll(values, k - reach, 1) for k, w in enumerate(weight))

def standing(deep, east, south, wet):
    """the train of standing waves below each place where the water shoots, which depth-averaged flow leaves out"""
    speed = np.where(wet, np.hypot(east, south) / np.maximum(deep, 0.06), 0)
    stirred = np.where(wet & (speed > 0.95 * np.sqrt(G * np.maximum(deep, 0.06))), 1.0, 0.0)
    energy = np.zeros_like(speed); carried = np.zeros(DEEP)
    for lap in range(2):
        for i in range(ACROSS):
            carried = np.maximum(carried * np.exp(-0.5 / 13), stirred[:, i]); energy[:, i] = carried
    jet = smoothed((speed * speed).sum(0, keepdims=True) / np.maximum(speed.sum(0, keepdims=True), 1e-3), 5)
    number = G / np.clip(jet, 1.9, 8) ** 2
    turns = np.round(number.sum() * 0.5 / (2 * np.pi)); number *= turns * 2 * np.pi / (number.sum() * 0.5)
    bent = 0.10 * (np.arange(DEEP) - DEEP / 2)[:, None] * 0.5
    phase = np.cumsum(number, 1) * 0.5 + 0.9 * np.abs(bent)
    high = np.minimum(0.55 * speed ** 2 / (2 * G), 0.42 / number) * smoothed(energy, 2) * np.clip(deep / 0.8, 0, 1)
    return high * (np.cos(phase) + 0.22 * np.cos(2 * phase))

for ground, deep, east, south in runs:
    deep, east, south = strip(deep), strip(east), strip(south)
    wet = deep > 0.06
    top = spread(bed + deep + standing(deep, east, south, wet), wet)
    pace = lambda q: np.round(np.clip(np.where(wet, q / np.maximum(deep, 0.06), 0), -15, 15) * 2000).astype('<i2')
    layers += [np.round(top * 1000).astype('<i2'), pace(east), pace(south)]
    print(f'top {top.max():.2f} to {top.min():.2f}, wet {wet.mean():.2f}, deepest {deep.max():.1f}')
packed = b''.join([first.astype('<i2').tobytes()] + [np.diff(layer, axis=1, prepend=np.int16(0)).astype('<i2').tobytes() for layer in layers])
out = pathlib.Path(__file__).parent.parent / 'viewer/canyon/river.bin.gz'
rocks = np.loadtxt(sys.argv[-1])
(out.parent / 'rocks.json').write_text('[' + ','.join('[' + ','.join(f'{v:g}' for v in rock) + ']' for rock in rocks) + ']')
out.write_bytes(gzip.compress(packed, 9, mtime=0))
print(len(packed), out.stat().st_size)
