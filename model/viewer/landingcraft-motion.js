import * as THREE from 'three'
import { breaker, breakerForce } from './breaker.js'
import { Displacement } from './displacement.js'
import { STEM, STERN, WELL, breadth } from './landingcraft-plan.js'
import { waterHeight, weather } from './sea.js'

const { clamp, damp, lerp, smoothstep } = THREE.MathUtils
const RESPITE = 10, DEEPEST = 25
const TONNES = 8.7, FLOATS = 28.6, STIFF_ACROSS = 2.6, STIFF_ALONG = 34, MOST_LIST = 0.7, MOST_TRIM = 0.22
const AWASH = 12, SECONDS_AWASH = 14, SECONDS_TO_SETTLE = 0.9, PUMPED_PER_SECOND = 0.012
const DROWNS_ENGINE = 6.5, STARTS_BELOW = 1.5, SECONDS_TO_CHOKE = 3, SECONDS_TO_START = 5
const SHOVE = 0.62, TURNS_OVER_AT = [1.15, 0.6], CAPSIZED = 2.7
const FALLS = 8, LIFTS = 13, SWIFTEST = 4.5, NODS = 2.4, NOD = 1.3, TIPS = 2.6
const YAWED_BY_SEAS = 0.55, BLUFF = 0.45

const CRAFT = {
  breadth, stations: { from: -5.1, step: 0.8, count: 13 }, narrowest: 0.15, shortest: 3, swell: false,
  sides: [4.4, 3.7, 2.8, 1.7, 0.5, -0.8, -2.1, -3.5, -4.9], sample: { high: 0.15, back: 0.5, off: 0.05, top: 1.1, wide: 0.5 }, bow: 2.5,
  speed: { full: 5.2, seconds: 3.2, lost: 0.35, cruise: 0.62, settled: 2.6, under: 1 }, turn: { sharpest: 0.36, at: 3.2, seconds: 0.9, rudder: 2.6, steadying: 5 }, blown: { back: 0.03, aside: 0.036 },
  heave: { stiffness: 19, damping: 5.2, felt: 0.98 }, pitch: { stiffness: 9.5, damping: 3.6, felt: 0.96 }, roll: { stiffness: 9, damping: 2.7, felt: 0.84 }, lean: { outward: 0.06, wind: 0.07 },
  wake: { stern: STERN, step: 1.5, full: 4.6 },
}
const FACED = [-0.9, -0.3, 0.3, 0.9]

export class LandingCraft extends Displacement {
  constructor(velocity) {
    super(velocity, CRAFT)
    this.spots.push(...FACED.map(z => ({ x0: STEM - 0.35, z0: z, side: Math.sign(z), nx: 1, nz: 0.35 * z, flare: 0.5, level: 0, rise: 0, burst: 0, isBow: true, faces: true })))
  }

  renew() {
    Object.assign(this, { flood: 0, awash: 0, foundering: 0, over: 0, overSide: 1, list: 0, dip: 0, respite: RESPITE, running: true, choking: 0, revs: 0.4 })
    super.renew()
    this.heave.value = waterHeight(0, 0, this.spec.shortest)
  }

  drive(helm, throttle, dt) {
    this.mindTheEngine(dt)
    const power = this.running ? throttle : 0, laden = 1 - 0.6 * clamp(this.flood / AWASH, 0, 1), climbing = 1 - 1.2 * clamp(Math.sin(this.pitch.value), 0, BLUFF)
    this.revs = damp(this.revs, this.running ? Math.abs(power) : 0, 2.2, dt)
    this.turning += this.slewed() * dt
    const beamwind = super.drive(this.foundering ? 0 : helm, power * laden * climbing, dt)
    this.takeOnWater(dt)
    return beamwind
  }

  mindTheEngine(dt) {
    const wrong = this.running ? this.flood > DROWNS_ENGINE || this.foundering > 0 : this.flood < STARTS_BELOW && !this.foundering
    this.choking = wrong ? this.choking + dt : 0
    if (this.choking < (this.running ? SECONDS_TO_CHOKE : SECONDS_TO_START)) return
    this.running = !this.running
    this.choking = 0
  }

  /** a sea lifting one bow and the opposite quarter swings the flat ends round */
  slewed() {
    const c = Math.cos(this.heading), s = Math.sin(this.heading), level = (x, z) => waterHeight(x * c + z * s, z * c - x * s, this.spec.shortest), slope = x => level(x, 1.3) - level(x, -1.3)
    return YAWED_BY_SEAS * clamp(slope(4) - slope(-4.5), -1.2, 1.2) * smoothstep(weather.force, 2, 5)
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
    const pumped = this.running ? PUMPED_PER_SECOND : PUMPED_PER_SECOND / 3, kept = this.respite ? Math.exp(-0.4 * dt) : Math.max(1 - pumped * dt / this.flood, 0)
    for (let i = 0; i < count; i++) if (!open[i]) depth[i] *= kept
  }

  /** heavy spray thrown up by the ramp falls into the well behind it */
  drench({ count, open, depth, froth, x, z, cell }, tonnes) {
    const wet = this.drenched ??= Array.from({ length: count }, (_, i) => i).filter(i => !open[i] && x[i] + STERN > 1.5 && x[i] + STERN < WELL.to && Math.abs(z[i]) < WELL.wide)
    for (const i of wet) {
      const more = tonnes * 2 * Math.random() / (wet.length * cell ** 2)
      depth[i] += more
      froth[i] = Math.min(froth[i] + more * 25, 1)
    }
  }

  takeOnWater(dt) {
    this.respite = Math.max(this.respite - dt, 0)
    if (this.respite) this.flood = Math.min(this.flood, DROWNS_ENGINE)
    this.awash = Math.max(this.awash + (this.flood > AWASH ? (this.flood / AWASH) ** 3 : -2) * dt, 0)
    if (this.awash > SECONDS_AWASH || this.foundering) this.foundering += dt
    const going = this.foundering
    this.settled = Math.min(this.flood / FLOATS, 0.85) + Math.min(0.03 * going ** 2, DEEPEST)
    if (this.over) this.over += dt
    this.trim = -this.dip + 0.6 * smoothstep(going, 0, 14)
    this.loll = this.over ? this.overSide * CAPSIZED * smoothstep(this.over, 0, 3.2) : this.list + (Math.sign(this.list) || 1) * 0.6 * smoothstep(going, 1, 14)
  }

  get launching() { return this.respite > RESPITE - 5 }

  get deep() { return this.foundering ? this.settled : 0 }
}
