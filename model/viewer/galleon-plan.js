import { LINES } from './galleon/lines.js'

export { LINES }
export const STERN = LINES.stern, STEM = STERN + LINES.length
export const FORE_BREAK = 8.6, QUARTER_BREAK = -4.6, POOP_BREAK = -11.4
export const MASTS = { fore: { x: 10.6, top: 13.4, cap: 22.6, truck: 29.4 }, main: { x: 0, top: 14.6, cap: 24.6, truck: 32.4 }, mizzen: { x: -12.9, top: 14.2, cap: 21.6, truck: 22.8 } }
const CELL = 0.36, RAIL = 1.05, STAIRS = [[QUARTER_BREAK, 1, 2.55, 2.0], [POOP_BREAK, 1, 2.35, 2.0], [FORE_BREAK, -1, 2.45, 1.9]]

const spring = x => (x > 0 ? 0.0042 : 0.0032) * x * x
export const deckAt = x => spring(x) + (x > FORE_BREAK ? 5 : x < POOP_BREAK ? 7.3 : x < QUARTER_BREAK ? 5.15 : 3)
export const WHEEL = { x: -8.9, y: deckAt(-8.9) + 1.12, z: 0 }

export function breadth(x, y) {
  const { stern, length, bottom, top, columns, rows, half } = LINES, u = (x - stern) / length * (columns - 1), v = Math.min(Math.max((y - bottom) / (top - bottom), 0), 1) * (rows - 1)
  if (u < 0 || u > columns - 1) return 0
  const i = Math.min(Math.floor(u), columns - 2), j = Math.min(Math.floor(v), rows - 2), f = u - i, g = v - j, at = (r, c) => half[r * columns + c]
  return (at(j, i) * (1 - f) + at(j, i + 1) * f) * (1 - g) + (at(j + 1, i) * (1 - f) + at(j + 1, i + 1) * f) * g
}

function stairAt(x, z) {
  for (const [at, face, across, run] of STAIRS) {
    const down = (x - at) * face
    if (down > 0 && down < run && Math.abs(Math.abs(z) - across) < 0.4) return deckAt(at - face * 0.1) + (deckAt(x) - deckAt(at - face * 0.1)) * down / run
  }
  return 0
}

export function deckHeights() {
  const columns = Math.ceil(LINES.length / CELL) + 3, rows = 33, start = -CELL, inside = [], top = []
  for (let r = 0; r < rows; r++) for (let c = 0; c < columns; c++) {
    const x = start + c * CELL + STERN, z = (r - (rows - 1) / 2) * CELL, deck = deckAt(x), wide = breadth(x, deck + RAIL), aboard = Math.abs(z) < wide && x > -18.2 && x < 17.7
    inside.push(aboard ? 1 : 0)
    top.push(1000 * (!aboard ? -4 : Math.abs(z) > wide - 0.30 ? deck + RAIL : Math.max(deck + 0.05, stairAt(x, z))))
  }
  return { cell: CELL, start, columns, rows, inside, hooded: Array(columns * rows).fill(0), top, below: top, cockpit: false, undecked: true, heaves: false, freeing: 0.5, soundings: 28, amidships: [14, 19, 25], overwhelmed: [6.5, 7.5], fastest: 6 }
}
