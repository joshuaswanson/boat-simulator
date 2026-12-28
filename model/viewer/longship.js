import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { createSounder } from './beneath.js'
import { breaker } from './breaker.js'
import { createDeckWater } from './deck.js'
import { createFire } from './longship-fire.js'
import { createGear } from './longship-gear.js'
import { Longship } from './longship-motion.js'
import { createOars } from './longship-oars.js'
import { LINES, STEM, STERN, breadth, deckHeights } from './longship-plan.js'
import { createSail } from './longship-sail.js'
import { createSkins, worn } from './longship-skin.js'
import { KINDS, LAYOUT, PLAN } from './longship/gear.js'
import { Loose } from './loose.js'
import { createMirror } from './mirror.js'
import { WIND, createWash, seenHeight, weather } from './sea.js'
import { rainfall } from './weather.js'

const { clamp, damp, smoothstep } = THREE.MathUtils
const OUTBOARD = new Set(['rudder', 'tiller'])
const UP = new THREE.Vector3(0, 1, 0)
const GONE_UNDER = 7, DECKS_UNDER = 1.6, SECONDS_BEFORE_ANOTHER = 3, BAILED_PER_SECOND = 0.03
const TEXTURES = ['oak', 'pine', 'wool'].flatMap(name => [`${name}-colour`, `${name}-relief`])

export const framing = {
  scale: 1.75, makesItsOwnSpray: true, softest: 1.15,
  outside: new THREE.Vector3(29, 7.5, 33), target: new THREE.Vector3(0, 4.4, 0), nearest: 6, farthest: 170, clearance: 0.4,
  astern: new THREE.Vector3(-37, 10, 14), asternTarget: new THREE.Vector3(0, 3.6, 0), arrived: 0.5, riding: [6, 38],
  shadow: { left: -17, right: 17, top: 17, bottom: -14, near: -10, far: 80 }, sunTarget: 4.5,
  seat: { eye: new THREE.Vector3(-8.75, 2.62, 0.82), roundTheSheet: 0, lookAhead: -0.10, steadying: 0.3 },
}

async function loadMaps(renderer) {
  const loader = new THREE.TextureLoader().setPath('longship/')
  const load = async (name, colour, wraps = true) => {
    const map = await loader.loadAsync(`${name}.webp`)
    Object.assign(map, { flipY: false, anisotropy: 8, colorSpace: colour ? THREE.SRGBColorSpace : THREE.NoColorSpace })
    if (wraps) map.wrapS = map.wrapT = THREE.RepeatWrapping
    renderer.initTexture(map)
    return map
  }
  const [day, ...maps] = await Promise.all([load('day', false, false), ...TEXTURES.map(name => load(name, name.endsWith('colour')))])
  return { day, ...Object.fromEntries(TEXTURES.map((name, i) => [name, maps[i]])) }
}

