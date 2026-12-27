import * as THREE from 'three'
import { createSounder } from './beneath.js'
import { breaker } from './breaker.js'
import { createField } from './field.js'
import { LOOKOUT, FLARE, LEGS, UNDERSIDE, buildPlatform } from './platform.js'
import { WIND, createWash, seenHeight, squall, weather } from './sea.js'
import { Semisub } from './semisub.js'
import { rainfall } from './weather.js'

const { clamp, damp, lerp, smoothstep } = THREE.MathUtils
const REACH = 0.12

export const framing = {
  scale: 6.3,
  outside: new THREE.Vector3(118, 26, 128), target: new THREE.Vector3(0, 27, 0), nearest: 30, farthest: 520, clearance: 1.2,
  astern: new THREE.Vector3(-168, 52, 62), asternTarget: new THREE.Vector3(0, 27, 0), arrived: 1.5, riding: [40, 120],
  shadow: { left: -88, right: 88, top: 84, bottom: -84, near: -130, far: 190 }, softness: 0.11, sunTarget: 22, room: 58,
  seat: { eye: LOOKOUT.clone().setZ(-LOOKOUT.z), roundTheSheet: 0, lookAhead: -0.13, steadying: 0.2 },
}

const worn = { uWet: { value: 0 }, uLit: { value: 0 } }

