import { LINES } from './kayak/lines.js'

export { LINES }
export const STERN = LINES.stern, STEM = STERN + LINES.length
/** where the paddle is worked from, and how far out from there the middle of each blade is */
export const GRIP = { x: 0.34, y: 0.50 }, REACH = 0.88

const read = (values, x) => {
  const at = Math.min(Math.max((x - STERN) / LINES.length, 0), 0.9999) * (LINES.columns - 1), i = Math.floor(at)
  return values[i] + (values[i + 1] - values[i]) * (at - i)
}
const rows = Array.from({ length: LINES.rows }, (_, r) => LINES.half.slice(r * LINES.columns, (r + 1) * LINES.columns))
export const sheerAt = x => read(LINES.sheer, x)

export function breadth(x, y) {
  if (x < STERN || x > STEM) return 0
  const v = Math.min(Math.max((y - LINES.bottom) / (LINES.top - LINES.bottom), 0), 1) * (LINES.rows - 1), j = Math.min(Math.floor(v), LINES.rows - 2), low = read(rows[j], x)
  return low + (read(rows[j + 1], x) - low) * (v - j)
}

const box = (from, to) => ({ low: [from, -0.05, -Math.min(breadth(from, 0.1), breadth(to, 0.1)) + 0.02], high: [to, Math.min(sheerAt(from), sheerAt(to)) - 0.01, Math.min(breadth(from, 0.1), breadth(to, 0.1)) - 0.02] })
export const BULWARKS = [box(-1.5, 0), box(0, 1.5)]

export function deckHeights() {
  const { deck } = LINES
  return { ...deck, hooded: Array(deck.inside.length).fill(0), below: deck.top, cockpit: false, undecked: true, heaves: false, freeing: 0, soundings: 20, amidships: [1.8, 2.4, 3.0], overwhelmed: [0.45, 0.75], fastest: 3 }
}
