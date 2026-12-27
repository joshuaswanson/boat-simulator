import * as THREE from 'three'
import { createScreens } from './bridge-screens.js'
import { CONTROL_ROOM_PAGES } from './control-screens.js'
import { loadRoom } from './room.js'
import { CONTROL_ROOM_WIPERS } from './wipers.js'

const { clamp } = THREE.MathUtils
const PANEL = new THREE.Vector3(-0.1833, 0.9831, 0).normalize(), STICK = new THREE.Vector3(-2.2274, 0.8506, -0.155), KNOB = new THREE.Vector3(-2.2256, 0.8407, -0.35)
const SHAPE = {
  low: [-7.24, 0, -8.87], high: [-0.13, 3.05, 8.87], sill: 1.02, lintel: 2.48,
  front: { first: -9.1, pitch: 1.4, wide: 1.18, count: 13 }, port: { first: -0.125, pitch: 1.45, wide: 1.18, count: 5 }, starboard: { first: -0.125, pitch: 1.45, wide: 1.18, count: 5 },
  lamps: { half: [0.262, 0.557], at: [-2.129, -5.171].flatMap(x => [-7.2, -3.6, 0, 3.6, 7.2].map(z => [x, z])) },
}
const FINISHES = { wall: ['paint', 0xadafa9, 0.95], ceiling: ['perforated', 0xc9cac5, 1.1], grey: ['paint', 0x9aa1a3, 0.85], leather: ['leather', 0x1d1e20, 1], cream: ['paint', 0xa9aba5, 0.95], white: ['paint', 0xb2b5b2, 0.6] }
const lean = new THREE.Quaternion(), across = new THREE.Vector3()

export const loadControlRoom = renderer => loadRoom(renderer, {
  folder: 'control-room', lamplight: 0.6, shape: SHAPE, finishes: FINISHES, wipers: CONTROL_ROOM_WIPERS, screens: createScreens(CONTROL_ROOM_PAGES),
  moving: {
    stick: { hub: STICK, turn: (ship, matrix) => matrix.makeRotationFromQuaternion(lean.setFromAxisAngle(across.set(-ship.rudder, 0, -ship.push).normalize(), 0.38 * clamp(Math.hypot(ship.rudder, ship.push), 0, 1))) },
    knob: { hub: KNOB, turn: (ship, matrix) => matrix.makeRotationAxis(PANEL, ship.rudder * 1.2) },
  },
})
