import * as THREE from 'three'
import { carried, origin } from './sea.js'

const MOST = 4096, ACROSS = 64, FLAT = 1e4
const planes = new THREE.DataTexture(new Float32Array(MOST * 8), 2 * ACROSS, MOST / ACROSS, THREE.RGBAFormat, THREE.FloatType)
planes.needsUpdate = true

/** every floe is one stiff plate: it rises, tilts and drifts as a whole with the water averaged over its area */
export const floes = { count: 0, x: new Float32Array(MOST), z: new Float32Array(MOST), radius: new Float32Array(MOST), uPlanes: { value: planes } }

export function addFloe(x, z, area, endless) {
  const i = Math.min(floes.count, MOST - 1)
  floes.x[i] = x
  floes.z[i] = z
  floes.radius[i] = endless ? FLAT : Math.sqrt(area / Math.PI)
  floes.count = i + 1
  return i
}

const lifted = { y: 0, slopeX: 0, slopeZ: 0, dx: 0, dz: 0 }
export function floatFloes(period) {
  const { data } = planes.image, nearest = v => v - period * Math.round(v / period)
  for (let i = 0; i < floes.count; i++) {
    const x = nearest(floes.x[i] - origin.x), z = nearest(floes.z[i] - origin.y), o = 8 * i
    carried(x, z, floes.radius[i], lifted)
    data[o] = x
    data[o + 1] = z
    data[o + 2] = lifted.y
    data[o + 4] = lifted.slopeX
    data[o + 5] = lifted.slopeZ
    data[o + 6] = lifted.dx
    data[o + 7] = lifted.dz
  }
  planes.needsUpdate = true
}

export const floeGlsl = period => /* glsl */`
  uniform sampler2D uPlanes;
  vec4 floeSpan(int id, int part) { return texelFetch(uPlanes, ivec2(2 * (id % ${ACROSS}) + part, id / ${ACROSS}), 0); }
  float floeHeight(int id, vec2 rest) {
    vec4 at = floeSpan(id, 0);
    vec2 d = rest - at.xy;
    d -= ${period.toFixed(1)} * floor(d / ${period.toFixed(1)} + 0.5);
    return at.z + dot(floeSpan(id, 1).xy, d);
  }
  float pliant(vec2 rest) { return smoothstep(380.0, 460.0, length(rest)); }`
