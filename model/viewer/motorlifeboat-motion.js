import * as THREE from 'three'
import { CHAMBERS, HUBS, RUDDERS, SHAFT, STERN, breadth, chineAt, houseWide, keelAt, sheerAt } from './motorlifeboat-plan.js'
import { advanceBreaker, breaker, breakerAt } from './breaker.js'
import { TRAIL, WIND, advanceSea, crestSurge, origin, waterFlow, waterHeight, weather } from './sea.js'

const { clamp, damp, lerp, smoothstep } = THREE.MathUtils
const G = 9.81, WATER = 1025, AIR = 1.22, STEP = 1 / 90
const MASS = 17400, HEART = new THREE.Vector3(-1.80, 0.50, 0), INERTIA = new THREE.Vector3(30000, 250000, 235000)
const DRAGGED = { along: 1.5, rolled: 0.35, yawed: 0.7, pitched: 1.1 }
const GRID = 11, SPACING = 1.6, REACH = SPACING * (GRID - 1) / 2
const HEAVES = 0.55, PLANES = 0.62, SLAMS = 0.9, LETS_GO = 0.10, SKIN = 0.0052, HUMP = 0.075
const BLUFF = 0.62, IN_THE_LEE = 0.35, BREAKER_PACE = 10.5, RUNS_DEEP = 1.5
const PULL = 48000, FADES = 0.42, FASTEST = 12.9, ASTERN = 0.35, SPOOLS = 0.9, TOUCHED = 0.04
const IDLE_RPM = 600, MOST_RPM = 2100
const HARD_OVER = 0.61, BLADES = 0.72, WASH = 7.5, FINS = 2.0
const WINDAGE = { side: 27, end: 11, at: new THREE.Vector3(-1.4, 2.35, 0) }
const LAID_EVERY = 3.2, WETTED = { middle: -2.2 - HEART.x, long: 9.6, wide: 3.5 }
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a))
const between = (a, b, n) => Array.from({ length: n }, (_, i) => a + (b - a) * (i + 0.5) / n)

const STRIPS = 4
const CELLS = CHAMBERS.blocks.flatMap(([x, y, half, share]) => between(-half, half, STRIPS).map(z => ({ at: new THREE.Vector3(x, y, z).sub(HEART), volume: CHAMBERS.long * CHAMBERS.tall * 2 * half * share / STRIPS })))

const plate = (x, y, z, normal, area) => ({ at: new THREE.Vector3(x, y, z).sub(HEART), normal: new THREE.Vector3(...normal).normalize(), area })
const LONG = 13.6 / 14
const BOTTOM = between(STERN, STERN + 13.6, 14).flatMap(x => {
  const low = keelAt(x), high = Math.max(chineAt(x), low), wide = breadth(x, high), rake = (keelAt(x + 0.05) - keelAt(x - 0.05)) / 0.1
  return wide < 0.1 ? [] : [-1, 1].flatMap(side => [0.25, 0.75].map(t => plate(x, lerp(low, high, t), side * wide * t, [rake, -1, side * (high - low) / wide], LONG * Math.hypot(wide, high - low) / 2)))
})
const WALLS = [
  ...between(STERN, 7, 12).flatMap(x => [-1, 1].flatMap(side => [0.25, 0.75].map(t => {
    const low = Math.max(chineAt(x), keelAt(x)), tall = Math.max(sheerAt(x) - low, 0), y = low + tall * t, turn = (breadth(x - 0.2, y) - breadth(x + 0.2, y)) / 0.4
    return plate(x, y, side * breadth(x, y), [Math.max(turn, 0), -0.15, side], tall / 2 * 14.2 / 12)
  }))),
  ...between(-4.17, 2.0, 5).flatMap(x => [-1, 1].map(side => plate(x, 2.0, side * houseWide(x), [0, 0, side], 1.3 * 1.23))),
  ...between(-1.87, 1.2, 3).flatMap(x => [-1, 1].map(side => plate(x, 3.2, side * 1.25, [0, 0, side], 1.05 * 1.02))),
  ...between(STERN, 6.2, 9).flatMap(x => [-1, 1].map(side => plate(x, sheerAt(x), side * 1.0, [0, 1, 0], 1.7 * 1.49))),
  ...between(-4.17, 1.6, 4).flatMap(x => [-1, 1].map(side => plate(x, x > -1.87 ? 3.6 : 2.66, side * 0.65, [0, 1, 0], 1.3 * 1.44))),
  ...[-1, 1].flatMap(way => [plate(-3.55, 4.78, 0, [0, way, 0], 3.3), plate(-3.55, 4.78, way * 1.1, [0, 0, way], 0.7)]),
  plate(STERN, 0.8, 0, [-1, 0, 0], 6.4), plate(-4.17, 2.0, 0, [-1, 0, 0], 3.4), plate(2.2, 2.0, 0, [1, 0, 0.0], 3.2), plate(1.2, 3.1, 0, [1, 0, 0], 2.0),
]
const SOLE = BOTTOM.reduce((sum, p) => sum + p.area, 0)

