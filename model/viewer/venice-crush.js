import { createCrush as crushed, NONE, heapOf } from './crush.js'
import { LOOKS } from './venice-houses.js'
import { CELL, N, QUAY, TILE, groundAt, nearest, plan, pressed } from './venice-land.js'

const { max, min, floor, ceil, hypot } = Math, wrap = i => ((i % N) + N) % N
const PITCH = 0.40, CRUSHED = 30, HIGH_AS_A_BOAT = 1.2, COPIES = [-1, 0, 1].flatMap(i => [-1, 0, 1].map(j => [i * TILE, j * TILE]))

/** how high the buildings stand over every spot of the town, whose they are, and how high the heap is that each would leave there */
function survey() {
  const roofs = new Float32Array(N * N), heaps = new Float32Array(N * N), whose = new Int16Array(N * N).fill(NONE), within = new Float32Array(N * N), plots = []
  const lay = (points, heightAt, high, id) => {
    const xs = points.map(p => p[0]), zs = points.map(p => p[1]), cells = [], bounds = { i0: floor(min(...xs) / CELL), i1: ceil(max(...xs) / CELL), j0: floor(min(...zs) / CELL), j1: ceil(max(...zs) / CELL) }
    for (let j = bounds.j0; j <= bounds.j1; j++) for (let i = bounds.i0; i <= bounds.i1; i++) {
      const x = (i + 0.5) * CELL, z = (j + 0.5) * CELL
      let inside = Infinity, turns = 0
      points.forEach(([ax, az], k) => {
        const [bx, bz] = points[(k + 1) % points.length], off = (bx - ax) * (z - az) - (bz - az) * (x - ax)
        turns += off > 0 ? 1 : -1
        inside = min(inside, Math.abs(off) / hypot(bx - ax, bz - az))
      })
      if (Math.abs(turns) !== points.length) continue
      const o = wrap(j) * N + wrap(i)
      roofs[o] = max(roofs[o], heightAt(inside))
      heaps[o] = heapOf(high, QUAY, inside, i, j, id)
      whose[o] = id
      cells.push([i, j])
      within[o] = inside
    }
    plots[id] = { cells, bounds, high, corners: points, foot: QUAY, pitch: id < plan.houses.length ? PITCH : 0 }
  }
  plan.houses.forEach(({ r, h }, k) => lay(Array.from({ length: r.length / 2 }, (_, i) => [r[2 * i], r[2 * i + 1]]), inside => h + PITCH * min(inside, 4), h, k))
  const box = ({ x, z, long, wide }) => [[x - long / 2, z - wide / 2], [x + long / 2, z - wide / 2], [x + long / 2, z + wide / 2], [x - long / 2, z + wide / 2]], { church, tower } = plan, many = plan.houses.length
  lay(box(church), () => church.high, church.high, many)
  lay(box({ ...tower, long: tower.wide }), () => tower.high, tower.high, many + 1)
  return { roofs, heaps, whose, within, plots }
}
const CHURCH_LOOK = { hue: [0.62, 0.58, 0.50], bare: false, paint: [0.09, 0.05, 0.03], seed: 0.41, decay: 0.4, stone: true }, TOWER_LOOK = { ...CHURCH_LOOK, bare: true, seed: 0.77 }


export function createCrush({ renderer, boats, adrift, land, material, ruins }) {
  const town = {
    ...survey(), cell: CELL, nearest, groundAt, pressed, copies: COPIES, cellOf: (i, j) => wrap(j) * N + wrap(i), lookOf: id => LOOKS[id] ?? (id === plan.houses.length ? CHURCH_LOOK : TOWER_LOOK),
    flattened(pressedAt, middle) {
      for (const boat of boats) {
        if (boat.down === CRUSHED) continue
        const left = pressedAt(boat.x, boat.z)
        if (left && left < HIGH_AS_A_BOAT) Object.assign(boat, { down: CRUSHED, fills: 0 })
      }
      adrift.flatten(pressedAt, middle)
    },
  }
  return crushed({ renderer, town, land, material, ruins })
}
