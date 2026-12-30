import * as THREE from 'three'
import { LINES } from './jetski/lines.js'

export { LINES }
export const STERN = LINES.stern, STEM = STERN + LINES.length
export const NOZZLE = { x: STERN - 0.067, y: -0.105, z: 0 }, INTAKE = { x: -0.72, y: -0.25, z: 0 }
export const SPOUT = { x: STERN - 0.052, y: 0.312, z: -0.165 }
export const STEERING = { at: { x: 0.42, y: 0.90, z: 0 }, axis: new THREE.Vector3(-0.36, 0.93, 0).normalize() }
export const DASH = { at: new THREE.Vector3(0.560, 1.0, 0), facing: new THREE.Vector3(-0.72, 0.69, 0).normalize(), wide: 0.222, high: 0.112 }

const { deck } = LINES
const along = x => Math.min(Math.max((x - STERN) / LINES.length, 0), 0.9999) * (LINES.columns - 1)
const read = (values, x) => {
  const at = along(x), i = Math.floor(at)
  return values[i] + (values[i + 1] - values[i]) * (at - i)
}
const [chineWide, chineHigh] = [0, 1].map(k => LINES.chine.map(c => c[k]))
export const sheerAt = x => read(LINES.sheer, x), keelAt = x => read(LINES.keel, x), chineAt = x => ({ wide: read(chineWide, x), high: read(chineHigh, x) })

export function topAt(x, z) {
  const c = Math.min(Math.max(Math.round((x - STERN - deck.start) / deck.cell), 0), deck.columns - 1), r = Math.min(Math.max(Math.round(z / deck.cell + (deck.rows - 1) / 2), 0), deck.rows - 1), i = r * deck.columns + c
  return deck.inside[i] ? deck.top[i] / 1000 : sheerAt(x)
}

export const BULWARKS = [
  { low: [STERN + 0.04, 0.02, -0.52], high: [0.6, sheerAt(0) - 0.02, 0.52] },
  { low: [0.6, 0.14, -0.34], high: [STEM - 0.35, sheerAt(1) - 0.02, 0.34] },
]

export function deckHeights() {
  return { ...deck, hooded: Array(deck.inside.length).fill(0), below: deck.top, cockpit: false, undecked: true, heaves: false, freeing: 0, soundings: 14, amidships: [0.8, 1.6, 2.4], overwhelmed: [0.45, 0.75], fastest: 3 }
}
