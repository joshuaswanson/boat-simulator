import * as THREE from 'three'
import { BULKHEAD, HUB, LINES, STEM, STERN, breadth, keelAt, sheerAt } from './airboat-plan.js'
import { advanceBreaker, breaker, breakerAt } from './breaker.js'
import { TRAIL, WIND, advanceSea, crestSurge, origin, waterFlow, waterHeight, weather } from './sea.js'

const { clamp, damp, lerp, smoothstep } = THREE.MathUtils
const G = 9.81, WATER = 1025, AIR = 1.22, STEP = 1 / 120
const MASS = 980, INERTIA = new THREE.Vector3(800, 2500, 2300), HEART = new THREE.Vector3(-0.72, 0.52, 0)
const FOAM = 1.35
const GRID = 9, SPACING = 0.8, REACH = SPACING * (GRID - 1) / 2
const CARRIED_ALONG = 4.5, TURNED_ALONG = 1.0, PLANES = 0.75, SLAMS = 1.3, HEAVES = 0.75, LETS_GO = 0.08, RIDES_UP = 0.4, SWAMPS_UNDER = [0.15, 1.1]
const SKIN = 0.0045, STRAKES = 0.0045, CHINES = 0.2
const THRUST = 3700, FASTEST_AIR = 46, IDLE = 0.07, BLIP = 0.34, RUDDER_BITE = 0.52, FINS = 3.4, WASH = 26, HARD_OVER = 0.56, RUDDER_AT = new THREE.Vector3(-2.7, 1.2, 0), SPOOLS = 2.4, COASTS = 0.55, TOUCHED = 0.04
const WINDAGE = 2.2, WIND_AT = new THREE.Vector3(-1.3, 1.25, 0)
const BREAKER_PACE = 10.5
const LAID_EVERY = 2.2, WETTED = { middle: -0.9 - HEART.x, long: -2 * (STERN + 0.9), wide: 2.1 }
const PUMPED = 0.15, RESPITE = 12, INTAKE = new THREE.Vector3(-1.35, 1.75, 0), SECONDS_TO_FLOOD = 2.5
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a))

const COLUMNS = 12, ACROSS = 5, LAYERS = 3, LONG = LINES.length / COLUMNS
const PANELS = Array.from({ length: COLUMNS }, (_, i) => STERN + LONG * (i + 0.5)).flatMap(x => {
  const low = keelAt(x), wide = 2 * breadth(x, low + 0.05) / ACROSS, slope = (keelAt(x + 0.05) - keelAt(x - 0.05)) / 0.1, long = Math.hypot(1, slope)
  return Array.from({ length: ACROSS }, (_, k) => ({ x, y: low, z: wide * (k - (ACROSS - 1) / 2), tall: sheerAt(x) - low, area: wide * LONG * long, chine: k === 0 || k === ACROSS - 1, down: new THREE.Vector3(slope / long, -1 / long, 0) }))
})
const CAPACITY = PANELS.reduce((sum, p) => sum + p.area * p.tall, 0), BOTTOM = PANELS.reduce((sum, p) => sum + p.area, 0)

