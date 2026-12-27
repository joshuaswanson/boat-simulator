import * as THREE from 'three'
import { seenHeight } from './sea.js'

const REACH = 0.12

export function openWater(model) {
  const over = new THREE.Vector4()
  return {
    flow: { volume: 0, stir: 0 }, meshes: [],
    planeAt({ x, y, z }, _, out) {
      const sea = seenHeight(x, z)
      return out.set((seenHeight(x + REACH, z) - sea) / REACH, -1, (seenHeight(x, z + REACH) - sea) / REACH, sea - y)
    },
    depthOver(eye) { return THREE.MathUtils.clamp(this.planeAt(eye, model, over).w, -1, 9) },
  }
}
