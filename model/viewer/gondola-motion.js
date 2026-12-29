import * as THREE from 'three'
import { breaker, breakerForce } from './breaker.js'
import { Displacement } from './displacement.js'
import { STERN, breadth } from './gondola-plan.js'
import { waterHeight, weather } from './sea.js'

const { clamp, damp, lerp, smoothstep } = THREE.MathUtils
const RESPITE = 8
const TONNES = 0.75, FLOATS = 5.6, STIFF_ACROSS = 0.55, STIFF_ALONG = 9, MOST_LIST = 0.6, MOST_TRIM = 0.14
const AWASH = 1.5, SECONDS_AWASH = 11, SECONDS_TO_SETTLE = 0.7, DRAINED_PER_SECOND = 0.0015
const SHOVE = 0.95, TURNS_OVER_AT = [0.95, 0.5], CAPSIZED = 2.95, LIES_AWASH = 0.46, FLOATS_KEEL_UP = -0.04
const FALLS = 9.5, LIFTS = 22, SWIFTEST = 4.5, NODS = 5, NOD = 1.8, TIPS = 6
const LEANS_TO_THE_OAR = 0.045
const STROKES_PER_SECOND = 0.46, PIVOTS = 0.16
export const DRIVE = 0.5

const GONDOLA = {
  breadth, stations: { from: -3.6, step: 0.6, count: 13 }, narrowest: 0.08, shortest: 2.4, swell: false,
  sides: [3.6, 3.0, 2.3, 1.5, 0.6, -0.4, -1.4, -2.4, -3.3], sample: { high: 0.12, back: 0.5, off: 0.04, top: 0.5, wide: 0.4 }, bow: 2.0,
  speed: { full: 2.1, seconds: 3.4, lost: 0.6, cruise: 0.72, settled: 1.2, under: 0.6 }, turn: { sharpest: 0.34, at: 1.5, seconds: 0.8, rudder: 2.6, steadying: 4 }, blown: { back: 0.022, aside: 0.034 },
  heave: { stiffness: 60, damping: 11, felt: 1 }, pitch: { stiffness: 34, damping: 8, felt: 1 }, roll: { stiffness: 22, damping: 4.4, felt: 0.98 }, lean: { outward: 0.10, wind: 0.16 },
  wake: { stern: -3.3, step: 1.2, full: 4.6 },
}

export class Gondola extends Displacement {
  constructor(velocity) {
    super(velocity, GONDOLA)
  }

  renew() {
    Object.assign(this, { flood: 0, awash: 0, foundering: 0, over: 0, overSide: 1, list: 0, dip: 0, respite: RESPITE, phase: 0, effort: 0, backing: 0 })
    super.renew()
    this.heave.value = waterHeight(0, 0, this.spec.shortest)
  }

  get rowed() { return this.foundering ? 0 : 1 - smoothstep(weather.force, 8.5, 10.5) }

  drive(helm, throttle, dt) {
    const laden = 1 - 0.7 * clamp(this.flood / AWASH, 0, 1), wanted = this.rowed * clamp(Math.max(Math.abs(throttle), 0.55 * Math.abs(helm)), 0, 1)
    this.effort = damp(this.effort, wanted, 2.4, dt)
    this.backing = damp(this.backing, throttle < -0.05 ? 1 : 0, 4, dt)
    if (this.effort > 0.04 || this.phase > DRIVE) this.phase = (this.phase + dt * STROKES_PER_SECOND * lerp(0.7, 1.12, this.effort)) % 1
    const surge = this.phase < DRIVE ? 0.5 + 0.9 * Math.sin(Math.PI * this.phase / DRIVE) : 0.55
    this.turning += this.rowed * helm * PIVOTS * surge * dt
    const beamwind = super.drive(helm * this.rowed, throttle * laden * surge * this.rowed, dt)
    this.takeOnWater(dt)
    return beamwind
  }

  float(beamwind, dt) {
    const was = [this.heave.speed, this.pitch.speed, this.roll.speed]
    super.float(beamwind, dt)
    this.heave.speed = clamp(this.heave.speed, Math.max(was[0] - FALLS * dt, -SWIFTEST), Math.min(was[0] + LIFTS * dt, SWIFTEST))
    this.pitch.speed = clamp(this.pitch.speed, Math.max(was[1] - NODS * dt, -NOD), Math.min(was[1] + NODS * dt, NOD))
    this.roll.speed = clamp(this.roll.speed, was[2] - TIPS * dt, was[2] + TIPS * dt)
    if (this.respite || this.foundering) return
    const abeam = breaker.dx * Math.sin(this.heading) + breaker.dz * Math.cos(this.heading)
    this.roll.speed += SHOVE * breakerForce() * abeam * dt
    if (Math.abs(this.roll.value) < lerp(...TURNS_OVER_AT, clamp(this.flood / AWASH, 0, 1))) return
    this.overSide = Math.sign(this.roll.value)
    this.over = this.foundering = dt
  }

  carry({ count, open, depth, x, z, cell }, dt) {
    let volume = 0, across = 0, along = 0
    for (let i = 0; i < count; i++) {
      if (open[i]) continue
      volume += depth[i]
      across += depth[i] * z[i]
      along += depth[i] * (x[i] + STERN)
    }
    const area = cell ** 2, laden = TONNES + volume * area, ease = 1 - Math.exp(-dt / SECONDS_TO_SETTLE)
    this.flood = volume * area
    this.list += (clamp(across * area / (laden * STIFF_ACROSS), -MOST_LIST, MOST_LIST) - this.list) * ease
    this.dip += (clamp(along * area / (laden * STIFF_ALONG), -MOST_TRIM, MOST_TRIM) - this.dip) * ease
    if (!volume || this.foundering) return
    const kept = this.respite ? Math.exp(-0.5 * dt) : Math.max(1 - DRAINED_PER_SECOND * dt / this.flood, 0)
    for (let i = 0; i < count; i++) if (!open[i]) depth[i] *= kept
  }

  takeOnWater(dt) {
    this.respite = Math.max(this.respite - dt, 0)
    if (this.respite) this.flood = Math.min(this.flood, 0.5)
    this.awash = Math.max(this.awash + (this.flood > AWASH ? this.flood / AWASH : -2) * dt, 0)
    if (this.awash > SECONDS_AWASH || this.foundering) this.foundering += dt
    const going = this.foundering
    this.settled = lerp(Math.min(this.flood / FLOATS, 0.34), this.over ? FLOATS_KEEL_UP : LIES_AWASH, smoothstep(going, 0, this.over ? 3 : 7))
    if (this.over) this.over += dt
    this.trim = -this.dip
    this.loll = this.over ? this.overSide * CAPSIZED * smoothstep(this.over, 0, 2.6) : this.list + LEANS_TO_THE_OAR
  }

  get launching() { return this.respite > RESPITE - 5 }

  get deep() { return this.foundering && !this.over ? this.settled : 0 }
}
