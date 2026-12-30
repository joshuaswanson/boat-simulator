import * as THREE from 'three'
import { BOAT_BERTH, CABIN_DECK, CAR_DECK, CASING, LANES, RAMP, SKIN, STEM, STERN, UPPER_DECK, WING_END, breadth, sheerAt } from './ferry-plan.js'
import { DeckMotion } from './loose.js'
import { seenHeight, weather } from './sea.js'
import { rainfall } from './weather.js'

const { clamp, damp, lerp, smoothstep } = THREE.MathUtils
const STEP = 1 / 90, MOST_STEPS = 4, ROUNDS = 6, G = 9.81
const HOLDS = { dry: 0.62, wet: 0.44 }, SLIPS = 0.8, ROLLS = 0.62, RUBS = 0.30
const SWAY = { stiffness: 62, damping: 3.4, across: 0.085, along: 0.045, heave: 0.05 }
const FLOATS_IN = [0.30, 0.85], CARRIED = 1.2
const HANGS_OVER = 0.6, OUT_OF_SIGHT = 520, GOES_UNDER = 30, SECONDS_AFLOAT = 22

/** long, wide, tall in metres; the mass in tonnes; `high` keeps to the lanes in the middle; `works` are mostly white; `furnished` have seats to see through the glass */
export const KINDS = {
  sedan: { long: 4.62, wide: 1.80, tall: 1.47, mass: 1.45, share: 0.12, furnished: true },
  hatchback: { long: 4.04, wide: 1.72, tall: 1.52, mass: 1.2, share: 0.09, furnished: true },
  crossover: { long: 4.40, wide: 1.82, tall: 1.65, mass: 1.65, share: 0.18, furnished: true },
  suv: { long: 5.10, wide: 1.98, tall: 1.92, mass: 2.4, share: 0.11 },
  wagon: { long: 4.55, wide: 1.76, tall: 1.50, mass: 1.5, share: 0.09, furnished: true },
  saloon: { long: 4.75, wide: 1.80, tall: 1.46, mass: 1.55, share: 0.05 },
  liftback: { long: 4.45, wide: 1.76, tall: 1.52, mass: 1.35, share: 0.07 },
  compact: { long: 4.05, wide: 1.72, tall: 1.63, mass: 1.2, share: 0.05 },
  estate: { long: 4.80, wide: 1.84, tall: 1.51, mass: 1.6, share: 0.04 },
  minivan: { long: 5.05, wide: 1.90, tall: 1.93, mass: 2.0, share: 0.09 },
  pickup: { long: 5.55, wide: 1.96, tall: 1.82, mass: 2.4, share: 0.10 },
  oldpickup: { long: 5.02, wide: 1.72, tall: 1.72, mass: 1.6, share: 0.03, furnished: true },
  van: { long: 5.90, wide: 1.99, tall: 2.52, mass: 2.9, share: 0.05, high: true, works: true, furnished: true },
  truck: { long: 6.35, wide: 2.34, tall: 2.81, mass: 5.2, share: 0.04, high: true, works: true, furnished: true },
}

const onRamp = (x, z) => {
  const side = -Math.sign(z), along = x * side, across = Math.abs(z)
  return across < RAMP.outer + 0.05 && along > RAMP.head && along < RAMP.foot
}
const rampLevel = (x, z) => lerp(UPPER_DECK, CAR_DECK, clamp((-Math.sign(z) * x - RAMP.head) / (RAMP.foot - RAMP.head), 0, 1))
const wall = (x0, x1, z0, z1) => ({ fixed: true, x: (x0 + x1) / 2, z: (z0 + z1) / 2, hx: Math.abs(x1 - x0) / 2, hz: Math.abs(z1 - z0) / 2, c: 1, s: 0, vx: 0, vz: 0, w: 0 })

