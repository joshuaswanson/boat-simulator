import * as THREE from 'three'
import { Vulnerable } from './foundering.js'
import { BREAK, DECK, FORECASTLE, POST, breadth } from './freighter-plan.js'
import { waterHeight, weather } from './sea.js'

const { smoothstep } = THREE.MathUtils, REACH = 34, SLOPES_AT = [-45, 0, 45]

const FREIGHTER = {
  breadth, stations: { from: -98, step: 16, count: 13 }, narrowest: 1, shortest: 11, swell: true,
  sides: [98, 94, 88, 80, 70, 58, 44, 30, 16, 2, -12, -26, -40, -54, -68, -82, -95], sample: { high: 1, back: 4, off: 0.3, top: DECK, wide: 6 }, bow: 52,
  speed: { full: 11.2, seconds: 22, lost: 0.45, cruise: 0.62, settled: 6.3, under: 3.5 }, turn: { sharpest: 0.032, at: 8, seconds: 5, rudder: 1.2, steadying: 40 }, blown: { back: 0.016, aside: 0.014 },
  heave: { stiffness: 0.60, damping: 0.74, felt: 0.96 }, pitch: { stiffness: 0.74, damping: 0.66, felt: 0.95 }, roll: { stiffness: 0.20, damping: 0.10, felt: 1.0 }, lean: { outward: 0.18, wind: 0.030 },
  wake: { stern: POST - 6, step: 13, full: 8 },
  loss: {
    rail: x => x > BREAK ? FORECASTLE + 1.2 : DECK + 0.5, finds: 0.12, mostHead: 4, strained: [11.2, 12], working: 27, pumped: 12, drowns: [0.35, 0.6], shoved: 0.01,
    tonnes: 45000, waterplane: 5006, stiffAcross: 1.6, stiffAlong: 230, mostList: 0.42, mostTrim: 0.07, lostAt: 13000, turnsOver: [0.95, 0.60], capsized: 2.2, secondsToCapsize: 24, sinks: 0.014, plunge: 0.24, deepest: 120,
  },
}

export class Freighter extends Vulnerable {
  constructor(velocity) { super(velocity, FREIGHTER) }

  slopeAbeam() {
    const c = Math.cos(this.heading), s = Math.sin(this.heading), level = (x, z) => waterHeight(x * c + z * s, z * c - x * s, 40)
    return SLOPES_AT.reduce((sum, x) => sum + level(x, REACH) - level(x, -REACH), 0) / (SLOPES_AT.length * 2 * REACH)
  }

  tenderness() { return -(0.5 + 1.5 * smoothstep(weather.force, 7.5, 12)) * this.slopeAbeam() }

  float(beamwind, dt) {
    const { roll } = this
    super.float(beamwind, dt)
    roll.speed -= roll.speed * Math.abs(roll.speed) * 1.6 * dt
  }
}
