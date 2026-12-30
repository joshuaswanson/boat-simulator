import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { createSounder } from './beneath.js'
import { breaker } from './breaker.js'
import { createField } from './field.js'
import { mountScreens } from './freighter-screens.js'
import { createFunnelSmoke } from './funnel-smoke.js'
import { createIceBreaking } from './ice-breaking.js'
import { ICE_GLSL, ice as iceUniforms } from './ice-field.js'
import { UNDER_THE_ICE_GLSL, createIceSheet } from './ice-sheet.js'
import { Icebreaker } from './icebreaker-motion.js'
import { BRIDGE_FLOOR, FUNNELS, HOUSE_DECK, LINES, STEERING, STERN, WHEELHOUSE, breadth } from './icebreaker-plan.js'
import { indoors, skin, worn } from './icebreaker-skin.js'
import { createLamps } from './lamps.js'
import { createWalls } from './motoryacht-rain.js'
import { openWater } from './open-water.js'
import { WIND, calm, createWash, seenHeight, squall, weather } from './sea.js'
import { createSplashes } from './spectacle.js'
import { rainfall } from './weather.js'
import { UNWIPED, wetGlass } from './wipers.js'

const { clamp, damp, lerp, smoothstep } = THREE.MathUtils
const KEEP_OUT = new THREE.Vector3(78, 48, 25), WHITE = 0xf4f3ff, WARM = 0xffe6bd
const INSIDE = new THREE.Box3(new THREE.Vector3(...WHEELHOUSE.low), new THREE.Vector3(...WHEELHOUSE.high))

export const framing = {
  scale: 9, makesItsOwnSpray: true, softest: 1.15, iced: true,
  outside: new THREE.Vector3(112, 34, 96), target: new THREE.Vector3(0, 9, 0), nearest: 14, indoors: true, farthest: 640, lowest: 1.6,
  closest: ({ x, y, z }) => ((x / KEEP_OUT.x) ** 4 + (y / KEEP_OUT.y) ** 4 + (z / KEEP_OUT.z) ** 4) ** -0.25,
  astern: new THREE.Vector3(-138, 44, 54), asternTarget: new THREE.Vector3(0, 9, 0), arrived: 3, riding: [44, 150],
  shadow: { left: -84, right: 84, top: 70, bottom: -52, near: -130, far: 180 }, softness: 0.14, sunTarget: 10, room: 44,
  seat: { eye: new THREE.Vector3(STEERING.x - 1.15, BRIDGE_FLOOR + 1.80, 0), roundTheSheet: 0, lookAhead: -0.10, steadying: 0 },
}

const SIDES = [-1, 1]
const LAMPS = [
  { x: 7.7, y: 41.2, z: 0, size: 0.4, colour: WHITE }, { x: 48.5, y: 19.5, z: 0, size: 0.3, colour: WHITE },
  { x: 20.4, y: BRIDGE_FLOOR + 3.27, z: 12.1, size: 0.4, colour: 0x18ff60 }, { x: 20.4, y: BRIDGE_FLOOR + 3.27, z: -12.1, size: 0.4, colour: 0xff2a18 },
  ...SIDES.flatMap(side => [-28, -16, -4, 6].map(x => ({ x, y: HOUSE_DECK + 2.4, z: 7.9 * side, size: 0.2, colour: WARM, downward: true }))),
]
const SMOKING = FUNNELS.map(({ x, top }) => new THREE.Vector3(x, top + 0.8, 0))

