import * as THREE from 'three'
import { breaker, breakerForce } from './breaker.js'
import { Displacement } from './displacement.js'
import { AXLE, MAIN_DECK, STERN, WHEEL, breadth } from './steamboat-plan.js'
import { waterHeight, weather } from './sea.js'

const { clamp, damp, lerp, smoothstep } = THREE.MathUtils
const RESPITE = 10, DEEPEST = 45, WAY_LOST_PER_SECOND = 0.35, SECONDS_TO_SETTLE = 2.5
const TONNES = 455, WATERPLANE = 372, STIFF_ACROSS = 3.0, STIFF_ALONG = 90, MOST_LIST = 0.6, MOST_TRIM = 0.09
const LEAKS_PER_SECOND = 0.020, PUMPED_PER_SECOND = 0.55, LOST_AT = 330, HATCH_COAMING = 6
const TURNS_OVER_AT = [0.80, 0.50], CAPSIZED = 2.7, SECONDS_TO_CAPSIZE = 11
const TURNS_PER_METRE = 1.22 / WHEEL.radius, SPINS_UP = 1.6, RACES = 1.5
const STACKS_STAND = 26, FALLS_AT = 1.5, LIES_AT = Math.PI / 2 - 0.02

const STEAMBOAT = {
  breadth, stations: { from: -17.4, step: 2.6, count: 15 }, narrowest: 0.4, shortest: 4, swell: false,
  sides: [20.8, 19.6, 18, 16, 13.4, 10.4, 7, 3.4, -0.4, -4.2, -8, -11.6, -14.8, -17.6], sample: { high: 0.4, back: 1.4, off: 0.1, top: 0.7, wide: 1.4 }, bow: 12,
  speed: { full: 5.0, seconds: 9, lost: 0.55, cruise: 0.8, settled: 3.6, under: 1.5 }, turn: { sharpest: 0.085, at: 3.4, seconds: 2.4, rudder: 1.6, steadying: 14 }, blown: { back: 0.030, aside: 0.052 },
  heave: { stiffness: 6.4, damping: 4.0, felt: 0.97 }, pitch: { stiffness: 5.4, damping: 3.2, felt: 0.95 }, roll: { stiffness: 1.7, damping: 0.62, felt: 0.95 }, lean: { outward: 0.10, wind: 0.10 },
  wake: { stern: -21, step: 3.9, full: 4.6 },
}

export class Steamboat extends Displacement {
  constructor(velocity) { super(velocity, STEAMBOAT) }

  renew() {
    Object.assign(this, { flood: 0, hold: 0, foundering: 0, over: 0, overSide: 1, list: 0, dip: 0, respite: RESPITE, turned: this.turned ?? 0, spin: 1.2, bite: 1, strain: 0, falling: 0, fallSpeed: 0, fallSide: 1 })
    super.renew()
    this.heave.value = waterHeight(0, 0, this.spec.shortest)
  }

  /** how deep the lowest buckets stand in the water, in metres */
  dipping() {
    const { group: { matrix: { elements: m } } } = this, x = m[0] * AXLE.x + m[4] * AXLE.y + m[12], y = m[1] * AXLE.x + m[5] * AXLE.y + m[13], z = m[2] * AXLE.x + m[6] * AXLE.y + m[14]
    return waterHeight(x, z, 4) - y + WHEEL.radius
  }

  drive(helm, throttle, dt) {
    const steaming = this.foundering ? 0 : throttle * (1 - 0.55 * clamp(this.hold / LOST_AT, 0, 1))
    this.dipped = this.dipping()
    this.bite = damp(this.bite, smoothstep(this.dipped, -0.1, 0.5), 5, dt)
    const drowned = smoothstep(this.dipped, 1.6, 4.5), wanted = steaming * this.spec.speed.full * TURNS_PER_METRE * lerp(RACES, 1 - 0.5 * drowned, this.bite)
    this.spin = damp(this.spin, wanted, this.foundering ? 0.5 : SPINS_UP, dt)
    this.turned = (this.turned + this.spin * dt) % (2 * Math.PI)
    const beamwind = super.drive(this.foundering ? 0 : helm, steaming * lerp(0.25, 1, this.bite), dt)
    if (this.foundering) this.speed *= Math.exp(-WAY_LOST_PER_SECOND * dt)
    this.founder(dt)
    this.loseStacks(beamwind, dt)
    return beamwind
  }

