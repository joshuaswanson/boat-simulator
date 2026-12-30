import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { createSounder } from './beneath.js'
import { breaker } from './breaker.js'
import { createField } from './field.js'
import { createLamps } from './lamps.js'
import { createMirror } from './mirror.js'
import { openWater } from './open-water.js'
import { WIND, createWash, nearby, seenHeight, squall, sunlit, weather } from './sea.js'
import { carriesDown } from './sound.js'
import { createDeepWater } from './submarine-deep.js'
import { rush } from './submarine-sounds.js'
import { rainfall } from './weather.js'
import { createDials } from './yellowsub-dials.js'
import { YellowSubmarine } from './yellowsub-motion.js'
import { CABIN, DEEPEST, ENGINE, EYE, HEADLAMPS, LEVERS, LINES, PERISCOPE, RUDDER, SCREWS, STERN, VENTS, WHEEL, WHEEL_WAY } from './yellowsub-plan.js'
import { createGlazing, indoors, skin, worn } from './yellowsub-skin.js'
import { loadSurfaces, rememberRest } from './yellowsub-surfaces.js'
import { burble, putter, toot } from './yellowsub-sounds.js'

const { clamp, damp, lerp, smoothstep } = THREE.MathUtils
const KEEP_OUT = new THREE.Vector3(12.8, 10.2, 5.0), CLARITY = 0.017, WHITE = 0xffe2b0
const UNDER_THE_SPRAY = -0.5, OVER_THE_WEATHER = 9
const SCOPES = [{ x: 0.30, z: 0.14, girth: 0.32 }, { x: 1.55, z: -0.18, girth: 0.30 }, { x: 1.95, z: 0.18, girth: 0.32 }]
const BLADE = 0.93, BLADES = [20, 140, 260].map(THREE.MathUtils.degToRad)
const FLYWHEEL = ['flyred', 'flyyellow', 'flysky', 'flypink'], HUNG = { rudder: RUDDER, starscrew: SCREWS[1], portscrew: SCREWS[0], flywheel: ENGINE.hub, conrod: headAt(0), slide: headAt(0), wheel: WHEEL, ...LEVERS }

function headAt(turn) {
  const { hub, crank, rod } = ENGINE
  return { x: hub.x + crank * Math.cos(turn) - Math.sqrt(rod ** 2 - (crank * Math.sin(turn)) ** 2), y: hub.y, z: hub.z }
}

export const framing = {
  scale: 1.45, makesItsOwnSpray: true, softest: 1.15, water: { clarity: CLARITY, loss: 0.015 }, windowed: true, indoors: true,
  outside: new THREE.Vector3(18.5, 5.8, 27), target: new THREE.Vector3(0, 2.3, 0), nearest: 5.5, farthest: 170, lowest: -40, depths: { periscope: PERISCOPE, deepest: DEEPEST, camera: 2.4 },
  closest: ({ x, y, z }) => ((x / KEEP_OUT.x) ** 4 + (y / KEEP_OUT.y) ** 4 + (z / KEEP_OUT.z) ** 4) ** -0.25,
  astern: new THREE.Vector3(-29, 9, 13), asternTarget: new THREE.Vector3(0, 2.0, 0), arrived: 1.6, riding: [18, 60],
  shadow: { left: -14, right: 14, top: 13, bottom: -11, near: -20, far: 70 }, softness: 0.03, sunTarget: 1, sunFollows: true, room: 11, beam: 3, keel: 2.4,
  seat: { eye: new THREE.Vector3().copy(EYE), roundTheSheet: 0, lookAhead: -0.12, steadying: 0.2 },
}

const LAMPS = [
  ...HEADLAMPS.map(at => ({ ...at, x: at.x + 0.05, z: at.z * 1.04, size: 0.42, colour: WHITE })),
]

