import * as THREE from 'three'
import { breakerForce } from './breaker.js'
import { weather } from './sea.js'

const { smoothstep } = THREE.MathUtils
const NAMES = ['fore', 'main', 'mizzen'], CANVAS = { fore: 0.40, main: 0.46, mizzen: 0.14 }, TOP_SHARE = 0.45
const EASY = 0.42, BLOW = 0.16, LAID_FLAT = 1.75, SNAPS_LAID_FLAT = 0.45
const LASTS = { top: [4, 24], low: [11, 48] }, TEARS_FREE_AFTER = [50, 110], KNOCKED_LOOSE = 1.5, UNDER = 6

const between = ([low, high]) => low + (high - low) * Math.random()

/** what the wind and the rolling do to a ship's masts, each in two lengths: the topmast, and the lower mast that carries it */
export class Strain {
  constructor(ship) {
    this.ship = ship
    this.mend()
  }

  mend() {
    this.masts = Object.fromEntries(NAMES.map(name => [name, Object.fromEntries(['top', 'low'].map(part => [part, { worn: 0, lasts: between(LASTS[part]), broken: false, free: false, hanging: 0, holds: between(TEARS_FREE_AFTER) }]))]))
    this.laidFlat = false
    this.events = []
  }

  stands(name, part) {
    const { top, low } = this.masts[name]
    return !low.broken && (part === 'low' || !top.broken)
  }

  get goneUnder() { return this.ship.deep > UNDER }

  /** how much of the rig has gone, from 0 to 1 */
  get lost() { return NAMES.reduce((sum, name) => sum + CANVAS[name] * (this.masts[name].low.broken ? 1 : this.masts[name].top.broken ? TOP_SHARE : 0), 0) }

  snap(name, part) {
    if (!this.stands(name, part)) return
    const { top, low } = this.masts[name]
    if (part === 'low') top.free = top.broken
    ;(part === 'low' ? low : top).broken = true
    this.events.push({ name, part })
  }

  knock(name, part, force) { this.masts[name][part].hanging += KNOCKED_LOOSE * force }

  bear(dt) {
    const { ship } = this, gale = smoothstep(weather.force, 10.2, 12), thrown = Math.max(Math.abs(ship.roll.value) + Math.abs(ship.roll.speed) - EASY, 0)
    const load = gale * (thrown + BLOW * Math.abs(breakerForce())) * dt
    if (load) for (const name of NAMES) for (const part of ['top', 'low']) {
      const length = this.masts[name][part]
      length.worn += load * (name === 'mizzen' ? 0.6 : 1)
      if (length.worn > length.lasts) this.snap(name, part)
    }
    if (!this.laidFlat && Math.abs(ship.roll.value) > LAID_FLAT) {
      this.laidFlat = true
      for (const name of NAMES) if (Math.random() < SNAPS_LAID_FLAT) this.snap(name, Math.random() < 0.5 ? 'top' : 'low')
    }
  }

  update(dt) {
    if (!this.goneUnder) this.bear(dt)
    for (const name of NAMES) for (const length of Object.values(this.masts[name])) {
      if (!length.broken || length.free) continue
      length.hanging += dt
      length.free = length.hanging > length.holds || this.goneUnder
    }
  }
}
