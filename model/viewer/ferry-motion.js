import * as THREE from 'three'
import { breaker, breakerForce } from './breaker.js'
import { Displacement } from './displacement.js'
import { CABIN_DECK, CAR_DECK, PORTS, STERN, breadth } from './ferry-plan.js'
import { waterHeight, weather } from './sea.js'

const { clamp, lerp, smoothstep } = THREE.MathUtils
const REACH = 26, SLOPES_AT = [-42, 0, 42], RESPITE = 12, DEEPEST = 70, WAY_LOST_PER_SECOND = 0.3
const TONNES = 6283, WATERPLANE = 2950, STIFF_ACROSS = 3.4, STIFF_ALONG = 165, MOST_LIST = 0.8, MOST_TRIM = 0.10
const DRAINED_PER_SECOND = 0.022, SECONDS_TO_SETTLE = 4
const LOST_AT = 2300, SECONDS_LOST = 22, TURNS_OVER_AT = [0.86, 0.50], CAPSIZED = 2.6, SECONDS_TO_CAPSIZE = 16
const PORT_FLOW = 1.7

const FERRY = {
  breadth, stations: { from: -66, step: 12, count: 12 }, narrowest: 1, shortest: 9, swell: true,
  sides: [69, 66, 61, 54, 45, 34, 22, 10, -2, -14, -26, -38, -50, -60, -68], sample: { high: 1, back: 4, off: 0.3, top: CAR_DECK, wide: 5 }, bow: 40,
  speed: { full: 9.3, seconds: 15, lost: 0.5, cruise: 0.66, settled: 6.0, under: 3 }, turn: { sharpest: 0.045, at: 6, seconds: 3.6, rudder: 1.4, steadying: 30 }, blown: { back: 0.020, aside: 0.024 },
  heave: { stiffness: 1.05, damping: 1.05, felt: 0.96 }, pitch: { stiffness: 1.10, damping: 0.95, felt: 0.95 }, roll: { stiffness: 0.33, damping: 0.13, felt: 0.85 }, lean: { outward: 0.30, wind: 0.045 },
  wake: { stern: STERN + 5, step: 9, full: 7 },
}

export class Ferry extends Displacement {
  constructor(velocity) { super(velocity, FERRY) }

  renew() {
    Object.assign(this, { flood: 0, awash: 0, foundering: 0, over: 0, overSide: 1, list: 0, dip: 0, shifted: 0, respite: RESPITE })
    super.renew()
    this.heave.value = waterHeight(0, 0, this.spec.shortest)
  }

  slopeAbeam() {
    const c = Math.cos(this.heading), s = Math.sin(this.heading), level = (x, z) => waterHeight(x * c + z * s, z * c - x * s, 30)
    return SLOPES_AT.reduce((sum, x) => sum + level(x, REACH) - level(x, -REACH), 0) / (SLOPES_AT.length * 2 * REACH)
  }

  drive(helm, throttle, dt) {
    const laden = 1 - 0.6 * clamp(this.flood / LOST_AT, 0, 1), beamwind = super.drive(this.foundering ? 0 : helm, this.foundering ? 0 : throttle * laden, dt)
    if (this.foundering) this.speed *= Math.exp(-WAY_LOST_PER_SECOND * dt)
    this.founder(dt)
    return beamwind
  }

  float(beamwind, dt) {
    const { roll } = this, tender = smoothstep(weather.force, 7, 11.5), afloat = 1 - smoothstep(this.foundering, 0, 12)
    this.loll = this.leaning - (0.35 + 0.9 * tender) * this.slopeAbeam() * afloat
    super.float(beamwind, dt)
    roll.speed -= roll.speed * Math.abs(roll.speed) * 1.2 * dt
    if (this.respite || this.foundering) return
    roll.speed += 0.10 * breakerForce() * (breaker.dx * Math.sin(this.heading) + breaker.dz * Math.cos(this.heading)) * dt
    if (Math.abs(roll.value) < lerp(...TURNS_OVER_AT, clamp(this.flood / LOST_AT, 0, 1))) return
    this.overSide = Math.sign(roll.value)
    this.over = this.foundering = dt
  }

  /** the sea that comes in through the open ports along the car deck once she heels far enough */
  shipSeas({ depth, froth, open, columns, rows, cell }, dt) {
    if (this.foundering) return
    const { value: heel } = this.roll, c = Math.cos(this.heading), s = Math.sin(this.heading)
    for (let x = PORTS.from; x <= PORTS.to; x += cell) for (const side of [-1, 1]) {
      const wide = breadth(x, PORTS.sill), z = side * wide, level = waterHeight(x * c + z * s, z * c - x * s, 5) - (this.heave.value + this.pitch.value * x - heel * z), head = Math.min(level - PORTS.sill, 1.6)
      if (head <= 0) continue
      const more = PORT_FLOW * PORTS.open * head ** 1.5 * dt / cell, column = Math.round((x - STERN) / cell) + 1, row = Math.round(side * (wide - 1.6) / cell) + (rows - 1) / 2, i = row * columns + column
      if (open[i]) continue
      depth[i] += more
      froth[i] = Math.min(froth[i] + 3 * more, 1)
    }
  }

  carry(flow, cars, dt) {
    this.shipSeas(flow, dt)
    const { count, open, depth, bed, x, z, cell } = flow, area = cell ** 2, ease = 1 - Math.exp(-dt / SECONDS_TO_SETTLE), kept = Math.exp(-DRAINED_PER_SECOND * (this.respite ? 12 : 1) * dt)
    let volume = 0, across = cars.across, along = cars.along
    for (let i = 0; i < count; i++) {
      if (open[i] || bed[i] > CABIN_DECK - 0.1) continue
      if (!this.foundering) depth[i] *= kept
      volume += depth[i]
      across += depth[i] * z[i] * area
      along += depth[i] * (x[i] + STERN) * area
    }
    this.flood = volume * area
    const laden = TONNES + this.flood
    this.list += (clamp(across / (laden * STIFF_ACROSS), -MOST_LIST, MOST_LIST) - this.list) * ease
    this.dip += (clamp(along / (laden * STIFF_ALONG), -MOST_TRIM, MOST_TRIM) - this.dip) * ease
  }

  founder(dt) {
    this.respite = Math.max(this.respite - dt, 0)
    this.awash = Math.max(this.awash + (this.flood > LOST_AT ? this.flood / LOST_AT : -0.5) * dt, 0)
    if (this.awash > SECONDS_LOST || this.foundering) this.foundering += dt
    const going = this.foundering, side = Math.sign(this.list) || 1
    this.showing = 1 - smoothstep(going, 0, 8)
    if (this.over) this.over += dt
    this.settled = Math.min(this.flood / WATERPLANE, 1.6) + Math.min(0.012 * going ** 2, DEEPEST)
    this.trim = -this.dip + 0.22 * smoothstep(going, 4, 40)
    this.leaning = this.over ? this.overSide * lerp(0.7, CAPSIZED, smoothstep(this.over, 0, SECONDS_TO_CAPSIZE)) : this.list + side * 1.1 * smoothstep(going, 2, 40)
  }

  get deep() { return this.foundering ? this.settled : 0 }
}
