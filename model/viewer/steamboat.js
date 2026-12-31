import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { createSounder } from './beneath.js'
import { breaker } from './breaker.js'
import { createDeckWater } from './deck.js'
import { createDrowningCabin } from './drowning-cabin.js'
import { createFunnelSmoke } from './funnel-smoke.js'
import { createLamps } from './lamps.js'
import { createMirror } from './mirror.js'
import { createWalls } from './motoryacht-rain.js'
import { WIND, createWash, seenHeight, squall, weather } from './sea.js'
import { createSoaking } from './soaking.js'
import { createSplashes } from './spectacle.js'
import { createCargo } from './steamboat-cargo.js'
import { Steamboat } from './steamboat-motion.js'
import { AXLE, BOILER_DECK, CALLIOPE, HELM, LINES, MAIN_DECK, PILOTHOUSE, PILOT_FLOOR, ROOF, SCAPES, STACKS, STERN, WHEEL, WHISTLE, breadth, deckHeights } from './steamboat-plan.js'
import { indoors, skin, steered, worn } from './steamboat-skin.js'
import { HIGHEST, PER_BEAT, REFERENCE_BUCKETS, TUNE, WHISTLED, chuff, paddling, pipe } from './steamboat-sounds.js'
import { rainfall } from './weather.js'
import { UNWIPED, wetGlass } from './wipers.js'

const { clamp, damp, lerp, smoothstep } = THREE.MathUtils
const UP = new THREE.Vector3(0, 1, 0), WARM = 0xffb867, KEEP_OUT = new THREE.Vector3(31, 21, 12), GONE_UNDER = 21, DECKS_UNDER = 4, SECONDS_BEFORE_ANOTHER = 3
const INSIDE = new THREE.Box3(new THREE.Vector3(...PILOTHOUSE.low), new THREE.Vector3(...PILOTHOUSE.high))
const FIRST_CALL = 7, BETWEEN_CALLS = [70, 130], TOO_ROUGH_FOR_MUSIC = 6

export const framing = {
  scale: 3.4, makesItsOwnSpray: true, softest: 1.15,
  outside: new THREE.Vector3(-46, 13, 45), target: new THREE.Vector3(-2, 6.5, 0), nearest: 9, indoors: true, sealed: true, farthest: 300, lowest: 1.1,
  closest: ({ x, y, z }) => ((x / KEEP_OUT.x) ** 4 + (y / KEEP_OUT.y) ** 4 + (z / KEEP_OUT.z) ** 4) ** -0.25,
  astern: new THREE.Vector3(-62, 17, 27), asternTarget: new THREE.Vector3(0, 7, 0), arrived: 1, riding: [16, 80],
  shadow: { left: -32, right: 32, top: 24, bottom: -18, near: -45, far: 110 }, softness: 0.05, sunTarget: 6, room: 20,
  seat: { eye: new THREE.Vector3(HELM.x - 1.62, PILOT_FLOOR + 1.74, 0), roundTheSheet: 0, lookAhead: -0.09, steadying: 0.1 },
}

const SIDES = [-1, 1]
const LAMPS = SIDES.flatMap(side => [
  ...[-15.5, -11.4, -7.3, -3.2, 0.9, 5].map(x => ({ x, y: 6.88, z: 4.7 * side, size: 0.24, colour: WARM })), { x: 12.2, y: 6.88, z: 2.6 * side, size: 0.24, colour: WARM },
  ...[[-15, 5.2], [-10, 5.2], [4, 5.2], [11.6, 3.6]].map(([x, z]) => ({ x, y: 3.86, z: z * side, size: 0.24, colour: WARM })),
  { x: 11.6, y: ROOF + 0.28, z: 5.05 * side, size: 0.3, colour: side > 0 ? 0x18ff60 : 0xff2a18 },
])
const SLEWS = 0.29
const STANDING = SIDES.map(side => new THREE.Vector3(STACKS.x, STACKS.top + 0.2, STACKS.aside * side))

async function loadPicture(renderer, name) {
  const map = await new THREE.TextureLoader().loadAsync(`steamboat/${name}.webp`)
  Object.assign(map, { flipY: false, anisotropy: 4, format: THREE.RedFormat })
  renderer.initTexture(map)
  return map
}