export class MotorLifeboat {
  heart = HEART
  constructor(velocity) {
    this.velocity = velocity
    this.group = new THREE.Group()
    this.group.rotation.order = 'YZX'
    this.group.matrixAutoUpdate = false
    this.glide = new THREE.Vector3()
    this.astern = new THREE.Vector2()
    this.swept = Array.from({ length: TRAIL }, () => new THREE.Vector2())
    this.trail = Array.from({ length: TRAIL }, () => new THREE.Vector4())
    this.laid = []
    this.levels = new Float32Array(GRID * GRID)
    this.flow = new THREE.Vector3()
    this.roll = { value: 0, speed: 0 }
    Object.assign(this, { tack: 1, side: 1, ease: 0, flog: 0, wild: 0, blast: 0, struck: 0, slap: 0, buried: 0, heading: 0, speed: 0 })
    this.renew()
  }

  embark(heading) { this.heading = heading }

  renew() {
    this.turn = new THREE.Quaternion().setFromAxisAngle(UP, this.heading)
    this.spin = new THREE.Vector3()
    this.motion = waterFlow(0, 0, new THREE.Vector3())
    this.motion.x += 4 * Math.cos(this.heading)
    this.motion.z -= 4 * Math.sin(this.heading)
    this.load = { volume: 0, x: 0, z: 0 }
    this.lean = new THREE.Vector2()
    Object.assign(this, { y: waterHeight(0, 0, 3) + HEART.y, revs: 0.4, rudder: 0, biting: 1, rpm: IDLE_RPM, inverted: 0, hit: 0, planted: 1, upright: 1, rise: 0, slip: 0 })
    this.sound(1)
    this.rise = this.swelling = 0
    this.holdCourse()
    this.laid = []
    this.glide.set(4, 0, 1)
    this.astern.set(STERN - HEART.x, 0)
    this.layWake(0)
  }

  get cruise() { return lerp(0.78, 0.44, smoothstep(weather.force, 3, 9)) }

  holdCourse() { this.course = this.heading }

  autopilot() {
    const upwind = Math.atan2(WIND.y, -WIND.x), wanted = weather.force > 4.5 ? upwind : this.course
    return clamp(wrap(wanted - this.heading) * 1.7 - this.spin.y * 1.8, -1, 1)
  }

  sound(dt) {
    const { levels } = this, middle = levels.length >> 1, was = levels[middle]
    for (let j = 0, o = 0; j < GRID; j++) for (let i = 0; i < GRID; i++, o++) levels[o] = waterHeight(i * SPACING - REACH, j * SPACING - REACH, 3)
    waterFlow(0, 0, this.flow)
    const slopeX = (levels[middle + 1] - levels[middle - 1]) / (2 * SPACING), slopeZ = (levels[middle + GRID] - levels[middle - GRID]) / (2 * SPACING)
    this.lean.set(slopeX, slopeZ).clampLength(0, 0.7)
    const carried = slopeX * (this.motion.x - this.flow.x) + slopeZ * (this.motion.z - this.flow.z)
    const risen = this.rise
    this.rise = damp(this.rise, clamp((levels[middle] - was) / dt - carried, -8, 8), 12, dt)
    this.flow.y = this.rise
    this.swelling = clamp((this.rise - risen) / dt, -8, 12)
    crestSurge(0, 0, SURGE)
    this.flow.add(SURGE)
  }

