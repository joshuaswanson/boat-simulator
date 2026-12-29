import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { REFERENCE, airscrew, radial } from './airboat-engine.js'
import { createPropeller } from './airboat-propeller.js'
import { createSounder } from './beneath.js'
import { createBlownRain } from './blown-rain.js'
import { breaker } from './breaker.js'
import { FloodingCabin, createFloodedView } from './cabin-flood.js'
import { createLamps } from './lamps.js'
import { createMirror } from './mirror.js'
import { openWater } from './open-water.js'
import { printDials, readDials } from './seaplane-dials.js'
import { Seaplane } from './seaplane-motion.js'
import { APART, CABIN, CABIN_ROOM, EYE, HANGS, HEEL, HINGES, HUB, LAMPS, PROP_REACH, SEAMS, STEP, TOP, beamAt, deck, hull, keelAt } from './seaplane-plan.js'
import { skin, worn } from './seaplane-skin.js'
import { createSoaking } from './soaking.js'
import { WIND, createWash, seenHeight, squall, weather } from './sea.js'
import { rainfall } from './weather.js'
import { createWreck, cutUp } from './seaplane-wreck.js'

const { clamp, damp, lerp, smoothstep } = THREE.MathUtils
const UP = new THREE.Vector3(0, 1, 0)
const SECONDS_BEFORE_ANOTHER = 7, SECONDS_ABOARD = 45, FULL = 0.85, BURST = 1.8, SLAMS_AT = 1.8, PLANES_AT = 5
const RPM = { idle: 620, most: 2300 }, KNOTS = 1.944
const THROWN = { aileron: 0.36, flaps: 0.62, elevator: 0.42, rudder: 0.44, steer: 0.55, yoke: 1.25 }

export const framing = {
  makesItsOwnSpray: true, overTheCrests: true, indoors: true, sealed: true, heights: { highest: TOP },
  outside: new THREE.Vector3(12.5, 5.2, 13.5), target: new THREE.Vector3(-0.6, 1.7, 0), farTarget: new THREE.Vector3(0, 5.2, 0), nearest: 4.2, farthest: 130, lowest: 0.35,
  astern: new THREE.Vector3(-17.5, 5.6, 6.8), asternTarget: new THREE.Vector3(0, 1.9, 0), arrived: 0.15, riding: [1e3, 2e3],
  shadow: { left: -10, right: 10, top: 9, bottom: -9, near: 14, far: 50 }, sunTarget: 0, sunFollows: true, room: 8, beam: 7.5,
  seat: { eye: new THREE.Vector3(EYE.x, EYE.y, -EYE.z), roundTheSheet: 0, lookAhead: -0.17, steadying: 0.12 },
}

async function loadPicture(renderer, name) {
  const map = await new THREE.TextureLoader().loadAsync(`seaplane/${name}.webp`)
  Object.assign(map, { flipY: false, anisotropy: 4, format: THREE.RedFormat })
  renderer.initTexture(map)
  return map
}

