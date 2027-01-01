import * as THREE from 'three'
import { seenHeight } from './sea.js'
import { DRIVE } from './stocherkahn-motion.js'
import { knock } from './stocherkahn-sounds.js'

const { clamp, damp, lerp, smoothstep } = THREE.MathUtils
const HALF = 3.3, HAND = new THREE.Vector3(-4.22, 1.86, 0.62), ALONG = new THREE.Vector3(1, 0, 0)
const STOWED = { at: new THREE.Vector3(0.1, 0.379, 0.31), way: new THREE.Vector3(1, 0.009, -0.036).normalize() }
const PLANTS_AT = 0.10, REACHES = 3.35, HAULED = 1.96, LONGEST = 5.4, SPLAY = 0.05
const TRAILS = { lean: 0.60, reach: 3.0 }, DUCKED = 1.30, STOWS_BELOW = 0.12, TAKEN_UP_ABOVE = 0.35, LIFT = 1.6, SECONDS_TO_STOW = 2.2

/** the long spruce pole: planted, pushed past, hauled up hand over hand and dropped again */
export function createPole(thing, { ship, boat, drift, emit, point, sound }) {
  const planted = new THREE.Vector3(), foot = new THREE.Vector3(), way = new THREE.Vector3(), wet = new THREE.Vector3(), lying = new THREE.Quaternion().setFromUnitVectors(ALONG, STOWED.way), held = new THREE.Quaternion()
  let lean, splay, reach, pushing, from, laid, stowing, dripping, under

  function reset() {
    Object.assign(foot, HAND)
    lean = PLANTS_AT
    splay = SPLAY
    reach = REACHES
    pushing = under = false
    from = { lean, reach }
    dripping = 0
    stowing = ship.poled < TAKEN_UP_ABOVE
    laid = stowing ? 1 : 0
  }

  const footAt = () => foot.set(HAND.x - Math.sin(lean) * reach, HAND.y - Math.cos(lean) * reach, HAND.z + Math.sin(splay) * reach)

  function push(dt, heard) {
    if (!pushing) {
      pushing = true
      boat.localToWorld(planted.copy(footAt()))
      sound.chime('pole', knock, 0.10 * heard, 1500)
    }
    planted.x -= drift.x * dt
    planted.z -= drift.y * dt
    boat.worldToLocal(foot.copy(planted)).sub(HAND)
    reach = clamp(foot.length(), HAULED, LONGEST)
    lean = Math.atan2(-foot.x, -foot.y)
    splay = Math.asin(clamp(foot.z / reach, -0.05, 0.4))
    from = { lean, reach }
  }

  function haul(u, dt) {
    pushing = false
    const wanted = u < 0.62 ? lerp(from.reach, HAULED, smoothstep(u, 0, 0.62)) : lerp(HAULED, REACHES, ((u - 0.62) / 0.38) ** 1.6)
    lean = damp(lean, lerp(from.lean, PLANTS_AT, smoothstep(u, 0.2, 0.85)), 12, dt)
    reach = damp(reach, wanted, 14, dt)
    splay = damp(splay, SPLAY + 0.10 * Math.abs(ship.rudder), 4, dt)
  }

  function trail(dt) {
    pushing = false
    lean = damp(lean, ship.ducks ? DUCKED : TRAILS.lean, ship.ducks ? 2.4 : 1.6, dt)
    reach = damp(reach, TRAILS.reach, 1.6, dt)
    splay = damp(splay, SPLAY, 2, dt)
    from = { lean, reach }
  }

  function wetten(dt) {
    boat.localToWorld(wet.copy(foot))
    const level = seenHeight(wet.x, wet.z), dipped = wet.y < level
    if (dipped !== under) for (let i = dipped ? 9 : 4; i > 0; i--) {
      point.set(wet.x + 0.08 * (Math.random() - 0.5), level + 0.02, wet.z + 0.08 * (Math.random() - 0.5))
      emit(0.5 * (Math.random() - 0.5), 0.3 + 0.8 * Math.random() ** 2, 0.5 * (Math.random() - 0.5), 0.10, i < 3 ? 'spatter' : 'drop', 0.24 + 0.14 * Math.random())
    }
    under = dipped
    dripping = dipped ? 1 : dripping * Math.exp(-1.2 * dt)
    if (reach < TRAILS.reach && Math.random() < 22 * dripping * dt) {
      point.copy(foot).addScaledVector(way, 1.4 * Math.random())
      boat.localToWorld(point)
      if (point.y > seenHeight(point.x, point.z)) emit(0, -0.1, 0, 0.04, 'drop', 0.24)
    }
  }

  reset()
  return {
    reset,
    get stowed() { return laid > 0.98 },
    update(dt, heard) {
      if (thing.loose) return
      if (stowing ? ship.poled > TAKEN_UP_ABOVE : ship.poled < STOWS_BELOW) stowing = !stowing
      laid = clamp(laid + (stowing ? 1 : -1) * dt / SECONDS_TO_STOW, 0, 1)
      const working = laid === 0 && ship.effort > 0.12 && !ship.ducks
      if (!working) trail(dt)
      else if (ship.phase < DRIVE) push(dt, heard)
      else haul((ship.phase - DRIVE) / (1 - DRIVE), dt)
      way.copy(HAND).sub(footAt()).normalize()
      held.setFromUnitVectors(ALONG, way)
      const s = smoothstep(laid, 0, 1)
      thing.group.position.copy(foot).addScaledVector(way, HALF).lerp(STOWED.at, s)
      thing.group.position.y += LIFT * Math.sin(Math.PI * s)
      thing.group.quaternion.slerpQuaternions(held, lying, s)
      if (laid < 0.05) wetten(dt)
    },
  }
}