  /** how much of the breaker's own pace the water has here, `deep` under its surface */
  tumbling(x, z, deep) {
    const b = breaker
    if (b.height < 0.6) return 0
    const ahead = (x - b.x) * b.dx + (z - b.z) * b.dz
    return breakerAt(x, z) / b.height * smoothstep(ahead / b.front, -0.6, 0.1) * smoothstep(b.height, 0.6, 2.5) * Math.exp(-Math.max(deep, 0) / RUNS_DEEP)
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
    const { lean } = this
    for (const { at, volume } of CELLS) {
      AT.copy(at).applyQuaternion(this.turn)
      const sunk = clamp((this.levelAt(AT.x, AT.z) - this.y - AT.y) / CHAMBERS.tall + 0.5, 0, 1) * volume * WATER * G
      if (sunk) this.push(PUSH.set(-lean.x * sunk, sunk, -lean.y * sunk), AT)
    }
  }

  wash({ at, normal }) {
    AT.copy(at).applyQuaternion(this.turn)
    OUT.copy(normal).applyQuaternion(this.turn)
    const deep = this.levelAt(AT.x, AT.z) - this.y - AT.y
    if (deep <= 0) return 0
    MOVING.crossVectors(this.spin, AT).add(this.motion).sub(this.flow)
    const rush = this.tumbling(AT.x, AT.z, deep) * BREAKER_PACE
    MOVING.x -= breaker.dx * rush
    MOVING.z -= breaker.dz * rush
    return deep
  }

  press() {
    let wetted = 0, hardest = 0
    for (const panel of BOTTOM) {
      const deep = this.wash(panel), wet = clamp(deep / 0.08, 0, 1)
      if (!wet) continue
      wetted += wet * panel.area
      const into = MOVING.dot(OUT), pace = MOVING.length(), sucked = into < 0 ? lerp(LETS_GO, 1, smoothstep(deep, 0.3, 1.2)) * smoothstep(pace, 9, 3) : 1
      if (into > 0) hardest = Math.max(hardest, into * wet)
      this.push(PUSH.copy(OUT).multiplyScalar(-WATER * panel.area * wet * into * (HEAVES + (into > 0 ? 1 : sucked) * (PLANES * pace + SLAMS * Math.abs(into)))), AT)
      this.push(PUSH.copy(MOVING).addScaledVector(OUT, -into).multiplyScalar(-0.5 * WATER * SKIN * panel.area * wet * pace), AT)
    }
    for (const panel of WALLS) {
      const wet = clamp(this.wash(panel) / 0.35, 0, 1)
      if (!wet) continue
      const into = MOVING.dot(OUT)
      if (into > 0) hardest = Math.max(hardest, 0.8 * into * wet)
      this.push(PUSH.copy(OUT).multiplyScalar(-WATER * panel.area * wet * into * Math.abs(into) * BLUFF * (into > 0 ? 1 : IN_THE_LEE)), AT)
    }
    this.hit = Math.max(this.hit, hardest)
    return wetted / SOLE
  }

  drive(helm, throttle, dt) {
    const { turn, motion, flow } = this
    this.driven = !this.byHand || Math.abs(throttle) > TOUCHED
    this.revs = damp(this.revs, this.driven ? clamp(throttle, -ASTERN, 1) : 0, SPOOLS, dt)
    this.rudder = damp(this.rudder, helm, 4, dt)
    AHEAD.copy(SHAFT).applyQuaternion(turn)
    ASIDE.set(0, 0, 1).applyQuaternion(turn)
    const through = AHEAD.x * (motion.x - flow.x) + AHEAD.z * (motion.z - flow.z), { revs } = this
    let biting = 0
    for (const name of ['port', 'star']) {
      AT.copy(HUBS[name]).sub(HEART).applyQuaternion(turn)
      const bite = smoothstep(this.levelAt(AT.x, AT.z) - this.y - AT.y, 0.0, 0.55)
      biting += bite / 2
      this.push(PUSH.copy(AHEAD).multiplyScalar(PULL / 2 * bite * revs * (Math.abs(revs) - FADES * through / FASTEST * Math.sign(revs || 1))), AT)
      AT.copy(RUDDERS[name]).setY(-0.75).sub(HEART).applyQuaternion(turn)
      const wet = smoothstep(this.levelAt(AT.x, AT.z) - this.y - AT.y, -0.1, 0.4), stream = Math.max(through, 0) + WASH * bite * Math.max(revs, 0) * (1 - 0.5 * clamp(through / FASTEST, 0, 1))
      const sliding = ASIDE.dot(MOVING.crossVectors(this.spin, AT).add(motion).sub(flow))
      this.push(PUSH.copy(ASIDE).multiplyScalar(0.5 * WATER * BLADES / 2 * wet * (1.15 * Math.sin(2 * HARD_OVER * this.rudder) * stream * stream - FINS * sliding * (Math.abs(through) + Math.abs(sliding)))), AT)
    }
    this.biting = biting
    this.rpm = lerp(IDLE_RPM, MOST_RPM, Math.min(Math.abs(revs), 1)) * lerp(1.09, 1, biting)
  }

