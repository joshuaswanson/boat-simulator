import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { breaker } from './breaker.js'
import { createSounder } from './beneath.js'
import { createDeckWater } from './deck.js'
import { Havoc } from './havoc.js'
import { createMainsail } from './mainsail.js'
import { rig, animateRig } from './rigging.js'
import { createWash, squall, waterHeight, weather } from './sea.js'
import { Ship } from './ship.js'
import { createSpars, spars, unrig } from './spars.js'
import { rainfall } from './weather.js'
import { soak } from './wetness.js'

const { clamp, lerp, smoothstep } = THREE.MathUtils
const MIDSHIPS = 6.0
const DECKS_UNDER = 0.6, GONE_UNDER = 8, SECONDS_BEFORE_ANOTHER = 3
const UP = new THREE.Vector3(0, 1, 0)
const UNZIPPED_MODEL_BYTES = 20.2e6
const pick = (sheet, mist) => { const r = Math.random(); return r < sheet ? 'sheet' : r < sheet + mist ? 'mist' : 'drop' }
const DECKS = [[4.3, 8.9, 1.05, 1.68], [9.4, 11.4, 0.75, 1.18], [1.9, 4.1, 0.85, 0.82], [5, 9, 1.55, 0.93]]

export const framing = {
  title: new THREE.Spherical(43, 0.93, -0.55), uprightTitle: new THREE.Spherical(47, 0.93, 0.5),
  outside: new THREE.Vector3(23, 6, 25), target: new THREE.Vector3(0, 5.2, 0), nearest: 5, farthest: 90, lowest: 1.1,
  astern: new THREE.Vector3(-32, 10, 11), asternTarget: new THREE.Vector3(0, 2.6, 0), arrived: 0.4, riding: [4, 22],
  shadow: { left: -12, right: 12, top: 14, bottom: -12, near: 1, far: 70 }, sunTarget: 5,
}

