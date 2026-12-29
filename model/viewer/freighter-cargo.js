import * as THREE from 'three'
import { BREAK, DECK, FORECASTLE, HATCH, HOUSES, LINES, STOWAGE, breadth } from './freighter-plan.js'
import { Contacts, fixture } from './freighter-collisions.js'
import { DeckMotion } from './loose.js'
import { WIND, waterHeight, weather } from './sea.js'

const { clamp, lerp, smoothstep } = THREE.MathUtils
const { bays, rows: ROWS, long: LONG, wide: WIDE, tall: TALL, across: ACROSS } = STOWAGE
const SHORT = 6.058, AISLE_TOP = HATCH + TALL + 0.1, AISLE_HALF = 16.2
const STEP = 1 / 100, MOST_STEPS = 4, ROUNDS = 10, FASTEST = 32, MOST_LOOSE = 44
const SEAWATER = 1025, GOES_UNDER = 26, OUT_OF_SIGHT = 950, TOPPLED = 0.30, G = 9.81
const NEVER_BELOW = 9.4

const pick = (from, chance) => from[Math.min(Math.floor(chance * from.length), from.length - 1)]

const SHAPES = Object.fromEntries([LONG, SHORT].map(long => [long, { half: [long / 2, TALL / 2 - 0.004, WIDE / 2], radius: Math.hypot(long / 2, TALL / 2, WIDE / 2) }]))

class Box {
  constructor(stack, tier, long, x) {
    Object.assign(this, { stack, tier, long, home: { x, y: HATCH + TALL * (tier + 0.5), z: stack.z }, ...SHAPES[long] })
    this.r = new Float64Array(9)
    this.p = new Float64Array(3)
    this.v = new Float64Array(3)
    this.w = new Float64Array(3)
    this.shift = new Float64Array(3)
    this.twist = new Float64Array(3)
    this.q = new THREE.Quaternion()
    this.stow()
  }

  stow() {
    const { x, y, z } = this.home, laden = Math.random() ** 0.8
    this.mass = this.long > 7 ? lerp(5000, 26000, laden) : lerp(3500, 21000, laden)
    this.p.set([x, y, z])
    this.v.fill(0)
    this.w.fill(0)
    this.q.identity()
    this.turned()
    Object.assign(this, { state: 'stowed', fixed: false, flooded: 0, leak: Math.random() < 0.45 ? lerp(0.012, 0.045, Math.random()) : lerp(0.0008, 0.004, Math.random()), wet: 0, unseen: false, fresh: true })
    const [a, b, c] = this.half
    this.spin = [b * b + c * c, a * a + c * c, a * a + b * b].map(v => 3 / (this.mass * v))
  }

  turned() {
    const { x, y, z, w } = this.q, { r } = this
    r[0] = 1 - 2 * (y * y + z * z); r[1] = 2 * (x * y - z * w); r[2] = 2 * (x * z + y * w)
    r[3] = 2 * (x * y + z * w); r[4] = 1 - 2 * (x * x + z * z); r[5] = 2 * (y * z - x * w)
    r[6] = 2 * (x * z - y * w); r[7] = 2 * (y * z + x * w); r[8] = 1 - 2 * (x * x + y * y)
  }

  move(dt) {
    const { p, v, w } = this, pace = Math.hypot(...v), whirl = Math.hypot(...w)
    if (pace > FASTEST) for (let i = 0; i < 3; i++) v[i] *= FASTEST / pace
    if (whirl > 5) for (let i = 0; i < 3; i++) w[i] *= 5 / whirl
    for (let i = 0; i < 3; i++) p[i] += v[i] * dt
    this.turn(w, dt)
  }

  turn(w, dt) {
    const h = dt / 2, { x, y, z, w: s } = this.q
    this.q.set(x + h * (w[0] * s + w[1] * z - w[2] * y), y + h * (w[1] * s + w[2] * x - w[0] * z), z + h * (w[2] * s + w[0] * y - w[1] * x), s - h * (w[0] * x + w[1] * y + w[2] * z)).normalize()
    this.turned()
  }

