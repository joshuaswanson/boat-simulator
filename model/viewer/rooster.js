import * as THREE from 'three'
import { weather } from './sea.js'
import { COCK, HUT, KEEL, APART } from './vaka-plan.js'

const { damp, lerp, smoothstep } = THREE.MathUtils
const ROUND = [[1.75, 0.05], [2.3, 0.72], [3.35, 0.88], [4.55, 0.62], [5.15, 0], [4.55, -0.62], [3.35, -0.88], [2.3, -0.72]], DOOR = [0.25, 0], IN = [HUT.x, 0.1]
const PACE = 0.26, STRIDE = 0.15, HIDES_FROM = 6.2, PECKS = 2.3, NECK = new THREE.Vector3(0.115, 0.31, 0)

/** potters about the foredeck, stops to peck at nothing, and takes to the hut when it blows */
export function createRooster() {
  const group = new THREE.Group(), body = new THREE.Group(), neck = new THREE.Group(), legs = [-1, 1].map(() => new THREE.Group())
  neck.position.copy(NECK)
  legs.forEach((leg, i) => leg.position.set(0, 0.20, i ? 0.042 : -0.042))
  body.add(neck)
  group.add(body, ...legs)
  let at, next, towards, waiting, walked, bow, hiding

  function reset() {
    at = new THREE.Vector2(...ROUND[1])
    next = 2
    towards = 0
    waiting = 2
    walked = bow = 0
    hiding = weather.force > HIDES_FROM
    if (hiding) at.set(...IN)
  }
  reset()

  const target = () => {
    if (weather.force > HIDES_FROM + (hiding ? -0.6 : 0)) { hiding = true; return at.x > DOOR[0] + 0.05 && Math.hypot(at.x - ROUND[0][0], at.y - ROUND[0][1]) > 0.1 && at.x > ROUND[0][0] ? (at.x < 2.5 ? ROUND[0] : ROUND[at.y > 0 ? 1 : 7]) : at.x > DOOR[0] + 0.05 ? DOOR : IN }
    if (hiding) { if (at.x < DOOR[0]) return DOOR; if (at.x < ROUND[0][0] - 0.05) return ROUND[0]; hiding = false; next = 1 }
    return ROUND[next]
  }

  return {
    group, reset,
    seat(part) { part.name = part.material.name; (/head|comb|beak|eye/.test(part.name) ? neck : /legs/.test(part.name) ? legs[0] : body).attach(part) },
    /** the two legs come as one mesh, so the far one is moved to its own hip */
    part(mesh) {
      const { index, attributes: { position } } = mesh.geometry, sides = [[], []], p = new THREE.Vector3()
      for (let i = 0; i < index.count; i += 3) { p.fromBufferAttribute(position, index.getX(i)).applyMatrix4(mesh.matrixWorld); sides[p.z > COCK.z ? 1 : 0].push(index.getX(i), index.getX(i + 1), index.getX(i + 2)) }
      sides.forEach((list, i) => { const one = mesh.clone(); one.geometry = mesh.geometry.clone(); one.geometry.setIndex(list); mesh.parent.add(one); legs[i].attach(one) })
      mesh.removeFromParent()
    },
    update(t, dt, ship) {
      if (ship.over > 0.5) {
        const out = smoothstep(ship.over, 0.5, 3.2)
        group.position.set(0.4, lerp(COCK.y, KEEL, out), lerp(at.y, ship.overSide * APART, out))
        group.rotation.set(Math.PI * out, 0.6, 0)
        neck.rotation.set(0, 0.7 * Math.sin(t * 0.9), 0)
        return
      }
      const goal = target(), x = goal[0] - at.x, y = goal[1] - at.y, far = Math.hypot(x, y), tossed = Math.abs(ship.roll.speed) + Math.abs(ship.pitch.speed)
      waiting -= dt
      const walking = waiting < 0 || hiding && at.x > IN[0] + 0.1, turning = Math.atan2(-y, x) - towards, off = Math.atan2(Math.sin(turning), Math.cos(turning))
      if (walking && far > 0.05) {
        towards += off * (1 - Math.exp(-4 * dt))
        const pace = PACE * (hiding ? 2.4 : 1) * Math.max(Math.cos(off), 0) * dt
        at.x += Math.cos(towards) * pace
        at.y -= Math.sin(towards) * pace
        walked += pace
      } else if (walking && !hiding) {
        waiting = 2 + 7 * Math.random()
        next = (next + (Math.random() < 0.75 ? 1 : ROUND.length - 1)) % ROUND.length
      }
      const stepping = walking && far > 0.05, phase = 2 * Math.PI * walked / STRIDE, pecking = !stepping && !hiding && Math.sin(t * 0.8 + 2) > 0.1
      bow = damp(bow, pecking ? Math.max(Math.sin(t * PECKS * 2), 0) ** 0.6 : 0, 14, dt)
      group.position.set(at.x, COCK.y + 0.004, at.y)
      group.rotation.set(-0.5 * ship.roll.value, towards, -0.5 * ship.pitch.value, 'YXZ')
      body.position.y = (stepping ? 0.006 * Math.abs(Math.sin(phase)) : 0) - (hiding && !stepping ? 0.10 : 0)
      body.rotation.z = -0.42 * bow
      neck.rotation.set(0, bow > 0.1 ? 0 : 0.55 * Math.round(1.4 * Math.sin(t * 0.55)), -1.25 * bow)
      neck.position.set(NECK.x + (stepping ? 0.022 * (2 * Math.abs((walked / STRIDE * 2) % 1 - 0.5) - 0.5) : 0), NECK.y, 0)
      legs.forEach((leg, i) => { leg.rotation.z = stepping ? 0.42 * Math.sin(phase + i * Math.PI) : 0; leg.visible = !(hiding && !stepping); leg.position.y = 0.20 + (stepping ? 0.012 * Math.max(Math.cos(phase + i * Math.PI), 0) : 0) })
      group.position.y += Math.min(tossed, 1) * 0.01 * Math.sin(t * 9)
    },
  }
}
