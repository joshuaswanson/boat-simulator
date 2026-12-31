import * as THREE from 'three'
import { createSounder } from './beneath.js'
import { createAboard } from './aboard.js'
import { breaker } from './breaker.js'
import { LENGTH, MIDDLE, OAR, ROWLOCK, beamAt, buildClinker, holdsUntil, hullHalf, damp as soaked, railAt, tables } from './clinker.js'
import { Dinghy } from './dinghy.js'
import { createMirror } from './mirror.js'
import { swungIn } from './oar-room.js'
import { createPond } from './pond.js'
import { createWash, seenHeight, weather } from './sea.js'
import { rainfall } from './weather.js'
import { createWreckage } from './wreckage.js'

const { clamp, damp, lerp, smootherstep, smoothstep } = THREE.MathUtils
const DRIVE = 0.42, TRAILS = -1.42
const SECONDS_BEFORE_ANOTHER = 3
const HARD = 1.7
const STRIKES = Array.from({ length: 12 }, (_, i) => LENGTH * (i + 0.5) / 12).flatMap(x => [0.1, 0.24, 0.4].flatMap(y => [-1, 1].map(side => {
  const e = 0.03, half = (a, b) => hullHalf(clamp(a, 0, LENGTH), b), wide = half(x, y)
  const out = new THREE.Vector3(-(half(x + e, y) - half(x - e, y)) / (2 * e), -(half(x, y + e) - half(x, y - e)) / (2 * e), side).normalize()
  return wide < 0.01 ? null : { at: new THREE.Vector3(x - MIDDLE, y, side * wide), out, clear: new THREE.Vector3(x - MIDDLE, y, side * (Math.max(half(x, 9), wide) + 0.07)), was: { under: null } }
}))).filter(Boolean)

export const framing = {
  outside: new THREE.Vector3(4.7, 2.1, 5.2), target: new THREE.Vector3(0, 0.45, 0), farTarget: new THREE.Vector3(0, 5.2, 0), nearest: 1.6, farthest: 90, lowest: 0.35,
  overTheCrests: true,
  astern: new THREE.Vector3(-6.4, 2.3, 2.4), asternTarget: new THREE.Vector3(0, 0.45, 0), arrived: 0.08, riding: [1e3, 2e3],
  shadow: { left: -4, right: 4, top: 4, bottom: -4, near: 18, far: 46 }, sunTarget: 0, sunFollows: true,
  seat: { eye: new THREE.Vector3(1.68 - MIDDLE, 1.06, 0), facing: Math.PI, roundTheSheet: 0, lookAhead: -0.36, steadying: 0.45 },
}

