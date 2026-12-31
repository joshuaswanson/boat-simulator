import * as THREE from 'three'
import { advanceBreaker } from './breaker.js'
import { Vulnerable } from './foundering.js'
import { breadth, deckAt } from './galleon-plan.js'
import { Strain } from './galleon-strain.js'
import { WIND, advanceSea, weather } from './sea.js'

const { clamp, damp, degToRad, lerp, radToDeg, smoothstep } = THREE.MathUtils
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a))
const POLAR = [[0, -0.4], [50, 0.1], [68, 2.3], [90, 4.5], [120, 5.7], [150, 5.5], [180, 4.7]]
const CLOSEST = degToRad(76), RUNS_OFF_FROM = 8.5, QUARTERING = 0.75, SHORTENS_PER_SECOND = 0.22
const HULL_LEAN = 0.10, SAIL_LEAN = 0.95
const SHELTERED_BREEZE = 3, QUICKER = 0.55, LIVELIER = 0.35, DRAGS = 0.10, SLEWS = 0.05

const GALLEON = {
  breadth, stations: { from: -15.2, step: 2.2, count: 15 }, narrowest: 0.2, shortest: 4, swell: false,
  sides: [15.6, 14.8, 13.6, 12, 10, 7.6, 5, 2.4, -0.2, -2.8, -5.4, -8, -10.6, -13, -15], sample: { high: 0.3, back: 0.8, off: 0.06, top: 4.2, wide: 2 }, bow: 9,
  speed: { full: 5.7, seconds: 10, lost: 0, cruise: 1, settled: 3, under: 1.5 }, turn: { sharpest: 0.095, at: 3.6, seconds: 2.6, rudder: 1.8, steadying: 14 }, blown: { back: 0.02, aside: 0.022 },
  heave: { stiffness: 2.6, damping: 1.9, felt: 0.96 }, pitch: { stiffness: 2.5, damping: 1.6, felt: 0.93 }, roll: { stiffness: 0.80, damping: 0.42, felt: 0.80 }, lean: { outward: 0.09, wind: HULL_LEAN },
  wake: { stern: -12.5, step: 3.9, full: 5 },
  loss: {
    rail: x => deckAt(x) + 1.05, finds: 0.10, mostHead: 2.5, strained: [8.6, 12], working: 1.8, pumped: 0.5, drowns: [0.7, 1.2], shoved: 0.10,
    tonnes: 690, waterplane: 249, stiffAcross: 1.1, stiffAlong: 30, mostList: 0.42, mostTrim: 0.12, lostAt: 270, turnsOver: [1.08, 0.72], capsized: 2.5, secondsToCapsize: 11, sinks: 0.013, plunge: 0.42, deepest: 60,
  },
}

function polarSpeed(degrees) {
  const i = Math.max(1, POLAR.findIndex(p => p[0] >= degrees)), [a, u] = POLAR[i - 1], [b, v] = POLAR[i]
  return lerp(u, v, (degrees - a) / (b - a))
}

const kept = (blow, from, to) => 1 - smoothstep(blow, from, to)
export function canvasFor(blow) {
  const topsail = Math.max(1 - 0.34 * smoothstep(blow, 6.6, 7.4) - 0.28 * smoothstep(blow, 8.4, 9.2) - 0.38 * smoothstep(blow, 10.8, 11.5), 0)
  return { course: kept(blow, 7.7, 8.7), topsail, topgallant: kept(blow, 4.9, 5.7), mizzenTopsail: kept(blow, 6.6, 7.5), spanker: kept(blow, 7.4, 8.3), jib: kept(blow, 6.1, 6.9), staysail: kept(blow, 9.6, 10.5) }
}

export class Galleon extends Vulnerable {
  constructor(velocity) { super(velocity, { ...GALLEON, lean: { ...GALLEON.lean }, roll: { ...GALLEON.roll } }) }

  renew() {
    Object.assign(this, { power: 1, shortened: weather.force, brace: 0, wreckage: 0 })
    this.strain ??= new Strain(this)
    this.strain.mend()
    super.renew()
  }

  embark(heading) {
    super.embark(heading)
    this.shortened = weather.force
    this.holdCourse()
  }

  get sails() { return canvasFor(this.shortened) }

