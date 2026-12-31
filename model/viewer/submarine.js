import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { createSounder } from './beneath.js'
import { breaker } from './breaker.js'
import { createField } from './field.js'
import { createLamps } from './lamps.js'
import { openWater } from './open-water.js'
import { WIND, createWash, seenHeight, squall, weather } from './sea.js'
import { carriesDown } from './sound.js'
import { createDeepWater } from './submarine-deep.js'
import { hatchedSkin } from './submarine-hatch.js'
import { createLauncher } from './submarine-missile.js'
import { Submarine } from './submarine-motion.js'
import { createPeriscope } from './submarine-periscope.js'
import { DEEPEST, HATCH, HINGES, LID, LINES, MASTS, PERISCOPE, ROOM, SAIL_TOP, SCREW, STERN, VENTS } from './submarine-plan.js'
import { mountScreens } from './submarine-screens.js'
import { paintSigns } from './submarine-signs.js'
import { indoors, skin, waySkin, wayLight, worn } from './submarine-skin.js'
import { clang, footfall, hum, klaxon, ping, rung, rush, thrum } from './submarine-sounds.js'
import { createWay } from './submarine-way.js'
import { rainfall } from './weather.js'

const { clamp, damp, lerp, smoothstep } = THREE.MathUtils
const KEEP_OUT = new THREE.Vector3(98, 24, 17), WHITE = 0xffe9c8, CLARITY = 0.0050
const ABOVE_AT = 3.5, INDOORS = 8.4, IN_THE_ROOM = 1, SEES_THE_SCREENS = 38.5
const TUB = new Set(['tub', 'iron', 'matting', 'rubber', 'steel', 'brass', 'red', 'cable', 'dial', 'perspex']), LADDERWAY = { low: [38.6, -0.6, -1.8], high: [43.7, 9.45, 1.8] }, DECK = { low: ROOM.low, high: [46.6, ROOM.high[1], ROOM.high[2]] }
const eye = new THREE.Vector3(), guide = { yaw: 0, pitch: 0, holds: 0, braced: 0 }, way = createWay(eye, guide)
way.settle(false)

export const framing = {
  scale: 6.4, makesItsOwnSpray: true, softest: 1.15, water: { clarity: CLARITY, loss: 0.10 },
  outside: new THREE.Vector3(128, 27, 112), target: new THREE.Vector3(4, 2, 0), nearest: 14, farthest: 560, lowest: -60, depths: { periscope: PERISCOPE, deepest: DEEPEST },
  closest: ({ x, y, z }) => ((x / KEEP_OUT.x) ** 4 + (y / KEEP_OUT.y) ** 4 + (z / KEEP_OUT.z) ** 4) ** -0.25,
  astern: new THREE.Vector3(-160, 38, 58), asternTarget: new THREE.Vector3(4, 2, 0), arrived: 3, riding: [60, 200],
  shadow: { left: -100, right: 100, top: 60, bottom: -40, near: -140, far: 200 }, softness: 0.10, sunTarget: 2, sunFollows: true, room: 44, beam: 6.5, keel: 10,
  seat: { eye, roundTheSheet: 0, lookAhead: -0.10, steadying: 0.15, guide },
}

const LAMPS = [
  { x: 32.75, y: 13.7, z: 0, size: 0.45, colour: WHITE }, { x: -74, y: 3.9, z: 0, size: 0.35, colour: WHITE },
  { x: 38.62, y: 9.91, z: 1.75, size: 0.38, colour: 0x18ff60 }, { x: 38.62, y: 9.91, z: -1.75, size: 0.38, colour: 0xff2a18 },
]
const BEACON = [{ x: 32.6, y: 14.7, z: 0, size: 0.7, colour: 0xff9a20 }]

async function loadPicture(renderer, name) {
  const map = await new THREE.TextureLoader().loadAsync(`submarine/${name}.webp`)
  Object.assign(map, { flipY: false, anisotropy: 4, format: THREE.RedFormat })
  renderer.initTexture(map)
  return map
}

