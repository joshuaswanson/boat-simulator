import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { createSounder } from './beneath.js'
import { breaker } from './breaker.js'
import { createDeckWater } from './deck.js'
import { createDrowningCabin } from './drowning-cabin.js'
import { createLamps } from './lamps.js'
import { createLooseView } from './loose-view.js'
import { Loose } from './loose.js'
import { createMirror } from './mirror.js'
import { createVenting } from './foundering.js'
import { deckHeights } from './motoryacht-decks.js'
import { MotorYacht } from './motoryacht-motion.js'
import { LINES, PLATFORM, STEM, STERN, UPPER, breadth } from './motoryacht-plan.js'
import { PLAN } from './motoryacht/deck-plan.js'
import { KINDS, LAYOUT } from './motoryacht/furniture.js'
import { skin, worn } from './motoryacht-skin.js'
import { createWalls } from './motoryacht-rain.js'
import { openWater } from './open-water.js'
import { POOL, createPool } from './pool.js'
import { WIND, createWash, seenHeight, squall, weather } from './sea.js'
import { createSplashes } from './spectacle.js'
import { rainfall } from './weather.js'
import { loadWheelhouse } from './wheelhouse.js'
import { WHEELHOUSE_WIPERS, wetGlass } from './wipers.js'

const { clamp, damp, lerp, smoothstep } = THREE.MathUtils
const KEEP_OUT = new THREE.Vector3(28.5, 11.5, 7.5)
const GONE_UNDER = 17, DECKS_UNDER = 3, SECONDS_BEFORE_ANOTHER = 3
const INSIDE = new THREE.Box3(new THREE.Vector3(3.6, UPPER, -3.0), new THREE.Vector3(8.35, UPPER + 2.35, 3.0))
const SCANNERS = { scanner: [new THREE.Vector3(-2.18, 11.6, 0), 2.5], sweeper: [new THREE.Vector3(-2.80, 12.46, 0), 4.4] }
const UP = new THREE.Vector3(0, 1, 0)
const WARM = 0xffd6a0, WHITE = 0xfff1da

export const framing = {
  scale: 3.7, makesItsOwnSpray: true, softest: 1.15,
  outside: new THREE.Vector3(-60, 17, 62), target: new THREE.Vector3(0, 4.6, 0), nearest: 9, farthest: 330, lowest: 1.1, indoors: true, sealed: true,
  closest: ({ x, y, z }) => ((x / KEEP_OUT.x) ** 4 + (y / KEEP_OUT.y) ** 4 + (z / KEEP_OUT.z) ** 4) ** -0.25,
  astern: new THREE.Vector3(-66, 17, 24), asternTarget: new THREE.Vector3(0, 4.6, 0), arrived: 0.9, riding: [16, 80],
  shadow: { left: -30, right: 30, top: 27, bottom: -26, near: -30, far: 95 }, softness: 0.045, sunTarget: 5, room: 14,
  seat: { eye: new THREE.Vector3(5.62, UPPER + 1.58, 0), roundTheSheet: 0, lookAhead: -0.19, steadying: 0.1 },
}

const LAMPS = [
  ...[3.4, 3.8, 4.25].map(h => ({ x: -4.0, y: 10 + h, z: 0, size: 0.34, colour: WHITE })),
  { x: 5.5, y: UPPER + 0.62, z: 3.16, size: 0.34, colour: 0x18ff60 }, { x: 5.5, y: UPPER + 0.62, z: -3.16, size: 0.34, colour: 0xff2a18 }, { x: -21.2, y: 3.42, z: 0, size: 0.3, colour: WHITE },
  ...[-19, -16.4, -13.8].flatMap(x => [-1.2, 1.2].map(z => ({ x: x + 1, y: UPPER - 0.32, z, size: 0.16, colour: WARM, downward: true }))),
  ...[-9, -6, -3].flatMap(x => [-1.9, 1.9].map(z => ({ x: x + 5, y: 9.74, z, size: 0.16, colour: WARM, downward: true }))),
]

async function loadPicture(renderer, name) {
  const map = await new THREE.TextureLoader().loadAsync(`motoryacht/${name}.webp`)
  Object.assign(map, { flipY: false, anisotropy: 4, format: THREE.RedFormat })
  renderer.initTexture(map)
  return map
}

