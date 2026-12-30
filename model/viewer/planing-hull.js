import * as THREE from 'three'
import { advanceBreaker, breaker, breakerAt } from './breaker.js'
import { TRAIL, WIND, advanceSea, crestSurge, origin, waterFlow, waterHeight, weather } from './sea.js'

const { clamp, damp, lerp, smoothstep } = THREE.MathUtils
const G = 9.81, WATER = 1025, AIR = 1.22, STEP = 1 / 180, GRID = 9
const CARRIED_ALONG = 1.6, TURNED_ALONG = 0.8, PLANES = 0.6, SLAMS = 0.9, HEAVES = 2, LETS_GO = 0.3
const SKIN = 0.0034, STRAKES = 0.05, CHINES = 0.35
const TOUCHED = 0.04, BREAKER_PACE = 10.5, LAID_EVERY = 1.6, STRIPS = 3, LAYERS = 4
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a))

/** cuts a hull's bottom into flat panels, each with the column of hull standing on it */
export function panelled({ stern, length, columns, chineAt, keelAt, topAt }) {
  const long = length / columns
  const panels = Array.from({ length: columns }, (_, i) => stern + long * (i + 0.5)).flatMap(x => {
    const { wide, high } = chineAt(x), low = keelAt(x), rises = (high - low) / wide
    return [-1, 1].flatMap(side => Array.from({ length: STRIPS }, (_, k) => {
      const share = (k + 0.5) / STRIPS, z = side * wide * share, y = lerp(low, high, share)
      const heightAt = x => lerp(keelAt(x), chineAt(x).high, clamp(Math.abs(z) / chineAt(x).wide, 0, 1)), slope = (heightAt(x + 0.04) - heightAt(x - 0.04)) / 0.08, across = Math.hypot(1, slope, rises)
      return { x, y, z, plan: wide / STRIPS * long, area: wide / STRIPS * long * across, tall: Math.max(topAt(x, z) - y, 0.05), chine: k === STRIPS - 1, down: new THREE.Vector3(slope / across, -1 / across, side * rises / across) }
    }))
  })
  return { panels, long, bottom: panels.reduce((sum, p) => sum + p.area, 0) }
}

/** a small fast boat with six degrees of freedom, carried by the water pressing on each panel of its bottom */
export class PlaningHull {
  constructor(velocity, craft) {
    this.craft = craft
    this.reach = craft.spacing * (GRID - 1) / 2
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
    Object.assign(this, { y: waterHeight(0, 0, 3) + this.craft.heart.y, revs: 0.2, rudder: 0, bite: 1, thrust: 0, over: 0, drowned: 0, hit: 0, planted: 1, upright: 1, rise: 0, slip: 0 })
    this.sound(1)
    this.rise = this.swelling = 0
    this.holdCourse()
    this.laid = []
    this.glide.set(3, 0, 1)
    this.astern.set(this.craft.stern - this.craft.heart.x, 0)
    this.layWake(0)
  }

  get running() { return !this.drowned }

  get cruise() {
    const { cruises, easesOff } = this.craft, { force } = weather, i = Math.max(1, cruises.findIndex(([at]) => at >= force)), [a, slow] = cruises[i - 1], [b, fast] = cruises[i]
    const pace = lerp(slow, fast, clamp((force - a) / (b - a), 0, 1))
    return clamp(0.45 + 0.10 * (pace - this.speed), 0.15, 0.85) * lerp(0.35, 1, this.bite) * (1 - 0.6 * smoothstep(this.group.rotation.z, ...easesOff))
  }

  holdCourse() { this.course = this.heading }

  autopilot() {
    const upwind = Math.atan2(WIND.y, -WIND.x), wanted = weather.force > 5.5 ? upwind : this.course
    return clamp(wrap(wanted - this.heading) * 1.1 - this.spin.y * 0.7, -1, 1)
  }

