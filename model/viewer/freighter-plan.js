import { LINES, STOWAGE } from './freighter/lines.js'

export { LINES, STOWAGE }
export const STERN = LINES.stern, STEM = STERN + LINES.length, POST = -93.5, DECK = 8.6, FORECASTLE = 11.6, BREAK = 84, HATCH = STOWAGE.hatch
export const BRIDGE_FLOOR = 30.6, CEILING = BRIDGE_FLOOR + 2.62, FUNNEL_TOP = 43, STEERING = { x: -47.32, y: BRIDGE_FLOOR + 1.06, z: 0 }
export const WHEELHOUSE = { low: [-51.14, BRIDGE_FLOOR, -9.33], high: [-44.07, CEILING, 9.33] }
export const HOUSES = [{ x: [-52, -44], half: 13, top: 30.6 }, { x: [-58.2, -52], half: 5.4, top: 34.2 }, { x: [-51.2, -44], half: 9.4, top: 33.5 }]

export function breadth(x, y) {
  const { stern, length, bottom, top, columns, rows, half } = LINES, u = (x - stern) / length * (columns - 1), v = Math.min(Math.max((y - bottom) / (top - bottom), 0), 1) * (rows - 1)
  if (u < 0 || u > columns - 1) return 0
  const i = Math.min(Math.floor(u), columns - 2), j = Math.min(Math.floor(v), rows - 2), f = u - i, g = v - j, at = (r, c) => half[r * columns + c]
  return (at(j, i) * (1 - f) + at(j, i + 1) * f) * (1 - g) + (at(j + 1, i) * (1 - f) + at(j + 1, i + 1) * f) * g
}