/** divides the stacks' single mesh into the port stack, the starboard one and what is slung between them */
function parted(mesh, groups) {
  const { index, attributes: { position } } = mesh.geometry, lists = [[], [], []], at = new THREE.Vector3()
  for (let i = 0; i < index.count; i += 3) {
    let z = 0, y = 0
    for (let k = 0; k < 3; k++) {
      at.fromBufferAttribute(position, index.getX(i + k)).applyMatrix4(mesh.matrixWorld)
      z += at.z / 3
      y += at.y / 3
    }
    lists[Math.abs(z) < 1.3 && y < 16 ? 2 : z < 0 ? 0 : 1].push(index.getX(i), index.getX(i + 1), index.getX(i + 2))
  }
  lists.forEach((list, k) => {
    if (!list.length) return
    const part = mesh.clone()
    part.geometry = mesh.geometry.clone()
    part.geometry.setIndex(list)
    mesh.parent.add(part)
    groups[k].attach(part)
  })
  mesh.removeFromParent()
}

export function createVessel({ renderer, scene, light, drift, spray, sound }) {
  const ship = new Steamboat(drift), boat = ship.group, root = new THREE.Group(), model = new THREE.Group(), fromStern = new THREE.Group(), washed = createWash(), rained = new THREE.Group(), cabin = createDrowningCabin(renderer, { ship, root, model, washed, box: INSIDE }), point = new THREE.Vector3(), velocity = new THREE.Vector3()
  const running = { uHigh: { value: 1 }, uLit: worn.uLit, uTime: worn.uTime, uWet: worn.uWet }, mouths = STANDING.map(mouth => mouth.clone()), smoke = createFunnelSmoke(mouths, ship, drift, 0.34)
  const wheel = new THREE.Group(), helm = new THREE.Group(), rods = SIDES.map(() => new THREE.Group()), stacks = [-STACKS.aside, STACKS.aside, 0].map(z => Object.assign(new THREE.Group(), { name: 'stack', userData: { z } })), guys = []
  const middle = INSIDE.getCenter(new THREE.Vector3()), reach = INSIDE.getSize(new THREE.Vector3()).multiplyScalar(0.5), aside = new THREE.Matrix4().makeTranslation(middle.negate())
  const soaking = createSoaking(worn, { stern: STERN, length: LINES.length, breadth, low: -1.35, high: 1.2 })
  let sounder, mirror, slam = 0, sinceSplash = 9, goneFor = 0, heard = 0, strokes = 0, untilCall = FIRST_CALL, tune, blowing = 0, whistled = false
  fromStern.position.x = STERN
  model.position.x = -STERN
  wheel.position.set(AXLE.x, AXLE.y, 0)
  helm.position.copy(HELM)
  for (const stack of stacks) stack.position.set(STACKS.x, STACKS.foot, stack.userData.z)
  fromStern.add(model)
  boat.add(fromStern)
  root.add(boat, smoke.mesh)
  washed.uWay = { value: 0 }
  washed.uRun = { value: ship.run }
  const hull = { ...LINES, kind: 'steamboat' }, deck = deckHeights(), deckWater = createDeckWater(deck, hull, light, -STERN, washed), { flow } = deckWater, cargo = createCargo({ root, model, ship, drift, flow, deck })
  deckWater.meshes.forEach((mesh, i) => { mesh.renderOrder = -0.45 + 0.1 * i })
  fromStern.add(...deckWater.meshes)

  function emit(at, [x, y, z], size, kind, lasts) {
    velocity.set(x, y, z).applyAxisAngle(UP, ship.heading)
    velocity.x -= drift.x
    velocity.z -= drift.y
    spray.emit(boat.localToWorld(point.copy(at)), velocity, size, kind, lasts)
  }

  /** the crank pins carry one end of each rod round while the other slides fore and aft in the engine room */
  function turnTheWheel() {
    wheel.rotation.z = -ship.turned
    worn.uTurned.value = ship.turned
    rods.forEach((rod, k) => {
      const angle = (k ? Math.PI / 2 : 0) - ship.turned, y = WHEEL.crank * Math.sin(angle)
      rod.position.set(AXLE.x + WHEEL.crank * Math.cos(angle), AXLE.y + y, 0)
      rod.rotation.z = -Math.asin(y / WHEEL.pitman)
    })
  }

  const spot = new THREE.Vector3()
  function churn(dt) {
    const deep = clamp(ship.dipped, 0, 2.4), fast = Math.abs(ship.spin) * WHEEL.radius, way = Math.sign(ship.spin), hard = smoothstep(fast, 0.6, 6) * smoothstep(deep, 0.02, 0.6) * (1 - smoothstep(ship.dipped, 3, 6))
    for (let i = 0; i < 420 * hard * dt + Math.random() - 0.5; i++) {
      const under = Math.acos(clamp(1 - deep / WHEEL.radius, -1, 1)), a = -Math.PI / 2 - way * (under + 0.22 * Math.random()), across = WHEEL.half * (2 * Math.random() - 1), r = WHEEL.radius * (0.86 + 0.14 * Math.random()), kind = Math.random(), power = 0.35 + 0.65 * Math.random()
      spot.set(AXLE.x + r * Math.cos(a), AXLE.y + r * Math.sin(a) + 0.1, across)
      emit(spot, [ship.speed - way * (0.5 + 0.35 * fast) * power, (0.30 + 0.34 * fast) * power, 0.8 * (Math.random() - 0.5)], 0.7 + 0.5 * hard, kind < 0.15 ? 'plume' : kind < 0.34 ? 'sheet' : 'drop', 0.5 + 0.8 * Math.random())
    }
    for (let i = 0; i < 260 * hard * dt + Math.random() - 0.5; i++) {
      const a = -Math.PI / 2 - way * (0.7 + 2.0 * Math.random()), across = WHEEL.half * (2 * Math.random() - 1)
      spot.set(AXLE.x + WHEEL.radius * 0.95 * Math.cos(a), AXLE.y + WHEEL.radius * 0.95 * Math.sin(a), across)
      emit(spot, [ship.speed + way * fast * 0.55 * Math.sin(a), -way * fast * 0.55 * Math.cos(a), 0], 0.5, 'drop', 0.4 + 0.5 * Math.random())
    }
    sound.motor('paddlewheel', paddling, heard * 0.42 * hard, clamp(Math.abs(ship.spin) * WHEEL.buckets / (2 * Math.PI) / REFERENCE_BUCKETS, 0.3, 2.4), lerp(600, 7000, heard))
  }

  function steamAt(at, rate, size, up) {
    for (let i = 0; i < rate; i++) emit(at, [ship.speed + 0.5 * (Math.random() - 0.5), up * (0.6 + 0.5 * Math.random()), 0.5 * (Math.random() - 0.5)], size * (0.7 + 0.6 * Math.random()), 'smoke', 0.7 + 0.8 * Math.random())
  }

  /** each cylinder spends its steam twice a turn */
  function exhaust() {
    const now = Math.floor(ship.turned / (Math.PI / 2)), working = smoothstep(Math.abs(ship.spin), 0.15, 0.6)
    if (now === strokes) return
    strokes = now
    if (!working || ship.foundering) return
    steamAt(SCAPES[now % 2], 9 * working, 0.8, 5.5)
    sound.chime(`chuff ${now % 3}`, chuff, 0.42 * heard * working, lerp(500, 4200, heard))
  }

  function whistle(dt) {
    blowing = Math.max(blowing - dt, 0)
    if (blowing) steamAt(WHISTLE, 90 * dt + Math.random(), 0.5, 5)
    if (tune) return play(dt)
    untilCall -= dt * (ship.foundering ? 0 : 1)
    if (untilCall > 0) return
    untilCall = lerp(...BETWEEN_CALLS, Math.random())
    if (whistled && weather.force < TOO_ROUGH_FOR_MUSIC) {
      tune = { clock: 0, next: 0 }
      return
    }
    whistled = true
    blowing = 2.4
    sound.chime('steamboat whistle', pipe(WHISTLED, 2.4, 0.16), 0.30 * heard, lerp(900, 6000, heard))
  }

  function play(dt) {
    tune.clock += dt / PER_BEAT
    if (tune.next === TUNE.length || ship.foundering) return void (tune = undefined)
    const { at, long, steps, pitch } = TUNE[tune.next]
    if (tune.clock < at) return
    tune.next++
    sound.chime(`calliope ${steps} ${long}`, pipe([pitch, pitch * 1.006], long * PER_BEAT * 0.86, 0.09), 0.17 * heard, lerp(900, 7000, heard))
    steamAt(spot.set(CALLIOPE.x, CALLIOPE.y, CALLIOPE.wide * (1 - 2 * steps / HIGHEST)), 5, 0.35, 3.4)
  }

  /** the stack to windward slews forward as it comes down, to land clear of the other, which keeps the torn bracing */
  function lowerTheStacks() {
    const side = ship.fallSide, angle = ship.falling * side, long = STACKS.top + 0.2 - STACKS.foot, flat = Math.sin(Math.min(ship.falling, Math.PI / 2)), leeward = side > 0 ? 1 : 0
    stacks.forEach((stack, k) => {
      stack.rotation.set(angle, k === 1 - leeward ? SLEWS * side * smoothstep(ship.falling, 0, 0.9) : 0, 0, 'YXZ')
      stack.position.y = STACKS.foot + 0.6 * flat
    })
    stacks[2].position.z = STACKS.aside * side * (1 - Math.cos(angle))
    stacks[2].position.y += STACKS.aside * flat
    mouths.forEach((mouth, k) => ship.falling > 0.5 ? mouth.set(STACKS.x, ROOF + 0.4, STANDING[k].z) : mouth.set(STACKS.x, STACKS.foot + long * Math.cos(angle), STANDING[k].z + long * Math.sin(angle)))
    for (const guy of guys) guy.visible = !ship.falling
    if (!ship.crashed) return
    ship.crashed = false
    sound.crack(0.8 * heard)
    sound.groan(0.4 * heard)
    for (let i = 0; i < 90; i++) {
      spot.set(STACKS.x + 1.4 * (Math.random() - 0.5), ROOF + 0.6, ship.fallSide * 11 * Math.random())
      emit(spot, [ship.speed + 3 * (Math.random() - 0.5), 2.4 * Math.random(), 3 * (Math.random() - 0.5)], 1.1, 'smoke', 1 + 2 * Math.random())
    }
  }

  function breakOn(spot, dt) {
    const { x, z, rise, nx, nz, flare, isBow } = spot, c = Math.cos(ship.heading), s = Math.sin(ship.heading), outX = nx * c + nz * s, outZ = nz * c - nx * s, afloat = 1 - smoothstep(ship.deep, 1, 4)
    const facing = clamp(-(outX * WIND.x + outZ * WIND.y), 0, 1), curling = smoothstep(breaker.height * Math.exp(-((breaker.x - x) ** 2 + (breaker.z - z) ** 2) / 80), 1.3, 5), ploughing = isBow ? smoothstep(ship.speed, 1.6, 5) : 0
    const storm = smoothstep(weather.force, 3.5, 8), hit = afloat * Math.min(smoothstep(rise, 1.2, 4.4) * storm * (isBow ? 1 : 0.14 + 0.45 * facing) + (isBow ? 0.85 : 0.6) * curling * (0.3 + 0.7 * facing), 1.3)
    spot.burst = Math.max(spot.burst - 2.4 * dt, hit)
    const strength = Math.max(spot.burst, 0.14 * ploughing * afloat * smoothstep(weather.force, 1.5, 6) * smoothstep(spot.x0, 14, 19))
    if (strength < 0.05) return 0
    const huge = 1 + 0.8 * smoothstep(weather.force, 8.5, 12) * Math.min(spot.burst, 1)
    for (let i = 0; i < (isBow ? 210 : 85) * strength * dt + Math.random() - 0.4; i++) {
      const power = (0.25 + 0.95 * Math.random() ** 1.5) * (0.5 + strength), r = Math.random(), along = 2.6 * (Math.random() - 0.5)
      point.set(x + along * c + outX * 0.2, 0, z - along * s + outZ * 0.2)
      point.y = Math.max(seenHeight(point.x, point.z), -3) + 0.15
      const out = (1.7 + 2.6 * flare) * power * huge, up = (2.7 + 3.0 * storm * Math.min(spot.burst + 0.2, 1)) * huge * power
      velocity.set(outX * out + 0.4 * ship.speed * c - drift.x, up, outZ * out - 0.4 * ship.speed * s - drift.y)
      const kind = strength < 0.3 ? r < 0.15 ? 'mist' : 'drop' : r < 0.44 ? 'plume' : r < 0.60 ? 'sheet' : r < 0.70 ? 'smoke' : 'drop'
      spray.emit(point, velocity, 1.4 * huge, kind, kind === 'smoke' ? 1.8 + 2 * huge * Math.random() : kind === 'plume' ? 0.9 + 1.1 * huge * Math.random() : 1.5)
    }
    return Math.min(hit, 1)
  }

  function blowOffTheCrests(dt) {
    const fury = smoothstep(weather.force, 8, 12)
    for (let i = 0; i < 440 * fury * dt; i++) {
      const a = 2 * Math.PI * Math.random(), r = 16 + 95 * Math.random(), x = r * Math.cos(a), z = r * Math.sin(a), y = seenHeight(x, z)
      if (y < 1.7) continue
      velocity.set(WIND.x * weather.wind * 0.6 - drift.x, 1.2 + 2 * Math.random(), WIND.y * weather.wind * 0.6 - drift.y)
      spray.emit(point.set(x, y + 0.2, z), velocity, 2, Math.random() < 0.8 ? 'smoke' : 'plume', 1.8 + 3 * Math.random())
    }
  }

  function splashAboard(dt) {
    deckWater.lively(3600 * dt, (at, along, across, vigour) => {
      if (at.y > MAIN_DECK + 2.4 || Math.random() > vigour) return
      fromStern.localToWorld(point.copy(at))
      velocity.set(along * 0.6 + ship.speed, 0.5 + 1.9 * vigour * Math.random(), across * 0.8).applyAxisAngle(UP, ship.heading)
      velocity.x -= drift.x
      velocity.z -= drift.y
      spray.emit(point, velocity, 0.8, Math.random() < 0.2 ? 'sheet' : 'drop')
    })
  }

  function boil(dt) {
    const venting = smoothstep(ship.foundering, 0, 6)
    for (let i = 0; i < 1500 * venting * dt; i++) {
      const along = STERN + 41 * Math.random(), wide = breadth(along, MAIN_DECK), level = [MAIN_DECK, BOILER_DECK, ROOF][Math.floor(3 * Math.random())]
      boat.localToWorld(point.set(along, level + 2.6 * Math.random(), Math.random() < 0.6 ? wide * Math.sign(Math.random() - 0.5) : wide * (2 * Math.random() - 1)))
      const sea = seenHeight(point.x, point.z)
      if (Math.abs(point.y - sea) > 0.6) continue
      point.y = sea + 0.1
      velocity.set(2 * (Math.random() - 0.5) - drift.x, 0.5 + 2.2 * Math.random() ** 2, 2 * (Math.random() - 0.5) - drift.y)
      spray.emit(point, velocity, 0.8, Math.random() < 0.15 ? 'smoke' : 'drop', 0.7 + 0.9 * Math.random())
    }
  }

  function work(t, dt) {
    const gloom = Math.max(1 - weather.fair, squall.value), wetting = Math.max(rainfall(), 0.5 * slam), drowned = ship.deep > DECKS_UNDER
    worn.uLit.value = damp(worn.uLit.value, drowned ? 0 : lerp(0.10, 1, gloom), drowned ? 4 : 1, dt)
    worn.uWet.value = damp(worn.uWet.value, wetting, wetting > worn.uWet.value ? 0.6 : 0.03, dt)
    worn.uTime.value = t
    washed.uWay.value = Math.abs(ship.speed) * (ship.showing ?? 1)
    washed.uFoundered.value = drowned
    rained.visible = !washed.uFoundered.value
    helm.rotation.x = steered.value = 2.6 * ship.rudder
    turnTheWheel()
    lowerTheStacks()
    churn(dt)
    exhaust()
    whistle(dt)
    smoke.mesh.visible = !drowned
    smoke.advance(dt)
  }

  return {
    ship, washed, root, model: fromStern, aboardWater: cabin.within(deckWater),
    get covered() { return cabin.covered },
    get slam() { return slam },
    get cargo() { return cargo.items },
    get wrecked() { return goneFor > SECONDS_BEFORE_ANOTHER && cabin.closedOver },
    keepDry({ uToShelter, uShelter }) {
      model.updateWorldMatrix(true, false)
      uToShelter.value.copy(model.matrixWorld).invert().premultiply(aside)
      uShelter.value.set(reach.x, reach.y, reach.z, 1)
    },
    async load() {
      const loader = new GLTFLoader().setPath('steamboat/').setMeshoptDecoder(MeshoptDecoder)
      const [{ scene: body }, { scene: room }, ...light] = await Promise.all([loader.loadAsync('steamboat.glb'), loader.loadAsync('room.glb'), ...['day', 'lamps', 'room-day', 'room-lamps'].map(name => loadPicture(renderer, name))])
      const outdoorSkins = {}, indoorSkins = {}, panes = [], parts = [], whole = new THREE.Group()
      ;[worn.uDay.value, worn.uLamps.value, indoors.uDay.value, indoors.uLamps.value] = light
      whole.add(body, room)
      whole.updateMatrixWorld(true)
      room.traverse(part => { if (part.isMesh) parts.push(part) })
      const inside = new Set(parts)
      body.traverse(part => { if (part.isMesh) parts.push(part) })
      for (const part of parts) {
        const { name } = part.material
        part.material = inside.has(part) ? indoorSkins[name] ??= skin(name, undefined, true) : outdoorSkins[name] ??= skin(name)
        part.castShadow = !part.material.transparent && name !== 'lamp'
        part.receiveShadow = true
        part.frustumCulled = false
        if (part.material.transparent) part.renderOrder = -0.5
        if (name === 'pane') panes.push(part)
        if (name === 'guy') guys.push(part)
      }
      const { roofs, glass } = createWalls(whole, panes), wet = wetGlass(glass, worn.uWet, worn.uTime, { front: 1000, floor: 0, middle: 0 }, UNWIPED)
      whole.add(wheel, helm, ...rods, ...stacks)
      rods.forEach(rod => rod.position.set(AXLE.x, AXLE.y, 0))
      whole.updateMatrixWorld(true)
      for (const part of parts) {
        const { name } = part.material
        if (name.startsWith('paddle')) wheel.attach(part)
        else if (name.startsWith('helm')) helm.attach(part)
        else if (name.startsWith('port')) rods[0].attach(part)
        else if (name.startsWith('star')) rods[1].attach(part)
        else if (name.startsWith('stack')) parted(part, stacks)
      }
      cargo.take(parts)
      cabin.glaze(glass)
      rained.add(wet, createSplashes(roofs, running, { count: 6000, above: ROOF - 0.2, dry: INSIDE, smallest: 0 }))
      model.add(whole, createLamps(LAMPS, running), rained)
      sounder = createSounder(renderer, boat, model)
      mirror = createMirror(renderer, scene, root, [...deckWater.meshes, smoke.mesh], { sunlit: true })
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
      smoke.clear()
      soaking.forget()
      cargo.restow()
      tune = undefined
      slam = goneFor = 0
      cabin.empty()
      washed.uFoundered.value = false
    },
    release: () => {
      heard = 0
      sound.motor('paddlewheel', paddling, 0, 1, 600)
    },
    sound(camera) {
      cabin.look(worn.uTime.value, camera)
      running.uHigh.value = renderer.domElement.height
      model.updateWorldMatrix(true, false)
      worn.uToShip.value.copy(model.matrixWorld).invert()
      sounder(camera)
      mirror(camera, 0)
      heard = clamp(26 / Math.max(camera.getWorldPosition(point).distanceTo(boat.position), 26), 0.12, 1)
    },
    advance(t, dt, helm, throttle) {
      ship.step(t, dt, helm, throttle)
      cabin.update(dt)
      model.updateWorldMatrix(true, false)
      deckWater.update(t, dt, ship, fromStern)
      ship.carry(flow, dt)
      cargo.advance(t, dt)
      work(t, dt)
      soaking.update(model, dt)
      splashAboard(dt)
      blowOffTheCrests(dt)
      if (ship.foundering) boil(dt)
      goneFor = ship.deep > GONE_UNDER || ship.over > 25 ? goneFor + dt : 0
      let hardest = 0
      for (const spot of ship.spots) hardest = Math.max(hardest, breakOn(spot, dt))
      slam = Math.max(slam * Math.exp(-1.4 * dt), hardest * 0.8)
      sinceSplash += dt
      if (hardest > 0.55 && sinceSplash > 1.5) {
        sinceSplash = 0
        sound.splash(0.5 * hardest)
      }
    },
  }
}
