import * as THREE from 'three'
import { LINES } from './airboat/lines.js'

export { LINES }
export const STERN = LINES.stern, STEM = STERN + LINES.length, FLOOR = 0.03, FOREDECK = 0.47
export const HUB = { x: -2.02, y: 1.56, z: 0 }, PROP_REACH = 0.97
export const RUDDERS = { rudderport: { x: -2.44, y: 1.5, z: -0.45 }, rudderstar: { x: -2.44, y: 1.5, z: 0.45 } }, HORN = 0.17, STICK = { x: 0.02, y: 1.05, z: -0.50 }
const DIALS = { centre: new THREE.Vector3(0.30, 1.34, 0.50), facing: new THREE.Vector3(-0.90, 0.40, -0.34).normalize() }
export const needleAt = k => {
  const across = new THREE.Vector3(0, 1, 0).cross(DIALS.facing).normalize(), up = DIALS.facing.clone().cross(across)
  return DIALS.centre.clone().addScaledVector(across, [-0.145, 0, 0.125][k]).addScaledVector(up, 0.008).addScaledVector(DIALS.facing, 0.013)
}
export const DIALS_FACE = DIALS.facing
export const BULKHEAD = 1.62
const CELL = 0.2, GUNWALE = 0.12

const along = x => Math.min(Math.max((x - STERN) / LINES.length, 0), 0.9999) * (LINES.columns - 1)

export function sheerAt(x) {
  const at = along(x), i = Math.floor(at)
  return LINES.sheer[i] + (LINES.sheer[i + 1] - LINES.sheer[i]) * (at - i)
}

export function keelAt(x) {
  return LINES.bottom + 0.60 * Math.min(Math.max((x - 0.95) / (STEM - 0.95), 0), 1) ** 1.85
}

export function breadth(x, y) {
  const { bottom, top, columns, rows, half } = LINES, u = along(x), v = Math.min(Math.max((y - bottom) / (top - bottom), 0), 0.9999) * (rows - 1)
  if (x < STERN || x > STEM) return 0
  const i = Math.floor(u), j = Math.floor(v), f = u - i, g = v - j, at = (r, c) => half[r * columns + c]
  return (at(j, i) * (1 - f) + at(j, i + 1) * f) * (1 - g) + (at(j + 1, i) * (1 - f) + at(j + 1, i + 1) * f) * g
}

export const BULWARKS = [
  { low: [STERN + 0.04, 0, -1.04], high: [1.9, sheerAt(0) - 0.02, 1.04] },
  { low: [1.9, 0.28, -1.0], high: [STEM - 0.12, sheerAt(2.2) - 0.02, 1.0] },
]

export function deckHeights() {
  const columns = Math.ceil(LINES.length / CELL) + 3, rows = 15, start = -CELL, inside = [], top = []
  for (let r = 0; r < rows; r++) for (let c = 0; c < columns; c++) {
    const x = start + c * CELL + STERN, z = (r - (rows - 1) / 2) * CELL, sheer = sheerAt(x), wide = breadth(x, sheer), aboard = Math.abs(z) < wide && x > STERN && x < STEM
    inside.push(aboard ? 1 : 0)
    top.push(1000 * (!aboard ? -0.3 : Math.abs(z) > wide - GUNWALE || x < STERN + GUNWALE || x > STEM - GUNWALE ? sheer : x > BULKHEAD ? FOREDECK : FLOOR))
  }
  return { cell: CELL, start, columns, rows, inside, hooded: Array(columns * rows).fill(0), top, below: top, cockpit: false, undecked: true, heaves: false, freeing: 0, soundings: 20, amidships: [1.2, 2.6, 4], overwhelmed: [0.75, 1.15], fastest: 4 }
}
