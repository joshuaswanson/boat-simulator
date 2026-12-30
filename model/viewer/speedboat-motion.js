import * as THREE from 'three'
import { PlaningHull, panelled } from './planing-hull.js'
import { DRIVE, LINES, PROP, STERN, chineAt, keelAt, sheerAt } from './speedboat-plan.js'

const { clamp, smoothstep } = THREE.MathUtils
const HEART = new THREE.Vector3(-0.98, 0.24, 0)
const SPEEDBOAT = {
  ...panelled({ stern: STERN, length: LINES.length, columns: 14, chineAt, keelAt, topAt: sheerAt }), sheerAt,
  stern: STERN, mass: 1720, inertia: new THREE.Vector3(820, 4700, 4400), heart: HEART, spacing: 0.95, nods: 4, bogs: 700, pooled: 0.32, drains: 0.035, stallsAfter: 1.2,
  engine: { thrust: 9800, pace: 39, idle: 0.08, blip: 0.12, spools: 2.6, screams: 9, reverse: 0.36 },
  thruster: { at: PROP, draws: PROP, primed: [-0.10, 0.12], turns: 0.44, trim: -0.14, answers: 4.5 },
  fins: { at: new THREE.Vector3(-3.25, -0.40, 0), held: { x: -3.2, y: -0.45, z: 0 }, grip: 170, steered: true },
  leans: { most: 0.55, stiffness: 9000, damping: 1500, strongest: 5200, from: 4, fully: 14 },
  wind: { at: new THREE.Vector3(0.0, 0.62, 0), area: 2.6 },
  cruises: [[0, 14], [2, 11], [4, 7.5], [6, 5.5], [8, 4.2], [12, 3.4]], easesOff: [0.16, 0.42],
  wetted: { middle: -1.35 - HEART.x, long: 2.9, wide: 1.75 },
}
const { deck } = LINES, WELL = deck.top.reduce((sum, bed, i) => sum + (deck.inside[i] && bed < 700 ? deck.cell ** 2 * (0.85 - bed / 1000) : 0), 0)
const FLOODS_FROM = 0.9, FLOODS_IN = 34, PUMPED_IN = 90, TURNED_OVER_FILLS_IN = 5, DROWNS_ENGINE = 0.30, FOAM = 0.55
const STAYS_LIGHT = (WELL + FOAM) / SPEEDBOAT.panels.reduce((sum, { plan, tall }) => sum + plan * tall, 0)

export class Speedboat extends PlaningHull {
  constructor(velocity) { super(velocity, SPEEDBOAT) }

  renew() {
    this.flooded = this.scooped = 0
    super.renew()
  }

  tightAt(x) { return 1 - (1 - STAYS_LIGHT) * clamp(1.5 * this.flooded - 0.5 * (x - STERN) / LINES.length, 0, 1) }

  weighs() { return 1 }

  /** a boat that rolls back upright comes up with its cockpit full */
  comeUpFull({ count, open, depth, x, bed }) {
    const share = this.scooped / WELL
    for (let i = 0; i < count; i++) if (!open[i]) depth[i] = Math.max(depth[i], share * Math.max(sheerAt(x[i] + STERN) - 0.05 - bed[i], 0))
    this.scooped = 0
  }

  carry(flow, dt) {
    const { load } = this, over = this.upright < 0
    if (over) this.scooped += (0.9 * WELL - this.scooped) * (1 - Math.exp(-dt / TURNED_OVER_FILLS_IN))
    else if (this.scooped > 0.05 && this.upright > 0.4) this.comeUpFull(flow)
    super.carry(flow, dt)
    load.volume = Math.max(load.volume, this.scooped)
    const pouring = Math.max(smoothstep(load.volume, FLOODS_FROM, 0.75 * WELL), over ? 1 : 0)
    this.flooded = clamp(this.flooded + (pouring / FLOODS_IN - (this.running ? 1 / PUMPED_IN : 0)) * dt, 0, 1)
    if (this.flooded > DROWNS_ENGINE && !this.drowned) this.drowned = dt
  }
}
