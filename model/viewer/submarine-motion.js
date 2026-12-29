import * as THREE from 'three'
import { Displacement } from './displacement.js'
import { breadth } from './submarine-plan.js'

const { clamp, damp, lerp, smoothstep } = THREE.MathUtils

const AFLOAT = {
  speed: { full: 9.2, lost: 0.4 }, blown: { back: 0.008, aside: 0.008 }, lean: { outward: 0.10, wind: 0.018 }, turn: { sharpest: 0.030 },
  heave: { stiffness: 0.62, damping: 0.50 }, pitch: { stiffness: 0.55, damping: 0.50 }, roll: { stiffness: 0.34, damping: 0.14 },
}
const UNDER = {
  speed: { full: 12.4, lost: 0 }, blown: { back: 0, aside: 0 }, lean: { outward: -0.62, wind: 0 }, turn: { sharpest: 0.044 },
  heave: { stiffness: 0.62, damping: 0.9 }, pitch: { stiffness: 0.34, damping: 0.95 }, roll: { stiffness: 0.42, damping: 0.75 },
}
const NUCLEAR = { afloat: AFLOAT, under: UNDER, felt: { heave: 0.90, pitch: 0.80, roll: 0.95 }, hidden: [1.5, 9], drowned: [0.5, 13], floods: 9, blows: 8, pace: 8, plunge: 1.7, answers: 0.15, steepest: 0.21, eases: 0.42 }
const spec = () => ({
  breadth, stations: { from: -78, step: 12, count: 14 }, narrowest: 0.6, shortest: 9, swell: true,
  sides: [79, 76, 72, 66, 58, 48, 36, 22, 8, -6, -20, -34, -46, -56], sample: { high: 0, back: 4, off: 0.2, top: 1.5, wide: 5 }, bow: 60,
  speed: { ...AFLOAT.speed, seconds: 16, cruise: 0.66, settled: 6.0, under: 3.5 }, turn: { ...AFLOAT.turn, at: 7, seconds: 4, rudder: 1.3, steadying: 32 }, blown: { ...AFLOAT.blown }, lean: { ...AFLOAT.lean },
  dives: NUCLEAR, heave: { ...AFLOAT.heave }, pitch: { ...AFLOAT.pitch }, roll: { ...AFLOAT.roll }, wake: { stern: -58, step: 11, full: 8 },
})

export class Submarine extends Displacement {
  constructor(velocity, own = spec()) { super(velocity, own) }

  renew() {
    Object.assign(this, { order: 0, deep: 0, sinking: 0, ballast: 0, venting: 0, blowing: 0, bowPlanes: 0, sternPlanes: 0, under: 0, showing: 1, plunge: 0 })
    this.adapt()
    super.renew()
  }

  adapt() {
    const { afloat, under, felt, hidden, drowned } = this.spec.dives
    this.under = smoothstep(this.deep, ...drowned)
    this.showing = 1 - smoothstep(this.deep, ...hidden)
    for (const [part, now] of Object.entries(afloat)) for (const name of Object.keys(now)) this.spec[part][name] = lerp(now[name], under[part][name], this.under)
    const stirred = Math.exp(-this.deep / 13)
    for (const [part, share] of Object.entries(felt)) this.spec[part].felt = share * stirred
  }

  changeDepth(dt) {
    const { floods, blows, pace, plunge, answers, steepest: limit, eases, hidden } = this.spec.dives, { order, deep, pitch } = this, need = order - deep, power = clamp(this.speed / pace, 0, 1.2), before = this.ballast
    this.ballast = order > 0 ? Math.min(this.ballast + dt / floods, 1) : deep < hidden[1] ? Math.max(this.ballast - dt / blows, 0) : this.ballast
    this.venting = clamp((this.ballast - before) / Math.max(dt, 1e-3) * floods, 0, 1)
    this.blowing = clamp((before - this.ballast) / Math.max(dt, 1e-3) * blows, 0, 1)
    const fastest = need > 0 ? (0.45 + plunge * power) * this.ballast ** 2 : 0.6 + plunge * power
    this.sinking = damp(this.sinking, clamp(need * answers, -fastest, fastest), eases, dt)
    this.deep = Math.max(deep + this.sinking * dt, 0)
    if (this.deep === 0) this.sinking = Math.max(this.sinking, 0)
    const steepest = Math.min(0.035 + this.deep / 130, limit)
    this.trim = clamp(-this.sinking * 0.105 * Math.min(power + 0.2, 1), -steepest, steepest)
    const wanted = clamp((this.trim - pitch.value) * 4 - pitch.speed * 5, -0.42, 0.42)
    this.sternPlanes = damp(this.sternPlanes, -wanted, 2.2, dt)
    this.bowPlanes = damp(this.bowPlanes, clamp(-need * 0.07 + this.sinking * 0.05, -0.4, 0.4) * smoothstep(Math.abs(need), 0.05, 1.5), 1.8, dt)
    this.adapt()
  }

  step(t, dt, helm, throttle) {
    this.changeDepth(dt)
    super.step(t, dt, helm, throttle)
    this.group.position.y = this.heave.value - this.deep
    this.group.updateMatrix()
    this.group.updateMatrixWorld(true)
  }
}
