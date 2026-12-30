import * as THREE from 'three'
import { breaker, breakerForce } from './breaker.js'
import { Displacement } from './displacement.js'
import { seenHeight, weather } from './sea.js'

const { clamp, damp, lerp, smoothstep } = THREE.MathUtils
const RESPITE = 12, WEIR = 1.7, WAY_LOST_PER_SECOND = 0.3, TIPS_AT = 0.9

/** a decked ship that goes down once the seas over her rail and the strain on her hull put more water below than her pumps can lift */
export class Vulnerable extends Displacement {
  renew() {
    const { sides } = this.spec
    this.spacing = (sides[0] - sides.at(-1)) / (sides.length - 1)
    Object.assign(this, { hold: 0, across: 0, along: 0, foundering: 0, over: 0, overSide: 1, list: 0, dip: 0, leaning: 0, respite: RESPITE, showing: 1, inflow: 0 })
    super.renew()
  }

  /** how far the swell itself lays her over */
  tenderness() { return 0 }

  get filled() { return clamp(this.hold / this.spec.loss.lostAt, 0, 1) }

  get deep() { return this.foundering ? this.settled : 0 }

  step(t, dt, helm = 0, throttle = 0) {
    const { drowns } = this.spec.loss, driven = this.foundering ? 0 : throttle * (1 - smoothstep(this.filled, ...drowns))
    super.step(t, dt, this.foundering ? 0 : helm, driven)
  }

  float(beamwind, dt) {
    this.shipSeas(dt)
    this.founder(dt)
    if (this.foundering) this.speed *= Math.exp(-WAY_LOST_PER_SECOND * dt)
    this.loll = this.tenderness() * this.showing + this.leaning
    super.float(beamwind, dt)
    const { roll } = this, { shoved, turnsOver } = this.spec.loss
    if (this.respite || this.foundering) return
    roll.speed += shoved * breakerForce() * (breaker.dx * Math.sin(this.heading) + breaker.dz * Math.cos(this.heading)) * dt
    if (Math.abs(roll.value) < lerp(...turnsOver, this.filled)) return
    this.overSide = Math.sign(roll.value)
    this.over = this.foundering = dt
  }

  shipSeas(dt) {
    this.respite = Math.max(this.respite - dt, 0)
    if (this.respite || this.foundering) return
    const { rail, finds, strained, working, pumped, mostHead } = this.spec.loss
    let inflow = 0, across = 0, along = 0
    for (const { x0, z0, level } of this.spots) {
      const head = Math.min(level - rail(x0), mostHead)
      if (head <= 0) continue
      const poured = WEIR * this.spacing * head ** 1.5 * finds
      inflow += poured
      across += poured * z0
      along += poured * x0
    }
    this.inflow = inflow
    const leaked = working * smoothstep(weather.force, ...strained), before = this.hold
    this.hold = Math.max(before + (inflow + leaked - pumped) * dt, 0)
    const kept = this.hold ? Math.min(this.hold / Math.max(before + (inflow + leaked) * dt, 1e-6), 1) : 0
    this.across = (this.across + across * dt) * kept
    this.along = (this.along + along * dt) * kept
  }

  founder(dt) {
    const { tonnes, waterplane, stiffAcross, stiffAlong, mostList, mostTrim, lostAt, deepest, plunge, sinks, capsized, secondsToCapsize } = this.spec.loss, laden = tonnes + this.hold
    this.list = damp(this.list, clamp(this.across / (laden * stiffAcross), -mostList, mostList), 0.25, dt)
    this.dip = damp(this.dip, clamp(this.along / (laden * stiffAlong), -mostTrim, mostTrim), 0.25, dt)
    if (this.hold > lostAt || this.foundering) this.foundering += dt
    if (this.over) this.over += dt
    const going = this.foundering, sinking = this.over ? Math.max(going - secondsToCapsize, 0) : going, side = Math.sign(this.list) || 1, end = Math.sign(this.dip) || 1
    this.showing = 1 - smoothstep(going, 0, 8)
    this.settled = this.hold / waterplane + Math.min(sinks * sinking ** 2, deepest)
    this.trim = -this.dip - end * (this.over ? 0.3 : 1) * plunge * smoothstep(going, 4, 38)
    this.leaning = this.over ? this.overSide * lerp(TIPS_AT, capsized, smoothstep(this.over, 0, secondsToCapsize)) : this.list + side * 0.4 * smoothstep(going, 2, 34)
  }
}

/** air and froth breaking out along the line where a sinking hull meets the surface */
export function createVenting(ship, { spray, drift, breadth, stern, length, low, high, rate }) {
  const point = new THREE.Vector3(), velocity = new THREE.Vector3()
  return dt => {
    const venting = smoothstep(ship.foundering, 0, 8)
    for (let i = 0; i < rate * venting * dt; i++) {
      const along = stern + length * Math.random(), y = lerp(low, high, Math.random()), wide = breadth(along, y)
      ship.group.localToWorld(point.set(along, y, Math.random() < 0.6 ? wide * Math.sign(Math.random() - 0.5) : wide * (2 * Math.random() - 1)))
      const sea = seenHeight(point.x, point.z)
      if (Math.abs(point.y - sea) > 0.7) continue
      point.y = sea + 0.1
      velocity.set(2 * (Math.random() - 0.5) - drift.x, 0.6 + 2.5 * Math.random() ** 2, 2 * (Math.random() - 0.5) - drift.y)
      spray.emit(point, velocity, 0.8, Math.random() < 0.13 ? 'sheet' : 'drop', 0.7 + 0.8 * Math.random())
    }
  }
}