  float(beamwind, dt) {
    const { roll } = this
    this.loll = this.leaning
    super.float(beamwind, dt)
    roll.speed -= roll.speed * Math.abs(roll.speed) * 0.9 * dt
    if (this.respite || this.foundering) return
    roll.speed += 0.20 * breakerForce() * (breaker.dx * Math.sin(this.heading) + breaker.dz * Math.cos(this.heading)) * dt
    if (Math.abs(roll.value) < lerp(...TURNS_OVER_AT, clamp(this.hold / LOST_AT, 0, 1))) return
    this.overSide = Math.sign(roll.value)
    this.over = this.foundering = dt
  }

  /** the water standing on the open main deck, and what of it finds the hatches and seams into the hold */
  carry({ count, open, depth, bed, x, z, cell }, dt) {
    const area = cell ** 2, ease = 1 - Math.exp(-dt / SECONDS_TO_SETTLE)
    let volume = 0, across = 0, along = 0
    for (let i = 0; i < count; i++) {
      if (open[i] || bed[i] > MAIN_DECK + 0.1) continue
      volume += depth[i]
      across += depth[i] * z[i]
      along += depth[i] * (x[i] + STERN)
    }
    this.flood = volume * area
    if (!this.foundering) {
      const working = this.respite ? 0 : 0.5 * smoothstep(weather.force, 8, 12), below = this.respite ? 0 : LEAKS_PER_SECOND * Math.max(this.flood - HATCH_COAMING, 0)
      this.hold = clamp(this.hold + (below + working - PUMPED_PER_SECOND) * dt, 0, 2 * LOST_AT)
    }
    const laden = TONNES + this.flood + this.hold, slack = 1 + 1.4 * clamp(this.hold / LOST_AT, 0, 1)
    this.list += (clamp(slack * across * area / (laden * STIFF_ACROSS), -MOST_LIST, MOST_LIST) - this.list) * ease
    this.dip += (clamp(along * area / (laden * STIFF_ALONG), -MOST_TRIM, MOST_TRIM) - this.dip) * ease
  }

  founder(dt) {
    this.respite = Math.max(this.respite - dt, 0)
    if (this.hold > LOST_AT || this.foundering) this.foundering += dt
    const going = this.foundering, side = Math.sign(this.list) || 1
    this.showing = 1 - smoothstep(going, 0, 6)
    if (this.over) this.over += dt
    this.settled = Math.min(this.hold + 0.5 * this.flood, 1.2 * LOST_AT) / WATERPLANE + Math.min(0.016 * going ** 2, DEEPEST)
    this.trim = -this.dip + 0.20 * smoothstep(going, 3, 26)
    this.leaning = this.over ? this.overSide * lerp(0.6, CAPSIZED, smoothstep(this.over, 0, SECONDS_TO_CAPSIZE)) : this.list + side * 0.5 * smoothstep(going, 2, 24)
  }

  /** the tall stacks stand only by their guys, which part once wind and rolling have worked them long enough */
  loseStacks(beamwind, dt) {
    const { roll } = this, whipped = Math.hypot(roll.speed, this.pitch.speed) * 1.6 + Math.hypot(roll.value, this.pitch.value) * 1.2 + (weather.wind / 34) ** 2
    if (!this.respite) this.strain += Math.max(whipped - 0.85, 0) * dt * smoothstep(weather.force, 6.5, 9) * 2.2 + (this.over ? 40 * dt : 0)
    if (this.strain < STACKS_STAND && !this.falling) return
    if (!this.falling) {
      this.fallSide = Math.sign(this.over ? this.overSide : roll.value + 0.02 * beamwind) || 1
      this.falling = 0.02
      this.fallSpeed = 0.1
    }
    if (this.falling >= LIES_AT) return
    this.fallSpeed += FALLS_AT * Math.max(Math.sin(this.falling + this.fallSide * roll.value), 0.03) * dt
    this.falling = Math.min(this.falling + this.fallSpeed * dt, LIES_AT)
    if (this.falling === LIES_AT) this.crashed = true
  }

  get deep() { return this.foundering ? this.settled : 0 }
}
