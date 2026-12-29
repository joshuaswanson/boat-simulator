import { LINES } from './cruise/lines.js'

export { LINES }
export const STERN = LINES.stern, STEM = STERN + LINES.length, POST = -136, FOREDECK = 15.2, CABINS = 17.4, LIDO = 40.2, SUN = 43.6, FUNNEL_TOP = 65
export const BRIDGE_FLOOR = 28.8, STEERING = { x: 106.13, y: BRIDGE_FLOOR + 1.06, z: 0 }
export const WHEELHOUSE = { low: [98.96, BRIDGE_FLOOR, -21.74], high: [109.8, BRIDGE_FLOOR + 2.54, 21.74] }
export const POOLS = [[43, 0, 15, 8.6], [15, 0, 13, 8], [-112.6, 0, 8.6, 12]].map(([x, z, long, wide]) => ({ x, z, long, wide }))
export const TUBS = [9, -9, 4.6, -4.6].map(z => ({ x: 29, z, r: 1.52 }))

export function breadth(x, y) {
  const { stern, length, bottom, top, columns, rows, half } = LINES, u = (x - stern) / length * (columns - 1), v = Math.min(Math.max((y - bottom) / (top - bottom), 0), 1) * (rows - 1)
  if (u < 0 || u > columns - 1) return 0
  const i = Math.min(Math.floor(u), columns - 2), j = Math.min(Math.floor(v), rows - 2), f = u - i, g = v - j, at = (r, c) => half[r * columns + c]
  return (at(j, i) * (1 - f) + at(j, i + 1) * f) * (1 - g) + (at(j + 1, i) * (1 - f) + at(j + 1, i + 1) * f) * g
}
