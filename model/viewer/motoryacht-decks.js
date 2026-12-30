import { PLAN } from './motoryacht/deck-plan.js'
import { LINES, STERN, breadth } from './motoryacht-plan.js'

const CELL = 0.25, HEADROOM = 0.6, BULWARK = 0.27, OPEN_AFT_OF = 1.6, KEEL = -0.5

export function within(path, x, z) {
  let odd = false
  for (let i = 0, j = path.length - 1; i < path.length; j = i++) {
    const [ax, az] = path[i], [bx, bz] = path[j]
    if (az > z !== bz > z && x < (bx - ax) * (z - az) / (bz - az) + ax) odd = !odd
  }
  return odd
}

const sheerAt = x => {
  const at = Math.min(Math.max((x - STERN) / LINES.length, 0), 0.9999) * (LINES.columns - 1), i = Math.floor(at)
  return LINES.sheer[i] + (LINES.sheer[i + 1] - LINES.sheer[i]) * (at - i)
}

export function deckHeights() {
  const columns = Math.ceil(LINES.length / CELL) + 3, rows = 41, start = -CELL, inside = [], top = [], rising = [...PLAN.solids].sort((a, b) => a[0] - b[0])
  for (let r = 0; r < rows; r++) for (let c = 0; c < columns; c++) {
    const aft = start + c * CELL, x = aft + STERN, z = (r - (rows - 1) / 2) * CELL, sheer = sheerAt(x), wide = breadth(x, sheer)
    const aboard = aft >= 0 && Math.abs(z) < wide
    let height = KEEL
    if (aboard) for (const [low, high, path] of rising) if (low <= height + HEADROOM && high > height && within(path, x, z)) height = high
    if (aboard && aft > OPEN_AFT_OF && Math.abs(z) > wide - BULWARK) height = Math.max(height, sheer)
    if (aboard && height < 0) height = aft < 3 ? 0.6 : sheer
    inside.push(aboard ? 1 : 0)
    top.push(height * 1000)
  }
  return { cell: CELL, start, columns, rows, inside, hooded: Array(columns * rows).fill(0), top, below: top, cockpit: false, unrailed: true, undecked: true, heaves: false, soundings: 26, amidships: [12, 24, 36], overwhelmed: [6.5, 7.5], fastest: 7 }
}
