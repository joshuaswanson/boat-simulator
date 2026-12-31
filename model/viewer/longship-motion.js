import * as THREE from 'three'
import { advanceBreaker, breaker, breakerForce } from './breaker.js'
import { Displacement } from './displacement.js'
import { STERN, breadth, sheerAt } from './longship-plan.js'
import { WIND, advanceSea, waterHeight, weather } from './sea.js'

const { clamp, damp, lerp, smoothstep } = THREE.MathUtils
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a))
const POLAR = [[0, 0], [48, 0.15], [66, 2.5], [85, 3.9], [110, 4.9], [140, 5.4], [180, 4.7]]
const CLOSEST = THREE.MathUtils.degToRad(76), SECONDS_TO_REEF = 14, RUNS_OFF_FROM = 7, QUARTERING = 0.7, RESPITE = 8, DEEPEST = 25
const FLOATS = 77, AWASH = 30, SECONDS_AWASH = 6, SECONDS_TO_SETTLE = 1.2
const TONNES = 20, STIFF_ACROSS = 3, STIFF_ALONG = 24, MOST_LIST = 0.6, MOST_TRIM = 0.2, BAILED_PER_SECOND = 0.02
const SHOVE = 0.5, TURNS_OVER_AT = [1.05, 0.55], CAPSIZED = 2.7
const FALLS = 5.5, LIFTS = 10, SWIFTEST = 4, NODS = 1.3, NOD = 1.0, TIPS = 1.3
const ROWED = 2.4, STROKES_PER_SECOND = 0.40, OARS_IN = [5.2, 5.9], SAIL_LEAN = 1.0, HULL_LEAN = 0.10

const LONGSHIP = {
  breadth, stations: { from: -11, step: 1.7, count: 14 }, narrowest: 0.15, shortest: 5, swell: false,
  sides: [10.9, 10.3, 9.4, 8.2, 6.8, 5.2, 3.4, 1.6, -0.2, -2, -3.8, -5.6, -7.4, -9.2], sample: { high: 0.1, back: 0.6, off: 0.05, top: 1.1, wide: 1.1 }, bow: 5,
  speed: { full: 5.4, seconds: 5, lost: 0, cruise: 1, settled: 2.5, under: 1 }, turn: { sharpest: 0.24, at: 3.2, seconds: 1.3, rudder: 2.6, steadying: 6 }, blown: { back: 0.03, aside: 0.034 },
  heave: { stiffness: 21, damping: 5.6, felt: 0.98 }, pitch: { stiffness: 11, damping: 4.2, felt: 0.95 }, roll: { stiffness: 6.5, damping: 2.5, felt: 0.66 }, lean: { outward: 0.16, wind: HULL_LEAN },
  wake: { stern: -6.4, step: 2.7, full: 4.6 },
}

const FRAMES = Array.from({ length: 21 }, (_, i) => {
  const x = -11 + 1.1 * i, wide = breadth(x, 0), held = [0]
  for (let y = 0.05; y < sheerAt(x); y += 0.1) held.push(held.at(-1) + 0.2 * Math.max(breadth(x, y) - wide, 0))
  return { x, wide, held }
})
const PLANE = FRAMES.reduce((sum, { wide }) => sum + 2 * wide, 0), LEVER = FRAMES.reduce((sum, { x, wide }) => sum + 2 * wide * x * x, 0)

const canvasFor = force => weather.sheltered ? 0 : force < 5.5 ? 1 : force < 7 ? 0.72 : force < 9.5 ? 0.46 : force < 11 ? 0.24 : 0

function polarSpeed(degrees) {
  const i = Math.max(1, POLAR.findIndex(p => p[0] >= degrees)), [a, u] = POLAR[i - 1], [b, v] = POLAR[i]
  return lerp(u, v, (degrees - a) / (b - a))
}

export class Longship extends Displacement {
  constructor(velocity) {
    super(velocity, { ...LONGSHIP, lean: { ...LONGSHIP.lean } })
    Object.assign(this, { rowing: 0, stroke: 0 })
  }

  embark(heading) {
    super.embark(heading)
    this.canvas = canvasFor(weather.force)
    this.holdCourse()
  }

