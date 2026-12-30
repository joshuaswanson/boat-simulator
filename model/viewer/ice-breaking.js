import * as THREE from 'three'
import { CELL, breakUp, cellAt, followShip, outline, refreeze, ridgeAt, siteX, siteZ, sliced, thicknessAt } from './ice-field.js'
import { createIceHeap } from './ice-heap.js'
import { FREEBOARD, RIDGE_HEIGHT } from './ice-sheet.js'
import { CORNERS, createSlabs } from './ice-slabs.js'
import { STEM, STERN, breadth, underside } from './icebreaker-plan.js'
import { iced, origin, weather } from './sea.js'

const { clamp, smoothstep } = THREE.MathUtils
const PIECES = 4600, BLOCKS = 3000, LARGEST = 9, SMALLEST = 0.35
const STRIDE = 2.4, CARVES_EVERY = 3, JOSTLES_EVERY = 2, AHEAD_OF_THE_BOW = 6.2, BOW_FROM = 30, REACH_AHEAD = 1.4, REACH_BESIDE = 0.5, CHANNEL_ASTERN = 340
const GRID = 128, GRID_CELL = 3.2, BLOCKS_WITHIN = 210, RELAY_AFTER = 20, LOOKS_AGAIN_EVERY = 8
const FLOATS_AT = -0.24, RISE = 1.25, UNDER_THE_SHEET = 0.95, SETTLED_AFTER = 45, SETTLED_ASTERN = 170, NEARBY = 95

const area = ring => Math.abs(ring.reduce((sum, [x, z], k) => { const [u, w] = ring[(k + 1) % ring.length]; return sum + x * w - u * z }, 0)) / 2

function fitted(ring) {
  const out = ring.map(p => [...p]), long = k => Math.hypot(out[(k + 1) % out.length][0] - out[k][0], out[(k + 1) % out.length][1] - out[k][1])
  const pick = better => out.reduce((best, _, k) => better(long(k), long(best)) ? k : best, 0)
  while (out.length > CORNERS) out.splice(pick((a, b) => a < b), 1)
  while (out.length < CORNERS) {
    const k = pick((a, b) => a > b), [x, z] = out[k], [u, w] = out[(k + 1) % out.length]
    out.splice(k + 1, 0, [(x + u) / 2, (z + w) / 2])
  }
  return out
}

function shattered(ring) {
  const whole = area(ring)
  if (whole < SMALLEST) return []
  if (whole < LARGEST * (0.08 + 0.92 * Math.random() ** 1.3)) return [ring]
  const turn = Math.PI * Math.random(), nx = Math.cos(turn), nz = Math.sin(turn), x = ring.reduce((s, p) => s + p[0], 0) / ring.length, z = ring.reduce((s, p) => s + p[1], 0) / ring.length, at = nx * x + nz * z + 0.7 * (Math.random() - 0.5)
  return [...shattered(sliced(ring, nx, nz, at)), ...shattered(sliced(ring, -nx, -nz, -at))]
}

