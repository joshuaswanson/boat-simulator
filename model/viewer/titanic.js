import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { createSounder } from './beneath.js'
import { breaker } from './breaker.js'
import { createField } from './field.js'
import { createFunnelSmoke } from './funnel-smoke.js'
import { createLamps } from './lamps.js'
import { createWalls } from './motoryacht-rain.js'
import { openWater } from './open-water.js'
import { WIND, createWash, seenHeight, squall, weather } from './sea.js'
import { createSplashes } from './spectacle.js'
import { printDials } from './titanic-dials.js'
import { Liner } from './titanic-motion.js'
import { BOAT_DECK, BRIDGE_FLOOR, FUNNEL_TOP, LINES, STEERING, STERN, WELL_DECK } from './titanic-plan.js'
import { indoors, skin, worn } from './titanic-skin.js'
import { rainfall } from './weather.js'
import { UNWIPED, wetGlass } from './wipers.js'

const { clamp, damp, lerp, smoothstep } = THREE.MathUtils
const KEEP_OUT = new THREE.Vector3(152, 46, 30), WARM = 0xffcf90, WHITE = 0xfff1da
const INSIDE = new THREE.Box3(new THREE.Vector3(66.6, BRIDGE_FLOOR, -7.2), new THREE.Vector3(77.3, BRIDGE_FLOOR + 2.55, 7.2))

export const framing = {
  scale: 12, makesItsOwnSpray: true, softest: 1.15,
  outside: new THREE.Vector3(202, 46, 188), target: new THREE.Vector3(0, 16, 0), nearest: 14, indoors: true, farthest: 820, clearance: 1.4,
  closest: ({ x, y, z }) => ((x / KEEP_OUT.x) ** 4 + (y / KEEP_OUT.y) ** 4 + (z / KEEP_OUT.z) ** 4) ** -0.25,
  astern: new THREE.Vector3(-258, 62, 84), asternTarget: new THREE.Vector3(0, 16, 0), arrived: 3, riding: [70, 240],
  shadow: { left: -150, right: 150, top: 112, bottom: -80, near: -200, far: 290 }, softness: 0.14, sunTarget: 14, room: 52,
  seat: { eye: new THREE.Vector3(72.6, BRIDGE_FLOOR + 1.76, 0), roundTheSheet: 0, lookAhead: -0.12, steadying: 0 },
}

const LAMPS = [
  { x: 97.0, y: 34.3, z: 0, size: 0.5, colour: WHITE }, { x: -118.6, y: 17.2, z: 0, size: 0.4, colour: WHITE },
  { x: 73.4, y: BRIDGE_FLOOR + 0.65, z: 14.75, size: 0.5, colour: 0x18ff60 }, { x: 73.4, y: BRIDGE_FLOOR + 0.65, z: -14.75, size: 0.5, colour: 0xff2a18 },
  ...Array.from({ length: 20 }, (_, k) => -72 + 7.65 * k).filter(x => x < 6 || x > 66).flatMap(x => [-1, 1].map(side => ({ x, y: BOAT_DECK - 0.55, z: 11.6 * side, size: 0.16, colour: WARM, downward: true }))),
]
const OUTSIDE = new Set(['white', 'roof', 'windscreen'])
const SMOKING = [58.9, 22.7, -12.6].map(x => new THREE.Vector3(x - (FUNNEL_TOP - BOAT_DECK - 2.6) * 0.1735, FUNNEL_TOP - 0.4, 0))

