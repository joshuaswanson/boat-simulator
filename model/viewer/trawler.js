import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { REFERENCE, diesel } from './airboat-engine.js'
import { createSounder } from './beneath.js'
import { breaker } from './breaker.js'
import { createDeckWater } from './deck.js'
import { createDrowningCabin } from './drowning-cabin.js'
import { createFlotsam } from './flotsam.js'
import { createFunnelSmoke } from './funnel-smoke.js'
import { createGulls } from './gulls.js'
import { createLamps } from './lamps.js'
import { createMirror } from './mirror.js'
import { createWalls } from './motoryacht-rain.js'
import { WIND, createWash, seenHeight, squall, weather } from './sea.js'
import { createSoaking } from './soaking.js'
import { createSplashes } from './spectacle.js'
import { Trawler } from './trawler-motion.js'
import { REPLACED, boxed, fillNet } from './trawler-net.js'
import { BAG, BOX, CASING_TOP, EXHAUST, HELM, HUB, LINES, MAIN_DECK, PERCHES, ROOF, SCANNERS, STACKS, STERN, STOCK, WHEELHOUSE, WIPERS, breadth, deckHeights } from './trawler-plan.js'
import { createScreens } from './trawler-screens.js'
import { skin, unswing, worn } from './trawler-skin.js'
import { CRIES, creak, cry } from './trawler-sounds.js'
import { rainfall } from './weather.js'
import { createWipers, wetGlass } from './wipers.js'

const { clamp, damp, lerp, smoothstep } = THREE.MathUtils
const UP = new THREE.Vector3(0, 1, 0), COOL = 0xfff0d6, KEEP_OUT = new THREE.Vector3(18.5, 14.5, 7.5), GONE_UNDER = 16, DECKS_UNDER = 3, SECONDS_BEFORE_ANOTHER = 3
const INSIDE = new THREE.Box3(new THREE.Vector3(...WHEELHOUSE.low), new THREE.Vector3(...WHEELHOUSE.high))
const GULLS = 16, BETWEEN_CRIES = [1.6, 7], HARD_OVER = 0.6, WHEEL_TURNS = 3.4, CYLINDERS = 6, SHOVED_LOOSE = 0.5, WASHES_AT = 0.55

export const framing = {
  scale: 2.0, makesItsOwnSpray: true, softest: 1.15, indoors: true, sealed: true,
  outside: new THREE.Vector3(-27, 9, 25.5), target: new THREE.Vector3(-0.5, 3.6, 0), nearest: 6, farthest: 210, lowest: 0.8,
  closest: ({ x, y, z }) => ((x / KEEP_OUT.x) ** 4 + (y / KEEP_OUT.y) ** 4 + (z / KEEP_OUT.z) ** 4) ** -0.25,
  astern: new THREE.Vector3(-36, 11, 14), asternTarget: new THREE.Vector3(0, 4.4, 0), arrived: 0.6, riding: [14, 70],
  shadow: { left: -21, right: 21, top: 18, bottom: -13, near: -30, far: 80 }, softness: 0.04, sunTarget: 4, room: 14,
  seat: { eye: new THREE.Vector3(3.72, CASING_TOP + 1.56, 0), roundTheSheet: 0, lookAhead: -0.20, steadying: 0.15 },
}

const LAMPS = [
  ...[-1.9, 1.9, -2.5, 2.5].map(z => ({ x: -10.38, y: 6.72, z, size: 0.42, colour: COOL })), ...[-0.95, 0.95].map(z => ({ x: 6.52, y: ROOF + 0.17, z, size: 0.40, colour: COOL })), ...[-1.6, 1.6].map(z => ({ x: 1.05, y: ROOF + 0.12, z, size: 0.36, colour: COOL })),
  ...[-1, 1].map(z => ({ x: -2.0, y: 3.10, z, size: 0.22, colour: COOL })), { x: 2.62, y: 12.73, z: 0, size: 0.24, colour: 0xffffff }, { x: 2.78, y: 11.53, z: 0, size: 0.24, colour: 0xffffff }, { x: 2.78, y: 11.98, z: 0, size: 0.24, colour: 0x18ff60 }, { x: 12.15, y: 7.03, z: 0, size: 0.22, colour: 0xffffff }, { x: -10.65, y: 9.57, z: 0, size: 0.22, colour: 0xffffff },
  { x: 5.05, y: ROOF + 0.18, z: -2.76, size: 0.24, colour: 0xff2a18 }, { x: 5.05, y: ROOF + 0.18, z: 2.76, size: 0.24, colour: 0x18ff60 },
]
const DOWN = new THREE.Vector3(0, -1, 0), LIES_OVER = 0.82, BAG_LONG = 3.3, BAG_THICK = 0.5
const PIVOTS = { propeller: HUB, rudder: STOCK, scanone: SCANNERS[0], scantwo: SCANNERS[1], helm: HELM.at, bag: BAG }
const pivotOf = name => Object.keys(PIVOTS).find(key => name.startsWith(key))

