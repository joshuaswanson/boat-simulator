import { LINES } from './uboat/lines.js'

export { LINES }
export const STERN = LINES.stern, PERISCOPE = 8.7, DEEPEST = 120, DECK = 1.07, BRIDGE = 2.86
export const COCKPIT = { x: 3.25, y: 4.60, z: 0.42 }, CONN = { x: 3.30, y: -0.53, z: 0.60 }, AT_THE_LADDER = 2.66
export const ROOM = { low: [-1.2, -2.23, -2.28], high: [6.0, 0.41, 2.28] }, TOWER = { low: [0.92, 0.62, -0.95], high: [3.98, 2.70, 0.95] }
export const HATCH = { x: 2.70, y: BRIDGE, r: 0.33 }, LID = { x: 2.27, y: BRIDGE + 0.10, z: 0, open: 98 }
export const ATTACK = { x: 1.62, z: 0, tall: 5.25, eye: 9.42, girth: 0.06, sight: 2.28, reach: 0.345 }, SKY = { x: 4.28, z: 0, tall: 2.75, eye: 6.82, girth: 0.08 }, LOOP = { x: 3.62, z: 0.78, tall: 1.40 }
export const SCREWS = [-1.16, 1.16].map(z => ({ x: -27.75, y: -2.46, z })), BLADE = 0.63
export const HINGES = { rudderport: { x: -30.35, y: -2.4, z: -1.05 }, rudderstar: { x: -30.35, y: -2.4, z: 1.05 }, planes: { x: -28.95, y: -2.46, z: 0 }, bowplanes: { x: 25.0, y: -2.62, z: 0 } }
export const VENTS = [23.5, 20.5, 8.6, -5.2, -19.4, -22.6].flatMap(x => [-0.62, 0.62].map(z => ({ x, y: 1.2, z })))
export const EXHAUSTS = [-1, 1].map(side => ({ x: -14.6, y: 0.42, z: 1.95 * side, side }))

export function breadth(x, y) {
  const { stern, length, bottom, top, columns, rows, half } = LINES, u = (x - stern) / length * (columns - 1), v = Math.min(Math.max((y - bottom) / (top - bottom), 0), 1) * (rows - 1)
  if (u < 0 || u > columns - 1) return 0
  const i = Math.min(Math.floor(u), columns - 2), j = Math.min(Math.floor(v), rows - 2), f = u - i, g = v - j, at = (r, c) => half[r * columns + c]
  return (at(j, i) * (1 - f) + at(j, i + 1) * f) * (1 - g) + (at(j + 1, i) * (1 - f) + at(j + 1, i + 1) * f) * g
}
