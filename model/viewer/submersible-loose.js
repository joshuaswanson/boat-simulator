import * as THREE from 'three'
import { DeckMotion } from './loose.js'
import { CREW, EYE } from './submersible-plan.js'

const { clamp } = THREE.MathUtils
const STEP = 1 / 240, MOST_STEPS = 24, ROOM = CREW.r - 0.036, FLOOR = -0.62, HEAD = 0.15, FASTEST = 9, SETTLES = 0.6
const UP = new THREE.Vector3(0, 1, 0), rad = degrees => degrees * Math.PI / 180

const towards = (azimuth, pitch) => new THREE.Vector3(Math.cos(rad(pitch)) * Math.cos(rad(azimuth)), Math.sin(rad(pitch)), -Math.cos(rad(pitch)) * Math.sin(rad(azimuth)))
/** where something hangs on the wall, measured from the middle of the sphere: x to the right, y up, z towards the crew */
function hung(azimuth, pitch, away, at = [0, 0, 0], turn = 0) {
  const way = towards(azimuth, pitch), up = UP.clone().addScaledVector(way, -UP.dot(way)).normalize(), right = up.clone().cross(way.clone().negate())
  return new THREE.Matrix4().makeBasis(right, up, way.clone().negate()).setPosition(way.multiplyScalar(away)).multiply(new THREE.Matrix4().makeRotationZ(rad(turn)).setPosition(...at))
}

const inPocket = (x, y, turn) => hung(-65, 7, CREW.r - 0.002, [x, y, 0.012], turn)
/** `holds` is how hard it must be pulled before it leaves its place, in metres per second squared; what sits in the pocket only leaves by the top, `drawn` metres up */
const THINGS = [
  { name: 'log', mats: ['rack', 'paper', 'print', 'steel'], at: hung(-90, -34, 0.88), half: [0.085, 0.114, 0.0085], mass: 0.42, holds: 6.0 },
  { name: 'pencil', mats: ['yellow'], at: hung(-90, -34, 0.88, [0.052, -0.030, 0.004], 24), half: [0.0036, 0.062, 0.0036], mass: 0.03, holds: 4.6 },
  { name: 'notebook', mats: ['red', 'paper'], at: hung(-65, 7, CREW.r - 0.002, [-0.012, 0.020, 0.012], 4).multiply(new THREE.Matrix4().makeTranslation(0, 0.010, 0)), half: [0.0395, 0.0565, 0.0068], mass: 0.16, holds: 2.5, drawn: 0.095 },
  ...[['yellow', 0.038, 0.074, -3], ['black', 0.048, 0.080, 2], ['steel', 0.058, 0.066, -1]].map(([mat, x, tall, turn]) => ({
    name: `${mat} pen`, mats: [mat, 'steel'], at: inPocket(x, 0, turn).multiply(new THREE.Matrix4().makeTranslation(0, (tall - 0.030) / 2, 0)), half: [0.0044, (tall + 0.030) / 2 + 0.0005, 0.0062], mass: 0.03, holds: 1.5, drawn: 0.08,
  })),
]

const cushions = [[0.02, 0, 0.29, 0.10], [-0.40, 0.30, 0.21, 0.09], [-0.40, -0.30, 0.21, 0.09]]
const boxOf = (at, half) => ({ back: at.clone().invert(), half })
const pilotUp = new THREE.Vector3(0.95, 0.32, 0).normalize()
const BOXES = [
  ...[[-22, 27, 0.17, 0.117], [22, 27, 0.17, 0.117], [-66, 24, 0.14, 0.098], [66, 24, 0.14, 0.098]].map(([azimuth, pitch, w, h]) => boxOf(hung(azimuth, pitch, 0.82), [w, h, 0.026])),
  boxOf(new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 0, 1), pilotUp, new THREE.Vector3(0, 0, 1).cross(pilotUp)).setPosition(0.56, -0.47, 0.30), [0.13, 0.075, 0.0275]),
]
const BOTTLES = [1, -1].map(side => [towards(side * 128, -36).multiplyScalar(0.80), towards(side * 160, -36).multiplyScalar(0.80)])
const head = new THREE.Vector3(EYE.x - CREW.x, EYE.y - CREW.y, EYE.z), local = new THREE.Vector3(), along = new THREE.Vector3()

