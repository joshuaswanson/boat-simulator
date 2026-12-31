import * as THREE from 'three'
import { sail } from './inland.js'
import { level } from './level.js'
import { WIND } from './sea.js'
import { createGlow } from './glow.js'
import { CROWN, QUAY, SUNWARD, TILE, awayFrom, bankAt, crossesQuays, daylightAt, drawnBankAt, fromBox, fromHouses, fromLand, lanes, nearest, plan, roomFor, solidOf } from './venice-land.js'
import { shadeByTown } from './venice-shade.js'
import { createVenice } from './venice.js'
import { createStreets } from './venice-sounds.js'

const { clamp, lerp, smoothstep } = THREE.MathUtils, FINE = matchMedia('(pointer: coarse)').matches ? 2048 : 4096
const away = new THREE.Vector2(), step = new THREE.Vector3(), offset = new THREE.Vector3()
const fitsSmall = ({ broad, length, high, draught, backs, slides }) => draught < 1.1 && broad < 1.4 && length < 12.5 && high < CROWN - 0.4 && backs && !slides

/** Walls, quays and bridges are felt at places along the boat, each as if a post stood at the nearest point of the wall. */
function obstruct({ here, heading, shape, low, tall, strike }) {
  const c = Math.cos(heading), s = Math.sin(heading)
  const feel = (field, parts) => {
    for (const part of parts) {
      const [x0, z0, x1, z1, girth] = part, steps = Math.max(Math.ceil(Math.hypot(x1 - x0, z1 - z0) / Math.max(0.8 * girth, 0.6)), 1)
      for (let k = 0; k <= steps; k++) {
        const x = lerp(x0, x1, k / steps), z = lerp(z0, z1, k / steps), dx = x * c + z * s, dz = z * c - x * s, far = field(here.x + dx, here.y + dz)
        if (far >= girth) continue
        awayFrom(field, here.x + dx, here.y + dz, away)
        const off = Math.max(far, 0.02)
        strike(dx - away.x * off, dz - away.y * off, 0, [part])
      }
    }
  }
  feel(crossesQuays(shape) ? fromHouses : fromLand, low)
  if (tall.length > 1) feel(fromHouses, tall.slice(1))
  for (const bridge of plan.bridges) {
    if (Math.hypot(nearest(bridge.x - here.x), nearest(bridge.z - here.y)) > 0.5 * shape.length + 9) continue
    for (const box of solidOf(bridge, shape)) feel((x, z) => fromBox(box, x, z), low)
  }
}