async function loadPicture(renderer, name) {
  const map = await new THREE.TextureLoader().loadAsync(`icebreaker/${name}.webp`)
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

/** four seconds of ice cracking and grinding along steel */
function iceGrinding(rate) {
  const count = 4 * rate, out = new Float32Array(count)
  let low = 0, lower = 0
  for (let i = 0; i < count; i++) {
    low += 0.055 * (Math.random() * 2 - 1 - low)
    lower += 0.008 * (Math.random() * 2 - 1 - lower)
    out[i] = 1.1 * low + 3.4 * lower
  }
  for (let k = 0; k < 520; k++) {
    const from = Math.floor(Math.random() * count), long = rate * (0.004 + 0.06 * Math.random() ** 3), loud = 0.10 + 0.55 * Math.random() ** 4, pitch = 2 * Math.PI * (140 + 1500 * Math.random() ** 2) / rate
    for (let i = 0; i < long * 4; i++) out[(from + i) % count] += loud * Math.exp(-i / long) * (0.6 * Math.sin(pitch * i) + 0.4 * (Math.random() * 2 - 1))
  }
  const peak = out.reduce((most, v) => Math.max(most, Math.abs(v)), 0)
  return out.map(v => 0.9 * v / peak)
}

export function createVessel({ renderer, light, drift, spray, sound }) {
  const ship = new Icebreaker(drift), boat = ship.group, root = new THREE.Group(), model = new THREE.Group(), fromStern = new THREE.Group(), washed = createWash(), point = new THREE.Vector3(), velocity = new THREE.Vector3()
  const running = { uHigh: { value: 1 }, uLit: worn.uLit, uTime: worn.uTime, uWet: worn.uWet }, smoke = createFunnelSmoke(SMOKING, ship, drift, 0.5), wheel = new THREE.Group()
  const middle = INSIDE.getCenter(new THREE.Vector3()), reach = INSIDE.getSize(new THREE.Vector3()).multiplyScalar(0.5), aside = new THREE.Matrix4().makeTranslation(middle.negate())
  let sounder, screens, slam = 0, sinceSplash = 9, sinceCrack = 9, near = 1
  const breaking = createIceBreaking(ship)
  fromStern.position.x = STERN
  wheel.position.copy(STEERING)
  model.position.x = -STERN
  fromStern.add(model)
  boat.add(fromStern)
  root.add(boat, ...breaking.meshes, smoke.mesh)
  washed.uDrowned.value = createField(new Float32Array(4), 1, 1, THREE.RGBAFormat)
  washed.uWay = { value: 0 }
  washed.uRun = { value: ship.run }
  const aboardWater = openWater(model), flat = Array(4).fill(0)

  /** powdered snow and chips thrown up where the bow bursts through */
  function throwChips(dt) {
    const { broken } = breaking.state, c = Math.cos(ship.heading), s = Math.sin(ship.heading), hard = Math.min(broken, 6) * smoothstep(Math.abs(ship.speed), 0.5, 4)
    for (let i = 0; i < 9 * hard; i++) {
      const along = 32 + 28 * Math.random(), side = Math.random() < 0.5 ? -1 : 1, wide = side * (breadth(along, 0.3) + 0.6 * Math.random()), powder = Math.random() < 0.45
      point.set(along * c + wide * s, seenHeight(along * c + wide * s, wide * c - along * s) + 0.4, wide * c - along * s)
      velocity.set(side * s * (0.6 + 2 * Math.random()) - 0.5 * drift.x, 1.2 + 2.6 * Math.random(), side * c * (0.6 + 2 * Math.random()) - 0.5 * drift.y)
      spray.emit(point, velocity, powder ? 1.2 : 1.6, powder ? 'smoke' : 'drop', powder ? 0.9 + 1.3 * Math.random() : 3 + 4 * Math.random())
    }
    sinceCrack += dt
    if (hard > 1.2 && sinceCrack > 0.5 + 1.6 * Math.random()) {
      sinceCrack = 0
      sound.crack(near * (0.05 + 0.05 * Math.min(hard, 4) + 0.25 * breaking.state.ridge))
    }
    const grinding = smoothstep(ship.ice, 0.25, 1.6) * smoothstep(Math.abs(ship.speed), 0.05, 2.4)
    sound.motor('icebreaking', iceGrinding, near * grinding * (0.34 + 0.30 * ship.shudder), 0.82 + 0.10 * Math.abs(ship.speed), 500 + 2600 * near * (0.4 + 0.6 * ship.shudder))
  }

  function breakOn(spot, dt) {
    const { x, z, rise, nx, nz, flare, isBow } = spot, c = Math.cos(ship.heading), s = Math.sin(ship.heading), outX = nx * c + nz * s, outZ = nz * c - nx * s
    const facing = clamp(-(outX * WIND.x + outZ * WIND.y), 0, 1), curling = smoothstep(breaker.height * Math.exp(-((breaker.x - x) ** 2 + (breaker.z - z) ** 2) / 160), 1.5, 6), ploughing = isBow ? smoothstep(ship.speed, 2.5, 9) * (1 - smoothstep(ship.ice, 0, 0.6)) : 0
    const storm = smoothstep(weather.force, 5, 9.5) * calm(), hit = Math.min(smoothstep(rise, 1.6, 5.5) * storm * (isBow ? 1 : 0.12 + 0.4 * facing) + (isBow ? 0.9 : 0.5) * curling * (0.3 + 0.7 * facing), 1.35)
    spot.burst = Math.max(spot.burst - 1.9 * dt, hit)
    const strength = Math.max(spot.burst, 0.10 * ploughing * smoothstep(spot.x0, 38, 56))
    if (strength < 0.05) return 0
    const huge = 1 + 1.3 * smoothstep(weather.force, 8.5, 12) * calm() * Math.min(spot.burst, 1)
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
    const fury = smoothstep(weather.force, 8.5, 12) * calm()
    for (let i = 0; i < 520 * fury * dt; i++) {
      const a = 2 * Math.PI * Math.random(), r = 50 + 240 * Math.random(), x = r * Math.cos(a), z = r * Math.sin(a), y = seenHeight(x, z)
      if (y < 2) continue
      velocity.set(WIND.x * weather.wind * 0.6 - drift.x, 1.5 + 2.5 * Math.random(), WIND.y * weather.wind * 0.6 - drift.y)
      spray.emit(point.set(x, y + 0.3, z), velocity, 2.5, Math.random() < 0.8 ? 'smoke' : 'plume', 3 + 5 * Math.random())
    }
  }

  function frozen(sea, geometry) {
    breaking.finish(sea)
    return [createIceSheet(sea, geometry)]
  }
  const ice = { uniforms: iceUniforms, glsl: `${ICE_GLSL}${UNDER_THE_ICE_GLSL}`, lay: frozen }

  function work(t, dt) {
    const gloom = Math.max(1 - weather.fair, squall.value)
    worn.uLit.value = damp(worn.uLit.value, lerp(0.45, 1, gloom), 1, dt)
    worn.uWet.value = damp(worn.uWet.value, rainfall(), rainfall() > worn.uWet.value ? 0.6 : 0.03, dt)
    worn.uTime.value = t
    washed.uWay.value = Math.abs(ship.speed)
    wheel.rotation.x = 2.2 * ship.rudder
    screens.draw(t, ship)
    smoke.advance(dt)
  }

  return {
    ship, breaking, washed, root, model: fromStern, aboardWater,
    get slam() { return slam },
    keepDry({ uToShelter, uShelter }) {
      model.updateWorldMatrix(true, false)
      uToShelter.value.copy(model.matrixWorld).invert().premultiply(aside)
      uShelter.value.set(reach.x, reach.y, reach.z, 1)
    },
    async load() {
      const models = new GLTFLoader().setPath('icebreaker/').setMeshoptDecoder(MeshoptDecoder), whole = new THREE.Group(), panes = [], turning = []
      const [{ scene: cutter }, { scene: bridge }, ...light] = await Promise.all([models.loadAsync('icebreaker.glb'), models.loadAsync('bridge.glb'), ...['day', 'lamps', 'bridge-day', 'bridge-lamps'].map(name => loadPicture(renderer, name))])
      ;[worn.uDay.value, worn.uLamps.value, indoors.uDay.value, indoors.uLamps.value] = light
      dress(cutter, name => skin(name), panes)
      dress(bridge, name => skin(name, { lights: indoors, inside: true }), panes)
      bridge.traverse(part => { if (part.isMesh && part.material.name.startsWith('wheel')) turning.push(part) })
      whole.add(cutter, bridge, wheel)
      whole.updateMatrixWorld(true)
      let facing
      bridge.traverse(part => { if (part.isMesh && part.material.name === 'facing') facing = part })
      screens = mountScreens(facing, (name, print) => skin(name, { lights: indoors, inside: true, print }))
      facing.removeFromParent()
      for (const part of turning) wheel.attach(part)
      const { roofs, glass } = createWalls(whole, panes), wet = wetGlass(glass, worn.uWet, worn.uTime, { front: 1000, floor: 0, middle: 0 }, UNWIPED)
      model.add(whole, ...screens.parts, wet, createLamps(LAMPS, running), createSplashes(roofs, running, { count: 9000, above: 7.0, dry: INSIDE, smallest: 0 }))
      return { hull: { ...LINES, kind: 'icebreaker', frozen: ice }, deck: { cell: 1, start: 0, columns: 2, rows: 2, top: flat, below: flat, hooded: flat } }
    },
    embark(heading) {
      breaker.curls = true
      ship.embark(heading)
      this.renew()
    },
    renew() {
      ship.renew()
      breaking.renew()
      smoke.clear()
    },
    sound(camera) {
      running.uHigh.value = renderer.domElement.height
      worn.uToShip.value.copy(model.matrixWorld).invert()
      sounder ??= createSounder(renderer, boat, root)
      sounder(camera)
      near = clamp(70 / camera.getWorldPosition(point).length(), 0.25, 1)
    },
    advance(t, dt, helm, throttle) {
      ship.step(t, dt, helm, throttle)
      breaking.advance(dt)
      ship.meet(breaking.state, dt)
      throwChips(dt)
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
