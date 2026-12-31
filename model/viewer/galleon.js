import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { createSounder } from './beneath.js'
import { breaker } from './breaker.js'
import { createDeckWater } from './deck.js'
import { createPennants } from './dreadnought-colours.js'
import { createFlag } from './galleon-colours.js'
import { createVenting } from './foundering.js'
import { createBroadside } from './galleon-guns.js'
import { Galleon } from './galleon-motion.js'
import { createCordage } from './galleon-cordage.js'
import { LINES, STERN, WHEEL, breadth, deckAt, deckHeights } from './galleon-plan.js'
import { createRig } from './galleon-rig.js'
import { createRopes } from './galleon-ropes.js'
import { layRope } from './rope-lay.js'
import { skin, worn } from './galleon-skin.js'
import { createSpars, segmentOf } from './galleon-spars.js'
import { createLamps } from './lamps.js'
import { createMirror } from './mirror.js'
import { WIND, createWash, seenHeight, squall, weather } from './sea.js'
import { createSoaking } from './soaking.js'
import { rainfall } from './weather.js'

const { clamp, damp, lerp, smoothstep } = THREE.MathUtils
const UP = new THREE.Vector3(0, 1, 0), WARM = 0xffb45c, KEEP_OUT = new THREE.Vector3(27, 34, 11)
const GONE_UNDER = 10, KEEL_UP_FOR = 14, ADRIFT_FOR = 8, NO_RIG_LEFT = 0.99, DECKS_UNDER = 4, SECONDS_BEFORE_ANOTHER = 3

export const framing = {
  scale: 3.1, makesItsOwnSpray: true, softest: 1.15,
  outside: new THREE.Vector3(43, 13, 47), target: new THREE.Vector3(0, 11, 0), nearest: 9, farthest: 280, lowest: 1.1,
  closest: ({ x, y, z }) => ((x / KEEP_OUT.x) ** 4 + (y / KEEP_OUT.y) ** 4 + (z / KEEP_OUT.z) ** 4) ** -0.25,
  astern: new THREE.Vector3(-55, 18, 26), asternTarget: new THREE.Vector3(0, 10, 0), arrived: 0.8, riding: [14, 70],
  shadow: { left: -32, right: 32, top: 34, bottom: -26, near: -40, far: 110 }, softness: 0.045, sunTarget: 9,
  seat: { eye: new THREE.Vector3(-10.35, deckAt(-10.35) + 1.72, 0), roundTheSheet: 0, lookAhead: -0.06, steadying: 0.2 },
}

const LAMPS = [
  { x: -18.89, y: 10.95, z: 0, size: 0.62, colour: WARM }, ...[-2.05, 2.05].map(z => ({ x: -18.89, y: 10.45, z, size: 0.56, colour: WARM })),
  ...[-3.35, 3.35].flatMap(z => [{ x: 8.33, y: 4.90, z, size: 0.26, colour: WARM }, { x: -4.33, y: 4.66, z, size: 0.26, colour: WARM }]),
]
const STREAMERS = [[11.4, 29.3, 0, 4.2, 0.42], [-12.4, 22.7, 0, 3.2, 0.36]], FLAGSTAFF = [0.86, 32.2, 0]

async function loadLight(renderer, name) {
  const map = await new THREE.TextureLoader().loadAsync(`galleon/${name}.webp`)
  Object.assign(map, { flipY: false, anisotropy: 4, format: THREE.RedFormat })
  renderer.initTexture(map)
  return map
}

