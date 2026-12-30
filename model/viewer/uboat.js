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
import { clang, footfall, hum, rung, rush, thrum } from './submarine-sounds.js'
import { createDials, drawChart } from './uboat-dials.js'
import { UBoat } from './uboat-motion.js'
import { createPeriscope } from './uboat-periscope.js'
import { ATTACK, BLADE, DEEPEST, EXHAUSTS, HATCH, HINGES, LID, LINES, LOOP, PERISCOPE, ROOM, SCREWS, SKY, STERN, TOWER, VENTS, breadth } from './uboat-plan.js'
import { indoors, skin, worn } from './uboat-skin.js'
import { alarmBell, diesels } from './uboat-sounds.js'
import { createWay } from './uboat-way.js'
import { rainfall } from './weather.js'

const { clamp, damp, lerp, smoothstep } = THREE.MathUtils
const KEEP_OUT = new THREE.Vector3(39, 12.5, 7), WHITE = 0xffe4b8, CLARITY = 0.0075, HOISTS_IN = 5, TOWER_TOP = 4.4
const eye = new THREE.Vector3(), guide = { yaw: 0, pitch: 0, holds: 0, braced: 0 }, way = createWay(eye, guide)
way.settle(0)

export const framing = {
  scale: 2.9, makesItsOwnSpray: true, softest: 1.15, water: { clarity: CLARITY, loss: 0.10 },
  outside: new THREE.Vector3(50, 11, 45), target: new THREE.Vector3(1.5, 1.4, 0), nearest: 7, farthest: 320, lowest: -50, depths: { periscope: PERISCOPE, deepest: DEEPEST },
  closest: ({ x, y, z }) => ((x / KEEP_OUT.x) ** 4 + (y / KEEP_OUT.y) ** 4 + (z / KEEP_OUT.z) ** 4) ** -0.25,
  astern: new THREE.Vector3(-66, 17, 26), asternTarget: new THREE.Vector3(2, 1.4, 0), arrived: 2, riding: [28, 100],
  shadow: { left: -40, right: 40, top: 28, bottom: -20, near: -60, far: 100 }, softness: 0.05, sunTarget: 1.5, sunFollows: true, room: 20, beam: 3.2, keel: 4.8,
  seat: { eye, roundTheSheet: 0, lookAhead: -0.10, steadying: 0.15, guide },
}
const LAMPS = [{ x: -31.6, y: 0.78, z: 0, size: 0.28, colour: WHITE }, { x: 3.95, y: 2.18, z: 1.12, size: 0.24, colour: 0x18ff60 }, { x: 3.95, y: 2.18, z: -1.12, size: 0.24, colour: 0xff2a18 }]
const SCOPES = { attack: ATTACK, sky: SKY }, HOISTED = { ...SCOPES, loop: LOOP }

async function loadPicture(renderer, name) {
  const map = await new THREE.TextureLoader().loadAsync(`uboat/${name}.webp`)
  Object.assign(map, { flipY: false, anisotropy: 4, format: THREE.RedFormat })
  renderer.initTexture(map)
  return map
}

function shelterOf({ low, high }) {
  const [a, b] = [low, high].map(corner => new THREE.Vector3(...corner))
  return { aside: new THREE.Matrix4().makeTranslation(a.clone().add(b).multiplyScalar(-0.5)), reach: b.clone().sub(a).multiplyScalar(0.5) }
}

