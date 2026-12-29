import * as THREE from 'three'
import { seenHeight, waterFlow, weather, WIND } from './sea.js'

const LOST_FROM_SIGHT = 160

export function createWreckage(scene, dinghy) {
  const adrift = [], flow = new THREE.Vector3(), normal = new THREE.Vector3(), box = new THREE.Box3(), turn = new THREE.Quaternion(), lie = new THREE.Vector3(), swing = new THREE.Vector3()
  return {
    adrift,
    release(piece) {
      const { group } = piece, holder = new THREE.Group(), centre = box.setFromObject(group).getCenter(new THREE.Vector3())
      holder.position.copy(centre)
      scene.add(holder)
      holder.updateMatrixWorld()
      holder.attach(group)
      const out = centre.clone().setY(0).normalize()
      adrift.push({
        piece, holder, thin: piece.flat.clone().applyQuaternion(group.getWorldQuaternion(turn)), draught: 0.02 + 0.03 * Math.random(),
        velocity: piece.leaving?.clone() ?? dinghy.motion.clone().addScaledVector(out, 1 + 2.5 * Math.random()).add(lie.set(0, 1.5 + 3 * Math.random(), 0)),
        spin: new THREE.Vector3().randomDirection().multiplyScalar((piece.leaving ? 0.4 : 1) * (1.5 + 4 * Math.random())),
      })
    },
    update(dt) {
      for (const p of adrift) {
        const { holder, velocity, spin } = p, at = holder.position, height = seenHeight(at.x, at.z)
        at.x += (velocity.x - dinghy.velocity.x) * dt
        at.y += velocity.y * dt
        at.z += (velocity.z - dinghy.velocity.y) * dt
        const depth = height - p.draught - at.y
        velocity.y -= 9.81 * dt
        if (depth > -0.03) {
          waterFlow(at.x, at.z, flow)
          const grip = 1 - Math.exp(-3.2 * dt)
          velocity.x += (flow.x + 0.012 * WIND.x * weather.wind - velocity.x) * grip
          velocity.z += (flow.z + 0.012 * WIND.y * weather.wind - velocity.z) * grip
          velocity.y += ((flow.y + Math.min(depth, 0.6) * 6 - velocity.y) * 9 + 9.81) * dt
          normal.set(seenHeight(at.x - 0.3, at.z) - seenHeight(at.x + 0.3, at.z), 0.6, seenHeight(at.x, at.z - 0.3) - seenHeight(at.x, at.z + 0.3)).normalize()
          const thin = lie.copy(p.thin).applyQuaternion(holder.quaternion), way = Math.sign(thin.dot(normal)) || 1
          spin.multiplyScalar(Math.exp(-2.6 * dt)).addScaledVector(swing.crossVectors(thin, normal).multiplyScalar(way), 9 * dt)
        }
        const angle = spin.length() * dt
        if (angle > 1e-6) holder.quaternion.premultiply(turn.setFromAxisAngle(swing.copy(spin).normalize(), angle))
        holder.visible = Math.hypot(at.x, at.z) < LOST_FROM_SIGHT
      }
    },
    gather() {
      for (const { piece, holder } of adrift) {
        piece.parent.add(piece.group)
        piece.group.position.copy(piece.home)
        piece.group.quaternion.identity()
        scene.remove(holder)
      }
      adrift.length = 0
    },
  }
}