function dress(scene, inside, moving, tailored = skin, prints = {}) {
  const skins = {}
  scene.updateMatrixWorld(true)
  scene.traverse(part => {
    if (!part.isMesh) return
    const { name } = part.material
    part.material = skins[name] ??= tailored(prints[name] ? 'plate' : name, { inside, print: prints[name] })
    part.castShadow = !inside && !part.material.transparent && name !== 'lamp'
    part.receiveShadow = !inside
    part.frustumCulled = false
    if (part.material.transparent) part.renderOrder = -0.5
    if (moving[name]) moving[name].push(part)
  })
}

const LISTENS = 2.5, BETWEEN_PINGS = 7.5

export function createVessel({ renderer, scene, light: sunward, drift, spray, sound }) {
  const ship = new Submarine(drift), boat = ship.group, root = new THREE.Group(), model = new THREE.Group(), fromStern = new THREE.Group(), outer = new THREE.Group(), inner = new THREE.Group(), passage = new THREE.Group(), lid = new THREE.Group(), hatchway = new THREE.Group(), plug = new THREE.Mesh(new THREE.CircleGeometry(HATCH.r + 0.01, 48).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ colorWrite: false })), washed = createWash()
  const point = new THREE.Vector3(), velocity = new THREE.Vector3(), along = new THREE.Vector3(), running = { uHigh: { value: 1 }, uLit: { value: 0 } }, blinking = { uHigh: running.uHigh, uLit: worn.uFlashing }
  const shelterOf = ({ low, high }) => {
    const [a, b] = [low, high].map(corner => new THREE.Vector3(...corner))
    return { aside: new THREE.Matrix4().makeTranslation(a.clone().add(b).multiplyScalar(-0.5)), reach: b.clone().sub(a).multiplyScalar(0.5) }
  }
  const shelters = { ladder: shelterOf(LADDERWAY), deck: shelterOf(DECK) }, lidParts = [], hullParts = []
  const pivots = Object.fromEntries([...Object.keys(HINGES), ...Object.keys(MASTS), 'screw'].map(name => [name, new THREE.Group()])), raised = Object.fromEntries(Object.keys(MASTS).map(name => [name, 1]))
  let launcher, sounder, screens, compass, slam = 0, sinceSplash = 9, alarm = 9, streaming = 0, sinceCreak = 0, lastOrder = 0, drowned = false, soundedIn = LISTENS
  const deepWater = createDeepWater(ship, model, drift, { clear: CLARITY, largest: 260, most: 5200, screw: SCREW, blades: 2.9, vents: VENTS.map(vent => ({ ...vent, y: Math.abs(vent.x) > 70 ? 1.2 : 1.4 })), blows: [{ from: 52, to: 76, y: -9.6, z: 3.2 }, { from: -60, to: -46, y: -9.6, z: 3.2 }] }), periscope = createPeriscope(renderer, ship, model)
  for (const [name, at] of Object.entries(HINGES)) pivots[name].position.copy(at)
  for (const [name, { x, z }] of Object.entries(MASTS)) pivots[name].position.set(x, 0, z)
  pivots.screw.position.copy(SCREW)
  pivots.yokeport.rotation.order = pivots.yokestar.rotation.order = 'ZXY'
  fromStern.position.x = STERN
  model.position.x = -STERN
  model.add(outer, inner, passage, hatchway, plug)
  hatchway.add(lid)
  lid.position.copy(LID)
  plug.position.set(HATCH.x, HATCH.y, 0)
  plug.renderOrder = -9
  plug.userData.slight = true
  passage.visible = inner.visible = plug.visible = false
  fromStern.add(model)
  boat.add(fromStern)
  root.add(boat, deepWater.group)
  washed.uDrowned.value = createField(new Float32Array(4), 1, 1, THREE.RGBAFormat)
  washed.uWay = { value: 0 }
  washed.uRun = { value: ship.run }
  const sea = openWater(model), flat = Array(4).fill(0)
  const aboardWater = { ...sea, depthOver(from) { return ship.aboard && way.below ? -1 : sea.depthOver.call(sea, from) } }

  const outOf = (x, y, z) => model.localToWorld(point.set(x, y, z))
  function throwUp(kind, size, spread, vx, vy, vz) {
    along.set(vx, 0, vz).applyAxisAngle(THREE.Object3D.DEFAULT_UP, ship.heading)
    spray.emit(point, velocity.set(along.x - drift.x, vy, along.z - drift.y), spread, kind, size)
  }

  function breakOn(spot, dt) {
    const { x, z, rise, nx, nz, isBow, level } = spot, c = Math.cos(ship.heading), s = Math.sin(ship.heading), outX = nx * c + nz * s, outZ = nz * c - nx * s, afloat = ship.showing
    if (afloat < 0.05 || level > 6) return 0
    const facing = clamp(-(outX * WIND.x + outZ * WIND.y), 0, 1), curling = smoothstep(breaker.height * Math.exp(-((breaker.x - x) ** 2 + (breaker.z - z) ** 2) / 120), 1.2, 5), ploughing = isBow ? smoothstep(ship.speed, 3, 9) : 0
    const storm = smoothstep(weather.force, 4.5, 9.5), hit = Math.min(smoothstep(rise, 1.0, 4.2) * storm * (isBow ? 1 : 0.15 + 0.6 * facing) + 0.6 * curling * (0.3 + 0.7 * facing), 1.25)
    spot.burst = Math.max(spot.burst - 1.9 * dt, hit)
    const strength = afloat * Math.max(spot.burst, 0.16 * ploughing * smoothstep(spot.x0, 66, 76))
    if (strength < 0.05) return 0
    const huge = 1 + 0.7 * smoothstep(weather.force, 8.5, 12) * Math.min(spot.burst, 1)
    for (let i = 0; i < (isBow ? 130 : 75) * strength * dt + Math.random() - 0.4; i++) {
      const power = (0.25 + 0.95 * Math.random() ** 1.5) * (0.5 + strength), r = Math.random(), off = 9 * (Math.random() - 0.5)
      point.set(x + off * c + outX * 0.4, 0, z - off * s + outZ * 0.4)
      point.y = seenHeight(point.x, point.z) + 0.2
      velocity.set(outX * 2.6 * power - 0.6 * drift.x, (3.4 + 2.6 * storm) * huge * power, outZ * 2.6 * power - 0.6 * drift.y)
      const kind = r < 0.50 ? 'plume' : r < 0.60 ? 'sheet' : r < 0.70 ? 'smoke' : 'drop'
      spray.emit(point, velocity, 1.9 * huge, kind, kind === 'smoke' ? 2.4 + 3 * Math.random() : kind === 'plume' ? 1.1 + 1.6 * huge * Math.random() : 2.6)
    }
    return Math.min(hit, 1)
  }

  function strikeTheSail(dt) {
    outOf(42.2, 0, 0)
    const crest = seenHeight(point.x, point.z), foot = outOf(42.2, 2.6, 0).y, top = outOf(42.2, SAIL_TOP, 0).y, deepAt = crest - foot
    if (deepAt < 0.25 || crest > top + 1 || ship.under > 0.9) return
    const power = clamp(ship.speed / 8, 0, 1.2) * smoothstep(deepAt, 0.2, 2.5)
    for (let n = 170 * power * dt + Math.random(); n > 1; n--) {
      const side = Math.random() < 0.5 ? -1 : 1, back = Math.random()
      outOf(42 - 3 * back * back, 0, side * (0.25 + 1.4 * Math.sqrt(back)))
      point.y = crest + 0.4 * Math.random()
      const r = Math.random(), kind = r < 0.45 ? 'plume' : r < 0.6 ? 'sheet' : 'drop'
      throwUp(kind, kind === 'plume' ? 0.8 + 1.4 * Math.random() : 1.8, 1.3, 1.2 - 2 * back, (1.5 + 3.6 * Math.random()) * (0.5 + 0.6 * power), side * (1.0 + 1.8 * Math.random()))
    }
  }

  function vent(dt) {
    if (ship.venting < 0.1) return
    for (let n = 300 * ship.venting * (1 - ship.ballast * 0.55) * dt + Math.random(); n > 1; n--) {
      const { x, z } = VENTS[Math.floor(Math.random() * VENTS.length)]
      outOf(x + 1.2 * (Math.random() - 0.5), Math.abs(x) > 70 ? 1.3 : 1.7, z)
      const r = Math.random(), surface = seenHeight(point.x, point.z)
      if (point.y < surface - 3) continue
      point.y = Math.max(point.y, surface)
      const kind = r < 0.62 ? 'mist' : r < 0.86 ? 'plume' : 'drop'
      throwUp(kind, kind === 'drop' ? 2 : 0.7 + 1.3 * Math.random(), 0.9, 0, 6 + 8 * Math.random(), 0)
    }
  }

  function streamOff(dt) {
    streaming = ship.deep > 9 ? 1 : ship.deep < 7 ? Math.max(streaming - dt / 14, 0) : streaming
    worn.uWet.value = Math.max(worn.uWet.value, smoothstep(streaming, 0, 0.4))
    if (streaming <= 0 || ship.deep > 9 || ship.sinking > 0.05) return
    for (let n = 260 * streaming * dt + Math.random(); n > 1; n--) {
      const side = Math.random() < 0.5 ? -1 : 1, onSail = Math.random() < 0.45, x = onSail ? 31 + 10.4 * Math.random() : -38 + 78 * Math.random()
      outOf(x, onSail ? 3 + 7.4 * Math.random() : 1.55, side * (onSail ? 1.72 * Math.sqrt(Math.max(1 - ((x - 38) / 7.2) ** 2, 0.02)) : 3.85))
      if (point.y < seenHeight(point.x, point.z)) continue
      throwUp(Math.random() < 0.3 ? 'sheet' : 'drop', 1.4 + Math.random(), 0.3, 0, -0.3, side * (0.5 + 0.8 * Math.random()))
    }
  }

  function featherTheMasts(dt) {
    for (const [name, { x, z, girth, eye: lens, tall }] of Object.entries(MASTS)) {
      if (ship.deep < 8.5 || raised[name] < 0.8) continue
      const top = outOf(x, SAIL_TOP + tall, z).y, surface = seenHeight(outOf(x, SAIL_TOP + 3, z).x, point.z)
      if (top < surface || outOf(x, SAIL_TOP, z).y > surface) continue
      deepWater.trailBehindMast({ x, z, girth }, surface, Math.max(ship.speed, 0), dt)
      const pace = clamp(ship.speed / 9, 0, 1.2)
      for (let n = (90 + 260 * girth) * pace * dt + Math.random(); n > 1; n--) {
        const side = Math.random() < 0.5 ? -1 : 1, back = 7 * Math.random() ** 2
        outOf(x + girth - back, 0, z + side * (girth + 0.16 * back))
        point.y = seenHeight(point.x, point.z) + 0.05
        const kind = Math.random() < 0.55 ? 'plume' : 'drop'
        throwUp(kind, kind === 'plume' ? 0.20 + 0.45 * Math.random() : 1.1, 0.5, 0.9, (0.6 + 2.0 * Math.random()) * pace * Math.exp(-back * 0.4), side * (0.5 + 0.9 * Math.random()))
      }
    }
  }

  function moveParts(t, dt) {
    pivots.rudders.rotation.y = 0.55 * ship.rudder
    pivots.planes.rotation.z = ship.sternPlanes
    pivots.sailplanes.rotation.z = ship.bowPlanes
    pivots.screw.rotation.x -= clamp(ship.speed * 0.62 + 1.2 * ship.push, -5, 8.5) * dt
    const up = ship.deep < PERISCOPE + 4 && (ship.order > 0 ? ship.order <= PERISCOPE + 1 : true) ? 1 : 0, shallow = ship.order > 0 || ship.deep > 3
    const wanted = { scope: up, mast: up, radar: up && !shallow ? 1 : 0, snorkel: up && shallow && ship.deep > PERISCOPE - 3 ? 1 : 0 }
    for (const [name, { tall }] of Object.entries(MASTS)) {
      raised[name] += clamp(wanted[name] - raised[name], -dt / 7, dt / 7)
      pivots[name].position.y = -tall * (1 - smoothstep(raised[name], 0, 1))
    }
    pivots.radar.rotation.y = raised.radar > 0.95 ? t * 2.4 % (2 * Math.PI) : damp(pivots.radar.rotation.y, 0, 2, dt)
    for (const [name, spin] of [['yokeport', 0], ['yokestar', 1]]) {
      pivots[name].rotation.x = spin ? 1.5 * ship.rudder : 0
      pivots[name].position.x = HINGES[name].x + 0.30 * (spin ? ship.bowPlanes : ship.sternPlanes)
    }
  }

  function changeLight(t, dt) {
    const gloom = Math.max(1 - weather.fair, squall.value), afloat = 1 - smoothstep(ship.deep, 1, 6)
    running.uLit.value = worn.uLit.value = damp(worn.uLit.value, lerp(0.05, 1, gloom) * afloat, 1, dt)
    worn.uWet.value = damp(worn.uWet.value, rainfall(), rainfall() > worn.uWet.value ? 0.6 : 0.05, dt)
    worn.uTime.value = t
    worn.uFlashing.value = ship.deep < 3 && t % 1.1 < 0.12 ? 1 : 0
    washed.uWay.value = Math.abs(ship.speed) * (1 - smoothstep(ship.deep, 0.5, 4))
  }

  function goBelow(dt) {
    const down = ship.order > 0 || ship.deep > ABOVE_AT
    if (ship.aboard) way.go(down, ship.deep, dt)
    else way.settle(down)
    showWhatIsSeen()
    if (way.heard.clang) sound.chime('clang', clang, 0.55 * way.heard.clang, 3200)
    if (way.heard.tread) sound.chime(way.heard.tread, way.heard.tread === 'rung' ? rung : footfall, 0.16, 2600)
    return framing.indoors
  }

  function showWhatIsSeen() {
    const aboard = Boolean(ship.aboard), { below, ajar, height } = way, indoors_ = aboard && below, sealed = ajar === 0
    framing.indoors = framing.shutIn = indoors_
    framing.hatchShut = indoors_ && sealed
    outer.visible = !(indoors_ && sealed)
    for (const part of hullParts) part.visible = !indoors_
    passage.visible = aboard && (below || !sealed)
    plug.visible = aboard && !below && !sealed
    inner.visible = indoors_ && height < IN_THE_ROOM
    hatchway.visible = !indoors_ || eye.x > SEES_THE_SCREENS
    lid.rotation.z = -1.62 * ajar
    for (const { part, outdoors, indoors } of lidParts) part.material = indoors_ ? indoors : outdoors
    wayLight.uAjar.value = ajar
  }

  function furnishTheWay(ladderway) {
    const apart = [], signs = paintSigns()
    ladderway.traverse(part => {
      if (!part.isMesh) return
      const { name } = part.material
      if (name === 'blind' || name === 'coaming' || name.startsWith('lid')) apart.push(part)
    })
    ladderway.updateMatrixWorld(true)
    for (const part of apart) {
      part.matrixWorld.decompose(part.position, part.quaternion, part.scale)
      part.removeFromParent()
    }
    dress(ladderway, true, {}, waySkin, { facing: screens.labels, sign: signs })
    ladderway.traverse(part => { if (part.isMesh) part.renderOrder = -10 })
    passage.add(ladderway)
    for (const part of apart) {
      const { name } = part.material
      if (name === 'blind') continue
      lidParts.push({ part, outdoors: waySkin(name), indoors: waySkin(name, { inside: true }) })
      Object.assign(part, { castShadow: true, receiveShadow: true, frustumCulled: false })
      if (name === 'coaming') {
        hatchway.add(part)
        continue
      }
      part.position.x -= LID.x + LID.bakedAside.x
      part.position.y -= LID.y + LID.bakedAside.y
      lid.add(part)
    }
  }

  function makeNoise(dt, inside) {
    if (ship.order > 0 && lastOrder === 0) alarm = 0
    lastOrder = ship.order
    alarm += dt
    const hoot = [0.1, 1.5].some(from => alarm > from && alarm < from + 1.05) ? 1 : 0, at = alarm > 1.45 ? alarm - 1.5 : alarm - 0.1
    const near = ship.aboard ? 1 : clamp(60 / Math.max(heardFrom, 60), 0.15, 1), pace = clamp(Math.abs(ship.speed) / 12, 0, 1)
    sound.motor('klaxon', klaxon, hoot * (ship.aboard ? 0.20 : 0.10 * near), 0.78 + 0.34 * smoothstep(at, 0.05, 0.4) - 0.28 * smoothstep(at, 0.75, 1.05), 2600)
    sound.motor('rush', rush, (0.75 * ship.venting * carriesDown(ship.deep) + 0.9 * ship.blowing) * near * (inside ? 0.35 : 0.8), 0.9 + 0.15 * ship.blowing, inside ? 700 : 5200)
    sound.motor('hum', hum, inside ? 0.20 : 0, 1, 1400)
    sound.motor('thrum', thrum, (inside ? 0.16 : ship.aboard ? 0 : 0.45 * near * ship.under) * (0.25 + pace), 0.55 + 0.6 * pace, inside ? 220 : 420)
    sinceCreak += dt * Math.min(Math.abs(ship.sinking), 1.5) * smoothstep(ship.deep, 20, 60)
    if (inside && sinceCreak > 9 + 6 * Math.random()) {
      sinceCreak = 0
      sound.groan(0.10 + 0.12 * Math.random())
    }
  }
  let heardFrom = 100

  function soundTheDeep(dt, inside) {
    const pingReady = sound.prepared('ping', ping)
    if (!drowned) {
      soundedIn = LISTENS
      return
    }
    soundedIn -= dt
    if (soundedIn > 0 || !pingReady) return
    soundedIn = BETWEEN_PINGS
    sound.chime('ping', ping, inside ? 0.30 : lerp(0.22, 0.60, clamp(90 / Math.max(heardFrom, 90), 0, 1)), inside ? 1500 : 3200)
  }

  return {
    ship, washed, root, model: fromStern, aboardWater,
    get slam() { return slam },
    get action() { return launcher?.action },
    get watched() { return launcher?.watched },
    get exposure() { return ship.aboard && way.below ? 1 : launcher?.exposure ?? 1 },
    get tremor() { return launcher?.tremor ?? 0 },
    lookAway() { launcher.lookAway() },
    get enclosed() { return ship.aboard ? smoothstep(-way.height, -10.9, -INDOORS) * (1 - 0.45 * way.ajar) : 0 },
    get covered() { return ship.aboard && way.below && way.ajar === 0 ? 1 : -1 },
    keepDry({ uToShelter, uShelter }) {
      const { aside, reach } = way.height > ROOM.high[1] ? shelters.ladder : shelters.deck
      model.updateWorldMatrix(true, false)
      uToShelter.value.copy(model.matrixWorld).invert().premultiply(aside)
      uShelter.value.set(reach.x, reach.y, reach.z, 1)
    },
    async load() {
      const models = new GLTFLoader().setPath('submarine/').setMeshoptDecoder(MeshoptDecoder), moving = Object.fromEntries(Object.keys(pivots).map(name => [name, []]))
      const [{ scene: shell }, { scene: room }, { scene: ladderway }, ...light] = await Promise.all([...['submarine', 'room', 'access'].map(name => models.loadAsync(`${name}.glb`)), ...['day', 'lamps', 'room-lamps', 'access-day', 'access-lamps'].map(name => loadPicture(renderer, name))])
      ;[worn.uDay.value, worn.uLamps.value, indoors.uLamps.value, wayLight.uDay.value, wayLight.uLamps.value] = light
      indoors.uDay.value = light[2]
      dress(shell, false, moving, hatchedSkin)
      dress(room, true, moving)
      let facing, dial, glass
      room.traverse(part => { if (part.isMesh && part.material.name === 'facing') facing = part })
      shell.traverse(part => {
        if (part.isMesh && part.material.name === 'dial') dial = part
        if (part.isMesh && part.material.name === 'scopeglass') glass = part
      })
      moving.scope.push(glass)
      screens = mountScreens(facing, (name, print) => skin(name, { inside: true, print }), periscope.material)
      facing.removeFromParent()
      compass = screens.compass.clone()
      compass.repeat.set(1, 1)
      compass.offset.set(0, 0)
      dial.material = skin('plate', { print: compass })
      outer.add(shell, createLamps(LAMPS, running), createLamps(BEACON, blinking))
      inner.add(room, ...screens.parts)
      furnishTheWay(ladderway)
      shell.traverse(part => { if (part.isMesh && !TUB.has(part.material.name)) hullParts.push(part) })
      for (const name of Object.keys(pivots)) (name.startsWith('yoke') ? inner : outer).add(pivots[name])
      model.updateMatrixWorld(true)
      for (const [name, parts] of Object.entries(moving)) for (const part of parts) pivots[name].attach(part)
      launcher = createLauncher({ ship, model, shell, drift, spray, sound, scene, light: sunward, renderer, bubble: deepWater.bubble })
      outer.add(launcher.hatches)
      hullParts.push(...outer.children.filter(part => part !== shell))
      sounder = createSounder(renderer, boat, model)
      return { hull: { ...LINES, kind: 'submarine' }, deck: { undecked: true, cell: 1, start: 0, columns: 2, rows: 2, top: flat, below: flat, hooded: flat } }
    },
    embark(heading) {
      breaker.curls = true
      ship.embark(heading)
      this.renew()
    },
    renew() {
      ship.renew()
      launcher.renew()
      deepWater.clear()
      for (const name of Object.keys(raised)) raised[name] = 1
      streaming = lastOrder = 0
      alarm = 9
      way.settle(false)
    },
    release() {
      framing.indoors = framing.shutIn = framing.hatchShut = false
      launcher.release()
      periscope.release()
      for (const [name, render] of Object.entries({ klaxon, rush, hum, thrum })) sound.motor(name, render, 0, 1, 1000)
    },
    sound(camera) {
      const { height } = renderer.domElement
      running.uHigh.value = height
      worn.uToShip.value.copy(model.matrixWorld).invert()
      heardFrom = camera.position.distanceTo(boat.position)
      drowned = camera.position.y < seenHeight(camera.position.x, camera.position.z) - 0.3 && (!ship.aboard || ship.under > 0.9)
      framing.water.clarity = clamp(0.85 / heardFrom, 0.0016, CLARITY)
      deepWater.see(camera, height)
      launcher.see(camera, drowned)
      if (inner.visible && eye.x < SEES_THE_SCREENS) {
        root.visible = false
        periscope.look(scene, worn.uTime.value, 1 / 60)
        root.visible = true
      }
      sounder(camera)
    },
    advance(t, dt, helm, throttle) {
      ship.step(t, dt, helm, throttle)
      changeLight(t, dt)
      moveParts(t, dt)
      screens.draw(t, ship)
      compass.needsUpdate = true
      launcher.advance(t, dt)
      deepWater.advance(dt)
      const inside = goBelow(dt)
      makeNoise(dt, inside)
      soundTheDeep(dt, inside)
      let hardest = 0
      for (const spot of ship.spots) hardest = Math.max(hardest, breakOn(spot, dt))
      strikeTheSail(dt)
      vent(dt)
      streamOff(dt)
      featherTheMasts(dt)
      slam = Math.max(slam * Math.exp(-1.2 * dt), hardest * 0.8)
      sinceSplash += dt
      if (hardest > 0.6 && sinceSplash > 1.8) {
        sinceSplash = 0
        sound.splash(0.5 * hardest)
      }
    },
  }
}