export function createIceBreaking(ship) {
  const loose = createSlabs(PIECES), rubble = createSlabs(BLOCKS), pieces = Array.from({ length: PIECES }, () => ({ alive: false })), blocks = Array.from({ length: BLOCKS }, () => ({ alive: false }))
  const cell = { i: 0, j: 0, ice: false }, heads = new Int32Array(GRID * GRID), links = new Int32Array(PIECES), laidAt = new THREE.Vector2(Infinity, 0), laidFor = { cover: -1, force: -1 }
  const heap = createIceHeap(ship)
  let next = 0, tick = 0
  const state = { load: 0, thick: 0, broken: 0, ridge: 0 }

  function release(ring, x, z, thick, settled) {
    const cx = ring.reduce((s, p) => s + p[0], 0) / ring.length, cz = ring.reduce((s, p) => s + p[1], 0) / ring.length, i = next = (next + 1) % PIECES
    const lean = Math.random() < 0.10 ? 0.30 + 0.5 * Math.random() : 0.10 * Math.random(), toward = 2 * Math.PI * Math.random(), size = Math.sqrt(area(ring) / Math.PI)
    loose.shape(i, fitted(ring.map(([u, w]) => [(u - cx) * 0.965, (w - cz) * 0.965])))
    Object.assign(pieces[i], { alive: true, x: x + cx, z: z + cz, y: settled ? FLOATS_AT * thick : FREEBOARD - thick / 2, vx: 0, vz: 0, vy: 0, ux: 0, uz: 0, wx: 0, wz: 0, yaw: 0, thick, r: size, restX: lean * Math.cos(toward), restZ: lean * Math.sin(toward), soaked: settled ? Number(Math.random() < 0.6) * Math.random() : 0, covered: false, seed: Math.random(), age: settled ? SETTLED_AFTER - 2 : 0, asleep: false, shown: false })
  }

  function shatter({ i, j }, settled) {
    const x = siteX(i, j), z = siteZ(i, j), thick = Math.min(thicknessAt(x, z), 2.2) * (0.8 + 0.3 * Math.random())
    for (const ring of shattered(outline(i, j))) if (!settled || Math.random() < 0.68) release(ring, x, z, thick, settled)
  }

  const across = (bx, reach, each) => {
    const half = breadth(bx, 0.3) + reach, c = Math.cos(ship.heading), s = Math.sin(ship.heading), steps = Math.max(1, Math.ceil(2 * half / STRIDE))
    for (let k = 0; k <= steps; k++) {
      const bz = half * (2 * k / steps - 1)
      each(origin.x + bx * c + bz * s, origin.y + bz * c - bx * s, bz)
    }
  }

  /** splits every cell the hull has reached and weighs the ice still standing before the bow */
  function carve() {
    let swept = false
    state.broken = 0
    state.ridge = 0
    for (let bx = STERN; bx < STEM + 1; bx += STRIDE) across(bx, bx > BOW_FROM ? REACH_AHEAD : REACH_BESIDE, (x, z) => {
      if (!cellAt(x, z, cell).ice) return
      state.ridge = Math.max(state.ridge, ridgeAt(x, z))
      breakUp(cell)
      state.broken++
      shatter(cell)
      for (const b of blocks) if (b.alive && b.i === cell.i && b.j === cell.j) {
        b.alive = false
        swept = true
      }
    })
    if (swept) showBlocks()
    let met = 0, seen = 0
    const way = Math.abs(ship.speed) > 0.3 ? Math.sign(ship.speed) : ship.push < 0 ? -1 : 1
    for (let k = -4; k <= 4; k++) {
      const bz = 2.9 * k, c = Math.cos(ship.heading), s = Math.sin(ship.heading)
      let bx = way > 0 ? STEM : STERN
      while (way * bx > 20 && breadth(bx, 0.3) < Math.abs(bz)) bx -= way * 1.5
      bx += way * AHEAD_OF_THE_BOW
      const x = origin.x + bx * c + bz * s, z = origin.y + bz * c - bx * s
      seen++
      if (cellAt(x, z, cell).ice) met += thicknessAt(x, z) ** 2
    }
    state.load = met / seen
    let thick = 0
    for (let k = 0; k < 15; k++) {
      const bx = STEM + 5 + 5 * Math.floor(k / 5), bz = 4.5 * (k % 5 - 2), c = Math.cos(ship.heading), s = Math.sin(ship.heading), x = origin.x + bx * c + bz * s, z = origin.y + bz * c - bx * s
      if (cellAt(x, z, cell).ice) thick += thicknessAt(x, z) / 15
    }
    state.thick = thick
  }

  function lay() {
    laidAt.set(origin.x, origin.y)
    laidFor.cover = iced.cover
    laidFor.force = weather.force
    const ci = Math.floor(origin.x / CELL), cj = Math.floor(origin.y / CELL), reach = Math.ceil(BLOCKS_WITHIN / CELL)
    let used = 0
    for (let j = cj - reach; j <= cj + reach; j++) for (let i = ci - reach; i <= ci + reach; i++) {
      const x = siteX(i, j), z = siteZ(i, j), ridge = ridgeAt(x, z)
      if (ridge < 0.26 || (x - origin.x) ** 2 + (z - origin.y) ** 2 > BLOCKS_WITHIN ** 2 || !cellAt(x, z, cell).ice) continue
      const own = k => { const v = Math.sin(((i & 255) * 12.9898 + (j & 255) * 78.233 + k * 37.719)) * 43758.5453; return v - Math.floor(v) }
      for (let k = 0; k < (ridge > 0.6 ? 5 : ridge > 0.4 ? 3 : 1) && used < BLOCKS; k++) {
        const o = 10 * k, size = 0.25 + 0.95 * own(o + 1) ** 2 * (0.6 + ridge), turn = 2 * Math.PI * own(o + 2), lean = 0.10 + 1.1 * own(o + 3) ** 1.6, px = x + 3.2 * (own(o + 4) - 0.5), pz = z + 3.2 * (own(o + 5) - 0.5), corners = 4 + Math.floor(3 * own(o + 6))
        rubble.shape(used, fitted(Array.from({ length: corners }, (_, n) => { const a = 2 * Math.PI * (n + 0.55 * own(o + 7 + n * 0.1)) / corners, r = size * (0.7 + 0.5 * own(o + 8 + n * 0.1)); return [r * Math.cos(a), r * Math.sin(a)] })), false)
        const thick = 0.30 + 0.55 * own(o + 9), up = 1 / Math.hypot(1, lean)
        Object.assign(blocks[used], { alive: true, i, j, x: px, z: pz })
        rubble.pose.setXYZW(used, up * lean * Math.cos(turn), up, up * lean * Math.sin(turn), 6.28 * own(o + 0.5))
        rubble.nature.setX(used, own(o + 0.7))
        rubble.rest(used, blocks[used])
        blocks[used].y = FREEBOARD + 0.55 * RIDGE_HEIGHT * ridgeAt(px, pz) + 0.10 * size + 0.20 * size * lean
        blocks[used++].thick = thick
      }
    }
    for (; used < BLOCKS; used++) blocks[used].alive = false
    showBlocks()
    rubble.pose.needsUpdate = rubble.nature.needsUpdate = true
  }

  function jostle(dt) {
    heads.fill(-1)
    const ease = Math.min(1, 5 * dt)
    for (let i = 0; i < PIECES; i++) {
      const p = pieces[i]
      if (!p.alive || p.asleep || p.y < -1.1) continue
      const gx = Math.floor(p.x / GRID_CELL), gz = Math.floor(p.z / GRID_CELL)
      for (let b = gz - 1; b <= gz + 1; b++) for (let a = gx - 1; a <= gx + 1; a++) for (let k = heads[(b & GRID - 1) * GRID + (a & GRID - 1)]; k >= 0; k = links[k]) {
        const q = pieces[k], dx = p.x - q.x, dz = p.z - q.z, near = 0.88 * (p.r + q.r), square = dx * dx + dz * dz
        if (square >= near * near) continue
        const d = Math.sqrt(square) + 1e-3, share = q.r ** 2 / (p.r ** 2 + q.r ** 2), push = ease * (near - d) / d
        p.x += dx * push * share
        p.z += dz * push * share
        q.x -= dx * push * (1 - share)
        q.z -= dz * push * (1 - share)
      }
      const h = (gz & GRID - 1) * GRID + (gx & GRID - 1)
      links[i] = heads[h]
      heads[h] = i
    }
  }

  const facing = { c: 1, s: 0 }
  function drift(dt) {
    facing.c = Math.cos(ship.heading)
    facing.s = Math.sin(ship.heading)
    for (let i = 0; i < PIECES; i++) if (pieces[i].alive && (!pieces[i].asleep || (i + tick) % 8 === 0)) move(pieces[i], i, dt)
  }

  function move(p, i, dt) {
    const { c, s } = facing, { x: sx, y: sz } = ship.velocity, x = p.x - origin.x, z = p.z - origin.y, bx = x * c - z * s, bz = x * s + z * c, floor = underside(bx, bz), half = 0.5 * p.thick
    if (Math.abs(x) > 505 || Math.abs(z) > 505) return void (p.alive = p.shown = false)
    if (p.asleep) {
      if (floor < 1) Object.assign(p, { asleep: false, age: 0 })
      return
    }
    p.age += dt
    if (p.age > SETTLED_AFTER && Math.hypot(x, z) > NEARBY || bx < -SETTLED_ASTERN) return void (p.asleep = true)
    p.shown = false
    const pace = Math.abs(ship.speed), side = Math.sign(bz) || 1
    let wantX = p.restX, wantZ = p.restZ, stiff = 5
    if (floor < 1 && p.y + half * 0.8 > floor) {
      const out = Math.abs(bz), slopeX = clamp((underside(bx + 3, bz) - underside(bx - 3, bz)) / 6, -2.4, 2.4), slopeZ = side * clamp((underside(bx, out + 1.5) - underside(bx, Math.max(out - 1.5, 0))) / 3, -2.4, 2.4)
      p.y = Math.max(floor - half, p.y - (1.2 + 1.7 * pace) * dt)
      p.vy = Math.min(p.vy, 0)
      wantX = -(slopeX * c + slopeZ * s)
      wantZ = -(slopeZ * c - slopeX * s)
      stiff = 16
      const aside = side * pace * (0.14 + 0.24 * smoothstep(bx, 0, 45)), k = 1 - Math.exp(-2.2 * dt)
      p.vx += (0.22 * sx + aside * s - p.vx) * k
      p.vz += (0.22 * sz + aside * c - p.vz) * k
      p.soaked = Math.min(1, p.soaked + 0.8 * dt)
    } else {
      if ((i + tick) % 8 === 0) {
        p.covered = cellAt(p.x, p.z, cell).ice
        if (p.covered && p.y > -1.2) {
          const ax = p.x - siteX(cell.i, cell.j), az = p.z - siteZ(cell.i, cell.j), far = Math.hypot(ax, az) + 1e-3
          p.vx += 0.9 * ax / far
          p.vz += 0.9 * az / far
        }
      }
      const tilt = Math.hypot(p.ux, p.uz), level = p.covered ? -UNDER_THE_SHEET - half - p.r * tilt / Math.hypot(1, tilt) : FLOATS_AT * p.thick
      p.vy = clamp(p.vy + ((level - p.y) * 2.6 - p.vy * 1.5) * dt, -2, RISE)
      p.y += p.vy * dt
      const slow = Math.exp(-0.55 * dt)
      p.vx *= slow
      p.vz *= slow
      if (bx < -50) {
        const churned = 3.2 * Math.max(ship.push, 0) * smoothstep(bx, -150, -62) * (1 - smoothstep(Math.abs(bz), 4, 14)) * dt
        p.vx += churned * (-0.32 * c + side * 0.20 * s)
        p.vz += churned * (0.32 * s + side * 0.20 * c)
        p.wx += churned * 1.4 * (Math.random() - 0.5)
        p.wz += churned * 1.4 * (Math.random() - 0.5)
      }
    }
    p.x += p.vx * dt
    p.z += p.vz * dt
    p.wx += ((wantX - p.ux) * stiff - p.wx * 2.2) * dt
    p.wz += ((wantZ - p.uz) * stiff - p.wz * 2.2) * dt
    p.ux = clamp(p.ux + p.wx * dt, -3, 3)
    p.uz = clamp(p.uz + p.wz * dt, -3, 3)
  }

  function show() {
    const { place, pose, nature } = loose
    for (let i = 0; i < PIECES; i++) {
      const p = pieces[i], o = 4 * i
      if (p.shown) continue
      p.shown = true
      if (!p.alive) { place.array[o + 1] = -400; continue }
      const up = 1 / Math.sqrt(1 + p.ux * p.ux + p.uz * p.uz)
      place.array[o] = p.x
      place.array[o + 1] = p.y
      place.array[o + 2] = p.z
      place.array[o + 3] = p.thick
      pose.array[o] = p.ux * up
      pose.array[o + 1] = up
      pose.array[o + 2] = p.uz * up
      nature.array[2 * i] = p.seed
      nature.array[2 * i + 1] = p.soaked
    }
    place.needsUpdate = pose.needsUpdate = nature.needsUpdate = true
  }

  function showBlocks() {
    blocks.forEach((b, i) => { b.alive ? rubble.place.setXYZW(i, b.x, b.y, b.z, b.thick) : rubble.place.setXYZW(i, 0, -400, 0, 0.01) })
    rubble.place.needsUpdate = true
  }

  return {
    state, meshes: [loose.mesh, rubble.mesh, ...heap.meshes],
    finish(sea) {
      loose.finish(sea)
      rubble.finish(sea)
      heap.finish(sea)
    },
    /** starts with a channel already broken behind the ship */
    renew() {
      refreeze()
      followShip()
      for (const p of pieces) p.alive = p.shown = false
      for (let bx = STERN - CHANNEL_ASTERN; bx < STEM; bx += STRIDE) across(clamp(bx, STERN + 18, STEM), REACH_AHEAD, (x, z, bz) => {
        const back = Math.min(bx - (STERN + 18), 0), c = Math.cos(ship.heading), s = Math.sin(ship.heading)
        if (!cellAt(x + back * c, z - back * s, cell).ice) return
        breakUp(cell)
        if (bx < STERN - 4) shatter(cell, true)
      })
      for (let k = 0; k < 40; k++) jostle(0.05)
      carve()
      heap.renew(state.thick)
      lay()
      show()
    },
    advance(dt) {
      tick++
      followShip()
      if (tick % CARVES_EVERY === 0) carve()
      else state.broken = 0
      heap.advance(state, dt)
      drift(dt)
      if (tick % JOSTLES_EVERY === 0) jostle(JOSTLES_EVERY * dt)
      const altered = Math.abs(iced.cover - laidFor.cover) + 0.1 * Math.abs(weather.force - laidFor.force) > 0.005
      if (laidAt.distanceTo(origin) > RELAY_AFTER || altered && tick % LOOKS_AGAIN_EVERY === 0) lay()
      show()
    },
  }
}
