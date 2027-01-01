import * as THREE from 'three'
import { haze } from './sea.js'
import { NOISE_GLSL } from './swamp-sky.js'

export const AIR = { colour: [0.66, 0.74, 0.82], clear: 1150 }

const SKY = /* glsl */`
  uniform vec3 uSunward;
  uniform float uTime;
  varying vec3 vToward;
  ${NOISE_GLSL}
  float heaps_(vec2 p) { float s = 0.0, a = 0.55; for (int i = 0; i < 6; i++) { s += a * smooth_(p); p = mat2(1.62, 1.18, -1.18, 1.62) * p + 9.7; a *= 0.48; } return s; }
  vec3 skyToward(vec3 d) {
    float h = max(d.y, 0.0), near = max(dot(d, uSunward), 0.0), level = max(dot(normalize(d.xz + 1e-5), normalize(uSunward.xz)), 0.0);
    vec3 low = vec3(${AIR.colour.map(v => v.toFixed(3)).join(', ')}) + vec3(0.20, 0.15, 0.07) * pow(level, 4.0), c = mix(low, vec3(0.115, 0.285, 0.66), 1.0 - exp(-h * 3.1));
    c += vec3(1.0, 0.86, 0.66) * (0.20 * pow(near, 7.0) + 0.7 * pow(near, 70.0));
    float above = smoothstep(0.03, 0.20, h);
    if (above > 0.0) {
      vec2 at = d.xz / (h + 0.10) * 0.95 + uTime * vec2(0.0016, 0.0007);
      float heap = heaps_(at), lit = heaps_(at + normalize(uSunward.xz) * 0.10), body = smoothstep(0.545, 0.70, heap);
      vec3 cloud = mix(vec3(0.66, 0.70, 0.77), vec3(1.10, 1.06, 0.99), clamp(0.62 + 3.4 * (heap - lit), 0.0, 1.0)) * (1.0 + 0.35 * pow(near, 6.0));
      c = mix(c, cloud, body * above * 0.94);
      float wisps = smooth_(at * vec2(0.8, 3.4) + 3.0 * smooth_(at * 0.7)) * smooth_(at * 0.45 + 21.0);
      c = mix(c, vec3(0.97, 0.97, 0.98), 0.30 * smoothstep(0.30, 0.75, wisps) * above * (1.0 - body));
    }
    return c;
  }`

export function createSky(SUNWARD) {
  const uniforms = { uSunward: { value: SUNWARD }, uTime: { value: 60 }, uDisc: { value: 1 } }
  const dome = new THREE.Mesh(new THREE.SphereGeometry(900, 48, 24), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, uniforms,
    vertexShader: 'varying vec3 vToward;\nvoid main() { vToward = position; gl_Position = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position, 1.0); gl_Position.z = gl_Position.w * 0.99999; }',
    fragmentShader: `${SKY}\nuniform float uDisc;\nvoid main() { vec3 d = normalize(vToward); gl_FragColor = vec4(skyToward(d) + uDisc * vec3(1.0, 0.92, 0.78) * 34.0 * smoothstep(0.99988, 0.99996, dot(d, uSunward)), 1.0);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}`,
  }))
  Object.assign(dome, { frustumCulled: false, renderOrder: -10 })
  haze.hazeAir.value.set([...AIR.colour, AIR.clear])
  const level = Math.hypot(SUNWARD.x, SUNWARD.z)
  haze.hazeSun.value.set([SUNWARD.x / level, SUNWARD.z / level, 0.35])
  return { dome, uniforms }
}

/** the light from all round: the sky over warm roofs and green water */
/** what little is lit by more than the sky: the ground `below`, and what stands round about, which hides `hides` of the sky */
const CANALS = { below: [0.10, 0.13, 0.105], about: [0.26, 0.18, 0.125], hides: 0.52 }
export function surroundings(renderer, sky, { below, about, hides } = CANALS) {
  const scene = new THREE.Scene(), maker = new THREE.PMREMGenerator(renderer), town = new THREE.Mesh(new THREE.SphereGeometry(100, 32, 16), new THREE.ShaderMaterial({
    side: THREE.BackSide, transparent: true, vertexShader: 'varying vec3 vAt;\nvoid main() { vAt = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    uniforms: { uBelow: { value: new THREE.Vector3(...below) }, uAbout: { value: new THREE.Vector3(...about) }, uHides: { value: hides } },
    fragmentShader: 'varying vec3 vAt;\nuniform vec3 uBelow, uAbout;\nuniform float uHides;\nvoid main() { float h = normalize(vAt).y; gl_FragColor = vec4(mix(uBelow, uAbout, smoothstep(-0.25, 0.02, h)), 1.0 - (1.0 - uHides) * smoothstep(0.03, 0.30, h)) * vec4(mix(vec3(1.0), vec3(1.35, 1.75, 2.05), smoothstep(0.10, 0.45, h)), 1.0); }',
  }))
  sky.uniforms.uDisc.value = 0
  scene.add(sky.dome, town)
  const { texture } = maker.fromScene(scene, 0.02, 1, 1000)
  sky.uniforms.uDisc.value = 1
  return texture
}