  sound(dt) {
    const { levels, reach } = this, { spacing } = this.craft, middle = levels.length >> 1, was = levels[middle]
    for (let j = 0, o = 0; j < GRID; j++) for (let i = 0; i < GRID; i++, o++) levels[o] = waterHeight(i * spacing - reach, j * spacing - reach, 3)
    waterFlow(0, 0, this.flow)
    const slopeX = (levels[middle + 1] - levels[middle - 1]) / (2 * spacing), slopeZ = (levels[middle + GRID] - levels[middle - GRID]) / (2 * spacing)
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
    const { reach } = this, { spacing } = this.craft, u = clamp((x + reach) / spacing, 0, GRID - 1.001), v = clamp((z + reach) / spacing, 0, GRID - 1.001), i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, o = j * GRID + i, h = this.levels
    return (h[o] * (1 - a) + h[o + 1] * a) * (1 - b) + (h[o + GRID] * (1 - a) + h[o + GRID + 1] * a) * b
  }

  depthOf({ x, y, z }) {
    AT.set(x, y, z).sub(this.craft.heart).applyQuaternion(this.turn)
    return this.levelAt(AT.x, AT.z) - this.y - AT.y
  }

  push(force, at) {
    FORCE.add(force)
    TORQUE.add(TWIST.crossVectors(at, force))
  }

  /** how much of the hull's volume at x still holds air */
  tightAt() { return 1 }

  float() {
    const { panels, heart } = this.craft
    let sunkShare = 0
    for (const { x, y, z, tall, plan } of panels) {
      const buoyant = WATER * G * plan * tall / LAYERS * this.tightAt(x)
      const part = tall / LAYERS
      for (let j = 0; j < LAYERS; j++) {
        AT.set(x, y + part * (j + 0.5), z).sub(heart).applyQuaternion(this.turn)
        const sunk = clamp((this.levelAt(AT.x, AT.z) - this.y - AT.y) / part + 0.5, 0, 1)
        if (!sunk) continue
        sunkShare += sunk / (panels.length * LAYERS)
        this.push(PUSH.set(0, buoyant * sunk, 0), AT)
      }
    }
    return sunkShare
  }

  press(blowX, blowZ) {
    const { turn, motion, spin, flow } = this, { panels, heart, long, bottom } = this.craft
    let wetted = 0, hardest = 0
    ASIDE.set(0, 0, 1).applyQuaternion(turn)
    for (const { x, y, z, area, chine, down } of panels) {
      AT.set(x, y, z).sub(heart).applyQuaternion(turn)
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
      const sliding = MOVING.dot(ASIDE), edge = chine ? 0.25 * CHINES * WATER * long * clamp(deep, 0, 0.3) * Math.abs(sliding) : 0
      PUSH.copy(MOVING).addScaledVector(DOWN, -into).multiplyScalar(-0.5 * WATER * SKIN * area * wet * pace)
      this.push(PUSH.addScaledVector(ASIDE, -sliding * (edge + 0.5 * STRAKES * WATER * area * wet * pace)), AT)
    }
    this.hit = Math.max(this.hit, hardest)
    return wetted / bottom
  }