async function loadPicture(renderer, name) {
  const map = await new THREE.TextureLoader().loadAsync(`titanic/${name}.webp`)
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
  const ship = new Liner(drift), boat = ship.group, root = new THREE.Group(), model = new THREE.Group(), fromStern = new THREE.Group(), washed = createWash(), point = new THREE.Vector3(), velocity = new THREE.Vector3()
  const running = { uHigh: { value: 1 }, uLit: worn.uLit, uTime: worn.uTime, uWet: worn.uWet }, smoke = createFunnelSmoke(SMOKING, ship, drift), wheel = new THREE.Group()
  const middle = INSIDE.getCenter(new THREE.Vector3()), reach = INSIDE.getSize(new THREE.Vector3()).multiplyScalar(0.5), aside = new THREE.Matrix4().makeTranslation(middle.negate())
  let sounder, slam = 0, sinceSplash = 9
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

  function breakOn(spot, dt) {
    const { x, z, rise, nx, nz, flare, isBow } = spot, c = Math.cos(ship.heading), s = Math.sin(ship.heading), outX = nx * c + nz * s, outZ = nz * c - nx * s
    const facing = clamp(-(outX * WIND.x + outZ * WIND.y), 0, 1), curling = smoothstep(breaker.height * Math.exp(-((breaker.x - x) ** 2 + (breaker.z - z) ** 2) / 160), 1.5, 6), ploughing = isBow ? smoothstep(ship.speed, 3, 11) : 0
    const storm = smoothstep(weather.force, 5, 9.5), hit = Math.min(smoothstep(rise, 1.6, 5.5) * storm * (isBow ? 1 : 0.12 + 0.4 * facing) + (isBow ? 0.9 : 0.5) * curling * (0.3 + 0.7 * facing), 1.35)
    spot.burst = Math.max(spot.burst - 1.9 * dt, hit)
    const strength = Math.max(spot.burst, 0.10 * ploughing * smoothstep(spot.x0, 112, 130))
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
    const gloom = Math.max(1 - weather.fair, squall.value)
    worn.uLit.value = damp(worn.uLit.value, lerp(0.05, 1, gloom), 1, dt)
    worn.uWet.value = damp(worn.uWet.value, rainfall(), rainfall() > worn.uWet.value ? 0.6 : 0.03, dt)
    worn.uTime.value = t
    washed.uWay.value = Math.abs(ship.speed)
    wheel.rotation.x = indoors.uTurned.value = 4.2 * ship.rudder
    smoke.advance(dt)
  }

  return {
    ship, washed, root, model: fromStern, aboardWater,
    get slam() { return slam },
    keepDry({ uToShelter, uShelter }) {
      model.updateWorldMatrix(true, false)
      uToShelter.value.copy(model.matrixWorld).invert().premultiply(aside)
      uShelter.value.set(reach.x, reach.y, reach.z, 1)
    },
    async load() {
      const models = new GLTFLoader().setPath('titanic/').setMeshoptDecoder(MeshoptDecoder), whole = new THREE.Group(), panes = [], turning = []
      const [{ scene: liner }, { scene: bridge }, ...light] = await Promise.all([models.loadAsync('titanic.glb'), models.loadAsync('bridge.glb'), ...['day', 'lamps', 'bridge-day', 'bridge-lamps'].map(name => loadPicture(renderer, name))])
      ;[worn.uDay.value, worn.uLamps.value, indoors.uDay.value, indoors.uLamps.value] = light
      dress(liner, name => skin(name), panes)
      const print = printDials()
      dress(bridge, name => skin(name, { lights: indoors, inside: !OUTSIDE.has(name), print }), panes)
      bridge.traverse(part => { if (part.isMesh && part.material.name.startsWith('wheel')) turning.push(part) })
      whole.add(liner, bridge, wheel)
      whole.updateMatrixWorld(true)
      for (const part of turning) wheel.attach(part)
      const { roofs, glass } = createWalls(whole, panes), wet = wetGlass(glass, worn.uWet, worn.uTime, { front: 1000, floor: 0, middle: 0 }, UNWIPED)
      model.add(whole, wet, createLamps(LAMPS, running), createSplashes(roofs, running, { count: 12000, above: WELL_DECK - 0.4, dry: INSIDE, smallest: 0 }))
      sounder = createSounder(renderer, boat, model)
      return { hull: { ...LINES, kind: 'liner' }, deck: { cell: 1, start: 0, columns: 2, rows: 2, top: flat, below: flat, hooded: flat } }
    },
    embark(heading) {
      breaker.curls = true
      ship.embark(heading)
      this.renew()
    },
    renew() {
      ship.renew()
      smoke.clear()
    },
    sound(camera) {
      running.uHigh.value = renderer.domElement.height
      worn.uToShip.value.copy(model.matrixWorld).invert()
      sounder(camera)
    },
    advance(t, dt, helm, throttle) {
      ship.step(t, dt, helm, throttle)
      work(t, dt)
      blowOffTheCrests(dt)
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
