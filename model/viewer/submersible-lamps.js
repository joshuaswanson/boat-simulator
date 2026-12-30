import * as THREE from 'three'
import { EYE, LAMPS } from './submersible-plan.js'

const WARM = new THREE.Color(1, 0.965, 0.90), LONG = 8
const vec3 = v => `vec3(${v.map(x => x.toFixed(4)).join(', ')})`
export const lit = { uToShip: { value: new THREE.Matrix4() }, uBeam: { value: 0 } }

export const LAMPLIGHT_GLSL = /* glsl */`
  uniform float uBeam;
  float fromHelm(vec3 at) { return length(at - ${vec3([EYE.x, EYE.y, EYE.z])}); }
  vec3 lamplight(vec3 at, vec3 facing, float through) {
    if (uBeam < 0.001) return vec3(0.0);
    vec3 lamps[${LAMPS.length}] = vec3[](${LAMPS.map(({ at }) => vec3(at)).join(', ')}), aims[${LAMPS.length}] = vec3[](${LAMPS.map(({ aim }) => `normalize(${vec3(aim)})`).join(', ')});
    vec3 sum = vec3(0.0);
    for (int i = 0; i < ${LAMPS.length}; i++) {
      vec3 to = lamps[i] - at;
      float far = length(to), cone = dot(-to / far, aims[i]);
      float beam = 0.07 + 0.30 * smoothstep(-0.3, 0.7, cone) + 1.3 * pow(smoothstep(0.55, 1.0, cone), 1.6);
      sum += beam * mix(max(dot(facing, to / far), 0.0), 0.6, through) / (4.5 + far * far) * exp(-far * vec3(0.085, 0.028, 0.020));
    }
    return sum * uBeam * 9.5 * ${vec3(WARM.toArray())};
  }`

export const SPECKLE_GLSL = /* glsl */`
  float chance(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
  float chance3(vec3 p) { p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
  float cloud(vec2 p) { vec2 i = floor(p), f = p - i; f *= f * (3.0 - 2.0 * f); return mix(mix(chance(i), chance(i + vec2(1.0, 0.0)), f.x), mix(chance(i + vec2(0.0, 1.0)), chance(i + 1.0), f.x), f.y); }
  float lump(vec3 p) {
    vec3 i = floor(p), f = p - i;
    f *= f * (3.0 - 2.0 * f);
    vec2 e = vec2(0.0, 1.0);
    return mix(mix(mix(chance3(i), chance3(i + e.yxx), f.x), mix(chance3(i + e.xyx), chance3(i + e.yyx), f.x), f.y), mix(mix(chance3(i + e.xxy), chance3(i + e.yxy), f.x), mix(chance3(i + e.xyy), chance3(i + 1.0), f.x), f.y), f.z);
  }`

export function createBeams() {
  const cone = new THREE.ConeGeometry(1.9, LONG, 36, 1, true).translate(0, -LONG / 2, 0).rotateZ(Math.PI / 2), group = new THREE.Group(), along = new THREE.Vector3(1, 0, 0)
  const material = new THREE.ShaderMaterial({
    uniforms: lit, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    vertexShader: 'varying float vOut; varying vec3 vN, vV; void main() { vec4 p = modelViewMatrix * vec4(position, 1.0); vOut = position.x; vN = normalMatrix * normal; vV = -p.xyz; gl_Position = projectionMatrix * p; }',
    fragmentShader: `uniform float uBeam; varying float vOut; varying vec3 vN, vV; void main() { float edge = abs(dot(normalize(vN), normalize(vV))), out_ = clamp(vOut / ${LONG.toFixed(1)}, 0.0, 1.0); gl_FragColor = vec4(vec3(0.60, 0.82, 0.84) * uBeam * 0.050 * edge * edge * pow(1.0 - out_, 2.2) * smoothstep(0.0, 0.02, out_) * smoothstep(0.4, 3.0, length(vV)), 1.0); }`,
  })
  for (const { at, aim } of LAMPS) {
    const beam = new THREE.Mesh(cone, material)
    beam.position.set(...at)
    beam.quaternion.setFromUnitVectors(along, new THREE.Vector3(...aim).normalize())
    beam.renderOrder = 2
    beam.userData.slight = true
    group.add(beam)
  }
  return group
}
