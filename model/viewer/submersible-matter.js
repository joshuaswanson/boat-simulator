import * as THREE from 'three'
import { EYE } from './submersible-plan.js'
import { LAMPLIGHT_GLSL, SPECKLE_GLSL, lit } from './submersible-lamps.js'

const CLEAR = 0.030
export const random = seed => () => {
  seed = (seed + 0x6D2B79F5) | 0
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}

export const OF_THE_DEEP = /* glsl */`
  vec3 seenThrough_(vec3 colour, float far) { return colour * exp(-far * vec3(0.080, 0.026, 0.019)) * exp(-pow(far * ${CLEAR.toFixed(3)}, 2.0)); }`
export const ENDING = '#include <tonemapping_fragment>\n#include <colorspace_fragment>'
const varyings = 'varying vec3 vAt, vN, vOwn; varying float vFar;'
const placed = /* glsl */`
  uniform mat4 uToShip;
  ${varyings}
  float cowering(vec3 root) { return max(1.0 - (1.0 - smoothstep(0.0, 0.55, max(abs(root.x - 0.2) - 4.1, abs(root.z) - 1.3))) * smoothstep(-3.0, -2.45, root.y), 0.02); }
  void place(vec4 world, vec3 facing) {
    vAt = (uToShip * world).xyz;
    vN = mat3(uToShip) * facing;
    vec4 seen = viewMatrix * world;
    vFar = length(vAt - vec3(${[EYE.x, EYE.y, EYE.z].map(v => v.toFixed(3)).join(', ')}));
    gl_Position = projectionMatrix * seen;
  }`
export const solid = (vertexShader, fragmentShader, uniforms = {}) => new THREE.ShaderMaterial({ uniforms: { ...lit, ...uniforms }, vertexShader: `${placed}\n${vertexShader}`, fragmentShader: `uniform mat4 uToShip;\n${varyings}\n${SPECKLE_GLSL}\n${LAMPLIGHT_GLSL}\n${OF_THE_DEEP}\n${fragmentShader}` })

export const CRUST_GLSL = /* glsl */`
  uniform sampler2D uCrust;
  vec4 wrapped(vec3 p, vec3 share) {
    vec3 a = texture2D(uCrust, p.zy).rgb, b = texture2D(uCrust, p.xz + 0.37).rgb, c = texture2D(uCrust, p.xy + 0.71).rgb;
    a.xy = a.xy * 2.0 - 1.0; b.xy = b.xy * 2.0 - 1.0; c.xy = c.xy * 2.0 - 1.0;
    return vec4(vec3(0.0, a.y, a.x) * share.x + vec3(b.x, 0.0, b.y) * share.y + vec3(c.xy, 0.0) * share.z, dot(vec3(a.z, b.z, c.z), share));
  }`
