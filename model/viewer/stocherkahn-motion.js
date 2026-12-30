import * as THREE from 'three'
import { OpenBoat } from './open-boat.js'
import { weather } from './sea.js'
import { STERN, breadth } from './stocherkahn-plan.js'

const { clamp, damp, lerp, smoothstep } = THREE.MathUtils
const THRUSTS_PER_SECOND = 0.21, PIVOTS = 0.10
export const DRIVE = 0.46

const PUNT = {
  breadth, stations: { from: -4.2, step: 0.7, count: 13 }, narrowest: 0.08, shortest: 2.4, swell: false,
  sides: [4.2, 3.5, 2.7, 1.8, 0.8, -0.3, -1.4, -2.5, -3.6, -4.4], sample: { high: 0.12, back: 0.5, off: 0.04, top: 0.5, wide: 0.4 }, bow: 2.4,
  speed: { full: 1.75, seconds: 4.2, lost: 0.6, cruise: 0.8, settled: 1.0, under: 0.5 }, turn: { sharpest: 0.26, at: 1.2, seconds: 1.0, rudder: 2.2, steadying: 4 }, blown: { back: 0.026, aside: 0.044 },
  heave: { stiffness: 64, damping: 12, felt: 1 }, pitch: { stiffness: 34, damping: 8, felt: 1 }, roll: { stiffness: 30, damping: 5.4, felt: 1 }, lean: { outward: 0.06, wind: 0.14 },
  wake: { stern: -4.3, step: 1.2, full: 4.6 },
  open: { stern: STERN, tonnes: 0.68, floats: 5.0, stiffAcross: 0.62, stiffAlong: 8, awash: 1.5, secondsAwash: 11, shove: 0.95, turnsOverAt: [0.95, 0.5], liesAwash: 0.40, leans: 0.012 },
}

export class Stocherkahn extends OpenBoat {
  constructor(velocity) {
    super(velocity, PUNT)
  }

  renew() {
    Object.assign(this, { phase: 0, effort: 0, backing: 0, poleless: false })
    super.renew()
  }

  /** how much of the poling the weather still allows */
  get poled() { return this.foundering || this.poleless ? 0 : 1 - smoothstep(weather.force, 5, 7) }

  drive(helm, throttle, dt) {
    const { poled } = this, laden = 1 - 0.7 * clamp(this.flood / this.spec.open.awash, 0, 1), wanted = poled * clamp(Math.max(Math.abs(throttle), 0.55 * Math.abs(helm)), 0, 1)
    this.effort = damp(this.effort, wanted, 2.4, dt)
    this.backing = damp(this.backing, throttle < -0.05 ? 1 : 0, 4, dt)
    if (this.effort > 0.04 || this.phase > DRIVE) this.phase = (this.phase + dt * THRUSTS_PER_SECOND * lerp(0.8, 1.15, this.effort)) % 1
    const surge = this.phase < DRIVE ? 0.6 + 1.0 * Math.sin(Math.PI * this.phase / DRIVE) : 0.45
    this.turning += poled * helm * PIVOTS * surge * dt
    const beamwind = super.drive(helm * poled, throttle * laden * surge * poled, dt)
    this.takeOnWater(dt)
    return beamwind
  }
}
