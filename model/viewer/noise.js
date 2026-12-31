import * as THREE from 'three'

const SIDE = 512, CELLS = 64, COARSE = 8
/** Noise read from a picture which repeats without a seam: soft clouds with ever finer detail in red, and one plain layer in green. */
export function noiseMap() {
  let s = 91
  const random = () => { s = Math.imul(s ^ s >>> 15, 0x2C1B3C6D) + 0x6D2B79F5 | 0; return ((s ^ s >>> 14) >>> 0) / 4294967296 }
  const layer = cells => {
    const knots = Float32Array.from({ length: cells * cells }, random), out = new Float32Array(SIDE * SIDE)
    for (let y = 0, o = 0; y < SIDE; y++) for (let x = 0; x < SIDE; x++, o++) {
      const u = x / SIDE * cells, v = y / SIDE * cells, i = Math.floor(u), j = Math.floor(v), f = u - i, g = v - j, a = f * f * (3 - 2 * f), b = g * g * (3 - 2 * g), p = (i + 1) % cells, q = (j + 1) % cells
      out[o] = (knots[j * cells + i] * (1 - a) + knots[j * cells + p] * a) * (1 - b) + (knots[q * cells + i] * (1 - a) + knots[q * cells + p] * a) * b
    }
    return out
  }
  const bytes = new Uint8Array(4 * SIDE * SIDE), plain = layer(CELLS), heaps = new Float32Array(SIDE * SIDE)
  for (let cells = COARSE, share = 0.5; cells <= SIDE / 2; cells *= 2, share /= 2) layer(cells).forEach((v, o) => { heaps[o] += share * v })
  for (let o = 0; o < SIDE * SIDE; o++) bytes.set([255 * heaps[o], 255 * plain[o], 0, 255], 4 * o)
  return Object.assign(new THREE.DataTexture(bytes, SIDE, SIDE), { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true, anisotropy: 4, needsUpdate: true })
}
export const MAPPED_NOISE = /* glsl */`
  uniform sampler2D uNoise;
  float hash_(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
  float smooth_(vec2 p) { return texture2D(uNoise, p / ${CELLS}.0).g; }
  float cloudy_(vec2 p) { return texture2D(uNoise, p / ${COARSE}.0).r; }`
