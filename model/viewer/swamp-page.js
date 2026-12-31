import * as THREE from 'three'
import { sail } from './inland.js'
import { SUNWARD } from './swamp-sky.js'
import { TILE, TRUNK, bankAt, channelAt, drawnBankAt, kneesNear, level, logsNear, stiltsNear, trunksNear } from './swamp-land.js'
import { flowAt } from './swamp-flow.js'
import { kneeGirth, postsOf, roomEverywhere, trunkGirth } from './swamp-solid.js'
import { createSwamp } from './swamp.js'
import { createChorus } from './swamp-sounds.js'
import { shadeByCanopy, softenShadows } from './swamp-shade.js'
import { createGlow } from './glow.js'
import { createAir, markCover } from './swamp-air.js'

const bayou = Array.from({ length: 2 * TILE }, (_, i) => [i / 2, channelAt(i / 2)])

/** leans away from trunks ahead, and tells how crowded it is there */
function beware(here, heading, { broad }, watched) {
  const c = Math.cos(heading), s = Math.sin(heading)
  let aside = 0, crowded = 0
  trunksNear(here.x, here.y, watched, (tree, dx, dz) => {
    const along = dx * c - dz * s, left = -dx * s - dz * c, clear = TRUNK[tree.kind] * tree.size * 1.75 + broad + 0.9
    if (along < 0.5 || Math.abs(left) > clear) return
    const risk = (1 - Math.abs(left) / clear) * (1 - along / watched)
    aside -= Math.sign(left) * 1.4 * risk
    crowded = Math.max(crowded, risk)
  })
  return { aside, crowded }
}

const from = new THREE.Vector3(), flies = new THREE.Vector3()
function shake(tree, hit, { here, spray, drift }) {
  for (let i = 0; i < 40 * Math.min(hit, 5); i++) {
    const a = Math.random() * 6.283, r = 3 * Math.sqrt(Math.random())
    spray.emit(from.set(tree.x - here.x + TILE * Math.round((here.x - tree.x) / TILE) + r * Math.cos(a), 5 + 7 * Math.random(), tree.z - here.y + TILE * Math.round((here.y - tree.z) / TILE) + r * Math.sin(a)), flies.set(-drift.x, 0, -drift.y), 0.5, 'drop', 0.5)
  }
}

function obstruct(about) {
  const { here, reach, low, tall, strike, world: { driftwood }, beneath } = about
  trunksNear(here.x, here.y, reach, (tree, dx, dz) => strike(dx, dz, trunkGirth(tree), tall, hit => shake(tree, hit, about)))
  stiltsNear(here.x, here.y, reach, (post, dx, dz) => strike(dx, dz, post.girth, post.tall ? tall : low))
  kneesNear(here.x, here.y, reach, (knee, dx, dz) => { if (kneeGirth(knee)) strike(dx, dz, kneeGirth(knee), low) })
  logsNear(here.x, here.y, reach, (log, dx, dz) => postsOf(log, (x, z, girth) => strike(dx + x, dz + z, girth, low)))
  if (!beneath) driftwood.near(here, reach, (log, dx, dz) => postsOf({ ...log, y: level.value }, (x, z, girth) => {
    const into = strike(dx + x, dz + z, girth, low), far = Math.hypot(dx + x, dz + z) || 1
    if (into) driftwood.pushed(log, (dx + x) / far * into * 0.6, (dz + z) / far * into * 0.6, x, z)
  }))
}

/** the camera slips round whichever side of a trunk is nearer instead of going through it */
function clearView(camera, here) {
  const passing = new Map(), aside = new THREE.Vector2(), beside = new THREE.Vector2()
  return {
    before() {
      camera.position.x -= aside.x
      camera.position.z -= aside.y
    },
    after(dt) {
      const { x, y, z } = camera.position, long = Math.hypot(x, z) || 1, ax = x / long, az = z / long, seen = new Set()
      beside.set(0, 0)
      trunksNear(here.x + x, here.y + z, 5, (tree, dx, dz) => {
        const room = TRUNK[tree.kind] * tree.size * (1.15 + 2.5 * Math.exp(-Math.max(y + level.value + 0.4, 0) / 1.25)) + 0.6, along = dx * ax + dz * az, across = dz * ax - dx * az
        if (Math.abs(along) >= room || Math.abs(across) >= 2 * room) return
        seen.add(tree)
        if (!passing.has(tree)) passing.set(tree, across > 0 ? -1 : 1)
        const side = passing.get(tree), needed = Math.max(Math.sqrt(room * room - along * along) + side * across, 0) * side
        beside.x -= az * needed
        beside.y += ax * needed
      })
      for (const tree of passing.keys()) if (!seen.has(tree)) passing.delete(tree)
      aside.lerp(beside, 1 - Math.exp(-9 * dt))
      camera.position.x += aside.x
      camera.position.z += aside.y
    },
  }
}

sail({
  name: 'swamp', exposure: 1.12, sunward: SUNWARD, deepest: 3.8,
  stages: [[-1.0, 'Drought'], [-0.25, 'Low water'], [0.35, 'Normal water'], [1.1, 'High water'], [Infinity, 'Flood']],
  land: { tile: TILE, bankAt, drawnBankAt, room: roomEverywhere },
  lanesFor: () => bayou, begins: () => ({ x: 0, y: channelAt(0) }),
  prepare(renderer, touchFirst) {
    renderer.shadowMap.type = touchFirst ? THREE.PCFSoftShadowMap : THREE.PCFShadowMap
    if (!touchFirst) softenShadows()
    shadeByCanopy()
  },
  boarded: vessel => markCover(vessel.root),
  clearAt(here, { length, broad }) {
    let clear = true
    trunksNear(here.x, here.y, 0.5 * length + broad + 2, () => { clear = false })
    return clear
  },
  beware, obstruct, clearView, flowAt,
  build({ renderer, scene, sound }) {
    const swamp = createSwamp({ renderer, scene }), air = createAir(renderer, swamp.sun, swamp.shade.canopy), glow = createGlow(renderer, { above: 2.2, strength: 0.16 }), chorus = createChorus(sound)
    return Object.assign(swamp, {
      draw(eye, here, time) {
        air.draw(scene, eye, { here, time })
        glow()
      },
      listen(dt, hush) { chorus(dt, hush, swamp.rot.heard) },
    })
  },
})