async function loadPicture(renderer, name) {
  const map = await new THREE.TextureLoader().loadAsync(`trawler/${name}.webp`)
  Object.assign(map, { flipY: false, anisotropy: 4, format: THREE.RedFormat })
  renderer.initTexture(map)
  return map
}

/** shares the triangles of a mesh of stacked boxes out among the boxes they belong to */
function unstacked(mesh, boxes) {
  const caught = []
  const { index, attributes: { position } } = mesh.geometry, lists = new Map(), at = new THREE.Vector3(), corner = new THREE.Vector3()
  for (let i = 0; i < index.count; i += 3) {
    at.set(0, 0, 0)
    for (let k = 0; k < 3; k++) at.add(corner.fromBufferAttribute(position, index.getX(i + k)).applyMatrix4(mesh.matrixWorld))
    at.divideScalar(3)
    let nearest, least = Infinity
    for (const box of boxes) {
      const { stack, level } = box, above = at.y - BOX.floor - BOX.pitch * level, inside = level === stack.high - 1 ? above > -0.02 : above > -0.02 && above < BOX.pitch - 0.005, away = Math.hypot(at.x - stack.x, at.z - stack.z) + (inside ? 0 : 5 + Math.abs(above))
      if (away < least) [nearest, least] = [box, away]
    }
    if (!lists.has(nearest)) lists.set(nearest, [])
    lists.get(nearest).push(index.getX(i), index.getX(i + 1), index.getX(i + 2))
  }
  for (const [box, list] of lists) {
    const part = mesh.clone()
    part.geometry = mesh.geometry.clone()
    part.geometry.setIndex(list)
    mesh.parent.add(part)
    box.group.attach(part)
    if (mesh.material.name === 'catch') caught.push([box, part])
  }
  mesh.removeFromParent()
  return caught
}

