import * as THREE from 'three'
import { sail } from './inland.js'
import { level } from './level.js'
import { TILE, SUNWARD, awayFrom, bankAt, crossings, fromBox, fromLand, grid, heightAt, lanes, room } from './tuebingen-land.js'
import { createCrashes } from './tuebingen-crash.js'
import { BEAM, HALF } from './tuebingen-punts.js'
import { createRiverside } from './tuebingen-sounds.js'
import { createTuebingen } from './tuebingen.js'

const { clamp, lerp, smoothstep } = THREE.MathUtils, FINE = matchMedia('(pointer: coarse)').matches ? 2048 : 4096
const away = new THREE.Vector2(), EARTH = {}, STONE = { stone: true }, PASSES = 3.1, HEADROOM = 0.1, STEPS = 14, CHURCH = [1135, 285]

/** the stretches of a bridge's underside that hang lower than `high` over the river, as boxes */
function hangs({ x, z, c, s, total, wide, under }, high) {
  const found = []
  for (let k = 0; k < STEPS; k++) {
    const t = (k + 0.5) / STEPS
    if (Math.min(under(k / STEPS), under((k + 1) / STEPS)) < high) found.push([x + c * total * t, z + s * total * t, c, s, total / STEPS / 2, wide / 2])
  }
  return found
}

function obstruct({ here, heading, reach, shape, low, strike, world }) {
  whereabouts = here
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
  feel(fromLand, low, heightAt(here.x, here.y - 20) > 2.6 ? STONE : EARTH)
  world.punts.near(here, reach, punt => feel((x, z) => fromBox([punt.x + punt.off * punt.outX, punt.z + punt.off * punt.outZ, Math.cos(punt.heading), -Math.sin(punt.heading), HALF, BEAM], x, z), low, { punt }))
  for (const bridge of crossings) {
    const { x, z, total } = bridge, dx = here.x - x, dz = here.y - z
    if (Math.abs(dx * bridge.s - dz * bridge.c) > reach + bridge.wide || Math.abs(dx * bridge.c + dz * bridge.s - total / 2) > total / 2 + reach || world.fallen(bridge)) continue
    if (shape.ducks) continue
    const { skyline, length } = shape, half = length / skyline.length / 2
    for (const { x: along, high, wide } of skyline) if (high + level.value > PASSES - HEADROOM) {
      const boxes = hangs(bridge, high + level.value + HEADROOM)
      if (boxes.length) feel((px, pz) => boxes.reduce((least, box) => Math.min(least, fromBox(box, px, pz)), Infinity), [[along - half, 0, along + half, 0, clamp(wide, 0.12, 3)]], { bridge })
    }
  }
}

const SPARE = 0.5
const clearRun = ({ broad }) => (from, x, z) => {
  const many = Math.ceil(Math.hypot(x - from.x, z - from.y))
  for (let k = 1; k <= many; k++) if (fromLand(lerp(from.x, x, k / many), lerp(from.y, z, k / many)) < broad + SPARE) return false
  return true
}
function clearAt(here, { length, broad }, heading) {
  const c = Math.cos(heading), s = Math.sin(heading)
  return [-0.5, -0.25, 0, 0.25, 0.5].every(share => fromLand(here.x + share * length * c, here.y - share * length * s) > broad + SPARE)
}

const passes = ({ high, ducks }) => ducks || high < PASSES - 0.3, DUCKS_AT = 11
/** whether a bridge hangs over her or just ahead of her */
const beneath = ({ x, y }, heading) => crossings.some(({ x: bx, z: bz, c, s, total, wide }) => {
  const dx = x - bx, dz = y - bz, along = dx * c + dz * s, aside = Math.abs(dx * s - dz * c) - wide / 2, toward = (dx * s - dz * c) * (Math.cos(heading) * s + Math.sin(heading) * c) < 0
  return along > 0 && along < total && aside < (toward ? DUCKS_AT : 4)
})
let crashes = null, whereabouts = new THREE.Vector2(1345, 416)
const A_LONG_WAY = 1e4, TRIED = 60
/** whether nothing but open water lies between two places */
function open(x0, z0, x1, z1) {
  const many = Math.ceil(Math.hypot(x1 - x0, z1 - z0) / 2), side = ({ x, z, c, s }, px, pz) => (pz - z) * c - (px - x) * s
  if (crossings.some(bridge => side(bridge, x0, z0) * side(bridge, x1, z1) < 0 && [0, 0.5, 1].some(u => { const along = (lerp(x0, x1, u) - bridge.x) * bridge.c + (lerp(z0, z1, u) - bridge.z) * bridge.s; return along > 0 && along < bridge.total }))) return false
  for (let k = 1; k < many; k++) if (fromLand(lerp(x0, x1, k / many), lerp(z0, z1, k / many)) < 0) return false
  return true
}
/** how far off a loop lies, one that is cut off by land or a bridge coming after all others */
const near = lane => {
  const places = lane.map(([x, z]) => [Math.hypot(x - whereabouts.x, z - whereabouts.y), x, z]).sort((a, b) => a[0] - b[0]), clear = places.slice(0, TRIED).find(([, x, z]) => open(whereabouts.x, whereabouts.y, x, z))
  return clear ? clear[0] : A_LONG_WAY + places[0][0]
}
sail({
  name: 'tuebingen', beneath: { takes: [0.40, 0.25, 0.36], body: [0.100, 0.165, 0.082] }, smooth: true, roams: true, roundBends: 2.4, exposure: 1.0, sunward: SUNWARD, deepest: 2.4, behind: [-0.93, 0.20, 0.30],
  stages: [[-0.35, 'Low'], [0.35, 'Normal level'], [0.95, 'High'], [Infinity, 'In flood']],
  land: { tile: TILE, ...grid, bankAt, drawnBankAt: bankAt, room },
  lanesFor: shape => passes(shape) ? lanes.low : lanes.tall.map(lane => [near(lane), lane]).sort(([a], [b]) => a - b)[0][1],
  begins: shape => passes(shape) ? { x: 1085, y: 406 } : { x: 1345, y: 416 },
  prepare(renderer) { renderer.shadowMap.type = THREE.PCFSoftShadowMap },
  clearAt, clearRun, obstruct, roomBeside: fromLand,
  misfits: world => world.crush,
  struck: blow => crashes?.struck(blow),
  worsen(dt, name, vessel) {
    vessel.ship.ducks = beneath(whereabouts, vessel.ship.heading)
    crashes?.worsen(dt, name, vessel)
  },
  mended: shape => crashes?.mended(shape),
  async build({ renderer, scene, sound, spray, drift }) {
    const town = await createTuebingen({ renderer, scene, fine: FINE, spray, drift, sound }), riverside = createRiverside(sound)
    crashes = createCrashes({ sound, ruins: town.ruins, punts: town.punts })
    return Object.assign(town, {
      crashes,
      draw(eye, here, time, picture) { picture() },
      listen(dt, hush, here) { riverside(dt, hush, { near: 1 - smoothstep(Math.hypot(here.x - CHURCH[0], here.y - CHURCH[1]), 60, 500), shade: smoothstep(-fromLand(here.x, here.y) + 16, 0, 12) }) },
    })
  },
})
