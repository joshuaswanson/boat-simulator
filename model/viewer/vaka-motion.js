import * as THREE from 'three'
import { advanceBreaker, breaker, breakerForce } from './breaker.js'
import { Displacement } from './displacement.js'
import { breadth } from './vaka-plan.js'
import { WIND, advanceSea, waterHeight, weather } from './sea.js'

const { clamp, damp, degToRad, lerp, radToDeg, smoothstep } = THREE.MathUtils
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a))
const POLAR = [[0, 0], [48, 0.1], [62, 2.6], [80, 4.9], [105, 6.1], [135, 6.3], [160, 5.4], [180, 4.7]]
const CLOSEST = degToRad(70), RUNS_OFF_FROM = 7.5, QUARTERING = 0.6, SECONDS_TO_BRAIL = 7, SCULLED = 0.7, STROKES_PER_SECOND = 0.27
const RESPITE = 8, TURNS_OVER_AT = [0.92, 0.40], SECONDS_TO_CAPSIZE = 5, CAPSIZED = 3.02, FLOATS_OVER = -0.28, SHOVE = 0.62
const HOLDS = 24, WATERPLANE = 27.6, FILLS_PER_SECOND = 0.34, BAILED_PER_SECOND = 0.06, MASTS_STAND = [15, 8], SECONDS_TO_FALL = 1.5
const FALLS = 7, LIFTS = 11, NODS = 1.6

const VAKA = {
  breadth, stations: { from: -9.6, step: 1.6, count: 13 }, narrowest: 0.15, shortest: 4.5, swell: false,
  sides: [10.0, 9.4, 8.6, 7.4, 6, 4.4, 2.6, 0.8, -1, -2.8, -4.6, -6.4, -8.2, -9.6], sample: { high: 0.25, back: 0.7, off: 0.05, top: 1.6, wide: 0.5 }, bow: 5.5,
  speed: { full: 6.2, seconds: 4, lost: 0, cruise: 1, settled: 3, under: 1 }, turn: { sharpest: 0.20, at: 3.4, seconds: 1.5, rudder: 2.2, steadying: 7 }, blown: { back: 0.035, aside: 0.03 },
  heave: { stiffness: 17, damping: 5.4, felt: 0.98 }, pitch: { stiffness: 10, damping: 4.0, felt: 0.95 }, roll: { stiffness: 13, damping: 5.2, felt: 0.96 }, lean: { outward: 0.05, wind: 0.02 },
  wake: { stern: -8.6, step: 2.5, full: 5.2 },
}

const sailFor = force => weather.sheltered ? 0 : 1 - smoothstep(force, 6.3, 9.6)

function polarSpeed(degrees) {
  const i = Math.max(1, POLAR.findIndex(p => p[0] >= degrees)), [a, u] = POLAR[i - 1], [b, v] = POLAR[i]
  return lerp(u, v, (degrees - a) / (b - a))
}

export class Vaka extends Displacement {
  constructor(velocity) {
    super(velocity, { ...VAKA, lean: { ...VAKA.lean } })
    this.stroke = 0
  }

  embark(heading) {
    super.embark(heading)
    this.canvas = sailFor(weather.force)
    this.holdCourse()
  }

  renew() {
    Object.assign(this, { power: 1, hold: 0, over: 0, overSide: 1, foundering: 0, respite: RESPITE, canvas: sailFor(weather.force), sculling: 0, wear: 0, masts: MASTS_STAND.map(() => ({ fallen: 0, side: 1 })) })
    super.renew()
    this.heave.value = waterHeight(0, 0, this.spec.shortest)
  }

  /** the aft sail is brailed up first, then the fore sail */
  get sails() { return [clamp(this.canvas * 2, 0, 1), clamp(this.canvas * 2 - 1, 0, 1)].map((set, i) => this.masts[i].fallen ? this.masts[i].set : set * Math.max(smoothstep(this.power, 0.02, 0.4), 0)) }

  holdCourse() {
    const upwind = Math.atan2(WIND.y, -WIND.x), off = wrap(this.heading - upwind)
    this.course = Math.abs(off) < CLOSEST ? upwind + CLOSEST * (Math.sign(off) || 1) : this.heading
  }

  autopilot() {
    if (weather.force < RUNS_OFF_FROM) return super.autopilot()
    const downwind = Math.atan2(-WIND.y, WIND.x), off = wrap(this.heading - downwind), wanted = downwind + QUARTERING * (Math.sign(off) || 1)
    return clamp(wrap(wanted - this.heading) * 4 - this.turning * this.spec.turn.steadying, -1, 1)
  }

