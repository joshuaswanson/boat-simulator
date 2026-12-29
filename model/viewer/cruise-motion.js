import * as THREE from 'three'
import { Displacement } from './displacement.js'
import { FOREDECK, POST, breadth } from './cruise-plan.js'
import { waterHeight, weather } from './sea.js'

const { smoothstep } = THREE.MathUtils, REACH = 38, SLOPES_AT = [-70, 0, 70]

const CRUISE_SHIP = {
  breadth, stations: { from: -140, step: 22, count: 13 }, narrowest: 1, shortest: 12, swell: true,
  sides: [142, 137, 130, 121, 110, 96, 80, 62, 44, 26, 8, -10, -28, -46, -64, -82, -100, -118, -134, -146], sample: { high: 1, back: 4, off: 0.3, top: FOREDECK, wide: 7 }, bow: 80,
  speed: { full: 11.3, seconds: 24, lost: 0.5, cruise: 0.62, settled: 6.6, under: 3.5 }, turn: { sharpest: 0.030, at: 8, seconds: 5, rudder: 1.3, steadying: 40 }, blown: { back: 0.020, aside: 0.022 },
  heave: { stiffness: 0.50, damping: 0.80, felt: 0.95 }, pitch: { stiffness: 0.60, damping: 0.72, felt: 0.93 }, roll: { stiffness: 0.12, damping: 0.16, felt: 0.7 }, lean: { outward: 0.30, wind: 0.040 },
  wake: { stern: POST - 10, step: 15, full: 8 },
}

export class CruiseShip extends Displacement {
  constructor(velocity) { super(velocity, CRUISE_SHIP) }

  slopeAbeam() {
    const c = Math.cos(this.heading), s = Math.sin(this.heading), level = (x, z) => waterHeight(x * c + z * s, z * c - x * s, 40)
    return SLOPES_AT.reduce((sum, x) => sum + level(x, REACH) - level(x, -REACH), 0) / (SLOPES_AT.length * 2 * REACH)
  }

  /** fins hold her steady until the seas outgrow them, and only while she has way on */
  float(beamwind, dt) {
    const { roll } = this, fins = smoothstep(Math.abs(this.speed), 2, 7), beaten = smoothstep(weather.force, 7, 11.5)
    this.loll = -(0.35 + 1.0 * beaten) * this.slopeAbeam() * (1 - 0.45 * fins * (1 - 0.5 * beaten))
    super.float(beamwind, dt)
    roll.speed *= Math.exp(-dt * 0.20 * fins)
    roll.speed -= roll.speed * Math.abs(roll.speed) * 1.6 * dt
  }
}
