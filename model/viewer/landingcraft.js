import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { REFERENCE, diesel } from './airboat-engine.js'
import { createSounder } from './beneath.js'
import { breaker } from './breaker.js'
import { createDeckWater } from './deck.js'
import { createLamps } from './lamps.js'
import { LandingCraft } from './landingcraft-motion.js'
import { DIALS_FACE, EXHAUSTS, LEVER, LINES, RUDDER, SCREW, STERN, WHEEL, breadth, brimAt, deckHeights, needleAt } from './landingcraft-plan.js'
import { skin, worn } from './landingcraft-skin.js'
import { createMirror } from './mirror.js'
import { WIND, createWash, seenHeight, squall, weather } from './sea.js'
import { createSoaking } from './soaking.js'
import { rainfall } from './weather.js'

const { clamp, damp, lerp, smoothstep } = THREE.MathUtils
const UP = new THREE.Vector3(0, 1, 0)
const GONE_UNDER = 6, DECKS_UNDER = 1.2, SECONDS_BEFORE_ANOTHER = 3
const RPM = { idle: 520, most: 2100 }, CYLINDERS = 6, GEARED = 1.5, SWEEP = 2.09, WHEEL_TURNS = 4.4, HARD_OVER = 0.58, LEVER_THROW = 0.24
const DRENCHING = 0.55
const LAMPS = [{ x: -5.40, y: 1.28, z: -0.22, colour: 0xfff0d2, size: 0.05 }, { x: 3.63, y: 1.377, z: -1.42, colour: 0xff2010, size: 0.045 }, { x: 3.63, y: 1.377, z: 1.42, colour: 0x10ff50, size: 0.045 }]
const HUNG = { wheel: WHEEL, shift: LEVER, rudder: RUDDER, screw: SCREW, ...Object.fromEntries([0, 1, 2].map(k => [`needle${k}`, needleAt(k)])) }

export const framing = {
  makesItsOwnSpray: true, softest: 1.1,
  outside: new THREE.Vector3(12.5, 4.6, 12.5), target: new THREE.Vector3(-0.2, 1.0, 0), farTarget: new THREE.Vector3(0, 5.2, 0), nearest: 3.2, farthest: 100, lowest: 0.45,
  astern: new THREE.Vector3(-15, 4.8, 5.4), asternTarget: new THREE.Vector3(0, 1.4, 0), arrived: 0.2, riding: [1e3, 2e3],
  shadow: { left: -8, right: 8, top: 8, bottom: -8, near: 12, far: 52 }, sunTarget: 0, sunFollows: true,
  seat: { eye: new THREE.Vector3(-3.16, 2.12, -0.72), roundTheSheet: 0, lookAhead: -0.12, steadying: 0.35 },
}

async function loadPicture(renderer, name) {
  const map = await new THREE.TextureLoader().loadAsync(`landingcraft/${name}.webp`)
  Object.assign(map, { flipY: false, anisotropy: 4, format: THREE.RedFormat })
  renderer.initTexture(map)
  return map
}

