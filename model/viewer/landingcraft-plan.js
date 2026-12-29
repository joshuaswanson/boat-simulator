import * as THREE from 'three'
import { LINES } from './landingcraft/lines.js'

export { LINES }
export const STERN = LINES.stern, STEM = STERN + LINES.length
export const WHEEL = new THREE.Vector3(-2.64, 1.36, -0.82), LEVER = new THREE.Vector3(-2.60, 0.47, -0.44), RUDDER = new THREE.Vector3(-5.20, 0, 0), SCREW = new THREE.Vector3(-4.80, -0.66, 0)
export const EXHAUSTS = { x: -5.60, y: 0.24, z: 0.95 }
export const DIALS_FACE = new THREE.Vector3(-0.9, 0.42, 0).normalize()
export const needleAt = k => new THREE.Vector3(-2.45, 1.26, -0.78 + 0.145 * (k - 1)).addScaledVector(DIALS_FACE, 0.0225)
export const WELL = { from: -0.45, to: 4.75, wide: 1.1 }
const CELL = 0.2, COAMING = 0.24, COAMED_FROM = -3.55
const RAMP = { from: 4.76, top: 2.0 }, AFTERDECK = 1.12, ENGINE_BOX = { from: -2.35, to: -0.38, wide: 0.72, top: 1.14 }, SOLE = 0.30, STAND = 0.42, TUB = { x: -4.32, z: 0.70, inner: 0.40, outer: 0.52, rim: 1.34 }

const inwale = x => 1.195 - 0.05 * THREE.MathUtils.smoothstep(x, 3.6, 4.86)
const wellFloor = x => -0.10 + 0.27 * THREE.MathUtils.smoothstep(x, 2.0, 4.9)

export function sheerAt(x) {
  const at = Math.min(Math.max((x - STERN) / LINES.length, 0), 0.9999) * (LINES.columns - 1), i = Math.floor(at)
  return LINES.sheer[i] + (LINES.sheer[i + 1] - LINES.sheer[i]) * (at - i)
}

export const brimAt = x => sheerAt(x) + (x > COAMED_FROM ? COAMING : 0.02)

export function breadth(x, y) {
  const { stern, length, bottom, top, columns, rows, half } = LINES, u = (x - stern) / length * (columns - 1), v = Math.min(Math.max((y - bottom) / (top - bottom), 0), 1) * (rows - 1)
  if (u < 0 || u > columns - 1) return 0
  const i = Math.min(Math.floor(u), columns - 2), j = Math.min(Math.floor(v), rows - 2), f = u - i, g = v - j, at = (r, c) => half[r * columns + c]
  return (at(j, i) * (1 - f) + at(j, i + 1) * f) * (1 - g) + (at(j + 1, i) * (1 - f) + at(j + 1, i + 1) * f) * g
}

function deckAt(x, z) {
  const wide = inwale(x), across = Math.abs(z)
  if (x < COAMED_FROM) {
    const off = Math.hypot(x - TUB.x, across - TUB.z)
    return off < TUB.inner ? STAND : off < TUB.outer ? TUB.rim : AFTERDECK
  }
  if (across > wide + CELL / 2) return sheerAt(x)
  if (across > wide - CELL / 2) return brimAt(x)
  if (x > RAMP.from) return RAMP.top
  if (x > ENGINE_BOX.to) return wellFloor(x)
  if (x > ENGINE_BOX.to - CELL || x > ENGINE_BOX.from && across < ENGINE_BOX.wide) return ENGINE_BOX.top
  return x > ENGINE_BOX.from ? SOLE : STAND
}

export function deckHeights() {
  const columns = Math.ceil(LINES.length / CELL) + 3, rows = 21, start = -CELL, inside = [], top = []
  for (let r = 0; r < rows; r++) for (let c = 0; c < columns; c++) {
    const x = start + c * CELL + STERN, z = (r - (rows - 1) / 2) * CELL, aboard = Math.abs(z) < breadth(x, sheerAt(x))
    inside.push(aboard ? 1 : 0)
    top.push(1000 * (aboard ? deckAt(x, z) : -0.9))
  }
  return { cell: CELL, start, columns, rows, inside, hooded: Array(columns * rows).fill(0), top, below: top, cockpit: false, undecked: true, heaves: false, freeing: 0, soundings: 22, amidships: [3.5, 5.5, 7.5], overwhelmed: [1.75, 2.3], fastest: 5 }
}
