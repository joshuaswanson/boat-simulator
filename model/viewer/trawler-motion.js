import * as THREE from 'three'
import { breaker, breakerForce } from './breaker.js'
import { Displacement } from './displacement.js'
import { MAIN_DECK, STERN, breadth } from './trawler-plan.js'
import { WIND, waterHeight, weather } from './sea.js'

const { clamp, damp, lerp, smoothstep } = THREE.MathUtils
const RESPITE = 10, DEEPEST = 45, WAY_LOST_PER_SECOND = 0.35, SECONDS_TO_SETTLE = 1.6
const TONNES = 320, WATERPLANE = 156, STIFF_ACROSS = 1.05, STIFF_ALONG = 26, MOST_LIST = 0.55, MOST_TRIM = 0.11, FLOODED_AT = -7
const LEAKS_PER_SECOND = 0.026, PUMPED_PER_SECOND = 0.45, LOST_AT = 115, HATCH_COAMING = 14
const TURNS_OVER_AT = [1.00, 0.62], CAPSIZED = 2.85, SECONDS_TO_CAPSIZE = 8, SHOVED = 0.34
const DODGES_FROM = 6.5, REVS_IDLE = 0.32
const HANGS = 2.35, HIGH = 6.0, SWINGS_TO = 0.62, SWING_LOST = 0.34
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a))

const TRAWLER = {
  breadth, stations: { from: -11.6, step: 1.65, count: 15 }, narrowest: 0.3, shortest: 4, swell: false,
  sides: [13.0, 12.2, 11, 9.4, 7.4, 5.2, 2.8, 0.4, -2, -4.4, -6.8, -9.2, -11.6], sample: { high: 0.6, back: 1.2, off: 0.1, top: 3.6, wide: 2.2 }, bow: 7,
  speed: { full: 6.0, seconds: 8, lost: 0.55, cruise: 0.78, settled: 4.0, under: 1.6 }, turn: { sharpest: 0.15, at: 3.4, seconds: 1.8, rudder: 1.8, steadying: 9 }, blown: { back: 0.024, aside: 0.034 },
  heave: { stiffness: 5.4, damping: 3.0, felt: 0.98 }, pitch: { stiffness: 4.6, damping: 2.3, felt: 0.98 }, roll: { stiffness: 1.35, damping: 0.34, felt: 0.95 }, lean: { outward: 0.10, wind: 0.055 },
  wake: { stern: STERN, step: 3.0, full: 5.4 },
}

export class Trawler extends Displacement {
  constructor(velocity) { super(velocity, TRAWLER) }

  renew() {
    Object.assign(this, { flood: 0, hold: 0, foundering: 0, over: 0, overSide: 1, list: 0, dip: 0, respite: RESPITE, revs: 0.6, turned: this.turned ?? 0, bite: 1, across: { value: 0, speed: 0 }, along: { value: 0, speed: 0 }, thump: 0 })
    super.renew()
    this.heave.value = waterHeight(0, 0, this.spec.shortest)
  }

  /** once it blows a gale she turns her bow to the weather and rides it out there */
  autopilot() {
    const upwind = Math.atan2(WIND.y, -WIND.x), wanted = weather.force > DODGES_FROM ? upwind : this.course
    return clamp(wrap(wanted - this.heading) * 4 - this.turning * this.spec.turn.steadying, -1, 1)
  }

  get cruise() { return lerp(this.spec.speed.cruise, 0.5, smoothstep(weather.force, 6, 9)) }

  propellerDepth() {
    const { elements: m } = this.group.matrix, x = -9.98 * m[0] - 1.95 * m[4] + m[12], y = -9.98 * m[1] - 1.95 * m[5] + m[13], z = -9.98 * m[2] - 1.95 * m[6] + m[14]
    return waterHeight(x, z, 4) - y
  }

  drive(helm, throttle, dt) {
    const running = this.foundering ? 0 : throttle * (1 - 0.5 * clamp(this.hold / LOST_AT, 0, 1))
    this.bite = damp(this.bite, smoothstep(this.propellerDepth(), -0.3, 0.7), 6, dt)
    this.revs = damp(this.revs, this.foundering ? 0 : REVS_IDLE + (1 - REVS_IDLE) * Math.min(Math.abs(running), 1) * lerp(1.35, 1, this.bite), 1.4, dt)
    this.turned += Math.sign(running || 1) * this.revs * 16 * dt
    const beamwind = super.drive(this.foundering ? 0 : helm, running * lerp(0.3, 1, this.bite), dt)
    if (this.foundering) this.speed *= Math.exp(-WAY_LOST_PER_SECOND * dt)
    this.founder(dt)
    return beamwind
  }

