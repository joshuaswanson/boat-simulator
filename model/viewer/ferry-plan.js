import * as THREE from 'three'
import { LANES, LINES } from './ferry/lines.js'

export { LANES, LINES }
const { clamp, lerp } = THREE.MathUtils
export const STERN = LINES.stern, STEM = STERN + LINES.length, CAR_DECK = 2.30, UPPER_DECK = 5.30, CABIN_DECK = 8.5, SUN_DECK = 11.9, FUNNEL_TOP = 23.2
export const BRIDGE_FLOOR = 14.9, STEERING = { x: 48.36, y: BRIDGE_FLOOR + 1.06, z: 0 }
export const WHEELHOUSE = { low: [44.26, BRIDGE_FLOOR, -4.8], high: [51.0, BRIDGE_FLOOR + 2.62, 4.8] }
export const CASING = { inner: 5.99, outer: 7.91, end: 46 }, WING_END = 43, SKIN = 0.16
export const RAMP = { foot: 30, head: 6, inner: 7.85, outer: 10.65 }
export const BOAT_BERTH = { from: 39.5, to: 45.7, deep: 2.68 }
export const PORTS = { sill: 3.02, from: -37, to: 37, open: 0.55 }
const CELL = 1

export function breadth(x, y) {
  const { stern, length, bottom, top, columns, rows, half } = LINES, u = (x - stern) / length * (columns - 1), v = clamp((y - bottom) / (top - bottom), 0, 1) * (rows - 1)
  if (u < 0 || u > columns - 1) return 0
  const i = Math.min(Math.floor(u), columns - 2), j = Math.min(Math.floor(v), rows - 2), f = u - i, g = v - j, at = (r, c) => half[r * columns + c]
  return (at(j, i) * (1 - f) + at(j, i + 1) * f) * (1 - g) + (at(j + 1, i) * (1 - f) + at(j + 1, i + 1) * f) * g
}

export function sheerAt(x) {
  const at = clamp((x - STERN) / LINES.length, 0, 0.9999) * (LINES.columns - 1), i = Math.floor(at)
  return lerp(LINES.sheer[i], LINES.sheer[i + 1], at - i)
}

function deckAt(x, z) {
  const across = Math.abs(z)
  if (Math.abs(x) < CASING.end && across > CASING.inner && across < CASING.outer) return CABIN_DECK
  return across > breadth(x, CAR_DECK) - 0.8 ? Math.max(sheerAt(x), CAR_DECK) : CAR_DECK
}

export function deckHeights() {
  const columns = Math.ceil(LINES.length / CELL) + 3, rows = 31, start = -CELL, inside = [], top = []
  for (let r = 0; r < rows; r++) for (let c = 0; c < columns; c++) {
    const x = start + c * CELL + STERN, z = (r - (rows - 1) / 2) * CELL, aboard = Math.abs(z) < breadth(x, CAR_DECK)
    inside.push(aboard ? 1 : 0)
    top.push(1000 * (aboard ? deckAt(x, z) : -5))
  }
  return { cell: CELL, start, columns, rows, inside, hooded: Array(columns * rows).fill(0), top, below: top, cockpit: false, undecked: true, heaves: false, freeing: 0, soundings: 40, amidships: [50, 70, 90], overwhelmed: [13.2, 14.4], fastest: 9 }
}
