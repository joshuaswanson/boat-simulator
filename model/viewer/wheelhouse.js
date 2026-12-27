import * as THREE from 'three'
import { createScreens } from './bridge-screens.js'
import { loadRoom } from './room.js'
import { WHEELHOUSE_PAGES } from './wheelhouse-screens.js'
import { WHEELHOUSE_WIPERS } from './wipers.js'

const COLUMN = new THREE.Vector3(-0.8601, 0.5101, 0), ACROSS = new THREE.Vector3(0, 0, 1)
const SHAPE = {
  low: [3.74, 0, -2.93], high: [8.25, 2.2, 2.93], sill: 1.02, lintel: 2.08,
  front: { first: -1.8, pitch: 1.2, wide: 1.12, count: 3 }, port: { first: 8.4, pitch: 1.43, wide: 1.34, count: 3 }, starboard: { first: 8.4, pitch: 1.43, wide: 1.34, count: 3 },
  lamps: { half: [0.036, 0.036], at: [4.25, 4.85].flatMap(x => [-1.8, -0.6, 0.6, 1.8].map(z => [x, z])).concat([[6.02, -1.2], [6.02, 1.2]]) },
}
const FINISHES = {
  walnut: ['walnut', 0xffffff, 0.62], sole: ['walnut', 0xe8d5bd, 0.75], holly: ['plastic', 0xc9b083, 0.8], leather: ['leather', 0xb39a78, 1], hide: ['leather', 0x5b4634, 1], lacquer: [null, 0x070708, 0.09], wall: ['plastic', 0xd8d0c0, 1.4], ceiling: ['plastic', 0xdcd6c9, 1.5],
  levers: ['metal', 0xcfcfcc, 0.6, 1], stone: [null, 0x1d1d1f, 0.2], accent: ['plastic', 0x1b2c4a, 1.2], wheel: ['leather', 0x242322, 0.95], white: ['paint', 0xcfcec8, 0.6],
}

export const loadWheelhouse = renderer => loadRoom(renderer, {
  folder: 'wheelhouse', lamplight: 1.1, daylight: 2.1, shape: SHAPE, finishes: FINISHES, wipers: WHEELHOUSE_WIPERS, screens: createScreens(WHEELHOUSE_PAGES),
  moving: {
    wheel: { hub: new THREE.Vector3(6.335, 0.93, 0), turn: (ship, matrix) => matrix.makeRotationAxis(COLUMN, ship.rudder * 2.2) },
    levers: { hub: new THREE.Vector3(6.5917, 0.8805, 0.3), turn: (ship, matrix) => matrix.makeRotationAxis(ACROSS, -0.75 * ship.push) },
  },
})