function toBox({ back, half }, p) {
  local.copy(p).applyMatrix4(back)
  const x = Math.abs(local.x) - half[0], y = Math.abs(local.y) - half[1], z = Math.abs(local.z) - half[2]
  return Math.hypot(Math.max(x, 0), Math.max(y, 0), Math.max(z, 0)) + Math.min(Math.max(x, y, z), 0)
}

/** how much open air there is round a place in the cabin; below nothing it is inside something */
function clearance(p) {
  const far = p.length(), astern = p.x < -0.16 * far && p.y > -0.44 * far && p.y < 0.6 * far
  let open = Math.min((astern ? 0.79 : ROOM) - far, p.y - FLOOR, p.distanceTo(head) - HEAD)
  for (const [x, z, r, high] of cushions) {
    const out = Math.hypot(p.x - x, p.z - z) - r, over = p.y - FLOOR - high
    open = Math.min(open, Math.hypot(Math.max(out, 0), Math.max(over, 0)) + Math.min(Math.max(out, over), 0))
  }
  for (const box of BOXES) open = Math.min(open, toBox(box, p))
  for (const [a, b] of BOTTLES) {
    along.subVectors(b, a)
    const k = clamp(local.subVectors(p, a).dot(along) / along.lengthSq(), 0, 1)
    open = Math.min(open, local.copy(a).addScaledVector(along, k).distanceTo(p) - 0.062)
  }
  return open
}

const nudged = new THREE.Vector3()
function facing(field, p, open, out) {
  const e = 0.002
  out.set(field(nudged.copy(p).setX(p.x + e)) - open, field(nudged.copy(p).setY(p.y + e)) - open, field(nudged.copy(p).setZ(p.z + e)) - open)
  return out.lengthSq() < 1e-12 ? out.set(0, 1, 0) : out.normalize()
}

const arm = new THREE.Vector3(), normal = new THREE.Vector3(), moving = new THREE.Vector3(), slide = new THREE.Vector3(), turned = new THREE.Vector3(), other = new THREE.Quaternion(), spot = new THREE.Vector3(), armB = new THREE.Vector3(), felt = [0, 0, 0], pull = new THREE.Vector3(), aim = new THREE.Vector3()

class Thing {
  constructor({ name, mats, at, half, mass, holds, drawn }) {
    Object.assign(this, { name, mats, at, half, mass, holds, drawn, home: new THREE.Vector3(), homeward: new THREE.Quaternion(), p: new THREE.Vector3(), q: new THREE.Quaternion(), v: new THREE.Vector3(), w: new THREE.Vector3(), group: new THREE.Group() })
    at.decompose(this.home, this.homeward, moving)
    const [a, b, c] = half, r = this.r = Math.min(a, c, 0.004)
    this.spin = [3 / (mass * (b * b + c * c)), 3 / (mass * (a * a + c * c)), 3 / (mass * (a * a + b * b))].map(v => Math.min(v, 12 / (mass * b * b)))
    this.points = []
    for (const x of a > 0.01 ? [-1, 0, 1] : [0]) for (const y of [-1, -0.5, 0, 0.5, 1]) for (const z of c > 0.0065 && a > 0.01 ? [-1, 1] : [0]) this.points.push(new THREE.Vector3(x * (a - r), y * (b - r), z * (c - r)))
    this.stow()
  }

  stow() {
    this.p.copy(this.home)
    this.q.copy(this.homeward)
    this.v.set(0, 0, 0)
    this.w.set(0, 0, 0)
    Object.assign(this, { stowed: true, asleep: true, out: 0, pace: 0, calm: 0 })
    this.show()
  }

  show() {
    this.group.position.copy(this.p)
    this.group.quaternion.copy(this.q)
  }

