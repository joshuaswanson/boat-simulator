import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { REFERENCE, airscrew, exhaust } from './airboat-engine.js'
import { Airboat } from './airboat-motion.js'
import { BULWARKS, DIALS_FACE, HORN, HUB, LINES, PROP_REACH, RUDDERS, STEM, STERN, STICK, breadth, deckHeights, keelAt, needleAt } from './airboat-plan.js'
import { createPropeller } from './airboat-propeller.js'
import { skin, worn } from './airboat-skin.js'
import { createSounder } from './beneath.js'
import { breaker } from './breaker.js'
import { createDeckWater } from './deck.js'
import { createLamps } from './lamps.js'
import { createMirror } from './mirror.js'
import { WIND, createWash, seenHeight, squall, weather } from './sea.js'
import { rainfall } from './weather.js'

const { clamp, damp, lerp, smoothstep } = THREE.MathUtils
const UP = new THREE.Vector3(0, 1, 0)
const SECONDS_BEFORE_ANOTHER = 3, HARD_OVER = 0.56, PUSHED = 0.26, SWEEP = 2.2
const SLAMS_AT = 2.2, PLANES_AT = 4
const RPM = { idle: 750, most: 3300 }, GEARED = 2.1
const LAMPS = [
  ...[-0.36, -0.12, 0.12, 0.36].map(z => ({ x: -1.52, y: 2.745, z, colour: 0xfff0d2, size: 0.09 })),
  { x: -2.36, y: 3.04, z: 0, colour: 0xfff2e0, size: 0.06 }, { x: 2.67, y: 0.953, z: 0.026, colour: 0x10ff50, size: 0.045 }, { x: 2.67, y: 0.953, z: -0.026, colour: 0xff2010, size: 0.045 },
]
const HANGS = { stick: 'stick', stickgrip: 'stick', rudderport: 'rudderport', rudderportname: 'rudderport', rudderstar: 'rudderstar', rudderstarname: 'rudderstar', propblade: 'propeller', proptip: 'propeller', prophub: 'propeller', needle0: 'needle0', needle1: 'needle1', needle2: 'needle2' }

export const framing = {
  makesItsOwnSpray: true, overTheCrests: true,
  outside: new THREE.Vector3(6.4, 2.9, 7.0), target: new THREE.Vector3(-0.3, 1.0, 0), farTarget: new THREE.Vector3(0, 5.2, 0), nearest: 1.9, farthest: 90, lowest: 0.35,
  astern: new THREE.Vector3(-8.6, 3.1, 3.4), asternTarget: new THREE.Vector3(0, 1.0, 0), arrived: 0.1, riding: [1e3, 2e3],
  shadow: { left: -5, right: 5, top: 5, bottom: -5, near: 18, far: 46 }, sunTarget: 0, sunFollows: true,
  seat: { eye: new THREE.Vector3(-0.30, 2.02, 0), roundTheSheet: 0, lookAhead: -0.20, steadying: 0.4 },
}

async function loadPicture(renderer, name) {
  const map = await new THREE.TextureLoader().loadAsync(`airboat/${name}.webp`)
  Object.assign(map, { flipY: false, anisotropy: 4, format: THREE.RedFormat })
  renderer.initTexture(map)
  return map
}