  ease(x, y, z, rx, ry, rz) {
    const { shift, twist, mass } = this, turned = this.spun(ry * z - rz * y, rz * x - rx * z, rx * y - ry * x, SPARE)
    shift[0] += x / mass
    shift[1] += y / mass
    shift[2] += z / mass
    for (let i = 0; i < 3; i++) twist[i] += turned[i]
  }

  shifted() {
    const { p, shift, twist } = this
    if (!shift[0] && !shift[1] && !shift[2]) return
    for (let i = 0; i < 3; i++) p[i] += shift[i]
    this.turn(twist, 1)
    shift.fill(0)
    twist.fill(0)
  }

  spun(x, y, z, out) {
    const { r, spin } = this, a = (r[0] * x + r[3] * y + r[6] * z) * spin[0], b = (r[1] * x + r[4] * y + r[7] * z) * spin[1], c = (r[2] * x + r[5] * y + r[8] * z) * spin[2]
    out[0] = r[0] * a + r[1] * b + r[2] * c
    out[1] = r[3] * a + r[4] * b + r[5] * c
    out[2] = r[6] * a + r[7] * b + r[8] * c
    return out
  }

  push(x, y, z, rx, ry, rz) {
    const { v, w, mass } = this, turned = this.spun(ry * z - rz * y, rz * x - rx * z, rx * y - ry * x, SPARE)
    v[0] += x / mass
    v[1] += y / mass
    v[2] += z / mass
    for (let i = 0; i < 3; i++) w[i] += turned[i]
  }

  easeOf(nx, ny, nz, rx, ry, rz) {
    const x = ry * nz - rz * ny, y = rz * nx - rx * nz, z = rx * ny - ry * nx, t = this.spun(x, y, z, SPARE)
    return 1 / this.mass + t[0] * x + t[1] * y + t[2] * z
  }
}
const SPARE = new Float64Array(3), FELT = new Float64Array(3)

const slab = (aft, fore, low, high, port, starboard) => fixture([(fore - aft) / 2, (high - low) / 2, (starboard - port) / 2], (aft + fore) / 2, (low + high) / 2, (port + starboard) / 2)

function plating() {
  const ends = [LINES.stern, -98, -90, -80, -65, -45, 40, 52, 62, 70, 77, BREAK, 89, 94, 98, LINES.stern + LINES.length]
  return ends.slice(1).flatMap((fore, k) => {
    const aft = ends[k], level = aft >= BREAK ? FORECASTLE : DECK, wide = y => (breadth(aft + 0.01, y) + breadth(fore - 0.01, y)) / 2, low = wide(1), high = wide(level)
    return [...low > 0.5 ? [slab(aft, fore, -11, level - 2, -low, low)] : [], ...high > 0.5 ? [slab(aft, fore, 4, level, -high, high)] : []]
  })
}

export class Cargo {
  constructor(ship, { splash, clang }) {
    Object.assign(this, { ship, splash, clang, motion: new DeckMotion(), owed: 0, back: new THREE.Matrix4(), contacts: new Contacts(), changed: true, floating: [] })
    this.stacks = []
    this.boxes = []
    this.bays = bays.map(([x, tiers, rows], bay) => Array.from({ length: ROWS }, (_, row) => {
      const off = row - (ROWS - 1) / 2
      if (Math.abs(off) > (rows - 1) / 2) return null
      const stack = { bay, row, x, z: off * ACROSS, boxes: [], tiers }
      this.stacks.push(stack)
      return stack
    }))
    this.hull = plating()
    this.fittings = [
      ...HOUSES.map(({ x: [aft, fore], half, top }) => slab(aft, fore, DECK - 2, top, -half, half)),
      ...bays.flatMap(([x], k) => k && x - bays[k - 1][0] < 16 ? [slab(bays[k - 1][0] + LONG / 2, x - LONG / 2, DECK - 2, AISLE_TOP, -AISLE_HALF, AISLE_HALF)] : []),
    ]
    this.load()
  }

