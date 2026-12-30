import * as THREE from 'three'
import { cellAt } from './ice-field.js'
import { FREEBOARD } from './ice-sheet.js'
import { FOREFOOT, createIceMound } from './ice-mound.js'
import { CORNERS, createSlabs } from './ice-slabs.js'
import { STEM, STERN, breadth } from './icebreaker-plan.js'
import { origin } from './sea.js'

const { damp, lerp, smoothstep } = THREE.MathUtils
const CHUNKS = 6500, SHOULDER = 24, THIN = [0.25, 0.4], LEVEL = [1.15, 3.2], RIDGED = [2.6, 6.4], FLOATS_AT = -0.12, STEPS = 6, OUT_OF_SIGHT = -400
const PER_CELL = [20, 40], ALREADY_HEAPED = 2600, WINDROWS_ASTERN = 260

const heightFor = thick => thick < LEVEL[0] ? lerp(THIN[1], LEVEL[1], smoothstep(thick, THIN[0], LEVEL[0])) : lerp(LEVEL[1], RIDGED[1], smoothstep(thick, LEVEL[0], RIDGED[0]))
const between = (low, high) => lerp(low, high, Math.random())

function jagged(size) {
  const corners = 4 + Math.floor(4 * Math.random()), ring = Array.from({ length: corners }, (_, n) => {
    const a = 2 * Math.PI * (n + 0.6 * Math.random()) / corners, r = size * between(0.65, 1.15)
    return [r * Math.cos(a), r * Math.sin(a)]
  })
  return Array.from({ length: CORNERS }, (_, k) => {
    const at = k * corners / CORNERS, n = Math.floor(at), [x, z] = ring[n], [u, w] = ring[(n + 1) % corners]
    return [lerp(x, u, at - n), lerp(z, w, at - n)]
  })
}

