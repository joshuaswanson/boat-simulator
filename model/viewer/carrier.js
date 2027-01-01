import * as THREE from 'three'
import { createSounder } from './beneath.js'
import { createLoose } from './flattop-loose.js'
import { breaker } from './breaker.js'
import { showDetail } from './detail.js'
import { createField } from './field.js'
import { createLamps } from './lamps.js'
import { bakeLight } from './occlusion.js'
import { openWater } from './open-water.js'
import { BEAM, DECK, DRAUGHT, EYE, GALLERY, HALF, breadth } from './flattop-plan.js'
import { Flattop } from './flattop-motion.js'
import { BRIDGE } from './flattop-island.js'
import { buildFlattop } from './flattop-build.js'
import { loadAirWing } from './airwing.js'
import { loadBridge } from './bridge.js'
import { WIND, createWash, seenHeight, squall, weather } from './sea.js'
import { createSplashes } from './spectacle.js'
import { rainfall } from './weather.js'
import { clearCanopies, craftSkin, createWear, depthFirst, paintedSigns, weatheredSteel } from './weathering.js'

const { clamp, damp, lerp, smoothstep } = THREE.MathUtils
const KEEP_OUT = new THREE.Vector3(186, 19, 55), ISLAND_WAY = new THREE.Vector3(-57, 22, 29).normalize(), LIT_SPACE = { from: new THREE.Vector3(-172, -6, -46), span: new THREE.Vector3(344, 78, 92) }
const NAVAL = { NAVAL: 1, SEEN_FOR: '2.4' }

const closest = way => Math.max(((way.x / KEEP_OUT.x) ** 4 + (way.y / KEEP_OUT.y) ** 4 + (way.z / KEEP_OUT.z) ** 4) ** -0.25, 108 * smoothstep(way.dot(ISLAND_WAY), 0.74, 0.9))

export const framing = {
  scale: 12, makesItsOwnSpray: true, softest: 1.15,
  outside: new THREE.Vector3(236, 62, 232), target: new THREE.Vector3(0, 19, 0), nearest: 20, indoors: true, closest, farthest: 900, lowest: 1.5,
  astern: new THREE.Vector3(-300, 74, 92), asternTarget: new THREE.Vector3(0, 19, 0), arrived: 3, riding: [80, 260],
  shadow: { left: -186, right: 186, top: 128, bottom: -92, near: -230, far: 330 }, softness: 0.16, sunTarget: 14, room: 52,
  seat: { eye: EYE.clone().setZ(-EYE.z), roundTheSheet: 0, lookAhead: -0.10, steadying: 0 },
}

function hullTable() {
  const columns = 160, rows = 20, half = []
  for (let r = 0; r < rows; r++) for (let c = 0; c < columns; c++) half.push(breadth(c / (columns - 1) * 2 * HALF - HALF, -DRAUGHT + (GALLERY + DRAUGHT) * r / (rows - 1)))
  const flat = Array(4).fill(0)
  return { hull: { length: 2 * HALF, bottom: -DRAUGHT, top: GALLERY, columns, rows, half, sheer: Array(columns).fill(DECK) }, deck: { cell: 1, start: 0, columns: 2, rows: 2, top: flat, below: flat, hooded: flat } }
}

