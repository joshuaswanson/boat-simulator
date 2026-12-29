import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { REFERENCE, diesel } from './airboat-engine.js'
import { createSounder } from './beneath.js'
import { breaker } from './breaker.js'
import { createDeckWater } from './deck.js'
import { createLamps } from './lamps.js'
import { createMirror } from './mirror.js'
import { MotorLifeboat } from './motorlifeboat-motion.js'
import { BULWARKS, EXHAUSTS, HUBS, LINES, RUDDERS, SCANNER, SHAFT, STEM, STERN, THROTTLES, WHEEL, breadth, chineAt, deckHeights, houseWide, sheerAt } from './motorlifeboat-plan.js'
import { createScreens } from './motorlifeboat-screens.js'
import { skin, worn } from './motorlifeboat-skin.js'
import { WIND, createWash, seenHeight, squall, weather } from './sea.js'
import { createSoaking } from './soaking.js'
import { rainfall } from './weather.js'

const { clamp, damp, lerp, smoothstep } = THREE.MathUtils
const UP = new THREE.Vector3(0, 1, 0), ACROSS = new THREE.Vector3(0, 0, 1)
const HARD_OVER = 0.61, WHEEL_TURNS = 4.2, LEVER_THROW = 0.7, SCANS = 2.6, FLASHES = 2.1, GEARED = 2, CYLINDERS = 6, SLAMS_AT = 2.4, PLANES_AT = 5, STREAMS_FOR = 3.5
const LAMPS = [
  { x: -4.10, y: 6.66, z: 0, colour: 0xfff4e0, size: 0.07 }, { x: -4.10, y: 5.66, z: 0, colour: 0xfff4e0, size: 0.07 }, { x: -4.36, y: 5.40, z: 0, colour: 0xfff4e0, size: 0.06 },
  { x: -2.76, y: 5.04, z: -0.62, colour: 0xfff0d8, size: 0.09 }, ...[-0.86, 0.86].map(z => ({ x: -4.26, y: 5.03, z, colour: 0xfff0d8, size: 0.08 })),
]
const BLUE = [{ x: -3.04, y: 5.09, z: -0.52, colour: 0x2a5cff, size: 0.16 }]
const PIVOTS = { propport: HUBS.port, propstar: HUBS.star, rudderport: RUDDERS.port, rudderstar: RUDDERS.star, radar: SCANNER, wheel: WHEEL.at, throttleport: THROTTLES.port, throttlestar: THROTTLES.star }

export const framing = {
  makesItsOwnSpray: true, overTheCrests: true,
  outside: new THREE.Vector3(17.5, 5.6, 17.5), target: new THREE.Vector3(-0.4, 1.9, 0), farTarget: new THREE.Vector3(0, 6.2, 0), nearest: 4.5, farthest: 130, lowest: 0.5,
  astern: new THREE.Vector3(-21, 6.8, 7.6), asternTarget: new THREE.Vector3(0, 2.4, 0), arrived: 0.2, riding: [1e3, 2e3],
  shadow: { left: -11, right: 11, top: 11, bottom: -11, near: 8, far: 56 }, sunTarget: 0, sunFollows: true,
  seat: { eye: new THREE.Vector3(-2.45, 4.24, -0.80), roundTheSheet: 0, lookAhead: -0.16, steadying: 0.35 },
}

async function loadPicture(renderer, name) {
  const map = await new THREE.TextureLoader().loadAsync(`motorlifeboat/${name}.webp`)
  Object.assign(map, { flipY: false, anisotropy: 4, format: THREE.RedFormat })
  renderer.initTexture(map)
  return map
}