  load() {
    for (const stack of this.stacks) {
      const uneven = pick([0, 0, 0, 1, 1, 2], Math.random()), count = Math.max(stack.tiers - uneven, 2), halves = Math.random() < 0.14 ? 1 + Math.floor(2 * Math.random()) : 0
      for (let tier = 0; tier < count; tier++) {
        const places = tier < halves ? [-(LONG - SHORT) / 2, (LONG - SHORT) / 2] : [0]
        for (const x of places) {
          const box = new Box(stack, tier, tier < halves ? SHORT : LONG, stack.x + x)
          stack.boxes.push(box)
          this.boxes.push(box)
        }
      }
      stack.stowed = count
    }
    this.restock()
  }

  restock() {
    this.motion.known = false
    for (const stack of this.stacks) {
      Object.assign(stack, { count: stack.stowed, frayed: 0, lean: null, strength: 0.54 + 0.8 * Math.random() ** 1.2 })
      for (const box of stack.boxes) box.stow()
    }
    this.changed = true
    this.owed = 0
    this.floating = []
  }

  neighbour(stack, side) { return this.bays[stack.bay][stack.row + side] }
  topOf(stack) { return HATCH + TALL * stack.count }

  wear(dt) {
    if (weather.force < NEVER_BELOW) return
    const { motion } = this, gale = 0.5 * 0.613 * weather.wind ** 2 * LONG * TALL / 15000, battering = 1 + 0.55 * smoothstep(weather.force, 10.3, 12)
    if (this.boxes.reduce((n, { state }) => n + (state === 'loose' || state === 'leaning'), 0) > MOST_LOOSE) return
    for (const stack of this.stacks) {
      if (stack.count < 3 || stack.lean) continue
      motion.at(stack.x, this.topOf(stack) - TALL, stack.z, FELT)
      const pushed = FELT[2] + gale * Math.sign(motion.blow.z), side = Math.sign(pushed), beside = this.neighbour(stack, side), weakest = clamp(stack.count - 1 - Math.floor(2.2 * Math.random()), 1, stack.count - 1)
      const room = !beside || beside.count <= weakest || beside.lean?.side === side
      const hauled = Math.abs(pushed) + 0.6 * Math.abs(FELT[0]) + 0.45 * Math.max(Math.abs(FELT[1]) - G, 0), strain = battering * hauled / G * (0.45 + 0.13 * stack.count) * (beside && beside.count > 1 ? 1 : 1.12) / stack.strength
      stack.frayed = Math.max(stack.frayed + (strain > 1 ? 0.8 * Math.min(strain - 0.9, 1) : -0.02) * dt, 0)
      if (stack.frayed > 1 && room) this.part(stack, beside?.lean?.side === side ? Math.max(beside.lean.from, 1) : weakest, side)
    }
  }

  part(stack, from, side) {
    const column = stack.boxes.filter(box => box.state === 'stowed' && box.tier >= from)
    stack.lean = { from, side, angle: 0, speed: 0.04, column, tall: TALL * (stack.count - from), base: HATCH + TALL * from }
    stack.count = from
    for (const box of column) Object.assign(box, { state: 'leaning', fixed: true })
    this.changed = true
    this.clang(0.75, [stack.x, stack.lean.base, stack.z])
    for (const beyond of [-1, 1]) {
      const next = this.neighbour(stack, beyond)
      if (next) next.frayed += 0.35 * Math.random()
    }
  }

