import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { createSounder } from './beneath.js'
import { breaker } from './breaker.js'
import { createPennants, paintBanner, paintChart } from './dreadnought-colours.js'
import { Ironclad } from './dreadnought-motion.js'
import { createGuns } from './dreadnought-guns.js'
import { createMines } from './dreadnought-mines.js'
import { BRIDGE_FLOOR, CEILING, DECK, LINES, ROOM, STEERING, STERN, TOWER_X, breadth } from './dreadnought-plan.js'
import { indoors, skin, stained, worn } from './dreadnought-skin.js'
import { printGauges, readGauges } from './dreadnought-dials.js'
import { createField } from './field.js'
import { createFunnelSmoke } from './funnel-smoke.js'
import { createLamps } from './lamps.js'
import { createWalls } from './motoryacht-rain.js'
import { openWater } from './open-water.js'
import { WIND, createWash, seenHeight, squall, weather } from './sea.js'
import { createSplashes } from './spectacle.js'
import { createSoaking } from './soaking.js'
import { rainfall } from './weather.js'
import { UNWIPED, wetGlass } from './wipers.js'

const { clamp, damp, lerp, smoothstep } = THREE.MathUtils
const KEEP_OUT = new THREE.Vector3(41, 46, 27), WARM = 0xffcf90, WHITE = 0xfff1da
const INSIDE = new THREE.Box3(new THREE.Vector3(TOWER_X - ROOM, BRIDGE_FLOOR, -ROOM), new THREE.Vector3(TOWER_X + ROOM, CEILING, ROOM))

export const framing = {
  scale: 5.6, makesItsOwnSpray: true, softest: 1.15,
  outside: new THREE.Vector3(84, 40, 76), target: new THREE.Vector3(0, 13, 0), nearest: 14, indoors: true, farthest: 460, lowest: 1.3,
  closest: ({ x, y, z }) => ((x / KEEP_OUT.x) ** 4 + (y / KEEP_OUT.y) ** 4 + (z / KEEP_OUT.z) ** 4) ** -0.25,
  astern: new THREE.Vector3(-104, 36, 44), asternTarget: new THREE.Vector3(0, 13, 0), arrived: 1.4, riding: [36, 130],
  shadow: { left: -58, right: 58, top: 56, bottom: -44, near: -70, far: 150 }, softness: 0.07, sunTarget: 12, room: 26,
  seat: { eye: new THREE.Vector3(TOWER_X + 1.15, BRIDGE_FLOOR + 1.74, 0), roundTheSheet: 0, lookAhead: -0.10, steadying: 0.05 },
}

const LAMPS = [
  { x: -6.7, y: 40.7, z: 0, size: 0.4, colour: WHITE }, { x: -3.2, y: 27.25, z: 5.45, size: 0.42, colour: 0x18ff60 }, { x: -3.2, y: 27.25, z: -5.45, size: 0.42, colour: 0xff2a18 },
  ...[-1, 1].flatMap(side => [[8.0, 18.7, 6.8], [-10.2, 17.2, 5.6], [-14, 17.2, 5.6], [-16.3, 16.9, 1.45]].map(([x, y, z]) => ({ x, y, z: z * side, size: 0.24, colour: WARM }))),
]
const mortarMouths = (stations, high, out, way) => [-1, 1].flatMap(side => stations.map(x => Object.assign(new THREE.Vector3(x - 0.18, high, out * side), { way: new THREE.Vector3(way.x, way.y, way.z * side).normalize() })))
const SMOKING = [
  ...[2.6, -2.6].map(z => new THREE.Vector3(-22.2, 31.1, z)),
  ...mortarMouths([-8.2, -12.0, -15.8], 22.2, 10.1, { x: -0.03, y: 0.93, z: 0.36 }),
  ...mortarMouths([-9.9, -13.9], 31.0, 4.95, { x: -0.02, y: 0.92, z: 0.38 }),
]
const PENNANTS = [[2.15, 37.2, 4.3, 3.6, 1.05], [-15.9, 35.3, 0, 4.0, 1.15], [-15.9, 33.8, 0, 4.0, 1.15]]

