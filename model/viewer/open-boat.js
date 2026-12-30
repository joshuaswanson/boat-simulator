import * as THREE from 'three'
import { breaker, breakerForce } from './breaker.js'
import { Displacement } from './displacement.js'
import { waterHeight, weather } from './sea.js'

const { clamp, lerp, smoothstep } = THREE.MathUtils
const RESPITE = 8, MOST_LIST = 0.6, MOST_TRIM = 0.14, SECONDS_TO_SETTLE = 0.7, DRAINED_PER_SECOND = 0.0015
const CAPSIZED = 2.95, FLOATS_KEEL_UP = -0.04, FALLS = 9.5, LIFTS = 22, SWIFTEST = 4.5, NODS = 5, NOD = 1.8, TIPS = 6

/** a small undecked boat that fills over her gunwales, founders awash or is rolled over */
export class OpenBoat extends Displacement {
  constructor(velocity, spec) {
    super(velocity, spec)
    this.open = spec.open
  }

  renew() {
    Object.assign(this, { flood: 0, awash: 0, foundering: 0, over: 0, overSide: 1, list: 0, dip: 0, respite: RESPITE })
    super.renew()
    this.heave.value = waterHeight(0, 0, this.spec.shortest)
  }

  float(beamwind, dt) {
    const was = [this.heave.speed, this.pitch.speed, this.roll.speed]
    super.float(beamwind, dt)
    this.heave.speed = clamp(this.heave.speed, Math.max(was[0] - FALLS * dt, -SWIFTEST), Math.min(was[0] + LIFTS * dt, SWIFTEST))
    this.pitch.speed = clamp(this.pitch.speed, Math.max(was[1] - NODS * dt, -NOD), Math.min(was[1] + NODS * dt, NOD))
    this.roll.speed = clamp(this.roll.speed, was[2] - TIPS * dt, was[2] + TIPS * dt)
    if (this.respite || this.foundering) return
    const abeam = breaker.dx * Math.sin(this.heading) + breaker.dz * Math.cos(this.heading)
    this.roll.speed += this.open.shove * breakerForce() * abeam * dt
    if (Math.abs(this.roll.value) < lerp(...this.open.turnsOverAt, clamp(this.flood / this.open.awash, 0, 1))) return
    this.overSide = Math.sign(this.roll.value)
    this.over = this.foundering = dt
  }

  carry({ count, open, depth, x, z, cell }, dt) {
    let volume = 0, across = 0, along = 0
    for (let i = 0; i < count; i++) {
      if (open[i]) continue
      const held = this.held(depth[i], i)
      volume += held
      across += held * z[i]
      along += held * (x[i] + this.open.stern)
    }
    const area = cell ** 2, laden = this.open.tonnes + volume * area, ease = 1 - Math.exp(-dt / SECONDS_TO_SETTLE)
    this.flood = volume * area
    this.list += (clamp(across * area / (laden * this.open.stiffAcross), -MOST_LIST, MOST_LIST) - this.list) * ease
    this.dip += (clamp(along * area / (laden * this.open.stiffAlong), -MOST_TRIM, MOST_TRIM) - this.dip) * ease
    if (!volume || this.foundering) return
    const kept = this.respite ? Math.exp(-0.5 * dt) : Math.max(1 - DRAINED_PER_SECOND * dt / this.flood, 0)
    for (let i = 0; i < count; i++) if (!open[i]) depth[i] *= kept
  }

  /** how much of the water standing over one spot weighs on her */
  held(depth) { return depth }

  takeOnWater(dt) {
    this.respite = Math.max(this.respite - dt, 0)
    if (this.respite) this.flood = Math.min(this.flood, 0.5)
    this.awash = Math.max(this.awash + (this.flood > this.open.awash ? this.flood / this.open.awash : -2) * dt, 0)
    if (this.awash > this.open.secondsAwash || this.foundering) this.foundering += dt
    const going = this.foundering
    this.settled = lerp(Math.min(this.flood / this.open.floats, 0.34), this.over ? FLOATS_KEEL_UP : this.open.liesAwash, smoothstep(going, 0, this.over ? 3 : 7))
    if (this.over) this.over += dt
    this.trim = -this.dip
    this.loll = this.over ? this.overSide * CAPSIZED * smoothstep(this.over, 0, 2.6) : this.list + this.open.leans
  }

  get launching() { return this.respite > RESPITE - 5 }

  get deep() { return this.foundering && !this.over ? this.settled : 0 }
}
