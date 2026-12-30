import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { createSounder } from './beneath.js'
import { breaker } from './breaker.js'
import { createDeckWater } from './deck.js'
import { createFlotsam } from './flotsam.js'
import { createMirror } from './mirror.js'
import { WIND, createWash, seenHeight, weather } from './sea.js'
import { createSoaking } from './soaking.js'
import { Stocherkahn } from './stocherkahn-motion.js'
import { BULWARKS, LINES, STERN, breadth, deckHeights, wayUp } from './stocherkahn-plan.js'
import { createPainter } from './stocherkahn-painter.js'
import { createPole } from './stocherkahn-pole.js'
import { createSkins, worn } from './stocherkahn-skin.js'
import { clatter } from './stocherkahn-sounds.js'
import { rainfall } from './weather.js'

const { clamp, damp, lerp, smoothstep } = THREE.MathUtils
const UP = new THREE.Vector3(0, 1, 0)
const LIES_FOR = 13, DECKS_UNDER = 0.36, TEXTURES = ['oak', 'pine'].flatMap(name => [`${name}-colour`, `${name}-relief`])
const KINDS = {
  seat: { floodsAt: 0.9, blown: 0, sail: 0.04 }, back: { floodsAt: 1.1, blown: 0.055, sail: 0.24 }, crate: { floodsAt: 0.8, blown: 0, sail: 0, sinks: true, slides: true },
  wicker: { floodsAt: 0.35, blown: 0.05, sail: 0.12, slides: true }, scoop: { floodsAt: 0.35, blown: 0.02, sail: 0.05, slides: true }, pole: { floodsAt: 0.9, blown: 0.03, sail: 0.05 },
}

export const framing = {
  makesItsOwnSpray: true, softest: 1.1, overTheCrests: true,
  outside: new THREE.Vector3(7.6, 2.7, 7.4), target: new THREE.Vector3(0, 0.55, 0), farTarget: new THREE.Vector3(0, 5.0, 0), nearest: 2.4, farthest: 90, lowest: 0.35,
  astern: new THREE.Vector3(-10.2, 3.1, 3.4), asternTarget: new THREE.Vector3(0, 0.8, 0), arrived: 0.12, riding: [1e3, 2e3],
  shadow: { left: -7, right: 7, top: 7, bottom: -7, near: 14, far: 50 }, sunTarget: 0, sunFollows: true,
  seat: { eye: new THREE.Vector3(-4.15, 2.12, 0), roundTheSheet: 0, lookAhead: -0.24, steadying: 0.4 },
}

async function loadMaps(renderer) {
  const loader = new THREE.TextureLoader(), load = async (path, colour, wraps = true) => {
    const map = await loader.loadAsync(path)
    Object.assign(map, { flipY: false, anisotropy: 8, colorSpace: colour ? THREE.SRGBColorSpace : THREE.NoColorSpace })
    if (wraps) map.wrapS = map.wrapT = THREE.RepeatWrapping
    renderer.initTexture(map)
    return map
  }
  const [day, ...maps] = await Promise.all([load('stocherkahn/day.webp', false, false), ...TEXTURES.map(name => load(`longship/${name}.webp`, name.endsWith('colour')))])
  return { day, ...Object.fromEntries(TEXTURES.map((name, i) => [name, maps[i]])) }
}

