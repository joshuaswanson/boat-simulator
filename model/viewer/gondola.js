import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { createSounder } from './beneath.js'
import { breaker } from './breaker.js'
import { createDeckWater } from './deck.js'
import { createLamps } from './lamps.js'
import { DRIVE, Gondola } from './gondola-motion.js'
import { BULWARKS, FORCOLA, LANTERN, LINES, OAR, STERN, breadth, deckHeights } from './gondola-plan.js'
import { isOar, skin, worn } from './gondola-skin.js'
import { createMirror } from './mirror.js'
import { WIND, createWash, seenHeight, squall, weather } from './sea.js'
import { rainfall } from './weather.js'

const { clamp, damp, lerp, smoothstep } = THREE.MathUtils
const UP = new THREE.Vector3(0, 1, 0), ALONG = new THREE.Vector3(1, 0, 0), OUTBOARD = new THREE.Vector3(0, 0, 1)
const LIES_FOR = 13, DECKS_UNDER = 0.36
const REACHES = [0.46, -0.52], BLADE_UPRIGHT = 1.22, SLICES_BACK = 0.22, TRAILS = -0.5

export const framing = {
  makesItsOwnSpray: true, softest: 1.1, overTheCrests: true,
  outside: new THREE.Vector3(7.6, 2.7, 7.4), target: new THREE.Vector3(0, 0.55, 0), farTarget: new THREE.Vector3(0, 5.0, 0), nearest: 2.4, farthest: 90, lowest: 0.35,
  astern: new THREE.Vector3(-10.2, 3.1, 3.4), asternTarget: new THREE.Vector3(0, 0.8, 0), arrived: 0.12, riding: [1e3, 2e3],
  shadow: { left: -7, right: 7, top: 7, bottom: -7, near: 14, far: 50 }, sunTarget: 0, sunFollows: true,
  seat: { eye: new THREE.Vector3(-3.7, 2.36, 0), roundTheSheet: 0, lookAhead: -0.24, steadying: 0.4 },
}

async function loadPicture(renderer, name) {
  const map = await new THREE.TextureLoader().loadAsync(`gondola/${name}.webp`)
  Object.assign(map, { flipY: false, anisotropy: 4, format: THREE.RedFormat })
  renderer.initTexture(map)
  return map
}

