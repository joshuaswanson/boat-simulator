import * as THREE from 'three'
import { CHAMBERS, LINES } from './motorlifeboat/lines.js'

export { CHAMBERS, LINES }
export const STERN = LINES.stern, STEM = STERN + LINES.length, KEEL = -0.71
export const HUBS = { port: new THREE.Vector3(-6.02, -0.93, -0.80), star: new THREE.Vector3(-6.02, -0.93, 0.80) }, SHAFT = new THREE.Vector3(-3.60, -0.42, 0).sub(new THREE.Vector3(-6.02, -0.93, 0)).normalize()
export const RUDDERS = { port: new THREE.Vector3(-6.72, 0, -0.80), star: new THREE.Vector3(-6.72, 0, 0.80) }
export const SCANNER = new THREE.Vector3(-3.30, 5.295, 0.12), WHEEL = { at: new THREE.Vector3(-1.823, 3.7024, 0.69), axis: new THREE.Vector3(-0.7446, 0.6675, 0) }
export const THROTTLES = { port: new THREE.Vector3(-1.7829, 3.5524, 0.943), star: new THREE.Vector3(-1.7829, 3.5524, 1.047) }
export const EXHAUSTS = [-1, 1].map(side => new THREE.Vector3(-5.87, 0.40, side * 1.98))
const CELL = 0.25, WELL = { floor: 0.66, aft: [-2.85, -3.47], fore: [-1.29, -0.89], from: 1.42 }
const { clamp, lerp } = THREE.MathUtils

export const wellSpan = y => { const t = clamp((y - WELL.floor) / 0.68, 0, 1); return [lerp(...WELL.aft, t), lerp(...WELL.fore, t)] }

export function sheerAt(x) {
  const at = clamp((x - STERN) / LINES.length, 0, 0.9999) * (LINES.columns - 1), i = Math.floor(at)
  return lerp(LINES.sheer[i], LINES.sheer[i + 1], at - i)
}

export function breadth(x, y) {
  const { stern, length, bottom, top, columns, rows, half } = LINES, u = (x - stern) / length * (columns - 1), v = clamp((y - bottom) / (top - bottom), 0, 1) * (rows - 1)
  if (u < 0 || u > columns - 1) return 0
  const i = Math.min(Math.floor(u), columns - 2), j = Math.min(Math.floor(v), rows - 2), f = u - i, g = v - j, at = (r, c) => half[r * columns + c]
  return lerp(lerp(at(j, i), at(j, i + 1), f), lerp(at(j + 1, i), at(j + 1, i + 1), f), g)
}

export const keelAt = x => x <= 2.3 ? KEEL : x < 6.64 ? KEEL + 1.26 * ((x - 2.3) / 4.34) ** 4 : 0.55 + (x - 6.64) / 0.48
export const chineAt = x => -0.12 + 0.0865 * Math.max(x + 1.10, 0)
export const houseWide = x => x < -4.17 || x > 2.1 ? 0 : 1.38 - 0.60 * clamp((x - 1.6) / 0.75, 0, 1)
const inWell = x => x > WELL.aft[0] && x < WELL.fore[0]
const gunwale = x => inWell(x) ? breadth(x, WELL.floor - 0.06) : breadth(x, sheerAt(x) - 0.02)

function deckAt(x, across) {
  if (x < -6.10) return 2.10
  if (across < houseWide(x)) return x < -1.87 ? 2.66 : x < 1.4 ? 3.55 : 2.68
  return inWell(x) && across > WELL.from ? WELL.floor : sheerAt(x)
}

export function deckHeights() {
  const columns = Math.ceil(LINES.length / CELL) + 3, rows = 21, start = -CELL, inside = [], top = []
  for (let r = 0; r < rows; r++) for (let c = 0; c < columns; c++) {
    const x = start + c * CELL + STERN, across = Math.abs(r - (rows - 1) / 2) * CELL, aboard = across < gunwale(x)
    inside.push(aboard ? 1 : 0)
    top.push(1000 * (aboard ? deckAt(x, across) : -0.9))
  }
  return { cell: CELL, start, columns, rows, inside, hooded: Array(columns * rows).fill(0), top, below: top, cockpit: false, undecked: true, heaves: false, freeing: 0.5, soundings: 24, amidships: [4.5, 7.3, 10], overwhelmed: [3.2, 4.4], fastest: 7 }
}

export const BULWARKS = [{ low: [-7.0, -0.3, -1.4], high: [3.0, 1.28, 1.4] }, { low: [-4.1, 1.2, -1.25], high: [1.2, 3.2, 1.25] }]
