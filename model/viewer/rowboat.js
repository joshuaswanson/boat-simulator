import * as THREE from 'three'
import { createSounder } from './beneath.js'
import { createBilge } from './bilge.js'
import { LENGTH, MIDDLE, OAR, ROWLOCK, beamAt, buildClinker, damp as soaked, railAt, tables } from './clinker.js'
import { Dinghy } from './dinghy.js'
import { createFoam } from './foam.js'
import { origin, seenHeight, weather } from './sea.js'
import { rainfall } from './weather.js'
import { createWreckage } from './wreckage.js'

const { clamp, damp, lerp, smoothstep } = THREE.MathUtils
const DRIVE = 0.42
const SECONDS_BEFORE_ANOTHER = 4

export const framing = {
  title: new THREE.Spherical(9.6, 1.2, -0.62), uprightTitle: new THREE.Spherical(10.5, 1.16, 0.62),
  outside: new THREE.Vector3(4.7, 2.1, 5.2), target: new THREE.Vector3(0, 0.45, 0), nearest: 1.6, farthest: 60, clearance: 0.3,
  astern: new THREE.Vector3(-6.4, 2.3, 2.4), asternTarget: new THREE.Vector3(0, 0.45, 0), arrived: 0.08, riding: [1e3, 2e3],
  shadow: { left: -4, right: 4, top: 4, bottom: -4, near: 18, far: 46 }, sunTarget: 0, sunFollows: true,
  seat: { eye: new THREE.Vector3(0.72 - MIDDLE, 1.02, 0), roundTheSheet: 0, lookAhead: -0.3, steadying: 0.45 },
}

