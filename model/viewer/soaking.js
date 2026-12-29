import * as THREE from 'three'
import { seenHeight } from './sea.js'

const STATIONS = 40, SIDES = [-1, 1], DRAINS = 0.55, DRYING = 0.10

/** follows how high the sea stands against each side of a hull, and how far up it is still wet, in the ship's own frame */
export function createSoaking(worn, { stern, length, breadth, low, high }) {
  const levels = new Float32Array(4 * STATIONS * 2), map = new THREE.DataTexture(levels, STATIONS, 2, THREE.RGBAFormat, THREE.FloatType), at = new THREE.Vector3()
  Object.assign(map, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter })
  worn.uSoaking.value = map
  worn.uSoakedAlong.value.set(stern, length)
  let fresh = true
  return {
    forget() { fresh = true },
    update(model, dt) {
      const up = Math.max(model.matrixWorld.elements[5], 0.3)
      SIDES.forEach((side, row) => {
        for (let i = 0; i < STATIONS; i++) {
          const o = 4 * (row * STATIONS + i), x = stern + length * i / (STATIONS - 1)
          let level = fresh ? 0 : levels[o]
          for (let pass = 0; pass < 3; pass++) {
            model.localToWorld(at.set(x, level, side * breadth(x, level)))
            level = THREE.MathUtils.clamp(level + (seenHeight(at.x, at.z) - at.y) / up, low, high)
          }
          const wet = fresh ? level : Math.max(levels[o + 1] - (DRYING + DRAINS * Math.max(levels[o + 1] - level, 0) * 0.25) * dt, level)
          levels[o] = level
          levels[o + 1] = wet
        }
      })
      fresh = false
      map.needsUpdate = true
    },
  }
}

export const SOAKING_GLSL = /* glsl */`
  uniform highp sampler2D uSoaking;
  uniform vec2 uSoakedAlong;
  vec2 soaking_(vec3 at) {
    float along = clamp((at.x - uSoakedAlong.x) / uSoakedAlong.y, 0.0, 1.0) * ${(STATIONS - 1).toFixed(1)}, from = min(floor(along), ${(STATIONS - 2).toFixed(1)});
    int side = at.z > 0.0 ? 1 : 0;
    return mix(texelFetch(uSoaking, ivec2(int(from), side), 0).rg, texelFetch(uSoaking, ivec2(int(from) + 1, side), 0).rg, along - from);
  }`