function paintedSteel() {
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, metalness: 0.12, side: THREE.DoubleSide })
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, worn)
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nattribute float kind;\nvarying float vKind;\nvarying vec3 vOnRig, vFaces;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvOnRig = position;\nvFaces = normal;\nvKind = kind;')
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', /* glsl */`#include <common>
      uniform float uWet, uLit;
      varying float vKind;
      varying vec3 vOnRig, vFaces;
      float scatter(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
      float mottle(vec2 p) {
        vec2 i = floor(p), f = p - i;
        f *= f * (3.0 - 2.0 * f);
        return mix(mix(scatter(i), scatter(i + vec2(1.0, 0.0)), f.x), mix(scatter(i + vec2(0.0, 1.0)), scatter(i + 1.0), f.x), f.y);
      }
      float blotch(vec2 p) { return mottle(p) * 0.5 + mottle(p * 2.3 + 7.0) * 0.3 + mottle(p * 5.1 + 3.0) * 0.2; }`)
      .replace('#include <color_fragment>', /* glsl */`#include <color_fragment>
        bool glazed = vKind > 0.5 && vKind < 1.5;
        if (vKind > 1.5) {
          vec2 mesh = abs(fract(vOnRig.xz * 2.2) - 0.5);
          if (max(mesh.x, mesh.y) < 0.40) discard;
        }
        vec3 faces = abs(vFaces);
        float around = faces.x > faces.z ? vOnRig.z : vOnRig.x, upright = 1.0 - smoothstep(0.4, 0.8, faces.y), fine = 1.0 - smoothstep(0.05, 0.5, fwidth(vOnRig.x) + fwidth(vOnRig.y) + fwidth(vOnRig.z));
        vec2 skin = faces.y > 0.7 ? vOnRig.xz : vec2(around, vOnRig.y);
        float dirt = blotch(skin * 0.21), scuffs = blotch(skin * 1.7);
        diffuseColor.rgb *= 0.80 + 0.26 * dirt + 0.10 * (scuffs - 0.5) * fine;
        float runs = mottle(vec2(around * 2.1, vOnRig.y * 0.13)) * 0.55 + mottle(vec2(around * 6.7, vOnRig.y * 0.4)) * 0.3 + mottle(vec2(around * 17.0, vOnRig.y * 0.9)) * 0.15;
        float low = 1.0 - smoothstep(1.0, 16.0, vOnRig.y);
        float rust = upright * smoothstep(0.62 - 0.11 * low, 0.90 - 0.08 * low, runs * 0.7 + dirt * 0.42) + (1.0 - upright) * smoothstep(0.58, 0.85, blotch(skin * 0.5 + 9.0)) * 0.45;
        float chipped = smoothstep(0.64, 0.76, blotch(skin * 9.0 + 21.0) * 0.72 + 0.36 * smoothstep(0.35, 0.75, runs)) * smoothstep(0.42, 0.66, dirt + 0.18 * low) * fine;
        rust = clamp(max(rust * 0.55, chipped * 0.62), 0.0, 0.8) * (glazed ? 0.0 : 1.0);
        diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.155, 0.052, 0.018), vec3(0.062, 0.024, 0.012), scuffs), rust);
        float seam = 1.0 - smoothstep(0.0, 0.05, abs(fract(vOnRig.y / 2.9 + 0.31) - 0.5) * 2.9) * 1.0;
        diffuseColor.rgb *= 1.0 - 0.22 * seam * upright * low * fine;
        float ragged = (blotch(vec2(around * 0.9, vOnRig.y * 1.6)) - 0.5) * 2.6, tide = vOnRig.y + ragged;
        float weed = 1.0 - smoothstep(0.2, 2.0, tide), shells = (1.0 - smoothstep(-1.6, -0.3, tide)) * smoothstep(0.42, 0.62, mottle(skin * 5.0) * 0.6 + mottle(skin * 11.0) * 0.4);
        diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.018, 0.030, 0.012), vec3(0.055, 0.075, 0.022), scuffs), weed * 0.88);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.23, 0.215, 0.18), shells * 0.6);
        float splashed = 1.0 - smoothstep(1.5, 5.5 + 3.0 * uWet, tide), wet = clamp(max(splashed, uWet * (0.65 + 0.5 * (dirt - 0.5))), 0.0, 1.0);
        diffuseColor.rgb *= 1.0 - 0.36 * wet;`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = glazed ? 0.06 : mix(roughnessFactor + 0.3 * rust, 0.24 + 0.25 * scuffs, wet * 0.85);')
      .replace('#include <emissivemap_fragment>', /* glsl */`#include <emissivemap_fragment>
        if (glazed) {
          vec2 room = floor(vec2(around / 2.3, vOnRig.y / 3.3));
          float home = scatter(room + 3.0);
          totalEmissiveRadiance += mix(vec3(1.0, 0.62, 0.28), vec3(0.75, 0.88, 1.0), step(0.8, home)) * step(0.35, home) * (0.25 + 0.6 * home) * uLit;
        }`)
  }
  return material
}

function createLamps(lamps, uniforms) {
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(lamps.flatMap(({ x, y, z }) => [x, y, z]), 3))
  geometry.setAttribute('tint', new THREE.Float32BufferAttribute(lamps.flatMap(({ colour }) => new THREE.Color(colour).toArray()), 3))
  geometry.setAttribute('size', new THREE.Float32BufferAttribute(lamps.map(({ size }) => size), 1))
  const points = new THREE.Points(geometry, new THREE.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */`
      attribute vec3 tint;
      attribute float size;
      uniform float uHigh, uLit;
      varying vec3 vTint;
      varying float vCore;
      void main() {
        vec4 p = viewMatrix * modelMatrix * vec4(position, 1.0);
        float metre = projectionMatrix[1][1] * uHigh * 0.5 / max(-p.z, 0.1), wide = size * (1.3 + 3.2 * uLit) * metre;
        gl_PointSize = clamp(wide, 3.0, 180.0);
        vCore = clamp(0.16 * size * metre / gl_PointSize * 2.0, 0.05, 0.5);
        vTint = tint * exp(p.z / 520.0);
        p.xyz *= 1.0 - 0.6 / max(length(p.xyz), 1.0);
        gl_Position = projectionMatrix * p;
      }`,
    fragmentShader: /* glsl */`
      uniform float uLit;
      varying vec3 vTint;
      varying float vCore;
      void main() {
        float r = length(gl_PointCoord - 0.5) * 2.0;
        if (r > 1.0) discard;
        float halo = pow(1.0 - r, 3.0) * 0.32 * uLit, core = 1.0 - smoothstep(vCore, vCore * 1.8, r);
        gl_FragColor = vec4(vTint * halo + mix(vTint, vec3(1.0), 0.6) * core * (0.35 + 0.65 * uLit), 1.0);
      }`,
  }))
  points.frustumCulled = false
  points.renderOrder = 4
  return points
}

function createFlame(uniforms) {
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0), new THREE.ShaderMaterial({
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
  }))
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
  let platform, sounder, slam = 0, sinceSplash = 9
  boat.add(model)
  washed.uFoundered.value = true
  washed.uDrowned.value = createField(new Float32Array(4), 1, 1, THREE.RGBAFormat)
  Object.assign(washed, { uLeg: { value: ship.legs.map(() => new THREE.Vector4()) }, uSet: { value: new THREE.Vector2(1, 0) } })

  const over = new THREE.Vector4()
  const aboardWater = {
    flow: { volume: 0, stir: 0 }, meshes: [],
    planeAt({ x, y, z }, _, out) {
      const sea = seenHeight(x, z)
      return out.set((seenHeight(x + REACH, z) - sea) / REACH, -1, (seenHeight(x, z + REACH) - sea) / REACH, sea - y)
    },
    depthOver(eye) { return clamp(this.planeAt(eye, model, over).w, -1, 9) },
  }

  function breakOn(leg, dt) {
    const { x, z, radius, rise, level } = leg, hit = smoothstep(rise, 2.2, 6) * smoothstep(weather.force, 5, 9) + 0.5 * smoothstep(breaker.height * Math.exp(-((breaker.x - x) ** 2 + (breaker.z - z) ** 2) / 90), 1.5, 5)
    if (hit < 0.04) return 0
    for (let i = 0; i < 420 * hit * dt + Math.random(); i++) {
      const turn = Math.atan2(-WIND.y, -WIND.x) + (Math.random() - 0.5) * 2.6, dx = Math.cos(turn), dz = Math.sin(turn), power = (0.4 + 0.8 * Math.random()) * (0.6 + hit), r = Math.random()
      point.set(x + dx * (radius + 0.5), 0, z + dz * (radius + 0.5))
      point.y = Math.max(seenHeight(point.x, point.z), level) + 0.4
      velocity.set(dx * 3 * power - dz * 5 * (Math.random() - 0.5), 11 * power, dz * 3 * power + dx * 5 * (Math.random() - 0.5))
      spray.emit(point, velocity, 2.4, r < 0.42 ? 'sheet' : r < 0.62 ? 'mist' : 'drop', r < 0.62 ? 3 + 2.5 * Math.random() : 1.8)
    }
    return Math.min(hit, 1)
  }

  function strikeUnderDeck(dt) {
    if (weather.force < 10.5 || breaker.height < 4) return 0
    const x = breaker.x + breaker.dx * breaker.front * 0.2, z = breaker.z + breaker.dz * breaker.front * 0.2
    boat.worldToLocal(point.set(x, 0, z))
    if (Math.abs(point.x) > 44 || Math.abs(point.z) > 37 || seenHeight(x, z) < UNDERSIDE + ship.heave.value - 1.5) return 0
    for (let i = 0; i < 500 * dt; i++) {
      point.set(x + (Math.random() - 0.5) * 24, UNDERSIDE - 0.6, z + (Math.random() - 0.5) * 24)
      velocity.set((Math.random() - 0.5) * 16, -3 * Math.random(), (Math.random() - 0.5) * 16)
      spray.emit(point, velocity, 3, Math.random() < 0.6 ? 'sheet' : 'mist', 4)
    }
    return 1
  }

  function work(t, dt) {
    const turning = t * 0.05
    platform.cranes.forEach(({ top, line }, i) => {
      top.rotation.y = [Math.PI - 0.5, 0.6][i] + [0.5, 0.35][i] * Math.sin(turning * [1, 0.8][i] + i * 2)
      const swing = 0.03 + 0.10 * smoothstep(weather.force, 4, 12)
      line.rotation.set(swing * Math.sin(t * 0.62 + i) - ship.roll.value, 0, swing * Math.sin(t * 0.55 + 2 * i) - ship.pitch.value)
    })
    platform.block.position.y = 58 + 10 * Math.sin(t * 0.07)
    const gloom = Math.max(1 - weather.fair, squall.value)
    worn.uLit.value = damp(worn.uLit.value, lerp(0.12, 1, gloom), 1, dt)
    worn.uWet.value = damp(worn.uWet.value, rainfall(), rainfall() > worn.uWet.value ? 0.6 : 0.03, dt)
    burning.uTime.value = t
    const gust = 1 + 0.25 * ship.gust, long = 13 + 0.12 * weather.wind
    burning.uBlown.value.set((WIND.x * weather.wind - drift.x) * 0.13 * gust, 1.6, (WIND.y * weather.wind - drift.y) * 0.13 * gust).normalize().multiplyScalar(long)
  }

  return {
    ship, washed, root: boat, model, aboardWater,
    get slam() { return slam },
    async load() {
      platform = buildPlatform(paintedSteel())
      model.add(platform.group)
      const flame = createFlame(burning), lamps = createLamps(platform.lamps, lighting)
      flame.position.copy(FLARE)
      model.add(flame, lamps)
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
      sounder(camera)
    },
    advance(t, dt, helm, throttle) {
      ship.step(t, dt, helm, throttle)
      const pull = velocity.set(WIND.x * 0.09 * weather.wind - drift.x, 0, WIND.y * 0.09 * weather.wind - drift.y)
      washed.uSet.value.set(pull.x, pull.z)
      ship.legs.forEach((leg, i) => washed.uLeg.value[i].set(leg.x, leg.z, leg.radius, leg.churn))
      work(t, dt)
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
