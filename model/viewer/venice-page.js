import * as THREE from 'three'
import { sail } from './inland.js'
import { level } from './level.js'
import { WIND } from './sea.js'
import { createGlow } from './glow.js'
import { CROWN, SUNWARD, TILE, awayFrom, bankAt, crossesQuays, drawnBankAt, fromBox, fromHouses, fromLand, lanes, nearest, plan, roomFor, solidOf, bars } from './venice-land.js'
import { shadeByTown } from './venice-shade.js'
import { createSight } from './venice-sight.js'
import { createVenice } from './venice.js'
import { createStreets } from './venice-sounds.js'
import { createCrashes } from './venice-crash.js'
import { createGunnery } from './venice-shot.js'

const { clamp, lerp, smoothstep } = THREE.MathUtils, FINE = matchMedia('(pointer: coarse)').matches ? 2048 : 4096
const away = new THREE.Vector2()
const fitsSmall = ({ broad, length, high, draught, backs, slides }) => draught < 1.1 && broad < 1.4 && length < 12.5 && high < CROWN - 0.4 && backs && !slides

const TOWN = {}, LOW = { high: 0 }, HEADROOM = 0.1
/** whatever of her stands too high to go beneath an arch */
const overhead = ({ skyline, length }) => skyline.filter(({ high }) => high + level.value > CROWN - HEADROOM).map(({ x, wide }) => { const half = length / skyline.length / 2, girth = clamp(wide, 0.12, 3); return [x - half, 0, x + half, 0, girth] })

const ribs = new WeakMap()
/** her sides as they really taper, so that a fine bow can go where her full breadth cannot */
function sidesOf(shape) {
  const { shortened = 0 } = shape
  if (ribs.get(shape)?.shortened !== shortened) {
    const { stern, length: whole, outline, apart, broad, parts } = shape, length = whole - shortened, many = Math.max(Math.round(length / 0.8), 6)
    const sides = apart ? parts.slice(0, 1) : Array.from({ length: many }, (_, k) => {
      const share = (k + 0.5) / many, girth = clamp(outline[Math.round(share * length / whole * (outline.length - 1))], 0.08, broad), x = clamp(stern + share * length, stern + girth, stern + length - girth)
      return [x - 0.01, 0, x + 0.01, 0, girth]
    })
    ribs.set(shape, Object.assign(sides, { shortened }))
  }
  return ribs.get(shape)
}

/** Walls, quays and bridges are felt at places along the boat, each as if a post stood at the nearest point of the wall. */
function obstruct({ here, heading, reach, shape, tall, strike, world }) {
  const low = sidesOf(shape)
  const c = Math.cos(heading), s = Math.sin(heading)
  const feel = (field, parts, against) => {
    for (const part of parts) {
      const [x0, z0, x1, z1, girth] = part, steps = Math.max(Math.ceil(Math.hypot(x1 - x0, z1 - z0) / Math.max(0.8 * girth, 0.6)), 1)
      for (let k = 0; k <= steps; k++) {
        const x = lerp(x0, x1, k / steps), z = lerp(z0, z1, k / steps), dx = x * c + z * s, dz = z * c - x * s, far = field(here.x + dx, here.y + dz)
        if (far >= girth) continue
        awayFrom(field, here.x + dx, here.y + dz, away)
        const off = Math.max(far, 0.02)
        strike(dx - away.x * off, dz - away.y * off, 0, [part], null, against)
      }
    }
  }
  feel(crossesQuays(shape) ? fromHouses : fromLand, low, TOWN)
  if (tall.length > 1) feel(fromHouses, tall.slice(1), TOWN)
  world.adrift.overrun(here, heading, shape)
  world.adrift.near(here, reach, (dx, dz, girth, against) => strike(dx, dz, girth, low, null, against))
  for (const bridge of plan.bridges) {
    if (Math.hypot(nearest(bridge.x - here.x), nearest(bridge.z - here.y)) > 0.5 * shape.length + 9) continue
    for (const box of solidOf(bridge, LOW)) feel((x, z) => fromBox(box, x, z), low, TOWN)
    if (!bridge.fallen && bars(shape)) for (const box of solidOf(bridge, shape)) feel((x, z) => fromBox(box, x, z), overhead(shape), { bridge })
  }
}

const OFF_THE_STERN = 0.45, SECONDS_TO_SHIFT = 5
/** the streets lead the wind along them, so it follows a boat round the bends */
function breeze(dt, heading) {
  const from = Math.atan2(-WIND.y, WIND.x), off = heading + OFF_THE_STERN - from, eased = from + Math.atan2(Math.sin(off), Math.cos(off)) * (1 - Math.exp(-dt / SECONDS_TO_SHIFT))
  WIND.set(Math.cos(eased), -Math.sin(eased))
}