export function createVessel({ renderer, scene, light, drift, spray, sound }) {
  const washed = createWash(), ship = new Dinghy(drift), boat = ship.group, root = new THREE.Group(), model = new THREE.Group(), nowhere = new THREE.Object3D()
  const point = new THREE.Vector3(), velocity = new THREE.Vector3(), blade = new THREE.Vector3(), tip = new THREE.Vector3(), neck = new THREE.Vector3()
  let drips = []
  nowhere.position.set(1e5, 0, 0)
  nowhere.updateMatrixWorld()
  root.add(boat)
  let clinker, bilge, sounder, wreckage, pond, mirror, slam = 0, sinceSplash = 9, dripping = 0, wreckedFor = 0

  function dress(dt) {
    for (const drip of drips) if ((drip.wait -= dt) <= 0) pond.touch(drip.x, drip.z, drip.x, drip.z, 0.022, -0.011, 0.05)
    drips = drips.filter(drip => drip.wait > 0)
    ship.oars.forEach((oar, i) => {
      if (oar.lost) return
      const group = clinker.oars[i], { side, phase } = oar, driving = phase < DRIVE, working = driving && Math.abs(oar.effort) > 0.08 && (oar.aft ?? 0) < 0.15, u = driving ? phase / DRIVE : (phase - DRIVE) / (1 - DRIVE), eased = (1 - Math.cos(Math.PI * u)) / 2
      const reach = smoothstep(ship.upright, 0.2, 0.6) * (1 - ship.swamped)
      oar.aft = swungIn(oar.aft ?? 0, dt, ship, boat, 3, (share, k, point) => {
        const far = OAR.outboard * (0.5 + 0.25 * k)
        return point.set(ROWLOCK.x - MIDDLE + far * Math.sin(TRAILS * share), ROWLOCK.y, side * (ROWLOCK.z + far * Math.cos(TRAILS * share)))
      })
      const travelled = lerp(driving ? eased : 1 - eased, driving ? 1 - eased : eased, oar.backing), swing = lerp(lerp(-0.5, lerp(0.62, -0.5, travelled), reach), TRAILS, oar.aft)
      boat.localToWorld(blade.set(ROWLOCK.x - MIDDLE + 1.35 * Math.sin(swing), ROWLOCK.y, side * (ROWLOCK.z + 1.35 * Math.cos(swing))))
      const surface = seenHeight(blade.x, blade.z), above = working ? lerp(0.12, -0.06, Math.min(Math.sin(Math.PI * u) * 3, 1)) : 0.12 + 0.1 * Math.sin(Math.PI * u)
      const dip = lerp(0.55 * clamp(ship.upright * 2.5, -1, 1), Math.asin(clamp((blade.y - surface - above) / (OAR.outboard - 0.25), -0.38, 0.6)), reach)
      oar.dip = damp(oar.dip ?? dip, dip, 14, dt)
      oar.feather = damp(oar.feather ?? 0, driving ? 0 : 1.3 * smootherstep(u, 0, 0.45) * (1 - smootherstep(u, 0.5, 0.98)), 16, dt)
      group.rotation.set(oar.dip, side > 0 ? swing : Math.PI - swing, side * oar.feather)
      const inWater = driving && Math.abs(oar.power) > 0.05
      boat.localToWorld(tip.set(ROWLOCK.x - MIDDLE + OAR.outboard * Math.sin(swing), ROWLOCK.y - OAR.outboard * Math.sin(oar.dip), side * (ROWLOCK.z + OAR.outboard * Math.cos(swing))))
      boat.localToWorld(neck.set(ROWLOCK.x - MIDDLE + 1.2 * Math.sin(swing), ROWLOCK.y - 1.2 * Math.sin(oar.dip), side * (ROWLOCK.z + 1.2 * Math.cos(swing))))
      const speed = Math.hypot(tip.x - (oar.tipX ?? tip.x) + drift.x * dt, tip.z - (oar.tipZ ?? tip.z) + drift.y * dt) / Math.max(dt, 1e-3), dx = (tip.x - (oar.tipX ?? tip.x)) / Math.max(speed * dt, 1e-4), dz = (tip.z - (oar.tipZ ?? tip.z)) / Math.max(speed * dt, 1e-4)
      if (inWater) {
        const shove = Math.min(speed, 2.5) * 0.0042
        pond.touch(neck.x + dx * 0.05, neck.z + dz * 0.05, tip.x + dx * 0.05, tip.z + dz * 0.05, 0.06, shove, 0.012 * speed)
        pond.touch(neck.x - dx * 0.06, neck.z - dz * 0.06, tip.x - dx * 0.06, tip.z - dz * 0.06, 0.055, -1.15 * shove, 0.03 * speed)
      }
      if (inWater && !oar.was) {
        pond.touch(neck.x, neck.z, tip.x, tip.z, 0.05, -0.022, 0.38)
        for (let k = 0; k < 16; k++) {
          const f = Math.random(), way = Math.random() < 0.5 ? -1 : 1
          point.set(lerp(neck.x, tip.x, f), surface + 0.01, lerp(neck.z, tip.z, f))
          velocity.set(way * dx * 0.9 * Math.random() + dz * (Math.random() - 0.5) - drift.x, 0.25 + 0.9 * Math.random() ** 2, way * dz * 0.9 * Math.random() - dx * (Math.random() - 0.5) - drift.y)
          spray.emit(point, velocity, 0.35, k < 2 ? 'spatter' : 'drop', k < 2 ? 0.55 : 0.32 + 0.25 * Math.random())
        }
      }
      if (!inWater && oar.was) {
        pond.touch(neck.x, neck.z, tip.x, tip.z, 0.045, 0.012, 0.22)
        pond.swirl(lerp(neck.x, tip.x, 0.95), lerp(neck.z, tip.z, 0.95), 0.15, side)
        pond.swirl(lerp(neck.x, tip.x, 0.15) - dx * 0.1, lerp(neck.z, tip.z, 0.15) - dz * 0.1, 0.10, -side)
        oar.wetness = 1
      }
      if (!inWater && oar.wetness > 0.02) {
        oar.wetness *= Math.exp(-1.1 * dt)
        if (Math.random() < 34 * oar.wetness * dt) {
          const f = Math.random() ** 0.5
          point.set(lerp(neck.x, tip.x, f), lerp(neck.y, tip.y, f) - 0.02, lerp(neck.z, tip.z, f))
          spray.emit(point, velocity.set(0.2 * dx - drift.x, -0.1, 0.2 * dz - drift.y), 0.08, 'drop', 0.34)
          drips.push({ x: point.x, z: point.z, wait: Math.sqrt(Math.max(point.y - surface, 0.01) * 2 / 9.81) })
        }
      }
      oar.tipX = tip.x
      oar.tipZ = tip.z
      oar.was = inWater
    })
  }

  function lap(dt) {
    if (ship.intact < 0.5 || ship.airborne || ship.sinking) return
    const rough = smoothstep(weather.force, 2, 7), rush = Math.abs(ship.rise - ship.motion.y) + 0.5 * Math.hypot(ship.motion.x - ship.flow.x, ship.motion.z - ship.flow.z), churn = clamp((rush - 0.35) * 0.5, 0, 1) * rough + 0.6 * slam
    if (churn < 0.02) return
    for (let k = 0; k < 3; k++) {
      const x = LENGTH * Math.random(), side = Math.random() < 0.5 ? -1 : 1, reach = Math.min(x + 0.5, LENGTH)
      boat.localToWorld(point.set(x - MIDDLE, 0.16, side * (beamAt(x) * 0.93 + 0.02)))
      boat.localToWorld(blade.set(reach - MIDDLE, 0.16, side * (beamAt(reach) * 0.93 + 0.02)))
      pond.touch(point.x, point.z, blade.x, blade.z, 0.05 + 0.13 * churn, 0.006 * churn * (Math.random() - 0.4), 0.30 * churn)
    }
  }

  function bubbleUp() {
    const rising = smoothstep(ship.sinking, 0, 0.3) * (1 - smoothstep(ship.depth, 1.5, 6))
    for (let k = 0; k < 4; k++) {
      const x = LENGTH * Math.random()
      boat.localToWorld(point.set(x - MIDDLE, 0.3, (Math.random() * 2 - 1) * beamAt(x)))
      pond.touch(point.x, point.z, point.x, point.z, 0.07 + 0.14 * Math.random(), 0.008 * rising * (Math.random() - 0.4), 0.35 * rising)
    }
  }

  function strike(dt) {
    let hardest = 0
    if (ship.intact < 0.5 || ship.sinking > 0.3) return hardest
    for (const { at, out, clear, was } of STRIKES) {
      boat.localToWorld(point.copy(at))
      const under = seenHeight(point.x, point.z) - point.y, closing = was.under === null ? 0 : (under - was.under) / Math.max(dt, 1e-3)
      was.under = under
      blade.copy(out).applyQuaternion(boat.quaternion)
      velocity.crossVectors(ship.spin, tip.copy(at).setY(at.y - 0.27).applyQuaternion(boat.quaternion)).add(ship.motion)
      const along = (velocity.x - ship.flow.x) * blade.x + (velocity.z - ship.flow.z) * blade.z, hit = closing * Math.max(-blade.y, 0) + along * Math.hypot(blade.x, blade.z)
      if (Math.abs(under) > 0.13 || blade.y > 0.25 || hit < HARD) continue
      const force = Math.min((hit - HARD) / 3.5, 1), sideways = Math.hypot(blade.x, blade.z) || 1
      hardest = Math.max(hardest, force)
      const drops = 900 * force ** 1.3 * dt
      for (let k = Math.floor(drops + Math.random()); k > 0; k--) {
        const pace = (0.45 + 0.75 * Math.random()) * (0.9 + 0.5 * Math.min(hit, 6)), r = Math.random()
        boat.localToWorld(neck.copy(clear).setX(clear.x + 0.24 * (Math.random() - 0.5)))
        neck.y = seenHeight(neck.x, neck.z) + 0.02
        velocity.set(ship.flow.x - drift.x + blade.x / sideways * pace * 0.75, pace * (0.35 + 0.6 * Math.random()), ship.flow.z - drift.y + blade.z / sideways * pace * 0.75)
        spray.emit(neck, velocity, 0.35 + 0.8 * force, r < 0.3 * force ? 'spatter' : r < 0.36 * force ? 'mist' : 'drop', r < 0.36 * force ? 0.6 + 0.9 * force : 0.3 + 0.3 * Math.random())
      }
    }
    return hardest
  }

  function splash(dt) {
    sinceSplash += dt
    const hit = strike(dt)
    slam = Math.max(slam * Math.exp(-2.5 * dt), hit)
    lap(dt)
    if (ship.sinking) bubbleUp()
    if (hit > 0.4 && sinceSplash > 0.7) {
      sinceSplash = 0
      sound.splash(clamp(0.3 + 0.6 * hit, 0, 0.9))
    }
    const clear = ship.airborne || ship.upright < 0.3 && ship.share < 0.15
    dripping = clear ? dripping * Math.exp(-1.6 * dt) : Math.min(dripping + 4 * dt * ship.share, 1)
    if (ship.intact > 0.5 && clear) for (let i = Math.floor(140 * dripping * dt + Math.random()); i > 0; i--) {
      const x = LENGTH * Math.random()
      boat.localToWorld(point.set(x - MIDDLE, railAt(x), (Math.random() * 2 - 1) * beamAt(x)))
      if (point.y > seenHeight(point.x, point.z) + 0.05) spray.emit(point, velocity.copy(ship.motion).setY(ship.motion.y - 0.4).sub(blade.set(drift.x, 0, drift.y)), 0.3, 'drop', 0.5)
    }
  }

  function spill() {
    const { hold } = ship, { fell } = hold, few = Math.max(1, Math.ceil(fell.length / 4 / 10))
    for (let i = 0; i < fell.length; i += 4 * few) {
      model.localToWorld(point.fromArray(fell, i))
      pond.touch(point.x, point.z, point.x, point.z, 0.07, -0.004 * Math.min(fell[i + 3], 3), 0.22)
      if (fell[i + 3] > 2.6 && Math.random() < 0.15) spray.emit(point, velocity.set((Math.random() - 0.5) - drift.x, 0.8 + Math.random(), (Math.random() - 0.5) - drift.y), 0.6, 'drop', 0.4)
    }
    hold.fell = []
  }

  function plunge(dt) {
    const { height, front, dx, dz, x, z } = breaker, vigour = breaker.curl * smoothstep(height, 1.5, 5)
    if (!vigour || Math.hypot(x, z) > 45) return
    for (let i = 0; i < 420 * vigour * dt; i++) {
      const aside = (Math.random() * 2 - 1) * 13, crest = front * (0.05 + 0.3 * Math.random()), forward = crest + 1.15 * height * Math.exp(-3 * (crest / front) ** 2)
      point.set(x + dx * forward - dz * aside, 0, z + dz * forward + dx * aside)
      point.y = seenHeight(x + dx * crest * 0.2 - dz * aside, z + dz * crest * 0.2 + dx * aside) - 0.12 * height * Math.random()
      velocity.set(dx * (11 + 3 * Math.random()) - drift.x, 1.5 * Math.random() - 1, dz * (11 + 3 * Math.random()) - drift.y)
      const r = Math.random()
      spray.emit(point, velocity, 2.4, r < 0.45 ? 'spatter' : r < 0.5 ? 'mist' : 'drop', r < 0.5 ? 0.9 + 0.9 * Math.random() : 0.7)
    }
  }

  function breakUp() {
    const { pieces } = clinker, planks = pieces.filter(p => p.kind === 'plank')
    for (const piece of pieces) {
      if (piece.adrift || ship.depth > 1.6 || ship.damage < holdsUntil(piece)) continue
      piece.adrift = true
      if (piece.kind === 'frame') clinker.showFrame(true)
      if (piece.kind === 'oar') ship.oars[clinker.oars.indexOf(piece.group)].lost = true
      wreckage.release(piece)
      if (ship.damage < 1) break
    }
    ship.lose(planks.filter(p => p.adrift).length / planks.length)
  }

  return {
    ship, washed, root,
    get slam() { return slam },
    get model() { return ship.intact < 0.5 ? nowhere : model },
    get aboardWater() { return bilge },
    get wrecked() { return wreckedFor > SECONDS_BEFORE_ANOTHER },
    get fate() { return ship.sunk ? 'You sank' : 'Your boat broke up' },
    async load() {
      clinker = buildClinker()
      model.add(clinker.group)
      model.position.x = -MIDDLE
      boat.add(model)
      bilge = createAboard(ship, washed)
      model.add(...bilge.meshes)
      wreckage = createWreckage(root, ship)
      pond = createPond(renderer)
      mirror = createMirror(renderer, scene, root, bilge.meshes)
      sounder = createSounder(renderer, root, root)
      return tables()
    },
    release() {
      pond.still()
      ship.hold.tank.close()
    },
    embark(heading) {
      ship.heading = heading
      breaker.curls = true
      this.renew()
    },
    sound(camera) {
      sounder(camera)
      mirror(camera, ship.surface)
    },
    renew() {
      wreckage.gather()
      for (const piece of clinker.pieces) piece.adrift = false
      clinker.showFrame(false)
      ship.renew()
      wreckedFor = 0
    },
    advance(t, dt, helm, throttle) {
      ship.step(t, dt, helm, throttle)
      breakUp()
      spill()
      plunge(dt)
      wreckage.update(dt)
      dress(dt)
      splash(dt)
      pond.update(dt, ship, clamp(ship.surface - boat.position.y, 0, 0.3) * (ship.upright > 0.4 ? 1 : 0))
      bilge.update(dt)
      const wash = Math.max(rainfall(), slam, ship.upright < 0 ? 1 : 0, ship.volume * 3)
      soaked.uDamp.value = wash > soaked.uDamp.value ? damp(soaked.uDamp.value, Math.min(wash, 1), 2.5, dt) : Math.max(soaked.uDamp.value - dt / 60, 0)
      wreckedFor = ship.damage >= 1 || ship.sunk ? wreckedFor + dt : 0
    },
  }
}
