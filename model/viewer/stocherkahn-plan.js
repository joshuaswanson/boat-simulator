import * as THREE from 'three'
import { LINES } from './stocherkahn/lines.js'

export { LINES }
export const STERN = LINES.stern

export function sheerAt(x) {
  const at = Math.min(Math.max((x - STERN) / LINES.length, 0), 0.9999) * (LINES.columns - 1), i = Math.floor(at)
  return LINES.sheer[i] + (LINES.sheer[i + 1] - LINES.sheer[i]) * (at - i)
}

export function breadth(x, y) {
  const { stern, length, bottom, top, columns, rows, half } = LINES, u = (x - stern) / length * (columns - 1), v = Math.min(Math.max((y - bottom) / (top - bottom), 0), 1) * (rows - 1)
  if (u < 0 || u > columns - 1) return 0
  const i = Math.min(Math.floor(u), columns - 2), j = Math.min(Math.floor(v), rows - 2), f = u - i, g = v - j, at = (r, c) => half[r * columns + c]
  return (at(j, i) * (1 - f) + at(j, i + 1) * f) * (1 - g) + (at(j + 1, i) * (1 - f) + at(j + 1, i + 1) * f) * g
}

/** the turn that lays a backrest flat along x when undone */
export function wayUp(n) {
  const [up, face] = LINES.backrests[n].map(v => new THREE.Vector3(...v))
  return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(up, face, up.clone().cross(face)))
}

const box = (from, to) => {
  const wide = Math.min(breadth(from, 0.3), breadth(to, 0.3)) - 0.03
  return { low: [from, -0.1, -wide], high: [to, Math.min(sheerAt(from), sheerAt(to)) - 0.02, wide] }
}
export const BULWARKS = [box(-4.0, 0), box(0, 4.0)]

export function deckHeights() {
  const { deck } = LINES
  return { ...deck, hooded: Array(deck.inside.length).fill(0), below: deck.top, cockpit: false, undecked: true, heaves: false, freeing: 0, soundings: 26, amidships: [3.8, 5.0, 6.4], overwhelmed: [0.55, 0.85], fastest: 3 }
}
