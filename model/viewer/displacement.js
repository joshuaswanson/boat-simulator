import * as THREE from 'three'
import { advanceBreaker } from './breaker.js'
import { TRAIL, WIND, advanceSea, origin, swell, waterHeight, weather } from './sea.js'

const { clamp, damp, smoothstep } = THREE.MathUtils
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a))

function waterplane({ breadth, stations: { from, step, count }, narrowest }) {
  const strips = Array.from({ length: count }, (_, i) => from + step * i).flatMap(x => { const wide = breadth(x, 0); return wide < narrowest ? [] : [-0.7, 0, 0.7].map(f => ({ x, z: f * wide, area: wide })) })
  const total = of => strips.reduce((sum, strip) => sum + of(strip), 0), area = total(s => s.area)
  return { strips, area, along: total(s => s.area * s.x ** 2), across: total(s => s.area * s.z ** 2), middle: total(s => s.area * s.x) / area }
}

const sway = (spring, wanted, { stiffness, damping }, dt) => {
  spring.speed += ((wanted - spring.value) * stiffness - spring.speed * damping) * dt
  spring.value += spring.speed * dt
}

export class Displacement {
  constructor(velocity, spec) {
    this.velocity = velocity
    this.spec = spec
    this.plane = waterplane(spec)
    this.group = new THREE.Group()
    this.group.rotation.order = 'YZX'
    this.group.matrixAutoUpdate = false
    this.run = new THREE.Vector2()
    this.laid = 0
    this.trail = Array.from({ length: TRAIL }, () => new THREE.Vector4())
    this.history = Array.from({ length: TRAIL }, () => new THREE.Vector3())
    this.spots = spec.sides.flatMap(x => [-1, 1].map(side => {
      const { breadth, sample, bow } = spec, out = breadth(x, sample.high), lean = clamp((breadth(x - sample.back, sample.high) - out) / sample.back, 0, 1)
      return { x0: x, z0: side * (out + sample.off), side, nx: lean, nz: side, flare: clamp((breadth(x, sample.top) - out) / sample.wide, 0, 1), level: 0, rise: 0, burst: 0, isBow: x > bow }
    }))
    Object.assign(this, { tack: 1, side: 1, ease: 0, flog: 0, rags: 0, wild: 0, blast: 0, struck: 0, slap: 0, buried: 0, heading: 0, soaked: 1, gust: 0, settled: 0, trim: 0, loll: 0 })
    this.renew()
  }

  embark(heading) {
    const { stern, step, full } = this.spec.wake
    this.heading = heading
    this.speed = Math.max(this.speed, this.spec.speed.under)
    this.history.forEach((p, i) => p.set(origin.x + (stern - (i + 1) * step) * Math.cos(heading), origin.y - (stern - (i + 1) * step) * Math.sin(heading), clamp(this.speed / full, 0, 1.2)))
  }

  renew() {
    Object.assign(this, { speed: this.spec.speed.settled, turning: 0, rudder: 0, push: 0.55 })
    this.heave = { value: 0, speed: 0 }
    this.pitch = { value: 0, speed: 0 }
    this.roll = { value: 0, speed: 0 }
    this.embark(this.heading)
    this.holdCourse()
  }

  get cruise() { return this.spec.speed.cruise }

  holdCourse() { this.course = this.heading }

  autopilot() { return clamp(wrap(this.course - this.heading) * 4 - this.turning * this.spec.turn.steadying, -1, 1) }

