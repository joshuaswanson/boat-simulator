import * as THREE from 'three'
import { GRIP, LINES, REACH } from './kayak-plan.js'
import { immersed } from './kayak-motion.js'
import { dip } from './kayak-sounds.js'
import { seenHeight } from './sea.js'

const { clamp, lerp, smoothstep } = THREE.MathUtils
const FORWARD = new THREE.Vector3(1, 0, 0), SWING = 0.86, SHIFTS = 0.17, TURNS = 0.07, BURIED = 0.15, STEEPEST = 0.97, IDLE_DIP = 0.22, BLADE = 0.23, GUNWALE = { y: 0.25, z: 0.285 }
const REST = { at: new THREE.Vector3(LINES.rest[0], LINES.rest[1], 0), laidFlat: 1.45 }, FOLLOWS = 24, TAKEN_UP = [0.04, 0.22]
const ALONGSIDE = { x: -0.68, y: 0.06, swing: Math.PI / 2 }, SWEPT = { x: 0.12, y: 0.20, swing: 0.30 }, OUTBOARD = 0.42, HALF = 1.12, LIFTED = 0.36, BEARS = 1.2

/** the double paddle: planted at the toes, drawn back to the hip, lifted out and planted again on the other side */
export function createPaddle(thing, { ship, boat, drift, emit, point, sound, pond }) {
  const { group } = thing, at = new THREE.Vector3(), out = new THREE.Vector3(), ahead = new THREE.Vector3(), over = new THREE.Vector3(), turn = new THREE.Quaternion(), rest = new THREE.Quaternion(), basis = new THREE.Matrix4()
  const middle = new THREE.Vector3(), neck = new THREE.Vector3(), tip = new THREE.Vector3(), heart = new THREE.Vector3()
  const blades = [1, -1].map(side => ({ side, level: 0, under: false, wet: 0, x: null, z: null }))
  let depth = 0.8, fresh = true
  group.position.copy(REST.at)

  const aim = (swing, down) => out.set(Math.cos(down) * Math.sin(swing), -Math.sin(down), Math.cos(down) * Math.cos(swing))

  function held(rolled = 0) {
    ahead.copy(FORWARD).addScaledVector(out, -out.x).normalize()
    over.crossVectors(out, ahead)
    turn.setFromRotationMatrix(basis.makeBasis(ahead, over, out))
    return rolled ? turn.multiply(rest.setFromAxisAngle(heart.set(0, 0, 1), rolled)) : turn
  }

  function stroking() {
    const angle = 2 * Math.PI * ship.stroke, side = Math.sin(angle) < 0 ? -1 : 1, sunk = immersed(ship.stroke)
    at.set(GRIP.x + TURNS * Math.sin(2 * angle), GRIP.y, side * SHIFTS * sunk)
    const [starboard, port] = blades, blade = side > 0 ? starboard : port
    boat.localToWorld(heart.copy(at))
    const swing = (SWING + 0.12 * Math.abs(ship.sweeping)) * Math.cos(angle), overTheSide = Math.atan((GRIP.y - GUNWALE.y) * Math.cos(swing) / (GUNWALE.z - SHIFTS * sunk))
    const buried = Math.min(Math.asin(clamp((heart.y - blade.level + BURIED) / REACH, 0.30, STEEPEST)), overTheSide)
    depth = lerp(lerp(buried, IDLE_DIP, ship.idles(side)), IDLE_DIP, 1 - smoothstep(ship.effort, 0.05, 0.3))
    aim(swing, side * depth * sunk)
  }

  /** laid along the hull while she hangs upside down, then swung out by its near end so that the far blade bears on the surface until she is up */
  function rollingUp() {
    const side = ship.overSide, swept = smoothstep(ship.rolling, 0, 0.5), bears = BEARS * Math.sin(Math.PI * smoothstep(ship.rolling, 0, 1))
    const clears = LIFTED * (1 - smoothstep(ship.over, 0.45, 1.1) + smoothstep(ship.rolling, 0.7, 1))
    aim(side * lerp(ALONGSIDE.swing, SWEPT.swing, swept), -side * bears)
    at.set(lerp(ALONGSIDE.x, SWEPT.x, swept), lerp(ALONGSIDE.y, SWEPT.y, swept) + clears, side * OUTBOARD).addScaledVector(out, side * HALF)
  }

  function place(dt) {
    let rolled = 0
    if (ship.over) rollingUp()
    else {
      stroking()
      const idle = 1 - smoothstep(ship.effort, ...TAKEN_UP)
      if (idle > 0) {
        out.lerp(heart.set(0, 0, 1), idle).normalize()
        at.lerp(REST.at, idle)
        rolled = REST.laidFlat * idle
      }
    }
    const quickly = fresh ? 1 : 1 - Math.exp(-(ship.over ? ship.rolling ? 18 : 6 : FOLLOWS) * dt)
    group.position.lerp(at, quickly)
    group.quaternion.slerp(held(rolled), quickly)
    fresh = false
  }

  function wash(blade, dt, heard) {
    const { side } = blade
    out.set(0, 0, side).applyQuaternion(group.quaternion)
    boat.localToWorld(middle.copy(group.position).addScaledVector(out, REACH))
    boat.localToWorld(neck.copy(group.position).addScaledVector(out, REACH - BLADE))
    boat.localToWorld(tip.copy(group.position).addScaledVector(out, REACH + BLADE))
    blade.level = seenHeight(middle.x, middle.z)
    const under = tip.y < blade.level + 0.02 && !ship.over, moved = blade.x === null ? 0 : 1, dx = middle.x - (blade.x ?? middle.x) + drift.x * dt * moved, dz = middle.z - (blade.z ?? middle.z) + drift.y * dt * moved, pace = Math.hypot(dx, dz) / Math.max(dt, 1e-3), wayX = dx / Math.max(pace * dt, 1e-4), wayZ = dz / Math.max(pace * dt, 1e-4)
    blade.x = middle.x
    blade.z = middle.z
    const sunk = clamp((blade.level - tip.y) / 0.36, 0, 1)
    if (under) {
      const shove = 0.0030 * Math.min(pace, 2.5) * sunk
      pond.touch(neck.x + wayX * 0.04, neck.z + wayZ * 0.04, tip.x + wayX * 0.04, tip.z + wayZ * 0.04, 0.055, shove, 0.010 * pace * sunk)
      pond.touch(neck.x - wayX * 0.05, neck.z - wayZ * 0.05, tip.x - wayX * 0.05, tip.z - wayZ * 0.05, 0.050, -1.2 * shove, 0.035 * pace * sunk)
      blade.wet = 1
    }
    if (under && !blade.under) {
      pond.touch(neck.x, neck.z, tip.x, tip.z, 0.045, -0.016, 0.24)
      sound.chime('dip', dip, (0.05 + 0.10 * ship.effort) * heard, 2600)
      for (let i = 0; i < 5; i++) {
        point.set(tip.x + 0.12 * (Math.random() - 0.5), blade.level + 0.015, tip.z + 0.12 * (Math.random() - 0.5))
        emit(0.9 * (Math.random() - 0.5) - ship.speed, 0.15 + 0.40 * Math.random() ** 2, side * 0.6 * Math.random(), 0.12, i < 2 ? 'spatter' : 'drop', 0.22 + 0.16 * Math.random())
      }
    }
    if (!under && blade.under) {
      pond.touch(neck.x, neck.z, tip.x, tip.z, 0.045, 0.010, 0.16)
      pond.swirl(middle.x, middle.z, 0.11, side)
      pond.swirl(middle.x - wayX * 0.16, middle.z - wayZ * 0.16, 0.08, -side)
      for (let i = 0; i < 7; i++) {
        point.copy(tip).lerp(neck, Math.random())
        emit(-0.3 - 0.9 * Math.random() - 0.5 * ship.speed, 0.2 + 0.45 * Math.random(), side * 0.35 * Math.random(), 0.12, 'drop', 0.24 + 0.14 * Math.random())
      }
    }
    if (!under && blade.wet > 0.03) {
      blade.wet *= Math.exp(-1.5 * dt)
      if (Math.random() < 40 * blade.wet * dt) {
        point.copy(tip).lerp(neck, Math.random() ** 2)
        if (point.y > blade.level) {
          pond.touch(point.x, point.z, point.x, point.z, 0.020, -0.007, 0.03)
          emit(0, -0.1, 0, 0.04, 'drop', 0.22)
        }
      }
    }
    blade.under = under
  }

  return {
    reset() {
      fresh = true
      for (const blade of blades) Object.assign(blade, { under: false, wet: 0, x: null, z: null, level: 0 })
    },
    update(dt, heard) {
      if (thing.loose || dt <= 0) return
      place(dt)
      group.updateMatrixWorld()
      for (const blade of blades) wash(blade, dt, heard)
    },
  }
}