export function createVessel({ renderer, light, drift, spray, sound }) {
  const ship = new Ship(), boat = ship.group, washed = createWash()
  ship.velocity = drift
  const point = new THREE.Vector3(), velocity = new THREE.Vector3()
  let model, main, aboardWater, sounder, havoc, wreckedFor = 0
  const rigging = createSpars(ship)

  function pelt(dt) {
    for (let i = 0; i < squall.value * 900 * dt; i++) {
      const [from, to, half, height] = DECKS[Math.floor(Math.random() * DECKS.length)]
      boat.localToWorld(point.set(from + (to - from) * Math.random() - MIDSHIPS, height, (Math.random() * 2 - 1) * half))
      spray.emit(point, velocity.set(0, 0.7 + 0.8 * Math.random(), 0), 0.8, 'drop')
    }
  }

  let drenched = 0, slam = 0, lastDepth = 0, soaked = 0, lastRoll = 0
  function splashDown() {
    const roll = Math.abs(ship.roll.value), falling = lastRoll < 1.25 && roll >= 1.25
    lastRoll = roll
    if (!falling) return
    sound.splash(1)
    const side = Math.sign(ship.roll.value)
    for (let i = 0; i < 5000; i++) {
      const alongMast = Math.random() < 0.35
      boat.localToWorld(alongMast ? point.set(2.2 + (Math.random() - 0.5) * 2, 2 + Math.random() * 13, side) : point.set((Math.random() - 0.5) * 11, 0.8, side * 1.6))
      point.y = waterHeight(point.x, point.z)
      const power = 0.3 + Math.random()
      velocity.set((Math.random() - 0.5) * 3, 6.5 * power, side * 4.5 * power * Math.random()).applyAxisAngle(UP, ship.heading)
      spray.emit(point, velocity, 2.2, pick(0.16, 0.12))
    }
  }
  let lines
  function halfBreadth(x, y) {
    const column = Math.round((x + MIDSHIPS) / lines.length * (lines.columns - 1)), row = Math.round((y - lines.bottom) / (lines.top - lines.bottom) * (lines.rows - 1))
    return column < 0 || column >= lines.columns ? 0 : lines.half[clamp(row, 0, lines.rows - 1) * lines.columns + column]
  }
  function atBowWaterline(back, side) {
    const upright = boat.matrix.elements[5]
    let y = 0.4
    for (let x = 6.4 - back; x > 1.5; x -= 0.12) {
      for (let pass = 0; pass < 2; pass++) {
        boat.localToWorld(point.set(x, y, side * halfBreadth(x, y)))
        y += (waterHeight(point.x, point.z) - point.y) / Math.max(upright, 0.4)
      }
      const half = halfBreadth(x, y)
      if (half < 0.03) continue
      if (y > lines.sheer[Math.round((x + MIDSHIPS) / lines.length * (lines.columns - 1))] - 0.05) return false
      boat.localToWorld(point.set(x, y, side * (half + 0.1)))
      return true
    }
    return false
  }
  function crash(weight, side, dt) {
    for (let i = 0; i < weight * 1400 * dt; i++) {
      boat.localToWorld(point.set(-5 + 10 * Math.random(), 0.9 + 0.5 * Math.random(), side * 1.75))
      const power = Math.min(weight / 4, 1.4) * (0.4 + 0.8 * Math.random())
      velocity.set(0, 7 * power, -side * 5 * power).applyAxisAngle(UP, ship.heading)
      spray.emit(point, velocity, 2.4, pick(0.3, 0.12))
    }
  }
  function throwSpray(dt) {
    const bold = Math.min(weather.gale, 1.5)
    boat.localToWorld(point.set(5.7, 0.35, 0))
    const depth = waterHeight(point.x, point.z) - point.y, rate = (depth - lastDepth) / Math.max(dt, 1e-3)
    lastDepth = depth
    const hit = depth > -0.25 && depth < 1.6 ? clamp((rate - 0.5) / 2.2, 0, 1) * Math.min(1, 0.15 + bold) : 0
    slam = Math.max(slam * Math.exp(-dt * 1.6), hit, clamp(ship.struck / 3.5, 0, 1), 0.8 * ship.slap)
    if (ship.struck > 0.5) crash(ship.struck, -Math.sign(ship.broadside), dt)
    if (ship.slap > 0.25) crash(3 * ship.slap, ship.slapSide, dt)
    const amount = (slam ** 1.4 * 9000 + (depth > -0.3 ? 140 * bold : 0)) * dt
    for (let i = 0; i < amount; i++) {
      const side = Math.random() < 0.5 ? -1 : 1, back = Math.random() ** 1.5 * 3.6
      if (!atBowWaterline(back, side)) continue
      const power = (0.35 + slam) * (0.35 + Math.random() * 0.8)
      velocity.set(1.2 * power - 1.0, 6.6 * power, side * 7.4 * power).applyAxisAngle(UP, ship.heading)
      spray.emit(point, velocity, 1.3 + 1.6 * slam, pick(0.16, 0.05))
    }

    soaked = Math.max(soaked * Math.exp(-dt * 0.75), clamp(ship.buried * 2.2, 0, 1))
    if (ship.buried < 0.1) for (let i = 0; i < soaked * 900 * dt; i++) {
      const x = 1.2 + Math.random() * 4.0, side = Math.random() < 0.5 ? -1 : 1
      boat.localToWorld(point.set(x, 1.0 + 0.09 * x, side * (1.72 - 0.052 * (x - 1.2) ** 2 - 0.03 * x)))
      velocity.set(-1.2, 0.3, side * (0.7 + Math.random())).applyAxisAngle(UP, ship.heading)
      spray.emit(point, velocity, 0.6, 'drop')
    }
    if (Math.random() < dt * 0.35 * bold) {
      boat.localToWorld(point.set(-3 + Math.random() * 6, 0.2, -1.85 * ship.tack))
      point.y = waterHeight(point.x, point.z)
      for (let i = 0; i < 130 * bold; i++) {
        const power = 0.4 + Math.random() * 0.8
        velocity.set(-1.5, 4.6 * power, -0.5 * power * ship.tack).applyAxisAngle(UP, ship.heading)
        point.x += (Math.random() - 0.5) * 0.12
        spray.emit(point, velocity, 1.4, pick(0.18, 0.05))
      }
    }
  }

  function splashAboard(water, dt) {
    water.lively(9000 * dt, (at, along, across, vigour) => {
      if (Math.random() > vigour) return
      boat.localToWorld(point.set(at.x - MIDSHIPS, at.y, at.z))
      velocity.set(along * 0.6, 0.3 + 0.9 * vigour * Math.random(), across * 0.8).applyAxisAngle(UP, ship.heading)
      spray.emit(point, velocity, 0.9, 'drop')
    })
  }

  function splinter(name) {
    rigging.breakAt(name, point)
    for (let i = 0; i < 160; i++) {
      velocity.randomDirection().multiplyScalar(2 + 5 * Math.random())
      spray.emit(point, velocity, 0.7, 'drop')
    }
  }
  function suffer(dt) {
    havoc.update(dt)
    for (const { kind, name, force, opening } of havoc.events) {
      if (kind === 'mast') {
        rigging.topple(name)
        splinter(name)
        sound.crack(name === 'main' ? 1 : 0.7)
      }
      if (kind === 'sail') sound.crack(0.35)
      if (kind === 'knock') sound.crack(0.25 * force)
      if (kind === 'hatch') sound.crack(0.6)
      if (opening) spars.uStove.value[havoc.openings.indexOf(opening)].set(opening.x, opening.y, opening.z, 1)
    }
    havoc.events = []
    let struck = 0
    rigging.update(dt, havoc.masts, (force, side) => { if (force > struck) struck = force * side })
    sinceKnock += dt
    if (Math.abs(struck) > 0.25 && sinceKnock > 0.8) {
      sinceKnock = 0
      havoc.knock(Math.abs(struck), Math.sign(struck))
    }
    spars.uTorn.value.set(havoc.sails.jib.torn, havoc.sails.mizzen.torn)
    boil(dt)
    washed.uFoundered.value = ship.deep > DECKS_UNDER
    wreckedFor = ship.deep > GONE_UNDER ? wreckedFor + dt : 0
  }
  let sinceKnock = 9
  function boil(dt) {
    const rising = ship.sinking * (1 - smoothstep(ship.deep, 5, 16))
    for (let i = 0; i < rising * 1500 * dt; i++) {
      boat.localToWorld(point.set((Math.random() - 0.5) * 11, 1.2, (Math.random() - 0.5) * 2.6))
      point.y = waterHeight(point.x, point.z)
      velocity.set((Math.random() - 0.5) * 2, 0.6 + 2.2 * Math.random() ** 2, (Math.random() - 0.5) * 2)
      spray.emit(point, velocity, 0.7, pick(0.05, 0.12))
    }
  }

  return {
    ship, washed, root: boat,
    get havoc() { return havoc },
    get wrecked() { return wreckedFor > SECONDS_BEFORE_ANOTHER },
    get slam() { return slam },
    get model() { return model },
    get aboardWater() { return aboardWater },
    async load(progress) {
      const [hull, deck, { scene }] = await Promise.all([
        fetch('hull.json').then(r => r.json()),
        fetch('deck.json').then(r => r.json()),
        new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync('la-vie-en-rose-storm.glb', e => { progress(e.loaded / UNZIPPED_MODEL_BYTES) }),
      ])
      model = scene
      lines = hull
      rig.uSun.value.copy(light)
      unrig()
      model.traverse(o => {
        if (!o.isMesh) return
        animateRig(o)
        const clear = o.material.transparent
        o.castShadow = !clear
        o.receiveShadow = true
        if (clear) o.material.depthWrite = false
        if (o.material.map) o.material.map.anisotropy = 8
      })
      model.position.x = -MIDSHIPS
      boat.add(model)
      main = createMainsail(model)
      havoc = new Havoc(ship, hull)
      sounder = createSounder(renderer, boat, model)
      aboardWater = createDeckWater(deck, hull, light, MIDSHIPS, washed)
      model.add(...aboardWater.meshes)
      return { hull, deck }
    },
    embark(heading) {
      breaker.curls = false
      ship.heading = heading
      this.renew()
      for (let i = 0; i < 2; i++) main.update(60)
    },
    renew() {
      havoc.mend()
      rigging.raise()
      spars.uTorn.value.set(0, 0)
      for (const place of spars.uStove.value) place.w = 0
      wreckedFor = 0
      washed.uFoundered.value = false
      ship.renew()
    },
    settle() { soak(60, { rain: rainfall(), wash: 0, warmth: 0 }) },
    sound: camera => sounder(camera),
    advance(t, dt, helm, throttle) {
      main.update(dt, havoc.masts.main.broken)
      ship.main = main.drawing
      ship.step(t, dt, helm, throttle)
      rig.uSailTime.value += dt * lerp(0.6, 1, Math.min(weather.gale, 1))
      rig.uSide.value = ship.side
      rig.uEase.value = ship.ease
      rig.uFlog.value = ship.flog
      const wash = Math.cos(ship.roll.value) > 0.3 ? clamp(ship.buried * 1.5 + 0.35 * slam, 0, 1) : 1
      drenched = Math.max(drenched * Math.exp(-0.4 * dt), lerp(drenched, wash, 1 - Math.exp(-7 * dt)))
      aboardWater.update(t, dt, ship, model)
      ship.flood = aboardWater.flow.volume
      suffer(dt)
      splashAboard(aboardWater, dt)
      soak(dt, { rain: rainfall(), wash: Math.max(drenched, 0.7 * slam), warmth: weather.fair })
      const run = dt * (0.8 + 2.6 * drenched)
      rig.uFlow.value.x += run
      rig.uFlow.value.y -= run * 0.45 * ship.side
      rig.uWheel.value = -ship.rudder * 4.5
      throwSpray(dt)
      splashDown()
      pelt(dt)
    },
  }
}