export function createVessel({ renderer, scene, light, drift, spray, sound }) {
  const ship = new Trawler(drift), boat = ship.group, root = new THREE.Group(), model = new THREE.Group(), fromStern = new THREE.Group(), washed = createWash(), rained = new THREE.Group(), cabin = createDrowningCabin(renderer, { ship, root, model, washed, box: INSIDE }), screens = createScreens(), wipers = createWipers(WIPERS), point = new THREE.Vector3(), velocity = new THREE.Vector3()
  const running = { uHigh: { value: 1 }, uLit: worn.uLit, uTime: worn.uTime, uWet: worn.uWet }, smoke = createFunnelSmoke([EXHAUST], ship, drift, 0.13), gulls = createGulls(GULLS, PERCHES, ship, drift)
  const hung = Object.fromEntries(Object.entries(PIVOTS).map(([name, at]) => [name, Object.assign(new THREE.Group(), { name }).translateX(at.x).translateY(at.y).translateZ(at.z)]))
  const boxes = STACKS.flatMap((stack, s) => Array.from({ length: stack.high }, (_, level) => ({ stack: { ...stack, own: s }, level, group: new THREE.Group(), at: new THREE.Vector3(stack.x, BOX.floor + BOX.pitch * level + 0.12, stack.z) }))), shoved = STACKS.map(() => 0), flotsam = createFlotsam(boxes, { root, model, ship, drift, breadth, long: 0.95, afloat: 0.10 })
  const middle = INSIDE.getCenter(new THREE.Vector3()), reach = INSIDE.getSize(new THREE.Vector3()).multiplyScalar(0.5), aside = new THREE.Matrix4().makeTranslation(middle.negate())
  const soaking = createSoaking(worn, { stern: STERN, length: LINES.length, breadth, low: -2.8, high: 3.4 })
  let sounder, mirror, net, slam = 0, sinceSplash = 9, goneFor = 0, heard = 0, untilCry = 2, untilCreak = 4
  fromStern.position.x = STERN
  model.position.x = -STERN
  fromStern.add(model)
  boat.add(fromStern)
  root.add(boat, smoke.mesh, gulls.mesh)
  washed.uWay = { value: 0 }
  washed.uRun = { value: ship.run }
  const hull = { ...LINES, kind: 'trawler' }, deck = deckHeights(), deckWater = createDeckWater(deck, hull, light, -STERN, washed), { flow } = deckWater
  deckWater.meshes.forEach((mesh, i) => { mesh.renderOrder = -0.45 + 0.1 * i })
  fromStern.add(...deckWater.meshes)

  const { stow } = flotsam
  boxes.forEach(stow)
  const cellAt = ({ x, z }) => Math.round((z / deck.cell) + (deck.rows - 1) / 2) * deck.columns + Math.round((x - STERN - deck.start) / deck.cell)

  /** seas deep enough on deck lift the boxes off their stacks, topmost first, and carry them over the side */
  function losingBoxes(dt) {
    STACKS.forEach((stack, s) => {
      const deep = flow.depth[cellAt(stack)] ?? 0
      shoved[s] = Math.max(shoved[s] + (ship.respite ? 0 : Math.max(deep - WASHES_AT, 0) * 1.6 - 0.05 + (Math.abs(ship.roll.value) > 0.75 ? 2 : 0)) * dt, 0)
      if (shoved[s] < SHOVED_LOOSE) return
      const top = boxes.filter(box => box.stack.own === s && !box.loose).at(-1)
      if (!top) return
      shoved[s] = 0
      flotsam.toss(top, Math.sign(stack.z))
    })
  }

  function breakOn(spot, dt) {
    const { x, z, rise, nx, nz, flare, isBow } = spot, c = Math.cos(ship.heading), s = Math.sin(ship.heading), outX = nx * c + nz * s, outZ = nz * c - nx * s, afloat = 1 - smoothstep(ship.deep, 1, 4)
    const facing = clamp(-(outX * WIND.x + outZ * WIND.y), 0, 1), curling = smoothstep(breaker.height * Math.exp(-((breaker.x - x) ** 2 + (breaker.z - z) ** 2) / 70), 1.3, 5), ploughing = isBow ? smoothstep(ship.speed, 1.8, 6) : 0
    const storm = smoothstep(weather.force, 3.5, 8), hit = afloat * Math.min(smoothstep(rise, 1.2, 4.6) * storm * (isBow ? 1 : 0.14 + 0.45 * facing) + (isBow ? 0.85 : 0.6) * curling * (0.3 + 0.7 * facing), 1.3)
    spot.burst = Math.max(spot.burst - 2.4 * dt, hit)
    const strength = Math.max(spot.burst, 0.16 * ploughing * afloat * smoothstep(weather.force, 1.5, 6) * smoothstep(spot.x0, 8, 12))
    if (strength < 0.05) return 0
    const huge = 1 + 0.9 * smoothstep(weather.force, 8, 12) * Math.min(spot.burst, 1)
    for (let i = 0; i < (isBow ? 190 : 75) * strength * dt + Math.random() - 0.4; i++) {
      const power = (0.25 + 0.95 * Math.random() ** 1.5) * (0.5 + strength), r = Math.random(), along = 1.7 * (Math.random() - 0.5)
      point.set(x + along * c + outX * 0.15, 0, z - along * s + outZ * 0.15)
      point.y = Math.max(seenHeight(point.x, point.z), -3) + 0.12
      const out = (1.8 + 2.8 * flare) * power * huge, up = (2.6 + 3.4 * storm * Math.min(spot.burst + 0.2, 1)) * huge * power
      velocity.set(outX * out + 0.4 * ship.speed * c - drift.x, up, outZ * out - 0.4 * ship.speed * s - drift.y)
      const kind = strength < 0.3 ? r < 0.15 ? 'mist' : 'drop' : r < 0.42 ? 'plume' : r < 0.60 ? 'sheet' : r < 0.70 ? 'smoke' : 'drop'
      spray.emit(point, velocity, 1.2 * huge, kind, kind === 'smoke' ? 1.6 + 1.8 * huge * Math.random() : kind === 'plume' ? 0.8 + 1.0 * huge * Math.random() : 1.3)
    }
    return Math.min(hit, 1)
  }

  function blowOffTheCrests(dt) {
    const fury = smoothstep(weather.force, 8, 12)
    for (let i = 0; i < 420 * fury * dt; i++) {
      const a = 2 * Math.PI * Math.random(), r = 12 + 75 * Math.random(), x = r * Math.cos(a), z = r * Math.sin(a), y = seenHeight(x, z)
      if (y < 1.6) continue
      velocity.set(WIND.x * weather.wind * 0.6 - drift.x, 1.2 + 2 * Math.random(), WIND.y * weather.wind * 0.6 - drift.y)
      spray.emit(point.set(x, y + 0.2, z), velocity, 1.9, Math.random() < 0.8 ? 'smoke' : 'plume', 1.5 + 2.4 * Math.random())
    }
  }

  function splashAboard(dt) {
    deckWater.lively(3200 * dt, (at, along, across, vigour) => {
      if (at.y > ROOF - 1 || Math.random() > vigour) return
      fromStern.localToWorld(point.copy(at))
      velocity.set(along * 0.6 + ship.speed, 0.5 + 1.9 * vigour * Math.random(), across * 0.8).applyAxisAngle(UP, ship.heading)
      velocity.x -= drift.x
      velocity.z -= drift.y
      spray.emit(point, velocity, 0.75, Math.random() < 0.2 ? 'sheet' : 'drop')
    })
  }

  /** water running out of the full net while it swings */
  function drip(dt) {
    if (ship.foundering) return
    for (let i = 0; i < (9 + 60 * worn.uWet.value) * dt + Math.random() - 1; i++) {
      hung.bag.localToWorld(point.set(0.5 * (Math.random() - 0.5), -2.9 - 0.3 * Math.random(), 0.5 * (Math.random() - 0.5)))
      if (bagLoose && point.y < 0) continue
      velocity.set(ship.speed, -0.3, 0).applyAxisAngle(UP, ship.heading)
      velocity.x -= drift.x
      velocity.z -= drift.y
      spray.emit(point, velocity, 0.10, 'drop', 0.4)
    }
  }

  function boil(dt) {
    const venting = smoothstep(ship.foundering, 0, 6)
    for (let i = 0; i < 1300 * venting * dt; i++) {
      const along = STERN + LINES.length * Math.random(), wide = breadth(along, MAIN_DECK)
      boat.localToWorld(point.set(along, lerp(MAIN_DECK, ROOF, Math.random()), Math.random() < 0.6 ? wide * Math.sign(Math.random() - 0.5) : wide * (2 * Math.random() - 1)))
      const sea = seenHeight(point.x, point.z)
      if (Math.abs(point.y - sea) > 0.6) continue
      point.y = sea + 0.1
      velocity.set(2 * (Math.random() - 0.5) - drift.x, 0.5 + 2.2 * Math.random() ** 2, 2 * (Math.random() - 0.5) - drift.y)
      spray.emit(point, velocity, 0.8, Math.random() < 0.15 ? 'smoke' : 'drop', 0.7 + 0.9 * Math.random())
    }
  }

  function makeNoise(dt) {
    const load = ship.revs, inside = ship.aboard, stopped = ship.foundering ? Math.exp(-ship.foundering * 0.8) : 1
    sound.motor('trawler diesel', diesel, heard * stopped * (inside ? 0.20 : 0.34) * (0.5 + 0.5 * load), (330 + 520 * load) / 60 * CYLINDERS / 2 / REFERENCE.firing, (inside ? 420 : lerp(500, 1700, load)) * lerp(0.6, 1, heard))
    untilCry -= dt
    if (untilCry < 0) {
      untilCry = lerp(...BETWEEN_CRIES, Math.random())
      const kind = Math.floor(CRIES * Math.random())
      if (gulls.near > 0.2) sound.chime(`gull ${kind}`, cry(kind), (inside ? 0.05 : 0.13) * heard * lerp(0.4, 1, Math.random()) * Math.sqrt(gulls.near), inside ? 1500 : lerp(2200, 7000, heard))
    }
    untilCreak -= dt
    const heaved = Math.max(Math.abs(ship.across.speed), Math.abs(ship.along.speed))
    if (untilCreak < 0 && heaved > 0.18) {
      untilCreak = 1.6 + 3 * Math.random()
      sound.chime('sheave', creak, 0.16 * heard * clamp(heaved * 1.6, 0.2, 1) * (inside ? 0.3 : 1), inside ? 700 : 3200)
    }
  }

  const bagHangs = new THREE.Vector3(0, -1, 0), bagGoes = new THREE.Vector3(), plumb = new THREE.Vector3(), turned = new THREE.Quaternion()
  let bagLoose = false
  /** In her ordinary rolling the net swings beneath its gantry; once she lies over further than that it hangs as gravity has it, or rests on the bed. */
  function swingBag(dt) {
    const { bag } = hung, { elements } = boat.matrixWorld
    boat.getWorldQuaternion(turned)
    if (elements[5] > LIES_OVER) {
      bagLoose = false
      bag.rotation.set(ship.across.value, 0, ship.along.value)
      return
    }
    if (!bagLoose) {
      bagLoose = true
      bagHangs.copy(DOWN).applyQuaternion(bag.quaternion).applyQuaternion(turned)
      bagGoes.set(0, 0, 0)
    }
    bag.getWorldPosition(point)
    const clear = point.y - (ship.bed?.(point.x, point.z) ?? -Infinity) - BAG_THICK, drop = clamp(clear / BAG_LONG, 0, 1), aside = Math.hypot(elements[4], elements[6]) || 1, out = Math.sqrt(1 - drop ** 2)
    plumb.set(out * elements[4] / aside, -drop, out * elements[6] / aside)
    for (let left = Math.min(dt, 0.1); left > 0; left -= 1 / 120) {
      const step = Math.min(left, 1 / 120)
      bagGoes.addScaledVector(point.subVectors(plumb, bagHangs), 9.81 / 2.35 * step).multiplyScalar(Math.exp(-0.9 * step))
      bagHangs.addScaledVector(bagGoes, step).normalize()
    }
    bag.quaternion.setFromUnitVectors(DOWN, point.copy(bagHangs).applyQuaternion(turned.invert()))
  }

  function work(t, dt) {
    const gloom = Math.max(1 - weather.fair, squall.value), wetting = Math.max(rainfall(), 0.6 * slam), drowned = ship.deep > DECKS_UNDER || ship.over > 7
    worn.uLit.value = damp(worn.uLit.value, drowned ? 0 : lerp(0.08, 1, gloom), drowned ? 4 : 1, dt)
    worn.uWet.value = damp(worn.uWet.value, wetting, wetting > worn.uWet.value ? 0.7 : 0.03, dt)
    worn.uTime.value = t
    washed.uWay.value = Math.abs(ship.speed) * (ship.showing ?? 1)
    washed.uFoundered.value = drowned
    rained.visible = !washed.uFoundered.value
    hung.propeller.rotation.x = -ship.turned % (2 * Math.PI)
    hung.rudder.rotation.y = -HARD_OVER * ship.rudder
    hung.helm.quaternion.setFromAxisAngle(HELM.axis, WHEEL_TURNS * ship.rudder)
    swingBag(dt)
    unswing(hung.bag)
    if (!ship.foundering) {
      hung.scanone.rotation.y -= 2.6 * dt
      hung.scantwo.rotation.y -= 3.7 * dt
      screens.update(dt, ship)
    }
    wipers.sweep(t)
    smoke.mesh.visible = !ship.foundering
    smoke.advance(dt)
    gulls.advance(t, dt)
  }

  return {
    ship, washed, root, model: fromStern, aboardWater: cabin.within(deckWater),
    get covered() { return cabin.covered },
    get slam() { return slam },
    get wrecked() { return goneFor > SECONDS_BEFORE_ANOTHER && cabin.closedOver },
    get enclosed() { return ship.aboard ? 0.5 : 0 },
    keepDry({ uToShelter, uShelter }) {
      model.updateWorldMatrix(true, false)
      uToShelter.value.copy(model.matrixWorld).invert().premultiply(aside)
      uShelter.value.set(reach.x, reach.y, reach.z, 1)
    },
    async load() {
      const [{ scene: body }, day, lamps] = await Promise.all([new GLTFLoader().setPath('trawler/').setMeshoptDecoder(MeshoptDecoder).loadAsync('trawler.glb'), loadPicture(renderer, 'day'), loadPicture(renderer, 'lamps')])
      const skins = {}, panes = [], parts = [], whole = new THREE.Group()
      worn.uDay.value = day
      worn.uLamps.value = lamps
      whole.add(body)
      whole.updateMatrixWorld(true)
      body.traverse(part => { if (part.isMesh) parts.push(part) })
      for (const part of parts) {
        const { name } = part.material
        part.material = skins[name] ??= skin(name, screens.map)
        part.castShadow = !part.material.transparent && name !== 'lamp' && name !== 'flood'
        part.receiveShadow = true
        part.frustumCulled = false
        if (part.material.transparent) part.renderOrder = -0.5
        if (name === 'pane') panes.push(part)
      }
      const { roofs, glass } = createWalls(whole, panes, WIPERS, 0), wet = wetGlass(glass, worn.uWet, worn.uTime, { front: 1000, floor: 0, middle: 0 }, WIPERS)
      net = fillNet(Object.fromEntries(parts.map(part => [part.material.name, part])), name => skin(name))
      const berth = new THREE.Group()
      for (const box of boxes) {
        berth.add(box.group)
        box.group.position.copy(box.at)
        box.group.quaternion.identity()
      }
      whole.add(berth, ...Object.values(hung))
      whole.updateMatrixWorld(true)
      for (const part of parts) {
        const { name } = part.material
        if (name.startsWith('box') || name === 'void') unstacked(part, boxes)
        else if (name === 'catch') unstacked(part, boxes).forEach(([box, plain], i) => {
          box.group.add(boxed(plain, skins.icedfish ??= skin('icedfish'), 40 + i))
          plain.removeFromParent()
        })
        else if (REPLACED.includes(name)) part.removeFromParent()
        else if (pivotOf(name)) hung[pivotOf(name)].attach(part)
      }
      for (const part of net.parts) hung.bag.attach(part)
      net.fill(hung.bag)
      boxes.forEach(stow)
      cabin.glaze(glass)
      rained.add(wet, createSplashes(roofs, running, { count: 5000, above: MAIN_DECK - 0.1, dry: INSIDE, smallest: 0 }))
      model.add(whole, ...wipers.mounted, createLamps(LAMPS, running), rained)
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
      boxes.forEach(stow)
      shoved.fill(0)
      screens.clear(ship)
      gulls.gather()
      slam = goneFor = 0
      cabin.empty()
      washed.uFoundered.value = false
    },
    release: () => {
      heard = 0
      sound.motor('trawler diesel', diesel, 0, 1, 500)
    },
    sound(camera) {
      cabin.look(worn.uTime.value, camera)
      running.uHigh.value = renderer.domElement.height
      model.updateWorldMatrix(true, false)
      worn.uToShip.value.copy(model.matrixWorld).invert()
      net.look(camera, hung.bag)
      sounder(camera)
      mirror(camera, 0)
      heard = clamp(18 / Math.max(camera.getWorldPosition(point).distanceTo(boat.position), 18), 0.12, 1)
    },
    advance(t, dt, helm, throttle) {
      ship.step(t, dt, helm, throttle)
      cabin.update(dt)
      model.updateWorldMatrix(true, false)
      deckWater.update(t, dt, ship, fromStern)
      ship.carry(flow, dt)
      work(t, dt)
      losingBoxes(dt)
      flotsam.advance(t, dt)
      soaking.update(model, dt)
      makeNoise(dt)
      splashAboard(dt)
      drip(dt)
      blowOffTheCrests(dt)
      if (ship.foundering) boil(dt)
      goneFor = ship.deep > GONE_UNDER || ship.over > 26 ? goneFor + dt : 0
      let hardest = 0
      for (const spot of ship.spots) hardest = Math.max(hardest, breakOn(spot, dt))
      slam = Math.max(slam * Math.exp(-1.4 * dt), hardest * 0.8)
      sinceSplash += dt
      if (ship.thump > 0.4) {
        sound.crack(0.25 * heard)
        ship.thump = 0
      }
      if (hardest > 0.55 && sinceSplash > 1.5) {
        sinceSplash = 0
        sound.splash(0.5 * hardest)
      }
    },
  }
}
