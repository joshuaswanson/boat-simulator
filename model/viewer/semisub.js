import * as THREE from 'three'
import { advanceBreaker, breaker } from './breaker.js'
import { LEGS } from './platform.js'
import { TRAIL, WIND, advanceSea, waterFlow, waterHeight, weather } from './sea.js'

const { clamp, damp, smoothstep } = THREE.MathUtils
const FULL_SPEED = 4.1, SECONDS_TO_GATHER_WAY = 16, FASTEST_TURN = 0.04, SECONDS_TO_TURN = 9
const HEAVE = { stiffness: 0.085, damping: 0.16, felt: 0.95 }, TILT = { stiffness: 0.07, damping: 0.13, felt: 0.85 }
const WIND_HEEL = 0.017
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a))

const sway = (spring, wanted, { stiffness, damping }, dt) => {
  spring.speed += ((wanted - spring.value) * stiffness - spring.speed * damping) * dt
  spring.value += spring.speed * dt
}

export class Semisub {
  constructor(velocity) {
    this.velocity = velocity
    this.group = new THREE.Group()
    this.group.rotation.order = 'YZX'
    this.group.matrixAutoUpdate = false
    this.trail = Array.from({ length: TRAIL }, () => new THREE.Vector4(0, 0, 60, 0))
    this.legs = LEGS.map(leg => ({ ...leg, x0: leg.x, z0: leg.z, level: 0, rise: 0, churn: 0, drenched: 0 }))
    this.flow = new THREE.Vector3()
    Object.assign(this, { tack: 1, side: 1, ease: 0, flog: 0, rags: 0, wild: 0, blast: 0, struck: 0, slap: 0, buried: 0, heading: 0 })
    this.renew()
  }

  renew() {
    Object.assign(this, { speed: 0, turning: 0, rudder: 0, push: 0 })
    this.heave = { value: 0, speed: 0 }
    this.pitch = { value: 0, speed: 0 }
    this.roll = { value: 0, speed: 0 }
    this.holdCourse()
  }

  get cruise() { return 0.55 }

  holdCourse() { this.course = this.heading }

  autopilot() { return clamp(wrap(this.course - this.heading) * 3 - this.turning * 26, -1, 1) }

  drench(dt) {
    for (const leg of this.legs) leg.drenched = Math.max(leg.drenched - (1.1 + 0.12 * Math.abs(leg.drenched)) * dt, leg.level - this.heave.value + leg.churn * leg.radius * 0.3)
  }

  drive(helm, throttle, dt) {
    const c = Math.cos(this.heading), s = Math.sin(this.heading), headwind = (WIND.x * c - WIND.y * s) * weather.wind
    this.rudder = damp(this.rudder, helm, 2, dt)
    this.push = damp(this.push, throttle, 3, dt)
    this.speed = damp(this.speed, throttle * FULL_SPEED + 0.018 * headwind, 1 / SECONDS_TO_GATHER_WAY, dt)
    this.turning = damp(this.turning, this.rudder * FASTEST_TURN, 1 / SECONDS_TO_TURN * 2, dt)
    this.heading += this.turning * dt
    const leeway = 0.012 * weather.wind * (WIND.x * s + WIND.y * c)
    this.velocity.set(this.speed * c + leeway * s, -this.speed * s + leeway * c)
    advanceSea(this.velocity.x * dt, this.velocity.y * dt, dt)
    advanceBreaker(this.velocity.x * dt, this.velocity.y * dt, dt, weather.force, WIND, this.velocity, false)
    return { headwind, beamwind: (WIND.x * s + WIND.y * c) * weather.wind }
  }

  feel({ headwind, beamwind }, dt) {
    const c = Math.cos(this.heading), s = Math.sin(this.heading)
    let lift = 0, along = 0, across = 0, xx = 0, zz = 0
    for (const leg of this.legs) {
      leg.x = leg.x0 * c + leg.z0 * s
      leg.z = leg.z0 * c - leg.x0 * s
      const level = waterHeight(leg.x, leg.z, 4)
      leg.rise = damp(leg.rise, clamp((level - leg.level) / Math.max(dt, 1e-3), -9, 9), 12, dt)
      leg.level = level
      const area = leg.radius ** 2
      lift += level * area
      along += level * area * leg.x0
      across += level * area * leg.z0
      xx += area * leg.x0 ** 2
      zz += area * leg.z0 ** 2
    }
    const area = this.legs.reduce((sum, leg) => sum + leg.radius ** 2, 0), gust = 1 + 0.35 * this.gust
    sway(this.heave, HEAVE.felt * lift / area, HEAVE, dt)
    sway(this.pitch, TILT.felt * along / xx - WIND_HEEL * gust * headwind * Math.abs(headwind) / 1200, TILT, dt)
    sway(this.roll, -TILT.felt * across / zz + WIND_HEEL * gust * beamwind * Math.abs(beamwind) / 1200, TILT, dt)
  }

  step(t, dt, helm = 0, throttle = 0) {
    this.gust = Math.sin(t * 0.43) * 0.5 + Math.sin(t * 0.17 + 0.4) * 0.6
    this.wild = 0.5 * smoothstep(weather.force, 7, 12)
    this.feel(this.drive(helm, throttle, dt), dt)
    waterFlow(0, 0, this.flow)
    const near = breaker.height * Math.exp(-((breaker.x ** 2 + breaker.z ** 2) / 1800))
    for (const leg of this.legs) leg.churn = damp(leg.churn, clamp(0.09 * weather.force ** 1.1 * smoothstep(weather.force, 1.5, 7) + 0.16 * Math.max(leg.rise, 0) + 0.18 * this.speed + 0.1 * near, 0, 1.6), 1.6, dt)
    this.drench(dt)
    this.group.position.y = this.heave.value
    this.group.rotation.set(this.roll.value, this.heading, this.pitch.value)
    this.group.updateMatrix()
    this.group.updateMatrixWorld(true)
  }
}
