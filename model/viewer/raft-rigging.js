import * as THREE from 'three'
import { pieces } from './raft-cargo.js'
import { DECK } from './raft-plan.js'
import { createRope } from './raft-rope.js'

const LINK = 0.10, THICK = 0.0065

export function createRigging(lashings, sail, root, ship) {
  const { geometry } = lashings, { rest, uv1 } = geometry.attributes, kept = [], lines = []
  for (const piece of pieces(lashings)) {
    const upper = new THREE.Vector3(0, -9, 0), lower = new THREE.Vector3(0, 9, 0)
    let top = 0
    for (const corner of piece.corners) {
      SPOT.fromBufferAttribute(rest, corner)
      if (SPOT.y > upper.y) {
        upper.copy(SPOT)
        top = corner
      }
      if (SPOT.y < lower.y) lower.copy(SPOT)
    }
    if (lower.y < DECK + 0.08 && upper.y - lower.y > 0.4) lines.push({ corners: piece.corners, upper, lower, lit: [uv1.getX(top), uv1.getY(top)] })
    else for (const corner of piece.corners) kept.push(corner)
  }
  geometry.setIndex(kept)
  sail.updateWorldMatrix(true, false)
  for (const line of lines) {
    const taut = new THREE.BufferGeometry()
    Object.assign(taut.attributes, geometry.attributes)
    taut.setIndex(line.corners)
    line.taut = new THREE.Mesh(taut, lashings.material)
    Object.assign(line.taut, { castShadow: true, receiveShadow: true, frustumCulled: false })
    line.taut.matrix.copy(lashings.matrix)
    line.taut.matrix.decompose(line.taut.position, line.taut.quaternion, line.taut.scale)
    sail.add(line.taut)
    const tied = sail.worldToLocal(line.upper.clone())
    line.slack = createRope(root, ship, lashings.material, {
      floor: DECK, lit: line.lit, points: Math.max(Math.round(line.upper.distanceTo(line.lower) / LINK) + 1, 5), link: LINK, thick: THICK,
      anchor(out) {
        sail.updateWorldMatrix(true, false)
        sail.localToWorld(out.copy(tied))
      },
    })
  }
  return {
    lines,
    part() {
      for (const { taut, slack, upper, lower } of lines) {
        taut.visible = false
        slack.slacken(upper, lower)
      }
    },
    rig() {
      for (const { taut, slack } of lines) {
        taut.visible = true
        slack.stow()
      }
    },
    update(dt) { for (const { slack } of lines) slack.update(dt) },
  }
}
const SPOT = new THREE.Vector3()
