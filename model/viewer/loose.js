import * as THREE from 'three'
import { WIND, waterHeight, weather } from './sea.js'
import { Stowage } from './stowage.js'

const LASHING = [0.4, 25], FRAYS_FROM = 0.5, MOST_FRAYING = 1.2
const { clamp, smoothstep } = THREE.MathUtils
const G = 9.81, AIR = 0.42, SEAWATER = 500, STEP = 1 / 120, MOST_STEPS = 6, ROUNDS = 6, SLOP = 0.006, FASTEST = 38
const DRIFTS_AWAY = 240, SINKS = 9, STILL = 0.045, SECONDS_TO_SETTLE = 0.8, SECONDS_TO_WEDGE = 1.6, ROOM = 0.35
const REACH = 0.42, LEANED_ON = 0.15, SCOUR = 75

function shapeOf({ mass, solids }) {
  const low = [0, 1, 2].map(i => Math.min(...solids.map(([c, h]) => c[i] - h[i]))), high = [0, 1, 2].map(i => Math.max(...solids.map(([c, h]) => c[i] + h[i])))
  const heft = solids.map(([, h]) => h[0] * h[1] * h[2]), whole = heft.reduce((a, b) => a + b, 0), middle = [0, 1, 2].map(i => solids.reduce((sum, [c], k) => sum + c[i] * heft[k], 0) / whole), half = low.map((l, i) => (high[i] - l) / 2)
  const boxes = solids.map(([c, h]) => ({ c: c.map((v, i) => v - middle[i]), h })), points = []
  boxes.forEach(({ c, h }, own) => {
    const parts = h.map(v => Math.max(Math.ceil(2 * v / REACH), 1))
    for (let i = 0; i <= parts[0]; i++) for (let j = 0; j <= parts[1]; j++) for (let k = 0; k <= parts[2]; k++) {
      const edges = (i === 0 || i === parts[0]) + (j === 0 || j === parts[1]) + (k === 0 || k === parts[2])
      if (edges < 2) continue
      const p = [i, j, k].map((n, a) => c[a] - h[a] + 2 * h[a] * n / parts[a])
      if (boxes.some((box, other) => other !== own && p.every((v, a) => Math.abs(v - box.c[a]) < box.h[a] - 0.004))) continue
      if (!points.some(q => Math.hypot(...q.map((v, a) => v - p[a])) < 0.06)) points.push(p)
    }
  })
  const spin = [half[1] ** 2 + half[2] ** 2, half[0] ** 2 + half[2] ** 2, half[0] ** 2 + half[1] ** 2].map(v => 3 / (mass * v))
  return { middle, half, boxes, points: points.flat(), count: points.length, radius: Math.max(...points.map(p => Math.hypot(...p))), spin, foot: Math.min(half[0], half[2]), tall: middle[1] - low[1], bottom: low[1] - middle[1] }
}

class Thing {
  constructor([name, x, y, z, qx, qy, qz, qw], n, kinds, shapes) {
    this.n = n
    this.name = name
    this.kind = kinds[name]
    this.shape = shapes[name]
    this.rest = { q: [qx, qy, qz, qw], p: [x, y, z] }
    this.r = new Float64Array(9)
    this.stow()
  }

  stow() {
    const { q, p } = this.rest, { middle } = this.shape
    Object.assign(this, { qx: q[0], qy: q[1], qz: q[2], qw: q[3], vx: 0, vy: 0, vz: 0, wx: 0, wy: 0, wz: 0, asleep: true, afloat: false, lost: false, stowed: true, braced: false, calm: 0, age: 0, lee: 1, pushX: 0, pushY: 0, pushZ: 0, leanX: 0, leanY: 0, leanZ: 0, floor: 0, soaked: 0 })
    this.turn()
    const r = this.r
    this.x = p[0] + r[0] * middle[0] + r[1] * middle[1] + r[2] * middle[2]
    this.y = p[1] + r[3] * middle[0] + r[4] * middle[1] + r[5] * middle[2]
    this.z = p[2] + r[6] * middle[0] + r[7] * middle[1] + r[8] * middle[2]
    this.homeX = this.x
    this.homeY = this.y
    this.homeZ = this.z
    this.frayed = 0
    this.lashing = LASHING[0] * (LASHING[1] / LASHING[0]) ** Math.random()
  }

  turn() {
    const { qx: x, qy: y, qz: z, qw: w, r } = this
    r[0] = 1 - 2 * (y * y + z * z); r[1] = 2 * (x * y - z * w); r[2] = 2 * (x * z + y * w)
    r[3] = 2 * (x * y + z * w); r[4] = 1 - 2 * (x * x + z * z); r[5] = 2 * (y * z - x * w)
    r[6] = 2 * (x * z - y * w); r[7] = 2 * (y * z + x * w); r[8] = 1 - 2 * (x * x + y * y)
  }

