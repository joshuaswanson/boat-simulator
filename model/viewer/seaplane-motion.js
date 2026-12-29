import * as THREE from 'three'
import { advanceBreaker, breaker, breakerAt } from './breaker.js'
import { APART, BOW, HEEL, HUB, STEP, TOP, beamAt, deckAt, keelAt } from './seaplane-plan.js'
import { TRAIL, WIND, advanceSea, crestSurge, origin, waterFlow, waterHeight, weather } from './sea.js'

const { clamp, damp, lerp, smoothstep } = THREE.MathUtils
const G = 9.81, WATER = 1025, AIR = 1.22, TICK = 1 / 120
const MASS = 2150, INERTIA = new THREE.Vector3(4200, 9000, 6200), HEART = new THREE.Vector3(0.34, 1.30, 0)
const CARRIED_ALONG = 1.6, TURNED_ALONG = 0.8, SWELLED = 0.62
const PLANES = 0.75, SLAMS = 0.8, HEAVES = 0.6, LETS_GO = 0.08, SKIN = 0.004, KEELS = 0.55
const DEADRISE = 0.37, NOSE_FIRST = 1.5, DRAGS = 0.8
const GEAR_BREAKS = 12.5, GEAR_TIRES = 6.5, TIREDNESS = 0.06, WING_SNAPS = 7.5, WING_TIP = 3, SECONDS_CRIPPLED = 5, DEEPEST = 25
const THRUST = 8600, RUNS_OUT = 105, DISC = Math.PI * HUB.y ** 2 * 0.53, IDLE = 0.05, SPOOLS = 1.6
const RIGGED = 0.045, SLOPE = 4.9, EMPTY_LIFT = 0.30, STALLS = 0.27, FLAPPED = 0.65
const CRUISES = 47, CLIMBS = 40, LANDS = 30, ROTATES = 24, SLOWEST = 27
const BANKS = 0.62
const FLOODS_IN = 14, SECONDS_BEFORE_LOST = 0.7, HIGH = 9
const LAID_EVERY = 3, BREAKER_PACE = 10.5
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a))

const ALONG = 12, LONG = (BOW - HEEL) / ALONG
const FLOATS = [-1, 1].flatMap(side => Array.from({ length: ALONG }, (_, i) => {
  const x = HEEL + LONG * (i + 0.5), low = keelAt(x), high = deckAt(x), half = beamAt(x), slope = clamp((keelAt(x + 0.1) - keelAt(x - 0.1)) / 0.2, -0.6, 0.6), flat = Math.hypot(1, slope), steep = Math.sin(DEADRISE)
  return {
    x, low, z: side * APART, tall: high - low, chine: Math.min(0.19, 0.55 * (high - low)), half,
    bottoms: [-1, 1].map(hand => ({ z: side * APART + hand * half / 2, y: low + 0.09, area: half * LONG / Math.cos(DEADRISE), down: new THREE.Vector3(slope / flat * Math.cos(DEADRISE), -Math.cos(DEADRISE) / flat, hand * steep) })),
  }
}))
const STRIPS = [-6.05, -3.65, -1.22, 1.22, 3.65, 6.05].map(z => ({ x: 0.40, y: 2.80 + 0.035 * Math.abs(z), z, area: 3.87, flap: Math.abs(z) < 3.7 ? 1 : 0, aileron: Math.abs(z) > 6 ? -Math.sign(z) : Math.abs(z) > 3 ? -0.35 * Math.sign(z) : 0 }))
const TAILPLANE = { x: -5.4, y: 2.28, area: 4.3 }, FIN = { x: -5.6, y: 2.75, area: 2.9 }
const BODIES = [
  ...[[1.9, 1.75, 1.0], [0.6, 1.9, 1.7], [-0.8, 1.9, 1.7], [-2.6, 1.9, 1.0], [-4.6, 2.05, 0.35]].map(([x, y, volume]) => ({ x, y, z: 0, volume, tall: 1.2, broad: 1.3 })),
  ...STRIPS.map(({ x, y, z }) => ({ x, y, z, volume: 0.42, tall: 0.25, broad: 3.4, floods: 2 })), { x: -5.4, y: 2.3, z: 0, volume: 0.15, tall: 0.3, broad: 2.5 },
]

