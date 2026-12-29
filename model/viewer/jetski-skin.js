import * as THREE from 'three'
import { skin as painted } from './airboat-skin.js'

export const worn = { uDay: { value: null }, uLamps: { value: null }, uToShip: { value: new THREE.Matrix4() }, uLit: { value: 0 }, uWet: { value: 0 } }

const LIME = [0.33, 0.49, 0.016], BLACK = [0.013, 0.013, 0.015], WHITE = [0.70, 0.71, 0.71]
const LOOKS = {
  lime: { tone: LIME, roughness: 0.16 }, gloss: { tone: BLACK, roughness: 0.13 }, white: { tone: WHITE, roughness: 0.20 }, plastic: { tone: [0.021, 0.021, 0.023], roughness: 0.58, face: 'grained' }, grey: { tone: [0.10, 0.105, 0.11], roughness: 0.42 },
  vinyl: { tone: [0.024, 0.025, 0.027], roughness: 0.52, face: 'grained' }, panel: { tone: [0.075, 0.08, 0.085], roughness: 0.56, face: 'grained' }, stitch: { tone: LIME, roughness: 0.6 }, mat: { tone: [0.042, 0.044, 0.047], roughness: 0.94, face: 'grained' }, rubber: { tone: [0.018, 0.018, 0.018], roughness: 0.72 },
  steel: { tone: [0.56, 0.56, 0.55], roughness: 0.24, metalness: 1 }, alloy: { tone: [0.52, 0.53, 0.54], roughness: 0.38, metalness: 1, face: 'milled' }, void: { tone: [0.003, 0.003, 0.003], roughness: 0.9 }, tint: { tone: [0.012, 0.014, 0.016], roughness: 0.05, opacity: 0.72, clear: true }, mirror: { tone: [0.80, 0.82, 0.84], roughness: 0.03, metalness: 1 },
  red: { tone: [0.55, 0.02, 0.012], roughness: 0.45 }, letters: { tone: WHITE, roughness: 0.35 }, ink: { tone: BLACK, roughness: 0.32 }, limeletters: { tone: LIME, roughness: 0.4 },
}
const MOVING = {
  bars: { plastic: 'plastic', grip: 'rubber', steel: 'steel', red: 'red', lime: 'limeletters', black: 'gloss' }, nozzle: { alloy: 'alloy', void: 'void' },
}
export const PARTS = Object.keys(MOVING)
export const partOf = name => PARTS.find(part => name.startsWith(part))

export function skin(name) {
  const part = partOf(name)
  return painted(part ? MOVING[part][name.slice(part.length)] : name, LOOKS, worn)
}
