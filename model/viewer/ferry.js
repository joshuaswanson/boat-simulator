import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { createSounder } from './beneath.js'
import { breaker } from './breaker.js'
import { createDeckWater } from './deck.js'
import { createDrowningCabin } from './drowning-cabin.js'
import { Cars } from './ferry-cars.js'
import { parkCars } from './ferry-car-shapes.js'
import { Ferry } from './ferry-motion.js'
import { BRIDGE_FLOOR, CABIN_DECK, CAR_DECK, FUNNEL_TOP, LINES, STEERING, STERN, SUN_DECK, WHEELHOUSE, breadth, deckHeights } from './ferry-plan.js'
import { indoors, skin, worn } from './ferry-skin.js'
import { mountScreens } from './freighter-screens.js'
import { createFunnelSmoke } from './funnel-smoke.js'
import { createLamps } from './lamps.js'
import { createWalls } from './motoryacht-rain.js'
import { WIND, createWash, seenHeight, squall, weather } from './sea.js'
import { createSplashes } from './spectacle.js'
import { rainfall } from './weather.js'
import { UNWIPED, wetGlass } from './wipers.js'

const { clamp, damp, lerp, smoothstep } = THREE.MathUtils
const KEEP_OUT = new THREE.Vector3(86, 34, 25), WHITE = 0xf4f3ff, WARM = 0xffe6bd
const INSIDE = new THREE.Box3(new THREE.Vector3(...WHEELHOUSE.low), new THREE.Vector3(...WHEELHOUSE.high))
const GONE_UNDER = 14, DECKS_UNDER = 6, SECONDS_BEFORE_ANOTHER = 3, UP = new THREE.Vector3(0, 1, 0)

export const framing = {
  scale: 9, makesItsOwnSpray: true, softest: 1.15,
  outside: new THREE.Vector3(118, 30, 98), target: new THREE.Vector3(0, 9, 0), nearest: 14, indoors: true, sealed: true, farthest: 640, lowest: 1.4,
  closest: ({ x, y, z }) => ((x / KEEP_OUT.x) ** 4 + (y / KEEP_OUT.y) ** 4 + (z / KEEP_OUT.z) ** 4) ** -0.25,
  astern: new THREE.Vector3(-146, 42, 56), asternTarget: new THREE.Vector3(0, 9, 0), arrived: 3, riding: [44, 150],
  shadow: { left: -84, right: 84, top: 62, bottom: -46, near: -130, far: 180 }, softness: 0.14, sunTarget: 10, room: 44,
  seat: { eye: new THREE.Vector3(STEERING.x - 1.15, BRIDGE_FLOOR + 1.76, 0), roundTheSheet: 0, lookAhead: -0.10, steadying: 0 },
}

const ENDS = [-1, 1], spaced = (from, to, step) => Array.from({ length: Math.floor((to - from) / step) + 1 }, (_, k) => from + step * k)
const LAMPS = [
  ...ENDS.flatMap(end => [{ x: end * 40.7, y: BRIDGE_FLOOR + 11.4, z: 0, size: 0.4, colour: WHITE }, { x: end * 41.0, y: BRIDGE_FLOOR + 9.1, z: 0, size: 0.3, colour: WHITE }]),
  { x: 44, y: BRIDGE_FLOOR + 1.0, z: 13.2, size: 0.4, colour: 0x18ff60 }, { x: 44, y: BRIDGE_FLOOR + 1.0, z: -13.2, size: 0.4, colour: 0xff2a18 },
  ...spaced(-14, 14, 7).flatMap(x => ENDS.map(side => ({ x, y: SUN_DECK + 2.5, z: 7.95 * side, size: 0.2, colour: WARM, downward: true }))),
]
const SMOKING = [new THREE.Vector3(-2, FUNNEL_TOP + 0.9, 0)]

async function loadPicture(renderer, name, more = { format: THREE.RedFormat }) {
  const map = await new THREE.TextureLoader().loadAsync(`ferry/${name}.webp`)
  Object.assign(map, { flipY: false, anisotropy: 4, ...more })
  renderer.initTexture(map)
  return map
}

function dress(scene, material, panes) {
  const skins = {}
  scene.updateMatrixWorld(true)
  scene.traverse(part => {
    if (!part.isMesh) return
    const { name } = part.material
    part.material = skins[name] ??= material(name)
    part.castShadow = !part.material.transparent && name !== 'lamp'
    part.receiveShadow = true
    part.frustumCulled = false
    if (part.material.transparent) part.renderOrder = -0.5
    if (name === 'windscreen') panes.push(part)
  })
}

