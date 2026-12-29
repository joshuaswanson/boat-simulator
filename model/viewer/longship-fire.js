import * as THREE from 'three'
import { FIRES } from './longship/gear.js'
import { worn } from './longship-skin.js'
import { seenHeight, weather, hazed } from './sea.js'

const { damp, smoothstep } = THREE.MathUtils
const TONGUES = 4, EMBERS = 16, BLOWN_OUT = [8.6, 10.4]

const COMMON = /* glsl */`
  uniform float uTime;
  uniform vec3 uUpward, uBlown;
  uniform float uBurning[${FIRES.length}];
  attribute vec3 hearth;
  attribute vec4 kind;
  varying vec2 vAt;
  varying float vSeed, vStrength;`

const flames = uniforms => hazed(new THREE.ShaderMaterial({
  uniforms, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
  vertexShader: /* glsl */`
    ${COMMON}
    void main() {
      vStrength = uBurning[int(kind.x)];
      vSeed = kind.y;
      vAt = vec2(position.x * 2.0, position.y);
      float sway = sin(uTime * 5.3 + kind.y * 40.0) * 0.06, tall = kind.w * (0.55 + 0.45 * vStrength) * (0.9 + 0.14 * sin(uTime * 9.1 + kind.y * 61.0));
      vec3 lean = uUpward + uBlown * (0.35 + position.y) * 0.8, at = hearth - uUpward * 0.10 + lean * position.y * tall;
      vec4 world = modelMatrix * vec4(at, 1.0);
      vec3 rises = normalize(mat3(modelMatrix) * lean), aside = normalize(cross(rises, cameraPosition - world.xyz));
      world.xyz += aside * (position.x * kind.z * (0.6 + 0.4 * vStrength) + sway * position.y) * step(0.01, vStrength);
      gl_Position = projectionMatrix * viewMatrix * world;
    }`,
  fragmentShader: /* glsl */`
    uniform float uTime;
    varying vec2 vAt;
    varying float vSeed, vStrength;
    float chance_(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
    float drift_(vec2 p) { vec2 i = floor(p), f = p - i; f *= f * (3.0 - 2.0 * f); return mix(mix(chance_(i), chance_(i + vec2(1.0, 0.0)), f.x), mix(chance_(i + vec2(0.0, 1.0)), chance_(i + 1.0), f.x), f.y); }
    void main() {
      float v = vAt.y, run = uTime * 2.1 + vSeed * 17.0;
      float curl = (drift_(vec2(vAt.x * 1.6 + vSeed * 9.0, v * 2.4 - run)) - 0.5) * 1.3 + (drift_(vec2(vAt.x * 4.0 - vSeed * 5.0, v * 5.5 - run * 1.9)) - 0.5) * 0.55;
      float u = vAt.x + curl * v * 0.9, wide = 0.80 * pow(max(1.0 - v, 0.0), 0.62) * smoothstep(-0.16, 0.20, v);
      float body = 1.0 - abs(u) / max(wide, 0.01), licks = drift_(vec2(u * 3.2 + vSeed * 31.0, v * 3.4 - run * 1.6)) * 0.65 + drift_(vec2(u * 7.0, v * 8.0 - run * 2.6)) * 0.35;
      float heat = body - v * 1.15 * licks - 0.22 * licks, seen = smoothstep(0.0, 0.22, heat) * vStrength * (1.0 - smoothstep(0.82, 1.0, v));
      if (seen < 0.004) discard;
      vec3 c = mix(vec3(0.75, 0.07, 0.004), vec3(1.25, 0.34, 0.016), smoothstep(0.02, 0.32, heat));
      c = mix(c, vec3(1.9, 1.05, 0.20), smoothstep(0.30, 0.72, heat) * (1.0 - 0.6 * v));
      gl_FragColor = vec4(c, 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      gl_FragColor = vec4(gl_FragColor.rgb * seen, seen * (0.45 + 0.40 * smoothstep(0.05, 0.5, heat)));
    }`,
}), 'glow')

