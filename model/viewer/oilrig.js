import * as THREE from 'three'
import { createSounder } from './beneath.js'
import { breaker } from './breaker.js'
import { loadControlRoom } from './control-room.js'
import { showDetail } from './detail.js'
import { createField } from './field.js'
import { createLamps } from './lamps.js'
import { openWater } from './open-water.js'
import { CONTROL_ROOM, FLARE, LEGS, UNDERSIDE, buildPlatform } from './platform.js'
import { WIND, createWash, seenHeight, squall, weather, hazed } from './sea.js'
import { Semisub } from './semisub.js'
import { bakeLight } from './occlusion.js'
import { createBeams, createDrains, createSplashes, createWindsock } from './spectacle.js'
import { rainfall } from './weather.js'
import { CONTROL_ROOM_WIPERS, wetGlass } from './wipers.js'
import { createWear, depthFirst, paintedSigns, weatheredSteel } from './weathering.js'

const { clamp, damp, lerp, smoothstep } = THREE.MathUtils
const UP = new THREE.Vector3(0, 1, 0)
const LIT_SPACE = { from: new THREE.Vector3(-74, -24, -58), span: new THREE.Vector3(144, 114, 104) }, worn = createWear(LIT_SPACE)
const KEEP_OUT = new THREE.Vector3(58, 21, 46)

export const framing = {
  scale: 6.3, makesItsOwnSpray: true, softest: 1.15,
  outside: new THREE.Vector3(118, 26, 128), target: new THREE.Vector3(0, 27, 0), nearest: 30, closest: ({ x, y, z }) => ((x / KEEP_OUT.x) ** 4 + (y / KEEP_OUT.y) ** 4 + (z / KEEP_OUT.z) ** 4) ** -0.25, farthest: 520, lowest: 1.4,
  astern: new THREE.Vector3(-168, 52, 62), asternTarget: new THREE.Vector3(0, 27, 0), arrived: 1.5, riding: [40, 120], indoors: true,
  shadow: { left: -88, right: 88, top: 84, bottom: -84, near: -130, far: 190 }, softness: 0.11, sunTarget: 22, room: 58,
  seat: { eye: CONTROL_ROOM.eye, roundTheSheet: 0, lookAhead: -0.16, steadying: 0 },
}

function createFlame(uniforms) {
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0), hazed(new THREE.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    vertexShader: /* glsl */`
      uniform vec3 uBlown;
      varying vec2 vAt;
      void main() {
        vec3 root = (modelMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz, axis = normalize(uBlown), side = normalize(cross(axis, cameraPosition - root));
        float reach = position.y * length(uBlown);
        vAt = vec2(position.x * 2.0, position.y);
        gl_Position = projectionMatrix * viewMatrix * vec4(root + axis * (reach - 0.5) + vec3(0.0, 0.10 * reach * position.y, 0.0) + side * position.x * 9.0, 1.0);
      }`,
    fragmentShader: /* glsl */`
      uniform float uTime, uLit;
      varying vec2 vAt;
      float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
      float noise(vec2 p) {
        vec2 i = floor(p), f = p - i;
        f *= f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + 1.0), f.x), f.y);
      }
      float billow(vec2 p) { return noise(p) * 0.5 + noise(p * 2.1 + 3.0) * 0.28 + noise(p * 4.3 + 9.0) * 0.15 + noise(p * 8.9) * 0.07; }
      void main() {
        float up = vAt.y, run = uTime * 2.6;
        float sway = (billow(vec2(up * 2.4 - run * 0.8, 4.0)) - 0.5) * 1.1 * up;
        float x = vAt.x + sway, wide = 0.10 + 0.62 * pow(up, 0.65) * (1.0 - 0.75 * smoothstep(0.35, 1.0, up));
        float curl = billow(vec2(x * 2.4, up * 4.2 - run)), body = 1.0 - abs(x) / wide - 0.9 * up * up + (curl - 0.5) * (1.0 + 2.1 * up);
        float fire = smoothstep(0.02, 0.45, body), heat = clamp(body * 1.1 + 0.25 * (1.0 - up), 0.0, 1.0);
        vec3 c = mix(vec3(0.9, 0.16, 0.02), vec3(1.0, 0.52, 0.10), smoothstep(0.08, 0.45, heat));
        c = mix(c, vec3(1.0, 0.88, 0.55), smoothstep(0.42, 0.95, heat)) * (1.05 + 0.5 * heat);
        float glow = exp(-dot(vec2(vAt.x * 1.7, (up - 0.36) * 2.4), vec2(vAt.x * 1.7, (up - 0.36) * 2.4)) * 2.2) * (0.05 + 0.20 * uLit) * smoothstep(1.0, 0.6, abs(vAt.x)) * smoothstep(0.0, 0.12, up) * smoothstep(1.0, 0.75, up);
        gl_FragColor = vec4(c * fire + vec3(1.0, 0.42, 0.12) * glow, fire * 0.92);
        if (gl_FragColor.a + glow < 0.004) discard;
      }`,
  }), 'glow'))
  mesh.frustumCulled = false
  mesh.renderOrder = 5
  return mesh
}

