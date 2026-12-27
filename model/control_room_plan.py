"""Where the lamps sit on the rig's wall panels, as shares of each panel, for both its drawing and its model."""
TANKS = [(0.16 + 0.136 * k, v) for v in (0.24, 0.76) for k in range(6)]
GAS = {"x": [0.42, 0.55, 0.68, 0.81, 0.93], "y": [0.845 - 0.071 * r for r in range(12)]}
