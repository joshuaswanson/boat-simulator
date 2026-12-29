import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { createSounder } from './beneath.js'
import { breaker } from './breaker.js'
import { createDeckWater } from './deck.js'
import { PedalBoat } from './pedalboat-motion.js'
import { AXLE, BULWARKS, CRANK, LINES, REACH, SLOT, STERN, STICK, STOCKS, THROW, TILLER, deckHeights } from './pedalboat-plan.js'
import { PARTS, partOf, skin, worn } from './pedalboat-skin.js'
import { BLADES_PER_SECOND, paddling } from './pedalboat-sounds.js'
import { createMirror } from './mirror.js'
import { WIND, createWash, seenHeight, weather } from './sea.js'
import { rainfall } from './weather.js'

const { clamp, damp, lerp, smoothstep } = THREE.MathUtils
const UP = new THREE.Vector3(0, 1, 0)
const LIES_FOR = 13, BLADES = 8, RUDDER_TURNS = 0.62, STICK_LEANS = 0.38

export const framing = {
  makesItsOwnSpray: true, overTheCrests: true,
  outside: new THREE.Vector3(4.3, 1.9, 4.3), target: new THREE.Vector3(-0.1, 0.62, 0), farTarget: new THREE.Vector3(0, 4.6, 0), nearest: 1.4, farthest: 80, lowest: 0.3,
  astern: new THREE.Vector3(-5.6, 2.3, 2.1), asternTarget: new THREE.Vector3(0.2, 0.75, 0), arrived: 0.1, riding: [1e3, 2e3],
  shadow: { left: -3, right: 3, top: 3, bottom: -3, near: 18, far: 46 }, sunTarget: 0, sunFollows: true,
  seat: { eye: new THREE.Vector3(-0.42, 1.10, 0.345), roundTheSheet: 0, lookAhead: -0.34, steadying: 0.45 },
}

async function loadPicture(renderer, name) {
  const map = await new THREE.TextureLoader().loadAsync(`pedalboat/${name}.webp`)
  Object.assign(map, { flipY: false, anisotropy: 4, format: THREE.RedFormat })
  renderer.initTexture(map)
  return map
}

