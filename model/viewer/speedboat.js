import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { REFERENCE, sterndrive, waterjet } from './airboat-engine.js'
import { createSounder } from './beneath.js'
import { breaker } from './breaker.js'
import { createDeckWater } from './deck.js'
import { createLamps } from './lamps.js'
import { createMirror } from './mirror.js'
import { WIND, createWash, seenHeight, squall, weather } from './sea.js'
import { createDash } from './speedboat-dash.js'
import { Speedboat } from './speedboat-motion.js'
import { BULWARKS, DRIVE, EXHAUST, LEVER, LINES, PROP, STEM, STERN, WHEEL, chineAt, deckHeights } from './speedboat-plan.js'
import { PARTS, partOf, skin, worn } from './speedboat-skin.js'
import { rainfall } from './weather.js'

const { clamp, damp, lerp, smoothstep } = THREE.MathUtils
const UP = new THREE.Vector3(0, 1, 0)
const SECONDS_BEFORE_ANOTHER = 45, DEEP = 5, WHEEL_TURNS = 2.6, DRIVE_TURNS = 0.44, LEVER_THROW = 1.05, SLIPSTREAM = 11
const SLAMS_AT = 2.2, PLANES_AT = 4.5, RPM = { idle: 700, most: 5200 }
const LAMPS = [{ x: -2.80, y: 1.715, z: 0.86, colour: 0xfff0d2, size: 0.05 }, { x: 3.115, y: 1.075, z: -0.018, colour: 0xff2010, size: 0.045, aim: [0.55, 0, -0.84] }, { x: 3.115, y: 1.075, z: 0.018, colour: 0x10ff50, size: 0.045, aim: [0.55, 0, 0.84] }]

export const framing = {
  makesItsOwnSpray: true, overTheCrests: true,
  outside: new THREE.Vector3(7.4, 2.7, 7.6), target: new THREE.Vector3(-0.1, 0.6, 0), farTarget: new THREE.Vector3(0, 4.8, 0), nearest: 2.2, farthest: 90, lowest: 0.35,
  astern: new THREE.Vector3(-9.6, 3.2, 3.4), asternTarget: new THREE.Vector3(0.4, 0.9, 0), arrived: 0.15, riding: [1e3, 2e3],
  shadow: { left: -5, right: 5, top: 5, bottom: -5, near: 16, far: 48 }, sunTarget: 0, sunFollows: true,
  seat: { eye: new THREE.Vector3(-0.46, 1.46, -0.56), roundTheSheet: 0, lookAhead: -0.20, steadying: 0.35 },
}

async function loadPicture(renderer, name) {
  const map = await new THREE.TextureLoader().loadAsync(`speedboat/${name}.webp`)
  Object.assign(map, { flipY: false, anisotropy: 4, format: THREE.RedFormat })
  renderer.initTexture(map)
  return map
}

