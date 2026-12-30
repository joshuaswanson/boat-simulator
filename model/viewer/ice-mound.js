import * as THREE from 'three'
import { CELLS, ICE_GLSL, ice } from './ice-field.js'
import { BORNE_GLSL, FREEBOARD, NOISE_GLSL, wavesGlsl } from './ice-sheet.js'
import { STEM, breadth } from './icebreaker-plan.js'
import { origin } from './sea.js'

const ALONG = 220, OUTWARD = 26, UNDER_THE_PLATING = 2.2, FROM = 8, WATERLINE = 0.3

const LAID = /* glsl */`
  vec2 face = turned(facing), foot = uMoored.xy + turned(position.xz);
  float reach_ = uHeap.y * (0.62 + 0.75 * drift_((foot + face * 3.0) * 0.21) + 0.30 * drift_((foot + face * 3.0) * 0.8 + 5.0)), stretch = reach_ + ${UNDER_THE_PLATING.toFixed(1)}, clear_ = position.y * stretch - ${UNDER_THE_PLATING.toFixed(1)};
  vec2 lying = foot + face * clear_, along_ = vec2(-face.y, face.x);
  float out_ = max(clear_, 0.0) / reach_, tall = heaped(lying, out_);`

/** where the stem meets the water */
export const FOREFOOT = (() => { let x = STEM; while (breadth(x, WATERLINE) < 0.4) x -= 0.1; return x })()

/** evenly spaced places round the bow, from one shoulder to the other, each with the way the plating faces */
function roundTheBow() {
  const half = []
  for (let x = FROM; x < FOREFOOT; x += 0.1) half.push([x, breadth(x, WATERLINE)])
  half.push([FOREFOOT + 0.3, 0])
  const path = [...half.map(([x, z]) => [x, -z]), ...half.slice(0, -1).reverse()], run = [0]
  for (let i = 1; i < path.length; i++) run.push(run[i - 1] + Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1]))
  const at = far => {
    let i = 1
    while (i < path.length - 1 && run[i] < far) i++
    const f = THREE.MathUtils.clamp((far - run[i - 1]) / (run[i] - run[i - 1]), 0, 1)
    return [0, 1].map(k => THREE.MathUtils.lerp(path[i - 1][k], path[i][k], f))
  }
  const whole = run.at(-1)
  return Array.from({ length: ALONG }, (_, k) => {
    const far = whole * k / (ALONG - 1), [x, z] = at(far), a = at(Math.max(far - 3, 0)), b = at(Math.min(far + 3, whole)), long = Math.hypot(b[0] - a[0], b[1] - a[1])
    return { x, z, nx: (b[1] - a[1]) / long, nz: -(b[0] - a[0]) / long, full: THREE.MathUtils.smoothstep(x, FROM + 3, 46) }
  })
}