  drive(helm, throttle, dt, blowX, blowZ) {
    const { turn, motion, flow } = this, { heart, engine, thruster, fins, wind } = this.craft, astern = engine.reverse && throttle < -TOUCHED
    const asked = astern ? -throttle * engine.reverse : throttle, wanted = this.running ? clamp(Math.max(asked, this.byHand ? engine.blip * Math.abs(helm) : 0, engine.idle), 0, 1) : 0, primed = smoothstep(this.depthOf(thruster.draws), ...thruster.primed)
    this.bite = damp(this.bite, primed, primed > this.bite ? 6 : 25, dt)
    const loose = this.running && asked > TOUCHED ? 1 - this.bite : 0
    this.revs = damp(this.revs, lerp(wanted, Math.max(wanted, 1.12), loose), loose > 0.5 ? engine.screams : engine.spools, dt)
    this.rudder = damp(this.rudder, helm, thruster.answers, dt)
    this.gear = damp(this.gear ?? 1, astern ? -1 : 1, 6, dt)
    AHEAD.set(1, 0, 0).applyQuaternion(turn)
    RELATIVE.copy(motion).sub(flow)
    const onward = RELATIVE.dot(AHEAD), turned = thruster.turns * this.rudder
    this.thrust = this.gear * engine.thrust * this.revs ** 1.7 * this.bite * clamp(1 - this.gear * onward / engine.pace, 0.1, 1.1)
    this.push(PUSH.set(Math.cos(turned), thruster.trim, Math.sin(turned)).applyQuaternion(turn).multiplyScalar(this.thrust), AT.copy(thruster.at).sub(heart).applyQuaternion(turn))
    const held = smoothstep(this.depthOf(fins.held), -0.02, 0.10), aside = ASIDE.set(0, 0, 1).applyQuaternion(turn).dot(RELATIVE) - this.spin.y * (fins.at.x - heart.x) - (fins.steered ? onward * Math.sin(turned) : 0)
    this.push(PUSH.copy(ASIDE).multiplyScalar(-fins.grip * held * aside * Math.abs(onward)), AT.copy(fins.at).sub(heart).applyQuaternion(turn))
    const wx = blowX - motion.x, wz = blowZ - motion.z, press = 0.5 * AIR * wind.area * Math.hypot(wx, wz)
    this.push(PUSH.set(press * wx, 0, press * wz), AT.copy(wind.at).sub(heart).applyQuaternion(turn))
  }

  lean() {
    const { turn, spin } = this, { leans } = this.craft, going = smoothstep(Math.abs(this.speed), leans.from, leans.fully), held = smoothstep(this.upright, 0.2, 0.7) * lerp(0.3, 1, smoothstep(this.planted, 0, 0.05)) * lerp(0.25, 1, going)
    AHEAD.set(1, 0, 0).applyQuaternion(turn)
    ASIDE.set(0, 0, 1).applyQuaternion(turn)
    const wanted = -leans.most * this.rudder * going, now = -Math.asin(clamp(ASIDE.y, -1, 1))
    TORQUE.addScaledVector(AHEAD, held * clamp(leans.stiffness * (wanted - now) - leans.damping * spin.dot(AHEAD), -leans.strongest, leans.strongest))
  }

  /** how much of the water aboard still bears down once this share of the hull is under */
  weighs(sunk) { return 1 - smoothstep(sunk, 0.6, 0.9) }

  advance(helm, throttle, dt) {
    const { turn, spin, motion, load } = this, { mass, inertia, heart, nods } = this.craft, blow = weather.wind * (0.75 + 0.5 * this.gust), blowX = WIND.x * blow, blowZ = WIND.y * blow
    this.sound(dt)
    FORCE.set(0, -mass * G, 0)
    TORQUE.set(0, 0, 0)
    const sunk = this.float(), carried = load.volume * this.weighs(sunk)
    this.push(PUSH.set(0, -WATER * G * carried, 0), AT.set(load.x, this.craft.pooled, load.z).sub(heart).applyQuaternion(turn))
    const share = this.press(blowX, blowZ), laden = 1 + WATER * carried / mass, deep = smoothstep(sunk, 0.42, 0.85)
    this.planted = share
    this.drive(helm, throttle, dt, blowX, blowZ)
    if (this.running) this.lean()
    FORCE.addScaledVector(RELATIVE.copy(motion).sub(this.flow), -0.5 * WATER * 1.1 * deep * RELATIVE.length())
    const wet = Math.max(share, deep), toppled = this.upright < 0.3 ? smoothstep(sunk, 0.05, 0.3) : 0, heavy = laden + CARRIED_ALONG * wet, stubborn = laden + TURNED_ALONG * wet
    if (toppled) FORCE.addScaledVector(RELATIVE, -this.craft.bogs * toppled)
    motion.x += FORCE.x / (mass * laden) * dt
    motion.z += FORCE.z / (mass * laden) * dt
    motion.y += (FORCE.y / mass + (heavy - laden) * this.swelling) / heavy * dt
    BACK.copy(turn).invert()
    TORQUE.applyQuaternion(BACK)
    TURNING.copy(spin).applyQuaternion(BACK)
    TURNING.x += TORQUE.x / (inertia.x * stubborn) * dt
    TURNING.y += TORQUE.y / (inertia.y * laden) * dt
    TURNING.z += TORQUE.z / (inertia.z * stubborn) * dt
    TURNING.multiplyScalar(Math.exp(-(0.15 + 0.9 * share + 2.5 * Math.max(deep, toppled)) * dt)).clampLength(0, 8)
    TURNING.x *= Math.exp(-2.2 * share * dt)
    TURNING.z *= Math.exp(-nods * Math.min(3 * share, 1) * dt)
    TURNING.y *= Math.exp(-1.6 * share * dt)
    spin.copy(TURNING).applyQuaternion(turn)
    motion.clampLength(0, 34)
    this.y += motion.y * dt
    SPIN.set(spin.x * dt / 2, spin.y * dt / 2, spin.z * dt / 2, 0).multiply(turn)
    turn.set(turn.x + SPIN.x, turn.y + SPIN.y, turn.z + SPIN.z, turn.w + SPIN.w).normalize()
    advanceSea(motion.x * dt, motion.z * dt, dt)
    advanceBreaker(motion.x * dt, motion.z * dt, dt, weather.force, WIND, this.velocity, false)
  }

