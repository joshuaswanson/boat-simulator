import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { createSounder } from './beneath.js'
import { breaker } from './breaker.js'
import { createField } from './field.js'
import { createLamps } from './lamps.js'
import { createMirror } from './mirror.js'
import { openWater } from './open-water.js'
import { WIND, createWash, nearby, seenHeight, squall, weather } from './sea.js'
import { carriesDown } from './sound.js'
import { createDeepWater } from './submarine-deep.js'
import { hum, rush } from './submarine-sounds.js'
import { createSeaFloor } from './submersible-floor.js'
import { createBeams, lit } from './submersible-lamps.js'
import { createLoose } from './submersible-loose.js'
import { Submersible } from './submersible-motion.js'
import { CREW, DEEPEST, EYE, GAUGE, LAMPS, LINES, SHALLOWEST, SKIDS, STERN, THRUSTERS, VENTS } from './submersible-plan.js'
import { createScreens } from './submersible-screens.js'
import { createPrints } from './submersible-prints.js'
import { createAcrylic, createPane, indoors, skin, worn } from './submersible-skin.js'
import { createSnow } from './submersible-snow.js'
import { createClearView } from './submersible-view.js'
import { clatter, rumble, sounding, thump, whirr } from './submersible-sounds.js'
import { rainfall } from './weather.js'
import { burble } from './yellowsub-sounds.js'

const { clamp, damp, lerp, smoothstep } = THREE.MathUtils
const KEEP_OUT = new THREE.Vector3(5.6, 4.0, 3.2), CLARITY = 0.024, LOWEST = -25, WHITE = 0xfff3dc, BELOW_DAYLIGHT = [25, 90], BETWEEN_SOUNDINGS = 7

export const framing = {
  scale: 0.62, makesItsOwnSpray: true, softest: 1.15, water: { clarity: CLARITY, loss: 0.35, darkening: 0.020 }, windowed: true, indoors: true,
  outside: new THREE.Vector3(8.2, 2.7, 10.2), target: new THREE.Vector3(0, 0.1, 0), nearest: 3.6, farthest: 90, lowest: LOWEST, depths: { periscope: 0, shallowest: SHALLOWEST, deepest: DEEPEST, camera: 1.2 },
  closest: ({ x, y, z }) => ((x / KEEP_OUT.x) ** 4 + (y / KEEP_OUT.y) ** 4 + (z / KEEP_OUT.z) ** 4) ** -0.25,
  astern: new THREE.Vector3(-10.5, 3.6, 5.2), asternTarget: new THREE.Vector3(0.6, 0.0, 0), arrived: 0.6, riding: [12, 50],
  shadow: { left: -6, right: 6, top: 6, bottom: -6, near: -20, far: 70 }, softness: 0.02, sunTarget: 0, sunFollows: true, room: 5, beam: 1.4, keel: 2.2,
  seat: { eye: new THREE.Vector3().copy(EYE), roundTheSheet: 0, lookAhead: -0.17, steadying: 0.1 },
}

const loadCrust = async renderer => {
  const map = await new THREE.TextureLoader().loadAsync('submersible/crust.webp')
  Object.assign(map, { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, anisotropy: 8 })
  renderer.initTexture(map)
  return map
}

const loadPicture = async (renderer, name) => {
  const map = await new THREE.TextureLoader().loadAsync(`submersible/${name}.webp`)
  Object.assign(map, { flipY: false, anisotropy: 4, format: THREE.RedFormat })
  renderer.initTexture(map)
  return map
}

