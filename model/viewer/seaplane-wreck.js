import * as THREE from 'three'
import { waterFlow, waterHeight } from './sea.js'

const { clamp } = THREE.MathUtils
const G = 9.81, WATER = 1025, TICK = 1 / 90
const FUSELAGE = { tail: -6.2, nose: 2.6, height: 1.9, girth: 0.88 }, THICK = 0.47, THIN = 0.12, BOUNCE = 0.3
const every = (from, to, step) => Array.from({ length: Math.ceil((to - from) / step) + 1 }, (_, i) => Math.min(from + step * i, to))
const BUILT = {
  floatport: { mass: 210, heart: [0.3, 0.25, -1.45], sinks: 160, holds: [[3.2, 0.35], [1.5, 0.45], [-0.3, 0.45], [-2.1, 0.35], [-3.4, 0.2]].map(([x, volume]) => ({ at: [x, 0.15, -1.45], volume, tall: 0.6 })), edges: every(-3.8, 4.3, 0.5).flatMap(x => [[x, -0.05, -1.45], [x, 0.35, -1.45]]).concat([-1.2, -0.4, 0.4, 1.2].flatMap(x => [[x, 0.7, -1.1, THIN], [x, 1.0, -0.8, THIN]])) },
  wingport: { mass: 260, heart: [0.35, 2.9, -3.7], sinks: 38, holds: [-1.4, -2.9, -4.4, -5.9, -6.9].map(z => ({ at: [0.3, 2.9, z], volume: 0.16, tall: 0.35 })), edges: every(-7.2, -0.9, 0.5).flatMap(z => [[0.6, 2.9, z], [0, 2.9, z], [-0.6, 2.9, z]]).concat(every(0, 1, 0.2).map(f => [0.3, 1.4 + 1.4 * f, -0.75 - 2.3 * f, THIN])) },
}
const mirrored = ({ heart, holds, edges, ...rest }) => ({ ...rest, edges: edges.map(([x, y, z, thick]) => [x, y, -z, thick]), heart: [heart[0], heart[1], -heart[2]], holds: holds.map(({ at: [x, y, z], ...hold }) => ({ ...hold, at: [x, y, -z] })) })
Object.assign(BUILT, { floatstar: mirrored(BUILT.floatport), wingstar: mirrored(BUILT.wingport) })
export const PIECES = Object.keys(BUILT)

function belongsTo(low, high) {
  const x = (low.x + high.x) / 2, y = (low.y + high.y) / 2, z = (low.z + high.z) / 2, side = z < 0 ? 'port' : 'star'
  if (y > 1.25 && Math.abs(z) > 0.72 && x > -2 && x < 2) return `wing${side}`
  if (y < 1.02 && x < 4.6 && high.y < 1.5 && (Math.abs(z) > 0.3 || high.z - low.z > 1.5)) return `float${side}`
  return 'body'
}

/** cuts a merged mesh into the pieces the aeroplane breaks into, whole parts at a time */
export function cutUp(mesh, toCraft) {
  const { geometry } = mesh, { index, attributes: { position } } = geometry, parent = Int32Array.from({ length: position.count }, (_, i) => i), spot = new THREE.Vector3(), seen = new Map(), boxes = new Map(), runs = {}
  const root = i => { while (parent[i] !== i) i = parent[i] = parent[parent[i]]; return i }
  const at = Array.from({ length: position.count }, (_, i) => spot.fromBufferAttribute(position, i).applyMatrix4(toCraft).toArray())
  at.forEach((p, i) => {
    const key = p.map(v => Math.round(v * 5000)).join()
    if (seen.has(key)) parent[root(i)] = root(seen.get(key))
    else seen.set(key, i)
  })
  for (let i = 0; i < index.count; i += 3) {
    const a = root(index.getX(i))
    parent[root(index.getX(i + 1))] = a
    parent[root(index.getX(i + 2))] = a
  }
  at.forEach((p, i) => {
    const own = root(i)
    if (!boxes.has(own)) boxes.set(own, new THREE.Box3())
    boxes.get(own).expandByPoint(spot.fromArray(p))
  })
  const named = new Map([...boxes].map(([own, { min, max }]) => [own, belongsTo(min, max)]))
  for (let i = 0; i < index.count; i += 3) (runs[named.get(root(index.getX(i)))] ??= []).push(index.getX(i), index.getX(i + 1), index.getX(i + 2))
  return Object.fromEntries(Object.entries(runs).map(([name, run]) => {
    const part = geometry.clone()
    part.attributes = geometry.attributes
    part.setIndex(run)
    return [name, part]
  }))
}

class Piece {
  constructor(name, root) {
    Object.assign(this, BUILT[name], { name, root, parts: [], group: new THREE.Group(), uToShip: { value: new THREE.Matrix4() }, loose: false, turn: new THREE.Quaternion(), at: new THREE.Vector3(), going: new THREE.Vector3(), spin: new THREE.Vector3() })
    this.middle = new THREE.Vector3(...this.heart)
    const reach = Math.max(...this.holds.map(({ at }) => this.middle.distanceTo(SPOT.fromArray(at))))
    this.heft = this.mass * reach ** 2 * 0.36
    this.group.matrixAutoUpdate = false
  }

  add(part) {
    this.parts.push({ part, home: part.parent, position: part.position.clone(), quaternion: part.quaternion.clone(), scale: part.scale.clone() })
  }