export function createVessel({ renderer, scene, light, drift, spray, sound }) {
  const ship = new MotorLifeboat(drift), boat = ship.group, root = new THREE.Group(), model = new THREE.Group(), fromStern = new THREE.Group(), washed = createWash(), screens = createScreens()
  const point = new THREE.Vector3(), velocity = new THREE.Vector3(), running = { uHigh: { value: 1 }, uLit: worn.uLit }, flashing = { uHigh: running.uHigh, uLit: worn.uFlash }
  const hung = Object.fromEntries(Object.entries(PIVOTS).map(([name, at]) => { const group = new THREE.Group(); group.position.copy(at); return [name, group] }))
  let sounder, mirror, slam = 0, sinceSplash = 9, heard = 0, turns = 0, stirred = 0, streaming = 0, shoved = 0, clock = 0
  fromStern.position.x = STERN
  model.position.x = -STERN
  fromStern.add(model)
  boat.add(fromStern)
  root.add(boat)
  washed.uGlide = { value: ship.glide }
  washed.uSwept = { value: ship.swept }
  const soaking = createSoaking(worn, { stern: STERN, length: LINES.length, breadth, low: -0.7, high: 2.1 })
  const hull = { ...LINES, kind: 'motorlifeboat' }, deck = deckHeights(), deckWater = createDeckWater(deck, hull, light, -STERN, washed), { flow } = deckWater
  deckWater.meshes.forEach((mesh, i) => { mesh.renderOrder = -0.45 + 0.1 * i })
  fromStern.add(...deckWater.meshes)

  function emit(outX, up, outZ, spread, kind, size) {
    velocity.set(outX, up, outZ).applyAxisAngle(UP, ship.heading)
    velocity.x += ship.flow.x - drift.x
    velocity.z += ship.flow.z - drift.y
    spray.emit(point, velocity, spread, kind, size)
  }

  function peelOff(dt) {
    const pace = Math.hypot(ship.speed, ship.slip), planing = smoothstep(pace, PLANES_AT, 13) * smoothstep(ship.planted, 0.02, 0.25) * (ship.upright > 0.6 ? 1 : 0)
    if (planing) for (let i = Math.floor(3600 * planing * dt + Math.random()); i > 0; i--) {
      const side = Math.random() < 0.5 + 0.45 * clamp(ship.slip / 5, -1, 1) ? 1 : -1, x = lerp(-3.5, 4.6 - 0.12 * pace, Math.random() ** 0.55), low = chineAt(x) + 0.03, power = 0.35 + 0.8 * Math.random() ** 1.4
      boat.localToWorld(point.set(x, low, side * (breadth(x, low) + 0.08)))
      const sea = seenHeight(point.x, point.z)
      if (Math.abs(sea - point.y) > 0.45) continue
      point.y = sea + 0.03
      const r = Math.random(), skid = Math.max(side * ship.slip, 0)
      emit(ship.speed * 0.45 * Math.random(), (0.6 + 0.15 * pace + 0.3 * skid) * power, side * (1.0 + 0.30 * pace + 0.6 * skid) * power, 0.5 + 0.1 * skid, r < 0.34 ? 'sheet' : r < 0.42 ? 'mist' : r < 0.60 ? 'burst' : 'drop', r < 0.60 ? 1.0 + 0.05 * pace + 0.12 * skid : 0.7 + 0.4 * Math.random())
    }
  }

  function boilAstern(dt) {
    const power = Math.abs(ship.revs) ** 1.4 * ship.biting * (ship.upright > 0.4 ? 1 : 0)
    for (let i = Math.floor(900 * power * dt + Math.random()); i > 0; i--) {
      const aft = 0.4 + 2.6 * Math.random()
      boat.localToWorld(point.set(STERN - aft, 0, (Math.random() < 0.5 ? -0.8 : 0.8) + 0.9 * (Math.random() - 0.5)))
      point.y = seenHeight(point.x, point.z) + 0.04
      const r = Math.random()
      emit(ship.speed * 0.2 - 3 * power * Math.random(), (0.5 + 2.0 * Math.random() ** 2) * power, 1.6 * (Math.random() - 0.5), 0.6, r < 0.35 ? 'sheet' : r < 0.45 ? 'mist' : r < 0.6 ? 'burst' : 'drop', 0.9 + 0.5 * Math.random())
    }
  }

  function strike(dt) {
    const force = clamp((ship.hit - SLAMS_AT) / 8, 0, 1), fresh = Math.max(force - stirred, 0), upright = ship.upright > 0.2
    stirred = Math.max(stirred - 2.2 * dt, force)
    if (fresh > 0.03) for (let i = 1500 * fresh + 60; i > 0; i--) {
      const side = Math.random() < 0.5 ? -1 : 1, x = lerp(-3.5, STEM - 0.6, Math.random() ** 0.55), low = chineAt(x) + 0.1, power = (0.3 + 0.9 * Math.random() ** 1.5) * (0.5 + force)
      boat.localToWorld(point.set(x, upright ? low : 1.5, side * (breadth(x, low) + 0.2)))
      point.y = seenHeight(point.x, point.z) + 0.05
      const r = Math.random()
      emit(ship.speed * 0.5 + (x > 3 ? 2.4 * power : 0), (2.0 + 5.4 * force) * power, side * (2.4 + 5.0 * force) * power, 0.6 + 0.9 * force, r < 0.26 ? 'burst' : r < 0.46 ? 'sheet' : r < 0.56 ? 'mist' : r < 0.64 ? 'spatter' : 'drop', r < 0.64 ? 0.9 + 0.8 * force : 0.8)
    }
    return force
  }

  function shedWater(dt) {
    streaming = ship.upright < 0.2 ? STREAMS_FOR : Math.max(streaming - dt, 0)
    if (ship.upright < 0 || !streaming) return
    for (let i = Math.floor(2600 * (streaming / STREAMS_FOR) ** 1.5 * dt + Math.random()); i > 0; i--) {
      const side = Math.random() < 0.5 ? -1 : 1, spot = Math.random(), x = lerp(-4.2, 2.0, Math.random())
      if (spot < 0.45) point.set(x, 2.62, side * (houseWide(x) + 0.08))
      else if (spot < 0.65) point.set(lerp(-4.3, -2.8, Math.random()), 4.6, side * 1.12)
      else { const along = lerp(STERN, 5, Math.random()); point.set(along, sheerAt(along), side * (breadth(along, sheerAt(along)) + 0.15)) }
      boat.localToWorld(point)
      if (point.y < seenHeight(point.x, point.z)) continue
      emit(ship.speed, -0.2, side * (0.4 + 0.9 * Math.random()), 0.25, Math.random() < 0.3 ? 'sheet' : 'drop', 0.5 + 0.4 * Math.random())
    }
  }

  function spitExhaust(dt) {
    for (const outlet of EXHAUSTS) for (let i = Math.floor((10 + 34 * Math.abs(ship.revs)) * dt + Math.random()); i > 0; i--) {
      boat.localToWorld(point.copy(outlet))
      if (seenHeight(point.x, point.z) > point.y) continue
      const smoky = Math.random() < 0.35
      emit(ship.speed * 0.8, smoky ? 0.3 : -0.1, Math.sign(outlet.z) * (0.8 + 2.0 * Math.random()) * (0.5 + Math.abs(ship.revs)), 0.15, smoky ? 'mist' : 'drop', smoky ? 0.3 + 0.25 * Math.random() : 0.5)
    }
  }

  function blowOffTheCrests(dt) {
    const fury = smoothstep(weather.force, 8, 12)
    for (let i = 0; i < 380 * fury * dt; i++) {
      const a = 2 * Math.PI * Math.random(), r = 10 + 50 * Math.random(), x = r * Math.cos(a), z = r * Math.sin(a), y = seenHeight(x, z)
      if (y < 1.4) continue
      velocity.set(WIND.x * weather.wind * 0.6 - drift.x, 1 + 1.6 * Math.random(), WIND.y * weather.wind * 0.6 - drift.y)
      spray.emit(point.set(x, y + 0.15, z), velocity, 1.7, Math.random() < 0.8 ? 'smoke' : 'plume', 1 + 1.7 * Math.random())
    }
  }

  function splashAboard(dt) {
    if (ship.upright > 0.2) deckWater.lively(2200 * dt, (at, along, across, vigour) => {
      if (Math.random() > vigour) return
      fromStern.localToWorld(point.copy(at))
      emit(along * 0.6 + ship.speed, 0.4 + 1.2 * vigour * Math.random(), across * 0.8, 0.6, Math.random() < 0.12 ? 'sheet' : 'drop', 0.7)
    })
  }

  function work(dt, throttle) {
    const wet = Math.max(rainfall(), slam, ship.upright < 0.2 ? 1 : 0), gloom = Math.max(1 - weather.fair, squall.value), called = smoothstep(gloom, 0.25, 0.6)
    clock += dt
    worn.uWet.value = damp(worn.uWet.value, wet, wet > worn.uWet.value ? 1.2 : 0.03, dt)
    worn.uLit.value = damp(worn.uLit.value, lerp(0.05, 1, gloom), 1, dt)
    worn.uFlash.value = called * Math.max(Math.cos(clock * FLASHES * 2 * Math.PI), 0) ** 6
    washed.uFoundered.value = ship.upright < 0.2
    turns += (Math.sign(ship.revs) * ship.rpm / 60 / GEARED * smoothstep(Math.abs(ship.revs), 0.02, 0.15) + 0.04 * ship.speed * ship.biting) * dt
    hung.propport.quaternion.setFromAxisAngle(SHAFT, -2 * Math.PI * (turns % 1))
    hung.propstar.quaternion.setFromAxisAngle(SHAFT, 2 * Math.PI * (turns % 1))
    hung.rudderport.rotation.y = hung.rudderstar.rotation.y = -HARD_OVER * ship.rudder
    hung.wheel.quaternion.setFromAxisAngle(WHEEL.axis, WHEEL_TURNS * ship.rudder)
    shoved = damp(shoved, ship.driven ? clamp(throttle, -0.35, 1) : 0, 6, dt)
    hung.throttleport.quaternion.setFromAxisAngle(ACROSS, -LEVER_THROW * shoved)
    hung.throttlestar.quaternion.copy(hung.throttleport.quaternion)
    hung.radar.rotation.y -= SCANS * dt
    screens.update(dt, ship)
  }

  function roar(loud) {
    const load = Math.abs(ship.revs), under = smoothstep(ship.upright, -0.3, 0.3), open = lerp(0.35, 1, loud) * lerp(0.22, 1, under)
    sound.motor('diesel', diesel, loud * (0.24 + 0.34 * load) * lerp(0.6, 1, under), ship.rpm / 60 * CYLINDERS / REFERENCE.firing, lerp(520, 3000, load) * open)
    sound.motor('diesel two', diesel, loud * (0.20 + 0.30 * load) * lerp(0.6, 1, under), ship.rpm * 0.985 / 60 * CYLINDERS / REFERENCE.firing, lerp(480, 2600, load) * open)
  }

  return {
    ship, washed, root, model: fromStern, aboardWater: deckWater, bulwarks: BULWARKS,
    get slam() { return slam },
    wrecked: false,
    async load() {
      const [{ scene: craft }, ...pictures] = await Promise.all([new GLTFLoader().setPath('motorlifeboat/').setMeshoptDecoder(MeshoptDecoder).loadAsync('motorlifeboat.glb'), ...['day', 'lamps'].map(name => loadPicture(renderer, name))])
      ;[worn.uDay.value, worn.uLamps.value] = pictures
      const whole = new THREE.Group(), moving = [], skins = {}
      whole.add(craft, ...Object.values(hung))
      whole.updateMatrixWorld(true)
      craft.traverse(part => {
        if (!part.isMesh) return
        const { name } = part.material
        part.material = skins[name] ??= skin(name, screens.map)
        part.castShadow = part.receiveShadow = !part.material.transparent
        part.frustumCulled = false
        if (part.material.transparent) part.renderOrder = 1
        if (hung[name]) moving.push([hung[name], part])
      })
      for (const [group, part] of moving) group.attach(part)
      model.add(whole, createLamps(LAMPS, running), createLamps(BLUE, flashing))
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
      soaking.forget()
      screens.clear()
      flow.depth.fill(0)
      slam = stirred = streaming = 0
      washed.uFoundered.value = false
    },
    release: () => {
      heard = 0
      roar(0)
    },
    sound(camera) {
      running.uHigh.value = renderer.domElement.height
      worn.uToShip.value.copy(model.matrixWorld).invert()
      sounder(camera)
      mirror(camera, 0)
      heard = clamp(9 / Math.max(camera.getWorldPosition(point).distanceTo(boat.position), 9), 0.08, 1)
    },
    advance(t, dt, helm, throttle) {
      ship.step(t, dt, helm, throttle)
      model.updateWorldMatrix(true, false)
      deckWater.update(t, dt, ship, fromStern)
      ship.carry(flow, dt)
      soaking.update(model, dt)
      work(dt, throttle)
      peelOff(dt)
      boilAstern(dt)
      shedWater(dt)
      splashAboard(dt)
      spitExhaust(dt)
      blowOffTheCrests(dt)
      roar(heard)
      const hit = strike(dt)
      slam = Math.max(slam * Math.exp(-1.8 * dt), 0.9 * hit)
      sinceSplash += dt
      if (hit > 0.25 && sinceSplash > 0.9) {
        sinceSplash = 0
        sound.splash(0.25 + 0.5 * hit)
      }
    },
  }
}