export function createVessel({ renderer, scene, light, drift, spray, sound }) {
  const ship = new PedalBoat(drift), boat = ship.group, root = new THREE.Group(), model = new THREE.Group(), fromStern = new THREE.Group(), washed = createWash()
  const point = new THREE.Vector3(), velocity = new THREE.Vector3(), hung = Object.fromEntries(PARTS.map(name => [name, new THREE.Group()]))
  let sounder, mirror, slam = 0, sinceSplash = 9, goneFor = 0, heard = 0, dripping = 0
  hung.wheel.position.copy(AXLE)
  for (const name of ['crank', 'treada', 'treadb']) hung[name].position.copy(CRANK)
  hung.treada.position.y += THROW
  hung.treadb.position.y -= THROW
  hung.stick.position.copy(STICK)
  hung.rudderport.position.copy(STOCKS.port)
  hung.rudderstar.position.copy(STOCKS.starboard)
  fromStern.position.x = STERN
  model.position.x = -STERN
  fromStern.add(model)
  boat.add(fromStern)
  root.add(boat)
  const hull = { ...LINES, kind: 'pedalboat' }, deck = deckHeights(), deckWater = createDeckWater(deck, hull, light, -STERN, washed), { flow } = deckWater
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
    const facing = clamp(-(outX * WIND.x + outZ * WIND.y), 0, 1), curling = smoothstep(breaker.height * Math.exp(-((breaker.x - x) ** 2 + (breaker.z - z) ** 2) / 24), 0.7, 3), ploughing = isBow ? smoothstep(ship.speed, 0.9, 2.4) : 0
    const rough = smoothstep(weather.force, 2, 6.5), afloat = ship.over ? 0 : 1
    const hit = afloat * Math.min(smoothstep(rise, 0.8, 3.4) * rough * (isBow ? 0.8 : 0.10 + 0.4 * facing) + (isBow ? 0.8 : 0.5) * curling * (0.3 + 0.7 * facing), 1.3)
    spot.burst = Math.max(spot.burst - 3.2 * dt, hit)
    const strength = Math.max(spot.burst, 0.07 * ploughing * afloat)
    if (strength < 0.05) return 0
    const huge = 1 + 0.45 * smoothstep(weather.force, 8, 12) * Math.min(spot.burst, 1)
    for (let i = 0; i < (isBow ? 60 : 32) * strength * dt + Math.random() - 0.4; i++) {
      const power = (0.25 + 0.95 * Math.random() ** 1.5) * (0.5 + strength), r = Math.random(), along = 0.45 * (Math.random() - 0.5)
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

  function pedal() {
    const { turned, rudder } = ship, cranked = -turned, helm = -RUDDER_TURNS * rudder
    hung.wheel.rotation.z = cranked
    hung.crank.rotation.z = cranked
    const x = -THROW * Math.sin(cranked), y = THROW * Math.cos(cranked)
    hung.treada.position.set(CRANK.x + x, CRANK.y + y, 0)
    hung.treadb.position.set(CRANK.x - x, CRANK.y - y, 0)
    hung.stick.rotation.x = -STICK_LEANS * rudder
    hung.rudderport.rotation.y = hung.rudderstar.rotation.y = helm
    hung.tiebar.position.set(TILLER * (1 - Math.cos(helm)), 0, TILLER * Math.sin(helm))
  }

  function churn(dt) {
    const pace = ship.spin * REACH, way = Math.sign(pace), dug = Math.min(ship.dug, 1), digging = dug * smoothstep(Math.abs(pace), 0.25, 1.8)
    boat.localToWorld(point.copy(AXLE))
    const deep = clamp(seenHeight(point.x, point.z) - point.y, -REACH, REACH * 0.6), leaves = Math.sqrt(REACH ** 2 - deep ** 2)
    const beat = 0.5 + 0.5 * Math.cos(BLADES * ship.turned)
    for (let i = Math.floor(620 * digging * (0.35 + 1.3 * beat ** 2) * dt + Math.random()); i > 0; i--) {
      boat.localToWorld(point.set(AXLE.x - way * (leaves + 0.05 * Math.random()), AXLE.y, (Math.random() * 2 - 1) * (SLOT - 0.05)))
      point.y = seenHeight(point.x, point.z) + 0.02
      const r = Math.random(), flung = Math.random() ** 1.6
      emit(-pace * (0.25 + 0.55 * Math.random()), (0.25 + 0.95 * flung) * Math.min(Math.abs(pace), 2.2) * 0.75, 0.35 * (Math.random() - 0.5), 0.14, r < 0.16 ? 'burst' : r < 0.26 ? 'sheet' : r < 0.36 ? 'spatter' : 'drop', r < 0.26 ? 0.14 + 0.14 * Math.random() : 0.24 + 0.24 * Math.random())
    }
    dripping = Math.max(dripping * Math.exp(-0.9 * dt), digging)
    for (let i = Math.floor(130 * dripping * dt + Math.random()); i > 0; i--) {
      const lifted = way * Math.random() * 1.7, r = REACH * (0.75 + 0.25 * Math.random())
      boat.localToWorld(point.set(AXLE.x - r * Math.cos(lifted), AXLE.y + r * Math.sin(Math.abs(lifted)), (Math.random() * 2 - 1) * (SLOT - 0.06)))
      if (point.y > seenHeight(point.x, point.z) + 0.03) emit(0, -0.1, 0, 0.04, 'drop', 0.22)
    }
  }

  function splosh() {
    const pace = Math.abs(ship.spin), working = smoothstep(pace, 0.3, 4) * Math.min(ship.dug, 1)
    sound.motor('paddling', paddling, 0.40 * heard * working, Math.max(pace * BLADES / (2 * Math.PI) / BLADES_PER_SECOND, 0.35), lerp(900, 4200, heard))
  }

  function splashAboard(dt) {
    deckWater.lively(1500 * dt, (at, along, across, vigour) => {
      if (Math.random() > vigour) return
      fromStern.localToWorld(point.copy(at))
      emit(along * 0.6, 0.3 + 1.1 * vigour * Math.random(), across * 0.8, 0.6, Math.random() < 0.12 ? 'sheet' : 'drop', 0.7)
    })
  }

  function work(dt) {
    const wet = Math.max(rainfall(), 0.8 * slam, ship.over ? 1 : 0)
    worn.uWet.value = damp(worn.uWet.value, wet, wet > worn.uWet.value ? 0.6 : 0.03, dt)
    washed.uFoundered.value = Math.cos(boat.rotation.x) < 0.2
  }

  return {
    ship, washed, root, model: fromStern, aboardWater: deckWater, bulwarks: BULWARKS,
    get slam() { return slam },
    get wrecked() { return goneFor > 0 },
    async load() {
      const [{ scene: craft }, day] = await Promise.all([new GLTFLoader().setPath('pedalboat/').setMeshoptDecoder(MeshoptDecoder).loadAsync('pedalboat.glb'), loadPicture(renderer, 'day')])
      worn.uDay.value = day
      const whole = new THREE.Group(), skins = {}, moving = []
      whole.add(craft, ...Object.values(hung))
      whole.updateMatrixWorld(true)
      craft.traverse(part => {
        if (!part.isMesh) return
        const { name } = part.material
        part.material = skins[name] ??= skin(name)
        part.castShadow = part.receiveShadow = true
        part.frustumCulled = false
        if (partOf(name)) moving.push([part, hung[partOf(name)]])
      })
      for (const [part, group] of moving) group.attach(part)
      model.add(whole)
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
      slam = goneFor = dripping = 0
      washed.uFoundered.value = false
    },
    sound(camera) {
      worn.uToShip.value.copy(model.matrixWorld).invert()
      sounder(camera)
      mirror(camera, 0)
      heard = clamp(4 / Math.max(camera.getWorldPosition(point).distanceTo(boat.position), 4), 0.06, 1)
    },
    release() {
      heard = 0
      splosh()
    },
    advance(t, dt, helm, throttle) {
      ship.step(t, dt, helm, throttle)
      model.updateWorldMatrix(true, false)
      deckWater.update(t, dt, ship, fromStern)
      ship.carry(flow, dt)
      pedal()
      churn(dt)
      splosh()
      work(dt)
      splashAboard(dt)
      blowOffTheCrests(dt)
      goneFor = ship.over > LIES_FOR ? goneFor + dt : 0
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
