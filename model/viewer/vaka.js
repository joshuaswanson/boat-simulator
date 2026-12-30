import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { createSounder } from './beneath.js'
import { breaker } from './breaker.js'
import { createFlotsam } from './flotsam.js'
import { createMirror } from './mirror.js'
import { openWater } from './open-water.js'
import { createRooster } from './rooster.js'
import { WIND, createWash, seenHeight, weather } from './sea.js'
import { createSoaking } from './soaking.js'
import { creak } from './trawler-sounds.js'
import { Vaka } from './vaka-motion.js'
import { COCK, DECK, LINES, STEER, STERN, breadth, deck } from './vaka-plan.js'
import { createRig } from './vaka-rig.js'
import { createSkins, worn } from './vaka-skin.js'
import { crow } from './vaka-sounds.js'
import { rainfall } from './weather.js'

const { clamp, damp, lerp, smoothstep } = THREE.MathUtils
const UP = new THREE.Vector3(0, 1, 0), HARD_OVER = 0.5, WASHES_AT = 0.10, SHAKEN_LOOSE = 0.55, SECONDS_OVER = 24, BETWEEN_CROWS = [25, 70]
const SHELTER = { middle: new THREE.Vector3(-1.75, DECK + 0.62, 0), reach: new THREE.Vector3(1.45, 0.62, 1.2) }
const TEXTURES = ['oak', 'pine'].flatMap(name => [`${name}-colour`, `${name}-relief`])

export const framing = {
  scale: 1.75, makesItsOwnSpray: true, softest: 1.15,
  outside: new THREE.Vector3(26, 6.5, 31), target: new THREE.Vector3(0, 4.4, 0), nearest: 6, farthest: 170, lowest: 0.9,
  astern: new THREE.Vector3(-34, 10, 14), asternTarget: new THREE.Vector3(0, 3.6, 0), arrived: 0.5, riding: [6, 38],
  shadow: { left: -17, right: 17, top: 17, bottom: -14, near: -10, far: 80 }, sunTarget: 4.5,
  seat: { eye: new THREE.Vector3(-7.3, DECK + 1.62, 0.55), roundTheSheet: 0, lookAhead: -0.10, steadying: 0.3 },
}

async function loadMaps(renderer) {
  const loader = new THREE.TextureLoader(), load = async (path, colour, wraps = true) => {
    const map = await loader.loadAsync(path)
    Object.assign(map, { flipY: false, anisotropy: 8, colorSpace: colour ? THREE.SRGBColorSpace : THREE.NoColorSpace })
    if (wraps) map.wrapS = map.wrapT = THREE.RepeatWrapping
    renderer.initTexture(map)
    return map
  }
  const [day, ...maps] = await Promise.all([load('vaka/day.webp', false, false), ...TEXTURES.map(name => load(`longship/${name}.webp`, name.endsWith('colour')))])
  return { day, ...Object.fromEntries(TEXTURES.map((name, i) => [name, maps[i]])) }
}

