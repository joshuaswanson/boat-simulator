import { LINES } from './yellowsub/lines.js'

export { LINES }
export const STERN = LINES.stern, STEM = STERN + LINES.length
export const PERISCOPE = 7.0, DEEPEST = 60, KEEL = -2.4
export const SCREWS = [-1.22, 1.22].map(z => ({ x: -7.62, y: -0.42, z }))
export const EYE = { x: 4.3, y: 1.30, z: 0 }
export const CABIN = { low: [-3.0, -0.35, -2.85], high: [7.3, 2.35, 2.85] }
export const PORTS = { x: 3.046, y: 1.476, below: { x: -1.190, y: 0.19 }, apart: 1.095, r: 0.36 }, WINDOW = { y: 1.05, r: 1.0 }
export const WHEEL = { x: 5.28, y: 0.38, z: 0 }, WHEEL_WAY = { x: -0.86, y: 0.51, z: 0 }
export const LEVERS = { throttle: { x: 5.80, y: 0.225, z: 0.98 }, ballast: { x: 5.80, y: 0.225, z: -0.98 } }
export const RUDDER = { x: -8.51, y: 2.38, z: 0 }
export const ENGINE = { hub: { x: 0.72, y: 0.62, z: -1.5 }, crank: 0.23, rod: 1.35 }
export const VENTS = [[3.5, 2.42, 1.62], [6, 2.32, 1.35], [-1, 1.24, 2.0], [-4.5, 1.92, 1.1]].flatMap(([x, y, z]) => [-z, z].map(z => ({ x, y, z })))
export const HEADLAMPS = [-1, 1].map(side => ({ x: 8.76, y: 1.785, z: side * 1.08 }))

export function breadth(x, y) {
  const { stern, length, bottom, top, columns, rows, half } = LINES, u = (x - stern) / length * (columns - 1), v = Math.min(Math.max((y - bottom) / (top - bottom), 0), 1) * (rows - 1)
  if (u < 0 || u > columns - 1) return 0
  const i = Math.min(Math.floor(u), columns - 2), j = Math.min(Math.floor(v), rows - 2), f = u - i, g = v - j, at = (r, c) => half[r * columns + c]
  return (at(j, i) * (1 - f) + at(j, i + 1) * f) * (1 - g) + (at(j + 1, i) * (1 - f) + at(j + 1, i + 1) * f) * g
}