export function createVessel({ renderer, scene, drift, spray, sound }) {
  const ship = new UBoat(drift), boat = ship.group, root = new THREE.Group(), model = new THREE.Group(), fromStern = new THREE.Group(), outer = new THREE.Group(), inner = new THREE.Group(), below = new THREE.Group(), washed = createWash()
  const plug = new THREE.Mesh(new THREE.CircleGeometry(HATCH.r + 0.004, 48).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ colorWrite: false })), point = new THREE.Vector3(), velocity = new THREE.Vector3(), along = new THREE.Vector3(), facing = new THREE.Vector3(), upright = new THREE.Quaternion()
  const running = { uHigh: { value: 1 }, uLit: { value: 0 } }, shelters = { tower: shelterOf(TOWER), room: shelterOf(ROOM) }, dials = createDials(), hullParts = [], shutLid = []
  const pivots = Object.fromEntries([...Object.keys(HINGES), ...Object.keys(HOISTED), 'lid', 'screwport', 'screwstar'].map(name => [name, new THREE.Group()])), heads = Object.fromEntries(Object.keys(SCOPES).map(name => [name, new THREE.Group()])), raised = { attack: 0, sky: 0, loop: 1 }
  const deepWater = createDeepWater(ship, model, drift, {
    clear: CLARITY, screw: SCREWS, blades: BLADE, vents: VENTS, blows: [{ from: 16, to: 23, y: -3.2, z: 1.3 }, { from: -10, to: 10, y: -3.6, z: 1.7 }, { from: -23, to: -17, y: -2.8, z: 1.3 }], size: 0.45, pace: 6, cavitates: 0.25, stirs: 1.4,
    tips: { radius: BLADE, blades: [0, 120, 240].map(THREE.MathUtils.degToRad), turn: i => pivots[i ? 'screwstar' : 'screwport'].rotation.x },
  }), periscope = createPeriscope(renderer, model)
  let sounder, slam = 0, sinceSplash = 9, alarm = 9, streaming = 0, sinceCreak = 0, lastOrder = 0, heardFrom = 60, looksAt = 0, engines = 1, warmedUp = false
  for (const [name, at] of Object.entries(HINGES)) pivots[name].position.copy(at)
  for (const [name, { x, z }] of Object.entries(HOISTED)) pivots[name].position.set(x, 0, z)
  for (const [name, { x, z }] of Object.entries(SCOPES)) heads[name].position.set(x, 0, z)
  SCREWS.forEach((at, i) => pivots[i ? 'screwstar' : 'screwport'].position.copy(at))
  pivots.lid.position.copy(LID)
  heads.attack.add(periscope.glass)
  plug.position.set(HATCH.x, HATCH.y, 0)
  plug.renderOrder = -9
  plug.userData.slight = true
  below.visible = plug.visible = false
  below.add(inner, ...Object.values(heads))
  fromStern.position.x = STERN
  model.position.x = -STERN
  model.add(outer, below, plug)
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
    const { x, z, rise, nx, nz, isBow, x0 } = spot, c = Math.cos(ship.heading), s = Math.sin(ship.heading), outX = nx * c + nz * s, outZ = nz * c - nx * s
    if (ship.showing < 0.05) return 0
    const facing = clamp(-(outX * WIND.x + outZ * WIND.y), 0, 1), curling = smoothstep(breaker.height * Math.exp(-((breaker.x - x) ** 2 + (breaker.z - z) ** 2) / 90), 1, 4), ploughing = isBow ? smoothstep(ship.speed, 2.5, 8) * smoothstep(x0, 23, 30) : 0
    const storm = smoothstep(weather.force, 4, 9.5), hit = Math.min(smoothstep(rise, 0.7, 3.4) * storm * (isBow ? 1 : 0.15 + 0.6 * facing) + 0.6 * curling * (0.3 + 0.7 * facing), 1.25)
    spot.burst = Math.max(spot.burst - 2.1 * dt, hit)
    const strength = ship.showing * Math.max(spot.burst, 0.30 * ploughing)
    if (strength < 0.05) return 0
    const huge = 1 + 0.7 * smoothstep(weather.force, 8.5, 12) * Math.min(spot.burst, 1)
    for (let i = 0; i < (isBow ? 120 : 62) * strength * dt + Math.random() - 0.4; i++) {
      const power = (0.25 + 0.95 * Math.random() ** 1.5) * (0.45 + strength), r = Math.random(), off = 4 * (Math.random() - 0.5)
      point.set(x + off * c + outX * 0.25, 0, z - off * s + outZ * 0.25)
      point.y = seenHeight(point.x, point.z) + 0.12
      velocity.set(outX * 2.2 * power - 0.6 * drift.x, (2.8 + 2.7 * storm) * huge * power, outZ * 2.2 * power - 0.6 * drift.y)
      const kind = r < 0.48 ? 'plume' : r < 0.60 ? 'sheet' : r < 0.70 ? 'smoke' : 'drop'
      spray.emit(point, velocity, 1.5 * huge, kind, kind === 'smoke' ? 1.7 + 2 * Math.random() : kind === 'plume' ? 0.6 + 1.1 * huge * Math.random() : 2)
    }
    return Math.min(hit, 1)
  }

  function strikeTheTower(dt) {
    outOf(5.1, 0, 0)
    const crest = seenHeight(point.x, point.z), foot = outOf(5.1, 1.1, 0).y, top = outOf(5.1, TOWER_TOP, 0).y, deepAt = crest - foot
    if (deepAt < 0.15 || crest > top + 0.8 || ship.under > 0.9) return 0
    const power = clamp(Math.max(ship.speed, 0) / 6, 0, 1.3) * smoothstep(deepAt, 0.1, 1.8)
    for (let k = 190 * power * dt + Math.random(); k > 1; k--) {
      const side = Math.random() < 0.5 ? -1 : 1, back = Math.random()
      outOf(5.05 - 2 * back * back, 0, side * (0.12 + 0.95 * Math.sqrt(back)))
      point.y = crest + 0.3 * Math.random()
      const r = Math.random(), kind = r < 0.45 ? 'plume' : r < 0.6 ? 'sheet' : 'drop'
      throwUp(kind, kind === 'plume' ? 0.5 + Math.random() : 1.6, 0.9, 0.9 - 1.8 * back, (1.5 + 3.8 * Math.random()) * (0.5 + 0.6 * power), side * (0.8 + 1.7 * Math.random()))
    }
    return power * smoothstep(deepAt, 0.8, 2.4)
  }

  function vent(dt) {
    if (ship.venting < 0.1) return
    for (let k = 260 * ship.venting * (1 - 0.55 * ship.ballast) * dt + Math.random(); k > 1; k--) {
      const { x, y, z } = VENTS[Math.floor(Math.random() * VENTS.length)]
      outOf(x + 0.6 * (Math.random() - 0.5), y, z)
      const r = Math.random(), surface = seenHeight(point.x, point.z)
      if (point.y < surface - 2) continue
      point.y = Math.max(point.y, surface)
      const kind = r < 0.62 ? 'mist' : r < 0.86 ? 'plume' : 'drop'
      throwUp(kind, kind === 'drop' ? 1.6 : 0.4 + 0.8 * Math.random(), 0.7, 0, 4.5 + 6.5 * Math.random(), 0)
    }
  }

  function streamOff(dt) {
    streaming = ship.deep > 5 ? 1 : Math.max(streaming - dt / 12, 0)
    worn.uWet.value = Math.max(worn.uWet.value, smoothstep(streaming, 0, 0.4))
    if (streaming <= 0 || ship.deep > 5 || ship.sinking > 0.05) return
    for (let k = 260 * streaming * dt + Math.random(); k > 1; k--) {
      const side = Math.random() < 0.5 ? -1 : 1, onTower = Math.random() < 0.35, x = onTower ? -1 + 5.6 * Math.random() : -26 + 50 * Math.random()
      outOf(x, onTower ? 1.3 + 1.5 * Math.random() : 0.86, side * (onTower ? 1.12 * Math.sqrt(Math.max(1 - ((x - 1.6) / 3.6) ** 2, 0.02)) : breadth(x, 0.8) + 0.06))
      if (point.y < seenHeight(point.x, point.z)) continue
      throwUp(Math.random() < 0.3 ? 'sheet' : 'drop', 1.2 + 0.8 * Math.random(), 0.25, 0, -0.25, side * (0.4 + 0.6 * Math.random()))
    }
  }

  function featherTheScopes(dt) {
    if (ship.deep < 5) return
    for (const [name, { x, z, girth, eye: lens, tall }] of Object.entries(SCOPES)) {
      const top = outOf(x, lens + 0.08 - tall * (1 - raised[name]), z).y, surface = seenHeight(point.x, point.z)
      if (top < surface || outOf(x, TOWER_TOP, z).y > surface) continue
      deepWater.trailBehindMast({ x, z, girth }, surface, Math.max(ship.speed, 0), dt)
      const pace = clamp(ship.speed / 4, 0, 1.2)
      for (let k = 90 * pace * dt + Math.random(); k > 1; k--) {
        const side = Math.random() < 0.5 ? -1 : 1, back = 4 * Math.random() ** 2
        outOf(x + girth - back, 0, z + side * (girth + 0.16 * back))
        point.y = seenHeight(point.x, point.z) + 0.03
        const kind = Math.random() < 0.5 ? 'plume' : 'drop'
        throwUp(kind, kind === 'plume' ? 0.14 + 0.26 * Math.random() : 0.9, 0.3, 0.5, (0.5 + 1.4 * Math.random()) * pace * Math.exp(-back * 0.5), side * (0.3 + 0.7 * Math.random()))
      }
    }
  }

  function exhaust(dt) {
    if (engines < 0.05) return
    for (let k = (8 + 16 * Math.max(ship.push, 0)) * engines * dt + Math.random(); k > 1; k--) {
      const { x, y, z, side } = EXHAUSTS[Math.floor(Math.random() * 2)]
      outOf(x, y, z + 0.5 * side)
      point.y = Math.max(point.y, seenHeight(point.x, point.z) + 0.05)
      throwUp(Math.random() < 0.7 ? 'mist' : 'drop', 0.4 + 0.5 * Math.random(), 0.4, -0.6, 0.6 + 0.9 * Math.random(), side * (0.8 + 0.6 * Math.random()))
    }
  }

  function moveParts(dt) {
    pivots.rudderport.rotation.y = pivots.rudderstar.rotation.y = 0.6 * ship.rudder
    pivots.planes.rotation.z = ship.sternPlanes
    pivots.bowplanes.rotation.z = ship.bowPlanes
    const spin = clamp(ship.speed * 2.2 + 3 * ship.push, -8, 16) * dt
    pivots.screwstar.rotation.x -= spin
    pivots.screwport.rotation.x += spin
    const watching = ship.order > 0 && ship.order <= PERISCOPE && ship.deep > 4 && ship.deep < PERISCOPE + 2.5 ? 1 : 0, wanted = { attack: watching, sky: 0, loop: ship.order > 0 || ship.deep > 1.5 ? 0 : 1 }
    for (const [name, { tall }] of Object.entries(HOISTED)) {
      raised[name] += clamp(wanted[name] - raised[name], -dt / HOISTS_IN, dt / HOISTS_IN)
      pivots[name].position.y = -tall * (1 - smoothstep(raised[name], 0, 1))
      if (heads[name]) heads[name].position.y = pivots[name].position.y
    }
    const turn = looksAt * smoothstep(way.peering, 0.4, 1)
    pivots.attack.rotation.y = heads.attack.rotation.y = turn
    way.look(turn)
  }

  function changeLight(t, dt) {
    const gloom = Math.max(1 - weather.fair, squall.value), afloat = 1 - smoothstep(ship.deep, 0.6, 3)
    running.uLit.value = worn.uLit.value = damp(worn.uLit.value, lerp(0.04, 0.85, gloom) * afloat, 1, dt)
    worn.uWet.value = damp(worn.uWet.value, rainfall(), rainfall() > worn.uWet.value ? 0.6 : 0.05, dt)
    worn.uTime.value = t
    washed.uWay.value = Math.abs(ship.speed) * (1 - smoothstep(ship.deep, 0.4, 3))
  }

  function goBelow(dt) {
    if (ship.aboard) way.go(ship.order, ship.deep, dt)
    else way.settle(ship.order)
    const aboard = Boolean(ship.aboard), inside = aboard && way.below, sealed = way.ajar === 0
    framing.indoors = framing.shutIn = inside
    framing.hatchShut = inside && sealed
    outer.visible = !(inside && sealed)
    for (const part of hullParts) part.visible = !inside
    below.visible = aboard && way.away && (inside || !sealed)
    plug.visible = aboard && !inside && !sealed
    for (const part of shutLid) part.visible = sealed
    pivots.lid.rotation.z = -THREE.MathUtils.degToRad(LID.open) * (1 - way.ajar)
    if (way.heard.clang) sound.chime('clang', clang, 0.50 * way.heard.clang, 3200)
    if (way.heard.tread) sound.chime(way.heard.tread, way.heard.tread === 'rung' ? rung : footfall, 0.16, 2600)
    return inside
  }

  function makeNoise(dt, inside) {
    if (ship.order > 0 && lastOrder === 0) alarm = 0
    lastOrder = ship.order
    alarm += dt
    const near = ship.aboard ? 1 : clamp(30 / Math.max(heardFrom, 30), 0.12, 1), pace = clamp(Math.abs(ship.speed) / 8, 0, 1), electric = 1 - engines
    engines = damp(engines, ship.order > 0 || ship.deep > 0.6 ? 0 : 1, 2.2, dt)
    sound.motor('alarmBell', alarmBell, alarm < 4.5 ? (ship.aboard ? 0.24 : 0.07 * near) : 0, 1, inside ? 5200 : 2600)
    sound.motor('diesels', diesels, engines * near * (0.30 + 0.45 * Math.abs(ship.push)) * (inside ? 0.8 : ship.aboard ? 0.42 : 0.62), 0.62 + 0.42 * pace, inside ? 380 : 1500)
    sound.motor('hum', hum, electric * (inside ? 0.17 : 0), 0.7 + 0.5 * pace, 1300)
    sound.motor('thrum', thrum, electric * (inside ? 0.14 : ship.aboard ? 0 : 0.40 * near * ship.under) * (0.3 + pace), 0.8 + 0.8 * pace, inside ? 240 : 460)
    sound.motor('rush', rush, (0.70 * ship.venting * carriesDown(ship.deep) + 0.85 * ship.blowing) * near * (inside ? 0.40 : 0.8), 1 + 0.15 * ship.blowing, inside ? 800 : 5200)
    sinceCreak += dt * Math.min(Math.abs(ship.sinking), 1.5) * smoothstep(ship.deep, 18, 70)
    if (inside && sinceCreak > 7 + 6 * Math.random()) {
      sinceCreak = 0
      sound.groan(0.12 + 0.16 * Math.random())
    }
  }

  function dress(scene, inside) {
    const skins = {}, prints = { facing: dials.map, dial: dials.compass, chart: inside ? drawChart() : undefined }
    scene.updateMatrixWorld(true)
    const parts = []
    scene.traverse(part => { if (part.isMesh) parts.push(part) })
    for (const part of parts) {
      const { name } = part.material, scope = inside && Object.keys(heads).find(scope => name.startsWith(scope))
      part.material = skins[name] ??= skin(name, { inside, print: prints[name] })
      part.castShadow = !inside && name !== 'lamp'
      part.receiveShadow = !inside
      part.frustumCulled = false
      if (inside) part.renderOrder = -10
      if (name === 'innerlid') shutLid.push(part)
      if (scope) heads[scope].attach(part)
      else if (!inside && pivots[name.replace('lens', '')]) pivots[name.replace('lens', '')].attach(part)
      else if (!inside) hullParts.push(part)
    }
  }

  return {
    ship, washed, root, model: fromStern, aboardWater,
    get slam() { return slam },
    get enclosed() { return ship.aboard ? smoothstep(-way.height, -4.2, -2.6) * (1 - 0.45 * way.ajar) : 0 },
    get covered() { return ship.aboard && way.below && way.ajar === 0 ? 1 : -1 },
    keepDry({ uToShelter, uShelter }) {
      const { aside, reach } = way.height > TOWER.low[1] ? shelters.tower : shelters.room
      model.updateWorldMatrix(true, false)
      uToShelter.value.copy(model.matrixWorld).invert().premultiply(aside)
      uShelter.value.set(reach.x, reach.y, reach.z, 1)
    },
    async load() {
      const models = new GLTFLoader().setPath('uboat/').setMeshoptDecoder(MeshoptDecoder)
      const [{ scene: shell }, { scene: room }, ...light] = await Promise.all([...['uboat', 'room'].map(name => models.loadAsync(`${name}.glb`)), ...['day', 'lamps', 'room-lamps'].map(name => loadPicture(renderer, name))])
      ;[worn.uDay.value, worn.uLamps.value, indoors.uLamps.value] = light
      indoors.uDay.value = light[2]
      outer.add(shell, ...Object.values(pivots))
      inner.add(room)
      model.updateMatrixWorld(true)
      dress(shell, false)
      dress(room, true)
      const lamps = createLamps(LAMPS, running)
      outer.add(lamps)
      hullParts.push(lamps, ...Object.entries(pivots).filter(([name]) => name !== 'lid').map(([, pivot]) => pivot))
      sounder = createSounder(renderer, boat, model)
      return { hull: { ...LINES, kind: 'uboat' }, deck: { undecked: true, cell: 1, start: 0, columns: 2, rows: 2, top: flat, below: flat, hooded: flat } }
    },
    embark(heading) {
      breaker.curls = true
      ship.embark(heading)
      this.renew()
    },
    renew() {
      ship.renew()
      deepWater.clear()
      Object.assign(raised, { attack: 0, sky: 0, loop: 1 })
      streaming = lastOrder = 0
      alarm = 9
      engines = 1
      way.settle(0)
    },
    release() {
      framing.indoors = framing.shutIn = framing.hatchShut = false
      periscope.release()
      for (const [name, render] of Object.entries({ alarmBell, diesels, hum, thrum, rush })) sound.motor(name, render, 0, 1, 1000)
    },
    sound(camera) {
      const { height } = renderer.domElement
      running.uHigh.value = height
      worn.uToShip.value.copy(model.matrixWorld).invert()
      heardFrom = camera.position.distanceTo(boat.position)
      framing.water.clarity = clamp(0.55 / heardFrom, 0.0026, CLARITY)
      if (ship.aboard) {
        camera.getWorldDirection(facing).applyQuaternion(model.getWorldQuaternion(upright).invert())
        looksAt = Math.atan2(-facing.z, facing.x)
      }
      deepWater.see(camera, height)
      if (!warmedUp || below.visible && way.height > TOWER.low[1] && raised.attack > 0) periscope.look(scene, root, ship, heads.attack.rotation.y, worn.uTime.value, 1 / 60)
      warmedUp = true
      sounder(camera)
    },
    advance(t, dt, helm, throttle) {
      ship.step(t, dt, helm, throttle)
      changeLight(t, dt)
      const inside = goBelow(dt)
      moveParts(dt)
      dials.draw(t, ship, inside)
      deepWater.advance(dt)
      makeNoise(dt, inside)
      let hardest = strikeTheTower(dt)
      for (const spot of ship.spots) hardest = Math.max(hardest, breakOn(spot, dt))
      vent(dt)
      streamOff(dt)
      exhaust(dt)
      featherTheScopes(dt)
      slam = Math.max(slam * Math.exp(-1.3 * dt), hardest * 0.8)
      sinceSplash += dt
      if (hardest > 0.6 && sinceSplash > 1.6) {
        sinceSplash = 0
        sound.splash(0.5 * hardest)
      }
    },
  }
}
