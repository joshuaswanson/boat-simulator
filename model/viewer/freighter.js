import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { createSounder } from './beneath.js'
import { breaker } from './breaker.js'
import { createDrowningCabin } from './drowning-cabin.js'
import { createField } from './field.js'
import { Cargo } from './freighter-cargo.js'
import { createContainers } from './freighter-containers.js'
import { createVenting } from './foundering.js'
import { Freighter } from './freighter-motion.js'
import { BRIDGE_FLOOR, DECK, FUNNEL_TOP, LINES, STEERING, STERN, WHEELHOUSE, breadth } from './freighter-plan.js'
import { mountScreens } from './freighter-screens.js'
import { indoors, skin, worn } from './freighter-skin.js'
import { createFunnelSmoke } from './funnel-smoke.js'
import { createLamps } from './lamps.js'
import { createWalls } from './motoryacht-rain.js'
import { openWater } from './open-water.js'
import { WIND, createWash, seenHeight, squall, weather } from './sea.js'
import { createSplashes } from './spectacle.js'
import { rainfall } from './weather.js'
import { UNWIPED, wetGlass } from './wipers.js'

const { clamp, damp, lerp, smoothstep } = THREE.MathUtils
const KEEP_OUT = new THREE.Vector3(120, 50, 32), WHITE = 0xf4f3ff
const INSIDE = new THREE.Box3(new THREE.Vector3(...WHEELHOUSE.low), new THREE.Vector3(...WHEELHOUSE.high))

const GONE_UNDER = 52, DECKS_UNDER = 9, SECONDS_BEFORE_ANOTHER = 3

export const framing = {
  scale: 10, makesItsOwnSpray: true, softest: 1.15,
  outside: new THREE.Vector3(176, 44, 150), target: new THREE.Vector3(0, 16, 0), nearest: 14, indoors: true, sealed: true, farthest: 760, lowest: 1.4,
  closest: ({ x, y, z }) => ((x / KEEP_OUT.x) ** 4 + (y / KEEP_OUT.y) ** 4 + (z / KEEP_OUT.z) ** 4) ** -0.25,
  astern: new THREE.Vector3(-215, 62, 78), asternTarget: new THREE.Vector3(0, 16, 0), arrived: 3, riding: [60, 200],
  shadow: { left: -120, right: 120, top: 100, bottom: -66, near: -170, far: 250 }, softness: 0.14, sunTarget: 14, room: 52,
  seat: { eye: new THREE.Vector3(-48.6, BRIDGE_FLOOR + 1.80, 0), roundTheSheet: 0, lookAhead: -0.10, steadying: 0 },
}

const LAMPS = [
  { x: 89.7, y: 23.3, z: 0, size: 0.5, colour: WHITE }, { x: -48.4, y: 43.7, z: 0, size: 0.5, colour: WHITE }, { x: -103.3, y: 10.25, z: 0, size: 0.4, colour: WHITE },
  { x: -47.2, y: BRIDGE_FLOOR + 0.62, z: 17, size: 0.5, colour: 0x18ff60 }, { x: -46.4, y: BRIDGE_FLOOR + 0.6, z: -17, size: 0.5, colour: 0xff2a18 },
  ...[[-43.75, 12.2, 29.5], [-43.75, 4.2, 29.5], [-52.2, 12.4, 27.5], [-58.3, 3.6, 31.5]].flatMap(([x, z, y]) => [-1, 1].map(side => ({ x, y, z: z * side, size: 0.55, colour: WHITE, downward: true }))),
  ...Array.from({ length: 8 }, (_, k) => DECK + 2.75 * k + 2.3).flatMap(y => [-1, 1].map(side => ({ x: -52.2, y, z: 10.5 * side, size: 0.14, colour: WHITE }))),
]
const SMOKING = [new THREE.Vector3(-54.9, FUNNEL_TOP + 0.5, 0)]