async function loadPicture(renderer, name) {
  const map = await new THREE.TextureLoader().loadAsync(`dreadnought/${name}.webp`)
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
    part.userData.slight = name === 'banner'
    if (part.material.transparent) part.renderOrder = -0.5
    if (name === 'visor') panes.push(part)
  })
}

export function createVessel({ renderer, light, drift, spray, sound }) {
  const ship = new Ironclad(drift), boat = ship.group, root = new THREE.Group(), model = new THREE.Group(), fromStern = new THREE.Group(), washed = createWash(), point = new THREE.Vector3(), velocity = new THREE.Vector3()
  const running = { uHigh: { value: 1 }, uLit: worn.uLit, uTime: worn.uTime, uWet: worn.uWet }, smoke = createFunnelSmoke(SMOKING, ship, drift, 0.5), wheel = new THREE.Group(), pennants = createPennants(PENNANTS, worn.uTime)
  const middle = INSIDE.getCenter(new THREE.Vector3()), reach = INSIDE.getSize(new THREE.Vector3()).multiplyScalar(0.5), aside = new THREE.Matrix4().makeTranslation(middle.negate())
  const soaking = createSoaking(worn, { stern: STERN, length: LINES.length, breadth, low: -6, high: 12 })
  const heardFrom = new THREE.Vector3(), mines = createMines(ship, (strength, { x, z }) => sound.crack(strength * clamp(18 / heardFrom.distanceTo(point.set(x, DECK, z)), 0.15, 1)))
  const guns = createGuns(ship, drift, spray, sound)
  let sounder, slam = 0, sinceSplash = 9
  fromStern.position.x = STERN
  wheel.position.copy(STEERING)
  model.position.x = -STERN
  fromStern.add(model)
  boat.add(fromStern)
  root.add(boat, smoke.mesh, guns.group)
  washed.uDrowned.value = createField(new Float32Array(4), 1, 1, THREE.RGBAFormat)
  washed.uWay = { value: 0 }
  washed.uRun = { value: ship.run }
  const aboardWater = openWater(model), flat = Array(4).fill(0)

  function breakOn(spot, dt) {
    const { x, z, rise, nx, nz, flare, isBow } = spot, c = Math.cos(ship.heading), s = Math.sin(ship.heading), outX = nx * c + nz * s, outZ = nz * c - nx * s
    const facing = clamp(-(outX * WIND.x + outZ * WIND.y), 0, 1), curling = smoothstep(breaker.height * Math.exp(-((breaker.x - x) ** 2 + (breaker.z - z) ** 2) / 160), 1.5, 6), ploughing = isBow ? smoothstep(ship.speed, 2, 7) : 0
    const storm = Math.max(smoothstep(weather.force, 5, 9.5), isBow ? ship.rocked : 0), hit = Math.min(smoothstep(rise, 1.6, 5.5) * storm * (isBow ? 1 : 0.12 + 0.4 * facing) + (isBow ? 0.9 : 0.5) * curling * (0.3 + 0.7 * facing), 1.35)
    spot.burst = Math.max(spot.burst - 1.9 * dt, hit)
    const strength = Math.max(spot.burst, 0.14 * ploughing * smoothstep(weather.force, 3, 7) * smoothstep(spot.x0, 17, 29))
    if (strength < 0.05) return 0
    const huge = 1 + 1.3 * smoothstep(weather.force, 8.5, 12) * Math.min(spot.burst, 1)
    for (let i = 0; i < (isBow ? 150 : 60) * strength * dt + Math.random() - 0.4; i++) {
      const power = (0.25 + 0.95 * Math.random() ** 1.5) * (0.5 + strength), r = Math.random(), along = 4 * (Math.random() - 0.5)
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
      const a = 2 * Math.PI * Math.random(), r = 22 + 150 * Math.random(), x = r * Math.cos(a), z = r * Math.sin(a), y = seenHeight(x, z)
      if (y < 2) continue
      velocity.set(WIND.x * weather.wind * 0.6 - drift.x, 1.5 + 2.5 * Math.random(), WIND.y * weather.wind * 0.6 - drift.y)
      spray.emit(point.set(x, y + 0.3, z), velocity, 2.5, Math.random() < 0.8 ? 'smoke' : 'plume', 3 + 5 * Math.random())
    }
  }

  function work(t, dt) {
    const gloom = Math.max(1 - weather.fair, squall.value)
    worn.uLit.value = damp(worn.uLit.value, lerp(0.05, 1, gloom), 1, dt)
    indoors.uLit.value = lerp(0.6, 1, worn.uLit.value)
    readGauges({ speed: ship.speed, rudder: ship.rudder, heading: ship.heading, full: 7.4 })
    worn.uWet.value = damp(worn.uWet.value, rainfall(), rainfall() > worn.uWet.value ? 0.6 : 0.03, dt)
    worn.uTime.value = t
    washed.uWay.value = Math.abs(ship.speed)
    wheel.rotation.x = 2.6 * ship.rudder
    worn.uBreeze.value = smoothstep(weather.wind, 2, 26)
    pennants.stream(drift, ship.heading)
    smoke.advance(dt)
    mines.advance(dt)
    guns.advance(dt)
  }

  return {
    ship, washed, root, model: fromStern, aboardWater, action: guns.action,
    get tremor() { return guns.tremor },
    get slam() { return slam },
    keepDry({ uToShelter, uShelter }) {
      model.updateWorldMatrix(true, false)
      uToShelter.value.copy(model.matrixWorld).invert().premultiply(aside)
      uShelter.value.set(reach.x, reach.y, reach.z, 1)
    },
    async load() {
      const models = new GLTFLoader().setPath('dreadnought/').setMeshoptDecoder(MeshoptDecoder), whole = new THREE.Group(), panes = [], turning = []
      const [{ scene: ironclad }, { scene: bridge }, ...light] = await Promise.all([models.loadAsync('dreadnought.glb'), models.loadAsync('bridge.glb'), ...['day', 'lamps', 'bridge-day', 'bridge-lamps'].map(name => loadPicture(renderer, name))])
      ;[worn.uDay.value, worn.uLamps.value, indoors.uDay.value, indoors.uLamps.value] = light
      const prints = { dials: printGauges(), banner: paintBanner(), chart: paintChart() }
      dress(ironclad, name => skin(name, { prints }), panes)
      dress(bridge, name => skin(name, { lights: indoors, inside: true, prints }), panes)
      bridge.traverse(part => { if (part.isMesh && part.material.name.startsWith('wheel')) turning.push(part) })
      whole.add(ironclad, bridge, wheel)
      whole.updateMatrixWorld(true)
      for (const part of turning) wheel.attach(part)
      for (const pane of panes) {
        const tint = new THREE.Mesh(pane.geometry, stained)
        tint.renderOrder = 3
        pane.add(tint)
      }
      const { roofs, glass } = createWalls(whole, panes), wet = wetGlass(glass, worn.uWet, worn.uTime, { front: 1000, floor: 0, middle: 0 }, UNWIPED)
      model.add(whole, wet, pennants.group, mines.group, createLamps(LAMPS, running), createSplashes(roofs, running, { count: 6000, above: DECK - 0.4, dry: INSIDE, smallest: 0 }))
      sounder = createSounder(renderer, boat, model)
      return { hull: { ...LINES, kind: 'ironclad' }, deck: { cell: 1, start: 0, columns: 2, rows: 2, top: flat, below: flat, hooded: flat } }
    },
    embark(heading) {
      breaker.curls = true
      ship.embark(heading)
      this.renew()
    },
    renew() {
      ship.renew()
      smoke.clear()
      guns.clear()
      mines.renew()
      soaking.forget()
    },
    sound(camera) {
      running.uHigh.value = renderer.domElement.height
      worn.uToShip.value.copy(model.matrixWorld).invert()
      sounder(camera)
      model.worldToLocal(camera.getWorldPosition(heardFrom))
      guns.listen(heardFrom)
    },
    advance(t, dt, helm, throttle) {
      ship.step(t, dt, helm, throttle)
      work(t, dt)
      model.updateWorldMatrix(true, false)
      soaking.update(model, dt)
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