  topple(stack, dt) {
    const { lean } = stack, { side, base, tall, column } = lean, c = Math.cos(lean.angle), s = Math.sin(lean.angle), up = tall / 2 * c + WIDE / 2 * s, out = tall / 2 * s - WIDE / 2 * c
    this.motion.at(stack.x, base + up, stack.z, FELT)
    lean.speed = Math.max(lean.speed + Math.max((up * FELT[2] * side - out * FELT[1]) * 3 / (tall * tall + WIDE * WIDE), 0.16) * dt, 0.02)
    const ahead = this.neighbour(stack, side)?.lean, next = lean.angle + lean.speed * dt
    lean.angle = ahead?.side === side ? Math.max(Math.min(next, ahead.angle), lean.angle) : next
    const turned = side * lean.angle, cos = Math.cos(turned), sin = Math.sin(turned), hinge = stack.z + side * WIDE / 2
    for (const box of column) {
      const y = box.home.y - base, z = box.home.z - hinge
      box.p[1] = base + y * cos - z * sin
      box.p[2] = hinge + y * sin + z * cos
      box.q.set(Math.sin(turned / 2), 0, 0, Math.cos(turned / 2))
      box.turned()
      box.w[0] = side * lean.speed
      box.v[1] = -(box.p[2] - hinge) * box.w[0]
      box.v[2] = (box.p[1] - base) * box.w[0]
    }
    if (lean.angle < TOPPLED) return
    for (const box of column) {
      Object.assign(box, { state: 'loose', fixed: false })
      box.w[1] += 0.10 * (Math.random() - 0.5)
      box.v[2] += side * 0.25 * box.tier * Math.random()
    }
    stack.lean = null
  }

  piles() {
    const piles = []
    for (const stacks of this.bays) {
      for (const count of new Set(stacks.map(stack => stack?.count ?? 0))) for (let from = 0; count && from < ROWS; from++) {
        let to = from, level = false
        for (; stacks[to]?.count >= count; to++) level ||= stacks[to].count === count
        if (level) piles.push(slab(stacks[from].x - LONG / 2, stacks[from].x + LONG / 2, DECK - 2, HATCH + TALL * count, stacks[from].z - WIDE / 2, stacks[to - 1].z + WIDE / 2))
        from = to
      }
    }
    return piles
  }

  strike(box, fixtures) {
    const { p, radius } = box
    for (const at of fixtures) if (Math.abs(p[0] - at.p[0]) < radius + at.half[0] && Math.abs(p[1] - at.p[1]) < radius + at.half[1] && Math.abs(p[2] - at.p[2]) < radius + at.half[2]) this.contacts.between(box, at)
  }

  alongside() {
    const { group, velocity, heave } = this.ship
    TURN.setFromRotationMatrix(group.matrixWorld).invert()
    return this.floating.flatMap(box => {
      POINT.set(...box.p).applyMatrix4(this.back)
      if (Math.abs(POINT.x) > 115 || Math.abs(POINT.z) > 32) return []
      const near = box.beside ??= { ...fixture(box.half, 0, 0, 0), radius: box.radius, q: new THREE.Quaternion(), v: new Float64Array(3), turned: box.turned }
      near.p.set([POINT.x, POINT.y, POINT.z])
      near.q.copy(TURN).multiply(box.q)
      near.turned()
      POINT.set(box.v[0] - velocity.x, box.v[1] - heave.speed, box.v[2] - velocity.y).applyQuaternion(TURN)
      near.v.set([POINT.x, POINT.y, POINT.z])
      return [near]
    })
  }

  solve(loose, dt) {
    const { contacts } = this, leaning = this.stacks.flatMap(({ lean }) => lean?.column ?? []), near = this.alongside()
    if (this.changed || !this.stood) this.stood = this.piles()
    contacts.clear()
    for (let i = 0; i < loose.length; i++) {
      const box = loose[i]
      for (const fixtures of [this.hull, this.fittings, this.stood, leaning, near]) this.strike(box, fixtures)
      for (let j = i + 1; j < loose.length; j++) contacts.between(box, loose[j])
    }
    contacts.settle(ROUNDS)
    for (const box of loose) box.move(dt)
    contacts.separate(4, 0.5)
  }