function fittings() {
  const lower = [], upper = []
  for (const z of [-1, 1]) {
    const way = -z
    for (const deck of [lower, upper]) deck.push(wall(-CASING.end, CASING.end, z * CASING.inner, z * CASING.outer), wall(way * BOAT_BERTH.from, way * BOAT_BERTH.to, z * (breadth(42, CAR_DECK) - BOAT_BERTH.deep), z * 15))
    lower.push({ ...wall(way * RAMP.head, way * RAMP.foot, z * RAMP.inner, z * RAMP.outer), ramp: true })
    for (const x of [-52.6, -48.6, 48.6, 52.6]) lower.push(wall(x - 0.1, x + 0.1, z * 6.85, z * 7.05))
    for (const x of [-1, 1]) for (const at of [59.0, 62.6]) lower.push(wall(x * (at - 0.65), x * (at + 0.65), z * (breadth(at, CAR_DECK) - 1.2), z * (breadth(at, CAR_DECK) - 0.7)))
    upper.push(wall(way * (RAMP.head - 0.05), way * RAMP.foot, z * (RAMP.outer + 0.02), z * (RAMP.outer + 0.09)), wall(way * RAMP.foot, way * (RAMP.foot + 0.12), z * CASING.outer, z * RAMP.outer))
    for (const x of [-1, 1]) upper.push(wall(x * (WING_END - 0.12), x * (WING_END + 2), z * CASING.outer, z * 15))
  }
  return [lower, upper]
}

function choose(high) {
  const allowed = Object.entries(KINDS).filter(([, kind]) => high || !kind.high)
  let left = Math.random() * allowed.reduce((sum, [, { share }]) => sum + share, 0)
  return allowed.find(([, { share }]) => (left -= share) < 0)?.[0] ?? 'suv'
}

export class Cars {
  constructor(ship, flow, { splash, clang }) {
    Object.assign(this, { ship, flow, splash, clang, motion: new DeckMotion(), back: new THREE.Matrix4(), across: 0, along: 0, owed: 0, hardest: 0, contacts: [], used: 0 })
    this.fittings = fittings()
    this.all = LANES.flatMap(({ y, level, from, to, gaps }) => {
      const lane = [], high = Math.abs(y) < 5, open = Math.abs(from) > 56
      let x = from + (open ? 1.5 * Math.random() : 0.2)
      while (x < to) {
        const name = choose(high), kind = KINDS[name], gap = gaps.find(([a, b]) => x + kind.long > a && x < b)
        if (gap) { x = gap[1]; continue }
        if (x + kind.long > to) break
        if (Math.random() > 0.05) lane.push(new Car(name, x + kind.long / 2, level, -y))
        x += kind.long + 0.35 + 0.35 * Math.random()
      }
      return lane
    })
    this.restock()
  }

  restock() {
    this.motion.known = false
    this.owed = this.across = this.along = 0
    for (const car of this.all) car.park()
  }

  advance(t, dt) {
    const { ship, motion } = this
    motion.follow(ship, dt)
    this.back.copy(ship.group.matrixWorld).invert()
    this.owed = Math.min(this.owed + dt, MOST_STEPS * STEP)
    this.hardest = 0
    const slick = clamp(Math.max(rainfall(), smoothstep(weather.force, 5, 8)), 0, 1)
    this.holds = lerp(HOLDS.dry, HOLDS.wet, slick)
    for (; this.owed >= STEP; this.owed -= STEP) this.move(STEP)
    if (this.hardest > 0.7) this.clang(clamp(this.hardest / 9, 0.05, 0.7))
    this.across = this.along = 0
    for (const car of this.all) {
      if (car.state === 'aboard') {
        this.across += car.mass * car.z
        this.along += car.mass * car.x
      } else if (car.state === 'overboard') this.sink(car, dt)
    }
  }

  move(dt) {
    const levels = [[], []]
    for (const car of this.all) if (car.state === 'aboard') {
      this.feel(car, dt)
      levels[car.upper ? 1 : 0].push(car)
    }
    this.used = 0
    levels.forEach((cars, level) => {
      cars.sort((a, b) => a.x - b.x)
      cars.forEach((car, i) => {
        if (car.idle) for (let j = i + 1; j < cars.length && cars[j].x - car.x < 8; j++) { if (!cars[j].idle) this.meet(car, cars[j]) }
        else {
          for (let j = i + 1; j < cars.length && cars[j].x - car.x < 8; j++) this.meet(car, cars[j])
          for (const at of this.fittings[level]) if (!(at.ramp && car.climbing)) this.meet(car, at)
          this.meetSides(car)
        }
      })
    })
    this.settle()
    for (const car of this.all) if (car.state === 'aboard') this.carryOn(car, dt)
  }

