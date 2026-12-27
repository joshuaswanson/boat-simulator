import * as THREE from 'three'
import { advanceBreaker, breaker } from './breaker.js'
import { BEAM, GALLERY, TRANSOM, breadth, edge } from './flattop-plan.js'
import { TRAIL, WIND, advanceSea, origin, swell, waterHeight, weather } from './sea.js'

const { clamp, damp, lerp, smoothstep } = THREE.MathUtils
const FULL_SPEED = 15.4, SECONDS_TO_GATHER_WAY = 18, SHARPEST_TURN = 0.027, SECONDS_TO_TURN = 5, WAKE_STEP = 17
const HEAVE = { stiffness: 0.42, damping: 0.72, felt: 0.95 }, PITCH = { stiffness: 0.55, damping: 0.62, felt: 0.92 }, ROLL = { stiffness: 0.10, damping: 0.11, felt: 0.8 }
const OUTWARD_LEAN = 0.17, WIND_LEAN = 0.012
const STERN = TRANSOM + 6
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a))
const STRIPS = Array.from({ length: 13 }, (_, i) => -154 + 24.5 * i).flatMap(x => { const wide = breadth(x, 0); return wide < 1 ? [] : [-0.7, 0, 0.7].map(f => ({ x, z: f * wide, area: wide })) })
const SIDES = [148, 143, 134, 122, 108, 92, 74, 56, 36, 16, -4, -24, -44, -64, -84, -104, -124, -144]
const total = of => STRIPS.reduce((sum, strip) => sum + of(strip), 0)
const AREA = total(s => s.area), ALONG = total(s => s.area * s.x ** 2), ACROSS = total(s => s.area * s.z ** 2), MIDDLE = total(s => s.area * s.x) / AREA

const sway = (spring, wanted, { stiffness, damping }, dt) => {
  spring.speed += ((wanted - spring.value) * stiffness - spring.speed * damping) * dt
  spring.value += spring.speed * dt
}

export class Flattop {
  constructor(velocity) {
    this.velocity = velocity
    this.group = new THREE.Group()
    this.group.rotation.order = 'YZX'
    this.group.matrixAutoUpdate = false
    this.trail = Array.from({ length: TRAIL }, () => new THREE.Vector4())
    this.history = Array.from({ length: TRAIL }, () => new THREE.Vector3())
    this.spots = SIDES.flatMap(x => [-1, 1].map(side => {
      const out = breadth(x, 1), lean = clamp((breadth(x - 4, 1) - out) / 4, 0, 1)
      return { x0: x, z0: side * (out + 0.3), side, nx: lean, nz: side, flare: clamp((breadth(x, GALLERY) - out) / 12, 0, 1), level: 0, rise: 0, burst: 0, isBow: x > 86 }
    }))
    Object.assign(this, { tack: 1, side: 1, ease: 0, flog: 0, rags: 0, wild: 0, blast: 0, struck: 0, slap: 0, buried: 0, heading: 0, soaked: 1, gust: 0 })
    this.renew()
  }

  embark(heading) {
    this.heading = heading
    this.speed = Math.max(this.speed, 4)
    this.history.forEach((p, i) => p.set(origin.x + (STERN - (i + 1) * WAKE_STEP) * Math.cos(heading), origin.y - (STERN - (i + 1) * WAKE_STEP) * Math.sin(heading), clamp(this.speed / 9, 0, 1.2)))
  }

  renew() {
    Object.assign(this, { speed: 7, turning: 0, rudder: 0 })
    this.heave = { value: 0, speed: 0 }
    this.pitch = { value: 0, speed: 0 }
    this.roll = { value: 0, speed: 0 }
    this.embark(this.heading)
    this.holdCourse()
  }

  get cruise() { return 0.55 }

  holdCourse() { this.course = this.heading }

  autopilot() { return clamp(wrap(this.course - this.heading) * 4 - this.turning * 40, -1, 1) }

  drive(helm, throttle, dt) {
    const c = Math.cos(this.heading), s = Math.sin(this.heading), headwind = (WIND.x * c - WIND.y * s) * weather.wind, beamwind = (WIND.x * s + WIND.y * c) * weather.wind
    const slowed = 1 - 0.38 * smoothstep(weather.force, 8, 12)
    this.rudder = damp(this.rudder, helm, 1.4, dt)
    this.speed = damp(this.speed, Math.max(throttle, -0.4) * FULL_SPEED * slowed * (1 - 0.18 * Math.abs(this.rudder)) + 0.012 * headwind, 1 / SECONDS_TO_GATHER_WAY, dt)
    this.turning = damp(this.turning, this.rudder * SHARPEST_TURN * clamp(this.speed / 8, -0.5, 1.15), 1 / SECONDS_TO_TURN, dt)
    this.heading += this.turning * dt
    const leeway = 0.008 * beamwind
    this.velocity.set(this.speed * c + leeway * s, -this.speed * s + leeway * c)
    advanceSea(this.velocity.x * dt, this.velocity.y * dt, dt)
    advanceBreaker(this.velocity.x * dt, this.velocity.y * dt, dt, weather.force, WIND, this.velocity, false)
    return beamwind
  }

  float(beamwind, dt) {
    const c = Math.cos(this.heading), s = Math.sin(this.heading)
    let lift = 0, along = 0, across = 0
    for (const { x, z, area } of STRIPS) {
      const level = waterHeight(x * c + z * s, z * c - x * s, 12) * area
      lift += level
      along += level * (x - MIDDLE)
      across += level * z
    }
    const gust = 1 + 0.3 * this.gust
    sway(this.heave, HEAVE.felt * lift / AREA, HEAVE, dt)
    sway(this.pitch, PITCH.felt * along / ALONG, PITCH, dt)
    sway(this.roll, -ROLL.felt * across / ACROSS + OUTWARD_LEAN * this.speed / 10 * this.turning / 0.027 * 0.4 + WIND_LEAN * gust * beamwind * Math.abs(beamwind) / 1200, ROLL, dt)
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
    swell.runs = true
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
    const h = this.history, c = Math.cos(this.heading), s = Math.sin(this.heading), power = clamp(Math.abs(this.speed) / 9, 0, 1.3)
    for (const p of h) p.z *= Math.exp(-dt / 90)
    if (Math.hypot(origin.x + STERN * c - h[0].x, origin.y - STERN * s - h[0].y) > WAKE_STEP) h.unshift(h.pop().set(origin.x + STERN * c, origin.y - STERN * s, power))
    this.trail[0].set(STERN * c, -STERN * s, 0, power)
    for (let i = 1, length = 0; i < TRAIL; i++) {
      const p = h[i - 1], x = p.x - origin.x, z = p.y - origin.y
      length += Math.hypot(x - this.trail[i - 1].x, z - this.trail[i - 1].y)
      this.trail[i].set(x, z, length, p.z)
    }
  }
}