async function loadPicture(renderer, name) {
  const map = await new THREE.TextureLoader().loadAsync(`freighter/${name}.webp`)
  Object.assign(map, { flipY: false, anisotropy: 4, format: THREE.RedFormat })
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
  const ship = new Freighter(drift), boat = ship.group, root = new THREE.Group(), model = new THREE.Group(), fromStern = new THREE.Group(), washed = createWash(), rained = new THREE.Group(), cabin = createDrowningCabin(renderer, { ship, root, model, washed, box: INSIDE }), point = new THREE.Vector3(), velocity = new THREE.Vector3()
  const running = { uHigh: { value: 1 }, uLit: worn.uLit, uTime: worn.uTime, uWet: worn.uWet }, smoke = createFunnelSmoke(SMOKING, ship, drift, 0.6), wheel = new THREE.Group()
  const middle = INSIDE.getCenter(new THREE.Vector3()), reach = INSIDE.getSize(new THREE.Vector3()).multiplyScalar(0.5), aside = new THREE.Matrix4().makeTranslation(middle.negate())
  let sounder, screens, slam = 0, sinceSplash = 9, goneFor = 0
  const vent = createVenting(ship, { spray, drift, breadth, stern: STERN, length: LINES.length, low: -2, high: 24, rate: 5200 })
  const cargo = new Cargo(ship, { splash: plunge, clang: (strength, [x]) => sound.crack(strength * (heardFrom.distanceTo(point.set(x, 20, 0)) < 60 ? 1 : 0.6)) }), containers = createContainers(cargo, worn), heardFrom = new THREE.Vector3()
  fromStern.position.x = STERN
  wheel.position.copy(STEERING)
  model.position.x = -STERN
  fromStern.add(model)
  boat.add(fromStern)
  root.add(boat, smoke.mesh)
  washed.uDrowned.value = createField(new Float32Array(4), 1, 1, THREE.RGBAFormat)
  washed.uWay = { value: 0 }
  washed.uRun = { value: ship.run }
  const aboardWater = openWater(model), flat = Array(4).fill(0)

  function plunge({ p: [x, , z], half: [long] }, pace) {
    const huge = clamp(pace / 14, 0.35, 1.5), y = seenHeight(x, z)
    for (let i = 0; i < 150 * huge; i++) {
      const a = 2 * Math.PI * Math.random(), r = Math.sqrt(Math.random()), up = (5 + 11 * Math.random() ** 1.6) * huge, kind = Math.random()
      point.set(x + long * r * Math.cos(a), y + 0.3, z + long * 0.7 * r * Math.sin(a))
      velocity.set((2 + 4 * Math.random()) * huge * Math.cos(a) - drift.x, up, (2 + 4 * Math.random()) * huge * Math.sin(a) - drift.y)
      spray.emit(point, velocity, 2.2, kind < 0.55 ? 'plume' : kind < 0.7 ? 'sheet' : kind < 0.85 ? 'smoke' : 'drop', kind < 0.55 ? 1.5 + 2.2 * Math.random() : 3 + 3 * Math.random())
    }
    sound.splash(clamp(0.9 * huge, 0.3, 1), clamp((x - heardFrom.x) / 200, -0.6, 0.6))
  }

  function breakOn(spot, dt) {
    const { x, z, rise, nx, nz, flare, isBow } = spot, c = Math.cos(ship.heading), s = Math.sin(ship.heading), outX = nx * c + nz * s, outZ = nz * c - nx * s, afloat = 1 - smoothstep(ship.deep, 5, 12)
    const facing = clamp(-(outX * WIND.x + outZ * WIND.y), 0, 1), curling = smoothstep(breaker.height * Math.exp(-((breaker.x - x) ** 2 + (breaker.z - z) ** 2) / 160), 1.5, 6), ploughing = isBow ? smoothstep(ship.speed, 3, 11) : 0
    const storm = smoothstep(weather.force, 5, 9.5), hit = afloat * Math.min(smoothstep(rise, 1.6, 5.5) * storm * (isBow ? 1 : 0.12 + 0.4 * facing) + (isBow ? 0.9 : 0.5) * curling * (0.3 + 0.7 * facing), 1.35)
    spot.burst = Math.max(spot.burst - 1.9 * dt, hit)
    const strength = Math.max(spot.burst, 0.10 * ploughing * afloat * smoothstep(spot.x0, 76, 94))
    if (strength < 0.05) return 0
    const huge = 1 + 1.3 * smoothstep(weather.force, 8.5, 12) * Math.min(spot.burst, 1)
    for (let i = 0; i < (isBow ? 190 : 80) * strength * dt + Math.random() - 0.4; i++) {
      const power = (0.25 + 0.95 * Math.random() ** 1.5) * (0.5 + strength), r = Math.random(), along = 11 * (Math.random() - 0.5)
      point.set(x + along * c + outX * 0.6, 0, z - along * s + outZ * 0.6)
      point.y = Math.max(seenHeight(point.x, point.z), -3) + 0.4
      const out = (2.2 + 3 * flare) * power * huge, up = (5.4 + 3.2 * storm) * huge * power
      velocity.set(outX * out - 0.55 * drift.x, up, outZ * out - 0.55 * drift.y)
      const kind = r < 0.56 ? 'plume' : r < 0.66 ? 'sheet' : r < 0.76 ? 'smoke' : 'drop'
      spray.emit(point, velocity, 2.6 * huge, kind, kind === 'smoke' ? 3.5 + 4 * huge * Math.random() : kind === 'drop' ? 3.5 : kind === 'sheet' ? 3.5 : 1.8 + 2.3 * huge * Math.random())
    }
    return Math.min(hit, 1)
  }

  function blowOffTheCrests(dt) {
    const fury = smoothstep(weather.force, 8.5, 12)
    for (let i = 0; i < 520 * fury * dt; i++) {
      const a = 2 * Math.PI * Math.random(), r = 50 + 240 * Math.random(), x = r * Math.cos(a), z = r * Math.sin(a), y = seenHeight(x, z)
      if (y < 2) continue
      velocity.set(WIND.x * weather.wind * 0.6 - drift.x, 1.5 + 2.5 * Math.random(), WIND.y * weather.wind * 0.6 - drift.y)
      spray.emit(point.set(x, y + 0.3, z), velocity, 2.5, Math.random() < 0.8 ? 'smoke' : 'plume', 3 + 5 * Math.random())
    }
  }

  function work(t, dt) {
    const gloom = Math.max(1 - weather.fair, squall.value), drowned = ship.deep > DECKS_UNDER || ship.over > 12
    worn.uLit.value = damp(worn.uLit.value, drowned ? 0 : lerp(0.05, 1, gloom), drowned ? 4 : 1, dt)
    worn.uWet.value = damp(worn.uWet.value, rainfall(), rainfall() > worn.uWet.value ? 0.6 : 0.03, dt)
    worn.uTime.value = t
    washed.uWay.value = Math.abs(ship.speed) * ship.showing
    washed.uFoundered.value = drowned
    rained.visible = !washed.uFoundered.value
    smoke.mesh.visible = !drowned
    wheel.rotation.x = 2.2 * ship.rudder
    screens.draw(t, ship)
    smoke.advance(dt)
  }

  return {
    ship, cargo, washed, root, model: fromStern, aboardWater: cabin.within(aboardWater),
    get covered() { return cabin.covered },
    get slam() { return slam },
    get wrecked() { return goneFor > SECONDS_BEFORE_ANOTHER && cabin.closedOver },
    keepDry({ uToShelter, uShelter }) {
      model.updateWorldMatrix(true, false)
      uToShelter.value.copy(model.matrixWorld).invert().premultiply(aside)
      uShelter.value.set(reach.x, reach.y, reach.z, 1)
    },
    async load() {
      const models = new GLTFLoader().setPath('freighter/').setMeshoptDecoder(MeshoptDecoder), whole = new THREE.Group(), panes = [], turning = []
      const [{ scene: freighter }, { scene: bridge }, ...light] = await Promise.all([models.loadAsync('freighter.glb'), models.loadAsync('bridge.glb'), ...['day', 'lamps', 'bridge-day', 'bridge-lamps'].map(name => loadPicture(renderer, name))])
      ;[worn.uDay.value, worn.uLamps.value, indoors.uDay.value, indoors.uLamps.value] = light
      dress(freighter, name => skin(name), panes)
      dress(bridge, name => skin(name, { lights: indoors, inside: true }), panes)
      bridge.traverse(part => { if (part.isMesh && part.material.name.startsWith('wheel')) turning.push(part) })
      whole.add(freighter, bridge, wheel)
      whole.updateMatrixWorld(true)
      let facing
      bridge.traverse(part => { if (part.isMesh && part.material.name === 'facing') facing = part })
      screens = mountScreens(facing, (name, print) => skin(name, { lights: indoors, inside: true, print }))
      facing.removeFromParent()
      for (const part of turning) wheel.attach(part)
      const { roofs, glass } = createWalls(whole, panes), wet = wetGlass(glass, worn.uWet, worn.uTime, { front: 1000, floor: 0, middle: 0 }, UNWIPED)
      cabin.glaze(glass)
      rained.add(wet, createSplashes(roofs, running, { count: 9000, above: DECK - 0.4, dry: INSIDE, smallest: 0 }))
      model.add(whole, ...screens.parts, containers.group, createLamps(LAMPS, running), rained)
      sounder = createSounder(renderer, boat, model)
      return { hull: { ...LINES, kind: 'freighter' }, deck: { cell: 1, start: 0, columns: 2, rows: 2, top: flat, below: flat, hooded: flat } }
    },
    embark(heading) {
      breaker.curls = true
      ship.embark(heading)
      this.renew()
    },
    renew() {
      ship.renew()
      cargo.restock()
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
      model.worldToLocal(camera.getWorldPosition(heardFrom))
    },
    advance(t, dt, helm, throttle) {
      ship.step(t, dt, helm, throttle)
      cabin.update(dt)
      cargo.advance(dt)
      containers.update()
      work(t, dt)
      blowOffTheCrests(dt)
      if (ship.foundering) vent(dt)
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