/** the bank of crushed ice and snow packed against the bow */
export function createIceMound(ship) {
  const places = roundTheBow(), position = [], facing = [], full = [], index = []
  places.forEach(({ x, z, nx, nz, full: f }, k) => {
    for (let j = 0; j < OUTWARD; j++) {
      position.push(x, j / (OUTWARD - 1), z)
      facing.push(nx, nz)
      full.push(f)
      if (k && j) { const a = k * OUTWARD + j; index.push(a, a - OUTWARD, a - 1, a - 1, a - OUTWARD, a - OUTWARD - 1) }
    }
  })
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3))
  geometry.setAttribute('facing', new THREE.Float32BufferAttribute(facing, 2))
  geometry.setAttribute('full', new THREE.Float32BufferAttribute(full, 1))
  geometry.setIndex(index)
  const uniforms = { uHeap: { value: new THREE.Vector2() }, uMoored: { value: new THREE.Vector4() } }
  const mesh = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ roughness: 0.9 }))
  mesh.frustumCulled = false
  mesh.receiveShadow = true

  function finish(sea) {
    const heap = (shader, onlyDepth) => {
      Object.assign(shader.uniforms, ice, uniforms)
      for (const name of ['uWave', 'uPhase', 'uSteepness', 'uRolling', 'uBreaker', 'uBreakerSize', 'uDrift']) shader.uniforms[name] = sea[name]
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', /* glsl */`#include <common>
          ${wavesGlsl(sea)}
          ${NOISE_GLSL}
          attribute vec2 facing;
          attribute float full;
          uniform vec2 uDrift, uHeap;
          uniform vec4 uMoored;
          ${ICE_GLSL}${BORNE_GLSL}
          varying vec2 vLying;
          vec2 turned(vec2 v) { return vec2(v.x * uMoored.z + v.y * uMoored.w, v.y * uMoored.z - v.x * uMoored.w); }
          float heaped(vec2 at, float out_) {
            float lump = drift_(at * 0.33) * 0.9 + (1.0 - abs(2.0 * drift_(at * 0.8 + 9.0) - 1.0)) * 0.55 + drift_(at * 2.1) * 0.28;
            float slope = pow(max(1.0 - out_, 0.0), 1.25);
            return uHeap.x * full * slope * (0.50 + 0.42 * lump) + 0.28 * lump * full * smoothstep(1.0, 0.7, out_) * min(uHeap.x, 1.0) - 0.30 * smoothstep(0.72, 1.0, out_) - 0.5 * (1.0 - smoothstep(0.0, 0.25, full));
          }`)
        .replace('#include <beginnormal_vertex>', /* glsl */`
          ${LAID}
          float steep = (heaped(lying + face * 0.3, max(clear_ + 0.3, 0.0) / reach_) - tall) / 0.3, rolling_ = (heaped(lying + along_ * 0.3, out_) - tall) / 0.3;
          vec2 grade = clamp(face * steep + along_ * rolling_, -2.5, 2.5);
          vec3 objectNormal = normalize(vec3(-grade.x, 1.0, -grade.y));`)
        .replace('#include <begin_vertex>', /* glsl */`${onlyDepth ? LAID : ''}
          vec2 leaning;
          vLying = lying;
          vec3 transformed = borne(lying - uDrift, cellAt(lying) & ${CELLS - 1}, true, leaning);
          transformed.y += mix(-0.9, ${FREEBOARD.toFixed(2)}, smoothstep(0.0, 1.2, uHeap.x)) + tall;`)
    }
    mesh.customDepthMaterial = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide })
    mesh.customDepthMaterial.onBeforeCompile = shader => heap(shader, true)
    mesh.material.onBeforeCompile = shader => {
      heap(shader, false)
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', `#include <common>\nvarying vec2 vLying;\n${NOISE_GLSL}
          float crumbs(vec2 p) { return drift_(p * 2.3) * 0.5 + drift_(p * 5.9 + 3.0) * 0.3 + drift_(p * 14.0) * 0.14; }`)
        .replace('#include <color_fragment>', /* glsl */`
          float near_ = 1.0 - smoothstep(30.0, 140.0, length(vViewPosition)), crumb_ = crumbs(vLying);
          diffuseColor.rgb = mix(vec3(0.62, 0.74, 0.80), vec3(0.82, 0.86, 0.90), smoothstep(0.18, 0.44, crumb_)) * (0.90 + 0.14 * drift_(vLying * 0.7));`)
        .replace('#include <normal_fragment_maps>', /* glsl */`
          vec2 dent_ = vec2(crumbs(vLying + vec2(0.06, 0.0)), crumbs(vLying + vec2(0.0, 0.06))) - crumb_;
          normal = normalize(normal - mat3(viewMatrix) * vec3(dent_.x, 0.0, dent_.y) * 3.4 * near_);`)
    }
  }

  return {
    mesh, finish,
    /** stays where it was shoved to once the ship draws back from it */
    advance(height, spread, pushed) {
      uniforms.uHeap.value.set(height, spread)
      if (pushed) uniforms.uMoored.value.set(origin.x, origin.y, Math.cos(ship.heading), Math.sin(ship.heading))
      mesh.visible = height > 0.08
    },
  }
}
