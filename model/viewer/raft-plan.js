import * as THREE from 'three'

export const STERN = -2.55, LENGTH = 5.4, DECK = 0.39
export const THOLE = new THREE.Vector3(-0.92, 0.83, 1.36), OAR = { inboard: 1.02, outboard: 2.45 }
export const LANTERN = new THREE.Vector3(0.52, 1.46, 1.30), SEAT = new THREE.Vector3(-1.66, 1.26, 0)
export const SAIL = { at: new THREE.Vector3(1.30, 1.63, 0), area: 2.4 }

const POSTS = [{ z: 1.24, r: 0.155, from: -2.5, to: 2.7 }, { z: 0.62, r: 0.12, from: -2.3, to: 2.15 }, { z: -0.02, r: 0.125, from: -2.35, to: 2.1 }, { z: -0.60, r: 0.12, from: -2.2, to: 2.35 }, { z: -1.24, r: 0.155, from: -2.5, to: 2.7 }]
const PIECES = 7
const logs = POSTS.flatMap(({ z, r, from, to }) => Array.from({ length: PIECES }, (_, i) => {
  const x = from + (to - from) * (i + 0.5) / PIECES
  return { x, y: Math.max(x - 1.9, 0) ** 2 * 0.3, z, tall: 1.7 * r, volume: Math.PI * r * r * (to - from) / PIECES, log: true }
}))
const poles = [-1.6, -0.8, 0, 0.8, 1.6].flatMap(x => [-1.3, -0.65, 0, 0.65, 1.3].map(z => ({ x, y: 0.33, z, tall: 0.13, volume: 0.022, log: false })))
export const FLOATS = [...logs, ...poles], CAPACITY = FLOATS.reduce((sum, { volume }) => sum + volume, 0)

export const hull = { length: LENGTH, bottom: -0.2, top: 0.4, columns: 2, rows: 2, half: [0, 0, 0, 0], sheer: [0, 0] }
export const deck = { cell: 1, start: 0, columns: 2, rows: 2, top: [-300, -300, -300, -300], below: [-300, -300, -300, -300], hooded: [0, 0, 0, 0] }