  waterAt(car) {
    const { flow } = this
    if (car.upper) return -1
    const column = Math.round((car.x - STERN - flow.start) / flow.cell), row = Math.round(car.z / flow.cell) + (flow.rows - 1) / 2, i = row * flow.columns + column
    return column < 0 || column >= flow.columns || row < 0 || row >= flow.rows || flow.open[i] ? -1 : i
  }

  feel(car, dt) {
    const { flow } = this, felt = this.motion.at(car.x, car.level + 0.6, car.z, FELT)
    let [ax, ay, az] = felt
    if (car.climbing) ax += -Math.sign(car.z) * G * (UPPER_DECK - CAR_DECK) / (RAMP.foot - RAMP.head)
    if (car.hop > 0 || ay > 0) {
      car.hopping += ay * dt
      car.hop = Math.min(car.hop + car.hopping * dt, Math.max(car.headroom, 0))
      if (car.hop <= 0) {
        car.heaving += car.hopping
        car.hop = car.hopping = 0
      }
    }
    let load = car.hop > 0 ? 0 : Math.max(-ay, 0)
    const wet = this.waterAt(car)
    if (wet >= 0 && flow.depth[wet] > 0.05) {
      const deep = flow.depth[wet], rx = flow.u[wet] - car.vx, rz = flow.v[wet] - car.vz, pull = Math.min(CARRIED * Math.min(deep, 1.2) * Math.hypot(rx, rz) * dt, 0.5)
      load *= 1 - 0.96 * smoothstep(deep, ...FLOATS_IN)
      ax += rx * pull / dt
      az += rz * pull / dt
    }
    const along = ax * car.c - az * car.s, across = ax * car.s + az * car.c, holds = this.holds * load * car.grip
    car.pushed = Math.hypot(along / ROLLS, across)
    this.tip(car, across, load, dt)
    this.sway(car, clamp(along, -holds, holds), clamp(across, -holds, holds), ay, dt)
    if (!car.moving && car.pushed < holds) {
      car.idle = true
      return
    }
    car.idle = false
    car.moving = true
    car.vx += ax * dt
    car.vz += az * dt
    const pace = Math.hypot(car.vx, car.vz), headlong = pace > 1e-4 ? Math.abs(car.vx * car.c - car.vz * car.s) / pace : 0, drag = SLIPS * holds * lerp(1, ROLLS, headlong) * dt
    const left = pace > drag ? 1 - drag / pace : 0
    car.vx *= left
    car.vz *= left
    const slew = drag * 1.1 / car.hx
    car.w = Math.abs(car.w) > slew ? car.w - Math.sign(car.w) * slew : 0
    if (!left && !car.w) car.moving = false
  }

  sway(car, along, across, ay, dt) {
    const { stiffness: k, damping: c } = SWAY
    car.rolling += (k * (across / G * SWAY.across * car.soft - car.roll) - c * car.rolling) * dt
    car.pitching += (k * (along / G * SWAY.along * car.soft - car.pitch) - c * car.pitching) * dt
    car.heaving += (k * 1.6 * (clamp((ay + G) / G, -1.2, 1) * SWAY.heave - car.heave) - 1.3 * c * car.heaving) * dt
    car.roll = clamp(car.roll + car.rolling * dt, -0.13, 0.13)
    car.pitch = clamp(car.pitch + car.pitching * dt, -0.07, 0.07)
    car.heave = clamp(car.heave + car.heaving * dt, -0.10, 0.09)
  }

  /** a tall vehicle goes over on its outer wheels when the sideways pull outweighs its stance */
  tip(car, across, load, dt) {
    const half = car.hz * 0.84, high = car.tall * 0.46, angle = Math.abs(car.tipped)
    if (!car.tipped && Math.abs(across) * high < load * half) return
    const side = car.tipped ? Math.sign(car.tipped) : Math.sign(across), c = Math.cos(angle), s = Math.sin(angle)
    const turning = (side * across * (high * c + half * s) - load * (half * c - high * s)) / (high * high + half * half) * 0.75
    const speed = side * car.tipping + turning * dt, reach = this.leansOn(car, side)
    let next = angle + speed * dt
    car.tipping = side * speed
    if (next > reach) {
      if (speed > 0.6) this.hardest = Math.max(this.hardest, 2 * speed)
      next = reach
      car.tipping *= -0.15
    }
    if (next <= 0) car.tipping = next = 0
    car.tipped = side * next
  }

