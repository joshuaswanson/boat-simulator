import * as THREE from 'three'
import { advanceBreaker } from './breaker.js'
import { Displacement } from './displacement.js'
import { STERN, breadth } from './icebreaker-plan.js'
import { WIND, advanceSea, iced, waterHeight, weather } from './sea.js'

const { clamp, damp, smoothstep } = THREE.MathUtils, REACH = 24, SLOPES_AT = [-36, 0, 36]
const THRUST = 0.17, STOPS_AT = 0.80, HELD_FOR = 3.5, BACKS_FOR = 20, BACK_THROTTLE = -0.8, RIDES_UP = 0.030

const ICEBREAKER = {
  breadth, stations: { from: -57, step: 10.5, count: 12 }, narrowest: 1, shortest: 9, swell: true,
  sides: [60, 57, 52, 45, 37, 28, 18, 8, -2, -13, -24, -35, -45, -53, -58], sample: { high: 1, back: 4, off: 0.3, top: 7, wide: 6 }, bow: 34,
  speed: { full: 9.2, seconds: 18, lost: 0.45, cruise: 0.72, settled: 3.4, under: 3 }, turn: { sharpest: 0.048, at: 6, seconds: 4, rudder: 1.2, steadying: 34 }, blown: { back: 0.016, aside: 0.014 },
  heave: { stiffness: 0.80, damping: 0.80, felt: 0.97 }, pitch: { stiffness: 0.95, damping: 0.72, felt: 0.96 }, roll: { stiffness: 0.36, damping: 0.075, felt: 1.05 }, lean: { outward: 0.22, wind: 0.030 },
  wake: { stern: STERN + 4, step: 9, full: 8 },
}

export class Icebreaker extends Displacement {
  constructor(velocity) { super(velocity, ICEBREAKER) }

  renew() {
    Object.assign(this, { ice: 0, held: 0, backing: 0, climb: 0, shudder: 0 })
    super.renew()
  }

  /** the autopilot backs off and charges again whenever a ridge brings her to a stop */
  get cruise() {
    if (this.backing > 0) return BACK_THROTTLE
    return this.ice > 0.4 ? 1 : this.spec.speed.cruise
  }

  slopeAbeam() {
    const c = Math.cos(this.heading), s = Math.sin(this.heading), level = (x, z) => waterHeight(x * c + z * s, z * c - x * s, 30)
    return SLOPES_AT.reduce((sum, x) => sum + level(x, REACH) - level(x, -REACH), 0) / (SLOPES_AT.length * 2 * REACH)
  }

  meet({ load, broken }, dt) {
    this.ice = damp(this.ice, load, 5, dt)
    this.shudder = damp(this.shudder, Math.min(broken, 5) * 0.2 * smoothstep(Math.abs(this.speed), 0.2, 2.5), broken ? 14 : 3, dt)
    this.climb = damp(this.climb, RIDES_UP * smoothstep(this.ice, 0.6, 9) * smoothstep(this.push, 0, 0.6) + 0.004 * this.shudder, 1.6, dt)
    this.held = this.ice > 0.5 && this.push > 0.5 && this.speed < 0.25 ? this.held + dt : 0
    if (this.held > HELD_FOR) [this.backing, this.held] = [BACKS_FOR, 0]
    this.backing = Math.max(this.backing - dt, 0)
  }

  drive(helm, throttle, dt) {
    const c = Math.cos(this.heading), s = Math.sin(this.heading), headwind = (WIND.x * c - WIND.y * s) * weather.wind, beamwind = (WIND.x * s + WIND.y * c) * weather.wind
    const { speed, turn, blown } = this.spec, slowed = 1 - speed.lost * smoothstep(weather.force, 8, 12)
    this.push = damp(this.push, throttle, 1.2, dt)
    this.rudder = damp(this.rudder, helm, turn.rudder, dt)
    const most = speed.full * slowed, driven = THRUST * clamp(this.push, -0.7, 1) + 0.0016 * blown.back * headwind - THRUST * this.speed * Math.abs(this.speed) / most ** 2 - 0.10 * THRUST * Math.abs(this.rudder) * this.speed / most
    const resisted = THRUST * this.ice / STOPS_AT ** 2 * (0.72 + 0.10 * Math.abs(this.speed)), before = this.speed + driven * dt
    this.speed = Math.sign(before) * Math.max(Math.abs(before) - resisted * dt, 0)
    const gripped = 1 - 0.55 * smoothstep(this.ice, 0.2, 1.4)
    this.turning = damp(this.turning, this.rudder * turn.sharpest * gripped * clamp(this.speed / turn.at, -0.5, 1.15), 1 / turn.seconds, dt)
    this.heading += this.turning * dt
    const leeway = blown.aside * beamwind * (1 - smoothstep(this.ice, 0.1, 0.8))
    this.velocity.set(this.speed * c + leeway * s, -this.speed * s + leeway * c)
    advanceSea(this.velocity.x * dt, this.velocity.y * dt, dt)
    advanceBreaker(this.velocity.x * dt, this.velocity.y * dt, dt, weather.force * (1 - smoothstep(iced.cover, 0.1, 0.5)), WIND, this.velocity, false)
    return beamwind
  }

  float(beamwind, dt) {
    const { roll, pitch, heave } = this, tender = smoothstep(weather.force, 7.5, 12), shaken = this.shudder * dt
    this.trim = this.climb
    this.loll = -(0.4 + 1.3 * tender) * this.slopeAbeam()
    pitch.speed += 0.10 * shaken * (Math.random() - 0.5)
    roll.speed += 0.34 * shaken * (Math.random() - 0.5)
    heave.speed += 1.6 * shaken * (Math.random() - 0.5)
    super.float(beamwind, dt)
    roll.speed -= roll.speed * Math.abs(roll.speed) * 1.4 * dt
  }
}