const OFF_THE_STERN = 0.45, SECONDS_TO_SHIFT = 5
/** the streets lead the wind along them, so it follows a boat round the bends */
function breeze(dt, heading) {
  const from = Math.atan2(-WIND.y, WIND.x), off = heading + OFF_THE_STERN - from, eased = from + Math.atan2(Math.sin(off), Math.cos(off)) * (1 - Math.exp(-dt / SECONDS_TO_SHIFT))
  WIND.set(Math.cos(eased), -Math.sin(eased))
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

const UP = new THREE.Vector3(0, 1, 0), SIDES = 10, FURTHEST = 1.6, ROOFS = 15, DECK = CROWN + 0.4
const onSteps = (px, pz) => plan.bridges.some(({ x, z, nx, nz, span, wide }) => {
  const dx = nearest(px - x), dz = nearest(pz - z), off = Math.abs(dx * nx + dz * nz)
  return off > span / 2 - 0.5 && off < span / 2 + 4 && Math.abs(dz * nx - dx * nz) < wide / 2 + 0.5
})
/** The camera comes nearer rather than stand inside a wall, and goes with the boat beneath a bridge, or over it if it was high up already. */
function clearView(camera, here) {
  let share = 1, swing = 0, wanted = 0, since = 0
  const clearTo = (target, long, a) => {
    const c = Math.cos(a), s = Math.sin(a), dx = step.x * c + step.z * s, dz = step.z * c - step.x * s, strides = Math.ceil(long / 0.3)
    for (let k = 1; k <= strides; k++) {
      const t = k / strides, y = target.y + step.y * t + level.value
      if (y <= DECK + 1.3 && onSteps(here.x + target.x + dx * t, here.y + target.z + dz * t)) return Math.max((k - 1.5) / strides, 0.15)
      if (y <= ROOFS && fromHouses(here.x + target.x + dx * t, here.y + target.z + dz * t) <= 0.42) return Math.max((k - 1.5) / strides, 0.15)
    }
    return 1
  }
  /** where walls stand close on the side she is looked at from, the eye goes round to where there is room */
  function goRound(dt, target, long) {
    since += dt
    if (since > 0.25) {
      since = 0
      const straight = clearTo(target, long, 0)
      if (straight > (wanted ? 0.85 : 0.6)) wanted = 0
      else {
        let least = Infinity
        for (let k = -SIDES; k <= SIDES; k++) {
          const a = k / SIDES * FURTHEST, cost = 3 * (1 - clearTo(target, long, a)) + 0.55 * Math.abs(a) + 0.35 * Math.abs(a - swing)
          if (cost < least) [least, wanted] = [cost, a]
        }
      }
    }
    swing += (wanted - swing) * (1 - Math.exp(-1.8 * dt))
    step.applyAxisAngle(UP, swing)
  }
  return {
    before() { camera.position.sub(offset) },
    after(dt, target, { length, dives }) {
      offset.copy(camera.position)
      step.subVectors(camera.position, target)
      const long = step.length()
      goRound(dt, target, long)
      const free = clearTo(target, long, 0)
      share = free < share ? Math.max(free, share - 6 * dt) : Math.min(free, share + 0.5 * dt)
      if (free < share - 0.25) share = free
      camera.position.copy(target).addScaledVector(step, share)
      for (const { x, z, nx, nz, span, wide } of plan.bridges) {
        const dx = nearest(here.x + camera.position.x - x), dz = nearest(here.y + camera.position.z - z)
        if (Math.abs(dx) + Math.abs(dz) > 16) continue
        const off = dx * nx + dz * nz, along = Math.abs(dz * nx - dx * nz) - wide / 2, y = camera.position.y + level.value
        if (Math.abs(off) > span / 2 || along > 5) continue
        const beyond = Math.max(along - 0.4, 0), across = y > DECK + 1.0 ? Math.abs(off) : Math.min(Math.abs(off), span / 2 - 0.6 + 1.3 * beyond), back = (across - Math.abs(off)) * Math.sign(off)
        camera.position.x += back * nx
        camera.position.z += back * nz
        camera.position.y = (y > DECK + 1.0 ? Math.max(y, DECK + 1.7 - 0.9 * beyond) : Math.min(y, CROWN - 0.55 - 0.16 * across + 0.9 * beyond)) - level.value
      }
      if (!dives) camera.position.y = Math.max(camera.position.y, 0.3)
      offset.subVectors(camera.position, offset)
    },
  }
}

sail({
  name: 'venice', smooth: true, exposure: 1.0, sunward: SUNWARD, deepest: 5.2, behind: [-0.95, 0.19, 0.13],
  stages: [[-0.35, 'Low tide'], [0.35, 'Normal tide'], [0.95, 'High tide'], [Infinity, 'Acqua alta']],
  land: { tile: TILE, bankAt, drawnBankAt, room: roomFor },
  lanesFor: shape => fitsSmall(shape) ? lanes.small : lanes.large,
  begins: shape => fitsSmall(shape) ? { x: 62, y: -30 } : { x: 60, y: 20 },
  prepare(renderer) {
    renderer.shadowMap.type = THREE.PCFShadowMap
    shadeByTown(FINE)
  },
  clearAt: (here, { length, broad }, heading) => [-0.5, -0.25, 0, 0.25, 0.5].every(share => fromLand(here.x + share * length * Math.cos(heading), here.y - share * length * Math.sin(heading)) > broad + 0.25),
  beware, breeze, obstruct, clearView,
  async build({ renderer, scene, sound }) {
    const venice = await createVenice({ renderer, scene, fine: FINE }), glow = createGlow(renderer, { above: 1.25, strength: 0.22 }), streets = createStreets(sound), { tower } = plan
    return Object.assign(venice, {
      draw(eye) {
        renderer.render(scene, eye)
        glow()
      },
      listen(dt, hush, here) {
        const far = Math.hypot(nearest(tower.x - here.x), nearest(tower.z - here.y))
        streets(dt, hush, { narrow: 1 - smoothstep(daylightAt(here.x, here.y).sky, 0.35, 0.85), near: 1 - smoothstep(far, 20, 260) })
      },
    })
  },
})