  leansOn(car, side) {
    const top = Math.PI / 2
    let reach = top
    for (const other of this.all) {
      if (other === car || other.state !== 'aboard' || other.upper !== car.upper || Math.abs(other.x - car.x) > car.hx + other.hx - 0.4) continue
      const room = side * (other.z - car.z) - car.hz - other.hz
      if (room > -0.4 && room < car.tall) reach = Math.min(reach, Math.atan2(Math.max(room, 0.02), Math.min(other.tall, car.tall)))
    }
    const wall_ = Math.abs(car.x) < CASING.end && Math.abs(car.z) < CASING.inner ? CASING.inner : breadth(car.x, CAR_DECK) - SKIN, room = wall_ - side * car.z - car.hz
    return Math.min(reach, room < car.tall ? Math.asin(clamp(room / car.tall, 0.01, 1)) : top)
  }

  meet(a, b) {
    const dx = b.x - a.x, dz = b.z - a.z, reach = Math.hypot(a.hx, a.hz) + Math.hypot(b.hx, b.hz)
    if (Math.abs(dx) > a.hx + b.hx + 3 || dx * dx + dz * dz > reach * reach) return
    let least = Infinity, nx = 0, nz = 0
    for (const [ux, uz] of [[a.c, -a.s], [a.s, a.c], [b.c, -b.s], [b.s, b.c]]) {
      const apart = dx * ux + dz * uz, room = a.hx * Math.abs(a.c * ux - a.s * uz) + a.hz * Math.abs(a.s * ux + a.c * uz) + b.hx * Math.abs(b.c * ux - b.s * uz) + b.hz * Math.abs(b.s * ux + b.c * uz) - Math.abs(apart)
      if (room <= 0) return
      if (room < least) { least = room; const way = apart < 0 ? -1 : 1; nx = ux * way; nz = uz * way }
    }
    let met = 0
    for (const [one, other] of [[a, b], [b, a]]) for (const [i, j] of CORNERS) {
      const x = one.x + one.c * one.hx * i + one.s * one.hz * j, z = one.z - one.s * one.hx * i + one.c * one.hz * j, rx = x - other.x, rz = z - other.z
      if (Math.abs(rx * other.c - rz * other.s) > other.hx + 0.02 || Math.abs(rx * other.s + rz * other.c) > other.hz + 0.02) continue
      this.contact(a, b, x, z, nx, nz, least)
      met++
    }
    if (!met) this.contact(a, b, (a.x + b.x) / 2, (a.z + b.z) / 2, nx, nz, least)
  }

  meetSides(car) {
    for (const [i, j] of CORNERS) {
      const x = car.x + car.c * car.hx * i + car.s * car.hz * j, z = car.z - car.s * car.hx * i + car.c * car.hz * j
      if (sheerAt(x) < CAR_DECK + 0.45) continue
      const side = Math.sign(z), over = Math.abs(z) - (breadth(x, CAR_DECK + 0.5) - SKIN - 0.12)
      if (over > 0) this.contact(car, SIDE, x, z, 0, side, over)
    }
  }

  contact(a, b, x, z, nx, nz, depth) {
    const at = this.contacts[this.used++] ??= {}, ax = x - a.x, az = z - a.z, bx = b.fixed ? 0 : x - b.x, bz = b.fixed ? 0 : z - b.z
    Object.assign(at, { a, b, nx, nz, depth, ax, az, bx, bz, pushed: 0, rubbed: 0 })
    const weigh = (ux, uz) => 1 / (ease(a, ax, az, ux, uz) + ease(b, bx, bz, ux, uz))
    at.weigh = weigh(nx, nz)
    at.weighAlong = weigh(-nz, nx)
    const closing = closingAt(at, nx, nz)
    at.bounce = closing > 0.8 ? 0.18 * closing : 0
    if (closing > 0.5) {
      this.hardest = Math.max(this.hardest, closing)
      for (const car of [a, b]) if (!car.fixed) car.jolt(nx * closing * (car === a ? -1 : 1), nz * closing * (car === a ? -1 : 1))
    }
    if (closing > 0.03 || depth > 0.03) for (const car of [a, b]) if (!car.fixed) { car.moving = true; car.idle = false }
  }