  /** what a push of one at a place does to how fast it turns */
  answers(lever, push, out) {
    out.crossVectors(lever, push).applyQuaternion(other.copy(this.q).conjugate())
    return out.set(out.x * this.spin[0], out.y * this.spin[1], out.z * this.spin[2]).applyQuaternion(this.q)
  }

  yields(lever, way) {
    return 1 / this.mass + this.answers(lever, way, turned).cross(lever).dot(way)
  }

  shove(lever, way, much) {
    this.v.addScaledVector(way, much / this.mass)
    this.w.addScaledVector(this.answers(lever, way, turned), much)
  }

  inside(p) {
    local.copy(p).sub(this.p).applyQuaternion(other.copy(this.q).conjugate())
    const x = Math.abs(local.x) - this.half[0], y = Math.abs(local.y) - this.half[1], z = Math.abs(local.z) - this.half[2]
    return Math.hypot(Math.max(x, 0), Math.max(y, 0), Math.max(z, 0)) + Math.min(Math.max(x, y, z), 0)
  }
}

/** takes what belongs to one thing out of the cabin's fixed picture and hands it to its own group */
function lift(thing, cabin, model) {
  const back = new THREE.Matrix4().makeTranslation(CREW.x, CREW.y, 0).multiply(thing.at).invert(), to = new THREE.Matrix4(), ship = model.matrixWorld.clone().invert(), p = new THREE.Vector3(), margin = 0.0012, parts = []
  cabin.traverse(part => { if (part.isMesh && thing.mats.includes(part.userData.look)) parts.push(part) })
  for (const part of parts) {
    const { position } = part.geometry.attributes, { array } = part.geometry.index, mine = [], rest = [], held = new Uint8Array(position.count)
    to.copy(back).multiply(ship).multiply(part.matrixWorld)
    for (let i = 0; i < position.count; i++) {
      p.fromBufferAttribute(position, i).applyMatrix4(to)
      held[i] = Math.abs(p.x) < thing.half[0] + margin && Math.abs(p.y) < thing.half[1] + margin && Math.abs(p.z) < thing.half[2] + margin ? 1 : 0
    }
    for (let i = 0; i < array.length; i += 3) (held[array[i]] && held[array[i + 1]] && held[array[i + 2]] ? mine : rest).push(array[i], array[i + 1], array[i + 2])
    if (!mine.length) continue
    const piece = part.clone(false)
    piece.geometry = new THREE.BufferGeometry()
    Object.assign(piece.geometry.attributes, part.geometry.attributes)
    piece.geometry.setIndex(mine)
    part.geometry.setIndex(rest)
    part.parent.add(piece)
    piece.updateMatrixWorld(true)
    thing.group.attach(piece)
  }
}

