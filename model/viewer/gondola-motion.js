import * as THREE from 'three'
import { STERN, breadth } from './gondola-plan.js'
import { OpenBoat } from './open-boat.js'
import { weather } from './sea.js'

const { clamp, damp, lerp, smoothstep } = THREE.MathUtils
const STROKES_PER_SECOND = 0.46, PIVOTS = 0.16
export const DRIVE = 0.5

const GONDOLA = {
  breadth, stations: { from: -3.6, step: 0.6, count: 13 }, narrowest: 0.08, shortest: 2.4, swell: false,
  sides: [3.6, 3.0, 2.3, 1.5, 0.6, -0.4, -1.4, -2.4, -3.3], sample: { high: 0.12, back: 0.5, off: 0.04, top: 0.5, wide: 0.4 }, bow: 2.0,
  speed: { full: 2.1, seconds: 3.4, lost: 0.6, cruise: 0.72, settled: 1.2, under: 0.6 }, turn: { sharpest: 0.34, at: 1.5, seconds: 0.8, rudder: 2.6, steadying: 4 }, blown: { back: 0.022, aside: 0.034 },
  heave: { stiffness: 60, damping: 11, felt: 1 }, pitch: { stiffness: 34, damping: 8, felt: 1 }, roll: { stiffness: 22, damping: 4.4, felt: 0.98 }, lean: { outward: 0.10, wind: 0.16 },
  wake: { stern: -3.3, step: 1.2, full: 4.6 },
  open: { stern: STERN, tonnes: 0.75, floats: 5.6, stiffAcross: 0.55, stiffAlong: 9, awash: 1.5, secondsAwash: 11, shove: 0.95, turnsOverAt: [0.95, 0.5], liesAwash: 0.46, leans: 0.045 },
}

export class Gondola extends OpenBoat {
  constructor(velocity) {
    super(velocity, GONDOLA)
  }

  renew() {
    Object.assign(this, { phase: 0, effort: 0, backing: 0 })
    super.renew()
  }

  get rowed() { return this.foundering ? 0 : 1 - smoothstep(weather.force, 8.5, 10.5) }

  drive(helm, throttle, dt) {
    const laden = 1 - 0.7 * clamp(this.flood / this.spec.open.awash, 0, 1), wanted = this.rowed * clamp(Math.max(Math.abs(throttle), 0.55 * Math.abs(helm)), 0, 1)
    this.effort = damp(this.effort, wanted, 2.4, dt)
    this.backing = damp(this.backing, throttle < -0.05 ? 1 : 0, 4, dt)
    if (this.effort > 0.04 || this.phase > DRIVE) this.phase = (this.phase + dt * STROKES_PER_SECOND * lerp(0.7, 1.12, this.effort)) % 1
    const surge = this.phase < DRIVE ? 0.5 + 0.9 * Math.sin(Math.PI * this.phase / DRIVE) : 0.55
    this.turning += this.rowed * helm * PIVOTS * surge * dt
    const beamwind = super.drive(helm * this.rowed, throttle * laden * surge * this.rowed, dt)
    this.takeOnWater(dt)
    return beamwind
  }
}