export function createVessel({ renderer, scene, drift, spray, sound }) {
  const ship = new Seaplane(drift), boat = ship.group, root = new THREE.Group(), model = new THREE.Group(), fromStern = new THREE.Group(), washed = createWash()
  const point = new THREE.Vector3(), velocity = new THREE.Vector3(), propeller = createPropeller({ at: HUB, reach: PROP_REACH }), running = { uHigh: { value: 1 }, uLit: worn.uLit }
  const pivots = Object.fromEntries(Object.entries(HINGES).map(([name, { at }]) => {
    const pivot = new THREE.Group()
    pivot.position.set(...at)
    return [name, pivot]
  }))
  const ways = Object.fromEntries(Object.entries(HINGES).map(([name, { along }]) => [name, new THREE.Vector3(...along).normalize()]))
  const soaking = createSoaking(worn, { stern: HEEL, length: hull.length, breadth: x => APART + beamAt(x), low: hull.bottom, high: 1.0 })
  const low = new THREE.Vector3(...CABIN.low), high = new THREE.Vector3(...CABIN.high), reach = high.clone().sub(low).multiplyScalar(0.5), aside = new THREE.Matrix4().makeTranslation(low.clone().add(high).multiplyScalar(-0.5))
  let sounder, mirror, slam = 0, sinceSplash = 9, goneFor = 0, heard = 0, stirred = 0, streaming = 0, throttled = 0, rain
  fromStern.position.x = HEEL
  model.position.x = -HEEL
  fromStern.add(model)
  boat.add(fromStern)
  root.add(boat)
  const wreck = createWreck(root, model)
  let lights
  washed.uGlide = { value: ship.glide }
  washed.uPanes = { get value() { return flooded.panes } }
  washed.uSwept = { value: ship.swept }
  const cabin = new FloodingCabin({ ...CABIN, seams: SEAMS, room: CABIN_ROOM }), flooded = createFloodedView(renderer, cabin), open = openWater(model)
  const aboardWater = { ...open, depthOver: eye => ship.aboard ? clamp(cabin.over(eye), -1, 9) : open.depthOver(eye) }
  root.add(flooded.group)

  function shelterCabin({ uToShelter, uShelter }) {
    uToShelter.value.copy(model.matrixWorld).invert().premultiply(aside)
    uShelter.value.set(reach.x, reach.y, reach.z, 1)
  }

  function emit(outX, up, outZ, spread, kind, size) {
    velocity.set(outX, up, outZ).applyAxisAngle(UP, ship.heading)
    velocity.x += ship.flow.x - drift.x
    velocity.z += ship.flow.z - drift.y
    spray.emit(point, velocity, spread, kind, size)
  }

  function peelOff(dt) {
    const pace = Math.hypot(ship.speed, ship.slip), share = smoothstep(pace, 2, PLANES_AT + 4) * smoothstep(ship.planted, 0.0, 0.08) * (ship.upright > 0.6 ? 1 : 0), forefoot = lerp(3.2, 0.9, smoothstep(pace, 6, 15))
    if (share) for (let i = Math.floor(1300 * share * dt + Math.random()); i > 0; i--) {
      const float_ = Math.random() < 0.5 ? 1 : -1, side = Math.random() < 0.5 ? 1 : -1, x = lerp(STEP - 0.4, forefoot, Math.random() ** 0.7), power = 0.3 + 0.8 * Math.random() ** 1.5
      boat.localToWorld(point.set(x, keelAt(x) + 0.16, float_ * APART + side * (beamAt(x) + 0.03)))
      const sea = seenHeight(point.x, point.z)
      if (Math.abs(sea - point.y) > 0.30) continue
      point.y = sea + 0.02
      const r = Math.random(), inner = side !== float_ ? 0.7 : 1
      emit(ship.speed * 0.36 * Math.random(), (0.5 + 0.085 * pace) * power, side * (0.8 + 0.16 * pace) * power * inner, 0.4, r < 0.10 ? 'sheet' : r < 0.16 ? 'mist' : 'drop', r < 0.16 ? 0.5 : 0.5 + 0.35 * Math.random())
    }
  }

  function stirTheWater(dt) {
    const gap = boat.position.y + HUB.y - seenHeight(boat.position.x, boat.position.z), blast = ship.running ? ship.revs ** 1.5 * (ship.upright > 0.4 ? 1 : 0) * (1 - smoothstep(gap, 2.4, 5)) * (1 - smoothstep(ship.airspeed, 16, 28)) : 0
    for (let i = Math.floor(260 * blast * dt + Math.random()); i > 0; i--) {
      const aft = 1 + 7 * Math.random()
      boat.localToWorld(point.set(HUB.x - aft, 0, (Math.random() - 0.5) * (1.3 + 0.42 * aft)))
      point.y = seenHeight(point.x, point.z) + 0.03
      const r = Math.random()
      emit(-4 - 8 * blast * Math.random(), 0.3 + 0.9 * Math.random(), 2.4 * (Math.random() - 0.5), 0.9, r < 0.4 ? 'mist' : 'drop', r < 0.4 ? 0.4 + 0.35 * Math.random() : 0.42)
    }
  }

  function streamOff(dt) {
    streaming = ship.planted > 0.02 ? 1 : Math.max(streaming - dt / 5, 0)
    if (ship.planted > 0.02 || !streaming || ship.height > 60) return
    for (let i = Math.floor(170 * streaming ** 2 * dt + Math.random()); i > 0; i--) {
      const x = Math.random() < 0.6 ? STEP + 0.04 : HEEL + 0.05
      boat.localToWorld(point.set(x, keelAt(x) + 0.02, (Math.random() < 0.5 ? 1 : -1) * APART + 0.3 * (Math.random() - 0.5)))
      emit(ship.speed * 0.86, -0.3, 0, 0.3, 'drop', 0.45 + 0.4 * Math.random())
    }
  }

  function strike(dt) {
    const force = clamp((ship.hit - SLAMS_AT) / 5, 0, 1), fresh = Math.max(force - stirred, 0)
    stirred = Math.max(stirred - 2.5 * dt, force)
    if (fresh > 0.03) for (let i = 700 * fresh + 40; i > 0; i--) {
      const float_ = Math.random() < 0.5 ? 1 : -1, side = Math.random() < 0.5 ? -1 : 1, x = lerp(-0.8, 3.6, Math.random() ** 0.8), power = (0.3 + 0.9 * Math.random() ** 1.5) * (0.5 + force)
      boat.localToWorld(point.set(x, keelAt(x) + 0.1, float_ * APART + side * (beamAt(x) + 0.06)))
      const sea = seenHeight(point.x, point.z)
      if (point.y - sea > 0.5) continue
      point.y = sea + 0.04
      const r = Math.random()
      emit(ship.speed * 0.5, (1.2 + 2.6 * force) * power, side * (1.9 + 3.2 * force) * power, 0.5 + 0.6 * force, r < 0.22 ? 'burst' : r < 0.40 ? 'sheet' : r < 0.46 ? 'mist' : r < 0.54 ? 'spatter' : 'drop', r < 0.54 ? 0.6 + 0.5 * force : 0.7)
    }
    return force
  }

  function tearLoose({ x, y, z }) {
    slam = 1
    sound.splash(0.8)
    sound.crack(0.9)
    for (let i = 0; i < 240; i++) {
      const r = Math.random()
      point.set(x + 3 * (Math.random() - 0.5), 0, z + 2 * (Math.random() - 0.5))
      point.y = Math.min(y, seenHeight(point.x, point.z) + 0.2)
      emit(ship.speed * 0.6 * Math.random(), 1.5 + 4 * Math.random(), 5 * (Math.random() - 0.5), 1, r < 0.2 ? 'burst' : r < 0.4 ? 'sheet' : 'drop', 0.8)
    }
  }

  function blowOffTheCrests(dt) {
    const fury = smoothstep(weather.force, 8, 12) * (1 - smoothstep(ship.height, 20, 60))
    for (let i = 0; i < 380 * fury * dt; i++) {
      const a = 2 * Math.PI * Math.random(), r = 11 + 50 * Math.random(), x = r * Math.cos(a), z = r * Math.sin(a), y = seenHeight(x, z)
      if (y < 1.4) continue
      velocity.set(WIND.x * weather.wind * 0.6 - drift.x, 1 + 1.6 * Math.random(), WIND.y * weather.wind * 0.6 - drift.y)
      spray.emit(point.set(x, y + 0.15, z), velocity, 1.7, Math.random() < 0.8 ? 'smoke' : 'plume', 1 + 1.7 * Math.random())
    }
  }

  const swing = (name, angle) => pivots[name].quaternion.setFromAxisAngle(ways[name], angle)
  function work(t, dt) {
    const wet = Math.max(rainfall(), 0.6 * slam, ship.upright < 0 ? 1 : 0), gloom = Math.max(1 - weather.fair, squall.value)
    worn.uWet.value = damp(worn.uWet.value, wet, wet > worn.uWet.value ? 0.8 : 0.06, dt)
    worn.uLit.value = damp(worn.uLit.value, ship.drowned > 1.5 ? 0 : lerp(0.05, 1, gloom), ship.drowned ? 6 : 1, dt)
    worn.uTime.value = t
    washed.uFoundered.value = ship.upright < 0.2
    rain.flow(dt, ship.airspeed)
    propeller.turn(dt, ship.revs, ship.running)
    throttled = damp(throttled, ship.running ? ship.revs : 0, 4, dt)
    swing('aileronport', THROWN.aileron * ship.aileron)
    swing('aileronstar', -THROWN.aileron * ship.aileron)
    swing('flaps', THROWN.flaps * ship.flaps)
    swing('elevator', -THROWN.elevator * ship.elevator)
    swing('rudder', -THROWN.rudder * ship.helm)
    swing('steerport', -THROWN.steer * ship.helm)
    swing('steerstar', -THROWN.steer * ship.helm)
    swing('yoke', THROWN.yoke * ship.aileron)
    swing('throttle', lerp(0.35, -0.45, throttled))
    const spins = ship.group.rotation, alive = ship.running ? 1 : 0
    readDials({
      knots: ship.airspeed * KNOTS, pitch: spins.z, roll: spins.x, height: ship.height, turning: -ship.spin.y, ball: 4 * ship.sideslip, heading: ship.heading - Math.PI / 2, climbing: ship.climbing,
      revs: alive * lerp(RPM.idle, RPM.most, ship.revs), boost: alive * lerp(14, 36, ship.revs) + 30 * (1 - alive), oil: alive * (0.52 + 0.2 * Math.sqrt(ship.revs)), fuel: 0.74, warmth: alive * (150 + 65 * throttled) + 40 * (1 - alive), clock: 9.2 + t / 3600,
    })
  }

  function roar(loud) {
    const rpm = ship.running ? lerp(RPM.idle, RPM.most, clamp(ship.revs, 0, 1)) : 900 * ship.revs, near = loud * smoothstep(rpm, 60, 400), hard = clamp(ship.revs, 0, 1), within = ship.aboard ? 0.4 : 1
    sound.motor('radial', radial, near * (0.32 + 0.42 * hard) * (ship.aboard ? 0.7 : 1), Math.max(rpm / 60 * 4.5 / REFERENCE.firing, 0.05), lerp(620, 3600, hard) * lerp(0.35, 1, loud) * within)
    sound.motor('propeller', airscrew, near * 0.72 * hard ** 1.4 * (ship.aboard ? 0.6 : 1), Math.max(rpm / 60 * 3 / REFERENCE.beats, 0.05), lerp(800, 5200, hard) * lerp(0.35, 1, loud) * within)
  }

  return {
    ship, washed, root, model: fromStern, aboardWater, cabin,
    get slam() { return slam },
    get wrecked() { return ship.aboard ? goneFor > SECONDS_ABOARD || goneFor > SECONDS_BEFORE_ANOTHER && cabin.fill > FULL : goneFor > SECONDS_BEFORE_ANOTHER },
    get enclosed() { return !ship.aboard ? 0 : flooded.covered > 0 ? 0.9 : 0.55 },
    get covered() { return ship.aboard ? flooded.covered : -1 },
    get keepDry() { return ship.aboard ? shelterCabin : undefined },
    async load() {
      const [{ scene: craft }, ...pictures] = await Promise.all([new GLTFLoader().setPath('seaplane/').setMeshoptDecoder(MeshoptDecoder).loadAsync('seaplane.glb'), ...['day', 'lamps'].map(name => loadPicture(renderer, name))])
      ;[worn.uDay.value, worn.uLamps.value] = pictures
      const hung = { ...pivots, propeller: propeller.group }, moving = Object.fromEntries(Object.keys(hung).map(name => [name, []])), skins = {}, panes = [], print = printDials(), whole = new THREE.Group()
      whole.add(craft, ...Object.values(hung), propeller.disc)
      whole.updateMatrixWorld(true)
      const whole_ = []
      craft.traverse(part => { if (part.isMesh) whole_.push(part) })
      const cuts = whole_.flatMap(mesh => Object.entries(cutUp(mesh, mesh.matrixWorld)).map(([piece, geometry]) => {
        const part = new THREE.Mesh(geometry, mesh.material)
        part.piece = piece
        mesh.parent.add(part)
        part.position.copy(mesh.position)
        part.quaternion.copy(mesh.quaternion)
        part.scale.copy(mesh.scale)
        return part
      }))
      for (const mesh of whole_) mesh.removeFromParent()
      whole.updateMatrixWorld(true)
      for (const part of cuts) {
        const { name } = part.material, { piece } = part
        part.material = skins[`${name} ${piece}`] ??= skin(name, print, wreck.pieces[piece]?.uToShip)
        part.castShadow = part.receiveShadow = name !== 'glass'
        part.frustumCulled = false
        if (part.material.transparent) part.renderOrder = 1
        if (name === 'glass') panes.push(part)
        if (HANGS[name]) moving[HANGS[name]].push(part)
      }
      rain = createBlownRain(panes, worn.uWet, worn.uTime, flooded.uSea)
      flooded.glaze(rain.glass.geometry)
      propeller.fit(moving.propeller)
      for (const [name, parts] of Object.entries(moving)) if (name !== 'propeller') for (const part of parts) hung[name].attach(part)
      lights = createLamps(LAMPS, running)
      model.add(whole, rain.glass, lights)
      model.updateMatrixWorld(true)
      for (const part of cuts) wreck.pieces[part.piece]?.add(part)
      sounder = createSounder(renderer, boat, model)
      mirror = createMirror(renderer, scene, root, [], { sunlit: true })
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
      wreck.mend()
      cabin.empty()
      lights.visible = true
      slam = goneFor = stirred = streaming = 0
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
      washed.uToCabin.value.copy(model.matrixWorld).invert().premultiply(aside)
      if (ship.aboard) flooded.look(worn.uTime.value, camera, model)
      else {
        flooded.leave()
        flooded.uSea.value.set(0, 0, 0, -1)
      }
      washed.uCabin.value.set(reach.x, reach.y, reach.z, !ship.aboard || !flooded.wetted ? 0 : flooded.covered < 0 ? 2 : 1)
      mirror(camera, 0)
      heard = clamp(9 / Math.max(camera.getWorldPosition(point).distanceTo(boat.position), 9), 0.08, 1)
    },
    advance(t, dt, helm, throttle) {
      ship.step(t, dt, helm, throttle)
      model.updateWorldMatrix(true, false)
      wreck.update(dt, ship, tearLoose)
      cabin.update(dt, model, ship.motion, ship.crippled ? BURST : 1)
      if (ship.crippled) lights.visible = false
      soaking.update(model, dt)
      work(t, dt)
      peelOff(dt)
      stirTheWater(dt)
      streamOff(dt)
      blowOffTheCrests(dt)
      roar(heard)
      const hit = strike(dt)
      slam = Math.max(slam * Math.exp(-2.2 * dt), 0.85 * hit)
      goneFor = ship.drowned ? goneFor + dt : 0
      sinceSplash += dt
      if (hit > 0.3 && sinceSplash > 0.8) {
        sinceSplash = 0
        sound.splash(0.25 + 0.5 * hit)
      }
    },
  }
}
