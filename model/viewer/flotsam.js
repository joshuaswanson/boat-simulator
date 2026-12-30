import * as THREE from 'three'
import { WIND, seenHeight, weather } from './sea.js'

const UP = new THREE.Vector3(0, 1, 0), UPRIGHT = new THREE.Quaternion(), OUT_OF_SIGHT = 170, SUNK = 6

/** deck cargo that can be tossed over the side, then floats and drifts astern */
export function createFlotsam(things, { root, model, ship, drift, breadth, long, afloat }) {
  const near = new THREE.Vector3(), inverse = new THREE.Matrix4()
  const adrift = () => things.filter(({ loose, group }) => loose && group.visible)
  for (const thing of things) Object.assign(thing, { speed: new THREE.Vector3(), spin: new THREE.Vector3(), loose: false })

  function jostle(dt) {
    const floating = adrift()
    floating.forEach((one, i) => {
      for (const other of floating.slice(i + 1)) {
        const x = one.group.position.x - other.group.position.x, z = one.group.position.z - other.group.position.z, apart = Math.hypot(x, z) || 0.01, overlap = ((one.long ?? long) + (other.long ?? long)) / 2 - apart
        if (overlap < 0 || Math.abs(one.group.position.y - other.group.position.y) > 0.5) continue
        const push = 14 * overlap * dt / apart
        one.speed.x += x * push
        one.speed.z += z * push
        other.speed.x -= x * push
        other.speed.z -= z * push
      }
    })
  }

  /** the hull shoulders aside whatever floats against it */
  function fendOff({ group, speed }, dt) {
    if (ship.deep > 2 || ship.over > 2) return
    const { x, z } = near.copy(group.position).applyMatrix4(inverse.copy(model.matrixWorld).invert()), inside = breadth(x, 0.4) + 0.4 - Math.abs(z)
    if (inside < 0 || breadth(x, 0.4) < 0.1) return
    const out = Math.sign(z) * Math.min(inside * 30, 24) * dt, c = Math.cos(ship.heading), s = Math.sin(ship.heading)
    speed.x += s * out
    speed.z += c * out
  }

  return {
    stow(thing) {
      model.add(thing.group)
      thing.group.position.copy(thing.at)
      thing.group.quaternion.copy(thing.turn ?? UPRIGHT)
      thing.group.visible = true
      thing.loose = false
    },
    toss(thing, side, lift = 1) {
      thing.loose = true
      root.attach(thing.group)
      thing.speed.set(ship.speed * 0.9 + (Math.random() - 0.5), lift * (5.2 + 1.4 * Math.random()), side * (1.3 + 0.5 * Math.random())).applyAxisAngle(UP, ship.heading)
      thing.speed.x -= drift.x
      thing.speed.z -= drift.y
      thing.spin.set(3 * (Math.random() - 0.5), 2 * (Math.random() - 0.5), 3 * (Math.random() - 0.5))
    },
    advance(t, dt) {
      jostle(dt)
      adrift().forEach((thing, i) => {
        const { group, speed, spin } = thing, { position: at } = group, sea = seenHeight(at.x, at.z), high = thing.afloat ?? afloat
        speed.y -= 9.81 * dt
        if (thing.sinks && at.y < sea) {
          speed.multiplyScalar(Math.exp(-3 * dt))
          if (at.y < sea - SUNK) group.visible = false
        } else if (at.y < sea + high) {
          const hold = 1 - Math.exp(-2 * dt)
          speed.x += (0.045 * WIND.x * weather.wind - drift.x - speed.x) * hold
          speed.z += (0.045 * WIND.y * weather.wind - drift.y - speed.z) * hold
          speed.y += ((sea + high - at.y) * 42 - speed.y * 5) * dt + 9.81 * dt
          const slopeX = seenHeight(at.x + 0.6, at.z) - seenHeight(at.x - 0.6, at.z), slopeZ = seenHeight(at.x, at.z + 0.6) - seenHeight(at.x, at.z - 0.6)
          spin.x += (slopeZ * 2 - group.rotation.x * 6 - spin.x * 3) * dt
          spin.z += (slopeX * 2 - group.rotation.z * 6 - spin.z * 3) * dt
          spin.y = 0.25 * Math.sin(t * 0.4 + i * 2)
          fendOff(thing, dt)
        }
        at.addScaledVector(speed, dt)
        group.rotation.set(group.rotation.x + spin.x * dt, group.rotation.y + spin.y * dt, group.rotation.z + spin.z * dt)
        if (Math.hypot(at.x, at.z) > OUT_OF_SIGHT) group.visible = false
      })
    },
  }
}
