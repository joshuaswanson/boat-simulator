import * as THREE from 'three'
import { channelAt, level, nearest, stiltsNear, trunksNear } from './swamp-land.js'

const { lerp, smoothstep } = THREE.MathUtils
const FASTEST = 1.35, AMONG_THE_TREES = 0.45, CHANNEL = 13

/** a flood runs down the bayou, and more slowly through the trees on either side */
export function flowAt(x, z, flow) {
  const strength = smoothstep(level.value, 0.35, 1.6)
  if (!strength) return flow.set(0, 0)
  const slope = channelAt(x + 0.5) - channelAt(x - 0.5), long = Math.hypot(1, slope), across = Math.abs(nearest(z - channelAt(x))) / long
  return flow.set(1, slope).multiplyScalar(strength * FASTEST * lerp(1, AMONG_THE_TREES, smoothstep(across, 0.55 * CHANNEL, 1.5 * CHANNEL)) / long)
}

const LOGS = 11, AWAY = 72, STARTS = [48, 70], POSTS = [-2.4, -0.8, 0.8, 2.4], GIRTH = 0.24
const flow = new THREE.Vector2(), place = new THREE.Matrix4(), turn = new THREE.Quaternion(), at = new THREE.Vector3(), size = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0)

/** fallen trees which a flood has lifted and carries along with it */
export function createDriftwood(land, geometry, material) {
  const mesh = new THREE.InstancedMesh(geometry, material, LOGS), logs = Array.from({ length: LOGS }, (_, k) => ({ x: 0, z: 0, turn: 6.283 * Math.random(), spin: 0, size: 0.55 + 0.5 * Math.random(), beat: 2.4 * k, lost: true }))
  Object.assign(mesh, { castShadow: true, receiveShadow: true, frustumCulled: false, count: 0 })
  land.add(mesh)
  /** one left behind is met again further on, and one that has run ahead comes down from behind */
  function launch(log, here, anywhere) {
    const far = STARTS[0] + (STARTS[1] - STARTS[0]) * Math.random(), back = anywhere ? (Math.random() * 2 - 1) * AWAY : log.x < here.x ? far : -far
    if (Math.abs(back) < 14) return
    log.x = here.x + back
    log.z = here.y + nearest(channelAt(log.x) - here.y) + 9 * (2 * Math.random() - 1)
    log.lost = false
  }
  function pushed(log, x, z, armX, armZ) {
    log.x += x
    log.z += z
    log.turn += (armZ * x - armX * z) / (6 * log.size)
  }
  return {
    logs, pushed,
    update(dt, t, here, base) {
      const afloat = Math.round(LOGS * smoothstep(level.value, 0.5, 1.3)), begins = mesh.count === 0
      mesh.count = afloat
      if (!afloat) return
      for (let k = 0; k < afloat; k++) {
        const log = logs[k]
        if (log.lost || begins || Math.hypot(log.x - here.x, log.z - here.y) > AWAY + 3) launch(log, here, begins)
        flowAt(log.x, log.z, flow)
        log.x += flow.x * dt
        log.z += flow.y * dt
        log.turn += 0.05 * Math.sin(t * 0.13 + log.beat) * dt
        const c = Math.cos(log.turn) * log.size, s = Math.sin(log.turn) * log.size
        const clearOf = (dx, dz, girth) => {
          for (const along of POSTS) {
            const armX = along * c, armZ = -along * s, offX = armX - dx, offZ = armZ - dz, far = Math.hypot(offX, offZ) || 1, into = girth + GIRTH * log.size - far
            if (into > 0) pushed(log, offX / far * into * 0.5, offZ / far * into * 0.5, armX, armZ)
          }
        }
        trunksNear(log.x, log.z, 6, (tree, dx, dz) => clearOf(dx, dz, 0.9 * tree.size))
        stiltsNear(log.x, log.z, 6, (post, dx, dz) => clearOf(dx, dz, post.girth))
        at.set(log.x - base.x, level.value - 0.05 * log.size + 0.012 * Math.sin(t * 1.1 + log.beat), log.z - base.y)
        mesh.setMatrixAt(k, place.compose(at, turn.setFromAxisAngle(UP, log.turn), size.setScalar(log.size)))
      }
      mesh.instanceMatrix.needsUpdate = true
    },
    near(here, reach, found) {
      for (let k = 0; k < mesh.count; k++) if (!logs[k].lost && Math.hypot(logs[k].x - here.x, logs[k].z - here.y) < reach) found(logs[k], logs[k].x - here.x, logs[k].z - here.y)
    },
  }
}