export function createVessel({ renderer, scene, light, drift, spray, sound }) {
  const ship = new Longship(drift), boat = ship.group, root = new THREE.Group(), model = new THREE.Group(), fromStern = new THREE.Group(), washed = createWash(), point = new THREE.Vector3(), velocity = new THREE.Vector3(), up = new THREE.Vector3(), turn = new THREE.Quaternion()
  const apparent = [0, 0, 0]
  let gear, sail, oars, fire, sounder, mirror, rudder, tiller, slam = 0, sinceSplash = 9, sinceKnock = 9, goneFor = 0
  fromStern.position.x = STERN
  model.position.x = -STERN
  fromStern.add(model)
  boat.add(fromStern)
  root.add(boat)
  washed.uWay = { value: 0 }
  washed.uRun = { value: ship.run }
  const hull = { ...LINES, kind: 'longship' }, deck = deckHeights(), deckWater = createDeckWater(deck, hull, light, -STERN, washed), { flow } = deckWater
  deckWater.meshes.forEach((mesh, i) => { mesh.renderOrder = -0.45 + 0.1 * i })
  fromStern.add(...deckWater.meshes)
  const loose = new Loose(ship, { kinds: KINDS, layout: LAYOUT, plan: PLAN, hull: { breadth, stern: STERN, stem: STEM, top: 2.8, clear: 2.9, skirt: 0, ceiling: 3 } }, { splash: plunge, thump: knock })

  function breakOn(spot, dt) {
    const { x, z, rise, nx, nz, flare, isBow } = spot, c = Math.cos(ship.heading), s = Math.sin(ship.heading), outX = nx * c + nz * s, outZ = nz * c - nx * s
    const facing = clamp(-(outX * WIND.x + outZ * WIND.y), 0, 1), curling = smoothstep(breaker.height * Math.exp(-((breaker.x - x) ** 2 + (breaker.z - z) ** 2) / 40), 1, 4), ploughing = isBow ? smoothstep(ship.speed, 1.8, 5) : 0
    const storm = smoothstep(weather.force, 3, 8), afloat = 1 - smoothstep(ship.deep, 1, 2.5)
    const hit = afloat * Math.min(smoothstep(rise, 1.0, 4.2) * storm * (isBow ? 1 : 0.10 + 0.4 * facing) + (isBow ? 0.8 : 0.5) * curling * (0.3 + 0.7 * facing), 1.3)
    spot.burst = Math.max(spot.burst - 2.8 * dt, hit)
    const strength = Math.max(spot.burst, 0.16 * ploughing * afloat * smoothstep(spot.x0, 7, 10))
    if (strength < 0.05) return 0
    const huge = 1 + 0.5 * smoothstep(weather.force, 8.5, 12) * Math.min(spot.burst, 1)
    for (let i = 0; i < (isBow ? 300 : 90) * strength * dt + Math.random() - 0.4; i++) {
      const power = (0.25 + 0.95 * Math.random() ** 1.5) * (0.5 + strength), r = Math.random(), along = 1.5 * (Math.random() - 0.5)
      point.set(x + along * c + outX * 0.08, 0, z - along * s + outZ * 0.08)
      point.y = Math.max(seenHeight(point.x, point.z), -2) + 0.05
      const out = (1.1 + 1.8 * flare) * power * huge, rises = (1.7 + 3.0 * storm * Math.min(spot.burst + 0.2, 1)) * huge * power
      velocity.set(outX * out + 0.45 * ship.speed * c - drift.x, rises, outZ * out - 0.45 * ship.speed * s - drift.y)
      const kind = strength < 0.3 ? r < 0.10 ? 'mist' : 'drop' : r < 0.26 ? 'burst' : r < 0.26 + 0.14 * Math.min(spot.burst, 1) ? 'plume' : r < 0.50 ? 'sheet' : r < 0.58 ? 'mist' : 'drop'
      spray.emit(point, velocity, 0.7 * huge, kind, kind === 'plume' ? 0.5 + 0.5 * huge * Math.random() : kind === 'drop' ? 0.9 : kind === 'mist' ? 1.1 : 0.7 + 0.5 * Math.random())
    }
    return Math.min(hit, 1)
  }

  function blowOffTheCrests(dt) {
    const fury = smoothstep(weather.force, 8, 12)
    for (let i = 0; i < 380 * fury * dt; i++) {
      const a = 2 * Math.PI * Math.random(), r = 12 + 60 * Math.random(), x = r * Math.cos(a), z = r * Math.sin(a), y = seenHeight(x, z)
      if (y < 1.4) continue
      velocity.set(WIND.x * weather.wind * 0.6 - drift.x, 1 + 1.6 * Math.random(), WIND.y * weather.wind * 0.6 - drift.y)
      spray.emit(point.set(x, y + 0.15, z), velocity, 1.7, Math.random() < 0.8 ? 'smoke' : 'plume', 1 + 1.7 * Math.random())
    }
  }

  function plunge(thing, size) {
    for (let i = 0; i < 20 + 110 * size; i++) {
      const a = 2 * Math.PI * Math.random(), r = thing.shape.radius * (0.3 + 0.7 * Math.random()), out = (0.5 + 1.5 * Math.random()) * (0.5 + size)
      point.set(thing.x + r * Math.cos(a), 0, thing.z + r * Math.sin(a))
      point.y = seenHeight(point.x, point.z) + 0.05
      velocity.set(out * Math.cos(a) - drift.x, (1 + 2.8 * Math.random()) * (0.35 + 0.75 * size), out * Math.sin(a) - drift.y)
      spray.emit(point, velocity, 0.4, Math.random() < 0.35 ? 'sheet' : 'drop', 0.6 + 0.4 * size)
    }
    if (size > 0.35) sound.splash(0.3 * Math.min(size, 1))
  }

  function knock(force) {
    if (sinceKnock < 0.25 || force < 0.2) return
    sinceKnock = 0
    sound.crack(0.2 * force)
  }

  function dip(blade, entering) {
    for (let i = 0; i < (entering ? 7 : 4); i++) {
      point.set(blade.x + 0.5 * (Math.random() - 0.5), 0, blade.z + 0.5 * (Math.random() - 0.5))
      point.y = seenHeight(point.x, point.z) + 0.03
      velocity.set(0.7 * (Math.random() - 0.5) - drift.x, (entering ? 0.7 : 0.4) + 0.9 * Math.random(), 0.7 * (Math.random() - 0.5) - drift.y)
      spray.emit(point, velocity, 0.12, Math.random() < 0.25 ? 'spatter' : 'drop', 0.30 + 0.25 * Math.random())
    }
  }

  function splashAboard(dt) {
    deckWater.lively(6000 * dt, (at, along, across, vigour) => {
      if (Math.random() > vigour) return
      fromStern.localToWorld(point.copy(at))
      velocity.set(along * 0.6 + ship.speed, 0.4 + 1.3 * vigour * Math.random(), across * 0.8).applyAxisAngle(UP, ship.heading)
      velocity.x -= drift.x
      velocity.z -= drift.y
      spray.emit(point, velocity, 0.8, Math.random() < 0.15 ? 'sheet' : 'drop')
    })
  }

  function weigh(dt) {
    let volume = 0
    for (let i = 0; i < flow.count; i++) if (!flow.open[i]) volume += flow.depth[i]
    const kept = Math.exp(-BAILED_PER_SECOND * (ship.respite ? 12 : 1) * dt)
    for (let i = 0; i < flow.count; i++) flow.depth[i] *= kept
    ship.flood = volume * flow.cell ** 2
  }

  function boil(dt) {
    const rising = smoothstep(ship.foundering, 0, 6) * (1 - smoothstep(ship.deep, 6, 18))
    for (let i = 0; i < rising * 1500 * dt; i++) {
      const along = 21 * (Math.random() - 0.5)
      boat.localToWorld(point.set(along, 0.5, (Math.random() * 2 - 1) * breadth(along, 1)))
      point.y = seenHeight(point.x, point.z)
      velocity.set((Math.random() - 0.5) * 2 - drift.x, 0.6 + 2.2 * Math.random() ** 2, (Math.random() - 0.5) * 2 - drift.y)
      spray.emit(point, velocity, 0.7, Math.random() < 0.12 ? 'mist' : 'drop')
    }
  }

  function work(t, dt) {
    worn.uWet.value = damp(worn.uWet.value, Math.max(rainfall(), 0.8 * slam), Math.max(rainfall(), 0.8 * slam) > worn.uWet.value ? 0.6 : 0.03, dt)
    washed.uWay.value = Math.abs(ship.speed) * (1 - smoothstep(ship.deep, 1, 3))
    washed.uFoundered.value = ship.deep > DECKS_UNDER
    model.updateWorldMatrix(true, false)
    worn.uToShip.value.copy(model.matrixWorld).invert()
    rudder.rotation.y = tiller.rotation.y = -0.5 * ship.rudder
    up.set(0, 1, 0).applyQuaternion(turn.setFromRotationMatrix(model.matrixWorld).invert())
    sail.update(dt, ship, up)
    oars.update(dt, ship)
    const c = Math.cos(ship.heading), s = Math.sin(ship.heading), wx = WIND.x * weather.wind - ship.velocity.x, wz = WIND.y * weather.wind - ship.velocity.y
    apparent[0] = wx * c - wz * s
    apparent[2] = wx * s + wz * c
    fire.update(t, dt, ship, up, apparent)
  }

  return {
    ship, washed, root, model: fromStern, aboardWater: deckWater,
    get slam() { return slam },
    get loose() { return loose },
    get sail() { return sail },
    get wrecked() { return goneFor > SECONDS_BEFORE_ANOTHER },
    async load() {
      const [{ scene: timbers }, maps] = await Promise.all([new GLTFLoader().setPath('longship/').setMeshoptDecoder(MeshoptDecoder).loadAsync('longship.glb'), loadMaps(renderer)]), skins = createSkins(maps)
      worn.uDay.value = maps.day
      timbers.updateMatrixWorld(true)
      timbers.traverse(part => {
        if (!part.isMesh) return
        part.material = skins(part.material.name, { aloft: OUTBOARD.has(part.material.name) })
        part.castShadow = part.receiveShadow = true
        part.frustumCulled = false
      })
      rudder = timbers.getObjectByName('rudder')
      tiller = timbers.getObjectByName('tiller')
      gear = await createGear(loose, skins)
      sail = createSail(light, maps, skins)
      oars = createOars(skins, dip)
      fire = createFire()
      fire.group.position.copy(model.position)
      model.add(timbers, gear.group, sail.group, oars.mesh)
      fromStern.add(fire.group)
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
      loose.restock()
      sail.reset()
      flow.depth.fill(0)
      goneFor = 0
      washed.uFoundered.value = false
    },
    sound(camera) {
      sounder(camera)
      mirror(camera, 0)
    },
    advance(t, dt, helm, throttle) {
      ship.step(t, dt, helm, throttle)
      sinceKnock += dt
      model.updateWorldMatrix(true, false)
      deckWater.update(t, dt, ship, fromStern)
      weigh(dt)
      loose.update(t, dt, flow, worn.uWet.value)
      work(t, dt)
      gear.show(dt)
      splashAboard(dt)
      blowOffTheCrests(dt)
      if (ship.foundering) boil(dt)
      goneFor = ship.deep > GONE_UNDER ? goneFor + dt : 0
      let hardest = 0
      for (const spot of ship.spots) hardest = Math.max(hardest, breakOn(spot, dt))
      slam = Math.max(slam * Math.exp(-1.7 * dt), hardest * 0.8)
      sinceSplash += dt
      if (hardest > 0.5 && sinceSplash > 1.3) {
        sinceSplash = 0
        sound.splash(0.5 * hardest)
      }
    },
  }
}