  tumble(dt) {
    const loose = this.boxes.filter(({ state }) => state === 'loose')
    this.contacts.hardest = 0
    for (const box of loose) {
      this.motion.at(...box.p, FELT)
      for (let i = 0; i < 3; i++) box.v[i] += FELT[i] * dt
      for (let i = 0; i < 3; i++) box.w[i] *= 1 - 0.12 * dt
    }
    if (loose.length) this.solve(loose, dt)
    if (this.contacts.hardest && (this.quiet ??= 0) <= 0) {
      this.quiet = 0.22 + 0.3 * Math.random()
      this.clang(clamp(this.contacts.hardest / 16, 0.15, 0.8), loose[0].p)
    }
    this.quiet -= dt
    for (const box of loose) this.overboard(box)
  }

  overboard(box) {
    const { p } = box, { group, velocity, heave } = this.ship, clear = Math.abs(p[2]) - breadth(clamp(p[0], LINES.stern + 1, LINES.stern + LINES.length - 1), clamp(p[1], 0, DECK))
    if (clear < 0.6 && Math.abs(p[0]) < 104 || p[1] > DECK + 2) return
    POINT.set(...p).applyMatrix4(group.matrixWorld)
    if (POINT.y > waterHeight(POINT.x, POINT.z, 8) + 1.6) return
    const { spin } = this.motion, [x, y, z] = p
    SPEED.set(box.v[0] + spin.y * z - spin.z * y, box.v[1] + spin.z * x - spin.x * z, box.v[2] + spin.x * y - spin.y * x).transformDirection(group.matrixWorld).multiplyScalar(Math.hypot(box.v[0] + spin.y * z - spin.z * y, box.v[1] + spin.z * x - spin.x * z, box.v[2] + spin.x * y - spin.y * x))
    TURN.setFromRotationMatrix(group.matrixWorld)
    box.p.set([POINT.x, POINT.y, POINT.z])
    box.v.set([SPEED.x + velocity.x, SPEED.y + heave.speed, SPEED.z + velocity.y])
    POINT.set(...box.w).applyQuaternion(TURN)
    box.w.set([POINT.x, POINT.y, POINT.z])
    box.q.premultiply(TURN)
    box.turned()
    box.state = 'adrift'
    this.floating.push(box)
    this.splash(box, Math.abs(box.v[1]))
  }

  wallow(box, dt) {
    const { p, v, w, r, half, mass } = box, volume = 8 * half[0] * half[1] * half[2], share = volume / 12, weight = mass + box.flooded * volume * SEAWATER
    let under = 0
    for (let i = -1; i <= 1; i++) for (let k = -1; k <= 1; k += 2) {
      const X = i * half[0] * 0.8, Z = k * half[2] * 0.6, ax = r[0] * X + r[2] * Z, az = r[6] * X + r[8] * Z, level = waterHeight(p[0] + ax, p[2] + az, 14)
      for (let j = -1; j <= 1; j += 2) {
        const Y = j * half[1] * 0.5, rx = ax + r[1] * Y, ry = r[3] * X + r[4] * Y + r[5] * Z, rz = az + r[7] * Y, deep = clamp((level - p[1] - ry) / 1.3 + 0.5, 0, 1)
        if (!deep) continue
        under += deep / 12
        const vx = v[0] + w[1] * rz - w[2] * ry, vy = v[1] + w[2] * rx - w[0] * rz, vz = v[2] + w[0] * ry - w[1] * rx, pace = Math.hypot(vx, vy, vz), drag = Math.min(SEAWATER * share * deep * (0.55 + 0.42 * pace), 0.3 * mass / 12 / dt)
        box.push((-drag * (vx - 0.02 * WIND.x * weather.wind)) * dt, (SEAWATER * share * G * deep - drag * vy) * dt, (-drag * (vz - 0.02 * WIND.y * weather.wind)) * dt, rx, ry, rz)
      }
    }
    v[1] -= G * weight / mass * dt
    const heavy = mass / weight
    if (under > 0.02) box.flooded = Math.min(box.flooded + box.leak * under * dt, 1.06 - 0.8 * mass / (volume * SEAWATER) + 0.8 * box.leak)
    for (let i = 0; i < 3; i++) w[i] *= 1 - 0.5 * under * dt
    v[1] = clamp(v[1], -FASTEST, 9 * heavy + 3)
  }