  move(dt) {
    const pace = Math.hypot(this.vx, this.vy, this.vz), spin = Math.hypot(this.wx, this.wy, this.wz)
    if (pace > FASTEST) { this.vx *= FASTEST / pace; this.vy *= FASTEST / pace; this.vz *= FASTEST / pace }
    if (spin > 14) { this.wx *= 14 / spin; this.wy *= 14 / spin; this.wz *= 14 / spin }
    this.x += this.vx * dt
    this.y += this.vy * dt
    this.z += this.vz * dt
    const { qx, qy, qz, qw } = this, h = dt / 2, x = this.wx * h, y = this.wy * h, z = this.wz * h
    const nx = qx + x * qw + y * qz - z * qy, ny = qy + y * qw + z * qx - x * qz, nz = qz + z * qw + x * qy - y * qx, nw = qw - x * qx - y * qy - z * qz, long = Math.hypot(nx, ny, nz, nw)
    this.qx = nx / long
    this.qy = ny / long
    this.qz = nz / long
    this.qw = nw / long
    this.turn()
  }

  spun(x, y, z, out) {
    const { r, shape: { spin } } = this
    const a = (r[0] * x + r[3] * y + r[6] * z) * spin[0], b = (r[1] * x + r[4] * y + r[7] * z) * spin[1], c = (r[2] * x + r[5] * y + r[8] * z) * spin[2]
    out[0] = r[0] * a + r[1] * b + r[2] * c
    out[1] = r[3] * a + r[4] * b + r[5] * c
    out[2] = r[6] * a + r[7] * b + r[8] * c
    return out
  }

  shove(px, py, pz, rx, ry, rz) {
    const { mass } = this.kind, turned = this.spun(ry * pz - rz * py, rz * px - rx * pz, rx * py - ry * px, SPARE)
    this.vx += px / mass
    this.vy += py / mass
    this.vz += pz / mass
    this.wx += turned[0]
    this.wy += turned[1]
    this.wz += turned[2]
  }
}
const SPARE = new Float64Array(3), ACROSS = new Float64Array(3), EDGES = new Float64Array(5), CHOSEN = new Int32Array(5)

export class DeckMotion {
  constructor() {
    this.last = new THREE.Quaternion()
    this.turned = new THREE.Quaternion()
    this.up = new THREE.Vector3(0, 1, 0)
    this.pull = new THREE.Vector3()
    this.spin = new THREE.Vector3()
    this.spinning = new THREE.Vector3()
    this.speed = new THREE.Vector3()
    this.blow = new THREE.Vector3()
    this.known = false
  }

  follow(ship, dt) {
    const now = SCRATCH.q.setFromRotationMatrix(ship.group.matrixWorld), v = SCRATCH.v.set(ship.velocity.x, ship.heave.speed, ship.velocity.y), ease = 1 - Math.exp(-dt / 0.05)
    if (!this.known) {
      this.last.copy(now)
      this.speed.copy(v)
      this.spin.set(0, 0, 0)
      this.spinning.set(0, 0, 0)
      this.rise = 0
      this.known = true
    }
    const step = this.turned.copy(this.last).invert().multiply(now), sign = step.w < 0 ? -2 : 2, spin = SCRATCH.w.set(step.x, step.y, step.z).multiplyScalar(sign / dt)
    this.spinning.lerp(SCRATCH.a.subVectors(spin, this.spin).divideScalar(dt).clampLength(0, 4), ease)
    this.spin.lerp(spin, ease)
    const gain = SCRATCH.a.subVectors(v, this.speed).divideScalar(dt).clampLength(0, 25)
    this.gained = (this.gained ??= new THREE.Vector3()).lerp(gain, ease)
    this.speed.copy(v)
    this.last.copy(now)
    const back = this.turned.copy(now).invert()
    this.up.set(0, 1, 0).applyQuaternion(back)
    this.pull.set(-this.gained.x, -G - this.gained.y, -this.gained.z).applyQuaternion(back)
    this.blow.set(WIND.x * weather.wind - ship.velocity.x, -ship.heave.speed, WIND.y * weather.wind - ship.velocity.y).applyQuaternion(back)
  }

  at(x, y, z, out) {
    const { spin: w, spinning: a, pull } = this, along = w.x * x + w.y * y + w.z * z, size = w.lengthSq()
    out[0] = pull.x - (a.y * z - a.z * y) - (w.x * along - x * size)
    out[1] = pull.y - (a.z * x - a.x * z) - (w.y * along - y * size)
    out[2] = pull.z - (a.x * y - a.y * x) - (w.z * along - z * size)
    return out
  }
}
const SCRATCH = { q: new THREE.Quaternion(), v: new THREE.Vector3(), w: new THREE.Vector3(), a: new THREE.Vector3() }