function liftAt(alpha, extra) {
  const held = 1 - smoothstep(Math.abs(alpha), STALLS, STALLS + 0.12)
  return held * (EMPTY_LIFT + SLOPE * alpha + extra) + (1 - held) * 1.05 * Math.sin(2 * alpha)
}

export class Seaplane {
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
    this.flow = new THREE.Vector3()
    this.air = new THREE.Vector3()
    this.roll = { value: 0, speed: 0 }
    this.load = { port: 0, star: 0 }
    this.shed = []
    Object.assign(this, { tack: 1, side: 1, ease: 0, flog: 0, wild: 0, blast: 0, struck: 0, slap: 0, buried: 0, heading: 0, speed: 0, clock: 0, gust: 0 })
    this.renew()
  }

  embark(heading) { this.heading = heading }

  renew() {
    this.turn = new THREE.Quaternion().setFromAxisAngle(UP, this.heading)
    this.spin = new THREE.Vector3()
    this.motion = waterFlow(0, 0, new THREE.Vector3())
    Object.assign(this, { y: waterHeight(0, 0, 3) + HEART.y, order: 0, revs: 0.1, helm: 0, aileron: 0, elevator: 0, flaps: 0, trimmed: 0.05, held: 0, flooded: 0, over: 0, choked: 0, drowned: 0, hit: 0, planted: 1, afloat: 1, aloft: false, upright: 1, rise: 0, swelling: 0, slip: 0, climbing: 0, airspeed: 0, pitching: 0, pushed: 0, level: 0, sideslip: 0 })
    Object.assign(this, { strain: { port: 0, star: 0 }, worn: { port: 0, star: 0 }, lost: new Set(), awash: 0 })
    this.shed.length = 0
    this.level = waterHeight(0, 0, 3)
    this.holdCourse()
    this.laid = []
    this.glide.set(0, 0, 1)
    this.astern.set(-1.6, 0)
    this.layWake(0)
  }

  get running() { return !this.drowned }

  get deep() { return this.drowned ? clamp(this.level - this.y - 0.8, 0, DEEPEST) : 0 }

  get crippled() { return this.lost.size > 0 }

  lose(part) {
    if (this.lost.has(part)) return
    this.lost.add(part)
    this.shed.push(part)
  }

  tire(dt) {
    for (const side in this.load) {
      const strain = this.strain[side] += (this.load[side] / (MASS * G) - this.strain[side]) * Math.min(dt / 0.025, 1)
      this.worn[side] += TIREDNESS * Math.max(strain - GEAR_TIRES, 0) ** 2 * dt
      if (strain > GEAR_BREAKS || this.worn[side] > 1) this.lose(`float${side}`)
    }
  }

  get height() { return Math.max(this.y - HEART.y, 0) }

  get cruise() { return 0.20 }

  holdCourse() { this.course = this.heading }

  autopilot() {
    const upwind = Math.atan2(WIND.y, -WIND.x), wanted = weather.force > 4.5 && !this.aloft && !this.order ? upwind : this.course
    if (wanted === upwind) this.course = this.heading
    return clamp(wrap(wanted - this.heading) * (this.aloft ? 1.3 : 1.6) - this.spin.y * (this.aloft ? 0.8 : 1.5), -1, 1)
  }

  sound(dt) {
    const was = this.level, slopeX = (waterHeight(0.8, 0, 3) - waterHeight(-0.8, 0, 3)) / 1.6, slopeZ = (waterHeight(0, 0.8, 3) - waterHeight(0, -0.8, 3)) / 1.6
    this.level = waterHeight(0, 0, 3)
    waterFlow(0, 0, this.flow)
    const carried = slopeX * (this.motion.x - this.flow.x) + slopeZ * (this.motion.z - this.flow.z), risen = this.rise
    this.rise = damp(this.rise, clamp((this.level - was) / dt - carried, -7, 7), 14, dt)
    this.flow.y = this.rise
    this.swelling = (this.rise - risen) / dt
    const b = breaker, ahead = -b.x * b.dx - b.z * b.dz
    this.tumbling = b.height > 0.05 ? breakerAt(0, 0) / b.height * smoothstep(ahead / b.front, -0.6, 0.1) * smoothstep(b.height, 0.6, 2.5) : 0
    this.flow.x += b.dx * BREAKER_PACE * 0.95 * this.tumbling
    this.flow.z += b.dz * BREAKER_PACE * 0.95 * this.tumbling
    crestSurge(0, 0, SURGE)
    this.flow.addScaledVector(SURGE, 1 - this.tumbling)
  }

  push(force, at) {
    FORCE.add(force)
    TORQUE.add(TWIST.crossVectors(at, force))
  }

  carry(x, y, z) { return AT.set(x, y, z).sub(HEART).applyQuaternion(this.turn) }

  going(at) { return MOVING.crossVectors(this.spin, at).add(this.motion) }

  float() {
    const { turn, flow } = this
    const { load } = this
    let wetted = 0, hardest = 0, deepest = 0
    load.port = load.star = 0
    ASIDE.set(0, 0, 1).applyQuaternion(turn)
    const standing = UPRIGHT.set(0, 1, 0).applyQuaternion(turn).y
    for (const { x, z, low, tall, chine, half, bottoms } of FLOATS) {
      if (this.lost.has(z < 0 ? 'floatport' : 'floatstar')) continue
      this.carry(x, low + tall / 2, z)
      const level = waterHeight(AT.x, AT.z, 3), share = clamp((level - this.y - AT.y) / tall + 0.5, 0, 1)
      if (!share) continue
      const h = share * tall, vee = standing > 0.5 && h < chine ? h * h / (2 * chine) : Math.max(h - chine / 2 * clamp(standing * 2, 0, 1), 0)
      deepest = Math.max(deepest, share)
      this.push(PUSH.set(0, WATER * G * SWELLED * 2 * half * vee * LONG, 0), AT)
      this.going(AT).sub(flow)
      const sliding = MOVING.dot(ASIDE)
      this.push(PUSH.copy(ASIDE).multiplyScalar(-0.5 * WATER * KEELS * LONG * h * sliding * (Math.abs(sliding) + 0.6)), AT)
      if (share > 0.97) {
        this.push(PUSH.copy(MOVING).multiplyScalar(-0.5 * WATER * 0.5 * half * LONG * Math.min(MOVING.length(), 6)), AT)
        load[z < 0 ? 'port' : 'star'] += DRAGS * 0.5 * WATER * 0.5 * half * LONG * MOVING.length() ** 2
      }
      for (const { y, z: across, area, down } of bottoms) {
        this.carry(x, y, across)
        DOWN.copy(down).applyQuaternion(turn)
        const deep = level - this.y - AT.y + 0.05, wet = clamp(deep / 0.08, 0, 1) * smoothstep(-DOWN.y, -0.2, 0.3)
        if (!wet) continue
        this.going(AT).sub(flow)
        const into = MOVING.dot(DOWN), pace = MOVING.length(), sucked = into < 0 ? lerp(LETS_GO, 0.6, smoothstep(deep, 0.1, 0.6)) * (x < STEP ? 1 - 0.9 * smoothstep(pace, 6, 12) : 1) : 1
        if (into > 0) hardest = Math.max(hardest, into * wet)
        wetted += wet * area
        const press = WATER * area * wet * into * (HEAVES + sucked * (PLANES * pace + SLAMS * Math.abs(into)))
        this.push(PUSH.copy(DOWN).multiplyScalar(-press), AT)
        load[z < 0 ? 'port' : 'star'] += Math.max(press, 0) * (x > 1 ? NOSE_FIRST : 1)
        this.push(PUSH.copy(MOVING).addScaledVector(DOWN, -into).multiplyScalar(-0.5 * WATER * SKIN * area * wet * pace), AT)
      }
    }
    this.hit = Math.max(this.hit, hardest)
    this.buried = smoothstep(deepest, 0.9, 1)
    return wetted / BOTTOM
  }

  founder(dt) {
    let sunk = 0
    for (const { x, y, z, volume, tall, broad, floods = 1 } of BODIES) {
      const wing = floods === 2 && (z < 0 ? 'wingport' : 'wingstar')
      if (wing && this.lost.has(wing)) continue
      this.carry(x, y, z)
      const share = clamp((waterHeight(AT.x, AT.z, 5) - this.y - AT.y) / tall + 0.5, 0, 1)
      if (!share) continue
      sunk += share / BODIES.length
      this.going(AT).sub(this.flow)
      if (wing && Math.abs(z) > WING_TIP && share > 0.3 && MOVING.length() > WING_SNAPS) this.lose(wing)
      this.push(PUSH.set(0, WATER * G * volume * share * Math.max(1 - floods * this.flooded, 0), 0), AT)
      const thick = 0.5 * WATER * 1.1 * broad * share * MOVING.length()
      this.push(PUSH.copy(MOVING).multiplyScalar(-thick / (1 + 6 * thick * dt / MASS)), AT)
    }
    if (sunk > 0.05) this.flooded = Math.min(this.flooded + dt * sunk / FLOODS_IN * 3, 1)
    return sunk
  }

  foil({ x, y, z = 0, area }, upward, incidence, extra, drag, slip, wash) {
    this.carry(x, y, z)
    this.going(AT).sub(this.air)
    const lively = this.stirred(z)
    if (upward) MOVING.y -= lively
    MOVING.applyQuaternion(BACK)
    const ahead = MOVING.x + wash, across = upward ? MOVING.y : MOVING.z, pace = Math.hypot(ahead, across)
    if (pace < 0.5) return
    const alpha = Math.atan2(-across, ahead) + incidence - slip, cl = liftAt(alpha, extra) - (upward && z === 0 || !upward ? EMPTY_LIFT * (1 - smoothstep(Math.abs(alpha), STALLS, STALLS + 0.12)) : 0), near = clamp((this.y + 1.5 - this.level) / 7, 0.35, 1)
    const cd = drag + near * cl * cl / 23 + 1.25 * Math.sin(alpha) ** 2 * smoothstep(Math.abs(alpha), 0.2, 0.5), q = 0.5 * AIR * area * pace
    const along = q * (-cl * across - cd * ahead), over = q * (cl * ahead - cd * across)
    this.push(PUSH.set(along, upward ? over : 0, upward ? 0 : over).applyQuaternion(this.turn), AT)
  }

  stirred(z) {
    const t = this.clock, low = Math.exp(-Math.max(this.y - HEART.y - this.level, 0) / 22), rough = 0.075 * weather.wind * smoothstep(weather.force, 2, 8), rolling = 0.46 * low * weather.wind * smoothstep(weather.force, 5, 9.5) * z / 6 * (Math.sin(1.1 * t + 0.7) + 0.8 * Math.sin(2.3 * t))
    return rolling + rough * (Math.sin(1.9 * t + 0.35 * z) + 0.7 * Math.sin(3.7 * t - 0.5 * z + 1) + 0.45 * Math.sin(7.3 * t + 0.8 * z + 2))
  }

  fly(dt) {
    const { turn, air } = this
    BACK.copy(turn).invert()
    RELATIVE.copy(this.motion).sub(air).applyQuaternion(BACK)
    this.airspeed = Math.max(RELATIVE.x, 0)
    this.sideslip = Math.atan2(RELATIVE.z, Math.max(RELATIVE.x, 4))
    const thrust = THRUST * this.revs ** 1.25 * clamp(1 - RELATIVE.x / RUNS_OUT, 0.1, 1.15), wash = 0.42 * (Math.sqrt(Math.max(RELATIVE.x, 0) ** 2 + 2 * thrust / (AIR * DISC)) - Math.max(RELATIVE.x, 0))
    this.push(PUSH.set(thrust, 0, 0).applyQuaternion(turn), this.carry(HUB.x, HUB.y, HUB.z))
    for (const strip of STRIPS) if (!this.lost.has(strip.z < 0 ? 'wingport' : 'wingstar')) this.foil(strip, true, RIGGED, FLAPPED * strip.flap * this.flaps + 0.75 * strip.aileron * this.aileron, 0.034 + 0.05 * strip.flap * this.flaps, 0, 0)
    const downwash = 0.055 + 0.32 * Math.atan2(-RELATIVE.y, Math.max(RELATIVE.x, 5))
    this.foil(TAILPLANE, true, -0.01, -0.95 * this.elevator, 0.012, downwash, wash)
    this.foil(FIN, false, 0, 1.0 * this.helm, 0.012, 0, wash)
    const { x, y, z } = RELATIVE, q = 0.5 * AIR
    this.push(PUSH.set(-q * 0.62 * x * Math.abs(x), -q * 9 * y * Math.abs(y), -q * 9 * z * Math.abs(z)).applyQuaternion(turn), this.carry(-0.2, 1.75, 0))
  }

  steer(helm, throttle, dt) {
    const { turn, spin, height, airspeed } = this, free = !this.byHand
    RATES.copy(spin).applyQuaternion(BACK.copy(turn).invert())
    AHEAD.set(1, 0, 0).applyQuaternion(turn)
    ASIDE.set(0, 0, 1).applyQuaternion(turn)
    const pitch = Math.asin(clamp(AHEAD.y, -1, 1)), bank = Math.asin(clamp(-ASIDE.y, -1, 1)), climbing = this.motion.y
    this.climbing = damp(this.climbing, climbing, 2, dt)
    if (!free) this.command(throttle, dt)
    const clear = this.y - HEART.y - this.level, landing = this.aloft && !this.order
    let wanted = this.order ? clamp((this.order - height) * 0.35, -5, 5.5) : -clamp(0.20 * clear + 0.2, 0.35, 5), power
    if (this.aloft) {
      const slow = smoothstep(airspeed, SLOWEST - 4, SLOWEST + 4)
      if (wanted > 0) wanted *= slow
      const missing = wanted - climbing
      this.trimmed = clamp(this.trimmed + 0.05 * missing * dt, -0.10, 0.20)
      this.pitching = clamp(this.trimmed + 0.035 * missing, -0.16, lerp(0.02, 0.24, slow))
      if (landing && clear < 2.5) this.pitching = Math.max(this.pitching, 0.055)
      const pace = landing && clear < 45 ? LANDS + 0.35 * weather.wind * smoothstep(weather.force, 5, 10) : wanted > 1.5 ? CLIMBS : CRUISES
      power = clamp(0.42 + 0.09 * wanted + 0.10 * (pace - airspeed), landing && clear < 1.2 ? 0 : 0.08, 1)
      if (landing && clear < 1.0) power = 0.04
    } else {
      const off = Boolean(this.order)
      this.pitching = off ? lerp(0.17, airspeed > ROTATES ? 0.13 : 0.075, smoothstep(airspeed, 8, 15)) : 0.06 + 0.06 * smoothstep(airspeed, 8, 20)
      this.trimmed = 0.07
      power = off ? 1 : Math.max(throttle, IDLE)
    }
    if (!this.running) power = 0
    this.revs = damp(this.revs, clamp(power, 0, 1), this.running ? SPOOLS : 1.2, dt)
    this.flaps = damp(this.flaps, this.order && !this.aloft || this.order && height < 14 && climbing > -0.5 && this.airspeed < 36 || landing && clear < 45 ? 1 : 0, 0.7, dt)
    const stiff = clamp((38 / Math.max(airspeed, 12)) ** 2, 0.5, 4)
    const off = this.pitching - pitch
    this.held = this.aloft ? clamp(this.held + 1.6 * off * dt, -0.6, 0.6) : damp(this.held, 0, 1, dt)
    this.elevator = damp(this.elevator, clamp(stiff * (3.4 * off - 1.3 * RATES.z) + this.held, -1, 1), 14, dt)
    const lean = this.aloft && clear > 1.2 ? -helm * BANKS * smoothstep(clear, 1.2, 9) * smoothstep(airspeed, 24, 34) : 0
    this.aileron = damp(this.aileron, clamp(stiff * (2.0 * (lean - bank) - 0.55 * RATES.x), -1, 1), 14, dt)
    this.helm = damp(this.helm, this.aloft ? clamp(0.35 * helm + 1.1 * (G * Math.tan(clamp(-bank, -0.9, 0.9)) / Math.max(airspeed, 20) - RATES.y), -1, 1) : helm, 7, dt)
  }

  command(throttle, dt) {
    const { height } = this
    if (this.aloft) {
      if (throttle > 0.2 || throttle < -0.2 && this.order) this.order = clamp((this.order || height) + 12 * throttle * dt, height - 11, height + 11)
      else if (Math.abs(this.pushed) > 0.2 && this.order) this.order = height + 1.2 * this.climbing
      if (this.order < 8 && throttle < 0) this.order = 0
      this.order = this.order && clamp(this.order, 8, TOP)
    } else if (throttle > 0.5 && this.airspeed > ROTATES - 5) this.order = Math.max(this.order, 14)
    else if (throttle < -0.2) this.order = 0
    this.pushed = throttle
  }

  steerAfloat(helm) {
    const { turn, flow } = this
    for (const side of [-1, 1]) {
      if (this.lost.has(side < 0 ? 'floatport' : 'floatstar')) continue
      this.carry(HEEL - 0.15, -0.15, side * APART)
      if (waterHeight(AT.x, AT.z, 5) < this.y + AT.y) continue
      this.going(AT).sub(flow)
      ASIDE.set(0, 0, 1).applyQuaternion(turn)
      AHEAD.set(1, 0, 0).applyQuaternion(turn)
      const ahead = MOVING.dot(AHEAD), sliding = MOVING.dot(ASIDE), bite = 0.5 * WATER * 0.13 * Math.min(Math.abs(ahead), 7) * (2.2 * 0.55 * helm * ahead - 2.6 * sliding)
      this.push(PUSH.copy(ASIDE).multiplyScalar(clamp(bite, -2500, 2500)), AT)
    }
  }

  advance(helm, throttle, dt) {
    const { turn, spin, motion } = this, blow = weather.wind * (0.88 + 0.28 * this.gust)
    this.clock += dt
    this.air.set(WIND.x * blow, 0, WIND.y * blow)
    this.sound(dt)
    this.steer(helm, throttle, dt)
    FORCE.set(0, -MASS * G, 0)
    TORQUE.set(0, 0, 0)
    this.fly(dt)
    const low = this.y - this.level < HIGH
    this.planted = low ? this.float() : 0
    const sunk = low ? this.founder(dt) : 0
    if (low) this.steerAfloat(this.helm)
    this.tire(dt)
    this.afloat = this.planted > 0.004 ? 1 : Math.max(this.afloat - dt / 0.35, 0)
    this.aloft = !this.afloat && !this.drowned

    const wet = Math.max(this.planted, sunk), heavy = 1 + CARRIED_ALONG * wet, stubborn = 1 + TURNED_ALONG * wet
    motion.x += FORCE.x / MASS * dt
    motion.z += FORCE.z / MASS * dt
    motion.y += (FORCE.y / MASS + (heavy - 1) * this.swelling) / heavy * dt
    BACK.copy(turn).invert()
    TORQUE.applyQuaternion(BACK)
    RATES.copy(spin).applyQuaternion(BACK)
    RATES.x += TORQUE.x / (INERTIA.x * stubborn) * dt
    RATES.y += TORQUE.y / (INERTIA.y * stubborn) * dt
    RATES.z += TORQUE.z / (INERTIA.z * stubborn) * dt
    RATES.multiplyScalar(Math.exp(-(0.05 + 0.5 * this.planted + 2.2 * sunk) * dt)).clampLength(0, 5)
    spin.copy(RATES).applyQuaternion(turn)
    motion.clampLength(0, 75)
    this.y += motion.y * dt
    SPIN.set(spin.x * dt / 2, spin.y * dt / 2, spin.z * dt / 2, 0).multiply(turn)
    turn.set(turn.x + SPIN.x, turn.y + SPIN.y, turn.z + SPIN.z, turn.w + SPIN.w).normalize()
    advanceSea(motion.x * dt, motion.z * dt, dt)
    advanceBreaker(motion.x * dt, motion.z * dt, dt, weather.force, WIND, this.velocity, false)
  }

  step(t, dt, helm = 0, throttle = 0) {
    this.gust = Math.max(Math.sin(t * 0.67) + 0.7 * Math.sin(t * 1.43 + 2) + 0.5 * Math.sin(t * 0.29 + 1) - 0.4, -0.4) / 1.8
    this.blast = Math.max(this.gust, 0)
    this.wild = this.aloft ? 0.4 * smoothstep(weather.force, 7, 12) : smoothstep(weather.force, 6, 12)
    this.hit *= Math.exp(-9 * dt)
    const n = Math.max(1, Math.ceil(dt / TICK))
    for (let i = 0; i < n; i++) this.advance(helm, throttle, dt / n)
    const { group, turn } = this
    group.quaternion.copy(turn)
    group.position.copy(HEART).negate().applyQuaternion(turn)
    group.position.y += this.y
    group.updateMatrix()
    group.updateMatrixWorld(true)
    this.velocity.set(this.motion.x, this.motion.z)
    this.heading = group.rotation.y
    const c = Math.cos(this.heading), s = Math.sin(this.heading), still = this.aloft ? 0 : 1
    this.speed = (this.motion.x - still * this.flow.x) * c - (this.motion.z - still * this.flow.z) * s
    this.slip = (this.motion.x - still * this.flow.x) * s + (this.motion.z - still * this.flow.z) * c
    const { elements } = group.matrixWorld
    this.upright = elements[5]
    this.roll.value = Math.atan2(Math.hypot(elements[4], elements[6]), elements[5]) * (Math.sign(group.rotation.x) || 1)
    this.over = this.upright < 0.2 && this.y - this.level < 5 ? this.over + dt : 0
    this.carry(HUB.x - 0.8, HUB.y, 0)
    this.choked = waterHeight(AT.x, AT.z, 5) > this.y + AT.y + 0.5 ? this.choked + dt : 0
    this.awash = this.crippled && this.y - this.level < 5 ? this.awash + dt : 0
    if (this.awash > SECONDS_CRIPPLED || this.over > SECONDS_BEFORE_LOST || this.drowned || this.choked > SECONDS_BEFORE_LOST) {
      this.drowned += dt
      this.order = 0
    }
    this.layWake(dt)
  }

  layWake(dt) {
    const { glide, astern, laid, trail, swept } = this, c = Math.cos(this.heading), s = Math.sin(this.heading), touching = this.upright > 0.3 ? smoothstep(this.planted, 0, 0.05) : 0, ease = 1 - Math.exp(-5 * dt)
    glide.x += (this.speed - glide.x) * ease
    glide.y += (this.slip - glide.y) * ease
    glide.z += (touching - glide.z) * (1 - Math.exp(-14 * dt))
    const pace = Math.hypot(glide.x, glide.y)
    astern.lerp(TRAILING.set(lerp(HEEL, STEP, smoothstep(pace, 7, 13)), 0), ease)
    const x = origin.x + astern.x * c, z = origin.y - astern.x * s, power = clamp((pace - 0.8) / 7, 0, 1.15) * glide.z
    for (const spot of laid) spot.age += dt
    if (!laid.length || Math.hypot(x - laid[0].x, z - laid[0].z) > LAID_EVERY) laid.unshift({ x, z, power, age: 0 })
    if (laid.length >= TRAIL) laid.length = TRAIL - 1
    trail[0].set(x - origin.x, z - origin.y, 0, power)
    swept[0].set(0.40, 0)
    for (let i = 1; i < TRAIL; i++) {
      const spot = laid[Math.min(i, laid.length) - 1], last = i >= Math.min(laid.length, TRAIL - 1) || i > laid.length, atX = spot.x - origin.x, atZ = spot.z - origin.y
      trail[i].set(atX, atZ, trail[i - 1].z + Math.hypot(atX - trail[i - 1].x, atZ - trail[i - 1].y), last ? 0 : spot.power)
      swept[i].set(0.40, spot.age)
    }
  }
}
const BOTTOM = FLOATS.reduce((sum, { bottoms }) => sum + bottoms.reduce((s, b) => s + b.area, 0), 0), UP = new THREE.Vector3(0, 1, 0)
const TRAILING = new THREE.Vector2(), FORCE = new THREE.Vector3(), TORQUE = new THREE.Vector3(), AT = new THREE.Vector3(), PUSH = new THREE.Vector3(), TWIST = new THREE.Vector3(), DOWN = new THREE.Vector3(), MOVING = new THREE.Vector3(), ASIDE = new THREE.Vector3(), AHEAD = new THREE.Vector3(), UPRIGHT = new THREE.Vector3()
const SURGE = new THREE.Vector3(), RELATIVE = new THREE.Vector3(), RATES = new THREE.Vector3(), BACK = new THREE.Quaternion(), SPIN = new THREE.Quaternion()