  drift(box, dt) {
    const { p } = box, { velocity } = this.ship
    box.move(dt)
    p[0] -= velocity.x * dt
    p[2] -= velocity.y * dt
    if (Math.hypot(p[0], p[2]) > OUT_OF_SIGHT || p[1] < -GOES_UNDER) Object.assign(box, { state: 'gone' })
  }

  sides() {
    const { group, velocity, heave } = this.ship, { spin } = this.motion
    TURN.setFromRotationMatrix(group.matrixWorld)
    TURNING.set(spin.x, spin.y, spin.z).applyQuaternion(TURN)
    this.afloat ??= this.hull.map(({ half }) => ({ ...fixture(half, 0, 0, 0), q: new THREE.Quaternion(), v: new Float64Array(3), w: new Float64Array(3), turned: Box.prototype.turned }))
    this.afloat.forEach((side, k) => {
      POINT.set(...this.hull[k].p).applyMatrix4(group.matrixWorld)
      side.p.set([POINT.x, POINT.y, POINT.z])
      side.q.copy(TURN)
      side.turned()
      side.w.set([TURNING.x, TURNING.y, TURNING.z])
      POINT.sub(group.position)
      side.v.set([velocity.x + TURNING.y * POINT.z - TURNING.z * POINT.y, heave.speed + TURNING.z * POINT.x - TURNING.x * POINT.z, velocity.y + TURNING.x * POINT.y - TURNING.y * POINT.x])
    })
    return this.afloat
  }

  falling() {
    const { group, velocity, heave } = this.ship
    TURN.setFromRotationMatrix(group.matrixWorld)
    return this.boxes.filter(({ state }) => state === 'loose').map(box => {
      const near = box.above ??= { ...fixture(box.half, 0, 0, 0), radius: box.radius, q: new THREE.Quaternion(), v: new Float64Array(3), turned: box.turned }
      POINT.set(...box.p).applyMatrix4(group.matrixWorld)
      near.p.set([POINT.x, POINT.y, POINT.z])
      near.q.copy(TURN).multiply(box.q)
      near.turned()
      POINT.set(...box.v).applyQuaternion(TURN)
      near.v.set([POINT.x + velocity.x, POINT.y + heave.speed, POINT.z + velocity.y])
      return near
    })
  }

  jostle(dt) {
    const { floating, contacts } = this, hull = this.sides(), falling = this.falling()
    contacts.clear()
    for (let i = 0; i < floating.length; i++) {
      const box = floating[i]
      if (Math.abs(box.p[0]) < 130 && Math.abs(box.p[2]) < 130) for (const other of [...hull, ...falling]) contacts.between(box, other)
      for (let j = i + 1; j < floating.length; j++) contacts.between(box, floating[j])
    }
    contacts.settle(8)
    for (const box of floating) this.drift(box, dt)
    contacts.separate(6, 0.6)
  }

  advance(dt) {
    this.owed = Math.min(this.owed + dt, MOST_STEPS * STEP)
    this.motion.follow(this.ship, Math.max(dt, 1e-3))
    this.wear(dt)
    this.back.copy(this.ship.group.matrixWorld).invert()
    while (this.owed >= STEP) {
      this.owed -= STEP
      for (const stack of this.stacks) if (stack.lean) this.topple(stack, STEP)
      this.tumble(STEP)
    }
    this.floating = this.boxes.filter(({ state }) => state === 'adrift')
    const whole = Math.max(Math.ceil(dt / 0.017), 1)
    for (let i = 0; i < whole && this.floating.length; i++) {
      for (const box of this.floating) this.wallow(box, dt / whole)
      for (let part = 0; part < 2; part++) this.jostle(dt / whole / 2)
    }
  }

  get lost() { return this.boxes.filter(({ state }) => state === 'adrift' || state === 'gone').length }
}
const POINT = new THREE.Vector3(), SPEED = new THREE.Vector3(), TURNING = new THREE.Vector3(), TURN = new THREE.Quaternion()
