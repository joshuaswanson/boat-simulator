import { LINES } from './longship/lines.js'

export { LINES }
export const STERN = LINES.stern, STEM = STERN + LINES.length
export const MAST = { x: 0.45, top: 11.3 }
const AFT_OF_DECK = 8.92, CELL = 0.25, GUNWALE = 0.24
const deckAt = x => Math.abs(x) > AFT_OF_DECK ? 1.10 : 0.24 + 0.62 * (Math.abs(x) / 9.3) ** 3.2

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

export function deckHeights() {
  const columns = Math.ceil(LINES.length / CELL) + 3, rows = 25, start = -CELL, inside = [], top = []
  for (let r = 0; r < rows; r++) for (let c = 0; c < columns; c++) {
    const x = start + c * CELL + STERN, z = (r - (rows - 1) / 2) * CELL, sheer = sheerAt(x), wide = breadth(x, sheer), aboard = Math.abs(z) < wide && Math.abs(x) < 11.6
    inside.push(aboard ? 1 : 0)
    top.push(1000 * (!aboard ? -0.9 : Math.abs(z) > wide - GUNWALE || Math.abs(x) > 11.1 ? sheer : deckAt(x)))
  }
  return { cell: CELL, start, columns, rows, inside, hooded: Array(columns * rows).fill(0), top, below: top, cockpit: false, undecked: true, heaves: false, freeing: 0.02, soundings: 26, amidships: [8, 12, 16], overwhelmed: [1.45, 2.0], fastest: 5 }
}
