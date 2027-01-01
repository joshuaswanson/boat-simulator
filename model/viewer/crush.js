import * as THREE from 'three'
import { level } from './level.js'
import { STOREY, buildDebris } from './debris.js'
import { footprint } from './misfit.js'

const { max, min, floor, hypot, random } = Math
const A_MOMENT = 6, CHECKS_EVERY = 0.5, SHADOWS_WAIT = 8, UNDER_THE_HEAP = 0.6, WALL_WIDE = 0.75, PIER = 3, SPANS = 7, REACHES_OUT = 1.3, A_STUMP = 1.2, LOOSE_SHOWS = 110, HEAPS = 0.27, HIGHEST_HEAP = 3.3
export const NONE = -1
/** how high the heap is that a building leaves at a cell of it which lies so far `inside` its walls */
export function heapOf(high, foot, inside, i, j, id) {
  const swells = 0.5 + 0.25 * (Math.sin(0.31 * i + 0.13 * j + id) * Math.sin(0.23 * j - 0.11 * i + 2 * id) + Math.sin(0.83 * i - 0.37 * j + 3 * id) * Math.sin(0.71 * j + 0.29 * i))
  return foot + min(HEAPS * (high - foot), HIGHEST_HEAP) * (0.50 + 0.50 * THREE.MathUtils.smoothstep(inside, 0, 4.5)) * (0.75 + 0.45 * swells)
}

/**
 * `town` is a grid of cells `cell` wide: how high the `roofs` stand over each, `whose` they are, how far `within` the walls it lies and how high a heap is left there; `cellOf(i, j)` finds one, `plots` tells of every building, `lookOf(id)` what it was made of, `casts` whether its heaps throw their own shadows,
 * `tallest` how high the plates matter where no house stands, `pressed` how far down each spot has been pressed, and `flattened(pressedAt, middle)` is told when that has changed.
 * What a ship far too big for the town does to it: whatever she comes down on is pressed down to where her plates are, and every house leaves a heap of what it was built of.
 */