const SPARE = 0.35, GATHERS_WAY = 0.35, WIDE_WATER = 12, TURNS_SHORT = 12
/** whether she could be steered straight from one place to another without her sides touching a wall or a quay */
const clearRun = ({ broad }) => (from, x, z) => {
  const long = Math.hypot(x - from.x, z - from.y), many = Math.ceil(long / 0.7)
  for (let k = 1; k <= many; k++) if (fromLand(lerp(from.x, x, k / many), lerp(from.y, z, k / many)) < broad + SPARE) return false
  return true
}

/** whether a boat can be set down here with water enough about her to get under way, and on a canal she can also leave */
function clearAt(here, shape, heading) {
  const { length, broad } = shape, c = Math.cos(heading), s = Math.sin(heading)
  if (!fitsSmall(shape) && !lanes.large.some(([x, z]) => Math.hypot(nearest(x - here.x), nearest(z - here.y)) < WIDE_WATER)) return false
  if (length > TURNS_SHORT) {
    const far = ([x, z]) => Math.hypot(nearest(x - here.x), nearest(z - here.y)), k = lanes.large.reduce((best, place, i) => far(place) < far(lanes.large[best]) ? i : best, 0), [x0, z0] = lanes.large[k], [x1, z1] = lanes.large[(k + 1) % lanes.large.length], dx = nearest(x1 - x0), dz = nearest(z1 - z0)
    if (Math.abs(dx * c - dz * s) < 0.9 * Math.hypot(dx, dz)) return false
  }
  const solid = plan.bridges.filter(bridge => !bridge.fallen).flatMap(bridge => solidOf(bridge, shape))
  return [...Array.from({ length: 11 }, (_, k) => k / 10 - 0.5), 0.5 + GATHERS_WAY, 0.5 + 2 * GATHERS_WAY].every(share => {
    const x = here.x + share * length * c, z = here.y - share * length * s
    return fromLand(x, z) > broad + 0.25 && solid.every(box => fromBox(box, x, z) > broad + 0.25)
  })
}

/** leans off walls ahead and slows where they stand close */
function beware(here, heading, { broad, length }) {
  const c = Math.cos(heading), s = Math.sin(heading)
  let aside = 0, crowded = 0
  for (const along of [0.5 * length, 0.5 * length + 2.5]) {
    const x = here.x + along * c, z = here.y - along * s, near = 1 - smoothstep(fromLand(x, z), broad + 0.1, broad + 1.5)
    if (!near) continue
    awayFrom(fromLand, x, z, away)
    aside += 0.45 * near * clamp(-away.x * s - away.y * c, -1, 1)
    crowded = Math.max(crowded, 0.55 * near)
  }
  return { aside, crowded }
}

/** The camera stays wherever it is put; what stands in its way is left out of the picture instead. */
const sight = createSight()
let followed = null
function clearView(camera, here) {
  followed = camera
  return { before() {}, after: (dt, target, shape, heading) => sight.update(dt, camera.position, here, heading, shape) }
}

let crashes = null
sail({
  name: 'venice', beneath: { takes: [0.34, 0.19, 0.22], body: [0.070, 0.150, 0.115] }, smooth: true, roams: true, roundBends: 1.8, exposure: 1.0, sunward: SUNWARD, deepest: 5.2, behind: [-0.95, 0.19, 0.13],
  stages: [[-0.35, 'Low tide'], [0.35, 'Normal tide'], [0.95, 'High tide'], [Infinity, 'Acqua alta']],
  land: { tile: TILE, bankAt, drawnBankAt, room: roomFor },
  lanesFor: shape => fitsSmall(shape) ? lanes.small : lanes.large,
  begins: shape => fitsSmall(shape) ? { x: 62, y: -30 } : { x: 60, y: 20 },
  prepare(renderer) {
    renderer.shadowMap.type = THREE.PCFShadowMap
    shadeByTown(FINE)
  },
  clearAt,
  beware, clearRun, breeze, obstruct, clearView, roomBeside: fromLand,
  misfits: world => world.crush,
  struck: blow => crashes?.struck(blow),
  worsen: (dt, name, vessel) => crashes?.worsen(dt, name, vessel),
  mended: shape => crashes?.mended(shape),
  async build({ renderer, scene, sound, spray, drift }) {
    const venice = await createVenice({ renderer, scene, fine: FINE, spray, drift }), glow = createGlow(renderer, { above: 1.25, strength: 0.22 }), streets = createStreets(sound), { tower } = plan
    crashes = createCrashes({ ruins: venice.ruins, adrift: venice.adrift, sound })
    return Object.assign(venice, {
      crashes, gunnery: createGunnery({ ruins: venice.ruins, adrift: venice.adrift, crush: venice.crush, sound, shaken: crashes.shaken }),
      draw(eye, here, time, picture) {
        sight.shown = eye === followed
        picture()
        sight.shown = false
        glow()
      },
      listen(dt, hush, here) {
        const far = Math.hypot(nearest(tower.x - here.x), nearest(tower.z - here.y))
        streets(dt, hush, { near: 1 - smoothstep(far, 20, 260) })
      },
    })
  },
})
