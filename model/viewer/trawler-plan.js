import * as THREE from 'three'
import { LINES } from './trawler/lines.js'

export { LINES }
const { clamp } = THREE.MathUtils
export const STERN = LINES.stern, STEM = STERN + LINES.length, MAIN_DECK = 1.05, SHELTER_DECK = 3.30, CASING_TOP = 4.70, ROOF = 6.95, BREAK = -1.4
export const BAG = new THREE.Vector3(-9.0, 6.55, 0), HUB = new THREE.Vector3(-9.98, -1.95, 0), STOCK = new THREE.Vector3(-10.85, 0, 0)
export const SCANNERS = [new THREE.Vector3(3.65, 8.93, 0), new THREE.Vector3(3.35, 10.06, 0)], EXHAUST = new THREE.Vector3(-0.07, 7.3, 1.55)
export const HELM = { at: new THREE.Vector3(4.92, CASING_TOP + 1.05, 0), axis: new THREE.Vector3(-0.94, 0.34, 0).normalize() }
export const WHEELHOUSE = { low: [1.47, CASING_TOP, -2.38], high: [5.95, 6.55, 2.38] }
export const WIPERS = { panes: 3, pitch: 1.0, first: -1.5, pivot: 1.00, long: 0.86, blade: 0.66, swing: 0.52, screen: { foot: [6.03, 5.65, 0], rake: -Math.atan2(0.35, 0.95) } }
export const BOX = { pitch: 0.265, floor: MAIN_DECK + 0.012 }
export const STACKS = [[-4.35, -3.05, 4], [-5.2, -3.08, 3], [-6.05, -3.08, 4], [-6.9, -3.06, 2], [-7.25, 3.06, 3], [-8.1, 3.02, 4]].map(([x, z, high]) => ({ x, z, high }))
export const PERCHES = [[-10.84, 8.03, -2.2], [-10.84, 8.03, 0.9], [-10.84, 8.03, 1.7], [2.62, 11.0, 1.05], [5.2, 7.69, -2.35], [8.8, 4.62, 3.05]].map(at => new THREE.Vector3(...at))
const CELL = 0.3, HOUSES = [[1.4, 6.1, 2.45, ROOF], [-0.6, 6.25, 2.75, CASING_TOP], [-3.6, -2.6, 1.9, 1.95]]

export function breadth(x, y) {
  const { stern, length, bottom, top, columns, rows, half } = LINES, u = (x - stern) / length * (columns - 1), v = clamp((y - bottom) / (top - bottom), 0, 1) * (rows - 1)
  if (u < 0 || u > columns - 1) return 0
  const i = Math.min(Math.floor(u), columns - 2), j = Math.min(Math.floor(v), rows - 2), f = u - i, g = v - j, at = (r, c) => half[r * columns + c]
  return (at(j, i) * (1 - f) + at(j, i + 1) * f) * (1 - g) + (at(j + 1, i) * (1 - f) + at(j + 1, i + 1) * f) * g
}

const topAt = (x, z) => HOUSES.find(([aft, fore, half]) => x > aft && x < fore && Math.abs(z) < half)?.[3] ?? (x < BREAK ? MAIN_DECK : SHELTER_DECK)

export function deckHeights() {
  const columns = Math.ceil(LINES.length / CELL) + 3, rows = 31, start = -CELL, inside = [], top = []
  for (let r = 0; r < rows; r++) for (let c = 0; c < columns; c++) {
    const x = start + c * CELL + STERN, z = (r - (rows - 1) / 2) * CELL, aboard = Math.abs(z) < breadth(x, x < BREAK ? MAIN_DECK : SHELTER_DECK) - 0.12
    inside.push(aboard ? 1 : 0)
    top.push(1000 * (aboard ? topAt(x, z) : -4))
  }
  return { cell: CELL, start, columns, rows, inside, hooded: Array(columns * rows).fill(0), top, below: top, cockpit: false, undecked: true, heaves: false, freeing: 0.35, soundings: 26, amidships: [8, 13, 18], overwhelmed: [3.4, 4.6], fastest: 6 }
}