export function createCrush({ renderer, town, land, material, ruins }) {
  const { roofs, heaps, whose, within, plots, cell: CELL, nearest, groundAt, pressed, copies, lookOf } = town, stands = roofs.slice(), waiting = new Set(), tottering = new Set(), rough = new Set(), debris = new Map(), { cellOf } = town, cellAt = (x, z) => cellOf(floor(x / CELL), floor(z / CELL))
  const eye = { x: 0, z: 0 }, down = o => stands[o] < roofs[o] - 0.5, toTheGround = o => stands[o] < heaps[o] + STOREY
  const footOf = o => plots[whose[o]].foot
  /** what has come down lies on the highest floor that still holds */
  const liesAt = o => min(stands[o], toTheGround(o) ? heaps[o] : footOf(o) + min(floor((stands[o] - footOf(o) - 1) / STOREY), floor((plots[whose[o]].high - footOf(o)) / STOREY)) * STOREY + 0.1)
  const sink = (o, to) => { stands[o] = to; pressed.put(o, to < heaps[o] + UNDER_THE_HEAP ? max(heaps[o] - UNDER_THE_HEAP, 0.02) : to) }
  function unbroken(i, j, u, v, high) {
    const steps = max(Math.abs(u - i), Math.abs(v - j))
    for (let k = 1; k < steps; k++) if (stands[cellOf(Math.round(i + (u - i) * k / steps), Math.round(j + (v - j) * k / steps))] < high - 0.5) return false
    return true
  }
  /** whether beams at this height still rest on walls at both ends, or reach out only a little from one */
  function carried(i, j, high, walls) {
    let sides = 0
    for (const [u, v] of walls) {
      const far = hypot(u - i, v - j) * CELL
      if (far > SPANS || stands[cellOf(u, v)] < high - 0.5) continue
      const side = 1 << (floor((Math.atan2(v - j, u - i) / Math.PI + 1) * 4) & 7)
      if (sides & side || !unbroken(i, j, u, v, high)) continue
      if (far < REACHES_OUT) return true
      sides |= side
    }
    return [0, 1, 2, 3, 4, 5, 6, 7].some(k => sides >> k & 1 && [3, 4, 5].some(turn => sides >> (k + turn & 7) & 1))
  }
  /** brings down whatever no wall holds up any more: a pier of wall too narrow to stand by itself, and roof and floors that have lost the walls their beams rested on */
  function steady(id) {
    const { cells } = plots[id], falling = []
    if (!cells.some(([i, j]) => down(cellOf(i, j)))) return false
    let fell = false
    const walls = cells.filter(([i, j]) => within[cellOf(i, j)] < WALL_WIDE), lower = (o, to) => { if (to < stands[o] - 0.1) falling.push([o, max(to, heaps[o])]) }
    const fall = () => {
      fell ||= falling.length > 0
      for (const [o, to] of falling.splice(0)) sink(o, to)
    }
    for (const [i, j] of walls) {
      const near = []
      for (const [u, v] of walls) if (Math.abs(u - i) <= PIER && Math.abs(v - j) <= PIER) near.push(stands[cellOf(u, v)])
      near.sort((a, b) => a - b)
      lower(cellOf(i, j), near[floor(near.length * 0.4)] + 1.2)
    }
    fall()
    for (const [i, j] of cells) {
      const o = cellOf(i, j)
      if (within[o] < WALL_WIDE || stands[o] <= heaps[o] + 0.1) continue
      const slope = max(roofs[o] - plots[id].high, 0) + 0.3
      let to = stands[o]
      while (to > heaps[o] && !carried(i, j, to - slope, walls)) to -= STOREY
      lower(o, to)
    }
    fall()
    return fell
  }
  const nearestOf = ids => {
    let best, least = Infinity
    for (const id of ids) {
      const [i, j] = plots[id].cells[0], far = hypot(nearest((i + 0.5) * CELL - eye.x), nearest((j + 0.5) * CELL - eye.z)) + (debris.has(id) ? 2048 : 0)
      if (far < least) [best, least] = [id, far]
    }
    return best
  }
  const shaky = []
  let checked = 0, since = 0, quiet = 0, stale = false

  const lying = new THREE.Group(), now = () => performance.now()
  let underway = null
  function* rebuild(id, whole) {
    const { cells, bounds, high, corners, foot, pitch, buried, roofAt } = plots[id], look = lookOf(id)
    const made = yield* buildDebris({
      look, high, cells, bounds, corners, whole, pitch, foot, buried, roofAt, cell: CELL,
      fallen: (i, j) => down(cellOf(i, j)), heapAt: (i, j) => liesAt(cellOf(i, j)), indoors: (i, j) => within[cellOf(i, j)], aloft: (i, j) => !toTheGround(cellOf(i, j)), mine: (i, j) => whose[cellOf(i, j)] === id, built: (i, j) => whose[cellOf(i, j)] !== NONE,
      groundAt: (i, j) => groundAt((i + 0.5) * CELL, (j + 0.5) * CELL), roomOver: (i, j) => stands[cellOf(i, j)] - liesAt(cellOf(i, j)) + 0.4,
    })
    for (const { mesh } of debris.get(id) ?? []) { mesh.removeFromParent(); mesh.geometry.dispose() }
    lying.getObjectByName(`${id}`)?.removeFromParent()
    if (made[0]) lying.add(Object.assign(new THREE.Mesh(made[0]), { name: `${id}` }))
    debris.set(id, made.flatMap((geometry, k) => !geometry ? [] : copies.map(([x, z]) => {
      geometry.boundingSphere ?? geometry.computeBoundingSphere()
      const mesh = Object.assign(new THREE.Mesh(geometry, material), { receiveShadow: true, castShadow: Boolean(town.casts) }), { center, radius } = geometry.boundingSphere
      mesh.position.set(x, 0, z)
      land.add(mesh)
      return { mesh, x: center.x + x, z: center.z + z, shows: k ? LOOSE_SHOWS + radius : Infinity }
    })))
    show(debris.get(id))
  }
  const show = all => { for (const { mesh, x, z, shows } of all) mesh.visible = hypot(x - eye.x, z - eye.z) < shows }

  return {
    lying, soft: 0.26, bears: 34000,
    solid: (x, z) => heaps[cellAt(x, z)] || groundAt(x, z),
    brittle: (x, z) => { const o = cellAt(x, z); return stands[o] > heaps[o] ? stands[o] : -Infinity },
    surface: () => level.value,
    flow: (x, z, out) => out.set(0, 0),
    /** shows the small pieces of the heaps near `x`, `z` */
    seenFrom(x, z) {
      Object.assign(eye, { x, z })
      for (const all of debris.values()) show(all)
    },
    /** whether the roof is still up here */
    roofed: (x, z) => !down(cellAt(x, z)),
    /** something heavy has come down here on what still stands */
    dented(x, y, z, hit) { if (this.brittle(x, z) > -Infinity) ruins.burst({ x, y: y + 0.3, z, nx: 0, nz: 0, r: 1.8 }, { volume: 0.4, hit: min(hit, 8), slide: 0 }, true) },
    /** Presses down everything that stands higher than her plates are. */
    press(body, hard) {
      const { i0, j0, across, down, lowest } = footprint(body, CELL), middle = body.at
      let fell = 0, changed = false
      for (let j = 0; j < down; j++) for (let i = 0; i < across; i++) {
        const y = lowest[j * across + i]
        if (y === Infinity) continue
        const ci = i0 + i, cj = j0 + j, o = cellOf(ci, cj), to = max(y, heaps[o], 0.02), was = pressed.at(o) || 60
        if (to >= was - 0.03 || to > max(roofs[o] + 3, town.tallest ?? 14)) continue
        pressed.put(o, whose[o] !== NONE && to < heaps[o] + UNDER_THE_HEAP ? max(heaps[o] - UNDER_THE_HEAP, 0.02) : whose[o] === NONE && to < A_STUMP ? 0.02 : to)
        if (to < stands[o]) {
          const lost = stands[o] - to
          stands[o] = to
          fell += lost
          if (lost > 0.4 && random() < 0.02 * hard) {
            const x = (ci + 0.5) * CELL, z = (cj + 0.5) * CELL
            ruins.burst({ x, y: to + 0.6, z, nx: nearest(x - middle.x) / 20, nz: nearest(z - middle.z) / 20, r: 1.6 }, { volume: 0.5, hit: 4, slide: 0 }, true)
          }
        }
        if (whose[o] !== NONE) {
          waiting.add(whose[o])
          tottering.add(whose[o])
        }
        changed = true
      }
      if (changed) {
        town.flattened((x, z) => pressed.at(cellAt(x, z)), middle)
        pressed.done(renderer)
      }
      return fell * CELL * CELL
    },
    /** Heaps up what has come down, a little at a time; true whenever its shadows are worth throwing afresh. */
    settle(dt) {
      since += dt
      quiet = waiting.size ? 0 : quiet + dt
      const start = now(), until = start + A_MOMENT
      let settled = false
      this.undermined = false
      checked += dt
      if (checked > CHECKS_EVERY && !shaky.length) {
        checked = 0
        shaky.push(...tottering)
        tottering.clear()
      }
      while (shaky.length && now() < start + A_MOMENT / 2) {
        const id = shaky.pop()
        if (!steady(id)) continue
        settled = true
        waiting.add(id)
      }
      while (now() < until) {
        if (!underway) {
          const falls = waiting.size > 0, id = nearestOf(falls ? waiting : quiet > 0.5 ? rough : [])
          if (id === undefined) break
          if (falls) rough.add(id)
          else rough.delete(id)
          waiting.delete(id)
          underway = rebuild(id, !falls)
          stale ||= falls
        }
        if (underway.next().done) underway = null
      }
      if (settled || checked === 0) this.undermined = true
      if (settled) {
        pressed.done(renderer)
        stale = true
      }
      if (!stale || underway && waiting.size || !(quiet > 0.4 || since > SHADOWS_WAIT)) return false
      since = 0
      stale = waiting.size > 0
      return true
    },
  }
}
