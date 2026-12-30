import * as THREE from 'three'
import { LINES } from './speedboat/lines.js'

export { LINES }
export const STERN = LINES.stern, STEM = STERN + LINES.length
export const DRIVE = new THREE.Vector3(-3.02, -0.22, 0), PROP = new THREE.Vector3(-3.36, -0.60, 0), EXHAUST = new THREE.Vector3(-3.54, -0.60, 0)
export const WHEEL = { at: new THREE.Vector3(0.075, 0.835, 0.56), axis: new THREE.Vector3(-0.86, 0.51, 0).normalize() }, LEVER = new THREE.Vector3(0.02, 0.735, 1.000)
export const FACING = new THREE.Vector3(-0.80, 0.60, 0).normalize(), GAUGES = new THREE.Vector3(0.352, 1.015, 0.56), SCREEN = { at: new THREE.Vector3(0.352, 1.005, 0.880), wide: 0.217, high: 0.142 }
export const DIALS = [
  { x: -0.103, y: 0.010, r: 0.057 }, { x: 0.103, y: 0.010, r: 0.057 }, { x: 0, y: 0.040, r: 0.029 }, { x: 0, y: -0.036, r: 0.029 }, { x: -0.176, y: -0.052, r: 0.017 }, { x: 0.176, y: -0.052, r: 0.017 },
]

const { deck } = LINES
const along = x => Math.min(Math.max((x - STERN) / LINES.length, 0), 0.9999) * (LINES.columns - 1)
const read = (values, x) => {
  const at = along(x), i = Math.floor(at)
  return values[i] + (values[i + 1] - values[i]) * (at - i)
}
const [chineWide, chineHigh] = [0, 1].map(k => LINES.chine.map(c => c[k]))
export const sheerAt = x => read(LINES.sheer, x), keelAt = x => read(LINES.keel, x), chineAt = x => ({ wide: read(chineWide, x), high: read(chineHigh, x) })

export const BULWARKS = [
  { low: [STERN + 0.05, 0.10, -1.0], high: [1.4, sheerAt(0) - 0.02, 1.0] },
  { low: [1.4, 0.25, -0.5], high: [STEM - 0.6, sheerAt(1.8) - 0.02, 0.5] },
]

export function deckHeights() {
  return { ...deck, hooded: Array(deck.inside.length).fill(0), below: deck.top, cockpit: false, undecked: true, holds: true, heaves: false, freeing: 0, soundings: 22, amidships: [1.4, 2.9, 4.4], overwhelmed: [0.95, 1.30], fastest: 4 }
}
