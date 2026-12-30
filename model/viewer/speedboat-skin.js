import * as THREE from 'three'
import { skin as painted } from './airboat-skin.js'

export const worn = { uDay: { value: null }, uLamps: { value: null }, uToShip: { value: new THREE.Matrix4() }, uLit: { value: 0 }, uWet: { value: 0 } }

const WHITE = [0.74, 0.75, 0.74], BLUE = [0.010, 0.060, 0.230], BLACK = [0.014, 0.014, 0.016]
const LOOKS = {
  white: { tone: WHITE, roughness: 0.16 }, liner: { tone: [0.68, 0.68, 0.66], roughness: 0.42 }, blue: { tone: BLUE, roughness: 0.13 }, red: { tone: [0.50, 0.020, 0.014], roughness: 0.3 }, black: { tone: BLACK, roughness: 0.4 }, rubber: { tone: [0.018, 0.018, 0.018], roughness: 0.72 }, plastic: { tone: [0.024, 0.025, 0.027], roughness: 0.55, face: 'grained' },
  vinyl: { tone: [0.66, 0.65, 0.61], roughness: 0.46, face: 'grained' }, accent: { tone: [0.026, 0.080, 0.21], roughness: 0.46, face: 'grained' }, piping: { tone: BLUE, roughness: 0.45 }, stitch: { tone: [0.40, 0.40, 0.38], roughness: 0.7 }, teak: { tone: [0.50, 0.335, 0.20], roughness: 0.72, face: 'timber' }, caulk: { tone: [0.030, 0.030, 0.030], roughness: 0.75 },
  steel: { tone: [0.60, 0.60, 0.59], roughness: 0.18, metalness: 1 }, alloy: { tone: [0.55, 0.56, 0.57], roughness: 0.34, metalness: 1 }, void: { tone: [0.004, 0.004, 0.004], roughness: 0.9 }, tint: { tone: [0.030, 0.036, 0.040], roughness: 0.04, opacity: 0.30, clear: true }, letters: { tone: BLUE, roughness: 0.3 }, ink: { tone: [0.012, 0.012, 0.014], roughness: 0.4 },
  dash: { tone: [0.036, 0.038, 0.042], roughness: 0.62, face: 'grained' }, wood: { tone: [0.17, 0.060, 0.022], roughness: 0.18, face: 'timber' }, rope: { tone: [0.56, 0.55, 0.50], roughness: 0.95 }, lit: { tone: [0.55, 0.20, 0.02], roughness: 0.4, glows: [1, 0.35, 0.03], glow: 0.8 },
  beacon: { tone: [0.90, 0.90, 0.86], roughness: 0.25, glows: [1, 0.94, 0.80], glow: 3 }, navRed: { tone: [0.55, 0.020, 0.010], roughness: 0.25, glows: [1, 0.03, 0.01], glow: 2.2 }, navGreen: { tone: [0.020, 0.42, 0.10], roughness: 0.25, glows: [0.01, 1, 0.2], glow: 1.6 }, casing: { tone: [0.030, 0.031, 0.034], roughness: 0.32 },
}
const MOVING = {
  wheel: { grip: 'dash', steel: 'steel', hub: 'plastic' }, lever: { steel: 'steel', grip: 'plastic' }, drive: { leg: 'casing', steel: 'steel' }, prop: { steel: 'steel' },
}
export const PARTS = Object.keys(MOVING)
export const partOf = name => PARTS.find(part => name.startsWith(part) && name.slice(part.length) in MOVING[part])

export function skin(name) {
  const part = partOf(name)
  return painted(part ? MOVING[part][name.slice(part.length)] : name, LOOKS, worn)
}
