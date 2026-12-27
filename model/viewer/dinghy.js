import * as THREE from 'three'
import { advanceBreaker, breaker, breakerAt } from './breaker.js'
import { LENGTH, MIDDLE, ROWLOCK, beamAt, floorAt, railAt } from './clinker.js'
import { TRAIL, WIND, advanceSea, waterFlow, waterHeight, weather } from './sea.js'

const { clamp, damp, lerp, smoothstep } = THREE.MathUtils
const G = 9.81, WATER = 1025, AIR = 1.22
const MASS = 210, INERTIA = new THREE.Vector3(26, 105, 99), HEART = 0.27
const TIMBER_VOLUME = 0.155
const STEP = 1 / 120
const STROKE = 2.5, DRIVE = 0.42, PULL = 62, BLADE_LEVER = 1.15
const GRIP = new THREE.Vector3(250, 900, 620), SKIN = new THREE.Vector3(100, 420, 120)
const WINDAGE = 0.95
const BREAKER_PACE = 10.5
const CELL = 0.36, SPAN = 4
const RAIL_POINTS = 11
const BAILING = 0.016
const HARD_KNOCK = 9
const TOSSES_PER_SECOND = 0.62
const ENDURANCE = 36
const SECONDS_TO_FOUNDER = 6, SEA_FLOOR = 14
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a))

function volumeOf() {
  const cells = [], nx = 11, nz = 7, ny = 4
  for (let i = 0; i < nx; i++) for (let k = 0; k < nz; k++) {
    const x = LENGTH * (i + 0.5) / nx, half = beamAt(x), z = half * (2 * (k + 0.5) / nz - 1), low = floorAt(x, z), high = railAt(x)
    for (let j = 0; j < ny; j++) if (high > low) cells.push({ x: x - MIDDLE, y: lerp(low, high, (j + 0.5) / ny), z, tall: (high - low) / ny, volume: LENGTH / nx * 2 * half / nz * (high - low) / ny })
  }
  return cells
}
const CELLS = volumeOf(), CAPACITY = CELLS.reduce((sum, c) => sum + c.volume, 0)
const RAIL = [-1, 1].flatMap(side => Array.from({ length: RAIL_POINTS }, (_, i) => {
  const x = LENGTH * (i + 0.5) / RAIL_POINTS
  return new THREE.Vector3(x - MIDDLE, railAt(x), side * beamAt(x))
}))

export class Dinghy {
  constructor(velocity) {
    this.velocity = velocity
    this.group = new THREE.Group()
    this.group.rotation.order = 'YZX'
    this.group.matrixAutoUpdate = false
    this.trail = Array.from({ length: TRAIL }, () => new THREE.Vector4(0, 0, 60, 0))
    this.roll = { value: 0, speed: 0 }
    Object.assign(this, { tack: 1, side: 1, ease: 0, flog: 0, wild: 0, blast: 0, struck: 0, broadside: 0, slap: 0, rudder: 0 })
    this.heading = 0
    this.levels = new Float32Array((SPAN * 2 + 1) ** 2)
    this.flow = new THREE.Vector3()
    this.pool = { slope: new THREE.Vector2(), speed: new THREE.Vector2(), level: 0 }
    this.renew()
  }