export function createVessel({ renderer, scene, light, drift, spray, sound }) {
  const ship = new Speedboat(drift), boat = ship.group, root = new THREE.Group(), model = new THREE.Group(), fromStern = new THREE.Group(), washed = createWash()
  const point = new THREE.Vector3(), velocity = new THREE.Vector3(), hung = Object.fromEntries(PARTS.map(name => [name, new THREE.Group()])), dash = createDash(), running = { uHigh: { value: 1 }, uLit: worn.uLit }, still = new THREE.Quaternion()
  let sounder, mirror, slam = 0, sinceSplash = 9, goneFor = 0, heard = 0, stirred = 0, turned = 0, thrown = 0, bubbling = 0
  hung.wheel.position.copy(WHEEL.at)
  hung.lever.position.copy(LEVER)
  hung.drive.position.copy(DRIVE)
  hung.prop.position.copy(PROP)
  fromStern.position.x = STERN
  model.position.x = -STERN
  fromStern.add(model)
  boat.add(fromStern)
  root.add(boat)
  washed.uGlide = { value: ship.glide }
  washed.uSwept = { value: ship.swept }
  const hull = { ...LINES, kind: 'speedboat' }, deck = deckHeights(), deckWater = createDeckWater(deck, hull, light, -STERN, washed), { flow } = deckWater
  deckWater.meshes.forEach((mesh, i) => { mesh.renderOrder = -0.45 + 0.1 * i })
  fromStern.add(...deckWater.meshes)
  model.add(createLamps(LAMPS, running))

  function emit(outX, up, outZ, spread, kind, size) {
    velocity.set(outX, up, outZ).applyAxisAngle(UP, ship.heading)
    velocity.x += ship.flow.x - drift.x
    velocity.z += ship.flow.z - drift.y
    spray.emit(point, velocity, spread, kind, size)
  }

  function peelOff(dt) {
    const pace = Math.hypot(ship.speed, ship.slip), planing = smoothstep(pace, PLANES_AT, 12) * smoothstep(ship.planted, 0.01, 0.12) * (ship.upright > 0.5 ? 1 : 0), leant = Math.sin(boat.rotation.x)
    if (planing) for (let i = Math.floor(1900 * planing * dt + Math.random()); i > 0; i--) {
      const side = Math.random() < 0.5 + clamp(1.1 * leant + ship.slip / 8, -0.46, 0.46) ? 1 : -1, x = lerp(STERN + 0.25, 1.5 - 0.055 * pace, Math.random() ** 0.8), { wide, high } = chineAt(x), power = 0.35 + 0.8 * Math.random() ** 1.4
      boat.localToWorld(point.set(x, high, side * (wide + 0.04)))
      const sea = seenHeight(point.x, point.z)
      if (Math.abs(sea - point.y) > 0.40) continue
      point.y = sea + 0.02
      const r = Math.random(), carve = Math.max(side * leant * 4, 0) + Math.max(side * ship.slip * 0.4, 0)
      emit(ship.speed * 0.40 * Math.random(), (0.5 + 0.095 * pace + 0.6 * carve) * power, side * (1.0 + 0.21 * pace + 1.0 * carve) * power, 0.35 + 0.15 * carve, r < 0.10 + 0.06 * carve ? 'sheet' : r < 0.13 + 0.06 * carve ? 'mist' : 'drop', r < 0.13 + 0.06 * carve ? 0.42 + 0.12 * carve : 0.45 + 0.35 * Math.random())
    }
  }

  function churnAstern(dt) {
    const power = clamp(ship.revs, 0, 1.12) ** 1.4 * (ship.running ? 1 : 0), angle = DRIVE_TURNS * ship.rudder
    if (power < 0.04 || ship.upright < 0.2) return
    boat.localToWorld(point.copy(PROP))
    const under = seenHeight(point.x, point.z) - point.y, shallow = smoothstep(under, -0.15, 0.05) * (1 - smoothstep(under, 0.35, 0.95)), going = smoothstep(Math.abs(ship.speed), 3, 14)
    for (let i = Math.floor(900 * power * shallow * dt + Math.random()); i > 0; i--) {
      const aft = 0.3 + 1.5 * Math.random(), lift = Math.random() ** 1.7
      boat.localToWorld(point.set(PROP.x - aft, 0, -Math.sin(angle) * aft + (Math.random() - 0.5) * (0.20 + 0.20 * aft)))
      point.y = seenHeight(point.x, point.z) + 0.04
      const r = Math.random()
      emit(ship.speed * 0.34 - SLIPSTREAM * 0.4 * power * Math.random(), (0.9 + 3.4 * lift * lerp(0.55, 1, going)) * power, -Math.sin(angle) * SLIPSTREAM * 0.5 * power + 1.2 * (Math.random() - 0.5), 0.55, r < 0.30 ? 'sheet' : r < 0.38 ? 'mist' : r < 0.50 ? 'plume' : 'drop', r < 0.50 ? 0.40 + 0.42 * Math.random() : 0.6 + 0.4 * Math.random())
    }
    const bare = 1 - ship.bite
    for (let i = Math.floor(260 * bare * power * smoothstep(under, -0.5, 0.05) * dt + Math.random()); i > 0; i--) {
      const a = 2 * Math.PI * Math.random()
      boat.localToWorld(point.copy(PROP).add(velocity.set(-0.1, 0.18 * Math.cos(a), 0.18 * Math.sin(a))))
      emit(ship.speed - 6 * power * Math.random(), 5.5 * power * Math.sin(-a) + 1.5, 5.5 * power * Math.cos(a), 0.8, Math.random() < 0.3 ? 'sheet' : 'drop', 0.4 + 0.3 * Math.random())
    }
  }

  function smoke(dt) {
    const showing = (ship.running ? 1 : 0) * (1 - smoothstep(ship.speed, 3, 9)) * (0.35 + 0.65 * clamp(ship.revs, 0, 1))
    if (Math.random() > 7 * showing * dt) return
    boat.localToWorld(point.copy(EXHAUST))
    point.y = Math.max(point.y, seenHeight(point.x, point.z)) + 0.05
    emit(-0.7, 0.35, 0, 0.25, 'smoke', 0.16 + 0.12 * Math.random())
  }

  function foundering(dt) {
    if (!ship.flooded || ship.depthOf(DRIVE) < 0.6) return
    bubbling += 26 * ship.flooded * (1 - smoothstep(goneFor, 25, SECONDS_BEFORE_ANOTHER)) * dt
    for (; bubbling > 1; bubbling--) {
      boat.localToWorld(point.set(lerp(STERN, 1.6, Math.random()), 0.4, 1.7 * (Math.random() - 0.5)))
      point.y = seenHeight(point.x, point.z) + 0.03
      emit(0, 0.5 + 0.9 * Math.random(), 0, 0.5, Math.random() < 0.5 ? 'sheet' : 'mist', 0.35 + 0.3 * Math.random())
    }
  }

  function strike(dt) {
    const force = clamp((ship.hit - SLAMS_AT) / 6, 0, 1), fresh = Math.max(force - stirred, 0)
    stirred = Math.max(stirred - 2.5 * dt, force)
    if (fresh > 0.03) for (let i = 760 * fresh + 30; i > 0; i--) {
      const side = Math.random() < 0.5 ? -1 : 1, x = lerp(-2.0, STEM - 0.7, Math.random() ** 0.7), { wide } = chineAt(x), power = (0.3 + 0.9 * Math.random() ** 1.5) * (0.5 + force)
      boat.localToWorld(point.set(x, -0.05, side * (wide + 0.08)))
      point.y = seenHeight(point.x, point.z) + 0.03
      const r = Math.random()
      emit(ship.speed * 0.5 + (x > 1.4 ? 1.6 * power : 0), (1.4 + 3.2 * force) * power, side * (2.2 + 4.0 * force) * power, 0.45 + 0.5 * force, r < 0.18 ? 'burst' : r < 0.38 ? 'sheet' : r < 0.44 ? 'mist' : r < 0.52 ? 'spatter' : 'drop', r < 0.52 ? 0.48 + 0.5 * force : 0.7)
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

  function work(dt, throttle) {
    const wet = Math.max(rainfall(), slam, 0.5 * smoothstep(ship.speed, 4, 14), ship.upright < 0 ? 1 : 0)
    worn.uWet.value = damp(worn.uWet.value, wet, wet > worn.uWet.value ? 1.2 : 0.04, dt)
    washed.uFoundered.value = ship.upright < 0.2 || ship.flooded > 0.9
    const gloom = Math.max(1 - weather.fair, squall.value)
    worn.uLit.value = damp(worn.uLit.value, ship.flooded > 0.6 ? 0 : smoothstep(gloom, 0.25, 0.75), 2, dt)
    thrown = damp(thrown, ship.running ? clamp(throttle, -0.5, 1) : thrown, 5, dt)
    turned = (turned + (ship.running ? 1 : 0.02) * ship.gear * lerp(9, 60, clamp(ship.revs, 0, 1.1)) * dt) % (2 * Math.PI)
    hung.wheel.quaternion.copy(still.setFromAxisAngle(WHEEL.axis, -WHEEL_TURNS * ship.rudder))
    hung.lever.rotation.z = -LEVER_THROW * thrown
    hung.drive.rotation.y = -DRIVE_TURNS * ship.rudder
    hung.prop.rotation.x = turned
    dash.update(dt, ship, lerp(0.85, 0.5, gloom), worn.uLit.value)
  }

  function roar(loud) {
    const alive = ship.running ? 1 : 0, revs = clamp(ship.revs, 0, 1.12), rpm = lerp(RPM.idle, RPM.most, revs), bared = smoothstep(-ship.depthOf(EXHAUST), -0.25, 0.10), muffled = lerp(0.50, 1, bared)
    sound.motor('sterndrive', sterndrive, loud * alive * muffled * (0.30 + 0.42 * revs), Math.max(rpm / 60 * 4 / REFERENCE.firing, 0.05), lerp(420, 3400, revs) * lerp(0.55, 1.35, bared) * lerp(0.35, 1, loud))
    sound.motor('waterjet', waterjet, 0.30 * loud * smoothstep(ship.speed, 4, 22) * smoothstep(ship.planted, 0, 0.05) + 0.12 * loud * alive * revs * ship.bite, lerp(0.55, 1.05, smoothstep(ship.speed, 4, 24)), lerp(800, 5200, revs) * lerp(0.35, 1, loud))
  }

  return {
    ship, washed, root, model: fromStern, aboardWater: deckWater, bulwarks: BULWARKS,
    get slam() { return slam },
    get wrecked() { return goneFor > SECONDS_BEFORE_ANOTHER || goneFor > 3 && ship.y < ship.levelAt(0, 0) - DEEP },
    async load() {
      const [{ scene: craft }, day] = await Promise.all([new GLTFLoader().setPath('speedboat/').setMeshoptDecoder(MeshoptDecoder).loadAsync('speedboat.glb'), loadPicture(renderer, 'day')])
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
      hung.drive.attach(hung.prop)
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
      dash.forget()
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
      running.uHigh.value = renderer.domElement.height
      const far = camera.getWorldPosition(point).distanceTo(boat.position)
      heard = clamp(7 / Math.max(far, 7), 0.08, 1)
    },
    advance(t, dt, helm, throttle) {
      ship.step(t, dt, helm, throttle)
      model.updateWorldMatrix(true, false)
      deckWater.update(t, dt, ship, fromStern)
      ship.carry(flow, dt)
      work(dt, throttle)
      peelOff(dt)
      churnAstern(dt)
      smoke(dt)
      foundering(dt)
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