export class Airboat {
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
    this.turn = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), this.heading)
    this.spin = new THREE.Vector3()
    this.motion = waterFlow(0, 0, new THREE.Vector3())
    this.motion.x += 3 * Math.cos(this.heading)
    this.motion.z -= 3 * Math.sin(this.heading)
    this.load = { volume: 0, x: 0, z: 0 }
    Object.assign(this, { y: waterHeight(0, 0, 3) + HEART.y, revs: 0.3, rudder: 0, flooded: 0, over: 0, choked: 0, drowned: 0, hit: 0, planted: 1, upright: 1, rise: 0, slip: 0 })
    this.sound(1)
    this.rise = this.swelling = 0
    this.respite = RESPITE
    this.holdCourse()
    this.laid = []
    this.glide.set(3, 0, 1)
    this.astern.set(STERN - HEART.x, 0)
    this.layWake(0)
  }

  get running() { return !this.drowned }

  get cruise() { return clamp(lerp(0.52, 0.42, smoothstep(weather.force, 2, 7)) + 0.55 * Math.abs(this.autopilot()), 0, 1) }

  holdCourse() { this.course = this.heading }

  autopilot() {
    const upwind = Math.atan2(WIND.y, -WIND.x), wanted = weather.force > 4.5 ? upwind : this.course
    return clamp(wrap(wanted - this.heading) * 1.6 - this.spin.y * 1.5, -1, 1)
  }

  sound(dt) {
    const { levels } = this, middle = levels.length >> 1, was = levels[middle]
    for (let j = 0, o = 0; j < GRID; j++) for (let i = 0; i < GRID; i++, o++) levels[o] = Math.max(waterHeight(i * SPACING - REACH, j * SPACING - REACH, 3), this.bed?.(i * SPACING - REACH, j * SPACING - REACH) ?? -Infinity)
    waterFlow(0, 0, this.flow)
    const slopeX = (levels[middle + 1] - levels[middle - 1]) / (2 * SPACING), slopeZ = (levels[middle + GRID] - levels[middle - GRID]) / (2 * SPACING)
    const carried = slopeX * (this.motion.x - this.flow.x) + slopeZ * (this.motion.z - this.flow.z)
    const risen = this.rise
    this.rise = damp(this.rise, clamp((levels[middle] - was) / dt - carried, -7, 7), 14, dt)
    this.flow.y = this.rise
    this.swelling = (this.rise - risen) / dt
    const b = breaker, ahead = -b.x * b.dx - b.z * b.dz
    this.tumbling = b.height > 0.05 ? breakerAt(0, 0) / b.height * smoothstep(ahead / b.front, -0.6, 0.1) * smoothstep(b.height, 0.6, 2.5) : 0
    this.flow.x += b.dx * BREAKER_PACE * 0.95 * this.tumbling
    this.flow.z += b.dz * BREAKER_PACE * 0.95 * this.tumbling
    crestSurge(0, 0, SURGE)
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
    const { turn } = this
    let overtopped = 0
    for (const { x, y, z, tall, area } of PANELS) {
      AT.set(x, y + tall, z).sub(HEART).applyQuaternion(turn)
      const over = this.levelAt(AT.x, AT.z) - this.y - AT.y, open = Math.max(this.flooded, x > BULKHEAD ? 0 : smoothstep(over, ...SWAMPS_UNDER)), part = tall / LAYERS
      for (let j = 0; j < LAYERS; j++) this.lift(x, y + part * (j + 0.5), z, part, area * lerp(1, FOAM / CAPACITY, open))
      overtopped += open / PANELS.length
    }
    return overtopped
  }

  lift(x, y, z, tall, area) {
    AT.set(x, y, z).sub(HEART).applyQuaternion(this.turn)
    const sunk = clamp((this.levelAt(AT.x, AT.z) - this.y - AT.y) / tall + 0.5, 0, 1)
    if (sunk) this.push(PUSH.set(0, WATER * G * sunk * area * tall, 0), AT)
  }

  press(blowX, blowZ) {
    const { turn, motion, spin, flow } = this
    let wetted = 0, hardest = 0
    for (const { x, y, z, area, chine, down } of PANELS) {
      AT.set(x, y, z).sub(HEART).applyQuaternion(turn)
      DOWN.copy(down).applyQuaternion(turn)
      const deep = this.levelAt(AT.x, AT.z) - this.y - AT.y, wet = clamp(deep / 0.04, 0, 1) * smoothstep(-DOWN.y, -0.2, 0.3)
      MOVING.crossVectors(spin, AT).add(motion)
      if (wet < 1) {
        PUSH.set(MOVING.x - blowX, MOVING.y, MOVING.z - blowZ)
        const into = PUSH.dot(DOWN)
        this.push(PUSH.copy(DOWN).multiplyScalar(-0.6 * AIR * area * (1 - wet) * into * Math.hypot(MOVING.x - blowX, MOVING.z - blowZ)), AT)
      }
      if (!wet) continue
      wetted += wet * area
      MOVING.sub(flow)
      const into = MOVING.dot(DOWN), pace = MOVING.length(), sucked = into < 0 ? lerp(LETS_GO, 1, smoothstep(deep, 0.1, 0.5)) : 1
      if (into > 0) hardest = Math.max(hardest, into * wet)
      this.push(PUSH.copy(DOWN).multiplyScalar(-WATER * area * wet * into * (HEAVES + sucked * (PLANES * pace + SLAMS * Math.abs(into)))), AT)
      ASIDE.set(0, 0, 1).applyQuaternion(turn)
      const sliding = MOVING.dot(ASIDE), edge = chine ? 0.25 * CHINES * WATER * LONG * clamp(deep, 0, 0.5) * Math.abs(sliding) : 0
      PUSH.copy(MOVING).addScaledVector(DOWN, -into).multiplyScalar(-0.5 * WATER * SKIN * area * wet * pace)
      if (chine && sliding * z > 0) PUSH.y += RIDES_UP * WATER * LONG * clamp(deep, 0, 0.3) * sliding * sliding
      this.push(PUSH.addScaledVector(ASIDE, -sliding * (edge + STRAKES * WATER * area * wet * pace)), AT)
    }
    this.hit = Math.max(this.hit, hardest)
    return wetted / BOTTOM
  }

  fly(helm, throttle, dt, blowX, blowZ) {
    const { turn, motion } = this
    AHEAD.set(1, 0, 0).applyQuaternion(turn)
    this.driven = this.running && (!this.byHand || throttle > TOUCHED || Math.abs(helm) > TOUCHED)
    const wanted = this.driven ? clamp(Math.max(throttle, BLIP * Math.abs(helm), IDLE), 0, 1) : 0
    this.revs = damp(this.revs, wanted, this.driven ? SPOOLS : this.running ? COASTS : 0.9, dt)
    this.rudder = damp(this.rudder, helm, 6, dt)
    const through = AHEAD.x * (motion.x - blowX) + AHEAD.z * (motion.z - blowZ), thrust = THRUST * this.revs ** 1.3 * clamp(1 - through / FASTEST_AIR, 0.2, 1.3)
    const { x, y, z } = HUB
    this.push(PUSH.copy(AHEAD).multiplyScalar(thrust), AT.set(x, y, z).sub(HEART).applyQuaternion(turn))
    const bite = thrust * RUDDER_BITE * Math.sin(2 * HARD_OVER * this.rudder) + 0.9 * AIR * Math.max(through, 0) ** 2 * this.rudder
    const aside = ASIDE.set(0, 0, 1).applyQuaternion(turn).dot(motion) - ASIDE.x * blowX - ASIDE.z * blowZ + this.spin.y * -RUDDER_AT.x, fins = FINS * aside * Math.max(through, WASH * Math.sqrt(this.revs))
    this.push(PUSH.set(0, 0, bite - fins).applyQuaternion(turn), AT.copy(RUDDER_AT).sub(HEART).applyQuaternion(turn))
    const wx = blowX - motion.x, wz = blowZ - motion.z, press = 0.5 * AIR * WINDAGE * Math.hypot(wx, wz)
    this.push(PUSH.set(press * wx, 0, press * wz), AT.copy(WIND_AT).sub(HEART).applyQuaternion(turn))
  }

  advance(helm, throttle, dt) {
    const { turn, spin, motion, load } = this, blow = weather.wind * (0.75 + 0.5 * this.gust), blowX = WIND.x * blow, blowZ = WIND.y * blow
    this.sound(dt)
    FORCE.set(0, -MASS * G, 0)
    TORQUE.set(0, 0, 0)
    const carried = load.volume * (1 - this.float())
    this.push(PUSH.set(0, -WATER * G * carried, 0), AT.set(load.x, 0.15, load.z).sub(HEART).applyQuaternion(turn))
    const share = this.press(blowX, blowZ), laden = 1 + WATER * carried / MASS
    this.planted = share
    this.fly(helm, throttle, dt, blowX, blowZ)
    const deep = this.levels[this.levels.length >> 1] - this.y, drowned = smoothstep(deep, -0.2, 0.6)
    const thick = 0.5 * WATER * 2.4 * drowned * RELATIVE.copy(motion).sub(this.flow).length()
    FORCE.addScaledVector(RELATIVE, -thick)

    const wet = Math.max(share, drowned), heavy = laden + CARRIED_ALONG * wet, stubborn = laden + TURNED_ALONG * wet
    motion.x += FORCE.x / (MASS * laden) * dt
    motion.z += FORCE.z / (MASS * laden) * dt
    motion.y += (FORCE.y / MASS + (heavy - laden) * this.swelling) / heavy * dt
    BACK.copy(turn).invert()
    TORQUE.applyQuaternion(BACK)
    TURNING.copy(spin).applyQuaternion(BACK)
    TURNING.x += TORQUE.x / (INERTIA.x * stubborn) * dt
    TURNING.y += TORQUE.y / (INERTIA.y * laden) * dt
    TURNING.z += TORQUE.z / (INERTIA.z * stubborn) * dt
    TURNING.multiplyScalar(Math.exp(-(0.12 + 0.5 * share + 2.5 * drowned) * dt)).clampLength(0, 7)
    TURNING.y *= Math.exp(-1.3 * share * dt)
    spin.copy(TURNING).applyQuaternion(turn)
    motion.clampLength(0, 26)
    this.y += motion.y * dt
    SPIN.set(spin.x * dt / 2, spin.y * dt / 2, spin.z * dt / 2, 0).multiply(turn)
    turn.set(turn.x + SPIN.x, turn.y + SPIN.y, turn.z + SPIN.z, turn.w + SPIN.w).normalize()
    advanceSea(motion.x * dt, motion.z * dt, dt)
    advanceBreaker(motion.x * dt, motion.z * dt, dt, weather.force, WIND, this.velocity, false)
  }

  carry({ count, open, depth, x, z, bed, cell }, dt) {
    let volume = 0, along = 0, across = 0
    for (let i = 0; i < count; i++) {
      if (open[i]) continue
      const held = Math.min(depth[i], Math.max(sheerAt(x[i] + STERN) - bed[i], 0.02))
      volume += held
      along += held * (x[i] + STERN)
      across += held * z[i]
    }
    const { load } = this, ease = 1 - Math.exp(-6 * dt)
    load.x += ((volume ? along / volume : 0) - load.x) * ease
    load.z += ((volume ? across / volume : 0) - load.z) * ease
    load.volume += (volume * cell ** 2 - load.volume) * ease
    if (!volume || !this.running) return
    const kept = this.respite ? Math.exp(-1.5 * dt) : Math.max(1 - PUMPED * dt / (volume * cell ** 2), 0)
    for (let i = 0; i < count; i++) if (!open[i]) depth[i] *= kept
  }

  step(t, dt, helm = 0, throttle = 0) {
    this.gust = Math.max(Math.sin(t * 0.67) + 0.7 * Math.sin(t * 1.43 + 2) + 0.5 * Math.sin(t * 0.29 + 1) - 0.4, -0.4) / 1.8
    this.blast = Math.max(this.gust, 0)
    this.wild = smoothstep(weather.force, 6, 12)
    this.hit *= Math.exp(-9 * dt)
    this.respite = Math.max(this.respite - dt, 0)
    const n = Math.max(1, Math.ceil(dt / STEP))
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
    this.over = this.upright < 0.15 ? this.over + dt : 0
    if (this.over) this.flooded = Math.min(this.flooded + dt / SECONDS_TO_FLOOD, 1)
    AT.copy(INTAKE).sub(HEART).applyQuaternion(turn)
    this.choked = this.levelAt(AT.x, AT.z) > this.y + AT.y ? this.choked + dt : 0
    if (this.over > 0.6 || this.drowned || this.choked > 0.4) this.drowned += dt
    this.airborne = this.planted < 0.01
    this.layWake(dt)
  }

  layWake(dt) {
    const { glide, astern, laid, trail, swept } = this, c = Math.cos(this.heading), s = Math.sin(this.heading), afloat = this.upright > 0.3 ? smoothstep(this.planted, 0, 0.06) : 0, ease = 1 - Math.exp(-5 * dt)
    glide.x += (this.speed - glide.x) * ease
    glide.y += (this.slip - glide.y) * ease
    glide.z += (afloat - glide.z) * (1 - Math.exp(-14 * dt))
    const pace = Math.hypot(glide.x, glide.y), onward = pace > 0.3 ? glide.x / pace : 1, aside = pace > 0.3 ? glide.y / pace : 0
    astern.lerp(TRAILING.set(WETTED.middle - WETTED.long / 2 * onward, -WETTED.wide / 2 * aside), ease)
    const x = origin.x + astern.x * c + astern.y * s, z = origin.y - astern.x * s + astern.y * c, power = clamp((pace - 0.8) / 7, 0, 1.15) * glide.z, wide = (WETTED.long * Math.abs(aside) + WETTED.wide * Math.abs(onward)) / 2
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
const TRAILING = new THREE.Vector2(), FORCE = new THREE.Vector3(), TORQUE = new THREE.Vector3(), AT = new THREE.Vector3(), PUSH = new THREE.Vector3(), TWIST = new THREE.Vector3(), DOWN = new THREE.Vector3(), MOVING = new THREE.Vector3(), ASIDE = new THREE.Vector3(), AHEAD = new THREE.Vector3()
const SURGE = new THREE.Vector3(), RELATIVE = new THREE.Vector3(), TURNING = new THREE.Vector3(), BACK = new THREE.Quaternion(), SPIN = new THREE.Quaternion()
