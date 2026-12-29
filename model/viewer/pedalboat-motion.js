import * as THREE from 'three'
import { breaker, breakerForce } from './breaker.js'
import { Displacement } from './displacement.js'
import { AXLE, REACH, STERN, TAIL, breadth, sheerAt } from './pedalboat-plan.js'
import { WIND, waterHeight, weather } from './sea.js'

const { clamp, damp, lerp, smoothstep } = THREE.MathUtils
const RESPITE = 8
const TONNES = 0.095, STIFF_ACROSS = 0.22, STIFF_ALONG = 1.1, MOST_LIST = 0.17, MOST_TRIM = 0.09, FLOATS = 2.6, MOST_SUNK = 0.12
const DRAINS = 1.2, SECONDS_TO_SETTLE = 0.5
const SHOVE = 3.4, BROACHES = 2.2, TURNS_OVER_AT = [0.80, 0.56], CAPSIZED = 3.0, FLOATS_KEEL_UP = -0.10
const FALLS = 9.5, LIFTS = 26, SWIFTEST = 5, NODS = 9, NOD = 2.4, TIPS = 11
const CADENCE = 5.6, SPINS_UP = 2.6, RACES = 1.35, WASHED = 0.17

const PEDAL_BOAT = {
  breadth, stations: { from: TAIL + 0.1, step: 0.22, count: 14 }, narrowest: 0.08, shortest: 1.6, swell: false,
  sides: [1.15, 0.7, 0.1, -0.5, -1.1], sample: { high: 0.1, back: 0.35, off: 0.04, top: 0.3, wide: 0.3 }, bow: 0.9,
  speed: { full: 1.55, seconds: 1.5, lost: 0.35, cruise: 0.72, settled: 0.9, under: 0.6 }, turn: { sharpest: 0.62, at: 1.1, seconds: 0.45, rudder: 4, steadying: 2.2 }, blown: { back: 0.034, aside: 0.058 },
  heave: { stiffness: 95, damping: 12, felt: 1 }, pitch: { stiffness: 80, damping: 11, felt: 1 }, roll: { stiffness: 85, damping: 10, felt: 1 }, lean: { outward: 0.05, wind: 0.30 },
  wake: { stern: TAIL, step: 0.8, full: 3.4 },
}

export class PedalBoat extends Displacement {
  constructor(velocity) {
    super(velocity, PEDAL_BOAT)
  }

  renew() {
    Object.assign(this, { flood: 0, foundering: 0, over: 0, overSide: 1, list: 0, dip: 0, respite: RESPITE, turned: 0, spin: 0, dug: 1 })
    super.renew()
    this.heave.value = waterHeight(0, 0, this.spec.shortest)
  }

  wheelInWater() {
    const c = Math.cos(this.heading), s = Math.sin(this.heading), axle = this.heave.value + this.pitch.value * AXLE.x + AXLE.y
    return clamp((waterHeight(AXLE.x * c, -AXLE.x * s, 1) - axle + REACH) / WASHED, 0, 1.6)
  }

  drive(helm, throttle, dt) {
    const pedalling = this.over ? 0 : clamp(throttle, -0.7, 1)
    this.dug = this.over ? 0 : this.wheelInWater()
    const wanted = CADENCE * pedalling * lerp(RACES, 1, Math.min(this.dug, 1))
    this.spin = damp(this.spin, wanted, SPINS_UP, dt)
    this.turned = (this.turned + this.spin * dt) % (2 * Math.PI)
    const laden = 1 - 0.4 * clamp(this.flood / 0.25, 0, 1), beamwind = super.drive(this.over ? 0 : helm, this.spin / CADENCE * Math.min(this.dug, 1) * laden, dt)
    const along = WIND.x * Math.cos(this.heading) - WIND.y * Math.sin(this.heading), across = WIND.x * Math.sin(this.heading) + WIND.y * Math.cos(this.heading)
    this.turning += BROACHES * smoothstep(weather.force, 7, 12) * along * across * dt
    this.takeOnWater(dt)
    return beamwind
  }

  float(beamwind, dt) {
    const was = [this.heave.speed, this.pitch.speed, this.roll.speed]
    super.float(beamwind, dt)
    this.heave.speed = clamp(this.heave.speed, Math.max(was[0] - FALLS * dt, -SWIFTEST), Math.min(was[0] + LIFTS * dt, SWIFTEST))
    this.pitch.speed = clamp(this.pitch.speed, Math.max(was[1] - NODS * dt, -NOD), Math.min(was[1] + NODS * dt, NOD))
    this.roll.speed = clamp(this.roll.speed, was[2] - TIPS * dt, was[2] + TIPS * dt)
    if (this.respite || this.over) return
    const abeam = breaker.dx * Math.sin(this.heading) + breaker.dz * Math.cos(this.heading)
    this.roll.speed += SHOVE * breakerForce() * abeam * dt
    if (Math.abs(this.roll.value) < lerp(...TURNS_OVER_AT, clamp(this.flood / 0.25, 0, 1))) return
    this.overSide = Math.sign(this.roll.value)
    this.over = this.foundering = dt
  }

  carry({ count, open, depth, bed, x, z, cell }, dt) {
    let volume = 0, across = 0, along = 0
    for (let i = 0; i < count; i++) {
      if (open[i]) continue
      const held = Math.min(depth[i], Math.max(sheerAt(x[i] + STERN) - bed[i], 0.02))
      volume += held
      across += held * z[i]
      along += held * (x[i] + STERN)
    }
    const area = cell ** 2, laden = TONNES + volume * area, ease = 1 - Math.exp(-dt / SECONDS_TO_SETTLE)
    this.flood = volume * area
    this.list += (clamp(across * area / (laden * STIFF_ACROSS), -MOST_LIST, MOST_LIST) - this.list) * ease
    this.dip += (clamp(along * area / (laden * STIFF_ALONG), -MOST_TRIM, MOST_TRIM) - this.dip) * ease
    const kept = Math.exp(-DRAINS * dt)
    for (let i = 0; i < count; i++) if (!open[i]) depth[i] *= kept
  }

  takeOnWater(dt) {
    this.respite = Math.max(this.respite - dt, 0)
    if (this.over) this.foundering = this.over += dt
    this.settled = lerp(Math.min(this.flood / FLOATS, MOST_SUNK), FLOATS_KEEL_UP, smoothstep(this.over, 0, 2))
    this.trim = -this.dip
    this.loll = this.over ? this.overSide * CAPSIZED * smoothstep(this.over, 0, 1.8) : this.list
  }

  get launching() { return this.respite > RESPITE - 5 }

  get deep() { return 0 }
}
