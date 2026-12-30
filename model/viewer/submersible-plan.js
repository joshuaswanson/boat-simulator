import { LINES } from './submersible/lines.js'

export { LINES }
export const STERN = LINES.stern, STEM = STERN + LINES.length
export const DEEPEST = 2500, SHALLOWEST = 5, SKIDS = LINES.skids
export const CREW = { x: LINES.crew[0], y: LINES.crew[1], z: 0, r: LINES.cabin }
export const EYE = { x: 2.46, y: -0.865, z: 0 }
export const PORTS = LINES.viewports.map(([azimuth, pitch]) => [azimuth, pitch].map(degrees => degrees * Math.PI / 180)).map(([a, b]) => [Math.cos(b) * Math.cos(a), Math.sin(b), -Math.cos(b) * Math.sin(a)])
export const GAUGE = { pitch: 16.5 * Math.PI / 180, away: LINES.cabin - 0.040, sweep: 4.71, reads: 6000 }
export const LAMPS = LINES.lamps.map(([x, y, z]) => ({ at: [x, y, z], aim: y > 0 ? [0.96, -0.27, 0.10 * Math.sign(z)] : [0.95, -0.12, -0.22 * Math.sign(z)] }))
export const THRUSTERS = [
  { at: [-3.72, -0.42, 0], axis: [1, 0, 0] },
  { at: [-0.25, -0.62, -1.52], axis: [0, 1, 0] }, { at: [-0.25, -0.62, 1.52], axis: [0, 1, 0] },
  { at: [-2.62, -0.42, -1.22], axis: [1, 0, 0] }, { at: [-2.62, -0.42, 1.22], axis: [1, 0, 0] },
]
export const VENTS = [[-0.9, 0.40, -0.75], [-0.9, 0.40, 0.75], [1.2, 0.40, -0.75], [1.2, 0.40, 0.75]].map(([x, y, z]) => ({ x, y, z }))

export function breadth(x, y) {
  const { stern, length, bottom, top, columns, rows, half } = LINES, u = (x - stern) / length * (columns - 1), v = Math.min(Math.max((y - bottom) / (top - bottom), 0), 1) * (rows - 1)
  if (u < 0 || u > columns - 1) return 0
  const i = Math.min(Math.floor(u), columns - 2), j = Math.min(Math.floor(v), rows - 2), f = u - i, g = v - j, at = (r, c) => half[r * columns + c]
  return (at(j, i) * (1 - f) + at(j, i + 1) * f) * (1 - g) + (at(j + 1, i) * (1 - f) + at(j + 1, i + 1) * f) * g
}
