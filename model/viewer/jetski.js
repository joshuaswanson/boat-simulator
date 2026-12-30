import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { REFERENCE, triple, waterjet } from './airboat-engine.js'
import { createSounder } from './beneath.js'
import { breaker } from './breaker.js'
import { createDeckWater } from './deck.js'
import { createDash } from './jetski-dash.js'
import { JetSki } from './jetski-motion.js'
import { LINES, NOZZLE, SPOUT, STEERING, STEM, STERN, chineAt, BULWARKS, deckHeights } from './jetski-plan.js'
import { PARTS, partOf, skin, worn } from './jetski-skin.js'
import { createMirror } from './mirror.js'
import { WIND, createWash, seenHeight, squall, weather } from './sea.js'
import { rainfall } from './weather.js'

const { clamp, damp, lerp, smoothstep } = THREE.MathUtils
const UP = new THREE.Vector3(0, 1, 0)
const SECONDS_BEFORE_ANOTHER = 3.5, BARS_TURN = 0.52, NOZZLE_TURNS = 0.36, JET_PACE = 26
const SLAMS_AT = 1.8, PLANES_AT = 4, SPOUTS_TO = 3.2, RPM = { idle: 1700, most: 8000 }

export const framing = {
  makesItsOwnSpray: true, overTheCrests: true,
  outside: new THREE.Vector3(4.2, 1.7, 4.4), target: new THREE.Vector3(-0.1, 0.45, 0), farTarget: new THREE.Vector3(0, 4.6, 0), nearest: 1.4, farthest: 80, lowest: 0.3,
  astern: new THREE.Vector3(-5.6, 2.0, 1.9), asternTarget: new THREE.Vector3(0.3, 0.6, 0), arrived: 0.1, riding: [1e3, 2e3],
  shadow: { left: -3, right: 3, top: 3, bottom: -3, near: 18, far: 46 }, sunTarget: 0, sunFollows: true,
  seat: { eye: new THREE.Vector3(-0.40, 1.44, 0), roundTheSheet: 0, lookAhead: -0.26, steadying: 0.4 },
}

async function loadPicture(renderer, name) {
  const map = await new THREE.TextureLoader().loadAsync(`jetski/${name}.webp`)
  Object.assign(map, { flipY: false, anisotropy: 4, format: THREE.RedFormat })
  renderer.initTexture(map)
  return map
}