  blown(blowX, blowZ) {
    const { turn, motion } = this
    AT.copy(WINDAGE.at).sub(HEART).applyQuaternion(turn)
    const dry = 1 - smoothstep(this.levelAt(AT.x, AT.z) - this.y - AT.y, -1.6, 0.6), wx = blowX - motion.x, wz = blowZ - motion.z, pace = Math.hypot(wx, wz)
    AHEAD.set(1, 0, 0).applyQuaternion(turn)
    const beam = 1 - (AHEAD.x * wx + AHEAD.z * wz) ** 2 / Math.max(pace * pace, 1e-3), area = lerp(WINDAGE.end, WINDAGE.side, beam)
    this.push(PUSH.set(wx, 0, wz).multiplyScalar(0.5 * AIR * area * pace * dry), AT)
  }

  advance(helm, throttle, dt) {
    const { turn, spin, motion, load } = this, blow = weather.wind * (0.75 + 0.5 * this.gust)
    this.sound(dt)
    FORCE.set(0, -MASS * G, 0)
    TORQUE.set(0, 0, 0)
    this.push(PUSH.set(0, -WATER * G * load.volume, 0), AT.set(load.x, 1.3, load.z).sub(HEART).applyQuaternion(turn))
    this.float()
    const share = this.planted = this.press()
    this.drive(helm, throttle, dt)
    this.blown(WIND.x * blow, WIND.y * blow)
    AHEAD.set(1, 0, 0).applyQuaternion(turn)
    const way = AHEAD.x * (motion.x - this.flow.x) + AHEAD.z * (motion.z - this.flow.z)
    FORCE.addScaledVector(AHEAD, -HUMP * MASS * G * share * Math.sign(way) * smoothstep(Math.abs(way), 0.5, 6.5) * lerp(1, 0.75, smoothstep(Math.abs(way), 7, 11)))

    const wet = Math.max(share, this.upright < 0.3 ? 0.8 : 0), heavy = 1 + DRAGGED.along * wet
    motion.x += FORCE.x / MASS * dt
    motion.z += FORCE.z / MASS * dt
    motion.y += (FORCE.y / MASS + (heavy - 1) * this.swelling) / heavy * dt
    BACK.copy(turn).invert()
    TORQUE.applyQuaternion(BACK)
    TURNING.copy(spin).applyQuaternion(BACK)
    TURNING.x += TORQUE.x / (INERTIA.x * (1 + DRAGGED.rolled * wet)) * dt
    TURNING.y += TORQUE.y / (INERTIA.y * (1 + DRAGGED.yawed * wet)) * dt
    TURNING.z += TORQUE.z / (INERTIA.z * (1 + DRAGGED.pitched * wet)) * dt
    TURNING.multiplyScalar(Math.exp(-(0.04 + 0.35 * wet) * dt)).clampLength(0, 5)
    TURNING.y *= Math.exp(-0.5 * share * dt)
    spin.copy(TURNING).applyQuaternion(turn)
    motion.clampLength(0, 24)
    this.y += motion.y * dt
    SPIN.set(spin.x * dt / 2, spin.y * dt / 2, spin.z * dt / 2, 0).multiply(turn)
    turn.set(turn.x + SPIN.x, turn.y + SPIN.y, turn.z + SPIN.z, turn.w + SPIN.w).normalize()
    advanceSea(motion.x * dt, motion.z * dt, dt)
    advanceBreaker(motion.x * dt, motion.z * dt, dt, weather.force, WIND, this.velocity, false)
  }

  carry({ count, open, depth, x, z, cell }, dt) {
    if (this.upright < 0.1) depth.fill(0)
    let volume = 0, along = 0, across = 0
    for (let i = 0; i < count; i++) {
      if (open[i]) continue
      const held = Math.min(depth[i], 0.7)
      volume += held
      along += held * (x[i] + STERN)
      across += held * z[i]
    }
    const { load } = this, ease = 1 - Math.exp(-6 * dt)
    load.x += ((volume ? along / volume : 0) - load.x) * ease
    load.z += ((volume ? across / volume : 0) - load.z) * ease
    load.volume += (Math.min(volume * cell ** 2, 6) - load.volume) * ease
  }