  holdCourse() {
    const upwind = Math.atan2(WIND.y, -WIND.x), off = wrap(this.heading - upwind)
    this.course = Math.abs(off) < CLOSEST ? upwind + CLOSEST * (Math.sign(off) || 1) : this.heading
  }

  step(t, dt, helm, throttle) {
    super.step(t, dt, helm, throttle)
    this.strain.update(dt)
  }

  autopilot() {
    if (weather.force < RUNS_OFF_FROM) return super.autopilot()
    const downwind = Math.atan2(-WIND.y, WIND.x), off = wrap(this.heading - downwind), wanted = downwind + QUARTERING * (Math.sign(off) || 1)
    return clamp(wrap(wanted - this.heading) * 4 - this.turning * this.spec.turn.steadying, -1, 1)
  }

  drive(helm, throttle, dt) {
    const c = Math.cos(this.heading), s = Math.sin(this.heading), fair = WIND.x * c - WIND.y * s, abeam = WIND.x * s + WIND.y * c, { turn, blown, speed } = this.spec
    const angle = radToDeg(Math.acos(clamp(-fair, -1, 1)))
    if (Math.abs(abeam) > 0.08) this.tack = Math.sign(abeam)
    this.side = damp(this.side, this.tack, 0.9, dt)
    this.power = clamp(this.power + throttle * 0.3 * dt, 0, 1)
    this.shortened += clamp(weather.force - this.shortened, -SHORTENS_PER_SECOND * dt, SHORTENS_PER_SECOND * dt)
    const { course, topsail, topgallant, spanker, staysail } = this.sails, area = 0.36 * course + 0.36 * topsail + 0.12 * topgallant + 0.10 * spanker + 0.06 * staysail, left = 1 - this.strain.lost
    this.flog = damp(this.flog, Math.max(kept(angle, 48, 64), 0.35 * kept(this.power, 0.05, 0.4)), 1.6, dt)
    this.brace = damp(this.brace, this.side * lerp(0.42, 0, smoothstep(angle, 75, 172)), 0.7, dt)
    this.ease = damp(this.ease, smoothstep(angle, 60, 170), 1, dt)
    const drawing = Math.sqrt(area * left) * this.power, breeze = weather.sheltered ? Math.max(weather.force, SHELTERED_BREEZE) : weather.force, under = polarSpeed(angle) * smoothstep(breeze, -1.5, 5.2) * smoothstep(breeze, 0, 1) * drawing, bare = 3.4 * Math.max(fair, 0) * smoothstep(weather.force, 7, 12) * (1 - drawing)
    const surfing = -2.2 * Math.sin(this.pitch.value) * smoothstep(weather.force, 5, 9)
    this.speed = damp(this.speed, under + bare + surfing, 1 / speed.seconds, dt)
    this.rudder = damp(this.rudder, helm, turn.rudder, dt)
    this.speed *= Math.exp(-DRAGS * Math.abs(this.wreckage) * dt)
    const steerage = (this.speed < -1 ? -1 : 1) * clamp(Math.abs(this.speed) / turn.at, 0.25 + 0.4 * smoothstep(weather.force, 7, 10), 1.15)
    this.turning = damp(this.turning, this.rudder * turn.sharpest * steerage, 1 / turn.seconds, dt)
    this.turning -= SLEWS * this.wreckage * clamp(this.speed / 3, 0, 1) * dt
    this.heading += this.turning * dt
    const beamwind = abeam * weather.wind, leeway = blown.aside * beamwind * (1 + 0.5 * drawing)
    this.spec.lean.wind = HULL_LEAN * (1 - 0.6 * this.strain.lost) + SAIL_LEAN * area * left * this.power * (1 - 0.7 * this.flog)
    this.spec.roll.stiffness = GALLEON.roll.stiffness * (1 + QUICKER * this.strain.lost)
    this.spec.roll.damping = GALLEON.roll.damping * (1 - LIVELIER * this.strain.lost)
    this.velocity.set(this.speed * c + leeway * s, -this.speed * s + leeway * c)
    advanceSea(this.velocity.x * dt, this.velocity.y * dt, dt)
    advanceBreaker(this.velocity.x * dt, this.velocity.y * dt, dt, weather.force, WIND, this.velocity, false)
    return beamwind
  }
}