/** the broken ice and snow a bow shoves up ahead of itself and sheds in windrows on either side */
export function createIceHeap(ship) {
  const slabs = createSlabs(CHUNKS), mound = createIceMound(ship), cell = { i: 0, j: 0, ice: false }
  const chunks = Array.from({ length: CHUNKS }, (_, i) => {
    const size = 0.18 + 1.25 * Math.random() ** 2.4, thick = Math.min(size * between(0.45, 1.1), 0.95)
    slabs.shape(i, jagged(size), false)
    slabs.nature.setXY(i, Math.random(), -1)
    slabs.place.setXYZW(i, 0, OUT_OF_SIGHT, 0, thick)
    return { alive: false, i: 0, j: 0, size, thick, shown: true }
  })
  let next = 0, height = THIN[1], bank = 0, tick = 0

  const roundTheBow = () => lerp(SHOULDER + 4, FOREFOOT, Math.random() ** 0.4)
  const spread = () => 2 + 1.5 * height

  function heap(bx, side) {
    const chunk = chunks[next = (next + 1) % CHUNKS], c = Math.cos(ship.heading), s = Math.sin(ship.heading)
    const out = Math.random(), atStem = bx > FOREFOOT - 5, bz = side * (atStem ? between(0, 5) : breadth(bx, 0.3) + out * spread())
    if (atStem) bx = FOREFOOT + (0.3 + out) * spread() * between(0.5, 1) - 0.35 * Math.abs(bz)
    Object.assign(chunk, {
      alive: true, shown: false, x: origin.x + bx * c + bz * s, z: origin.y + bz * c - bx * s, y: -0.6, out, buried: between(0.62, 1.02), lift: 0,
      ux: between(-1.1, 1.1), uz: between(-1.1, 1.1), turn: between(0, 2 * Math.PI), rolling: between(-1, 1), afloat: false,
    })
    return chunk
  }

  /** shoves a chunk square off the plating until it lies its own distance clear, and tells whether the ship touched it */
  function shoved(chunk, c, s) {
    let x = chunk.x - origin.x, z = chunk.z - origin.y, bx = x * c - z * s, bz = x * s + z * c, touched = false
    if (bx < STERN + 8 || bx > STEM + 12 || Math.abs(bz) > 26) return false
    const wide = at => Math.max(breadth(at, 0.3), breadth(at, chunk.y + chunk.size)), side = Math.sign(bz) || 1
    const clear = 0.5 * chunk.size + chunk.out * (bx > SHOULDER ? spread() : 0.6)
    for (let k = 0; k < STEPS; k++) {
      const behind = bx - 0.8 * clear, half = wide(behind)
      if (half <= 0 || Math.abs(bz) >= half + 0.6 * clear) break
      const ahead = THREE.MathUtils.clamp(wide(behind - 1) - half, 0, 4), long = Math.hypot(1, ahead)
      bx += 0.12 * ahead / long
      bz += side * 0.12 / long
      touched = true
    }
    if (touched) {
      chunk.x = origin.x + bx * c + bz * s
      chunk.z = origin.y + bz * c - bx * s
      chunk.lift = Math.max(chunk.lift * (bx > SHOULDER ? 0.98 : 1), height * (1 - chunk.out) ** 1.25 * chunk.buried * smoothstep(bx, 12, 46))
    }
    return touched
  }

  function settle(chunk, i, c, s, dt) {
    if ((chunk.x - origin.x) ** 2 + (chunk.z - origin.y) ** 2 > 500 ** 2) return void Object.assign(chunk, { alive: false, shown: false })
    const touched = shoved(chunk, c, s)
    if (touched || (i + tick) % 16 === 0) {
      chunk.afloat = !cellAt(chunk.x, chunk.z, cell).ice
      if (chunk.i !== cell.i || chunk.j !== cell.j) Object.assign(chunk, { i: cell.i, j: cell.j, shown: false })
    }
    if (!touched && (chunk.afloat || chunk.lift > 0.5 * chunk.size)) chunk.lift *= Math.exp(-(chunk.afloat ? 0.5 : 0.16) * dt)
    const level = chunk.afloat ? FLOATS_AT * chunk.thick : FREEBOARD + 0.25 * chunk.size, wanted = level + chunk.lift
    if (!touched && Math.abs(wanted - chunk.y) < 0.004) return
    chunk.y = damp(chunk.y, wanted, 2.4, dt)
    if (touched) {
      const tumbling = Math.min(Math.abs(ship.speed), 4) * dt
      chunk.turn += 0.35 * chunk.rolling * tumbling
      chunk.ux = THREE.MathUtils.clamp(chunk.ux + 0.5 * tumbling * between(-1, 1), -1.5, 1.5)
      chunk.uz = THREE.MathUtils.clamp(chunk.uz + 0.5 * tumbling * between(-1, 1), -1.5, 1.5)
    } else if (chunk.afloat) {
      chunk.ux = damp(chunk.ux, 0, 0.6, dt)
      chunk.uz = damp(chunk.uz, 0, 0.6, dt)
    }
    chunk.shown = false
  }

  function show() {
    let changed = false
    chunks.forEach((chunk, i) => {
      if (chunk.shown) return
      const up = 1 / Math.hypot(1, chunk.ux, chunk.uz)
      slabs.place.setXYZW(i, chunk.x, chunk.alive ? chunk.y : OUT_OF_SIGHT, chunk.z, chunk.thick)
      slabs.pose.setXYZW(i, chunk.ux * up, up, chunk.uz * up, chunk.turn)
      slabs.rest(i, chunk)
      chunk.shown = changed = true
    })
    if (changed) slabs.place.needsUpdate = slabs.pose.needsUpdate = slabs.nature.needsUpdate = true
  }

  return {
    meshes: [slabs.mesh, mound.mesh],
    finish(sea) {
      slabs.finish(sea)
      mound.finish(sea)
    },
    renew(thick) {
      for (const chunk of chunks) if (chunk.alive) Object.assign(chunk, { alive: false, shown: false })
      height = heightFor(thick)
      bank = height * smoothstep(thick, 0.45, 0.95)
      mound.advance(bank, spread(), true)
      if (thick < THIN[0]) return show()
      const c = Math.cos(ship.heading), s = Math.sin(ship.heading)
      for (let k = 0; k < ALREADY_HEAPED; k++) heap(roundTheBow(), k % 2 ? 1 : -1)
      for (let k = 0; k < 2 * WINDROWS_ASTERN; k++) {
        const chunk = heap(between(SHOULDER - WINDROWS_ASTERN, SHOULDER), k % 2 ? 1 : -1), bx = (chunk.x - origin.x) * c - (chunk.z - origin.y) * s
        if (bx < STERN + 20) {
          const bz = (k % 2 ? 1 : -1) * (breadth(0, 0.3) + 1 + chunk.out * spread())
          Object.assign(chunk, { x: origin.x + bx * c + bz * s, z: origin.y + bz * c - bx * s })
        }
        chunk.lift = 0.5 * Math.random() * (1 - chunk.out)
      }
      for (let k = 0; k < 60; k++) chunks.forEach((chunk, i) => { if (chunk.alive) settle(chunk, i, c, s, 0.05) })
      show()
    },
    advance({ thick, broken }, dt) {
      tick++
      const c = Math.cos(ship.heading), s = Math.sin(ship.heading), charging = ship.speed > 0.2
      const wanted = heightFor(thick)
      if (charging) height = damp(height, wanted, wanted > height ? 0.7 : 0.10, dt)
      if (charging) for (let k = 0; k < broken * lerp(...PER_CELL, smoothstep(thick, LEVEL[0], RIDGED[0])) * smoothstep(thick, 0, LEVEL[0]); k++) heap(roundTheBow(), Math.random() < 0.5 ? -1 : 1)
      const held = charging ? height * smoothstep(thick, 0.45, 0.95) : 0
      bank = damp(bank, held, charging ? 0.6 : 0.09, dt)
      mound.advance(bank, spread(), charging)
      for (let i = 0; i < CHUNKS; i++) if (chunks[i].alive) settle(chunks[i], i, c, s, dt)
      show()
    },
  }
}
