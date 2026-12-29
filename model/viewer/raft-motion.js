import * as THREE from 'three'
import { advanceBreaker, breaker, breakerAt } from './breaker.js'
import { CAPACITY, DECK, FLOATS, OAR, SAIL, THOLE } from './raft-plan.js'
import { TRAIL, WIND, advanceSea, crestSurge, waterFlow, waterHeight, weather } from './sea.js'

const { clamp, damp, lerp, smoothstep } = THREE.MathUtils
const G = 9.81, WATER = 1025, AIR = 1.22, STEP = 1 / 120
const HEART = new THREE.Vector3(0.05, 0.10, 0), INERTIA = new THREE.Vector3(640, 2100, 1500)
const GRID = 9, SPACING = 0.72, REACH = SPACING * (GRID - 1) / 2
const GRIP = new THREE.Vector3(38, 900, 260), RUBS = new THREE.Vector3(24, 1900, 240)
const PULL = 95, STROKE = 3.1, BLADE_AT = THOLE.z + 1.9
const DECK_WINDAGE = 1.1, SHELTERED = 0.62
const BREAKER_PACE = 10.5
export const DRIVE = 0.40
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a))
const afloat = ({ y, tall, volume }) => volume * clamp(0.5 - y / tall, 0, 1)
const MASS = WATER * FLOATS.reduce((sum, part) => sum + afloat(part), 0)

export class Raft {
  constructor(velocity) {
    this.velocity = velocity
    this.group = new THREE.Group()
    this.group.rotation.order = 'YZX'
    this.group.matrixAutoUpdate = false
    this.trail = Array.from({ length: TRAIL }, () => new THREE.Vector4(0, 0, 60, 0))
    this.levels = new Float32Array(GRID * GRID)
    this.flow = new THREE.Vector3()
    this.roll = { value: 0, speed: 0 }
    Object.assign(this, { tack: 1, side: 1, ease: 0, flog: 0, wild: 0, blast: 0, struck: 0, slap: 0, buried: 0, heading: 0, speed: 0 })
    this.renew()
  }

