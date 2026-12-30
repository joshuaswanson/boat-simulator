import * as THREE from 'three'
import { LINES } from './icebreaker/lines.js'

export { LINES }
const { clamp } = THREE.MathUtils
export const STERN = LINES.stern, STEM = STERN + LINES.length, HOUSE_DECK = 10.9, BRIDGE_FLOOR = 17.9, CEILING = BRIDGE_FLOOR + 2.66, MAST_TOP = 42
export const STEERING = { x: 19.96, y: BRIDGE_FLOOR + 1.06, z: 0 }
export const WHEELHOUSE = { low: [14.3, BRIDGE_FLOOR, -11.3], high: [23.5, CEILING, 11.3] }
export const FUNNELS = [{ x: 7.2, top: 26.2 }, { x: -15.4, top: 21.8 }], SCREWS_AT = -46

export function breadth(x, y) {
  const { stern, length, bottom, top, columns, rows, half } = LINES, u = (x - stern) / length * (columns - 1), v = clamp((y - bottom) / (top - bottom), 0, 1) * (rows - 1)
  if (u < 0 || u > columns - 1) return 0
  const i = Math.min(Math.floor(u), columns - 2), j = Math.min(Math.floor(v), rows - 2), f = u - i, g = v - j, at = (r, c) => half[r * columns + c]
  return (at(j, i) * (1 - f) + at(j, i + 1) * f) * (1 - g) + (at(j + 1, i) * (1 - f) + at(j + 1, i + 1) * f) * g
}

const LONG = 1.5, WIDE = 0.75, COLUMNS = Math.ceil(LINES.length / LONG) + 1, ROWS = 18, CLEAR = 9
const UNDERSIDE = Float32Array.from({ length: COLUMNS * ROWS }, (_, k) => {
  const x = STERN + LONG * (k % COLUMNS), z = WIDE * Math.floor(k / COLUMNS)
  if (breadth(x, 0) <= z) return CLEAR
  let y = 0
  while (y > LINES.bottom && breadth(x, y - 0.4) > z) y -= 0.4
  return y
})

/** how deep the hull reaches at a place under it, or a height well clear of the water beyond it */
export function underside(x, z) {
  const i = Math.round((x - STERN) / LONG), j = Math.round(Math.abs(z) / WIDE)
  return i < 0 || i >= COLUMNS || j >= ROWS ? CLEAR : UNDERSIDE[j * COLUMNS + i]
}