/** the few things in the crew sphere that nobody has screwed down */
export function createLoose(tap) {
  const things = THINGS.map(thing => new Thing(thing)), group = new THREE.Group(), motion = new DeckMotion()
  group.position.set(CREW.x, CREW.y, 0)
  group.add(...things.map(thing => thing.group))
  let owed = 0

  function leaves(thing, dt) {
    if (thing.drawn) {
      aim.set(0, 1, 0).applyQuaternion(thing.homeward)
      const lifts = pull.dot(aim), drag = thing.holds
      thing.pace = thing.out || lifts > drag ? thing.pace + (lifts - Math.sign(thing.pace || lifts) * Math.min(drag, Math.abs(lifts))) * dt : 0
      thing.out = Math.max(thing.out + thing.pace * dt, 0)
      if (!thing.out) thing.pace = 0
      thing.p.copy(thing.home).addScaledVector(aim, thing.out)
      if (thing.out < thing.drawn) return
      thing.v.copy(aim).multiplyScalar(thing.pace).addScaledVector(spot.copy(thing.home).normalize(), -0.25)
    } else {
      const out = -pull.dot(spot.copy(thing.home).normalize()), across = Math.sqrt(Math.max(pull.lengthSq() - out * out, 0))
      if (Math.max(out, 0) + Math.max(across - 9.2, 0) * 1.6 < thing.holds) return
      thing.v.copy(spot).multiplyScalar(-0.15)
    }
    thing.stowed = thing.asleep = false
  }

  /** stops a place on one thing from going into whatever it has met */
  function meet(a, b, way, deep) {
    moving.crossVectors(a.w, arm).add(a.v)
    if (b) moving.sub(slide.crossVectors(b.w, armB).add(b.v))
    const into = moving.dot(way), gives = a.yields(arm, way) + (b ? b.yields(armB, way) : 0), push = Math.max(-(into < -0.5 ? 1.28 : 1) * into + Math.min(Math.max(deep - 0.0005, 0) * 40, 0.6), 0) / gives
    if (into < -0.7) tap(a, -into)
    if (!push) return
    a.shove(arm, way, push)
    b?.shove(armB, way, -push)
    slide.copy(moving).addScaledVector(way, -into)
    const pace = slide.length()
    if (pace < 1e-5) return
    slide.divideScalar(pace)
    const rub = Math.min(pace / (a.yields(arm, slide) + (b ? b.yields(armB, slide) : 0)), 0.42 * push)
    aim.copy(slide)
    a.shove(arm, aim, -rub)
    b?.shove(armB, aim, rub)
  }

  function step(dt) {
    for (const a of things) {
      motion.at(CREW.x - 0 + a.p.x, CREW.y + a.p.y, a.p.z, felt)
      pull.fromArray(felt)
      if (a.stowed) leaves(a, dt)
      if (a.asleep) {
        if (a.stowed || pull.distanceTo(a.lay) < 0.8) continue
        a.asleep = false
        a.calm = 0
      }
      a.v.addScaledVector(pull, dt)
      arm.copy(motion.spin).cross(a.v)
      a.v.addScaledVector(arm, -2 * dt)
      a.w.multiplyScalar(1 - 0.5 * dt)
      a.v.clampLength(0, FASTEST)
      a.w.clampLength(0, 40)
      for (const point of a.points) {
        arm.copy(point).applyQuaternion(a.q)
        spot.copy(a.p).add(arm)
        const open = clearance(spot) - a.r
        if (open < 0) meet(a, null, facing(clearance, spot, open + a.r, normal), -open)
        for (const b of things) {
          if (b === a || b.stowed || b.p.distanceTo(spot) > b.half[1] + 0.09) continue
          const gap = b.inside(spot) - a.r
          if (gap >= 0) continue
          armB.copy(spot).sub(b.p)
          b.asleep = false
          meet(a, b, facing(at => b.inside(at), spot, gap + a.r, normal), -gap)
        }
      }
      a.p.addScaledVector(a.v, dt)
      const h = dt / 2, { q, w } = a
      q.set(q.x + h * (w.x * q.w + w.y * q.z - w.z * q.y), q.y + h * (w.y * q.w + w.z * q.x - w.x * q.z), q.z + h * (w.z * q.w + w.x * q.y - w.y * q.x), q.w - h * (w.x * q.x + w.y * q.y + w.z * q.z)).normalize()
      a.calm = a.v.lengthSq() + 0.002 * w.lengthSq() < 0.0016 ? a.calm + dt : 0
      if (a.calm < SETTLES) continue
      a.asleep = true
      ;(a.lay ??= new THREE.Vector3()).copy(pull)
      a.v.set(0, 0, 0)
      a.w.set(0, 0, 0)
    }
  }

  return {
    group, things, motion,
    lift(cabin, model) {
      model.updateMatrixWorld(true)
      for (const thing of things) lift(thing, cabin, model)
    },
    stow() {
      for (const thing of things) thing.stow()
      motion.known = false
    },
    advance(ship, dt) {
      if (dt <= 0) return
      motion.follow(ship, dt)
      owed = Math.min(owed + dt, MOST_STEPS * STEP)
      for (; owed >= STEP; owed -= STEP) step(STEP)
      for (const thing of things) thing.show()
    },
  }
}
