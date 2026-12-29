import { LINES } from './dreadnought/lines.js'

export { LINES }
export const STERN = LINES.stern, STEM = STERN + LINES.length, DECK = 14.3, TOWER_X = -3.2, BRIDGE_FLOOR = 27.65, SILL = 29.1, HEAD = 30.4, CEILING = 30.9, ROOM = 3.82
export const STEERING = { x: TOWER_X + 2.85, y: BRIDGE_FLOOR + 1.12, z: 0 }

export function breadth(x, y) {
  const { stern, length, bottom, top, columns, rows, half } = LINES, u = (x - stern) / length * (columns - 1), v = Math.min(Math.max((y - bottom) / (top - bottom), 0), 1) * (rows - 1)
  if (u < 0 || u > columns - 1) return 0
  const i = Math.min(Math.floor(u), columns - 2), j = Math.min(Math.floor(v), rows - 2), f = u - i, g = v - j, at = (r, c) => half[r * columns + c]
  return (at(j, i) * (1 - f) + at(j, i + 1) * f) * (1 - g) + (at(j + 1, i) * (1 - f) + at(j + 1, i + 1) * f) * g
}