  step(t, dt, helm = 0, throttle = 0) {
    this.gust = Math.max(Math.sin(t * 0.67) + 0.7 * Math.sin(t * 1.43 + 2) + 0.5 * Math.sin(t * 0.29 + 1) - 0.4, -0.4) / 1.8
    this.blast = Math.max(this.gust, 0)
    this.wild = smoothstep(weather.force, 7, 12)
    this.hit *= Math.exp(-9 * dt)
    const n = Math.max(1, Math.ceil(dt / STEP - 0.01))
    for (let i = 0; i < n; i++) this.advance(helm, throttle, dt / n)
    const { group, turn } = this
    group.quaternion.copy(turn)
    group.position.copy(HEART).negate().applyQuaternion(turn)
    group.position.y += this.y
    group.updateMatrix()
    group.updateMatrixWorld(true)
    this.velocity.set(this.motion.x, this.motion.z)
    this.heading = group.rotation.y
    const c = Math.cos(this.heading), s = Math.sin(this.heading)
    this.speed = (this.motion.x - this.flow.x) * c - (this.motion.z - this.flow.z) * s
    this.slip = (this.motion.x - this.flow.x) * s + (this.motion.z - this.flow.z) * c
    const { elements } = group.matrixWorld
    this.upright = elements[5]
    this.roll.value = Math.atan2(Math.hypot(elements[4], elements[6]), elements[5]) * (Math.sign(group.rotation.x) || 1)
    this.inverted = this.upright < 0 ? this.inverted + dt : 0
    this.airborne = this.planted < 0.01
    this.layWake(dt)
  }

  layWake(dt) {
    const { glide, astern, laid, trail, swept } = this, c = Math.cos(this.heading), s = Math.sin(this.heading), afloat = this.upright > 0.3 ? smoothstep(this.planted, 0, 0.12) : 0, ease = 1 - Math.exp(-5 * dt)
    glide.x += (this.speed - glide.x) * ease
    glide.y += (this.slip - glide.y) * ease
    glide.z += (afloat - glide.z) * (1 - Math.exp(-14 * dt))
    const pace = Math.hypot(glide.x, glide.y), onward = pace > 0.3 ? glide.x / pace : 1, aside = pace > 0.3 ? glide.y / pace : 0
    astern.lerp(TRAILING.set(WETTED.middle - WETTED.long / 2 * onward, -WETTED.wide / 2 * aside), ease)
    const x = origin.x + astern.x * c + astern.y * s, z = origin.y - astern.x * s + astern.y * c, power = clamp((pace - 1.0) / 8, 0, 1.15) * glide.z, wide = (WETTED.long * Math.abs(aside) + WETTED.wide * Math.abs(onward)) / 2
    for (const spot of laid) spot.age += dt
    if (!laid.length || Math.hypot(x - laid[0].x, z - laid[0].z) > LAID_EVERY) laid.unshift({ x, z, power, wide, age: 0 })
    if (laid.length >= TRAIL) laid.length = TRAIL - 1
    trail[0].set(x - origin.x, z - origin.y, 0, power)
    swept[0].set(wide, 0)
    for (let i = 1; i < TRAIL; i++) {
      const spot = laid[Math.min(i, laid.length) - 1], last = i >= Math.min(laid.length, TRAIL - 1) || i > laid.length, atX = spot.x - origin.x, atZ = spot.z - origin.y
      trail[i].set(atX, atZ, trail[i - 1].z + Math.hypot(atX - trail[i - 1].x, atZ - trail[i - 1].y), last ? 0 : spot.power)
      swept[i].set(spot.wide, spot.age)
    }
  }
}
const UP = new THREE.Vector3(0, 1, 0), TRAILING = new THREE.Vector2()
const [FORCE, TORQUE, AT, PUSH, TWIST, OUT, MOVING, ASIDE, AHEAD, SURGE, TURNING] = Array.from({ length: 11 }, () => new THREE.Vector3())
const BACK = new THREE.Quaternion(), SPIN = new THREE.Quaternion()