export function createVessel({ renderer, scene, light, drift, spray, sound }) {
  const ship = new Airboat(drift), boat = ship.group, root = new THREE.Group(), model = new THREE.Group(), fromStern = new THREE.Group(), washed = createWash()
  const point = new THREE.Vector3(), velocity = new THREE.Vector3(), propeller = createPropeller({ at: HUB, reach: PROP_REACH }), stick = new THREE.Group(), rudders = Object.keys(RUDDERS).map(name => Object.assign(new THREE.Group(), { name })), needles = [0, 1, 2].map(k => Object.assign(new THREE.Group(), { name: `needle${k}`, reads: 0 })), running = { uHigh: { value: 1 }, uLit: worn.uLit }
  let firing = 1, sounder, mirror, tiebar, slam = 0, sinceSplash = 9, goneFor = 0, heard = 0, stirred = 0
  fromStern.position.x = STERN
  model.position.x = -STERN
  fromStern.add(model)
  boat.add(fromStern)
  root.add(boat)
  washed.uGlide = { value: ship.glide }
  washed.uSwept = { value: ship.swept }
  stick.position.copy(STICK)
  for (const rudder of rudders) rudder.position.copy(RUDDERS[rudder.name])
  needles.forEach((needle, k) => needle.position.copy(needleAt(k)))
  const hull = { ...LINES, kind: 'airboat' }, deck = deckHeights(), deckWater = createDeckWater(deck, hull, light, -STERN, washed), { flow } = deckWater
  deckWater.meshes.forEach((mesh, i) => { mesh.renderOrder = -0.45 + 0.1 * i })
  fromStern.add(...deckWater.meshes)

  function emit(outX, up, outZ, spread, kind, size) {
    velocity.set(outX, up, outZ).applyAxisAngle(UP, ship.heading)
    velocity.x += ship.flow.x - drift.x
    velocity.z += ship.flow.z - drift.y
    spray.emit(point, velocity, spread, kind, size)
  }

  function peelOff(dt) {
    const pace = Math.hypot(ship.speed, ship.slip), planing = smoothstep(pace, PLANES_AT, 13) * smoothstep(ship.planted, 0.02, 0.2) * (ship.upright > 0.6 ? 1 : 0)
    if (planing) for (let i = Math.floor(900 * planing * dt + Math.random()); i > 0; i--) {
      const side = Math.random() < 0.5 + 0.45 * clamp(ship.slip / 5, -1, 1) ? 1 : -1, x = lerp(STERN + 0.2, 1.9, Math.random() ** 0.8), low = keelAt(x) + 0.03, power = 0.35 + 0.8 * Math.random() ** 1.4
      boat.localToWorld(point.set(x, low, side * (breadth(x, low) + 0.05)))
      const sea = seenHeight(point.x, point.z)
      if (Math.abs(sea - point.y) > 0.22) continue
      point.y = sea + 0.02
      const r = Math.random(), skid = Math.max(side * ship.slip, 0)
      emit(ship.speed * 0.42 * Math.random(), (0.5 + 0.10 * pace + 0.28 * skid) * power, side * (0.8 + 0.20 * pace + 0.55 * skid) * power, 0.4 + 0.1 * skid, r < 0.10 + 0.05 * skid ? 'sheet' : r < 0.12 + 0.05 * skid ? 'mist' : 'drop', r < 0.12 + 0.05 * skid ? 0.5 + 0.10 * skid : 0.5 + 0.3 * Math.random())
    }
  }

  function blowAstern(dt) {
    const height = boat.position.y + HUB.y - seenHeight(point.x, point.z), blast = ship.running ? ship.revs ** 1.5 * (ship.upright > 0.4 ? 1 : 0) * (1 - smoothstep(height, 2.4, 5)) : 0
    for (let i = Math.floor(190 * blast * dt + Math.random()); i > 0; i--) {
      const aft = 0.6 + 5 * Math.random(), turned = 0.8 * ship.rudder * aft * 0.45
      boat.localToWorld(point.set(STERN - aft, 0, turned + (Math.random() - 0.5) * (1.3 + 0.35 * aft)))
      point.y = seenHeight(point.x, point.z) + 0.03
      const r = Math.random()
      emit(-5 - 8 * blast * Math.random(), 0.3 + 0.9 * Math.random(), 6 * ship.rudder * Math.random(), 0.9, r < 0.34 ? 'mist' : 'drop', r < 0.34 ? 0.45 + 0.35 * Math.random() : 0.45)
    }
  }

  function strike(dt) {
    const force = clamp((ship.hit - SLAMS_AT) / 6, 0, 1), fresh = Math.max(force - stirred, 0)
    stirred = Math.max(stirred - 2.5 * dt, force)
    if (fresh > 0.03) for (let i = 520 * fresh + 30; i > 0; i--) {
      const side = Math.random() < 0.5 ? -1 : 1, x = lerp(-1.2, STEM - 0.25, Math.random() ** 0.6), low = keelAt(x) + 0.05, power = (0.3 + 0.9 * Math.random() ** 1.5) * (0.5 + force)
      boat.localToWorld(point.set(x, low, side * (breadth(x, low) + 0.16)))
      point.y = seenHeight(point.x, point.z) + 0.04
      const r = Math.random()
      emit(ship.speed * 0.5 + (x > 1.4 ? 1.4 * power : 0), (1.3 + 2.8 * force) * power, side * (2.0 + 3.6 * force) * power, 0.5 + 0.6 * force, r < 0.22 ? 'burst' : r < 0.40 ? 'sheet' : r < 0.46 ? 'mist' : r < 0.54 ? 'spatter' : 'drop', r < 0.54 ? 0.6 + 0.5 * force : 0.7)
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

  function splashAboard(dt) {
    if (ship.upright > 0.2) deckWater.lively(1500 * dt, (at, along, across, vigour) => {
      if (Math.random() > vigour) return
      fromStern.localToWorld(point.copy(at))
      emit(along * 0.6 + ship.speed, 0.3 + 1.0 * vigour * Math.random(), across * 0.8, 0.6, 'drop')
    })
  }

  function work(dt) {
    const wet = Math.max(rainfall(), 0.8 * slam, ship.upright < 0 ? 1 : 0), gloom = Math.max(1 - weather.fair, squall.value)
    worn.uWet.value = damp(worn.uWet.value, wet, wet > worn.uWet.value ? 0.8 : 0.03, dt)
    worn.uLit.value = damp(worn.uLit.value, ship.drowned > 1.5 ? 0 : lerp(0.05, 1, gloom), ship.drowned ? 6 : 1, dt)
    washed.uFoundered.value = ship.upright < 0.2
    propeller.turn(dt, ship.revs, ship.driven, ship.running ? 0.45 : 1.4)
    for (const rudder of rudders) rudder.rotation.y = -HARD_OVER * ship.rudder
    if (tiebar) tiebar.position.set(tiebar.home.x + HORN * (1 - Math.cos(HARD_OVER * ship.rudder)), tiebar.home.y, tiebar.home.z - HORN * Math.sin(HARD_OVER * ship.rudder))
    stick.rotation.z = PUSHED * ship.rudder
    const alive = ship.running ? 1 : 0, shares = [(ship.driven ? lerp(RPM.idle, RPM.most, ship.revs) : RPM.most * propeller.pace) / 4000, Math.hypot(ship.speed, ship.slip) / 22, alive * (0.42 + 0.22 * Math.sqrt(ship.revs))]
    needles.forEach((needle, k) => {
      needle.reads = damp(needle.reads, clamp(shares[k], 0, 1), 7, dt)
      needle.quaternion.setFromAxisAngle(DIALS_FACE, SWEEP * (1 - 2 * needle.reads))
    })
  }

  function roar(loud) {
    const rpm = ship.driven ? lerp(RPM.idle, RPM.most, clamp(ship.revs, 0, 1)) : RPM.most * propeller.pace, near = loud * smoothstep(rpm, 60, 500), work_ = clamp(ship.revs, 0, 1)
    firing = damp(firing, ship.driven ? 1 : 0.12, 5, 1 / 60)
    sound.motor('exhaust', exhaust, near * firing * (0.34 + 0.50 * work_), Math.max(rpm / 60 * 4 / REFERENCE.firing, 0.05), lerp(700, 5200, work_) * lerp(0.35, 1, loud))
    sound.motor('airscrew', airscrew, near * 0.85 * work_ ** 1.6, Math.max(rpm / 60 / GEARED * 3 / REFERENCE.beats, 0.05), lerp(900, 7000, work_) * lerp(0.35, 1, loud))
  }

  return {
    ship, washed, root, model: fromStern, aboardWater: deckWater, bulwarks: BULWARKS,
    get slam() { return slam },
    get wrecked() { return goneFor > SECONDS_BEFORE_ANOTHER },
    async load() {
      const [{ scene: craft }, ...light] = await Promise.all([new GLTFLoader().setPath('airboat/').setMeshoptDecoder(MeshoptDecoder).loadAsync('airboat.glb'), ...['day', 'lamps'].map(name => loadPicture(renderer, name))])
      ;[worn.uDay.value, worn.uLamps.value] = light
      const hung = { stick, propeller: propeller.group, ...Object.fromEntries([...rudders, ...needles].map(group => [group.name, group])) }, moving = Object.fromEntries(Object.keys(hung).map(name => [name, []])), skins = {}
      const whole = new THREE.Group()
      whole.add(craft, ...Object.values(hung), propeller.disc)
      whole.updateMatrixWorld(true)
      craft.traverse(part => {
        if (!part.isMesh) return
        const { name } = part.material
        part.material = skins[name] ??= skin(name)
        part.castShadow = part.receiveShadow = !part.material.transparent || Boolean(HANGS[name])
        part.frustumCulled = false
        if (part.material.transparent) part.renderOrder = 1
        if (HANGS[name]) moving[HANGS[name]].push(part)
        if (name === 'tiebar') tiebar = part
      })
      propeller.fit(moving.propeller)
      for (const [name, parts] of Object.entries(moving)) if (name !== 'propeller') for (const part of parts) hung[name].attach(part)
      tiebar.home = tiebar.position.clone()
      model.add(whole, createLamps(LAMPS, running))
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
      running.uHigh.value = renderer.domElement.height
      worn.uToShip.value.copy(model.matrixWorld).invert()
      if (!ship.bed) {
        sounder(camera)
        mirror(camera, 0)
      }
      const far = camera.getWorldPosition(point).distanceTo(boat.position)
      heard = clamp(6 / Math.max(far, 6), 0.08, 1)
    },
    advance(t, dt, helm, throttle) {
      ship.step(t, dt, helm, throttle)
      model.updateWorldMatrix(true, false)
      deckWater.update(t, dt, ship, fromStern)
      ship.carry(flow, dt)
      work(dt)
      peelOff(dt)
      blowAstern(dt)
      splashAboard(dt)
      blowOffTheCrests(dt)
      roar(heard)
      const hit = strike(dt)
      slam = Math.max(slam * Math.exp(-2.2 * dt), 0.9 * hit)
      goneFor = ship.drowned ? goneFor + dt : 0
      sinceSplash += dt
      if (hit > 0.35 && sinceSplash > 0.8) {
        sinceSplash = 0
        sound.splash(0.25 + 0.5 * hit)
      }
    },
  }
}