export function createVessel({ renderer, light, drift, spray, sound }) {
  const ship = new Ferry(drift), boat = ship.group, root = new THREE.Group(), model = new THREE.Group(), fromStern = new THREE.Group(), washed = createWash(), rained = new THREE.Group(), cabin = createDrowningCabin(renderer, { ship, root, model, washed, box: INSIDE }), point = new THREE.Vector3(), velocity = new THREE.Vector3()
  const running = { uHigh: { value: 1 }, uLit: worn.uLit, uTime: worn.uTime, uWet: worn.uWet }, smoke = createFunnelSmoke(SMOKING, ship, drift, 0.42), wheel = new THREE.Group()
  const middle = INSIDE.getCenter(new THREE.Vector3()), reach = INSIDE.getSize(new THREE.Vector3()).multiplyScalar(0.5), aside = new THREE.Matrix4().makeTranslation(middle.negate())
  let sounder, screens, slam = 0, sinceSplash = 9, sinceClang = 9, goneFor = 0, heard = 0
  fromStern.position.x = STERN
  wheel.position.copy(STEERING)
  model.position.x = -STERN
  fromStern.add(model)
  boat.add(fromStern)
  washed.uWay = { value: 0 }
  washed.uRun = { value: ship.run }
  const hull = { ...LINES, kind: 'ferry' }, deck = deckHeights(), deckWater = createDeckWater(deck, hull, light, -STERN, washed), { flow } = deckWater
  deckWater.meshes.forEach((mesh, i) => { mesh.renderOrder = -0.45 + 0.1 * i })
  fromStern.add(...deckWater.meshes)
  const cars = new Cars(ship, flow, { splash: plunge, clang }), parked = parkCars(cars, worn)
  model.add(parked.group)
  root.add(boat, smoke.mesh)

  function clang(strength) {
    if (sinceClang < 0.09) return
    sinceClang = 0
    sound.crack(clamp(strength, 0.05, 0.8) * heard)
  }

  function plunge({ x, y, z }, strength) {
    for (let i = 0; i < 90 * strength; i++) {
      const a = 2 * Math.PI * Math.random(), out = (1 + 3.5 * Math.random()) * strength, r = 2.2 * Math.random(), kind = Math.random()
      point.set(x + r * Math.cos(a), y + 0.2, z + r * Math.sin(a))
      velocity.set(Math.cos(a) * out - drift.x, (2.5 + 6.5 * Math.random()) * strength, Math.sin(a) * out - drift.y)
      spray.emit(point, velocity, 1.2, kind < 0.35 ? 'plume' : kind < 0.6 ? 'sheet' : 'drop', 0.9 + 1.4 * Math.random())
    }
    sound.splash(0.5 * strength * heard)
  }

  function breakOn(spot, dt) {
    const { x, z, rise, nx, nz, flare, isBow } = spot, c = Math.cos(ship.heading), s = Math.sin(ship.heading), outX = nx * c + nz * s, outZ = nz * c - nx * s, afloat = 1 - smoothstep(ship.deep, 2, 7)
    const facing = clamp(-(outX * WIND.x + outZ * WIND.y), 0, 1), curling = smoothstep(breaker.height * Math.exp(-((breaker.x - x) ** 2 + (breaker.z - z) ** 2) / 130), 1.3, 5), ploughing = isBow ? smoothstep(ship.speed, 2.5, 9) : 0
    const storm = smoothstep(weather.force, 4.5, 9), hit = afloat * Math.min(smoothstep(rise, 1.4, 5) * storm * (isBow ? 1 : 0.12 + 0.4 * facing) + (isBow ? 0.9 : 0.5) * curling * (0.3 + 0.7 * facing), 1.35)
    spot.burst = Math.max(spot.burst - 2.1 * dt, hit)
    const strength = Math.max(spot.burst, 0.10 * ploughing * afloat * smoothstep(spot.x0, 50, 66))
    if (strength < 0.05) return 0
    const huge = 1 + 1.0 * smoothstep(weather.force, 8, 12) * Math.min(spot.burst, 1)
    for (let i = 0; i < (isBow ? 170 : 75) * strength * dt + Math.random() - 0.4; i++) {
      const power = (0.25 + 0.95 * Math.random() ** 1.5) * (0.5 + strength), r = Math.random(), along = 8 * (Math.random() - 0.5)
      point.set(x + along * c + outX * 0.5, 0, z - along * s + outZ * 0.5)
      point.y = Math.max(seenHeight(point.x, point.z), -3) + 0.3
      const out = (2.0 + 2.6 * flare) * power * huge, up = (4.6 + 3.0 * storm) * huge * power
      velocity.set(outX * out - 0.55 * drift.x, up, outZ * out - 0.55 * drift.y)
      const kind = r < 0.54 ? 'plume' : r < 0.66 ? 'sheet' : r < 0.74 ? 'smoke' : 'drop'
      spray.emit(point, velocity, 2.1 * huge, kind, kind === 'smoke' ? 2.8 + 3 * huge * Math.random() : kind === 'drop' ? 2.8 : kind === 'sheet' ? 2.8 : 1.5 + 1.9 * huge * Math.random())
    }
    return Math.min(hit, 1)
  }

  function blowOffTheCrests(dt) {
    const fury = smoothstep(weather.force, 8.5, 12)
    for (let i = 0; i < 480 * fury * dt; i++) {
      const a = 2 * Math.PI * Math.random(), r = 36 + 190 * Math.random(), x = r * Math.cos(a), z = r * Math.sin(a), y = seenHeight(x, z)
      if (y < 2) continue
      velocity.set(WIND.x * weather.wind * 0.6 - drift.x, 1.5 + 2.5 * Math.random(), WIND.y * weather.wind * 0.6 - drift.y)
      spray.emit(point.set(x, y + 0.3, z), velocity, 2.5, Math.random() < 0.8 ? 'smoke' : 'plume', 2.4 + 4 * Math.random())
    }
  }

  function splashAboard(dt) {
    deckWater.lively(2600 * dt, (at, along, across, vigour) => {
      if (at.y > CAR_DECK + 2.6 || Math.random() > vigour) return
      fromStern.localToWorld(point.copy(at))
      velocity.set(along * 0.6, 0.6 + 2.2 * vigour * Math.random(), across * 0.8).applyAxisAngle(UP, ship.heading)
      velocity.x += ship.velocity.x - drift.x
      velocity.z += ship.velocity.y - drift.y
      spray.emit(point, velocity, 0.8, Math.random() < 0.3 ? 'sheet' : 'drop', 0.9 + 0.7 * Math.random())
    })
  }

  function boil(dt) {
    const venting = smoothstep(ship.foundering, 0, 10)
    for (let i = 0; i < 2600 * venting * dt; i++) {
      const along = 134 * (Math.random() - 0.5), wide = breadth(along, 2), round = Math.random() < 0.5
      boat.localToWorld(point.set(along, round ? -5 + 13 * Math.random() : Math.random() < 0.5 ? -5 : CABIN_DECK, round ? wide * Math.sign(Math.random() - 0.5) : wide * (2 * Math.random() - 1)))
      const sea = seenHeight(point.x, point.z)
      if (Math.abs(point.y - sea) > 0.7) continue
      point.y = sea + 0.1
      velocity.set((Math.random() - 0.5) * 2 - drift.x, 0.6 + 2.6 * Math.random() ** 2, (Math.random() - 0.5) * 2 - drift.y)
      spray.emit(point, velocity, 0.8, Math.random() < 0.12 ? 'sheet' : 'drop', 0.7 + 0.8 * Math.random())
    }
  }

  function work(t, dt) {
    const gloom = Math.max(1 - weather.fair, squall.value)
    worn.uLit.value = damp(worn.uLit.value, ship.deep > DECKS_UNDER ? 0 : lerp(0.05, 1, gloom), 1, dt)
    worn.uWet.value = damp(worn.uWet.value, rainfall(), rainfall() > worn.uWet.value ? 0.6 : 0.03, dt)
    worn.uTime.value = t
    washed.uWay.value = Math.abs(ship.speed) * (ship.showing ?? 1)
    washed.uFoundered.value = ship.deep > DECKS_UNDER
    rained.visible = !washed.uFoundered.value
    wheel.rotation.x = 2.2 * ship.rudder
    screens.draw(t, ship)
    smoke.mesh.visible = ship.deep < DECKS_UNDER
    smoke.advance(dt)
  }

  return {
    ship, washed, root, cars, model: fromStern, aboardWater: cabin.within(deckWater),
    get covered() { return cabin.covered },
    get slam() { return slam },
    get wrecked() { return goneFor > SECONDS_BEFORE_ANOTHER && cabin.closedOver },
    keepDry({ uToShelter, uShelter }) {
      model.updateWorldMatrix(true, false)
      uToShelter.value.copy(model.matrixWorld).invert().premultiply(aside)
      uShelter.value.set(reach.x, reach.y, reach.z, 1)
    },
    async load() {
      const models = new GLTFLoader().setPath('ferry/').setMeshoptDecoder(MeshoptDecoder), whole = new THREE.Group(), panes = [], turning = []
      const [{ scene: body }, { scene: bridge }, { scene: vehicles }, coats, painted, ...pictures] = await Promise.all([models.loadAsync('ferry.glb'), models.loadAsync('bridge.glb'), models.loadAsync('cars.glb'), loadPicture(renderer, 'cars', { colorSpace: THREE.SRGBColorSpace }), loadPicture(renderer, 'cars-paint'), ...['day', 'lamps', 'bridge-day', 'bridge-lamps'].map(name => loadPicture(renderer, name))])
      ;[worn.uDay.value, worn.uLamps.value, indoors.uDay.value, indoors.uLamps.value] = pictures
      parked.fill(vehicles, coats, painted)
      dress(body, name => skin(name), panes)
      dress(bridge, name => skin(name, { lights: indoors, inside: true }), panes)
      let facing
      bridge.traverse(part => { if (part.isMesh && part.material.name === 'facing') facing = part })
      screens = mountScreens(facing, (name, print) => skin(name, { lights: indoors, inside: true, print }))
      facing.removeFromParent()
      const far = bridge.clone(), farScreens = screens.parts.map(part => part.clone())
      const turned = new THREE.Group()
      turned.rotation.y = Math.PI
      turned.add(far, ...farScreens)
      bridge.traverse(part => { if (part.isMesh && part.material.name.startsWith('wheel')) turning.push(part) })
      whole.add(body, bridge, turned, wheel)
      whole.updateMatrixWorld(true)
      for (const part of turning) wheel.attach(part)
      const { roofs, glass } = createWalls(whole, panes), wet = wetGlass(glass, worn.uWet, worn.uTime, { front: 1000, floor: 0, middle: 0 }, UNWIPED)
      cabin.glaze(glass)
      rained.add(wet, createSplashes(roofs, running, { count: 6000, above: CABIN_DECK - 0.4, dry: INSIDE, smallest: 0 }))
      model.add(whole, ...screens.parts, createLamps(LAMPS, running), rained)
      sounder = createSounder(renderer, boat, model)
      return { hull, deck }
    },
    embark(heading) {
      breaker.curls = true
      ship.embark(heading)
      this.renew()
    },
    renew() {
      ship.renew()
      cars.restock()
      flow.depth.fill(0)
      smoke.clear()
      slam = goneFor = 0
      cabin.empty()
      washed.uFoundered.value = false
    },
    sound(camera) {
      cabin.look(worn.uTime.value, camera)
      running.uHigh.value = renderer.domElement.height
      worn.uToShip.value.copy(model.matrixWorld).invert()
      sounder(camera)
      heard = clamp(45 / Math.max(camera.getWorldPosition(point).distanceTo(boat.position), 45), 0.15, 1)
      parked.seen(camera)
    },
    advance(t, dt, helm, throttle) {
      ship.step(t, dt, helm, throttle)
      cabin.update(dt)
      model.updateWorldMatrix(true, false)
      deckWater.update(t, dt, ship, fromStern)
      sinceClang += dt
      cars.advance(t, dt)
      ship.carry(flow, cars, dt)
      parked.update()
      work(t, dt)
      splashAboard(dt)
      blowOffTheCrests(dt)
      if (ship.foundering) boil(dt)
      goneFor = ship.deep > GONE_UNDER ? goneFor + dt : 0
      let hardest = 0
      for (const spot of ship.spots) hardest = Math.max(hardest, breakOn(spot, dt))
      slam = Math.max(slam * Math.exp(-1.2 * dt), hardest * 0.8)
      sinceSplash += dt
      if (hardest > 0.6 && sinceSplash > 1.8) {
        sinceSplash = 0
        sound.splash(0.5 * hardest)
      }
    },
  }
}