const embers = uniforms => hazed(new THREE.ShaderMaterial({
  uniforms, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
  vertexShader: /* glsl */`
    ${COMMON}
    void main() {
      float life = fract(uTime * kind.z + kind.y);
      vec3 path = hearth + uUpward * (0.1 + 1.7 * life) + uBlown * 2.6 * life * life + 0.16 * vec3(sin(life * 11.0 + kind.y * 50.0), 0.0, cos(life * 9.0 + kind.y * 70.0)) * (0.4 + life);
      vStrength = uBurning[int(kind.x)] * smoothstep(0.0, 0.08, life) * (1.0 - smoothstep(0.45, 1.0, life));
      vSeed = kind.y;
      vAt = position.xy * 2.0;
      vec4 seen = viewMatrix * modelMatrix * vec4(path, 1.0);
      seen.xy += position.xy * max(kind.w, 0.0011 * -seen.z);
      gl_Position = projectionMatrix * seen;
    }`,
  fragmentShader: /* glsl */`
    varying vec2 vAt;
    varying float vSeed, vStrength;
    void main() {
      float seen = (1.0 - smoothstep(0.25, 1.0, length(vAt))) * vStrength;
      if (seen < 0.01) discard;
      gl_FragColor = vec4(mix(vec3(1.2, 0.22, 0.01), vec3(1.6, 0.60, 0.06), vSeed), 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      gl_FragColor = vec4(gl_FragColor.rgb * seen, seen * 0.8);
    }`,
}), 'glow')

function many(low, rows, material) {
  const quad = new THREE.PlaneGeometry(1, 1, 1, rows).translate(0, low, 0), geometry = new THREE.InstancedBufferGeometry(), hearth = [], kind = []
  geometry.setIndex(quad.index).setAttribute('position', quad.attributes.position)
  return {
    add(at, ...rest) { hearth.push(...at); kind.push(...rest) },
    done() {
      geometry.setAttribute('hearth', new THREE.InstancedBufferAttribute(new Float32Array(hearth), 3))
      geometry.setAttribute('kind', new THREE.InstancedBufferAttribute(new Float32Array(kind), 4))
      geometry.instanceCount = kind.length / 4
      const mesh = new THREE.Mesh(geometry, material)
      Object.assign(mesh, { frustumCulled: false, renderOrder: 3 })
      return mesh
    },
  }
}

export function createFire() {
  const uniforms = { uTime: { value: 0 }, uUpward: { value: new THREE.Vector3(0, 1, 0) }, uBlown: { value: new THREE.Vector3() }, uBurning: { value: FIRES.map(() => 1) } }
  const group = new THREE.Group(), tongues = many(0.5, 8, flames(uniforms)), sparks = many(0, 1, embers(uniforms)), point = new THREE.Vector3()
  FIRES.forEach((at, i) => {
    for (let k = 0; k < TONGUES; k++) tongues.add(at, i, (i * 0.37 + k * 0.231) % 1, 0.40 + 0.08 * (k % 2), 1.02 - 0.16 * k)
    for (let k = 0; k < EMBERS; k++) sparks.add(at, i, (i * 0.17 + k * 0.6180) % 1, 0.32 + 0.25 * ((k * 0.377) % 1), 0.014 + 0.012 * ((k * 0.71) % 1))
  })
  group.add(tongues.done(), sparks.done())
  return {
    group,
    update(t, dt, ship, up, wind) {
      uniforms.uTime.value = t
      uniforms.uUpward.value.copy(up)
      const blows = Math.hypot(...wind)
      uniforms.uBlown.value.fromArray(wind).multiplyScalar(Math.min(0.055, 1.05 / Math.max(blows, 1)))
      FIRES.forEach((at, i) => {
        group.localToWorld(point.fromArray(at))
        const doused = ship.foundering || point.y < seenHeight(point.x, point.z) + 0.15, strength = doused ? 0 : 1 - smoothstep(weather.force, ...BLOWN_OUT), burning = uniforms.uBurning.value
        burning[i] = damp(burning[i], strength, strength < burning[i] ? 9 : 0.5, dt)
        worn.uFires.value[i].set(point.x, point.y + 0.25, point.z, burning[i] * (0.86 + 0.14 * Math.sin(t * 13 + i * 2.1) * Math.sin(t * 7.7 + i)))
      })
    },
  }
}
