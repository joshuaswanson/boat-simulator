import * as THREE from 'three'
import { skin as painted } from './airboat-skin.js'

export const worn = { uDay: { value: null }, uLamps: { value: null }, uToShip: { value: new THREE.Matrix4() }, uLit: { value: 0 }, uWet: { value: 0 } }

const LACQUER = [0.0085, 0.0085, 0.0095], VELVET = [0.115, 0.005, 0.010], GILT = [0.78, 0.47, 0.13]
const LOOKS = {
  lacquer: { tone: LACQUER, roughness: 0.10 }, carved: { tone: LACQUER, roughness: 0.22 }, inner: { tone: [0.019, 0.017, 0.017], roughness: 0.42, face: 'timber' }, tar: { tone: [0.024, 0.026, 0.026], roughness: 0.62, face: 'milled' }, sole: { tone: [0.115, 0.058, 0.028], roughness: 0.52, face: 'timber' },
  steel: { tone: [0.66, 0.66, 0.64], roughness: 0.22, metalness: 1, face: 'milled' }, brass: { tone: GILT, roughness: 0.20, metalness: 1, face: 'milled' }, gilt: { tone: GILT, roughness: 0.32, metalness: 1 }, cord: { tone: [0.52, 0.29, 0.06], roughness: 0.75, face: 'grained' },
  velvet: { tone: VELVET, roughness: 0.92, face: 'grained' }, carpet: { tone: [0.105, 0.007, 0.011], roughness: 0.97, face: 'grained' }, walnut: { tone: [0.19, 0.083, 0.034], roughness: 0.34, face: 'timber' }, oarwood: { tone: [0.40, 0.235, 0.105], roughness: 0.38 }, oartip: { tone: LACQUER, roughness: 0.35 },
  glow: { tone: [0.86, 0.76, 0.58], roughness: 0.25, glows: [1, 0.62, 0.26], glow: 3 },
}

export const isOar = name => name.startsWith('oar')
export const skin = name => painted(name, LOOKS, worn)