  renew() {
    Object.assign(this, { power: 1, rowing: 1 - smoothstep(weather.force, ...OARS_IN), flood: 0, awash: 0, foundering: 0, over: 0, overSide: 1, list: 0, dip: 0, respite: RESPITE, canvas: canvasFor(weather.force) })
    super.renew()
    this.heave.value = waterHeight(0, 0, this.spec.shortest)
  }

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
    const c = Math.cos(this.heading), s = Math.sin(this.heading), fair = WIND.x * c - WIND.y * s, abeam = WIND.x * s + WIND.y * c, { turn, blown } = this.spec
    const angle = THREE.MathUtils.radToDeg(Math.acos(clamp(-fair, -1, 1))), sunk = 1 - smoothstep(this.foundering, 0, 4), laden = 1 - 0.6 * clamp(this.flood / AWASH, 0, 1)
    if (Math.abs(abeam) > 0.08) this.tack = Math.sign(abeam)
    this.side = damp(this.side, this.tack, 1.6, dt)
    this.power = clamp(this.power + throttle * 0.4 * dt, 0, 1)
    this.canvas += clamp(canvasFor(weather.force) - this.canvas, -dt / SECONDS_TO_REEF, dt / SECONDS_TO_REEF)
    const luffing = Math.max(1 - smoothstep(angle, 44, 62), 1 - smoothstep(this.power, 0.05, 0.5))
    this.flog = damp(this.flog, luffing * smoothstep(this.canvas, 0, 0.2), 2.5, dt)
    this.ease = damp(this.ease, smoothstep(angle, 60, 170), 1.2, dt)
    const drawing = Math.sqrt(this.canvas) * this.power, bare = 1.6 * Math.max(fair, 0) * smoothstep(weather.force, 7, 12), under = polarSpeed(angle) * smoothstep(weather.force, 0, 5.2) * drawing
    const surfing = -3.2 * Math.sin(this.pitch.value) * smoothstep(weather.force, 5, 9)
    this.rowing = damp(this.rowing, sunk * smoothstep(this.power, 0.1, 0.5) * (1 - smoothstep(weather.force, ...OARS_IN)), 0.9, dt)
    this.stroke = (this.stroke + dt * STROKES_PER_SECOND) % 1
    this.speed = damp(this.speed, sunk * laden * (Math.max(under, 0) + this.rowing * Math.max(ROWED - 0.45 * under, 0) + (1 - drawing) * bare * 1.8 + surfing), 1 / this.spec.speed.seconds, dt)
    this.rudder = damp(this.rudder, helm, turn.rudder, dt)
    const steerage = (this.speed < -1 ? -1 : 1) * clamp(Math.abs(this.speed) / turn.at, 0.28 + 0.5 * smoothstep(weather.force, 7, 10), 1.15)
    this.turning = damp(this.turning, sunk * this.rudder * turn.sharpest * steerage, 1 / turn.seconds, dt)
    this.heading += this.turning * dt
    const beamwind = abeam * weather.wind, leeway = blown.aside * beamwind * (1 + 0.5 * drawing)
    this.spec.lean.wind = HULL_LEAN + SAIL_LEAN * this.canvas * this.power * (1 - 0.8 * this.flog)
    this.velocity.set(this.speed * c + leeway * s, -this.speed * s + leeway * c)
    advanceSea(this.velocity.x * dt, this.velocity.y * dt, dt)
    advanceBreaker(this.velocity.x * dt, this.velocity.y * dt, dt, weather.force, WIND, this.velocity, false)
    this.takeOnWater(dt)
    return beamwind
  }

  float(beamwind, dt) {
    const was = [this.heave.speed, this.pitch.speed, this.roll.speed]
    if (!this.foundering) this.liftOnFlare()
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
    const kept = this.respite ? Math.exp(-0.36 * dt) : Math.max(1 - BAILED_PER_SECOND * dt / this.flood, 0)
    for (let i = 0; i < count; i++) if (!open[i]) depth[i] *= kept
  }

  liftOnFlare() {
    const c = Math.cos(this.heading), s = Math.sin(this.heading)
    let lift = 0, along = 0
    for (const { x, held } of FRAMES) {
      const deep = clamp((waterHeight(x * c, -x * s, this.spec.shortest) - this.heave.value - this.pitch.value * x) * 10, 0, held.length - 1.001), i = Math.floor(deep), volume = lerp(held[i], held[i + 1], deep - i)
      lift += volume
      along += volume * x
    }
    this.settled -= lift / PLANE
    this.trim += along / LEVER
  }

  takeOnWater(dt) {
    this.respite = Math.max(this.respite - dt, 0)
    if (this.respite) this.flood = Math.min(this.flood, 12)
    this.awash = Math.max(this.awash + (this.flood > AWASH ? (this.flood / AWASH) ** 3 : -2) * dt, 0)
    if (this.awash > SECONDS_AWASH || this.foundering) this.foundering += dt
    const going = this.foundering
    this.settled = Math.min(this.flood / FLOATS, 0.9) + Math.min(0.025 * going ** 2, DEEPEST)
    if (this.over) this.over += dt
    this.trim = -this.dip - 0.55 * (Math.sign(this.dip) || 1) * smoothstep(going, 0, 16)
    this.loll = this.over ? this.overSide * CAPSIZED * smoothstep(this.over, 0, 4) : this.list + (Math.sign(this.list) || this.tack) * 0.75 * smoothstep(going, 1, 14)
  }

  get launching() { return this.respite > RESPITE - 5 }

  get deep() { return this.foundering ? this.settled : 0 }
}