export function createVessel({ renderer, scene, light, drift, spray, sound }) {
  const ship = new JetSki(drift), boat = ship.group, root = new THREE.Group(), model = new THREE.Group(), fromStern = new THREE.Group(), washed = createWash()
  const point = new THREE.Vector3(), outlet = new THREE.Vector3(), skyward = new THREE.Vector3(), velocity = new THREE.Vector3(), hung = Object.fromEntries(PARTS.map(name => [name, new THREE.Group()])), dash = createDash()
  let sounder, mirror, slam = 0, sinceSplash = 9, goneFor = 0, heard = 0, stirred = 0
  hung.bars.position.copy(STEERING.at)
  hung.nozzle.position.copy(NOZZLE)
  fromStern.position.x = STERN
  model.position.x = -STERN
  fromStern.add(model)
  boat.add(fromStern)
  root.add(boat)
  washed.uGlide = { value: ship.glide }
  washed.uSwept = { value: ship.swept }
  const hull = { ...LINES, kind: 'jetski' }, deck = deckHeights(), deckWater = createDeckWater(deck, hull, light, -STERN, washed), { flow } = deckWater
  deckWater.meshes.forEach((mesh, i) => { mesh.renderOrder = -0.45 + 0.1 * i })
  fromStern.add(...deckWater.meshes)

  function emit(outX, up, outZ, spread, kind, size) {
    velocity.set(outX, up, outZ).applyAxisAngle(UP, ship.heading)
    velocity.x += ship.flow.x - drift.x
    velocity.z += ship.flow.z - drift.y
    spray.emit(point, velocity, spread, kind, size)
  }

  function peelOff(dt) {
    const pace = Math.hypot(ship.speed, ship.slip), planing = smoothstep(pace, PLANES_AT, 12) * smoothstep(ship.planted, 0.01, 0.12) * (ship.upright > 0.5 ? 1 : 0), leant = Math.sin(boat.rotation.x)
    if (planing) for (let i = Math.floor(1250 * planing * dt + Math.random()); i > 0; i--) {
      const side = Math.random() < 0.5 + clamp(1.1 * leant + ship.slip / 8, -0.46, 0.46) ? 1 : -1, x = lerp(STERN + 0.15, 0.55 - 0.02 * pace, Math.random() ** 0.8), { wide, high } = chineAt(x), power = 0.35 + 0.8 * Math.random() ** 1.4
      boat.localToWorld(point.set(x, high, side * (wide + 0.04)))
      const sea = seenHeight(point.x, point.z)
      if (Math.abs(sea - point.y) > 0.28) continue
      point.y = sea + 0.02
      const r = Math.random(), carve = Math.max(side * leant * 4, 0) + Math.max(side * ship.slip * 0.4, 0)
      emit(ship.speed * 0.40 * Math.random(), (0.4 + 0.085 * pace + 0.55 * carve) * power, side * (0.8 + 0.17 * pace + 0.9 * carve) * power, 0.35 + 0.15 * carve, r < 0.10 + 0.06 * carve ? 'sheet' : r < 0.13 + 0.06 * carve ? 'mist' : 'drop', r < 0.13 + 0.06 * carve ? 0.32 + 0.10 * carve : 0.4 + 0.3 * Math.random())
    }
  }

  function jetAstern(dt) {
    const power = clamp(ship.revs, 0, 1.1) ** 1.5 * ship.bite * (ship.running && ship.upright > 0.2 ? 1 : 0), turned = NOZZLE_TURNS * ship.rudder
    if (power < 0.03) return
    boat.localToWorld(point.set(NOZZLE.x, NOZZLE.y, 0))
    const mouth = point.y - seenHeight(point.x, point.z), bared = smoothstep(mouth, -0.10, 0.06)
    for (let i = Math.floor(320 * power * bared * dt + Math.random()); i > 0; i--) {
      const back = 0.25 * Math.random()
      boat.localToWorld(point.set(NOZZLE.x - 0.12 - back, NOZZLE.y, -Math.sin(turned) * back + 0.04 * (Math.random() - 0.5)))
      const r = Math.random()
      emit(ship.speed - JET_PACE * power * (0.7 + 0.3 * Math.random()), 0.4 + 0.8 * Math.random(), -Math.sin(turned) * JET_PACE * power, 0.7, r < 0.35 ? 'sheet' : 'drop', r < 0.35 ? 0.22 + 0.15 * Math.random() : 0.5)
    }
    const flung = smoothstep(ship.speed, 3, 14)
    for (let i = Math.floor(1100 * power * flung * dt + Math.random()); i > 0; i--) {
      const aft = 0.7 + 1.3 * Math.random(), lift = Math.random() ** 1.6
      boat.localToWorld(point.set(STERN - aft, 0, -Math.sin(turned) * aft + (Math.random() - 0.5) * (0.10 + 0.16 * aft)))
      point.y = seenHeight(point.x, point.z) + 0.04
      const r = Math.random()
      emit(ship.speed * 0.30 - 5 * power * Math.random(), (1.0 + 5.6 * lift) * power * lerp(0.6, 1, flung), -Math.sin(turned) * 7 * power + 0.9 * (Math.random() - 0.5), 0.45, r < 0.30 ? 'sheet' : r < 0.36 ? 'mist' : r < 0.52 ? 'plume' : 'drop', r < 0.52 ? 0.38 + 0.40 * Math.random() : 0.6 + 0.4 * Math.random())
    }
  }

  function spout(dt) {
    const pressure = clamp(ship.revs, 0, 1.05) ** 1.3 * ship.bite * (ship.running && ship.upright > 0.2 ? 1 : 0), pace = Math.sqrt(2 * 9.81 * SPOUTS_TO * pressure) * 1.12
    if (pace < 1) return
    boat.localToWorld(outlet.copy(SPOUT))
    skyward.set(-0.10, 1, 0).applyQuaternion(boat.quaternion).normalize()
    const thrown = Math.floor(2600 * dt * (0.5 + 0.5 * pressure) + Math.random())
    for (let i = 0; i < thrown; i++) {
      const ago = (i + Math.random()) / thrown * dt, white = Math.random() < 0.6, loose = () => (Math.random() + Math.random() - 1) * 0.13
      velocity.copy(skyward).multiplyScalar(pace * (0.95 + 0.07 * Math.random()))
      velocity.x += ship.speed * Math.cos(ship.heading) + ship.flow.x - drift.x + loose()
      velocity.z += -ship.speed * Math.sin(ship.heading) + ship.flow.z - drift.y + loose()
      point.copy(outlet).addScaledVector(velocity, ago)
      spray.emit(point, velocity, 0.008, white ? 'burst' : 'drop', white ? 0.045 + 0.07 * Math.random() ** 2 : 0.35 + 0.35 * Math.random())
    }
  }

  function strike(dt) {
    const force = clamp((ship.hit - SLAMS_AT) / 6, 0, 1), fresh = Math.max(force - stirred, 0)
    stirred = Math.max(stirred - 2.5 * dt, force)
    if (fresh > 0.03) for (let i = 460 * fresh + 24; i > 0; i--) {
      const side = Math.random() < 0.5 ? -1 : 1, x = lerp(-1.1, STEM - 0.35, Math.random() ** 0.7), { wide } = chineAt(x), power = (0.3 + 0.9 * Math.random() ** 1.5) * (0.5 + force)
      boat.localToWorld(point.set(x, -0.05, side * (wide + 0.06)))
      point.y = seenHeight(point.x, point.z) + 0.03
      const r = Math.random()
      emit(ship.speed * 0.5 + (x > 0.8 ? 1.2 * power : 0), (1.2 + 2.7 * force) * power, side * (1.8 + 3.2 * force) * power, 0.45 + 0.5 * force, r < 0.18 ? 'burst' : r < 0.38 ? 'sheet' : r < 0.44 ? 'mist' : r < 0.52 ? 'spatter' : 'drop', r < 0.52 ? 0.38 + 0.4 * force : 0.6)
    }
    return force
  }

  function blowOffTheCrests(dt) {
    const fury = smoothstep(weather.force, 8, 12)
    for (let i = 0; i < 380 * fury * dt; i++) {
      const a = 2 * Math.PI * Math.random(), r = 8 + 50 * Math.random(), x = r * Math.cos(a), z = r * Math.sin(a), y = seenHeight(x, z)
      if (y < 1.4) continue
      velocity.set(WIND.x * weather.wind * 0.6 - drift.x, 1 + 1.6 * Math.random(), WIND.y * weather.wind * 0.6 - drift.y)
      spray.emit(point.set(x, y + 0.15, z), velocity, 1.7, Math.random() < 0.8 ? 'smoke' : 'plume', 1 + 1.7 * Math.random())
    }
  }

  function work(dt) {
    const wet = Math.max(rainfall(), slam, 0.5 * smoothstep(ship.speed, 4, 14), ship.upright < 0 ? 1 : 0)
    worn.uWet.value = damp(worn.uWet.value, wet, wet > worn.uWet.value ? 1.2 : 0.04, dt)
    washed.uFoundered.value = ship.upright < 0.2
    hung.bars.quaternion.setFromAxisAngle(STEERING.axis, BARS_TURN * ship.rudder)
    hung.nozzle.rotation.y = -NOZZLE_TURNS * ship.rudder
    dash.update(dt, ship, lerp(0.75, 0.5, Math.max(1 - weather.fair, squall.value)))
  }

  function roar(loud) {
    const alive = ship.running ? 1 : 0, revs = clamp(ship.revs, 0, 1.12), rpm = alive * lerp(RPM.idle, RPM.most, revs), under = 1 - 0.55 * ship.bite * (1 - smoothstep(ship.speed, 2, 9))
    sound.motor('triple', triple, loud * alive * under * (0.20 + 0.42 * revs), Math.max(rpm / 60 * 1.5 / REFERENCE.firing, 0.05), lerp(650, 5600, revs) * lerp(0.35, 1, loud))
    sound.motor('waterjet', waterjet, loud * alive * revs ** 1.4 * lerp(0.10, 0.34, ship.bite) + 0.22 * loud * smoothstep(ship.speed, 5, 25) * smoothstep(ship.planted, 0, 0.05), lerp(0.7, 1.35, revs), lerp(900, 6500, revs) * lerp(0.35, 1, loud))
  }

  return {
    ship, washed, root, model: fromStern, aboardWater: deckWater, bulwarks: BULWARKS,
    get slam() { return slam },
    get wrecked() { return goneFor > SECONDS_BEFORE_ANOTHER },
    async load() {
      const [{ scene: craft }, day] = await Promise.all([new GLTFLoader().setPath('jetski/').setMeshoptDecoder(MeshoptDecoder).loadAsync('jetski.glb'), loadPicture(renderer, 'day')])
      worn.uDay.value = day
      const whole = new THREE.Group(), skins = {}, moving = []
      whole.add(craft, ...Object.values(hung), dash.face)
      whole.updateMatrixWorld(true)
      craft.traverse(part => {
        if (!part.isMesh) return
        const { name } = part.material
        part.material = skins[name] ??= skin(name)
        part.castShadow = part.receiveShadow = !part.material.transparent
        part.frustumCulled = false
        if (part.material.transparent) part.renderOrder = 1
        if (partOf(name)) moving.push([part, hung[partOf(name)]])
      })
      for (const [part, group] of moving) group.attach(part)
      model.add(whole)
      sounder = createSounder(renderer, boat, model)
      mirror = createMirror(renderer, scene, root, deckWater.meshes, { sunlit: true })
      return { hull, deck }
    },
    embark(heading) {
      breaker.curls = true
      ship.embark(heading)
      this.renew()
    },
    renew() {
      ship.renew()
      flow.depth.fill(0)
      slam = goneFor = stirred = 0
      washed.uFoundered.value = false
    },
    release: () => {
      heard = 0
      roar(0)
    },
    sound(camera) {
      worn.uToShip.value.copy(model.matrixWorld).invert()
      sounder(camera)
      mirror(camera, 0)
      const far = camera.getWorldPosition(point).distanceTo(boat.position)
      heard = clamp(5 / Math.max(far, 5), 0.08, 1)
    },
    advance(t, dt, helm, throttle) {
      ship.step(t, dt, helm, throttle)
      model.updateWorldMatrix(true, false)
      deckWater.update(t, dt, ship, fromStern)
      ship.carry(flow, dt)
      work(dt)
      peelOff(dt)
      jetAstern(dt)
      spout(dt)
      blowOffTheCrests(dt)
      roar(heard)
      const hit = strike(dt)
      slam = Math.max(slam * Math.exp(-2.2 * dt), 0.9 * hit)
      goneFor = ship.drowned ? goneFor + dt : 0
      sinceSplash += dt
      if (hit > 0.3 && sinceSplash > 0.7) {
        sinceSplash = 0
        sound.splash(0.2 + 0.45 * hit)
      }
    },
  }
}
