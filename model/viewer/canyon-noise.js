import * as THREE from 'three'
import { chance } from './land-noise.js'

function grains() {
  const random = chance(77), map = new THREE.Data3DTexture(Uint8Array.from({ length: 32 ** 3 }, () => 256 * random()), 32, 32, 32)
  return Object.assign(map, { format: THREE.RedFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, wrapR: THREE.RepeatWrapping, unpackAlignment: 1, needsUpdate: true })
}
export const NOISE = { uNoise: { value: grains() } }
export const ROCK_GLSL = `
  uniform highp sampler3D uNoise;
  float n_(vec3 p) { vec3 i = floor(p), f = fract(p); return texture(uNoise, (i + f * f * (3.0 - 2.0 * f) + 0.5) / 32.0).r; }
  float f_(vec3 p) { return 0.5 * n_(p) + 0.25 * n_(p * 2.1) + 0.125 * n_(p * 4.3) + 0.0625 * n_(p * 8.7); }`