const loadPicture = async (renderer, name) => {
  const map = await new THREE.TextureLoader().loadAsync(`yellowsub/${name}.webp`)
  Object.assign(map, { flipY: false, anisotropy: 4, format: THREE.RedFormat })
  renderer.initTexture(map)
  return map
}

function createBeams(uniforms) {
  const long = 17, cone = new THREE.ConeGeometry(3.0, long, 40, 1, true).translate(0, -long / 2, 0).rotateZ(Math.PI / 2 - 0.13), group = new THREE.Group()
  const material = new THREE.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    vertexShader: 'varying float vOut; varying vec3 vN, vV; void main() { vec4 p = modelViewMatrix * vec4(position, 1.0); vOut = position.x; vN = normalMatrix * normal; vV = -p.xyz; gl_Position = projectionMatrix * p; }',
    fragmentShader: `uniform float uBeam; varying float vOut; varying vec3 vN, vV; void main() { float edge = abs(dot(normalize(vN), normalize(vV))), out_ = clamp(vOut / ${long.toFixed(1)}, 0.0, 1.0); gl_FragColor = vec4(vec3(0.62, 0.86, 0.72) * uBeam * 0.42 * edge * edge * pow(1.0 - out_, 2.0) * smoothstep(0.0, 0.03, out_) * smoothstep(0.3, 3.0, length(vV)), 1.0); }`,
  })
  for (const at of HEADLAMPS) {
    const beam = new THREE.Mesh(cone, material)
    beam.position.copy(at)
    beam.renderOrder = 2
    beam.userData.slight = true
    group.add(beam)
  }
  return group
}

