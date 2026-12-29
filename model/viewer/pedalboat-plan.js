import * as THREE from 'three'
import { LINES } from './pedalboat/lines.js'

export { LINES }
export const STERN = LINES.stern, STEM = STERN + LINES.length, TAIL = LINES.tail, SLOT = LINES.slot
export const AXLE = new THREE.Vector3(LINES.axle[0], LINES.axle[1], 0), REACH = LINES.reach
export const CRANK = new THREE.Vector3(LINES.crank[0], LINES.crank[1], 0), THROW = LINES.throw
export const STICK = new THREE.Vector3(0, 0.38, 0)
export const STOCKS = { port: new THREE.Vector3(TAIL - 0.045, 0, -0.59), starboard: new THREE.Vector3(TAIL - 0.045, 0, 0.59) }, TILLER = 0.11

const read = (values, x) => {
  const at = Math.min(Math.max((x - STERN) / LINES.length, 0), 0.9999) * (LINES.columns - 1), i = Math.floor(at)
  return values[i] + (values[i + 1] - values[i]) * (at - i)
}
export const sheerAt = x => read(LINES.sheer, x)

export function breadth(x, y) {
  if (x < TAIL || x > STEM) return 0
  const { bottom, top, columns, rows, half } = LINES, v = Math.min(Math.max((y - bottom) / (top - bottom), 0), 1) * (rows - 1), j = Math.min(Math.floor(v), rows - 2), row = r => read(half.slice(r * columns, (r + 1) * columns), x)
  return row(j) + (row(j + 1) - row(j)) * (v - j)
}

export const BULWARKS = [
  { low: [STERN + 0.03, 0.02, -0.70], high: [0.6, sheerAt(0) - 0.02, 0.70] },
  { low: [0.6, 0.12, -0.44], high: [STEM - 0.28, sheerAt(1) - 0.02, 0.44] },
]

export function deckHeights() {
  const { deck } = LINES
  return { ...deck, hooded: Array(deck.inside.length).fill(0), below: deck.top, cockpit: false, undecked: true, heaves: false, freeing: 0, soundings: 14, amidships: [0.7, 1.4, 2.1], overwhelmed: [0.45, 0.75], fastest: 3 }
}