  drive(helm, throttle, dt) {
    const c = Math.cos(this.heading), s = Math.sin(this.heading), fair = WIND.x * c - WIND.y * s, abeam = WIND.x * s + WIND.y * c, { turn, blown, speed } = this.spec
    const angle = radToDeg(Math.acos(clamp(-fair, -1, 1))), able = this.over ? 0 : 1
    if (Math.abs(abeam) > 0.08) this.tack = Math.sign(abeam)
    this.side = damp(this.side, this.tack, 1.6, dt)
    this.power = clamp(this.power + throttle * 0.4 * dt, 0, 1)
    this.canvas += clamp(sailFor(weather.force) - this.canvas, -dt / SECONDS_TO_BRAIL, dt / SECONDS_TO_BRAIL)
    const [fore, aft] = this.sails, drawing = Math.sqrt(0.56 * fore * !this.masts[0].fallen + 0.44 * aft * !this.masts[1].fallen)
    this.flog = damp(this.flog, (1 - smoothstep(angle, 40, 56)) * drawing, 2.5, dt)
    this.ease = damp(this.ease, smoothstep(angle, 55, 170), 1.2, dt)
    const under = polarSpeed(angle) * smoothstep(weather.force, 0, 5) * drawing, bare = 3.2 * Math.max(fair, 0) * smoothstep(weather.force, 7, 12) * (1 - drawing), surfing = -4.5 * Math.sin(this.pitch.value) * smoothstep(weather.force, 5, 9)
    this.sculling = damp(this.sculling, able * smoothstep(this.power, 0.1, 0.5) * (1 - smoothstep(under, 0.05, 0.45)), 0.9, dt)
    this.stroke = (this.stroke + dt * STROKES_PER_SECOND) % 1
    this.speed = damp(this.speed, able * (1 - 0.6 * clamp(this.hold / HOLDS, 0, 1)) * (under + SCULLED * this.sculling + bare + surfing), 1 / speed.seconds, dt)
    this.rudder = damp(this.rudder, helm, turn.rudder, dt)
    const steerage = (this.speed < -1 ? -1 : 1) * clamp(Math.abs(this.speed) / turn.at, 0.25 + 0.5 * smoothstep(weather.force, 7, 10), 1.15)
    this.turning = damp(this.turning, able * this.rudder * turn.sharpest * steerage, 1 / turn.seconds, dt)
    this.heading += this.turning * dt
    const beamwind = abeam * weather.wind, leeway = blown.aside * beamwind * (1 + 0.5 * drawing)
    this.spec.lean.wind = 0.02 + 0.20 * drawing * this.power * (1 - 0.8 * this.flog)
    this.velocity.set(this.speed * c + leeway * s, -this.speed * s + leeway * c)
    advanceSea(this.velocity.x * dt, this.velocity.y * dt, dt)
    advanceBreaker(this.velocity.x * dt, this.velocity.y * dt, dt, weather.force, WIND, this.velocity, false)
    this.suffer(dt)
    return beamwind
  }

  /** what heavy weather does: water over the hull covers, rigging worked loose, and at the end a capsize she floats on through */
  suffer(dt) {
    this.respite = Math.max(this.respite - dt, 0)
    const fury = this.respite || this.over ? 0 : smoothstep(weather.force, 9, 12)
    this.hold = clamp(this.hold + (FILLS_PER_SECOND * fury * smoothstep(this.soaked, 0.6, 2.4) - BAILED_PER_SECOND) * dt, 0, HOLDS)
    this.wear += (this.respite ? 0 : smoothstep(weather.force, 10, 12)) * (Math.abs(this.pitch.speed) + Math.abs(this.roll.speed)) * dt
    this.masts.forEach((mast, i) => {
      if (!mast.fallen && (this.wear > MASTS_STAND[i] || this.over > 0.6)) Object.assign(mast, { set: this.sails[i], fallen: dt / SECONDS_TO_FALL, side: this.over ? this.overSide : this.tack, snapped: true })
      else if (mast.fallen) mast.fallen = Math.min(mast.fallen + dt / SECONDS_TO_FALL, 1)
    })
    if (this.over) this.over += dt
    const turned = smoothstep(this.over, 0, SECONDS_TO_CAPSIZE)
    this.settled = lerp(0.8 * this.hold / WATERPLANE, FLOATS_OVER, turned)
    this.loll = this.over ? this.overSide * CAPSIZED * turned : 0
    this.foundering = this.over
  }

  float(beamwind, dt) {
    const heaving = this.heave.speed, nodding = this.pitch.speed
    super.float(beamwind, dt)
    this.heave.speed = clamp(this.heave.speed, heaving - FALLS * dt, heaving + LIFTS * dt)
    this.pitch.speed = clamp(this.pitch.speed, nodding - NODS * dt, nodding + NODS * dt)
    if (this.respite || this.over) return
    this.roll.speed += SHOVE * breakerForce() * (breaker.dx * Math.sin(this.heading) + breaker.dz * Math.cos(this.heading)) * dt
    if (Math.abs(this.roll.value) < lerp(...TURNS_OVER_AT, clamp(this.hold / HOLDS, 0, 1))) return
    this.overSide = Math.sign(this.roll.value)
    this.over = dt
  }

  get deep() { return 0 }
}
