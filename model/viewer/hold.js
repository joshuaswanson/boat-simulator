import * as THREE from 'three'
import { LENGTH, MIDDLE, beamAt, tables } from './clinker.js'
import { seenHeight } from './sea.js'

const G = 9.81
const SAMPLES = 15, SPACING = 0.36
const LONGEST = 1 / 10, SECONDS_TO_SWAMP = 0.5
const { clamp, damp } = THREE.MathUtils

export function describe(stations) {
  const { hull, deck } = tables()
  return {
    ...hull, half: Float32Array.from(hull.half, h => Math.max(h - 0.0176, 0)), rail: Float32Array.from(hull.sheer, s => s - 0.05),
    floor: { cell: deck.cell, start: deck.start, columns: deck.columns, rows: deck.rows, heights: Float32Array.from(deck.top, h => h / 1000) }, stations,
  }
}

function inWorker(shape) {
  const worker = new Worker(new URL('./tank-worker.js', import.meta.url), { type: 'module' })
  worker.postMessage({ shape })
  return { ask(order, answer) { worker.onmessage = e => answer(e.data); worker.postMessage(order) }, close: () => worker.terminate() }
}

export class Hold {
  constructor(cells, open = inWorker) {
    this.cells = cells
    this.load = new Float32Array(cells.length)
    this.tank = open(describe(cells.map(({ x, y, z }) => ({ x: x + MIDDLE, y, z }))))
    this.levels = new Float32Array(SAMPLES * SAMPLES)
    this.gravity = new THREE.Vector3(0, -G, 0)
    this.turning = new THREE.Vector3()
    this.twist = new THREE.Vector3()
    this.shift = new THREE.Matrix4().makeTranslation(-MIDDLE, 0, 0)
    this.frame = new THREE.Matrix4()
    this.capacity = cells.reduce((sum, c) => sum + c.volume, 0)
    this.voyage = 0
    this.busy = false
    this.empty()
  }

  empty() {
    this.voyage++
    this.load.fill(0)
    this.volume = this.shipped = this.stir = this.owed = 0
    this.surface = null
    this.fresh = true
    this.fell = []
    this.rain = this.leak = this.bail = 0
  }

  founder(dt) {
    this.voyage++
    this.busy = false
    const share = 1 - Math.exp(-dt / SECONDS_TO_SWAMP)
    this.cells.forEach((c, i) => { this.load[i] += (c.volume - this.load[i]) * share })
    this.volume += (this.capacity - this.volume) * share
    this.surface = null
  }

  update(dt, { group, turn, motion, spin, flow, jolted }) {
    const back = BACK.copy(turn).invert(), twist = TWIST.copy(spin).applyQuaternion(back).sub(this.turning).divideScalar(Math.max(dt, 1e-3)).clampLength(0, 25)
    this.turning.add(TURN.copy(twist).multiplyScalar(dt))
    this.twist.lerp(twist, 1 - Math.exp(-25 * dt))
    FELT.copy(jolted).clampLength(0, 30).add(UP).negate().applyQuaternion(back)
    this.gravity.lerp(FELT, 1 - Math.exp(-30 * dt))
    this.owed = Math.min(this.owed + dt, LONGEST)
    if (this.busy) return
    const from = -SPACING * (SAMPLES - 1) / 2, { levels, frame } = this
    for (let j = 0, o = 0; j < SAMPLES; j++) for (let i = 0; i < SAMPLES; i++, o++) levels[o] = seenHeight(from + i * SPACING, from + j * SPACING)
    frame.multiplyMatrices(group.matrixWorld, this.shift)
    STREAM.copy(flow).sub(motion).clampLength(0, 5).applyQuaternion(back)
    const order = {
      dt: this.owed, empty: this.fresh, frame: frame.elements.slice(), up: frame.elements[5], sea: { x: from, z: from, step: SPACING, across: SAMPLES, levels: levels.slice() },
      gravity: this.gravity.toArray(), spin: this.turning.toArray(), twist: this.twist.toArray(), stream: STREAM.toArray(), rain: this.rain, leak: this.leak, bail: this.bail,
    }
    const { voyage } = this
    this.owed = 0
    this.fresh = false
    this.busy = true
    this.tank.ask(order, answer => {
      this.busy = false
      if (voyage === this.voyage) this.receive(answer, order.dt)
    })
  }

  receive({ load, volume, stir, fell, surface }, dt) {
    const was = this.volume
    this.load.set(load)
    this.volume = Math.min(volume, this.capacity)
    this.shipped = damp(this.shipped, Math.max(this.volume - was, 0) / Math.max(dt, 1e-3), 8, dt)
    this.stir = damp(this.stir, clamp(stir * 0.8, 0, 1), 6, dt)
    this.fell = fell
    this.surface = surface
  }

  heightOver(x, z) {
    const { surface } = this
    if (!surface || x < 0 || x > LENGTH || Math.abs(z) > beamAt(x)) return null
    let near = 0.03, height = null
    const { spot, facing } = surface
    for (let s = 0; s < spot.length; s += 3) {
      const d = (spot[s] - x) ** 2 + (spot[s + 2] - z) ** 2
      if (d < near && facing[s + 1] > 0.3) { near = d; height = spot[s + 1] }
    }
    return height
  }
}
const BACK = new THREE.Quaternion(), FELT = new THREE.Vector3(), UP = new THREE.Vector3(0, G, 0), TWIST = new THREE.Vector3(), TURN = new THREE.Vector3(), STREAM = new THREE.Vector3()
