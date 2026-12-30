import * as THREE from 'three'
import { LINES } from './steamboat/lines.js'

export { LINES }
const { clamp } = THREE.MathUtils
export const STERN = LINES.stern, STEM = STERN + LINES.length, MAIN_DECK = 1.0, BOILER_DECK = 4.45, ROOF = 7.45, PILOT_FLOOR = 10.0
export const AXLE = { x: -22.2, y: 2.45 }, WHEEL = { radius: 3.1, half: 3.7, crank: 0.92, pitman: 7.6, buckets: 14, rods: 4.33 }
export const STACKS = { x: 8.7, foot: ROOF, aside: 2.35, top: 17.2 }, SCAPES = [-2.35, 2.35].map(z => new THREE.Vector3(-12.6, 11.7, z)), WHISTLE = new THREE.Vector3(-0.35, 11.9, -0.95), CALLIOPE = { x: -6.6, y: 11.5, wide: 1.15 }
export const HELM = { x: 3.35, y: PILOT_FLOOR + 0.42, z: 0 }
export const PILOTHOUSE = { low: [0.96, PILOT_FLOOR, -1.84], high: [4.64, 12.28, 1.84] }
const HOUSES = [[-18.1, -7, 4.9, 4.3], [-7, 2.2, 1.9, 4.3], [2.6, 10.1, 2.25, 2.6]], CELL = 0.4

export function breadth(x, y) {
  const { stern, length, bottom, top, columns, rows, half } = LINES, u = (x - stern) / length * (columns - 1), v = clamp((y - bottom) / (top - bottom), 0, 1) * (rows - 1)
  if (u < 0 || u > columns - 1) return 0
  const i = Math.min(Math.floor(u), columns - 2), j = Math.min(Math.floor(v), rows - 2), f = u - i, g = v - j, at = (r, c) => half[r * columns + c]
  return (at(j, i) * (1 - f) + at(j, i + 1) * f) * (1 - g) + (at(j + 1, i) * (1 - f) + at(j + 1, i + 1) * f) * g
}

const topAt = (x, z) => HOUSES.find(([aft, fore, half]) => x > aft && x < fore && Math.abs(z) < half)?.[3] ?? MAIN_DECK

export function deckHeights() {
  const columns = Math.ceil(LINES.length / CELL) + 3, rows = 33, start = -CELL, inside = [], top = []
  for (let r = 0; r < rows; r++) for (let c = 0; c < columns; c++) {
    const x = start + c * CELL + STERN, z = (r - (rows - 1) / 2) * CELL, aboard = Math.abs(z) < breadth(x, MAIN_DECK) - 0.05
    inside.push(aboard ? 1 : 0)
    top.push(1000 * (aboard ? topAt(x, z) : -4))
  }
  return { cell: CELL, start, columns, rows, inside, hooded: Array(columns * rows).fill(0), top, below: top, cockpit: false, undecked: true, heaves: false, freeing: 0, soundings: 28, amidships: [14, 20, 27], overwhelmed: [2.4, 3.4], fastest: 6 }
}