  settle() {
    for (let round = 0; round < ROUNDS; round++) for (let i = 0; i < this.used; i++) {
      const at = this.contacts[round & 1 ? this.used - 1 - i : i], { nx, nz } = at
      const pushed = Math.max(at.pushed + (closingAt(at, nx, nz) + at.bounce) * at.weigh, 0)
      shove(at, nx, nz, pushed - at.pushed)
      at.pushed = pushed
      const most = RUBS * pushed, rubbed = clamp(at.rubbed + closingAt(at, -nz, nx) * at.weighAlong, -most, most)
      shove(at, -nz, nx, rubbed - at.rubbed)
      at.rubbed = rubbed
    }
    for (let i = 0; i < this.used; i++) {
      const { a, b, nx, nz, depth, weigh } = this.contacts[i], by = 0.22 * Math.max(depth - 0.01, 0) * weigh
      a.x -= nx * by / a.mass
      a.z -= nz * by / a.mass
      if (b.fixed) continue
      b.x += nx * by / b.mass
      b.z += nz * by / b.mass
    }
  }

  carryOn(car, dt) {
    if (car.moving) {
      car.x += car.vx * dt
      car.z += car.vz * dt
      car.turn(car.w * dt)
      if (car.upper) {
        car.climbing = onRamp(car.x, car.z)
        car.level = car.climbing ? rampLevel(car.x, car.z) : UPPER_DECK
        if (car.climbing && car.level < CAR_DECK + 0.4) car.upper = false
      } else if (car.climbing) {
        car.climbing = onRamp(car.x, car.z)
        car.level = car.climbing ? rampLevel(car.x, car.z) : CAR_DECK
      }
    }
    if (car.x > STEM - HANGS_OVER || car.x < STERN + HANGS_OVER || Math.abs(car.x) > 66 && Math.abs(car.z) > breadth(car.x, CAR_DECK)) this.goOver(car)
  }

  goOver(car) {
    const { ship } = this, { group } = ship
    car.pose(BODY)
    BODY.premultiply(group.matrixWorld).decompose(car.p, car.q, SCRATCH.scale)
    car.v.set(car.vx, 0, car.vz).applyQuaternion(SCRATCH.q.setFromRotationMatrix(group.matrixWorld))
    car.v.x += ship.velocity.x
    car.v.y += ship.heave.speed + ship.pitch.speed * car.x
    car.v.z += ship.velocity.y
    Object.assign(car, { state: 'overboard', flooded: 0, wet: false, nose: Math.sign(car.x) * (car.c > 0 ? 1 : -1) })
  }

  sink(car, dt) {
    const { ship } = this, level = seenHeight(car.p.x, car.p.z), under = clamp((level - car.p.y) / car.tall + 0.35, 0, 1)
    if (under && !car.wet) {
      car.wet = true
      this.splash(car.p, clamp(-car.v.y / 7, 0.5, 1.3))
    }
    car.flooded = Math.min(car.flooded + (car.wet ? dt / SECONDS_AFLOAT : 0), 1)
    car.v.y += G * (under * lerp(1.9, 0.72, car.flooded) - 1) * dt
    const slows = Math.exp(-(under ? 1.6 : 0.02) * dt)
    car.v.x *= slows
    car.v.z *= slows
    car.v.y *= Math.exp(-(under ? 1.9 : 0.02) * dt)
    car.p.x += (car.v.x - ship.velocity.x) * dt
    car.p.y += car.v.y * dt
    car.p.z += (car.v.z - ship.velocity.y) * dt
    SCRATCH.e.setFromQuaternion(car.q, 'YZX')
    SCRATCH.e.z = damp(SCRATCH.e.z, car.wet ? -lerp(0.16, 1.15, car.flooded) : -0.9 * car.nose, car.wet ? 0.9 : 1.1, dt)
    SCRATCH.e.x = damp(SCRATCH.e.x, 0.12 * Math.sin(car.flooded * 40 + car.seed * 9), 0.8, dt)
    car.q.setFromEuler(SCRATCH.e)
    if (car.p.y < level - GOES_UNDER || Math.hypot(car.p.x, car.p.z) > OUT_OF_SIGHT) car.state = 'gone'
  }
}