  carry({ count, open, depth, x, z, bed, cell }, dt) {
    const { stern, drains } = this.craft
    let volume = 0, along = 0, across = 0
    for (let i = 0; i < count; i++) {
      if (open[i]) continue
      const held = Math.min(depth[i], Math.max(this.craft.sheerAt(x[i] + stern) - bed[i], 0.02))
      volume += held
      along += held * (x[i] + stern)
      across += held * z[i]
    }
    const { load } = this, ease = 1 - Math.exp(-6 * dt), kept = Math.exp(-drains * dt)
    load.x += ((volume ? along / volume : 0) - load.x) * ease
    load.z += ((volume ? across / volume : 0) - load.z) * ease
    load.volume += (volume * cell ** 2 - load.volume) * ease
    for (let i = 0; i < count; i++) if (!open[i]) depth[i] *= kept
  }

  step(t, dt, helm = 0, throttle = 0) {
    this.gust = Math.max(Math.sin(t * 0.67) + 0.7 * Math.sin(t * 1.43 + 2) + 0.5 * Math.sin(t * 0.29 + 1) - 0.4, -0.4) / 1.8
    this.blast = Math.max(this.gust, 0)
    this.wild = smoothstep(weather.force, 6, 12)
    this.hit *= Math.exp(-9 * dt)
    const n = Math.max(1, Math.ceil(dt / STEP))
    for (let i = 0; i < n; i++) this.advance(helm, throttle, dt / n)
    const { group, turn } = this
    group.quaternion.copy(turn)
    group.position.copy(this.craft.heart).negate().applyQuaternion(turn)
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
    this.over = this.upright < 0.1 ? this.over + dt : 0
    if (this.over > this.craft.stallsAfter || this.drowned) this.drowned += dt
    this.airborne = this.planted < 0.01
    this.layWake(dt)
  }

  layWake(dt) {
    const { glide, astern, laid, trail, swept } = this, { wetted } = this.craft, c = Math.cos(this.heading), s = Math.sin(this.heading), afloat = this.upright > 0.3 ? smoothstep(this.planted, 0, 0.06) : 0, ease = 1 - Math.exp(-5 * dt)
    glide.x += (this.speed - glide.x) * ease
    glide.y += (this.slip - glide.y) * ease
    glide.z += (afloat - glide.z) * (1 - Math.exp(-14 * dt))
    const pace = Math.hypot(glide.x, glide.y), onward = pace > 0.3 ? glide.x / pace : 1, aside = pace > 0.3 ? glide.y / pace : 0
    astern.lerp(TRAILING.set(wetted.middle - wetted.long / 2 * onward, -wetted.wide / 2 * aside), ease)
    const x = origin.x + astern.x * c + astern.y * s, z = origin.y - astern.x * s + astern.y * c, power = clamp((pace - 0.8) / 7, 0, 1.15) * glide.z, wide = (wetted.long * Math.abs(aside) + wetted.wide * Math.abs(onward)) / 2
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
