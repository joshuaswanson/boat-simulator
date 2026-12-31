import * as THREE from 'three'
import { DEEPEST, SKIDS, breadth } from './submersible-plan.js'
import { Submarine } from './submarine-motion.js'

const { clamp, damp, smoothstep } = THREE.MathUtils
const STILL = 1e-4, GATHERS = 0.16, FASTEST_FALL = 75, SLOWS_WITHIN = 0.30, TOUCHES_AT = 0.22, FLIES_AT = 0.85, SKIMS_AT = 0.12
const BODY = [{ x: 3.35, r: 1.35 }, { x: 2.3, r: 1.55 }, { x: -0.4, r: 1.6 }, { x: -2.6, r: 1.3 }], STANDS_OFF = 3.8, TOURS_WITHIN = 12
const UNHURRIED = 0.22, BACKS_AWAY = -0.35

const afloat = {
  speed: { full: 1.15, lost: 0.5 }, blown: { back: 0.012, aside: 0.02 }, lean: { outward: 0.05, wind: 0.02 }, turn: { sharpest: 0.22 },
  heave: { stiffness: 7.0, damping: 2.4 }, pitch: { stiffness: 6.0, damping: 1.5 }, roll: { stiffness: 5.2, damping: 0.9 },
}
const under = {
  speed: { full: 1.2, lost: 0 }, blown: { back: 0, aside: 0 }, lean: { outward: 0.02, wind: 0 }, turn: { sharpest: 0.26 },
  heave: { stiffness: 2.2, damping: 1.8 }, pitch: { stiffness: 1.6, damping: 1.8 }, roll: { stiffness: 1.7, damping: 1.4 },
}
const spec = () => ({
  breadth, stations: { from: -3, step: 0.6, count: 10 }, narrowest: 0.2, shortest: 2.4, swell: false,
  sides: [2.0, 1.2, 0.2, -1.0, -2.2], sample: { high: 0, back: 0.5, off: 0.1, top: 0.35, wide: 1 }, bow: 1.4,
  speed: { ...afloat.speed, seconds: 2.6, cruise: 0.7, settled: 0.7, under: 0.6 }, turn: { ...afloat.turn, at: 1, seconds: 1.1, rudder: 2.4, steadying: 4 }, blown: { ...afloat.blown }, lean: { ...afloat.lean },
  heave: { ...afloat.heave }, pitch: { ...afloat.pitch }, roll: { ...afloat.roll }, wake: { stern: -3.9, step: 0.8, full: 4.4 },
  dives: { afloat, under, felt: { heave: 1, pitch: 0.95, roll: 1 }, hidden: [0.4, 2.2], drowned: [0.2, 3], floods: 4, blows: 4 },
})

export class Submersible extends Submarine {
  constructor(velocity, floor) {
    super(velocity, spec())
    this.floor = floor
  }

  renew() {
    Object.assign(this, { landed: false, touched: 0, bumped: 0, above: Infinity, bend: 0 })
    super.renew()
  }

  get nearFloor() { return this.deep > DEEPEST - 60 }

  get touring() { return this.floor.arrived && !this.byHand && this.order >= DEEPEST - TOURS_WITHIN }

  get cruise() {
    const { floor, spec: { speed: { cruise } } } = this
    if (this.touring) return floor.tour.blocked ? BACKS_AWAY : cruise - UNHURRIED * floor.tour.interest(...floor.whereabouts)
    return this.nearFloor && floor.ahead(this.heading, BODY[0].x + BODY[0].r) < STANDS_OFF ? 0 : cruise
  }

  autopilot() { return this.touring ? clamp(this.bend * Math.abs(this.speed) / this.spec.turn.sharpest, -1, 1) : super.autopilot() }

  /** how far she can go down before her skids stand on the bed of shallow water */
  get roomBelow() {
    const c = Math.cos(this.heading), s = Math.sin(this.heading)
    return Math.max(Math.min(...BODY.map(({ x }) => -this.bed(x * c, -x * s))) + SKIDS, 0)
  }

  lookAround(dt) {
    const { floor, touring } = this
    if (touring) this.bend = floor.tour.steer(dt, ...floor.whereabouts, this.heading)
    else if (this.toured) {
      floor.tour.leave()
      this.holdCourse()
    }
    this.toured = touring
  }

  drive(helm, throttle, dt) {
    if (Math.abs(this.speed) < STILL) this.speed = STILL
    this.spec.turn.at = this.speed
    return super.drive(helm, throttle, dt)
  }

  changeDepth(dt) {
    const { floods, blows, hidden } = this.spec.dives, { order, deep, floor } = this, before = this.ballast
    const flying = FLIES_AT * smoothstep(Math.max(Math.abs(this.speed) * 3, Math.abs(this.push) * 1.4, Math.abs(this.rudder)), 0.12, 0.7), bottom = this.nearFloor ? floor.shallowestUnder(this.heading) + SKIDS : this.bed ? this.roomBelow : DEEPEST
    const wanted = Math.min(order >= DEEPEST ? Infinity : order, bottom - (this.bed ? Math.min(SKIMS_AT, bottom) : flying)), need = wanted - deep
    this.ballast = order > 0 ? Math.min(this.ballast + dt / floods, 1) : deep < hidden[1] ? Math.max(this.ballast - dt / blows, 0) : this.ballast
    this.venting = clamp((this.ballast - before) / Math.max(dt, 1e-3) * floods, 0, 1)
    this.blowing = clamp((before - this.ballast) / Math.max(dt, 1e-3) * blows, 0, 1)
    const fastest = Math.min(1.2 + GATHERS * deep, FASTEST_FALL, TOUCHES_AT + SLOWS_WITHIN * Math.abs(need)) * (need > 0 ? this.ballast ** 2 : 1)
    this.sinking = damp(this.sinking, clamp(need * 1.2, -fastest, fastest), 1.6, dt)
    const next = Math.max(deep + this.sinking * dt, 0), held = Math.min(next, bottom)
    this.touched = this.nearFloor && held < next && !this.landed ? Math.max(this.sinking, 0.05) : 0
    this.landed = this.nearFloor && bottom - held < 0.02
    if (held < next || held === 0) this.sinking = held === 0 ? Math.max(this.sinking, 0) : Math.min(this.sinking, 0)
    this.deep = held
    this.above = this.nearFloor ? bottom - held : Infinity
    this.trim = clamp(-this.sinking * 0.02, -0.07, 0.07) * (1 - Number(this.landed)) + (this.landed ? floor.slopeUnder(this.heading) : 0)
    this.adapt()
  }

  step(t, dt, helm, throttle) {
    super.step(t, dt, helm, throttle)
    this.lookAround(dt)
    this.bumped = 0
    if (!this.nearFloor) return
    const c = Math.cos(this.heading), s = Math.sin(this.heading)
    for (const { x, r } of BODY) {
      const push = this.floor.shove(x * c, -x * s, r, this.deep)
      if (!push) continue
      const along = push.x * c - push.y * s, going = this.speed
      if (along * going < 0) {
        this.bumped = Math.max(this.bumped, Math.abs(going))
        this.speed *= Math.exp(-14 * dt * Math.abs(along) / Math.hypot(push.x, push.y))
      }
    }
  }
}
