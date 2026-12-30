import * as THREE from 'three'
import { LINES, STERN, breadth } from './kayak-plan.js'
import { OpenBoat } from './open-boat.js'
import { weather } from './sea.js'

const { clamp, damp, lerp, smoothstep } = THREE.MathUtils
const CYCLES_PER_SECOND = 0.31, PIVOTS = 0.20, SWINGS = 0.020, ROCKS = 0.022, THROUGH_WATER = 0.78, THROUGH_AIR = 1.55
const HANGS = 2.7, ROLLS_UP_IN = 1.7, SETTLES_IN = 0.5, BEATEN_FROM = 9, TIRES_AFTER = 3, RESTS_FOR = 45, CAPSIZED = 2.95, FILM = 0.008

const KAYAK = {
  breadth, stations: { from: -2.1, step: 0.35, count: 13 }, narrowest: 0.03, shortest: 1.6, swell: false,
  sides: [2.0, 1.5, 0.9, 0.2, -0.5, -1.2, -1.9], sample: { high: 0.08, back: 0.4, off: 0.03, top: 0.25, wide: 0.3 }, bow: 1.2,
  speed: { full: 2.05, seconds: 1.5, lost: 0.45, cruise: 0.78, settled: 1.2, under: 0.7 }, turn: { sharpest: 0.36, at: 1.3, seconds: 0.55, rudder: 3.2, steadying: 2.6 }, blown: { back: 0.024, aside: 0.034 },
  heave: { stiffness: 105, damping: 14, felt: 1 }, pitch: { stiffness: 75, damping: 11, felt: 1 }, roll: { stiffness: 62, damping: 9, felt: 0.8 }, lean: { outward: -0.10, wind: 0.12 },
  wake: { stern: -2.15, step: 0.9, full: 5.2 },
  open: { stern: STERN, tonnes: 0.10, floats: 1.7, stiffAcross: 0.16, stiffAlong: 2.2, awash: 0.09, secondsAwash: Infinity, shove: 3.0, turnsOverAt: [0.66, 0.50], liesAwash: 0, leans: 0 },
}

export const immersed = stroke => smoothstep(Math.abs(Math.sin(2 * Math.PI * stroke)), 0, 0.85)

/** a decked hull with bulkheads: she cannot fill and sink, but she is easily rolled over and has to be rolled back up with the paddle */
export class Kayak extends OpenBoat {
  constructor(velocity) {
    super(velocity, KAYAK)
  }

  renew() {
    Object.assign(this, { stroke: 0.02, effort: 0, sweeping: 0, tired: 0, rolling: 0, rollsUp: false, cameUp: false })
    super.renew()
  }

  /** the share of its bite that the blade on one side gives up while the other side sweeps her round */
  idles(side) { return clamp(-this.sweeping * side, 0, 1) }

  drive(helm, throttle, dt) {
    const working = this.over ? 0 : 1, wanted = working * clamp(Math.max(Math.abs(throttle), 0.7 * Math.abs(helm)), 0, 1), way = throttle < -0.05 ? -1 : 1
    this.effort = damp(this.effort, wanted, 1.5, dt)
    this.sweeping = damp(this.sweeping, working * helm * (1 - Math.min(Math.abs(throttle), 1) * 0.75), 2, dt)
    this.stroke = (this.stroke + way * CYCLES_PER_SECOND * lerp(0.75, 1.08, this.effort) * smoothstep(this.effort, 0.02, 0.12) * lerp(THROUGH_AIR, THROUGH_WATER, immersed(this.stroke)) * dt + 1) % 1
    const angle = 2 * Math.PI * this.stroke, pull = Math.abs(Math.sin(angle)), side = Math.sign(Math.sin(angle)), bite = this.effort * pull * (1 - this.idles(side))
    this.turning += working * (PIVOTS * helm * pull * 1.6 + SWINGS * side * way * bite * 4) * dt
    this.leaning = ROCKS * side * bite
    const laden = 1 - 0.45 * clamp(this.flood / this.open.awash, 0, 1), beamwind = super.drive(working * helm, throttle * working * laden * (0.90 + 0.16 * pull), dt)
    this.takeOnWater(dt)
    return beamwind
  }

  held(depth, i) { return LINES.cockpit[i] ? depth : Math.min(depth, FILM) }

  takeOnWater(dt) {
    super.takeOnWater(dt)
    this.tired = Math.max(this.tired - dt / RESTS_FOR, 0)
    if (!this.over) {
      this.loll += this.leaning
      this.rolling = 0
      this.rollsUp = weather.force < BEATEN_FROM && this.tired < TIRES_AFTER
      return
    }
    if (!this.rollsUp) return
    this.rolling = clamp((this.over - HANGS) / ROLLS_UP_IN, 0, 1)
    const up = smoothstep(this.rolling, 0, 1)
    this.settled = lerp(this.settled, 0, up)
    if (this.over > HANGS) this.loll = this.overSide * lerp(CAPSIZED, 2 * Math.PI, up)
    if (this.over < HANGS + ROLLS_UP_IN + SETTLES_IN) return
    this.roll.value -= this.overSide * 2 * Math.PI
    this.loll = this.over = this.foundering = this.rolling = 0
    this.tired++
    this.cameUp = true
  }

  /** gone over for good */
  get lost() { return this.over > 0 && !this.rollsUp }
}