  renew() {
    this.turn = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), this.heading)
    this.spin = new THREE.Vector3()
    this.motion = waterFlow(0, 0, new THREE.Vector3())
    this.oars = [-1, 1].map(side => ({ side, effort: 0, backing: 0, wet: false, lost: false }))
    Object.assign(this, { y: waterHeight(0, 0, 2) + HEART.y, phase: 0, over: 0, upright: 1, rise: 0, hit: 0, awash: 0, sailing: 1, strain: 0, tumbling: 0 })
    this.sound(1)
    this.rise = 0
    this.holdCourse()
  }

  get surface() { return this.levels[this.levels.length >> 1] }

  get cruise() { return lerp(0.75, 0.35, smoothstep(weather.force, 3, 7)) }

  holdCourse() { this.course = this.heading }

  autopilot() {
    const wanted = weather.force > 1.5 && this.sailing ? Math.atan2(-WIND.y, WIND.x) : this.course
    return clamp(wrap(wanted - this.heading) * 1.3 - this.spin.y * 1.8, -1, 1)
  }

  sound(dt) {
    const { levels } = this, middle = levels.length >> 1, was = levels[middle]
    for (let j = 0, o = 0; j < GRID; j++) for (let i = 0; i < GRID; i++, o++) levels[o] = waterHeight(i * SPACING - REACH, j * SPACING - REACH, 2)
    waterFlow(0, 0, this.flow)
    this.rise = damp(this.rise, clamp((levels[middle] - was) / dt, -9, 9), 14, dt)
    this.flow.y = this.rise
    const b = breaker, ahead = -b.x * b.dx - b.z * b.dz
    this.tumbling = b.height > 0.05 ? breakerAt(0, 0) / b.height * smoothstep(ahead / b.front, -0.6, 0.1) * smoothstep(b.height, 0.6, 2.5) : 0
    this.flow.x += b.dx * BREAKER_PACE * 0.9 * this.tumbling
    this.flow.z += b.dz * BREAKER_PACE * 0.9 * this.tumbling
    this.crest = crestSurge(0, 0, SURGE)
    this.flow.addScaledVector(SURGE, 1 - this.tumbling)
  }

  levelAt(x, z) {
    const u = clamp((x + REACH) / SPACING, 0, GRID - 1.001), v = clamp((z + REACH) / SPACING, 0, GRID - 1.001), i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, o = j * GRID + i, h = this.levels
    return (h[o] * (1 - a) + h[o + 1] * a) * (1 - b) + (h[o + GRID] * (1 - a) + h[o + GRID + 1] * a) * b
  }

  push(force, at) {
    FORCE.add(force)
    TORQUE.add(TWIST.crossVectors(at, force))
  }

  float() {
    const { turn, motion, spin, flow } = this
    let wetted = 0, hardest = 0, awash = 0
    BACK.copy(turn).invert()
    for (const { x, y, z, tall, volume, log } of FLOATS) {
      AT.set(x, y, z).sub(HEART).applyQuaternion(turn)
      const sunk = clamp((this.levelAt(AT.x, AT.z) - this.y - AT.y) / tall + 0.5, 0, 1)
      if (!sunk) continue
      wetted += sunk * volume
      if (!log) awash += sunk / 25
      MOVING.crossVectors(spin, AT).add(motion).sub(flow)
      if (!log) hardest = Math.max(hardest, -MOVING.y)
      MOVING.applyQuaternion(BACK)
      const share = sunk * volume / 0.75, drag = (along, k) => -along * share * (RUBS[k] + GRIP[k] * Math.abs(along) * 2.2)
      this.push(PUSH.set(drag(MOVING.x, 'x'), drag(MOVING.y, 'y'), drag(MOVING.z, 'z')).applyQuaternion(turn).add(LIFT.set(0, WATER * G * sunk * volume, 0)), AT)
    }
    this.hit = Math.max(this.hit, hardest)
    this.awash = awash
    return wetted / CAPACITY
  }

  row(helm, throttle, dt) {
    const able = this.upright > 0.55
    let pace = 0
    for (const oar of this.oars) {
      const wanted = able && !oar.lost ? clamp(throttle + oar.side * helm * (throttle ? 0.8 : 0.9), -1, 1) : 0
      oar.effort = damp(oar.effort, wanted, 4, dt)
      oar.backing = damp(oar.backing, oar.effort < -0.05 ? 1 : 0, 8, dt)
      pace = Math.max(pace, Math.abs(oar.effort))
    }
    if (pace > 0.06 || this.phase < DRIVE) this.phase = (this.phase + Math.max(0.4 + 0.6 * pace, 0.4) * dt / STROKE) % 1
    const driving = this.phase < DRIVE, stroke = Math.sin(Math.PI * Math.min(this.phase / DRIVE, 1))
    for (const oar of this.oars) {
      AT.set(THOLE.x, 0.2, oar.side * BLADE_AT).sub(HEART).applyQuaternion(this.turn)
      oar.wet = driving && able && this.levelAt(AT.x, AT.z) - this.y - AT.y > -0.6 && Math.abs(oar.effort) > 0.06
      if (oar.wet) this.push(PUSH.set(PULL * oar.effort * stroke, 0, 0).applyQuaternion(this.turn).setY(0), AT)
    }
  }

  blow(blowX, blowZ) {
    const { turn, motion } = this
    PUSH.set(blowX * SHELTERED - motion.x, -motion.y, blowZ * SHELTERED - motion.z)
    const pace = PUSH.length(), ahead = AHEAD.set(1, 0, 0).applyQuaternion(turn), square = PUSH.dot(ahead)
    const dry = clamp((this.y + 1.2 - this.surface) / 1.2, 0, 1) * this.sailing
    if (dry) this.push(LIFT.copy(ahead).multiplyScalar(0.5 * AIR * SAIL.area * 1.35 * pace * square * dry).addScaledVector(ACROSS.set(0, 0, 1).applyQuaternion(turn), 0.5 * AIR * SAIL.area * 0.55 * pace * PUSH.dot(ACROSS) * dry), AT.copy(SAIL.at).sub(HEART).applyQuaternion(turn))
    this.strain = 0.5 * AIR * SAIL.area * pace * Math.abs(square) * dry
    this.push(PUSH.multiplyScalar(0.5 * AIR * DECK_WINDAGE * pace), AT.set(0, DECK, 0).sub(HEART).applyQuaternion(turn))
  }

  advance(helm, throttle, dt) {
    const { turn, spin, motion } = this, blow = weather.wind * (0.75 + 0.5 * this.gust)
    this.sound(dt)
    FORCE.set(0, -MASS * G, 0)
    TORQUE.set(0, 0, 0)
    const wet = this.float(), heavy = 1 + 0.9 * wet
    this.row(helm, throttle, dt)
    this.blow(WIND.x * blow, WIND.y * blow)
    motion.addScaledVector(FORCE, dt / (MASS * heavy))
    BACK.copy(turn).invert()
    TORQUE.applyQuaternion(BACK)
    TURNING.copy(spin).applyQuaternion(BACK)
    TURNING.x += TORQUE.x / (INERTIA.x * heavy) * dt
    TURNING.y += TORQUE.y / (INERTIA.y * heavy) * dt
    TURNING.z += TORQUE.z / (INERTIA.z * heavy) * dt
    TURNING.multiplyScalar(Math.exp(-(0.1 + 0.7 * wet) * dt)).clampLength(0, 6)
    spin.copy(TURNING).applyQuaternion(turn)
    motion.clampLength(0, 16)
    this.y += motion.y * dt
    SPIN.set(spin.x * dt / 2, spin.y * dt / 2, spin.z * dt / 2, 0).multiply(turn)
    turn.set(turn.x + SPIN.x, turn.y + SPIN.y, turn.z + SPIN.z, turn.w + SPIN.w).normalize()
    this.share = wet
    advanceSea(motion.x * dt, motion.z * dt, dt)
    advanceBreaker(motion.x * dt, motion.z * dt, dt, weather.force, WIND, this.velocity, false)
  }

  step(t, dt, helm = 0, throttle = 0) {
    this.gust = Math.max(Math.sin(t * 0.67) + 0.7 * Math.sin(t * 1.43 + 2) + 0.5 * Math.sin(t * 0.29 + 1) - 0.4, -0.4) / 1.8
    this.blast = Math.max(this.gust, 0)
    this.wild = smoothstep(weather.force, 6, 12)
    this.hit *= Math.exp(-8 * dt)
    const n = Math.max(1, Math.ceil(dt / STEP))
    for (let i = 0; i < n; i++) this.advance(helm, throttle, dt / n)
    const { group } = this
    group.quaternion.copy(this.turn)
    group.position.copy(HEART).negate().applyQuaternion(this.turn)
    group.position.y += this.y
    group.updateMatrix()
    group.updateMatrixWorld(true)
    this.velocity.set(this.motion.x, this.motion.z)
    this.heading = group.rotation.y
    const c = Math.cos(this.heading), s = Math.sin(this.heading)
    this.speed = (this.motion.x - this.flow.x) * c - (this.motion.z - this.flow.z) * s
    const { elements } = group.matrixWorld
    this.upright = elements[5]
    this.roll.value = Math.atan2(Math.hypot(elements[4], elements[6]), elements[5]) * (Math.sign(group.rotation.x) || 1)
    this.over = this.upright < 0.1 ? this.over + dt : 0
    this.airborne = this.share < 0.004
  }
}
const FORCE = new THREE.Vector3(), TORQUE = new THREE.Vector3(), AT = new THREE.Vector3(), PUSH = new THREE.Vector3(), LIFT = new THREE.Vector3(), TWIST = new THREE.Vector3(), MOVING = new THREE.Vector3(), AHEAD = new THREE.Vector3(), ACROSS = new THREE.Vector3()
const SURGE = new THREE.Vector3(), TURNING = new THREE.Vector3(), BACK = new THREE.Quaternion(), SPIN = new THREE.Quaternion()
