import { LINES } from './submarine/lines.js'

export { LINES }
export const STERN = LINES.stern, STEM = STERN + LINES.length, AXIS = -4.4, GIRTH = 6.4, KEEL = AXIS - GIRTH, SAIL_TOP = 10.8
export const PERISCOPE = 13.8, DEEPEST = 90
export const COCKPIT = { x: 38.75, y: 11.38, z: 0 }
export const ROOM = { low: [28.8, -3.0, -4.15], high: [38.6, -0.58, 4.15] }, CONN = { x: 33.35, y: ROOM.low[1] + 1.84, z: 0 }
export const HATCH = { x: 39.2, y: 9.5, r: 0.345 }, LID = { x: 39.61, y: 9.645, z: 0, bakedAside: { x: -0.86, y: 0.50 } }
export const VENTS = [72.6, 59.6, -51.0, -57.6].flatMap(x => [-0.95, 0.95].map(z => ({ x, z })))
export const SCREW = { x: -83.9, y: AXIS, z: 0 }
export const HINGES = { rudders: { x: -76.43, y: AXIS, z: 0 }, planes: { x: -76.43, y: AXIS, z: 0 }, sailplanes: { x: 36.4, y: 6.9, z: 0 }, yokeport: { x: 36.86, y: ROOM.low[1] + 0.98, z: -0.98 }, yokestar: { x: 36.86, y: ROOM.low[1] + 0.98, z: 0.98 } }
export const MASTS = {
  scope: { x: 35.45, z: -0.42, tall: 6.85, eye: 17.25, girth: 0.12 }, mast: { x: 34.75, z: 0.40, tall: 6.75, girth: 0.16 }, radar: { x: 36.62, z: 0.28, tall: 3.95, girth: 0.11 }, snorkel: { x: 33.75, z: 0, tall: 3.2, girth: 0.4 },
}

export function breadth(x, y) {
  const { stern, length, bottom, top, columns, rows, half } = LINES, u = (x - stern) / length * (columns - 1), v = Math.min(Math.max((y - bottom) / (top - bottom), 0), 1) * (rows - 1)
  if (u < 0 || u > columns - 1) return 0
  const i = Math.min(Math.floor(u), columns - 2), j = Math.min(Math.floor(v), rows - 2), f = u - i, g = v - j, at = (r, c) => half[r * columns + c]
  return (at(j, i) * (1 - f) + at(j, i + 1) * f) * (1 - g) + (at(j + 1, i) * (1 - f) + at(j + 1, i + 1) * f) * g
}
