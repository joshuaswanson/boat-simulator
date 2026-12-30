import * as THREE from 'three'
import { LINES } from './vaka/lines.js'

export { LINES }
export const STERN = LINES.stern, STEM = STERN + LINES.length, APART = 2.35, DECK = 1.40, KEEL = LINES.bottom
export const MASTS = [{ name: 'fore', x: 3.35, top: 10.7, size: 1 }, { name: 'aft', x: -3.95, top: 9.3, size: 0.86 }]
export const STEER = new THREE.Vector3(-7.42, 1.66, 0), COCK = new THREE.Vector3(2.55, DECK, -0.35), HUT = { x: -1.4, half: 1.2, fore: 0.35 }
const FLAT = [-300, -300, -300, -300]
export const deck = { undecked: true, cell: 1, start: 0, columns: 2, rows: 2, top: FLAT, below: FLAT, hooded: [0, 0, 0, 0] }

export function sheerAt(x) {
  const at = THREE.MathUtils.clamp((x - STERN) / LINES.length, 0, 0.9999) * (LINES.columns - 1), i = Math.floor(at)
  return LINES.sheer[i] + (LINES.sheer[i + 1] - LINES.sheer[i]) * (at - i)
}

export function hullBreadth(x, y) {
  const { stern, length, bottom, top, columns, rows, half } = LINES, u = (x - stern) / length * (columns - 1), v = THREE.MathUtils.clamp((y - bottom) / (top - bottom), 0, 1) * (rows - 1)
  if (u < 0 || u > columns - 1) return 0
  const i = Math.min(Math.floor(u), columns - 2), j = Math.min(Math.floor(v), rows - 2), f = u - i, g = v - j, at = (r, c) => half[r * columns + c]
  return (at(j, i) * (1 - f) + at(j, i + 1) * f) * (1 - g) + (at(j + 1, i) * (1 - f) + at(j + 1, i + 1) * f) * g
}

/** how far the outer face of either hull stands from the middle of the canoe */
export function breadth(x, y) {
  const half = hullBreadth(x, y)
  return half > 0.02 ? APART + half : 0
}