export function createVessel({ renderer, scene, light, drift, spray, sound }) {
  const ship = new Gondola(drift), boat = ship.group, root = new THREE.Group(), model = new THREE.Group(), fromStern = new THREE.Group(), washed = createWash()
  const point = new THREE.Vector3(), velocity = new THREE.Vector3(), running = { uHigh: { value: 1 }, uLit: worn.uLit }
  const oar = new THREE.Group(), tip = new THREE.Vector3(), neck = new THREE.Vector3(), before = new THREE.Vector3(), turn = new THREE.Quaternion(), rest = new THREE.Quaternion().setFromAxisAngle(ALONG, -OAR.rests)
  let sounder, mirror, slam = 0, sinceSplash = 9, goneFor = 0, dip = OAR.rests, swing = TRAILS, feather = 0, dipped = false, dripping = 0
  oar.position.copy(FORCOLA)
  fromStern.position.x = STERN
  model.position.x = -STERN
  fromStern.add(model)
  boat.add(fromStern)
  root.add(boat)
  washed.uWay = { value: 0 }
  washed.uRun = { value: ship.run }
  const hull = { ...LINES, kind: 'gondola' }, deck = deckHeights(), deckWater = createDeckWater(deck, hull, light, -STERN, washed), { flow } = deckWater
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

  function row(dt) {
    const { phase, effort, backing, rowed } = ship, driving = phase < DRIVE, u = driving ? phase / DRIVE : (phase - DRIVE) / (1 - DRIVE), eased = (1 - Math.cos(Math.PI * u)) / 2, working = rowed * smoothstep(effort, 0.03, 0.3), lively = 1 - smoothstep(Math.abs(boat.rotation.x), 0.7, 1.2)
    const travelled = lerp(driving ? eased : 1 - eased, driving ? 1 - eased : eased, backing)
    swing = damp(swing, lerp(TRAILS, lerp(...REACHES, travelled), working), 9, dt)
    feather = damp(feather, lerp(SLICES_BACK, driving ? BLADE_UPRIGHT : SLICES_BACK, working), 8, dt)
    boat.localToWorld(tip.set(FORCOLA.x + 2.3 * Math.sin(swing), FORCOLA.y - 2.3 * Math.sin(dip), FORCOLA.z + 2.3 * Math.cos(swing)))
    const above = driving ? -0.16 : lerp(-0.16, 0.10, working * Math.sin(Math.PI * u) ** 0.6), wanted = Math.asin(clamp((tip.y + 2.3 * Math.sin(dip) - seenHeight(tip.x, tip.z) - above) / 2.3, 0.06, 0.62))
    dip = damp(dip, lerp(0.30, wanted, lively), 11, dt)
    oar.quaternion.setFromAxisAngle(UP, swing).multiply(turn.setFromAxisAngle(ALONG, dip)).multiply(turn.setFromAxisAngle(OUTBOARD, feather)).multiply(rest)
    stirUp(dt, driving && working > 0.4)
  }

  function stirUp(dt, pulling) {
    const reach = r => point.set(FORCOLA.x + r * Math.sin(swing) * Math.cos(dip), FORCOLA.y - r * Math.sin(dip), FORCOLA.z + r * Math.cos(swing) * Math.cos(dip))
    boat.localToWorld(neck.copy(reach(OAR.outboard - OAR.blade)))
    boat.localToWorld(tip.copy(reach(OAR.outboard)))
    const pace = Math.hypot(tip.x - before.x + drift.x * dt, tip.z - before.z + drift.y * dt) / Math.max(dt, 1e-3), wet = tip.y < seenHeight(tip.x, tip.z)
    before.copy(tip)
    const crossing = (deep) => {
      point.lerpVectors(neck, tip, deep)
      point.y = seenHeight(point.x, point.z) + 0.02
    }
    if (wet !== dipped && ship.rowed) for (let i = wet ? 12 : 6; i > 0; i--) {
      crossing(0.45 + 0.5 * Math.random())
      emit(0.5 * (Math.random() - 0.5), 0.2 + 0.7 * Math.random() ** 2, 0.5 * (Math.random() - 0.5), 0.12, i < 3 ? 'spatter' : 'drop', 0.26 + 0.16 * Math.random())
    }
    if (wet && pulling) for (let i = Math.floor(26 * Math.min(pace, 3) * dt + Math.random()); i > 0; i--) {
      crossing(0.35 + 0.3 * Math.random())
      emit(-0.35 * pace * Math.random(), 0.15 + 0.35 * Math.random(), 0.3 * (Math.random() - 0.5), 0.10, 'drop', 0.24 + 0.12 * Math.random())
    }
    dripping = wet ? 1 : dripping * Math.exp(-1.4 * dt)
    if (!wet && Math.random() < 26 * dripping * dt) {
      point.lerpVectors(neck, tip, Math.random() ** 0.5)
      emit(0, -0.1, 0, 0.05, 'drop', 0.26)
    }
    dipped = wet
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
    const wet = Math.max(rainfall(), 0.8 * slam, ship.over ? 1 : 0), gloom = Math.max(1 - weather.fair, squall.value)
    worn.uWet.value = damp(worn.uWet.value, wet, wet > worn.uWet.value ? 0.6 : 0.03, dt)
    worn.uLit.value = damp(worn.uLit.value, ship.foundering ? 0 : lerp(0.05, 1, gloom), ship.foundering ? 6 : 1, dt)
    washed.uWay.value = Math.abs(ship.speed) * (1 - smoothstep(ship.deep, 0.1, 0.4))
    washed.uFoundered.value = ship.deep > DECKS_UNDER || Math.cos(boat.rotation.x) < 0.2
  }

  return {
    ship, washed, root, model: fromStern, aboardWater: deckWater, bulwarks: BULWARKS,
    get slam() { return slam },
    get wrecked() { return goneFor > 0 },
    async load() {
      const [{ scene: craft }, day] = await Promise.all([new GLTFLoader().setPath('gondola/').setMeshoptDecoder(MeshoptDecoder).loadAsync('gondola.glb'), loadPicture(renderer, 'day')])
      worn.uDay.value = day
      const whole = new THREE.Group(), skins = {}, blades = []
      whole.add(craft, oar)
      whole.updateMatrixWorld(true)
      craft.traverse(part => {
        if (!part.isMesh) return
        const { name } = part.material
        part.material = skins[name] ??= skin(name)
        part.castShadow = part.receiveShadow = true
        part.frustumCulled = false
        if (isOar(name)) blades.push(part)
      })
      for (const part of blades) oar.attach(part)
      model.add(whole, createLamps([LANTERN], running))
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
      slam = goneFor = 0
      washed.uFoundered.value = false
    },
    sound(camera) {
      running.uHigh.value = renderer.domElement.height
      worn.uToShip.value.copy(model.matrixWorld).invert()
      sounder(camera)
      mirror(camera, 0)
    },
    advance(t, dt, helm, throttle) {
      ship.step(t, dt, helm, throttle)
      model.updateWorldMatrix(true, false)
      deckWater.update(t, dt, ship, fromStern)
      ship.carry(flow, dt)
      row(dt)
      work(dt)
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