export class Loose {
  constructor(ship, { kinds, layout, plan, hull }, { splash = () => {}, thump = () => {}, pool = null } = {}) {
    this.ship = ship
    const shapes = Object.fromEntries(Object.entries(kinds).map(([name, kind]) => [name, shapeOf(kind)]))
    this.things = layout.map((spot, n) => new Thing(spot, n, kinds, shapes))
    this.deck = new Stowage(plan)
    this.hull = hull
    this.motion = new DeckMotion()
    this.contacts = []
    this.felt = new Float64Array(3)
    this.held = new Float64Array(3)
    this.owed = 0
    this.turn = 0
    this.splash = splash
    this.thump = thump
    this.pool = pool
    this.flow = null
    this.nestle()
    this.neighbours = this.things.map(a => this.things.filter(b => b !== a && Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z) < a.shape.radius + b.shape.radius && !a.kind.hung && !b.kind.hung && !(a.name === 'chair' || b.name === 'chair' || a.name.startsWith('table') || b.name.startsWith('table'))).map(b => b.n))
  }

  nestle() {
    this.snug = new Map()
    this.wet = 0
    for (const thing of this.things) {
      this.awake = [thing]
      thing.asleep = false
      this.lookAround()
      this.gather()
      thing.asleep = true
      for (const { a, b, depth } of this.contacts.slice(0, this.meeting)) if (b) this.snug.set(this.pair(a, b), Math.max(this.snug.get(this.pair(a, b)) ?? 0, depth))
    }
  }

  pair(a, b) { return Math.min(a.n, b.n) * this.things.length + Math.max(a.n, b.n) }

  restock() {
    for (const thing of this.things) thing.stow()
    this.motion.known = false
  }

  get aboard() { return this.things.filter(thing => !thing.afloat && !thing.lost).length }

  leeOf(thing) {
    const { blow } = this.motion, pace = Math.hypot(blow.x, blow.z)
    if (pace < 0.5) return 1
    const x = -blow.x / pace, z = -blow.z / pace, y = thing.y + 0.15
    let lee = 1
    for (const far of [0.7, 1.5, 2.6, 4.2, 6.5, 10, 15]) if (this.deck.blocked(thing.x + x * far, y + 0.06 * far, thing.z + z * far)) { lee = Math.min(0.12 + 0.05 * far, 0.8); break }
    for (const rail of this.deck.rails) {
      const facing = x * rail.nx + z * rail.nz
      if (facing > -0.2 || y > rail.at || y < rail.low) continue
      const far = -((thing.x - rail.ax) * rail.nx + (thing.z - rail.az) * rail.nz) / facing, along = (thing.x + x * far - rail.ax) * rail.tx + (thing.z + z * far - rail.az) * rail.tz
      if (far > 0 && far < 3.5 && along > 0 && along < rail.long) lee = Math.min(lee, 0.35 + 0.12 * far)
    }
    return lee
  }

  onDeck(x, y, z) {
    const { flow } = this
    if (!flow) return -1
    const c = Math.round((x - this.hull.stern - flow.start) / flow.cell), r = Math.round(z / flow.cell + (flow.rows - 1) / 2), g = r * flow.columns + c
    return c < 0 || r < 0 || c >= flow.columns || r >= flow.rows || flow.open[g] || flow.bed[g] > y + 0.6 ? -1 : g
  }

  push(thing, felt, dt) {
    const { kind, shape } = thing, { blow, up } = this.motion, { mass } = kind, gust = 1 + 0.28 * Math.sin(this.time * 1.7 + thing.n) * Math.sin(this.time * 0.61 + 2 * thing.n)
    const near = thing.stowed ? kind.grip ? 0.2 : 0.3 : thing.asleep || thing.calm > 0 ? 0.6 : 1, ax = blow.x * gust - thing.vx, ay = blow.y * 0.4 - thing.vy, az = blow.z * gust - thing.vz, pace = Math.hypot(ax, ay, az), sail = AIR * kind.area * thing.lee * near * pace
    let fx = sail * ax, fy = sail * ay, fz = sail * az
    const flat = Math.min(shape.half[1] * 4 / (shape.half[0] + shape.half[2]), 1)
    fy += sail * pace * 0.30 * (1 - flat)
    const g = this.onDeck(thing.x, thing.y, thing.z)
    let wet = 0
    if (g >= 0) {
      const { flow } = this, level = flow.bed[g] + flow.depth[g], low = thing.y - Math.max(shape.tall, shape.half[1] * 0.6), sunk = clamp((level - low) / (2 * shape.half[1]), 0, 1)
      if (flow.depth[g] > 0.02 && sunk > 0) {
        const wx = flow.u[g] - thing.vx, wz = flow.v[g] - thing.vz, rush = SEAWATER * kind.area * sunk * Math.hypot(wx, wz), most = mass * 40
        fx += clamp(rush * wx, -most, most)
        fz += clamp(rush * wz, -most, most)
        const lift = mass * G * Math.min(kind.floats, 5) * sunk
        fx += up.x * lift
        fy += up.y * lift - 60 * sunk * Math.min(mass, 20) * 0.2 * thing.vy
        fz += up.z * lift
        wet = sunk
      }
    }
    if (this.pool && Math.hypot(thing.x - 2.4, thing.z) < 1) {
      const sunk = clamp((this.pool.levelAt(thing.x, thing.z) - (thing.y - shape.half[1])) / (2 * shape.half[1]), 0, 1)
      fy += sunk * (mass * G * Math.min(kind.floats, 4) - 6 * mass * thing.vy)
      fx -= sunk * 3 * mass * thing.vx
      fz -= sunk * 3 * mass * thing.vz
    }
    thing.soaked = wet
    felt[0] = fx
    felt[1] = fy
    felt[2] = fz
    if (kind.hung && thing.stowed && !this.ship.launching) this.scour(thing, felt)
    return felt
  }

  staysLashed(thing, dt) {
    const { mass, grip } = thing.kind, f = this.motion.at(thing.x, thing.y, thing.z, this.held), pull = this.push(thing, this.felt)
    const load = Math.hypot(f[0] * mass + pull[0], f[1] * mass + pull[1], f[2] * mass + pull[2]) / grip
    thing.frayed += Math.min(Math.max(load - FRAYS_FROM, 0), MOST_FRAYING) * dt
    return thing.frayed < thing.lashing
  }

  holds(thing, dt) {
    if (thing.kind.hung && thing.stowed) return this.staysLashed(thing, dt)
    const lately = 1 - Math.exp(-dt / LEANED_ON)
    thing.leanX += (thing.pushX / dt - thing.leanX) * lately
    thing.leanY += (thing.pushY / dt - thing.leanY) * lately
    thing.leanZ += (thing.pushZ / dt - thing.leanZ) * lately
    const { kind, shape } = thing, f = this.motion.at(thing.x, thing.y, thing.z, this.held), wind = this.push(thing, this.felt), { mass } = kind
    const x = f[0] * mass + wind[0] + thing.leanX, y = f[1] * mass + wind[1] + thing.leanY, z = f[2] * mass + wind[2] + thing.leanZ, down = -y, across = Math.hypot(x, z), slick = 1 - 0.3 * this.wet
    if (thing.asleep && thing.braced && Math.hypot(x - thing.bracedX, y - thing.bracedY, z - thing.bracedZ) < 0.13 * mass * G + 0.1 * kind.grip) return true
    thing.bracedX = x
    thing.bracedY = y
    thing.bracedZ = z
    if (down + kind.grip < 0) return false
    if (across > kind.friction * slick * Math.max(down, 0) + kind.grip) return false
    return across * shape.tall < (Math.max(down, 0) + kind.grip) * shape.foot * 1.05
  }

  wake(thing, spread = true) {
    if (!thing.asleep) return
    thing.asleep = false
    thing.calm = 0
    if (!spread) return
    for (const n of this.neighbours[thing.n]) {
      const other = this.things[n]
      if (other.asleep && other.stowed && other.y > thing.y) this.wake(other)
    }
  }

  lookAround() {
    for (const a of this.awake) {
      a.near = this.deck.around(a.x, a.y, a.z, a.shape.radius + ROOM)
      a.close = this.things.filter(b => b !== a && !b.afloat && !b.lost && (a.x - b.x) ** 2 + (a.y - b.y) ** 2 + (a.z - b.z) ** 2 < (a.shape.radius + b.shape.radius + ROOM) ** 2)
    }
  }

  gather() {
    const { contacts, deck } = this
    let n = 0, first = 0
    const add = (a, b, x, y, z, nx, ny, nz, depth) => {
      const c = contacts[n] ??= {}
      n++
      c.a = a; c.b = b
      c.rx = x - a.x; c.ry = y - a.y; c.rz = z - a.z
      c.nx = nx; c.ny = ny; c.nz = nz
      c.depth = depth
      const long = Math.abs(ny) > 0.7 ? Math.hypot(ny, nx) : Math.hypot(nx, nz)
      if (Math.abs(ny) > 0.7) { c.tx = ny / long; c.ty = -nx / long; c.tz = 0 } else { c.tx = nz / long; c.ty = 0; c.tz = -nx / long }
      c.ux = ny * c.tz - nz * c.ty; c.uy = nz * c.tx - nx * c.tz; c.uz = nx * c.ty - ny * c.tx
    }
    const few = () => {
      n = this.outermost(first, n)
      first = n
    }
    for (const a of this.awake) {
      const { shape: { points, count }, r } = a, near = a.near
      for (let i = 0; i < count; i++) {
        const px = points[i * 3], py = points[i * 3 + 1], pz = points[i * 3 + 2], x = a.x + r[0] * px + r[1] * py + r[2] * pz, y = a.y + r[3] * px + r[4] * py + r[5] * pz, z = a.z + r[6] * px + r[7] * py + r[8] * pz
        deck.touch(near, x, y, z, a.x, a.y, a.z, (nx, ny, nz, depth) => add(a, null, x, y, z, nx, ny, nz, depth))
      }
      few()
      for (const b of a.close) {
        if ( b.afloat || b.lost || !b.asleep && b.n < a.n) continue
        const reach = a.shape.radius + b.shape.radius, dx = a.x - b.x, dy = a.y - b.y, dz = a.z - b.z
        if (dx * dx + dy * dy + dz * dz > reach * reach) continue
        this.meet(a, b, 1, add)
        this.meet(b, a, -1, add)
        few()
      }
    }
    this.meeting = n
    for (let i = 0; i < n; i++) this.weigh(contacts[i])
  }

  outermost(first, end) {
    const { contacts } = this
    let kept = first
    for (let from = first; from < end;) {
      const { nx, ny, nz } = contacts[from]
      let to = from
      for (let i = from; i < end; i++) {
        const c = contacts[i]
        if (c.nx * nx + c.ny * ny + c.nz * nz < 0.9) continue
        contacts[i] = contacts[to]
        contacts[to++] = c
      }
      if (to - from > 5) {
        EDGES.fill(-Infinity)
        for (let i = from; i < to; i++) {
          const c = contacts[i], t = c.rx * c.tx + c.ry * c.ty + c.rz * c.tz, u = c.rx * c.ux + c.ry * c.uy + c.rz * c.uz
          for (let k = 0; k < 5; k++) {
            const far = k === 4 ? c.depth : (k & 1 ? t : -t) + (k & 2 ? u : -u)
            if (far > EDGES[k]) { EDGES[k] = far; CHOSEN[k] = i }
          }
        }
        CHOSEN.sort()
        for (let k = 0; k < 5; k++) if (!k || CHOSEN[k] !== CHOSEN[k - 1]) this.keep(kept++, CHOSEN[k])
      } else for (let i = from; i < to; i++) this.keep(kept++, i)
      from = to
    }
    return kept
  }

  keep(to, from) {
    const { contacts } = this, c = contacts[from]
    contacts[from] = contacts[to]
    contacts[to] = c
  }

  weigh(c) {
    const { a, b, nx, ny, nz } = c
    if (b) { c.sx = a.x + c.rx - b.x; c.sy = a.y + c.ry - b.y; c.sz = a.z + c.rz - b.z }
    c.normal = c.along = c.aside = 0
    if (b) c.depth -= this.snug.get(this.pair(a, b)) ?? 0
    c.mn = this.heft(c, nx, ny, nz)
    c.mt = this.heft(c, c.tx, c.ty, c.tz)
    c.mu = this.heft(c, c.ux, c.uy, c.uz)
    c.grip = Math.sqrt(a.kind.friction * (b ? b.kind.friction : 0.5)) * (1 - 0.3 * this.wet)
    const toward = this.closing(c, nx, ny, nz), soft = a.kind.floats > 3 || b && b.kind.floats > 3
    c.bounce = toward < -0.8 ? -toward * (soft ? 0.05 : 0.22) : 0
    if (toward < -2 && !soft) this.thump(clamp(-toward * a.kind.mass / 60, 0, 1))
  }

  meet(a, b, sign, add) {
    const { shape: { points, count }, r } = a, s = b.r, { boxes, radius } = b.shape
    for (let i = 0; i < count; i++) {
      const px = points[i * 3], py = points[i * 3 + 1], pz = points[i * 3 + 2], x = a.x + r[0] * px + r[1] * py + r[2] * pz, y = a.y + r[3] * px + r[4] * py + r[5] * pz, z = a.z + r[6] * px + r[7] * py + r[8] * pz
      const dx = x - b.x, dy = y - b.y, dz = z - b.z
      if (dx * dx + dy * dy + dz * dz > radius * radius) continue
      const lx = s[0] * dx + s[3] * dy + s[6] * dz, ly = s[1] * dx + s[4] * dy + s[7] * dz, lz = s[2] * dx + s[5] * dy + s[8] * dz
      for (const { c, h } of boxes) {
        const ex = lx - c[0], ey = ly - c[1], ez = lz - c[2], ix = h[0] - Math.abs(ex), iy = h[1] - Math.abs(ey), iz = h[2] - Math.abs(ez)
        if (ix <= 0 || iy <= 0 || iz <= 0) continue
        const k = ix < iy && ix < iz ? 0 : iy < iz ? 1 : 2, way = (k === 0 ? ex : k === 1 ? ey : ez) < 0 ? -1 : 1, nx = s[k] * way, ny = s[3 + k] * way, nz = s[6 + k] * way, depth = Math.min(ix, iy, iz)
        if (sign > 0) add(a, b, x, y, z, nx, ny, nz, depth)
        else add(b, a, x, y, z, -nx, -ny, -nz, depth)
        break
      }
    }
  }

  heft(c, x, y, z) {
    const { a, b } = c, turned = a.spun(c.ry * z - c.rz * y, c.rz * x - c.rx * z, c.rx * y - c.ry * x, ACROSS)
    let sum = 1 / a.kind.mass + x * (turned[1] * c.rz - turned[2] * c.ry) + y * (turned[2] * c.rx - turned[0] * c.rz) + z * (turned[0] * c.ry - turned[1] * c.rx)
    if (b && !b.asleep) {
      b.spun(c.sy * z - c.sz * y, c.sz * x - c.sx * z, c.sx * y - c.sy * x, ACROSS)
      sum += 1 / b.kind.mass + x * (turned[1] * c.sz - turned[2] * c.sy) + y * (turned[2] * c.sx - turned[0] * c.sz) + z * (turned[0] * c.sy - turned[1] * c.sx)
    }
    return 1 / sum
  }

  closing(c, x, y, z) {
    const { a, b } = c
    let vx = a.vx + a.wy * c.rz - a.wz * c.ry, vy = a.vy + a.wz * c.rx - a.wx * c.rz, vz = a.vz + a.wx * c.ry - a.wy * c.rx
    if (b && !b.asleep) {
      vx -= b.vx + b.wy * c.sz - b.wz * c.sy
      vy -= b.vy + b.wz * c.sx - b.wx * c.sz
      vz -= b.vz + b.wx * c.sy - b.wy * c.sx
    }
    return vx * x + vy * y + vz * z
  }

  strike(c, size, x, y, z) {
    c.a.shove(size * x, size * y, size * z, c.rx, c.ry, c.rz)
    if (!c.b) return
    if (c.b.asleep) {
      c.b.pushX -= size * x
      c.b.pushY -= size * y
      c.b.pushZ -= size * z
    } else c.b.shove(-size * x, -size * y, -size * z, c.sx, c.sy, c.sz)
  }

  solve() {
    const { contacts, meeting } = this
    for (let round = 0; round < ROUNDS; round++) for (let i = 0; i < meeting; i++) {
      const c = contacts[i], wanted = Math.max(c.bounce, Math.min(Math.max(c.depth - SLOP, 0) * 14, 1.6))
      const before = c.normal
      c.normal = Math.max(before + (wanted - this.closing(c, c.nx, c.ny, c.nz)) * c.mn, 0)
      if (c.normal !== before) this.strike(c, c.normal - before, c.nx, c.ny, c.nz)
      const most = c.grip * c.normal, was = c.along, aside = c.aside
      c.along = clamp(was - this.closing(c, c.tx, c.ty, c.tz) * c.mt, -most, most)
      if (c.along !== was) this.strike(c, c.along - was, c.tx, c.ty, c.tz)
      c.aside = clamp(aside - this.closing(c, c.ux, c.uy, c.uz) * c.mu, -most, most)
      if (c.aside !== aside) this.strike(c, c.aside - aside, c.ux, c.uy, c.uz)
    }
  }

  roll(dt) {
    const { motion, felt, held } = this, { spin, spinning } = motion
    for (const thing of this.awake) {
      const { mass } = thing.kind, wind = this.push(thing, felt), f = motion.at(thing.x, thing.y, thing.z, held)
      const cx = 2 * (spin.y * thing.vz - spin.z * thing.vy), cy = 2 * (spin.z * thing.vx - spin.x * thing.vz), cz = 2 * (spin.x * thing.vy - spin.y * thing.vx)
      thing.vx += (f[0] - cx) * dt
      thing.vy += (f[1] - cy) * dt
      thing.vz += (f[2] - cz) * dt
      const arm = 0.22 * thing.shape.half[1], r = thing.r
      thing.shove(wind[0] * dt, wind[1] * dt, wind[2] * dt, r[1] * arm + 0.10 * thing.shape.half[0] * Math.sin(this.time * 3.1 + thing.n), r[4] * arm, r[7] * arm + 0.10 * thing.shape.half[2] * Math.cos(this.time * 2.7 + thing.n))
      thing.wx -= (spinning.x + spin.y * thing.wz - spin.z * thing.wy) * dt
      thing.wy -= (spinning.y + spin.z * thing.wx - spin.x * thing.wz) * dt
      thing.wz -= (spinning.z + spin.x * thing.wy - spin.y * thing.wx) * dt
      const calm = Math.exp(-(thing.kind.floats > 3 ? 1.6 : 0.5) * dt)
      thing.wx *= calm
      thing.wy *= calm
      thing.wz *= calm
    }
    this.gather()
    this.solve()
    for (const thing of this.awake) thing.move(dt)
  }

  settle(dt) {
    for (const thing of this.things) {
      if (thing.afloat || thing.lost) continue
      if (thing.asleep) {
        if (!this.holds(thing, dt)) this.wake(thing)
        thing.pushX = thing.pushY = thing.pushZ = 0
        continue
      }
      thing.stowed = false
      thing.calm = Math.hypot(thing.vx, thing.vy, thing.vz) + 0.3 * Math.hypot(thing.wx, thing.wy, thing.wz) < STILL ? thing.calm + dt : 0
      if (thing.calm > SECONDS_TO_SETTLE && this.supported(thing)) {
        const holds = this.holds(thing, dt)
        if (holds || thing.calm > SECONDS_TO_WEDGE) Object.assign(thing, { asleep: true, braced: !holds, vx: 0, vy: 0, vz: 0, wx: 0, wy: 0, wz: 0, pushX: 0, pushY: 0, pushZ: 0, leanX: 0, leanY: 0, leanZ: 0 })
      }
    }
  }

  supported(thing) {
    for (let i = 0; i < this.meeting; i++) {
      const c = this.contacts[i]
      if (c.a === thing && c.normal > 0 && c.ny > 0.5 || c.b === thing && c.normal > 0 && c.ny < -0.5) return true
    }
    return false
  }

  overboard(thing) {
    const { x, y, z } = thing, { breadth, stern, stem, top, clear, skirt = 0.3, ceiling = Infinity } = this.hull
    if (y > ceiling) return true
    if (Math.abs(z) < breadth(x, clamp(y, -2, top)) + skirt && x > stern - 0.3 && x < stem + 0.4) return y < -3
    return y < 7 || Math.abs(z) > clear || x < stern - 1
  }

  scour(thing, out) {
    const { group, velocity, heave } = this.ship, at = SCRATCH.v.set(thing.x, thing.y, thing.z).applyMatrix4(group.matrixWorld), level = waterHeight(at.x, at.z), rise = (waterHeight(at.x + 0.6, at.z) - level) / 0.6, lean = (waterHeight(at.x, at.z + 0.6) - level) / 0.6
    const sunk = clamp((level - at.y + 0.45) / 0.9, 0, 1), pace = Math.hypot(velocity.x, velocity.y) + 2.5 * Math.hypot(rise, lean) + Math.abs(heave.speed)
    out[0] -= SCOUR * thing.kind.area * sunk * pace * pace
  }

  letGo(thing) {
    const { group, heave } = this.ship, { spin } = this.motion, p = SCRATCH.v, q = SCRATCH.q.setFromRotationMatrix(group.matrixWorld)
    p.set(thing.vx + spin.y * thing.z - spin.z * thing.y, thing.vy + spin.z * thing.x - spin.x * thing.z, thing.vz + spin.x * thing.y - spin.y * thing.x).applyQuaternion(q)
    Object.assign(thing, { vx: p.x, vy: p.y + heave.speed, vz: p.z })
    p.set(thing.wx + spin.x, thing.wy + spin.y, thing.wz + spin.z).applyQuaternion(q)
    Object.assign(thing, { wx: p.x, wy: p.y, wz: p.z })
    p.set(thing.x, thing.y, thing.z).applyMatrix4(group.matrixWorld)
    Object.assign(thing, { x: p.x, y: p.y, z: p.z })
    q.multiply(SPUN.set(thing.qx, thing.qy, thing.qz, thing.qw))
    Object.assign(thing, { qx: q.x, qy: q.y, qz: q.z, qw: q.w, afloat: true, asleep: false, stowed: false, age: 0, wetted: false })
    thing.turn()
  }

  swim(thing, dt, steps) {
    const { velocity } = this.ship, { kind, shape: { half }, r } = thing, { mass } = kind, near = 0.5
    const level = waterHeight(thing.x, thing.z), alongX = (waterHeight(thing.x + near, thing.z) - level) / near, alongZ = (waterHeight(thing.x, thing.z + near) - level) / near
    const depth = level - thing.y
    thing.age += dt * steps
    if (!thing.wetted && depth > -half[1] * 0.3) {
      thing.wetted = true
      this.splash(thing, clamp(Math.hypot(thing.vy, 0.4 * thing.vx, 0.4 * thing.vz) * Math.sqrt(mass) / 22, 0.15, 1.6))
    }
    const floats = kind.floats * Math.max(1 - thing.age / (kind.floats > 3 ? 900 : 420), 0.55)
    for (let step = 0; step < steps; step++) {
      thing.vy -= G * dt
      const wx = WIND.x * weather.wind - velocity.x - thing.vx, wz = WIND.y * weather.wind - velocity.y - thing.vz, exposed = clamp(1 - depth / Math.max(half[1], 0.1), 0.05, 1), sail = Math.min(AIR * kind.area * 0.7 * exposed * Math.hypot(wx, wz, thing.vy) / mass * dt, 0.3)
      thing.vx += wx * sail
      thing.vz += wz * sail
      thing.vy -= thing.vy * sail
      for (let i = 0; i < 8; i++) {
        const lx = i & 1 ? half[0] : -half[0], ly = (i & 2 ? half[1] : -half[1]) * 0.8, lz = i & 4 ? half[2] : -half[2], rx = r[0] * lx + r[1] * ly + r[2] * lz, ry = r[3] * lx + r[4] * ly + r[5] * lz, rz = r[6] * lx + r[7] * ly + r[8] * lz
        const sunk = clamp((level + alongX * rx + alongZ * rz - thing.y - ry) / (0.35 * half[1] + 0.12), 0, 1)
        if (!sunk) continue
        const share = mass / 8, drag = clamp(sunk * dt * (5 + 5 * kind.floats ** 0.5), 0, 0.5) * share, up = share * G * floats * sunk * dt, long = Math.hypot(alongX, 1, alongZ)
        const px = thing.vx + thing.wy * rz - thing.wz * ry, py = thing.vy + thing.wz * rx - thing.wx * rz, pz = thing.vz + thing.wx * ry - thing.wy * rx
        thing.shove(-alongX / long * up - (px + velocity.x) * drag * 0.6, up / long - py * drag, -alongZ / long * up - (pz + velocity.y) * drag * 0.6, rx, ry, rz)
      }
      thing.move(dt)
    }
    const inverse = SCRATCH.v.set(thing.x, thing.y, thing.z).applyMatrix4(this.toShip), wide = this.hull.breadth(inverse.x, clamp(inverse.y, -2.4, this.hull.top - 0.7)) + 0.25
    if (inverse.y < this.hull.top - 0.7 && Math.abs(inverse.z) < wide) {
      inverse.z = (inverse.z < 0 ? -1 : 1) * wide
      inverse.applyMatrix4(this.ship.group.matrixWorld)
      thing.x += (inverse.x - thing.x) * 0.5
      thing.z += (inverse.z - thing.z) * 0.5
    }
    if (depth > SINKS || Math.hypot(thing.x, thing.z) > DRIFTS_AWAY) thing.lost = true
  }

  update(t, dt, flow, wet) {
    this.time = t
    this.flow = flow
    this.wet = wet
    if (dt <= 0) return
    const fresh = !this.motion.known
    this.motion.follow(this.ship, dt)
    if (fresh) for (const thing of this.things) thing.lee = this.leeOf(thing)
    this.toShip = (this.toShip ??= new THREE.Matrix4()).copy(this.ship.group.matrixWorld).invert()
    for (let i = this.turn++ % 12; i < this.things.length; i += 12) if (!this.things[i].afloat) this.things[i].lee = this.leeOf(this.things[i])
    this.settle(dt)
    this.awake = this.things.filter(thing => !thing.asleep && !thing.afloat && !thing.lost)
    this.owed = Math.min(this.owed + dt, MOST_STEPS * STEP)
    const steps = Math.floor(this.owed / STEP)
    this.owed -= steps * STEP
    this.lookAround()
    if (this.awake.length) for (let i = 0; i < steps; i++) this.roll(STEP)
    for (const thing of this.things) if (thing.afloat && !thing.lost) this.swim(thing, STEP, steps)
    for (const thing of this.awake) if (this.overboard(thing)) this.letGo(thing)
  }
}
const SPUN = new THREE.Quaternion()
