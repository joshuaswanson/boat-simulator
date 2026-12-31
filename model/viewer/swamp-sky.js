import * as THREE from 'three'
import { haze } from './sea.js'

export const SUNWARD = new THREE.Vector3(0.80, 0.46, -0.38).normalize()
export const AIR = { colour: [0.60, 0.63, 0.56], clear: 260 }

export const NOISE_GLSL = /* glsl */`
  float hash_(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
  float smooth_(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash_(i), hash_(i + vec2(1, 0)), f.x), mix(hash_(i + vec2(0, 1)), hash_(i + vec2(1, 1)), f.x), f.y); }
  float cloudy_(vec2 p) { float s = 0.0, a = 0.5; for (int i = 0; i < 5; i++) { s += a * smooth_(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p + 7.1; a *= 0.5; } return s; }`

const SKY = /* glsl */`
  uniform vec3 uSunward, uAir;
  uniform float uTime;
  varying vec3 vToward;
  ${NOISE_GLSL}
  vec3 skyToward(vec3 d) {
    float h = max(d.y, 0.0), near = max(dot(d, uSunward), 0.0), level = max(dot(normalize(d.xz + 1e-5), normalize(uSunward.xz)), 0.0);
    vec3 low = uAir + vec3(0.34, 0.32, 0.27) * 0.55 * pow(level, 5.0), c = mix(low, vec3(0.16, 0.33, 0.62), 1.0 - exp(-h * 2.6));
    c += vec3(1.0, 0.80, 0.52) * (0.34 * pow(near, 8.0) + 0.9 * pow(near, 90.0));
    vec2 at = d.xz / (h + 0.16) * 1.25 + uTime * 0.0012;
    float wisps = cloudy_(at + 0.9 * cloudy_(at * 0.6)), veil = smoothstep(0.46, 0.80, wisps) * smoothstep(0.02, 0.28, h);
    c = mix(c, vec3(0.98, 0.95, 0.88) * (0.85 + 0.5 * pow(near, 3.0)), 0.78 * veil);
    return c;
  }`

export function createSwampSky() {
  const uniforms = { uSunward: { value: SUNWARD }, uAir: { value: new THREE.Vector3(...AIR.colour) }, uTime: { value: 0 }, uDisc: { value: 1 }, uWashed: { value: 0 } }
  const dome = new THREE.Mesh(new THREE.SphereGeometry(900, 48, 24), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, uniforms,
    vertexShader: 'varying vec3 vToward;\nvoid main() { vToward = position; gl_Position = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position, 1.0); gl_Position.z = gl_Position.w * 0.99999; }',
    fragmentShader: `${SKY}\nuniform float uDisc, uWashed;\nvoid main() { vec3 d = normalize(vToward), c = skyToward(d); gl_FragColor = vec4(mix(c, vec3(1.0, 0.97, 0.86) * dot(c, vec3(0.3, 0.5, 0.2)), uWashed) + uDisc * vec3(40.0, 32.0, 20.0) * smoothstep(0.99990, 0.99997, dot(d, uSunward)), 1.0); }`,
  }))
  Object.assign(dome, { frustumCulled: false, renderOrder: -10 })
  haze.hazeAir.value.set([...AIR.colour, AIR.clear])
  const level = Math.hypot(SUNWARD.x, SUNWARD.z)
  haze.hazeSun.value.set([SUNWARD.x / level, SUNWARD.z / level, 0.55])
  return { dome, uniforms }
}

/** the light that reaches the swamp from all round: the sky above and green banks below */
export function surroundings(renderer, sky) {
  sky.uniforms.uWashed.value = 0.62
  const scene = new THREE.Scene(), maker = new THREE.PMREMGenerator(renderer), banks = new THREE.Mesh(new THREE.SphereGeometry(100, 32, 16), new THREE.ShaderMaterial({
    side: THREE.BackSide, transparent: true,
    vertexShader: 'varying vec3 vAt;\nvoid main() { vAt = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'varying vec3 vAt;\nvoid main() { float h = normalize(vAt).y; gl_FragColor = vec4(mix(vec3(0.030, 0.034, 0.016), vec3(0.085, 0.115, 0.045), smoothstep(-0.15, 0.30, h)), 1.0 - smoothstep(0.22, 0.52, h)); }',
  }))
  sky.uniforms.uDisc.value = 0
  scene.add(sky.dome, banks)
  const { texture } = maker.fromScene(scene, 0.02, 1, 1000)
  sky.uniforms.uDisc.value = 1
  sky.uniforms.uWashed.value = 0
  return texture
}
