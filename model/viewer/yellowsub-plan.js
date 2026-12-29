import { LINES } from './yellowsub/lines.js'

export { LINES }
export const STERN = LINES.stern, STEM = STERN + LINES.length
export const axis = x => -0.38 + 0.62 * Math.min(Math.max((x - 0.5) / 7.5, 0), 2) ** 2 + 0.95 * Math.min(Math.max((-1 - x) / 8, 0), 2) ** 2
export const PERISCOPE = 4.4, DEEPEST = 60, KEEL = -3.8
export const SCREW = { x: -9.62, y: axis(STERN), z: 0 }
export const EYE = { x: 4.9, y: 1.15, z: 0 }
export const CABIN = { low: [-4.7, -0.66, -2.8], high: [8.2, 2.5, 2.8] }
export const WHEEL = { x: 5.86, y: 0.16, z: 0 }, WHEEL_WAY = { x: -0.86, y: 0.51, z: 0 }
export const LEVERS = { throttle: { x: 6.22, y: -0.02, z: 0.98 }, ballast: { x: 6.22, y: -0.02, z: -0.98 } }
export const HINGES = { rudder: { x: -7.86, y: axis(-7.6), z: 0 }, planes: { x: -7.86, y: axis(-7.6), z: 0 }, bowplanes: { x: 4.55, y: -1.62, z: 0 } }
export const VENTS = [3.9, 2.0, -2.6, -4.6].flatMap(x => [-1.45, 1.45].map(z => ({ x, y: 2.2, z })))
export const HEADLAMPS = [-1, 1].map(side => ({ x: 6.70, y: 2.48, z: side * 1.32 }))

export function breadth(x, y) {
  const { stern, length, bottom, top, columns, rows, half } = LINES, u = (x - stern) / length * (columns - 1), v = Math.min(Math.max((y - bottom) / (top - bottom), 0), 1) * (rows - 1)
  if (u < 0 || u > columns - 1) return 0
  const i = Math.min(Math.floor(u), columns - 2), j = Math.min(Math.floor(v), rows - 2), f = u - i, g = v - j, at = (r, c) => half[r * columns + c]
  return (at(j, i) * (1 - f) + at(j, i + 1) * f) * (1 - g) + (at(j + 1, i) * (1 - f) + at(j + 1, i + 1) * f) * g
}