export function createVessel({ renderer, scene, light, drift, spray, sound }) {
  const ship = new Dinghy(drift), boat = ship.group, root = new THREE.Group(), model = new THREE.Group(), nowhere = new THREE.Object3D()
  const point = new THREE.Vector3(), velocity = new THREE.Vector3(), blade = new THREE.Vector3()
  nowhere.position.set(1e5, 0, 0)
  nowhere.updateMatrixWorld()
  root.add(boat)
  let clinker, bilge, sounder, wreckage, foam, slam = 0, sinceSplash = 9, wreckedFor = 0

  function dress(dt) {
    ship.oars.forEach((oar, i) => {
      if (oar.lost) return
      const group = clinker.oars[i], { side, phase } = oar, driving = phase < DRIVE, u = driving ? phase / DRIVE : (phase - DRIVE) / (1 - DRIVE), eased = (1 - Math.cos(Math.PI * u)) / 2
      const reach = smoothstep(ship.upright, 0.2, 0.6) * (1 - ship.swamped)
      const swing = lerp(-0.5, driving ? lerp(0.62, -0.5, eased) : lerp(-0.5, 0.62, eased), reach)
      boat.localToWorld(blade.set(ROWLOCK.x - MIDDLE + 1.35 * Math.sin(swing), ROWLOCK.y, side * (ROWLOCK.z + 1.35 * Math.cos(swing))))
      const surface = seenHeight(blade.x, blade.z), above = driving ? lerp(0.12, -0.06, Math.min(Math.sin(Math.PI * u) * 3, 1)) : 0.12 + 0.1 * Math.sin(Math.PI * u)
      const dip = lerp(0.55, Math.asin(clamp((blade.y - surface - above) / (OAR.outboard - 0.25), -0.38, 0.6)), reach)
      oar.dip = damp(oar.dip ?? dip, dip, 14, dt)
      oar.feather = damp(oar.feather ?? 0, driving ? 0 : 1.3, 11, dt)
      group.rotation.set(oar.dip, side > 0 ? swing : Math.PI - swing, side * oar.feather)
      const inWater = driving && Math.abs(oar.power) > 0.05
      if (inWater !== Boolean(oar.was)) {
        point.set(blade.x, surface, blade.z)
        for (let k = 0; k < (inWater ? 14 : 8); k++) spray.emit(point, velocity.set(-0.5 * drift.x, 0.4 + 0.9 * Math.random(), -0.5 * drift.y), 0.7, 'drop', 0.5)
        if (!inWater) foam.leave(blade.x + origin.x, blade.z + origin.y, 0.5, 0.6)
      }
      oar.was = inWater
    })
  }

  function splash(dt) {
    sinceSplash += dt
    const whole = ship.intact > 0.5, hit = whole ? Math.max(ship.knock, ship.slap * 0.8, 6 * ship.taken) : 0
    slam = Math.max(slam * Math.exp(-2.5 * dt), clamp(hit, 0, 1))
    for (let i = 0; i < clamp(hit, 0, 1.2) * 2600 * dt; i++) {
      const x = LENGTH * Math.random(), side = Math.random() < 0.5 ? -1 : 1
      boat.localToWorld(point.set(x - MIDDLE, 0.25, side * (beamAt(x) + 0.12)))
      point.y = Math.max(seenHeight(point.x, point.z), point.y - 0.6)
      const power = 0.3 + Math.random() * hit
      velocity.set(1.6 * (Math.random() - 0.5), 3.4 * power, side * 2.6 * power).applyQuaternion(boat.quaternion)
      velocity.y = Math.abs(velocity.y)
      const r = Math.random()
      spray.emit(point, velocity, 1.3, r < 0.08 + 0.2 * weather.fair ? 'burst' : r < 0.36 ? 'sheet' : r < 0.48 ? 'mist' : 'drop', 0.4 + 0.4 * Math.random())
    }
    if (hit > 0.45 && sinceSplash > 0.7) {
      sinceSplash = 0
      sound.splash(clamp(0.35 + 0.5 * hit, 0, 0.9))
    }
    if (whole && (ship.upright < 0.3 || ship.airborne)) for (let i = 0; i < 260 * dt; i++) {
      const x = LENGTH * Math.random()
      boat.localToWorld(point.set(x - MIDDLE, railAt(x), (Math.random() * 2 - 1) * beamAt(x)))
      if (point.y > seenHeight(point.x, point.z) + 0.05) spray.emit(point, velocity.copy(ship.motion).setY(ship.motion.y - 0.4).sub(blade.set(drift.x, 0, drift.y)), 0.5, 'drop', 0.8)
    }
  }

  function breakUp() {
    const { pieces } = clinker, planks = pieces.filter(p => p.kind === 'plank')
    for (const piece of pieces) {
      if (piece.adrift || ship.damage < piece.strength) continue
      piece.adrift = true
      if (piece.kind === 'oar') ship.oars[clinker.oars.indexOf(piece.group)].lost = true
      wreckage.release(piece)
      ship.knock = Math.max(ship.knock, 0.5)
      if (ship.damage < 1) break
    }
    ship.lose(planks.filter(p => p.adrift).length / planks.length)
  }

  return {
    ship, root,
    get slam() { return slam },
    get model() { return ship.intact < 0.5 ? nowhere : model },
    get aboardWater() { return bilge },
    get wrecked() { return wreckedFor > SECONDS_BEFORE_ANOTHER },
    async load() {
      clinker = buildClinker()
      model.add(clinker.group)
      model.position.x = -MIDDLE
      boat.add(model)
      bilge = createBilge(ship, light)
      model.add(...bilge.meshes)
      wreckage = createWreckage(root, ship)
      foam = createFoam(scene, 26, 5, 1.2)
      sounder = createSounder(renderer, root, root)
      return tables()
    },
    settle() {},
    sound: camera => sounder(camera),
    renew() {
      wreckage.gather()
      for (const piece of clinker.pieces) piece.adrift = false
      ship.renew()
      wreckedFor = 0
    },
    advance(t, dt, helm, throttle) {
      ship.step(t, dt, helm, throttle)
      breakUp()
      wreckage.update(dt)
      dress(dt)
      splash(dt)
      foam.update(dt)
      bilge.update(t, dt)
      const wash = Math.max(rainfall(), slam, ship.upright < 0 ? 1 : 0, ship.volume * 3)
      soaked.uDamp.value = wash > soaked.uDamp.value ? damp(soaked.uDamp.value, Math.min(wash, 1), 2.5, dt) : Math.max(soaked.uDamp.value - dt / 60, 0)
      wreckedFor = ship.damage >= 1 ? wreckedFor + dt : 0
    },
  }
}
