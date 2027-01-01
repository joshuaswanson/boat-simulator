import * as THREE from 'three'
import { bedAt, centre, currentAt, datum, surfaceAt } from './canyon-land.js'

const { smoothstep } = THREE.MathUtils, flow = new THREE.Vector2(), at = new THREE.Vector3(), goes = new THREE.Vector3()
/** how violently the water is thrown about at a place, from 0 in a pool to 1 in a hole */
export function tumultAt(x, z) {
  currentAt(x, z, flow)
  const fast = flow.length(), deep = Math.max(surfaceAt(x, z) - bedAt(x, z), 0.1), e = 0.6, rises = fast < 0.3 ? 0 : (surfaceAt(x + e * flow.x / fast, z + e * flow.y / fast) - surfaceAt(x - e * flow.x / fast, z - e * flow.y / fast)) / (2 * e)
  return Math.min(smoothstep(fast / Math.sqrt(9.81 * deep), 0.6, 1.5) * smoothstep(fast, 1.5, 4) + 2.5 * Math.max(rises, 0) * smoothstep(fast, 0.8, 2.5), 1)
}

const TRIES = 2600, REACH = 42
/** the water throws itself up where it breaks */
export function createSplashes({ spray, drift }) {
  let owed = 0
  return {
    update(dt, here) {
      for (owed = Math.min(owed + TRIES * dt, 120); owed > 1; owed--) {
        const x = here.x + REACH * (2 * Math.random() - 1), z = centre(x) + 30 * (Math.random() - 0.5), wild = tumultAt(x, z)
        if (wild < 0.3 || Math.random() > wild * wild) continue
        const up = (0.5 + 2.6 * Math.random() ** 2) * wild, k = Math.random()
        at.set(x - here.x, surfaceAt(x, z) - datum(here.x) + 0.05, z - here.y)
        goes.set(0.75 * flow.x + 0.8 * (Math.random() - 0.5) - drift.x, up, 0.75 * flow.y + 0.8 * (Math.random() - 0.5) - drift.y)
        spray.emit(at, goes, 0.5, k < 0.80 ? 'drop' : k < 0.93 ? 'sheet' : 'mist', k < 0.80 ? 0.35 + 0.5 * Math.random() : 0.35 + 0.4 * Math.random())
      }
    },
  }
}