function noHull() {
  const flat = value => Array(4).fill(value)
  return { hull: { length: 12.4, bottom: 0, top: 1, columns: 2, rows: 2, half: flat(0), sheer: [-1e4, -1e4], legs: LEGS.length }, deck: { cell: 1, start: 0, columns: 2, rows: 2, top: flat(0), below: flat(0), hooded: flat(0) } }
}

export function createVessel({ renderer, light, drift, spray, sound }) {
  const ship = new Semisub(drift), boat = ship.group, model = new THREE.Group(), washed = createWash(), point = new THREE.Vector3(), velocity = new THREE.Vector3()
  const lighting = { uHigh: { value: 1 }, uLit: worn.uLit }, burning = { uTime: { value: 0 }, uBlown: { value: new THREE.Vector3(0, 12, 0) }, uLit: worn.uLit }
  const indoors = CONTROL_ROOM.inside.getCenter(new THREE.Vector3()), reach = CONTROL_ROOM.inside.getSize(new THREE.Vector3()).multiplyScalar(0.5), aside = new THREE.Matrix4().makeTranslation(indoors.negate())
  let room
  const running = { ...lighting, uGrime: worn.uGrime, uTime: worn.uTime, uWet: worn.uWet, uGale: worn.uGale, uRunning: { value: 0 }, uBlow: { value: new THREE.Vector3() } }
  let platform, windsock, sounder, slam = 0, sinceSplash = 9, awash = 0
  boat.add(model)
  washed.uFoundered.value = true
  washed.uDrowned.value = createField(new Float32Array(4), 1, 1, THREE.RGBAFormat)
  Object.assign(washed, { uLeg: { value: ship.legs.map(() => new THREE.Vector4()) }, uSet: { value: new THREE.Vector2(1, 0) }, uBlaze: { value: new THREE.Vector4() }, uDeckLit: worn.uLit })
  worn.uRun.value = ship.legs.map(({ x0, z0 }) => new THREE.Vector4(x0, z0, 0, 0))

  const aboardWater = openWater(model)

  function breakOn(leg, dt) {
    const { x, z, radius, rise, level } = leg, curling = smoothstep(breaker.height * Math.exp(-((breaker.x - x) ** 2 + (breaker.z - z) ** 2) / 90), 1.5, 5)
    const hit = Math.min(smoothstep(rise, 1.8, 5.5) * smoothstep(weather.force, 5, 9) + 0.8 * curling, 1.3)
    leg.burst = Math.max((leg.burst ?? 0) - 2.2 * dt, hit)
    if (leg.burst < 0.06) return 0
    const huge = 1 + 1.3 * smoothstep(weather.force, 9, 12)
    for (let i = 0; i < 380 * leg.burst * dt + Math.random(); i++) {
      const turn = Math.atan2(-WIND.y, -WIND.x) + (Math.random() - 0.5) * 2.8, dx = Math.cos(turn), dz = Math.sin(turn), power = (0.3 + 0.9 * Math.random() ** 1.4) * (0.5 + leg.burst), r = Math.random()
      point.set(x + dx * (radius + 0.5), 0, z + dz * (radius + 0.5))
      point.y = Math.max(seenHeight(point.x, point.z), level) + 0.4
      const aside = 6 * (Math.random() - 0.5) * huge
      velocity.set(dx * 3 * power - dz * aside, 8.5 * huge * power, dz * 3 * power + dx * aside)
      const kind = r < 0.50 ? 'plume' : r < 0.60 ? 'sheet' : r < 0.68 ? 'smoke' : 'drop'
      spray.emit(point, velocity, 2.6 * huge, kind, kind === 'smoke' ? 3 + 3 * huge * Math.random() : kind === 'drop' ? 2.5 : kind === 'sheet' ? 2.5 : 1.3 + 1.5 * huge * Math.random())
    }
    return Math.min(hit, 1)
  }

  function smokeOffTheEdges(dt) {
    const fury = smoothstep(weather.force, 8.5, 12)
    if (!fury) return
    const c = Math.cos(ship.heading), s = Math.sin(ship.heading)
    for (let i = 0; i < 270 * fury * dt; i++) {
      const high = Math.random() < 0.3, x = high ? 25 + 18 * Math.random() : 90 * (Math.random() - 0.5), z = (high ? 50 : 76) * (Math.random() - 0.5)
      point.set(x * c + z * s, (high ? 34 : 21) + ship.heave.value + Math.random(), z * c - x * s)
      velocity.set(WIND.x * weather.wind * 0.5 - drift.x, 2 * Math.random(), WIND.y * weather.wind * 0.5 - drift.y)
      spray.emit(point, velocity, 3, 'smoke', 2.5 + 2.5 * Math.random())
    }
    for (let i = 0; i < 420 * fury * dt; i++) {
      const a = 2 * Math.PI * Math.random(), r = 45 + 95 * Math.random(), x = r * Math.cos(a), z = r * Math.sin(a), y = seenHeight(x, z)
      if (y < 2.2) continue
      point.set(x, y + 0.3, z)
      velocity.set(WIND.x * weather.wind * 0.6 - drift.x, 1.5 + 2.5 * Math.random(), WIND.y * weather.wind * 0.6 - drift.y)
      spray.emit(point, velocity, 2.5, Math.random() < 0.8 ? 'smoke' : 'plume', 2 + 3 * Math.random())
    }
  }

  function strikeUnderDeck(dt) {
    if (weather.force < 10.5 || breaker.height < 4) return 0
    const x = breaker.x + breaker.dx * breaker.front * 0.2, z = breaker.z + breaker.dz * breaker.front * 0.2
    boat.worldToLocal(point.set(x, 0, z))
    if (Math.abs(point.x) > 44 || Math.abs(point.z) > 37 || seenHeight(x, z) < UNDERSIDE + ship.heave.value - 1.5) return 0
    for (let i = 0; i < 500 * dt; i++) {
      point.set(x + (Math.random() - 0.5) * 24, UNDERSIDE - 0.6, z + (Math.random() - 0.5) * 24)
      velocity.set((Math.random() - 0.5) * 16, -3 * Math.random(), (Math.random() - 0.5) * 16)
      spray.emit(point, velocity, 3, Math.random() < 0.7 ? 'plume' : 'smoke', 4)
    }
    return 1
  }

  const DOWN = new THREE.Vector3(0, -1, 0), hangs = new THREE.Vector3(), turned = new THREE.Quaternion(), sways = new THREE.Euler()
  function work(t, dt) {
    const turning = t * 0.05
    platform.cranes.forEach(({ top, line }, i) => {
      top.rotation.y = [Math.PI - 0.5, 0.6][i] + [0.5, 0.35][i] * Math.sin(turning * [1, 0.8][i] + i * 2)
      const swing = 0.03 + 0.10 * smoothstep(weather.force, 4, 12)
      hangs.copy(DOWN).applyQuaternion(line.parent.getWorldQuaternion(turned).invert())
      line.quaternion.setFromUnitVectors(DOWN, hangs).multiply(turned.setFromEuler(sways.set(swing * Math.sin(t * 0.62 + i), 0, swing * Math.sin(t * 0.55 + 2 * i))))
    })
    platform.block.position.y = 58 + 10 * Math.sin(t * 0.07)
    const gloom = Math.max(1 - weather.fair, squall.value)
    worn.uLit.value = damp(worn.uLit.value, lerp(0.12, 1, gloom), 1, dt)
    worn.uWet.value = damp(worn.uWet.value, rainfall(), rainfall() > worn.uWet.value ? 0.6 : 0.03, dt)
    burning.uTime.value = worn.uTime.value = t
    windsock.blow(t, ship.heading)
    awash = Math.max(awash * Math.exp(-0.25 * dt), smoothstep(slam, 0.3, 0.9))
    running.uRunning.value = damp(running.uRunning.value, clamp(0.75 * smoothstep(worn.uWet.value, 0.3, 1) + 0.4 * awash, 0, 1), 0.7, dt)
    running.uBlow.value.set((WIND.x * weather.wind - drift.x) * 0.10, 0, (WIND.y * weather.wind - drift.y) * 0.10)
    const gust = 1 + 0.25 * ship.gust, long = 13 + 0.12 * weather.wind
    burning.uBlown.value.set((WIND.x * weather.wind - drift.x) * 0.13 * gust, 1.6, (WIND.y * weather.wind - drift.y) * 0.13 * gust).normalize().multiplyScalar(long)
    const flicker = 0.78 + 0.14 * Math.sin(t * 11.3) * Math.sin(t * 4.1) + 0.08 * Math.sin(t * 23), power = lerp(0.35, 1, gloom) * flicker, blaze = washed.uBlaze.value
    point.copy(burning.uBlown.value).multiplyScalar(0.4).applyAxisAngle(UP, -ship.heading).add(FLARE)
    room.work(t, ship, gloom)
    worn.uFlame.value.set(point.x, point.y, point.z, power)
    boat.localToWorld(point)
    blaze.set(point.x, point.y, point.z, power)
    ship.legs.forEach((leg, i) => { worn.uRun.value[i].z = leg.drenched; worn.uRun.value[i].w = clamp(0.12 + 0.75 * leg.churn, 0, 1) * smoothstep(weather.force, 1.5, 6) })
  }

  return {
    ship, washed, root: boat, model, aboardWater,
    get slam() { return slam },
    keepDry({ uToShelter, uShelter }) {
      model.updateWorldMatrix(true, false)
      uToShelter.value.copy(model.matrixWorld).invert().premultiply(aside)
      uShelter.value.set(reach.x, reach.y, reach.z, 1)
    },
    async load() {
      const fitting = loadControlRoom(renderer)
      platform = await buildPlatform(weatheredSteel(worn))
      room = await fitting
      room.room.position.copy(CONTROL_ROOM.origin)
      model.add(platform.group, room.room, wetGlass(platform.glass, worn.uWet, worn.uTime, { front: CONTROL_ROOM.origin.x, floor: CONTROL_ROOM.origin.y, middle: 0 }, CONTROL_ROOM_WIPERS))
      const flame = createFlame(burning), lamps = createLamps(platform.lamps, lighting), { geometry, map } = platform.signs.build(renderer), signs = new THREE.Mesh(geometry, paintedSigns(map, worn))
      const front = new THREE.Mesh(platform.frame, depthFirst())
      front.frustumCulled = false
      front.renderOrder = -2
      front.userData.slight = true
      model.add(front)
      signs.receiveShadow = true
      signs.renderOrder = -1
      flame.position.copy(FLARE)
      windsock = createWindsock(platform.sockAt)
      model.add(flame, lamps, signs, windsock.root, createDrains(running), createBeams(platform.lamps.filter(lamp => lamp.towards), running), createSplashes(platform.frame, running, { dry: CONTROL_ROOM.inside }))
      bakeLight({ position: platform.frame.attributes.position.array, index: platform.frame.index.array }, platform.lamps.filter(({ colour }) => (colour & 255) > 0x80 && colour >> 16 === 255), LIT_SPACE, ({ open, lamplight }) => {
        worn.uOpen.value = open
        worn.uLamplight.value = lamplight
      })
      sounder = createSounder(renderer, boat, model)
      return noHull()
    },
    embark(heading) {
      breaker.curls = true
      ship.heading = heading
      this.renew()
    },
    renew() { ship.renew() },
    sound(camera) {
      lighting.uHigh.value = renderer.domElement.height
      worn.uToRig.value.copy(boat.matrixWorld).invert()
      room.show(camera.getWorldPosition(point).distanceTo(room.room.getWorldPosition(velocity)) < 16)
      showDetail(platform.fittings, camera, renderer.domElement.height)
      sounder(camera)
    },
    advance(t, dt, helm, throttle) {
      ship.step(t, dt, helm, throttle)
      const pull = velocity.set(WIND.x * 0.09 * weather.wind - drift.x, 0, WIND.y * 0.09 * weather.wind - drift.y)
      washed.uSet.value.set(pull.x, pull.z)
      ship.legs.forEach((leg, i) => washed.uLeg.value[i].set(leg.x, leg.z, leg.radius, leg.churn))
      work(t, dt)
      smokeOffTheEdges(dt)
      let hardest = strikeUnderDeck(dt)
      for (const leg of ship.legs) hardest = Math.max(hardest, breakOn(leg, dt))
      slam = Math.max(slam * Math.exp(-1.6 * dt), hardest * 0.8)
      sinceSplash += dt
      if (hardest > 0.6 && sinceSplash > 1.5) {
        sinceSplash = 0
        sound.splash(0.5 * hardest)
      }
    },
  }
}