  float(beamwind, dt) {
    const { roll, pitch } = this, rolling = roll.speed, pitching = pitch.speed
    this.loll = this.leaning
    super.float(beamwind, dt)
    roll.speed -= roll.speed * Math.abs(roll.speed) * 0.45 * dt
    this.sway(this.across, roll.value, (roll.speed - rolling) / dt, dt)
    this.sway(this.along, pitch.value, (pitch.speed - pitching) / dt, dt)
    if (this.respite || this.foundering) return
    roll.speed += SHOVED * breakerForce() * (breaker.dx * Math.sin(this.heading) + breaker.dz * Math.cos(this.heading)) * dt
    if (Math.abs(roll.value) < lerp(...TURNS_OVER_AT, clamp((this.hold + 0.4 * this.flood) / LOST_AT, 0, 1))) return
    this.overSide = Math.sign(roll.value)
    this.over = this.foundering = dt
  }

  /** the full net hangs plumb while the gantry it swings from is thrown about */
  sway(swing, tilt, jerked, dt) {
    const n = Math.ceil(dt * 120), step = dt / n
    for (let i = 0; i < n; i++) {
      swing.speed += (-9.81 / HANGS * Math.sin(swing.value + tilt) - (HIGH / HANGS - 1) * 0.35 * clamp(jerked, -4, 4) - SWING_LOST * swing.speed) * step
      swing.value += swing.speed * step
      if (Math.abs(swing.value) < SWINGS_TO) continue
      this.thump = Math.max(this.thump, Math.abs(swing.speed))
      swing.value = Math.sign(swing.value) * SWINGS_TO
      swing.speed *= -0.25
    }
  }

  /** the seas trapped on the working deck behind its bulwarks, and what of them finds the hatches */
  carry({ count, open, depth, bed, x, z, cell }, dt) {
    const area = cell ** 2, ease = 1 - Math.exp(-dt / SECONDS_TO_SETTLE)
    let volume = 0, across = 0, along = 0
    for (let i = 0; i < count; i++) {
      if (open[i] || bed[i] > MAIN_DECK + 0.1) continue
      const held = Math.min(depth[i], 1.8)
      volume += held
      across += held * z[i]
      along += held * (x[i] + STERN)
    }
    this.flood = volume * area
    if (!this.foundering) {
      const working = this.respite ? 0 : 0.75 * smoothstep(weather.force, 9.5, 12), below = this.respite ? 0 : LEAKS_PER_SECOND * Math.max(this.flood - HATCH_COAMING, 0)
      this.hold = clamp(this.hold + (below + working - PUMPED_PER_SECOND) * dt, 0, 2 * LOST_AT)
    }
    const laden = TONNES + this.flood + this.hold, slack = 1 + 1.2 * clamp(this.hold / LOST_AT, 0, 1)
    this.list += (clamp(slack * across * area / (laden * STIFF_ACROSS), -MOST_LIST, MOST_LIST) - this.list) * ease
    this.dip += (clamp((along * area + this.hold * FLOODED_AT) / (laden * STIFF_ALONG), -MOST_TRIM, MOST_TRIM) - this.dip) * ease
  }

  founder(dt) {
    this.respite = Math.max(this.respite - dt, 0)
    if (this.hold > LOST_AT || this.foundering) this.foundering += dt
    const going = this.foundering, side = Math.sign(this.list) || 1
    this.showing = 1 - smoothstep(going, 0, 6)
    if (this.over) this.over += dt
    this.settled = Math.min(this.hold + 0.5 * this.flood, 1.3 * LOST_AT) / WATERPLANE + (this.over ? Math.min(0.012 * Math.max(going - 14, 0) ** 2, DEEPEST) : Math.min(0.020 * going ** 2, DEEPEST))
    this.trim = this.dip + (this.over ? 0.12 : 0.62) * smoothstep(going, 3, 24)
    this.leaning = this.over ? this.overSide * lerp(0.7, CAPSIZED, smoothstep(this.over, 0, SECONDS_TO_CAPSIZE)) : this.list + side * 0.35 * smoothstep(going, 2, 20)
  }

  get deep() { return this.foundering ? this.settled : 0 }
}
