"""Where each view of an aircraft lies in its painted skin. Sheets are (first axis range, second axis range) in metres; x runs forward, y up, z outboard."""

CRAFT = {
    "hornet": {"size": 4096, "sheets": {"side": ((-9.4, 9.4), (0.0, 5.3)), "top": ((-9.4, 9.4), (0.0, 6.7)), "bottom": ((-9.4, 9.4), (0.0, 6.7))}},
    "hawkeye": {"size": 3072, "sheets": {"side": ((-9.3, 9.0), (0.0, 6.1)), "top": ((-9.3, 9.0), (0.0, 4.6)), "bottom": ((-9.3, 9.0), (0.0, 4.6)), "front": ((0.0, 4.6), (0.0, 6.1)), "dome": ((-4.0, 4.0), (0.0, 4.0))}},
    "seahawk": {"size": 3072, "sheets": {"side": ((-10.6, 5.4), (0.0, 5.2)), "top": ((-10.6, 5.4), (0.0, 2.4)), "bottom": ((-10.6, 5.4), (0.0, 2.4)), "front": ((0.0, 2.4), (0.0, 5.2))}},
    "phalanx": {"size": 2048, "sheets": {"side": ((-1.9, 2.9), (0.0, 4.9)), "top": ((-1.9, 2.9), (0.0, 1.5)), "bottom": ((-1.9, 2.9), (0.0, 1.5)), "front": ((0.0, 1.5), (0.0, 4.9))}},
    "cart": {"size": 1024, "sheets": {"side": ((-1.5, 1.5), (0.0, 0.8)), "top": ((-1.5, 1.5), (0.0, 0.8)), "bottom": ((-1.5, 1.5), (0.0, 0.8))}},
    "crane": {"size": 2048, "sheets": {"side": ((-4.3, 8.6), (0.0, 5.7)), "top": ((-4.3, 8.6), (0.0, 1.7)), "bottom": ((-4.3, 8.6), (0.0, 1.7)), "front": ((0.0, 1.7), (0.0, 5.7))}},
    "covers": {"size": 2048, "sheets": {"side": ((-0.6, 0.6), (0.0, 2.6)), "top": ((-0.6, 0.6), (0.0, 1.7)), "bottom": ((-0.6, 0.6), (0.0, 1.7)), "front": ((0.0, 1.7), (0.0, 2.6))}},
    "tractor": {"size": 2048, "sheets": {"side": ((-2.4, 2.4), (0.0, 1.6)), "top": ((-2.4, 2.4), (0.0, 1.1)), "bottom": ((-2.4, 2.4), (0.0, 1.1)), "front": ((0.0, 1.1), (0.0, 1.6))}},
}
SWATCH, GAP = 64, 6

SWATCHES = {
    "tyre": ((0.030, 0.030, 0.031), 0.85, 0), "hub": ((0.47, 0.47, 0.45), 0.45, 0), "strut": ((0.66, 0.66, 0.63), 0.38, 0), "chrome": ((0.60, 0.60, 0.60), 0.14, 1), "steel": ((0.36, 0.36, 0.35), 0.38, 1),
    "black": ((0.018, 0.018, 0.019), 0.6, 0), "dark": ((0.055, 0.058, 0.062), 0.55, 0), "hole": ((0.006, 0.006, 0.006), 0.9, 0), "petal": ((0.115, 0.108, 0.104), 0.42, 0.85), "petal2": ((0.080, 0.077, 0.080), 0.46, 0.85), "ceramic": ((0.33, 0.31, 0.27), 0.8, 0),
    "cover": ((0.44, 0.035, 0.022), 0.8, 0), "olive": ((0.090, 0.095, 0.055), 0.85, 0), "strap": ((0.24, 0.23, 0.17), 0.9, 0), "yellow": ((0.62, 0.40, 0.03), 0.5, 0), "frame": ((0.300, 0.325, 0.340), 0.5, 0), "missile": ((0.46, 0.475, 0.475), 0.45, 0), "band": ((0.38, 0.27, 0.06), 0.5, 0),
    "glass": ((0.012, 0.015, 0.016), 0.06, 0), "lens": ((0.32, 0.36, 0.38), 0.12, 0.6), "rubber": ((0.024, 0.024, 0.025), 0.75, 0), "blade": ((0.045, 0.047, 0.050), 0.55, 0), "tip": ((0.58, 0.57, 0.52), 0.5, 0), "hydraulic": ((0.20, 0.13, 0.05), 0.35, 1),
    "greenstrip": ((0.36, 0.42, 0.20), 0.5, 0), "lampred": ((0.40, 0.02, 0.01), 0.2, 0), "lampgreen": ((0.02, 0.24, 0.08), 0.2, 0), "light": ((0.30, 0.325, 0.34), 0.5, 0), "chain": ((0.17, 0.155, 0.14), 0.5, 1), "orange": ((0.55, 0.16, 0.02), 0.6, 0), "white": ((0.68, 0.68, 0.65), 0.45, 0), "deckblack": ((0.050, 0.050, 0.050), 0.92, 0), "brass": ((0.45, 0.31, 0.12), 0.35, 1),
}


def layout(kind):
    size, sheets = CRAFT[kind]["size"], CRAFT[kind]["sheets"]
    order = list(sheets)
    rows = [[n] for n in order if n not in ("front", "dome")] + ([[n for n in order if n in ("front", "dome")]] if "front" in sheets else [])
    spans = {n: (b[0][1] - b[0][0], b[1][1] - b[1][0]) for n, b in sheets.items()}
    tall, wide = sum(max(spans[n][1] for n in row) for row in rows), max(sum(spans[n][0] for n in row) for row in rows)
    scale = min((size - SWATCH - GAP * (len(rows) + 2)) / tall, (size - GAP * 3) / wide)
    placed, y = {}, SWATCH + GAP
    for row in rows:
        x = GAP
        for n in row:
            placed[n] = (x, y)
            x += int(spans[n][0] * scale) + GAP
        y += int(max(spans[n][1] for n in row) * scale) + GAP
    return size, scale, placed, sheets


def swatch_at(name, size):
    return (list(SWATCHES).index(name) + 0.5) * SWATCH * min(1, size / (SWATCH * len(SWATCHES)))
