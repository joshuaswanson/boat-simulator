import * as THREE from 'three'
import { sail } from './inland.js'
import { SUNWARD } from './swamp-sky.js'
import { footprint } from './misfit.js'
import { HOUSE, TILE, TRUNK, bankAt, channelAt, drawnBankAt, groundAt, nearest, kneesNear, level, logsNear, stiltsNear, trunksNear } from './swamp-land.js'
import { flowAt } from './swamp-flow.js'
import { downedNear, hasChanged, kneeGirth, postsOf, roomEverywhere, trunkGirth } from './swamp-solid.js'
import { createCrashes } from './swamp-crash.js'
import { createGunnery } from './swamp-shot.js'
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

const FIRM = {}, UNDERFOOT = 2, STANDS = 18, AGAIN = [-1, 0, 1].flatMap(i => [-1, 0, 1].map(j => [i, j]))
/** a bow that has been pushed in no longer reaches so far ahead */
function cutShort(parts, { shortened, stern, length }) {
  if (!shortened) return parts
  const ends = stern + length - shortened
  return parts.map(([x0, z0, x1, z1, girth]) => [Math.min(x0, ends - girth), z0, Math.min(x1, ends - girth), z1, girth])
}

function obstruct(about) {
  const { here, reach, shape, strike, world: { driftwood, felling }, beneath } = about, low = cutShort(about.low, shape), tall = cutShort(about.tall, shape)
  trunksNear(here.x, here.y, reach, (tree, dx, dz) => strike(dx, dz, trunkGirth(tree), tall, hit => shake(tree, hit, about), { tree }))
  stiltsNear(here.x, here.y, reach, (post, dx, dz) => strike(dx, dz, post.girth, post.tall ? tall : low, null, FIRM))
  kneesNear(here.x, here.y, reach, (knee, dx, dz) => { if (kneeGirth(knee)) strike(dx, dz, kneeGirth(knee), low, null, FIRM) })
  logsNear(here.x, here.y, reach, (log, dx, dz) => postsOf(log, (x, z, girth) => strike(dx + x, dz + z, girth, low, null, FIRM)))
  downedNear(here.x, here.y, reach, (dx, dz, girth, log) => {
    const into = strike(dx, dz, girth, low, null, log ? { weighs: log.heft } : FIRM), far = Math.hypot(dx, dz) || 1
    if (into && log) felling.push(log, dx / far * into * 0.6, dz / far * into * 0.6, dx + here.x - log.x, dz + here.y - log.z)
  })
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

let crashes = null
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
  beware, obstruct, clearView, flowAt, hasChanged,
  misfits: ({ felling, house }) => ({
    soft: 0.42, solid: groundAt, surface: () => level.value, flow: (x, z, out) => flowAt(x, z, out),
    press(body, heavy) {
      let fell = 0
      const { over } = footprint(body, UNDERFOOT), { at, heading } = body, c = Math.cos(heading), s = Math.sin(heading), width = Math.max(body.wide, 1)
      trunksNear(at.x, at.z, 0.6 * body.long, (tree, dx, dz) => {
        for (const [i, j] of AGAIN) {
          const x = dx + i * TILE, z = dz + j * TILE, low = over(at.x + x, at.z + z)
          if (low > tree.y + STANDS * tree.size) continue
          const aside = x * s + z * c
          if (felling.flatten(tree, { x: aside * s, z: aside * c }, 4000 * heavy, Math.abs(aside) > 0.55 * width)) fell++
        }
      })
      const dx = nearest(HOUSE.x - at.x), dz = nearest(HOUSE.z - at.z), low = over(at.x + dx, at.z + dz)
      if (low !== Infinity && house.crush(low)) fell += 6
      return 60 * fell
    },
  }),
  struck: blow => crashes?.struck(blow),
  worsen: (dt, name, vessel) => crashes?.worsen(dt, name, vessel),
  mended: shape => crashes?.mended(shape),
  build({ renderer, scene, sound, spray, drift }) {
    const swamp = createSwamp({ renderer, scene, spray, drift }), air = createAir(renderer, swamp.sun, swamp.shade.canopy), glow = createGlow(renderer, { above: 2.2, strength: 0.16 }), chorus = createChorus(sound)
    crashes = createCrashes({ felling: swamp.felling, sound })
    return Object.assign(swamp, {
      crashes, gunnery: createGunnery({ scene, spray, drift, water: swamp.water, felling: swamp.felling, house: swamp.house, sound }),
      draw(eye, here, time) {
        air.draw(scene, eye, { here, time })
        glow()
      },
      listen(dt, hush) { chorus(dt, hush, swamp.rot.heard) },
    })
  },
})
