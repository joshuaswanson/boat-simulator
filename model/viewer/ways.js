import * as THREE from 'three'

const { smoothstep } = THREE.MathUtils
export const CELL = 0.5, FINE = CELL
const NEVER = 1e9, FINEST = 4
const SPARE = 0.12, STRIDE = 0.6, BEARINGS = 48, BEARING = 2 * Math.PI / BEARINGS
const HANDLINGS = [1, -1].flatMap(gear => [0, 1, -1, 2, -2].map(turn => [gear, turn * BEARING])).concat([[0, BEARING], [0, -BEARING]])
/** the least `owes` is always taken first */
function push(heap, item) {
  let k = heap.length
  while (k) {
    const up = (k - 1) >> 1
    if (heap[up].owes <= item.owes) break
    heap[k] = heap[up]
    k = up
  }
  heap[k] = item
}
function pop(heap) {
  const first = heap[0], last = heap.pop(), many = heap.length
  for (let k = 0; many;) {
    let down = 2 * k + 1
    if (down + 1 < many && heap[down + 1].owes < heap[down].owes) down++
    if (down >= many || heap[down].owes >= last.owes) { heap[k] = last; break }
    heap[k] = heap[down]
    k = down
  }
  return first
}

const AROUND = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]
/** The best way back to her lane from everywhere on the land, for one boat. `land.room` says how far each cell is from the nearest solid thing, and from the nearest that stands tall. */
export function findWays(shape, land, lane) {
  const { hullWide, broad, draught, slides, parts, folds } = shape, { bankAt, tile, cell: CELL = FINE, deep = tile } = land, ACROSS = tile / CELL, DOWN = deep / CELL, CELLS = ACROSS * DOWN
  const round = i => ((i % ACROSS) + ACROSS) % ACROSS, level = j => ((j % DOWN) + DOWN) % DOWN, cellAt = (x, z) => level(Math.floor(z / CELL)) * ACROSS + round(Math.floor(x / CELL))
  const { low: free, tall } = land.room(shape), toll = new Float32Array(CELLS), left = new Float32Array(CELLS), shoal = slides ? 0.06 : -draught - 0.05
  for (let j = 0, o = 0; j < DOWN; j++) for (let i = 0; i < ACROSS; i++, o++) {
    const x = (i + 0.5) * CELL, z = (j + 0.5) * CELL, over = bankAt(x, z) - shoal, spare = free[o] - hullWide
    toll[o] = (spare < -0.15 ? 400 : 1) + 2.5 * (1 - smoothstep(spare, 0.2, 2.2)) + (spare < 0.12 ? 40 : 0) + (free[o] < broad ? 3 : 0) + (over > -0.1 ? 4 : 0) + (over > 0 ? 25 + 120 * Math.min(over, 1.5) : 0)
  }

  /** spreads out from the lane in order of effort */
  function spread() {
    left.fill(NEVER)
    const waiting = []
    const wait = (o, effort) => { (waiting[Math.floor(effort * FINEST)] ??= []).push(o) }
    for (const [x, z] of lane.points) {
      const o = cellAt(x, z)
      if (left[o]) { left[o] = 0; wait(o, 0) }
    }
    for (let k = 0; k < waiting.length; k++) {
      const due = waiting[k]
      if (!due) continue
      for (let q = 0; q < due.length; q++) {
        const o = due[q], effort = left[o]
        if (Math.floor(effort * FINEST) !== k) continue
        const i = o % ACROSS, j = (o - i) / ACROSS
        for (let n = 0; n < 8; n++) {
          const [di, dj] = AROUND[n], p = level(j + dj) * ACROSS + round(i + di), next = Math.fround(effort + (n < 4 ? CELL : CELL * Math.SQRT2) * 0.5 * (toll[o] + toll[p]))
          if (next < left[p]) { left[p] = next; wait(p, next) }
        }
      }
      waiting[k] = null
    }
  }
  spread()

  const fresh = toll.slice()
  let shunned = false

  const [[aft, , fore, , girth], ...limbs] = parts, frames = Math.max(Math.ceil((fore - aft) / (0.7 * girth)), 1)
  const between = (field, x, z) => {
    const u = x / CELL - 0.5, v = z / CELL - 0.5, i = Math.floor(u), j = Math.floor(v), f = u - i, g = v - j, at = (a, b) => field[level(j + b) * ACROSS + round(i + a)]
    return (at(0, 0) * (1 - f) + at(1, 0) * f) * (1 - g) + (at(0, 1) * (1 - f) + at(1, 1) * f) * g
  }
  /** how badly she would fit lying at a place on a heading: 0 is with room to spare, 1 is touching; `mired` is how far the mud then stands above what floats her */
  function squeeze(x, z, heading) {
    const c = Math.cos(heading), s = Math.sin(heading)
    let worst = 0, mired = 0
    const feel = (field, along, across, thick) => {
      const px = x + along * c + across * s, pz = z - along * s + across * c
      worst = Math.max(worst, 1 - (between(field, px, pz) - thick) / SPARE)
      return [px, pz]
    }
    for (let k = 0; k <= frames; k++) {
      const [px, pz] = feel(free, aft + (fore - aft) * k / frames, 0, girth)
      mired = Math.max(mired, bankAt(px, pz) - shoal)
    }
    if (!folds) for (const [x0, z0, x1, z1, thick] of limbs) for (let k = 0; k <= 12; k++) feel(tall, x0 + (x1 - x0) * k / 12, z0 + (z1 - z0) * k / 12, thick)
    return { tight: worst, mired }
  }

  return {
    left: (x, z) => between(left, x, z), squeeze,
    /** works out how to handle her from where she lies until she is well on her way out: a list of places to lie in turn, `gear` being 1 ahead, -1 astern and 0 for coming about where she is */
    handle(x, z, heading, patience = 7000, give = 0.5) {
      const begins = left[cellAt(x, z)], enough = Math.max(begins - 26, 5), lies = squeeze(x, z, heading), jammed = lies.tight > 0.4 ? Math.max(lies.tight + give, 1) : 1, stuck = lies.mired > 0 ? lies.mired + 0.12 * give : 0, waiting = [], best = new Map(), towards = q => 1.4 * left[cellAt(q.x, q.z)]
      const name = q => ((Math.round(q.x / 0.3) & 4095) * 4096 + (Math.round(q.z / 0.3) & 4095)) * 64 + (((Math.round(q.heading / BEARING) % BEARINGS) + BEARINGS) % BEARINGS)
      let nearest = { x, z, heading, gear: 0, spent: 0, from: null }
      nearest.owes = towards(nearest)
      let closest = nearest.owes
      push(waiting, nearest)
      for (let tried = 0; tried < patience && waiting.length; tried++) {
        const at = pop(waiting), key = name(at)
        if (best.get(key) < at.spent) continue
        if (at.owes - at.spent < closest - 0.01) [closest, nearest] = [at.owes - at.spent, at]
        if (left[cellAt(at.x, at.z)] < enough) break
        for (const [gear, turn] of HANDLINGS) {
          const middle = at.heading + turn / 2, next = { x: at.x + gear * STRIDE * Math.cos(middle), z: at.z - gear * STRIDE * Math.sin(middle), heading: at.heading + turn, gear, from: at }
          const { tight, mired } = squeeze(next.x, next.z, next.heading)
          if (tight > jammed || mired > stuck) continue
          next.spent = at.spent + (gear ? STRIDE * (gear > 0 ? 1 : 3) + 0.5 * Math.abs(turn) : 0.7) * (1 + 1.5 * tight + 8 * mired) + (gear !== at.gear && at.from ? 1.5 : 0)
          const known = name(next)
          if (best.get(known) <= next.spent) continue
          best.set(known, next.spent)
          next.owes = next.spent + towards(next)
          push(waiting, next)
        }
      }
      const course = []
      course.falls = left[cellAt(nearest.x, nearest.z)] < enough
      for (let q = nearest; q.from; q = q.from) course.unshift(q)
      return course
    },
    /** a place that has proved too tight is thought worse of from now on */
    shun(x, z) {
      for (let dx = -2; dx <= 2; dx += CELL) for (let dz = -2; dz <= 2; dz += CELL) if (dx * dx + dz * dz <= 4) toll[cellAt(x + dx, z + dz)] += 60
      shunned = true
      spread()
    },
    forgive() {
      if (!shunned) return
      toll.set(fresh)
      shunned = false
      spread()
    },
  }
}