const CORNERS = [[1, 1], [1, -1], [-1, 1], [-1, -1]], FELT = new Float64Array(3), BODY = new THREE.Matrix4(), TURN = new THREE.Matrix4()
const SCRATCH = { q: new THREE.Quaternion(), e: new THREE.Euler(0, 0, 0, 'YZX'), scale: new THREE.Vector3() }
const SIDE = { fixed: true, vx: 0, vz: 0, w: 0 }

const ease = (car, rx, rz, nx, nz) => car.fixed ? 0 : 1 / car.mass + (rz * nx - rx * nz) ** 2 / car.inertia
const closingAt = ({ a, b, ax, az, bx, bz }, nx, nz) => (a.vx + a.w * az - b.vx - b.w * bz) * nx + (a.vz - a.w * ax - b.vz + b.w * bx) * nz

function shove({ a, b, ax, az, bx, bz }, nx, nz, size) {
  if (!a.fixed) a.push(-nx * size, -nz * size, ax, az)
  if (!b.fixed) b.push(nx * size, nz * size, bx, bz)
}

class Car {
  constructor(kind, x, level, z) {
    const { long, wide, tall, mass } = KINDS[kind]
    Object.assign(this, { kind, tall, hx: long / 2, hz: wide / 2, seed: Math.random(), home: { x, z: z + 0.16 * (Math.random() - 0.5), level, yaw: 0.022 * (Math.random() - 0.5) } })
    this.mass = mass * (0.92 + 0.25 * Math.random())
    this.soft = lerp(0.8, 1.25, Math.random()) * (tall > 2 ? 0.8 : 1)
    this.inertia = this.mass * (long * long + wide * wide) / 12
    this.headroom = (level > CAR_DECK ? CABIN_DECK - 0.5 - level : Math.abs(z) > CASING.outer ? 2.4 : CABIN_DECK - 0.5 - level) - tall
    this.p = new THREE.Vector3()
    this.v = new THREE.Vector3()
    this.q = new THREE.Quaternion()
    this.park()
  }

  park() {
    const { x, z, level, yaw } = this.home
    Object.assign(this, { x, z, level, upper: level > CAR_DECK, climbing: false, vx: 0, vz: 0, w: 0, yaw, roll: 0, rolling: 0, pitch: 0, pitching: 0, heave: 0, heaving: 0, hop: 0, hopping: 0, tipped: 0, tipping: 0, state: 'aboard', moving: false, idle: true, grip: 0.86 + 0.32 * Math.random() })
    this.turn(0)
  }

  turn(by) {
    this.yaw += by
    this.c = Math.cos(this.yaw)
    this.s = Math.sin(this.yaw)
  }

  push(x, z, rx, rz) {
    this.vx += x / this.mass
    this.vz += z / this.mass
    this.w += (rz * x - rx * z) / this.inertia
  }

  jolt(x, z) {
    this.rolling = clamp(this.rolling + 0.10 * (x * this.s + z * this.c), -1.2, 1.2)
    this.pitching = clamp(this.pitching + 0.05 * (x * this.c - z * this.s), -0.7, 0.7)
  }

  /** where the wheels stand, in the ship's frame */
  pose(out) {
    const { x, z, level, hop, yaw, tipped } = this
    out.makeRotationY(yaw).setPosition(x, level + hop, z)
    if (this.climbing) out.multiply(TURN.makeRotationZ(Math.sign(z) * Math.atan((UPPER_DECK - CAR_DECK) / (RAMP.foot - RAMP.head))))
    if (!tipped) return out
    const hinge = Math.sign(tipped) * this.hz * 0.84
    return out.multiply(TURN.makeTranslation(0, 0, hinge)).multiply(TURN.makeRotationX(tipped)).multiply(TURN.makeTranslation(0, 0, -hinge))
  }
}