export function createVessel({ renderer, scene, light, drift, spray, sound }) {
  const ship = new Stocherkahn(drift), boat = ship.group, root = new THREE.Group(), model = new THREE.Group(), fromStern = new THREE.Group(), washed = createWash()
  const point = new THREE.Vector3(), velocity = new THREE.Vector3(), soaking = createSoaking(worn, { stern: STERN, length: LINES.length, breadth, low: -0.4, high: 0.9 }), things = []
  let flotsam, pole, painter, sounder, mirror, slam = 0, sinceSplash = 9, goneFor = 0, heard = 0
  fromStern.position.x = STERN
  model.position.x = -STERN
  fromStern.add(model)
  boat.add(fromStern)
  root.add(boat)
  washed.uWay = { value: 0 }
  washed.uRun = { value: ship.run }
  const hull = { ...LINES, kind: 'stocherkahn' }, deck = deckHeights(), deckWater = createDeckWater(deck, hull, light, -STERN, washed), { flow } = deckWater
  deckWater.meshes.forEach((mesh, i) => { mesh.renderOrder = -0.45 + 0.1 * i })
  fromStern.add(...deckWater.meshes)

  function emit(outX, up, outZ, spread, kind, size) {
    velocity.set(outX, up, outZ).applyAxisAngle(UP, ship.heading)
    velocity.x += ship.velocity.x - drift.x
    velocity.z += ship.velocity.y - drift.y
    spray.emit(point, velocity, spread, kind, size)
  }

  function breakOn(spot, dt) {
    const { x, z, rise, nx, nz, flare, isBow } = spot, c = Math.cos(ship.heading), s = Math.sin(ship.heading), outX = nx * c + nz * s, outZ = nz * c - nx * s
    const facing = clamp(-(outX * WIND.x + outZ * WIND.y), 0, 1), curling = smoothstep(breaker.height * Math.exp(-((breaker.x - x) ** 2 + (breaker.z - z) ** 2) / 24), 0.7, 3), ploughing = isBow ? smoothstep(ship.speed, 0.9, 2.6) : 0
    const rough = smoothstep(weather.force, 2, 6.5), afloat = 1 - smoothstep(ship.deep, 0.1, 0.4)
    const hit = afloat * Math.min(smoothstep(rise, 0.8, 3.4) * rough * (isBow ? 0.8 : 0.10 + 0.4 * facing) + (isBow ? 0.8 : 0.5) * curling * (0.3 + 0.7 * facing), 1.3)
    spot.burst = Math.max(spot.burst - 3.2 * dt, hit)
    const strength = Math.max(spot.burst, 0.10 * ploughing * afloat)
    if (strength < 0.05) return 0
    const huge = 1 + 0.45 * smoothstep(weather.force, 8, 12) * Math.min(spot.burst, 1)
    for (let i = 0; i < (isBow ? 80 : 45) * strength * dt + Math.random() - 0.4; i++) {
      const power = (0.25 + 0.95 * Math.random() ** 1.5) * (0.5 + strength), r = Math.random(), along = 0.6 * (Math.random() - 0.5)
      point.set(x + along * c + outX * 0.06, 0, z - along * s + outZ * 0.06)
      point.y = Math.max(seenHeight(point.x, point.z), -2) + 0.04
      const out = (0.7 + 1.1 * flare) * power * huge, rises = (0.8 + 2.2 * rough * Math.min(spot.burst + 0.15, 1)) * huge * power
      velocity.set(outX * out + ship.velocity.x * 0.45 - drift.x, rises, outZ * out + ship.velocity.y * 0.45 - drift.y)
      const kind = strength < 0.3 ? r < 0.10 ? 'mist' : 'drop' : r < 0.22 ? 'burst' : r < 0.22 + 0.10 * Math.min(spot.burst, 1) ? 'plume' : r < 0.46 ? 'sheet' : r < 0.54 ? 'mist' : 'drop'
      spray.emit(point, velocity, 0.42 * huge, kind, kind === 'plume' ? 0.3 + 0.3 * huge * Math.random() : kind === 'drop' ? 0.6 : 0.32 + 0.3 * Math.random())
    }
    return Math.min(hit, 1)
  }

  function blowOffTheCrests(dt) {
    const fury = smoothstep(weather.force, 8, 12)
    for (let i = 0; i < 380 * fury * dt; i++) {
      const a = 2 * Math.PI * Math.random(), r = 9 + 55 * Math.random(), x = r * Math.cos(a), z = r * Math.sin(a), y = seenHeight(x, z)
      if (y < 1.4) continue
      velocity.set(WIND.x * weather.wind * 0.6 - drift.x, 1 + 1.6 * Math.random(), WIND.y * weather.wind * 0.6 - drift.y)
      spray.emit(point.set(x, y + 0.15, z), velocity, 1.7, Math.random() < 0.8 ? 'smoke' : 'plume', 1 + 1.7 * Math.random())
    }
  }

  /** wind plucks the boards out of their slots and water floats them off their rails */
  function comeAdrift(dt) {
    if (ship.respite) return
    const gale = smoothstep(weather.force, 6.5, 11) * (1 + 0.6 * ship.gust), heeled = Math.abs(ship.roll.value)
    for (const thing of things) {
      const { kind, loose, held } = thing, { floodsAt, blown, sail, slides } = KINDS[kind]
      if (loose || kind === 'pole' && !pole.stowed && !ship.foundering) continue
      thing.shaken += (blown * Math.max(gale, 0) + 0.25 * Math.max(ship.flood - floodsAt, 0) + (slides && heeled > 0.5 ? 1.5 : 0) + (ship.over ? 3 : 0)) * dt
      if (thing.shaken < held) continue
      const leeward = Math.sign(WIND.x * Math.sin(ship.heading) + WIND.y * Math.cos(ship.heading)) || 1
      flotsam.toss(thing, leeward, ship.over ? 0 : 0.42)
      thing.speed.x += WIND.x * weather.wind * sail
      thing.speed.z += WIND.y * weather.wind * sail
      if (kind === 'pole') ship.poleless = true
      sound.chime('boards', clatter, 0.16 * heard, 2600)
    }
  }

  function splashAboard(dt) {
    deckWater.lively(1500 * dt, (at, along, across, vigour) => {
      if (Math.random() > vigour) return
      fromStern.localToWorld(point.copy(at))
      emit(along * 0.6, 0.3 + 1.1 * vigour * Math.random(), across * 0.8, 0.6, Math.random() < 0.12 ? 'sheet' : 'drop', 0.7)
    })
  }

  function boil(dt) {
    const rising = smoothstep(ship.foundering, 0, 2) * (1 - smoothstep(ship.foundering, 4, 10))
    for (let i = 0; i < rising * 420 * dt; i++) {
      const along = 6.5 * (Math.random() - 0.5)
      boat.localToWorld(point.set(along, 0.2, (Math.random() * 2 - 1) * breadth(along, 0.4)))
      point.y = seenHeight(point.x, point.z)
      velocity.set((Math.random() - 0.5) * 1.6 - drift.x, 0.5 + 1.9 * Math.random() ** 2, (Math.random() - 0.5) * 1.6 - drift.y)
      spray.emit(point, velocity, 0.6, Math.random() < 0.12 ? 'mist' : 'drop')
    }
  }

  function work(dt) {
    const wet = Math.max(rainfall(), 0.8 * slam, ship.over ? 1 : 0)
    worn.uWet.value = damp(worn.uWet.value, wet, wet > worn.uWet.value ? 0.6 : 0.03, dt)
    worn.uToShip.value.copy(model.matrixWorld).invert()
    washed.uWay.value = Math.abs(ship.speed) * (1 - smoothstep(ship.deep, 0.1, 0.4))
    washed.uFoundered.value = ship.deep > DECKS_UNDER || Math.cos(boat.rotation.x) < 0.2
  }

  function gather(meshes, n, kind) {
    const box = new THREE.Box3(), group = new THREE.Group(), turn = kind === 'back' ? wayUp(n - 9) : new THREE.Quaternion()
    for (const mesh of meshes) box.expandByObject(mesh)
    const at = box.getCenter(new THREE.Vector3())
    group.position.copy(at)
    group.quaternion.copy(turn)
    group.updateMatrixWorld(true)
    for (const mesh of meshes) group.attach(mesh)
    things.push({ group, at, turn, kind, sinks: KINDS[kind].sinks, long: kind === 'pole' ? 1.2 : 0.6, afloat: kind === 'wicker' ? 0.05 : 0.005 })
  }

  function stowAll() {
    for (const thing of things) {
      flotsam.stow(thing)
      Object.assign(thing, { shaken: 0, held: 0.5 + 1.3 * Math.random() })
    }
  }

  return {
    ship, washed, root, model: fromStern, aboardWater: deckWater, bulwarks: BULWARKS,
    get slam() { return slam },
    get wrecked() { return goneFor > 0 },
    async load() {
      const [{ scene: timbers }, maps] = await Promise.all([new GLTFLoader().setPath('stocherkahn/').setMeshoptDecoder(MeshoptDecoder).loadAsync('stocherkahn.glb'), loadMaps(renderer)]), skins = createSkins(maps), items = new Map(), parts = []
      worn.uDay.value = maps.day
      timbers.updateMatrixWorld(true)
      timbers.traverse(part => { if (part.isMesh) parts.push(part) })
      for (const part of parts) {
        const { name } = part.material, [, n, look] = name.match(/^loose(\d+)(\w+)$/) ?? [], own = name.startsWith('pole') ? 'pole' : n
        part.material = skins(look ?? name, { aloft: own === 'pole' })
        part.castShadow = part.receiveShadow = true
        part.frustumCulled = false
        if (own) items.set(own, [...items.get(own) ?? [], { part, look: look ?? 'pole' }])
      }
      for (const [n, pieces] of items) gather(pieces.map(({ part }) => part), Number(n), pieces.map(({ look }) => look).find(look => look in KINDS))
      flotsam = createFlotsam(things, { root, model, ship, drift, breadth, long: 0.6, afloat: 0.005 })
      stowAll()
      pole = createPole(things.find(({ kind }) => kind === 'pole'), { ship, boat, drift, emit, point, sound })
      model.add(timbers)
      painter = createPainter(model, drift, skins('painter', { aloft: true }))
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
      flow.depth.fill(0)
      soaking.forget()
      stowAll()
      pole.reset()
      painter.reset()
      slam = goneFor = 0
      washed.uFoundered.value = false
    },
    release() { heard = 0 },
    sound(camera) {
      heard = clamp(9 / Math.max(camera.getWorldPosition(point).distanceTo(boat.position), 9), 0.12, 1)
      sounder(camera)
      mirror(camera, 0)
    },
    advance(t, dt, helm, throttle) {
      ship.step(t, dt, helm, throttle)
      model.updateWorldMatrix(true, false)
      deckWater.update(t, dt, ship, fromStern)
      ship.carry(flow, dt)
      soaking.update(model, dt)
      work(dt)
      pole.update(dt, heard)
      painter.update(dt)
      comeAdrift(dt)
      flotsam.advance(t, dt)
      splashAboard(dt)
      blowOffTheCrests(dt)
      if (ship.foundering) boil(dt)
      goneFor = ship.foundering > LIES_FOR ? goneFor + dt : 0
      let hardest = 0
      for (const spot of ship.spots) hardest = Math.max(hardest, breakOn(spot, dt))
      slam = Math.max(slam * Math.exp(-1.7 * dt), hardest * 0.8)
      sinceSplash += dt
      if (hardest > 0.5 && sinceSplash > 1.1) {
        sinceSplash = 0
        sound.splash(0.35 * hardest)
      }
    },
  }
}