export function createVessel({ renderer, scene, light, drift, spray, sound }) {
  const ship = new Galleon(drift), boat = ship.group, root = new THREE.Group(), model = new THREE.Group(), fromStern = new THREE.Group(), washed = createWash(), point = new THREE.Vector3(), velocity = new THREE.Vector3()
  const wheel = new THREE.Group(), spars = createSpars(ship), rig = createRig(light, spars), pennants = createPennants(STREAMERS, worn.uTime), { flag, blow } = createFlag(FLAGSTAFF, worn.uTime), running = { uHigh: { value: 1 }, uLit: worn.uLit }
  const aloft = [{ cloth: flag, segment: segmentOf('main', FLAGSTAFF[1]), place: FLAGSTAFF }, ...pennants.group.children.map((cloth, i) => ({ cloth, segment: segmentOf(i ? 'mizzen' : 'fore', STREAMERS[i][1]), place: STREAMERS[i].slice(0, 3) }))]
  const soaking = createSoaking(worn, { stern: STERN, length: LINES.length, breadth, low: -4.5, high: 7 })
  const guns = createBroadside({ ship, model, drift, sound })
  let sounder, mirror, ropes, cordage, sinceKnock = 9, slam = 0, sinceSplash = 9, goneFor = 0, dismastedFor = 0
  const vent = createVenting(ship, { spray, drift, breadth, stern: STERN, length: LINES.length, low: 0, high: 9, rate: 1700 })
  fromStern.position.x = STERN
  model.position.x = -STERN
  wheel.position.copy(WHEEL)
  fromStern.add(model)
  boat.add(fromStern)
  root.add(boat, guns.group)
  washed.uWay = { value: 0 }
  washed.uRun = { value: ship.run }
  const hull = { ...LINES, kind: 'galleon' }, deck = deckHeights(), deckWater = createDeckWater(deck, hull, light, -STERN, washed), { flow } = deckWater
  deckWater.meshes.forEach((mesh, i) => { mesh.renderOrder = -0.45 + 0.1 * i })
  fromStern.add(...deckWater.meshes)

  function breakOn(spot, dt) {
    const { x, z, rise, nx, nz, flare, isBow } = spot, c = Math.cos(ship.heading), s = Math.sin(ship.heading), outX = nx * c + nz * s, outZ = nz * c - nx * s, afloat = 1 - smoothstep(ship.deep, 1.5, 5)
    const facing = clamp(-(outX * WIND.x + outZ * WIND.y), 0, 1), curling = smoothstep(breaker.height * Math.exp(-((breaker.x - x) ** 2 + (breaker.z - z) ** 2) / 80), 1.3, 5), ploughing = isBow ? smoothstep(ship.speed, 1.8, 5.5) : 0
    const storm = smoothstep(weather.force, 4, 8.5), hit = afloat * Math.min(smoothstep(rise, 1.3, 4.8) * storm * (isBow ? 1 : 0.10 + 0.4 * facing) + (isBow ? 0.85 : 0.5) * curling * (0.3 + 0.7 * facing), 1.3)
    spot.burst = Math.max(spot.burst - 2.3 * dt, hit)
    const strength = Math.max(spot.burst, 0.16 * ploughing * afloat * smoothstep(weather.force, 1.5, 6) * smoothstep(spot.x0, 10, 15))
    if (strength < 0.05) return 0
    const huge = 1 + 0.9 * smoothstep(weather.force, 8.5, 12) * Math.min(spot.burst, 1)
    for (let i = 0; i < (isBow ? 220 : 80) * strength * dt + Math.random() - 0.4; i++) {
      const power = (0.25 + 0.95 * Math.random() ** 1.5) * (0.5 + strength), r = Math.random(), along = 2.4 * (Math.random() - 0.5)
      point.set(x + along * c + outX * 0.2, 0, z - along * s + outZ * 0.2)
      point.y = Math.max(seenHeight(point.x, point.z), -3) + 0.15
      const out = (1.6 + 2.4 * flare) * power * huge, up = (2.9 + 3.2 * storm * Math.min(spot.burst + 0.2, 1)) * huge * power
      velocity.set(outX * out + 0.4 * ship.speed * c - drift.x, up, outZ * out - 0.4 * ship.speed * s - drift.y)
      const kind = strength < 0.3 ? r < 0.15 ? 'mist' : 'drop' : r < 0.44 ? 'plume' : r < 0.60 ? 'sheet' : r < 0.70 ? 'smoke' : 'drop'
      spray.emit(point, velocity, 1.4 * huge, kind, kind === 'smoke' ? 1.8 + 2 * huge * Math.random() : kind === 'plume' ? 0.9 + 1.1 * huge * Math.random() : kind === 'drop' ? 1.6 : kind === 'mist' ? 1.4 : 1.6)
    }
    return Math.min(hit, 1)
  }

  function blowOffTheCrests(dt) {
    const fury = smoothstep(weather.force, 8, 12)
    for (let i = 0; i < 440 * fury * dt; i++) {
      const a = 2 * Math.PI * Math.random(), r = 14 + 90 * Math.random(), x = r * Math.cos(a), z = r * Math.sin(a), y = seenHeight(x, z)
      if (y < 1.7) continue
      velocity.set(WIND.x * weather.wind * 0.6 - drift.x, 1.2 + 2 * Math.random(), WIND.y * weather.wind * 0.6 - drift.y)
      spray.emit(point.set(x, y + 0.2, z), velocity, 2, Math.random() < 0.8 ? 'smoke' : 'plume', 1.8 + 3 * Math.random())
    }
  }

  function splashAboard(dt) {
    deckWater.lively(5000 * dt, (at, along, across, vigour) => {
      if (Math.random() > vigour) return
      fromStern.localToWorld(point.copy(at))
      velocity.set(along * 0.6 + ship.speed, 0.5 + 1.6 * vigour * Math.random(), across * 0.8).applyAxisAngle(UP, ship.heading)
      velocity.x -= drift.x
      velocity.z -= drift.y
      spray.emit(point, velocity, 0.9, Math.random() < 0.15 ? 'sheet' : 'drop')
    })
  }

  function sufferAloft(dt) {
    for (const { name, part } of ship.strain.events) {
      spars.topple(name, part)
      spars.breakAt(name, part, point)
      for (let i = 0; i < 130; i++) spray.emit(point, velocity.randomDirection().multiplyScalar(2 + 5 * Math.random()), 0.7, 'drop')
      sound.crack(part === 'low' ? 1 : 0.7)
    }
    ship.strain.events = []
    let struck = 0
    spars.update(dt, ship.strain.masts, (length, force) => {
      if (!length.free && force > struck) struck = force
      if (!length.free && force > 0.5 && sinceKnock > 0.8) ship.strain.knock(length.name, length.part, force)
    })
    sinceKnock += dt
    if (struck > 0.25 && sinceKnock > 0.8) {
      sinceKnock = 0
      sound.crack(0.3 * struck)
    }
    ship.wreckage = spars.lengths.reduce((sum, l) => sum + (l.fallen && !l.free && l.wet ? l.side * (l.part === 'low' ? 1 : 0.4) : 0), 0)
    cordage.update(dt)
    for (const { cloth, segment, place } of aloft) {
      cloth.position.set(...place).applyMatrix4(spars.matrices[segment])
      if (!spars.broken) continue
      model.localToWorld(point.copy(cloth.position))
      cloth.visible = point.y > seenHeight(point.x, point.z)
    }
  }

  function work(t, dt) {
    const gloom = Math.max(1 - weather.fair, squall.value), soaking = Math.max(rainfall(), 0.7 * slam), drowned = ship.deep > DECKS_UNDER || ship.over > 7
    worn.uLit.value = damp(worn.uLit.value, drowned ? 0 : lerp(0.12, 1, gloom), drowned ? 4 : 1, dt)
    worn.uWet.value = damp(worn.uWet.value, soaking, soaking > worn.uWet.value ? 0.6 : 0.03, dt)
    worn.uTime.value = t
    washed.uWay.value = Math.abs(ship.speed) * ship.showing
    washed.uFoundered.value = drowned
    wheel.rotation.x = worn.uTurned.value = 4.2 * ship.rudder
    const x = WIND.x * weather.wind - drift.x, z = WIND.y * weather.wind - drift.y, breeze = smoothstep(Math.hypot(x, z), 0, 13)
    blow.value = breeze
    flag.rotation.y = Math.atan2(-z, x) - ship.heading
    pennants.stream(drift, ship.heading)
    sufferAloft(dt)
    rig.update(dt, ship, breeze)
    ropes.update(dt, worn.uWet.value)
  }

  return {
    ship, washed, root, model: fromStern, aboardWater: deckWater,
    action: guns.action,
    get tremor() { return guns.tremor },
    get slam() { return slam },
    get wrecked() { return goneFor > SECONDS_BEFORE_ANOTHER || dismastedFor > ADRIFT_FOR },
    get fate() { return ship.foundering ? undefined : 'You were dismasted' },
    get ropes() { return ropes },
    get spars() { return spars },
    get cordage() { return cordage },
    async load() {
      const laid = []
      const [{ scene: timbers }, day, lamps] = await Promise.all([new GLTFLoader().setPath('galleon/').setMeshoptDecoder(MeshoptDecoder).loadAsync('galleon.glb'), loadLight(renderer, 'day'), loadLight(renderer, 'lamps')]), skins = {}, turning = []
      worn.uDay.value = day
      worn.uLamps.value = lamps
      timbers.traverse(part => {
        if (!part.isMesh) return
        const { name } = part.material
        part.material = skins[name] ??= skin(name)
        part.castShadow = name !== 'lamp' && name !== 'glass'
        part.receiveShadow = true
        part.frustumCulled = false
        if (name.startsWith('wheel')) turning.push(part)
        if (name === 'rope' || name === 'tarred') laid.push(part)
      })
      timbers.add(wheel)
      timbers.updateMatrixWorld(true)
      for (const part of turning) wheel.attach(part)
      const wound = laid.map(layRope).filter(Boolean), loose = [...laid, ...wound].filter(part => part.material.name === 'rope')
      if (wound.length) timbers.add(...wound)
      cordage = createCordage(timbers.children.flatMap(o => o.isMesh ? [o] : o.children), model, spars, ship)
      ropes = createRopes(loose, model, flow)
      model.add(timbers, rig.group, pennants.group, flag, createLamps(LAMPS, running))
      sounder = createSounder(renderer, boat, model)
      mirror = createMirror(renderer, scene, root, deckWater.meshes, { sunlit: true })
      return { hull, deck }
    },
    embark(heading) {
      breaker.curls = true
      ship.embark(heading)
      this.renew()
    },
    renew() {
      ship.renew()
      spars.raise()
      cordage.settle()
      for (const { cloth } of aloft) cloth.visible = true
      rig.refresh()
      ropes.stow()
      guns.clear()
      soaking.forget()
      flow.depth.fill(0)
      slam = goneFor = dismastedFor = 0
      washed.uFoundered.value = false
    },
    sound(camera) {
      running.uHigh.value = renderer.domElement.height
      model.updateWorldMatrix(true, false)
      worn.uToShip.value.copy(model.matrixWorld).invert()
      sounder(camera)
      guns.see(camera)
      mirror(camera, 0)
    },
    advance(t, dt, helm, throttle) {
      ship.step(t, dt, helm, throttle)
      model.updateWorldMatrix(true, false)
      deckWater.update(t, dt, ship, fromStern)
      work(t, dt)
      guns.advance(dt)
      soaking.update(model, dt)
      splashAboard(dt)
      blowOffTheCrests(dt)
      if (ship.foundering) vent(dt)
      goneFor = ship.deep > GONE_UNDER || ship.over > KEEL_UP_FOR ? goneFor + dt : 0
      dismastedFor = ship.strain.lost > NO_RIG_LEFT ? dismastedFor + dt : 0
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