  drive(helm, throttle, dt) {
    const c = Math.cos(this.heading), s = Math.sin(this.heading), headwind = (WIND.x * c - WIND.y * s) * weather.wind, beamwind = (WIND.x * s + WIND.y * c) * weather.wind
    const { speed, turn, blown } = this.spec, slowed = 1 - speed.lost * smoothstep(weather.force, 8, 12)
    this.push = damp(this.push, throttle, 3, dt)
    this.rudder = damp(this.rudder, helm, turn.rudder, dt)
    this.speed = damp(this.speed, Math.max(throttle, -0.4) * speed.full * slowed * (1 - 0.18 * Math.abs(this.rudder)) + blown.back * headwind, 1 / speed.seconds, dt)
    this.turning = damp(this.turning, this.rudder * turn.sharpest * clamp(this.speed / turn.at, -0.5, 1.15), 1 / turn.seconds, dt)
    this.heading += this.turning * dt
    const leeway = blown.aside * beamwind
    this.velocity.set(this.speed * c + leeway * s, -this.speed * s + leeway * c)
    advanceSea(this.velocity.x * dt, this.velocity.y * dt, dt)
    advanceBreaker(this.velocity.x * dt, this.velocity.y * dt, dt, weather.force, WIND, this.velocity, false)
    return beamwind
  }

  float(beamwind, dt) {
    const c = Math.cos(this.heading), s = Math.sin(this.heading)
    const { heave, pitch, roll, lean, shortest } = this.spec, { strips, area: whole, along: length, across: width, middle } = this.plane
    let lift = 0, along = 0, across = 0
    for (const { x, z, area } of strips) {
      const level = waterHeight(x * c + z * s, z * c - x * s, shortest) * area
      lift += level
      along += level * (x - middle)
      across += level * z
    }
    const gust = 1 + 0.3 * this.gust
    sway(this.heave, heave.felt * lift / whole - this.settled, heave, dt)
    sway(this.pitch, pitch.felt * along / length + this.trim, pitch, dt)
    sway(this.roll, -roll.felt * across / width + lean.outward * this.speed * this.turning + lean.wind * gust * beamwind * Math.abs(beamwind) / 1200 + this.loll, roll, dt)
  }

  meetWaves(dt) {
    const c = Math.cos(this.heading), s = Math.sin(this.heading)
    let highest = 0
    for (const spot of this.spots) {
      spot.x = spot.x0 * c + spot.z0 * s
      spot.z = spot.z0 * c - spot.x0 * s
      const level = waterHeight(spot.x, spot.z, 5) - (this.heave.value + this.pitch.value * spot.x0 - this.roll.value * spot.z0)
      spot.rise = damp(spot.rise, clamp((level - spot.level) / Math.max(dt, 1e-3), -12, 12), 10, dt)
      spot.level = level
      highest = Math.max(highest, level)
    }
    this.soaked = Math.max(this.soaked - 0.22 * dt * (1 + 0.1 * this.soaked), highest)
  }

  step(t, dt, helm = 0, throttle = 0) {
    swell.runs = this.spec.swell
    this.gust = Math.sin(t * 0.43) * 0.5 + Math.sin(t * 0.17 + 0.4) * 0.6
    this.wild = 0.35 * smoothstep(weather.force, 7, 12)
    this.float(this.drive(helm, throttle, dt), dt)
    this.meetWaves(dt)
    this.group.position.y = this.heave.value
    this.group.rotation.set(this.roll.value, this.heading, this.pitch.value)
    this.group.updateMatrix()
    this.group.updateMatrixWorld(true)
    this.leaveTrail(dt)
  }

  leaveTrail(dt) {
    const { stern, step, full } = this.spec.wake, h = this.history, c = Math.cos(this.heading), s = Math.sin(this.heading), power = clamp(Math.abs(this.speed) * (this.showing ?? 1) / full, 0, 1.3)
    for (const p of h) p.z *= Math.exp(-dt / 90)
    const fresh = Math.hypot(origin.x + stern * c - h[0].x, origin.y - stern * s - h[0].y)
    this.run.set(this.run.x + this.speed * dt, this.laid + fresh)
    if (fresh > step) {
      this.laid += fresh
      h.unshift(h.pop().set(origin.x + stern * c, origin.y - stern * s, power))
    }
    this.trail[0].set(stern * c, -stern * s, 0, power)
    for (let i = 1, length = 0; i < TRAIL; i++) {
      const p = h[i - 1], x = p.x - origin.x, z = p.y - origin.y
      length += Math.hypot(x - this.trail[i - 1].x, z - this.trail[i - 1].y)
      this.trail[i].set(x, z, length, p.z)
    }
  }
}