  tear(model, ship) {
    model.matrixWorld.decompose(this.at, this.turn, SCALE)
    this.group.matrix.copy(model.matrixWorld)
    this.root.add(this.group)
    this.group.updateMatrixWorld(true)
    for (const { part } of this.parts) this.group.attach(part)
    ARM.copy(this.middle).applyQuaternion(this.turn)
    this.at.add(ARM)
    this.spin.copy(ship.spin).multiplyScalar(0.7)
    this.going.copy(ship.motion).addScaledVector(this.spin.clone().cross(ARM), 0.7)
    this.spin.x += (Math.random() - 0.5) * 1.6
    this.spin.z += (Math.random() - 0.5) * 1.2
    Object.assign(this, { loose: true, age: 0 })
  }

  mend() {
    if (!this.loose) return
    for (const { part, home, position, quaternion, scale } of this.parts) {
      home.add(part)
      part.position.copy(position)
      part.quaternion.copy(quaternion)
      part.scale.copy(scale)
    }
    this.group.removeFromParent()
    this.loose = false
  }

  drift(dt, ship) {
    this.age += dt
    const n = Math.max(Math.ceil(dt / TICK), 1), h = dt / n, full = Math.max(1 - this.age / this.sinks, 0)
    for (let i = 0; i < n; i++) {
      PULL.set(0, -G * this.mass, 0)
      TWIST.set(0, 0, 0)
      for (const { at, volume, tall } of this.holds) {
        ARM.fromArray(at).sub(this.middle).applyQuaternion(this.turn)
        SPOT.copy(ARM).add(this.at)
        const share = clamp((waterHeight(SPOT.x, SPOT.z, 2) - SPOT.y) / tall + 0.5, 0, 1)
        if (!share) continue
        waterFlow(SPOT.x, SPOT.z, FLOW)
        FLOW.sub(this.going).sub(PUSH.crossVectors(this.spin, ARM))
        const pace = FLOW.length(), thick = Math.min(WATER * 0.55 * tall * share * (0.6 + pace), 0.35 * this.mass / this.holds.length / h)
        PUSH.copy(FLOW).multiplyScalar(thick)
        PUSH.y += WATER * G * volume * share * full
        PULL.add(PUSH)
        TWIST.add(ARM.cross(PUSH))
      }
      this.going.addScaledVector(PULL, h / this.mass)
      this.spin.addScaledVector(TWIST, h / this.heft).multiplyScalar(Math.exp(-0.5 * h)).clampLength(0, 6)
      this.at.addScaledVector(this.going, h)
      this.at.x -= ship.velocity.x * h
      this.at.z -= ship.velocity.y * h
      TURN.set(this.spin.x * h / 2, this.spin.y * h / 2, this.spin.z * h / 2, 0).multiply(this.turn)
      this.turn.set(this.turn.x + TURN.x, this.turn.y + TURN.y, this.turn.z + TURN.z, this.turn.w + TURN.w).normalize()
    }
  }

  settle() {
    this.group.matrix.compose(SPOT.copy(this.middle).negate().applyQuaternion(this.turn).add(this.at), this.turn, SCALE)
    this.group.updateMatrixWorld(true)
    this.group.visible = this.at.y > waterHeight(this.at.x, this.at.z, 5) - 30
  }

  fendOff(model, ship) {
    HULL.copy(model.matrixWorld).invert()
    for (let pass = 0; pass < 6; pass++) for (const edge of this.edges) {
      ARM.fromArray(edge).sub(this.middle).applyQuaternion(this.turn)
      SPOT.copy(ARM).add(this.at).applyMatrix4(HULL)
      PUSH.set(SPOT.x - clamp(SPOT.x, FUSELAGE.tail, FUSELAGE.nose), SPOT.y - FUSELAGE.height, SPOT.z)
      const into = (FUSELAGE.girth + (edge[3] ?? THICK)) * Math.min(0.72 + 0.6 * this.age, 1) - PUSH.length()
      if (into <= 0) continue
      PUSH.normalize().transformDirection(model.matrixWorld)
      this.at.addScaledVector(PUSH, into)
      const closing = FLOW.crossVectors(this.spin, ARM).add(this.going).sub(ship.motion).dot(PUSH)
      if (closing >= 0) continue
      this.going.addScaledVector(PUSH, -(1 + BOUNCE) * closing * 0.6)
      this.spin.addScaledVector(ARM.cross(PUSH), -(1 + BOUNCE) * closing * 0.4 / Math.max(ARM.lengthSq(), 1))
    }
  }

  place(model) { this.uToShip.value.copy(this.loose ? this.group.matrixWorld : model.matrixWorld).invert() }
}
const HULL = new THREE.Matrix4(), SCALE = new THREE.Vector3(1, 1, 1), SPOT = new THREE.Vector3(), ARM = new THREE.Vector3(), PULL = new THREE.Vector3(), TWIST = new THREE.Vector3(), PUSH = new THREE.Vector3(), FLOW = new THREE.Vector3(), TURN = new THREE.Quaternion()

export function createWreck(root, model) {
  const pieces = Object.fromEntries(PIECES.map(name => [name, new Piece(name, root)]))
  return {
    pieces,
    update(dt, ship, torn) {
      for (const name of ship.shed.splice(0)) {
        pieces[name].tear(model, ship)
        torn(pieces[name].at)
      }
      for (const piece of Object.values(pieces)) {
        if (piece.loose) {
          piece.drift(dt, ship)
          piece.fendOff(model, ship)
          piece.settle()
        }
        piece.place(model)
      }
    },
    mend() { for (const piece of Object.values(pieces)) piece.mend() },
  }
}