export function createVessel({ renderer, scene, light, drift, spray, sound }) {
  const ship = new Vaka(drift), boat = ship.group, root = new THREE.Group(), model = new THREE.Group(), fromStern = new THREE.Group(), steer = new THREE.Group(), washed = createWash(), rooster = createRooster(), point = new THREE.Vector3(), velocity = new THREE.Vector3(), up = new THREE.Vector3(), turn = new THREE.Quaternion(), aside = new THREE.Matrix4().makeTranslation(SHELTER.middle.clone().negate())
  const soaking = createSoaking(worn, { stern: STERN, length: LINES.length, breadth, low: -1.2, high: 3.1 }), hull = { ...LINES, kind: 'vaka' }, cargo = []
  let rig, flotsam, sounder, mirror, slam = 0, sinceSplash = 9, goneFor = 0, heard = 0, untilCreak = 3, untilCrow = 12, dipped = false
  fromStern.position.x = STERN
  model.position.x = -STERN
  steer.position.copy(STEER)
  steer.rotation.order = 'YXZ'
  fromStern.add(model)
  boat.add(fromStern)
  root.add(boat)
  washed.uWay = { value: 0 }
  washed.uRun = { value: ship.run }

  function breakOn(spot, dt) {
    const { x, z, rise, nx, nz, flare, isBow } = spot, c = Math.cos(ship.heading), s = Math.sin(ship.heading), outX = nx * c + nz * s, outZ = nz * c - nx * s, upright = ship.over ? 0.3 : 1
    const facing = clamp(-(outX * WIND.x + outZ * WIND.y), 0, 1), curling = smoothstep(breaker.height * Math.exp(-((breaker.x - x) ** 2 + (breaker.z - z) ** 2) / 40), 1, 4), ploughing = isBow ? smoothstep(ship.speed, 1.8, 5.5) : 0
    const storm = smoothstep(weather.force, 3, 8), hit = upright * Math.min(smoothstep(rise, 1.0, 4.2) * storm * (isBow ? 1 : 0.10 + 0.4 * facing) + (isBow ? 0.8 : 0.5) * curling * (0.3 + 0.7 * facing), 1.3)
    spot.burst = Math.max(spot.burst - 2.8 * dt, hit)
    const strength = Math.max(spot.burst, 0.18 * ploughing * upright * smoothstep(spot.x0, 7, 9.4))
    if (strength < 0.05) return 0
    const huge = 1 + 0.5 * smoothstep(weather.force, 8.5, 12) * Math.min(spot.burst, 1)
    for (let i = 0; i < (isBow ? 260 : 90) * strength * dt + Math.random() - 0.4; i++) {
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

  /** seas that come up through the deck burst off the rails and lashings */
  function washOver(dt) {
    for (let i = 0; i < 260 * dt; i++) {
      boat.localToWorld(point.set(lerp(-7.3, 6.8, Math.random()), DECK, 4 * (Math.random() - 0.5)))
      const deep = seenHeight(point.x, point.z) - point.y
      if (deep < 0.05 || deep > 1.2 || ship.over > 2) continue
      point.y += deep
      velocity.set(1.6 * (Math.random() - 0.5) + ship.speed * 0.4, 0.8 + 2.4 * Math.random(), 1.8 * (Math.random() - 0.5)).applyAxisAngle(UP, ship.heading)
      velocity.x -= drift.x
      velocity.z -= drift.y
      spray.emit(point, velocity, 0.6, Math.random() < 0.3 ? 'sheet' : 'drop', 0.9)
    }
  }

  function losingCargo(dt) {
    const heeled = Math.abs(ship.roll.value)
    for (const item of cargo) {
      if (item.loose || ship.respite) continue
      boat.localToWorld(point.set(item.at.x, DECK, item.at.z))
      const deep = seenHeight(point.x, point.z) - point.y
      item.shaken = Math.max(item.shaken + (Math.max(deep - WASHES_AT, 0) * 1.5 - 0.05 + (heeled > 0.7 ? 3 : 0)) * dt, 0)
      if (item.shaken > SHAKEN_LOOSE * item.held) flotsam.toss(item, Math.sign(item.at.z), ship.over ? 0.1 : 0.62)
    }
  }

  /** the paddle trails as a rudder under sail and sweeps from side to side when there is no wind */
  function ply(dt) {
    const sweep = Math.sin(2 * Math.PI * ship.stroke), swing = Math.cos(2 * Math.PI * ship.stroke), sculling = ship.sculling
    steer.rotation.set(0.24 * swing * sculling, -HARD_OVER * ship.rudder + 0.20 * sweep * sculling, ship.over ? 0.35 : 0)
    const entering = swing > 0
    if (sculling > 0.3 && entering !== dipped) for (let i = 0; i < 5; i++) {
      boat.localToWorld(point.set(-9.4 + 0.5 * Math.random(), 0, -0.45 * sweep + 0.3 * (Math.random() - 0.5)))
      point.y = seenHeight(point.x, point.z) + 0.03
      velocity.set(0.6 * (Math.random() - 0.5) - drift.x, 0.2 + 0.5 * Math.random(), 0.6 * (Math.random() - 0.5) - drift.y)
      spray.emit(point, velocity, 0.12, Math.random() < 0.25 ? 'spatter' : 'drop', 0.4)
    }
    dipped = entering
  }

  function makeNoise(dt) {
    const working = Math.max(Math.abs(ship.roll.speed), Math.abs(ship.pitch.speed))
    untilCreak -= dt
    if (untilCreak < 0 && working > 0.05) {
      untilCreak = 1.4 + 3.2 * Math.random()
      sound.chime('lashings', creak, 0.13 * heard * clamp(working * 3, 0.15, 1), 900 + 700 * Math.random())
    }
    untilCrow -= dt
    if (untilCrow < 0) {
      untilCrow = lerp(...BETWEEN_CROWS, Math.random())
      if (weather.force < 6 && !ship.over) sound.chime('crow', crow, 0.10 * heard, lerp(1800, 5000, heard))
    }
  }

  function work(t, dt) {
    const wetting = Math.max(rainfall(), 0.8 * slam)
    worn.uWet.value = damp(worn.uWet.value, wetting, wetting > worn.uWet.value ? 0.6 : 0.03, dt)
    washed.uWay.value = Math.abs(ship.speed)
    washed.uFoundered.value = ship.over > 2
    model.updateWorldMatrix(true, false)
    worn.uToShip.value.copy(model.matrixWorld).invert()
    up.set(0, 1, 0).applyQuaternion(turn.setFromRotationMatrix(model.matrixWorld).invert())
    ply(dt)
    rig.update(dt, ship, up)
    rooster.update(t, dt, ship)
  }

  return {
    ship, washed, root, model: fromStern, aboardWater: openWater(model),
    get slam() { return slam },
    get wrecked() { return goneFor > 0 },
    keepDry({ uToShelter, uShelter }) {
      model.updateWorldMatrix(true, false)
      uToShelter.value.copy(model.matrixWorld).invert().premultiply(aside)
      uShelter.value.set(SHELTER.reach.x, SHELTER.reach.y, SHELTER.reach.z, 1)
    },
    async load() {
      const [{ scene: timbers }, maps] = await Promise.all([new GLTFLoader().setPath('vaka/').setMeshoptDecoder(MeshoptDecoder).loadAsync('vaka.glb'), loadMaps(renderer)]), skins = createSkins(maps), parts = [], items = new Map()
      worn.uDay.value = maps.day
      timbers.add(rooster.group, steer)
      rooster.group.position.copy(COCK)
      timbers.updateMatrixWorld(true)
      timbers.traverse(part => { if (part.isMesh) parts.push(part) })
      for (const part of parts) {
        const { name } = part.material, [, n, look] = name.match(/^loose(\d+)(\w+)$/) ?? [], aloft = name.startsWith('steer') || name.startsWith('cock')
        part.material = skins(look ?? name, { aloft })
        part.castShadow = part.receiveShadow = true
        part.frustumCulled = false
        if (n) items.set(n, [...items.get(n) ?? [], part])
        else if (name.startsWith('steer')) steer.attach(part)
        else if (name === 'cocklegs') rooster.part(part)
        else if (name.startsWith('cock')) rooster.seat(part)
      }
      for (const meshes of items.values()) {
        const box = new THREE.Box3()
        for (const mesh of meshes) box.expandByObject(mesh)
        const at = box.getCenter(new THREE.Vector3()), group = new THREE.Group()
        group.position.copy(at)
        timbers.add(group)
        group.updateMatrixWorld(true)
        for (const mesh of meshes) group.attach(mesh)
        cargo.push({ group, at, shaken: 0, held: 0.6 + 0.9 * Math.random() })
      }
      flotsam = createFlotsam(cargo, { root, model, ship, drift, breadth, long: 0.7, afloat: 0.02 })
      cargo.forEach(flotsam.stow)
      rig = createRig(light, skins)
      model.add(timbers, rig.group)
      sounder = createSounder(renderer, boat, model)
      mirror = createMirror(renderer, scene, root, [], { sunlit: true })
      return { hull, deck }
    },
    embark(heading) {
      breaker.curls = true
      ship.embark(heading)
      this.renew()
    },
    renew() {
      ship.renew()
      soaking.forget()
      rig.reset()
      rooster.reset()
      cargo.forEach(flotsam.stow)
      for (const item of cargo) item.shaken = 0
      slam = goneFor = 0
      washed.uFoundered.value = false
    },
    release() { heard = 0 },
    sound(camera) {
      sounder(camera)
      mirror(camera, 0)
      heard = clamp(14 / Math.max(camera.getWorldPosition(point).distanceTo(boat.position), 14), 0.12, 1)
    },
    advance(t, dt, helm, throttle) {
      ship.step(t, dt, helm, throttle)
      soaking.update(model, dt)
      work(t, dt)
      losingCargo(dt)
      flotsam.advance(t, dt)
      washOver(dt)
      makeNoise(dt)
      blowOffTheCrests(dt)
      for (const mast of ship.masts) if (mast.snapped) {
        mast.snapped = false
        sound.crack(0.5 * heard)
      }
      goneFor = ship.over > SECONDS_OVER ? goneFor + dt : 0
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
