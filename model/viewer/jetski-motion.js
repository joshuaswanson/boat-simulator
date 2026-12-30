import * as THREE from 'three'
import { INTAKE, LINES, NOZZLE, STERN, chineAt, keelAt, sheerAt, topAt } from './jetski-plan.js'
import { PlaningHull, panelled } from './planing-hull.js'

const HEART = new THREE.Vector3(-0.48, 0.10, 0)
const JETSKI = {
  ...panelled({ stern: STERN, length: LINES.length, columns: 12, chineAt, keelAt, topAt }), sheerAt,
  stern: STERN, mass: 430, inertia: new THREE.Vector3(62, 300, 285), heart: HEART, spacing: 0.5, nods: 6, bogs: 260, pooled: 0.15, drains: 1.1, stallsAfter: 0.6,
  engine: { thrust: 5600, pace: 48, idle: 0.10, blip: 0.30, spools: 5, screams: 14 },
  thruster: { at: new THREE.Vector3(NOZZLE.x, NOZZLE.y, NOZZLE.z), draws: INTAKE, primed: [-0.04, 0.08], turns: 0.36, trim: 0, answers: 7 },
  fins: { at: new THREE.Vector3(-0.45, 0.04, 0), held: { x: -0.9, y: -0.24, z: 0 }, grip: 450 },
  leans: { most: 0.90, stiffness: 3200, damping: 300, strongest: 2400, from: 2, fully: 11 },
  wind: { at: new THREE.Vector3(0.1, 0.5, 0), area: 0.9 },
  cruises: [[0, 17], [2, 11], [4, 8], [7, 6], [12, 4.5]], easesOff: [0.14, 0.42],
  wetted: { middle: -0.75 - HEART.x, long: 1.9, wide: 0.95 },
}

export class JetSki extends PlaningHull {
  constructor(velocity) { super(velocity, JETSKI) }
}
