import * as THREE from 'three'
import { BRIDGE_PAGES, createScreens } from './bridge-screens.js'
import { loadRoom } from './room.js'
import { BRIDGE_WIPERS } from './wipers.js'

const HUB = new THREE.Vector3(-1.725, 1.05, -2.1), COLUMN = new THREE.Vector3(-0.62, 0.78, 0).normalize()
const SHAPE = {
  low: [-6.94, 0, -5.17], high: [-0.13, 2.6, 5.17], sill: 1.14, lintel: 2.30,
  front: { first: -4.8, pitch: 9.6 / 7, wide: 1.18, count: 7 }, port: { first: -0.4, pitch: 13.2 / 9, wide: 1.28, count: 4 }, starboard: { first: -0.4, pitch: 1.5, wide: 1.31, count: 4 },
  lamps: { half: [0.33, 0.115], at: [-4.5, -1.5].flatMap(x => [2.5, 5.5, 8.5].map(k => [x, 5.3 - k * 0.963636])) },
}

export const loadBridge = renderer => loadRoom(renderer, {
  folder: 'bridge', shape: SHAPE, wipers: BRIDGE_WIPERS, screens: createScreens(BRIDGE_PAGES),
  moving: { wheel: { hub: HUB, turn: (ship, matrix) => matrix.makeRotationAxis(COLUMN, ship.rudder * 1.9) } },
})