  renew() {
    this.turn = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), this.heading)
    this.spin = new THREE.Vector3()
    this.motion = new THREE.Vector3()
    this.y = this.y === undefined ? 0.2 : waterHeight(0, 0) + 0.2
    this.volume = this.knock = this.damage = this.shipped = this.clock = this.buried = this.speed = this.over = 0
    this.leaks = this.rise = this.taken = 0
    this.levels.fill(waterHeight(0, 0, 2))
    this.intact = 1
    this.phase = this.sinking = this.depth = 0
    this.oars = [-1, 1].map(side => ({ side, phase: 0, backing: 0, effort: 0, wet: false, lost: false, power: 0 }))
    this.fresh = 1.5
    this.mass = MASS
    this.timber = TIMBER_VOLUME
    this.rest = 0
    this.holdCourse()
  }

  get swamped() { return smoothstep(this.volume / CAPACITY, 0.72, 0.9) }

  get splashing() {
    const lively = (1 - smoothstep(this.depth, 0.2, 0.6)) * (1 - smoothstep(this.volume / CAPACITY, 0.12, 0.45))
    return this.intact > 0.5 && !this.sinking ? lively * Math.max(this.knock, this.slap * 0.8) : 0
  }

  get sunk() { return this.sinking > 0 && this.depth > 2 }

  get cruise() { return lerp(0.36, 1, smoothstep(weather.force, 3, 5)) }

  get surface() { return this.levels[this.levels.length >> 1] }

  holdCourse() { this.course = this.heading }

  autopilot() {
    const upwind = Math.atan2(WIND.y, -WIND.x), wanted = lerp(0, 1, smoothstep(weather.force, 3, 4)) > 0.5 ? upwind : this.course
    return clamp(wrap(wanted - this.heading) * 1.5 - this.spin.y * 1.6, -1, 1)
  }

  sound(dt) {
    const middle = this.levels.length >> 1, last = this.levels[middle]
    const n = SPAN * 2 + 1
    for (let j = 0, o = 0; j < n; j++) for (let i = 0; i < n; i++, o++) this.levels[o] = waterHeight((i - SPAN) * CELL, (j - SPAN) * CELL, 2)
    waterFlow(0, 0, this.flow)
    this.rise = damp(this.rise, clamp((this.levels[middle] - last) / dt, -9, 9), 14, dt)
    this.flow.y = this.rise
    this.depth = Math.max(this.levels[middle] - this.y, 0)
    const b = breaker, ahead = -b.x * b.dx - b.z * b.dz, tumbling = b.height > 0.05 ? breakerAt(0, 0) / Math.max(b.height, 0.05) * smoothstep(ahead / b.front, -0.6, 0.1) * smoothstep(b.height, 0.6, 2.5) : 0
    this.tumbling = tumbling
    this.flow.x += b.dx * BREAKER_PACE * 0.95 * tumbling
    this.flow.z += b.dz * BREAKER_PACE * 0.95 * tumbling
    this.flow.multiplyScalar(Math.exp(-0.6 * Math.max(this.depth - 0.5, 0)))
  }

  levelAt(x, z) {
    const n = SPAN * 2 + 1, u = clamp(x / CELL + SPAN, 0, n - 1.001), v = clamp(z / CELL + SPAN, 0, n - 1.001), i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, o = j * n + i, h = this.levels
    return (h[o] * (1 - a) + h[o + 1] * a) * (1 - b) + (h[o + n] * (1 - a) + h[o + n + 1] * a) * b
  }

  fillTo(up) {
    const { slope } = this.pool, n = POOL.set(-slope.x, 1, -slope.y).normalize()
    if (up.y < 0.15) n.copy(up)
    let low = -1.2, high = 1.6
    for (let pass = 0; pass < 14; pass++) {
      const d = (low + high) / 2
      let held = 0
      for (const c of CELLS) held += c.volume * clamp((d - (c.x * n.x + c.y * n.y + c.z * n.z)) / c.tall + 0.5, 0, 1)
      if (held < this.volume) low = d; else high = d
    }
    this.pool.level = (low + high) / 2
    return n
  }

  slosh(up, dt) {
    const { slope, speed } = this.pool, felt = FELT.copy(this.push).multiplyScalar(-0.75).setY(-this.push.y * 0.4 + G).applyQuaternion(BACK), down = Math.max(felt.y, 2.5)
    const deep = clamp(this.volume / CAPACITY * 2, 0.12, 1), stiff = 60 * deep
    if (up.y < 0.2) return slope.set(0, 0), speed.set(0, 0)
    speed.x += ((-felt.x / down - slope.x) * stiff - speed.x * 3.2) * dt
    speed.y += ((-felt.z / down - slope.y) * stiff * 1.6 - speed.y * 3.2) * dt
    slope.addScaledVector(speed, dt).clampLength(0, 1.6)
  }

  row(helm, throttle, dt, force, torque, up) {
    const able = up.y > 0.55 && this.swamped < 0.6 && this.intact > 0.5
    let pace = 0
    for (const oar of this.oars) {
      const wanted = able && !oar.lost ? clamp(throttle + oar.side * helm * (throttle ? 0.75 : 0.9), -1, 1) : 0
      oar.effort = damp(oar.effort, wanted, 5, dt)
      oar.backing = damp(oar.backing, oar.effort < -0.05 ? 1 : 0, 9, dt)
      pace = Math.max(pace, Math.abs(oar.effort))
    }
    if (pace > 0.06 || this.phase < DRIVE) this.phase = (this.phase + Math.max(0.35 + 0.65 * pace, 0.4) * dt / STROKE) % 1
    for (const oar of this.oars) {
      oar.phase = this.phase
      const pulling = oar.phase < DRIVE, stroke = Math.sin(Math.PI * Math.min(oar.phase / DRIVE, 1))
      const at = ARM.set(ROWLOCK.x - MIDDLE, 0.3, oar.side * (ROWLOCK.z + BLADE_LEVER)).applyQuaternion(this.turn), depth = this.levelAt(at.x, at.z) - (this.y + at.y)
      oar.wet = pulling && depth > -0.45
      oar.power = oar.wet && able ? oar.effort * stroke : 0
      if (!oar.power) continue
      const push = PUSH.set(PULL * oar.power, 0, 0).applyQuaternion(this.turn).setY(0)
      force.add(push)
      torque.y += oar.side * PULL * oar.power * BLADE_LEVER
    }
  }

  advance(helm, throttle, dt) {
    const { turn, spin, motion } = this, force = FORCE.set(0, -this.mass * G, 0), torque = TORQUE.set(0, 0, 0), up = UP.set(0, 1, 0).applyQuaternion(BACK.copy(turn).invert())
    this.sound(dt)
    const filled = this.fillTo(up), level = this.pool.level, tight = this.intact
    let wetted = 0
    RELATIVE.copy(motion).sub(this.flow).applyQuaternion(BACK)
    TURNING.copy(spin).applyQuaternion(BACK)
    for (const c of CELLS) {
      const at = AT.set(c.x, c.y - HEART, c.z).applyQuaternion(turn), sunk = clamp((this.levelAt(at.x, at.z) - this.y - at.y) / c.tall + 0.5, 0, 1)
      const water = clamp((level - (c.x * filled.x + c.y * filled.y + c.z * filled.z)) / c.tall + 0.5, 0, 1)
      const lift = WATER * G * (c.volume * tight * (sunk - water) + this.timber * (1 - this.sinking) * c.volume / CAPACITY * sunk)
      force.y += lift
      torque.x -= at.z * lift
      torque.z += at.x * lift
      if (!sunk) continue
      wetted += sunk * c.volume
      const share = sunk * c.volume / CAPACITY, x = c.x, y = c.y - HEART, z = c.z
      const vx = RELATIVE.x + TURNING.y * z - TURNING.z * y, vy = RELATIVE.y + TURNING.z * x - TURNING.x * z, vz = RELATIVE.z + TURNING.x * y - TURNING.y * x
      const drag = DRAG.set(-vx * (SKIN.x + GRIP.x * Math.abs(vx)), -vy * (SKIN.y * 5 + GRIP.y * Math.abs(vy)), -vz * (SKIN.z * 2 + GRIP.z * Math.abs(vz))).multiplyScalar(share)
      const twist = TWIST.set(x, y, z).cross(drag)
      force.add(drag.applyQuaternion(turn))
      torque.add(twist.applyQuaternion(turn))
    }
    const share = wetted / CAPACITY, blow = weather.wind * (0.75 + 0.5 * this.gust), wx = WIND.x * blow - motion.x, wz = WIND.y * blow - motion.z, press = 0.5 * AIR * WINDAGE * Math.hypot(wx, wz) * (1 - 0.8 * share)
    force.x += press * wx
    force.z += press * wz
    const aloft = SAIL.set(0.12, 0.22, 0).applyQuaternion(turn), flip = 0.22 + 0.9 * (1 - smoothstep(share, 0, 0.2))
    torque.x -= aloft.y * press * -wz * flip
    torque.z -= aloft.y * press * wx * flip
    torque.y += (aloft.z * wx - aloft.x * wz) * press
    this.row(helm, throttle, dt, force, torque, up)

    const heavy = 1 + 1.1 * Math.min(share * 3, 1) + this.volume * WATER * 0.18 / this.mass
    this.push.copy(force).divideScalar(this.mass * heavy)
    motion.addScaledVector(this.push, dt)
    const inner = torque.applyQuaternion(BACK)
    TURNING.x += inner.x / (INERTIA.x * heavy) * dt
    TURNING.y += inner.y / (INERTIA.y * heavy) * dt
    TURNING.z += inner.z / (INERTIA.z * heavy) * dt
    TURNING.y *= Math.exp(-3.2 * share / (share + 0.05) * dt)
    TURNING.multiplyScalar(Math.exp(-(0.25 + 1.5 * share) * dt)).clampLength(0, 9)
    spin.copy(TURNING).applyQuaternion(turn)
    motion.clampLength(0, 16)
    this.y += motion.y * dt
    const below = this.levels[this.levels.length >> 1] - this.y
    if (below > SEA_FLOOR) this.y += below - SEA_FLOOR
    if (below > 1 && !this.sinking) this.y += (below - 1) * (1 - Math.exp(-5 * dt))
    SPIN.set(spin.x * dt / 2, spin.y * dt / 2, spin.z * dt / 2, 0).multiply(turn)
    turn.set(turn.x + SPIN.x, turn.y + SPIN.y, turn.z + SPIN.z, turn.w + SPIN.w).normalize()

    const jolt = this.push.y + (this.push.x ** 2 + this.push.z ** 2) ** 0.5 * 0.6
    this.knock = Math.max(this.knock * Math.exp(-7 * dt), clamp((jolt - HARD_KNOCK) / 14, 0, 1.5))
    if (this.fresh > 0) this.fresh -= dt
    else this.damage += Math.min(Math.max(jolt - HARD_KNOCK, 0) ** 1.5 / ENDURANCE, 0.9) * dt * smoothstep(weather.force, 7.5, 11) + (0.10 * this.tumbling + 0.011 * this.swamped + 0.004 * Math.min(spin.length(), 6)) * smoothstep(weather.force, 8, 12) ** 2 * dt
    if (this.leaks && this.volume > 0.55 * CAPACITY) this.sinking = Math.min(this.sinking + dt / SECONDS_TO_FOUNDER, 1)
    if (this.sinking && this.depth < 1) this.damage += 0.05 * smoothstep(weather.force, 8, 12) * dt
    this.share = share
    this.toss(up, dt)
    this.slosh(up, dt)
    this.flood(up, dt)
    advanceSea(motion.x * dt, motion.z * dt, dt)
    advanceBreaker(motion.x * dt, motion.z * dt, dt, weather.force, WIND, this.velocity, false)
  }

  toss(up, dt) {
    this.slap *= Math.exp(-3 * dt)
    this.rest = Math.max(this.rest - dt, 0)
    const rough = smoothstep(weather.force, 8.6, 12)
    if (this.rest || this.sinking > 0.1 || this.share < 0.02 || Math.random() > TOSSES_PER_SECOND * rough * (0.35 + smoothstep(this.rise, 0, 3)) * dt) return
    const power = rough * (0.45 + 0.55 * Math.random()), over = Math.random() < 0.5 ? -1 : 1, laden = 1 - 0.45 * this.volume / CAPACITY
    this.rest = 1.1
    this.slap = power
    this.motion.y = Math.max(this.motion.y, this.rise) + 6.2 * power * laden
    this.motion.x += WIND.x * 4.5 * power * laden
    this.motion.z += WIND.y * 4.5 * power * laden
    this.spin.addScaledVector(AT.set(over * (2 + 4.5 * Math.random()), 2.5 * (Math.random() - 0.5), (up.y > 0 ? 1 : -1) * 4.5 * (Math.random() - 0.35)).applyQuaternion(this.turn), power * laden)
    this.volume *= 1 - 0.55 * power
  }

  lose(planks) {
    this.leaks = planks * 5
    this.intact = Math.max(1 - planks * 1.5, 0)
    if (planks < 1) return
    this.intact = 0
  }

  flood(up, dt) {
    let taken = 0, lost = 0
    const n = POOL, reach = LENGTH / RAIL_POINTS
    for (const r of RAIL) {
      const at = AT.copy(r).setY(r.y - HEART).applyQuaternion(this.turn), over = this.levelAt(at.x, at.z) - this.y - at.y, inside = (this.pool.level - (r.x * n.x + r.y * n.y + r.z * n.z)) * up.y
      if (over > 0 && over > inside) taken += Math.min(over - Math.max(inside, 0), 0.6) ** 1.5 * 1.15 * reach
      if (inside > 0 && inside > over) lost += Math.min(inside - Math.max(over, 0), 0.5) ** 1.5 * 1.7 * reach
    }
    if (this.sinking) lost = 0
    if (up.y < 0) {
      const wanted = this.share > 0.1 ? (this.leaks ? 1 : 0.42) * CAPACITY : 0
      taken = Math.max(wanted - this.volume, 0) * 0.5
      lost = Math.max(this.volume - wanted, 0) * 2.5
    }
    const leaking = this.leaks * smoothstep(this.share, 0, 0.1) * Math.sqrt(Math.max(1 - this.volume / CAPACITY, 0)), rain = 0.0004 * smoothstep(weather.force, 7, 11) + 0.012 * this.tumbling
    const bailing = up.y > 0.7 && (taken < 0.002 || weather.force < 6.5) ? BAILING * (0.35 + this.volume / CAPACITY) * (1 - Math.min(this.leaks, 1)) : 0
    this.taken = taken
    this.shipped = damp(this.shipped, taken + rain, 8, dt)
    this.volume = clamp(this.volume + (taken + leaking + rain - lost - bailing) * dt, 0, CAPACITY)
    if (this.intact < 0.4) this.volume = CAPACITY
  }

  step(t, dt, helm = 0, throttle = 0) {
    this.gust = Math.max(Math.sin(t * 0.67) + 0.7 * Math.sin(t * 1.43 + 2) + 0.5 * Math.sin(t * 0.29 + 1) - 0.4, -0.4) / 1.8
    this.blast = Math.max(this.gust, 0)
    this.wild = smoothstep(weather.force, 6, 12)
    const n = Math.max(1, Math.ceil(dt / STEP))
    for (let i = 0; i < n; i++) this.advance(helm, throttle, dt / n)
    const { group } = this
    group.quaternion.copy(this.turn)
    group.position.set(0, -HEART, 0).applyQuaternion(this.turn)
    group.position.y += this.y
    group.updateMatrix()
    group.updateMatrixWorld(true)
    this.velocity.set(this.motion.x, this.motion.z)
    this.heading = group.rotation.y
    this.speed = Math.hypot(this.motion.x - this.flow.x, this.motion.z - this.flow.z) * 0.6
    const up = group.matrixWorld.elements[5], level = Math.hypot(group.matrixWorld.elements[4], group.matrixWorld.elements[6])
    this.roll.value = Math.atan2(level, up) * (Math.sign(group.rotation.x) || 1)
    this.upright = up
    this.over = up < 0.1 ? this.over + dt : 0
    this.airborne = this.share < 0.004
  }
}
const FORCE = new THREE.Vector3(), TORQUE = new THREE.Vector3(), UP = new THREE.Vector3(), BACK = new THREE.Quaternion(), AT = new THREE.Vector3(), POOL = new THREE.Vector3(), FELT = new THREE.Vector3()
const RELATIVE = new THREE.Vector3(), TURNING = new THREE.Vector3(), DRAG = new THREE.Vector3(), TWIST = new THREE.Vector3(), ARM = new THREE.Vector3(), PUSH = new THREE.Vector3(), SAIL = new THREE.Vector3(), SPIN = new THREE.Quaternion()
Dinghy.prototype.push = new THREE.Vector3()