export function createVessel({ renderer, scene, light, drift, spray, sound }) {
  const ship = new MotorYacht(drift), boat = ship.group, root = new THREE.Group(), model = new THREE.Group(), fromStern = new THREE.Group(), washed = createWash(), rained = new THREE.Group(), cabin = createDrowningCabin(renderer, { ship, root, model, washed, box: INSIDE }), point = new THREE.Vector3(), velocity = new THREE.Vector3()
  const running = { uHigh: { value: 1 }, uLit: worn.uLit, uTime: worn.uTime, uWet: worn.uWet }, turning = [], turned = new THREE.Matrix4()
  const indoors = INSIDE.getCenter(new THREE.Vector3()), reach = INSIDE.getSize(new THREE.Vector3()).multiplyScalar(0.5), aside = new THREE.Matrix4().makeTranslation(indoors.negate())
  let furniture, wheelhouse, beacons, sounder, mirror, slam = 0, sinceSplash = 9, sinceKnock = 9, goneFor = 0
  const vent = createVenting(ship, { spray, drift, breadth, stern: STERN, length: LINES.length, low: 0, high: 9, rate: 1900 })
  fromStern.position.x = STERN
  model.position.x = -STERN
  fromStern.add(model)
  boat.add(fromStern)
  root.add(boat)
  washed.uWay = { value: 0 }
  washed.uRun = { value: ship.run }
  washed.uDeckLit = worn.uLit
  const hull = { ...LINES, kind: 'yacht' }, deck = deckHeights(), deckWater = createDeckWater(deck, hull, light, -STERN, washed), { planeAt, depthOver } = openWater(model), aboardWater = { ...deckWater, planeAt, depthOver }
  deckWater.meshes.forEach((mesh, i) => { mesh.renderOrder = -0.45 + 0.1 * i })
  fromStern.add(...deckWater.meshes)
  const pool = createPool(light, spray), loose = new Loose(ship, { kinds: KINDS, layout: LAYOUT, plan: PLAN, hull: { breadth, stern: STERN, stem: STEM, top: 5.7, clear: 5.5 } }, { splash: plunge, thump: knock, pool }), pull = new Float64Array(3)
  model.add(pool.group)

  function breakOn(spot, dt) {
    const { x, z, rise, nx, nz, flare, isBow } = spot, c = Math.cos(ship.heading), s = Math.sin(ship.heading), outX = nx * c + nz * s, outZ = nz * c - nx * s, afloat = 1 - smoothstep(ship.deep, 1, 4)
    const facing = clamp(-(outX * WIND.x + outZ * WIND.y), 0, 1), curling = smoothstep(breaker.height * Math.exp(-((breaker.x - x) ** 2 + (breaker.z - z) ** 2) / 70), 1.2, 5), ploughing = isBow ? smoothstep(ship.speed, 3.2, 8) : 0
    const storm = smoothstep(weather.force, 4, 9), hit = afloat * Math.min(smoothstep(rise, 1.7, 6.5) * storm * (isBow ? 1 : 0.10 + 0.4 * facing) + (isBow ? 0.8 : 0.5) * curling * (0.3 + 0.7 * facing), 1.3)
    spot.burst = Math.max(spot.burst - 2.6 * dt, hit)
    const strength = Math.max(spot.burst, 0.13 * ploughing * afloat * smoothstep(spot.x0, 14, 20))
    if (strength < 0.05) return 0
    const huge = 1 + 0.7 * smoothstep(weather.force, 8.5, 12) * Math.min(spot.burst, 1)
    for (let i = 0; i < (isBow ? 260 : 70) * strength * dt + Math.random() - 0.4; i++) {
      const power = (0.25 + 0.95 * Math.random() ** 1.5) * (0.5 + strength), r = Math.random(), along = 1.9 * (Math.random() - 0.5)
      point.set(x + along * c + outX * 0.15, 0, z - along * s + outZ * 0.15)
      point.y = Math.max(seenHeight(point.x, point.z), -2) + 0.1
      const out = (1.5 + 2.6 * flare) * power * huge, up = (2.6 + 3.6 * storm * Math.min(spot.burst + 0.25, 1)) * huge * power
      velocity.set(outX * out + 0.45 * ship.speed * c - drift.x, up, outZ * out - 0.45 * ship.speed * s - drift.y)
      const kind = strength < 0.3 ? r < 0.12 ? 'mist' : 'drop' : r < 0.30 ? 'burst' : r < 0.30 + 0.24 * Math.min(spot.burst, 1) ? 'plume' : r < 0.62 ? 'sheet' : r < 0.70 ? 'mist' : 'drop'
      spray.emit(point, velocity, 0.9 * huge, kind, kind === 'plume' ? 0.9 + 0.9 * huge * Math.random() : kind === 'drop' ? 1.3 : kind === 'mist' ? 1.6 : 1.1 + 0.9 * Math.random())
    }
    return Math.min(hit, 1)
  }

  function blowOffTheCrests(dt) {
    const fury = smoothstep(weather.force, 8, 12)
    for (let i = 0; i < 420 * fury * dt; i++) {
      const a = 2 * Math.PI * Math.random(), r = 18 + 90 * Math.random(), x = r * Math.cos(a), z = r * Math.sin(a), y = seenHeight(x, z)
      if (y < 1.7) continue
      velocity.set(WIND.x * weather.wind * 0.6 - drift.x, 1.2 + 2 * Math.random(), WIND.y * weather.wind * 0.6 - drift.y)
      spray.emit(point.set(x, y + 0.2, z), velocity, 2, Math.random() < 0.8 ? 'smoke' : 'plume', 1.5 + 2.4 * Math.random())
    }
  }

  function plunge(thing, size) {
    for (let i = 0; i < 26 + 150 * size; i++) {
      const a = 2 * Math.PI * Math.random(), r = thing.shape.radius * (0.3 + 0.7 * Math.random()), out = (0.6 + 1.8 * Math.random()) * (0.5 + size), up = (1.2 + 3.4 * Math.random()) * (0.35 + 0.75 * size)
      point.set(thing.x + r * Math.cos(a), 0, thing.z + r * Math.sin(a))
      point.y = seenHeight(point.x, point.z) + 0.05
      velocity.set(out * Math.cos(a) - drift.x, up, out * Math.sin(a) - drift.y)
      spray.emit(point, velocity, 0.4, Math.random() < 0.35 ? 'sheet' : 'drop', 0.7 + 0.5 * size)
    }
    if (size > 0.35) sound.splash(0.3 * Math.min(size, 1))
  }

  function knock(force) {
    if (sinceKnock < 0.25 || force < 0.2) return
    sinceKnock = 0
    sound.crack(0.18 * force)
  }

  function splashAboard(dt) {
    deckWater.lively(7000 * dt, (at, along, across, vigour) => {
      if (Math.random() > vigour) return
      fromStern.localToWorld(point.copy(at))
      velocity.set(along * 0.6 + ship.speed, 0.5 + 1.6 * vigour * Math.random(), across * 0.8).applyAxisAngle(UP, ship.heading)
      velocity.x -= drift.x
      velocity.z -= drift.y
      spray.emit(point, velocity, 0.9, Math.random() < 0.2 ? 'sheet' : 'drop')
    })
  }

  function slosh(t, dt) {
    model.updateWorldMatrix(true, false)
    deckWater.update(t, dt, ship, fromStern)
    loose.update(t, dt, deckWater.flow, worn.uWet.value)
    loose.motion.at(POOL.x, POOL.deck + 0.4, 0, pull)
    pool.update(dt, pull, velocity.set(0, ship.heave.speed, 0))
    for (const thing of loose.awake ?? []) if (Math.hypot(thing.x - POOL.x, thing.z) < 0.9 && thing.y - thing.shape.half[1] < pool.levelAt(thing.x, thing.z)) pool.water.stir(thing.x, thing.z, dt * 6 * Math.min(Math.hypot(thing.vx, thing.vy, thing.vz), 4))
    furniture.show(dt)
    splashAboard(dt)
  }

  function work(t, dt) {
    const gloom = Math.max(1 - weather.fair, squall.value), drowned = ship.deep > DECKS_UNDER || ship.over > 7
    worn.uLit.value = damp(worn.uLit.value, drowned ? 0 : lerp(0.05, 1, gloom), drowned ? 4 : 1, dt)
    worn.uWet.value = damp(worn.uWet.value, rainfall(), rainfall() > worn.uWet.value ? 0.6 : 0.03, dt)
    worn.uTime.value = t
    washed.uWay.value = Math.abs(ship.speed) * ship.showing
    washed.uFoundered.value = drowned
    rained.visible = pool.group.visible = !washed.uFoundered.value
    wheelhouse.room.visible = ship.aboard || !drowned
    for (const { part, still, hub, pace } of turning) part.matrix.copy(still).premultiply(turned.makeRotationY(-pace * t)).premultiply(turned.makeTranslation(hub))
    wheelhouse.work(t, ship, gloom)
  }

  function lookFrom(camera) {
    worn.uToYacht.value.copy(model.matrixWorld).invert()
    camera.getWorldPosition(worn.uEye.value).applyMatrix4(worn.uToYacht.value)
  }

  return {
    ship, washed, root, model: fromStern, aboardWater: cabin.within(aboardWater),
    get covered() { return cabin.covered },
    get slam() { return slam },
    get wrecked() { return goneFor > SECONDS_BEFORE_ANOTHER && cabin.closedOver },
    keepDry({ uToShelter, uShelter }) {
      model.updateWorldMatrix(true, false)
      uToShelter.value.copy(model.matrixWorld).invert().premultiply(aside)
      uShelter.value.set(reach.x, reach.y, reach.z, 1)
    },
    async load() {
      const [{ scene: yacht }, room, day, lamps, stowed] = await Promise.all([new GLTFLoader().setPath('motoryacht/').setMeshoptDecoder(MeshoptDecoder).loadAsync('motoryacht.glb'), loadWheelhouse(renderer), loadPicture(renderer, 'day'), loadPicture(renderer, 'lamps'), createLooseView(renderer, loose)])
      const skins = {}, panes = []
      wheelhouse = room
      furniture = stowed
      worn.uDay.value = day
      worn.uLamps.value = lamps
      yacht.updateMatrixWorld(true)
      yacht.traverse(part => {
        if (!part.isMesh) return
        const { name } = part.material
        part.material = skins[name] ??= skin(name)
        part.castShadow = !part.material.transparent && name !== 'lamp'
        part.receiveShadow = true
        part.frustumCulled = false
        if (part.material.transparent) part.renderOrder = -0.5
        if (name === 'windscreen') panes.push(part)
      })
      for (const [name, [hub, pace]] of Object.entries(SCANNERS)) {
        const part = yacht.getObjectByName(name)
        part.updateMatrix()
        part.matrixAutoUpdate = false
        turning.push({ part, hub, pace, still: part.matrix.clone().premultiply(turned.makeTranslation(hub.clone().negate())) })
      }
      wheelhouse.room.position.y = UPPER
      const { roofs, glass } = createWalls(yacht, panes, WHEELHOUSE_WIPERS, UPPER)
      const wet = wetGlass(glass, worn.uWet, worn.uTime, { front: 1000, floor: 0, middle: 0 }, WHEELHOUSE_WIPERS)
      beacons = createLamps(LAMPS, running)
      cabin.glaze(glass)
      rained.add(wet, createSplashes(roofs, running, { count: 5000, above: PLATFORM - 0.2, dry: INSIDE, smallest: 0 }))
      model.add(yacht, furniture.group, wheelhouse.room, beacons, rained)
      sounder = createSounder(renderer, boat, model)
      mirror = createMirror(renderer, scene, root, [wet], { sunlit: true })
      return { hull, deck }
    },
    embark(heading) {
      breaker.curls = true
      ship.embark(heading)
      this.renew()
    },
    renew() {
      ship.renew()
      loose.restock()
      pool.renew()
      deckWater.flow.depth.fill(0)
      slam = goneFor = 0
      cabin.empty()
      washed.uFoundered.value = false
    },
    sound(camera) {
      cabin.look(worn.uTime.value, camera)
      running.uHigh.value = renderer.domElement.height
      lookFrom(camera)
      beacons.visible = !INSIDE.containsPoint(worn.uEye.value)
      wheelhouse.show(worn.uEye.value.distanceTo(wheelhouse.room.position) < 13)
      sounder(camera)
      mirror(camera, 0)
    },
    advance(t, dt, helm, throttle) {
      ship.step(t, dt, helm, throttle)
      cabin.update(dt)
      sinceKnock += dt
      slosh(t, dt)
      work(t, dt)
      blowOffTheCrests(dt)
      if (ship.foundering) vent(dt)
      goneFor = ship.deep > GONE_UNDER ? goneFor + dt : 0
      let hardest = 0
      for (const spot of ship.spots) hardest = Math.max(hardest, breakOn(spot, dt))
      slam = Math.max(slam * Math.exp(-1.7 * dt), hardest * 0.8)
      sinceSplash += dt
      if (hardest > 0.55 && sinceSplash > 1.5) {
        sinceSplash = 0
        sound.splash(0.55 * hardest)
      }
    },
  }
}