export function createVessel({ renderer, scene, drift, spray, sound }) {
  const floor = createSeaFloor(), ship = new Submersible(drift, floor), boat = ship.group, root = new THREE.Group(), model = new THREE.Group(), fromStern = new THREE.Group(), washed = createWash()
  const point = new THREE.Vector3(), velocity = new THREE.Vector3(), along = new THREE.Vector3(), running = { uHigh: { value: 1 }, uLit: { value: 0 } }
  const props = THRUSTERS.map(() => new THREE.Group()), axes = THRUSTERS.map(({ axis }) => new THREE.Vector3(...axis)), spins = THRUSTERS.map(() => 0), panes = [], beams = createBeams(), snow = createSnow(), screens = createScreens(floor)
  const deepWater = createDeepWater(ship, model, drift, { clear: CLARITY, screw: { x: -3.9, y: -0.42, z: 0 }, blades: 0.3, vents: VENTS, blows: [{ from: -1.4, to: 1.2, y: -1.7, z: 0.8 }], size: 0.24, pace: 3.5 })
  const prints = createPrints(), needle = new THREE.Group(), inward = new THREE.Vector3(-Math.cos(GAUGE.pitch), -Math.sin(GAUGE.pitch), 0)
  let sounder, mirror, room, reads = 0, slam = 0, sinceSplash = 9, sinceSounding = 0, sinceBump = 9, streaming = 0, heardFrom = 12, beside = 0, sinceSeen = 0
  let sinceTap = 9
  const loose = createLoose((thing, hard) => {
    if (!ship.aboard || sinceTap < 0.05) return
    sinceTap = 0
    sound.chime('clatter', clatter, clamp(0.05 * hard * (thing.mass > 0.1 ? 1.6 : 0.8), 0.02, 0.4), thing.mass > 0.1 ? 1500 : 5000)
  })
  const keepInView = createClearView(floor.hides)
  THRUSTERS.forEach(({ at }, k) => props[k].position.set(...at))
  fromStern.position.x = STERN
  model.position.x = -STERN
  fromStern.add(model)
  boat.add(fromStern)
  root.add(boat, deepWater.group, floor.group, snow.points)
  washed.uDrowned.value = createField(new Float32Array(4), 1, 1, THREE.RGBAFormat)
  washed.uWay = { value: 0 }
  washed.uRun = { value: ship.run }
  const aboardWater = Object.assign(openWater(model), { depthOver: eye => seenHeight(eye.x, eye.z) - eye.y }), flat = Array(4).fill(0), aside = new THREE.Matrix4().makeTranslation(-CREW.x, -CREW.y, 0)
  function shelterCabin({ uToShelter, uShelter }) {
    model.updateWorldMatrix(true, false)
    uToShelter.value.copy(model.matrixWorld).invert().premultiply(aside)
    uShelter.value.set(CREW.r, CREW.r, CREW.r, 1)
  }

  const outOf = (x, y, z) => model.localToWorld(point.set(x, y, z))
  function throwUp(kind, size, spread, vx, vy, vz) {
    along.set(vx, 0, vz).applyAxisAngle(THREE.Object3D.DEFAULT_UP, ship.heading)
    spray.emit(point, velocity.set(along.x - drift.x, vy, along.z - drift.y), spread, kind, size)
  }

  function breakOn(spot, dt) {
    const { x, z, rise, nx, nz, isBow } = spot, c = Math.cos(ship.heading), s = Math.sin(ship.heading), outX = nx * c + nz * s, outZ = nz * c - nx * s
    if (ship.showing < 0.05) return 0
    const facing = clamp(-(outX * WIND.x + outZ * WIND.y), 0, 1), curling = smoothstep(breaker.height * Math.exp(-((breaker.x - x) ** 2 + (breaker.z - z) ** 2) / 40), 0.8, 3), storm = smoothstep(weather.force, 3.5, 9)
    const hit = Math.min(smoothstep(rise, 0.5, 2.4) * storm * (isBow ? 1 : 0.15 + 0.6 * facing) + 0.6 * curling * (0.3 + 0.7 * facing), 1.2)
    spot.burst = Math.max(spot.burst - 2.4 * dt, hit)
    const strength = ship.showing * spot.burst
    if (strength < 0.05) return 0
    for (let i = 0; i < 60 * strength * dt + Math.random() - 0.5; i++) {
      const power = (0.25 + 0.95 * Math.random() ** 1.5) * (0.4 + strength), r = Math.random(), off = 0.7 * (Math.random() - 0.5)
      point.set(x + off * c + outX * 0.1, 0, z - off * s + outZ * 0.1)
      point.y = seenHeight(point.x, point.z) + 0.05
      velocity.set(outX * 1.2 * power - 0.6 * drift.x, (1.4 + 1.8 * storm) * power, outZ * 1.2 * power - 0.6 * drift.y)
      spray.emit(point, velocity, 0.7, r < 0.35 ? 'plume' : r < 0.55 ? 'sheet' : 'drop', r < 0.35 ? 0.22 + 0.4 * Math.random() : 1)
    }
    return Math.min(hit, 1)
  }

  function vent(dt) {
    if (ship.venting < 0.1) return
    for (let k = 90 * ship.venting * (1 - 0.55 * ship.ballast) * dt + Math.random(); k > 1; k--) {
      const { x, y, z } = VENTS[Math.floor(Math.random() * VENTS.length)]
      outOf(x + 0.15 * (Math.random() - 0.5), y, z)
      const r = Math.random(), surface = seenHeight(point.x, point.z)
      if (point.y < surface - 0.8) continue
      point.y = Math.max(point.y, surface)
      throwUp(r < 0.55 ? 'mist' : r < 0.8 ? 'plume' : 'drop', r < 0.8 ? 0.14 + 0.24 * Math.random() : 1.0, 0.3, 0, 1.6 + 2.2 * Math.random(), 0)
    }
  }

  function streamOff(dt) {
    streaming = ship.deep > 1.5 ? 1 : Math.max(streaming - dt / 7, 0)
    worn.uWet.value = Math.max(worn.uWet.value, smoothstep(streaming, 0, 0.4))
    if (streaming <= 0 || ship.deep > 1.5 || ship.sinking > 0.05) return
    for (let k = 90 * streaming * dt + Math.random(); k > 1; k--) {
      const side = Math.random() < 0.5 ? -1 : 1, high = Math.random() < 0.4
      outOf(high ? -0.55 + 1.5 * Math.random() : -2 + 4 * Math.random(), high ? 0.55 + 0.9 * Math.random() : 0.30, side * (high ? 0.42 : 0.95))
      if (point.y < seenHeight(point.x, point.z)) continue
      throwUp('drop', 0.6 + 0.5 * Math.random(), 0.12, 0, -0.2, side * (0.15 + 0.25 * Math.random()))
    }
  }

  function stirTheMud(dt) {
    if (!ship.nearFloor) return
    const puff = (x, z, size, vx, vy, vz) => {
      outOf(x, SKIDS, z)
      along.set(vx, 0, vz).applyAxisAngle(THREE.Object3D.DEFAULT_UP, ship.heading)
      floor.silt.puff(point.x, floor.levelUnder(point.x, point.z) + 0.08, point.z, along.x, vy, along.z, size)
    }
    if (ship.touched) {
      const hard = clamp(ship.touched / 0.5, 0.3, 1)
      for (let k = 0; k < 260 * hard; k++) {
        const side = Math.random() < 0.5 ? -1 : 1
        puff(-1.8 + 4.6 * Math.random(), side * (0.74 + 0.25 * Math.random()), 0.12 + 0.22 * Math.random(), 0.5 * (Math.random() - 0.5), 0.10 + 0.35 * hard * Math.random(), side * (0.2 + 0.9 * hard * Math.random()))
      }
      sound.chime('thump', thump, 0.5 * hard * (ship.aboard ? 1 : 0.6), 900)
    }
    const washing = smoothstep(ship.above, 1.5, 0.1) * clamp(Math.abs(ship.push) + Math.abs(ship.rudder) + 1.6 * Math.max(-ship.sinking, 0), 0, 1)
    for (let k = 55 * washing * dt + Math.random(); k > 1; k--) puff(-4.4 + 2.4 * Math.random(), 1.6 * (Math.random() - 0.5), 0.14 + 0.24 * Math.random(), -0.5 * ship.push - 0.2 * Math.random(), 0.06 + 0.14 * Math.random(), 0.5 * (Math.random() - 0.5))
  }

  function turnThrusters(dt) {
    const lifting = clamp(-ship.sinking * 1.4, -1, 1) * smoothstep(ship.deep, 0.2, 2) * (Math.abs(ship.sinking) > 3 ? 0 : 1)
    const wanted = [ship.push, lifting, lifting, ship.push * 0.7 - ship.rudder, ship.push * 0.7 + ship.rudder]
    props.forEach((prop, k) => {
      spins[k] = damp(spins[k], 26 * clamp(wanted[k], -1, 1), 3, dt)
      prop.rotateOnAxis(axes[k], spins[k] * dt)
    })
  }

  function changeLight(t, dt) {
    const gloom = Math.max(1 - weather.fair, squall.value), dark = smoothstep(ship.deep, ...BELOW_DAYLIGHT), on = Math.max(dark, 0.10 * gloom)
    lit.uBeam.value = damp(lit.uBeam.value, dark, 1.5, dt)
    running.uLit.value = worn.uLit.value = damp(worn.uLit.value, on, 1.5, dt)
    worn.uWet.value = damp(worn.uWet.value, rainfall(), rainfall() > worn.uWet.value ? 0.6 : 0.10, dt)
    worn.uTime.value = t
    worn.uFlashing.value = ship.deep < 8 && t % 1.6 < 0.10 ? 1 : 0
    washed.uWay.value = Math.abs(ship.speed) * (1 - smoothstep(ship.deep, 0.2, 1.2))
    indoors.uDeepLight.value = Math.exp(-ship.deep / 40) * (0.4 + 0.6 * weather.fair)
    beams.visible = lit.uBeam.value > 0.01
  }

  function makeNoise(dt) {
    const near = ship.aboard ? 1 : clamp(9 / Math.max(heardFrom, 9), 0.12, 1), working = Math.max(...spins.map(Math.abs)) / 26, sunk = ship.under
    beside = damp(beside, ship.nearFloor ? clamp(1 - floor.nearestSpire() / 24, 0, 1) : 0, 2, dt)
    sound.motor('whirr', whirr, near * (0.02 + 0.20 * working) * (ship.aboard ? 0.7 : 1), 0.55 + 0.75 * working, ship.aboard ? 700 : lerp(2200, 900, sunk))
    sound.motor('hum', hum, ship.aboard ? 0.11 : 0, 1.6, 700)
    sound.motor('burble', burble, near * Math.max(ship.venting * carriesDown(ship.deep), ship.blowing) * 0.22, 0.9, ship.aboard ? 900 : 2200)
    sound.motor('rush', rush, (0.35 * ship.venting * carriesDown(ship.deep) + 0.4 * ship.blowing) * near * (ship.aboard ? 0.4 : 0.8), 1.3, ship.aboard ? 800 : 4200)
    sound.motor('rumble', rumble, 0.55 * beside ** 1.6, 1, 420)
    sinceSounding += dt
    if (ship.deep > 40 && sinceSounding > BETWEEN_SOUNDINGS) {
      sinceSounding = 0
      sound.chime('sounding', sounding, 0.10 * near, ship.aboard ? 5000 : 3000)
    }
    sinceBump += dt
    if (ship.bumped > 0.15 && sinceBump > 1.2) {
      sinceBump = 0
      sound.chime('thump', thump, clamp(ship.bumped * 0.6, 0.15, 0.6), 1400)
    }
  }

  /** what the finished cabin looks like from its middle, for its own metal and glass to reflect */
  function seeTheRoom(cabin) {
    const target = new THREE.WebGLCubeRenderTarget(256, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }), eye = new THREE.CubeCamera(0.02, 3, target), aboard = worn.uAboard.value
    eye.position.set(CREW.x, CREW.y + 0.1, 0)
    model.add(eye)
    model.updateWorldMatrix(true, true)
    lit.uToShip.value.copy(model.matrixWorld).invert()
    worn.uAboard.value = 1
    eye.update(renderer, cabin)
    worn.uAboard.value = aboard
    model.remove(eye)
    indoors.uRoom.value = target.texture
    indoors.uSeen.value = 1
  }

  function dress(scene, inside, moving) {
    const skins = {}
    scene.updateMatrixWorld(true)
    scene.traverse(part => {
      if (!part.isMesh) return
      const { name } = part.material
      part.userData.look = name
      const glassy = inside && name === 'glass'
      part.material = glassy ? skins.pane ??= createPane() : name === 'acrylic' ? skins.acrylic ??= createAcrylic() : skins[name] ??= skin(name, { inside, print: name === 'print' ? prints : screens.map })
      part.castShadow = !inside
      part.receiveShadow = !inside
      part.frustumCulled = false
      if (glassy) panes.push(part)
      if (name === 'acrylic') part.renderOrder = 9.5
      if (name === 'needle') moving.push([part, needle])
      if (!inside && /^prop\d$/.test(name)) moving.push([part, props[Number(name[4])]])
    })
  }

  return {
    ship, washed, root, model: fromStern, aboardWater,
    loose,
    get slam() { return slam },
    get enclosed() { return ship.aboard ? 1 : 0 },
    get keepDry() { return ship.aboard ? shelterCabin : undefined },
    async load() {
      const models = new GLTFLoader().setPath('submersible/').setMeshoptDecoder(MeshoptDecoder), moving = []
      const [{ scene: shell }, { scene: cabin }, life, crust, ...light] = await Promise.all([models.loadAsync('submersible.glb'), models.loadAsync('cabin.glb'), models.loadAsync('life.glb'), loadCrust(renderer), ...['day', 'cabin-day', 'cabin-lamps'].map(name => loadPicture(renderer, name))])
      ;[worn.uDay.value, indoors.uDay.value, indoors.uLamps.value] = light
      const unlit = Object.assign(new THREE.DataTexture(new Uint8Array(4), 1, 1), { needsUpdate: true })
      worn.uLamps.value = unlit
      dress(shell, false, moving)
      dress(cabin, true, moving)
      model.add(shell, cabin, beams, createLamps(LAMPS.map(({ at: [x, y, z], aim }) => ({ x: x + 0.03 * aim[0], y, z, aim, size: 0.13, colour: WHITE })), running), ...props)
      needle.position.set(CREW.x - inward.x * GAUGE.away, CREW.y - inward.y * GAUGE.away, 0)
      model.add(needle)
      model.updateMatrixWorld(true)
      for (const [part, pivot] of moving) pivot.attach(part)
      loose.lift(cabin, model)
      model.add(loose.group)
      room = cabin
      floor.load(crust, life)
      sounder = createSounder(renderer, boat, model)
      mirror = createMirror(renderer, scene, root, [...beams.children], { sunlit: true })
      return { hull: { ...LINES, kind: 'submersible' }, deck: { undecked: true, cell: 1, start: 0, columns: 2, rows: 2, top: flat, below: flat, hooded: flat } }
    },
    embark(heading) {
      breaker.curls = true
      ship.embark(heading)
      this.renew()
    },
    renew() {
      ship.renew()
      deepWater.clear()
      floor.clear()
      loose.stow()
      screens.clear()
      streaming = lit.uBeam.value = 0
    },
    release() {
      for (const [name, render] of Object.entries({ whirr, hum, burble, rush, rumble })) sound.motor(name, render, 0, 1, 1000)
    },
    sound(camera) {
      const { height } = renderer.domElement
      running.uHigh.value = height
      lit.uToShip.value.copy(model.matrixWorld).invert()
      worn.uAboard.value = ship.aboard ? 1 : 0
      if (ship.aboard && !indoors.uSeen.value) seeTheRoom(room)
      for (const pane of panes) pane.renderOrder = ship.aboard ? 9 : 2.8
      heardFrom = camera.position.distanceTo(boat.position)
      framing.lowest = ship.nearFloor ? Math.max(LOWEST, ship.deep + floor.levelUnder(camera.position.x, camera.position.z) + 0.45) : LOWEST
      if (ship.nearFloor && !ship.aboard) keepInView(sinceSeen, camera, boat.position)
      sinceSeen = 0
      deepWater.see(camera, height)
      snow.see(height)
      floor.see(height)
      if (ship.deep < 60) sounder(camera)
      if (ship.aboard || ship.deep > 6) nearby.uMirrored.value = 0
      else mirror(camera, 0)
    },
    advance(t, dt, helm, throttle) {
      ship.step(t, dt, helm, throttle)
      floor.advance(t, dt, ship, drift)
      sinceTap += dt
      loose.advance(ship, dt)
      sinceSeen = dt
      changeLight(t, dt)
      turnThrusters(dt)
      screens.draw(dt, ship)
      reads = damp(reads, ship.deep, 1.8, dt)
      needle.quaternion.setFromAxisAngle(inward, GAUGE.sweep * (0.5 - reads / GAUGE.reads))
      deepWater.advance(dt)
      snow.advance(dt, ship, drift, lit.uBeam.value)
      makeNoise(dt)
      let hardest = 0
      for (const spot of ship.spots) hardest = Math.max(hardest, breakOn(spot, dt))
      vent(dt)
      streamOff(dt)
      stirTheMud(dt)
      slam = Math.max(slam * Math.exp(-1.6 * dt), hardest * 0.7)
      sinceSplash += dt
      if (hardest > 0.6 && sinceSplash > 1.5) {
        sinceSplash = 0
        sound.splash(0.35 * hardest)
      }
    },
  }
}