export function createVessel({ renderer, scene, drift, spray, sound }) {
  const ship = new YellowSubmarine(drift), boat = ship.group, root = new THREE.Group(), model = new THREE.Group(), fromStern = new THREE.Group(), washed = createWash()
  const point = new THREE.Vector3(), velocity = new THREE.Vector3(), along = new THREE.Vector3(), running = { uHigh: { value: 1 }, uLit: { value: 0 } }, beam = { uBeam: { value: 0 } }
  const pivots = Object.fromEntries(Object.keys(HUNG).map(name => [name, new THREE.Group()])), wheelWay = new THREE.Vector3().copy(WHEEL_WAY).normalize()
  const panes = [], plating = [], bow = [], fittings = [], dials = createDials(), glazing = createGlazing(model, seenHeight), beams = createBeams(beam)
  const deepWater = createDeepWater(ship, model, drift, { clear: CLARITY, screw: SCREWS, blades: 0.9, vents: VENTS, blows: [{ from: 2.5, to: 6, y: -1.9, z: 1.7 }, { from: -2.5, to: 0.5, y: -1.6, z: 1.7 }], size: 0.42, pace: 4.5, cavitates: 0.7, stirs: 2, tips: { radius: BLADE, blades: BLADES, turn: i => pivots[i ? 'starscrew' : 'portscrew'].rotation.x } })
  let sounder, mirror, slam = 0, sinceSplash = 9, streaming = 0, lastOrder = 0, tooting = 9, heardFrom = 30, thrown = 0, valve = 0, washing = 0, turned = 0
  for (const [name, at] of Object.entries(HUNG)) pivots[name].position.copy(at)
  fromStern.position.x = STERN
  model.position.x = -STERN
  fromStern.add(model)
  boat.add(fromStern)
  root.add(boat, deepWater.group)
  washed.uDrowned.value = createField(new Float32Array(4), 1, 1, THREE.RGBAFormat)
  washed.uWay = { value: 0 }
  washed.uRun = { value: ship.run }
  const aboardWater = openWater(model), flat = Array(4).fill(0)
  const low = new THREE.Vector3(...CABIN.low), high = new THREE.Vector3(...CABIN.high), middle = low.clone().add(high).multiplyScalar(0.5), reach = high.clone().sub(low).multiplyScalar(0.5), aside = new THREE.Matrix4().makeTranslation(middle.clone().negate())
  function shelterCabin({ uToShelter, uShelter }) {
    model.updateWorldMatrix(true, false)
    uToShelter.value.copy(model.matrixWorld).invert().premultiply(aside)
    uShelter.value.set(reach.x, reach.y, reach.z, 1)
  }

  const outOf = (x, y, z) => model.localToWorld(point.set(x, y, z))
  function throwUp(kind, size, spread, vx, vy, vz) {
    along.set(vx, 0, vz).applyAxisAngle(THREE.Object3D.DEFAULT_UP, ship.heading)
    spray.emit(point, velocity.set(along.x - drift.x, vy, along.z - drift.y), spread, kind, size)
  }

  function breakOn(spot, dt) {
    const { x, z, rise, nx, nz, isBow } = spot, c = Math.cos(ship.heading), s = Math.sin(ship.heading), outX = nx * c + nz * s, outZ = nz * c - nx * s
    if (ship.showing < 0.05) return 0
    const facing = clamp(-(outX * WIND.x + outZ * WIND.y), 0, 1), curling = smoothstep(breaker.height * Math.exp(-((breaker.x - x) ** 2 + (breaker.z - z) ** 2) / 60), 0.8, 3), ploughing = isBow ? smoothstep(ship.speed, 1.2, 4.5) : 0
    const storm = smoothstep(weather.force, 4, 9), hit = Math.min(smoothstep(rise, 0.7, 3.0) * storm * (isBow ? 1 : 0.15 + 0.6 * facing) + 0.6 * curling * (0.3 + 0.7 * facing), 1.2)
    spot.burst = Math.max(spot.burst - 2.4 * dt, hit)
    const strength = ship.showing * Math.max(spot.burst, 0.22 * ploughing)
    if (strength < 0.05) return 0
    for (let i = 0; i < (isBow ? 95 : 50) * strength * dt + Math.random() - 0.5; i++) {
      const power = (0.25 + 0.95 * Math.random() ** 1.5) * (0.4 + strength), r = Math.random(), off = 1.5 * (Math.random() - 0.5)
      point.set(x + off * c + outX * 0.2, 0, z - off * s + outZ * 0.2)
      point.y = seenHeight(point.x, point.z) + 0.08
      velocity.set(outX * 1.7 * power - 0.6 * drift.x, (2.1 + 2.0 * storm) * power, outZ * 1.7 * power - 0.6 * drift.y)
      const kind = r < 0.42 ? 'plume' : r < 0.55 ? 'sheet' : r < 0.62 ? 'smoke' : 'drop'
      spray.emit(point, velocity, 1.1, kind, kind === 'smoke' ? 1.0 + 1.2 * Math.random() : kind === 'plume' ? 0.35 + 0.65 * Math.random() : 1.5)
    }
    return Math.min(hit, 1)
  }

  function vent(dt) {
    if (ship.venting < 0.1) return
    for (let k = 130 * ship.venting * (1 - 0.55 * ship.ballast) * dt + Math.random(); k > 1; k--) {
      const { x, y, z } = VENTS[Math.floor(Math.random() * VENTS.length)]
      outOf(x + 0.3 * (Math.random() - 0.5), y, z)
      const r = Math.random(), surface = seenHeight(point.x, point.z)
      if (point.y < surface - 1.2) continue
      point.y = Math.max(point.y, surface)
      const kind = r < 0.6 ? 'mist' : r < 0.85 ? 'plume' : 'drop'
      throwUp(kind, kind === 'drop' ? 1.4 : 0.25 + 0.5 * Math.random(), 0.5, 0, 2.6 + 3.6 * Math.random(), 0)
    }
  }

  function streamOff(dt) {
    streaming = ship.deep > 3 ? 1 : Math.max(streaming - dt / 8, 0)
    worn.uWet.value = Math.max(worn.uWet.value, smoothstep(streaming, 0, 0.4))
    if (streaming <= 0 || ship.deep > 3 || ship.sinking > 0.05) return
    for (let k = 110 * streaming * dt + Math.random(); k > 1; k--) {
      const side = Math.random() < 0.5 ? -1 : 1
      outOf(-1.5 + 8.5 * Math.random(), 2.36, side * 1.66)
      if (point.y < seenHeight(point.x, point.z)) continue
      throwUp(Math.random() < 0.25 ? 'sheet' : 'drop', 1.0 + 0.6 * Math.random(), 0.2, 0, -0.2, side * (0.3 + 0.4 * Math.random()))
    }
  }

  function featherTheScopes(dt) {
    if (ship.deep < 5.2 || ship.deep > 9.5) return
    const pace = clamp(ship.speed / 4.5, 0, 1.2)
    for (const scope of SCOPES) {
      const { x, z, girth } = scope, top = outOf(x, 8.2, z).y, surface = seenHeight(point.x, point.z)
      if (top < surface || outOf(x, 5.4, z).y > surface) continue
      deepWater.trailBehindMast(scope, surface, Math.max(ship.speed, 0), dt)
      for (let k = 90 * pace * dt + Math.random(); k > 1; k--) {
        const side = Math.random() < 0.5 ? -1 : 1, back = 2.6 * Math.random() ** 2
        outOf(x + girth - back, 0, z + side * (girth + 0.16 * back))
        point.y = seenHeight(point.x, point.z) + 0.03
        const kind = Math.random() < 0.5 ? 'plume' : 'drop'
        throwUp(kind, kind === 'plume' ? 0.14 + 0.24 * Math.random() : 0.9, 0.3, 0.4, (0.4 + 1.2 * Math.random()) * pace * Math.exp(-back * 0.6), side * (0.3 + 0.6 * Math.random()))
      }
    }
  }

  function thrash(dt) {
    const pace = clamp(Math.abs(ship.speed) / 4.5, 0, 1.2) * ship.showing
    if (pace < 0.08 || ship.deep > 1.4) return
    SCREWS.forEach(({ x, y, z }, i) => {
      const hand = i ? -1 : 1, hub = outOf(x, y, z).y, shallow = seenHeight(point.x, point.z) - hub
      if (shallow > BLADE * 1.15 || shallow < -BLADE) return
      const reach = Math.sqrt(Math.max(BLADE ** 2 - shallow ** 2, 0.02))
      for (let k = 210 * pace * dt + Math.random(); k > 1; k--) {
        const rising = Math.random() < 0.72, side = rising ? -hand : hand, r = Math.random(), flung = 0.35 + 0.9 * Math.random() ** 2
        outOf(x - 0.15 - 0.9 * Math.random() ** 2, 0, z + side * reach * (0.55 + 0.5 * Math.random()))
        point.y = seenHeight(point.x, point.z) + 0.04
        const kind = r < 0.50 ? 'drop' : r < 0.78 ? 'plume' : r < 0.92 ? 'sheet' : 'mist'
        throwUp(kind, kind === 'drop' ? 0.9 + 0.7 * Math.random() : 0.14 + 0.34 * Math.random(), 0.35, -(0.8 + 2.2 * Math.random()) * pace, (rising ? 3.4 : 1.6) * flung * pace, (side * 0.5 + hand * 0.9) * flung * pace)
      }
    })
  }

  function moveParts(dt) {
    pivots.rudder.rotation.y = 0.5 * ship.rudder
    const spin = clamp(ship.speed * 1.5 + 2.0 * ship.push, -6, 11) * dt
    pivots.starscrew.rotation.x -= spin
    pivots.portscrew.rotation.x += spin
    turned = (turned - 0.55 * spin) % (2 * Math.PI)
    const head = headAt(turned)
    pivots.flywheel.rotation.z = turned
    pivots.conrod.position.x = pivots.slide.position.x = head.x
    pivots.conrod.rotation.z = Math.asin(ENGINE.crank * Math.sin(turned) / ENGINE.rod)
    pivots.wheel.quaternion.setFromAxisAngle(wheelWay, 2.4 * ship.rudder)
    thrown = damp(thrown, clamp(ship.push, -1, 1), 5, dt)
    valve = damp(valve, ship.order > 0 ? 0.35 + 0.65 * ship.order / DEEPEST : 0, 4, dt)
    pivots.throttle.rotation.z = 0.10 - 0.50 * thrown
    pivots.ballast.rotation.z = 0.45 - 0.95 * valve
  }

  function changeLight(t, dt) {
    const gloom = Math.max(1 - weather.fair, squall.value), dim = Math.max(gloom, smoothstep(ship.deep, 1, 8))
    running.uLit.value = worn.uLit.value = damp(worn.uLit.value, lerp(0.06, 1, dim), 1.2, dt)
    beam.uBeam.value = worn.uLit.value * smoothstep(ship.deep, 1.5, 6) * (1 - 0.8 * sunlit())
    worn.uWet.value = damp(worn.uWet.value, rainfall(), rainfall() > worn.uWet.value ? 0.6 : 0.10, dt)
    worn.uTime.value = t
    worn.uFlashing.value = ship.deep < 6 && t % 1.4 < 0.14 ? 1 : 0
    washed.uWay.value = Math.abs(ship.speed) * (1 - smoothstep(ship.deep, 0.3, 2))
    const cabin = smoothstep(seenHeight(boat.position.x, boat.position.z) - outOf(3, 0.8, 0).y, -0.4, 0.9)
    indoors.uUnder.value = damp(indoors.uUnder.value, cabin, 6, dt)
    indoors.uDeepLight.value = Math.exp(-ship.deep / 22) * (0.55 + 0.45 * weather.fair)
    washing = Math.max(damp(washing, 0, 0.55, dt), cabin, 0.65 * rainfall())
    glazing.uniforms.uWet.value = washing
  }

  function makeNoise(dt) {
    if (ship.order > 0 && lastOrder === 0) tooting = 0
    lastOrder = ship.order
    tooting += dt
    const near = ship.aboard ? 1 : clamp(18 / Math.max(heardFrom, 18), 0.12, 1), pace = clamp(Math.abs(ship.speed) / 4.5, 0, 1.1), working = 0.35 + 0.65 * Math.abs(thrown), sunk = ship.under
    const tooted = [0.1, 0.55].some(from => tooting > from && tooting < from + 0.28) ? 1 : 0
    sound.motor('toot', toot, tooted * 0.22 * near, 1, ship.aboard ? 1500 : 3200)
    sound.motor('putter', putter, near * working * (ship.aboard ? 0.24 : 0.34) * (1 - 0.4 * sunk), 0.55 + 0.75 * pace, ship.aboard ? 520 : lerp(1500, 420, sunk))
    sound.motor('burble', burble, near * sunk * ((0.03 + 0.09 * pace) * carriesDown(ship.deep) + 0.16 * ship.blowing), 0.8 + 0.3 * pace, ship.aboard ? 900 : 2200)
    sound.motor('rush', rush, (0.45 * ship.venting * carriesDown(ship.deep) + 0.55 * ship.blowing) * near * (ship.aboard ? 0.4 : 0.8), 1.25, ship.aboard ? 800 : 4600)
  }

  function dress(scene, inside, moving) {
    const skins = {}
    scene.updateMatrixWorld(true)
    scene.traverse(part => {
      if (!part.isMesh) return
      const { name } = part.material, glassy = name === 'glass', pivot = FLYWHEEL.includes(name) ? 'flywheel' : name
      part.material = glassy ? glazing.material : skins[name] ??= skin(name, { inside, print: dials.map })
      if (inside) rememberRest(part)
      part.castShadow = !inside && !glassy
      part.receiveShadow = !glassy
      part.frustumCulled = false
      if (glassy) panes.push(part)
      if (!glassy) (inside ? fittings : plating).push(part)
      if (!inside && name === 'nose') bow.push(part)
      if (moving[pivot]) moving[pivot].push(part)
    })
  }

  return {
    ship, washed, root, model: fromStern, aboardWater,
    get slam() { return slam },
    get enclosed() { return ship.aboard ? 1 : 0 },
    get keepDry() { return ship.aboard ? shelterCabin : undefined },
    async load() {
      const models = new GLTFLoader().setPath('yellowsub/').setMeshoptDecoder(MeshoptDecoder), moving = Object.fromEntries(Object.keys(pivots).map(name => [name, []]))
      const [{ scene: shell }, { scene: cabin }, ...light] = await Promise.all([models.loadAsync('yellowsub.glb'), models.loadAsync('cabin.glb'), ...['day', 'lamps', 'cabin-day', 'cabin-lamps'].map(name => loadPicture(renderer, name)), loadSurfaces(renderer, 'yellowsub/surfaces.webp')])
      ;[worn.uDay.value, worn.uLamps.value, indoors.uDay.value, indoors.uLamps.value] = light
      dress(shell, false, moving)
      dress(cabin, true, moving)
      model.add(shell, cabin, beams, createLamps(LAMPS, running), ...Object.values(pivots))
      model.updateMatrixWorld(true)
      for (const [name, parts] of Object.entries(moving)) for (const part of parts) pivots[name].attach(part)
      sounder = createSounder(renderer, boat, model)
      mirror = createMirror(renderer, scene, root, [...beams.children], { sunlit: true })
      return { hull: { ...LINES, kind: 'yellowsub' }, deck: { undecked: true, cell: 1, start: 0, columns: 2, rows: 2, top: flat, below: flat, hooded: flat } }
    },
    embark(heading) {
      breaker.curls = true
      ship.embark(heading)
      this.renew()
    },
    renew() {
      ship.renew()
      deepWater.clear()
      streaming = lastOrder = washing = 0
      tooting = 9
    },
    release() {
      for (const [name, render] of Object.entries({ toot, putter, burble, rush })) sound.motor(name, render, 0, 1, 1000)
    },
    sound(camera) {
      const { height } = renderer.domElement
      running.uHigh.value = height
      worn.uToShip.value.copy(model.matrixWorld).invert()
      worn.uAboard.value = ship.aboard ? 1 : 0
      washed.uOpenBow.value = ship.aboard ? CABIN.high[0] + 0.1 - STERN : 1e6
      for (const { material } of plating) {
        material.colorWrite = material.depthWrite = !ship.aboard
        material.shadowSide = ship.aboard ? THREE.DoubleSide : null
      }
      for (const part of fittings) part.castShadow = ship.aboard
      for (const part of bow) part.castShadow = !ship.aboard
      for (const pane of panes) pane.renderOrder = ship.aboard ? OVER_THE_WEATHER : UNDER_THE_SPRAY
      heardFrom = camera.position.distanceTo(boat.position)
      framing.water.clarity = clamp(0.42 / heardFrom, 0.0045, CLARITY)
      glazing.measure()
      deepWater.see(camera, height)
      sounder(camera)
      if (ship.aboard) nearby.uMirrored.value = 0
      else mirror(camera, 0)
    },
    advance(t, dt, helm, throttle) {
      ship.step(t, dt, helm, throttle)
      changeLight(t, dt)
      moveParts(dt)
      dials.draw(t, ship)
      deepWater.advance(dt)
      makeNoise(dt)
      let hardest = 0
      for (const spot of ship.spots) hardest = Math.max(hardest, breakOn(spot, dt))
      vent(dt)
      streamOff(dt)
      thrash(dt)
      featherTheScopes(dt)
      slam = Math.max(slam * Math.exp(-1.6 * dt), hardest * 0.7)
      sinceSplash += dt
      if (hardest > 0.6 && sinceSplash > 1.5) {
        sinceSplash = 0
        sound.splash(0.4 * hardest)
      }
    },
  }
}