export function createVessel({ renderer, scene, light, drift, spray, sound }) {
  const ship = new LandingCraft(drift), boat = ship.group, root = new THREE.Group(), model = new THREE.Group(), fromStern = new THREE.Group(), washed = createWash()
  const point = new THREE.Vector3(), velocity = new THREE.Vector3(), running = { uHigh: { value: 1 }, uLit: worn.uLit }
  const hung = Object.fromEntries(Object.entries(HUNG).map(([name, at]) => { const group = new THREE.Group(); group.position.copy(at); return [name, group] })), needles = [0, 1, 2].map(k => ({ group: hung[`needle${k}`], reads: 0 }))
  let sounder, mirror, slam = 0, sinceSplash = 9, goneFor = 0, heard = 0, turns = 0, shoved = 0
  fromStern.position.x = STERN
  model.position.x = -STERN
  fromStern.add(model)
  boat.add(fromStern)
  root.add(boat)
  washed.uWay = { value: 0 }
  washed.uRun = { value: ship.run }
  const soaking = createSoaking(worn, { stern: STERN, length: LINES.length, breadth, low: -0.6, high: 2.0 })
  const hull = { ...LINES, sheer: LINES.sheer.map((_, i) => brimAt(STERN + LINES.length * i / (LINES.columns - 1))), kind: 'landingcraft' }, deck = deckHeights(), deckWater = createDeckWater(deck, hull, light, -STERN, washed), { flow } = deckWater
  deckWater.meshes.forEach((mesh, i) => { mesh.renderOrder = -0.45 + 0.1 * i })
  fromStern.add(...deckWater.meshes)

  function emit(outX, up, outZ, spread, kind, size) {
    velocity.set(outX, up, outZ).applyAxisAngle(UP, ship.heading)
    velocity.x += ship.velocity.x - drift.x
    velocity.z += ship.velocity.y - drift.y
    spray.emit(point, velocity, spread, kind, size)
  }

  function breakOn(spot, dt) {
    const { x, z, rise, nx, nz, flare, isBow, faces } = spot, c = Math.cos(ship.heading), s = Math.sin(ship.heading), outX = nx * c + nz * s, outZ = nz * c - nx * s
    const facing = clamp(-(outX * WIND.x + outZ * WIND.y), 0, 1), curling = smoothstep(breaker.height * Math.exp(-((breaker.x - x) ** 2 + (breaker.z - z) ** 2) / 24), 0.7, 3), ploughing = faces ? smoothstep(ship.speed, 1.2, 4.6) : 0
    const rough = smoothstep(weather.force, 2, 6.5), afloat = 1 - smoothstep(ship.deep, 0.5, 1.6)
    const hit = afloat * Math.min(smoothstep(rise, 0.8, 3.4) * rough * (faces ? 1.1 : isBow ? 0.6 : 0.10 + 0.4 * facing) + (isBow ? 0.8 : 0.5) * curling * (0.3 + 0.7 * facing), 1.3)
    spot.burst = Math.max(spot.burst - 3.2 * dt, hit)
    const strength = Math.max(spot.burst, 0.15 * ploughing * afloat)
    if (strength < 0.05) return 0
    const huge = 1 + 0.45 * smoothstep(weather.force, 8, 12) * Math.min(spot.burst, 1)
    for (let i = 0; i < (faces ? 230 : 70) * strength * dt + Math.random() - 0.4; i++) {
      const power = (0.25 + 0.95 * Math.random() ** 1.5) * (0.5 + strength), r = Math.random(), along = (faces ? 0.6 : 0.9) * (Math.random() - 0.5)
      point.set(x + along * (faces ? s : c) + outX * 0.07, 0, z + along * (faces ? c : -s) + outZ * 0.07)
      point.y = Math.max(seenHeight(point.x, point.z), -2) + 0.04
      const out = (1.0 + 1.6 * flare) * power * huge, rises = (1.2 + 2.9 * rough * Math.min(spot.burst + 0.15, 1)) * huge * power, fans = faces ? 1.8 * (Math.random() - 0.5) * power : 0
      velocity.set(outX * out + fans * s + ship.velocity.x * (faces ? 0.75 : 0.45) - drift.x, rises, outZ * out + fans * c + ship.velocity.y * (faces ? 0.75 : 0.45) - drift.y)
      const kind = strength < 0.3 ? r < 0.10 ? 'mist' : 'drop' : r < 0.22 ? 'burst' : r < 0.22 + 0.10 * Math.min(spot.burst, 1) ? 'plume' : r < 0.46 ? 'sheet' : r < 0.54 ? 'mist' : 'drop'
      spray.emit(point, velocity, 0.55 * huge, kind, kind === 'plume' ? 0.4 + 0.4 * huge * Math.random() : kind === 'drop' ? 0.8 : 0.5 + 0.45 * Math.random())
    }
    if (faces && spot.burst > 0.35) ship.drench(flow, DRENCHING * spot.burst * dt / 4)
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

  function spitExhaust(dt) {
    if (!ship.running || ship.foundering) return
    for (const side of [-1, 1]) for (let i = Math.floor((8 + 34 * ship.revs) * dt + Math.random()); i > 0; i--) {
      boat.localToWorld(point.set(EXHAUSTS.x, EXHAUSTS.y, side * EXHAUSTS.z))
      if (seenHeight(point.x, point.z) > point.y) continue
      const smoky = Math.random() < 0.3
      emit(-(0.8 + 1.6 * Math.random()) * (0.5 + ship.revs), smoky ? 0.25 : -0.1, 0.3 * (Math.random() - 0.5), 0.15, smoky ? 'mist' : 'drop', smoky ? 0.22 + 0.2 * Math.random() : 0.4)
    }
  }

  function splashAboard(dt) {
    deckWater.lively(3000 * dt, (at, along, across, vigour) => {
      if (Math.random() > vigour) return
      fromStern.localToWorld(point.copy(at))
      emit(along * 0.6, 0.3 + 1.1 * vigour * Math.random(), across * 0.8, 0.6, Math.random() < 0.12 ? 'sheet' : 'drop', 0.7)
    })
  }

  function boil(dt) {
    const rising = smoothstep(ship.foundering, 0, 5) * (1 - smoothstep(ship.deep, 5, 14))
    for (let i = 0; i < rising * 800 * dt; i++) {
      const along = 10 * (Math.random() - 0.5)
      boat.localToWorld(point.set(along, 0.5, (Math.random() * 2 - 1) * breadth(along, 1)))
      point.y = seenHeight(point.x, point.z)
      velocity.set((Math.random() - 0.5) * 1.6 - drift.x, 0.5 + 1.9 * Math.random() ** 2, (Math.random() - 0.5) * 1.6 - drift.y)
      spray.emit(point, velocity, 0.6, Math.random() < 0.12 ? 'mist' : 'drop')
    }
  }

  function work(dt, throttle) {
    const wet = Math.max(rainfall(), 0.8 * slam), gloom = Math.max(1 - weather.fair, squall.value), rpm = ship.running ? lerp(RPM.idle, RPM.most, clamp(ship.revs, 0, 1)) : 0
    worn.uWet.value = damp(worn.uWet.value, wet, wet > worn.uWet.value ? 0.6 : 0.03, dt)
    worn.uLit.value = damp(worn.uLit.value, ship.deep > 1 ? 0 : lerp(0.05, 1, gloom), ship.deep > 1 ? 6 : 1, dt)
    washed.uWay.value = Math.abs(ship.speed) * (1 - smoothstep(ship.deep, 0.5, 2))
    washed.uFoundered.value = ship.deep > DECKS_UNDER
    hung.wheel.rotation.y = WHEEL_TURNS * ship.rudder
    hung.rudder.rotation.y = -HARD_OVER * ship.rudder
    shoved = damp(shoved, clamp(throttle, -1, 1), 5, dt)
    hung.shift.rotation.z = -LEVER_THROW * shoved
    turns += (ship.running ? Math.sign(ship.push) * rpm / 60 / GEARED * smoothstep(Math.abs(ship.push), 0.02, 0.2) : 0.12 * ship.speed) * dt
    hung.screw.rotation.x = -2 * Math.PI * (turns % 1)
    const reads = [rpm / 2800, ship.running ? 0.46 + 0.06 * ship.revs : 0.2, ship.running ? 0.52 + 0.16 * ship.revs : 0]
    needles.forEach((needle, k) => {
      needle.reads = damp(needle.reads, reads[k], 5, dt)
      needle.group.quaternion.setFromAxisAngle(DIALS_FACE, SWEEP * (1 - 2 * needle.reads))
    })
    roar(heard, rpm)
  }

  function roar(loud, rpm) {
    const work_ = clamp(ship.revs, 0, 1)
    sound.motor('diesel', diesel, ship.running ? loud * (0.26 + 0.34 * work_) : 0, Math.max(rpm / 60 * CYLINDERS / REFERENCE.firing, 0.05), lerp(520, 2600, work_) * lerp(0.35, 1, loud))
  }

  return {
    ship, washed, root, model: fromStern, aboardWater: deckWater,
    get slam() { return slam },
    get wrecked() { return goneFor > SECONDS_BEFORE_ANOTHER },
    async load() {
      const [{ scene: craft }, ...pictures] = await Promise.all([new GLTFLoader().setPath('landingcraft/').setMeshoptDecoder(MeshoptDecoder).loadAsync('landingcraft.glb'), ...['day', 'lamps'].map(name => loadPicture(renderer, name))])
      ;[worn.uDay.value, worn.uLamps.value] = pictures
      const whole = new THREE.Group(), moving = [], skins = {}
      whole.add(craft, ...Object.values(hung))
      whole.updateMatrixWorld(true)
      craft.traverse(part => {
        if (!part.isMesh) return
        const { name } = part.material
        part.material = skins[name] ??= skin(name)
        part.castShadow = part.receiveShadow = true
        part.frustumCulled = false
        if (hung[name]) moving.push([hung[name], part])
      })
      for (const [group, part] of moving) group.attach(part)
      model.add(whole, createLamps(LAMPS, running))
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
      soaking.forget()
      flow.depth.fill(0)
      slam = goneFor = 0
      washed.uFoundered.value = false
    },
    release: () => {
      heard = 0
      roar(0, RPM.idle)
    },
    sound(camera) {
      running.uHigh.value = renderer.domElement.height
      worn.uToShip.value.copy(model.matrixWorld).invert()
      sounder(camera)
      mirror(camera, 0)
      heard = clamp(7 / Math.max(camera.getWorldPosition(point).distanceTo(boat.position), 7), 0.08, 1)
    },
    advance(t, dt, helm, throttle) {
      ship.step(t, dt, helm, throttle)
      model.updateWorldMatrix(true, false)
      deckWater.update(t, dt, ship, fromStern)
      ship.carry(flow, dt)
      soaking.update(model, dt)
      work(dt, throttle)
      splashAboard(dt)
      spitExhaust(dt)
      blowOffTheCrests(dt)
      if (ship.foundering) boil(dt)
      goneFor = ship.deep > GONE_UNDER ? goneFor + dt : 0
      let hardest = 0
      for (const spot of ship.spots) hardest = Math.max(hardest, breakOn(spot, dt))
      slam = Math.max(slam * Math.exp(-1.7 * dt), hardest * 0.8)
      sinceSplash += dt
      if (hardest > 0.5 && sinceSplash > 1.1) {
        sinceSplash = 0
        sound.splash(0.45 * hardest)
      }
    },
  }
}