export function createVessel({ renderer, light, drift, spray, sound }) {
  const ship = new Flattop(drift), boat = ship.group, model = new THREE.Group(), fromStern = new THREE.Group(), washed = createWash(), point = new THREE.Vector3(), velocity = new THREE.Vector3()
  const worn = Object.assign(createWear(LIT_SPACE), { uMarks: { value: null }, uSoak: { value: 0 } }), lighting = { uHigh: { value: 1 }, uLit: worn.uLit }
  const running = { ...lighting, uGrime: worn.uGrime, uTime: worn.uTime, uWet: worn.uWet, uGale: worn.uGale }
  const room = BRIDGE.inside.getCenter(new THREE.Vector3()), reach = BRIDGE.inside.getSize(new THREE.Vector3()).multiplyScalar(0.5), aside = new THREE.Matrix4().makeTranslation(room.clone().negate())
  let built, bridge, loose, sounder, slam = 0, sinceSplash = 9
  fromStern.position.x = -HALF
  model.position.x = HALF
  fromStern.add(model)
  boat.add(fromStern)
  washed.uDrowned.value = createField(new Float32Array(4), 1, 1, THREE.RGBAFormat)
  washed.uWay = { value: 0 }
  washed.uRun = { value: ship.run }
  const aboardWater = openWater(model)

  function breakOn(spot, dt) {
    const { x, z, rise, level, nx, nz, flare, isBow } = spot, c = Math.cos(ship.heading), s = Math.sin(ship.heading), outX = nx * c + nz * s, outZ = nz * c - nx * s
    const facing = clamp(-(outX * WIND.x + outZ * WIND.y), 0, 1), curling = smoothstep(breaker.height * Math.exp(-((breaker.x - x) ** 2 + (breaker.z - z) ** 2) / 160), 1.5, 6), ploughing = isBow ? smoothstep(ship.speed, 3, 13) : 0
    const storm = smoothstep(weather.force, 5, 9.5), hit = Math.min(smoothstep(rise, 1.6, 5.5) * storm * (isBow ? 1 : 0.12 + 0.4 * facing) + (isBow ? 0.9 : 0.5) * curling * (0.3 + 0.7 * facing), 1.35)
    spot.burst = Math.max(spot.burst - 1.9 * dt, hit)
    const spit = 0.10 * ploughing * smoothstep(spot.x0, 118, 146), strength = Math.max(spot.burst, spit)
    if (strength < 0.05) return 0
    const huge = 1 + 1.5 * smoothstep(weather.force, 8.5, 12) * Math.min(spot.burst, 1)
    for (let i = 0; i < (isBow ? 210 : 90) * strength * dt + Math.random() - 0.4; i++) {
      const power = (0.25 + 0.95 * Math.random() ** 1.5) * (0.5 + strength), r = Math.random(), along = 14 * (Math.random() - 0.5)
      point.set(x + along * c + outX * 0.6, 0, z - along * s + outZ * 0.6)
      point.y = Math.max(seenHeight(point.x, point.z), -3) + 0.5
      const out = (2.4 + 3.2 * flare) * power * huge, up = (6.2 + 3.4 * storm) * huge * power
      velocity.set(outX * out - 0.55 * drift.x, up, outZ * out - 0.55 * drift.y)
      const kind = r < 0.56 ? 'plume' : r < 0.66 ? 'sheet' : r < 0.76 ? 'smoke' : 'drop'
      spray.emit(point, velocity, 3 * huge, kind, kind === 'smoke' ? 4 + 5 * huge * Math.random() : kind === 'drop' ? 4 : kind === 'sheet' ? 4 : 2 + 2.6 * huge * Math.random())
    }
    return Math.min(hit, 1)
  }

  function tearOffTheDeck(dt) {
    const fury = smoothstep(weather.force, 8.5, 12)
    if (!fury) return
    const c = Math.cos(ship.heading), s = Math.sin(ship.heading), blow = (along, lift, share) => velocity.set(WIND.x * weather.wind * share - drift.x, lift, WIND.y * weather.wind * share - drift.y)
    for (let i = 0; i < 110 * fury * dt; i++) {
      const x = 320 * (Math.random() - 0.52), z = 62 * (Math.random() - 0.5)
      spray.emit(point.set(x * c + z * s, DECK + 0.4 + ship.heave.value + ship.pitch.value * x, z * c - x * s), blow(0, 0.8 * Math.random(), 0.55), 2.4, 'smoke', 2 + 3 * Math.random())
    }
    for (let i = 0; i < 520 * fury * dt; i++) {
      const a = 2 * Math.PI * Math.random(), r = 60 + 240 * Math.random(), x = r * Math.cos(a), z = r * Math.sin(a), y = seenHeight(x, z)
      if (y < 2) continue
      spray.emit(point.set(x, y + 0.3, z), blow(0, 1.5 + 2.5 * Math.random(), 0.6), 2.5, Math.random() < 0.8 ? 'smoke' : 'plume', 3 + 5 * Math.random())
    }
  }

  function work(t, dt) {
    const gloom = Math.max(1 - weather.fair, squall.value)
    worn.uLit.value = damp(worn.uLit.value, lerp(0.08, 1, gloom), 1, dt)
    worn.uWet.value = damp(worn.uWet.value, rainfall(), rainfall() > worn.uWet.value ? 0.6 : 0.03, dt)
    worn.uTime.value = t
    worn.uSoak.value = clamp(ship.soaked, 0.6, 13)
    washed.uWay.value = Math.abs(ship.speed)
    built.work(t, dt, ship)
    bridge.work(t, ship, gloom)
  }

  return {
    ship, washed, root: boat, model: fromStern, aboardWater,
    get slam() { return slam },
    keepDry({ uToShelter, uShelter }) {
      model.updateWorldMatrix(true, false)
      uToShelter.value.copy(model.matrixWorld).invert().premultiply(aside)
      uShelter.value.set(reach.x, reach.y, reach.z, 1)
    },
    async load() {
      const fitting = loadBridge(renderer), aircraft = loadAirWing(renderer, (map, relief) => craftSkin(map, relief, worn, NAVAL))
      built = await buildFlattop({ steel: weatheredSteel(worn, NAVAL), glazing: clearCanopies(worn, NAVAL), painted: map => paintedSigns(map, worn, NAVAL), aircraft }, renderer, worn)
      worn.uMarks.value = built.marks
      model.add(built.group)
      bridge = await fitting
      bridge.room.position.copy(BRIDGE.origin)
      model.add(bridge.room)
      const { geometry, map } = built.signs.build(renderer), signs = new THREE.Mesh(geometry, paintedSigns(map, worn, NAVAL)), front = new THREE.Mesh(built.frame, depthFirst())
      front.frustumCulled = false
      front.renderOrder = -2
      front.userData.slight = true
      signs.receiveShadow = true
      signs.frustumCulled = false
      loose = createLoose(built.fleet, geometry)
      signs.renderOrder = -1
      model.add(front, signs, createLamps(built.lamps, lighting), createSplashes(built.frame, running, { count: 14000, above: DECK - 0.5, dry: BRIDGE.inside }))
      bakeLight(built.solids, built.lamps.filter(({ colour }) => (colour & 255) > 0x80 && colour >> 16 === 255), LIT_SPACE, ({ open, lamplight }) => {
        worn.uOpen.value = open
        worn.uLamplight.value = lamplight
      })
      sounder = createSounder(renderer, boat, model)
      return hullTable()
    },
    embark(heading) {
      breaker.curls = true
      ship.embark(heading)
      ship.renew()
      loose.renew()
    },
    renew() {
      ship.renew()
      loose.renew()
    },
    /** what stands on her deck slides off when she lies over */
    spill: (...how) => loose.update(...how),
    sound(camera) {
      lighting.uHigh.value = renderer.domElement.height
      worn.uToRig.value.copy(boat.matrixWorld).invert()
      bridge.show(camera.getWorldPosition(point).distanceTo(bridge.room.getWorldPosition(velocity)) < 14)
      showDetail(built.fittings, camera, renderer.domElement.height)
      built.fleet.show(camera)
      sounder(camera)
    },
    advance(t, dt, helm, throttle) {
      ship.step(t, dt, helm, throttle)
      work(t, dt)
      tearOffTheDeck(dt)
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
