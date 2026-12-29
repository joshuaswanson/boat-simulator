import * as THREE from 'three'
import { skin as painted } from './airboat-skin.js'

export const worn = { uDay: { value: null }, uLamps: { value: null }, uToShip: { value: new THREE.Matrix4() }, uLit: { value: 0 }, uWet: { value: 0 } }

const CHERRY = [0.50, 0.013, 0.010], WHITE = [0.74, 0.74, 0.72], CHROME = [0.76, 0.76, 0.76], STEEL = [0.55, 0.55, 0.54]
const LOOKS = {
  white: { tone: WHITE, roughness: 0.20 }, plume: { tone: WHITE, roughness: 0.28 }, beak: { tone: [0.80, 0.215, 0.012], roughness: 0.22 }, face: { tone: [0.011, 0.011, 0.012], roughness: 0.22 }, eye: { tone: [0.005, 0.005, 0.006], roughness: 0.04 }, cherry: { tone: CHERRY, roughness: 0.17 }, seat: { tone: CHERRY, roughness: 0.26 }, rubber: { tone: [0.019, 0.019, 0.019], roughness: 0.72 }, mat: { tone: [0.032, 0.033, 0.034], roughness: 0.92, face: 'grained' },
  chrome: { tone: CHROME, roughness: 0.11, metalness: 1 }, steel: { tone: STEEL, roughness: 0.30, metalness: 1, face: 'milled' }, letters: { tone: CHERRY, roughness: 0.34 },
  drain: { tone: [0.004, 0.004, 0.004], roughness: 0.9 },
}
const MOVING = {
  wheel: { paint: 'cherry', steel: 'steel' }, crank: { steel: 'chrome' }, treada: { block: 'rubber' }, treadb: { block: 'rubber' }, stick: { chrome: 'chrome', ball: 'cherry' }, rudderport: { '': 'cherry' }, rudderstar: { '': 'cherry' }, tiebar: { '': 'steel' },
}
export const PARTS = Object.keys(MOVING)
export const partOf = name => PARTS.find(part => name.startsWith(part))

export function skin(name) {
  const part = partOf(name)
  return painted(part ? MOVING[part][name.slice(part.length)] : name, LOOKS, worn)
}
